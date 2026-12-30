"""Content pipeline checks, using disposable fixtures rather than workout data."""
import json, re, runpy, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path
APP=Path(__file__).resolve().parents[1]
AUDIT=runpy.run_path(str(APP/'manual/audit.py'))
class ManualPipeline(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='manual-pipeline-');self.root=Path(self.tmp.name)
        (self.root/'manual/entries').mkdir(parents=True);(self.root/'static').mkdir()
        for name in ['build_manual.py','manual/audit.py','manual/navigation.py','manual/VERSION','manual/coverage-bindings.json']:
            shutil.copyfile(APP/name,self.root/name)
        (self.root/'manual/coverage-bindings.json').write_text('{}\n')
        (self.root/'manual/navigation.json').write_text('{}')
        guide={'topics':[{'entry':'action.example','title':'A guide topic','terms':['search alias'],
                          'examples':{'how':['How can I use the example?']}}]}
        (self.root/'manual/axo-catalogue.json').write_text(json.dumps(guide))
        for name in ['manual.html','manual-reader.js','manual.css','appearance.js','typewriter-fonts.css',
                     'iAWriterQuattroS-Regular.woff2','iAWriterQuattroS-Bold.woff2','iAWriterMonoS-Regular.woff2']:
            shutil.copyfile(APP/'static'/name,self.root/'static'/name)
        self.entry=self.root/'manual/entries/action.example.md'
        self.entry.write_text('---\nid: "action.example"\ntitle: "Example"\ncategory: "Workouts"\nhelp: true\n---\n# Example\n\nOriginal explanation.\n')
    def tearDown(self):self.tmp.cleanup()
    def run_build(self,*args,ok=True):
        result=subprocess.run([sys.executable,str(self.root/'build_manual.py'),*map(str,args)],capture_output=True,text=True)
        if ok:self.assertEqual(result.returncode,0,result.stderr+result.stdout)
        else:self.assertNotEqual(result.returncode,0)
        return result
    def data(self):
        text=(self.root/'static/manual-data.js').read_text()
        return json.loads(text.split('window.WorkoutManual=',1)[1].rstrip(';\n'))
    def test_passage_follows_manual_and_rejects_missing_heading(self):
        rule={'entry':'action.example','heading':'Archive one item','signals':[['archive'],['item','entry']]}
        source=self.root/'manual/quick-help.json'
        source.write_text(json.dumps([rule]))
        self.run_build(ok=False)
        self.entry.write_text(self.entry.read_text()+'\n## Archive one item\n\nOpen Actions.\n')
        self.run_build()
        self.assertEqual(self.data()['quickHelp'],[rule])
        self.entry.write_text(self.entry.read_text().replace('Open Actions.', 'Open Options.'))
        self.run_build()
        self.assertEqual(self.data()['entries'][0]['sections'][-1], ['Archive one item','Open Options.'])
        source.write_text(json.dumps([rule,rule]))
        self.run_build(ok=False)
        source.write_text(json.dumps([{**rule,'signals':[['archive'],[]]}]))
        self.run_build(ok=False)
        source.write_text(json.dumps([{**rule,'entry':'action.removed'}]))
        self.run_build(ok=False)
    def test_edit_propagates_to_reader_and_website(self):
        website=self.root/'web';self.run_build('--website',website)
        self.entry.write_text(self.entry.read_text().replace('Original explanation.','Changed what and how.'))
        self.run_build('--website',website);data=self.data()
        self.assertEqual(data['entries'][0]['body'],'Changed what and how.')
        self.assertEqual(data['guideSearch']['action.example'],['A guide topic','search alias','How can I use the example?'])
        self.assertEqual((website/'manual-data.js').read_bytes(),(self.root/'static/manual-data.js').read_bytes())
        self.run_build('--check','--website',website)
    def test_rename_and_move_update_reader_and_quick_help(self):
        # Never edit or regenerate a shipped edition in a test.
        folder=self.root/'manual'
        nodes={'settings':{'label':'Settings','selector':'#cog'},
               'target':{'label':'Units','parent':'settings','selector':'#units'}}
        guide={'topics':[{'id':'units','entry':'action.example','route':'target','title':'Units',
                          'terms':[],'examples':{},'missing':'Check {{path:target}}.'}]}
        (folder/'axo-catalogue.json').write_text(json.dumps(guide))
        self.entry.write_text(self.entry.read_text().replace('help: true','help: true\nlocation: "{{path:target}}"')+
                              '\n## Find it\n\n{{steps:target}} Choose metric.\n')
        def compile_both():
            (folder/'navigation.json').write_text(json.dumps(nodes))
            self.run_build()
            code='from build_manual import *; n=Navigation(MANUAL); read_entries(n); print(json.dumps(n.bank))'
            bank=json.loads(subprocess.check_output([sys.executable,'-B','-c',code],cwd=self.root))
            data=self.data()
            self.assertNotIn('#units',json.dumps(data)+json.dumps(bank))
            topic=bank['topics'][0]
            article=data['entries'][0]
            self.assertEqual(topic['where'],article['location'])
            self.assertEqual(topic['missing'],'Check '+article['location']+'.')
            self.assertIn(topic['how'].replace('\n','\n\n'),article['body'])
            return topic,data['navigation']
        old,_=compile_both()
        self.assertEqual(old['where'],'Settings → Units')
        nodes['tracking']={'label':'Workout settings','selector':'#tracking','parent':'settings',
                           'requires':'Enable tracking.','shortcut':'tracking'}
        nodes['target'].update(parent='tracking',label='Display units')
        new,nav=compile_both()
        self.assertEqual(new['where'],'Settings → Workout settings → Display units')
        self.assertEqual(new['how'],'Tap Settings.\nTap Workout settings.\nTap Display units. Choose metric.')
        self.assertEqual(new['requires'],'Enable tracking.')
        self.assertEqual(nav['destinations']['units'],['Open Workout settings','tracking'])
        self.assertEqual(nav['labels']['target'],'Display units')

    def test_invalid_navigation_fails_before_publication(self):
        folder=self.root/'manual'
        for raw,message in [
          ('{"a":{},"a":{}}','Duplicate navigation key'),
          ('{"a":{"label":"A","selector":"#a","parent":"absent"}}','Unknown parent'),
          ('{"a":{"label":"A","selector":"#a","parent":"a"}}','Navigation cycle'),
          ('{"a":{"label":"A","selector":"#a","shortcut":"delete"}}','Invalid navigation shortcut'),
          ('{"a":{"label":"A","selector":"#a"}}','Unused navigation controls')]:
            with self.subTest(message=message):
                (folder/'navigation.json').write_text(raw)
                self.assertIn(message,self.run_build(ok=False).stderr)
        (folder/'axo-catalogue.json').write_text(json.dumps({'topics':[{'entry':'action.example','route':'a'}]}))
        self.assertIn('Missing manual steps',self.run_build(ok=False).stderr)
        self.entry.write_text(self.entry.read_text()+'\n## Help\n\n{{steps:bad}}\n')
        self.assertIn('Unknown navigation route',self.run_build(ok=False).stderr)
        self.entry.write_text(self.entry.read_text().replace('{{steps:bad}}','{{steps:a}}'))
        (folder/'axo-catalogue.json').write_text(json.dumps({'topics':[{'entry':'action.example','route':'a','how':'Old copy'}]}))
        self.assertIn('Duplicate route instructions',self.run_build(ok=False).stderr)

    def test_duplicate_ids_rejected(self):
        shutil.copyfile(self.entry,self.entry.with_name('duplicate.md'))
        self.assertIn('Duplicate manual ID',self.run_build(ok=False).stderr)
    def test_invalid_ids_rejected(self):
        self.entry.write_text(self.entry.read_text().replace('action.example','action.bad/id'))
        self.assertIn('invalid id',self.run_build(ok=False).stderr)
    def test_unknown_control_blocks_build(self):
        (self.root/'static/app.js').write_text('const ui=`<button data-action="new-unreviewed-control">New</button>`;')
        self.assertIn('action.new-unreviewed-control',self.run_build(ok=False).stderr)
    def test_unknown_custom_button_blocks_build(self):
        (self.root/'static/app.js').write_text('const ui=`<button data-custom-control="new">Custom</button>`;')
        self.assertIn('attribute.customControl.new',self.run_build(ok=False).stderr)
    def test_drift_and_unpublished_edit_detected(self):
        self.run_build();self.run_build('--check')
        self.entry.write_text(self.entry.read_text().replace('Original','Updated'))
        self.assertIn('drifted',self.run_build('--check',ok=False).stderr)
    def test_sections_and_alias_share_authoritative_copy(self):
        self.entry.write_text(self.entry.read_text().replace('Original explanation.','## What it does\n\nOne function.\n\n## How to use it\n\nSelect it.'))
        alias=self.entry.with_name('action.alias.md')
        alias.write_text('---\nid: "action.alias"\ntitle: "Alias"\ncategory: "Workouts"\nhelp: true\naliasOf: "action.example"\nlisted: false\n---\n# Alias\n\nEdit the canonical example.\n')
        self.run_build();data=self.data()
        by_id={entry['id']:entry for entry in data['entries']}
        self.assertEqual(by_id['action.alias']['body'],by_id['action.example']['body'])
        self.assertEqual(by_id['action.alias']['sections'],[['What it does','One function.'],['How to use it','Select it.']])
    def test_generated_bundle_excludes_review_internal_files(self):
        (self.root/'manual/private-test-note.txt').write_text('SECRET_NOT_FOR_PUBLICATION')
        self.run_build();self.assertNotIn('SECRET_NOT_FOR_PUBLICATION',(self.root/'static/manual-data.js').read_text())
if __name__=='__main__':unittest.main()
