/* Frontend regression fixtures; no browser, network or production data access. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {harness,copy,instance,session,template,exercise}=require('./app-fixture.cjs');
function effortSession(){const s=session();s.exercises[0].sets[0].effort={scale:'rpe',value:9.5};s.exercises[0].sets[0].target_effort={scale:'rir',value:2};return s;}
// Drive the actual keypad. Switching scale changes the available controls,
// tapping a rating saves immediately, and custom RIR needs confirmation.
function key(h,name){
 return h.document.querySelector('#workout-set-keypad [data-key="'+name+'"]');
}
async function press(h,...names){
 for(const name of names){
  const el=key(h,name);
  assert(el&&!el.disabled,'Expected an enabled '+name+' key');
  el.click();
  await h.t.state.editor.chain;
 }
}
async function rating(h,field='effort'){
 const el=h.document.querySelector('[data-set-id="set-1"][data-effort-field="'+field+'"]');
 assert(el,'Missing '+field+' badge');
 h.document.querySelector('.editor').scrollBy=()=>{};
 await h.t.doAction('set-effort',el);
 assert(key(h,'effort'));
}
function logged(record=session()){
 const h=harness({exercises:[exercise()],templates:[],sessions:[record]});
 h.t.openEditor('session',h.data.sessions[0]);
 return h;
}
function first(h){return h.data.sessions[0].exercises[0].sets[0];}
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
 const record=session();
 record.exercises[0].sets[0].target_effort={scale:'rir',value:1};
 const h=logged(record),before=copy(first(h));
 await rating(h);
 await press(h,'effort','rate-8.5');
 assert.deepEqual(first(h).target_effort,before.target_effort);
 await rating(h,'target_effort');
 await press(h,'rate-2');
 assert.deepEqual(first(h),{...before,effort:{scale:'rpe',value:8.5},target_effort:{scale:'rir',value:2}});
});
test('changing scale never converts or persists a rating until a new value is chosen',async()=>{
 const h=logged(effortSession()),before=copy(first(h));
 await rating(h);
 await press(h,'effort');
 assert.equal(key(h,'custom').textContent,'');
 assert.deepEqual(first(h),before);
 assert.equal(h.writes.length,0);
 await press(h,'custom','1','.','5');
 assert.equal(h.writes.length,0);
 await press(h,'apply-rir');
 assert.deepEqual(first(h),{...before,effort:{scale:'rir',value:1.5}});
});
test('clear removes only the selected rating and retains its planned target',async()=>{
 const h=logged(effortSession()),before=copy(first(h));
 await rating(h);
 await press(h,'clear');
 assert.deepEqual(first(h),{...before,effort:null});
});
test('invalid RPE/RIR values are rejected before any local save',async()=>{
 const h=logged(effortSession()),before=copy(first(h));
 await rating(h);
 const choices=[...h.document.querySelectorAll('#workout-set-keypad [data-key^="rate-"]')]
  .map(el=>Number(el.dataset.key.slice(5))).sort((a,b)=>a-b);
 assert.deepEqual(choices,Array.from({length:19},(_,i)=>1+i/2));
 await press(h,'effort');
 await press(h,'custom');
 for(const value of ['-','n','o','p','e']){
  const event=new h.context.Event('keydown',{bubbles:true});
  event.key=value;
  h.document.dispatchEvent(event);
 }
 assert.equal(key(h,'custom').textContent,'');
 assert.equal(h.writes.length,0);
 await press(h,'dismiss');
 await rating(h);
 await press(h,'effort');
 for(const value of ['11','7.2','10.5']){
  await press(h,'custom',...value,'apply-rir');
  assert.equal(key(h,'custom').getAttribute('aria-invalid'),'true');
  assert.match(h.document.querySelector('#toast').textContent,/0 to 10 in half steps/);
  assert.equal(h.writes.length,0);
  assert.deepEqual(first(h),before);
  await press(h,'dismiss');
  await rating(h);
  await press(h,'effort');
 }
});
test('templates expose target only and starting one never fabricates logged effort',async()=>{
 const plan=template();
 plan.exercises[0].sets[0].target_effort={scale:'rpe',value:8};
 const h=harness({exercises:[exercise()],templates:[plan],sessions:[]});
 await h.t.openEditor('template',h.data.templates[0]);
 assert.equal(h.document.querySelector('[data-effort-field="effort"]'),null);
 await rating(h,'target_effort');
 assert.equal(key(h,'unsure'),null);
 await press(h,'rate-7.5');
 const saved=h.data.templates[0].exercises[0].sets[0];
 assert.equal(saved.effort,null);
 assert.deepEqual(saved.target_effort,{scale:'rpe',value:7.5});
 await h.t.beginWorkout(h.data.templates[0]);
 assert.equal(first(h).effort,null);
 assert.deepEqual(first(h).target_effort,{scale:'rpe',value:7.5});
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
 const css=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/effort.css','utf8');assert(css.includes('.set-effort.empty-effort{display:flex}'));assert(markup.includes('<span>RIR</span>'));
 await h.t.doAction('set-options',{dataset:{exId:'instance-one',setId:'set-1'}});assert(h.t.modalMarkup(h.t.state.modal).includes('RPE: Not set, set 1'));
});
test('read-only workout shows logged and target badges without editable effort controls',()=>{
 const record=effortSession();record.status='completed';record.ended_at='2026-11-21T11:00:00Z';const h=harness({exercises:[exercise()],templates:[],sessions:[record]});h.t.openEditor('session',h.data.sessions[0],true);
 const markup=h.t.renderEditor();assert(markup.includes('RPE 9.5'));assert(markup.includes('Target RIR 2'));assert(!markup.includes('data-action="set-effort"'));assert.equal(h.t.keypadContext(h.document.querySelector('[data-set-field]'),null,'effort'),null);
 assert.equal(h.t.state.modal,null);assert.equal(h.writes.length,0);
});
test('uncertain effort works for both scales, remains separate from targets, and can be replaced or cleared',async()=>{
 for(const scale of ['rir','rpe']){
  const h=logged(effortSession());
  await rating(h);
  if(scale==='rir')await press(h,'effort');
  await press(h,'unsure');
  const set=first(h);
  assert.deepEqual(set.effort,{scale,value:null,status:'uncertain'});
  assert.deepEqual(set.target_effort,{scale:'rir',value:2});
  assert.equal(h.t.effortLabel(set.effort),scale.toUpperCase()+' ?');
  assert(h.t.formatSet(set,'weight_reps').includes('Unsure'));
  assert.equal(h.t.newSet(set).effort,null);
  if(scale==='rir')await press(h,'dismiss');
  await rating(h);
  assert.equal(key(h,'unsure').getAttribute('aria-pressed'),'true');
  await press(h,'rate-3');
  assert.deepEqual(first(h).effort,{scale,value:3});
  if(scale==='rpe')await rating(h);
  await press(h,'unsure');
  if(scale==='rpe')await rating(h);
  await press(h,'clear');
  assert.equal(first(h).effort,null);
  if(scale==='rir')await press(h,'dismiss');
  await rating(h,'target_effort');
  assert.equal(key(h,'unsure'),null);
  assert.deepEqual(first(h).target_effort,{scale:'rir',value:2});
 }
});

test('tempo follows copied sets and template instances without copying logged effort',()=>{const h=harness(),s={...instance().sets[0],tempo:'3-1-X-0',effort:{scale:'rpe',value:8}};assert.equal(h.t.newSet(s).tempo,s.tempo);assert.equal(h.t.newSet(s).effort,null);assert.equal(h.t.freshInstances([{...instance(),sets:[s]}])[0].sets[0].tempo,s.tempo);});

test('execution focus saves independently, survives copy/template/history, and cancels drafts',async()=>{
 const record=effortSession();record.exercises[0].sets[0].tempo='3-1-X-0';const h=harness({exercises:[exercise()],templates:[],sessions:[record]});h.t.openEditor('session',h.data.sessions[0]);
 await h.t.doAction('set-options',{dataset:{exId:'instance-one',setId:'set-1'}});const options=h.t.modalMarkup(h.t.state.modal);assert(options.includes('Execution: Not set, set 1'));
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
