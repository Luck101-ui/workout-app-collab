"""Group or specific-target review definitions; older catalogues retain their meaning."""
import json
from pathlib import Path
from .group_proposals import load_group_data
from .catalogue import load_catalogue
P=Path(__file__).parent

def load_portion_data():
    group,_=load_group_data();specific=load_catalogue(P/'review_catalogue.json')
    c=json.loads((P/'portion_catalogue.json').read_text());d=json.loads((P/'portion_proposals.json').read_text())
    assert c['catalogue_version']=='1.3.0' and d['version']=='2.1.0'
    assert c['groups']==group['groups'] and c['specific_catalogue_version']==specific['catalogue_version']
    assert all(c[k]==d[k] for k in ('catalogue_id','catalogue_version','taxonomy_version'))
    targets={t['entity_id'] for t in specific['profile']['targets']}|{t.get('fallback_entity_id') for t in specific['profile']['targets']};targets.discard(None)
    assert set(c['specific_targets'])==targets and len(c['specific_targets'])==len(targets)
    group_ids={g['id'] for g in c['groups']};allowed=group_ids|targets;nodes={n['id']:n for n in specific['entities']}
    def descendants(key,seen=None):
        seen=set() if seen is None else seen
        if key in seen:return seen
        seen.add(key)
        for child in nodes.get(key,{}).get('members',[]):descendants(child,seen)
        for node in nodes.values():
            if node.get('part_of')==key:descendants(node['id'],seen)
        return seen
    for p in d['profiles'].values():
        ids=[r['target_id'] for r in p['roles']];assert len(ids)==len(set(ids)) and set(ids)<=allowed
        assert set(p['justifications'])==set(ids)
        assert all(set(r)=={'target_id','role','volume'} and r['role'] in {'direct','assisting','stabilizing'} and r['volume'] in {'direct','indirect','none'} for r in p['roles'])
        assert not any(g['id'] in ids and set(g['targets'])&set(ids) for g in c['groups'])
        assert not any((descendants(id)-{id})&set(ids) for id in ids)
        assert all(p.get(k) for k in ('label','basis','assumptions','limits','sources')) and (ids or p.get('attention'))
        assert set(p['sources'])<=d['sources'].keys()
    assert all(s['url'].startswith('https://') and s['kind'] and s['summary'] for s in d['sources'].values())
    assert all(e['name'] and e['profile_id'] in d['profiles'] for e in d['exercises'].values())
    return c,d
