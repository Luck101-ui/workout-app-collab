"""Daily server snapshots. No restore, application writes or Docker socket."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import signal
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone

ROOT = Path('/backups')
PASSWORD = Path('/run/workout-password')
KEEP = 14
NAME = re.compile(r'daily-[0-9]{8}T[0-9]{6}Z-[a-z0-9_]{8}')
DUMP = 'workout.dump'
CHECKSUM = 'workout.sha256'


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def snapshots(root):
    return sorted((p for p in root.iterdir() if NAME.fullmatch(p.name)
                   and not p.is_symlink() and p.is_dir()), reverse=True)


def check(folder, *, full):
    archive, checksum = folder / DUMP, folder / CHECKSUM
    if any(p.is_symlink() or not p.is_file() or not p.stat().st_size
           for p in (archive, checksum)):
        raise ValueError('Incomplete automatic backup')
    if full and checksum.read_text().strip() != digest(archive):
        raise ValueError('Backup checksum mismatch')
    return archive


def status(root, *, full=False):
    folders = snapshots(root)
    if not folders:
        raise ValueError('No automatic backup yet')
    archive = check(folders[0], full=full)
    if (root / '.failed').exists() or not 0 <= time.time() - archive.stat().st_mtime < 26 * 3600:
        raise ValueError('Automatic backup failed or is overdue')
    return archive


def prune(root):
    # Only complete, worker-owned snapshots in this dedicated directory.
    # Never follow symlinks, touch manual dumps or remove unexpected contents.
    kept_days = set()
    for folder in snapshots(root):
        if {p.name for p in folder.iterdir()} != {DUMP, CHECKSUM}:
            continue
        try:
            day = folder.name[:14]
            check(folder, full=len(kept_days) >= KEEP or day in kept_days)
        except ValueError:
            continue
        if len(kept_days) < KEEP or day in kept_days:
            kept_days.add(day)
            continue
        (folder / DUMP).unlink()
        (folder / CHECKSUM).unlink()
        folder.rmdir()


def capture(root, now, env):
    # Publish both files with one same-filesystem rename, only after reading
    # the entire archive back. A failed attempt cannot evict a good backup.
    with tempfile.TemporaryDirectory(prefix='.writing-', dir=root) as tmp:
        work = Path(tmp)
        archive = work / DUMP
        subprocess.run(['pg_dump', '--no-password', '--format=custom',
                        # A restored archive must never reactivate a revoked session.
                        '--exclude-table-data=workout.device_sessions',
                        '--exclude-table-data=workout.device_links',
                        '--lock-wait-timeout=30s', '--file', str(archive)],
                       check=True, env=env, timeout=4 * 3600)
        subprocess.run(['pg_restore', '--exit-on-error', '--file', os.devnull,
                        str(archive)], check=True, timeout=4 * 3600)
        with (work / CHECKSUM).open('x') as meta:
            meta.write(digest(archive) + '\n')
            meta.flush()
            os.fsync(meta.fileno())
        check(work, full=True)
        folder = root / (now.strftime('daily-%Y%m%dT%H%M%SZ-') + secrets.token_hex(4))
        work.rename(folder)
    print('Respaldo automático verificado:', folder.name, flush=True)
    return folder


def run_once(root, env, now, *, restart=False):
    with (root / '.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        failed = root / '.failed'
        try:
            folders = snapshots(root)
            if folders and folders[0].name.startswith(now.strftime('daily-%Y%m%dT')):
                try:
                    check(folders[0], full=restart or failed.exists())
                except ValueError:
                    print('Copia dañada. Se conserva y se intentará otra.', file=sys.stderr)
                else:
                    if failed.exists():
                        prune(root)
                        failed.unlink()
                    return False
            capture(root, now, env)
            prune(root)
            failed.unlink(missing_ok=True)
            return True
        except Exception:
            failed.touch()
            raise


def publish_status(root, target, *, failed=False):
    # No archive path, digest, user data or exception details cross into the API.
    report = {"state": "failed"}
    if not failed and not (root / '.failed').exists():
        try:
            archive = check(snapshots(root)[0], full=True)
            report = {"state": "verified", "saved": int(archive.stat().st_mtime)}
        except (IndexError, ValueError, OSError):
            pass
    write_report(target, report)


def write_report(target, report):
    report = {**report, "checked": int(time.time())}
    tmp = tempfile.NamedTemporaryFile(dir=target.parent, delete=False)
    path = Path(tmp.name)
    try:
        with tmp:
            tmp.write(json.dumps(report).encode("utf-8"))
            tmp.flush()
            os.fchmod(tmp.fileno(), 0o644)
        path.replace(target)
    finally:
        path.unlink(missing_ok=True)


def main():
    os.umask(0o077)
    command = sys.argv[1] if len(sys.argv) == 2 else ''
    if command in ('status', 'check'):
        print(status(ROOT, full=command == 'check').relative_to(ROOT))
        return
    if command != 'run':
        raise SystemExit('Use run, status or check')
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    restart = True
    while True:
        failed = False
        try:
            env = dict(os.environ, PGPASSWORD=PASSWORD.read_text().strip(),
                       PGCONNECT_TIMEOUT='10', PGOPTIONS='-c default_transaction_read_only=on')
            run_once(ROOT, env, datetime.now(timezone.utc), restart=restart)
            restart = False
        except (OSError, ValueError, subprocess.SubprocessError) as exc:
            failed = True
            print('Respaldo pendiente. Se reintentará en 15 minutos.', type(exc).__name__,
                  file=sys.stderr, flush=True)
        try:
            publish_status(ROOT, Path('/run/workout-status/backup.json'), failed=failed)
        except OSError:
            print('Estado del respaldo no disponible.', file=sys.stderr, flush=True)
        time.sleep(900)


if __name__ == '__main__':
    main()
