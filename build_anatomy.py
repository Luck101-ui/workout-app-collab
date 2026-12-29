"""Package optional anatomy assets separately from the core app shell."""
from pathlib import Path
import json,hashlib,argparse,subprocess
p=Path(__file__).parent;src=p/'static/anatomy';version='20261230-retire-context-viewer-1';dest=src/'releases'/version
subprocess.run(['node',str(p/'build_anatomy_model.mjs'),'--check'],check=True)
# Publish the same accounting source with the independently cached viewer.
shared=p/'static/muscle-accounting.js';copy=src/'muscle-accounting.js'
if '--check' in __import__('sys').argv: assert copy.read_bytes()==shared.read_bytes()
else: copy.write_bytes(shared.read_bytes())
periods=p/'static/time-periods.js';period_copy=src/'time-periods.js'
if '--check' in __import__('sys').argv: assert period_copy.read_bytes()==periods.read_bytes()
else: period_copy.write_bytes(periods.read_bytes())
files=[f for f in src.rglob('*') if f.is_file() and not {'releases','models'}.intersection(f.relative_to(src).parts) and not f.name.startswith('preview.')]
args=argparse.ArgumentParser();args.add_argument('--check',action='store_true');a=args.parse_args()
for f in files:
 out=dest/f.relative_to(src)
 if a.check:assert out.read_bytes()==f.read_bytes(),str(out)
 else:
  if out.exists() and out.read_bytes()!=f.read_bytes():raise SystemExit('Unpublished draft changed: package under a new anatomy version')
  out.parent.mkdir(parents=True,exist_ok=True);out.write_bytes(f.read_bytes())
manifest={'version':version,'model':json.loads((src/'model-asset.js').read_text().split('export default ',1)[1].strip().removesuffix(';')),'files':{str(f.relative_to(src)):{'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()} for f in files}}
if not a.check:(dest/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(version,len(files),'files;',sum(f.stat().st_size for f in files),'bytes; optional lazy assets')
