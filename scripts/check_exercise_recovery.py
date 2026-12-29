"""Rehearse an upgrade, a pre-collections web rollback and recovery on one disposable origin."""
from pathlib import Path
import os
import secrets
import subprocess
import sys
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PRE_IDENTITY = 'c71d299fba4484cf44f9fd3df29136b14c4c47c3'  # v375
PRE_COLLECTIONS = 'dc4f31b3bbc5bbb017a4f3b4f495a8ae94218476'  # v384


def build_copy(directory, revision, replacement=None):
    # Export only committed sources. Never switch a checkout or open a service database.
    directory.mkdir()
    with subprocess.Popen(['git', 'archive', '--format=tar', revision],
                          cwd=ROOT, stdout=subprocess.PIPE) as archive:
        with tarfile.open(fileobj=archive.stdout, mode='r|') as files:
            files.extractall(directory, filter='data')
        if archive.wait():
            raise RuntimeError('Recovery rehearsal needs the local Git history.')
    if replacement:
        original = (directory / 'manual/VERSION').read_text().strip()
        for path in ('manual/VERSION', 'static/index.html', 'static/sw.js',
                     'static/updates.js', 'static/app.js'):
            file = directory / path
            body = file.read_text()
            if original not in body:
                raise RuntimeError(f'Unexpected release marker in {path}')
            file.write_text(body.replace(original, replacement))
    for args in ([], ['--check']):
        subprocess.run([sys.executable, '-B', 'build_shell.py', *args], cwd=directory, check=True)


def main():
    # Keep the same verified current shell on each side of the rollback.
    subprocess.run([sys.executable, '-B', 'build_shell.py', '--check'], cwd=ROOT, check=True)
    subprocess.run(['git', 'diff', '--exit-code', '--quiet', 'HEAD', '--', 'frontend', 'backend',
                    'database', 'manual', 'attribution'], cwd=ROOT, check=True)
    with tempfile.TemporaryDirectory(prefix='workout-exercise-recovery-') as tmp:
        before, rollback, recovered = (Path(tmp) / name for name in ('before', 'rollback', 'recovered'))
        run = secrets.token_hex(6)
        build_copy(before, PRE_IDENTITY)
        build_copy(rollback, PRE_COLLECTIONS, f'qa-{run}-rollback')
        build_copy(recovered, 'HEAD', f'qa-{run}-recovered')
        env = dict(os.environ, QA_PREVIOUS_ROOT=str(before), QA_ROLLBACK_ROOT=str(rollback),
                   QA_RECOVERED_ROOT=str(recovered), QA_NATIVE_SCHEMA7_ROOT=str(rollback))
        subprocess.run(['node', 'tests/test_exercise_identity_browser.cjs'], cwd=ROOT, env=env, check=True)
        subprocess.run(['node', 'tests/test_exercise_two_clients_browser.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', '--test', 'native/tests/exercise-recovery.test.mjs'],
                       cwd=ROOT, env=env, check=True)


if __name__ == '__main__':
    main()
