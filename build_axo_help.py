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

from build_manual import MANUAL, ROOT, read_entries
from manual.navigation import Navigation

SNAPSHOT = ROOT / 'static/axo-bank.js'
PREFIX = 'window.WorkoutAxoBank='


def index_rows(bank):
    rows = []
    for t in bank['topics']:
        for phrase in dict.fromkeys([t['title'], *t['terms'], *([t['question']] if 'question' in t else [])]):
            rows.append([t['id'], 'meaning', phrase])
        for facet, phrases in t['examples'].items():
            rows.extend([t['id'], facet, phrase] for phrase in phrases)
    return rows


def fingerprint(rows):
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()


def check_index(bank):
    folder = ROOT / 'static/axo-search' / f"edition-{bank['edition']}"
    meta = json.loads((folder / 'topics.json').read_bytes())
    rows = index_rows(bank)
    vectors = (folder / 'vectors.bin').read_bytes()
    if (meta['edition'] != bank['edition'] or meta['fingerprint'] != fingerprint(rows)
        or meta['routes'] != [r[:2] for r in rows] or len(vectors) != 384 * len(rows)
        or hashlib.sha256(vectors).hexdigest() != meta['vectorsHash']):
        raise ValueError('Rebuild the guide index from this edition before release')
    return folder


def compile_bank():
    nav = Navigation(MANUAL)
    entries = {e['id']: e for e in read_entries(nav)}
    bank = nav.bank
    for topic in bank['topics']:
        for key in [topic['entry'], *topic['contexts']]:
            if key not in entries:
                raise ValueError(f'Unknown manual entry {key}')
        entry = entries[topic['entry']]
        # The guide opens with the definition. Longer UI detail stays in the manual.
        topic['answer'] = topic.pop('shortAnswer', None) or '\n\n'.join(entry['body'].split('\n\n')[:topic.get('paragraphs', 1)]).replace('**', '')
    bank['searchFingerprint'] = fingerprint(index_rows(bank))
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


def publish(root, bank, data, index=None):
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
        if index is not None:
            dest = root / 'axo-search' / index.name
            dest.mkdir(parents=True, exist_ok=True)
            for name in ['topics.json', 'vectors.bin']:
                target = dest / name
                raw = (index / name).read_bytes()
                if target.exists() and target.read_bytes() != raw:
                    raise ValueError('Search edition already used')
                if not target.exists():
                    atomic_write(target, raw)
        if not payload.exists():
            atomic_write(payload, data)
        pointer = dict(contract=bank['contract'], edition=edition,
                       sha256=hashlib.sha256(data).hexdigest())
        atomic_write(manifest, json.dumps(pointer).encode())
    print(f'Published {payload.name} and verified pointer', manifest)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument('--rows', action='store_true', help='Output public search examples for the index builder')
    modes.add_argument('--snapshot', action='store_true', help='Update bundled fallback for a fresh shell')
    modes.add_argument('--check', action='store_true')
    modes.add_argument('--publish', type=Path, metavar='STATIC_ROOT')
    args = parser.parse_args()
    bank, data = compile_bank()
    script = PREFIX + data.decode().replace('</', '<\\/') + ';\n'
    if args.rows:
        print(json.dumps(dict(edition=bank['edition'], fingerprint=bank['searchFingerprint'], rows=index_rows(bank))))
        return
    if args.snapshot:
        SNAPSHOT.write_text(script)
    elif args.publish:
        if not args.publish.is_dir():
            parser.error('Choose an existing static root')
        index = check_index(bank)
        publish(args.publish, bank, data, index)
    else:
        check_index(bank)
        base = json.loads(SNAPSHOT.read_text().removeprefix(PREFIX).removesuffix(';\n'))
        if base['contract'] != bank['contract'] or base['edition'] > bank['edition']:
            raise ValueError('Bundled fallback and catalogue are incompatible')
        if base['edition'] == bank['edition'] and SNAPSHOT.read_text() != script:
            raise ValueError('Update the edition or rebuild the unreleased snapshot')
    print(f"Edition {bank['edition']}: {len(bank['topics'])} topics")


if __name__ == '__main__':
    main()
