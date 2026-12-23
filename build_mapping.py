"""Bundle the versioned review catalogue for offline mapping."""
import json,argparse
from pathlib import Path
from attribution.catalogue import load_catalogue
p=Path(__file__).parent
c=load_catalogue(p/'attribution/review_catalogue.json')
f=p/'static/mapping.js';s=f.read_text();a=s.index('const catalogue=');b=s.index('\nconst clone=',a)
s=s[:a]+'const catalogue='+json.dumps(c,separators=(',',':'),ensure_ascii=False)+';'+s[b:]
args=argparse.ArgumentParser();args.add_argument('--check',action='store_true');v=args.parse_args()
if v.check: assert f.read_text()==s,'Rebuild mapping catalogue'
else:f.write_text(s)
print('Review catalogue verified:',len(c['profile']['targets']),'targets')
