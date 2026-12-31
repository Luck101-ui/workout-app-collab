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
        self.assertEqual(len(self.req('/api/state',self.code)[1]['exercises']),356)

    def test_sync_status_is_private_and_scoped_to_completed_workouts(self):
        import json
        import tempfile
        import time
        from pathlib import Path
        path = '/api/sync-status'
        token, space = self.profile('Sync report')
        self.assertEqual(self.req(path)[0], 401)
        self.assertEqual(self.req(path, self.jess, space)[0], 403)
        self.assertEqual(self.req(path, token, space, 2)[0], 409)
        for status in ('active', 'completed', 'discarded'):
            op = mutation(workout('probe-'+status, status), 'session', op='sync-'+status)
            self.assertEqual(self.req('/api/mutate', token, space, data=op)[0], 200)
        with tempfile.TemporaryDirectory() as tmp:
            file = Path(tmp) / 'backup.json'
            now = int(time.time())
            file.write_text(json.dumps(dict(saved=now-30, checked=now, state='verified',
                                            private='Do not send')))
            with patch.dict(os.environ, WORKOUT_BACKUP_STATUS=str(file)):
                self.assertEqual(self.req(path, token, space), (200, {
                    'ok': True, 'storage': 'postgresql',
                    'completed': [{'id': 'probe-completed', 'version': 1}],
                    'backup': {'state': 'verified', 'saved': now-30}, 'external': {'state': 'off'}}))
                external = Path(tmp) / 'external.json'
                external.write_text(json.dumps(dict(state='failed', checked=now, private='never')))
                report = self.req('/api/state', token, space)[1]['protection']
                self.assertEqual(report['external'], {'state':'failed'})
                self.assertEqual(report['backup'], {'state':'verified','saved':now-30})
                self.assertEqual(self.req(path, token, space)[1]['external'], report['external'])
                self.assertNotIn('protection', self.req('/api/export', token, space)[1])
                self.assertNotIn('external', self.req('/api/health')[1])
        self.assertNotIn('probe-completed', str(self.req(path, self.code)[1]))

    def test_server_admin_access_and_storage(self):
        import json
        import urllib.request
        path = '/api/server-admin'
        def create(name, kind):
            record = self.a.admin(self.a.row('owner'),dict(action='create',name=name,kind=kind))
            return record['code'],record['account']['id']
        developer = create('Limited manager','developer')
        other = create('Another manager','developer')
        demo = create('Training demo','demo')
        member = self.profile('Usage fixture')
        self.assertEqual(self.req(path)[0],401)
        for who in (member,demo,(self.code,demo[1]),(developer[0],demo[1])):
            self.assertEqual(self.req(path,*who)[0],403)
            self.assertNotIn('server_admin',self.req('/api/accounts/context',*who)[1])
        self.assertEqual(self.req(path,*developer,gen=2)[0],409)
        self.assertEqual(self.req(path,self.code,member[1])[0],403)
        for who in [(self.code,'owner'), developer]:
            self.assertTrue(self.req('/api/accounts/context',*who)[1]['server_admin'])
        def read(*who):
            status,report=self.req(path,*who)
            self.assertEqual(status,200,report)
            return report,{r['id']:r for r in report['accounts']}
        owner,previous=read(self.code)
        self.assertGreater(owner['database_bytes'],0)
        self.assertEqual(owner['scope'],'owner')
        self.assertEqual(owner['schema'],4)
        self.assertTrue({'owner',developer[1],other[1],member[1],demo[1]} <= previous.keys())
        limited,visible=read(*developer)
        self.assertEqual(limited['scope'],'managed')
        self.assertNotIn('database_bytes',limited)
        self.assertEqual(set(visible),{k for k,v in previous.items() if v['kind'] in ('demo','real')})
        self.assertIsNone(visible[member[1]]['pending'])
        for idx,status in enumerate(('completed','active','discarded')):
            record = dict(workout('sample-'+str(idx),status),notes='only visible in the workout')
            self.assertEqual(self.req('/api/mutate',*member,data=mutation(record,'session',op='panel-'+str(idx)))[0],200)
        self.assertEqual(self.req('/api/accounts/update',*member,data=dict(
            action='activity',pending=3,profile={'value':'private snapshot'},events=[]))[0],200)
        self.a.admin(self.a.row('owner'),dict(action='access',id=member[1],active=False))
        report,accounts=read(*developer)
        stats=accounts[member[1]]
        self.assertEqual(set(stats),{'id','name','kind','active','workouts','pending','last_seen',
                                    'last_change','training_bytes','profile_bytes','sync_bytes','social_bytes'})
        self.assertFalse(stats['active'])
        self.assertEqual(stats['workouts'],1)
        self.assertEqual(stats['pending'],3)
        self.assertTrue(stats['last_change'] and stats['last_seen'])
        for metric in ('training_bytes','profile_bytes','sync_bytes'):
            self.assertGreater(stats[metric],previous[member[1]][metric])
        for sensitive in ('private snapshot','only visible in the workout','token_hash',
                          'Another manager',developer[0],member[0],self.code):
            self.assertNotIn(sensitive,json.dumps(report))
        request = urllib.request.Request(self.url+path, headers={
            'Authorization':'Bearer '+self.code,'X-Workout-Space':'owner'})
        with urllib.request.urlopen(request) as response:
            self.assertEqual(response.headers['Cache-Control'],'no-store')
        # A local iPhone owner flag never grants permission. Only a bound
        # administrator gets the server capability on its sync response.
        for who,can_manage in [((self.code,'owner'),True),(developer,True),(other,True),(demo,False)]:
            token,space=who
            headers={'Authorization':'Bearer '+token,'X-Workout-Space':space,
                     'X-Workout-Workspace':self.a.sync_id(self.a.row(space))}
            with urllib.request.urlopen(urllib.request.Request(self.url+'/api/state',headers=headers)) as response:
                self.assertEqual(json.load(response).get('server_admin',False),can_manage)
            headers['X-Workout-Workspace']='wrong'
            with self.assertRaises(urllib.error.HTTPError) as denied:
                urllib.request.urlopen(urllib.request.Request(self.url+path,headers=headers))
            self.assertEqual(denied.exception.code,403)
        self.a.admin(self.a.row('owner'),dict(action='access',id=developer[1],active=False))
        self.assertEqual(self.req(path,*developer)[0],401)

    def test_server_admin_retains_storage_but_resets_demo_counts(self):
        demo = self.a.admin(self.a.row('owner'),dict(action='create',name='Archive demo',kind='demo'))
        space=demo['account']['id']
        def read():
            status,data=self.req('/api/server-admin',self.code)
            self.assertEqual(status,200)
            return next(r for r in data['accounts'] if r['id']==space)
        self.a.database(self.a.row(space)).mutate(mutation(workout(),'session'))
        before=read()
        self.assertEqual(before['workouts'],1)
        self.a.reset_demo(space)
        after=read()
        self.assertEqual(after['workouts'],0)
        self.assertIsNone(after['last_change'])
        self.assertGreater(after['training_bytes'],before['training_bytes'])
        self.assertEqual(after['sync_bytes'],before['sync_bytes'])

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
        self.assertEqual(len(db.state()['exercises']),356)
        db.mutate(op)
        copy = self.a.admin(admin,{'action':'duplicate','id':demo['id']})['account']
        self.assertEqual(len(self.a.database(copy).state()['exercises']),357)
        self.a.admin(admin,{'action':'reset','id':demo['id']})
        self.assertEqual(self.req('/api/state',self.code,demo['id'])[0],409)
        with self.assertRaises(APIError):
            db.mutate(op)
        self.assertEqual(len(self.req('/api/state',self.code,demo['id'],2)[1]['exercises']),356)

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

    def profile(self, name):
        created = self.a.admin(self.a.row('owner'),{'action':'create','kind':'real','name':name})
        row = self.a.row(created['account']['id'])
        self.a.update(row,row,{'action':'setup','draft':{'name':name},'consent':CONSENT})
        return (created['code'],row['id'])

    def register_device(self, account, name, client='web'):
        status, data = self.req('/api/accounts/devices', *account,
            data={'action':'register','name':name,'client':client})
        self.assertEqual(status, 200)
        self.assertTrue(data['credential'].startswith('ws1.'))
        return (data['credential'],account[1])

    def test_devices_scoped_revocation_and_pending_changes(self):
        path = '/api/accounts/devices'
        first, other = self.profile('Session owner'), self.profile('Another user')
        self.assertEqual(self.req(path)[0],401)
        self.assertEqual(self.req(path, *first)[0],403)
        self.assertTrue(self.req('/api/accounts/context',*first)[1]['device_sessions'])
        a = self.register_device(first,'Laptop')
        b = self.register_device(first,'Phone','ios')
        c = self.register_device(other,'Tablet')
        def act(who, action, **args):
            return self.req(path,*who,data=dict(action=action,**args))
        self.assertNotEqual(a[0],b[0])
        self.assertEqual(act(a,'register',client='web',name='Clone')[0],403)
        self.assertEqual(act(b,'pair')[0],400)
        self.assertEqual(self.req('/api/state',a[0],other[1])[0],403)
        rows = self.req(path,*a)[1]['devices']
        self.assertEqual(len(rows),2)
        self.assertEqual(set(rows[0]),{'id','label','client','signed_in_at','seen_at','synced_at','is_current','recent'})
        self.assertTrue(rows[0]['is_current'] and rows[0]['recent'])
        self.assertIsNone(rows[1]['synced_at'])
        self.assertEqual(act(b,'synced')[0],200)
        target = rows[1]['id']
        for action in ('rename','revoke'):
            self.assertEqual(act(c,action,id=target,name='Other')[0],404)
        self.assertEqual(act(a,'revoke',id=rows[0]['id'])[0],403)
        self.assertEqual(act(a,'logout',id=target)[0],403)
        self.assertEqual(act(a,'rename',id=target,name=' ')[0],400)
        changed = act(a,'rename',id=target,name=' Personal phone ')[1]['devices'][1]
        self.assertEqual(changed['label'],'Personal phone')
        self.assertTrue(changed['synced_at'])
        op=mutation(workout("saved"),"session")
        self.assertEqual(self.req('/api/mutate',*b,data=op)[0],200)
        self.assertEqual(act(a,'revoke',id=target)[0],200)
        self.assertEqual(act(a,'revoke',id=target)[0],404)
        for url in (path,'/api/state','/api/export','/api/sync-status','/api/accounts/context'):
            self.assertEqual(self.req(url,*b)[0],401)
        later=mutation(workout('queued'),'session',op='queued-edit')
        self.assertEqual(self.req('/api/mutate',*b,data=later)[0],401)
        self.assertEqual(len(self.req('/api/state',*a)[1]['sessions']),1)
        self.assertEqual(len(self.req('/api/state',*c)[1]['sessions']),0)
        replacement = self.register_device(first,'Replacement','ios')
        for _ in range(2):
            self.assertEqual(self.req('/api/mutate',*replacement,data=later)[0],200)
        self.assertEqual(len(self.req('/api/state',*a)[1]['sessions']),2)
        self.assertEqual(act(a,'logout',id=rows[0]['id'])[0],200)
        self.assertEqual(self.req(path,*a)[0],401)
        self.assertEqual(len(self.req(path,*replacement)[1]['devices']),1)

    def test_device_rotation_and_suspension(self):
        for action in ('access','rotate-code'):
            account = self.profile('Rotate '+action)
            token = self.register_device(account,'Old browser')
            self.a.admin(self.a.row('owner'),dict(action=action,id=account[1],active=False))
            if action=='access':
                self.a.admin(self.a.row('owner'),dict(action=action,id=account[1],active=True))
            self.assertEqual(self.req('/api/state',*token)[0],401)

    def test_pair_link_once_only_and_revocation(self):
        path='/api/accounts/devices'
        own=(self.code,'owner')
        issuer=self.register_device(own,'Main')
        control=self.register_device(own,'Other')
        self.assertEqual(self.req('/api/server-admin',*issuer)[0],200)
        demo=self.a.admin(self.a.row('owner'),dict(action='create',kind='demo',name='Session demo'))['account']['id']
        self.assertEqual(self.req(path,issuer[0],demo)[0],403)
        self.assertNotIn('device_sessions',self.req('/api/accounts/context',issuer[0],demo)[1])
        def issue():
            return self.req(path,*issuer,data={'action':'pair'})[1]['link']
        stale=issue()
        link=issue()
        self.assertEqual(self.req('/api/state',link)[0],401)
        self.assertEqual(self.req('/api/accounts/context',stale)[0],401)
        self.assertEqual(self.req('/api/accounts/context',link)[0],200)
        def redeem(_):
            return self.req(path,link,data={'action':'register','name':'New','client':'web'})[0]
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(redeem,range(2))),[200,401])
        expired=issue()
        with self.a.connect() as con:
            con.execute("UPDATE workout.device_links SET expires_at=now()-interval '1 minute' WHERE credential_hash=?",
                        (self.a.digest(expired),))
        self.assertEqual(self.req('/api/accounts/context',expired)[0],401)
        pending=issue()
        target=self.req(path,*issuer)[1]['devices'][0]['id']
        self.assertEqual(self.req(path,*control,data={'action':'revoke','id':target})[0],200)
        self.assertEqual(self.req('/api/accounts/context',pending)[0],401)
        self.assertEqual(self.req('/api/server-admin',*issuer)[0],401)
        from unittest.mock import patch
        question={'messages':[{'role':'user','content':'Example'}]}
        with patch('axo_chat._request',return_value={'reply':'Test'}) as provider:
            self.assertEqual(self.req('/api/axo/chat',*issuer,data=question)[0],401)
            self.assertEqual(self.req('/api/axo/chat',*control,data=question)[0],200)
            provider.assert_called_once()

    def test_opposite_duplicate_decisions_are_serialized(self):
        account = self.profile("Concurrent review")
        for ident in ("archive-one", "archive-two"):
            self.assertEqual(self.req('/api/mutate', *account,
                data=mutation(workout(ident), "session", op="add-"+ident))[0], 200)
        def discard(ident):
            return self.req('/api/mutate', *account, data=mutation(
                workout(ident, "discarded"), "session", 1, "review-archive-"+ident))[0]
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(discard, ("archive-one","archive-two"))), [200,409])
        sessions = self.req('/api/state', *account)[1]["sessions"]
        self.assertEqual(sorted(s["status"] for s in sessions), ["completed","discarded"])

    def test_shared_social_web(self):
        import json, secrets, subprocess, sys, tempfile
        from pathlib import Path
        private=Path(os.environ.get('WORKOUT_PRIVATE_TEST_SOURCE','/private-app'))
        if not (private/'backend/social_bridge.py').is_file():
            self.skipTest('Supply the private app checkout for cross-service tests.')
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/'bridge'
            secret=secrets.token_urlsafe(40)
            path.write_text(secret)
            with patch.dict(os.environ,{'WORKOUT_SOCIAL_BRIDGE_SECRET_FILE':str(path)}):
                child=subprocess.run([sys.executable,'-B',str(Path(__file__).with_name('shared_social_private.py'))],
                    input=json.dumps(dict(url=self.url,port=self.server.server_port,secret=secret,
                        public=self.register_device(self.profile('Public friend'),'Friend phone','ios'),
                        outsider=self.register_device(self.profile('Other friend'),'Other browser'))),
                    text=True,cwd=private,env=dict(os.environ,PYTHONPATH=os.pathsep.join(str(private/d) for d in ('backend','tests','.'))),
                    timeout=90,check=False)
                self.assertEqual(child.returncode,0)

    def test_native_transfer(self):
        import json
        import subprocess
        import tempfile
        token, space = self.profile('Phone')
        with tempfile.TemporaryDirectory() as folder:
            subprocess.run(['node','native/test-postgres.mjs'], text=True, timeout=75,
                input=json.dumps(dict(url=self.url,token=token,space=space,owner=self.code,
                                      session=workout('old-session'),filename=folder+'/phone.sqlite3')),check=True)

    def test_group_permissions_and_posts(self):
        import uuid
        user, peer, outsider = [self.profile(name) for name in ('Jane','Kim','Pat')]
        def request(actor, path, payload, status=200):
            code, result = self.req('/api/'+path, *actor, data=payload)
            self.assertEqual(code,status,result)
            return result
        def social(actor, cmd, args=None, status=200, nonce=None):
            return request(actor,'community',dict(command=cmd,args=args or {},op_id=nonce or str(uuid.uuid4())),status)
        for actor,other in ((user,peer),(peer,user)):
            request(actor,'accounts/presence',dict(action='sharing',enabled=True,name='Friend'))
            invitation=request(actor,'accounts/presence',dict(action='invite'))
            request(other,'accounts/presence',dict(action='connect',name='Friend',code=invitation['invite']))
        identity=social(peer,'state')['state']['actorId']
        def usage():
            status,report=self.req('/api/server-admin', self.code)
            self.assertEqual(status,200)
            self.assertNotIn('Our group',str(report))
            return {a['id']:a['social_bytes'] for a in report['accounts']}
        baseline=usage()
        gid=social(user,'group-save',dict(title='Our group'))['result']
        social(user,'member-add',dict(id=gid,userId=identity))
        self.assertEqual(social(outsider,'state')['state']['groups'],[])
        social(peer,'group-delete',dict(id=gid),400)
        poll=dict(kind='poll',groupId=gid,title='When',options=['Today','Tomorrow'])
        social(outsider,'post-create',poll,400)
        nonce=str(uuid.uuid4())
        pid=social(user,'post-create',poll,nonce=nonce)['result']
        self.assertEqual(social(user,'post-create',poll,nonce=nonce)['result'],pid)
        social(peer,'vote',dict(id=pid,option=1))
        social(peer,'react',dict(id=pid))
        social(peer,'reply',dict(id=pid,body='Yes'))
        current=usage()
        for actor in (user,peer):
            self.assertGreater(current[actor[1]],baseline[actor[1]])
        self.assertEqual(current[outsider[1]],baseline[outsider[1]])
        post=social(user,'state')['state']['posts'][0]
        self.assertEqual(post['votes'][identity],1)
        self.assertEqual(post['reactions'],[identity])
        self.assertEqual(post['replies'][0]['authorId'],identity)
        request(user,'mutate',mutation(workout(),'session',op='local-workout'))
        self.assertEqual(len(social(peer,'state')['state']['posts']),1)
        social(user,'workout-post',dict(sessionId='workout-1',friends=True,groupIds=[]))
        feed=social(peer,'state')['state']['posts']
        self.assertEqual(len(feed),2)
        self.assertNotIn('Workout notes',str(feed))
        self.assertEqual(social(outsider,'state')['state']['posts'],[])
        social(user,'workout-post',dict(sessionId='workout-1',friends=False,groupIds=[]))
        goal=social(user,'goal-save',dict(groupId=gid,title='Weekly',startDay='2026-01-01',
                  kind='manual',unit='sets',target=5))['result']
        social(outsider,'goal-join',dict(id=goal),400)
        social(peer,'goal-join',dict(id=goal))
        social(peer,'goal-manual',dict(id=goal,value=3))
        progress=social(user,'state')['state']['participations']
        self.assertEqual([(p['userId'],p['value']) for p in progress],[(identity,3)])
        rule=dict(kind='total',metric='reps',title='Reps',target=100,start='2026-01-01',
                  end='',exerciseId='ex-bench-press-barbell',exerciseName='Bench')
        challenge=social(user,'module-save',dict(id=gid,previous='',rule=rule))['result']
        social(peer,'module-join',dict(id=gid,challengeId=challenge))
        members=social(user,'state')['state']['groups'][0]['challenge']['members']
        self.assertEqual([m['userId'] for m in members],[identity])
        social(user,'member-remove',dict(id=gid,userId=identity))
        self.assertEqual(social(peer,'state')['state']['posts'],[])
        social(peer,'react',dict(id=pid),400)

    def test_joint_post_requires_both_finishes(self):
        from presence import Presence
        host,guest=self.profile('Host'),self.profile('Guest')
        def send(actor, action, **fields):
            status,body=self.req('/api/accounts/presence',*actor,data=dict(action=action,**fields))
            self.assertEqual(status,200,body)
            return body
        ids={}
        def save(actor,sid,done=False):
            op=mutation(workout(sid,'completed' if done else 'active'),'session',int(done),sid+str(done))
            self.assertEqual(self.req('/api/mutate',*actor,data=op)[0],200)
        for actor,other in ((host,guest),(guest,host)):
            send(actor,'sharing',enabled=True,name=actor[1])
            invitation=send(actor,'invite')
            ids[actor]=invitation['me']['id']
            send(other,'connect',code=invitation['invite'],name=other[1])
        for actor,other,sid in ((host,guest,'joint-host'),(guest,host,'joint-guest')):
            save(actor,sid)
            send(actor,'training-partner',peer=ids[other],previous=None)
            send(actor,'pulse',device='phone',session=sid)
        offer=send(guest,'state')['friends'][0]['together_workout']
        consent=dict(joint_client=True,together_client=True)
        invite=send(guest,'together',operation='invite',peer=ids[host],workout=offer,
                    session='joint-guest',pairs={},skipped=['instance-1'],plans_client=True,**consent)
        token=invite['together']['token']
        send(host,'together',operation='accept',peer=ids[guest],token=token,**consent)
        def finish(actor,sid):
            return send(actor,'joint-finish',token=token,session=sid,share=True,joint_client=True)['joint_posts']
        save(guest,'joint-guest',True)
        self.assertEqual(finish(guest,'joint-guest'),[])
        self.server.presence=Presence(self.a)
        save(host,'joint-host',True)
        posts=finish(host,'joint-host')
        self.assertEqual(len(posts),1)
        self.assertEqual([p['minutes'] for p in posts[0]['participants']],[60,60])
        self.assertEqual(finish(host,'joint-host'),posts)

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
