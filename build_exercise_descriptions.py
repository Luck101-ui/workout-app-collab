"""Bundle the maintained browsing descriptions; they do not assign muscle roles."""
from pathlib import Path
import json,argparse,re
p=Path(__file__).parent;args=argparse.ArgumentParser();args.add_argument('--check',action='store_true');a=args.parse_args();data=json.loads((p/'exercise_descriptions.json').read_text());f=p/'static/exercise-details.js';original=f.read_text();output=original
for constant,key in [('DESCRIPTIONS','exercises'),('FAMILY_DESCRIPTIONS','families')]:
 text='const '+constant+'='+json.dumps(data[key],separators=(',',':'))+';'
 output,n=re.subn(r'^const '+constant+r'=.*;$',lambda m:text,output,flags=re.M);assert n==1
if a.check:assert output==original,'Description bundle is stale'
else:f.write_text(output)
print(len(data['exercises']),'exercise descriptions verified' if a.check else 'exercise descriptions bundled')
