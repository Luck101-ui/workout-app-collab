const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const box={window:{WorkoutAppearance:{themes:{graphite:{name:'Graphite'},performance:{name:'Performance'},midnight:{name:'Midnight'}}}}};vm.createContext(box);for(const f of ['dashboard','setup-application','setup-preview'])vm.runInContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/'+f+'.js','utf8'),box);
const A=box.window.WorkoutSetupApplication,Q=box.window.WorkoutSetupPreview,plain=x=>JSON.parse(JSON.stringify(x));
const make=(patch={})=>{const d={name:'Avery',experience:'new',familiarity:'simple',support:'guided',theme:'midnight',scheme:'dark',units:'imperial',goals:['Optimise training for hypertrophy'],overrides:{},...patch};return A.plan(d,Q.recommendation(d),['Recovery displays']);};
class Storage{constructor(values={}){this.data=new Map(Object.entries(values));this.fail=null;}getItem(k){return this.data.get(k)??null;}setItem(k,v){if(k===this.fail){this.fail=null;throw Error('quota');}this.data.set(k,v);}removeItem(k){this.data.delete(k);}}
test('applies actual tools, units, appearance and guide while preserving unrelated settings and profile',()=>{const r=plain(A.prepare(make(),{restTimer:false,motion:'reduce',textSize:1.4,anatomySensitivity:2,hiddenWorkspaces:['dashboard','programming'],dashboard:{version:1,modules:['exercise-pr'],days:30}},{name:'Old',photo:'local-photo',height:180}));assert.equal(r.settings.rirEnabled,true);assert.equal(r.settings.rpeEnabled,false);assert.equal(r.advanced,true);assert.equal(r.settings.executionEnabled,true);assert.equal(r.settings.advancedSetMeasures,true);assert.equal(r.settings.tempoEnabled,true);assert.equal(r.settings.unitSystem,'imperial');assert.equal(r.settings.theme,'midnight');assert.equal(r.settings.restTimer,false);assert.equal(r.settings.motion,'reduce');assert.equal(r.settings.textSize,1.4);assert.equal(r.profile.photo,'local-photo');assert.equal(r.profile.name,'Avery');assert.equal(r.settings.dashboard.days,30);assert(!r.settings.dashboard.modules.includes('exercise-pr'));assert(!r.settings.dashboard.modules.includes('muscle-volume'));assert(r.settings.dashboard.modules.includes('muscle-distribution'));assert.deepEqual(r.settings.hiddenWorkspaces,['programming']);assert.deepEqual(r.settings.introSetup.learning,['Recovery displays']);});
test('keep, add and replace respect archives, retire advanced widgets and preserve the plugin',()=>{const current={dashboard:{version:1,modules:['weekly-workouts','exercise-pr'],days:30},analyticsArchive:{'muscle-distribution':true},analyticsWidgets:{basic:['weekly-workouts'],advanced:['exercise-pr']}};for(const dashboardMode of ['keep','add','replace']){const r=plain(A.prepare(make({dashboardMode}),current));assert(!r.settings.dashboard.modules.includes('muscle-distribution'));assert(!r.settings.dashboard.modules.includes('exercise-pr'));assert.equal(r.settings.dashboard.modules.includes('weekly-workouts'),dashboardMode!=='replace');assert.equal(r.settings.dashboard.modules.includes('start-workout'),dashboardMode!=='keep');assert.deepEqual(r.settings.analyticsWidgets.advanced,[]);assert.deepEqual(r.skipped,['muscle-distribution']);assert.equal(r.advanced,true);}});
test('saved setup plans retire known old widgets but still reject unknown widgets',()=>{const old={...make(),theme:'axo',modules:['start-workout','weekly-review','recent-history','exercise-pr','muscle-volume','core-overview']};assert.equal(A.prepare(old).settings.theme,'axo');assert.deepEqual(plain(A.prepare(old).settings.dashboard.modules),['start-workout','core-overview']);assert.throws(()=>A.prepare({...old,modules:['invented']}),/dashboard/);});
test('explicit tool opt-outs apply without deleting workout data or unrelated storage',()=>{const storage=new Storage({'workout.sessions':'history','workout.active':'active','other.profile':'untouched','workout.profile':'{"name":"Old","photo":"photo"}'});A.apply(make({overrides:{advancedAnalytics:false,rirEnabled:false,executionEnabled:false,anatomy:false}}),{},storage);assert.equal(storage.getItem('workout.analyticsBeta'),'false');assert.equal(JSON.parse(storage.getItem('workout.settings')).rirEnabled,false);assert.equal(JSON.parse(storage.getItem('workout.settings')).advancedSetMeasures,false);assert.equal(JSON.parse(storage.getItem('workout.settings')).tempoEnabled,false);assert.equal(storage.getItem('workout.sessions'),'history');assert.equal(storage.getItem('workout.active'),'active');assert.equal(storage.getItem('other.profile'),'untouched');assert.equal(storage.getItem('workout.setup.transaction'),null);});
test('failed preference writes roll back all touched keys, including previously absent keys',()=>{for(const key of ['workout.settings','workout.analyticsBeta','workout.profile']){const storage=new Storage({'workout.settings':'{"motion":"reduce"}','workout.profile':'{"name":"Original"}'}),before=[...storage.data];storage.fail=key;assert.throws(()=>A.apply(make(),{},storage),/previous settings were restored/);assert.deepEqual([...storage.data],before);}});
test('interrupted apply can restore the account-scoped snapshot before boot',()=>{const before={'workout.settings':'{"theme":"graphite"}','workout.analyticsBeta':null,'workout.profile':'{"name":"Original"}'};const storage=new Storage({...before,'workout.settings':'{"theme":"axo"}','workout.setup.transaction':JSON.stringify(before)});A.recover(storage);for(const k of Object.keys(before))assert.equal(storage.getItem(k),before[k]);assert.equal(storage.getItem('workout.setup.transaction'),null);});
test('invalid saved plans fail before any writes and cannot inject arbitrary preferences',()=>{const storage=new Storage();assert.throws(()=>A.apply({...make(),modules:['nonexistent']},{},storage),/dashboard/);assert.equal(storage.data.size,0);assert.throws(()=>A.apply({...make(),name:''},{},storage),/display name/);const r=plain(A.prepare({...make(),dangerous:'x',tools:{...make().tools,dangerous:true}},{}));assert.equal(r.settings.dangerous,undefined);});

test('current drafts resume while older drafts restart the reviewed single flow',()=>{
 const h=accountHost();
 for(const key of ['profile','experience','familiarity','goals','dashboard','nutrition','ready']){
  Q.startAccount({previewVersion:2,stepKey:key,draft:{setupModel:3,name:'Keep me',experience:'experienced',familiarity:'detailed',overrides:{rirEnabled:false}}});
  assert.equal(h.opened.stepKey,key==='nutrition'?'ready':key);assert.equal(h.opened.draft.name,'Keep me');assert.equal(h.opened.draft.overrides.rirEnabled,false);
 }
 Q.startAccount({previewVersion:2,stepKey:'ready',draft:{name:'Old',quizOpen:true,quizAnswers:[0,1]}});
 assert.equal(h.opened.stepKey,'profile');assert.equal(h.opened.draft.quizOpen,false);assert.deepEqual(plain(h.opened.draft.quizAnswers),[0,1]);
});

function accountHost(storage=new Storage()){
 box.localStorage=storage;box.document={addEventListener(){}};box.window.addEventListener=()=>{};box.window.matchMedia=()=>({matches:false});
 box.window.WorkoutAppearance={textSize:v=>Number(v)||100,palette:a=>({mode:a.scheme||'dark'})};box.window.WorkoutProfile={read:()=>({name:'Account name'})};
 let opened;Q.init({getAppearance:()=>({theme:'graphite',scheme:'dark',unitSystem:'metric'}),open:m=>opened=m});return {storage,get opened(){return opened;}};
}
test('legacy account drafts migrate compatible answers into the current flow and persist once',()=>{
 for(const [oldExperience,experience] of [['Just getting started','new'],['Some experience','developing'],['Experienced','experienced']]){
  const h=accountHost(),saved={type:'onboarding',step:11,live:true,saving:true,error:'old',returnTo:{},draft:{appearance:{theme:'axo',scheme:'light'},name:'Keep my name',units:'imperial',consent:true,experience:oldExperience,goals:['Build muscle','Track my training','Build muscle'],days:'4',place:'Home',reminders:true}};
  const before=JSON.stringify(saved);Q.startAccount(saved);const m=h.opened;
  assert.equal(JSON.stringify(saved),before);assert.equal(m.previewVersion,2);assert.equal(m.stepKey,'profile');assert.equal(m.step,0);assert.equal(m.live,true);assert.equal(m.applySetup,true);
  for(const [key,value] of Object.entries({name:'Keep my name',theme:'midnight',scheme:'light',units:'imperial',consent:true,experience,familiarity:'simple',support:'occasional',dashboardMode:'add'}))assert.equal(m.draft[key],value);
  assert.deepEqual(plain(m.draft.selectedGoals),['hypertrophy']);assert.deepEqual(plain(m.draft.quizAnswers),[]);assert.equal(m.draft.days,undefined);assert.equal(m.saving,undefined);assert.equal(m.error,undefined);assert.equal(m.returnTo,undefined);
  const persisted=JSON.parse(h.storage.getItem('workout.alpha.setup-draft'));assert.deepEqual(persisted,plain(m));Q.startAccount(persisted);assert.deepEqual(plain(h.opened),persisted);
 }
});
test('missing or unusable legacy drafts open the current account setup safely',()=>{
 for(const saved of [null,42,'old',[],{}, {previewVersion:2}, {draft:[]}, {draft:{name:42,units:'bad',experience:'__proto__',goals:'bad',consent:'true',appearance:{theme:'__proto__',scheme:'bad'}}}]){
  const h=accountHost();Q.startAccount(saved);assert.equal(h.opened.previewVersion,2);assert.equal(h.opened.stepKey,'profile');assert.equal(h.opened.draft.name,'Account name');assert.equal(h.opened.draft.units,'metric');assert.equal(h.opened.draft.experience,'unspecified');assert.equal(h.opened.draft.theme,'graphite');assert.equal(h.opened.draft.consent,false);assert.deepEqual(plain(h.opened.draft.goals),['Stay consistent']);
 }
});
test('a failed migration write keeps the old stored draft and shows the recovery message immediately',()=>{
 const old=JSON.stringify({step:3,draft:{name:'Still safe'}}),storage=new Storage({'workout.alpha.setup-draft':old}),h=accountHost(storage);storage.fail='workout.alpha.setup-draft';Q.startAccount(JSON.parse(old));assert.equal(storage.getItem('workout.alpha.setup-draft'),old);assert.match(h.opened.error,/could not be saved/);assert.equal(h.opened.draft.name,'Still safe');
});
test('account startup always dispatches to the new setup, including legacy or unreadable storage',()=>{
 for(const raw of [null,'{bad',JSON.stringify({step:11,draft:{name:'Old'}}),JSON.stringify({previewVersion:2,draft:{name:'Current'}})]){
  let calls=0,received;const context={document:{addEventListener(){}},window:{WorkoutSetupPreview:{startAccount:saved=>{calls++;received=saved;}}},localStorage:{getItem:()=>raw}};
  vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/onboarding.js','utf8'),context);context.window.WorkoutOnboarding.startAccount();assert.equal(calls,1);if(raw&&raw!=='{bad')assert.deepEqual(plain(received),JSON.parse(raw));
 }
});

test('changing complexity applies only level-controlled preferences and rolls back an interrupted save',()=>{
 const original={introSetup:{familiarity:'some'},motion:"reduce",dashboard:{days:60},theme:'midnight'};
 const storage=new Storage({'workout.settings':JSON.stringify(original),'workout.sessions':'history','workout.profile':'profile'});
 for(const level of Object.keys(A.levels)){
  A.applyLevel(level,storage);
  const saved=JSON.parse(storage.getItem('workout.settings')),effective={...saved,advancedAnalytics:JSON.parse(storage.getItem('workout.analyticsBeta'))};
  assert.equal(saved.appComplexity,level);
  assert.deepEqual(plain(A.levelChanges(level,effective)),[]);
  assert.equal(saved.advancedSetMeasures,saved.executionEnabled);
  assert.equal(saved.tempoEnabled,saved.executionEnabled);
  for(const [key,value] of Object.entries(original))assert.deepEqual(saved[key],value);
 }
 const before=[...storage.data];
 storage.fail='workout.analyticsBeta';
 assert.throws(()=>A.applyLevel('simple',storage),/restored/);
 assert.deepEqual([...storage.data],before);
 assert.equal(storage.getItem('workout.sessions'),'history');
 assert.equal(storage.getItem('workout.profile'),'profile');
 assert.throws(()=>A.applyLevel('unknown',storage),/Choose/);
});
