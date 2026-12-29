"""Failure injection for UI ownership and migration gates, with disposable source fixtures."""
import importlib.util,json,shutil,tempfile,unittest
from pathlib import Path
SPEC=importlib.util.spec_from_file_location('ui_audit',Path(__file__).with_name('audit.py'))
audit=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(audit)
APP=Path(__file__).resolve().parents[1]
class UIAudit(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory(prefix='ui-audit-');self.root=Path(self.tmp.name)
  for path in audit.sources(APP,{'.css','.js','.html'}):
   dest=self.root/path.relative_to(APP);dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(path,dest)
  (self.root/'ui').mkdir()
  for name in ('registry.json','classes.json','legacy-markup.json'):shutil.copyfile(APP/'ui'/name,self.root/'ui'/name)
  registry=json.loads((self.root/'ui/registry.json').read_text())
  for c in registry['components']:
   for name in c['sources']:
    if name.startswith('manual/'):
     target=self.root/name
     target.parent.mkdir(parents=True,exist_ok=True)
     shutil.copyfile(APP/name,target)
   for name in c['tests']:
    target=self.root/name
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text('Test file placeholder for reference validation.\n')
 def tearDown(self):self.tmp.cleanup()
 def change(self,name,fn):
  path=self.root/name;path.write_text(fn(path.read_text()))
 def test_baseline_and_repeatable_generation(self):
  first=audit.audit(self.root);second=audit.audit(self.root);self.assertEqual(first,second);self.assertEqual(len(first[1]['components']),17)
 def test_unowned_css_rejected(self):
  self.change('static/style.css',lambda s:s+'\n.unregistered-control{color:red}\n')
  with self.assertRaisesRegex(ValueError,'Unowned CSS class'):audit.audit(self.root)
 def test_unknown_owner_rejected(self):
  self.change('ui/classes.json',lambda s:s.replace('"primary": "ui.button"','"primary": "ui.missing"'))
  with self.assertRaisesRegex(ValueError,'Unknown class owner'):audit.audit(self.root)
 def test_new_raw_button_rejected(self):
  self.change('static/app.js',lambda s:s+'\nconst surprise=`<button class="primary" data-action="surprise">Surprise</button>`;\n')
  with self.assertRaisesRegex(ValueError,'Unreviewed legacy markup'):audit.audit(self.root)
 def test_changed_legacy_control_requires_review(self):
  exceptions=json.loads((self.root/'ui/legacy-markup.json').read_text());item=next(v for v in exceptions.values() if v['markup'] in (self.root/v['path']).read_text())
  self.change(item['path'],lambda s:s.replace(item['markup'],item['markup'].replace('<button','<button title="Changed"',1),1))
  with self.assertRaisesRegex(ValueError,'legacy markup'):audit.audit(self.root)
 def test_adapter_cannot_bypass_shared_renderer(self):
  self.change('static/planner-ui.js',lambda s:s.replace('window.WorkoutUI.button','window.OtherUI.button',1))
  with self.assertRaisesRegex(ValueError,'Shared renderer adapter changed'):audit.audit(self.root)
 def test_variant_requires_existing_class(self):
  self.change('ui/registry.json',lambda s:s.replace('"primary": "primary"','"primary": "undefined-primary"'))
  with self.assertRaisesRegex(ValueError,'Button contract references unknown class'):audit.audit(self.root)
 def test_missing_test_reference_rejected(self):
  (self.root/'tests/test_ui_components.cjs').unlink()
  with self.assertRaisesRegex(ValueError,'Missing/unsafe component reference'):audit.audit(self.root)
if __name__=='__main__':unittest.main()
