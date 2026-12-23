import copy,tempfile,unittest
from pathlib import Path
from attribution import load_proposals,proposal_roles
from database import Database,APIError
from test_backend import exercise,mutation,workout

class ProposalTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.db=Database(Path(self.tmp.name)/'test.db',seed_path=False);self.data=load_proposals()
 def mapping(self):
  ref={'id':'ex-leg-press','version':'1.0.0'}
  return {'catalogue_id':self.data['catalogue_id'],'catalogue_version':self.data['catalogue_version'],'source':'reviewed_proposal','proposal':ref,'roles':proposal_roles(self.data,ref)}
 def test_catalogue_and_deferred(self):
  self.assertEqual(len(self.data['profiles']),16)
  self.assertEqual(sum(bool(e['profile_id']) for e in self.data['exercises'].values()),105)
  self.assertIsNone(proposal_roles(self.data,{'id':'ex-back-extension','version':'1.0.0'}))
 def test_reviewed_roundtrip_and_old_client_preservation(self):
  mapping=self.mapping();saved=self.db.mutate(mutation(exercise(muscle_attribution=mapping)))['entity']
  self.assertEqual(saved['muscle_attribution'],mapping)
  old=copy.deepcopy(saved);old.pop('muscle_attribution');old['name']='Renamed'
  saved=self.db.mutate(mutation(old,base=1,op='rename'))['entity'];self.assertEqual(saved['muscle_attribution'],mapping)
  w=workout();w['exercises'][0]['muscle_attribution']=mapping
  self.assertEqual(self.db.mutate(mutation(w,kind='session',op='instance'))['entity']['exercises'][0]['muscle_attribution'],mapping)
 def test_reject_misattributed_provenance(self):
  original=self.mapping();bad=[]
  a=copy.deepcopy(original);a['roles'][0]['role']='assisting';bad.append(a)
  a=copy.deepcopy(original);a['proposal']['version']='2.0.0';bad.append(a)
  a=copy.deepcopy(original);a['proposal']['id']='ex-back-extension';bad.append(a)
  a=copy.deepcopy(original);a['source']='manual';bad.append(a)
  a=copy.deepcopy(original);a.pop('proposal');bad.append(a)
  a=copy.deepcopy(original);a['proposal']['id']=[];bad.append(a)
  for i,a in enumerate(bad):
   with self.subTest(i=i),self.assertRaises(APIError):self.db.mutate(mutation(exercise(muscle_attribution=a),op=str(i)))
  self.assertEqual(self.db.state()['exercises'],[])
 def test_edit_and_undo_are_valid_manual_or_unknown(self):
  e=self.db.mutate(mutation(exercise(muscle_attribution=self.mapping())))['entity']
  e['muscle_attribution']['source']='manual';e['muscle_attribution'].pop('proposal');e['muscle_attribution']['roles'][0]['role']='assisting'
  e=self.db.mutate(mutation(e,base=1,op='manual'))['entity'];self.assertEqual(e['muscle_attribution']['source'],'manual')
  e['muscle_attribution']=None;self.assertIsNone(self.db.mutate(mutation(e,base=2,op='clear'))['entity']['muscle_attribution'])
