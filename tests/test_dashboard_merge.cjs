const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/dashboard.js','utf8'),ctx);
const D=ctx.window.WorkoutDashboard,plain=x=>JSON.parse(JSON.stringify(x));
test('legacy pairs become independent cards in active and inactive presets',()=>{
 const modules=['bodyweight-trend','lift-progression'],layout={version:1,modules,mergedWidgets:[{id:'merge-old',widgets:modules}],widgetSizes:{'lift-progression':'medium'},widgetSettings:{'bodyweight-trend':{interval:3}}};
 const raw={...layout,activePresetId:'home',presets:['home','second'].map(id=>({...layout,id,name:id}))};
 const before=JSON.stringify(raw),dashboard=D.presets(raw);
 for(const preset of dashboard.presets){
  assert.deepEqual(plain(D.dashboardUnits(preset).map(w=>w.id)),modules);
  assert.deepEqual(plain(preset.widgetSettings),layout.widgetSettings);
  assert.equal(preset.widgetSizes['lift-progression'],'medium');
  assert.deepEqual(plain(preset.mergedWidgets),[]);
 }
 assert.equal(JSON.stringify(raw),before);
 assert.deepEqual(plain(D.presets(dashboard)),plain(dashboard));
});
