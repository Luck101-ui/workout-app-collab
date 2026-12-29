"""Content pipeline checks, using disposable fixtures rather than workout data."""
import json, re, runpy, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path
APP=Path(__file__).resolve().parents[1]
AUDIT=runpy.run_path(str(APP/'manual/audit.py'))
class ManualPipeline(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='manual-pipeline-');self.root=Path(self.tmp.name)
        (self.root/'manual/entries').mkdir(parents=True);(self.root/'static').mkdir()
        for name in ['build_manual.py','manual/audit.py','manual/VERSION','manual/coverage-bindings.json']:
            shutil.copyfile(APP/name,self.root/name)
        (self.root/'manual/coverage-bindings.json').write_text('{}\n')
        guide={'topics':[{'entry':'action.example','title':'A guide topic','terms':['search alias'],
                          'examples':{'how':['How can I use the example?']}}]}
        (self.root/'manual/axo-catalogue.json').write_text(json.dumps(guide))
        for name in ['manual.html','manual-reader.js','manual.css']:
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
    def test_edit_propagates_to_help_and_website(self):
        website=self.root/'web';self.run_build('--website',website)
        self.entry.write_text(self.entry.read_text().replace('Original explanation.','Changed what and how.'))
        self.run_build('--website',website);data=self.data()
        self.assertEqual(data['actions']['example'][1],'Changed what and how.')
        self.assertEqual(data['byId']['action.example']['body'],'Changed what and how.')
        self.assertEqual(data['guideSearch']['action.example'],['A guide topic','search alias','How can I use the example?'])
        self.assertEqual((website/'manual-data.js').read_bytes(),(self.root/'static/manual-data.js').read_bytes())
        self.run_build('--check','--website',website)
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
        self.assertEqual(data['byId']['action.alias']['body'],data['byId']['action.example']['body'])
        self.assertEqual(data['byId']['action.alias']['sections'],[['What it does','One function.'],['How to use it','Select it.']])
    def test_generated_bundle_excludes_review_internal_files(self):
        (self.root/'manual/private-test-note.txt').write_text('SECRET_NOT_FOR_PUBLICATION')
        self.run_build();self.assertNotIn('SECRET_NOT_FOR_PUBLICATION',(self.root/'static/manual-data.js').read_text())
if __name__=='__main__':unittest.main()
