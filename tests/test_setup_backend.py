import copy
from uuid import uuid4
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from database import Database, APIError
from test_backend import workout, mutation
from test_time_accounting import bridge


def setup_value(confirmed=True):
    return {'equipment_id':'chair-one','equipment_name':'Gym · Roman chair','confirmed':confirmed,
            'adjustments':[{'id':'pad','label':'Pad position','unit':'position','value':7},
                           {'id':'angle','label':'Bench angle','unit':'degrees','value':40},
                           {'id':'mark','label':'Foot support','unit':'letter','value':None}]}

class SetupTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)/'workouts.db';self.db=Database(self.path,seed_path=False)
    def save(self,kind,entity):
        return self.db.mutate(mutation(entity,kind,base=entity.get('version',0),op=str(uuid4())))['entity']
    def test_exercise_default_roundtrip_legacy_omission_and_clear(self):
        exercise=self.save('exercise',{'id':'bench','name':'Bench','default_setup':setup_value(False)})
        self.assertEqual(exercise['default_setup'],setup_value(False))
        legacy=copy.deepcopy(exercise);legacy.pop('default_setup');legacy['name']='Bench renamed'
        kept=self.save('exercise',legacy);self.assertEqual(kept['default_setup'],setup_value(False))
        self.assertEqual(Database(self.path,seed_path=False).state()['exercises'][0]['default_setup'],setup_value(False))
        kept['default_setup']=None;self.assertIsNone(self.save('exercise',kept)['default_setup'])
        with self.assertRaises(APIError):self.save('exercise',{'id':'invalid','name':'Invalid','default_setup':setup_value(True)})
    def record(self):
        item=workout();ex=item['exercises'][0];ex['setup']=setup_value();ex['sets'][0]['setup']=setup_value();return item
    def test_equipment_and_setups_roundtrip_reporting_and_history(self):
        p={'id':'chair-one','name':'Roman chair','adjustments':[{k:v for k,v in f.items() if k!='value'} for f in setup_value()['adjustments']]}
        profile=self.save('equipment',p);record=self.save('session',self.record())
        profile['name']='Renamed chair';self.save('equipment',profile)
        saved=self.db.state()['sessions'][0]
        self.assertEqual(saved['exercises'][0]['sets'][0]['setup'],setup_value())
        with self.db.connect() as db:
            rows=db.execute('SELECT adjustment_id,value,unit,confirmed FROM completed_workout_setup_values ORDER BY adjustment_id').fetchall()
            self.assertEqual([tuple(r) for r in rows],[('angle',40,'degrees',1),('mark',None,'letter',1),('pad',7,'position',1)])
        self.assertEqual(Database(self.path,seed_path=False).export()['equipment'][0]['name'],'Renamed chair')
    def test_legacy_omission_preserves_but_explicit_clear_and_replacement_do_not(self):
        record=self.save('session',self.record());legacy=copy.deepcopy(record)
        legacy['exercises'][0].pop('setup');legacy['exercises'][0]['sets'][0].pop('setup')
        kept=self.save('session',legacy);self.assertEqual(kept['exercises'][0]['sets'][0]['setup'],setup_value())
        kept['exercises'][0]['sets'][0]['setup']=None;cleared=self.save('session',kept)
        self.assertIsNone(cleared['exercises'][0]['sets'][0]['setup'])
        with self.db.connect() as db:self.assertEqual(db.execute('SELECT count(*) FROM session_set_setups').fetchone()[0],0)
    def test_validation_unknown_units_duplicate_ids_and_template_confirmation(self):
        for field,value in [('unit','pin'),('value',-1),('value',7.5),('value',True)]:
            item=self.record();item['exercises'][0]['setup']['adjustments'][0][field]=value
            with self.assertRaises(APIError):self.save('session',item)
        item=self.record();item['exercises'][0]['setup']['adjustments']*=2
        with self.assertRaises(APIError):self.save('session',item)
        template={'id':'routine','name':'Routine','exercises':self.record()['exercises']}
        for s in template['exercises'][0]['sets']:s.update(completed=False,completed_at=None)
        with self.assertRaises(APIError):self.save('template',template)
        template['exercises'][0]['setup']['confirmed']=False
        template['exercises'][0]['sets'][0]['setup']['confirmed']=False
        self.assertFalse(self.save('template',template)['exercises'][0]['setup']['confirmed'])
    def test_duration_correction_updates_normalized_sql_and_central_projection(self):
        target=Path(self.tmp.name)/'central.db';from time_fixture import initialize
        initialize(target)
        record=self.save('session',self.record());bridge.reconcile(self.path,target)
        record['ended_at']='2026-11-22T00:30:00.000Z';saved=self.save('session',record)
        bridge.reconcile(self.path,target)
        with sqlite3.connect(target) as db:
            row=db.execute('SELECT started_at_utc,ended_at_utc,source_version FROM workout_time_sessions').fetchone()
            self.assertEqual(row[1]-row[0],1800);self.assertEqual(row[2],saved['version'])
        with self.db.connect() as db:self.assertEqual(db.execute('SELECT ended_at FROM completed_workout_sets').fetchone()[0],saved['ended_at'])
    def test_schema3_migration_preserves_every_existing_row_and_rolls_back(self):
        path=Path(self.tmp.name)/'old.db'
        with patch.object(Database,'_migrate_setups',lambda *_:None), patch.object(Database,'_migrate_weekly_plans',lambda *_:None), patch.object(Database,'_migrate_gyms',lambda *_:None):
            db=Database(path,seed_path=False);db.mutate(mutation(workout(),'session'))
        with sqlite3.connect(path) as con:
            tables=['sessions','session_exercises','session_sets','mutation_log'];before={t:con.execute(f'SELECT * FROM {t}').fetchall() for t in tables}
        original=Database._migrate_setups
        def fail(db,con):original(db,con);raise RuntimeError('injected')
        with patch.object(Database,'_migrate_setups',fail),self.assertRaises(RuntimeError):Database(path,seed_path=False)
        with sqlite3.connect(path) as con:self.assertIsNone(con.execute("SELECT name FROM sqlite_master WHERE name='equipment'").fetchone())
        Database(path,seed_path=False)
        with sqlite3.connect(path) as con:
            for t in tables:self.assertEqual(con.execute(f'SELECT * FROM {t}').fetchall(),before[t])

if __name__=='__main__':unittest.main()
