const {test}=require('node:test'),assert=require('node:assert/strict'),P=require('../static/planner.js');
const fixture=()=>({templates:[{id:'t',name:'Upper',exercises:[{id:'ex',exercise_id:'bench',name:'Bench',measurement:'weight_reps',muscle_roles:[{muscle:'chest',role:'direct'},{muscle:'triceps',role:'assisting'}],sets:[{id:'a',type:'normal',reps:8,weight:50,target_effort:{scale:'rir',value:2}},{id:'b',type:'warmup',reps:10,weight:20}]}]}],phases:[{id:'phase',name:'Build',rules:{}}]});
const week=()=>({id:'week',name:'My split',phase_id:'phase',slots:[{id:'a',weekday:0,template_id:'t'},{id:'b',weekday:0,template_id:'t'},{id:'c',weekday:3,template_id:'t'}]});
test('weekly bars count each placement, exclude warmups and count distinct direct days',()=>{const s=P.weeklySummary(fixture(),week()),c=s.muscles.find(r=>r.id==='chest'),t=s.muscles.find(r=>r.id==='triceps');assert.equal(c.directSets,3);assert.deepEqual(c.days,[0,3]);assert.equal(t.assistingSets,3);assert.equal(t.directSets,0);assert.deepEqual(t.days,[]);});
test('owned prescriptions survive library edits, archive and deletion; placements edit independently',()=>{
 const store=fixture(),w=week();P.detachWeeklyTemplates({...store,weekly_plans:[w]});
 store.templates[0].exercises[0].sets[0].reps=99;store.templates[0].archived=true;
 assert.equal(P.weeklyEntries(store,w)[0].template.exercises[0].sets[0].reps,8);
 store.templates=[];assert.equal(P.weeklySummary(store,w).muscles[0].directSets,3);
 w.slots[0].template.name='Only Monday';assert.equal(w.slots[1].template.name,'Upper');
 const session=P.buildWeeklySession(store,w,'a');assert.equal(session.template_id,null);assert.equal(session.name,'Only Monday');
 const lost=week();assert.equal(P.weeklySummary(store,lost).muscles[0].directSets,0);assert.throws(()=>P.buildWeeklySession(store,lost,'a'),/available template/);
});
test('starting saves independent prescriptions, linked phase and placement with blank actuals',()=>{const store=fixture(),w=week(),s=P.buildWeeklySession(store,w,'a',{id:()=> 'session',now:'2026-11-27T02:00:00Z'}),before=structuredClone(s);store.templates[0].exercises[0].sets[0].reps=99;store.phases[0].name='Changed';w.name='Changed';assert.deepEqual(s,before);assert.equal(s.template_id,null);assert.equal(s.plan_snapshot.plan.exercises[0].sets[0].reps,8);assert.equal(s.plan_snapshot.weekly_plan.weekday,0);assert.equal(s.plan_snapshot.phase.name,'Build');assert.equal(s.exercises[0].sets[0].reps,null);assert.equal(s.exercises[0].sets[0].effort,null);assert.equal(s.exercises[0].sets[0].completed,false);});
test('weekly starts use saved defaults, preserve template/set overrides and freeze copied setups',()=>{const store=fixture(),setup=v=>({equipment_id:'bench',equipment_name:'Bench',confirmed:false,adjustments:[{id:'seat',label:'Seat',unit:'position',value:v}]});store.exercises=[{id:'bench',default_setup:setup(2)}];const start=()=>P.buildWeeklySession(store,week(),'a',{id:()=> 'session',now:'2026-11-27T02:00:00Z'});const first=start();assert.equal(first.exercises[0].sets[0].setup.adjustments[0].value,2);store.exercises[0].default_setup.adjustments[0].value=3;assert.equal(first.exercises[0].sets[0].setup.adjustments[0].value,2);store.templates[0].exercises[0].setup=setup(4);store.templates[0].exercises[0].sets[0].setup=setup(5);const second=start();assert.equal(second.exercises[0].sets[0].setup.adjustments[0].value,5);assert.equal(second.exercises[0].sets[1].setup.adjustments[0].value,4);assert.equal(second.exercises[0].sets[0].setup.confirmed,false);});

test('weekly progress keeps repeated slots distinct and retains an overnight resume across weeks',()=>{
 const plan=week(),entries=P.weeklyEntries(fixture(),plan);
 const session=P.buildWeeklySession(fixture(),plan,'b',{now:'2027-01-04T12:00:00Z',date:'2027-01-04'});
 const completed={...session,status:'completed'};
 const progress=(sessions,date,origins)=>P.weeklyProgress(entries,plan,sessions,date,origins);
 const exact=progress([completed],'2027-01-06',{placements:{[session.id]:'b'}});
 assert.deepEqual([...exact.matched.keys()],['b']);
 assert.deepEqual(exact.missed.map(e=>e.id),['a']);
 const legacy=progress([completed],'2027-01-06',{});
 assert.equal(legacy.matched.size,1);assert.equal(legacy.missed.length,1);
 assert.equal(progress([completed],'2027-01-11',{}).matched.size,0);
 assert.equal(progress([session],'2027-01-11',{}).matched.size,1);
 assert.equal(P.weeklyProgress(entries,{...plan,week_start:'2027-01-04'},[],'2027-01-15').missed.length,0);
});
