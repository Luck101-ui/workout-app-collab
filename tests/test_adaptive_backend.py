import copy, tempfile, unittest
from pathlib import Path
from database import Database, APIError
from test_backend import workout, mutation

class AdaptiveTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.db=Database(Path(self.tmp.name)/'test.db',seed_path=False);self.n=0
  self.ex=workout()['exercises'];
  for ex in self.ex:
   for s in ex['sets']:s.update(completed=False,completed_at=None,effort=None)
  self.source=self.save('template',dict(id='a',name='Source',exercises=self.ex))
  self.recipe=dict(id='flex',name='Flex',exercises=[],adaptive=dict(algorithm='rotation-v1',source_template_ids=['a'],weekdays=[0,2,4],targets='template'))
 def save(self,k,e):
  self.n+=1;return self.db.mutate(mutation(e,k,base=e.get('version',0),op=str(self.n)))['entity']
 def test_recipe_roundtrip_export_and_legacy_preservation(self):
  r=self.save('template',self.recipe);old=copy.deepcopy(r);del old['adaptive'];old['name']='Renamed';r=self.save('template',old);self.assertEqual(r['adaptive'],self.recipe['adaptive']);self.assertEqual(self.db.export()['templates'][1]['adaptive'],r['adaptive']);self.assertEqual(Database(self.db.path,seed_path=False).state(),self.db.state())
 def test_invalid_sources_and_days(self):
  for changes in [dict(weekdays=[]),dict(weekdays=[True]),dict(source_template_ids=['a','a']),dict(source_template_ids=['missing']),dict(algorithm='other'),dict(targets='random')]:
   r=copy.deepcopy(self.recipe);r['adaptive'].update(changes)
   with self.subTest(changes=changes),self.assertRaises(APIError):self.save('template',r)
  self.save('template',self.recipe);r=copy.deepcopy(self.recipe);r['id']='nested';r['adaptive']['source_template_ids']=['flex']
  with self.assertRaises(APIError):self.save('template',r)
 def test_snapshot_immutable_and_legacy_session_edits(self):
  self.save('template',self.recipe);s=workout();s['adaptive_snapshot']=dict(algorithm='rotation-v1',template_id='flex',template_name='Flex',source_template_id='a',source_name='Source',generated_at=s['started_at'],planned_date='2026-11-22',config=self.recipe['adaptive'],reasons=['First session'],history_session_ids=[],exercises=self.ex)
  saved=self.save('session',s);raw=copy.deepcopy(s);raw['version']=saved['version'];raw['notes']='Immediate edit';saved=self.save('session',raw);changed=copy.deepcopy(saved);changed['adaptive_snapshot']['exercises'][0]['sets'][0]['weight']=999
  with self.assertRaises(APIError):self.save('session',changed)
  old=copy.deepcopy(saved);del old['adaptive_snapshot'];old['notes']='Edited';updated=self.save('session',old);self.assertEqual(updated['adaptive_snapshot'],saved['adaptive_snapshot']);self.assertEqual(updated['notes'],'Edited')
 def test_archive_source_keeps_recipe_but_cannot_create_new_reference(self):
  self.save('template',self.recipe);self.save('template',{**self.source,'archived':True});r=copy.deepcopy(self.recipe);r['id']='new'
  with self.assertRaises(APIError):self.save('template',r)
  saved=next(t for t in self.db.state()['templates'] if t['id']=='flex');self.save('template',{**saved,'archived':True})
if __name__=='__main__':unittest.main()
