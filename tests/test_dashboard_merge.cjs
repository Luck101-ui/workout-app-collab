const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/dashboard.js','utf8'),ctx);
const D=ctx.window.WorkoutDashboard,plain=x=>JSON.parse(JSON.stringify(x));
const fixture=()=>D.presets({version:1,modules:['start-workout-pill','training-week','lift-progression','weekly-workouts','bodyweight-trend','core-overview','muscle-distribution','muscle-volume-bars',...D.compactWidgets.filter(id=>!['lift-progression','weekly-workouts','bodyweight-trend','core-overview','muscle-distribution','muscle-volume-bars'].includes(id))],days:30,widgetSettings:{'lift-progression':{exerciseId:'my-lift',metric:'estimated',range:'90'},'bodyweight-trend':{interval:3,logTime:'09:00'},basic:{days:7,pins:['chest'],layers:{main:{effort:true}}}}});
test('all supported pairs merge with independent identities/settings and reversible order',()=>{
 for(let i=0;i<D.compactWidgets.length;i++)for(let j=i+1;j<D.compactWidgets.length;j++){
  const before=fixture(),saved=JSON.stringify(before),pair=[D.compactWidgets[i],D.compactWidgets[j]],next=D.mergeDashboard(before,pair,'merge-test','equal');
  assert.equal(JSON.stringify(before),saved);assert.equal(next.modules.length,before.modules.length);assert.deepEqual(new Set(next.modules),new Set(before.modules));assert.deepEqual(plain(next.widgetSettings),plain(before.widgetSettings));
  const units=D.dashboardUnits(next);assert.equal(units.length,before.modules.length-1);assert.equal(units.filter(u=>u.merged).length,1);assert.deepEqual(plain(units.find(u=>u.merged).widgets),pair);
  const undone=D.unmergeDashboard(next,'merge-test');assert.equal(undone.mergedWidgets.length,0);assert.deepEqual(plain(undone.widgetSettings),plain(before.widgetSettings));assert.deepEqual(plain(D.presets(next)),plain(next));
 }
});
test('move and keyboard reorder treat a merged card as one unit and unmerge adjacent in place',()=>{
 let d=D.mergeDashboard(fixture(),['bodyweight-trend','lift-progression'],'merge-pair','first'),units=D.dashboardUnits(d),order=units.map(u=>u.id);order.splice(order.indexOf('merge-pair'),1);order.push('merge-pair');d=D.reorderDashboard(d,order);
 assert.deepEqual(plain(d.modules.slice(-2)),['bodyweight-trend','lift-progression']);assert.deepEqual(plain(D.unmergeDashboard(d,'merge-pair').modules.slice(-2)),['bodyweight-trend','lift-progression']);
 assert.throws(()=>D.reorderDashboard(d,['merge-pair']),/changed/);
});
test('invalid, nested, duplicate and missing widgets are rejected without mutation',()=>{
 const d=D.mergeDashboard(fixture(),['lift-progression','bodyweight-trend'],'merge-pair'),before=JSON.stringify(d);
 for(const pair of [['bodyweight-trend','core-overview'],['training-week','core-overview'],['not-real','core-overview'],['core-overview','core-overview'],['core-overview']])assert.throws(()=>D.mergeDashboard(d,pair,'merge-other'));
 assert.throws(()=>D.mergeDashboard(d,['core-overview','weekly-workouts'],'bad-id'));
 assert.throws(()=>D.mergeDashboard(d,['lift-progression','core-overview'],'merge-pair'));
 assert.equal(JSON.stringify(d),before);
});
test('multiple groups survive copies and preset changes while edits remain isolated',()=>{
 let d=D.mergeDashboard(fixture(),['lift-progression','bodyweight-trend'],'merge-one');d=D.mergeDashboard(d,['weekly-workouts','core-overview'],'merge-two','second');
 const source=plain(d);let copy=D.createPreset(d,'Copy','copy');copy=D.mergeDashboard(copy,['bodyweight-trend','lift-progression'],'merge-one');copy.widgetSettings['bodyweight-trend'].interval=14;copy=D.presets(copy);
 const original=D.selectPreset(copy,'default');assert.deepEqual(plain(original.mergedWidgets),source.mergedWidgets);assert.equal(original.widgetSettings['bodyweight-trend'].interval,3);
 assert.deepEqual(plain(D.selectPreset(original,'copy').mergedWidgets.find(g=>g.id==='merge-one').widgets),['bodyweight-trend','lift-progression']);assert.equal(D.createPreset(copy,'Empty','empty',false).mergedWidgets.length,0);
});
test('removal/archive and corrupted groups safely fall back to remaining individual widgets',()=>{
 let d=D.mergeDashboard(fixture(),['lift-progression','bodyweight-trend'],'merge-one');d.modules=d.modules.filter(id=>id!=='bodyweight-trend');d=D.presets(d);assert.equal(d.mergedWidgets.length,0);assert(d.modules.includes('lift-progression'));assert(d.widgetSettings['bodyweight-trend']);
 d.mergedWidgets=[null,{id:'merge-bad',widgets:['weekly-workouts','core-overview'],emphasis:'bad'},{id:'merge-overlap',widgets:['weekly-workouts','muscle-distribution']},{id:'merge-bad',widgets:['lift-progression','muscle-distribution']},{id:'<script>',widgets:['lift-progression','muscle-distribution']}];d=D.presets(d);assert.equal(d.mergedWidgets.length,1);assert.equal(d.mergedWidgets[0].emphasis,'equal');
});
test('only new Strength + Weight loss starters receive default merging; saved layouts stay unchanged',()=>{
 const installed=D.withStarterPresets(null),newPreset=D.selectPreset(installed,'starter-strength-weight-loss');assert.deepEqual(plain(newPreset.mergedWidgets[0].widgets),['lift-progression','bodyweight-trend']);
 const existing=D.unmergeDashboard(newPreset,'merge-strength-weight');assert.equal(D.withStarterPresets(existing).mergedWidgets.length,0);
 assert.equal(D.createStarterPreset(existing,'strength-weight-loss','new','New strength and weight').mergedWidgets.length,1);
 const archived=D.createStarterPreset(existing,'strength-weight-loss','archived','Archived bodyweight',{'bodyweight-trend':{}});assert.equal(archived.mergedWidgets.length,0);
});

test('legacy emphasis becomes equal across active, inactive and duplicated presets without changing pairs/settings',()=>{
 const active=plain(D.mergeDashboard(fixture(),['lift-progression','bodyweight-trend'],'merge-one'));
 active.mergedWidgets[0].emphasis='first';active.presets[0].mergedWidgets[0].emphasis='first';
 active.presets.push({...plain(active.presets[0]),id:'older',name:'Older preset',mergedWidgets:[{id:'merge-old',widgets:['weekly-workouts','core-overview'],emphasis:'second'}]});
 const before=JSON.stringify(active),clean=D.presets(active);
 assert.equal(JSON.stringify(active),before);assert.equal(clean.mergedWidgets[0].emphasis,'equal');
 for(const preset of clean.presets)for(const group of preset.mergedWidgets)assert.equal(group.emphasis,'equal');
 assert.deepEqual(plain(clean.modules),active.modules);assert.deepEqual(plain(clean.widgetSettings),active.widgetSettings);assert.deepEqual(plain(clean.mergedWidgets[0].widgets),active.mergedWidgets[0].widgets);
 const older=D.selectPreset(clean,'older'),copy=D.createPreset(older,'Copy','legacy-copy');assert.equal(copy.mergedWidgets[0].emphasis,'equal');assert.deepEqual(plain(copy.mergedWidgets[0].widgets),['weekly-workouts','core-overview']);
 for(const legacy of ['first','second'])assert.equal(D.mergeDashboard(fixture(),['lift-progression','bodyweight-trend'],'merge-compat',legacy).mergedWidgets[0].emphasis,'equal');
});
