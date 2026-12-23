"""Library deletion preserves execution history and survives replay/older clients."""
import copy
import tempfile
import unittest
from pathlib import Path
from uuid import uuid4
from database import Database, APIError
from test_backend import mutation, workout

class LibraryLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.db=Database(Path(self.tmp.name)/'qa.sqlite3',seed_path=False)
    def save(self,kind,entity):
        return self.db.mutate(mutation(entity,kind,base=entity.get('version',0),op=str(uuid4())))['entity']
    def seed(self):
        t=self.save('template',dict(id='t',name='Private template',notes='Private prescription',exercises=[]))
        w=self.save('weekly_plan',dict(id='w',name='Weekly plan',slots=[dict(id='slot',weekday=0,template_id='t')]))
        h=workout(); h['template_id']='t'; self.save('session',h)
        return t,w
    def test_template_delete_is_hidden_scrubbed_and_history_is_kept(self):
        t,w=self.seed();before=copy.deepcopy(self.db.state()['sessions'])
        t['deleted']=True;req=mutation(t,'template',base=t['version'],op='delete')
        deleted=self.db.mutate(req)['entity']
        self.assertTrue(deleted['deleted']);self.assertTrue(deleted['archived'])
        self.assertEqual(deleted['name'],'Deleted template');self.assertEqual(deleted['notes'],'');self.assertEqual(deleted['exercises'],[])
        self.assertEqual(self.db.mutate(req)['entity'],deleted)
        self.assertEqual(self.db.state()['sessions'],before);self.assertEqual(self.db.state()['weekly_plans'],[w])
        with self.assertRaises(APIError):self.save('template',t)
        old=copy.deepcopy(deleted);old.pop('deleted');old.update(name='Legacy restore',archived=False)
        saved=self.save('template',old);self.assertTrue(saved['deleted']);self.assertTrue(saved['archived'])
        # Existing dangling assignments can be removed or replaced; new ones cannot be added.
        w['name']='Renamed week';w=self.save('weekly_plan',w)
        w['slots'].append(dict(id='new',weekday=1,template_id='t'))
        with self.assertRaises(APIError):self.save('weekly_plan',w)
        w['slots']=[];self.save('weekly_plan',w)
    def test_week_delete_keeps_templates_and_can_recreate_explicitly(self):
        t,w=self.seed();history=self.db.state()['sessions']
        w['deleted']=True;deleted=self.save('weekly_plan',w)
        self.assertEqual(deleted['slots'],[]);self.assertTrue(deleted['deleted'])
        self.assertEqual(self.db.state()['templates'],[t]);self.assertEqual(self.db.state()['sessions'],history)
        deleted.update(deleted=False,archived=False,name='New saved week')
        self.assertFalse(self.save('weekly_plan',deleted)['deleted'])
    def test_marker_is_strict_and_scoped(self):
        for kind,entity in [('template',dict(id='t',name='T',deleted='yes')),('session',{**workout(), 'deleted':True})]:
            with self.assertRaises(APIError):self.save(kind,entity)

if __name__=='__main__':unittest.main()
