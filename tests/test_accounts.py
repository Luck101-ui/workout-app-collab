import json,tempfile,threading,unittest,urllib.request,urllib.error
from pathlib import Path
from database import Database
from server import WorkoutServer
from accounts import CONSENT
class Alpha(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);self.owner=Database(self.root/'owner.sqlite3');self.server=WorkoutServer(('127.0.0.1',0),self.owner,accounts_root=self.root/'accounts');self.a=self.server.accounts;self.code=self.a.bootstrap();self.jess=self.a.admin({'kind':'owner'},{'action':'rotate-code','id':'jess'})['code'];self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start();self.url=f'http://127.0.0.1:{self.server.server_port}'
 def tearDown(self):self.server.shutdown();self.server.server_close();self.tmp.cleanup()
 def req(self,path,token=None,space='owner',gen=1,data=None,headers_extra=None):
  headers={'Origin':self.url,'X-Workout-Client':'workout-web','X-Workout-Space':space,'X-Workout-Generation':str(gen),'Content-Type':'application/json'}
  if headers_extra:headers.update(headers_extra)
  if token:headers['Authorization']='Bearer '+token
  r=urllib.request.Request(self.url+path,data=json.dumps(data).encode() if data is not None else None,headers=headers)
  try:
   with urllib.request.urlopen(r) as response:return response.status,json.load(response)
  except urllib.error.HTTPError as e:return e.code,json.load(e)
 def test_authorization(self):
  for path in ['/api/state','/api/export','/api/accounts/context']:
   self.assertEqual(self.req(path)[0],401);self.assertEqual(self.req(path,self.jess)[0],403);self.assertEqual(self.req(path,self.jess,'jess')[0],200)
  self.assertEqual(self.req('/api/accounts/admin',self.jess,'jess',data={'action':'list'})[0],403)
  self.assertEqual(self.req('/api/state',self.code,'jess')[0],403)
  self.assertEqual(self.req('/api/accounts/bootstrap',data={})[0],404)
 def test_owner_lookup_route(self):
  from unittest.mock import patch
  path='/api/axo/route'
  payload={'model':'gpt-6.1-terra','question':'How many sets are still open?'}
  selection={'tool':'active_workout','arguments':{}}
  with patch('axo_chat._request',return_value=selection) as provider:
   self.assertEqual(self.req(path,data=payload)[0],401)
   self.assertEqual(self.req(path,self.jess,'jess',data=payload)[0],403)
   self.assertEqual(self.req(path,self.code,'demo-fresh',data=payload)[0],403)
   self.assertEqual(self.req(path,self.code,data={**payload,'sessions':[]})[0],400)
   provider.assert_not_called()
   self.assertEqual(self.req(path,self.code,data=payload),(200,selection))
   provider.assert_called_once_with([{'role':'user','content':payload['question']}],None,payload['model'],routing=True,settings=False)
   capability={'X-Workout-Settings-Tools':'1'}
   provider.reset_mock()
   self.assertEqual(self.req(path,self.jess,'jess',data=payload,headers_extra=capability)[0],403)
   provider.assert_not_called()
   self.assertEqual(self.req(path,self.code,data=payload,headers_extra=capability),(200,selection))
   provider.assert_called_once_with([{'role':'user','content':payload['question']}],None,payload['model'],routing=True,settings=True)
 def test_owner_plain_chat(self):
  from unittest.mock import patch
  path='/api/axo/chat'
  messages=[{'role':'user','content':'Sample question'}]
  with patch('axo_chat._request',return_value={'reply':'Sample answer'}) as provider:
   self.assertEqual(self.req(path,data={'messages':messages})[0],401)
   self.assertEqual(self.req(path,self.jess,'jess',data={'messages':messages})[0],403)
   self.assertEqual(self.req(path,self.code,'demo-fresh',data={'messages':messages})[0],403)
   self.assertEqual(self.req(path,self.code,data={'messages':[{'role':'system','content':'sample'}]})[0],400)
   provider.assert_not_called()
   self.assertEqual(self.req(path,self.code,data={'messages':messages}),(200,{'reply':'Sample answer'}))
   provider.assert_called_once_with(messages, None, 'gpt-6.1-terra', routing=False,settings=False)
   self.assertEqual(self.req(path,self.code,data={'messages':messages,'model':'other'})[0],400)
   self.assertEqual(self.req(path,self.code,data={'messages':messages,'model':'gpt-6.3-astra'})[0],200)
   provider.assert_called_with(messages, None, 'gpt-6.3-astra', routing=False,settings=False)
 def test_setup_and_isolation(self):
  self.assertEqual(self.req('/api/mutate',self.jess,'jess',data={})[0],403)
  self.assertEqual(self.req('/api/accounts/update',self.jess,'jess',data={'action':'setup','draft':{'name':'Jess'},'consent':CONSENT})[0],200)
  db=self.a.database(self.a.row('jess'));self.assertNotEqual(db.path,self.owner.path)
  self.assertIsNotNone(self.a.row('jess')['consent']);self.assertIsNone(self.a.row('owner')['consent'])
 def test_bodyweight_is_account_private_and_exported(self):
  self.assertEqual(self.req('/api/accounts/update',self.jess,'jess',data={'action':'setup','draft':{'name':'Jess'},'consent':CONSENT})[0],200)
  mutation={'op_id':'weight-private','kind':'bodyweight','base_version':0,'entity':{'id':'bodyweight-2026-12-01','name':'Bodyweight','date':'2026-12-01','weight_kg':70,'notes':'','archived':False}}
  status,result=self.req('/api/mutate',self.jess,'jess',data=mutation);self.assertEqual(status,200)
  self.assertEqual(self.req('/api/state',self.jess,'jess')[1]['bodyweights'],[result['entity']])
  self.assertEqual(self.req('/api/export',self.jess,'jess')[1]['bodyweights'],[result['entity']])
  self.assertEqual(self.req('/api/state',self.code)[1]['bodyweights'],[])
  self.assertEqual(self.req('/api/state',self.code,'demo-fresh')[1]['bodyweights'],[])
  self.assertEqual(self.req('/api/mutate',self.jess,'owner',data=mutation)[0],403)
 def test_reset_stale_queue_and_duplicate(self):
  self.assertEqual(self.req('/api/state',self.code,'demo-fresh')[0],200)
  result=self.a.admin({'kind':'owner'},{'action':'duplicate','id':'demo-fresh'})
  self.assertNotEqual(result['account']['id'],'demo-fresh')
  self.a.admin({'kind':'owner'},{'action':'reset','id':'demo-fresh'})
  self.assertEqual(self.req('/api/mutate',self.code,'demo-fresh',data={})[0],409)
  self.assertEqual(self.req('/api/state',self.code,'demo-fresh',2)[0],200)
  self.assertEqual(self.req('/api/accounts/admin',self.code,data={'action':'reset','id':'jess'})[0],400)
 def test_revoke_rotate_and_backup(self):
  self.a.admin({'kind':'owner'},{'action':'access','id':'jess','active':False})
  self.assertEqual(self.req('/api/state',self.jess,'jess')[0],401)
  self.a.admin({'kind':'owner'},{'action':'access','id':'jess','active':True})
  self.a.admin({'kind':'owner'},{'action':'rotate-code','id':'jess'})
  self.assertEqual(self.req('/api/state',self.jess,'jess')[0],401)
  self.assertEqual(self.req('/api/accounts/admin',self.code,data={'action':'backup','id':'jess'})[0],200)
  self.assertEqual(len(list((self.root/'accounts/backups').glob('*.sqlite3'))),1)
 def test_activity_idempotent_and_consent(self):
  p={'action':'activity','events':[{'id':'one','kind':'feature-open','detail':{'feature':'history','notes':'SECRET'}}],'release':'test','pending':2}
  self.req('/api/accounts/update',self.jess,'jess',data=p)
  with self.a.connect() as c:self.assertEqual(c.execute('select count(*) from events').fetchone()[0],0)
  self.req('/api/accounts/update',self.jess,'jess',data={'action':'setup','draft':{'name':'Jess'},'consent':CONSENT})
  for _ in range(2):self.req('/api/accounts/update',self.jess,'jess',data=p)
  with self.a.connect() as c:
   rows=c.execute("select detail from events where id='one'").fetchall();self.assertEqual(len(rows),1);self.assertNotIn('SECRET',rows[0][0])
if __name__=='__main__':unittest.main()
