"""Reproducible checks. Require all non-browser JavaScript tests to run and pass."""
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
# Keep test:strict compatible. Both commands now reject every failure.
if result.returncode:
    sys.exit(result.returncode)
minimum=631
summary={name:int(value) for name,value in re.findall(r'^ℹ (tests|pass) (\d+)$',result.stdout,re.M)}
if summary.get('tests',0)<minimum or summary.get('pass')!=summary.get('tests'):
    sys.exit(f'Expected at least {minimum} JavaScript tests, all passing. Check for skipped or missing tests.')
if '--browser' in sys.argv:
    run(*py,'ui/check.py','--browser','chromium')
    run('node','tests/test_set_keypad_browser.cjs')
    run('node','tests/test_native_sync_settings_browser.cjs')
    os.environ['QA_NATIVE']='1'
    run('node','tests/test_initial_configuration_browser.cjs')
    run('node','native/test-profiles-browser.mjs')
