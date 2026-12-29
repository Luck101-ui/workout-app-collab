"""Deterministic Strong identity matching. No network, unit or anatomy inference."""
import hashlib
import json
import re
from pathlib import Path
VERSION = 'strong-matcher-4'
LOAD_REVIEW = 'Recorded number needs interpretation before using it with a reps-only definition.'

def normalize(value):
    text = re.sub(r'[^a-z0-9]+', ' ', str(value).casefold()).strip()
    for old,new in [('dumbells','dumbbell'),('dumbbells','dumbbell'),('dumbell','dumbbell'),('triceps','tricep'),('biceps','bicep'),('pull down','pulldown'),('push down','pushdown'),('over head','overhead'),('one arm','single arm'),('one leg','single leg'),('skullcrusher','skull crusher'),('pec dec','pec deck'),('dips','dip'),('pullups','pull up'),('pullup','pull up'),('chinups','chin up'),('chinup','chin up'),('pushups','push up'),('pushup','push up'),('situps','sit up'),('situp','sit up'),('hacksquat','hack squat'),('hieght','height')]:
        text=re.sub(r'\b'+old+r'\b',new,text)
    return ' '.join(text.split())

def tokens(value):
    return tuple(sorted(w for w in normalize(value).split() if w not in ('the','on','with')))

def signatures(exercise):
    name=tokens(exercise['name']);category=tokens(exercise.get('category',''))
    values={name}
    # Only the exercise's declared equipment may be omitted or made explicit.
    if category and exercise.get('category') not in ('Other','Cardio','Weighted Bodyweight','Assisted Bodyweight'):
        if all(w in name for w in category):
            remaining=list(name)
            for w in category:remaining.remove(w)
            if remaining:values.add(tuple(remaining))
        else:values.add(tuple(sorted((*name,*category))))
    return values

def source_variation(name):
    catalogue=json.loads(Path(__file__).with_name('static').joinpath('import-catalogue.json').read_text())
    labels={label for alias,label in catalogue.get('strong_variations',{}).items() if tokens(alias)==tokens(name)}
    return next(iter(labels)) if len(labels)==1 else ''

def warning(rows,target):
    sets=[r for r in rows if r['Set Order']!='Rest Timer']
    positive=lambda field:any(float(r.get(field) or 0)>0 for r in sets)
    measurement=target['measurement']
    if measurement in ('duration','distance_duration') and positive('Reps'):return 'Repetitions conflict with the proposed timed definition.'
    if measurement not in ('duration','distance_duration') and not positive('Reps') and (positive('Seconds') or positive('Distance')):return 'Timed or distance records need a compatible tracking definition.'
    if measurement=='reps' and positive('Weight'):return LOAD_REVIEW
    return ''

# Historical labels qualify an existing Workout ID. They must never become a
# general-purpose dictionary for interpreting unqualified third-party labels.
def _identity_index():
    reference = json.loads((Path(__file__).resolve().parents[1] / 'database/seeds/exercise_identity.json').read_text())
    supplied = {e['id']: e for e in reference['exercises']}
    names = {e['id']: {e['name']} for e in supplied.values()}
    for alias in reference['aliases']:
        if alias['scope'] == 'historical':
            names[alias['exercise_id']].add(alias['label'])
    return supplied, names


_SUPPLIED, _NAMES = _identity_index()
_CANONICAL = {normalize(e['name']): e for e in _SUPPLIED.values()}


def _verified(exercise):
    row = _SUPPLIED.get(exercise['id'])
    return (row and exercise['name'].strip() in _NAMES[row['id']]
            and all(not exercise.get(k) or exercise[k] == row[k] for k in ('category', 'measurement')))


def _candidate(exercise):
    if _verified(exercise):
        return {**exercise, 'name': _SUPPLIED[exercise['id']]['name']}
    return exercise


def suggest(parsed,exercises,batches,catalogue=None):
    catalogue=catalogue or json.loads(Path(__file__).with_name('static').joinpath('import-catalogue.json').read_text())
    active=[_candidate(e) for e in exercises if not e.get('archived')];by_id={e['id']:e for e in active}
    ambiguous={normalize(label) for label in catalogue.get('strong_ambiguous_historical',())}
    personal={}
    for batch in batches:
        if batch.get('status')!='imported' or batch.get('source','strong')!='strong':continue
        for name,d in batch.get('decisions',{}).items():
            if d.get('action')=='map' and d.get('match_origin')!='automatic':personal.setdefault(normalize(name),set()).add(d['target_id'])
    rules={};rule_signatures={}
    for rule in catalogue.get('strong_matching',[]):
        for name in rule['aliases']:
            bucket=rules.setdefault(normalize(name),[])
            if rule not in bucket:bucket.append(rule)
            ordered=rule_signatures.setdefault(tokens(name),[])
            if rule not in ordered:ordered.append(rule)
    results=[]
    for name,rows in parsed['names'].items():
        key=normalize(name);candidates=[];rule=None;reason='No reliable equivalent';method='none';custom=None
        if key in personal:
            candidates=[by_id[x] for x in personal[key] if x in by_id]
            if len(personal[key])!=1:candidates=[];reason='Previous mappings disagree; review this name.'
            else:reason='Your saved Strong mapping';method='personal'
        elif key in ambiguous:
            reason='Multiple equipment variations. Choose the one used in this workout.'
        else:
            candidates=[e for e in active if normalize(e['name'])==key];method='exact';reason='Same name or spelling'
            if not candidates:
                listed=rules.get(key) or rule_signatures.get(tokens(name),[])
                if len(listed)==1:
                    rule=listed[0];reason=rule['reason'];method='alias'
                    if rule.get('target_id'):candidates=[by_id[rule['target_id']]] if rule['target_id'] in by_id else []
                    else:
                        custom=rule['create'];candidates=[e for e in active if tokens(e['name'])==tokens(custom['name']) and e['measurement']==custom['measurement'] and e.get('category')==custom['category']]
                elif len(listed)>1:reason='Alias rules disagree; review this name.'
                else:
                    old=next((v for k,v in catalogue.get('strong_aliases',{}).items() if normalize(k)==key),None)
                    if old:
                        candidates=[e for e in active if _verified(e) and old in _NAMES[e['id']]]
                        method='alias';reason='Established Strong alias'
                    else:
                        candidates=[e for e in active if tokens(name) in signatures(e)];method='normalized'
                        reason='Same movement words and compatible equipment' if candidates else 'No reliable equivalent; movement, equipment or variant needs review.'
        if not candidates and not custom and method=='normalized':
            reason=next((v for k,v in catalogue.get('strong_review_hints',{}).items() if tokens(k)==tokens(name)),reason)
        if not key:candidates=[];custom=None;reason='Name has no comparable movement words.'
        target=candidates[0] if len(candidates)==1 else None
        if len(candidates)>1:reason='Multiple compatible library exercises; review the destination.'
        expected=_CANONICAL.get(normalize(custom['name']) if custom else key)
        if custom and expected and not candidates and any(
                e['id']==expected['id'] or normalize(e['name'])==normalize(expected['name']) for e in exercises):
            custom=None
            reason='This variant is archived or has a different definition. Review the destination.'
        if target and method!='personal' and (
                (target['id'] in _SUPPLIED and not _verified(target)) or
                (expected and any(target.get(k)!=expected[k] for k in ('category','measurement')))):
            target=None
            reason='The library definition has changed. Review the destination.'
        proposed=target or (custom if not candidates else None)
        problem=warning(rows,proposed) if proposed else ''
        decision=None
        # A recognised reps-only movement can be linked without interpreting its
        # source Weight column. The importer keeps that number raw and uncertain.
        load_review=problem==LOAD_REVIEW
        if proposed and (not problem or load_review):
            decision={'action':'map' if target else 'create','target_id':target['id'] if target else None,'name':proposed['name'],'measurement':proposed['measurement'],'category':proposed.get('category','Other'),'body_part':proposed.get('body_part','Other'),'comparison':False,'weight_mode':'unknown','match_origin':'automatic','match_reason':reason,'matcher_version':VERSION,'keep_unresolved':False,'variant_note':'Source label: '+name}
            if not target and proposed.get('muscle_parent_id'):decision['muscle_parent_id']=proposed['muscle_parent_id']
            if not target:decision['identity_key']='auto-'+hashlib.sha256(json.dumps([proposed['name'],proposed['measurement'],proposed['category']],sort_keys=True).encode()).hexdigest()[:32]
            if rule and rule.get('variant_note'):decision['variant_note']+='\n'+rule['variant_note']
        results.append({'name':name,'suggested_id':target['id'] if target else None,'suggested_name':proposed['name'] if proposed else None,'reason':reason if not problem else (reason+'; recorded load still needs review.' if load_review else problem),'measurement_warning':bool(problem),'load_review':load_review,'measurement_message':problem,'auto_decision':decision,'match_method':method,'confidence':'high' if decision else 'review','matcher_version':VERSION})
    return results

def apply(decisions,suggestions):
    result=dict(decisions or {});applied=[]
    for s in suggestions:
        d=result.get(s['name']) or {}
        if d.get('action','defer')!='defer' or d.get('keep_unresolved') or not s['auto_decision']:continue
        # Identity only: never silently carry load conventions or comparison consent.
        result[s['name']]={**d,**s['auto_decision']};applied.append(s['name'])
    return result,applied
