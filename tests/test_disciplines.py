import copy,json,tempfile,unittest
from pathlib import Path
from uuid import uuid4
from database import Database,APIError,validate_entity
from disciplines import CATALOGUE,validate_fields
from history_import import handle,parse
from import_matcher import suggest
from test_history_import import export

class DisciplineTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.db=Database(Path(self.tmp.name)/'qa.db')
 def save(self,e):
  return self.db.mutate({'op_id':str(uuid4()),'kind':'exercise','base_version':e.get('version',0),'entity':e,'mapping_format':2,'setup_format':1})['entity']
 def test_multiple_memberships_and_roles_round_trip_without_changing_identity(self):
  original=next(e for e in self.db.state()['exercises'] if e['id']=='ex-bench-press-barbell')
  e=self.save({**original,'disciplines':['bodybuilding','powerlifting'],'discipline_roles':{'powerlifting':'competition'}})
  self.assertEqual(e['id'],original['id']);self.assertEqual(e['name'],original['name']);self.assertEqual(set(e['disciplines']),{'bodybuilding','powerlifting'})
  self.assertEqual(next(x for x in Database(self.db.path).state()['exercises'] if x['id']==e['id']),e)
 def test_old_clients_preserve_pair_but_explicit_changes_clear_removed_roles(self):
  e=self.save({'id':'hybrid','name':'Hybrid','disciplines':['powerlifting'],'discipline_roles':{'powerlifting':'assistance'}})
  old=copy.deepcopy(e);old.pop('disciplines');old.pop('discipline_roles');old['notes']='Old client';e=self.save(old)
  self.assertEqual(e['discipline_roles'],{'powerlifting':'assistance'})
  updated={**e,'disciplines':['calisthenics']};updated.pop('discipline_roles');e=self.save(updated);self.assertEqual(e['discipline_roles'],{})
  e=self.save({**e,'disciplines':[],'discipline_roles':{}});self.assertEqual(e['disciplines'],[])
  e=self.save({**e,'disciplines':None,'discipline_roles':None});self.assertIsNone(e['disciplines'])
 def test_invalid_unknown_duplicate_or_cross_discipline_roles_rejected(self):
  cases=[{'disciplines':'powerlifting'},{'disciplines':['invented']},{'disciplines':['cardio','cardio']},{'disciplines':[{}]},{'disciplines':['cardio'],'discipline_roles':{'cardio':'competition'}},{'disciplines':[],'discipline_roles':{'powerlifting':'competition'}},{'disciplines':None,'discipline_roles':{'powerlifting':'assistance'}},{'discipline_roles':{}},{'disciplines':['powerlifting'],'discipline_roles':{'powerlifting':'winner'}}]
  for fields in cases:
   with self.subTest(fields=fields),self.assertRaises(APIError):validate_entity('exercise',{'id':'invalid','name':'Invalid',**fields})
 def test_catalogue_upgrade_adds_six_lifts_once_and_preserves_existing_state(self):
  rows=json.loads((Path(__file__).parent.parent/'seed_exercises.json').read_text());new={'ex-snatch','ex-clean-and-jerk','ex-clean','ex-jerk','ex-power-clean','ex-power-snatch'}
  old=Path(self.tmp.name)/'old.json';old.write_text(json.dumps([e for e in rows if e['id'] not in new]));db=Database(Path(self.tmp.name)/'old.db',old);before=db.state()
  after=Database(db.path).state();self.assertEqual(len(after['exercises'])-len(before['exercises']),6)
  index={e['id']:e for e in after['exercises']}
  for e in before['exercises']:self.assertEqual(index[e['id']],e)
  self.assertEqual(after,Database(db.path).state())
  for ident in new:self.assertIsNone(index[ident].get('muscle_attribution'))
 def test_new_lifts_match_import_names_and_selection_does_not_rewrite_history(self):
  for name in ['Snatch','Clean and Jerk','Clean & Jerk','Power Clean (Barbell)']:
   text=export([{'Exercise Name':name}]);matched=suggest(parse(text),self.db.state()['exercises'],[])[0]
   self.assertIsNotNone(matched['auto_decision']);self.assertEqual(matched['auto_decision']['action'],'map')
  result=handle(self.db,{'action':'commit','text':export([{'Exercise Name':'Bench Press (Barbell)'}]),'request_id':'history','auto_match':True});before=self.db.state()['sessions']
  e=next(e for e in self.db.state()['exercises'] if e['id']=='ex-bench-press-barbell');self.save({**e,'disciplines':['calisthenics'],'discipline_roles':{}})
  self.assertEqual(before,self.db.state()['sessions'])

if __name__=='__main__':unittest.main()
