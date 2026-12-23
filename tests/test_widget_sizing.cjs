const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/dashboard.js','utf8'),ctx);
const D=ctx.window.WorkoutDashboard,plain=x=>JSON.parse(JSON.stringify(x));
const fixture=()=>D.presets({version:1,modules:['weekly-workouts','lift-progression','bodyweight-trend','start-workout-pill'],days:30,widgetSettings:{'lift-progression':{exerciseId:'lift',range:'90'}}});
test('size choices survive switching and duplication without modifying another preset or settings',()=>{
 const initial=fixture(),before=JSON.stringify(initial);let d=D.resizeDashboard(initial,'lift-progression','medium');assert.equal(JSON.stringify(initial),before);assert.deepEqual(plain(d.widgetSettings),plain(initial.widgetSettings));
 d=D.createPreset(d,'Copy','copy');d=D.resizeDashboard(d,'lift-progression','small');assert.equal(D.dashboardUnits(d).find(w=>w.id==='lift-progression').size,'small');d=D.selectPreset(d,'default');assert.equal(D.dashboardUnits(d).find(w=>w.id==='lift-progression').size,'medium');assert.equal(D.selectPreset(d,'copy').widgetSizes['lift-progression'],'small');
 assert.equal(D.createPreset(d,'Empty','empty',false).widgetSizes['lift-progression'],undefined);
});
test('merging fixes the pair at Large and unmerging restores the independent chosen sizes',()=>{
 let d=D.resizeDashboard(fixture(),'lift-progression','medium');d=D.resizeDashboard(d,'bodyweight-trend','small');const settings=JSON.stringify(d.widgetSettings);d=D.mergeDashboard(d,['lift-progression','bodyweight-trend'],'merge-pair');assert.equal(D.dashboardUnits(d).find(w=>w.id==='merge-pair').size,'large');assert.throws(()=>D.resizeDashboard(d,'merge-pair','small'));d=D.unmergeDashboard(d,'merge-pair');assert.equal(D.dashboardUnits(d).find(w=>w.id==='lift-progression').size,'medium');assert.equal(D.dashboardUnits(d).find(w=>w.id==='bodyweight-trend').size,'small');assert.equal(JSON.stringify(d.widgetSettings),settings);
});
test('invalid preferences cannot alter classes or resize absent, merged or header widgets',()=>{
 assert.deepEqual(plain(D.widgetSizes({'lift-progression':'bogus','weekly-workouts':'medium','unknown':'large','start-workout-pill':'small'})),{'weekly-workouts':'medium'});
 for(const [id,size] of [['unknown','small'],['start-workout-pill','large'],['lift-progression','bogus']])assert.throws(()=>D.resizeDashboard(fixture(),id,size));
 assert.equal(D.widgetSize('lift-progression',{'lift-progression':'bad'}),'large');assert.equal(D.widgetSize('weekly-workouts',{}),'medium');
});

test('each widget accepts only its supported sizes, including old saved placements',()=>{
 const fixedSmall=['training-week','start-workout','core-overview','macros'],fixedLarge=['monthly-workouts','muscle-distribution','muscle-visualiser','muscle-estimated-sets','muscle-recent-work'],two=['exercise-watchlist','effort-profile','activity-calendar','weekly-workouts'];
 for(const [ids,sizes] of [[fixedSmall,['small']],[fixedLarge,['large']],[two,['medium','large']],[['template-chooser','lift-progression','bodyweight-trend','body-measurements','muscle-volume-bars'],['small','medium','large']]])for(const id of ids){
  assert.deepEqual(plain(D.allowedSizes(id)),sizes);const d=D.presets({version:1,modules:[id]});
  for(const size of D.sizeNames){if(sizes.includes(size))assert.equal(D.resizeDashboard(d,id,size).widgetSizes[id],size);else{assert.throws(()=>D.resizeDashboard(d,id,size));assert(sizes.includes(D.widgetSizes({[id]:size})[id]));}}
 }
});
test('retired widgets leave every placement and merge without deleting widget settings',()=>{
 const ids=['weekly-target','goal-progress','training-checkin','muscle-targets'],settings={'training-checkin':{days:30}};
 const d=D.presets({version:1,modules:[...ids,'muscle-volume-bars'],widgetSettings:settings,widgetSizes:{'muscle-targets':'large'},mergedWidgets:[{id:'merge-retired',widgets:['muscle-targets','muscle-volume-bars']}]});
 assert.deepEqual(plain(d.modules),['muscle-volume-bars']);assert.deepEqual(plain(d.widgetSettings),settings);assert.equal(d.mergedWidgets.length,0);assert.equal(Object.keys(d.widgetSizes).length,0);
 assert(ids.every(id=>!D.modules.some(w=>w.id===id)));assert(D.reviewPresetPlan(null).changes.every(p=>p.modules.every(id=>!ids.includes(id))));
});
