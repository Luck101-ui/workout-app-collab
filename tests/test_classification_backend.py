import copy,json,sqlite3,tempfile,unittest
from pathlib import Path
from uuid import uuid4
from database import Database,APIError
from test_backend import mutation,exercise,workout

def attribution(roles=None):
 return {'catalogue_id':'workout.hypertrophy.luck101','catalogue_version':'1.0.0','source':'manual','roles':roles if roles is not None else [{'target_id':'muscle.rectus_abdominis','role':'direct'}]}
class ClassificationTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.path=Path(self.tmp.name)/'qa.db';self.db=Database(self.path,seed_path=False)
 def save(self,e,kind='exercise'):
  return self.db.mutate(mutation(e,kind,base=e.get('version',0),op=str(uuid4())))['entity']
 def test_roundtrip_and_old_client_omission(self):
  e=self.save(exercise(movement_family='rollout',muscle_attribution=attribution(),muscle_roles=[{'muscle':'core','role':'direct'}]))
  old=copy.deepcopy(e);old.pop('movement_family');old.pop('muscle_attribution');old['name']='Rename'
  saved=self.save(old)
  self.assertEqual(saved['muscle_attribution'],e['muscle_attribution']);self.assertEqual(saved['movement_family'],'rollout');self.assertEqual(saved['muscle_roles'],e['muscle_roles'])
  self.assertEqual(Database(self.path,seed_path=False).state()['exercises'][0],saved)
 def test_unknown_vs_explicit_none_and_clear(self):
  e=self.save(exercise(muscle_attribution=attribution([]),movement_family='other'))
  self.assertEqual(e['muscle_attribution']['roles'],[])
  e=self.save({**e,'muscle_attribution':None,'movement_family':None})
  self.assertIsNone(e['muscle_attribution']);self.assertIsNone(e['movement_family'])
 def test_reject_invalid_and_parent_child_overlap(self):
  bad=[{'movement_family':'invented'}, {'muscle_attribution':attribution([{'target_id':'muscle.soleus','role':'direct'}])}, {'muscle_attribution':{**attribution(),'catalogue_version':'99.0.0'}}, {'muscle_attribution':attribution([{'target_id':'muscle.rectus_abdominis','role':'direct'}]*2)}, {'muscle_attribution':attribution([{'target_id':'muscle.pectoralis_major','role':'direct'},{'target_id':'region.pectoralis_major.clavicular','role':'direct'}])}]
  for fields in bad:
   with self.subTest(fields=fields),self.assertRaises(APIError):self.save(exercise(**fields))
  self.assertEqual(self.db.state()['exercises'],[])
 def test_no_rewrite_of_history_or_legacy_rows(self):
  self.save(workout(),'session');e=self.save(exercise())
  with sqlite3.connect(self.path) as c:before=c.execute('SELECT * FROM sessions').fetchall()
  self.save({**e,'movement_family':'row','muscle_attribution':attribution()})
  Database(self.path,seed_path=False)
  with sqlite3.connect(self.path) as c:self.assertEqual(before,c.execute('SELECT * FROM sessions').fetchall())
 def test_instance_omission_preserved(self):
  w=workout();w['exercises'][0].update(movement_family='press',muscle_attribution=attribution())
  w=self.save(w,'session');old=copy.deepcopy(w);old['exercises'][0].pop('movement_family');old['exercises'][0].pop('muscle_attribution')
  self.assertEqual(self.save(old,'session')['exercises'][0]['muscle_attribution'],attribution())
