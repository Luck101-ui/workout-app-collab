/* Frontend regression fixtures; no browser, network or production data access. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');
const copy=x=>JSON.parse(JSON.stringify(x));
function harness(initial={exercises:[],templates:[],sessions:[]}){
 const nodes=new Map(), events={};
 function node(){return {innerHTML:'',textContent:'',dataset:{},classList:{add(){},remove(){},toggle(){}},focus(){},remove(){},setAttribute(){},addEventListener(){},matches(){return false;},querySelectorAll(){return[];}};}
 const document={activeElement:null,visibilityState:'visible',body:node(),querySelector(s){if(['#app','#modal-root','#toast'].includes(s)){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s);}return null;},querySelectorAll(){return[];},addEventListener(k,fn){(events[k]??=[]).push(fn);}};
 const storage=new Map();
 const context={console,structuredClone,crypto:webcrypto,Date,Intl,Set,Map,Number,String,Object,Array,Promise,Math,JSON,document,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},navigator:{},setTimeout:()=>0,clearTimeout(){},setInterval(){},FormData:class{constructor(f){this.values=f.values;}get(k){return this.values[k]??null;}},window:{addEventListener(){},scrollTo(){}}};
 vm.createContext(context);
 let source=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/app.js','utf8');
 const ending=/boot\(\);\n\}\)\(\);\s*$/;
 assert(ending.test(source),'Unable to expose frontend fixture hooks');
 source=source.replace(ending,`window.fixture={state, openEditor, beginPlannedWorkout, plannedTargetMarkup, renderStart, renderEditor, renderExerciseCard, renderBottom, renderHistory, freshInstances, beginWorkout, doAction, submitForm, prepareForAppUpdate, newSet, formatSet, effortLabel, openEffort, modalMarkup, exerciseDetail, configure(s){store=s;state.store=s.getState();}};\n})();`);
 vm.runInContext(source,context);
 context.window.WorkoutPlanner=require('../static/planner.js');
 const t=context.window.fixture;let data={plans:[],phases:[],...copy(initial),pending:0,online:true,syncing:false,error:'',conflict:null};const writes=[];
 const store={getState:()=>data,save:async(kind,entity)=>{const key={exercise:'exercises',session:'sessions',template:'templates'}[kind];const current=data[key].find(x=>x.id===entity.id);assert.equal(entity.version,current?.version||0,'stale version passed to store');const saved={...copy(entity),version:(current?.version||0)+1,updated_at:new Date().toISOString()};data[key]=data[key].filter(x=>x.id!==entity.id).concat([saved]);writes.push({kind,entity:copy(saved)});t.state.store=data;return saved;}};
 t.configure(store);
 return {t,writes,get data(){return data;},events,context};
}
function instance(){return {id:'instance-one',exercise_id:'bench',name:'Bench & Press',body_part:'Chest',category:'Barbell',measurement:'weight_reps',notes:'Keep elbows comfortable <cue>',rest_seconds:90,superset_id:null,sets:[1,2,3].map((v)=>({id:'set-'+v,type:v===1?'warmup':'normal',weight:v*20,reps:10-v,duration:null,distance:null,completed:v===2,completed_at:v===2?'2026-11-21T10:01:00.000Z':null}))};}
function session(){return {id:'session-one',name:'Existing Workout',notes:'Existing workout note & cue',template_id:null,status:'active',started_at:'2026-11-21T10:00:00.000Z',ended_at:null,exercises:[instance()],version:1};}
function template(){return {id:'template-one',name:'Existing Routine',folder:'Strength',notes:'Plan note',archived:false,exercises:[{...instance(),sets:instance().sets.map(s=>({...s,completed:false,completed_at:null}))}],version:1};}
function exercise(){return {id:'bench',name:'Bench & Press',body_part:'Chest',category:'Barbell',measurement:'weight_reps',notes:'Library note',archived:false,version:1};}
function effortSession(){const s=session();s.exercises[0].sets[0].effort={scale:'rpe',value:9.5};s.exercises[0].sets[0].target_effort={scale:'rir',value:2};return s;}
function open(h,field='effort'){h.t.openEditor('session',h.data.sessions[0]);h.t.openEffort('instance-one','set-1',field);}
function select(h,value){return h.t.doAction('effort-preset',{dataset:{value:String(value)}});}
function save(h,value){return h.t.submitForm({id:'effort-form',values:{effort_value:String(value)}});}

function dayPlan(){const e=instance();e.muscle_roles=[{muscle:'chest',role:'direct'},{muscle:'triceps',role:'assisting'}];e.sets=e.sets.slice(1).map(s=>({...s,completed:false,completed_at:null,target_effort:{scale:'rir',value:2},target_reps:{min:8,max:12},effort:null}));return {id:'plan-2026-11-23',date:'2026-11-23',time:'18:00',utc_offset_minutes:480,name:'Monday plan',notes:'Original cue',archived:false,exercises:[e],version:1};}
test('starting a day uses existing logger, empty actuals and independent original targets',async()=>{
 const plan=dayPlan(),h=harness({exercises:[exercise()],templates:[],sessions:[],plans:[plan],phases:[]});
 await h.t.beginPlannedWorkout(plan);
 const saved=h.data.sessions[0],set=saved.exercises[0].sets[0];
 assert.equal(saved.source_plan_id,plan.id);assert.equal(set.weight,null);assert.equal(set.reps,null);assert.equal(set.completed,false);assert.equal(set.effort,null);assert.deepEqual(set.target_effort,{scale:'rir',value:2});
 assert.equal(h.t.state.editor.kind,'session');
 assert(h.t.renderEditor().includes('Planned: 40 kg · 8–12 reps · RIR 2'));
 plan.exercises[0].sets[0].weight=999;plan.exercises[0].sets[0].target_effort.value=9;
 assert.equal(saved.plan_snapshot.plan.exercises[0].sets[0].weight,40);assert.equal(saved.plan_snapshot.plan.exercises[0].sets[0].target_effort.value,2);
 const input=h.events.input[0];h.t.state.editor.entity.exercises[0].sets[0].reps=10;h.t.state.editor.entity.exercises[0].sets[0].weight=42;
 await h.t.doAction('toggle-set',{dataset:{exId:'instance-one',setId:'set-2'},closest:()=>({querySelectorAll:()=>[]})});
 const recorded=h.data.sessions[0];assert.equal(recorded.exercises[0].sets[0].completed,true);assert.equal(recorded.plan_snapshot.plan.exercises[0].sets[0].weight,40);
});
test('starting a plan cannot replace another active workout or duplicate a completed occurrence',async()=>{
 const plan=dayPlan(),current=session(),h=harness({exercises:[],templates:[],sessions:[current],plans:[plan]});
 await h.t.beginPlannedWorkout(plan);assert.equal(h.writes.length,0);assert.equal(h.t.state.editor.entity.id,current.id);
 current.status='completed';current.ended_at='2026-11-21T11:00:00Z';current.source_plan_id=plan.id;
 const done=harness({exercises:[],templates:[],sessions:[current],plans:[plan]});await done.t.beginPlannedWorkout(plan);
 assert.equal(done.writes.length,0);assert.equal(done.t.state.editor.readonly,true);
});
test('finishing planned workout logs checked sets only and retains target snapshot',async()=>{
 const plan=dayPlan(),h=harness({exercises:[exercise()],templates:[],sessions:[],plans:[plan]});await h.t.beginPlannedWorkout(plan);
 const ed=h.t.state.editor.entity;ed.exercises[0].sets[0].weight=40;ed.exercises[0].sets[0].reps=9;
 await h.t.doAction('toggle-set',{dataset:{exId:'instance-one',setId:'set-2'},closest:()=>({querySelectorAll:()=>[]})});
 await h.t.submitForm({id:'finish-form',values:{name:'Monday done'}});
 const done=h.data.sessions[0];assert.equal(done.status,'completed');assert.equal(done.exercises[0].sets.filter(s=>s.completed).length,1);assert.equal(done.exercises[0].sets[1].completed,false);assert.equal(done.plan_snapshot.plan.name,'Monday plan');
 assert.equal(h.data.templates.length,0);assert.equal(h.data.plans[0].name,'Monday plan');
});
test('app update invokes planning draft and local save guard before reload',async()=>{
 const h=harness();h.context.window.WorkoutPlanningUI={beforeLeave:async()=>{throw Error('Unsaved plan');}};
 await assert.rejects(h.t.prepareForAppUpdate(),/Unsaved plan/);
});
test('a refused planning draft guard prevents navigation and applying an update',async()=>{
 const h=harness();h.context.window.WorkoutPlanningUI={beforeLeave:async()=>false};
 await h.t.doAction('tab',{dataset:{tab:'history'}});assert.equal(h.t.state.tab,'start');
 assert.equal(await h.t.prepareForAppUpdate(),false);
});
