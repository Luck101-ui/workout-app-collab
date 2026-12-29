"""The checked-in reference must agree with the web seed and survive offline packaging."""
import copy
import json
import unittest

import build_exercise_identity as identity


class IdentityCatalogueTests(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(identity.REFERENCE.read_text())
        self.seeds = json.loads((identity.SEEDS / 'seed_exercises.json').read_text())
        self.a, self.b = [e['id'] for e in self.seeds[:2]]

    def alias(self, ident, name='Shared term', scope='search', source=''):
        return dict(exercise_id=ident, label=name, key=identity.lookup_key(name),
                    scope=scope, locale='en', source=source)

    def test_full_reference_matches_web_and_frozen_edition(self):
        identity.validate(self.data, self.seeds)
        versions = json.loads(identity.VERSIONS.read_text())
        self.assertEqual(versions[str(self.data['version'])], identity.digest(self.data))
        self.assertEqual({e['id'] for e in self.seeds}, {e['id'] for e in self.data['exercises']})
        self.assertEqual(identity.lookup_key(' ÉZ–Bar / 2.0 '), 'ez bar 2 0')
        self.assertNotEqual(identity.lookup_key('high to low'), identity.lookup_key('low to high'))

    def test_reference_drift_fails_before_packaging(self):
        for field in ('id', 'name', 'equipment_id', 'family_id', 'category', 'measurement'):
            with self.subTest(field=field), self.assertRaises(ValueError):
                data = copy.deepcopy(self.data)
                data['exercises'][0][field] = 'unknown'
                identity.validate(data, self.seeds)
        with self.assertRaises(ValueError):
            self.data['exercises'][0] = self.data['exercises'][1]
            identity.validate(self.data, self.seeds)

    def test_discovery_can_be_ambiguous_but_display_choices_must_be_unique(self):
        self.data['aliases'] = [self.alias(i) for i in (self.a, self.b)]
        self.data['aliases'] += [self.alias(i, scope='import', source='source-app') for i in (self.a, self.b)]
        identity.validate(self.data, self.seeds)
        for invalid in (
            [self.alias(self.a, scope='display'), self.alias(self.b, 'Shared-Term', 'display')],
            [self.alias(self.b, self.seeds[0]['name'], 'display')],
            [self.alias(self.a), self.alias(self.a)],
            [self.alias(self.a, scope='import')],
            [self.alias(self.a, scope='mistyped')],
            [self.alias('missing')],
            [self.alias(self.a, '---')],
            [dict(self.alias(self.a), key='wrong')],
        ):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                identity.validate({**self.data, 'aliases': invalid}, self.seeds)
