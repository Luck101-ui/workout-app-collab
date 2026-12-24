"""Real HTTP boundaries for explicit friend-status grants and expiry."""
import time
import unittest
from unittest.mock import patch
from test_accounts import Alpha
from accounts import CONSENT

class FriendPresence(unittest.TestCase):
 req=Alpha.req
 tearDown=Alpha.tearDown
 def setUp(self):
  Alpha.setUp(self)
  self.req('/api/accounts/update',self.jess,'jess',data={'action':'setup','draft':{'name':'Jess'},'consent':CONSENT})
 def presence(self,action,who='owner',**kw):
  return self.req('/api/accounts/presence',self.code if who=='owner' else self.jess,who,data={'action':action,**kw})
 def connect(self):
  self.assertEqual(self.presence('sharing',enabled=True,name='Alex')[0],200)
  code=self.presence('invite')[1]['invite']
  status,d=self.presence('connect','jess',code=code,name='Jess')
  self.assertEqual(status,200)
  return d['connected']['id'],code
 def active(self):
  # Disposable record only; the presence service must never mutate it.
  with self.owner.connect() as c:
   c.execute("INSERT INTO sessions VALUES('s1','Workout',NULL,'2026-12-15T10:00:00Z',NULL,'active',1,'now','{}')")
 def test_opt_in_no_directory_or_telemetry_leak(self):
  status,d=self.presence('state');self.assertEqual(status,200);self.assertFalse(d['me']['enabled']);self.assertEqual(d['friends'],[])
  self.assertEqual(self.presence('invite')[0],400)
  self.presence('pulse',device='a',session=None)
  with self.a.connect() as c:self.assertIsNone(c.execute('SELECT last_active FROM presence_people').fetchone()[0])
  self.assertEqual(self.req('/api/accounts/presence',data={'action':'state'})[0],401)
  self.assertEqual(self.req('/api/accounts/presence',self.code,'jess',data={'action':'state'})[0],403)
  self.assertEqual(self.req('/api/accounts/presence',self.code,'demo-fresh',data={'action':'state'})[0],403)
  self.assertNotIn('token_hash',str(d));self.assertNotIn('space',str(d));self.assertNotIn('last_seen',str(d))
 def test_invites_are_single_use_and_one_way(self):
  peer,code=self.connect()
  self.assertEqual(self.presence('connect','jess',code=code,name='Jess')[0],400)
  d=self.presence('state')[1];self.assertEqual(d['friends'],[]);self.assertEqual(d['viewers'][0]['name'],'Jess')
  self.assertEqual(self.presence('state','jess')[1]['friends'][0]['id'],peer)
  with self.a.connect() as c:self.assertEqual(c.execute('SELECT COUNT(*) FROM presence_invites').fetchone()[0],0)
 def test_training_requires_current_workout_and_fresh_pulse(self):
  self.connect();self.active();before=self.owner.path.read_bytes()
  self.presence('pulse',device='phone',session='s1')
  friend=self.presence('state','jess')[1]['friends'][0];self.assertGreater(friend['training_until'],time.time());self.assertIsNotNone(friend['last_active'])
  self.assertEqual(friend['training_started_at'],1797328800)
  with patch('presence.time.time',return_value=time.time()+121):
   self.assertIsNone(self.presence('state','jess')[1]['friends'][0]['training_started_at'])
   self.assertIsNone(self.presence('state','jess')[1]['friends'][0]['training_until'])
  self.assertEqual(self.owner.path.read_bytes(),before)
  self.presence('pulse',device='phone',session='missing')
  self.assertIsNone(self.presence('state','jess')[1]['friends'][0]['training_until'])
 def test_finish_and_other_device_do_not_leave_false_training(self):
  self.connect();self.active();self.presence('pulse',device='phone',session='s1');self.presence('pulse',device='desktop',session=None)
  self.assertIsNotNone(self.presence('state','jess')[1]['friends'][0]['training_until'])
  with self.owner.connect() as c:c.execute("UPDATE sessions SET status='completed' WHERE id='s1'")
  self.assertIsNone(self.presence('state','jess')[1]['friends'][0]['training_until'])
  self.assertIsNone(self.presence('state','jess')[1]['friends'][0]['training_started_at'])
 def test_disable_and_revoke_remove_access(self):
  peer,_=self.connect();self.presence('pulse',device='phone',session=None)
  self.presence('sharing',enabled=False,name='Alex')
  f=self.presence('state','jess')[1]['friends'][0];self.assertFalse(f['shared']);self.assertIsNone(f['last_active']);self.assertIsNone(f['training_started_at'])
  viewer=self.presence('state')[1]['viewers'][0]['id']
  self.presence('revoke',id=viewer);self.assertEqual(self.presence('state','jess')[1]['friends'],[])
  self.assertEqual(self.presence('state')[1]['viewers'],[])
 def test_rotation_expiry_and_unrelated_disconnect(self):
  self.presence('sharing',enabled=True,name='Alex');old=self.presence('invite')[1]['invite'];new=self.presence('invite')[1]['invite']
  self.assertEqual(self.presence('connect','jess',code=old,name='Jess')[0],400)
  with patch('presence.time.time',return_value=time.time()+901):self.assertEqual(self.presence('connect','jess',code=new,name='Jess')[0],400)
  peer,_=self.connect();self.presence('revoke','jess',id=peer)
  self.assertEqual(len(self.presence('state','jess')[1]['friends']),1)
  self.presence('disconnect','jess',id=peer);self.assertEqual(self.presence('state','jess')[1]['friends'],[])
 def test_suspended_and_generation_mismatch_hide_status(self):
  self.connect();self.a.admin({'kind':'owner'},{'action':'access','id':'jess','active':False})
  self.assertEqual(self.presence('state')[1]['viewers'],[])
  self.assertEqual(self.presence('state','jess')[0],401)
  with self.a.connect() as c:c.execute("UPDATE spaces SET active=1,generation=2 WHERE id='jess'")
  self.assertEqual(self.req('/api/accounts/presence',self.jess,'jess',2,{'action':'state'})[1]['friends'],[])
