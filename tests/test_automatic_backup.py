"""Backup scheduling and failure handling without any connection to a real DB."""
from contextlib import redirect_stdout, redirect_stderr
from datetime import datetime, timedelta, timezone
from importlib.util import module_from_spec, spec_from_file_location
from io import StringIO
import json
import os
from server import backup_status
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import time
import unittest
from unittest.mock import patch

spec = spec_from_file_location('automatic_backup', Path(__file__).resolve().parents[1]
                               / 'workout-postgres' / 'automatic_backup.py')
worker = module_from_spec(spec)
spec.loader.exec_module(worker)


class AutomaticBackup(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.start = datetime(2026, 12, 15, 23, 59, tzinfo=timezone.utc)
        self.dumps = 0
        self.failure = None

        def run(args, **options):
            self.assertTrue(options['check'])
            if args[0] == 'pg_dump':
                self.assertIn('--exclude-table-data=workout.device_sessions', args)
                self.assertIn('--exclude-table-data=workout.device_links', args)
                self.dumps += 1
                Path(args[args.index('--file')+1]).write_bytes(b'dump ' + str(self.dumps).encode())
            else:
                self.assertEqual(args[0], 'pg_restore')
                self.assertIn(os.devnull, args)
                self.assertTrue(Path(args[-1]).is_file())
            if self.failure == args[0]:
                raise subprocess.CalledProcessError(1, args)
        stub = patch.object(worker.subprocess, 'run', side_effect=run)
        stub.start()
        self.addCleanup(stub.stop)

    def run_day(self, days, **options):
        with redirect_stdout(StringIO()), redirect_stderr(StringIO()):
            return worker.run_once(self.root, {}, self.start + timedelta(days=days), **options)

    def test_status_report_only_exposes_recent_checked_metadata(self):
        folder = self.root / 'status'
        folder.mkdir()
        target = folder / 'backup.json'
        with patch.dict(os.environ, WORKOUT_BACKUP_STATUS=str(target)):
            for bad in (None, '{', 'null', '[]', '{"state":"verified"}'):
                if bad:
                    target.write_text(bad)
                self.assertEqual(backup_status(), {'state': 'unknown'})
            self.run_day(0)
            archive = worker.status(self.root)
            worker.publish_status(self.root, target)
            stamp = int(archive.stat().st_mtime)
            self.assertEqual(backup_status(), {'state': 'verified', 'saved': stamp})
            self.assertEqual(set(json.loads(target.read_text())), {'state','saved','checked'})
            self.assertEqual(list(folder.iterdir()), [target])
            target.write_text(target.read_text() + ' ' * 1025)
            self.assertEqual(backup_status(), {'state': 'unknown'})
            worker.publish_status(self.root, target)
            self.assertEqual(target.stat().st_mode & 0o777, 0o644)
            with patch('time.time', return_value=stamp + 46*60):
                self.assertEqual(backup_status(), {'state': 'unknown'})
            with patch('time.time', return_value=stamp - 60):
                self.assertEqual(backup_status(), {'state': 'unknown'})
            old = stamp - 26*3600
            os.utime(archive, (old, old))
            worker.publish_status(self.root, target)
            self.assertEqual(backup_status(), {'state': 'overdue', 'saved': old})
            worker.publish_status(self.root, target, failed=True)
            self.assertEqual(backup_status(), {'state': 'failed'})
            archive.write_bytes(b'broken')
            worker.publish_status(self.root, target)
            self.assertEqual(backup_status(), {'state': 'failed'})

    def test_first_run_restart_midnight_and_retention(self):
        manual = self.root / 'workout-manual.dump'
        manual.write_bytes(b'keep this')
        unowned = self.root / 'daily-20200101T000000Z-abcd1234'
        unowned.mkdir()
        (unowned / 'notes').write_bytes(b'keep this too')
        self.assertTrue(self.run_day(0))
        self.assertFalse(self.run_day(0, restart=True))
        self.assertTrue(self.run_day(1/1440))
        self.assertFalse(self.run_day(1))
        for day in range(2, 17):
            self.assertTrue(self.run_day(day))
        self.assertEqual(self.dumps, 17)
        self.assertEqual(len(list(self.root.glob('daily-*/workout.dump'))), worker.KEEP)
        self.assertEqual(worker.status(self.root, full=True).read_bytes(), b'dump 17')
        self.assertFalse(list(self.root.glob('daily-20261215*')))
        self.assertEqual(manual.read_bytes(), b'keep this')
        self.assertEqual((unowned / 'notes').read_bytes(), b'keep this too')

    def test_failure_preserves_verified_files_and_retries(self):
        for day in range(worker.KEEP):
            self.run_day(day)
        previous = worker.snapshots(self.root)
        for name in ('pg_dump', 'pg_restore'):
            self.failure = name
            with self.assertRaises(subprocess.CalledProcessError):
                self.run_day(worker.KEEP)
            self.assertEqual(worker.snapshots(self.root), previous)
            self.assertFalse(list(self.root.glob('.writing-*')))
            with self.assertRaisesRegex(ValueError, 'failed'):
                worker.status(self.root)
        self.failure = None
        self.assertTrue(self.run_day(worker.KEEP))
        worker.status(self.root, full=True)
        self.assertEqual(len(worker.snapshots(self.root)), worker.KEEP)

    def test_corruption_replaced_on_restart_and_stale_backup_reported(self):
        self.run_day(0)
        bad = worker.status(self.root)
        bad.write_bytes(b'truncated')
        with self.assertRaisesRegex(ValueError, 'checksum'):
            worker.status(self.root, full=True)
        self.start += timedelta(seconds=5)
        self.assertTrue(self.run_day(0, restart=True))
        self.assertTrue(bad.exists())
        healthy = worker.status(self.root, full=True)
        self.assertNotEqual(healthy, bad)
        stale = time.time() - 27 * 3600
        os.utime(healthy, (stale, stale))
        with self.assertRaisesRegex(ValueError, 'overdue'):
            worker.status(self.root)

    def test_only_one_writer(self):
        with (self.root / '.lock').open('a') as lock:
            worker.fcntl.flock(lock, worker.fcntl.LOCK_EX)
            with self.assertRaises(BlockingIOError):
                self.run_day(0)
        self.assertEqual(self.dumps, 0)


if __name__ == '__main__':
    unittest.main()
