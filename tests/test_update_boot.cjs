/* Boot the actual app/model/planner UI in an isolated DOM fixture. No browser storage or server is used. */
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const path=require('node:path').resolve(__dirname,'..')+'/static/';
const appSource=fs.readFileSync(path+'app.js','utf8');
const RELEASE=appSource.match(/const APP_RELEASE=['"]([^'"]+)['"]/)[1];
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function harness({meta=RELEASE,missing,hash='',data,realUpdates=false,networkFails=false,workspaceStart='templates'}={}){
 const nodes=new Map(),storage=new Map([['existing-private-record','kept']]),storeCalls=[],navigation=[],fetches=[],timers=new Map(),network={fails:networkFails,version:RELEASE,barrier:null};let nextTimer=0,updateOptions=null;
 const {appDocument,installAppDependencies}=require('./app-fixture.cjs');
 const document=appDocument();
 if(meta!==null){
  const release=document.createElement('meta');
  release.name='workout-release';release.content=meta;document.head.append(release);
 }
 document.body.insertAdjacentHTML('beforeend','<aside id="app-update" hidden><span></span><button data-action="apply-app-update">Update now</button></aside><button data-action="check-app-update">Update App</button>');
 for(const id of ['app','modal-root','toast','app-update'])nodes.set('#'+id,document.querySelector('#'+id));
 const noticeLabel=document.querySelector('#app-update span');
 const applyButton=document.querySelector('[data-action="apply-app-update"]');
 const menuButton=document.querySelector('[data-action="check-app-update"]');
 const initial=data||{exercises:[],templates:[],sessions:[],plans:[],phases:[],outbox:[],conflict:null,recovery:[],initialized:true,pending:0,online:true,syncing:false,error:''};
 const original=structuredClone(initial);
 const store={async init(){storeCalls.push('init');return structuredClone(initial);},getState(){return structuredClone(initial);},subscribe(){storeCalls.push('subscribe');return()=>{};},async save(){throw Error('Boot must not write a workout');},async saveBatch(){throw Error('Boot must not write a plan');}};
 const forbidden=new Proxy({}, {get(_,property){throw Error('Unexpected personal-storage access: '+String(property));}});
 const window={addEventListener(){},scrollTo(){},WorkoutStore:store,WorkoutUpdates:{version:RELEASE,async init(options){updateOptions=options;return false;}}};
 const context={console,structuredClone,crypto:webcrypto,Date,Intl,Set,Map,Number,String,Object,Array,Promise,Math,JSON,AbortController,document,window,
  navigator:{},location:{hash,replace(url){navigation.push(url);},reload(){navigation.push('reload');}},
  localStorage:{getItem:key=>storage.get(key)||null,setItem(){throw Error('Boot must not overwrite preferences');},clear(){throw Error('Must not clear personal storage');},removeItem(){throw Error('Must not remove personal storage');}},indexedDB:forbidden,caches:forbidden,
  setTimeout(fn){const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);},setInterval(){return 0;},
  fetch:async(url,options)=>{fetches.push({url,options});if(network.barrier)await network.barrier;if(network.fails)throw Error('Offline');return {ok:true,json:async()=>({version:network.version}),text:async()=>url.startsWith('/api/open-workout')?`<meta content="${network.version}"><script src="/releases/${network.version}/app.js"></script>`:'app content'};}
 };
 vm.createContext(context);
 installAppDependencies(context);
 const dashboard=window.WorkoutDashboard.withStarterPresets(window.WorkoutDashboard.defaults());
 // A returning user can choose the opening workspace. A legacy tab layout
 // predates the dashboard and should still start at Templates.
 const preferences=workspaceStart==='legacy'?{homeLayout:'tabs'}:{navigationVersion:2,workspaceStart};
 storage.set('workout.settings',JSON.stringify({...preferences,dashboard}));

 for(const [globalName,file]of [['WorkoutPlanningUI','planner-ui.js'],['WorkoutWeeklyUI','weekly-ui.js']])if(missing!==globalName)vm.runInContext(fs.readFileSync(path+file,'utf8'),context);
 if(realUpdates)vm.runInContext(fs.readFileSync(path+'updates.js','utf8'),context,{filename:'updates.js'});
 if(missing)delete window[missing];
 vm.runInContext(appSource,context,{filename:'app.js'});
 return {context,window,document,nodes,storeCalls,navigation,fetches,initial,original,storage,network,applyButton,menuButton,noticeLabel,get updateOptions(){return updateOptions;}};
}

test('missing or mismatched document metadata shows a fresh launch instead of silently rendering the old app',async()=>{
 for(const meta of [null,'20261122-old']){
  const h=harness({meta});await settle();
  assert.match(h.nodes.get('#app').innerHTML,/Part of this app is out of date/);
  assert.match(h.nodes.get('#app').innerHTML,/href="\/api\/open-workout#plan"/);
  assert.doesNotMatch(h.nodes.get('#app').innerHTML,/aria-label="Training navigation"/);
  assert.deepEqual(h.storeCalls,[]);assert.deepEqual(h.navigation,[]);
  assert.deepEqual(h.initial,h.original);assert.equal(h.storage.get('existing-private-record'),'kept');
 }
});
test('missing planner/update modules fail visibly before opening personal data',async()=>{
 for(const missing of ['WorkoutPlanner','WorkoutPlanningUI','WorkoutWeeklyUI','WorkoutUpdates']){
  const h=harness({missing});await settle();
  assert.match(h.nodes.get('#app').innerHTML,/Open latest app/);
  assert.match(h.nodes.get('#app').innerHTML,/out of date/);
  assert.deepEqual(h.storeCalls,[]);assert.deepEqual(h.navigation,[]);
 }
});
test('a missing local store gets the recovery link without attempting data deletion',async()=>{
 const h=harness({missing:'WorkoutStore'});await settle();
 assert.match(h.nodes.get('#app').innerHTML,/local data store could not load/);
 assert.match(h.nodes.get('#app').innerHTML,/Open latest app/);assert.deepEqual(h.storeCalls,[]);
});
test('the complete expected bundle boots the real planner navigation and retains existing records',async()=>{
 const h=harness();await settle();const markup=h.nodes.get('#app').innerHTML;
 assert.match(markup,/aria-label="Training navigation"/);
 const switcher=h.document.querySelector('[data-action="training-views"][tabindex="0"]');
 assert.match(switcher.textContent,/Templates/);
 click(h,switcher);await flushClicks();
 const menu=h.nodes.get('#modal-root').innerHTML;
 assert.match(menu,/data-view="templates"/);assert.doesNotMatch(menu,/data-view="plan"/);assert.match(menu,/data-view="programming"/);
 assert.match(markup,/Weekly plans/);assert.equal(h.window.WorkoutPlanningUI.getView(),'templates');
 assert.deepEqual(h.storeCalls,['init','subscribe']);assert.equal(typeof h.updateOptions.beforeReload,'function');
 assert.deepEqual(h.initial,h.original);assert.deepEqual(h.navigation,[]);
});
test('legacy #plan links retain Templates for the old tab layout without losing data',async()=>{
 const h=harness({hash:'#plan',workspaceStart:'legacy'});await settle();
 assert.equal(h.window.WorkoutPlanningUI.getView(),'templates');
 assert.match(h.nodes.get('#app').innerHTML,/Weekly plans/);
 assert.deepEqual(h.initial,h.original);
});
test('old bookmarks preserve a saved Dashboard start without writing data',async()=>{
 const h=harness({hash:'#plan',workspaceStart:'dashboard'});
 await settle();
 assert.equal(h.window.WorkoutPlanningUI.getView(),'dashboard');
 assert.match(h.nodes.get('#app').innerHTML,/workout-dashboard/);
 assert.deepEqual(h.storeCalls,['init','subscribe']);
 assert.deepEqual(h.initial,h.original);
 assert.deepEqual(h.navigation,[]);
});
test('only recognized initial views are accepted; programming and arbitrary hashes stay safe',async()=>{
 const programming=harness({hash:'#programming'});await settle();
 assert.equal(programming.window.WorkoutPlanningUI.getView(),'programming');
 assert.match(programming.nodes.get('#app').innerHTML,/aria-label="Training programming"/);
 const invalid=harness({hash:'#<script>bad<\/script>'});await settle();
 assert.equal(invalid.window.WorkoutPlanningUI.getView(),'templates');
 assert.doesNotMatch(invalid.nodes.get('#app').innerHTML,/<script>bad/);
});
test('fresh update navigation honors planner refusal, then preserves the current hash on a successful guard',async()=>{
 const h=harness({hash:'#plan',realUpdates:true});await settle();
 let refusal=true,guards=0;
 // The public planner guard is the same object captured by the real app's
 // prepareForAppUpdate callback; changing it models an unsaved form response.
 h.window.WorkoutPlanningUI.beforeLeave=async()=>{guards++;return !refusal;};
 assert.equal(await h.window.WorkoutUpdates.refresh(),false);assert.deepEqual(h.navigation,[]);assert.equal(guards,1);
 refusal=false;assert.equal(await h.window.WorkoutUpdates.refresh(),true);
 assert.equal(h.navigation.length,1);const opened=new URL(h.navigation[0],'https://workout.test');assert.equal(opened.pathname,'/api/open-workout');assert.equal(opened.searchParams.get('release'),RELEASE);assert(opened.searchParams.get('reload'));assert.equal(opened.hash,'#plan');assert.equal(guards,3);
 assert.deepEqual(h.initial,h.original);assert.equal(h.storage.get('existing-private-record'),'kept');
});
test('network preflight failure never navigates away from a working app or edits records',async()=>{
 const h=harness({hash:'#plan',realUpdates:true,networkFails:true});await settle();
 await assert.rejects(h.window.WorkoutUpdates.refresh(),/Cannot reach your Mac/);
 assert.deepEqual(h.navigation,[]);assert.deepEqual(h.initial,h.original);
 assert.equal(h.fetches[0].url,'/api/app-release');assert.equal(h.fetches[0].options.cache,'no-store');
});

test('a failed actual workout save blocks fresh navigation through the real app guard',async()=>{
 const data={exercises:[],templates:[],plans:[],phases:[],sessions:[{id:'existing-session',name:'Existing workout',notes:'',template_id:null,status:'active',started_at:'2026-11-22T10:00:00Z',ended_at:null,exercises:[],version:1}],outbox:[],conflict:null,recovery:[],initialized:true,pending:0,online:true,syncing:false,error:''};
 const h=harness({realUpdates:true,data});await settle();
 click(h,h.document.querySelector('[data-action="resume"]'));await settle();
 const name=h.document.querySelector('[data-editor-field="name"]');
 assert(name);name.value='Changed workout';
 for(const field of h.document.querySelectorAll('.editor input'))field.checkValidity=()=>true;
 name.dispatchEvent(new h.context.Event('input',{bubbles:true}));await settle();
 await assert.rejects(h.window.WorkoutUpdates.refresh(),/Boot must not write a workout/);
 assert.deepEqual(h.navigation,[]);assert.deepEqual(h.initial,h.original);
});


function click(h,button){button.click();}
async function flushClicks(){await settle();await settle();}

test('the real status callback disables both update controls while checking or opening',async()=>{
 const h=harness();await settle();assert.equal(typeof h.updateOptions.onStatus,'function');
 for(const [kind,label]of [['checking','Checking…'],['opening','Opening…']]){
  h.updateOptions.onStatus(kind,'Please wait');
  assert.equal(h.applyButton.disabled,true);assert.equal(h.menuButton.disabled,true);
  assert.equal(h.applyButton.textContent,label);assert.equal(h.menuButton.textContent,label);
 }
 assert.deepEqual(h.navigation,[]);assert.deepEqual(h.initial,h.original);
});

test('offline and blocked status reenable controls and expose an actionable retry message',async()=>{
 for(const [kind,message]of [['offline','Cannot reach your Mac. Try again.'],['blocked','Save or close the form before updating.']]){
  const h=harness();await settle();h.updateOptions.onStatus('checking','Checking');
  h.updateOptions.onStatus(kind,message);
  assert.equal(h.applyButton.disabled,false);assert.equal(h.menuButton.disabled,false);
  assert.equal(h.applyButton.textContent,'Try again');assert.equal(h.menuButton.textContent,'Update App');
  assert.equal(h.nodes.get('#app-update').hidden,false);assert.equal(h.noticeLabel.textContent,message);
  assert.equal(h.nodes.get('#toast').textContent,message);assert.deepEqual(h.navigation,[]);
 }
});

test('current status hides an obsolete banner and reports the successful check',async()=>{
 const h=harness();await settle();h.updateOptions.onReady('obsolete-banner');
 assert.equal(h.nodes.get('#app-update').hidden,false);
 h.updateOptions.onStatus('checking','Checking');h.updateOptions.onStatus('current','Workout is up to date.');
 assert.equal(h.nodes.get('#app-update').hidden,true);
 assert.equal(h.nodes.get('#toast').textContent,'Workout is up to date.');
 assert.equal(h.applyButton.disabled,false);assert.equal(h.menuButton.disabled,false);
 assert.equal(h.applyButton.textContent,'Update now');assert.equal(h.menuButton.textContent,'Update App');
});

test('a real Update now click checks the server even with no ready worker and resolves the current release',async()=>{
 const h=harness({realUpdates:true,hash:'#plan'});await flushClicks();
 const before=h.fetches.length;h.nodes.get('#app-update').hidden=false;
 let release;h.network.barrier=new Promise(resolve=>{release=resolve;});
 click(h,h.applyButton);await settle();
 assert.equal(h.fetches.length,before+1,'The delegated click must reach the release API');
 assert.equal(h.fetches.at(-1).url,'/api/app-release');assert.equal(h.fetches.at(-1).options.cache,'no-store');
 assert.equal(h.applyButton.disabled,true);assert.equal(h.menuButton.disabled,true);
 assert.equal(h.applyButton.textContent,'Checking…');
 click(h,h.applyButton);await settle();assert.equal(h.fetches.length,before+1,'Disabled controls must not dispatch duplicate update work');
 release();h.network.barrier=null;await flushClicks();
 assert.equal(h.navigation.length,1);
 assert.equal(h.fetches.length,before+3);
 assert.equal(h.applyButton.disabled,true);assert.equal(h.menuButton.disabled,true);
assert.deepEqual(h.initial,h.original);assert.equal(h.storage.get('existing-private-record'),'kept');
});

test('a real Update now click can open a newer server release and preserves the planner route',async()=>{
 const h=harness({realUpdates:true,hash:'#plan'});await flushClicks();h.network.version='20990101-next';
 const before=h.fetches.length;click(h,h.applyButton);await flushClicks();
 assert.equal(h.fetches.length,before+3);assert.equal(h.navigation.length,1);
 const opened=new URL(h.navigation[0],'https://workout.test');assert.equal(opened.pathname,'/api/open-workout');
 assert.equal(opened.searchParams.get('release'),'20990101-next');assert(opened.searchParams.get('reload'));assert.equal(opened.hash,'#plan');
 assert.deepEqual(h.initial,h.original);assert.equal(h.storage.get('existing-private-record'),'kept');
});

test('a real offline Update now click ends with enabled Try again instead of a stuck banner',async()=>{
 const h=harness({realUpdates:true,hash:'#plan'});await flushClicks();h.network.fails=true;
 const before=h.fetches.length;click(h,h.applyButton);await flushClicks();
 assert.equal(h.fetches.length,before+1);assert.deepEqual(h.navigation,[]);
 assert.equal(h.nodes.get('#app-update').hidden,false);assert.equal(h.applyButton.disabled,false);assert.equal(h.menuButton.disabled,false);
 assert.equal(h.applyButton.textContent,'Try again');assert.match(h.noticeLabel.textContent,/reach your Mac|offline|connection/i);
 assert.equal(h.nodes.get('#toast').textContent,h.noticeLabel.textContent);
 assert.deepEqual(h.initial,h.original);
 h.network.fails=false;click(h,h.applyButton);await flushClicks();
 assert.equal(h.fetches.length,before+4,'Retry checks release, document and assets');
 assert.equal(h.navigation.length,1);assert.deepEqual(h.initial,h.original);
});

test('a real blocked Update now click preserves the draft and exposes retry guidance',async()=>{
 const h=harness({realUpdates:true,hash:'#plan'});await flushClicks();h.network.version='20990101-next';
 h.window.WorkoutPlanningUI.beforeLeave=async()=>false;
 click(h,h.applyButton);await flushClicks();
 assert.deepEqual(h.navigation,[]);assert.equal(h.nodes.get('#app-update').hidden,false);
 assert.equal(h.applyButton.disabled,false);assert.equal(h.menuButton.disabled,false);assert.equal(h.applyButton.textContent,'Try again');
 assert.ok(h.noticeLabel.textContent.length>0,'A refused save guard must explain how to retry');
 assert.deepEqual(h.initial,h.original);
});

test('manual Update App still performs a fresh navigation even when the server release is current',async()=>{
 const h=harness({realUpdates:true,hash:'#plan'});await flushClicks();
 const before=h.fetches.length;click(h,h.menuButton);await flushClicks();
 assert.equal(h.fetches.length,before+3);assert.equal(h.navigation.length,1);
 const opened=new URL(h.navigation[0],'https://workout.test');assert.equal(opened.pathname,'/api/open-workout');
 assert.equal(opened.searchParams.get('release'),RELEASE);assert(opened.searchParams.get('reload'));assert.equal(opened.hash,'#plan');
 assert.deepEqual(h.initial,h.original);
});
