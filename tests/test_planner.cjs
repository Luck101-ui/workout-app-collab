'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../static/planner.js');
const clone=x=>structuredClone(x);
let next=0;const id=()=>`test-${++next}`;
const role=(muscle,type='direct')=>({muscle,role:type});
const set=(values={})=>({id:id(),type:'normal',weight:60,reps:8,duration:null,distance:null,completed:false,completed_at:null,effort:null,target_effort:{scale:'rir',value:2},target_reps:{min:8,max:10},...values});
const exercise=(values={})=>({id:id(),exercise_id:'ex-bench-press-barbell',name:'Bench Press (Barbell)',body_part:'Chest',category:'Barbell',measurement:'weight_reps',notes:'',rest_seconds:120,superset_id:null,muscle_roles:[role('chest'),role('triceps','assisting')],sets:[set(),set(),set()],...values});
const plan=(date,exercises=[exercise()],values={})=>({id:`plan-${date}`,name:`Plan ${date}`,notes:'',date,time:'18:00',utc_offset_minutes:480,archived:false,version:1,exercises,...values});
const phase=(values={})=>({id:'phase-build',name:'Build',notes:'',start_date:'2026-11-01',end_date:'2026-11-30',archived:false,version:1,rules:{chest:{...P.defaultRule(),volume_enabled:true,volume_min:8,volume_max:12,frequency_enabled:true,frequency:3,spacing_enabled:true,spacing_hours:48,effort_enabled:true,effort_min:2,effort_max:3},triceps:{...P.defaultRule(),frequency_enabled:true,frequency:2,spacing_enabled:true,spacing_hours:48}},...values});
const state=(values={})=>({exercises:[],templates:[],sessions:[],plans:[],phases:[phase()],...values});
const finish=session=>({...session,status:'completed',ended_at:'2026-11-16T12:00:00.000Z',exercises:session.exercises.map(ex=>({...ex,sets:ex.sets.map(s=>({...s,reps:9,weight:60,completed:true,completed_at:'2026-11-16T11:00:00Z',effort:{scale:'rir',value:2}}))}))});

test('calendar helpers stay on ISO days across leap years and week boundaries',()=>{
 assert.equal(P.weekStart('2026-11-22'),'2026-11-16');
 assert.deepEqual(P.weekDates('2026-11-22'),['2026-11-16','2026-11-17','2026-11-18','2026-11-19','2026-11-20','2026-11-21','2026-11-22']);
 assert.equal(P.addDays('2028-02-28',1),'2028-02-29');
 assert.equal(P.addDays('2026-12-31',1),'2027-01-01');
 assert.throws(()=>P.dateKey('2026-02-31'),RangeError);
 assert.throws(()=>P.addDays('2026-02-31',1),RangeError);
 assert.equal(P.planTimestamp(plan('2026-11-16')),Date.parse('2026-11-16T10:00:00Z'));
 assert.equal(P.planTimestamp(plan('2026-11-16',[],{time:null})),null);
});

test('muscle involvement is explicit, deduplicated, editable and never inferred from body part',()=>{
 assert.equal(P.rolesInfo({id:'ex-bench-press-barbell'}).source,'suggested');
 assert.deepEqual(P.rolesFor({id:'custom',body_part:'Chest'}),[]);
 assert.equal(P.rolesInfo({id:'custom',body_part:'Chest'}).source,'unmapped');
 assert.deepEqual(P.rolesFor({id:'ex-bench-press-barbell',muscle_roles:[]}),[]);
 assert.deepEqual(P.rolesFor({id:'ex-bench-press-barbell',muscle_roles:[role('triceps'),role('triceps','assisting'),role('invented')]}),[role('triceps')]);
 const instance={exercise_id:'custom',muscle_roles:null};
 assert.deepEqual(P.rolesFor(instance,[{id:'custom',muscle_roles:[role('core')]}]),[role('core')]);
 assert.deepEqual(P.rolesFor({...instance,muscle_roles:[]},[{id:'custom',muscle_roles:[role('core')]}]),[]);
});

test('direct volume and distinct direct dates exclude assisting work and warmups',()=>{
 const store=state({plans:[plan('2026-11-16',[exercise(),exercise({sets:[set({type:'warmup'}),set(),set()]})]),plan('2026-11-19'),plan('2026-11-21')]});
 const chest=P.summary(store,'2026-11-16','chest');
 assert.equal(chest.directSets,11);assert.equal(chest.assistingSets,0);assert.equal(chest.directDays.length,3);
 assert.equal(chest.ruleStatus.volume.status,'met');assert.equal(chest.ruleStatus.frequency.status,'met');
 const tri=P.summary(store,'2026-11-16','triceps');
 assert.equal(tri.directSets,0);assert.equal(tri.assistingSets,11);assert.equal(tri.directDays.length,0);
 assert.equal(tri.ruleStatus.frequency.status,'below');assert.equal(tri.gaps.length,0);
});

test('spacing uses direct exposures across the week boundary and ignores assisting dates',()=>{
 const store=state({plans:[plan('2026-11-15'),plan('2026-11-16'),plan('2026-11-17',[exercise({muscle_roles:[role('chest','assisting')]})]),plan('2026-11-19')]});
 const sum=P.summary(store,'2026-11-16','chest');
 assert.deepEqual(sum.gaps.map(g=>[g.from,g.to,g.hours,g.met]),[['2026-11-15','2026-11-16',24,false],['2026-11-16','2026-11-19',72,true]]);
 assert.equal(sum.ruleStatus.spacing.status,'warning');assert.equal(sum.shortestHours,24);
});

test('unknown planned times never become fabricated midnight spacing',()=>{
 const store=state({plans:[plan('2026-11-15',undefined,{time:null}),plan('2026-11-16')]});
 const sum=P.summary(store,'2026-11-16','chest');
 assert.equal(sum.gaps[0].hours,null);assert.equal(sum.gaps[0].met,null);assert.equal(sum.missingTime,true);assert.equal(sum.ruleStatus.spacing.status,'unknown');
 assert.equal(P.summary(state({plans:[plan('2026-11-16')]}),'2026-11-16','chest').ruleStatus.spacing.status,'unknown');
});

test('mixed phases do not prorate weekly goals and dated spacing uses the later phase rule',()=>{
 const first=phase({end_date:'2026-11-18'}),second=phase({id:'phase-deload',name:'Deload',start_date:'2026-11-19',rules:{chest:{...P.defaultRule(),spacing_enabled:true,spacing_hours:96}}});
 const store=state({phases:[first,second],plans:[plan('2026-11-16'),plan('2026-11-19')]});
 assert.equal(P.phaseForDate(store,'2026-11-18').id,first.id);assert.equal(P.phaseForDate(store,'2026-11-19').id,second.id);
 const sum=P.summary(store,'2026-11-16','chest');
 assert.equal(sum.mixedPhases,true);assert.equal(sum.ruleStatus.volume.status,'mixed');assert.equal(sum.ruleStatus.frequency.status,'mixed');
 assert.deepEqual(sum.phases.map(p=>[p.start,p.end]),[['2026-11-16','2026-11-18'],['2026-11-19','2026-11-22']]);
 assert.equal(sum.gaps[0].requiredHours,96);assert.equal(sum.gaps[0].hours,72);assert.equal(sum.gaps[0].met,false);
});

test('effort distinguishes missing, wrong-scale and outside-range targets; RIR zero is real',()=>{
 const build=phase();build.rules.chest.effort_min=0;build.rules.chest.effort_max=2;
 const store=state({phases:[build],plans:[plan('2026-11-16',[exercise({sets:[set({target_effort:{scale:'rir',value:0}}),set({target_effort:null}),set({target_effort:{scale:'rpe',value:8}}),set({target_effort:{scale:'rir',value:4}})]})])]});
 const effort=P.summary(store,'2026-11-16','chest').ruleStatus.effort;
 assert.deepEqual(effort,{status:'warning',total:4,checked:2,missing:1,mismatchedScale:1,outOfRange:1});
 assert.equal(store.plans[0].exercises[0].sets[0].target_effort.value,0);
});

test('starting snapshots plan/rules/roles, retains matching IDs and blanks every actual value',()=>{
 const source=plan('2026-11-16',[exercise({muscle_roles:null,sets:[set({effort:{scale:'rpe',value:9},completed:true})]})]);
 const build=phase();const session=P.buildSession(source,build,{id,now:'2026-11-16T10:00:00Z'});
 assert.notEqual(session.id,source.id);assert.equal(session.source_plan_id,source.id);assert.equal(session.template_id,null);
 assert.equal(session.exercises[0].id,source.exercises[0].id);assert.equal(session.exercises[0].sets[0].id,source.exercises[0].sets[0].id);
 const one=session.exercises[0].sets[0];
 assert.deepEqual([one.weight,one.reps,one.duration,one.distance,one.effort,one.completed,one.completed_at],[null,null,null,null,null,false,null]);
 assert.deepEqual(one.target_effort,{scale:'rir',value:2});assert.deepEqual(one.target_reps,{min:8,max:10});
 assert.deepEqual(session.exercises[0].muscle_roles,[role('chest'),role('triceps','assisting'),role('front_delts','assisting')]);
 source.exercises[0].sets[0].weight=999;build.rules.chest.frequency=7;
 assert.equal(session.plan_snapshot.plan.exercises[0].sets[0].weight,60);assert.equal(session.plan_snapshot.phase.rules.chest.frequency,3);
 session.exercises[0].sets[0].target_effort.value=5;
 assert.equal(session.plan_snapshot.plan.exercises[0].sets[0].target_effort.value,2);
 assert.throws(()=>P.buildSession(plan('2026-11-16',[]),build),/Add exercises/);
});

test('completed totals use checked working sets, actual dates/effort and saved roles only',()=>{
 const source=plan('2026-11-15',[exercise({sets:[set(),set({type:'warmup'}),set()]})]);
 const session=finish(P.buildSession(source,phase(),{id,now:'2026-11-16T10:00:00Z'}));
 session.exercises[0].sets[2].completed=false;
 session.exercises[0].sets[0].effort={scale:'rir',value:0};
 const store=state({plans:[source],sessions:[session],exercises:[{id:'ex-bench-press-barbell',muscle_roles:[role('triceps')]}]});
 store.phases[0].rules.chest.effort_min=0;
 const summary=P.summary(store,P.sessionDate(session),'chest','completed');
 assert.equal(summary.directSets,1);assert.deepEqual(summary.directDays,[P.sessionDate(session)]);
 assert.equal(summary.ruleStatus.volume.status,'recorded');assert.equal(summary.ruleStatus.frequency.status,'recorded');
 assert.equal(summary.ruleStatus.effort.outOfRange,1); // Snapshot retains RIR 2–3 despite edited current rules.
 assert.equal(P.summary(store,P.sessionDate(session),'triceps','completed').assistingSets,1);
 assert.equal(P.summary(store,P.sessionDate(session),'triceps','completed').directSets,0);
});

test('historical custom exercise with unknown roles does not inherit later library edits',()=>{
 const ex=exercise({exercise_id:'my-custom',name:'My custom',muscle_roles:null});
 const session=finish(P.buildSession(plan('2026-11-16',[ex]),phase(),{id,now:'2026-11-16T10:00:00Z'}));
 assert.equal(session.exercises[0].muscle_roles,null);
 const store=state({sessions:[session],exercises:[{id:'my-custom',muscle_roles:[role('chest')]}]});
 const sum=P.summary(store,P.sessionDate(session),'chest','completed');
 assert.equal(sum.directSets,0);assert.deepEqual(sum.unmappedExercises,['My custom']);
});

test('multiple completed sessions on one day count one frequency and nearest timestamp spacing',()=>{
 const monday=finish(P.buildSession(plan('2026-11-16'),phase(),{id,now:'2026-11-16T10:00:00Z'}));
 const mondayLate=finish(P.buildSession(plan('2026-11-16'),phase(),{id,now:'2026-11-16T14:00:00Z'}));
 const wednesday=finish(P.buildSession(plan('2026-11-18'),phase(),{id,now:'2026-11-18T10:00:00Z'}));
 const store=state({sessions:[monday,mondayLate,wednesday]});
 const sum=P.summary(store,P.sessionDate(monday),'chest','completed');
 // The fixture is valid in the app's Perth zone and UTC, both keep these same dates.
 assert.equal(sum.directDays.length,2);assert.equal(sum.directSets,9);assert.equal(sum.gaps[0].hours,44);
});

test('archived plans/phases and discarded sessions do not enter guidance',()=>{
 const store=state({plans:[plan('2026-11-16',undefined,{archived:true})],phases:[phase({archived:true})],sessions:[{status:'discarded',started_at:'2026-11-16T10:00:00Z',exercises:[exercise()]}]});
 assert.equal(P.phaseForDate(store,'2026-11-16'),null);assert.equal(P.summary(store,'2026-11-16','chest').directSets,0);assert.equal(P.summary(store,'2026-11-16','chest').ruleStatus.volume.status,'off');
 assert.equal(P.summary(store,'2026-11-16','chest','completed').directSets,0);
});

test('completed phase and weekly targets use historical snapshots, never current phase edits',()=>{
 const original=phase();
 const session=finish(P.buildSession(plan('2026-11-16'),original,{id,now:'2026-11-16T10:00:00Z'}));
 const edited=phase({name:'Renamed phase'});edited.rules.chest.volume_min=100;edited.rules.chest.frequency=7;
 const store=state({phases:[edited],sessions:[session]});
 const result=P.summary(store,P.sessionDate(session),'chest','completed');
 assert.equal(result.phase.name,'Build');assert.equal(result.rule.volume_min,8);assert.equal(result.rule.frequency,3);
 assert.equal(P.summary(state({phases:[edited]}),'2026-11-16','chest','completed').phase,null);
 const other=clone(session);other.id=id();other.plan_snapshot.phase.rules.chest.frequency=5;
 const mixed=P.summary({...store,sessions:[session,other]},P.sessionDate(session),'chest','completed');
 assert.equal(mixed.mixedPhases,true);assert.equal(mixed.phase,null);
});

test('saved role fallback matches stable instance identities after reorder and removal',()=>{
 const a=exercise({exercise_id:'custom',name:'First',muscle_roles:[role('chest')]}),b=exercise({exercise_id:'custom',name:'Second',muscle_roles:[role('triceps')]});
 const session=finish(P.buildSession(plan('2026-11-16',[a,b]),phase(),{id,now:'2026-11-16T10:00:00Z'}));
 session.exercises=[session.exercises[1]];session.exercises[0].muscle_roles=null;
 const store=state({sessions:[session]});
 assert.equal(P.summary(store,P.sessionDate(session),'chest','completed').directSets,0);
 assert.equal(P.summary(store,P.sessionDate(session),'triceps','completed').directSets,3);
 session.exercises[0].id='new-unrelated-instance';
 assert.equal(P.summary(store,P.sessionDate(session),'triceps','completed').directSets,0);
});

test('sync normalization metadata does not make identical saved phase guidance look mixed',()=>{
 const first=finish(P.buildSession(plan('2026-11-16'),phase(),{id,now:'2026-11-16T10:00:00Z'}));
 const second=clone(first);second.id=id();delete second.plan_snapshot.phase.version;second.plan_snapshot.phase.updated_at='2026-11-16T10:00:00Z';second.plan_snapshot.phase=Object.fromEntries(Object.entries(second.plan_snapshot.phase).reverse());
 const sum=P.summary(state({sessions:[first,second]}),P.sessionDate(first),'chest','completed');
 assert.equal(sum.mixedPhases,false);assert.equal(sum.rule.frequency,3);
});

test('catalogue targets use exact detailed roles; legacy and whole-muscle rules never split into heads',()=>{
 const id='region.pectoralis_major.clavicular',whole='muscle.pectoralis_major';
 const attr=target=>({catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.0.0',source:'manual',roles:[{target_id:target,role:'direct'}]});
 const store=state({plans:[plan('2026-11-16',[exercise({muscle_attribution:attr(id)})])],phases:[phase({rules:{[id]:{...P.defaultRule(),volume_enabled:true,volume_min:3,volume_max:6}}})]});
 assert.equal(P.programmingMuscles.length,97);
 assert.equal(P.summary(store,'2026-11-16',id).directSets,3);
 assert.equal(P.summary(store,'2026-11-16',id).ruleStatus.volume.status,'met');
 store.plans[0].exercises[0].muscle_attribution=attr(whole);
 assert.equal(P.summary(store,'2026-11-16',id).directSets,0);
 assert.equal(P.summary(store,'2026-11-16',whole).directSets,3);
 delete store.plans[0].exercises[0].muscle_attribution;
 assert.equal(P.summary(store,'2026-11-16',id).directSets,0);
 const session=finish(P.buildSession(store.plans[0],store.phases[0],{id:()=>String(++next),now:'2026-11-16T10:00:00Z'}));
 store.sessions=[session];store.exercises=[{id:'ex-bench-press-barbell',muscle_attribution:attr(id)}];
 assert.equal(P.summary(store,'2026-11-16',id,'completed').directSets,0,'current mapping never fills historical omissions');
 session.exercises[0].muscle_attribution=attr(id);
 assert.equal(P.summary(store,'2026-11-16',id,'completed').directSets,3);
});
