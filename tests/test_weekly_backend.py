"""Reusable weeks keep shared references and immutable execution prescriptions."""
import copy
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4
from database import Database, APIError
from test_planner_backend import plan, phase
from test_backend import workout, mutation

class WeeklyTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)/'weekly.db';self.db=Database(self.path,seed_path=False)
    def save(self,kind,item):
        return self.db.mutate(mutation(item,kind,base=item.get('version',0),op=str(uuid4())))['entity']
    def template(self):
        return {'id':'upper','name':'Upper A','folder':'','exercises':plan()['exercises']}
    def week(self):
        self.save('template',self.template())
        return {'id':'split','name':'Arm split','week_start':None,'phase_id':None,'slots':[{'id':'mon','weekday':0,'template_id':'upper'},{'id':'thu','weekday':3,'template_id':'upper'}]}
    def test_shared_references_pin_and_old_client_omission(self):
        week=self.save('weekly_plan',self.week());self.assertEqual(len(week['slots']),2)
        template=self.db.state()['templates'][0];template['pinned']=True;template=self.save('template',template)
        template.pop('pinned');template['name']='Shared edit';template=self.save('template',template)
        self.assertTrue(template['pinned']);self.assertEqual(self.db.state()['weekly_plans'][0],week)
        week['pinned']=True;week['slots'].pop();self.save('weekly_plan',week)
        self.assertEqual(len(self.db.state()['templates']),1)
        self.assertTrue(self.db.export()['weekly_plans'][0]['pinned'])
    def test_validation_replay_conflict_and_missing_references(self):
        week=self.week();req=mutation(week,'weekly_plan',op='add-week');first=self.db.mutate(req)
        self.assertTrue(self.db.mutate(req)['replayed'])
        with self.assertRaises(APIError):self.save('weekly_plan',week)
        for field,value in [('week_start','2026-11-24'),('phase_id','missing'),('pinned',1),('slots',[{'id':'x','weekday':7,'template_id':'upper'}]),('slots',[{'id':'x','weekday':0,'template_id':'missing'}])]:
            bad=copy.deepcopy(first['entity']);bad[field]=value
            with self.assertRaises(APIError):self.save('weekly_plan',bad)
        self.assertEqual(len(self.db.state()['weekly_plans']),1)
    def test_weekly_execution_snapshot_is_immutable_even_after_template_edits(self):
        week=self.save('weekly_plan',self.week());p=plan();ph=phase()
        # A reusable split can be run outside its associated period; the explicit
        # period rules are retained, without rewriting the actual execution date.
        p['date']='2027-04-05';p['id']='plan-'+p['date']
        w=workout();w['source_plan_id']=p['id'];w['plan_snapshot']={'plan':p,'phase':ph,'weekly_plan':{'id':week['id'],'name':week['name'],'weekday':0,'template_id':'upper'}}
        saved=self.save('session',w)
        t=self.db.state()['templates'][0];t['exercises']=[];self.save('template',t)
        self.assertEqual(self.db.state()['sessions'][0]['plan_snapshot'],saved['plan_snapshot'])
        changed=copy.deepcopy(saved);changed['plan_snapshot']['weekly_plan']['weekday']=3
        with self.assertRaisesRegex(APIError,'cannot be changed'):self.save('session',changed)
        legacy=copy.deepcopy(saved);legacy.pop('plan_snapshot');legacy.pop('source_plan_id');legacy['notes']='Old client edit'
        self.assertEqual(self.save('session',legacy)['plan_snapshot'],saved['plan_snapshot'])
    def test_schema4_conversion_preserves_all_original_rows_and_is_idempotent(self):
        old=Path(self.tmp.name)/'old.db'
        with patch.object(Database,'_migrate_weekly_plans',lambda *_:None):
            db=Database(old,seed_path=False)
            db.mutate(mutation(plan(),'plan',op='plan'))
            db.mutate(mutation(phase(),'phase',op='phase'))
            db.mutate(mutation(workout(),'session',op='session'))
        with sqlite3.connect(old) as c:
            tables=['plans','phases','templates','sessions','session_exercises','session_sets','session_set_setups','mutation_log'];before={t:c.execute('SELECT * FROM '+t).fetchall() for t in tables}
        original=Database._migrate_weekly_plans
        def fail(db,c):original(db,c);raise RuntimeError('rollback')
        with patch.object(Database,'_migrate_weekly_plans',fail),self.assertRaises(RuntimeError):Database(old,seed_path=False)
        with sqlite3.connect(old) as c:
            self.assertIsNone(c.execute("SELECT name FROM sqlite_master WHERE name='weekly_plans'").fetchone())
            for t in tables:self.assertEqual(c.execute('SELECT * FROM '+t).fetchall(),before[t])
        db=Database(old,seed_path=False);state=db.state()
        self.assertEqual(len(state['weekly_plans']),1);self.assertEqual(len(state['templates']),1)
        self.assertEqual(state['templates'][0]['exercises'],state['plans'][0]['exercises'])
        with sqlite3.connect(old) as c:
            for t in tables:
                if t!='templates':self.assertEqual(c.execute('SELECT * FROM '+t).fetchall(),before[t])
            self.assertEqual(c.execute('PRAGMA integrity_check').fetchone()[0],'ok')
        self.assertEqual(Database(old,seed_path=False).state(),state)

if __name__=='__main__':unittest.main()
