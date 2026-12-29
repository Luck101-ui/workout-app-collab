"""Exercise descriptions and suggestions are independent of saved training decisions."""
import json
import tempfile
import unittest
from pathlib import Path

from database import Database
from test_backend import mutation, workout


ROOT = Path(__file__).resolve().parents[1]
SEEDS = {e['id']: e for e in json.loads((ROOT / 'seed_exercises.json').read_text())}
DESCRIPTIONS = json.loads((ROOT / 'exercise_descriptions.json').read_text())
DEFAULTS = json.loads((ROOT / 'attribution/movement_defaults.json').read_text())['exercises']
PATTERNS = json.loads((ROOT / 'attribution/movements.json').read_text())['families']


class MovementGuidanceTests(unittest.TestCase):
    def test_exercise_and_movement_descriptions_cover_the_catalogues(self):
        descriptions = DESCRIPTIONS['exercises']
        self.assertEqual(set(descriptions), set(SEEDS))
        keys = {item['id'] for item in PATTERNS}
        self.assertEqual(len(keys), len(PATTERNS))
        self.assertEqual(set(DESCRIPTIONS['families']), keys)
        self.assertEqual(set(DEFAULTS), set(SEEDS) - {'ex-around-the-world'})
        for key, seed in SEEDS.items():
            with self.subTest(key=key):
                self.assertEqual(descriptions[key]['name'], seed['name'])
                self.assertTrue(descriptions[key]['text'].strip())
                if key in DEFAULTS:
                    self.assertEqual(DEFAULTS[key]['name'], seed['name'])
                    self.assertIn(DEFAULTS[key]['family'], keys - {'other'})
        lifts = ['clean', 'clean-and-jerk', 'jerk', 'power-clean', 'power-snatch', 'snatch']
        self.assertEqual(len({descriptions['ex-' + lift]['text'] for lift in lifts}), len(lifts))

    def test_new_pattern_choices_survive_sync_without_reclassifying_session_history(self):
        choices = {
            'ex-box-jump': 'jump',
            'ex-clamshell-resistance-band': 'hip_external_rotation',
            'ex-glute-kickback-cable': 'hip_extension',
            'ex-glute-kickback-machine': 'hip_extension',
            'ex-tibialis-raise': 'ankle_dorsiflexion',
        }
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'library.db'
            db = Database(path, seed_path=False)
            for key, movement in choices.items():
                self.assertEqual(DEFAULTS[key]['family'], movement)
                original = {**SEEDS[key], 'movement_family': movement}
                exercise = db.mutate(mutation(original, op='add-' + key))['entity']
                session = workout('session-' + key)
                session['exercises'][0].update(
                    exercise_id=key, movement_family=movement,
                    **{field: exercise[field] for field in ('name', 'category', 'measurement', 'body_part')})
                db.mutate(mutation(session, 'session', op='log-' + key))
                db.mutate(mutation({**exercise, 'movement_family': None},
                                   base=exercise['version'], op='clear-' + key))
            reopened = Database(path, seed_path=False).state()
            self.assertTrue(all(e['movement_family'] is None for e in reopened['exercises']))
            snapshots = {e['exercise_id']: e['movement_family']
                         for session in reopened['sessions'] for e in session['exercises']}
            self.assertEqual(snapshots, choices)
