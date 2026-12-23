"""Reproducible checks. Fail on new JavaScript failures or missing tests."""
import os, re, subprocess, sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
os.chdir(root)
os.environ['PYTHONPATH']=os.pathsep.join([str(root),str(root/'backend')])
py=[sys.executable,'-B']
def run(*args):
    subprocess.run(args,check=True)
run(*py,'scripts/audit.py','--history')
run('npm','run','build')
run(*py,'build_shell.py','--check')
run(*py,'build_anatomy.py','--check')
run(*py,'scripts/audit.py','--package','native/dist')
run(*py,'ui/check.py')
run('npm','run','test:native')
run(*py,'-m','unittest','discover','-s','tests')
files=sorted(str(p) for p in Path('tests').glob('test_*.cjs') if 'browser' not in p.name)
result=subprocess.run(['node','--test','--test-reporter=spec',*files],text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
print(result.stdout)
cases=re.findall(r'^test at (tests/[^\n]+)\n✖ (.+?) \([\d.]+ms\)',result.stdout,re.M)
known=set(Path('tests/known-failures.txt').read_text().splitlines())
failed={path.split(':')[0]+' | '+name for path,name in cases}
total=re.search(r'^ℹ tests (\d+)',result.stdout,re.M)
count=re.search(r'^ℹ fail (\d+)',result.stdout,re.M)
if not total or int(total[1])<584 or not count or len(cases)!=int(count[1]) or failed-known or (result.returncode and not failed):
    sys.exit('Check test totals and unexpected failures: '+str(sorted(failed-known)))
print(len(cases),'existing JS failures. Retire repaired entries:',sorted(known-failed))
if '--strict' in sys.argv and result.returncode:
    sys.exit(result.returncode)
if '--browser' in sys.argv:
    run(*py,'ui/check.py','--browser','chromium')
    run('node','tests/test_set_keypad_browser.cjs')
    run('node','tests/test_native_sync_settings_browser.cjs')
    os.environ['QA_NATIVE']='1'
    run('node','tests/test_initial_configuration_browser.cjs')
    run('node','native/test-profiles-browser.mjs')
