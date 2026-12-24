/* Frontend regression fixtures; no browser, network or production data access. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');
const copy=x=>JSON.parse(JSON.stringify(x));
function harness(initial={exercises:[],templates:[],sessions:[]}){
 const nodes=new Map(), events={};
 function node(){return {childNodes:[],append(){},insertAdjacentHTML(){},querySelector(){return null;},innerHTML:'',textContent:'',dataset:{},classList:{add(){},remove(){},toggle(){}},focus(){},remove(){},setAttribute(){},addEventListener(){},matches(){return false;},querySelectorAll(){return[];}};}
 const document={createElement:()=>({content:node()}),getElementById:()=>null,documentElement:node(),activeElement:null,visibilityState:'visible',body:node(),querySelector(s){if(['#app','#modal-root','#toast','.active-workout'].includes(s)){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s);}return null;},querySelectorAll(){return[];},addEventListener(k,fn){(events[k]??=[]).push(fn);}};
 const storage=new Map();
 const context={console,structuredClone,crypto:webcrypto,Date,Intl,Set,Map,Number,String,Object,Array,Promise,Math,JSON,document,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},navigator:{},setTimeout:()=>0,clearTimeout(){},setInterval(){},FormData:class{constructor(f){this.values=f.values;}get(k){return this.values[k]??null;}},window:{addEventListener(){},scrollTo(){}}};
 context.window.WorkoutImportUI={banner:()=>'',markup:()=>null,handleAction(){}};
 context.window.WorkoutElementHelp={init(){},decorate(){},compact:html=>html,buttonMarkup(){return ''}};context.window.WorkoutLibraryBrowser={init(){},afterRender(){},handleAction(){},markup(){return null;}};context.window.WorkoutOnboarding={init(){},handleAction(){},markup(){return null;}};
 for(const name of ['WorkoutProfileWidgets','WorkoutDashboardMerge','WorkoutDashboardPresets','WorkoutDashboardBrowser','WorkoutAccounts','WorkoutFlourishes','WorkoutFlourishStudio'])
  context.window[name]={init(){},layoutControls(){},syncCharts(){},sync(){},normalize:v=>v,subscribe(){},afterRender(){},handleAction(){},markup(){return null;}};
 context.window.WorkoutReorder={register(){},handle:()=>""};context.window.WorkoutGestures={capture(el){return el===nodes.get('#modal-root')?{content:node()}:null;},restore(){},reset(){},configure(){},show(){}};
 context.window.WorkoutAppIcons={apply(){},normalize:v=>v,valid(){return true;}};
 context.window.WorkoutMotion={tabBusy:()=>false,cancelTab(){},cancelDashboardEdit(){},configure(){},reset(){},enter(){},settle(){},bindHeader(){},dismiss:(layer,commit)=>commit()};
 context.window.WorkoutAppearance={defaults:{},normalize:()=>({}),apply(){}};
 context.window.WorkoutMapping=require('../static/mapping.js');
 context.window.WorkoutClassification=require('../static/classification.js');
 vm.createContext(context);
 for(const file of ['tracking.js','dashboard.js','anatomy-settings.js','exercise-details.js'])vm.runInContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/'+file,'utf8'),context);

 let source=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/app.js','utf8');
 const ending=/boot\(\);\n\}\)\(\);\s*$/;
 assert(ending.test(source),'Unable to expose frontend fixture hooks');
 source=source.replace(ending,`window.fixture={state, openEditor, renderEditor, renderExerciseCard, renderBottom, renderHistory, freshInstances, beginWorkout, doAction, submitForm, prepareForAppUpdate, newSet, formatSet, effortLabel, openEffort, modalMarkup, exerciseDetail, configure(s){store=s;state.store=s.getState();}};\n})();`);
 vm.runInContext(source,context);
 const t=context.window.fixture;let data={...copy(initial),pending:0,online:true,syncing:false,error:'',conflict:null};const writes=[];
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
test('new and cloned sets clear actual effort while copying independent targets',()=>{
 const h=harness(),source=effortSession().exercises[0].sets[0],fresh=h.t.newSet(source);
 assert.equal(fresh.effort,null);assert.deepEqual(copy(fresh.target_effort),source.target_effort);assert.notEqual(fresh.target_effort,source.target_effort);assert.equal(fresh.completed,false);assert.equal(fresh.weight,20);assert.equal(source.effort.value,9.5);
 const cloned=h.t.freshInstances(effortSession().exercises);assert.equal(cloned[0].sets[0].effort,null);assert.deepEqual(copy(cloned[0].sets[0].target_effort),source.target_effort);
});
test('previous values and exercise history show the entered scale, including zero RIR',()=>{
 const record=effortSession();record.status='completed';record.ended_at='2026-11-21T11:00:00Z';record.exercises[0].sets[0].completed=true;
 const h=harness({exercises:[exercise()],templates:[],sessions:[record]});const first=record.exercises[0].sets[0];
 assert.equal(h.t.formatSet(first,'weight_reps'),'20 kg × 9 @ 9.5 RPE');assert(h.t.exerciseDetail({id:'bench',tab:'history'}).includes('@ 9.5 RPE'));
 first.effort={scale:'rir',value:0};assert.equal(h.t.formatSet(first,'reps'),'9 reps @ 0 RIR');first.effort=null;assert(!h.t.formatSet(first,'weight_reps').includes('RIR'));
});
test('separate logged and target edits preserve the other value and set data',async()=>{
 const h=harness({exercises:[exercise()],templates:[],sessions:[session()]});open(h);const before=copy(h.data.sessions[0].exercises[0].sets[0]);
 await select(h,8.5);await save(h,8.5);h.t.openEffort('instance-one','set-1','target_effort');await h.t.doAction('effort-scale',{dataset:{scale:'rir'}});await select(h,2);await save(h,2);
 const saved=h.data.sessions[0].exercises[0].sets[0];assert.deepEqual(saved.effort,{scale:'rpe',value:8.5});assert.deepEqual(saved.target_effort,{scale:'rir',value:2});for(const key of Object.keys(before))assert.deepEqual(saved[key],before[key]);
});
test('changing scale never converts or persists a rating until a new value is chosen',async()=>{
 const h=harness({exercises:[exercise()],templates:[],sessions:[effortSession()]});open(h);
 await h.t.doAction('effort-scale',{dataset:{scale:'rir'}});assert.equal(h.t.state.modal.drafts.effort.value,'');assert.equal(h.data.sessions[0].exercises[0].sets[0].effort.value,9.5);
 await assert.rejects(save(h,''),/Choose RIR/);assert.equal(h.writes.length,0);
 await select(h,1.5);await save(h,1.5);assert.deepEqual(h.data.sessions[0].exercises[0].sets[0].effort,{scale:'rir',value:1.5});
});
test('clear removes only the selected rating and retains its planned target',async()=>{
 const h=harness({exercises:[exercise()],templates:[],sessions:[effortSession()]});open(h);await h.t.doAction('effort-clear',{dataset:{}});await save(h,'');
 const saved=h.data.sessions[0].exercises[0].sets[0];assert.equal(saved.effort,null);assert.deepEqual(saved.target_effort,{scale:'rir',value:2});
});
test('invalid RPE/RIR values are rejected before any local save',async()=>{
 for(const [scale,value] of [['rpe','0'],['rpe','10.5'],['rpe','7.2'],['rir','-0.5'],['rir','11'],['rir','nope']]){
  const h=harness({exercises:[exercise()],templates:[],sessions:[session()]});open(h);h.t.state.modal.drafts.effort.scale=scale;
  await assert.rejects(save(h,value),/Choose/);assert.equal(h.writes.length,0);
 }
});
test('templates expose target only and starting one never fabricates logged effort',async()=>{
 const plan=template();plan.exercises[0].sets[0].target_effort={scale:'rpe',value:8};const h=harness({exercises:[exercise()],templates:[plan],sessions:[]});h.t.openEditor('template',h.data.templates[0]);h.t.openEffort('instance-one','set-1','effort');
 assert.equal(h.t.state.modal.field,'target_effort');assert(!h.t.modalMarkup(h.t.state.modal).includes('data-effort-field="effort"'));await select(h,7.5);await save(h,7.5);
 assert.equal(h.data.templates[0].exercises[0].sets[0].effort,null);await h.t.beginWorkout(h.data.templates[0]);const set=h.data.sessions[0].exercises[0].sets[0];assert.equal(set.effort,null);assert.deepEqual(set.target_effort,{scale:'rpe',value:7.5});
});
test('Add Set and Save as Template keep the original log but clear copied actual effort',async()=>{
 const h=harness({exercises:[exercise()],templates:[],sessions:[effortSession()]});h.t.openEditor('session',h.data.sessions[0]);h.t.state.editor.entity.exercises[0].sets=h.t.state.editor.entity.exercises[0].sets.slice(0,1);
 await h.t.doAction('add-set',{dataset:{exId:'instance-one'}});assert.equal(h.data.sessions[0].exercises[0].sets[1].effort,null);assert.deepEqual(h.data.sessions[0].exercises[0].sets[1].target_effort,{scale:'rir',value:2});
 await h.t.doAction('save-as-template',{dataset:{}});assert(h.data.templates[0].exercises[0].sets.every(s=>s.effort===null));assert.equal(h.data.sessions[0].exercises[0].sets[0].effort.value,9.5);
});
test('Finish update-all preserves completed effort in history and only targets in routine',async()=>{
 const plan=template(),record={...effortSession(),template_id:plan.id},h=harness({exercises:[exercise()],templates:[plan],sessions:[record]});h.t.openEditor('session',h.data.sessions[0]);
 await h.t.submitForm({id:'finish-form',values:{name:'Finished',template_action:'all'}});assert.equal(h.data.sessions[0].exercises[0].sets[0].effort.value,9.5);assert.equal(h.data.templates[0].exercises[0].sets[0].effort,null);assert.deepEqual(h.data.templates[0].exercises[0].sets[0].target_effort,{scale:'rir',value:2});
});
test('blank sets offer an inline effort control and effort remains available in set options',async()=>{
 const h=harness({exercises:[exercise()],templates:[],sessions:[session()]});h.t.openEditor('session',h.data.sessions[0]);const markup=h.t.renderEditor();assert.equal((markup.match(/empty-effort/g)||[]).length,3);
 const css=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/effort.css','utf8');assert(css.includes('.set-effort.empty-effort{display:flex}'));assert(markup.includes('effort-column-heading'));
 await h.t.doAction('set-options',{dataset:{exId:'instance-one',setId:'set-1'}});assert(h.t.modalMarkup(h.t.state.modal).includes('Effort · Not set'));
});
test('read-only workout shows logged and target badges without editable effort controls',()=>{
 const record=effortSession();record.status='completed';record.ended_at='2026-11-21T11:00:00Z';const h=harness({exercises:[exercise()],templates:[],sessions:[record]});h.t.openEditor('session',h.data.sessions[0],true);
 const markup=h.t.renderEditor();assert(markup.includes('RPE 9.5'));assert(markup.includes('Target RIR 2'));assert(!markup.includes('data-action="set-effort"'));h.t.openEffort('instance-one','set-1');assert.equal(h.t.state.modal,null);
});
test('uncertain effort works for both scales, remains separate from targets, and can be replaced or cleared',async()=>{
 for(const scale of ['rir','rpe']){const h=harness({exercises:[exercise()],templates:[],sessions:[effortSession()]});open(h);await h.t.doAction('effort-scale',{dataset:{scale}});await h.t.doAction('effort-uncertain',{dataset:{}});await save(h,'');let set=h.data.sessions[0].exercises[0].sets[0];assert.deepEqual(set.effort,{scale,value:null,status:'uncertain'});assert.deepEqual(set.target_effort,{scale:'rir',value:2});assert.equal(h.t.effortLabel(set.effort),scale.toUpperCase()+' ?');assert(h.t.formatSet(set,'weight_reps').includes('Unsure'));assert.equal(h.t.newSet(set).effort,null);
 open(h);assert(h.t.state.modal.drafts.effort.uncertain);assert(h.t.modalMarkup(h.t.state.modal).includes('Unsure selected'));await select(h,3);await save(h,3);assert.deepEqual(h.data.sessions[0].exercises[0].sets[0].effort,{scale,value:3});open(h);await h.t.doAction('effort-uncertain',{dataset:{}});await h.t.doAction('effort-clear',{dataset:{}});await save(h,'');assert.equal(h.data.sessions[0].exercises[0].sets[0].effort,null);
 open(h,'target_effort');assert(!h.t.modalMarkup(h.t.state.modal).includes('data-action="effort-uncertain"'));}
});

test('tempo follows copied sets and template instances without copying logged effort',()=>{const h=harness(),s={...instance().sets[0],tempo:'3-1-X-0',effort:{scale:'rpe',value:8}};assert.equal(h.t.newSet(s).tempo,s.tempo);assert.equal(h.t.newSet(s).effort,null);assert.equal(h.t.freshInstances([{...instance(),sets:[s]}])[0].sets[0].tempo,s.tempo);});

test('execution focus saves independently, survives copy/template/history, and cancels drafts',async()=>{
 const record=effortSession();record.exercises[0].sets[0].tempo='3-1-X-0';const h=harness({exercises:[exercise()],templates:[],sessions:[record]});h.t.openEditor('session',h.data.sessions[0]);
 await h.t.doAction('set-options',{dataset:{exId:'instance-one',setId:'set-1'}});const options=h.t.modalMarkup(h.t.state.modal);assert(options.includes('Execution focus · Not set'));
 await h.t.doAction('set-execution',{dataset:{exId:'instance-one',setId:'set-1'}});assert.equal(h.t.state.modal.type,'execution');assert(h.t.modalMarkup(h.t.state.modal).includes('Lengthened partials'));
 await h.t.submitForm({id:'execution-form',values:{execution_range:'lengthened_partial',execution_pattern:'pulses',execution_control:'strict',execution_note:'Triceps <cue>'}});
 const saved=h.data.sessions[0].exercises[0].sets[0],cue={range:'lengthened_partial',pulses:true,control:'strict',note:'Triceps <cue>'};assert.deepEqual(saved.execution_focus,cue);assert.equal(saved.tempo,'3-1-X-0');assert.deepEqual(saved.effort,{scale:'rpe',value:9.5});assert.equal(h.t.state.modal.type,'set-options');
 // Editable rows keep execution in the controls. History shows the escaped note.
 assert(!h.t.renderEditor().includes('set-execution-summary'));
 h.t.state.editor.readonly=true;
 assert(h.t.renderEditor().includes('Triceps &lt;cue&gt;'));
 h.t.state.editor.readonly=false;
 assert(h.t.formatSet(saved,'weight_reps').includes('Lengthened partials'));const added=h.t.newSet(saved);assert.deepEqual(copy(added.execution_focus),cue);assert.notEqual(added.execution_focus,saved.execution_focus);
 await h.t.doAction('save-as-template',{dataset:{}});assert.deepEqual(h.data.templates[0].exercises[0].sets[0].execution_focus,cue);
 await h.t.doAction('set-execution',{dataset:{exId:'instance-one',setId:'set-1'}});await assert.rejects(h.t.submitForm({id:'execution-form',values:{execution_range:'full',execution_pattern:'pulses'}}),/partial range/);assert.deepEqual(h.data.sessions[0].exercises[0].sets[0].execution_focus,cue);
 await h.t.doAction('close-modal',{dataset:{}});assert.deepEqual(h.data.sessions[0].exercises[0].sets[0].execution_focus,cue);
 await h.t.doAction('set-execution',{dataset:{exId:'instance-one',setId:'set-1'}});await h.t.submitForm({id:'execution-form',values:{}});assert.equal(h.data.sessions[0].exercises[0].sets[0].execution_focus,null);assert.equal(h.data.sessions[0].exercises[0].sets[0].tempo,'3-1-X-0');
});
test('read-only execution shows history without allowing edits',async()=>{
 const record=session();record.exercises[0].sets[0].execution_focus={range:'shortened_partial',pulses:false,control:null,note:''};record.status='completed';record.ended_at='2026-11-21T11:00:00Z';const h=harness({exercises:[exercise()],templates:[],sessions:[record]});h.t.openEditor('session',h.data.sessions[0],true);assert(h.t.renderEditor().includes('Shortened partials'));await h.t.doAction('set-execution',{dataset:{exId:'instance-one',setId:'set-1'}});assert.equal(h.t.state.modal,null);assert.equal(h.writes.length,0);
});
