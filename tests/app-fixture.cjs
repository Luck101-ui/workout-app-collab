/* Frontend regression fixtures; no browser, network or production data access. */
'use strict';
const {parseHTML}=require('linkedom');
const assert=require('node:assert/strict');
const path=require('node:path');
const vm=require('node:vm');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');
const copy=x=>JSON.parse(JSON.stringify(x));
function appDocument() {
 const {document}=parseHTML('<html><head></head><body><div id="app"></div><div id="modal-root"></div><div id="toast"></div></body></html>');
 return document;
}
// Load application code for the behaviours under test. Keep account, device,
// animation and other unrelated UI integrations local to each fixture.
function installAppDependencies(context) {
 const w=context.window, doc=context.document;
 const {Event,CustomEvent,MutationObserver}=doc.defaultView;
 // Synthetic DOM events and deterministic geometry. Real layout is covered in Chrome.
 Object.assign(context,{MutationObserver,Event,CustomEvent,URL,URLSearchParams,requestAnimationFrame:()=>0,cancelAnimationFrame(){},
  ResizeObserver:class{observe(){} disconnect(){}},innerWidth:390,innerHeight:844,CSS:{escape:String},getComputedStyle:()=>({transform:'none',gridTemplateColumns:'1fr',getPropertyValue:()=>''}),DOMMatrix:class{m42=0;}});
 w.matchMedia=()=>({matches:false,addEventListener(){}});
 w.scrollBy=()=>{};
 for(const file of ['ui-contracts','ui-components','time-periods','widget-editor','train-together','tracking','set-keypad','dashboard','appearance',
                     'anatomy-settings','exercise-identity','classification','disciplines','group-proposals','setup-context','mapping','taxonomy',
                     'planner','exercise-details','setup-application','setup-preview','manual-data','subscriptions']){
  const fileName=path.resolve(__dirname,'../static',file+'.js');
  vm.runInContext(fs.readFileSync(fileName,'utf8'),context,{filename:file+'.js'});
 }
 w.WorkoutTogether.init({activeSession:()=>null},{live:()=>null});
 w.WorkoutStartup={stylesReady:Promise.resolve(),ready(){},dismiss(){}};
 w.WorkoutLibraryBrowser={init(){},afterRender(){},handleAction(){},markup(){return null;}};
 w.WorkoutImportUI={init(){},banner:()=>'',markup:()=>null,handleAction(){}};
 w.WorkoutAccounts={init(){},ready(){},mounted(){}};
 w.WorkoutAskAxo={init(){},mounted(){},handle(){}};
 w.WorkoutFlourishes={init(){},subscribe(){},normalize:v=>v};
 w.WorkoutFlourishStudio={sync(){},init(){}};
 w.WorkoutGroupsUI={dashboardFocus:()=>null,goalFocusPanel:()=>'',goalExercisePanel:()=>'',
   init(){},enabled:()=>false,resetDescription(){},syncSocialUnderline(){},syncSocialContent(){},
   cancelSocialContent(){},handleAction(){},modalMarkup(){},submit(){},reconcile(){},finishAudience(){},prepareFinish(){}};
 w.WorkoutProfileUI={init(){},handleAction(){},modalMarkup(){},submit(){}};
 for(const name of ['WorkoutOnboarding','WorkoutDashboardPresets','WorkoutDashboardBrowser',
                    'WorkoutFocusWidgets','WorkoutAdaptiveUI','WorkoutSplitLibrary','WorkoutMappingUI'])
  w[name]={init(){},afterRender(){},handleAction(){},markup(){return null;}};
 for(const name of ['WorkoutAvatars','WorkoutContactPhotos','WorkoutFriendProfile','WorkoutSocialDemo',
                    'WorkoutProfile','WorkoutGroupsStore','WorkoutGroups'])w[name]={};
 w.WorkoutAdaptiveUI.action=()=>false;
 w.WorkoutAdaptiveUI.submit=()=>false;
 w.WorkoutFocusWidgets.modal=()=>null;
 w.WorkoutBasicAnalyticsUI={renderDialog:()=>''};
 w.WorkoutCoreAnalytics={layoutWeeklyCharts(){}};
 w.WorkoutReorder={register(){},handle:()=>''};
 w.WorkoutGestures={capture(el){return el===doc.querySelector('#modal-root')?{content:doc.createDocumentFragment()}:null;},restore(){},reset(){},configure(){},show(){},busy:()=>false};
 w.WorkoutAppIcons={apply(){},normalize:v=>v,valid:()=>true,launchChoice:()=>null};
 w.WorkoutProfileWidgets={afterRender(){},layoutControls(){return '';},syncCharts(){}};
 w.WorkoutMotion={cancelDismiss(){},navigatePage:(direction,change)=>change(),endTab(){},tabState:()=>null,changingPage:()=>false,tabBusy:()=>false,sheetBusy:()=>false,cancelTab(){},cancelDashboardEdit(){},configure(){},reset(){},enter(){},settle(){},bindHeader(){},dismiss:(layer,commit)=>commit()};
}
function harness(initial={exercises:[],templates:[],sessions:[]}){
 const document=appDocument();
 const storage=new Map();
 const context={console,structuredClone,crypto:webcrypto,document,
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  navigator:{},setTimeout:()=>0,clearTimeout(){},setInterval(){},
  FormData:class{
   constructor(form){this.values=form.values;}
   has(k){return k in this.values;}
   get(k){return this.values[k]??null;}
  },
  window:{addEventListener(){},scrollTo(){}}
 };
 vm.createContext(context);
 installAppDependencies(context);
 vm.runInContext(fs.readFileSync(require.resolve('../static/store.js'),'utf8'),context);
 let source=fs.readFileSync(path.resolve(__dirname,'../static/app.js'),'utf8');
 const ending=/boot\(\);\n\}\)\(\);\s*$/;
 assert(ending.test(source),'Unable to expose frontend fixture hooks');
 source=source.replace(ending,`window.fixture={state, openEditor, beginPlannedWorkout, renderEditor, freshInstances, beginWorkout, doAction, submitForm, prepareForAppUpdate, newSet, formatSet, effortLabel, keypadContext, modalMarkup, exerciseDetail, configure(s){store=s;state.store=s.getState();}};\n})();`);
 vm.runInContext(source,context,{filename:'app.js'});
 const t=context.window.fixture;
 const data={plans:[],phases:[],weekly_plans:[],...copy(initial),pending:0,online:true,syncing:false,error:'',conflict:null};
 const writes=[];
 const store={
  deletedWorkouts:context.window.WorkoutStore.deletedWorkouts,
  getState:()=>data,
  async save(kind,entity){
   const key={exercise:'exercises',session:'sessions',template:'templates'}[kind];
   const current=data[key].find(x=>x.id===entity.id);
   assert.equal(entity.version,current?.version||0,'stale version passed to store');
   const saved={...copy(entity),version:(current?.version||0)+1,updated_at:new Date().toISOString()};
   data[key]=data[key].filter(x=>x.id!==entity.id).concat([saved]);
   writes.push({kind,entity:copy(saved)});
   t.state.store=data;
   return saved;
  }
 };
 t.configure(store);
 function input(selector,value){
  const el=document.querySelector(selector);
  assert(el,selector);
  el.value=value;
  el.dispatchEvent(new context.Event('input',{bubbles:true}));
  return t.state.editor.chain;
 }
 return {t,writes,data,context,input,document};
}
function instance(){return {id:'instance-one',exercise_id:'bench',name:'Bench & Press',body_part:'Chest',category:'Barbell',measurement:'weight_reps',muscle_attribution:null,notes:'Keep elbows comfortable <cue>',rest_seconds:90,superset_id:null,sets:[1,2,3].map((v)=>({id:'set-'+v,type:v===1?'warmup':'normal',muscle_attribution:null,weight:v*20,reps:10-v,duration:null,distance:null,completed:v===2,completed_at:v===2?'2026-11-21T10:01:00.000Z':null}))};}
function session(){return {id:'session-one',name:'Existing Workout',notes:'Existing workout note & cue',template_id:null,status:'active',started_at:'2026-11-21T10:00:00.000Z',ended_at:null,exercises:[instance()],version:1};}
function template(){return {id:'template-one',name:'Existing Routine',folder:'Strength',notes:'Plan note',archived:false,exercises:[{...instance(),sets:instance().sets.map(s=>({...s,effort:null,completed:false,completed_at:null}))}],version:1};}
function exercise(){return {id:'bench',name:'Bench & Press',body_part:'Chest',category:'Barbell',measurement:'weight_reps',notes:'Library note',archived:false,version:1};}
module.exports={appDocument,installAppDependencies,harness,copy,instance,session,template,exercise};
