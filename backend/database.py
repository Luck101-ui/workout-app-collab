"""Workout storage: validated snapshots, SQL reporting rows and replay-safe writes.

No connection to the ecosystem's existing time database is made here. This
component owns its SQLite file; other components may open it read-only.
"""
from __future__ import annotations

from attribution import load_catalogue, load_proposals, proposal_roles
from catalogue_additions import ADDITION_IDS, normalised_name

import hashlib
import json
import math
import os
import re
import sqlite3
from contextlib import contextmanager
from datetime import date, datetime, timezone, timedelta
from pathlib import Path

SCHEMA_VERSION = 8
KINDS = {"exercise": "exercises", "template": "templates", "session": "sessions", "plan": "plans", "phase": "phases", "equipment": "equipment", "weekly_plan": "weekly_plans", "gym": "gyms", "bodyweight": "bodyweights"}
MUSCLES = {"chest", "lats", "upper_back", "front_delts", "side_delts", "rear_delts", "biceps", "triceps", "forearms", "quads", "hamstrings", "glutes", "calves", "core"}
MEASUREMENTS = {"weight_reps", "reps", "weighted_bodyweight", "assisted_bodyweight", "duration", "distance_duration"}
SET_TYPES = {"normal", "warmup", "drop", "failure"}
ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$")


class APIError(Exception):
    def __init__(self, status: int, error: str, message: str, **details):
        super().__init__(message)
        self.status = status
        self.payload = {"error": error, "message": message, **details}


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


def invalid(message):
    raise APIError(400, "validation", message)


def obj(value, allowed, label):
    if not isinstance(value, dict):
        invalid(f"{label} must be an object")
    extra = set(value) - set(allowed)
    if extra:
        invalid(f"Unknown {label} fields: {', '.join(sorted(extra))}")
    return value


def ident(value, label, nullable=False):
    if value is None and nullable:
        return None
    if not isinstance(value, str) or not ID_PATTERN.fullmatch(value):
        invalid(f"{label} must be a stable identifier (1–128 letters, digits, dots, colons, underscores or hyphens)")
    return value


def string(value, label, limit=200, empty=True):
    if not isinstance(value, str) or len(value) > limit or "\x00" in value:
        invalid(f"{label} must be text of at most {limit} characters")
    if not empty and not value.strip():
        invalid(f"{label} cannot be empty")
    return value.strip() if not empty else value


def boolean(value, label):
    if type(value) is not bool:
        invalid(f"{label} must be true or false")
    return value


def integer(value, label, minimum=0, maximum=1_000_000):
    if type(value) is not int or not minimum <= value <= maximum:
        invalid(f"{label} must be a whole number between {minimum} and {maximum}")
    return value


def number(value, label, maximum, whole=False):
    if value is None:
        return None
    if type(value) not in (int, float) or not math.isfinite(value) or not 0 <= value <= maximum:
        invalid(f"{label} must be a finite number between 0 and {maximum}")
    if whole and value != int(value):
        invalid(f"{label} must be a whole number")
    return int(value) if whole else value


def timestamp(value, label, nullable=False):
    if value is None and nullable:
        return None
    if not isinstance(value, str) or len(value) > 40:
        invalid(f"{label} must be an ISO date and time with a timezone")
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            raise ValueError()
        return dt.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    except (ValueError, OverflowError):
        invalid(f"{label} must be an ISO date and time with a timezone")


def choice(value, choices, label):
    if not isinstance(value, str) or value not in choices:
        invalid(f"Invalid {label}")
    return value


def validate_effort(value, label, allow_uncertain=False):
    if value is None:
        return None
    obj(value, {"scale", "value", "status"} if allow_uncertain else {"scale", "value"}, label)
    scale = choice(value.get("scale"), {"rpe", "rir"}, f"{label} scale")
    if "status" in value:
        if value["status"] != "uncertain" or value.get("value") is not None:
            invalid(f"{label} uncertainty must have status uncertain and no numeric value")
        return {"scale": scale, "value": None, "status": "uncertain"}
    rating = number(value.get("value"), f"{label} value", 10)
    minimum = 1 if scale == "rpe" else 0
    if rating is None or rating < minimum or rating * 2 != int(rating * 2):
        invalid(f"{label} must be between {minimum} and 10 in steps of 0.5")
    return {"scale": scale, "value": rating}



def calendar_date(value, label):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        invalid(f"{label} must be a calendar date (YYYY-MM-DD)")
    try:
        date.fromisoformat(value)
    except ValueError:
        invalid(f"{label} must be a valid calendar date")
    return value


def validate_roles(value):
    # null means an older or not-yet-mapped exercise; [] explicitly means none.
    if value is None:
        return None
    if not isinstance(value, list) or len(value) > len(MUSCLES):
        invalid("muscle_roles must be a list of at most 14 muscles")
    result, seen = [], set()
    for item in value:
        obj(item, {"muscle", "role"}, "muscle role")
        muscle = choice(item.get("muscle"), MUSCLES, "muscle")
        if muscle in seen:
            invalid("Each muscle can have only one role for an exercise")
        seen.add(muscle)
        result.append({"muscle": muscle, "role": choice(item.get("role"), {"direct", "assisting"}, "stimulus role")})
    return result


_CATALOGUE = load_catalogue()
_PROPOSALS = load_proposals()
from attribution.group_proposals import load_group_data, group_reference
_GROUP_CATALOGUE, _GROUP_PROPOSALS = load_group_data()
from attribution.portion_proposals import load_portion_data
_PORTION_CATALOGUE, _PORTION_PROPOSALS = load_portion_data()
from attribution.exercise_proposals import load_exercise_proposals, exercise_reference
_EXERCISE_PROPOSALS = load_exercise_proposals()
_GROUP_TARGETS = {g['id'] for g in _GROUP_CATALOGUE['groups']}
_REVIEW_CATALOGUE = load_catalogue(Path(__file__).parent/'attribution/review_catalogue.json')
_REVIEW_TARGETS = {t['entity_id'] for t in _REVIEW_CATALOGUE['profile']['targets']} | {t.get('fallback_entity_id') for t in _REVIEW_CATALOGUE['profile']['targets']}
_REVIEW_TARGETS.discard(None)
_REVIEW_NODES = {n['id']:n for n in _REVIEW_CATALOGUE['entities']}
def mapping_descendants(key, seen=None):
    seen = set() if seen is None else seen
    if key in seen: return seen
    seen.add(key)
    for child in _REVIEW_NODES[key].get('members', []): mapping_descendants(child, seen)
    for node in _REVIEW_NODES.values():
        if node.get('part_of') == key: mapping_descendants(node['id'], seen)
    return seen

_CATALOGUE_TARGETS = {t['entity_id'] for t in _CATALOGUE['profile']['targets']}
_CATALOGUE_FALLBACKS = {t['fallback_entity_id'] for t in _CATALOGUE['profile']['targets'] if t.get('fallback_entity_id')}
_MOVEMENTS = {x['id'] for x in json.loads((Path(__file__).parent/'attribution/movements.json').read_text())['families']}

def validate_classification(value):
    result = {}
    if 'movement_family' in value:
        result['movement_family'] = None if value['movement_family'] is None else choice(value['movement_family'], _MOVEMENTS, 'movement family')
    if 'muscle_attribution' in value:
        attribution = value['muscle_attribution']
        if attribution is None:
            result['muscle_attribution'] = None
        else:
            obj(attribution, {'catalogue_id','catalogue_version','source','roles','proposal','basis_proposal','reviewed_at','mapping_version','group_status','anatomy','anatomy_review','setup_resolution'}, 'muscle attribution')
            layered = attribution.get('mapping_version') == 2
            if 'mapping_version' in attribution and (not layered or type(attribution['mapping_version']) is not int): invalid('Unsupported mapping format')
            if not layered and any(k in attribution for k in ('group_status','anatomy','anatomy_review')): invalid('Anatomical detail requires mapping format 2')
            if layered:
                if attribution.get('catalogue_version') != '1.3.0': invalid('Layered mapping needs the mixed target catalogue')
                choice(attribution.get('group_status'), {'proposed','reviewed'}, 'group review status')
                validate_anatomical_detail(attribution.get('anatomy'))
                if 'anatomy_review' in attribution:
                    detail_review=obj(attribution['anatomy_review'], {'draft','updated_at'}, 'anatomy review')
                    validate_anatomical_detail(detail_review.get('draft'))
                    if detail_review['draft']['status'] != 'proposed': invalid('Deferred anatomy must remain proposed')
                    timestamp(detail_review.get('updated_at'), 'anatomy review date')
            if 'setup_resolution' in attribution:
                if not layered: invalid('Setup resolution requires mapping format 2')
                resolution=obj(attribution['setup_resolution'], {'groups','anatomy','setup_key'}, 'setup mapping resolution')
                for layer in ('groups','anatomy'): choice(resolution.get(layer), {'setup','default','review'}, 'mapping source')
                string(resolution.get('setup_key'), 'setup mapping key', limit=6000, empty=False)
                if resolution['groups']=='review' and attribution['group_status']=='reviewed': invalid('Unreviewed setup cannot have reviewed groups')
                if resolution['anatomy']=='review' and attribution['anatomy']['status']=='reviewed': invalid('Unreviewed setup cannot have reviewed anatomy')
            portion_review = attribution.get('catalogue_version') == _PORTION_CATALOGUE['catalogue_version']
            group_review = attribution.get('catalogue_version') == _GROUP_CATALOGUE['catalogue_version']
            review = portion_review or group_review or attribution.get('catalogue_version') == _REVIEW_CATALOGUE['catalogue_version']
            allowed_targets = _GROUP_TARGETS if layered else (_GROUP_TARGETS|_REVIEW_TARGETS) if portion_review else _GROUP_TARGETS if group_review else _REVIEW_TARGETS if review else _CATALOGUE_TARGETS|_CATALOGUE_FALLBACKS
            if attribution.get('catalogue_id') != _CATALOGUE['catalogue_id'] or attribution.get('catalogue_version') not in {_CATALOGUE['catalogue_version'], _REVIEW_CATALOGUE['catalogue_version'], _GROUP_CATALOGUE['catalogue_version'], _PORTION_CATALOGUE['catalogue_version']}:
                invalid('Unsupported muscle attribution catalogue')
            choice(attribution.get('source'), {'manual','reviewed_proposal'}, 'attribution source')
            roles = attribution.get('roles')
            if not isinstance(roles,list) or len(roles)>len(allowed_targets):
                invalid('Invalid attribution roles')
            seen, cleaned = set(), []
            for role in roles:
                obj(role, {'target_id','role','volume'} if review else {'target_id','role'}, 'attribution role')
                target = choice(role.get('target_id'), allowed_targets, 'attribution target')
                if target in seen: invalid('Duplicate attribution target')
                seen.add(target)
                cleaned.append({'target_id':target,'role':choice(role.get('role'), {'direct','assisting','stabilizing'} if review else {'direct','assisting'}, 'attribution role'), **({'volume':choice(role.get('volume'), {'direct','indirect','none'}, 'volume classification')} if review else {})})
            if review:
                if portion_review:
                    for group in _PORTION_CATALOGUE['groups']:
                        if group['id'] in seen and set(group['targets']) & seen: invalid('Choose the unspecified group or its specific portions, not both')
                for target in (seen & _REVIEW_TARGETS):
                    if (mapping_descendants(target)-{target}) & seen: invalid('Choose a collection or whole muscle, or its specific members, not both')
                if attribution['source'] != 'manual': invalid('Volume mappings require explicit manual review')
                if 'reviewed_at' in attribution: timestamp(attribution['reviewed_at'], 'mapping reviewed date')
                if 'basis_proposal' in attribution:
                    ref = obj(attribution['basis_proposal'], {'id','version'}, 'mapping evidence reference')
                    if proposal_roles(_PROPOSALS, ref) is None and group_reference(_GROUP_PROPOSALS, ref) is None and group_reference(_PORTION_PROPOSALS, ref) is None and exercise_reference(_EXERCISE_PROPOSALS, ref) is None: invalid('Unknown mapping evidence reference')
            elif any(k in attribution for k in ('basis_proposal','reviewed_at')): invalid('Review metadata requires the review catalogue')
            for target in _CATALOGUE['profile']['targets']:
                if target['entity_id'] in seen and target.get('fallback_entity_id') in seen:
                    invalid('Choose specific regions or the unspecified parent, not both')
            if attribution['source'] == 'reviewed_proposal':
                reference = obj(attribution.get('proposal'), {'id','version'}, 'proposal reference')
                ident(reference.get('id'), 'proposal id')
                string(reference.get('version'), 'proposal version', limit=40, empty=False)
                expected = proposal_roles(_PROPOSALS, reference)
                if expected is None or sorted(expected, key=lambda r:r['target_id']) != sorted(cleaned, key=lambda r:r['target_id']):
                    invalid('Roles do not match the referenced proposal; save edited roles as manual')
            elif 'proposal' in attribution:
                invalid('Manual attribution cannot claim proposal provenance')
            result['muscle_attribution'] = {**attribution, 'roles':cleaned}
    return result


def validate_anatomical_detail(value):
    value=obj(value, {'schema_version','status','roles','emphasis','assumptions','basis_proposal','reviewed_at','proposal_version','review_origin'}, 'anatomical detail')
    if type(value.get('schema_version')) is not int or value.get('schema_version') != 1: invalid('Unsupported anatomical detail schema')
    choice(value.get('status'), {'proposed','reviewed'}, 'anatomical review status')
    string(value.get('assumptions'), 'execution assumptions', limit=6000)
    if 'proposal_version' in value: choice(value['proposal_version'], {'1.0.0'}, 'anatomical proposal version')
    if 'review_origin' in value:
        choice(value['review_origin'], {'legacy_mapping'}, 'anatomy review origin')
        if value['status']!='reviewed':invalid('Only retained legacy reviews have a legacy origin')
    if value['status']=='reviewed' and value.get('review_origin')!='legacy_mapping': timestamp(value.get('reviewed_at'), 'anatomy reviewed date')
    elif value['status']=='proposed' and 'reviewed_at' in value: invalid('Proposed anatomy cannot claim review')
    a={'catalogue_id':_CATALOGUE['catalogue_id'],'catalogue_version':'1.3.0','source':'manual','roles':value.get('roles')}
    if 'basis_proposal' in value:a['basis_proposal']=value['basis_proposal']
    validate_classification({'muscle_attribution':a})
    emphasis=value.get('emphasis')
    if not isinstance(emphasis,list) or len(emphasis)>len(_REVIEW_TARGETS):invalid('Invalid emphasis entries')
    targets={r['target_id'] for r in value['roles']};seen=set()
    def group_for(key):return next((g['id'] for g in _PORTION_CATALOGUE['groups'] if key in g['targets']),None)
    for entry in emphasis:
        obj(entry, {'target_id','level','relative_to','note','confidence','evidence_ids'}, 'emphasis entry')
        target=choice(entry.get('target_id'), targets & _REVIEW_TARGETS, 'emphasis target')
        if target in seen:invalid('Duplicate emphasis target')
        seen.add(target)
        level=choice(entry.get('level'), {'unspecified','preferential','less_emphasized'}, 'emphasis level')
        choice(entry.get('confidence'), {'unspecified','low','moderate','high'}, 'emphasis confidence')
        note=string(entry.get('note'), 'emphasis reason', limit=3000)
        relatives=entry.get('relative_to');refs=entry.get('evidence_ids')
        if not isinstance(relatives,list) or len(relatives)>len(_REVIEW_TARGETS) or any(not isinstance(key,str) for key in relatives) or len(set(relatives))!=len(relatives): invalid('Invalid emphasis comparison')
        for key in relatives:
            choice(key,_REVIEW_TARGETS,'comparison target')
            if key==target or group_for(key)!=group_for(target):invalid('Compare different targets in the same group')
        if level!='unspecified' and (not relatives or not note.strip()):invalid('Explain the comparative emphasis')
        if not isinstance(refs,list) or len(refs)>len(_EXERCISE_PROPOSALS['sources']) or any(not isinstance(key,str) or key not in _EXERCISE_PROPOSALS['sources'] for key in refs):invalid('Unknown emphasis evidence')
    return value


def protect_layered_mappings(incoming, current):
    """Older review screens must not discard anatomy they do not understand."""
    if not isinstance(incoming,dict) or not isinstance(current,dict): return
    if current.get('mapping_version')==2 and incoming.get('mapping_version')!=2:
        invalid('Update App before changing this layered muscle mapping')
    for key,value in incoming.items():
        old=current.get(key)
        if isinstance(value,dict):protect_layered_mappings(value,old)
        elif isinstance(value,list) and isinstance(old,list):
            def identity(row):
                if not isinstance(row,dict):return None
                return row.get('id') or (encode(row.get('setup')) if row.get('setup') else None)
            old_by_id={identity(row):row for row in old if identity(row) is not None}
            for row in value:
                if identity(row) in old_by_id:protect_layered_mappings(row,old_by_id[identity(row)])


def protect_setup_context(incoming, current):
    """Allow old clients to round-trip, but never erase execution or provenance."""
    if not isinstance(current,dict) or not isinstance(incoming,dict): return
    for field in ('execution','mapping_policy','setup_resolution'):
        if field in current and incoming.get(field)!=current[field]:
            invalid('Update App before changing this execution-aware setup or mapping')
    for key,value in incoming.items():
        old=current.get(key)
        if isinstance(old,dict):
            if value is None and any(k in old for k in ('execution','mapping_policy','setup_resolution')):
                invalid('Update App before clearing this execution-aware setup or mapping')
            protect_setup_context(value,old)
        elif isinstance(old,list) and isinstance(value,list):
            if key in ('setup_mappings','mapping_history') and value!=old and any('execution' in (row.get('setup') or {}) or 'mapping_policy' in (row.get('setup') or {}) for row in old):
                invalid('Update App before changing setup mapping decisions')
            by_id={row.get('id'):row for row in old if isinstance(row,dict) and row.get('id')}
            for row in value:
                if isinstance(row,dict) and row.get('id') in by_id: protect_setup_context(row,by_id[row['id']])


def validate_mapping_deferred(value):
    if value is None: return None
    obj(value, {'status','draft','updated_at'}, 'mapping review')
    choice(value.get('status'), {'deferred'}, 'mapping review status')
    draft = validate_classification({'muscle_attribution':value.get('draft')})['muscle_attribution']
    if draft is None or draft['catalogue_version'] not in {'1.1.0','1.2.0','1.3.0'}: invalid('A deferred review needs a draft')
    return {'status':'deferred','draft':draft,'updated_at':timestamp(value.get('updated_at'),'review date')}


def mapping_setup_key(value):
    if value is None: return 'default'
    parts=[value['equipment_id'], sorted([[f['id'],f['unit'],f['value']] for f in value['adjustments']])]
    execution=value.get('execution') or {}
    if execution.get('style','unspecified') != 'unspecified':
        parts.append(['execution',execution['style'],' '.join(execution.get('label','').split()).lower() if execution['style']=='custom' else ''])
    return json.dumps(parts)


def validate_mapping_fields(value):
    result = {}
    if 'mapping_review' in value: result['mapping_review'] = validate_mapping_deferred(value['mapping_review'])
    if 'setup_mappings' in value:
        items=value['setup_mappings']
        if not isinstance(items,list) or len(items)>100: invalid('Choose at most 100 setup mappings')
        cleaned,seen=[],set()
        for item in items:
            obj(item, {'setup','muscle_attribution','mapping_review'}, 'setup mapping')
            setup=validate_setup(item.get('setup'),True)
            if setup is None: invalid('A setup mapping needs a recorded setup')
            key=mapping_setup_key(setup)
            if key in seen: invalid('Duplicate setup mapping')
            seen.add(key)
            cleaned.append({'setup':setup, **validate_classification({'muscle_attribution':item.get('muscle_attribution')}), 'mapping_review':validate_mapping_deferred(item.get('mapping_review'))})
        result['setup_mappings']=cleaned
    if 'mapping_history' in value:
        items=value['mapping_history']
        if not isinstance(items,list) or len(items)>50: invalid('Mapping history retains up to 50 revisions')
        cleaned,seen=[],set()
        for item in items:
            obj(item, {'id','at','setup','before','action'}, 'mapping history entry')
            key=ident(item.get('id'),'mapping revision id')
            if key in seen: invalid('Duplicate mapping revision')
            seen.add(key)
            before=obj(item.get('before'), {'muscle_attribution','mapping_review'}, 'previous mapping')
            cleaned.append({'id':key,'at':timestamp(item.get('at'),'mapping revision date'), 'setup':validate_setup(item.get('setup'),True),'action':choice(item.get('action'),{'accepted','deferred','restored','reset','anatomy_accepted','anatomy_deferred'},'mapping action'),'before':{**validate_classification({'muscle_attribution':before.get('muscle_attribution')}),'mapping_review':validate_mapping_deferred(before.get('mapping_review'))}})
        result['mapping_history']=cleaned
    return result


def validate_target_reps(value):
    if value is None:
        return None
    obj(value, {"min", "max"}, "target reps")
    low = integer(value.get("min"), "minimum target reps", 1, 100000)
    high = integer(value.get("max"), "maximum target reps", low, 100000)
    return {"min": low, "max": high}


def validate_rules(value):
    obj(value, MUSCLES | _CATALOGUE_TARGETS | _CATALOGUE_FALLBACKS | _REVIEW_TARGETS | _GROUP_TARGETS, "phase rules")
    result = {}
    fields = {"volume_enabled", "volume_min", "volume_max", "frequency_enabled", "frequency", "spacing_enabled", "spacing_hours", "effort_enabled", "effort_scale", "effort_min", "effort_max"}
    for muscle, rule in value.items():
        obj(rule, fields, "muscle rule")
        r = {field: boolean(rule.get(field, False), field) for field in ("volume_enabled", "frequency_enabled", "spacing_enabled", "effort_enabled")}
        r["volume_min"] = integer(rule.get("volume_min", 0), "minimum volume", 0, 1000)
        r["volume_max"] = integer(rule.get("volume_max", 0), "maximum volume", r["volume_min"], 1000)
        r["frequency"] = integer(rule.get("frequency", 1), "frequency", 1, 7)
        r["spacing_hours"] = number(rule.get("spacing_hours", 48), "spacing hours", 720)
        if r["spacing_hours"] is None:
            invalid("spacing hours must be a number")
        r["effort_scale"] = choice(rule.get("effort_scale", "rir"), {"rpe", "rir"}, "effort scale")
        default = 1 if r["effort_scale"] == "rpe" else 0
        for field in ("effort_min", "effort_max"):
            r[field] = validate_effort({"scale": r["effort_scale"], "value": rule.get(field, default)}, field)["value"]
        if r["effort_max"] < r["effort_min"]:
            invalid("Maximum effort must be at least minimum effort")
        result[muscle] = r
    return result


def validate_plan_snapshot(value):
    if value is None:
        return None
    obj(value, {"plan", "phase", "weekly_plan"}, "plan snapshot")
    plan = validate_entity("plan", value.get("plan"))
    phase = None if value.get("phase") is None else validate_entity("phase", value["phase"])
    weekly = value.get("weekly_plan")
    if weekly is not None:
        obj(weekly, {"id", "name", "weekday", "template_id"}, "weekly plan source")
        weekly = {"id": ident(weekly.get("id"), "weekly plan id"),
                  "name": string(weekly.get("name"), "weekly plan name", empty=False),
                  "weekday": integer(weekly.get("weekday"), "weekday", 0, 6),
                  "template_id": ident(weekly.get("template_id"), "template id")}
    if phase and weekly is None and not phase["start_date"] <= plan["date"] <= phase["end_date"]:
        invalid("The saved phase must cover the planned date")
    return {"plan": plan, "phase": phase, **({"weekly_plan": weekly} if weekly is not None else {})}

def validate_adjustments(values, with_values=False):
    if not isinstance(values, list) or len(values) > 20:
        invalid("Choose at most 20 equipment adjustments")
    result, seen = [], set()
    for item in values:
        obj(item, {"id", "label", "unit"} | ({"value"} if with_values else set()), "adjustment")
        key = ident(item.get("id"), "adjustment id")
        if key in seen:
            invalid("Adjustment identifiers must be unique")
        seen.add(key)
        field = {"id": key, "label": string(item.get("label"), "adjustment label", 80, empty=False),
                 "unit": choice(item.get("unit"), {"position", "degrees", "cm", "letter"}, "adjustment unit")}
        if with_values:
            value = item.get("value")
            field["value"] = (string(value, "adjustment value", 40, empty=False) if field["unit"] == "letter" and value is not None
                              else number(value, "adjustment value", 10000, whole=field["unit"] == "position"))
            if field["unit"] == "degrees" and value is not None and value > 360:
                invalid("An angle must be between 0 and 360 degrees")
        result.append(field)
    return result


def validate_setup(value, template=False):
    if value is None:
        return None
    obj(value, {"equipment_id", "equipment_name", "adjustments", "confirmed", "execution", "mapping_policy", "context_only"}, "equipment setup")
    result = {"equipment_id": ident(value.get("equipment_id"), "equipment id"),
              "equipment_name": string(value.get("equipment_name"), "equipment name", 120, empty=False),
              "adjustments": validate_adjustments(value.get("adjustments", []), True),
              "confirmed": boolean(value.get("confirmed", False), "setup confirmed")}
    if 'execution' in value:
        execution=obj(value['execution'], {'style','label'}, 'setup execution')
        style=choice(execution.get('style'), {'unspecified','hip_hinge','spinal_extension','custom'}, 'execution style')
        if style!='custom' and 'label' in execution: invalid('Only custom execution uses a description')
        result['execution']={'style':style}
        if style=='custom': result['execution']['label']=string(execution.get('label'), 'execution description', 160, empty=False)
    if 'mapping_policy' in value:
        result['mapping_policy']=choice(value['mapping_policy'], {'default','anatomy','review'}, 'setup mapping choice')
    if 'context_only' in value and type(value['context_only']) is not bool:
        invalid('Invalid technique-only setup')
    if value.get('context_only') or result['equipment_id']=='execution-only':
        if result['equipment_id']!='execution-only' or result['adjustments']:
            invalid('A technique-only setup cannot contain equipment adjustments')
        result['context_only']=True
        result['equipment_name']='Technique only'
    if template and result["confirmed"]:
        invalid("A template setup is a suggestion, not confirmed performance")
    return result


def validate_tempo(value):
    if value is None: return None
    if not isinstance(value,str) or not re.fullmatch(r"(?:[0-9]{1,2}|X)(?:-(?:[0-9]{1,2}|X)){3}",value): invalid("Invalid tempo; use four parts such as 3-1-X-0")
    return value


def validate_execution(value):
    if value is None: return None
    obj(value, {"range", "pulses", "control", "note"}, "execution focus")
    ranges = {"full", "lengthened_partial", "shortened_partial", "mid_range_partial", "partial", "mixed"}
    rom = value.get("range")
    control = value.get("control")
    if rom is not None: rom = choice(rom, ranges, "execution range")
    if control is not None: control = choice(control, {"strict", "max_force", "explosive"}, "execution control")
    pulses = boolean(value.get("pulses", False), "execution pulses")
    note = value.get("note", "")
    if not isinstance(note, str) or len(note) > 240 or "\x00" in note: invalid("Execution note must be at most 240 characters")
    note = note.strip()
    if pulses and (rom is None or rom == "full"): invalid("Pulses require a partial range or mixed ROM")
    return {"range": rom, "pulses": pulses, "control": control, "note": note} if rom or pulses or control or note else None


def import_metadata(value):
    # Metadata is authored only by the import transaction. Normal mutations
    # preserve it and cannot attach or change it (see guard_import_metadata).
    if not isinstance(value, dict) or len(encode(value)) > 16000:
        invalid("Invalid import provenance")
    ident(value.get("batch_id"), "import batch id")
    return json.loads(encode(value))


def guard_import_metadata(incoming, current):
    if isinstance(incoming, dict):
        current = current if isinstance(current, dict) else {}
        if "import_source" in incoming and incoming["import_source"] != current.get("import_source"):
            invalid("Use Import & export to change imported source decisions")
        if "import_source" in current:
            incoming["import_source"] = current["import_source"]
        for key in ["exercises", "sets"]:
            previous = {v["id"]: v for v in current.get(key, [])}
            for item in incoming.get(key, []):
                guard_import_metadata(item, previous.get(item["id"]))


def validate_set(value, measurement, template):
    obj(value, {"id", "type", "weight", "reps", "duration", "distance", "completed", "completed_at", "effort", "target_effort", "target_reps", "setup", "muscle_attribution", "tempo", "execution_focus", "import_source"}, "set")
    result = {
        "id": ident(value.get("id"), "set id"),
        "type": choice(value.get("type", "normal"), SET_TYPES, "set type"),
        "weight": number(value.get("weight"), "weight", 10000),
        "reps": number(value.get("reps"), "reps", 100000, whole=True),
        "duration": number(value.get("duration"), "duration", 604800),
        "distance": number(value.get("distance"), "distance", 10000),
        "completed": boolean(value.get("completed", False), "set completed"),
        "completed_at": timestamp(value.get("completed_at"), "completed_at", nullable=True),
        "effort": validate_effort(value.get("effort"), "effort", allow_uncertain=True),
        "target_effort": validate_effort(value.get("target_effort"), "target effort"),
        "target_reps": validate_target_reps(value.get("target_reps")),
        "tempo": validate_tempo(value.get("tempo")),
        "execution_focus": validate_execution(value.get("execution_focus")),
        "setup": validate_setup(value.get("setup"), template),
        **validate_classification({k:v for k,v in value.items() if k == "muscle_attribution"}),
    }
    if "import_source" in value:
        result["import_source"] = import_metadata(value["import_source"])
    if template and result["effort"] is not None:
        invalid("Template sets can contain an effort target, but not logged effort")
    if template and (result["completed"] or result["completed_at"] is not None):
        invalid("Template sets cannot be completed")
    if not result["completed"] and result["completed_at"] is not None:
        invalid("An unfinished set cannot have a completion date")
    if result["completed"]:
        required = {
            "weight_reps": ("weight", "reps"),
            "weighted_bodyweight": ("weight", "reps"),
            "assisted_bodyweight": ("weight", "reps"),
            "reps": ("reps",),
            "duration": ("duration",),
            "distance_duration": ("distance", "duration"),
        }[measurement]
        for key in required:
            if key in {"weight", "distance"} and result.get("import_source", {}).get("uncertain") and result[key] is None:
                continue
            if result[key] is None or (key != "weight" and result[key] <= 0):
                invalid(f"A completed {measurement} set needs {key}")
    return result


def validate_instances(values, template=False):
    if not isinstance(values, list) or len(values) > 100:
        invalid("exercises must be a list of at most 100 exercise entries")
    results, instance_ids, set_ids = [], set(), set()
    for value in values:
        obj(value, {"id", "exercise_id", "name", "body_part", "category", "measurement", "notes", "rest_seconds", "superset_id", "sets", "muscle_roles", "setup", "movement_family", "muscle_attribution", "import_source"}, "exercise entry")
        instance_id = ident(value.get("id"), "exercise entry id")
        if instance_id in instance_ids:
            invalid("Exercise entry identifiers must be unique")
        instance_ids.add(instance_id)
        measurement = choice(value.get("measurement", "weight_reps"), MEASUREMENTS, "measurement")
        sets = value.get("sets", [])
        if not isinstance(sets, list) or len(sets) > 100:
            invalid("sets must be a list of at most 100 sets")
        validated_sets = []
        for one in sets:
            item = validate_set(one, measurement, template)
            if item["id"] in set_ids:
                invalid("Set identifiers must be unique within a template or workout")
            set_ids.add(item["id"])
            validated_sets.append(item)
        results.append({
            "id": instance_id,
            "exercise_id": ident(value.get("exercise_id"), "exercise_id"),
            "name": string(value.get("name"), "exercise name", empty=False),
            "body_part": string(value.get("body_part", "Other"), "body_part", 80, empty=False),
            "category": string(value.get("category", "Other"), "category", 80, empty=False),
            "measurement": measurement,
            "notes": string(value.get("notes", ""), "exercise notes", 10000),
            "rest_seconds": integer(value.get("rest_seconds", 90), "rest_seconds", 0, 3600),
            "superset_id": ident(value.get("superset_id"), "superset_id", nullable=True),
            "sets": validated_sets,
            "setup": validate_setup(value.get("setup"), template),
            "muscle_roles": validate_roles(value.get("muscle_roles")),
            **validate_classification(value),
            **({"import_source": import_metadata(value["import_source"])} if "import_source" in value else {}),
        })
    return results


def validate_muscle_parent(value, exercise_id=None):
    """A custom exercise may inherit from one supplied root, never another custom item."""
    if value is None:
        return None
    parent = ident(value, 'muscle guidance parent')
    if exercise_id in _EXERCISE_PROPOSALS['exercises'] or parent == exercise_id:
        invalid('Only custom variants can inherit muscle guidance; choose a different supplied exercise')
    # Before 3.1 these exercises could have a saved 3.0 guidance parent.
    # Retain that choice, but do not create chains within the supplement.
    additions = _EXERCISE_PROPOSALS['supplement']['exercises']
    entry = _EXERCISE_PROPOSALS['exercises'].get(parent)
    if entry is None and exercise_id not in additions:
        entry = additions.get(parent)
    if not entry or not entry.get('roles'):
        invalid('Choose a supplied exercise with muscle guidance')
    return parent


from disciplines import validate_fields as validate_discipline_fields


def validate_adaptive(value):
    if value is None: return None
    obj(value, {"algorithm", "source_template_ids", "weekdays", "targets"}, "adaptive template")
    ids = value.get("source_template_ids")
    days = value.get("weekdays")
    if not isinstance(ids, list) or not 1 <= len(ids) <= 6: invalid("Choose one to six source templates")
    ids = [ident(v, "source template") for v in ids]
    if len(set(ids)) != len(ids): invalid("Source templates must be distinct")
    if not isinstance(days, list) or not 1 <= len(days) <= 7: invalid("Choose training days")
    days = [integer(v, "training day", 0, 6) for v in days]
    if len(set(days)) != len(days): invalid("Training days must be distinct")
    return {"algorithm": choice(value.get("algorithm"), {"rotation-v1"}, "adaptive algorithm"),
            "source_template_ids": ids, "weekdays": days,
            "targets": choice(value.get("targets"), {"template", "recent"}, "adaptive targets")}


def validate_adaptive_snapshot(value):
    if value is None: return None
    obj(value, {"algorithm", "template_id", "template_name", "source_template_id", "source_name", "generated_at", "planned_date", "config", "reasons", "history_session_ids", "exercises"}, "adaptive snapshot")
    reasons = value.get("reasons")
    history = value.get("history_session_ids")
    if not isinstance(reasons, list) or len(reasons) > 110: invalid("Invalid adaptive reasons")
    if not isinstance(history, list) or len(history) > 1000: invalid("Invalid adaptive history")
    result = {"algorithm": choice(value.get("algorithm"), {"rotation-v1"}, "adaptive algorithm"),
              "template_id": ident(value.get("template_id"), "adaptive template id"),
              "template_name": string(value.get("template_name"), "adaptive template name", empty=False),
              "source_template_id": ident(value.get("source_template_id"), "source template id"),
              "source_name": string(value.get("source_name"), "source template name", empty=False),
              "generated_at": timestamp(value.get("generated_at"), "generation time"),
              "planned_date": calendar_date(value.get("planned_date"), "suggested date"),
              "config": validate_adaptive(value.get("config")),
              "reasons": [string(v, "decision reason", 1500) for v in reasons],
              "history_session_ids": [ident(v, "history session") for v in history],
              "exercises": validate_instances(value.get("exercises", []), template=True)}
    if not result["config"] or result["source_template_id"] not in result["config"]["source_template_ids"]: invalid("Adaptive snapshot needs its source configuration")
    return result


def validate_entity(kind, value):
    shared = {"id", "name", "notes", "version", "updated_at", "import_source"}
    extra = {
        "exercise": {"disciplines", "discipline_roles", "muscle_parent_id", "body_part", "category", "measurement", "archived", "muscle_roles", "default_setup", "movement_family", "muscle_attribution", "mapping_review", "setup_mappings", "mapping_history"},
        "template": {"folder", "archived", "exercises", "pinned", "deleted", "adaptive"},
        "session": {"template_id", "started_at", "ended_at", "status", "exercises", "source_plan_id", "plan_snapshot", "adaptive_snapshot"},
        "plan": {"date", "time", "utc_offset_minutes", "archived", "exercises"},
        "phase": {"start_date", "end_date", "archived", "rules"},
        "equipment": {"adjustments", "archived", "gym_id", "label"},
        "gym": {"archived"},
        "bodyweight": {"date", "weight_kg", "archived"},
        "weekly_plan": {"week_start", "phase_id", "slots", "pinned", "archived", "deleted"},
    }[kind]
    obj(value, shared | extra, kind)
    result = {
        "id": ident(value.get("id"), "id"),
        "name": string(value.get("name"), "name", empty=False),
        "notes": string(value.get("notes", ""), "notes", 10000),
    }
    if "import_source" in value:
        result["import_source"] = import_metadata(value["import_source"])
    if "version" in value:
        integer(value["version"], "version", 0, 2**53 - 1)
    if kind in {"template", "weekly_plan"} and "deleted" in value:
        result["deleted"] = boolean(value["deleted"], "deleted")
    if kind == "exercise":
        result.update({
            "body_part": string(value.get("body_part", "Other"), "body_part", 80, empty=False),
            "category": string(value.get("category", "Other"), "category", 80, empty=False),
            "measurement": choice(value.get("measurement", "weight_reps"), MEASUREMENTS, "measurement"),
            "default_setup": validate_setup(value.get("default_setup"), template=True),
            "muscle_roles": validate_roles(value.get("muscle_roles")),
            **validate_classification(value),
            "archived": boolean(value.get("archived", False), "archived"),
            **validate_mapping_fields(value),
        })
        try:
            result.update(validate_discipline_fields(value))
        except ValueError as exc:
            invalid(str(exc))
        if 'muscle_parent_id' in value:
            result['muscle_parent_id'] = validate_muscle_parent(value['muscle_parent_id'], result['id'])
    elif kind == "bodyweight":
        logged_date = calendar_date(value.get("date"), "Bodyweight date")
        weight = number(value.get("weight_kg"), "Bodyweight", 1000)
        if weight is None or weight <= 0:
            invalid("Enter a bodyweight greater than zero")
        if result["id"] != "bodyweight-" + logged_date:
            invalid("Bodyweight identifier must match its date")
        result.update(date=logged_date, weight_kg=weight, archived=boolean(value.get("archived", False), "archived"))
    elif kind == "gym":
        result.update(archived=boolean(value.get("archived", False), "archived"))
    elif kind == "equipment":
        result.update(gym_id=ident(value["gym_id"], "gym id") if value.get("gym_id") else None,
                      label=string(value.get("label", value["name"]), "equipment label", 160, empty=False),
                      adjustments=validate_adjustments(value.get("adjustments", [])),
                      archived=boolean(value.get("archived", False), "archived"))
    elif kind == "template":
        if "adaptive" in value: result["adaptive"] = validate_adaptive(value["adaptive"])
        result.update({
            "pinned": boolean(value.get("pinned", False), "pinned"),
            "folder": string(value.get("folder", "My Templates"), "folder", 120),
            "archived": boolean(value.get("archived", False), "archived"),
            "exercises": validate_instances(value.get("exercises", []), template=True),
        })
        if result.get("adaptive") and (result["exercises"] or result["id"] in result["adaptive"]["source_template_ids"]): invalid("Adaptive templates use separate ordinary source templates")
    elif kind == "weekly_plan":
        week = value.get("week_start")
        if week is not None:
            week = calendar_date(week, "week start")
            if date.fromisoformat(week).weekday() != 0:
                invalid("A week starts on Monday")
        slots = value.get("slots", [])
        if not isinstance(slots, list) or len(slots) > 28:
            invalid("A weekly plan can contain at most 28 sessions")
        entries, seen = [], set()
        for slot in slots:
            obj(slot, {"id", "weekday", "template_id", "template"}, "weekly placement")
            key = ident(slot.get("id"), "placement id")
            if key in seen:
                invalid("Placement identifiers must be unique")
            seen.add(key)
            entries.append({"id": key, "weekday": integer(slot.get("weekday"), "weekday", 0, 6),
                            "template_id": ident(slot.get("template_id"), "template id")})
            if "template" in slot:
                template = validate_entity("template", slot["template"])
                if template.get("adaptive") or template.get("deleted") or template["archived"]:
                    invalid("Weekly workouts must be ordinary active prescriptions")
                if template["id"] != entries[-1]["template_id"]:
                    invalid("Weekly workout identity must match its placement")
                template.update(folder="", pinned=False)
                template.pop("import_source", None)
                entries[-1]["template"] = template
        result.update(week_start=week, phase_id=ident(value.get("phase_id"), "phase id", nullable=True),
                      slots=entries, pinned=boolean(value.get("pinned", False), "pinned"),
                      archived=boolean(value.get("archived", False), "archived"))
    elif kind == "plan":
        planned_date = calendar_date(value.get("date"), "planned date")
        if result["id"] != "plan-" + planned_date:
            invalid("A plan id must be plan- followed by its date")
        planned_time = value.get("time")
        if planned_time is not None and (not isinstance(planned_time, str) or not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", planned_time)):
            invalid("Planned time must be HH:mm or null")
        result.update({
            "date": planned_date, "time": planned_time,
            "utc_offset_minutes": integer(value.get("utc_offset_minutes", 0), "UTC offset", -840, 840),
            "archived": boolean(value.get("archived", False), "archived"),
            "exercises": validate_instances(value.get("exercises", []), template=True),
        })
    elif kind == "phase":
        start = calendar_date(value.get("start_date"), "phase start")
        end = calendar_date(value.get("end_date"), "phase end")
        if end < start:
            invalid("A phase cannot end before it starts")
        result.update({"start_date": start, "end_date": end,
                       "archived": boolean(value.get("archived", False), "archived"),
                       "rules": validate_rules(value.get("rules", {}))})
    else:
        if "adaptive_snapshot" in value: result["adaptive_snapshot"] = validate_adaptive_snapshot(value["adaptive_snapshot"])
        if result.get("adaptive_snapshot") and value.get("template_id") is not None: invalid("Adaptive sessions must not overwrite ordinary templates")
        result.update({
            "source_plan_id": ident(value.get("source_plan_id"), "source_plan_id", nullable=True),
            "plan_snapshot": validate_plan_snapshot(value.get("plan_snapshot")),
            "template_id": ident(value.get("template_id"), "template_id", nullable=True),
            "started_at": timestamp(value.get("started_at"), "started_at"),
            "ended_at": timestamp(value.get("ended_at"), "ended_at", nullable=True),
            "status": choice(value.get("status", "active"), {"active", "completed", "discarded"}, "session status"),
            "exercises": validate_instances(value.get("exercises", [])),
        })
        if "source_plan_id" in value and result["plan_snapshot"] is not None and result["source_plan_id"] != result["plan_snapshot"]["plan"]["id"]:
            invalid("The source plan id must match its saved plan snapshot")
        # A legacy update may omit the snapshot; mutation handling restores it.
        if result["status"] == "active" and result["ended_at"] is not None:
            invalid("An active workout cannot have an end date")
        if result["status"] == "completed" and result["ended_at"] is None:
            invalid("A completed workout needs an end date")
        if result["ended_at"] is not None and result["ended_at"] < result["started_at"]:
            invalid("A workout cannot end before it starts")
    return result


SCHEMA = """
CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS exercises(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, body_part TEXT NOT NULL,
 category TEXT NOT NULL, measurement TEXT NOT NULL, archived INTEGER NOT NULL,
 version INTEGER NOT NULL CHECK(version > 0), updated_at TEXT NOT NULL, snapshot TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS templates(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, folder TEXT NOT NULL, archived INTEGER NOT NULL,
 version INTEGER NOT NULL CHECK(version > 0), updated_at TEXT NOT NULL, snapshot TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, template_id TEXT,
 started_at TEXT NOT NULL, ended_at TEXT, status TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(version > 0), updated_at TEXT NOT NULL, snapshot TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_started ON sessions(started_at DESC);
CREATE INDEX IF NOT EXISTS sessions_status ON sessions(status);
CREATE TABLE IF NOT EXISTS session_exercises(
 session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
 id TEXT NOT NULL, exercise_id TEXT NOT NULL, position INTEGER NOT NULL,
 name TEXT NOT NULL, body_part TEXT NOT NULL, category TEXT NOT NULL,
 measurement TEXT NOT NULL, notes TEXT NOT NULL, rest_seconds INTEGER NOT NULL,
 superset_id TEXT, PRIMARY KEY(session_id,id));
CREATE INDEX IF NOT EXISTS session_exercises_library ON session_exercises(exercise_id);
CREATE TABLE IF NOT EXISTS session_sets(
 session_id TEXT NOT NULL, exercise_instance_id TEXT NOT NULL, id TEXT NOT NULL,
 position INTEGER NOT NULL, type TEXT NOT NULL, weight REAL, reps INTEGER,
 duration REAL, distance REAL, completed INTEGER NOT NULL, completed_at TEXT,
 PRIMARY KEY(session_id,id),
 FOREIGN KEY(session_id,exercise_instance_id) REFERENCES session_exercises(session_id,id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS mutation_log(
 op_id TEXT PRIMARY KEY, payload_hash TEXT NOT NULL, kind TEXT NOT NULL,
 entity_id TEXT NOT NULL, applied_at TEXT NOT NULL, response TEXT NOT NULL);
CREATE VIEW IF NOT EXISTS completed_workout_sets AS
 SELECT s.id AS session_id, s.name AS workout_name, s.started_at, s.ended_at,
 e.exercise_id, e.name AS exercise_name, e.body_part, e.category, e.measurement,
 e.position AS exercise_position, t.id AS set_id, t.position AS set_position,
 t.type AS set_type, t.weight, t.reps, t.duration, t.distance, t.completed_at
 FROM sessions s JOIN session_exercises e ON e.session_id=s.id
 JOIN session_sets t ON t.session_id=e.session_id AND t.exercise_instance_id=e.id
 WHERE s.status='completed' AND t.completed=1;
"""


# The base schema remains the deployed v1 definition so an existing file can be
# upgraded transactionally. A view replacement and snapshot defaults belong to
# the same migration as its reporting columns.
EFFORT_COLUMNS = ("effort_scale", "effort_value", "target_effort_scale", "target_effort_value")
COMPLETED_SETS_V2 = """
CREATE VIEW completed_workout_sets AS
 SELECT s.id AS session_id, s.name AS workout_name, s.started_at, s.ended_at,
 e.exercise_id, e.name AS exercise_name, e.body_part, e.category, e.measurement,
 e.position AS exercise_position, t.id AS set_id, t.position AS set_position,
 t.type AS set_type, t.weight, t.reps, t.duration, t.distance, t.completed_at,
 t.effort_scale, t.effort_value, t.target_effort_scale, t.target_effort_value
 FROM sessions s JOIN session_exercises e ON e.session_id=s.id
 JOIN session_sets t ON t.session_id=e.session_id AND t.exercise_instance_id=e.id
 WHERE s.status='completed' AND t.completed=1
"""


def preserve_omitted_effort(entity, original, current):
    """Old clients omit unknown fields; only explicit null should clear effort.

    Preserve within the same exercise instance/library item and stable set id.
    New or replaced sets cannot accidentally inherit another set's rating.
    """
    if not current:
        return
    if 'disciplines' not in original and 'discipline_roles' not in original:
        for field in ('disciplines','discipline_roles'):
            if field in current:entity[field]=current[field]
    for field in ("muscle_parent_id", "movement_family", "muscle_attribution", "mapping_review", "setup_mappings", "mapping_history"):
        if field not in original and field in current:
            entity[field] = current[field]
    for field in ("gym_id", "label"):
        if field in entity and field not in original and field in current:
            entity[field] = current[field]
    if "default_setup" in entity and "default_setup" not in original:
        entity["default_setup"] = current.get("default_setup")
    if "pinned" in entity and "pinned" not in original:
        entity["pinned"] = current.get("pinned", False)
    if "muscle_roles" in entity and "muscle_roles" not in original:
        entity["muscle_roles"] = current.get("muscle_roles")
    if "adaptive" not in original and "adaptive" in current:
        entity["adaptive"] = current["adaptive"]
    if "adaptive_snapshot" not in original and "adaptive_snapshot" in current:
        entity["adaptive_snapshot"] = current["adaptive_snapshot"]
    elif entity.get("adaptive_snapshot") != current.get("adaptive_snapshot"):
        invalid("The adaptive snapshot cannot change after a workout starts")
    if "plan_snapshot" in entity:
        for field in ("source_plan_id", "plan_snapshot"):
            if field not in original:
                entity[field] = current.get(field)
            elif entity.get(field) != current.get(field):
                invalid("The original plan snapshot and source cannot be changed after a workout starts")
    if "exercises" not in entity:
        return
    previous_instances = {(e["id"], e["exercise_id"]): e for e in current.get("exercises", [])}
    submitted_instances = {(e["id"], e["exercise_id"]): e for e in original.get("exercises", [])}
    for exercise in entity["exercises"]:
        key = (exercise["id"], exercise["exercise_id"])
        for field in ("movement_family", "muscle_attribution"):
            if field not in submitted_instances[key] and field in previous_instances.get(key, {}):
                exercise[field] = previous_instances[key][field]
        if "setup" not in submitted_instances[key]:
            exercise["setup"] = previous_instances.get(key, {}).get("setup")
        if "muscle_roles" not in submitted_instances[key]:
            exercise["muscle_roles"] = previous_instances.get(key, {}).get("muscle_roles")
    existing = {
        (exercise["id"], exercise["exercise_id"], one["id"]): one
        for exercise in current.get("exercises", []) for one in exercise.get("sets", [])
    }
    submitted = {
        (exercise["id"], exercise["exercise_id"], one["id"]): one
        for exercise in original.get("exercises", []) for one in exercise.get("sets", [])
    }
    for exercise in entity["exercises"]:
        for one in exercise["sets"]:
            key = (exercise["id"], exercise["exercise_id"], one["id"])
            previous = existing.get(key, {})
            for field in ("effort", "target_effort", "target_reps", "setup", "muscle_attribution", "tempo", "execution_focus"):
                if field not in submitted[key] and field in previous:
                    one[field] = previous[field]


class StorageUnavailable(Exception):
    """Retryable backend failure, with no private details exposed to clients."""


class Database:
    postgres = False
    def __init__(self, path, seed_path=None):
        self.path = Path(path).expanduser().resolve()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if not self.path.exists():
            try:
                descriptor = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
                os.close(descriptor)
            except FileExistsError:
                pass
        self.path.chmod(0o600)
        with self.connect() as con:
            if con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='schema_migrations'").fetchone():
                versions = [row[0] for row in con.execute("SELECT version FROM schema_migrations")]
                if any(version > SCHEMA_VERSION for version in versions):
                    raise RuntimeError("Database schema is newer than this server")
            con.execute("PRAGMA journal_mode=WAL")
            con.executescript(SCHEMA)
            con.execute("BEGIN IMMEDIATE")
            con.execute("INSERT OR IGNORE INTO schema_migrations VALUES (?,?)", (1, now_iso()))
            self._migrate_effort(con)
            self._migrate_planner(con)
            self._migrate_setups(con)
            self._migrate_weekly_plans(con)
            self._migrate_gyms(con)
            con.execute("CREATE TABLE IF NOT EXISTS history_imports(id TEXT PRIMARY KEY, updated_at TEXT NOT NULL, snapshot TEXT NOT NULL)")
            con.execute("INSERT OR IGNORE INTO schema_migrations VALUES (?,?)", (7, now_iso()))
            self._migrate_bodyweights(con)
            if seed_path is not False:
                seed_path = Path(seed_path or Path(__file__).with_name("seed_exercises.json"))
                seeds = json.loads(seed_path.read_text(encoding="utf-8"))
                # Never replace a custom or imported variant, even when archived.
                # A title collision is reason to skip an addition, never to merge IDs.
                existing_names = {normalised_name(row[0]) for row in con.execute("SELECT name FROM exercises")}
                for seed in seeds:
                    record = validate_entity("exercise", seed)
                    if record["id"] in ADDITION_IDS and normalised_name(record["name"]) in existing_names:
                        continue
                    if con.execute("SELECT 1 FROM exercises WHERE id=?", (record["id"],)).fetchone() is None:
                        record.update(version=1, updated_at=now_iso())
                        self._write(con, "exercise", record)
            self._backfill_weekly_templates(con)

    def _migrate_bodyweights(self, con):
        con.execute("CREATE TABLE IF NOT EXISTS bodyweights(id TEXT PRIMARY KEY, name TEXT NOT NULL, date TEXT NOT NULL UNIQUE, weight_kg REAL NOT NULL CHECK(weight_kg > 0 AND weight_kg <= 1000), archived INTEGER NOT NULL, version INTEGER NOT NULL CHECK(version > 0), updated_at TEXT NOT NULL, snapshot TEXT NOT NULL)")
        con.execute("INSERT OR IGNORE INTO schema_migrations VALUES (?,?)", (8, now_iso()))

    def _weekly_template(self, con, template_id):
        row = con.execute("SELECT snapshot FROM templates WHERE id=?", (template_id,)).fetchone()
        source = json.loads(row[0]) if row else None
        if source and source.get("adaptive"):
            return None
        if not source or source.get("deleted"):
            from weekly_templates import recover_preset
            source = recover_preset(template_id)
        if source is None:
            return None
        template = validate_entity("template", {**source, "archived": False, "deleted": False})
        template.update(folder="", pinned=False)
        template.pop("import_source", None)
        return template

    def _backfill_weekly_templates(self, con):
        if not self.postgres and not con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='weekly_plans'").fetchone():
            return
        for row in con.execute("SELECT snapshot FROM weekly_plans").fetchall():
            week = json.loads(row[0])
            changed = False
            for slot in week.get("slots", []):
                if "template" in slot:
                    continue
                template = self._weekly_template(con, slot["template_id"])
                if template is not None:
                    slot["template"] = template
                    changed = True
            if changed:
                # No version increment: additive format enrichment must not
                # invalidate unsynced requests from the previous app version.
                self._write(con, "weekly_plan", week)

    def _migrate_effort(self, con):
        if con.execute("SELECT 1 FROM schema_migrations WHERE version=2").fetchone():
            return
        columns = {row["name"] for row in con.execute("PRAGMA table_info(session_sets)")}
        for name in EFFORT_COLUMNS:
            if name not in columns:
                column_type = "TEXT" if name.endswith("scale") else "REAL"
                con.execute(f"ALTER TABLE session_sets ADD COLUMN {name} {column_type}")
        for table in ("templates", "sessions"):
            for row in con.execute(f"SELECT id,snapshot FROM {table}").fetchall():
                snapshot = json.loads(row["snapshot"])
                for exercise in snapshot.get("exercises", []):
                    for one in exercise.get("sets", []):
                        one.setdefault("effort", None)
                        one.setdefault("target_effort", None)
                con.execute(f"UPDATE {table} SET snapshot=? WHERE id=?", (encode(snapshot), row["id"]))
        con.execute("DROP VIEW IF EXISTS completed_workout_sets")
        con.execute(COMPLETED_SETS_V2)
        con.execute("INSERT INTO schema_migrations VALUES (?,?)", (2, now_iso()))

    def _migrate_planner(self, con):
        if con.execute("SELECT 1 FROM schema_migrations WHERE version=3").fetchone():
            return
        con.execute("""CREATE TABLE plans(
            id TEXT PRIMARY KEY, name TEXT NOT NULL, date TEXT NOT NULL UNIQUE,
            archived INTEGER NOT NULL, version INTEGER NOT NULL CHECK(version > 0),
            updated_at TEXT NOT NULL, snapshot TEXT NOT NULL)""")
        con.execute("""CREATE TABLE phases(
            id TEXT PRIMARY KEY, name TEXT NOT NULL, start_date TEXT NOT NULL,
            end_date TEXT NOT NULL, archived INTEGER NOT NULL,
            version INTEGER NOT NULL CHECK(version > 0), updated_at TEXT NOT NULL,
            snapshot TEXT NOT NULL)""")
        con.execute("CREATE INDEX phases_dates ON phases(start_date,end_date)")
        # Historical snapshots stay unknown until the user supplies muscle roles.
        # This migration never guesses involvement or changes existing versions.
        for table in ("exercises", "templates", "sessions"):
            for row in con.execute(f"SELECT id,snapshot FROM {table}").fetchall():
                snapshot = json.loads(row["snapshot"])
                if table == "exercises":
                    snapshot.setdefault("muscle_roles", None)
                if table == "sessions":
                    snapshot.setdefault("source_plan_id", None)
                    snapshot.setdefault("plan_snapshot", None)
                for exercise in snapshot.get("exercises", []):
                    exercise.setdefault("muscle_roles", None)
                    for one in exercise.get("sets", []):
                        one.setdefault("target_reps", None)
                con.execute(f"UPDATE {table} SET snapshot=? WHERE id=?", (encode(snapshot), row["id"]))
        con.execute("INSERT INTO schema_migrations VALUES (?,?)", (3, now_iso()))

    def _migrate_setups(self, con):
        if con.execute("SELECT 1 FROM schema_migrations WHERE version=4").fetchone():
            return
        con.execute("""CREATE TABLE equipment(
            id TEXT PRIMARY KEY, name TEXT NOT NULL, archived INTEGER NOT NULL,
            version INTEGER NOT NULL, updated_at TEXT NOT NULL, snapshot TEXT NOT NULL)""")
        con.execute("""CREATE TABLE session_set_setups(
            session_id TEXT NOT NULL, set_id TEXT NOT NULL, equipment_id TEXT NOT NULL,
            equipment_name TEXT NOT NULL, confirmed INTEGER NOT NULL, snapshot TEXT NOT NULL,
            PRIMARY KEY(session_id,set_id),
            FOREIGN KEY(session_id,set_id) REFERENCES session_sets(session_id,id) ON DELETE CASCADE)""")
        con.execute("""CREATE VIEW completed_workout_setup_values AS
            SELECT s.session_id, s.set_id, s.exercise_id, s.exercise_name,
                   s.started_at, s.ended_at, s.weight, s.reps,
                   u.equipment_id, u.equipment_name, u.confirmed,
                   json_extract(j.value,'$.id') AS adjustment_id,
                   json_extract(j.value,'$.label') AS adjustment_label,
                   json_extract(j.value,'$.unit') AS unit,
                   json_extract(j.value,'$.value') AS value
            FROM completed_workout_sets s JOIN session_set_setups u
              ON u.session_id=s.session_id AND u.set_id=s.set_id,
              json_each(u.snapshot,'$.adjustments') j""")
        con.execute("INSERT INTO schema_migrations VALUES (?,?)", (4, now_iso()))

    def _migrate_weekly_plans(self, con):
        if con.execute("SELECT 1 FROM schema_migrations WHERE version=5").fetchone():
            return
        con.execute("""CREATE TABLE weekly_plans(
            id TEXT PRIMARY KEY, name TEXT NOT NULL, archived INTEGER NOT NULL,
            version INTEGER NOT NULL CHECK(version > 0), updated_at TEXT NOT NULL,
            snapshot TEXT NOT NULL)""")
        # Additive conversion only. Dated plans, historical sessions, their versions,
        # reporting rows and operation log remain byte-for-byte unchanged.
        weeks = {}
        for row in con.execute("SELECT snapshot FROM plans WHERE archived=0 ORDER BY date").fetchall():
            plan = json.loads(row[0])
            if not plan.get("exercises"):
                continue
            day = date.fromisoformat(plan["date"])
            week = (day - timedelta(days=day.weekday())).isoformat()
            folder = weeks.setdefault(week, {"id": "weekly-from-" + week, "name": "Weekly plan",
                "week_start": week, "phase_id": None, "slots": [], "notes": "", "archived": False,
                "pinned": False, "version": 1, "updated_at": now_iso()})
            template_id = "template-from-" + plan["id"]
            name = plan["name"]
            if re.fullmatch(r"\d{1,2} [A-Za-z]+ Workout", name):
                name = "Workout " + str(len(folder["slots"]) + 1)
            template = validate_entity("template", {"id": template_id, "name": name, "folder": "",
                "notes": plan.get("notes", ""), "exercises": plan["exercises"], "archived": False})
            template.update(version=1, updated_at=now_iso())
            if con.execute("SELECT 1 FROM templates WHERE id=?", (template_id,)).fetchone():
                raise RuntimeError("Weekly conversion found an existing reserved template ID; original records were preserved")
            self._write(con, "template", template)
            folder["slots"].append({"id": "day-" + plan["date"], "weekday": day.weekday(), "template_id": template_id})
        for week, folder in weeks.items():
            end = (date.fromisoformat(week) + timedelta(days=6)).isoformat()
            phases = con.execute("SELECT id FROM phases WHERE archived=0 AND start_date<=? AND end_date>=?", (week, end)).fetchall()
            if len(phases) == 1:
                folder["phase_id"] = phases[0]["id"]
            self._write(con, "weekly_plan", folder)
        con.execute("INSERT INTO schema_migrations VALUES (?,?)", (5, now_iso()))

    def _migrate_gyms(self, con):
        if con.execute("SELECT 1 FROM schema_migrations WHERE version=6").fetchone():
            return
        con.execute("CREATE TABLE gyms(id TEXT PRIMARY KEY, name TEXT NOT NULL, archived INTEGER NOT NULL, version INTEGER NOT NULL, updated_at TEXT NOT NULL, snapshot TEXT NOT NULL)")
        # Preserve equipment identity and all workout snapshots; extract only explicit gym prefixes.
        for row in con.execute("SELECT id,snapshot FROM equipment").fetchall():
            equipment = json.loads(row["snapshot"])
            parts = re.split(r"\s+[•·]\s+", equipment["name"], maxsplit=1)
            gym_id = None
            label = equipment["name"]
            if len(parts) == 2 and all(part.strip() for part in parts):
                gym_name, label = [part.strip() for part in parts]
                normalized = " ".join(gym_name.split()).casefold()
                gym_id = "gym-" + hashlib.sha256(normalized.encode()).hexdigest()[:24]
                if not con.execute("SELECT 1 FROM gyms WHERE id=?", (gym_id,)).fetchone():
                    gym = {"id": gym_id, "name": gym_name, "notes": "", "archived": False, "version": 1, "updated_at": now_iso()}
                    self._write(con, "gym", gym)
            equipment.setdefault("gym_id", gym_id)
            equipment.setdefault("label", label)
            con.execute("UPDATE equipment SET snapshot=? WHERE id=?", (encode(equipment), row["id"]))
        con.execute("INSERT INTO schema_migrations VALUES (?,?)", (6, now_iso()))

    @contextmanager
    def connect(self):
        con = sqlite3.connect(self.path, timeout=10)
        con.row_factory = sqlite3.Row
        con.execute("PRAGMA foreign_keys=ON")
        con.execute("PRAGMA busy_timeout=10000")
        try:
            with con:
                yield con
        finally:
            con.close()

    @contextmanager
    def transaction(self, write=False):
        with self.connect() as con:
            con.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield con

    def _record_mutation(self, con, values):
        con.execute("INSERT INTO mutation_log VALUES (?,?,?,?,?,?)", values)

    def save_import(self, con, batch_id, stamp, snapshot):
        con.execute("INSERT INTO history_imports VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET "
                    "updated_at=excluded.updated_at,snapshot=excluded.snapshot", (batch_id, stamp, snapshot))

    def state(self):
        with self.transaction() as con:
            result = {table: [json.loads(row[0]) for row in con.execute(f"SELECT snapshot FROM {table} ORDER BY id")] for table in KINDS.values()}
            from history_import import list_batches
            result["history_imports"] = list_batches(con)
            return result

    def completed_versions(self, *, sets=False):
        """One workspace snapshot. Include only the requested comparison fields."""
        with self.transaction() as con:
            fields = "id,version,snapshot" if sets else "id,version"
            rows = con.execute(f"SELECT {fields} FROM sessions WHERE status='completed' ORDER BY id")
            result = []
            for row in rows:
                item = {"id": row[0], "version": row[1]}
                if sets:
                    keys = ("id", "type", "weight", "reps", "duration", "distance", "completed")
                    item["exercises"] = [
                        {"id": ex["id"], "exercise_id": ex["exercise_id"],
                         "sets": [{k: s.get(k) for k in keys} for s in ex["sets"]]}
                        for ex in json.loads(row[2])["exercises"]]
                result.append(item)
            return result

    def health(self):
        with self.connect() as con:
            con.execute("SELECT 1").fetchone()
            return {"ok": True, "schema_version": SCHEMA_VERSION}

    def export(self):
        from history_import import list_batches
        with self.transaction() as con:
            result = {table: [json.loads(row[0]) for row in con.execute(f"SELECT snapshot FROM {table} ORDER BY id")] for table in KINDS.values()}
            result.update(format='workout-export', schema_version=SCHEMA_VERSION, exported_at=now_iso(), history_imports=list_batches(con, full=True))
            return result

    def backup(self, destination):
        destination = Path(destination).expanduser().resolve()
        if destination == self.path:
            raise ValueError("Backup must use a different destination")
        destination.parent.mkdir(parents=True, exist_ok=True)
        descriptor = os.open(destination, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        os.close(descriptor)
        target = sqlite3.connect(destination)
        try:
            with self.connect() as source, target:
                source.backup(target)
        finally:
            target.close()
        return destination

    def _has_completed_copy(self, con, current):
        if current["status"] != "completed":
            return False
        def instant(value):
            return datetime.fromisoformat(value.replace("Z", "+00:00"))
        start, end = instant(current["started_at"]), instant(current["ended_at"])
        signature = [x["exercise_id"] for x in current["exercises"]]
        # Narrow the candidate window in SQL before loading workout data.
        window = ("abs(extract(epoch FROM started_at::timestamptz-?::timestamptz))<=120" if self.postgres
                  else "abs(julianday(started_at)-julianday(?))*86400<=120.001")
        for row in con.execute("SELECT started_at,ended_at,snapshot FROM sessions WHERE status='completed' AND id<>? AND "+window,
                               (current["id"], current["started_at"])):
            other_start, other_end = instant(row[0]), instant(row[1])
            if start == other_start and end == other_end:
                return True
            if signature and abs(start-other_start) <= timedelta(minutes=2) and abs(end-other_end) <= timedelta(minutes=2):
                if signature == [x["exercise_id"] for x in json.loads(row[2])["exercises"]]:
                    return True
        return False

    def mutate(self, request, *, initial=False, review_duplicates=False):
        obj(request, {"op_id", "kind", "base_version", "entity", "mapping_format", "setup_format"}, "mutation")
        if "mapping_format" in request: integer(request["mapping_format"], "mapping write format", 2, 2)
        if "setup_format" in request: integer(request["setup_format"], "setup write format", 1, 1)
        op_id = ident(request.get("op_id"), "op_id")
        kind = choice(request.get("kind"), KINDS, "kind")
        base = integer(request.get("base_version"), "base_version", 0, 2**53 - 1)
        raw = request.get("entity")
        if initial:
            if not self.postgres or base != 0 or not op_id.startswith("initial-") or not isinstance(raw,dict):
                invalid("Invalid initial transfer")
            if raw.get("version") is None:
                raw = {**raw,"version":1}
        entity = validate_entity(kind, raw)
        # Hash the exact logical request, including client metadata. A retry must
        # send the same operation; it cannot quietly change a previously saved set.
        try:
            fingerprint = hashlib.sha256(encode(request).encode()).hexdigest()
        except (ValueError, TypeError):
            invalid("Mutation must contain finite JSON values")
        with self.transaction(write=True) as con:
            previous = con.execute("SELECT payload_hash,response FROM mutation_log WHERE op_id=?", (op_id,)).fetchone()
            if previous is not None:
                if previous["payload_hash"] != fingerprint:
                    raise APIError(409, "operation_reused", "This operation identifier was already used for different content")
                return {"entity": json.loads(previous["response"]), "replayed": True}
            row = con.execute(f"SELECT snapshot,version FROM {KINDS[kind]} WHERE id=?", (entity["id"],)).fetchone()
            current = json.loads(row["snapshot"]) if row else None
            if initial and current:
                # Identical snapshots can have different local revision numbers.
                if validate_entity(kind,current) == entity:
                    self._record_mutation(con,(op_id,fingerprint,kind,entity["id"],now_iso(),encode(current)))
                    return {"entity":current,"replayed":True}
            if base != (row["version"] if row else 0):
                raise APIError(409, "conflict", "This record changed on another device", kind=kind, id=entity["id"], current=current)
            if kind == "session" and current and entity["status"] == "discarded" and op_id.startswith("review-archive-"):
                # The account write lock also serializes opposite archive choices
                # from different devices. Recheck after replay and version checks.
                if not self._has_completed_copy(con, current):
                    raise APIError(409, "conflict", "The other completed workout changed. Review both versions.",
                                   kind=kind, id=entity["id"], current=current)
            if initial and kind == "session" and not (review_duplicates and op_id.startswith("initial-reviewed-")):
                # Older phones expect a 409. New phones also review small clock
                # differences when the ordered exercise list matches. Never
                # assign one workout's pending edits to another workout ID.
                other = con.execute("""SELECT snapshot FROM sessions WHERE id<>?
                    AND started_at::timestamptz=?::timestamptz
                    AND ended_at::timestamptz IS NOT DISTINCT FROM ?::timestamptz
                    AND status=? ORDER BY id LIMIT 1""", (entity["id"],entity["started_at"],entity["ended_at"],entity["status"])).fetchone()
                if not other and review_duplicates and entity["status"] == "completed" and entity["exercises"]:
                    signature = [x["exercise_id"] for x in entity["exercises"]]
                    for candidate in con.execute("""SELECT snapshot FROM sessions
                            WHERE id<>? AND status='completed'
                            AND abs(extract(epoch FROM started_at::timestamptz-?::timestamptz))<=120
                            AND abs(extract(epoch FROM ended_at::timestamptz-?::timestamptz))<=120
                            ORDER BY id""", (entity["id"],entity["started_at"],entity["ended_at"])):
                        if signature == [x["exercise_id"] for x in json.loads(candidate[0])["exercises"]]:
                            other = candidate
                            break
                if other:
                    details = dict(kind=kind, id=entity["id"], current=json.loads(other[0])) if review_duplicates else {}
                    raise APIError(409,"duplicate_candidate",
                                   "A different workout has similar times. Review "+entity["started_at"]+" before syncing.", **details)
            if not initial:
                guard_import_metadata(entity, current)
            if request.get("mapping_format") != 2: protect_layered_mappings(request["entity"], current)
            if request.get("setup_format") != 1: protect_setup_context(request["entity"], current)
            preserve_omitted_effort(entity, request["entity"], current)
            if kind in {"template", "weekly_plan"}:
                # Older clients must not accidentally restore a deletion marker.
                if current and current.get("deleted") and "deleted" not in request["entity"]:
                    entity["deleted"] = True
                if entity.get("deleted"):
                    entity.update(name="Deleted template" if kind == "template" else "Deleted weekly plan",
                                  notes="", archived=True, pinned=False)
                    if kind == "template":
                        entity.update(folder="", exercises=[])
                        entity.pop("adaptive", None)
                    else:
                        entity.update(week_start=None, phase_id=None, slots=[])
            if kind in {"gym", "equipment"} and not entity["archived"]:
                key = lambda value: " ".join(value.split()).casefold()
                table = KINDS[kind]
                for other_row in con.execute(f"SELECT snapshot FROM {table} WHERE NOT archived AND id<>?", (entity["id"],)):
                    other = json.loads(other_row[0])
                    duplicate = key(other["name"]) == key(entity["name"])
                    if kind == "equipment" and entity.get("gym_id") and other.get("gym_id") == entity["gym_id"]:
                        duplicate = duplicate or key(other.get("label", other["name"])) == key(entity["label"])
                    unchanged_existing = current and not current.get("archived") and key(current["name"]) == key(entity["name"]) and current.get("gym_id") == entity.get("gym_id") and current.get("label") == entity.get("label")
                    if duplicate and not unchanged_existing:
                        invalid("This equipment or gym already exists. Select the saved entry instead.")
            if kind == "equipment" and entity.get("gym_id"):
                if not con.execute("SELECT 1 FROM gyms WHERE id=? AND NOT archived", (entity["gym_id"],)).fetchone():
                    invalid("Choose a saved gym for this equipment")
            if kind == "session":
                if entity["source_plan_id"] is not None and entity["plan_snapshot"] is None:
                    invalid("A workout started from a plan must retain its plan snapshot")
                if entity["plan_snapshot"] is not None and entity["source_plan_id"] != entity["plan_snapshot"]["plan"]["id"]:
                    invalid("The source plan id must match its saved plan snapshot")
            if kind == "template" and entity.get("adaptive") and entity["exercises"]: invalid("Edit adaptive rules in the updated app")
            if kind == "template" and entity.get("adaptive") and (not current or entity["adaptive"] != current.get("adaptive")):
                for source_id in entity["adaptive"]["source_template_ids"]:
                    source = con.execute("SELECT snapshot FROM templates WHERE id=?", (source_id,)).fetchone()
                    source = json.loads(source[0]) if source else None
                    if not source or source.get("adaptive") or source.get("archived") or source.get("deleted") or not source.get("exercises"):
                        invalid("Choose available ordinary source templates with exercises")
            if kind == "template":
                # Freeze legacy plans before any library edit/archive/deletion.
                self._backfill_weekly_templates(con)
            if kind == "weekly_plan":
                previous_slots = {s["id"]: s for s in (current or {}).get("slots", [])}
                for slot in entity["slots"]:
                    if "template" in slot:
                        continue
                    previous_slot = previous_slots.get(slot["id"], {})
                    same_source = previous_slot.get("template_id") == slot["template_id"]
                    template = previous_slot.get("template") if same_source else None
                    template = template or self._weekly_template(con, slot["template_id"])
                    if template is not None:
                        slot["template"] = template
                    elif not same_source:
                        invalid("Choose or create a workout for every new placement")
                if entity["phase_id"] is not None and not con.execute("SELECT 1 FROM phases WHERE id=?", (entity["phase_id"],)).fetchone():
                    invalid("Choose a saved programming phase")
            if kind == "phase" and not entity["archived"]:
                overlap = con.execute("SELECT id FROM phases WHERE id<>? AND NOT archived AND start_date<=? AND end_date>=? LIMIT 1", (entity["id"], entity["end_date"], entity["start_date"])).fetchone()
                if overlap:
                    invalid("Phase dates overlap another active phase; adjust the dates first")
            entity.update(version=max(1,raw.get("version",1)) if initial else base+1, updated_at=now_iso())
            self._write(con, kind, entity)
            self._record_mutation(con, (op_id, fingerprint, kind, entity["id"], entity["updated_at"], encode(entity)))
            return {"entity": entity, "replayed": False}

    def _write(self, con, kind, entity):
        columns = {
            "exercise": ("id", "name", "body_part", "category", "measurement", "archived", "version", "updated_at"),
            "template": ("id", "name", "folder", "archived", "version", "updated_at"),
            "session": ("id", "name", "template_id", "started_at", "ended_at", "status", "version", "updated_at"),
            "plan": ("id", "name", "date", "archived", "version", "updated_at"),
            "phase": ("id", "name", "start_date", "end_date", "archived", "version", "updated_at"),
            "equipment": ("id", "name", "archived", "version", "updated_at"),
            "gym": ("id", "name", "archived", "version", "updated_at"),
            "bodyweight": ("id", "name", "date", "weight_kg", "archived", "version", "updated_at"),
            "weekly_plan": ("id", "name", "archived", "version", "updated_at"),
        }[kind]
        cols = (*columns, "snapshot")
        update = ",".join(f"{name}=excluded.{name}" for name in cols if name != "id")
        sql = f"INSERT INTO {KINDS[kind]} ({','.join(cols)}) VALUES ({','.join('?' for _ in cols)}) ON CONFLICT(id) DO UPDATE SET {update}"
        con.execute(sql, (*[entity[name] for name in columns], encode(entity)))
        if kind == "session":
            con.execute("DELETE FROM session_exercises WHERE session_id=?", (entity["id"],))
            for position, exercise in enumerate(entity["exercises"]):
                con.execute("INSERT INTO session_exercises VALUES (?,?,?,?,?,?,?,?,?,?,?)", (entity["id"], exercise["id"], exercise["exercise_id"], position, exercise["name"], exercise["body_part"], exercise["category"], exercise["measurement"], exercise["notes"], exercise["rest_seconds"], exercise["superset_id"]))
                for set_position, one in enumerate(exercise["sets"]):
                    actual, target = one.get("effort") or {}, one.get("target_effort") or {}
                    con.execute("""INSERT INTO session_sets
                        (session_id,exercise_instance_id,id,position,type,weight,reps,duration,distance,completed,completed_at,
                         effort_scale,effort_value,target_effort_scale,target_effort_value)
                        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                        (entity["id"], exercise["id"], one["id"], set_position, one["type"], one["weight"], one["reps"], one["duration"], one["distance"], one["completed"], one["completed_at"],
                         actual.get("scale"), actual.get("value"), target.get("scale"), target.get("value")))

                    setup = one.get("setup")
                    if setup is not None:
                        con.execute("INSERT INTO session_set_setups VALUES (?,?,?,?,?,?)",
                                    (entity["id"], one["id"], setup["equipment_id"], setup["equipment_name"], setup["confirmed"], encode(setup)))
