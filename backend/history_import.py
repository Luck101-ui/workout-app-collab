"""Strong CSV history import. Preview is read-only; commit/review/undo are atomic.
Original source text and decisions are retained separately from workout snapshots.
"""
import csv
import hashlib
import io
import json
import math
import re
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

MAX_FILE = 5 * 1024 * 1024
RULES_VERSION = 'exercise-import-4'
REQUIRED = ['Date', 'Workout Name', 'Duration', 'Exercise Name', 'Set Order', 'Weight', 'Reps', 'Distance', 'Seconds']
HEADERS = REQUIRED + ['Notes', 'Workout Notes', 'RPE']


def digest(value):
    return hashlib.sha256((value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))).encode()).hexdigest()


def normal(value):
    return re.sub(r'[^a-z0-9]+', ' ', value.casefold().replace('dumbell', 'dumbbell')).strip()


def error(message, status=400):
    from database import APIError
    raise APIError(status, 'import_review', message)


def numeric(value, label, row):
    if value.strip() == '':
        return None
    try:
        result = float(value)
        if not math.isfinite(result) or result < 0:
            raise ValueError()
        return result
    except (TypeError, ValueError):
        error(f'Row {row}: {label} must be a non-negative number or blank.')


def duration(value):
    m = re.fullmatch(r'\s*(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s\s*)?', value)
    if not m or not value.strip():
        return None
    return sum(int(x or 0) * factor for x, factor in zip(m.groups(), [3600, 60, 1]))


def parse(text):
    if not isinstance(text, str) or len(text.encode()) > MAX_FILE or '\x00' in text:
        error('Choose a UTF-8 Strong CSV smaller than 5 MB.')
    reader = csv.reader(io.StringIO(text.lstrip('\ufeff'), newline=''), strict=True)
    try:
        header = next(reader)
        if len(header) != len(set(header)) or any(x not in header for x in REQUIRED):
            error('This does not have the required Strong CSV columns. Export workout data from Strong.')
        rows, workouts, names = [], {}, {}
        for index, values in enumerate(reader, 2):
            if not values:
                continue
            if len(values) != len(header):
                error(f'Row {index}: inconsistent CSV columns.')
            r = dict(zip(header, values))
            for key in HEADERS:
                r.setdefault(key, '')
            if not r['Exercise Name'].strip() or not r['Workout Name'].strip():
                error(f'Row {index}: an exercise or workout name is missing.')
            if any(len(r[key]) > 200 for key in ['Exercise Name', 'Workout Name']):
                error(f'Row {index}: exercise and workout names must be at most 200 characters.')
            try:
                datetime.strptime(r['Date'], '%Y-%m-%d %H:%M:%S')
            except ValueError:
                error(f'Row {index}: unsupported date. Expected YYYY-MM-DD HH:MM:SS.')
            if not re.fullmatch(r'[1-9]\d*|W|D|F|Rest Timer', r['Set Order']):
                error(f'Row {index}: unknown set marker {r["Set Order"]!r}.')
            r['_row'] = index
            r['_values'] = {k: numeric(r[k], k, index) for k in ['Weight', 'Reps', 'Distance', 'Seconds', 'RPE']}
            for key in ['Reps', 'Seconds']:
                v = r['_values'][key]
                if v is not None and not v.is_integer():
                    error(f'Row {index}: {key} must be a whole number.')
            rpe = r['_values']['RPE']
            if rpe is not None and (not 1 <= rpe <= 10 or rpe * 2 % 1):
                error(f'Row {index}: RPE must be between 1 and 10 in half steps.')
            rows.append(r)
            identity = (r['Date'], r['Workout Name'])
            w = workouts.setdefault(identity, {'date': r['Date'], 'name': r['Workout Name'], 'duration': r['Duration'], 'rows': []})
            if w['duration'] != r['Duration']:
                error(f'Row {index}: this workout has conflicting durations.')
            w['rows'].append(r)
            names.setdefault(r['Exercise Name'], []).append(r)
            if len(rows) > 50000 or len(workouts) > 5000 or len(names) > 2000:
                error('This file exceeds the import limit (50,000 rows, 5,000 workouts or 2,000 exercises). Split the export by date.')
        if not rows:
            error('The file has no workout rows.')
    except (csv.Error, StopIteration):
        error('The CSV is incomplete or has invalid quoting.')
    for w in workouts.values():
        # No row numbers: overlapping exports still identify the same workout.
        w['key'] = digest([[r[k] for k in HEADERS] for r in w['rows']])
    return {'rows': rows, 'workouts': list(workouts.values()), 'names': names, 'hash': digest(text), 'header': header}


def inferred(rows):
    rows = [r for r in rows if r['Set Order'] != 'Rest Timer']
    if any((r['_values']['Reps'] or 0) > 0 for r in rows):
        return 'weight_reps' if any((r['_values']['Weight'] or 0) > 0 for r in rows) else 'reps'
    if any((r['_values']['Distance'] or 0) > 0 for r in rows):
        return 'distance_duration'
    return 'duration' if any((r['_values']['Seconds'] or 0) > 0 for r in rows) else 'weight_reps'


def zone(value):
    if re.fullmatch(r'[+-]\d{2}:\d{2}', value or ''):
        hours, minutes = map(int, value[1:].split(':'))
        if hours > 14 or minutes > 59 or hours == 14 and minutes:
            error('UTC offset must be within −14:00 and +14:00.')
        return timezone((1 if value[0] == '+' else -1) * timedelta(hours=hours, minutes=minutes))
    try:
        return ZoneInfo(value)
    except (ZoneInfoNotFoundError, ValueError, TypeError):
        error('Choose a valid timezone, such as Australia/Perth, or an offset such as +08:00.')


def timestamp(local, value):
    naive = datetime.strptime(local, '%Y-%m-%d %H:%M:%S')
    tz = zone(value)
    first, second = naive.replace(tzinfo=tz, fold=0), naive.replace(tzinfo=tz, fold=1)
    if first.utcoffset() != second.utcoffset() or first.astimezone(timezone.utc).astimezone(tz).replace(tzinfo=None) != naive:
        error(f'{local} is ambiguous or invalid in {value}. Set an explicit UTC offset for this workout.')
    return first.astimezone(timezone.utc)


def iso(value):
    return value.isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def options_clean(value):
    value = value or {}
    if not isinstance(value, dict):
        error('Invalid import options.')
    result = {'weight_unit': value.get('weight_unit', 'unknown'), 'distance_unit': value.get('distance_unit', 'unknown'), 'timezone': value.get('timezone', 'unknown'), 'display_timezone': value.get('display_timezone', 'Australia/Perth'), 'duration_policy': value.get('duration_policy', 'review')}
    if result['weight_unit'] not in ['kg', 'lb', 'unknown'] or result['distance_unit'] not in ['km', 'mi', 'unknown']:
        error('Choose known units or Unknown.')
    if result['duration_policy'] not in ['review', 'ignore']:
        error('Choose Review durations or Leave durations unknown.')
    zone(result['display_timezone'])
    if result['timezone'] != 'unknown':
        zone(result['timezone'])
    return result


def decision_clean(value, names, library):
    from database import MEASUREMENTS, string, validate_muscle_parent
    if value is not None and not isinstance(value, dict):
        error('Invalid exercise decisions.')
    result = {}
    for name in names:
        d = (value or {}).get(name) or {}
        if not isinstance(d, dict):
            error('Invalid exercise decision.')
        action = d.get('action', 'defer')
        if action not in ['defer', 'map', 'create', 'skip']:
            error('Choose Match, Create, Keep unresolved or Exclude.')
        target = library.get(d.get('target_id')) if action == 'map' else None
        if action == 'map' and (not target or target.get('archived')):
            error(f'{name}: choose an available exercise.')
        measurement = target['measurement'] if target else d.get('measurement', inferred(names[name]))
        if measurement not in MEASUREMENTS:
            error('Choose a valid measurement type.')
        weight_mode = d.get('weight_mode', 'unknown')
        if weight_mode not in ['unknown', 'logged_load', 'per_implement', 'total_load', 'bodyweight_only', 'added_load', 'assistance']:
            error('Choose how the source weight was recorded.')
        laterality = d.get('laterality', 'unspecified')
        if laterality not in ['unspecified', 'unilateral', 'bilateral', 'alternating']:
            error('Choose an execution mode.')
        comparison = bool(d.get('comparison')) and action in ['map', 'create']
        if comparison and weight_mode == 'unknown' and measurement in ['weight_reps', 'weighted_bodyweight', 'assisted_bodyweight']:
            error(f'{name}: confirm what the load means before including performance comparisons.')
        if comparison and measurement == 'reps' and any((r['_values']['Weight'] or 0) > 0 for r in names[name]) and weight_mode != 'bodyweight_only':
            error(f'{name}: source weights are present. Confirm bodyweight-only logging or choose a weighted exercise.')
        if measurement == 'weight_reps' and weight_mode in ['bodyweight_only', 'added_load', 'assistance']:
            error(f'{name}: choose a bodyweight/assisted measurement instead of ordinary weight and reps.')
        if comparison and measurement == 'weighted_bodyweight' and weight_mode != 'added_load':
            error(f'{name}: added weight must exclude bodyweight before comparing.')
        if comparison and measurement == 'assisted_bodyweight' and weight_mode != 'assistance':
            error(f'{name}: confirm that the source records assistance weight before comparing.')
        result[name] = {'action': action, 'target_id': target['id'] if target else None, 'name': string(d.get('name', name), 'exercise name', 200, empty=False), 'measurement': measurement, 'body_part': string(d.get('body_part', 'Other'), 'body region', 80, empty=False), 'category': string(d.get('category', 'Other'), 'equipment category', 80, empty=False), 'weight_mode': weight_mode, 'weight_unit': d.get('weight_unit', ''), 'comparison': comparison, 'laterality': laterality, 'reps_convention': d.get('reps_convention', 'unspecified'), 'variant_note': string(d.get('variant_note', ''), 'variant / setup details', 1000), 'note': string(d.get('note', ''), 'mapping explanation', 1000)}
        if action == 'create' and 'muscle_parent_id' in d:
            result[name]['muscle_parent_id'] = validate_muscle_parent(d['muscle_parent_id'])
        from import_matcher import source_variation
        result[name]['variation'] = string(d.get('variation', source_variation(name)), 'recorded variation', 160)
        result[name]['load_review'] = action in ['map','create'] and measurement == 'reps' and weight_mode != 'bodyweight_only' and any((r['_values']['Weight'] or 0) > 0 for r in names[name] if r['Set Order'] != 'Rest Timer')
        for key,limit in [('match_reason',300),('matcher_version',80),('identity_key',80)]:
            result[name][key]=string(d.get(key,''),key,limit)
        origin=d.get('match_origin','manual' if action!='defer' else 'unreviewed')
        if origin not in ['manual','automatic','unreviewed']:error('Invalid matching origin.')
        result[name]['match_origin']=origin
        if type(d.get('keep_unresolved',False)) is not bool:error('Invalid unresolved preference.')
        result[name]['keep_unresolved']=d.get('keep_unresolved',False)
        if result[name]['identity_key'] and not re.fullmatch(r'auto-[a-f0-9]{32}',result[name]['identity_key']):error('Invalid custom identity.')
        if result[name]['weight_unit'] not in ['', 'unknown', 'kg', 'lb']:
            error('Choose valid exercise units.')
        if result[name]['reps_convention'] not in ['unspecified', 'per_side', 'total']:
            error('Choose the repetition convention.')
    return result


def suggestions(parsed, exercises, batches):
    from import_matcher import suggest
    matches={x['name']:x for x in suggest(parsed,exercises,batches)}
    return [{**matches[name], 'sets':sum(r['Set Order']!='Rest Timer' for r in rows), 'workouts':len({r['Date'] for r in rows}), 'measurement':inferred(rows), 'sample_rows':[{k:r[k] for k in ['_row','Date','Set Order','Weight','Reps','Distance','Seconds','Notes']} for r in rows if r['Set Order']!='Rest Timer'][:5]} for name,rows in parsed['names'].items()]


def construct(parsed, options, decisions, overrides, batch_id, existing, previous=None):
    """Build fresh import projections; never infer anatomy, setup or a missing unit."""
    from database import validate_entity
    library = {e['id']: e for e in existing['exercises']}
    decisions = decision_clean(decisions, parsed['names'], library)
    shared={}
    for d in decisions.values():
        if d['action']=='create' and d.get('identity_key'):
            definition=tuple(d[k] for k in ['name','measurement','category','body_part'])
            key=d['identity_key']
            if key in shared and shared[key]!=definition:error('Shared custom names have different definitions. Give the changed exercise its own identity.')
            shared[key]=definition
    options = options_clean(options)
    overrides = overrides or {}
    if not isinstance(overrides, dict) or len(json.dumps(overrides)) > 2 * 1024 * 1024:
        error('Invalid import corrections.')
    previous_ids = set(previous.get('session_versions', {})) if previous else set()
    current = [s for s in existing['sessions'] if s['status'] == 'completed' and s['id'] not in previous_ids]
    fingerprints = {s.get('import_source', {}).get('workout_key') for s in current}
    starts = [datetime.fromisoformat(s['started_at'].replace('Z', '+00:00')) for s in current]
    exercises, sessions, reports = {}, [], []
    for w in parsed['workouts']:
        edit = overrides.get(w['key'], {})
        if not isinstance(edit, dict):
            error('Invalid workout correction.')
        if not isinstance(edit.get('rows', {}), dict):
            error('Invalid set corrections.')
        source_zone = edit.get('timezone') or options['timezone']
        date_known = source_zone != 'unknown'
        local = edit.get('date') or w['date']
        try:
            start = timestamp(local, source_zone if date_known else options['display_timezone'])
        except ValueError:
            error('Use YYYY-MM-DD HH:MM:SS for a corrected workout date.')
        duplicate = w['key'] in fingerprints
        overlap = any(abs((start - t).total_seconds()) < 60 for t in starts)
        skipped = duplicate or edit.get('exclude', False) or (overlap and not edit.get('allow_overlap', False))
        duration_raw = duration(w['duration'])
        seconds = edit.get('duration_seconds', duration_raw)
        if seconds is not None and (not isinstance(seconds, (float, int)) or isinstance(seconds, bool) or not math.isfinite(seconds) or not 0 <= seconds <= 31536000):
            error('Workout duration must be non-negative seconds or blank.')
        longest_set = max((r['_values']['Seconds'] or 0 for r in w['rows'] if r['Set Order'] != 'Rest Timer'), default=0)
        duration_known = date_known and options['duration_policy'] != 'ignore' and seconds is not None and ((300 <= seconds <= 21600 and seconds >= longest_set) or edit.get('confirm_duration') is True)
        issues = []
        if not date_known:
            issues.append('Timezone unconfirmed; date displayed using ' + options['display_timezone'])
        if not duration_known:
            issues.append('Duration excluded from time totals')
        if duplicate:
            issues.append('Already imported; skipped')
        elif overlap and not edit.get('allow_overlap'):
            issues.append('Possible existing workout; skipped until reviewed')
        unit = edit.get('weight_unit') or options['weight_unit']
        distance_unit = edit.get('distance_unit') or options['distance_unit']
        if unit not in ['kg', 'lb', 'unknown'] or distance_unit not in ['km', 'mi', 'unknown']:
            error('Choose valid workout units.')
        blocks, block, last_order = [], None, 0
        for r in w['rows']:
            name, marker = r['Exercise Name'], r['Set Order']
            if marker == 'Rest Timer':
                continue
            n = int(marker) if marker.isdigit() else None
            # A restarted numeric sequence or a new exercise note starts a new instance.
            if block is None or block['name'] != name or n is not None and n <= last_order or r['Notes'].strip() and block['rows']:
                block = {'name': name, 'rows': []}
                blocks.append(block)
                last_order = 0
            block['rows'].append(r)
            if n is not None:
                last_order = n
        instances, uncertain_rows, zero_rows = [], 0, 0
        for pos, block in enumerate(blocks):
            name = block['name']; d = decisions[name]
            if d['action'] == 'skip':
                continue
            exid = d['target_id'] if d['action'] == 'map' else 'strong-ex-' + digest([batch_id, (d.get('identity_key') if d['action']=='create' else None) or name])[:32]
            target = library.get(exid)
            if d['action'] != 'map':
                exercise = {'id': exid, 'name': d['name'] if d['action'] == 'create' else name, 'body_part': d['body_part'], 'category': d['category'], 'measurement': d['measurement'], 'notes': d['variant_note'], 'archived': d['action'] == 'defer', 'muscle_roles': None, 'import_source': {'batch_id': batch_id, 'source_name': name, 'status': d['action']}}
                if d['action'] == 'create' and 'muscle_parent_id' in d:
                    exercise['muscle_parent_id'] = d['muscle_parent_id']
                exercises[exid] = validate_entity('exercise', exercise)
                target = exercises[exid]
            measurement = target['measurement']
            instance = {'id': 'strong-e-' + digest([w['key'], pos])[:32], 'exercise_id': exid, 'name': target['name'], 'body_part': target['body_part'], 'category': target['category'], 'measurement': measurement, 'notes': '\n'.join(dict.fromkeys(r['Notes'] for r in block['rows'] if r['Notes'].strip())), 'rest_seconds': 0, 'superset_id': None, 'sets': [], 'muscle_roles': None, 'muscle_attribution': None, 'setup': None, 'import_source': {'batch_id': batch_id, 'source_name': name, 'status': d['action'], 'comparison': d['comparison'], 'definition': {k: d[k] for k in ['weight_mode', 'laterality', 'reps_convention', 'variant_note', 'load_review', 'variation']}}}
            if d['variation']:
                instance['setup'] = {'equipment_id':'execution-only','equipment_name':'Technique only','adjustments':[],'confirmed':False,'context_only':True,'execution':{'style':'custom','label':d['variation']},'mapping_policy':'default'}
            for r in block['rows']:
                row_edit = edit.get('rows', {}).get(str(r['_row']), {})
                if not isinstance(row_edit, dict):
                    error('Invalid set correction.')
                if row_edit.get('exclude'):
                    continue
                ru = row_edit.get('weight_unit') or edit.get('weight_unit') or d.get('weight_unit') or options['weight_unit']
                du = row_edit.get('distance_unit') or distance_unit
                if ru not in ['kg', 'lb', 'unknown'] or du not in ['km', 'mi', 'unknown']:
                    error('Choose valid row units.')
                v = dict(r['_values'])
                for field, column in [('weight', 'Weight'), ('reps', 'Reps'), ('seconds', 'Seconds'), ('distance', 'Distance'), ('rpe', 'RPE')]:
                    if field in row_edit:
                        v[column] = numeric(str(row_edit[field]), column, r['_row'])
                weight = v['Weight']; distance = v['Distance']
                weight = weight * (0.45359237 if ru == 'lb' else 1) if weight is not None and ru != 'unknown' else None
                distance = distance * (1.609344 if du == 'mi' else 1) if distance is not None and du != 'unknown' else None
                if d['weight_mode'] == 'bodyweight_only':
                    weight = 0
                if d['load_review']:
                    weight = None  # Preserve the raw number; do not treat height/bodyweight/unknown as external load.
                needs_weight = measurement in ['weight_reps', 'weighted_bodyweight', 'assisted_bodyweight']
                needs_distance = measurement == 'distance_duration'
                uncertain = d['load_review'] or (needs_weight and weight is None) or (needs_distance and distance is None)
                positive = (v['Seconds'] or 0) > 0 if measurement in ['duration', 'distance_duration'] else (v['Reps'] or 0) > 0
                if needs_distance and distance == 0:
                    positive = False
                if not positive:
                    zero_rows += 1
                if uncertain:
                    uncertain_rows += 1
                source = {'batch_id': batch_id, 'row': r['_row'], 'weight_raw': str(v['Weight']) if 'weight' in row_edit else r['Weight'], 'weight_unit': ru, 'distance_raw': str(v['Distance']) if 'distance' in row_edit else r['Distance'], 'distance_unit': du, 'uncertain': bool(uncertain)}
                instance['sets'].append({'id': 'strong-s-' + digest([w['key'], r['_row'] - w['rows'][0]['_row']])[:32], 'type': {'W': 'warmup', 'D': 'drop', 'F': 'failure'}.get(r['Set Order'], 'normal'), 'weight': weight, 'reps': v['Reps'], 'duration': v['Seconds'], 'distance': distance, 'completed': positive, 'completed_at': None, 'effort': {'scale': 'rpe', 'value': v['RPE']} if v['RPE'] is not None else None, 'target_effort': None, 'setup': json.loads(json.dumps(instance['setup'])), 'import_source': source})
            if instance['sets']:
                instances.append(instance)
        if uncertain_rows:
            issues.append(f'{uncertain_rows} sets have unknown units or missing measurements')
        if zero_rows:
            issues.append(f'{zero_rows} zero-rep / empty sets retained outside completed-set totals')
        if any(e['import_source']['status'] == 'defer' for e in instances):
            issues.append('Exercise identities need review')
        if not instances:
            skipped = True
            issues.append('No included exercise sets')
        report = {'key': w['key'], 'date': w['date'], 'name': w['name'], 'duration': w['duration'], 'sets': sum(len(e['sets']) for e in instances), 'issues': issues, 'skipped': bool(skipped), 'duplicate': duplicate, 'overlap': bool(overlap), 'unknown_units': uncertain_rows, 'zero_sets': zero_rows, 'date_known': date_known, 'duration_known': duration_known}
        reports.append(report)
        if skipped:
            continue
        metadata = {'batch_id': batch_id, 'source': 'strong', 'workout_key': w['key'], 'source_date': w['date'], 'source_duration': w['duration'], 'date_confirmed': date_known, 'duration_confirmed': duration_known, 'issues': issues, 'rules_version': RULES_VERSION}
        session = {'id': 'strong-w-' + digest([batch_id, w['key']])[:32], 'name': w['name'], 'template_id': None, 'status': 'completed', 'started_at': iso(start), 'ended_at': iso(start + timedelta(seconds=seconds if duration_known else 0)), 'notes': '\n'.join(dict.fromkeys(r['Workout Notes'] for r in w['rows'] if r['Workout Notes'].strip())), 'exercises': instances, 'import_source': metadata}
        sessions.append(validate_entity('session', session))
    used = {e['exercise_id'] for s in sessions for e in s['exercises']}
    exercises = [e for key, e in exercises.items() if key in used]
    counts = {'workouts': len(sessions), 'sets': sum(sum(len(e['sets']) for e in s['exercises']) for s in sessions), 'rest_rows': sum(r['Set Order'] == 'Rest Timer' for r in parsed['rows']), 'source_rows': len(parsed['rows']), 'source_workouts': len(parsed['workouts']), 'exercise_names': len(parsed['names']), 'unresolved_exercises': sum(d['action'] == 'defer' for d in decisions.values()), 'load_review_exercises': sum(d['load_review'] for d in decisions.values()), 'excluded_exercises': sum(d['action'] == 'skip' for d in decisions.values()), 'comparison_exercises': sum(d['comparison'] for d in decisions.values()), 'skipped_workouts': sum(r['skipped'] for r in reports), 'workouts_with_issues': sum(bool(r['issues']) and not r['skipped'] for r in reports), 'unknown_unit_sets': sum(r['unknown_units'] for r in reports if not r['skipped']), 'unknown_dates': sum(not r['date_known'] for r in reports if not r['skipped'])}
    return {'options': options, 'decisions': decisions, 'exercises': exercises, 'sessions': sessions, 'workouts': reports, 'counts': counts}


def summary(batch):
    return {k: batch[k] for k in ['id', 'name', 'status', 'version', 'created_at', 'updated_at', 'counts', 'rules_version']}


def list_batches(con, full=False):
    items = [json.loads(r[0]) for r in con.execute('SELECT snapshot FROM history_imports ORDER BY updated_at DESC')]
    return items if full else [summary(x) for x in items]


def get_batch(con, ident):
    row = con.execute('SELECT snapshot FROM history_imports WHERE id=?', (ident,)).fetchone()
    if not row:
        error('Import not found.', 404)
    return json.loads(row[0])


def state_at(con):
    return {k: [json.loads(r[0]) for r in con.execute('SELECT snapshot FROM ' + k)] for k in ['exercises', 'sessions']}


def handle(db, payload):
    from database import now_iso, encode
    if not isinstance(payload, dict):
        error('Send an import request.')
    action = payload.get('action')
    if action not in ['preview', 'commit', 'review', 'undo', 'detail']:
        error('Unknown import action.')
    with db.connect() as con:
        con.execute('BEGIN IMMEDIATE' if action in ['commit', 'review', 'undo'] else 'BEGIN')
        old = get_batch(con, payload.get('batch_id')) if payload.get('batch_id') else None
        if action == 'detail':
            if not old:
                error('Choose an import.')
            return {'batch': old}
        if action in ['review', 'undo']:
            if not old or old['status'] != 'imported' or payload.get('version') != old['version']:
                error('This import changed. Reopen it before saving.', 409)
        if action == 'undo':
            changed = []
            for sid, version in old['session_versions'].items():
                row = con.execute('SELECT snapshot,version FROM sessions WHERE id=?', (sid,)).fetchone()
                if row and row['version'] != version:
                    error('An imported workout was edited outside this review. Undo is stopped to preserve those edits.', 409)
                if row:
                    session = json.loads(row['snapshot']); session.update(status='discarded', version=version+1, updated_at=now_iso()); db._write(con, 'session', session); changed.append(sid)
            old.update(status='undone', version=old['version']+1, updated_at=now_iso())
            con.execute('UPDATE history_imports SET snapshot=?,updated_at=? WHERE id=?', (encode(old), old['updated_at'], old['id']))
            return {'batch': summary(old), 'undone_workouts': len(changed)}
        if old and old['status'] != 'imported':
            error('This import was undone. Choose the CSV again to start a new import.')
        text = old['source_text'] if old else payload.get('text')
        parsed = parse(text)
        existing = state_at(con)
        # Exact same export retries are safe even after a lost response.
        if action == 'commit':
            for b in list_batches(con, True):
                if b['file_hash'] == parsed['hash'] and b['status'] == 'imported':
                    return {'batch': summary(b), 'replayed': True}
        import_id = old['id'] if old else 'strong-' + parsed['hash'][:32] + '-' + digest(payload.get('request_id', 'preview'))[:8]
        selected=payload.get('decisions', old['decisions'] if old else {})
        if selected is not None and not isinstance(selected,dict):error('Invalid exercise decisions.')
        if any(not isinstance(d,dict) for d in (selected or {}).values()):error('Invalid exercise decision.')
        matches=suggestions(parsed,existing['exercises'],list_batches(con,True))
        if type(payload.get('auto_match',False)) is not bool:error('Choose whether to match automatically.')
        applied=[]
        if payload.get('auto_match'):
            from import_matcher import apply
            selected,applied=apply(selected,matches)
        result = construct(parsed, payload.get('options', old['options'] if old else {}), selected, payload.get('overrides', old['overrides'] if old else {}), import_id, existing, old)
        groups={}
        for name,d in result['decisions'].items():
            if d['action'] in ['map','create']:groups.setdefault(d['target_id'] or d.get('identity_key') or name,[]).append(name)
        matching={'applied':len(applied),'automatic':sum(d['match_origin']=='automatic' and d['action'] in ['map','create'] for d in result['decisions'].values()),'remaining':result['counts']['unresolved_exercises'],'load_review':result['counts']['load_review_exercises'],'groups':[names for names in groups.values() if len(names)>1]}

        if action == 'preview':
            return {'counts': result['counts'], 'workouts': result['workouts'], 'exercises': matches, 'matching':matching, 'options': result['options'], 'decisions': result['decisions'], 'file_hash': parsed['hash'], 'rules_version': RULES_VERSION}
        if not result['sessions']:
            error('There are no new included workouts. Check duplicates and exclusions.')
        if old:
            for sid, version in old['session_versions'].items():
                row = con.execute('SELECT version FROM sessions WHERE id=?', (sid,)).fetchone()
                if not row or row['version'] != version:
                    error('An imported workout was edited outside this review. Review changes are stopped to preserve those edits.', 409)
        now = now_iso(); versions = {}; exercise_versions = {}
        for exercise in result['exercises']:
            row = con.execute('SELECT snapshot,version FROM exercises WHERE id=?', (exercise['id'],)).fetchone()
            if not row:
                exercise.update(version=1, updated_at=now); db._write(con, 'exercise', exercise)
                exercise_versions[exercise['id']] = 1
            else:
                saved = json.loads(row['snapshot'])
                changed = any(exercise[k] != saved[k] for k in ['name', 'measurement', 'category', 'body_part', 'notes', 'archived'])
                if changed and exercise['import_source']['status'] == 'create':
                    expected = (old or {}).get('exercise_versions', {}).get(exercise['id'])
                    if expected != row['version']:
                        error('A created exercise was edited in the library. Match to that library exercise to preserve its newer definition.', 409)
                    for field in ['disciplines','discipline_roles','muscle_parent_id','muscle_roles','movement_family','muscle_attribution','mapping_review','setup_mappings','mapping_history','default_setup']:
                        if field in saved: exercise[field] = saved[field]
                    exercise.update(version=row['version']+1, updated_at=now); db._write(con, 'exercise', exercise)
                    exercise_versions[exercise['id']] = exercise['version']
                else:
                    exercise_versions[exercise['id']] = (old or {}).get('exercise_versions', {}).get(exercise['id'], row['version'])
        for session in result['sessions']:
            row = con.execute('SELECT version FROM sessions WHERE id=?', (session['id'],)).fetchone()
            if row and not old:
                error('This import identifier already exists. Reopen Import & export.', 409)
            session.update(version=(row['version'] if row else 0)+1, updated_at=now); db._write(con, 'session', session); versions[session['id']] = session['version']
        if old:
            for sid, version in old['session_versions'].items():
                if sid not in versions:
                    row = con.execute('SELECT snapshot FROM sessions WHERE id=?', (sid,)).fetchone(); session = json.loads(row[0]); session.update(status='discarded', version=version+1, updated_at=now); db._write(con, 'session', session); versions[sid] = session['version']
        batch = {'id': import_id, 'name': old['name'] if old else str(payload.get('name', 'Strong CSV'))[:200], 'source': 'strong', 'source_text': text, 'file_hash': parsed['hash'], 'status': 'imported', 'version': old['version']+1 if old else 1, 'created_at': old['created_at'] if old else now, 'updated_at': now, 'rules_version': RULES_VERSION, 'options': result['options'], 'decisions': result['decisions'], 'overrides': payload.get('overrides', old['overrides'] if old else {}), 'counts': result['counts'], 'session_versions': versions, 'exercise_versions': exercise_versions, 'decision_history': (old.get('decision_history', []) + [{'at': now, 'options': old['options'], 'decisions': old['decisions'], 'overrides': old['overrides']}] if old else [])}
        con.execute('INSERT INTO history_imports VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at,snapshot=excluded.snapshot', (import_id, now, encode(batch)))
        return {'batch': summary(batch), 'replayed': False}
