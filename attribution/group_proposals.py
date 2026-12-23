"""Immutable muscle-group proposals; no exercise or workout mutations on load."""
import json
from pathlib import Path
P=Path(__file__).parent

def load_group_data():
    catalogue=json.loads((P/'group_catalogue.json').read_text())
    data=json.loads((P/'group_proposals.json').read_text())
    taxonomy=json.loads((P/'taxonomy.json').read_text())
    assert catalogue['catalogue_version']=='1.2.0' and data['version']=='2.0.0'
    assert all(data[k]==catalogue[k] for k in ('catalogue_id','catalogue_version','taxonomy_version'))
    assert catalogue['groups']==taxonomy['muscle_groups']
    ids={g['id'] for g in catalogue['groups']}
    assert len(ids)==18
    assert all(s['url'].startswith('https://') and s['kind'] and s['summary'] for s in data['sources'].values())
    for p in data['profiles'].values():
        targets=[r['target_id'] for r in p['roles']]
        assert len(targets)==len(set(targets)) and set(targets)<=ids
        assert all(set(r)=={'target_id','role','volume'} and r['role'] in {'direct','assisting','stabilizing'} and r['volume'] in {'direct','indirect','none'} for r in p['roles'])
        assert set(p['justifications'])==set(targets)
        assert all(p.get(k) for k in ('label','basis','assumptions','limits','sources'))
        assert p['roles'] or p.get('attention')
        assert set(p['sources'])<=data['sources'].keys()
    assert all(e['name'] and e['profile_id'] in data['profiles'] for e in data['exercises'].values())
    return catalogue,data

def group_reference(data,ref):
    if not isinstance(ref,dict) or ref.get('version')!=data['version']:return None
    entry=data['exercises'].get(ref.get('id'))
    return data['profiles'].get(entry['profile_id']) if entry else None
