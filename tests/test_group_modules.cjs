const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../static/groups.js'),M=require('../static/group-modules.js');
const {estimate}=require('../static/analytics/progression.js');
function fixture(kind,metric,options={}){
 const s=D.initial(),id=D.apply(s,'group-save',{title:'Disposable community',theme:'mountains'}),g=s.groups[0];
 const rule={kind,metric,start:'2026-01-01',end:'',exerciseId:'bench',exerciseName:'Bench',title:'Test challenge',target:100,...options};
 D.apply(s,'module-save',{id,previous:'',rule});M.join(g.challenge,s.actorId,options.plan,'2026-01-01T00:00:00Z');
 return {s,g,score:()=>M.summary(s,g,estimate,Date.parse('2026-01-18T15:00:00Z'))};
}
const session=(id,day,weight=80,reps=6)=>({id,status:'completed',started_at:'2026-01-'+day+'T10:00:00Z',ended_at:'2026-01-'+day+'T11:00:00Z',notes:'PRIVATE',exercises:[{exercise_id:'bench',measurement:'weight_reps',sets:[{weight,reps,type:'normal',completed:true},{weight:300,reps:8,type:'warmup',completed:true},{weight:500,reps:5,completed:false}]}]});
test('scores completed working sets, refreshes edits, retracts deleted sessions and is repeatable',()=>{
 const {s,g,score}=fixture('leaderboard','estimated');
 const a=session('a','12'),b=session('b','14',85,5);D.reconcile(s,[a,b]);D.reconcile(s,[a,b]);
 assert.equal(s.posts.length,2);assert(!JSON.stringify(s.posts).includes('PRIVATE'));
 assert.equal(score().me.value,estimate({weight:85,reps:5}));assert.equal(score().me.rank,1);
 a.exercises[0].sets[0].weight=100;D.reconcile(s,[a,b]);assert.equal(score().me.value,120);
 D.reconcile(s,[b]);assert.equal(s.posts.length,1);assert.equal(score().me.best.sessionId,'b');
 D.apply(s,'post-delete',{id:s.posts[0].id},[b]);D.reconcile(s,[b]);assert.equal(s.posts.length,0);
 assert.throws(()=>D.apply(s,'module-save',{id:g.id,previous:'wrong',rule:g.challenge}),/changed/);
});
test('pooled reps and fixed-rep benchmark count the correct units and respect enrollment',()=>{
 const a=session('a','14',100,3);
 for(const [kind,metric,target] of [['total','reps',50],['benchmark','load',100]]){
  const {s,g,score}=fixture(kind,metric,{target,minReps:3});
  D.reconcile(s,[session('old','01'),a]);assert.equal(score().me.value,kind==='total'?9:100);
  assert.equal(score().met,kind==='total'?0:1);
  g.challenge.members[0].joinedAt='2026-01-13T00:00:00Z';D.reconcile(s,[a]);assert.equal(score().me.value,kind==='total'?3:100);
 }
});
test('weekly plan counts named slots and weeks, repeated logging one slot cannot finish the plan',()=>{
 const plan={id:'wk',slots:[{weekday:1,templateId:'one'},{weekday:3,templateId:'two'}]};
 const {s,score}=fixture('consistency','planned',{plan,exerciseId:'',exerciseName:''});
 const rows=['05','07','12','13','15'].map((day,i)=>{const row=session('s'+day,day);const slot=plan.slots[[0,1,0,0,1][i]];row.plan_snapshot={weekly_plan:{id:'wk',weekday:slot.weekday,template_id:slot.templateId}};return row;});
 D.reconcile(s,rows.slice(0,4));assert.equal(score().me.value,1);assert.equal(score().me.streak,1);
 D.reconcile(s,rows);assert.equal(score().me.streak,2);assert.equal(score().met,1);
});
test('race finish order, same-score ranks, video requirement and edited proof',()=>{
 const {s,g,score}=fixture('leaderboard','reps',{race:true,target:10,proof:true});
 const a=session('a','12',0,12);D.reconcile(s,[a]);assert.equal(score().me.value,0);
 const p=s.posts[0],video='data:video/mp4;base64,AAAA';
 D.apply(s,'module-video',{id:p.id,video},[a]);assert.equal(score().me.value,12);assert(score().me.finish);
 const peer='peer';s.members.push({groupId:g.id,userId:peer,role:'member'});M.join(g.challenge,peer,null,'2026-01-01T00:00:00Z');
 s.posts.push({...p,id:'earlier',authorId:peer,moduleEntry:{...p.moduleEntry,value:10,performed:'2026-01-11T10:00:00Z'}});
 assert.equal(score().me.rank,2);
 a.exercises[0].sets[0].reps=15;D.reconcile(s,[a]);assert(!p.moduleVideo);assert.equal(score().me.value,0);
});
test('v413 backups remain readable; restoring a module pauses automatic contributions',()=>{
 const {s,g}=fixture('total','workouts',{exerciseId:''});
 const restored=D.validateBackup({format:'workout-groups-backup',data:s});assert(restored.groups[0].challenge.members[0].paused);D.reconcile(restored,[session('a','12')]);assert.equal(restored.posts.length,0);
 delete g.challenge;assert(!D.validateBackup({format:'workout-groups-backup',data:s}).groups[0].challenge);
 assert.throws(()=>M.rule({kind:'total',metric:'bad'}));
});
