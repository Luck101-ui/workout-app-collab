"""Temporary files, generated keys and a fake heartbeat transport only."""
from contextlib import ExitStack
import hashlib
import json
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'workout-postgres'))
try:
    import protect
finally:
    sys.path.pop(0)


class ProtectionTests(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.root = Path(self.stack.enter_context(TemporaryDirectory()))
        for key in ('PRIVATE', 'SOURCE', 'REPORTS', 'AGENTS'):
            folder = self.root / key
            folder.mkdir()
            self.stack.enter_context(patch.object(protect, key, folder))
        self.stack.enter_context(patch.object(protect, 'CONFIG', protect.PRIVATE / 'protection.json'))
        self.destination = self.root / 'external'
        self.destination.mkdir()
        snapshot = protect.SOURCE / 'daily-20261230T010101Z-abcde123'
        snapshot.mkdir()
        self.archive = snapshot / 'workout.dump'
        self.data = b'Private test workout' * 90000
        self.archive.write_bytes(self.data)
        (snapshot / 'workout.sha256').write_text(hashlib.sha256(self.data).hexdigest())
        self.report = protect.REPORTS / 'backup.json'
        self.good = {'state':'verified', 'saved':int(time.time())}
        protect.write_report(self.report, self.good)
        self.url = 'https://hc-ping.com/00000000-1111-2222-3333-444444444444'
        self.config = {'port':8517, 'ping':self.url}
        self.external = protect.REPORTS / 'external.json'

    def external_status(self):
        return protect.backup_status(filename=self.report, external=True)['state']

    def test_alerts_only_send_the_expected_success_or_failure_path(self):
        with patch.object(protect.http.client, 'HTTPSConnection') as https:
            conn = https.return_value
            conn.getresponse.return_value.status = 200
            for bad in ['http://hc-ping.com/a', self.url+'?leak', self.url+'/anything',
                        self.url.replace('hc-ping.com','other.example')]:
                with self.assertRaises(ValueError):
                    protect.signal_health(bad, True)
            https.assert_not_called()
            with patch.object(protect, 'local_health', return_value=True) as health:
                protect.monitor(self.config)
                path = '/' + self.url.split('/')[-1]
                conn.request.assert_called_once_with('GET', path)
                https.assert_called_once_with('hc-ping.com', timeout=10)
                health.side_effect = TimeoutError()
                protect.monitor(self.config)
                conn.request.assert_called_with('GET', path+'/fail')
                health.side_effect = None
                protect.write_report(self.report, {'state':'failed'})
                protect.monitor(self.config)
                conn.request.assert_called_with('GET', path+'/fail')
            conn.getresponse.return_value.status = 302
            with self.assertRaises(OSError):
                protect.signal_health(self.url, True)

    def test_external_deadline_and_no_false_healthy_after_disconnect(self):
        self.assertEqual(self.external_status(), 'off')
        with patch.object(protect, 'local_health', return_value=True):
            self.assertTrue(protect.healthy(self.config))
            self.config['folder'] = str(self.destination)
            self.assertFalse(protect.healthy(self.config))
            protect.write_report(self.external, self.good)
            self.assertTrue(protect.healthy(self.config))
            with patch('time.time',return_value=time.time()+2701):
                self.assertEqual(self.external_status(), 'unknown')
                self.assertFalse(protect.healthy(self.config))
            protect.write_report(self.external, {'state':'verified','saved':int(time.time())-100000})
            self.assertEqual(self.external_status(), 'overdue')
            self.assertFalse(protect.healthy(self.config))
            with self.assertRaises(FileNotFoundError):
                protect.copy_once({'folder':str(self.root/'missing')})
            self.assertFalse((self.root/'missing').exists())
            self.assertEqual(self.external_status(), 'failed')
            self.assertEqual(self.archive.read_bytes(), self.data)
            self.assertEqual(protect.backup_status(filename=self.report), self.good)

    def test_local_volume_and_changed_key_are_rejected(self):
        with self.assertRaises(ValueError):
            protect.drive(self.destination)
        recipient = self.destination / 'recipient.txt'
        recipient.write_text('age1'+'z'*58)
        with patch.object(protect, 'drive', return_value=self.destination):
            with self.assertRaisesRegex(ValueError,'destinatario'):
                protect.copy_once({'folder':str(self.destination),'recipient':'different'})
        self.assertEqual(self.external_status(), 'failed')
        self.assertEqual(list(self.destination.iterdir()), [recipient])
        self.assertTrue(self.archive.is_file())

    def test_install_keeps_secret_out_of_jobs_and_reports(self):
        from argparse import Namespace
        args = Namespace(folder=None, alerts=True, port=8517)
        with patch.object(protect.getpass, 'getpass',return_value=self.url), \
             patch.object(protect.subprocess, 'run') as run:
            protect.configure(args, {})
            self.assertEqual(run.call_count, 2)
            self.assertNotIn(self.url, str(run.call_args_list))
        self.assertEqual(protect.CONFIG.stat().st_mode & 0o777, 0o600)
        self.assertEqual(json.loads(protect.CONFIG.read_text()), self.config)
        job = next(protect.AGENTS.glob('*.plist'))
        self.assertNotIn(self.url, job.read_text())
        self.assertNotIn(self.url, self.report.read_text())
        self.assertEqual(plistlib.loads(job.read_bytes())['StartInterval'], 300)
        self.assertEqual(protect.schedule('copy')['StartInterval'], 900)

    @unittest.skipUnless(shutil.which('age') and shutil.which('age-keygen'), 'age tools required')
    def test_encrypted_roundtrip_retries_corruption_and_failed_write(self):
        identity = self.root / 'test.agekey'
        subprocess.run(['age-keygen','-o',identity],check=True,stderr=subprocess.DEVNULL)
        public = subprocess.check_output(['age-keygen','-y',identity],text=True).strip()
        (self.destination/'recipient.txt').write_text(public)
        config = {'folder':str(self.destination),'recipient':public,'age':shutil.which('age')}
        with patch.object(protect,'drive',return_value=self.destination):
            with self.assertRaises(FileNotFoundError):
                protect.copy_once({**config,'age':str(self.root/'missing')})
            self.assertEqual(self.external_status(),'failed')
            self.assertEqual(len(list(self.destination.iterdir())),1)
            protect.copy_once(config)
            target = next(self.destination.glob('daily-*'))
            cipher = protect.verify_cipher(target)
            original = cipher.read_bytes()
            self.assertNotIn(self.data[:120],original)
            self.assertEqual(self.external_status(),'verified')
            protect.copy_once(config)
            self.assertEqual(cipher.read_bytes(),original)
            plain = subprocess.check_output(['age','-d','-i',identity,cipher])
            self.assertEqual(plain,self.data)
            cipher.write_bytes(b'damaged')
            with self.assertRaises(ValueError):
                protect.copy_once(config)
            self.assertEqual(self.external_status(),'failed')
            self.assertEqual(cipher.read_bytes(),b'damaged')
            self.assertEqual(self.archive.read_bytes(),self.data)
            self.assertFalse(list(self.destination.glob('.copy-*')))
