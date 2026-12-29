"""Evidence references must work on both sides of a sync, including old records."""
import json
from pathlib import Path
import unittest
from attribution.exercise_proposals import load_exercise_proposals, exercise_reference
from database import APIError, validate_classification, validate_muscle_parent

DATA = load_exercise_proposals()
NEW = DATA['supplement']


class GuidanceTests(unittest.TestCase):
    def test_reference_registry_is_additive(self):
        original = json.loads((Path(__file__).parents[1] / 'attribution/exercise_proposals_v3.json').read_text())
        self.assertEqual({k: DATA[k] for k in original}, original)
        self.assertEqual(NEW['version'], '3.1.0')
        self.assertEqual(len(NEW['exercises']), 14)
        for ident, e in NEW['exercises'].items():
            ref = {'id': ident, 'version': NEW['version']}
            self.assertEqual(exercise_reference(DATA, ref), e)
            record = {'catalogue_id': NEW['catalogue_id'], 'catalogue_version': '1.3.0',
                      'source': 'manual', 'roles': e['roles'], 'basis_proposal': ref}
            self.assertEqual(validate_classification({'muscle_attribution': record})['muscle_attribution'], record)
            for wrong in [dict(ref, version='3.0.0'), dict(ref, id='ex-leg-press')]:
                with self.assertRaises(APIError):
                    validate_classification({'muscle_attribution': dict(record, basis_proposal=wrong)})

    def test_legacy_parent_choices_remain_valid(self):
        for ident in NEW['exercises']:
            self.assertEqual(validate_muscle_parent(ident, 'my-own-variant'), ident)
            self.assertEqual(validate_muscle_parent('ex-leg-press', ident), 'ex-leg-press')
            for child in ('ex-clean', 'ex-leg-press', ident):
                with self.assertRaises(APIError):
                    validate_muscle_parent(ident, child)
