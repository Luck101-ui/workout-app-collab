const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const box={window:{WorkoutAppearance:{themes:{graphite:{name:'Graphite'},performance:{name:'Performance'},midnight:{name:'Midnight'}}}}};vm.createContext(box);for(const f of ['dashboard','setup-application','setup-preview'])vm.runInContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/'+f+'.js','utf8'),box);
const D=box.window.WorkoutDashboard,Q=box.window.WorkoutSetupPreview,A=box.window.WorkoutSetupApplication,plain=x=>JSON.parse(JSON.stringify(x));
const draft=(patch={})=>({layoutEdition:1,setupModel:3,needsConfig:true,name:'Test',theme:'graphite',scheme:'dark',units:'metric',experience:'unspecified',support:'occasional',familiarity:'simple',selectedGoals:[],muscleFocus:[],removedWidgets:[],structure:'later',overrides:{},...patch});
const result=d=>A.prepare(A.plan(d,Q.recommendation(d)),{coreGoals:false,hiddenWorkspaces:['anatomy'],dashboard:{version:1,modules:['core-overview'],days:30}});
test('all levels and goal pairs produce valid tool defaults and one preserved plus one new preset',()=>{
 let cases=0;for(const familiarity of ['simple','some','detailed'])for(const g of D.setupGoals)for(const h of D.setupGoals)for(const structure of ['later','spontaneous','template','weekly']){
  const d=draft({familiarity,selectedGoals:[g[0],h[0]],structure}),r=Q.recommendation(d),a=result(d);
  assert.equal(r.rpeEnabled,familiarity!=='simple');assert.equal(r.rirEnabled,familiarity!=='simple');assert.equal(r.executionEnabled,familiarity==='detailed');assert.equal(r.programming,familiarity==='detailed');assert.equal(r.anatomy,familiarity==='detailed');assert.equal(r.coreAnalytics,familiarity!=='simple');
  assert.equal(a.settings.dashboard.presets.length,2);assert(!a.settings.dashboard.presets.some(p=>p.name==='Training review'));assert.equal(a.settings.introSetup.configuration.setupModel,3);assert.equal(a.settings.hiddenWorkspaces.includes('anatomy'),familiarity!=='detailed');
  for(const id of a.settings.dashboard.modules){const widget=D.modules.find(w=>w.id===id);assert(widget);if(widget.feature)assert(a.settings[widget.feature]!==false,`${id} provider disabled`);}
  assert.equal(a.settings.dashboard.modules.length,new Set(a.settings.dashboard.modules).size);cases++;
 }assert.equal(cases,768);
});
test('explicit tracking, tool and placement overrides survive goal changes and serialization',()=>{
 for(const selectedGoals of [['fat-loss'],['hypertrophy'],['strength','weight-gain']]){
  const d=draft({selectedGoals,familiarity:'detailed',trackWeight:false,removedWidgets:['muscle-volume-bars','weekly-workouts'],overrides:{rirEnabled:false,rpeEnabled:false,coreAnalytics:false,anatomy:false,advancedAnalytics:false}}),a=result(d);
  for(const k of ['rirEnabled','rpeEnabled','coreAnalytics','anatomy'])assert.equal(a.settings[k],false);assert.equal(a.advanced,false);assert(!a.settings.dashboard.modules.includes('bodyweight-trend'));assert(!a.settings.dashboard.modules.includes('muscle-volume-bars'));assert(!a.settings.dashboard.modules.includes('weekly-workouts'));
 }
});
test('goal cap, exclusive explore, muscle focus cap and neutral default',()=>{
 assert.deepEqual(plain(D.initialConfiguration({selectedGoals:['strength','explore']}).needs.selectedGoals),['explore']);
 assert.equal(D.initialConfiguration({selectedGoals:['strength','hypertrophy','health']}).needs.selectedGoals.length,2);
 assert.deepEqual(plain(D.initialConfiguration({selectedGoals:['strength'],muscleFocus:['Glutes']}).needs.muscleFocus),[]);
 assert.equal(D.initialConfiguration({selectedGoals:['hypertrophy'],muscleFocus:['Glutes','Back','Arms']}).needs.muscleFocus.length,2);
 assert.deepEqual(plain(Q.recommendation(draft()).dashboard.modules),['start-workout']);
});
test('guidance and experience do not alter features; returning does not add cards',()=>{
 const base=Q.recommendation(draft());for(const experience of ['new','developing','experienced','unspecified'])for(const support of ['guided','occasional','minimal']){const r=Q.recommendation(draft({experience,support,returning:true}));for(const key of Object.keys(base).filter(k=>typeof base[k]==='boolean'))assert.equal(r[key],base[key]);assert.deepEqual(plain(r.dashboard.modules),plain(base.dashboard.modules));}
});
test('unaccepted quiz answers do not affect tracking and accepted level respects overrides',()=>{
 const answers=Q.quiz.map(q=>q.answer);const d=draft({quizAnswers:answers,quizAccepted:answers,overrides:{rpeEnabled:false}});assert.equal(Q.recommendation(d).advancedAnalytics,false);
 d.familiarity=Q.quizResult(answers).familiarity;const r=Q.recommendation(d);assert.equal(r.advancedAnalytics,true);assert.equal(r.rpeEnabled,false);assert.equal(r.executionEnabled,true);
});
test('settings application is atomic and preserves unrelated data',()=>{
 const map=new Map([['workout.settings','original'],['workout.profile','{"name":"Before"}'],['records','untouched']]);let fail=true;
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>{if(k==='workout.analyticsBeta'&&fail){fail=false;throw Error('full');}map.set(k,v);},removeItem:k=>map.delete(k)};
 const d=draft({selectedGoals:['fat-loss']});assert.throws(()=>A.apply(A.plan(d,Q.recommendation(d)),{},storage),/restored/);assert.equal(map.get('workout.settings'),'original');assert.equal(map.get('records'),'untouched');assert(!map.has('workout.setup.transaction'));
});

test('reviewed cards restore only those archives so the saved layout matches its preview',()=>{const d=draft({familiarity:'some',selectedGoals:['hypertrophy']});const a=A.prepare(A.plan(d,Q.recommendation(d)),{analyticsArchive:{'muscle-volume-bars':true,'conditioning':true}});assert(a.settings.dashboard.modules.includes('muscle-volume-bars'));assert(!a.settings.analyticsArchive['muscle-volume-bars']);assert(a.settings.analyticsArchive.conditioning);});

test('reapplying setup releases its old grey accent and keeps a personal colour',()=>{
 const d=draft({}),plan=A.plan(d,Q.recommendation(d));
 for(const [accent,expected] of [['#8e9eaa',undefined],['#a248cb','#a248cb']]){
  const {settings}=A.prepare(plan,{accent});
  assert.equal(settings.accent,expected);
 }
});
