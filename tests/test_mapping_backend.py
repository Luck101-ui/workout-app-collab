import copy,tempfile,unittest
from pathlib import Path
from uuid import uuid4
from database import Database,APIError
from test_backend import exercise,workout,mutation

def attr(roles=None):
 return {'catalogue_id':'workout.hypertrophy.luck101','catalogue_version':'1.1.0','source':'manual','roles':roles if roles is not None else [{'target_id':'muscle.serratus_anterior','role':'stabilizing','volume':'direct'}]}
def setup(value=30):
 return {'equipment_id':'bench','equipment_name':'Bench','confirmed':False,'adjustments':[{'id':'angle','label':'Angle','unit':'degrees','value':value}]}
def deferred():
 return {'status':'deferred','updated_at':'2026-12-07T04:00:00Z','draft':attr()}
class MappingTests(unittest.TestCase):
 def test_reset_history_roundtrip_preserves_prior_decision_and_completed_workout(self):
  original=self.save(workout(),'session');previous=attr();draft=deferred()
  e=self.save(exercise(muscle_attribution=previous,mapping_review=draft,setup_mappings=[{'setup':setup(),'muscle_attribution':previous,'mapping_review':None}]))
  draft=copy.deepcopy(e['mapping_review'])
  e.update(muscle_attribution=None,mapping_review=None,setup_mappings=[{'setup':setup(),'muscle_attribution':None,'mapping_review':None}],mapping_history=[{'id':'reset-default','at':'2026-12-08T04:00:00Z','setup':None,'before':{'muscle_attribution':previous,'mapping_review':draft},'action':'reset'}])
  saved=self.save(e);self.assertIsNone(saved['muscle_attribution']);self.assertIsNone(saved['mapping_review']);self.assertIsNone(saved['setup_mappings'][0]['muscle_attribution']);self.assertEqual(saved['mapping_history'][0]['before']['mapping_review'],draft);self.assertEqual(self.db.state()['sessions'][0],original)
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.path=Path(self.tmp.name)/'qa.db';self.db=Database(self.path,seed_path=False)
 def save(self,e,kind='exercise'):
  return self.db.mutate(mutation(e,kind,base=e.get('version',0),op=str(uuid4())))['entity']
 def test_review_roundtrip_and_old_client_preservation(self):
  e=self.save(exercise(muscle_attribution=attr(),mapping_review=deferred(),setup_mappings=[{'setup':setup(),'muscle_attribution':attr([]),'mapping_review':None}],mapping_history=[{'id':'r1','at':'2026-12-07T04:00:00Z','setup':None,'before':{'muscle_attribution':None,'mapping_review':None},'action':'accepted'}]))
  old=copy.deepcopy(e)
  for k in ['muscle_attribution','mapping_review','setup_mappings','mapping_history']:old.pop(k)
  old['name']='Renamed';saved=self.save(old)
  for k in ['muscle_attribution','mapping_review','setup_mappings','mapping_history']:self.assertEqual(saved[k],e[k])
  self.assertEqual(Database(self.path,seed_path=False).state()['exercises'][0],saved)
 def test_completed_set_snapshot_and_explicit_unknown_survive_old_clients(self):
  w=workout();w['exercises'][0]['muscle_attribution']=attr();w['exercises'][0]['sets'][0]['muscle_attribution']=None;w['exercises'][0]['sets'][1]['muscle_attribution']=attr([])
  w=self.save(w,'session');old=copy.deepcopy(w)
  for s in old['exercises'][0]['sets']:s.pop('muscle_attribution',None)
  saved=self.save(old,'session');self.assertIsNone(saved['exercises'][0]['sets'][0]['muscle_attribution']);self.assertEqual(saved['exercises'][0]['sets'][1]['muscle_attribution'],attr([]))
 def test_bad_classifications_and_overlap_rejected(self):
  cases=[attr([{'target_id':'muscle.serratus_anterior','role':'stabilizing'}]),attr([{'target_id':'muscle.soleus','role':'direct','volume':'direct'}]),attr([{'target_id':'muscle.serratus_anterior','role':'stabilizing','volume':'guess'}]),attr([{'target_id':'collection.vasti','role':'direct','volume':'direct'},{'target_id':'muscle.vastus_medialis','role':'direct','volume':'direct'}]),{**attr(),'source':'reviewed_proposal','proposal':{'id':'ex-leg-press','version':'1.0.0'}}]
  for value in cases:
   with self.subTest(value=value),self.assertRaises(APIError):self.save(exercise(muscle_attribution=value))
 def test_duplicate_setup_and_invalid_draft_rejected(self):
  item={'setup':setup(),'muscle_attribution':attr(),'mapping_review':None}
  for fields in [{'setup_mappings':[item,item]},{'mapping_review':{**deferred(),'status':'rejected'}},{'mapping_review':{**deferred(),'draft':None}},{'setup_mappings':[{**item,'setup':None}]}]:
   with self.subTest(fields=fields),self.assertRaises(APIError):self.save(exercise(**fields))
 def test_review_does_not_rewrite_workout_or_legacy_roles(self):
  original=self.save(workout(),'session');e=self.save(exercise(muscle_roles=[{'muscle':'core','role':'direct'}]));updated=self.save({**e,'muscle_attribution':attr()});self.assertEqual(updated['muscle_roles'],e['muscle_roles']);self.assertEqual(self.db.state()['sessions'][0],original)
