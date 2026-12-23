"""All source and destination databases are isolated temporary fixtures."""
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from test_backend import workout, mutation
from database import Database
from server import WorkoutServer
import time_accounting as bridge
from time_fixture import initialize

class ProjectionTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.source=Database(Path(self.tmp.name)/'workouts.db')
        self.target=Path(self.tmp.name)/'central.db';initialize(self.target)
    def rows(self,sql='SELECT * FROM workout_time_sessions'):
        with closing(bridge._pipeline.connect(self.target,True)) as db:return db.execute(sql).fetchall()
    def save(self,value,base=0,op='first'):
        return self.source.mutate(mutation(value,'session',base,op))['entity']
    def sync(self):return bridge.reconcile(self.source.path,self.target)
    def test_completion_replay_edit_discard_and_restore(self):
        entity=self.save(workout(status='active'));self.sync();self.assertEqual(self.rows(),[])
        entity.update(status='completed',ended_at='2026-11-22T09:00:00+08:00')
        entity=self.save(entity,1,'finish');self.sync();self.sync()
        self.assertEqual(len(self.rows()),1);self.assertEqual(self.rows()[0][3]-self.rows()[0][2],3600)
        entity.update(name='Renamed',ended_at='2026-11-22T09:30:00+08:00')
        entity=self.save(entity,2,'edit');self.sync()
        self.assertEqual(self.rows()[0][1],'Renamed');self.assertEqual(self.rows()[0][3]-self.rows()[0][2],5400)
        entity['status']='discarded';entity=self.save(entity,3,'discard');self.sync();self.assertEqual(self.rows(),[])
        entity['status']='completed';self.save(entity,4,'restore');self.sync();self.assertEqual(len(self.rows()),1)
    def test_cutoff_and_perth_midnight(self):
        e=workout();e.update(started_at='2026-11-16T23:30:00+08:00',ended_at='2026-11-17T00:30:00+08:00');self.save(e)
        e=workout('overnight');e.update(started_at='2026-11-22T23:30:00+08:00',ended_at='2026-11-23T00:30:00+08:00');self.save(e,op='overnight');self.sync()
        self.assertEqual(self.rows('SELECT date,sum(duration_seconds) FROM daily_workout_time GROUP BY date'),[('2026-11-17',1800),('2026-11-22',1800),('2026-11-23',1800)])
    def test_missing_source_retains_projection_and_checkpoint(self):
        self.save(workout());self.sync();prior=self.rows()
        with self.assertRaises(sqlite3.Error):bridge.reconcile(Path(self.tmp.name)/'missing.db',self.target)
        self.assertEqual(self.rows(),prior)
        success,error=self.rows("SELECT last_success_at,last_error FROM sync_state WHERE source='workout_app'")[0]
        self.assertTrue(success);self.assertTrue(error);self.assertFalse((Path(self.tmp.name)/'missing.db').exists())
        self.sync();self.assertIsNone(self.rows("SELECT last_error FROM sync_state WHERE source='workout_app'")[0][0])
    def test_malformed_source_is_atomic_and_does_not_delete_old_rows(self):
        self.save(workout());self.sync();prior=self.rows()
        with self.source.connect() as db:db.execute("UPDATE sessions SET started_at='invalid'")
        with self.assertRaises(ValueError):self.sync()
        self.assertEqual(self.rows(),prior)
    def test_absent_target_does_not_create_or_break_workout_save(self):
        worker=bridge.TimeAccounting(self.source.path,Path(self.tmp.name)/'missing.db');worker.tick()
        self.assertEqual(worker.status['last_error'],'OperationalError')
        self.assertFalse((Path(self.tmp.name)/'missing.db').exists());self.save(workout());self.assertEqual(len(self.source.state()['sessions']),1)
    def test_parallel_retries_never_duplicate_and_leave_toggl_untouched(self):
        self.save(workout())
        with closing(bridge._pipeline.connect(self.target)) as db,db:db.execute("INSERT INTO sessions(workspace_id,external_id,started_at_utc,ended_at_utc,description) VALUES('toggl','1',1,2,'preserve')")
        with ThreadPoolExecutor(max_workers=3) as pool:list(pool.map(lambda _:self.sync(),range(3)))
        self.assertEqual(len(self.rows()),1);self.assertEqual(self.rows('SELECT description FROM sessions'),[('preserve',)])
    def test_server_periodic_and_requested_retry_without_new_job(self):
        server=WorkoutServer(('127.0.0.1',0),self.source,time_db=self.target);self.addCleanup(server.server_close)
        server.service_actions();self.assertIsNone(server.time_accounting.status['last_error'])
        self.save(workout());server.time_accounting.request();server.service_actions();self.assertEqual(len(self.rows()),1)
        with patch.object(bridge,'reconcile',side_effect=sqlite3.OperationalError):
            server.time_accounting.request();server.service_actions();self.assertTrue(server.time_accounting.status['last_error'])
        server.time_accounting.next_attempt=0;server.service_actions();self.assertIsNone(server.time_accounting.status['last_error'])
    def test_physically_removed_source_record_reconciles(self):
        self.save(workout());self.sync()
        with self.source.connect() as db:db.execute('DELETE FROM sessions')
        self.sync();self.assertEqual(self.rows(),[])

    def test_http_completion_requests_projection_and_updates_health(self):
        import http.client,json,threading,time
        server=WorkoutServer(('127.0.0.1',0),self.source,time_db=self.target)
        thread=threading.Thread(target=server.serve_forever,kwargs={'poll_interval':.02},daemon=True);thread.start()
        try:
            client=http.client.HTTPConnection(*server.server_address,timeout=3)
            origin='http://127.0.0.1:'+str(server.server_port)
            body=json.dumps(mutation(workout(),'session'))
            client.request('POST','/api/mutate',body,{'Host':origin[7:],'Origin':origin,'Content-Type':'application/json','X-Workout-Client':'workout-web'})
            response=client.getresponse();self.assertEqual(response.status,200);response.read()
            deadline=time.monotonic()+3
            while not self.rows() and time.monotonic()<deadline:time.sleep(.02)
            self.assertEqual(len(self.rows()),1)
            client.request('GET','/api/health');health=json.loads(client.getresponse().read())
            self.assertTrue(health['ok']);self.assertTrue(health['time_accounting']['enabled']);self.assertIsNone(health['time_accounting']['last_error'])
            client.close()
        finally:server.shutdown();server.server_close();thread.join()
