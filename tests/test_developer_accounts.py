"""Exercise developer credentials through the real HTTP authorization boundary."""
from test_accounts import Alpha
from accounts import CONSENT


class DeveloperAccounts(Alpha):
 def developer(self, name='Dimas'):
  status, result=self.req('/api/accounts/admin',self.code,data={'action':'create','kind':'developer','name':name})
  self.assertEqual(status,200)
  return result['account']['id'],result['code']

 def test_developer_identity_and_isolation(self):
  space,code=self.developer()
  status,context=self.req('/api/accounts/context',code,space)
  self.assertEqual(status,200);self.assertTrue(context['admin'])
  self.assertEqual(context['account']['kind'],'developer')
  self.assertEqual(context['administrator'],{'id':space,'kind':'developer','url':f'/space/{space}/1/'})
  self.assertNotEqual(self.a.database(self.a.row(space)).path,self.owner.path)
  for target in ['owner','jess']:
   for path in ['/api/state','/api/export','/api/accounts/context']:
    self.assertEqual(self.req(path,code,target)[0],403)
  self.assertEqual(self.req('/api/state',self.code,space)[0],403)
  self.assertEqual(self.req('/api/state',code,space,2)[0],409)
  self.assertEqual(self.req('/api/state',self.jess,space)[0],403)

 def test_developer_admin_scope(self):
  space,code=self.developer();other,_=self.developer('Another developer')
  status,result=self.req('/api/accounts/admin',code,space,data={'action':'list'})
  self.assertEqual(status,200)
  self.assertEqual({r['kind'] for r in result['accounts']},{'real','demo'})
  for target in ['owner',space,other]:
   for action in ['inspect','backup','rotate-code','access','reset','restart-setup','duplicate']:
    status,_=self.req('/api/accounts/admin',code,space,data={'action':action,'id':target,'active':False})
    self.assertIn(status,(400,403))
  self.assertEqual(self.req('/api/accounts/admin',code,space,data={'action':'create','kind':'developer','name':'Escalation'})[0],403)
  self.assertEqual(self.req('/api/accounts/admin',code,space,data={'action':'create','kind':'owner','name':'Escalation'})[0],400)
  for kind in ['real','demo']:
   self.assertEqual(self.req('/api/accounts/admin',code,space,data={'action':'create','kind':kind,'name':'Fixture'})[0],200)
  self.assertEqual(self.req('/api/accounts/admin',code,space,data={'action':'inspect','id':'jess'})[0],200)
  self.assertEqual(self.req('/api/accounts/admin',code,space,data={'action':'backup','id':'jess'})[0],200)
  self.assertEqual(self.req('/api/accounts/admin',code,space,data={'action':'access','id':'jess','active':False})[0],200)
  self.assertEqual(self.req('/api/state',self.jess,'jess')[0],401)
  self.assertEqual(self.req('/api/accounts/admin',code,space,data={'action':'access','id':'jess','active':True})[0],200)

 def test_developer_demo_and_return_identity(self):
  space,code=self.developer()
  status,context=self.req('/api/accounts/context',code,'demo-fresh')
  self.assertEqual(status,200);self.assertTrue(context['admin'])
  self.assertEqual(context['administrator']['url'],f'/space/{space}/1/')
  self.assertEqual(context['account']['id'],'demo-fresh')
  self.assertEqual(self.req('/api/accounts/admin',code,'demo-fresh',data={'action':'reset','id':'demo-fresh'})[0],200)
  self.assertEqual(self.req('/api/state',code,'demo-fresh')[0],409)
  self.assertEqual(self.req('/api/state',code,'demo-fresh',2)[0],200)
  self.assertEqual(self.req('/api/state',code,space)[0],200)

 def test_developer_requires_personal_setup(self):
  space,code=self.developer()
  for path in ['/api/mutate','/api/history-import']:
   self.assertEqual(self.req(path,code,space,data={})[0],403)
  activity={'action':'activity','events':[{'id':'before-consent','kind':'app-open'}]}
  self.assertEqual(self.req('/api/accounts/update',code,space,data=activity)[0],200)
  self.assertIsNone(self.a.row(space)['last_seen'])
  self.assertEqual(self.req('/api/accounts/update',code,space,data={'action':'setup','draft':{'name':'Dimas'},'consent':CONSENT})[0],200)
  self.assertEqual(self.req('/api/accounts/update',code,space,data=activity)[0],200)
  self.assertIsNotNone(self.a.row(space)['last_seen'])
  self.assertIsNone(self.a.row('owner')['consent'])

 def test_owner_revokes_only_developer(self):
  space,code=self.developer()
  self.assertEqual(self.req('/api/accounts/admin',self.code,data={'action':'access','id':space,'active':False})[0],200)
  for target in [space,'demo-fresh']:
   self.assertEqual(self.req('/api/accounts/context',code,target)[0],401)
  self.assertEqual(self.req('/api/accounts/context',self.code)[0],200)
  self.assertEqual(self.req('/api/accounts/context',self.jess,'jess')[0],200)
  self.assertEqual(self.req('/api/accounts/admin',self.code,data={'action':'access','id':space,'active':True})[0],200)
  status,result=self.req('/api/accounts/admin',self.code,data={'action':'rotate-code','id':space})
  self.assertEqual(status,200);self.assertEqual(self.req('/api/state',code,space)[0],401)
  self.assertEqual(self.req('/api/state',result['code'],space)[0],200)

 def test_developer_audit_attribution(self):
  space,code=self.developer()
  self.req('/api/accounts/admin',code,space,data={'action':'access','id':'jess','active':False})
  with self.a.connect() as c:
   row=c.execute("SELECT actor,space FROM audit WHERE action='access' ORDER BY id DESC").fetchone()
  self.assertEqual(tuple(row),(space,'jess'))


if __name__=='__main__':
 import unittest
 unittest.main()
