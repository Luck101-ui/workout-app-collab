/* One active challenge per group. Scores refer to performed workouts, not upload time. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.WorkoutGroupModules=api;
})(globalThis,()=>{
'use strict';
const templates={
 total:['Shared total','Add everyone’s contributions together.'],
 benchmark:['Benchmark','Count members who reach a target.'],
 consistency:['Consistency','Repeat a goal each week.'],
 leaderboard:['Leaderboard','Rank members by a score.']
};
const metrics={
 workouts:'Completed workouts',reps:'Total reps',volume:'Training volume',distance:'Total distance',
 load:'Heaviest qualifying set',estimated:'Highest estimated 1RM',bestReps:'Most reps in one set',planned:'Every planned session'
};
const choices={total:['workouts','reps','volume','distance'],benchmark:['load','bestReps','estimated'],consistency:['planned','workouts','load'],leaderboard:['estimated','load','bestReps','reps','volume','workouts','distance']};
const bestMetric=m=>['estimated','load','bestReps'].includes(m);
const weightMetric=m=>['estimated','load','volume'].includes(m);
const localDay=value=>{
 const d=new Date(value);
 return Number.isFinite(+d)?[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'):'';
};
function shift(date,n){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function monday(date){return shift(date,-((new Date(date+'T12:00:00Z').getUTCDay()+6)%7));}
function validDay(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;}
function rule(input){
 const {kind,metric}=input;
 if(!Object.hasOwn(choices,kind)||!choices[kind].includes(metric))throw Error('Choose a template and score.');
 const title=String(input.title||'').trim();
 if(!title||title.length>80)throw Error('Enter a challenge name up to 80 characters.');
 if(!validDay(input.start)||input.end&&(!validDay(input.end)||input.end<input.start))throw Error('Choose a valid date range.');
 const race=kind==='leaderboard'&&input.race===true;
 if(race&&bestMetric(metric))throw Error('Choose a cumulative score for a race.');
 const needsTarget=(kind!=='leaderboard'||race)&&metric!=='planned';
 const target=needsTarget?Number(input.target):null;
 if(needsTarget&&(!Number.isFinite(target)||target<=0||target>1e9||(['reps','workouts','bestReps'].includes(metric)&&!Number.isInteger(target))))throw Error('Enter a positive target in the displayed unit.');
 const exerciseId=String(input.exerciseId||''),exerciseName=String(input.exerciseName||'');
 if((!['workouts','planned'].includes(metric)&&!exerciseId)||exerciseId.length>180||exerciseName.length>120)throw Error('Choose an exercise for this score.');
 const minReps=metric==='load'?Number(input.minReps||1):1;
 if(!Number.isInteger(minReps)||minReps<1||minReps>1000)throw Error('Enter a valid minimum rep count.');
 const exactReps=metric==='load'&&input.exactReps===true;
 const weekly=kind==='consistency'&&metric==='load'?Number(input.weekly||1):1;
 if(!Number.isInteger(weekly)||weekly<1||weekly>7)throw Error('Choose 1–7 qualifying sessions each week.');
 return {kind,metric,title,target,race,exerciseId,exerciseName,minReps,exactReps,weekly,start:input.start,end:input.end||'',proof:input.proof===true};
}
function enrolled(challenge,userId){return challenge.members.find(member=>member.userId===userId);}
function planSnapshot(plan){
 if(!plan||typeof plan.id!=='string'||!Array.isArray(plan.slots)||!plan.slots.length||plan.slots.length>100)throw Error('Choose a weekly plan with workouts.');
 const slots=plan.slots.map(s=>({weekday:Number(s.weekday),templateId:String(s.templateId||'')}));
 if(slots.some(s=>!Number.isInteger(s.weekday)||s.weekday<0||s.weekday>7||!s.templateId||s.templateId.length>180))throw Error('Invalid weekly plan.');
 return {id:plan.id,slots};
}
function join(challenge,userId,plan,joinedAt=new Date().toISOString()){
 if(!enrolled(challenge,userId))challenge.members.push({userId,joinedAt,...(challenge.metric==='planned'?{plan:planSnapshot(plan)}:{})});
}
function allowed(c,member,time,now){
 const date=localDay(time);
 return member&&date&&time<=now&&time>=Date.parse(member.joinedAt)&&date>=c.start&&(!c.end||date<=c.end);
}
function evaluate(c,member,workout,estimate){
 if(c.metric==='planned'){
  const plan=workout.plan;
  if(!plan||plan.id!==member.plan?.id)return null;
  const slot=member.plan.slots.find(s=>s.weekday===plan.weekday&&s.templateId===plan.template_id);
  return slot?{value:1,slot:JSON.stringify([slot.weekday,slot.templateId])}:null;
 }
 const exercises=workout.exercises.filter(e=>!c.exerciseId||e.exerciseId===c.exerciseId);
 if(c.metric==='workouts')return (!c.exerciseId||exercises.some(e=>e.sets.length))?{value:1}:null;
 let value=0,best=null;
 for(const exercise of exercises)for(const set of exercise.sets){
  const reps=Number.isInteger(set.reps)&&set.reps>0?set.reps:0;
  const weight=Number.isFinite(set.weight)&&set.weight>0?set.weight:0;
  let n=0;
  if(c.metric==='estimated')n=estimate(set)||0;
  if(c.metric==='load'&&(c.exactReps?reps===c.minReps:reps>=c.minReps))n=weight;
  if(c.metric==='bestReps'||c.metric==='reps')n=reps;
  if(c.metric==='volume')n=weight*reps;
  if(c.metric==='distance')n=Number.isFinite(set.distance)?Math.max(0,set.distance):0;
  if(bestMetric(c.metric)){if(n>value){value=n;best={weight,reps};}}
  else value+=n;
 }
 if(c.kind==='consistency'&&c.metric==='load'&&value<c.target)return null;
 return value>0?{value,...(best?{set:best}:{})}:null;
}
function workoutInput(session){
 return {plan:session.plan_snapshot?.weekly_plan,exercises:(session.exercises||[]).map(e=>({exerciseId:e.exercise_id,sets:(e.sets||[]).filter(set=>set.completed&&set.type!=='warmup')}))};
}
function reconcile(s,g,rows,estimate,addPost){
 const c=g.challenge,member=c&&enrolled(c,s.actorId);
 if(!member||g.demo||g.archived||member.paused)return;
 const since=Date.parse(member.resumedAt||member.joinedAt);
 const previous=new Map(s.posts.filter(p=>p.groupId===g.id&&p.authorId===s.actorId&&p.moduleEntry?.challengeId===c.id&&Date.parse(p.moduleEntry.performed)>=since).map(p=>[p.moduleEntry.sessionId,p]));
 for(const session of rows){
  const time=Date.parse(session.started_at);
  if(time<since||!allowed(c,member,time,Date.now()))continue;
  const score=evaluate(c,member,workoutInput(session),estimate);
  if(!score)continue;
  const origin='challenge:'+c.id+':'+s.actorId+':'+session.id;
  if(s.suppressed.includes(origin))continue;
  const entry={challengeId:c.id,sessionId:session.id,performed:session.started_at,metric:c.metric,...score};
  const post=previous.get(session.id);
  if(post){
   // Proof belongs to the logged result that was attached to it.
   // PostgreSQL JSONB does not preserve object key order.
   const canonical=(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v;
   if(JSON.stringify(post.moduleEntry,canonical)!==JSON.stringify(entry,canonical))delete post.moduleVideo;
   post.moduleEntry=entry;previous.delete(session.id);
  }else addPost(s,g,{kind:'discussion',title:c.title,body:'',origin,moduleEntry:entry,createdAt:session.started_at});
 }
 if(previous.size){const ids=new Set([...previous.values()].map(p=>p.id));s.posts=s.posts.filter(p=>!ids.has(p.id));}
}
function weekScore(c,events,week,slots){
 const entries=events.filter(e=>monday(localDay(e.time))===week);
 if(c.metric==='planned'){
  const counts=new Map();
  for(const e of entries)counts.set(e.slot,(counts.get(e.slot)||0)+1);
  return slots.reduce((n,s)=>{const key=JSON.stringify([s.weekday,s.templateId]),count=counts.get(key)||0;if(!count)return n;counts.set(key,count-1);return n+1;},0);
 }
 return entries.length;
}
function summary(s,g,estimate,now=Date.now()){
 const c=g.challenge,week=monday(c.end&&localDay(now)>c.end?c.end:localDay(now));
 const members=new Set(s.members.filter(m=>m.groupId===g.id&&m.active!==false).map(m=>m.userId));
 const records=new Map(c.members.filter(m=>members.has(m.userId)).map(m=>[m.userId,{member:m,events:[],pending:[]}]));
 for(const p of s.posts){
  const row=records.get(p.authorId);if(p.groupId!==g.id||!row)continue;
  let entry=p.moduleEntry;
  if(g.demo&&p.kind==='workout'&&p.snapshot){
   const score=evaluate(c,row.member,p.snapshot,estimate);
   if(score)entry={challengeId:c.id,performed:p.snapshot.startedAt,...score};
  }
  if(entry?.challengeId!==c.id)continue;
  const time=Date.parse(entry.performed);
  if(!allowed(c,row.member,time,now))continue;
  const event={...entry,time,postId:p.id,video:!!p.moduleVideo};
  (c.proof&&!event.video?row.pending:row.events).push(event);
 }
 const rows=[...records.values()];
 for(const row of rows){
  row.events.sort((a,b)=>a.time-b.time||a.postId.localeCompare(b.postId));
  let total=0;
  for(const e of row.events){
   total+=e.value;
   if(!row.best||e.value>row.best.value)row.best=e;
   if(c.race&&!row.finish&&total>=c.target)row.finish=e.time;
  }
  row.last=row.events.at(-1);
  row.value=bestMetric(c.metric)?row.best?.value||0:total;
  row.thisWeek=row.events.filter(e=>monday(localDay(e.time))===week).reduce((n,e)=>n+e.value,0);
  if(c.kind==='consistency'){
   row.goal=c.metric==='planned'?row.member.plan.slots.length:c.metric==='load'?c.weekly:c.target;
   row.value=weekScore(c,row.events,week,row.member.plan?.slots);row.met=row.value>=row.goal;
   row.streak=0;
   for(let w=row.met?week:shift(week,-7);weekScore(c,row.events,w,row.member.plan?.slots)>=row.goal;w=shift(w,-7))row.streak++;
  }else row.met=row.value>=c.target&&c.target!==null;
 }
 rows.sort((a,b)=>c.race&&(a.finish||b.finish)?(a.finish||Infinity)-(b.finish||Infinity):b.value-a.value||a.member.userId.localeCompare(b.member.userId));
 let lastKey=null,rank=0;
 rows.forEach((r,i)=>{const key=c.race&&r.finish?'finish'+r.finish:'value'+r.value;if(key!==lastKey)rank=i+1;r.rank=r.events.length?rank:null;lastKey=key;});
 return {rows,me:rows.find(r=>r.member.userId===s.actorId),total:rows.reduce((n,r)=>n+r.value,0),met:rows.filter(r=>r.met).length,weekTotal:rows.reduce((n,r)=>n+r.thisWeek,0)};
}
function validVideo(value){
 return typeof value==='string'&&value.length<=4*1024*1024&&/^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}
return {templates,choices,metrics,bestMetric,weightMetric,localDay,rule,join,enrolled,planSnapshot,reconcile,summary,validVideo};
});
