"""Bundle the canonical catalogues for synchronous offline exercise editing."""
import json
import argparse
from pathlib import Path
from attribution import load_catalogue, load_proposals
p=Path(__file__).parent
catalogue=load_catalogue()
movements=json.loads((p/'attribution/movements.json').read_text())
defaults=json.loads((p/'attribution/movement_defaults.json').read_text())
ids=[x['id'] for x in movements['families']]
assert len(ids)==len(set(ids)) and all(x['family'] in ids for x in defaults['exercises'].values())
f=p/'static/classification.js';s=f.read_text();start=s.index('const DATA=');end=s.index('\nconst esc=',start)
data=json.dumps({'catalogue':catalogue,'movements':movements,'defaults':defaults,'proposals':load_proposals()},ensure_ascii=False,separators=(',',':'))
s=s[:start]+'const DATA='+data+';'+s[end:]
parser=argparse.ArgumentParser();parser.add_argument('--check',action='store_true');args=parser.parse_args()
if args.check:
    assert f.read_text()==s, 'Rebuild static/classification.js from canonical catalogues'
else:
    f.write_text(s)
print('Bundled catalogue and movement definitions')
