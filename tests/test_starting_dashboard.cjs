const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const box={window:{matchMedia:()=>({matches:false,addEventListener(){}})},CustomEvent,
 document:{documentElement:{dataset:{},style:{setProperty(){}}},querySelector:()=>null,dispatchEvent(){}}};vm.createContext(box);
for(const file of ['dashboard','appearance','setup-application','setup-preview'])vm.runInContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/'+file+'.js','utf8'),box);
const {WorkoutDashboard:D,WorkoutSetupApplication:A,WorkoutSetupPreview:Q}=box.window;
const plain=x=>JSON.parse(JSON.stringify(x));
function plan(choice,extra={}){const d={name:'Test',theme:'graphite',scheme:'light',units:'metric',experience:'experienced',familiarity:'detailed',support:'minimal',goals:['Optimise training for hypertrophy'],overrides:{},dashboardChoice:choice,...extra};return A.plan(d,Q.recommendation(d));}
test('every explicit choice produces only Start Workout and the selected widget, independent of answers',()=>{
 for(const c of D.startingChoices)for(const familiarity of ['simple','some','detailed']){
  const p=plain(plan(c.id,{familiarity,dashboardMode:'add'}));
  assert.deepEqual(p.modules,['start-workout',c.id]);assert.equal(p.dashboardMode,'replace');
  assert.equal(p.dashboardChoice,c.id);assert(D.modules.some(m=>m.id===c.id));
 }
});
test('applying a starting layout preserves other presets and widget settings and selects Training on launch',()=>{
 let dashboard=D.presets({version:1,modules:['start-workout','muscle-recent-work'],days:30});
 dashboard=D.createPreset(dashboard,'Other dashboard','other');
 dashboard=D.selectPreset(dashboard,'default');
 const current={startTab:'history',dashboard,restSound:false,analyticsArchive:{'muscle-distribution':{archivedAt:'before'},'core-overview':{archivedAt:'before'}}};
 const before=JSON.stringify(current),other=plain(dashboard.presets.find(p=>p.id==='other'));
 const result=plain(A.prepare(plan('muscle-distribution'),current));
 assert.equal(JSON.stringify(current),before);
 assert.deepEqual(result.settings.dashboard.modules,['start-workout','muscle-distribution']);
 assert.deepEqual(result.settings.dashboard.presets.find(p=>p.id==='other'),other);
 assert.equal(result.settings.dashboard.days,30);assert.equal(result.settings.restSound,false);
 assert.equal(result.settings.startTab,'start');assert.equal(result.settings.workspaceStart,'dashboard');
 assert.equal(result.settings.analyticsArchive['muscle-distribution'],undefined);
 assert.deepEqual(result.settings.analyticsArchive['core-overview'],{archivedAt:'before'});
 assert.deepEqual(result.skipped,[]);
});
test('a saved setup plan reconstructs the selected dashboard on an empty device',()=>{
 for(const c of D.startingChoices){const p=JSON.parse(JSON.stringify(plan(c.id)));const r=plain(A.prepare(p,{}));assert.deepEqual(r.settings.dashboard.modules,['start-workout',c.id]);assert.equal(r.settings.introSetup.dashboardChoice,c.id);}
});
test('invalid selections are rejected and saved choice cannot inject extra widgets',()=>{
 assert.throws(()=>plan('invented'),/starting dashboard/);
 const p={...plain(plan('monthly-workouts')),modules:['core-overview','invented']};
 assert.deepEqual(plain(A.prepare(p).settings.dashboard.modules),['start-workout','monthly-workouts']);
});
test('a manual choice survives changes to goals, knowledge and explicit tool overrides',()=>{
 const p=plain(plan('template-chooser',{goals:['Explore the app'],overrides:{anatomy:false,coreAnalytics:false}}));
 assert.deepEqual(p.modules,['start-workout','template-chooser']);assert.equal(p.tools.anatomy,false);assert.equal(p.tools.coreAnalytics,false);
});
