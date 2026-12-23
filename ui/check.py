"""Run the focused UI contract checks; optionally exercise the synthetic gallery."""
import argparse,os,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--browser',choices=['chromium','webkit','both']);args=p.parse_args()
commands=[[sys.executable,'-B','ui/audit.py','--check'],[sys.executable,'-B','ui/test_audit.py'],['node','--test','tests/test_ui_components.cjs']]
for command in commands:subprocess.run(command,cwd=ROOT,check=True)
if args.browser:
 for engine in (['chromium','webkit'] if args.browser=='both' else [args.browser]):
  subprocess.run(['node','tests/test_ui_components_browser.cjs'],cwd=ROOT,env={**os.environ,'QA_BROWSER':engine},check=True)
