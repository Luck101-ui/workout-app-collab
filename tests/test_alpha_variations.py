import unittest,tempfile,copy
from pathlib import Path
from database import Database,validate_setup,APIError
from history_import import handle
from test_history_import import export

class VariationTests(unittest.TestCase):
 def test_import_variations_share_movement_but_not_context_and_preserve_data(self):
  with tempfile.TemporaryDirectory() as d:
   db=Database(Path(d)/'test.sqlite3');text=export([{'Exercise Name':'Chest Dip','Weight':'82'},{'Exercise Name':'Triceps Dip','Weight':'82','Set Order':'2'},{'Exercise Name':'Lat pull down (Cable Iso)','Set Order':'3'}])
   p=handle(db,{'action':'preview','text':text,'auto_match':True});self.assertEqual(p['decisions']['Chest Dip']['variation'],'Chest emphasis');self.assertEqual(p['decisions']['Triceps Dip']['variation'],'Triceps emphasis');self.assertEqual(db.state()['sessions'],[])
   b=handle(db,{'action':'commit','text':text,'auto_match':True})['batch'];s=db.state()['sessions'][0];a,z,iso=s['exercises'];self.assertEqual(a['exercise_id'],z['exercise_id']);self.assertNotEqual(a['setup']['execution'],z['setup']['execution']);self.assertTrue(a['setup']['context_only']);self.assertFalse(a['setup']['confirmed']);self.assertEqual(a['sets'][0]['setup'],a['setup']);self.assertEqual(a['sets'][0]['import_source']['weight_raw'],'82');self.assertIsNone(a['muscle_attribution']);self.assertFalse(a['import_source']['comparison']);self.assertEqual(iso['import_source']['definition']['laterality'],'unspecified')
   decisions=copy.deepcopy(p['decisions']);decisions['Chest Dip']['variation']='';handle(db,{'action':'review','batch_id':b['id'],'version':b['version'],'decisions':decisions});self.assertIsNone(db.state()['sessions'][0]['exercises'][0]['setup']);self.assertEqual(handle(db,{'action':'detail','batch_id':b['id']})['batch']['source_text'],text)
 def test_technique_context_has_no_equipment_adjustments_and_roundtrips_old_clients(self):
  s={'equipment_id':'execution-only','equipment_name':'Technique only','adjustments':[],'execution':{'style':'custom','label':'Chest emphasis'},'mapping_policy':'default'}
  self.assertTrue(validate_setup(s)['context_only']);s['adjustments']=[{'id':'seat','label':'Seat','unit':'position','value':2}]
  with self.assertRaises(APIError):validate_setup(s)

if __name__=='__main__':unittest.main()
