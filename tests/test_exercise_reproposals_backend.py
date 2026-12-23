import copy,unittest
from attribution.exercise_proposals import load_exercise_proposals,exercise_reference
from database import validate_classification,validate_mapping_deferred,APIError
from test_mapping_backend import MappingTests,setup
from test_backend import exercise,workout

DATA=load_exercise_proposals()
def attr(id='ex-leg-press'):
 return {'catalogue_id':DATA['catalogue_id'],'catalogue_version':DATA['catalogue_version'],'source':'manual','roles':copy.deepcopy(DATA['exercises'][id]['roles']),'basis_proposal':{'id':id,'version':DATA['version']}}
class ExerciseProposalValidation(unittest.TestCase):
 def test_all_proposals_and_evidence(self):
  self.assertEqual(len(DATA['exercises']),344)
  for id in DATA['exercises']:
   a=attr(id);self.assertEqual(validate_classification({'muscle_attribution':a})['muscle_attribution'],a)
   self.assertIsNotNone(exercise_reference(DATA,a['basis_proposal']))
 def test_reference_history_and_rejection(self):
  for version in ['1.0.0','2.0.0','2.1.0','3.0.0']:
   a=attr();a['basis_proposal']['version']=version;self.assertEqual(validate_classification({'muscle_attribution':a})['muscle_attribution'],a)
  for ref in [{'id':'missing','version':'3.0.0'},{'id':'ex-leg-press','version':'future'}]:
   a=attr();a['basis_proposal']=ref
   with self.assertRaises(APIError):validate_classification({'muscle_attribution':a})
 def test_deferred(self):
  v={'status':'deferred','draft':attr(),'updated_at':'2026-12-08T04:00:00.000Z'};self.assertEqual(validate_mapping_deferred(v),v)
class ExerciseProposalPersistence(MappingTests):
 def test_new_evidence_preserved_with_history_setup_and_older_client(self):
  a=attr();old={**a,'basis_proposal':{'id':'ex-leg-press','version':'2.1.0'}}
  deferred={'status':'deferred','draft':a,'updated_at':'2026-12-08T04:00:00.000Z'}
  e=self.save(exercise(muscle_attribution=old,mapping_review=deferred,setup_mappings=[{'setup':setup(),'muscle_attribution':a,'mapping_review':None}]))
  stale=copy.deepcopy(e)
  for key in ['muscle_attribution','mapping_review','setup_mappings']:stale.pop(key)
  stale['notes']='Older client edit';saved=self.save(stale)
  for key in ['muscle_attribution','mapping_review','setup_mappings']:self.assertEqual(saved[key],e[key])
  w=workout();w['exercises'][0]['muscle_attribution']=old;w['exercises'][0]['sets'][0]['muscle_attribution']=old;w=self.save(w,'session')
  self.save({**saved,'muscle_attribution':a,'mapping_review':None});self.assertEqual(self.db.state()['sessions'][0],w)
