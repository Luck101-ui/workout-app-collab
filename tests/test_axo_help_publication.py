"""A content update can advance, retry or fail without damaging the prior edition."""
import copy
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

from build_axo_help import compile_bank, publish


class HelpPublicationTests(unittest.TestCase):
    def test_monotonic_publication_and_last_good_bytes(self):
        bank, data = compile_bank()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            folder = root / 'axo-help/v2'
            publish(root, bank, data)
            publish(root, bank, data)
            first = (folder / 'latest.json').read_bytes()
            self.assertEqual(json.loads(first)['sha256'], hashlib.sha256(data).hexdigest())
            with self.assertRaisesRegex(ValueError, 'already used'):
                publish(root, bank, data + b' ')
            self.assertEqual((folder / 'latest.json').read_bytes(), first)
            next_bank = copy.deepcopy(bank)
            next_bank['edition'] += 1
            next_bank['topics'][0]['answer'] = 'New synthetic explanation'
            updated = json.dumps(next_bank).encode()
            publish(root, next_bank, updated)
            self.assertEqual((folder / f"edition-{bank['edition']}.json").read_bytes(), data)
            with self.assertRaisesRegex(ValueError, 'newer edition'):
                publish(root, bank, data)
            self.assertEqual(json.loads((folder / 'latest.json').read_text())['sha256'],
                             hashlib.sha256(updated).hexdigest())


if __name__ == '__main__':
    unittest.main()
