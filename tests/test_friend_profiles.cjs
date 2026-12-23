const {test}=require('node:test'),assert=require('node:assert/strict'),D=require('../static/groups.js'),P=require('../static/profile.js');
const setup=()=>{const s=D.initial();D.apply(s,'demo');return {s,j:s.members.find(m=>m.name==='Jess').userId};};
test('shared profile is an allowlisted projection of mutual-group workouts and goals',()=>{
 const {s,j}=setup(),w=s.posts.find(p=>p.kind==='workout'&&p.authorId===j);w.snapshot.notes='PRIVATE';w.snapshot.exercises[0].notes='PRIVATE';w.snapshot.exercises[0].sets[0].setup={secret:'PRIVATE'};const before=JSON.stringify(s),p=D.sharedProfile(s,j);assert.equal(p.workouts.length,2);assert.equal(p.goals.length,1);assert.equal(p.person.name,'Jess');assert(!JSON.stringify(p).includes('PRIVATE'));assert(!JSON.stringify(p).includes('fullName'));assert.equal(JSON.stringify(s),before);assert.equal(D.sharedProfile(s,'missing'),null);
});
test('archived, non-mutual and explicitly hidden records do not reach a profile',()=>{
 const {s,j}=setup(),goal=s.goals[0];s.goals.push({...goal,id:'private-goal',groupId:null,title:'PRIVATE'});s.participations.push({goalId:'private-goal',userId:j,value:1});s.posts.find(p=>p.kind==='workout'&&p.authorId===j).profileVisible=false;s.goals[0].profileVisible=false;assert.equal(D.sharedProfile(s,j).workouts.length,1);assert.equal(D.sharedProfile(s,j).goals.length,0);s.groups[0].archived=true;assert.equal(D.sharedProfile(s,j).workouts.length,0);s.groups[0].archived=false;s.members=s.members.filter(m=>m.userId!==s.actorId);assert.equal(D.sharedProfile(s,j).goals.length,0);assert.equal(D.sharedProfile(s,j).workouts.length,0);
});
test('repeated shares count once and use the most recent shared snapshot',()=>{
 const {s,j}=setup(),w=s.posts.find(p=>p.kind==='workout'&&p.authorId===j);s.posts.push({...structuredClone(w),id:'repeat',createdAt:new Date(Date.now()+1000).toISOString(),snapshot:{...structuredClone(w.snapshot),name:'Updated shared name'}});const p=D.sharedProfile(s,j);assert.equal(p.workouts.length,2);assert.equal(p.workouts.find(x=>x.id===w.snapshot.sessionId).name,'Updated shared name');assert.equal(P.totals(p.workouts,'all').workouts,2);
});
test('calendar measures only shared training days and never treats unknown days as missed plans',()=>{
 const {s,j}=setup(),p=D.sharedProfile(s,j),month=P.monthKey(Date.now()),cal=P.calendar(p.workouts,month);assert(cal.workouts<=2);assert(cal.trainingDays<=cal.workouts);assert(!Object.hasOwn(p,'adherence'));assert(!Object.hasOwn(p,'sessions'));assert(p.workouts.every(w=>w.exercises.every(e=>e.sets.every(s=>s.completed&&s.type==='normal'))));
});

test('invalid shared duration cannot break the profile and is excluded from minutes',()=>{const {s,j}=setup();s.posts.find(p=>p.kind==='workout'&&p.authorId===j).snapshot.minutes=1e100;const p=D.sharedProfile(s,j);assert(p.workouts.some(w=>w.ended_at===null));assert.equal(P.totals(p.workouts,'all').missingDurations,1);});
