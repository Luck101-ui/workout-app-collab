"""Catalogue rule IDs round-trip without converting legacy phase rules."""
import copy
from test_planner_backend import PlannerBackendTests, phase, rule, planned_session
from database import APIError

class CatalogueRuleTests(PlannerBackendTests):
    def test_catalogue_rules_roundtrip_and_snapshot(self):
        item = phase()
        item['rules']['muscle.triceps_brachii'] = rule()
        item['rules']['region.pectoralis_major.clavicular'] = rule()
        item['rules']['muscle.pectoralis_major'] = rule()
        saved = self.save('phase', item)
        self.assertEqual(saved['rules'], item['rules'])
        self.assertEqual(self.db.export()['phases'][0]['rules'], item['rules'])
        session = planned_session()
        session['plan_snapshot']['phase'] = item
        frozen = self.save('session', session)
        changed = copy.deepcopy(saved)
        changed['rules']['muscle.triceps_brachii']['volume_min'] = 6
        self.save('phase', changed, base=1)
        self.assertEqual(self.db.state()['sessions'][0]['plan_snapshot'], frozen['plan_snapshot'])
        self.assertEqual(changed['rules']['chest'], item['rules']['chest'])

    def test_unselected_anatomy_and_invalid_catalogue_rule_rejected(self):
        for key in ['muscle.soleus', 'left.rectus_femoris', 'invented']:
            item = phase()
            item['rules'][key] = rule()
            with self.subTest(key=key), self.assertRaises(APIError):
                self.save('phase', item)
        item = phase()
        item['rules']['muscle.triceps_brachii'] = rule()
        item['rules']['muscle.triceps_brachii']['volume_max'] = 1
        with self.assertRaises(APIError):
            self.save('phase', item)
