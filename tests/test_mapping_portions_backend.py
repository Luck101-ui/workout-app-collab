import copy,unittest
from database import validate_classification,validate_mapping_deferred,APIError
from attribution.portion_proposals import load_portion_data
from test_mapping_backend import MappingTests,setup
from test_backend import exercise,workout

def attr(roles=None):return {'catalogue_id':'workout.hypertrophy.luck101','catalogue_version':'1.3.0','source':'manual','roles':roles if roles is not None else [{'target_id':'region.deltoid.posterior','role':'assisting','volume':'indirect'},{'target_id':'muscle-group.upper_back','role':'direct','volume':'direct'}],'basis_proposal':{'id':'ex-chest-supported-t-bar-row','version':'2.1.0'}}
class PortionValidation(unittest.TestCase):
 def test_reference_and_versions(self):
  c,d=load_portion_data();self.assertEqual(len(c['specific_targets']),79);self.assertEqual(len(d['exercises']),344);self.assertEqual(validate_classification({'muscle_attribution':attr()})['muscle_attribution'],attr())
  for version in ['1.0.0','2.0.0','2.1.0']:
   value=attr();value['basis_proposal']={'id':'ex-leg-press','version':version};self.assertEqual(validate_classification({'muscle_attribution':value})['muscle_attribution'],value)
 def test_no_ambiguous_or_overlapping_selections(self):
  role=lambda x:{'target_id':x,'role':'direct','volume':'direct'}
  for ids in [('muscle-group.deltoids','region.deltoid.posterior'),('muscle.deltoid','region.deltoid.lateral'),('collection.rhomboids','muscle.rhomboid_minor'),('muscle-group.invalid',),('region.deltoid.posterior','region.deltoid.posterior')]:
   with self.subTest(ids=ids),self.assertRaises(APIError):validate_classification({'muscle_attribution':attr([role(x) for x in ids])})
  value=attr();value['catalogue_version']='1.2.0'
  with self.assertRaises(APIError):validate_classification({'muscle_attribution':value})
 def test_deferred(self):
  d={'status':'deferred','draft':attr(),'updated_at':'2026-12-08T03:00:00.000Z'};self.assertEqual(validate_mapping_deferred(d),d)
class PortionPersistence(MappingTests):
 def test_roundtrip_default_setup_deferred_history_and_old_client_preservation(self):
  old={'catalogue_id':'workout.hypertrophy.luck101','catalogue_version':'1.1.0','source':'manual','roles':[{'target_id':'region.deltoid.posterior','role':'assisting','volume':'indirect'}]}
  deferred={'status':'deferred','draft':attr(),'updated_at':'2026-12-08T03:00:00.000Z'}
  e=self.save(exercise(muscle_attribution=attr(),mapping_review=deferred,setup_mappings=[{'setup':setup(),'muscle_attribution':attr(),'mapping_review':None}],mapping_history=[{'id':'before','at':'2026-12-08T03:00:00.000Z','setup':None,'before':{'muscle_attribution':old,'mapping_review':None},'action':'accepted'}]))
  stale=copy.deepcopy(e)
  for k in ['muscle_attribution','mapping_review','setup_mappings','mapping_history']:stale.pop(k)
  stale['name']='Label edit';saved=self.save(stale)
  for k in ['muscle_attribution','mapping_review','setup_mappings','mapping_history']:self.assertEqual(saved[k],e[k])
  w=workout();w['exercises'][0]['muscle_attribution']=attr();w['exercises'][0]['sets'][0]['muscle_attribution']=old;w=self.save(w,'session');self.save({**saved,'muscle_attribution':attr([])});self.assertEqual(self.db.state()['sessions'][0],w)
