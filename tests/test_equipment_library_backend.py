import copy,json,sqlite3,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4
from database import Database,APIError
from test_backend import mutation,workout
class LibraryTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.path=Path(self.tmp.name)/'test.db';self.db=Database(self.path,seed_path=False)
 def save(self,kind,e):return self.db.mutate(mutation(e,kind,base=e.get('version',0),op=str(uuid4())))['entity']
 def test_gym_equipment_roundtrip_and_legacy_omission(self):
  g=self.save('gym',{'id':'gym','name':'Revo Innaloo'});e=self.save('equipment',{'id':'bench','name':'Revo Innaloo • Bench','gym_id':g['id'],'label':'Bench','adjustments':[{'id':'seat','label':'Seat','unit':'position'}]});legacy=copy.deepcopy(e);legacy.pop('gym_id');legacy.pop('label');kept=self.save('equipment',legacy);self.assertEqual(kept['gym_id'],'gym');self.assertEqual(kept['label'],'Bench');self.assertEqual(Database(self.path,seed_path=False).state()['gyms'][0],g)
 def test_duplicate_gym_equipment_and_bad_reference(self):
  self.save('gym',{'id':'gym','name':'Revo Innaloo'})
  with self.assertRaises(APIError):self.save('gym',{'id':'other','name':' revo  innaloo '})
  self.save('equipment',{'id':'bench','name':'Revo Innaloo • Bench','gym_id':'gym','label':'Bench','adjustments':[]})
  with self.assertRaises(APIError):self.save('equipment',{'id':'dup','name':'Other display name','gym_id':'gym','label':' bench ','adjustments':[]})
  with self.assertRaises(APIError):self.save('equipment',{'id':'bad','name':'Bad','gym_id':'missing','label':'Bad','adjustments':[]})
 def test_migration_preserves_history_ids_and_fields(self):
  path=Path(self.tmp.name)/'old.db'
  with patch.object(Database,'_migrate_gyms',lambda *_:None):
   db=Database(path,seed_path=False);db.mutate(mutation(workout(),'session'));db.mutate(mutation({'id':'bench','name':'Revo Innaloo • Bench','adjustments':[{'id':'seat','label':'Seat','unit':'position'}]},'equipment',op='bench'))
  with sqlite3.connect(path) as c:
   raw=json.loads(c.execute('SELECT snapshot FROM equipment').fetchone()[0]);raw.pop('gym_id',None);raw.pop('label',None);c.execute('UPDATE equipment SET snapshot=?',(json.dumps(raw),));history=c.execute('SELECT snapshot FROM sessions').fetchall()
  db=Database(path,seed_path=False);e=db.state()['equipment'][0];self.assertEqual(e['id'],raw['id']);self.assertEqual(e['adjustments'],raw['adjustments']);self.assertEqual(e['version'],raw['version']);self.assertEqual(e['label'],'Bench');self.assertEqual(db.state()['gyms'][0]['name'],'Revo Innaloo');self.assertEqual(Database(path,seed_path=False).state(),db.state())
  with sqlite3.connect(path) as c:self.assertEqual(history,c.execute('SELECT snapshot FROM sessions').fetchall())
 def test_migration_failure_rolls_back(self):
  path=Path(self.tmp.name)/'rollback.db'
  with patch.object(Database,'_migrate_gyms',lambda *_:None):Database(path,seed_path=False)
  original=Database._migrate_gyms
  def fail(db,c):original(db,c);raise RuntimeError('injected')
  with patch.object(Database,'_migrate_gyms',fail),self.assertRaises(RuntimeError):Database(path,seed_path=False)
  with sqlite3.connect(path) as c:self.assertIsNone(c.execute("SELECT name FROM sqlite_master WHERE name='gyms'").fetchone());self.assertIsNone(c.execute('SELECT 1 FROM schema_migrations WHERE version=6').fetchone())
