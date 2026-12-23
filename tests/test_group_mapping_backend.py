import copy, unittest
from database import validate_classification,validate_mapping_deferred,APIError
from attribution.group_proposals import load_group_data,group_reference
from test_mapping_backend import MappingTests
from test_backend import exercise

def attr():return {'catalogue_id':'workout.hypertrophy.luck101','catalogue_version':'1.2.0','source':'manual','roles':[{'target_id':'muscle-group.glutes','role':'direct','volume':'direct'}],'basis_proposal':{'id':'ex-leg-press','version':'2.0.0'}}
class GroupValidation(unittest.TestCase):
 def test_schema_and_provenance(self):
  c,d=load_group_data();self.assertEqual(len(d['exercises']),344);self.assertEqual(len(c['groups']),18);self.assertIsNotNone(group_reference(d,attr()['basis_proposal']))
  self.assertEqual(validate_classification({'muscle_attribution':attr()})['muscle_attribution'],attr())
  for change in [{'roles':[{'target_id':'muscle.gluteus_maximus','role':'direct','volume':'direct'}]},{'source':'reviewed_proposal'},{'basis_proposal':{'id':'unknown','version':'2.0.0'}},{'roles':attr()['roles']*2},{'roles':[{'target_id':'muscle-group.hip_flexors','role':'direct','volume':'direct'}]}]:
   with self.subTest(change=change),self.assertRaises(APIError):validate_classification({'muscle_attribution':{**attr(),**change}})
 def test_deferred(self):
  value={'status':'deferred','draft':attr(),'updated_at':'2026-12-08T03:00:00.000Z'};self.assertEqual(validate_mapping_deferred(value),value)
class GroupPersistence(MappingTests):
 def test_group_roundtrip_and_old_client_keep_new_mapping(self):
  e=self.save(exercise(muscle_attribution=attr()));old=copy.deepcopy(e);old.pop('muscle_attribution');old['name']='Renamed';saved=self.save(old);self.assertEqual(saved['muscle_attribution'],attr());self.assertEqual(self.db.state()['exercises'][0]['muscle_attribution'],attr())
