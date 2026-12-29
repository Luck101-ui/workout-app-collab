import copy,json,tempfile,unittest
from pathlib import Path
from database import Database
from history_import import handle,parse
from import_matcher import suggest,apply,normalize
from test_history_import import export

class MatcherTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
  self.db=Database(Path(self.tmp.name)/'test.db');self.library=self.db.state()['exercises']
 def match(self,name,**row):return suggest(parse(export([{'Exercise Name':name,**row}])),self.library,[])[0]
 def test_equivalent_names_and_equipment_metadata(self):
  cases={'Lateral Raise (Dumbbell)':'ex-lateral-raise','hammer curl dumbell':'ex-hammer-curl','Bicep Curl (Cable, Single Arm)':'ex-single-arm-bicep-curl-cable','T-bar row (chest supported)':'ex-chest-supported-t-bar-row','Hip Abductor Machine':'ex-hip-abduction-machine','Shoulder press dumbell':'ex-shoulder-press-dumbbell','Lat Pull Down Close Grip':'ex-close-grip-lat-pulldown'}
  for name,target in cases.items():
   with self.subTest(name=name):self.assertEqual(self.match(name)['auto_decision']['target_id'],target)
 def test_meaningful_variants_do_not_collapse(self):
  self.assertNotEqual(self.match('Lateral Raise (Cable)')['suggested_id'],self.match('Lateral Raise (Dumbbell)')['suggested_id'])
  self.assertNotEqual(self.match('Lat Pulldown (Single Arm)')['suggested_id'],self.match('Lat Pulldown (Cable)')['suggested_id'])
  self.assertNotEqual(self.match('Chest Dip (Assisted)')['suggested_id'],self.match('Weighted Dip')['suggested_id'])
  self.assertEqual(self.match('Skullcrusher (Barbell)')['auto_decision']['target_id'],'ex-skull-crusher-barbell')
  self.assertNotEqual(self.match('Skullcrusher (Barbell)')['suggested_id'],'ex-skull-crusher-ez-bar')
  for name in ['Weird Techno Back','Deltoid Fly','Forearm Down Grip Cable','Horizontal Cable Pull','Abdominal','Row (Machine)']:
   self.assertIsNone(self.match(name)['auto_decision'],name)
 def test_old_seed_titles_resolve_only_with_compatible_identity(self):
  root=Path(__file__).resolve().parents[1]
  ref=json.loads((root/'database/seeds/exercise_identity.json').read_text())
  old={r['exercise_id']:r['label'] for r in ref['aliases'] if r['scope']=='historical' and r['source']=='catalogue-1'}
  before=[{**e,'name':old.get(e['id'],e['name'])} for e in self.library]
  catalogue=json.loads((root/'static/import-catalogue.json').read_text())
  ambiguous=set(catalogue['strong_ambiguous_historical'])
  self.assertEqual((len(old),len(ambiguous)),(66,12))
  for library in [self.library,before]:
   cases={title:None if title in ambiguous else ident for ident,title in old.items()}
   cases.update({'Romanian Deadlift (Barbell)':'ex-romanian-deadlift','Leg Extension (Single Leg)':'ex-single-leg-extension'})
   matches=suggest({'names':dict.fromkeys(cases,[])},library,[])
   self.assertEqual({r['name']:r['suggested_id'] for r in matches},cases)
   for r in matches:
    if r['name'] in ambiguous:self.assertIsNone(r['auto_decision'])
  e=next(e for e in self.library if e['id']=='ex-single-leg-extension')
  for updates in [{'name':'My other exercise'},{'category':'Barbell'},{'measurement':'reps'}]:
   self.assertIsNone(suggest({'names':{'Leg Extension (Single Leg)':[]}},[{**e,**updates}],[])[0]['auto_decision'])
 def test_promoted_strong_variants_keep_supplied_or_existing_destinations(self):
  for name,ident in [('Skull Crusher (Barbell)','ex-skull-crusher-barbell'),('Preacher Curl (Barbell)','ex-preacher-curl-barbell'),('Romanian Deadlift (Trap Bar)','ex-romanian-deadlift-trap-bar'),('Romanian Deadlift (Cable)','ex-romanian-deadlift-cable'),('Lunge (Barbell)','ex-lunge-barbell'),('Bulgarian Split Squat (Barbell)','ex-bulgarian-split-squat-barbell'),('Overhead Press (Cable)','ex-overhead-press-cable'),('Single Arm Row (Dumbbell)','ex-single-arm-row-dumbbell'),('Bent Over One Arm Row (Dumbbell)','ex-single-arm-row-dumbbell')]:
   with self.subTest(name=name):
    d=self.match(name)['auto_decision']
    self.assertEqual((d['action'],d['target_id'],d['weight_mode'],d['comparison']),('map',ident,'unknown',False))
  e=next(e for e in self.library if e['id']=='ex-skull-crusher-barbell')
  custom={**e,'id':'strong-ex-existing'}
  parsed={'names':{'Skullcrusher (Barbell)':[]}}
  self.assertEqual(suggest(parsed,[custom],[])[0]['suggested_id'],custom['id'])
  for library in [[e,custom],[{**e,'archived':True}],[{**custom,'category':'Dumbbell'}],[{**custom,'measurement':'reps'}]]:
   self.assertIsNone(suggest(parsed,library,[])[0]['auto_decision'])
  prior={'status':'imported','decisions':{'Romanian Deadlift':{'action':'map','target_id':'ex-romanian-deadlift-dumbbell'}}}
  saved=suggest({'names':{'Romanian Deadlift':[]}},self.library,[prior])[0]
  self.assertEqual((saved['match_method'],saved['suggested_id']),('personal','ex-romanian-deadlift-dumbbell'))
 def test_load_uncertainty_does_not_block_known_movement_identity(self):
  for name in ['Pull Up','Chin Up','Push Up','Bench Dip','Pistol Squat']:
   m=self.match(name);self.assertTrue(m['measurement_warning']);self.assertTrue(m['load_review']);self.assertIsNotNone(m['auto_decision']);self.assertFalse(m['auto_decision']['comparison']);self.assertEqual(m['auto_decision']['weight_mode'],'unknown')
  self.assertIsNotNone(self.match('Pull Up',Weight='0')['auto_decision'])
 def test_ambiguous_duplicate_library_names_are_not_guessed(self):
  e=copy.deepcopy(next(e for e in self.library if e['id']=='ex-lateral-raise'));e['id']='duplicate';self.library.append(e)
  self.assertIsNone(self.match('Lateral Raise (Dumbbell)')['auto_decision'])
 def test_explicit_choices_and_defer_are_preserved(self):
  s=self.match('Lateral Raise (Dumbbell)')
  for d in [{'action':'skip'},{'action':'map','target_id':'custom'},{'action':'create','name':'My variant'},{'action':'defer','keep_unresolved':True}]:
   decisions={s['name']:d};after,applied=apply(decisions,[s]);self.assertEqual(after,decisions);self.assertEqual(applied,[])
 def test_saved_rules_are_scoped_and_conflicts_stay_unresolved(self):
  p=parse(export());b={'status':'imported','source':'strong','decisions':{'Odd Row':{'action':'map','target_id':'ex-seated-cable-row','match_origin':'manual'}}}
  self.assertEqual(suggest(p,self.library,[b])[0]['suggested_id'],'ex-seated-cable-row')
  b['source']='different';self.assertIsNone(suggest(p,self.library,[b])[0]['auto_decision']);b['source']='strong'
  other=copy.deepcopy(b);other['decisions']['Odd Row']['target_id']='ex-seated-row-machine'
  self.assertIsNone(suggest(p,self.library,[b,other])[0]['auto_decision'])
 def test_preview_is_read_only_and_commit_groups_without_losing_sets(self):
  text=export([{'Exercise Name':'Rear delt fly (Single Arm)'},{'Exercise Name':'Single Arm Rear Delt (Fly?)','Set Order':'2'},{'Exercise Name':'Shoulder Press (Plate Loaded)','Set Order':'3'},{'Exercise Name':'Shoulder Press (Machine)','Set Order':'4'}])
  payload={'text':text,'request_id':'auto','auto_match':True};before=self.db.state()
  p=handle(self.db,{**payload,'action':'preview'});self.assertEqual(self.db.state(),before);self.assertEqual(p['matching']['automatic'],4);self.assertEqual(len(p['matching']['groups']),2)
  b=handle(self.db,{**payload,'action':'commit'})['batch'];state=self.db.state();s=state['sessions'][0]
  self.assertEqual(sum(len(e['sets']) for e in s['exercises']),4);self.assertEqual(s['exercises'][0]['exercise_id'],s['exercises'][1]['exercise_id']);self.assertEqual(s['exercises'][2]['exercise_id'],s['exercises'][3]['exercise_id'])
  self.assertTrue(all(not e['import_source']['comparison'] and e['muscle_attribution'] is None and e['setup'] is None for e in s['exercises']))
  self.assertEqual(handle(self.db,{**payload,'action':'commit'})['replayed'],True)
  detail=handle(self.db,{'action':'detail','batch_id':b['id']})['batch'];self.assertEqual(detail['source_text'],text)
  # Reopen/recheck must retain custom identity IDs and provenance, and preserve row IDs.
  p2=handle(self.db,{'action':'preview','batch_id':b['id'],'auto_match':True});self.assertEqual(p2['matching']['applied'],0)
  handle(self.db,{'action':'review','batch_id':b['id'],'version':b['version'],'auto_match':True});self.assertEqual([e['exercise_id'] for e in self.db.state()['sessions'][0]['exercises']],[e['exercise_id'] for e in s['exercises']])
 def test_deferring_one_shared_custom_name_does_not_archive_the_other(self):
  text=export([{'Exercise Name':'Rear delt fly (Single Arm)'},{'Exercise Name':'Single Arm Rear Delt (Fly?)','Set Order':'2'}])
  b=handle(self.db,{'text':text,'action':'commit','auto_match':True})['batch']
  detail=handle(self.db,{'action':'detail','batch_id':b['id']})['batch'];decisions=detail['decisions'];decisions['Rear delt fly (Single Arm)']['action']='defer';decisions['Rear delt fly (Single Arm)']['keep_unresolved']=True
  handle(self.db,{'action':'review','batch_id':b['id'],'version':b['version'],'decisions':decisions,'auto_match':True})
  state=self.db.state();a,z=state['sessions'][0]['exercises'];self.assertNotEqual(a['exercise_id'],z['exercise_id']);self.assertEqual(a['import_source']['status'],'defer');self.assertEqual(z['import_source']['status'],'create');self.assertFalse(next(e for e in state['exercises'] if e['id']==z['exercise_id'])['archived'])
 def test_shared_custom_definition_conflicts_and_invalid_decisions_rejected(self):
  from database import APIError
  text=export([{'Exercise Name':'Rear delt fly (Single Arm)'},{'Exercise Name':'Single Arm Rear Delt (Fly?)','Set Order':'2'}])
  p=handle(self.db,{'text':text,'action':'preview','auto_match':True});p['decisions']['Rear delt fly (Single Arm)']['name']='Changed variation'
  with self.assertRaises(APIError):handle(self.db,{'text':text,'action':'preview','decisions':p['decisions']})
  with self.assertRaises(APIError):handle(self.db,{'text':text,'action':'preview','auto_match':True,'decisions':{'Rear delt fly (Single Arm)':'invalid'}})
 def test_default_api_remains_explicit_and_disabled_flag_preserves_draft(self):
  text=export([{'Exercise Name':'Lateral Raise (Dumbbell)'}])
  for flag in [{},{'auto_match':False}]:
   p=handle(self.db,{'text':text,'action':'preview',**flag});self.assertEqual(p['counts']['unresolved_exercises'],1)
 def test_source_rules_keep_brand_details_and_provenance(self):
  m=self.match('Chest Press - Techno Gym')['auto_decision'];self.assertEqual(m['target_id'],'ex-chest-press-machine');self.assertIn('Techno Gym',m['variant_note']);self.assertFalse(m['comparison']);self.assertEqual(m['matcher_version'],'strong-matcher-4')

 def test_emphasis_and_brand_modifiers_match_without_assuming_execution(self):
  for name in ['Chest Dip','Triceps Dips','Dip (Chest Emphasis)','Dip Triceps Focus']:
   with self.subTest(name=name):
    m=self.match(name);self.assertEqual(m['auto_decision']['target_id'],'ex-dip');self.assertIn('Source label: '+name,m['auto_decision']['variant_note']);self.assertTrue(m['load_review']);self.assertFalse(m['auto_decision']['comparison'])
  for name,ident in [('Lat pull down (Cable Iso)','ex-lat-pulldown'),('Cable ISO Lat Pulldown','ex-lat-pulldown'),('Lat Pull Down (Hammer Strength-Iso)','ex-lat-pulldown-machine'),('Hammer Strength ISO Lat Pulldown','ex-lat-pulldown-machine')]:
   m=self.match(name)['auto_decision'];self.assertEqual(m['target_id'],ident);self.assertIn('ISO',m['variant_note']);self.assertFalse(m['comparison']);self.assertNotIn('laterality',m)
 def test_meaningful_unknown_qualifiers_are_not_stripped_by_the_alias_pass(self):
  for name in ['Chest Dip (Machine)','Chest Dip (Ring)','Chest Dip Assisted Weighted','Lat Pulldown (Cable ISO Single Arm)','Lat Pulldown (Cable ISO Reverse Grip)','Cable ISO Row','Running backwards']:
   self.assertIsNone(self.match(name)['auto_decision'],name)
  self.assertEqual(self.match('Chest Dip (Weighted)')['auto_decision']['target_id'],'ex-dip-weighted')
  self.assertEqual(self.match('Triceps Dip (Assisted)')['auto_decision']['target_id'],'ex-dip-assisted')
 def test_clearly_named_missing_variants_are_separate_and_stable(self):
  for name in ['Overhead Skull Crusher','lat pull down close grip b-side','Triceps Extension (Cable)','Overhead tricep push single arm','Lateral Raise (Rear Felt Biased)']:
   m=self.match(name)['auto_decision'];self.assertEqual(m['action'],'create');self.assertFalse(m['comparison']);self.assertIn(m['body_part'],['Arms','Back','Core','Full Body','Legs','Shoulders']);self.assertTrue(m['muscle_parent_id']);self.assertIn(name,m['variant_note'])
  self.assertEqual(self.match('Triceps Extension (Cable)')['auto_decision']['identity_key'],self.match('Cable Tricep Extension')['auto_decision']['identity_key'])
 def test_timed_measurement_conflicts_still_block_auto_mapping(self):
  for name,changes in [('Running',{'Reps':'8','Seconds':'20'}),('Pull Up',{'Weight':'80','Reps':'0','Seconds':'40'}),('Bench Press (Barbell)',{'Reps':'0','Seconds':'30'})]:
   m=self.match(name,**changes);self.assertIsNone(m['auto_decision']);self.assertTrue(m['measurement_warning']);self.assertFalse(m['load_review'])
 def test_recorded_values_stay_raw_until_explicitly_reviewed(self):
  from database import APIError
  text=export([{'Exercise Name':'Chest Dip','Weight':'82'},{'Exercise Name':'Box Jump Hieght','Weight':'36','Set Order':'2'}]);payload={'text':text,'request_id':'values','auto_match':True,'options':{'weight_unit':'kg','timezone':'+08:00'}}
  p=handle(self.db,{**payload,'action':'preview'});self.assertEqual(p['counts']['unresolved_exercises'],0);self.assertEqual(p['counts']['load_review_exercises'],2);self.assertEqual(p['counts']['unknown_unit_sets'],2)
  b=handle(self.db,{**payload,'action':'commit'})['batch'];original=self.db.state()['sessions'][0]
  for e in original['exercises']:
   self.assertIsNone(e['sets'][0]['weight']);self.assertTrue(e['sets'][0]['import_source']['uncertain']);self.assertTrue(e['import_source']['definition']['load_review']);self.assertFalse(e['import_source']['comparison']);self.assertEqual(e['setup'],e['sets'][0]['setup']);self.assertIsNone(e['muscle_attribution'])
  self.assertEqual([e['sets'][0]['import_source']['weight_raw'] for e in original['exercises']],['82','36'])
  decisions=p['decisions'];decisions['Chest Dip']['comparison']=True;decisions['Chest Dip']['load_review']=False
  with self.assertRaises(APIError):handle(self.db,{'action':'review','batch_id':b['id'],'version':b['version'],'decisions':decisions})
  decisions['Chest Dip']['weight_mode']='bodyweight_only';result=handle(self.db,{'action':'review','batch_id':b['id'],'version':b['version'],'decisions':decisions})['batch'];self.assertEqual(result['counts']['load_review_exercises'],1)
  e=self.db.state()['sessions'][0]['exercises'][0];self.assertEqual(e['sets'][0]['weight'],0);self.assertEqual(e['sets'][0]['import_source']['weight_raw'],'82');self.assertFalse(e['sets'][0]['import_source']['uncertain']);self.assertEqual(e['sets'][0]['id'],original['exercises'][0]['sets'][0]['id'])
  detail=handle(self.db,{'action':'detail','batch_id':b['id']})['batch'];self.assertEqual(detail['source_text'],text)

if __name__=='__main__':unittest.main()
