import copy,json,subprocess,tempfile,unittest
from pathlib import Path
from uuid import uuid4
from database import Database,APIError,validate_setup,validate_classification,mapping_setup_key
from test_backend import workout,mutation
from test_setup_backend import setup_value

def context(style='hip_hinge',policy='review'):
 s=setup_value(False);s.update(execution={'style':style},mapping_policy=policy);return s
class SetupMappingTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.db=Database(Path(self.tmp.name)/'qa.db',seed_path=False)
 def save(self,kind,entity,aware=True):
  request=mutation(entity,kind,base=entity.get('version',0),op=str(uuid4()));request['mapping_format']=2
  if aware:request['setup_format']=1
  return self.db.mutate(request)['entity']
 def test_context_validation_and_stable_distinct_keys(self):
  s=context();self.assertEqual(validate_setup(s,True),s)
  self.assertNotEqual(mapping_setup_key(s),mapping_setup_key(context('spinal_extension')))
  a=context('custom');a['execution']['label']=' Elbows   tucked ';b=copy.deepcopy(a);b['execution']['label']='elbows tucked';self.assertEqual(mapping_setup_key(a),mapping_setup_key(b))
  for invalid in [{'style':'made-up'},{'style':'custom','label':''},{'style':'hip_hinge','label':'not allowed'},None]:
   s=context();s['execution']=invalid
   with self.assertRaises(APIError):validate_setup(s)
  s=context();s['mapping_policy']='auto'
  with self.assertRaises(APIError):validate_setup(s)
 def test_saved_defaults_legacy_roundtrip_and_loss_protection(self):
  e=self.save('exercise',{'id':'test','name':'Back Extension','default_setup':context()})
  e['name']='Renamed';e=self.save('exercise',e,False)
  for field in ['execution','mapping_policy']:
   old=copy.deepcopy(e);old['default_setup'].pop(field)
   with self.assertRaisesRegex(APIError,'Update App'):self.save('exercise',old,False)
  old=copy.deepcopy(e);old.pop('default_setup');e=self.save('exercise',old,False);self.assertEqual(e['default_setup'],context())
  old=copy.deepcopy(e);old['default_setup']=None
  with self.assertRaisesRegex(APIError,'Update App'):self.save('exercise',old,False)
  self.assertIsNone(self.save('exercise',old)['default_setup'])
 def test_two_execution_overrides_and_roundtrip_resolution(self):
  e=json.loads(subprocess.check_output(['node','-e',"const M=require('./static/mapping.js');let e={id:'ex-back-extension',name:'Back Extension'};const s={equipment_id:'bench',equipment_name:'Bench',confirmed:false,adjustments:[],execution:{style:'hip_hinge'},mapping_policy:'review'};e=M.change(e,s,M.draft(e,s));const t={...s,execution:{style:'spinal_extension'}};e=M.changeAnatomy(e,t,M.detailDraft(M.draft(e,t)));console.log(JSON.stringify(e));"],text=True));saved=self.save('exercise',e);self.assertEqual(len(saved['setup_mappings']),2)
  duplicate=copy.deepcopy(saved);duplicate['setup_mappings'].append(copy.deepcopy(duplicate['setup_mappings'][0]))
  with self.assertRaises(APIError):self.save('exercise',duplicate)
  self.assertEqual(self.db.state()['exercises'][0]['setup_mappings'],saved['setup_mappings'])
 def test_completed_snapshot_roundtrip_and_old_client_guard(self):
  record=workout();s=context();s['confirmed']=True;record['exercises'][0]['sets'][0]['setup']=s;record=self.save('session',record)
  old=copy.deepcopy(record);old['exercises'][0]['sets'][0]['setup'].pop('execution')
  with self.assertRaisesRegex(APIError,'Update App'):self.save('session',old,False)
  old=copy.deepcopy(record);old['exercises'][0]['sets'][0]['weight']=99
  updated=self.save('session',old,False);self.assertEqual(updated['exercises'][0]['sets'][0]['setup'],s)
 def test_resolution_provenance_and_invalid_review_claim(self):
  a=json.loads(subprocess.check_output(['node','-e',"const M=require('./static/mapping.js');let e={id:'ex-back-extension',name:'Back Extension'};e=M.change(e,null,M.draft(e));console.log(JSON.stringify(M.resolve(e,{equipment_id:'bench',adjustments:[],execution:{style:'hip_hinge'}})));"],text=True))
  self.assertEqual(validate_classification({'muscle_attribution':a})['muscle_attribution'],a)
  a['group_status']='reviewed'
  with self.assertRaisesRegex(APIError,'Unreviewed setup'):validate_classification({'muscle_attribution':a})
if __name__=='__main__':unittest.main()
