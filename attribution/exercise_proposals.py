"""Validate independent exercise proposals while retaining immutable older evidence."""
import json
from pathlib import Path
from .portion_proposals import load_portion_data
from .catalogue import load_catalogue
P=Path(__file__).parent

def load_exercise_proposals():
    c,previous=load_portion_data()
    d=json.loads((P/'exercise_proposals_v3.json').read_text())
    assert d['schema_version']==2 and d['version']=='3.0.0'
    assert all(d[k]==c[k] for k in ('catalogue_id','catalogue_version','taxonomy_version'))
    assert 'profiles' not in d
    allowed={g['id'] for g in c['groups']}|set(c['specific_targets'])
    nodes={n['id']:n for n in load_catalogue(P/'review_catalogue.json')['entities']}
    def descendants(key,seen=None):
        seen=set() if seen is None else seen
        if key in seen:return seen
        seen.add(key)
        for child in nodes.get(key,{}).get('members',[]):descendants(child,seen)
        for node in nodes.values():
            if node.get('part_of')==key:descendants(node['id'],seen)
        return seen
    assert set(d['exercises'])==set(previous['exercises'])
    for id,p in d['exercises'].items():
        assert p['name']==previous['exercises'][id]['name']
        assert 'profile_id' not in p
        ids=[r['target_id'] for r in p['roles']]
        assert len(ids)==len(set(ids)) and set(ids)<=allowed
        assert set(p['justifications'])==set(p['assessments'])==set(ids)
        assert all(set(r)=={'target_id','role','volume'} and r['role'] in {'direct','assisting','stabilizing'} and r['volume'] in {'direct','indirect','none'} for r in p['roles'])
        assert not any(g['id'] in ids and set(g['targets'])&set(ids) for g in c['groups'])
        assert not any((descendants(id)-{id})&set(ids) for id in ids)
        assert all(p.get(k) for k in ('basis','assumptions','exercise_note','limits','sources','reviewed_on'))
        assert ids or p.get('attention')
        assert set(p['sources'])<=d['sources'].keys()
        for a in p['assessments'].values():
            assert a['anatomy'] in {'high','moderate','low'} and a['accounting'] in {'high','moderate','low'}
            assert a['basis'] and a['evidence_ids'] and set(a['evidence_ids'])<=d['sources'].keys()
    assert all(s['url'].startswith('https://') and s['kind'] and s['summary'] for s in d['sources'].values())
    return d

def exercise_reference(data,ref):
    return data['exercises'].get(ref.get('id')) if isinstance(ref,dict) and ref.get('version')==data['version'] else None
