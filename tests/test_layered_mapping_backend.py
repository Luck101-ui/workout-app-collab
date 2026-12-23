import copy,json,subprocess,unittest
from test_mapping_backend import MappingTests,setup
from test_backend import exercise,workout,mutation
from database import APIError,validate_classification

def layered():
 return json.loads(subprocess.check_output(['node','-e',"const M=require('./static/mapping.js'); console.log(JSON.stringify(M.change({id:'ex-leg-press',name:'Leg Press'},null,M.draft({id:'ex-leg-press',name:'Leg Press'})).muscle_attribution))"],text=True))
class LayeredMappingTests(MappingTests):
 def test_roundtrip_snapshot_independent_statuses_and_explicit_restore(self):
  a=layered();e=self.save(exercise(muscle_attribution=a));self.assertEqual(e['muscle_attribution'],a)
  w=workout();w['exercises'][0]['muscle_attribution']=copy.deepcopy(a);w['exercises'][0]['sets'][0]['muscle_attribution']=copy.deepcopy(a);w=self.save(w,'session')
  detail=copy.deepcopy(a['anatomy']);detail.update(status='reviewed',reviewed_at='2026-12-08T04:00:00Z');e['muscle_attribution']['anatomy']=detail;e=self.save(e);self.assertEqual(self.db.state()['sessions'][0],w)
  draft=copy.deepcopy(detail);draft['status']='proposed';del draft['reviewed_at'];draft['roles'][0]['volume']='indirect';e['muscle_attribution']['anatomy_review']={'draft':draft,'updated_at':'2026-12-08T04:00:00Z'};e=self.save(e);self.assertEqual(e['muscle_attribution']['anatomy'],detail)
  old=copy.deepcopy(e);old['name']='Unrelated edit';self.assertEqual(self.save(old)['muscle_attribution'],e['muscle_attribution'])
 def test_invalid_shapes_overlap_emphasis_and_unreviewed_claims_rejected(self):
  base=layered();variants=[]
  a=copy.deepcopy(base);a['roles']=a['anatomy']['roles'];variants.append(a)
  a=copy.deepcopy(base);a['anatomy']['status']='reviewed';variants.append(a)
  a=copy.deepcopy(base);a['anatomy']['emphasis'][0]['relative_to']=['muscle.brachioradialis'];variants.append(a)
  a=copy.deepcopy(base);a['anatomy']['emphasis'][0]['evidence_ids']=['invented'];variants.append(a)
  a=copy.deepcopy(base);a['anatomy']['roles'].append(copy.deepcopy(a['anatomy']['roles'][0]));variants.append(a)
  a=copy.deepcopy(base);a['anatomy']['emphasis'][0]['note']='';variants.append(a)
  a=copy.deepcopy(base);a['anatomy_review']={'draft':copy.deepcopy(a['anatomy']),'updated_at':'invalid'};variants.append(a)
  for a in variants:
   with self.subTest(a=a),self.assertRaises(APIError):validate_classification({'muscle_attribution':a})
 def test_older_review_cannot_drop_detail_but_new_undo_can_restore_legacy(self):
  a=layered();e=self.save(exercise(muscle_attribution=a));old=copy.deepcopy(e);old['muscle_attribution']={k:v for k,v in a.items() if k not in ['mapping_version','group_status','anatomy','anatomy_review']}
  with self.assertRaisesRegex(APIError,'Update App'):self.save(old)
  request=mutation(old,'exercise',base=e['version']);request['mapping_format']=2;restored=self.db.mutate(request)['entity'];self.assertNotIn('anatomy',restored['muscle_attribution'])
 def test_new_mutation_metadata_is_retry_stable_and_nested_setup_preserved(self):
  a=layered();data=exercise(setup_mappings=[{'setup':setup(),'muscle_attribution':a,'mapping_review':None}]);request=mutation(data,'exercise');request['mapping_format']=2;saved=self.db.mutate(request)['entity'];self.assertTrue(self.db.mutate(request)['replayed']);old=copy.deepcopy(saved);old['setup_mappings'][0]['muscle_attribution']={k:v for k,v in a.items() if k not in ['mapping_version','group_status','anatomy']}
  with self.assertRaisesRegex(APIError,'Update App'):self.save(old)
if __name__=='__main__':unittest.main()
