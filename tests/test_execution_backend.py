import copy
import tempfile
import unittest
from pathlib import Path
from database import Database, APIError, validate_execution
from test_backend import workout, mutation
from test_effort_backend import plan

FOCUS={'range':'lengthened_partial','pulses':True,'control':'strict','note':'Triceps; lower half'}
class ExecutionTests(unittest.TestCase):
    def test_validation(self):
        self.assertIsNone(validate_execution(None))
        self.assertIsNone(validate_execution({}))
        for rom in ('full','lengthened_partial','shortened_partial','mid_range_partial','partial','mixed'):
            self.assertEqual(validate_execution({'range':rom})['range'],rom)
        for control in ("strict", "max_force", "explosive"):
            self.assertEqual(validate_execution({"control": control})["control"], control)
        self.assertEqual(validate_execution(FOCUS), FOCUS)
        self.assertEqual(validate_execution({'range':'mixed','pulses':True})['pulses'],True)
        for value in ([],1,'slow',True,{'tempo':'slow'},{'range':'stretch'},{'range':[]},{'pulses':1},{'pulses':None},{'note':None},{'note':'\0'},{'note':'x'*241},{'control':'slow'},{'control':True},{'pulses':True},{'range':'full','pulses':True}):
            with self.subTest(value=value), self.assertRaises(APIError): validate_execution(value)
    def test_primary_focus_roundtrip_with_older_client_update(self):
        with tempfile.TemporaryDirectory() as folder:
            db = Database(Path(folder) / "qa.db")
            for kind, record, control in (("session", workout(), "max_force"), ("template", plan(), "explosive")):
                cue = {**FOCUS, "control": control}
                record["exercises"][0]["sets"][0]["execution_focus"] = cue
                saved = db.mutate(mutation(record, kind, op=kind + "-cue"))["entity"]
                older = copy.deepcopy(saved)
                del older["exercises"][0]["sets"][0]["execution_focus"]
                db.mutate(mutation(older, kind, base=1, op=kind + "-older"))
                exported = next(item for item in db.export()[kind + "s"] if item["id"] == saved["id"])
                self.assertEqual(exported["exercises"][0]["sets"][0]["execution_focus"], cue)

    def test_roundtrip_replay_legacy_identity_clear_and_export(self):
        with tempfile.TemporaryDirectory() as folder:
            db=Database(Path(folder)/'qa.db')
            for kind,record in [('session',workout()),('template',plan())]:
                record['exercises'][0]['sets'][0].update(execution_focus=copy.deepcopy(FOCUS),tempo='3-1-X-0')
                request=mutation(record,kind,op=kind+'-create')
                first=db.mutate(request)['entity']
                self.assertEqual(db.mutate(request)['entity'], first)
                self.assertEqual(next(r for r in db.export()[kind+'s'] if r['id']==first['id'])['exercises'][0]['sets'][0]['execution_focus'],FOCUS)
                legacy=copy.deepcopy(first);legacy['exercises'][0]['sets'][0].pop('execution_focus')
                kept=db.mutate(mutation(legacy,kind,base=1,op=kind+'-legacy'))['entity']
                self.assertEqual(kept['exercises'][0]['sets'][0]['execution_focus'],FOCUS)
                kept['exercises'][0]['sets'][0]['execution_focus']=None
                cleared=db.mutate(mutation(kept,kind,base=2,op=kind+'-clear'))['entity']
                self.assertIsNone(cleared['exercises'][0]['sets'][0]['execution_focus'])
                self.assertEqual(cleared['exercises'][0]['sets'][0]['tempo'],'3-1-X-0')
                cleared['exercises'][0]['sets'][0]['execution_focus']=copy.deepcopy(FOCUS)
                again=db.mutate(mutation(cleared,kind,base=3,op=kind+'-again'))['entity']
                again['exercises'][0]['sets'][0].pop('execution_focus');again['exercises'][0]['sets'][0]['id']='replacement-set'
                replaced=db.mutate(mutation(again,kind,base=4,op=kind+'-replace'))['entity']
                self.assertIsNone(replaced['exercises'][0]['sets'][0]['execution_focus'])
