"""HTTP integration against a NEW, disposable PostgreSQL database only.

See workout-postgres/README.md. The regular SQLite suite requires no psycopg.
"""
import os
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

import test_accounts
import test_history_import
import test_plan_sharing
import test_presence
from accounts import CONSENT
from server import WorkoutServer
from test_backend import exercise, mutation, workout


@unittest.skipUnless(os.getenv('WORKOUT_TEST_PG') == '1', 'disposable PostgreSQL only')
class PostgresAPI(unittest.TestCase):
    req = test_accounts.Alpha.req
    presence = test_presence.FriendPresence.presence
    connect = test_presence.FriendPresence.connect
    mutual = test_plan_sharing.Sharing.mutual
    card = test_plan_sharing.Sharing.card
    test_conversation = test_plan_sharing.Sharing.test_conversation_access_quotes_paging_and_moderation

    @classmethod
    def setUpClass(cls):
        from postgres import PostgresAccounts, connection
        with connection() as c:
            name = c.execute("SELECT current_database()").fetchone()[0]
            if not name.startswith("workout_test_") or c.execute("SELECT 1 FROM spaces").fetchone():
                raise RuntimeError("Use an empty disposable workout_test_* database")
        cls.a = PostgresAccounts()
        cls.owner = cls.a.owner_db
        cls.code = cls.a.issue_initial_code()
        assert cls.code and not cls.a.issue_initial_code()
        with cls.a.connect() as c:
            cls.jess = cls.a._insert(c, 'jess', 'Jess', 'real')
        cls.server = WorkoutServer(('127.0.0.1', 0), cls.owner, accounts=cls.a)
        cls.url = f'http://127.0.0.1:{cls.server.server_port}'
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.addClassCleanup(cls.server.server_close)
        cls.addClassCleanup(cls.server.shutdown)
        cls.a.update(cls.a.row('jess'), cls.a.row('jess'),
                     {'action':'setup','draft':{'name':'Jess'},'consent':CONSENT})

    def test_authorization(self):
        self.assertEqual(self.req('/api/health')[1]['storage'], 'postgresql')
        self.assertEqual(self.req('/api/state')[0], 401)
        self.assertEqual(self.req('/api/export',self.jess)[0], 403)
        self.assertEqual(self.req('/api/state',self.code,'jess')[0],403)
        self.assertEqual(self.req('/api/accounts/admin',self.jess,'jess',data={'action':'list'})[0],403)
        self.assertEqual(self.req('/api/accounts/context',self.jess,'jess')[0],200)
        self.assertEqual(len(self.req('/api/state',self.code)[1]['exercises']),348)

    def test_catalogue_matches_web(self):
        import json
        from pathlib import Path
        from database import validate_entity
        path = Path(__file__).resolve().parents[1]/"database"/"seeds"/"seed_exercises.json"
        expected = [validate_entity("exercise",s) for s in json.loads(path.read_text())]
        records = self.req('/api/state',self.code)[1]['exercises']
        actual = [{k:v for k,v in r.items() if k not in ('version','updated_at')} for r in records]
        self.assertEqual(sorted(actual,key=lambda s:s['id']),sorted(expected,key=lambda s:s['id']))

    def test_retries_and_conflicts(self):
        op = mutation(workout(), 'session', op='session-op')
        def post(payload):
            return self.req('/api/mutate',self.code,data=payload)
        with ThreadPoolExecutor(4) as pool:
            results = list(pool.map(post, [op]*4))
        self.assertTrue(all(status == 200 for status, _ in results),results)
        self.assertEqual(sum(r['replayed'] for _,r in results),3)
        self.assertEqual(post(mutation(workout('other'),'session',op='session-op'))[0],409)
        def edit(n):
            return post(mutation(dict(workout(),name='edit'+str(n)),'session',1,'edit-'+str(n)))
        with ThreadPoolExecutor(2) as pool:
            self.assertEqual(sorted(status for status,_ in pool.map(edit,[1,2])),[200,409])
        self.assertEqual(self.req('/api/mutate',self.jess,'jess',data=op)[1]['entity']['version'],1)
        from postgres import PostgresAccounts
        reopened = PostgresAccounts().owner_db.export()
        self.assertEqual(next(s['version'] for s in reopened['sessions'] if s['id']=='workout-1'),2)
        self.assertEqual(self.req('/api/export',self.jess,'jess')[1]['sessions'][0]['version'],1)

    def test_rollback_and_demo(self):
        from database import APIError
        admin = self.a.row('owner')
        demo = self.a.admin(admin,{'action':'create','kind':'demo','name':'Demo'})['account']
        db = self.a.database(demo)
        op = mutation(exercise())
        with patch.object(db, '_record_mutation',side_effect=RuntimeError):
            with self.assertRaises(RuntimeError):
                db.mutate(op)
        self.assertEqual(len(db.state()['exercises']),348)
        db.mutate(op)
        copy = self.a.admin(admin,{'action':'duplicate','id':demo['id']})['account']
        self.assertEqual(len(self.a.database(copy).state()['exercises']),349)
        self.a.admin(admin,{'action':'reset','id':demo['id']})
        self.assertEqual(self.req('/api/state',self.code,demo['id'])[0],409)
        with self.assertRaises(APIError):
            db.mutate(op)
        self.assertEqual(len(self.req('/api/state',self.code,demo['id'],2)[1]['exercises']),348)

    def test_import_undo(self):
        request = {'text':test_history_import.export(),'action':'commit','request_id':'import-pg'}
        def send(data):
            status, response = self.req('/api/history-import',self.code,data=data)
            self.assertEqual(status,200,response)
            return response
        batch = send(request)['batch']
        self.assertTrue(send(request)['replayed'])
        self.assertEqual(send({'action':'undo','batch_id':batch['id'],'version':batch['version']})['undone_workouts'],1)
        self.assertEqual(self.req('/api/state',self.jess,'jess')[1]['history_imports'],[])

    def test_web_backup_to_suspended_profile(self):
        import runpy
        import tempfile
        from pathlib import Path
        import psycopg
        from database import Database
        exporter = Path(__file__).resolve().parents[1]/"workout-postgres"/"export_web_sqlite.py"
        export = runpy.run_path(str(exporter))["export"]
        with tempfile.TemporaryDirectory() as tmp:
            db = Database(Path(tmp)/"web.sqlite3")
            db.mutate(mutation(workout(), 'session', op='web-1'))
            backup = Path(tmp)/"copy.sqlite3"
            db.backup(backup)
            with self.assertRaises(ValueError):
                export(backup, "owner", "Reserved")
            sql = export(backup, "perfil-1", "Test")
            # The first line is a psql directive, the rest is transactional SQL.
            with psycopg.connect(autocommit=True) as conn:
                conn.execute(sql.split("\n",1)[1])
        def admin(action):
            status, body = self.req('/api/accounts/admin',self.code,data={'action':action,'id':'perfil-1','active':True})
            self.assertEqual(status,200,body)
            return body
        row = next(a for a in admin("list")["accounts"] if a["id"]=="perfil-1")
        self.assertFalse(row["active"])
        self.assertEqual(admin("inspect")["data"]["sessions"][0]["id"], "workout-1")
        code = admin("rotate-code")["code"]
        self.assertEqual(self.req('/api/state',code,'perfil-1')[0],401)
        admin("access")
        self.assertEqual(self.req('/api/state',code,'perfil-1')[1]['sessions'][0]['id'], "workout-1")

    def test_training_progress(self):
        op = mutation(workout('active-test','active'), 'session',op='live-progress')
        self.assertEqual(self.req('/api/mutate',self.code,data=op)[0],200)
        presence = self.server.presence
        self.assertIn('active-test',presence.active_sessions(self.a.row('owner')))
        rows = presence.workout_progress({'space':'owner','generation':1},'active-test')
        self.assertEqual(rows[0]['completed'],2)
        self.assertNotIn('notes',rows[0])

if __name__ == '__main__':
    unittest.main()
