"""Run real iOS smoke tests in new private test databases, never replace app data."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
import uuid

parser = argparse.ArgumentParser()
parser.add_argument('--simulator', required=True)
parser.add_argument('--personal-database', type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent
os.chdir(root)
artifacts = root / 'native/artifacts'
artifacts.mkdir(exist_ok=True)
app = 'com.luck101.workout.local'

def run(*command, **kwargs):
    return subprocess.run(command, check=True, text=True, **kwargs)

run('node', 'native/prepare.mjs')
run('npx', 'cap', 'copy', 'ios')
with (artifacts / 'simulator-build.log').open('w') as log:
    run('xcodebuild', '-project', 'ios/App/App.xcodeproj', '-scheme', 'App',
        '-configuration', 'Debug', '-destination', 'platform=iOS Simulator,id=' + args.simulator,
        '-derivedDataPath', 'native/artifacts/DerivedData', '-clonedSourcePackagesDirPath',
        'native/artifacts/Packages', 'CODE_SIGNING_ALLOWED=NO', 'build', stdout=log, stderr=log)
run('xcrun', 'simctl', 'bootstatus', args.simulator, '-b', stdout=subprocess.DEVNULL)
subprocess.run(['xcrun', 'simctl', 'terminate', args.simulator, app], capture_output=True)
run('xcrun', 'simctl', 'install', args.simulator,
    str(artifacts / 'DerivedData/Build/Products/Debug-iphonesimulator/App.app'))
container = Path(subprocess.check_output(['xcrun', 'simctl', 'get_app_container', args.simulator, app, 'data'], text=True).strip())
report_file = container / 'Documents/native-test.json'
test_database = 'workout_test_' + uuid.uuid4().hex[:12]

def smoke(mode, database):
    subprocess.run(['xcrun', 'simctl', 'terminate', args.simulator, app], capture_output=True)
    # Only the diagnostic result is removed; databases are never removed/reset.
    report_file.unlink(missing_ok=True)
    run('xcrun', 'simctl', 'launch', args.simulator, app,
        env={**os.environ, 'SIMCTL_CHILD_WORKOUT_SELF_TEST': mode, 'SIMCTL_CHILD_WORKOUT_TEST_DATABASE': database})
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        if report_file.exists():
            report = json.loads(report_file.read_text())
            if 'checks' in report:
                (artifacts / ('simulator-' + mode + '.json')).write_text(json.dumps(report, indent=2))
                if not report['passed']:
                    raise RuntimeError(json.dumps(report))
                print(mode, 'passed:', len(report['checks']), 'checks', flush=True)
                return
        time.sleep(0.5)
    raise TimeoutError('No completed native test report: ' + mode)

smoke('write', test_database)
smoke('read', test_database)
smoke('profiles', 'workout_test_profiles_' + uuid.uuid4().hex[:12])
if args.personal_database:
    personal = 'workout_test_personal_' + uuid.uuid4().hex[:12]
    destination = container / 'Library/CapacitorDatabase' / (personal + 'SQLite.db')
    if destination.exists():
        raise RuntimeError('Refusing to replace an existing database')
    shutil.copyfile(args.personal_database, destination)
    smoke('personal', personal)
print('Native smoke tests complete. Personal data was used only in an isolated test database.')
