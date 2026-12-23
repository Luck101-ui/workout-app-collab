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
 source=source.replace(ending,`window.fixture={state, openEditor, renderEditor, renderExerciseCard, renderBottom, renderHistory, freshInstances, beginWorkout, doAction, submitForm, prepareForAppUpdate, configure(s){store=s;state.store=s.getState();}};\n})();`);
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
test('compact rendering retains all existing notes, set counts, values and completion metadata',()=>{
 const record=session(),h=harness({exercises:[exercise()],templates:[],sessions:[record]});h.t.openEditor('session',h.data.sessions[0]);const before=copy(h.t.state.editor.entity);const markup=h.t.renderEditor();
 assert.deepEqual(copy(h.t.state.editor.entity),before);assert.equal(h.writes.length,0);assert(markup.includes('Existing workout note &amp; cue'));assert(markup.includes('Keep elbows comfortable &lt;cue&gt;'));assert.equal((markup.match(/data-set-field="weight"/g)||[]).length,3);assert(markup.includes('Uncomplete set 2'));assert.equal(h.data.sessions[0].exercises[0].sets[1].completed_at,'2026-11-21T10:01:00.000Z');
});
test('starting an existing three-set template keeps its plan and historical workout independent',async()=>{
 const plan=template(),history={...session(),id:'past',status:'completed',ended_at:'2026-11-21T11:00:00.000Z'};const h=harness({exercises:[exercise()],templates:[plan],sessions:[history]});const before=copy(h.data);
 await h.t.beginWorkout(h.data.templates[0]);const started=h.data.sessions.find(s=>s.status==='active');assert(started);assert.equal(started.exercises[0].sets.length,3);assert.deepEqual(copy(h.data.templates[0]),before.templates[0]);assert.deepEqual(copy(h.data.sessions.find(s=>s.id==='past')),before.sessions[0]);assert.notEqual(started.exercises[0].id,plan.exercises[0].id);assert.notEqual(started.exercises[0].sets[0].id,plan.exercises[0].sets[0].id);assert(started.exercises[0].sets.every(s=>!s.completed&&s.completed_at===null));assert.equal(started.notes,'Plan note');
});
test('Add Set appends one independent row without altering existing rows or notes',async()=>{
 const h=harness({exercises:[exercise()],templates:[],sessions:[session()]});h.t.openEditor('session',h.data.sessions[0]);const previous=copy(h.data.sessions[0]);
 await h.t.doAction('add-set',{dataset:{exId:'instance-one'}});const saved=h.data.sessions[0],sets=saved.exercises[0].sets;assert.equal(sets.length,4);assert.deepEqual(copy(sets.slice(0,3)),previous.exercises[0].sets);assert.notEqual(sets[3].id,sets[2].id);assert.equal(sets[3].weight,60);assert.equal(sets[3].completed,false);assert.equal(saved.notes,previous.notes);assert.equal(saved.exercises[0].notes,previous.exercises[0].notes);
});
test('changing rest duration changes only rest metadata and version',async()=>{
 const h=harness({exercises:[exercise()],templates:[],sessions:[session()]});h.t.openEditor('session',h.data.sessions[0]);const before=copy(h.data.sessions[0]);h.t.state.modal={type:'rest',exId:'instance-one'};
 await h.t.submitForm({id:'rest-form',values:{seconds:'120'}});const saved=h.data.sessions[0];assert.equal(saved.exercises[0].rest_seconds,120);assert.deepEqual(copy(saved.exercises[0].sets),before.exercises[0].sets);assert.equal(saved.exercises[0].notes,before.exercises[0].notes);assert.equal(saved.notes,before.notes);
});
test('note edits persist through the normal input handler without changing set values',async()=>{
 const h=harness({exercises:[exercise()],templates:[],sessions:[session()]});h.t.openEditor('session',h.data.sessions[0]);const before=copy(h.data.sessions[0].exercises[0].sets);
 const input=h.events.input[0];input({target:{dataset:{editorField:'notes'},value:'Updated workout note'}});await h.t.state.editor.chain;
 input({target:{dataset:{exerciseField:'notes',exId:'instance-one'},value:'Updated exercise note'}});await h.t.state.editor.chain;
 assert.equal(h.data.sessions[0].notes,'Updated workout note');assert.equal(h.data.sessions[0].exercises[0].notes,'Updated exercise note');assert.deepEqual(copy(h.data.sessions[0].exercises[0].sets),before);
});
test('Finish keeps notes and complete/incomplete rows; Keep Original leaves routine unchanged',async()=>{
 const plan=template(),record={...session(),template_id:plan.id},h=harness({exercises:[exercise()],templates:[plan],sessions:[record]});h.t.openEditor('session',h.data.sessions[0]);const before=copy(h.data);
 await h.t.submitForm({id:'finish-form',values:{name:'Finished Workout',template_action:'keep'}});const done=h.data.sessions[0];assert.equal(done.status,'completed');assert(done.ended_at);assert.equal(done.notes,before.sessions[0].notes);assert.deepEqual(copy(done.exercises),before.sessions[0].exercises);assert.deepEqual(copy(h.data.templates),before.templates);assert.equal(h.t.state.editor,null);
});
test('revealing optional blank notes changes only editor UI until the user types',async()=>{
 const record=session();record.notes='';record.exercises[0].notes='';const h=harness({exercises:[exercise()],templates:[],sessions:[record]});h.t.openEditor('session',h.data.sessions[0]);const before=copy(h.t.state.editor.entity);
 let markup=h.t.renderEditor();assert(!markup.includes('aria-label="Workout notes"'));assert(!markup.includes('data-exercise-field="notes"'));
 await h.t.doAction('workout-note',{dataset:{}});await h.t.doAction('exercise-note',{dataset:{exId:'instance-one'}});markup=h.t.renderEditor();assert(markup.includes('aria-label="Workout notes"'));assert(markup.includes('data-exercise-field="notes"'));assert.deepEqual(copy(h.t.state.editor.entity),before);assert.equal(h.writes.length,0);
 h.events.input[0]({target:{dataset:{exerciseField:'notes',exId:'instance-one'},value:'A newly entered note'}});await h.t.state.editor.chain;assert.equal(h.data.sessions[0].exercises[0].notes,'A newly entered note');assert.deepEqual(copy(h.data.sessions[0].exercises[0].sets),before.exercises[0].sets);
});
test('new exercise uses one set, while recorded previous sets remain the next workout starting point',async()=>{
 const h=harness({exercises:[exercise()],templates:[],sessions:[]});await h.t.beginWorkout();h.t.state.modal={type:'picker',selected:['bench'],superset:false};await h.t.doAction('add-picked',{dataset:{}});assert.equal(h.data.sessions[0].exercises[0].sets.length,1);
 const historic=session();historic.id='history';historic.status='completed';historic.ended_at='2026-11-21T11:00:00.000Z';historic.exercises[0].sets.forEach(s=>{s.completed=true;s.completed_at='2026-11-21T10:01:00.000Z';});const previous=copy(historic);
 const p=harness({exercises:[exercise()],templates:[],sessions:[historic]});await p.t.beginWorkout();p.t.state.modal={type:'picker',selected:['bench'],superset:false};await p.t.doAction('add-picked',{dataset:{}});const next=p.data.sessions.find(s=>s.status==='active');assert.equal(next.exercises[0].sets.length,3);assert.deepEqual(next.exercises[0].sets.map(s=>[s.weight,s.reps]),previous.exercises[0].sets.map(s=>[s.weight,s.reps]));assert(next.exercises[0].sets.every(s=>!s.completed&&s.completed_at===null));assert.deepEqual(copy(p.data.sessions.find(s=>s.id==='history')),previous);
});

test('workout notes stay collapsed beside the date until opened and survive closing',async()=>{
 const record=session(),h=harness({exercises:[exercise()],templates:[],sessions:[record]});h.t.openEditor('session',h.data.sessions[0]);
 let markup=h.t.renderEditor();assert(markup.includes('workout-note-preview'));assert(markup.includes('Existing workout note &amp; cue'));assert(!markup.includes('aria-label="Workout notes"'));
 await h.t.doAction('workout-note',{dataset:{}});assert(h.t.renderEditor().includes('aria-label="Workout notes"'));
 h.events.input[0]({target:{dataset:{editorField:'notes'},value:'A longer note that remains safely saved'}});await h.t.state.editor.chain;
 await h.t.doAction('close-workout-note',{dataset:{}});markup=h.t.renderEditor();assert(!markup.includes('aria-label="Workout notes"'));assert(markup.includes('A longer note that remains safely saved'));assert.equal(h.data.sessions[0].notes,'A longer note that remains safely saved');
});
test('update preparation waits for local saves and refuses save failures or active actions',async()=>{
 const h=harness({exercises:[exercise()],templates:[],sessions:[session()]});h.t.openEditor('session',h.data.sessions[0]);let finish,ready=false;
 h.t.state.editor.chain=new Promise(r=>{finish=r;});const pending=h.t.prepareForAppUpdate().then(()=>{ready=true;});await Promise.resolve();assert.equal(ready,false);finish();await pending;assert.equal(ready,true);
 h.t.state.editor.persistError='Local save failed';await assert.rejects(h.t.prepareForAppUpdate(),/Local save failed/);h.t.state.editor.persistError=null;h.t.state.busy=true;await assert.rejects(h.t.prepareForAppUpdate(),/current action/);
});

test('update preparation protects unsaved modal forms and invalid set input',async()=>{
 const h=harness({exercises:[exercise()],templates:[],sessions:[session()]});h.t.openEditor('session',h.data.sessions[0]);h.t.state.modal={type:'new-template'};
 const query=h.context.document.querySelector;h.context.document.querySelector=s=>s==='#modal-root form'?{}:query(s);await assert.rejects(h.t.prepareForAppUpdate(),/Save or close/);
 h.t.state.modal=null;let reported=false;h.context.document.querySelectorAll=s=>s==='.editor input'?[{checkValidity:()=>false,reportValidity:()=>{reported=true;}}]:[];
 await assert.rejects(h.t.prepareForAppUpdate(),/highlighted value/);assert(reported);
});
