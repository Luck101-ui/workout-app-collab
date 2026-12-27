"""Build the offline snapshot or publish a complete edition to a static web root."""
import argparse
from contextlib import contextmanager
import fcntl
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

from build_manual import ROOT, read_entries

SNAPSHOT = ROOT / 'static/axo-bank.js'
PREFIX = 'window.WorkoutAxoBank='


def compile_bank():
    bank = json.loads((ROOT / 'manual/axo-catalogue.json').read_text())
    entries = {e['id']: e for e in read_entries()}
    for topic in bank['topics']:
        for key in [topic['entry'], *topic['contexts']]:
            if key not in entries:
                raise ValueError(f'Unknown manual entry {key}')
        entry = entries[topic['entry']]
        # The guide opens with the definition. Longer UI detail stays in the manual.
        topic['answer'] = '\n\n'.join(entry['body'].split('\n\n')[:topic.get('paragraphs', 1)]).replace('**', '')
    data = json.dumps(bank, ensure_ascii=False, separators=(',', ':')).encode()
    subprocess.run(['node', '-e',
                    "require('./static/axo-guide.js').validate(JSON.parse(require('fs').readFileSync(0)))"],
                   cwd=ROOT, input=data, check=True)
    return bank, data


def atomic_write(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as fp:
        tmp = Path(fp.name)
        try:
            fp.write(data)
            fp.flush()
            os.fsync(fp.fileno())
        except BaseException:
            tmp.unlink()
            raise
    try:
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


@contextmanager
def locked(folder):
    with (folder / '.publish.lock').open('a') as fp:
        fcntl.flock(fp, fcntl.LOCK_EX)
        yield


def publish(root, bank, data):
    folder = root / 'axo-help' / ('v' + str(bank['contract']))
    folder.mkdir(parents=True, exist_ok=True)
    edition = bank['edition']
    manifest = folder / 'latest.json'
    with locked(folder):
        previous = json.loads(manifest.read_text()) if manifest.exists() else {}
        if previous.get('edition', 0) > edition:
            raise ValueError('Publish corrections under a newer edition')
        payload = folder / f'edition-{edition}.json'
        if payload.exists() and payload.read_bytes() != data:
            raise ValueError('Edition already used. Increase the edition first.')
        if not payload.exists():
            atomic_write(payload, data)
        pointer = dict(contract=bank['contract'], edition=edition,
                       sha256=hashlib.sha256(data).hexdigest())
        atomic_write(manifest, json.dumps(pointer).encode())
    print(f'Published {payload.name} and verified pointer', manifest)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument('--snapshot', action='store_true', help='Update bundled fallback for a fresh shell')
    modes.add_argument('--check', action='store_true')
    modes.add_argument('--publish', type=Path, metavar='STATIC_ROOT')
    args = parser.parse_args()
    bank, data = compile_bank()
    script = PREFIX + data.decode().replace('</', '<\\/') + ';\n'
    if args.snapshot:
        SNAPSHOT.write_text(script)
    elif args.publish:
        if not args.publish.is_dir():
            parser.error('Choose an existing static root')
        publish(args.publish, bank, data)
    else:
        base = json.loads(SNAPSHOT.read_text().removeprefix(PREFIX).removesuffix(';\n'))
        if base['contract'] != bank['contract'] or base['edition'] > bank['edition']:
            raise ValueError('Bundled fallback and catalogue are incompatible')
        if base['edition'] == bank['edition'] and SNAPSHOT.read_text() != script:
            raise ValueError('Update the edition or rebuild the unreleased snapshot')
    print(f"Edition {bank['edition']}: {len(bank['topics'])} topics")


if __name__ == '__main__':
    main()
