"""Run the private app's HTTP client against the disposable PG test server."""
import json
import os
import secrets
import sys
import tempfile
import threading
import unittest
import uuid
from pathlib import Path

from test_accounts import Alpha
from test_backend import workout, mutation
from database import Database
from server import WorkoutServer

class CrossOrigin(unittest.TestCase):
    req=Alpha.req
    def runTest(self):
        details=json.load(sys.stdin)
        pg=type('Remote',(),{'url':details['url'],'req':Alpha.req})()
        public=details['public']
        outsider=details['outsider']
        os.environ['WORKOUT_SOCIAL_BRIDGE_PORT']=str(details['port'])
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            (root/'social-bridge.token').write_text(details['secret'])
            server=WorkoutServer(('127.0.0.1',0),Database(root/'local.sqlite3'),accounts_root=root)
            self.addCleanup(server.server_close)
            threading.Thread(target=server.serve_forever,daemon=True).start()
            self.addCleanup(server.shutdown)
            self.url=f'http://127.0.0.1:{server.server_port}'
            local=server.accounts
            private=local.admin(local.row('owner'),{'action':'create','name':'Fern','kind':'real'})
            person=(private['code'],private['account']['id'])
            def request(site, creds, path, data, expected=200):
                status,result=site.req('/api/'+path,*creds,data=data)
                self.assertEqual(status,expected,result)
                return result
            def community(site,creds,command,args=None,op=None):
                return request(site,creds,'community',dict(command=command,args=args or {},op_id=op or str(uuid.uuid4())))
            def friend(site,creds,action,token=None,status=200):
                return request(site,creds,'friends',dict(action=action,token=token,name='Fern' if site==self else 'Pia'),status)
            friend(self,person,'create',status=403)
            ctx=self.req('/api/accounts/context',*person)[1]
            self.assertFalse(ctx['community'])
            request(self,person,'accounts/update',dict(action='setup',draft={'name':'Fern'},consent=ctx['consent_version']))
            self.assertTrue(self.req('/api/accounts/context',*person)[1]['community'])
            first=friend(self,person,'create')['token']
            second=friend(self,person,'create')['token']
            self.assertNotEqual(first,second)
            self.assertFalse(friend(pg,public,'preview',first)['connected'])
            self.assertEqual(community(pg,public,'state')['state']['friends'],[])
            self.assertTrue(friend(pg,public,'accept',first)['connected'])
            self.assertTrue(friend(pg,public,'accept',first)['connected'])
            friend(pg,outsider,'accept',first,400)
            friend(self,person,'preview',second,400)
            self.assertFalse(friend(pg,outsider,'preview',second)['connected'])
            local_id=community(self,person,'state')['state']['actorId']
            self.assertEqual(community(pg,public,'state')['state']['friends'],[local_id])
            request(self,person,'mutate',mutation(workout(),'session'))
            self.assertFalse(community(pg,public,'state')['state']['posts'])
            args=dict(sessionId='workout-1',friends=True,groupIds=[],body='A good session')
            op=str(uuid.uuid4())
            post=community(self,person,'workout-post',args,op)['result']
            self.assertEqual(post,community(self,person,'workout-post',args,op)['result'])
            visible=community(pg,public,'state')['state']['posts']
            self.assertEqual([p['id'] for p in visible],[post])
            self.assertEqual(visible[0]['snapshot']['sets'],1)
            self.assertNotIn('Workout notes',json.dumps(visible))
            self.assertFalse(community(pg,outsider,'state')['state']['posts'])
            community(pg,public,'reply',dict(id=post,body='Nice session!'))
            self.assertEqual(community(self,person,'state')['state']['posts'][0]['replies'][0]['body'],'Nice session!')
            community(self,person,'workout-post',dict(args,friends=False))
            self.assertFalse(community(pg,public,'state')['state']['posts'])
            request(pg,public,'mutate',mutation(workout(),'session'))
            community(pg,public,'workout-post',args)
            self.assertEqual(len(community(self,person,'state')['state']['posts']),1)
            self.assertFalse(community(pg,outsider,'state')['state']['posts'])
            request(self,(local.bootstrap(),'owner'),'accounts/admin',dict(action='access',id=person[1],active=False))
            self.assertNotIn(local_id,community(pg,public,'state')['state']['friends'])
            print('Verified private onboarding, two independent invitations, reciprocal friendship, retry and both feed directions.')

if __name__=='__main__':
    unittest.main(defaultTest='CrossOrigin.runTest')
