import copy,json,tempfile,unittest
from pathlib import Path
from uuid import uuid4
from database import Database,APIError,validate_entity
from history_import import handle
from test_history_import import export

class ParentGuidanceTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.db=Database(Path(self.tmp.name)/'test.db')
 def save(self,e):
  return self.db.mutate({'op_id':str(uuid4()),'kind':'exercise','base_version':e.get('version',0),'mapping_format':2,'setup_format':1,'entity':e})['entity']
 def test_parent_is_persistent_explicit_and_old_client_safe(self):
  e=self.save({'id':'custom','name':'Back Supported Pushdown','muscle_parent_id':'ex-tricep-pushdown'})
  old=copy.deepcopy(e);del old['muscle_parent_id'];old['notes']='Older client edit';e=self.save(old)
  self.assertEqual(e['muscle_parent_id'],'ex-tricep-pushdown')
  e['muscle_parent_id']=None;self.assertIsNone(self.save(e)['muscle_parent_id'])
 def test_self_links_custom_chains_unknown_and_root_links_rejected(self):
  for ident,parent in [('custom','custom'),('child','custom'),('child','unknown'),('ex-tricep-pushdown','ex-rope-tricep-pushdown')]:
   with self.subTest(ident=ident,parent=parent),self.assertRaises(APIError):validate_entity('exercise',{'id':ident,'name':'Exercise','muscle_parent_id':parent})
 def test_recognised_variant_import_keeps_identity_raw_data_and_parent(self):
  text=export([{'Exercise Name':'Back Supported Push Down','Weight':'25','Reps':'12'}])
  request={'action':'preview','name':'QA','text':text,'request_id':'parent-test','auto_match':True}
  before=self.db.state();preview=handle(self.db,request);self.assertEqual(self.db.state(),before)
  result=handle(self.db,{**request,'action':'commit'});state=self.db.state()
  child=next(e for e in state['exercises'] if e.get('muscle_parent_id')=='ex-tricep-pushdown')
  self.assertTrue(child['id'].startswith('strong-ex-'));self.assertEqual(child['body_part'],'Arms');self.assertIsNone(child.get('muscle_attribution'))
  instance=state['sessions'][0]['exercises'][0];self.assertEqual(instance['exercise_id'],child['id']);self.assertIsNone(instance['muscle_attribution'])
  self.assertEqual(handle(self.db,{**request,'action':'commit'})['replayed'],True)
  self.assertEqual(self.db.state()['sessions'],state['sessions'])
 def test_backfill_is_idempotent_preserves_overrides_and_explicit_removal(self):
  from parent_guidance import plan,apply
  raw={'id':'variant','name':'Back Supported Pushdown','body_part':'Other','import_source':{'batch_id':'b','source_name':'Back Supported Push Down','status':'create'}}
  self.assertEqual(len(plan([raw])),1)
  for change in [{'muscle_parent_id':None},{'name':'My different movement'},{'archived':True}]:self.assertEqual(plan([{**raw,**change}]),[])
  # Imported records must be created through the import path; backfill only changes metadata.
  request={'action':'commit','text':export([{'Exercise Name':'Back Supported Push Down'}]),'request_id':'backfill','decisions':{'Back Supported Push Down':{'action':'create','name':'Back Supported Pushdown'}}}
  handle(self.db,request);before=self.db.state();receipt=apply(self.db);after=self.db.state()
  self.assertEqual(sum('id' in r for r in receipt),1);self.assertEqual(before['sessions'],after['sessions']);self.assertEqual(apply(self.db),[])
  batch=next(r['after'] for r in receipt if 'batch_id' in r)
  reviewed=handle(self.db,{'action':'review','batch_id':batch['id'],'version':batch['version']});self.assertFalse(reviewed['replayed'])
 def test_all_curated_parent_links_have_supplied_guidance(self):
  from database import validate_muscle_parent
  rules=json.loads((Path(__file__).parent.parent/'static/import-catalogue.json').read_text())['strong_matching']
  parents=[r['create']['muscle_parent_id'] for r in rules if r.get('create',{}).get('muscle_parent_id')]
  self.assertEqual(len(parents),27)
  for parent in parents:self.assertEqual(validate_muscle_parent(parent,'variant'),parent)

if __name__=='__main__':unittest.main()
