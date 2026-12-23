"""Bundle navigation taxonomy without changing anatomical catalogue versions."""
import json,argparse
from pathlib import Path
p=Path(__file__).parent
v=json.loads((p/'attribution/taxonomy.json').read_text())
ids=[i for g in v['muscle_groups'] for i in g['targets']]
assert len(ids)==len(set(ids)), 'A target must have one reporting group'
c=json.loads((p/'attribution/review_catalogue.json').read_text())
expected={t['entity_id'] for t in c['profile']['targets']}|{t['fallback_entity_id'] for t in c['profile']['targets'] if t.get('fallback_entity_id')}
assert set(ids)==expected, 'Taxonomy must cover every selectable target exactly once'
assert all(g['body_region'] in v['body_regions']+v['supplementary_regions'] for g in v['muscle_groups'])
f=p/'static/taxonomy.js';s=f.read_text();a=s.index('const DATA=');b=s.index('\nconst groups=',a)
s=s[:a]+'const DATA='+json.dumps(v,separators=(',',':'))+';'+s[b:]
a=argparse.ArgumentParser();a.add_argument('--check',action='store_true');args=a.parse_args()
if args.check:assert f.read_text()==s,'Rebuild taxonomy'
else:f.write_text(s)
print('Taxonomy verified:',len(ids),'targets')
