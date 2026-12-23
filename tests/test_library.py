import json, tempfile, unittest
from pathlib import Path
from database import Database, validate_entity
from test_backend import exercise, mutation, workout
ROOT=Path(__file__).parent.parent
class LibraryTests(unittest.TestCase):
    def test_catalogue(self):
        rows=json.loads((ROOT/'seed_exercises.json').read_text())
        self.assertEqual(len(rows),348)
        self.assertEqual(len({x['id'] for x in rows}),len(rows))
        self.assertEqual(len({x['name'].casefold() for x in rows}),len(rows))
        for row in rows: validate_entity('exercise',row)
        byid={x['id']:x for x in rows}
        self.assertEqual(byid['ex-dip-assisted']['measurement'],'assisted_bodyweight')
        self.assertEqual(byid['ex-chin-up-weighted']['measurement'],'weighted_bodyweight')
        self.assertEqual(byid['ex-side-plank']['measurement'],'duration')
        curl=byid['ex-seated-bicep-curl-dumbbell']
        self.assertEqual(curl['measurement'],'weight_reps')
        self.assertIn(dict(muscle='biceps',role='direct'),curl['muscle_roles'])
    def test_upgrade_preserves_records_and_is_idempotent(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'db.sqlite3'
            legacy=Path(tmp)/'legacy.json'
            legacy.write_text(json.dumps(json.loads((ROOT/'seed_exercises.json').read_text())[:1]))
            db=Database(path,legacy)
            edited=db.state()['exercises'][0]
            edited.update(name='My movement',archived=True,muscle_roles=[])
            db.mutate(mutation(edited,base=edited['version']))
            db.mutate(mutation(exercise(),op='custom'))
            db.mutate(mutation(workout(),kind='session',op='history'))
            before=db.state()
            after=Database(path).state()
            for key in ('sessions','templates','plans','phases'):self.assertEqual(before[key],after[key])
            byid={x['id']:x for x in after['exercises']}
            for row in before['exercises']:self.assertEqual(byid[row['id']],row)
            self.assertEqual(len(after['exercises']),349)
            again=Database(path).state()
            for key in ('exercises','sessions','templates','plans','phases'):self.assertEqual(after[key],again[key])
if __name__=='__main__':unittest.main()
