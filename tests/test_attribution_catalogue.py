import copy
import unittest
from attribution import load_catalogue, validate_catalogue


class CatalogueTests(unittest.TestCase):
    def setUp(self):
        self.data = load_catalogue()

    def test_confirmed_choices(self):
        targets = {t['entity_id'] for t in self.data['profile']['targets']}
        self.assertEqual(len(targets), 32)
        self.assertTrue({'muscle.triceps_brachii','muscle.biceps_brachii','muscle.biceps_femoris',
                         'muscle.gastrocnemius','collection.neck_flexors','collection.neck_extensors'} <= targets)
        self.assertNotIn('muscle.soleus', targets)
        self.assertFalse(any('short_head' in t or 'long_head' in t for t in targets))

    def test_parent_fallback_does_not_expand_targets(self):
        targets = self.data['profile']['targets']
        pecs = [t for t in targets if t['entity_id'].startswith('region.pectoralis_major.')]
        self.assertEqual(len(pecs), 2)
        self.assertTrue(all(t['fallback_entity_id'] == 'muscle.pectoralis_major' for t in pecs))
        self.assertNotIn('muscle.pectoralis_major', {t['entity_id'] for t in targets})

    def test_invalid_catalogues_rejected(self):
        def duplicate(d): d['entities'].append(copy.deepcopy(d['entities'][0]))
        def missing(d): next(x for x in d['entities'] if x['kind']=='collection')['members'].append('muscle.missing')
        def cycle(d): next(x for x in d['entities'] if x['id']=='muscle.pectoralis_major')['part_of']='region.pectoralis_major.clavicular'
        def fallback(d): d['profile']['targets'][0]['fallback_entity_id']='muscle.biceps_brachii'
        def inactive(d): d['profile']['inactive_entity_ids'].append(d['profile']['targets'][0]['entity_id'])
        def version(d): d['schema_version']=99
        for change in [duplicate,missing,cycle,fallback,inactive,version]:
            with self.subTest(change=change.__name__):
                data=copy.deepcopy(self.data)
                change(data)
                with self.assertRaises(ValueError): validate_catalogue(data)

    def test_reads_are_independent(self):
        self.data['profile']['targets'].clear()
        self.assertEqual(len(load_catalogue()['profile']['targets']),32)

    def test_overlap_is_explicit(self):
        nodes={n['id']:n for n in self.data['entities']}
        self.assertIn('muscle.longissimus', nodes['collection.erector_spinae']['members'])
        self.assertIn('muscle.longissimus_cervicis', nodes['collection.neck_extensors']['members'])
        self.assertEqual(nodes['muscle.longissimus_cervicis']['part_of'],'muscle.longissimus')


if __name__ == '__main__': unittest.main()
