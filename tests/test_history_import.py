"""Strong history safety tests. All writes target disposable databases."""
import copy
import csv
import io
import json
import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
from database import APIError, Database
from history_import import HEADERS, parse, handle, timestamp
from test_backend import mutation, workout


def export(rows=None):
    output=io.StringIO(newline=''); writer=csv.writer(output);writer.writerow(HEADERS)
    for changes in rows or [{}]:
        row=dict(zip(HEADERS,['2026-11-20 10:00:00','Imported session','1h 2m','Odd Row','1','100','8','','','Grip, "neutral"\nsecond line','Source workout note','8.5']))
        row.update(changes);writer.writerow([row[k] for k in HEADERS])
    return output.getvalue()

class ImportTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.db=Database(Path(self.tmp.name)/'qa.sqlite3')
        self.source=export([{}, {'Set Order':'W','Notes':''}, {'Set Order':'W','Notes':''}, {'Set Order':'Rest Timer','Weight':'0','Reps':'0','Seconds':'90','Notes':''}, {'Set Order':'F','Reps':'0','Notes':''}, {'Set Order':'1','Notes':'Different grip'}])
        self.request={'text':self.source,'request_id':'test-one'}
    def call(self,action='preview',**kw):return handle(self.db,{**self.request,'action':action,**kw})
    def saved(self):return [s for s in self.db.state()['sessions'] if s['status']=='completed']
    def detail(self,b):return self.call('detail',batch_id=b['id'])['batch']
    def review(self,b,**kw):return self.call('review',batch_id=b['id'],version=b['version'],**kw)['batch']
    def test_unknowns_source_rows_markers_blocks_and_atomic_backup(self):
        before=self.db.export();p=self.call();self.assertEqual(self.db.export()['sessions'],before['sessions'])
        self.assertEqual(p['counts']['sets'],5);self.assertEqual(p['counts']['rest_rows'],1)
        b=self.call('commit')['batch'];s=self.saved()[0]
        self.assertFalse(s['import_source']['date_confirmed']);self.assertFalse(s['import_source']['duration_confirmed'])
        self.assertEqual(s['started_at'],s['ended_at']);self.assertEqual(len(s['exercises']),2)
        sets=[r for e in s['exercises'] for r in e['sets']]
        self.assertEqual([r['type'] for r in sets],['normal','warmup','warmup','failure','normal'])
        self.assertEqual(len({r['id'] for r in sets}),5);self.assertEqual(sum(r['completed'] for r in sets),4)
        self.assertTrue(all(r['weight'] is None and r['import_source']['weight_raw']=='100' for r in sets))
        self.assertEqual(sets[0]['effort'],{'scale':'rpe','value':8.5})
        self.assertTrue(all(e['setup'] is None and e['muscle_attribution'] is None and not e['import_source']['comparison'] for e in s['exercises']))
        self.assertTrue(next(e for e in self.db.state()['exercises'] if e['id']==s['exercises'][0]['exercise_id'])['archived'])
        self.assertEqual(self.detail(b)['source_text'],self.source)
        self.assertNotIn('source_text',self.db.state()['history_imports'][0])
        self.assertEqual(self.db.export()['history_imports'][0]['source_text'],self.source)
    def test_units_corrections_and_created_exercise_review(self):
        key=parse(self.source)['workouts'][0]['key']
        decision={'Odd Row':{'action':'create','name':'Neutral cable row','measurement':'weight_reps','weight_mode':'logged_load','weight_unit':'lb','comparison':True}}
        options={'weight_unit':'unknown','timezone':'+08:00'}
        overrides={key:{'rows':{'2':{'weight':'110','weight_unit':'kg','reps':'9','rpe':'9'}}}}
        b=self.call('commit',decisions=decision,options=options,overrides=overrides)['batch']
        e=self.saved()[0]['exercises'][0];self.assertEqual(e['sets'][0]['weight'],110);self.assertEqual(e['sets'][0]['reps'],9)
        self.assertAlmostEqual(e['sets'][1]['weight'],45.359237);self.assertTrue(e['import_source']['comparison'])
        decision['Odd Row']['name']='Reviewed custom row';b=self.review(b,decisions=decision)
        self.assertEqual(next(x for x in self.db.state()['exercises'] if x['id']==e['exercise_id'])['name'],'Reviewed custom row')
        self.assertEqual(len(self.detail(b)['decision_history']),1);self.assertEqual(self.detail(b)['source_text'],self.source)
        overrides[key]['weight_unit']='kg';self.review(b,overrides=overrides)
        self.assertEqual(self.saved()[0]['exercises'][0]['sets'][1]['weight'],100)
    def test_mapping_does_not_infer_setup_or_muscles_and_exclusion(self):
        target=next(e for e in self.db.state()['exercises'] if e['id']=='ex-bench-press-barbell')
        decisions={'Odd Row':{'action':'map','target_id':target['id']}}
        b=self.call('commit',decisions=decisions)['batch'];e=self.saved()[0]['exercises'][0]
        self.assertEqual(e['exercise_id'],target['id']);self.assertIsNone(e['muscle_attribution']);self.assertIsNone(e['setup']);self.assertFalse(e['import_source']['comparison'])
        decisions['Odd Row']['comparison']=True
        with self.assertRaises(APIError):self.review(b,decisions=decisions)
        key=parse(self.source)['workouts'][0]['key'];self.review(b,overrides={key:{'rows':{'3':{'exclude':True}}}})
        self.assertEqual(sum(len(e['sets']) for e in self.saved()[0]['exercises']),4)
    def test_repeat_and_concurrent_commit_idempotence(self):
        with ThreadPoolExecutor(max_workers=3) as pool:results=list(pool.map(lambda _:self.call('commit'),range(3)))
        self.assertEqual(sum(not r['replayed'] for r in results),1);self.assertEqual(len(self.saved()),1)
        self.assertTrue(self.call('commit',request_id='different')['replayed'])
        second=export([{}, {'Date':'2026-11-21 10:00:00'}]);first=self.call('commit',text=export(),request_id='another',overrides={parse(export())['workouts'][0]['key']:{'allow_overlap':True}})['batch']
        p=self.call(text=second);self.assertEqual(p['counts']['skipped_workouts'],1)
        self.call('commit',text=second,request_id='third');self.assertEqual(len(self.saved()),3)
    def test_possible_existing_workout_requires_explicit_override(self):
        original=workout();original.update(started_at='2026-11-20T10:00:30+08:00',ended_at='2026-11-20T11:00:30+08:00')
        self.db.mutate(mutation(original,'session'));p=self.call(options={'timezone':'+08:00'})
        self.assertEqual(p['counts']['workouts'],0);self.assertTrue(p['workouts'][0]['overlap']);self.assertTrue(self.call()['workouts'][0]['overlap'])
        key=p['workouts'][0]['key'];self.call('commit',options={'timezone':'+08:00'},overrides={key:{'allow_overlap':True}})
        self.assertEqual(len(self.saved()),2);self.assertEqual(next(s for s in self.saved() if s['id']=='workout-1')['name'],'Morning Workout')
    def test_failure_rolls_back_entire_batch(self):
        old=self.db._write;count=0
        def fail(con,kind,entity):
            nonlocal count
            count+=1;old(con,kind,entity)
            if count==2:raise RuntimeError('injected failure')
        before=self.db.state()
        with patch.object(self.db,'_write',side_effect=fail):
            with self.assertRaises(RuntimeError):self.call('commit')
        self.assertEqual(self.db.state(),before)
    def test_undo_preserves_archive_and_other_workouts_and_allows_reimport(self):
        self.db.mutate(mutation(workout(),'session'));b=self.call('commit')['batch']
        self.call('undo',batch_id=b['id'],version=b['version']);self.assertEqual([s['id'] for s in self.saved()],['workout-1'])
        self.assertEqual(self.detail(b)['source_text'],self.source)
        with self.assertRaises(APIError):self.call('undo',batch_id=b['id'],version=b['version'])
        self.call('commit',request_id='new-attempt');self.assertEqual(len(self.saved()),2)
    def test_external_edits_and_forged_metadata_are_protected(self):
        b=self.call('commit')['batch'];s=self.saved()[0];s['name']='External edit';self.db.mutate(mutation(s,'session',s['version'],'external'))
        for action in ['review','undo']:
            with self.assertRaises(APIError):self.call(action,batch_id=b['id'],version=b['version'])
        new=workout('forged');new['import_source']={'batch_id':b['id'],'date_confirmed':False}
        with self.assertRaises(APIError):self.db.mutate(mutation(new,'session',0,'forged'))
        changed=copy.deepcopy(self.saved()[0]);changed['import_source']['date_confirmed']=True
        with self.assertRaises(APIError):self.db.mutate(mutation(changed,'session',changed['version'],'forge-edit'))
    def test_created_library_edits_cannot_be_overwritten_by_review(self):
        d={'Odd Row':{'action':'create','name':'Custom import row'}};b=self.call('commit',decisions=d)['batch']
        ex=next(e for e in self.db.state()['exercises'] if e['name']=='Custom import row');ex['name']='Library edit';self.db.mutate(mutation(ex,base=ex['version'],op='library-edit'))
        with self.assertRaises(APIError):self.review(b,decisions=d)
        self.assertEqual(next(e for e in self.db.state()['exercises'] if e['id']==ex['id'])['name'],'Library edit')
    def test_duration_review_distance_zero_and_timezone_validation(self):
        text=export([{'Duration':'170h 4m','Exercise Name':'Cycling','Reps':'0','Weight':'0','Distance':'0','Seconds':'1200'}])
        b=self.call('commit',text=text,options={'timezone':'Australia/Perth','distance_unit':'km'})['batch']
        self.assertFalse(self.saved()[0]['import_source']['duration_confirmed']);self.assertFalse(self.saved()[0]['exercises'][0]['sets'][0]['completed']) if self.saved()[0]['exercises'][0]['measurement']=='distance_duration' else None
        key=parse(text)['workouts'][0]['key'];self.review(b,overrides={key:{'duration_seconds':3600,'confirm_duration':True}})
        self.assertTrue(self.saved()[0]['import_source']['duration_confirmed'])
        for local in ['2026-11-01 01:30:00','2026-03-08 02:30:00']:
            with self.assertRaises(APIError):timestamp(local,'America/New_York')
        self.assertEqual(timestamp('2026-11-01 01:30:00','-05:00').hour,6)
    def test_parser_quotes_bom_and_invalid_input(self):
        self.assertEqual(parse('\ufeff'+self.source)['rows'][0]['Notes'],'Grip, "neutral"\nsecond line')
        for text in ['bad\ncsv',export([{'Weight':'nan'}]),export([{'Set Order':'mystery'}]),export([{'RPE':'10.5'}]),export([{'Date':'not-a-date'}]),export([{'Reps':'1.5'}]),self.source+'"unfinished']:
            with self.subTest(text=text[:30]),self.assertRaises(APIError):parse(text)
    def test_unconfirmed_import_never_enters_central_time_accounting(self):
        import time_accounting as bridge
        from contextlib import closing
        target=Path(self.tmp.name)/'time.db';from time_fixture import initialize
        initialize(target)
        b=self.call('commit')['batch'];bridge.reconcile(self.db.path,target)
        with closing(bridge._pipeline.connect(target,True)) as con:self.assertEqual(con.execute('SELECT COUNT(*) FROM workout_time_sessions').fetchone()[0],0)
        b=self.review(b,options={'timezone':'+08:00'});bridge.reconcile(self.db.path,target)
        with closing(bridge._pipeline.connect(target,True)) as con:self.assertEqual(con.execute('SELECT COUNT(*) FROM workout_time_sessions').fetchone()[0],1)
        self.call('undo',batch_id=b['id'],version=b['version']);bridge.reconcile(self.db.path,target)
        with closing(bridge._pipeline.connect(target,True)) as con:self.assertEqual(con.execute('SELECT COUNT(*) FROM workout_time_sessions').fetchone()[0],0)
    @unittest.skipUnless(os.environ.get('STRONG_REFERENCE_CSV'),'Personal reference supplied explicitly; never bundled')
    def test_reference_export_roundtrip(self):
        source=Path(os.environ['STRONG_REFERENCE_CSV']).read_bytes();text=source.decode('utf-8')
        p=self.call(text=text);self.assertEqual((p['counts']['source_workouts'],p['counts']['sets'],p['counts']['rest_rows']),(736,7628,1158))
        b=self.call('commit',text=text)['batch'];self.assertEqual(len(self.saved()),736)
        self.assertEqual(self.db.export()['history_imports'][0]['source_text'].encode('utf-8'),source)
        with self.db.connect() as con:self.assertEqual(con.execute('PRAGMA foreign_key_check').fetchall(),[])
        self.call('undo',batch_id=b['id'],version=b['version']);self.assertEqual(self.saved(),[])
        self.assertEqual(Path(os.environ['STRONG_REFERENCE_CSV']).read_bytes(),source)

if __name__=='__main__':unittest.main()
