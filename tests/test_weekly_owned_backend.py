"""Persistence, legacy upgrades and preset recovery for plan-owned workouts."""
import copy
import json
from unittest.mock import patch
from database import Database, APIError
from test_weekly_backend import WeeklyTests
from weekly_templates import recover_preset


class OwnedWeeklyTests(WeeklyTests):
    def test_embedded_workout_needs_no_library_record(self):
        template = self.template()
        week = {'id':'owned','name':'Own week','slots':[{'id':'mon','weekday':0,'template_id':template['id'],'template':template}]}
        saved = self.save('weekly_plan', week)
        self.assertEqual(self.db.state()['templates'], [])
        self.assertEqual(saved['slots'][0]['template']['exercises'][0]['name'], template['exercises'][0]['name'])
        reopened = Database(self.path, seed_path=False)
        self.assertEqual(reopened.export()['weekly_plans'][0], saved)
        bad = copy.deepcopy(saved);bad['slots'][0]['template']['id']='wrong'
        with self.assertRaises(APIError): self.save('weekly_plan',bad)
        bad = copy.deepcopy(saved);bad['slots'][0]['template']['exercises'][0]['sets'][0]['reps']=-2
        with self.assertRaises(APIError): self.save('weekly_plan',bad)

    def test_library_lifecycle_and_old_client_cannot_change_owned_copy(self):
        week = self.save('weekly_plan',self.week())
        original = copy.deepcopy(week['slots'])
        template = self.db.state()['templates'][0]
        template.update(name='Library edit', archived=True, exercises=[])
        template = self.save('template', template)
        template['deleted']=True;self.save('template',template)
        self.assertEqual(self.db.state()['weekly_plans'][0]['slots'], original)
        # An old device omits the added field while moving Thursday to Friday.
        for slot in week['slots']: slot.pop('template')
        week['slots'][1]['weekday']=4
        week=self.save('weekly_plan',week)
        self.assertEqual(week['slots'][1]['template'],original[1]['template'])
        week['slots'][0]['template']['name']='Only Monday';week=self.save('weekly_plan',week)
        self.assertEqual(week['slots'][1]['template']['name'],'Upper A')
        self.assertTrue(self.db.state()['templates'][0]['deleted'])

    def test_backfill_preserves_custom_archive_and_recovers_only_known_presets(self):
        week=self.save('weekly_plan',self.week())
        template=self.db.state()['templates'][0]
        template.update(archived=True,name='Customized upper');template=self.save('template',template)
        for slot in week['slots']: slot.pop('template')
        week['slots'] += [{'id':'bench','weekday':5,'template_id':'split-bench-strength-v1-day-0'},
                          {'id':'lost','weekday':6,'template_id':'deleted-custom'}]
        with self.db.connect() as con:self.db._write(con,'weekly_plan',week)
        before=self.db.state()
        original=Database._backfill_weekly_templates
        def fail(db,con):original(db,con);raise RuntimeError('rollback')
        with patch.object(Database,'_backfill_weekly_templates',fail),self.assertRaises(RuntimeError):
            Database(self.path,seed_path=False)
        self.assertEqual(self.db.state(),before)
        after=Database(self.path,seed_path=False).state()
        upgraded=after['weekly_plans'][0]
        self.assertEqual(upgraded['version'],week['version'])
        self.assertEqual(upgraded['updated_at'],week['updated_at'])
        self.assertEqual(upgraded['slots'][0]['template']['name'],'Customized upper')
        self.assertFalse(upgraded['slots'][0]['template']['archived'])
        self.assertEqual(upgraded['slots'][2]['template']['name'],'Bench heavy')
        self.assertNotIn('template',upgraded['slots'][3])
        for key in before:
            if key!='weekly_plans':self.assertEqual(after[key],before[key])
        self.assertEqual(Database(self.path,seed_path=False).state(),after)
        self.assertIsNone(recover_preset('split-bench-strength-v999-day-0'))
        # Moving/removing truly lost old custom slots remains possible.
        upgraded['slots'][3]['weekday']=2;self.save('weekly_plan',upgraded)

    def test_legacy_template_delete_freezes_the_previous_prescription(self):
        week=self.save('weekly_plan',self.week())
        for slot in week['slots']:slot.pop('template')
        with self.db.connect() as con:self.db._write(con,'weekly_plan',week)
        template=self.db.state()['templates'][0];template['deleted']=True
        self.save('template',template)
        self.assertEqual(self.db.state()['weekly_plans'][0]['slots'][0]['template']['name'],'Upper A')


if __name__=='__main__':
    import unittest
    unittest.main()
