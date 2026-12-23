import sqlite3
import tempfile
import unittest
from pathlib import Path
from database import Database, APIError

class BodyweightTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / 'qa.db'
        self.db = Database(self.path, seed_path=False)
    def tearDown(self):
        self.tmp.cleanup()
    def request(self, **changes):
        entity = dict(id='bodyweight-2026-12-01', name='Bodyweight', date='2026-12-01', weight_kg=82.5, notes='', archived=False)
        entity.update(changes)
        return dict(op_id='weight-create', kind='bodyweight', base_version=0, entity=entity)
    def test_create_retry_conflict_edit_archive_export(self):
        request = self.request(); saved = self.db.mutate(request)['entity']
        self.assertTrue(self.db.mutate(request)['replayed'])
        self.assertEqual(self.db.export()['bodyweights'], [saved])
        with self.assertRaises(APIError) as cm:
            self.db.mutate({**request, 'op_id':'conflict'})
        self.assertEqual(cm.exception.status,409)
        edited=self.db.mutate(dict(op_id='weight-edit',kind='bodyweight',base_version=1,entity={**saved,'weight_kg':82}))['entity']
        removed=self.db.mutate(dict(op_id='weight-remove',kind='bodyweight',base_version=2,entity={**edited,'archived':True}))['entity']
        self.assertTrue(Database(self.path,seed_path=False).state()['bodyweights'][0]['archived'])
        self.assertEqual(removed['version'],3)
        self.assertEqual(self.db.state()['sessions'],[])
    def test_validation(self):
        for patch in [dict(weight_kg=0),dict(weight_kg=-1),dict(weight_kg=1001),dict(weight_kg=float('nan')),dict(weight_kg=True),dict(date='2026-02-30'),dict(id='wrong'),dict(archived='yes')]:
            with self.subTest(patch=patch),self.assertRaises(APIError):self.db.mutate(self.request(**patch))
        self.assertEqual(self.db.state()['bodyweights'],[])
    def test_additive_upgrade_preserves_every_existing_record_and_mutation(self):
        self.db.mutate(dict(op_id='gym-save',kind='gym',base_version=0,entity=dict(id='gym',name='Existing gym',notes='',archived=False)))
        before=self.db.state()
        with sqlite3.connect(self.path) as con:
            con.execute('DROP TABLE bodyweights');con.execute('DELETE FROM schema_migrations WHERE version=8')
            operations=con.execute('SELECT * FROM mutation_log').fetchall()
        upgraded=Database(self.path,seed_path=False)
        self.assertEqual(upgraded.health()['schema_version'],8)
        self.assertEqual(upgraded.state(),before)
        with sqlite3.connect(self.path) as con:self.assertEqual(con.execute('SELECT * FROM mutation_log').fetchall(),operations)
    def test_failed_migration_rolls_back(self):
        with sqlite3.connect(self.path) as con:
            con.execute('DROP TABLE bodyweights');con.execute('DELETE FROM schema_migrations WHERE version=8')
        from unittest.mock import patch
        original=Database._migrate_bodyweights
        def fail(db,con):original(db,con);raise RuntimeError('interrupt')
        with patch.object(Database,'_migrate_bodyweights',fail),self.assertRaises(RuntimeError):Database(self.path,seed_path=False)
        with sqlite3.connect(self.path) as con:
            self.assertIsNone(con.execute("SELECT name FROM sqlite_master WHERE name='bodyweights'").fetchone())
            self.assertIsNone(con.execute('SELECT version FROM schema_migrations WHERE version=8').fetchone())

if __name__=='__main__':unittest.main()
