import copy
import tempfile
import unittest
from pathlib import Path
from database import Database, APIError, validate_tempo
from test_backend import workout, mutation
from test_effort_backend import plan

class TempoTests(unittest.TestCase):
    def test_validation(self):
        for v in (None,'3-1-X-0','0-0-1-0','12-0-X-2'):
            self.assertEqual(validate_tempo(v),v)
        for v in ('','3-1-0','3-1-0-0-0','-1-0-1-0','100-0-1-0',{},3,'3-1-x-0'):
            with self.assertRaises(APIError): validate_tempo(v)
    def test_roundtrip_old_client_clear_and_export(self):
        with tempfile.TemporaryDirectory() as folder:
            db=Database(Path(folder)/'qa.db')
            for kind,record in [('session',workout()),('template',plan())]:
                record['exercises'][0]['sets'][0]['tempo']='3-1-X-0'
                first=db.mutate(mutation(record,kind,op=kind+'-create'))['entity']
                self.assertEqual(first['exercises'][0]['sets'][0]['tempo'],'3-1-X-0')
                self.assertEqual(next(r for r in db.export()[kind+'s'] if r['id']==first['id'])['exercises'][0]['sets'][0]['tempo'],'3-1-X-0')
                legacy=copy.deepcopy(first);legacy['exercises'][0]['sets'][0].pop('tempo')
                kept=db.mutate(mutation(legacy,kind,base=1,op=kind+'-legacy'))['entity']
                self.assertEqual(kept['exercises'][0]['sets'][0]['tempo'],'3-1-X-0')
                kept['exercises'][0]['sets'][0]['tempo']=None
                cleared=db.mutate(mutation(kept,kind,base=2,op=kind+'-clear'))['entity']
                self.assertIsNone(cleared['exercises'][0]['sets'][0]['tempo'])
