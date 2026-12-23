"""Validate and bundle the versioned discipline catalogue for offline use."""
import argparse,json
from pathlib import Path
from disciplines import CATALOGUE,DEFINITIONS,validate_fields
p=Path(__file__).parent
def main():
 a=argparse.ArgumentParser();a.add_argument('--check',action='store_true');args=a.parse_args()
 seeds={e['id']:e for e in json.loads((p/'seed_exercises.json').read_text())}
 assert len(DEFINITIONS)==len(CATALOGUE['definitions'])
 assert set(CATALOGUE['exercises'])==set(seeds)
 for ident,e in CATALOGUE['exercises'].items():
  assert e['name']==seeds[ident]['name'];validate_fields(e)
 seen=set()
 for e in CATALOGUE['import_variants']:
  assert e['name'] not in seen;seen.add(e['name']);assert e['source_names'];validate_fields(e)
 data=json.dumps(CATALOGUE,ensure_ascii=False,separators=(',',':'))
 text=(p/'attribution/disciplines.template.js').read_text().replace('__DATA__',data);target=p/'static/disciplines.js'
 if args.check:assert target.read_text()==text,'Rebuild discipline bundle'
 else:target.write_text(text)
 print(f"{len(DEFINITIONS)} disciplines; {len(seeds)} supplied exercises; {len(seen)} explicit import variants")
if __name__=='__main__':main()
