/* Frontend regression fixtures; no browser, network or production data access. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {harness,instance,session,exercise}=require('./app-fixture.cjs');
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
 h.t.state.editor.entity.exercises[0].sets[0].reps=10;h.t.state.editor.entity.exercises[0].sets[0].weight=42;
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
