/* Shared group rules for local profiles and authenticated server commands. */
(function(root,factory){const value=factory();if(typeof module==='object'&&module.exports)module.exports=value;else root.WorkoutGroups=value;})(typeof window==='object'?window:globalThis,()=>{
'use strict';
const uuid=()=>crypto.randomUUID(),iso=()=>new Date().toISOString(),copy=v=>JSON.parse(JSON.stringify(v));
const A=typeof module==='object'&&module.exports?require('./avatars.js'):globalThis.WorkoutAvatars,Demo=typeof module==='object'&&module.exports?require('./social-demo.js'):globalThis.WorkoutSocialDemo;
const Modules=typeof module==='object'&&module.exports?require('./group-modules.js'):globalThis.WorkoutGroupModules;
const estimate=set=>(typeof module==='object'&&module.exports?require('./analytics/progression.js'):globalThis.WorkoutProgression).estimate(set);
const themes=['mountains','ocean','sunrise','forest'];
const day=value=>{const d=new Date(value);return Number.isFinite(+d)?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:'';};
const text=(value,max,label,required=true)=>{const s=String(value??'').trim();if((required&&!s)||s.length>max)throw Error(`${label}: ${required?'enter 1':'use 0'}–${max} characters`);return s;};
const number=(v,min,max,label)=>{if(v===''||v===null||!Number.isFinite(Number(v))||Number(v)<min||Number(v)>max)throw Error(`Enter a valid ${label}`);return Number(v);};
const setupKey=s=>s?JSON.stringify([s.equipment_id||s.equipment_name||null,(s.adjustments||[]).map(a=>[a.id,a.unit,a.value??null]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))]):'unknown';
function initial(){return {schema:1,actorId:uuid(),groups:[],members:[],friends:[],contacts:[],feedHiddenGroups:[],workoutAudiences:[],autoFriendsSince:null,posts:[],goals:[],participations:[],suppressed:[]};}
// Local profiles and saved friend contacts only; this is not an online account directory.
function people(s){const found=new Map();for(const m of [...s.members,...(s.contacts||[]).map(p=>({...p,userId:p.id}))]){if(m.userId===s.actorId||found.has(m.userId))continue;found.set(m.userId,{id:m.userId,name:String(m.name||'Member').slice(0,80),photo:photo(m.photo),avatar:A.valid(m.avatar)?m.avatar:A.fallback(m.userId),bio:String(m.bio||'').slice(0,240),demo:!!m.demo});}return [...found.values()].sort((a,b)=>a.name.localeCompare(b.name));}
function photo(value){return A.photo(value);}
function friendIds(s){return Array.isArray(s.friends)?s.friends:[];}
function demoPartner(s){
 const friends=people(s).filter(p=>p.demo&&!p.id.startsWith('presence:')&&friendIds(s).includes(p.id));
 return (s.demoPartnerId===undefined?friends.find(p=>p.name==='Jess'):friends.find(p=>p.id===s.demoPartnerId))||null;
}
// Friends views only derive from explicit local relationships and shared active groups.
const friendSearchKey=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().trim();
function friendDirectory(s,query=''){
 const ids=new Set(friendIds(s));
 return contactDirectory(people(s).filter(p=>ids.has(p.id)),query);
}
function contactDirectory(all,query=''){
 const q=friendSearchKey(query),sections=new Map();
 for(const person of all.filter(p=>friendSearchKey(p.name).includes(q))){const first=friendSearchKey(person.name).charAt(0).toUpperCase(),letter=/^[A-Z]$/.test(first)?first:'#';if(!sections.has(letter))sections.set(letter,[]);sections.get(letter).push(person);}
 return {total:all.length,count:[...sections.values()].reduce((n,ps)=>n+ps.length,0),sections:[...sections].sort(([a],[b])=>a==='#'?1:b==='#'?-1:a.localeCompare(b)).map(([letter,people])=>({letter,people:people.sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base',numeric:true}))}))};
}
function activityTime(post){
 const w=post.kind==='workout'?post.snapshot:null,start=Date.parse(w?.startedAt),minutes=w?.minutes,end=start+minutes*60000;
 return w&&Number.isFinite(start)&&typeof minutes==='number'&&Number.isFinite(minutes)&&minutes>=0&&Number.isFinite(end)&&Math.abs(end)<=8640000000000000?new Date(end).toISOString():post.createdAt;
}
function friendActivity(s,max=20){
 const friends=new Set(friendIds(s)),active=new Set(s.groups.filter(g=>!g.archived&&membership(s,g.id)).map(g=>g.id)),seen=new Set();
 // Select the newest shared snapshot per workout, then order by when the activity happened.
 return s.posts.filter(p=>friends.has(p.authorId)&&active.has(p.groupId)&&s.members.some(m=>m.groupId===p.groupId&&m.userId===p.authorId)&&Number.isFinite(Date.parse(p.createdAt))).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||a.id.localeCompare(b.id)).filter(p=>{const key=p.kind==='workout'&&p.snapshot?.sessionId?`${p.authorId}:workout:${p.snapshot.sessionId}`:p.id;if(seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>Date.parse(activityTime(b))-Date.parse(activityTime(a))||Date.parse(b.createdAt)-Date.parse(a.createdAt)||a.id.localeCompare(b.id)).slice(0,Math.max(0,Math.min(s.posts.length,Number.isFinite(max)?Math.floor(max):20)));
}
// Audience rules are shared by the feed, details, reactions and replies.
function canViewPost(s,p){
 if(!p)return false;
 if(p.groupId)return s.groups.some(g=>g.id===p.groupId&&!g.archived)&&!!membership(s,p.groupId);
 return p.audience==='friends'&&(p.authorId===s.actorId||friendIds(s).includes(p.authorId));
}
function activityFeed(s,max=20){
 const muted=new Set(s.feedHiddenGroups||[]),seen=new Set();
 return s.posts.filter(p=>p.authorId!==s.actorId&&p.kind==='workout'&&Array.isArray(p.snapshot?.exercises)&&canViewPost(s,p)&&(!p.groupId||!muted.has(p.groupId))&&Number.isFinite(Date.parse(p.createdAt)))
 .sort((a,b)=>Date.parse(b.updatedAt||b.createdAt)-Date.parse(a.updatedAt||a.createdAt)||Number(!!a.groupId)-Number(!!b.groupId)||a.id.localeCompare(b.id))
 .filter(p=>{const key=p.kind==='workout'&&p.snapshot?.sessionId?`${p.authorId}:workout:${p.snapshot.sessionId}`:p.id;if(seen.has(key))return false;seen.add(key);return true;})
 .sort((a,b)=>Date.parse(activityTime(b))-Date.parse(activityTime(a))||Date.parse(b.createdAt)-Date.parse(a.createdAt)||a.id.localeCompare(b.id))
 .slice(0,Math.max(0,Math.min(s.posts.length,Number.isFinite(max)?Math.floor(max):20)));
}
function workoutSharing(s,sessionId){
 const posts=s.posts.filter(p=>p.authorId===s.actorId&&p.kind==='workout'&&p.snapshot?.sessionId===sessionId),p=posts.find(p=>!p.groupId)||posts[0];
 return {friends:posts.some(p=>!p.groupId&&p.audience==='friends'),groupIds:posts.filter(p=>p.groupId).map(p=>p.groupId),body:p?.body||'',photo:p?.photo||'',highlight:p?.highlight||'',averageBpm:p?.averageBpm??null,includeRecords:p?.includeRecords!==false};
}
function setWorkoutAudience(s,id,friends,groupIds){
 text(id,180,'Workout identity');
 if(typeof friends!=='boolean'||!Array.isArray(groupIds))throw Error('Choose a workout audience');
 const selected=[...new Set(groupIds)];for(const gid of selected){const g=groupFor(s,gid);if(g.demo)throw Error('Real workouts are kept out of the demo group');}
 s.workoutAudiences=(s.workoutAudiences||[]).filter(v=>v.sessionId!==id);
 s.workoutAudiences.push({sessionId:id,friends,groupIds:selected});
 // Removing an audience also removes its conversation; the workout stays private in History.
 s.posts=s.posts.filter(p=>p.authorId!==s.actorId||p.kind!=='workout'||p.snapshot?.sessionId!==id||(p.groupId?selected.includes(p.groupId):friends));
}
function shareFriends(s,session,rows){
 const origin=`workout:${session.id}:friends:${s.actorId}`,data=snapshot(session,rows),existing=s.posts.find(p=>p.origin===origin);
 s.suppressed=s.suppressed.filter(k=>k!==origin);
 if(existing){existing.snapshot=data;existing.title=data.name;existing.updatedAt=iso();return existing;}
 return addPost(s,null,{audience:'friends',kind:'workout',title:data.name,body:'',origin,snapshot:data});
}
// A public-facing projection of already-shared records, never the private workout store.
function sharedProfile(s,id){
 const person=people(s).find(p=>p.id===id);if(!person)return null;
 const groups=s.groups.filter(g=>!g.archived&&[s.actorId,id].every(who=>membership(s,g.id,who))),ids=new Set(groups.map(g=>g.id)),seen=new Set();
 const workouts=s.posts.filter(p=>p.kind==='workout'&&p.authorId===id&&(ids.has(p.groupId)||(!p.groupId&&canViewPost(s,p)))&&p.profileVisible!==false&&p.snapshot&&Number.isFinite(Date.parse(p.snapshot.startedAt))).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).filter(p=>{const key=p.snapshot.sessionId||p.id;if(seen.has(key))return false;seen.add(key);return true;}).map(p=>{const w=p.snapshot,minutes=typeof w.minutes==='number'&&Number.isFinite(w.minutes)&&w.minutes>=0?w.minutes:null,end=minutes===null?NaN:new Date(Date.parse(w.startedAt)+minutes*60000).getTime();return {id:w.sessionId||p.id,postId:p.id,name:String(w.name||p.title),status:'completed',started_at:w.startedAt,ended_at:Number.isFinite(end)?new Date(end).toISOString():null,minutes,groupName:groups.find(g=>g.id===p.groupId)?.title||'Friends',exercises:w.exercises.map(e=>({name:e.name,measurement:e.measurement,sets:e.sets.map(v=>({weight:v.weight??null,reps:v.reps??null,duration:v.duration??null,distance:v.distance??null,type:'normal',completed:true}))}))};}).sort((a,b)=>Date.parse(b.started_at)-Date.parse(a.started_at));
 const goals=s.goals.filter(g=>g.groupId&&ids.has(g.groupId)&&!g.archived&&g.profileVisible!==false).flatMap(g=>{const part=s.participations.find(p=>p.goalId===g.id&&p.userId===id&&p.profileVisible!==false);return part?[{id:g.id,title:g.title,kind:g.kind,target:g.target,unit:g.unit||'',value:part.value||0,met:!!part.met,groupName:groups.find(v=>v.id===g.groupId).title}]:[];});
 return {person,groups:groups.map(g=>({id:g.id,title:g.title})),workouts,goals};
}
function completed(rows,now=Date.now()){const found=new Map();for(const s of rows||[])if(s&&s.status==='completed'&&Number.isFinite(Date.parse(s.started_at))&&Date.parse(s.started_at)<=now)found.set(s.id,s);return [...found.values()].sort((a,b)=>Date.parse(a.started_at)-Date.parse(b.started_at));}
const working=e=>(e.sets||[]).filter(s=>s.completed&&s.type!=='warmup');
const weighted=e=>['weight_reps','weighted_bodyweight'].includes(e.measurement);
const validLoad=s=>typeof s.weight==='number'&&Number.isFinite(s.weight)&&s.weight>=0&&typeof s.reps==='number'&&Number.isFinite(s.reps)&&s.reps>0;
function records(session,rows){
 const previous=completed(rows).filter(s=>Date.parse(s.started_at)<Date.parse(session.started_at)),best=new Map(),current=new Map();
 function collect(s,map){for(const e of s.exercises||[])if(weighted(e))for(const set of working(e).filter(validLoad)){const k=JSON.stringify([e.exercise_id,setupKey(set.setup)]),old=map.get(k);if(!old||set.weight>old.weight)map.set(k,{exerciseId:e.exercise_id,name:e.name,weight:set.weight,reps:set.reps,setup:setupKey(set.setup)});}}
 previous.forEach(s=>collect(s,best));collect(session,current);
 return [...current.entries()].filter(([k,v])=>best.has(k)&&v.weight>best.get(k).weight).map(([k,v])=>({...v,previous:best.get(k).weight}));
}
function snapshot(session,rows){
 if(!completed([session]).length)throw Error('Only completed workouts can be shared');
 const exercises=(session.exercises||[]).map(e=>({exerciseId:e.exercise_id,name:String(e.name||'Exercise'),measurement:e.measurement,sets:working(e).map(s=>({weight:s.weight??null,reps:s.reps??null,duration:s.duration??null,distance:s.distance??null}))})).filter(e=>e.sets.length),elapsed=(Date.parse(session.ended_at)-Date.parse(session.started_at))/60000;
 const included=(session.exercises||[]).filter(e=>working(e).length);
 const sharedRecords=records(session,rows).map(({exerciseId,name,weight,reps,previous,setup})=>{
  const exerciseIndex=included.findIndex(e=>e.exercise_id===exerciseId&&working(e).some(s=>s.weight===weight&&s.reps===reps&&setupKey(s.setup)===setup));
  const setIndex=working(included[exerciseIndex]).findIndex(s=>s.weight===weight&&s.reps===reps&&setupKey(s.setup)===setup);
  return {exerciseId,name,weight,reps,previous,exerciseIndex,setIndex};
 });
 return {sessionId:session.id,name:session.name,startedAt:session.started_at,minutes:Number.isFinite(elapsed)&&elapsed>=0?Math.round(elapsed):null,exercises,sets:exercises.reduce((n,e)=>n+e.sets.length,0),records:sharedRecords};
}
function progress(goal,part,rows){
 if(goal.kind==='direction')return {value:null,met:false,percent:null};
 const eligible=completed(rows).filter(s=>day(s.started_at)>=goal.startDay);let value=0;
 if(goal.kind==='workouts')value=eligible.length;
 else if(goal.kind==='weight'){for(const s of eligible)for(const e of s.exercises||[])if(e.exercise_id===goal.exerciseId&&weighted(e))for(const set of working(e))if(validLoad(set)&&set.reps>=goal.minReps)value=Math.max(value,set.weight);}
 else value=part.manual||0;
 return {value,met:value>=goal.target,percent:Math.min(100,Math.max(0,value/goal.target*100))};
}
// Optional personal planning context. Older goal records and backups remain valid.
function goalContext(value={},previous={}){
 const field=key=>Object.prototype.hasOwnProperty.call(value,key)?value[key]:previous[key];
 const priority=field('priority')||'normal',reviewDay=field('reviewDay')||null,templateId=field('templateId')||null;
 if(!['primary','normal','supporting'].includes(priority))throw Error('Choose a goal priority');
 if(reviewDay&&(!/^\d{4}-\d{2}-\d{2}$/.test(reviewDay)||day(reviewDay+'T12:00:00')!==reviewDay))throw Error('Choose a valid review date');
 return {priority,reviewDay,templateId:templateId?text(templateId,180,'Linked template'):null,note:text(field('note'),500,'Goal note',false)};
}
function ownGoals(s,rows=[]){
 if(!s)return [];
 return s.goals.filter(g=>(!g.groupId&&g.authorId===s.actorId)||s.participations.some(p=>p.goalId===g.id&&p.userId===s.actorId)).map(goal=>{
  const part=s.participations.find(p=>p.goalId===goal.id&&p.userId===s.actorId);
  return {goal,part,...progress(goal,part||{},rows)};
 }).sort((a,b)=>Number(a.met)-Number(b.met)||({primary:0,normal:1,supporting:2}[a.goal.priority||'normal']-({primary:0,normal:1,supporting:2}[b.goal.priority||'normal']))||a.goal.title.localeCompare(b.goal.title)||a.goal.id.localeCompare(b.goal.id));
}
const goalIntent=goal=>goal.kind==='direction'?goal.intent:goal.kind==='weight'?'strength':goal.kind==='workouts'?'fitness':'custom';
function focusGoal(s,rows,settings){const id=settings?.id;return typeof id==='string'?ownGoals(s,rows).find(e=>e.goal.id===id&&!e.goal.archived)||null:null;}
// Prefer a saved primary. Older records without one use their creation order.
function activePersonal(entries){
 return entries.filter(({goal,met})=>!goal.groupId&&!goal.archived&&!met).sort((a,b)=>
  Number(b.goal.priority==='primary')-Number(a.goal.priority==='primary')||
  (a.goal.createdAt||'').localeCompare(b.goal.createdAt||'')||a.goal.id.localeCompare(b.goal.id));
}
function setPrimary(state,goal){
 for(const other of state.goals){
  if(!other.groupId&&other.authorId===state.actorId&&other.priority==='primary'&&other.id!==goal.id)other.priority='normal';
 }
 goal.priority='primary';
}
function goalModules(goal){return goalIntent(goal)==='muscle'?['start-workout','muscle-distribution','core-overview','template-chooser']:goalIntent(goal)==='fitness'?['start-workout','monthly-workouts','weekly-review','recent-history']:goalIntent(goal)==='strength'?['start-workout','template-chooser']:['start-workout','weekly-review'];}
function directionFields(value){
 if(!['strength','muscle','fitness'].includes(value.intent))throw Error('Choose a training direction');
 return {intent:value.intent,target:null,exerciseId:value.intent==='strength'?text(value.exerciseId,160,'Exercise'):null,minReps:1,unit:''};
}
function membership(s,id,userId=s.actorId){return s.members.find(m=>m.groupId===id&&m.userId===userId&&m.active!==false);}
function role(s,id,userId=s.actorId){const m=membership(s,id,userId);return m?.role==='owner'?'admin':m?.role||null;}
function permissions(s,id){const g=s.groups.find(g=>g.id===id),r=g?role(s,id):null,admin=r==='admin'&&g.ownerId===s.actorId;return {role:r,admin,manage:!!g&&!g.archived&&(admin||r==='coadmin'),participate:!!g&&!g.archived&&!!r};}
function groupFor(s,id){const g=s.groups.find(g=>g.id===id&&!g.archived);if(!g||!membership(s,id))throw Error('Group is unavailable');return g;}
function owner(s,g){if(!permissions(s,g.id).admin)throw Error('Only the group Admin can do this');}
function manager(s,g){if(!permissions(s,g.id).manage)throw Error('Only an Admin or Co-admin can manage this group');}
function canManageMember(s,id,userId){const p=permissions(s,id),r=role(s,id,userId);return p.manage&&userId!==s.actorId&&!!r&&r!=='admin'&&(p.admin||r==='member');}
function removeGroup(s,g,keepFriends=true){
 const goals=new Set(s.goals.filter(x=>x.groupId===g.id).map(x=>x.id));
 if(keepFriends){const known=new Map((s.contacts||[]).map(p=>[p.id,p]));for(const p of people(s))if(friendIds(s).includes(p.id))known.set(p.id,p);s.contacts=[...known.values()];}
 s.groups=s.groups.filter(x=>x.id!==g.id);s.members=s.members.filter(x=>x.groupId!==g.id);s.posts=s.posts.filter(x=>x.groupId!==g.id);s.goals=s.goals.filter(x=>!goals.has(x.id));s.participations=s.participations.filter(x=>!goals.has(x.goalId));
 if(!keepFriends)s.contacts=(s.contacts||[]).filter(p=>!p.demo||s.members.some(m=>m.userId===p.id));
 s.friends=friendIds(s).filter(id=>people(s).some(p=>p.id===id));s.suppressed=s.suppressed.filter(k=>!k.includes(g.id)&&![...goals].some(id=>k.includes(id)));
}
function memberName(s,userId,name){return userId===s.actorId?(name||'You'):s.members.find(m=>m.userId===userId)?.name||(s.contacts||[]).find(p=>p.id===userId)?.name||'Member';}
function addPost(s,g,fields){const p={id:uuid(),groupId:g?.id||null,authorId:s.actorId,createdAt:iso(),reactions:[],replies:[],...fields};s.posts.push(p);return p;}
function share(s,g,session,rows){if(g.demo)throw Error('Real workouts are kept out of the demo group');const origin=`workout:${session.id}:${g.id}:${s.actorId}`,data=snapshot(session,rows),existing=s.posts.find(p=>p.origin===origin);s.suppressed=s.suppressed.filter(k=>k!==origin);if(existing){existing.snapshot=data;existing.title=data.name;existing.updatedAt=iso();return existing;}return addPost(s,g,{kind:'workout',title:data.name,body:'',origin,snapshot:data});}
function reconcile(s,rows,scoreModules=true){
 const challenges=s.groups.filter(g=>g.challenge&&!g.archived&&membership(s,g.id));
 if(scoreModules&&challenges.length){const finished=completed(rows);for(const g of challenges)Modules.reconcile(s,g,finished,estimate,addPost);}
 for(const part of s.participations.filter(p=>p.userId===s.actorId)){
  const goal=s.goals.find(g=>g.id===part.goalId);if(!goal||goal.archived||(goal.demo&&goal.kind!=='manual'))continue;
  const result=progress(goal,part,rows);part.value=result.value;part.met=result.met;
  if(result.met&&!part.achievedAt)part.achievedAt=iso();if(!result.met)part.achievedAt=null;
  if(goal.groupId){const g=s.groups.find(g=>g.id===goal.groupId&&!g.archived);if(!g||!membership(s,g.id))continue;const origin=`goal:${goal.id}:${part.userId}`,post=s.posts.find(p=>p.origin===origin);if(!result.met)s.posts=s.posts.filter(p=>p.origin!==origin);else if(post)post.title=goal.title;else if(!s.suppressed.includes(origin))addPost(s,g,{kind:'achievement',title:goal.title,body:'Goal achieved',origin,goalId:goal.id,createdAt:part.achievedAt});}
 }
 // Opt-in only. A stable origin prevents duplicate shares after reloads, retries and multi-tab writes.
 for(const g of s.groups.filter(g=>g.autoSince&&!g.archived&&!g.demo&&membership(s,g.id)))for(const session of completed(rows)){
  const choice=(s.workoutAudiences||[]).find(v=>v.sessionId===session.id);if(session.import_source||(s.connected&&!choice)||choice&&!choice.groupIds.includes(g.id))continue;
  const origin=`workout:${session.id}:${g.id}:${s.actorId}`;
  if(Date.parse(session.ended_at)<=Date.now()&&Date.parse(session.ended_at)>=Date.parse(g.autoSince)&&!s.posts.some(p=>p.origin===origin)&&!s.suppressed.includes(origin))share(s,g,session,rows);
 }
 for(const session of completed(rows)){
  const choice=(s.workoutAudiences||[]).find(v=>v.sessionId===session.id),origin=`workout:${session.id}:friends:${s.actorId}`;
  const automatic=!s.connected&&!session.import_source&&s.autoFriendsSince&&Date.parse(session.ended_at)>=Date.parse(s.autoFriendsSince)&&Date.parse(session.ended_at)<=Date.now();
  if((choice?choice.friends:automatic)&&!s.posts.some(p=>p.origin===origin)&&!s.suppressed.includes(origin))shareFriends(s,session,rows);
 }
}
function apply(s,command,args={},rows=[]){
 migrate(s);const a=args;let result=null;
 if(command==='module-save'){
  const g=groupFor(s,a.id);manager(s,g);
  if((g.challenge?.id||'')!==a.previous)throw Error('The module changed. Reopen the library.');
  const c={...Modules.rule(a.rule),id:uuid(),members:[]};
  if(g.demo&&c.metric!=='planned')for(const m of s.members.filter(m=>m.groupId===g.id&&m.demo&&m.active!==false))Modules.join(c,m.userId,null,new Date(c.start+'T00:00:00').toISOString());
  g.challenge=c;result=c.id;
 }else if(command==='module-join'||command==='module-leave'){
  const g=groupFor(s,a.id),c=g.challenge;
  if(!c||c.id!==a.challengeId)throw Error('This challenge changed. Reopen Overview.');
  if(command==='module-join'){
   if(c.end&&day(Date.now())>c.end)throw Error('This challenge has ended.');
   const member=Modules.enrolled(c,s.actorId);
   if(member?.paused){member.paused=false;member.resumedAt=iso();}
   else Modules.join(c,s.actorId,a.plan);
  }else c.members=c.members.filter(m=>m.userId!==s.actorId);
 }else if(command==='module-video'){
  const p=s.posts.find(p=>p.id===a.id);if(!p?.moduleEntry||p.authorId!==s.actorId)throw Error('Choose one of your challenge entries.');
  const g=groupFor(s,p.groupId);
  if(g.challenge?.id!==p.moduleEntry.challengeId||!Modules.enrolled(g.challenge,s.actorId))throw Error('Join the current challenge first.');
  if(a.expected&&JSON.stringify(a.expected)!==JSON.stringify(p.moduleEntry))throw Error('This result changed. Review it before attaching a video.');
  if(!Modules.validVideo(a.video))throw Error('Choose an MP4, MOV or WebM clip smaller than 3 MB.');
  const used=s.posts.reduce((n,other)=>n+(other.id===p.id?0:other.moduleVideo?.length||0),0);
  if(used+a.video.length>32*1024*1024)throw Error('Video storage is full. Remove an older clip first.');
  p.moduleVideo=a.video;
 }else if(command==='module-video-remove'){
  const p=s.posts.find(p=>p.id===a.id);if(!p||p.authorId!==s.actorId)throw Error('Choose one of your entries.');
  groupFor(s,p.groupId);delete p.moduleVideo;
 }else if(command==='feed-group'){
  groupFor(s,a.id);if(typeof a.show!=='boolean')throw Error('Choose whether to show this group');
  s.feedHiddenGroups=s.feedHiddenGroups.filter(id=>id!==a.id);if(!a.show)s.feedHiddenGroups.push(a.id);
 }else if(command==='friends-auto'){
  if(typeof a.enabled!=='boolean')throw Error('Choose whether to share future workouts');
  s.finishFriends=a.enabled;
  s.autoFriendsSince=a.enabled?(s.autoFriendsSince||iso()):null;
 }else if(command==='workout-audience'){
  setWorkoutAudience(s,a.sessionId,a.friends,a.groupIds||[]);
 }else if(command==='workout-post'){
  const session=rows.find(v=>v.id===a.sessionId),snap=snapshot(session,rows);
  const fields={body:text(a.body,4000,'Caption',false),highlight:text(a.highlight,240,'Workout highlight',false),photo:photo(a.photo),includeRecords:a.includeRecords!==false};
  if(a.averageBpm!==undefined){
   const bpm=a.averageBpm===null||a.averageBpm===''?null:Number(a.averageBpm);
   if(bpm!==null&&(!Number.isInteger(bpm)||bpm<1||bpm>999))throw Error('Enter average BPM as a positive whole number of up to three digits.');
   fields.averageBpm=bpm;
  }
  if(a.photo&&!fields.photo)throw Error('Choose a JPEG, PNG or WebP photo under 500 KB');
  setWorkoutAudience(s,session.id,a.friends,a.groupIds||[]);
  const posts=[];if(a.friends)posts.push(shareFriends(s,session,rows));
  for(const id of [...new Set(a.groupIds||[])])posts.push(share(s,groupFor(s,id),session,rows));
  for(const p of posts)Object.assign(p,fields,{snapshot:{...snap,records:fields.includeRecords?snap.records:[]},updatedAt:iso()});result=posts[0]?.id||null;
 }else if(command==='presence-contact'){
  if(typeof a.id!=='string'||!/^presence:[a-f0-9-]{36}$/.test(a.id))throw Error('Invalid activity connection');
  const values={id:a.id,name:text(a.name,80,'Friend name'),demo:false};
  const existing=(s.contacts||[]).find(p=>p.id===a.id);if(existing)Object.assign(existing,values);else s.contacts.push(values);
  if(!friendIds(s).includes(a.id))s.friends.push(a.id);result=a.id;
 }else if(command==='demo-partner'){
  if(a.id!==null&&!people(s).some(p=>p.demo&&!p.id.startsWith('presence:')&&p.id===a.id&&friendIds(s).includes(p.id)))throw Error('Choose a demo friend.');
  s.demoPartnerId=a.id;
 }else if(command==='friend-add'||command==='friend-remove'){
  if(command==='friend-remove'&&demoPartner(s)?.id===a.id)s.demoPartnerId=null;
  if(!people(s).some(p=>p.id===a.id))throw Error('Profile unavailable');
  s.friends=friendIds(s).filter(id=>id!==a.id);if(command==='friend-add')s.friends.push(a.id);
 }else if(command==='group-save'){
  let g=a.id?s.groups.find(g=>g.id===a.id):null;if(a.id&&!g)throw Error('Group not found');if(g)manager(s,g);
  const values={title:text(a.title,70,'Group name'),description:text(a.description,240,'Description',false),theme:themes.includes(a.theme)?a.theme:'mountains'};
  if(!g){g={id:uuid(),ownerId:s.actorId,createdAt:iso(),archived:false,demo:false,autoSince:null,...values};s.groups.push(g);s.members.push({groupId:g.id,userId:s.actorId,role:'admin',name:'You',avatar:A.defaultId});}else Object.assign(g,values);
  if(!g.demo)g.autoSince=a.auto?(g.autoSince||iso()):null;result=g.id;
 }else if(command==='group-archive'){const g=s.groups.find(g=>g.id===a.id);if(!g)throw Error('Group not found');owner(s,g);g.archived=!g.archived;g.autoSince=null;
 }else if(command==='group-delete'){
  const g=s.groups.find(g=>g.id===a.id);if(!g)throw Error('Group not found');owner(s,g);removeGroup(s,g);
 }else if(command==='member-add'){
  const g=groupFor(s,a.id);manager(s,g);const person=people(s).find(p=>p.id===a.userId);
  if(!person||!friendIds(s).includes(a.userId))throw Error('Choose someone from your friends');
  if(!membership(s,g.id,a.userId)){
   const old=s.members.find(m=>m.groupId===g.id&&m.userId===a.userId),values={groupId:g.id,userId:person.id,name:person.name,photo:person.photo,avatar:person.avatar,bio:person.bio,demo:person.demo,role:'member',active:true};
   if(old)Object.assign(old,values);else s.members.push(values);
  }
 }else if(command==='member-role'){
  const g=groupFor(s,a.id);owner(s,g);const m=membership(s,g.id,a.userId);
  if(!m||m.userId===g.ownerId)throw Error('The group Admin cannot be changed here');
  if(!['coadmin','member'].includes(a.role))throw Error('Choose Co-admin or Member');m.role=a.role;
 }else if(command==='member-remove'){
  const g=groupFor(s,a.id);manager(s,g);
  if(!canManageMember(s,g.id,a.userId))throw Error('You cannot remove this member');
  const m=membership(s,g.id,a.userId);m.active=false;m.role='member';
  if(g.challenge)g.challenge.members=g.challenge.members.filter(p=>p.userId!==a.userId);
  const goals=new Set(s.goals.filter(x=>x.groupId===g.id).map(x=>x.id));s.participations=s.participations.filter(x=>x.userId!==a.userId||!goals.has(x.goalId));
 }else if(command==='post-create'){
  const g=a.groupId?groupFor(s,a.groupId):null,kind=a.kind;if(!['discussion','poll','conversation'].includes(kind))throw Error('Choose a post type');
  const fields={kind,...(!g?{audience:'friends'}:{}),title:text(a.title,120,kind==='poll'?'Poll question':'Title'),body:text(a.body,4000,'Message',kind!=='poll')};
  if(kind==='poll'){fields.options=(a.options||[]).map(v=>text(v,100,'Poll option'));if(fields.options.length<2||fields.options.length>6||new Set(fields.options.map(v=>v.toLowerCase())).size!==fields.options.length)throw Error('Use 2–6 distinct poll options');fields.votes={};}result=addPost(s,g,fields).id;
 }else if(['react','vote','reply','post-delete'].includes(command)){
  const p=s.posts.find(p=>p.id===a.id);if(!p)throw Error('Post not found');const g=p.groupId?groupFor(s,p.groupId):null;if(!canViewPost(s,p))throw Error('Post is unavailable');
  if(command==='react')p.reactions=p.reactions.includes(s.actorId)?p.reactions.filter(id=>id!==s.actorId):[...p.reactions,s.actorId];
  if(command==='vote'){if(p.kind!=='poll'||!Number.isInteger(a.option)||a.option<0||a.option>=p.options.length)throw Error('Choose a poll option');p.votes[s.actorId]=a.option;}
  if(command==='reply'){p.replies.push({id:uuid(),authorId:s.actorId,body:text(a.body,2000,'Reply'),createdAt:iso()});}
  if(command==='post-delete'){if(p.authorId!==s.actorId&&!permissions(s,g?.id).manage)throw Error('Cannot remove this post');if(p.origin&&!s.suppressed.includes(p.origin))s.suppressed.push(p.origin);s.posts=s.posts.filter(x=>x.id!==p.id);}
 }else if(command==='share'){
  const selected=[...new Set(a.groupIds||[])];if(!selected.length)throw Error('Choose at least one group');const session=rows.find(s=>s.id===a.sessionId);for(const id of selected)share(s,groupFor(s,id),session,rows);
 }else if(command==='goal-save'){
  let goal=a.id?s.goals.find(g=>g.id===a.id):null;if(a.id&&!goal)throw Error('Goal not found');if(goal&&goal.authorId!==s.actorId)throw Error('Only the creator can edit this goal');
  const groupId=goal?goal.groupId:(a.groupId||null);if(groupId)groupFor(s,groupId);
  const kind=a.kind;if(groupId&&s.groups.find(g=>g.id===groupId).demo&&kind!=='manual')throw Error('Use manual milestones in the demo group');if(!['workouts','weight','manual','direction'].includes(kind))throw Error('Choose a goal type');
  const startDay=text(a.startDay,10,'Start date');if(!/^\d{4}-\d{2}-\d{2}$/.test(startDay)||day(startDay+'T12:00:00')!==startDay)throw Error('Choose a valid start date');
  if(kind==='direction'&&groupId)throw Error('Training directions are personal goals');
  const values={title:text(a.title,100,'Goal title'),kind,startDay,...(kind==='direction'?directionFields(a):{intent:null,target:number(a.target,.01,100000,'target'),exerciseId:kind==='weight'?text(a.exerciseId,160,'Exercise'):null,minReps:kind==='weight'?number(a.minReps,1,1000,'minimum reps'):1,unit:kind==='manual'?text(a.unit,30,'Progress unit',false):''})};
  if(!groupId)Object.assign(values,goalContext(a,goal||{}));
  if(kind==='weight'&&!Number.isInteger(values.minReps))throw Error('Minimum reps must be a whole number');
  if(kind==='workouts'&&!Number.isInteger(values.target))throw Error('Workout target must be a whole number');
  const firstPersonal=!goal&&!groupId&&!s.goals.some(g=>!g.groupId&&!g.archived);
  if(!goal){goal={id:uuid(),groupId,authorId:s.actorId,createdAt:iso(),archived:false,demo:groupId?s.groups.find(g=>g.id===groupId).demo:false,...values};s.goals.push(goal);if(!groupId||a.join)s.participations.push({goalId:goal.id,userId:s.actorId,manual:0,met:false,value:0,achievedAt:null});}else{Object.assign(goal,values);for(const p of s.participations.filter(p=>p.goalId===goal.id)){p.achievedAt=null;}}
  if(!groupId&&(a.priority==='primary'||firstPersonal))setPrimary(s,goal);
  result=goal.id;
 }else if(command==='goal-primary'){
  const entry=activePersonal(ownGoals(s,rows)).find(e=>e.goal.id===a.id);
  if(!entry)throw Error('Choose an active personal goal.');
  setPrimary(s,entry.goal);
 }else if(command==='goal-limit'){
  const options={days:['1','2','3','4','5','6','7'],minutes:['20','30','45','60','90'],equipment:['gym','cable','db']};
  if(!Object.hasOwn(options,a.key)||a.value!==''&&!options[a.key].includes(a.value))throw Error('Choose a matching limit.');
  s.goalLimits={...s.goalLimits,[a.key]:a.value};
 }else if(command==='goal-matching'){
  if(typeof a.enabled!=='boolean')throw Error('Choose whether to use goals.');
  s.goalMatching=a.enabled;
 }else if(['goal-join','goal-leave','goal-manual','goal-archive'].includes(command)){
  const goal=s.goals.find(g=>g.id===a.id);if(!goal)throw Error('Goal not found');if(goal.groupId)groupFor(s,goal.groupId);else if(goal.authorId!==s.actorId)throw Error('Private goal');
  const part=s.participations.find(p=>p.goalId===goal.id&&p.userId===s.actorId);
  if(command==='goal-join'&&!part)s.participations.push({goalId:goal.id,userId:s.actorId,manual:0,met:false,value:0,achievedAt:null});
  if(command==='goal-leave'){if(!goal.groupId)throw Error('Archive personal goals instead');s.participations=s.participations.filter(p=>p!==part);s.posts=s.posts.filter(p=>p.origin!==`goal:${goal.id}:${s.actorId}`);}
  if(command==='goal-manual'){if(!part||goal.kind!=='manual')throw Error('Join this manual goal first');part.manual=number(a.value,0,100000,'progress');}
  if(command==='goal-archive'){if(goal.authorId!==s.actorId)throw Error('Only the creator can archive this goal');goal.archived=!goal.archived;}
 }else if(command==='demo-remove'){
  const g=s.groups.find(g=>g.id===a.id&&g.demo);if(!g)throw Error('Demo group unavailable');owner(s,g);removeGroup(s,g,false);
 }else if(command==='demo'){const old=s.groups.find(g=>g.demo);if(old){old.archived=false;return old.id;}result=seedDemo(s);
 }else if(command!=='reconcile')throw Error('Unknown Groups action');
 reconcile(s,rows,command==='reconcile');return result;
}
function seedDemo(s){
 const g={id:uuid(),ownerId:s.actorId,title:'2026 Hike Everest',description:'Training together for the trail. Small steps, stronger legs and a little encouragement.',theme:'mountains',createdAt:iso(),demo:true,archived:false,autoSince:null};s.groups.push(g);
 const j=uuid(),l=uuid();s.members.push({groupId:g.id,userId:s.actorId,role:'admin',name:'You'},{groupId:g.id,userId:j,role:'member',name:'Jess',demo:true},{groupId:g.id,userId:l,role:'member',name:'Luis',demo:true});
 const at=minutes=>new Date(Date.now()-minutes*60000).toISOString();
 addPost(s,g,{kind:'discussion',authorId:l,title:'Our first trail day',body:'A steady walk on Saturday, then coffee? Bring water and your favourite trail snack.',createdAt:at(180),reactions:[j],replies:[{id:uuid(),authorId:j,body:'Count me in!',createdAt:at(170)}]});
 addPost(s,g,{kind:'conversation',authorId:j,title:'Training check-in',body:'How are everyone’s legs feeling today?',createdAt:at(120),replies:[{id:uuid(),authorId:l,body:'Ready for an easy walk. Yesterday’s stairs were enough!',createdAt:at(110)}]});
 addPost(s,g,{kind:'poll',authorId:l,title:'When should we meet on Saturday?',body:'Choose the time that works for you.',options:['7 am','8 am','9 am'],votes:{[j]:1,[l]:0},createdAt:at(90)});
 addPost(s,g,{kind:'workout',authorId:j,title:'Legs for the trail',body:'',createdAt:at(45),snapshot:{sessionId:'demo-only',name:'Legs for the trail',startedAt:at(100),minutes:55,sets:9,exercises:[{exerciseId:'demo-squat',name:'Squat (Barbell)',measurement:'weight_reps',sets:[{weight:60,reps:8},{weight:65,reps:8},{weight:70,reps:6}]},{exerciseId:'demo-step',name:'Step Up (Dumbbell)',measurement:'weight_reps',sets:[{weight:12,reps:10},{weight:12,reps:10},{weight:12,reps:10}]},{exerciseId:'demo-calf',name:'Calf Raise',measurement:'weight_reps',sets:[{weight:40,reps:12},{weight:40,reps:12},{weight:40,reps:12}]}],records:[{name:'Squat (Barbell)',weight:70,reps:6,previous:65,setup:'demo'}]}});
 const goal={id:uuid(),groupId:g.id,authorId:s.actorId,title:'Build our hiking habit',kind:'manual',target:4,unit:'trail walks',startDay:day(Date.now()),createdAt:iso(),archived:false,demo:true,minReps:1,exerciseId:null};s.goals.push(goal);s.participations.push({goalId:goal.id,userId:j,manual:4,value:4,met:true,achievedAt:at(15)});
 addPost(s,g,{kind:'achievement',authorId:j,title:goal.title,body:'Four trail walks complete. Next stop: the mountains!',goalId:goal.id,createdAt:at(15)});Demo.expand(s,g,addPost,uuid);g.challenge=demoModule(s,g);ensureAvatars(s);return g.id;
}
function ensureAvatars(s){const chosen=new Map();for(const m of s.members)if(A.valid(m.avatar)&&!chosen.has(m.userId))chosen.set(m.userId,m.avatar);for(const m of s.members){if(!chosen.has(m.userId))chosen.set(m.userId,A.defaultId);if(!A.valid(m.avatar))m.avatar=chosen.get(m.userId);}}
function migrate(s){if(!Array.isArray(s.feedHiddenGroups))s.feedHiddenGroups=[];if(!Array.isArray(s.workoutAudiences))s.workoutAudiences=[];if(s.autoFriendsSince===undefined)s.autoFriendsSince=null;if(!Array.isArray(s.contacts))s.contacts=[];for(const m of s.members)if(m.role==='owner'&&s.groups.some(g=>g.id===m.groupId&&g.ownerId===m.userId))m.role='admin';for(const g of s.groups)if(g.demo&&g.ownerId===s.actorId){Demo.expand(s,g,addPost,uuid);if(!g.challenge)g.challenge=demoModule(s,g);}ensureAvatars(s);}
function demoModule(s,g){
 const start=day(Date.parse(g.createdAt)-30*86400000);
 const c={...Modules.rule({kind:'total',metric:'workouts',title:'Train for the trail',target:50,start}),id:'demo-module-'+g.id,members:[]};
 for(const m of s.members.filter(m=>m.groupId===g.id&&m.active!==false))Modules.join(c,m.userId,null,new Date(start+'T00:00:00').toISOString());
 return c;
}
function validateBackup(value){
 if(value?.format!=='workout-groups-backup'||value?.data?.schema!==1)throw Error('Choose a Groups backup from this app');
 const s=copy(value.data),ids=new Set(),validId=v=>typeof v==='string'&&v.length>0&&v.length<=180&&!['__proto__','constructor','prototype'].includes(v);
 if(!validId(s.actorId))throw Error('Invalid profile identity');
 for(const k of ['groups','members','posts','goals','participations','suppressed'])if(!Array.isArray(s[k])||s[k].length>100000)throw Error('Invalid '+k);
 for(const list of [s.groups,s.posts,s.goals])for(const x of list){if(!x||!validId(x.id)||ids.has(x.id))throw Error('Invalid record identity');ids.add(x.id);}
 const hasGroup=id=>s.groups.some(g=>g.id===id),isMember=(id,gid)=>s.members.some(m=>m.userId===id&&m.groupId===gid);
 for(const g of s.groups){text(g.title,70,'Group name');text(g.description,240,'Description',false);if(!themes.includes(g.theme)||!validId(g.ownerId))throw Error('Invalid group');g.autoSince=null;}
 const memberKeys=new Set();
 for(const m of s.members){
  if(!m||!hasGroup(m.groupId)||!validId(m.userId)||!['owner','admin','coadmin','member'].includes(m.role)||(m.active!==undefined&&typeof m.active!=='boolean'))throw Error('Invalid membership');
  const key=JSON.stringify([m.groupId,m.userId]);if(memberKeys.has(key))throw Error('Duplicate membership');memberKeys.add(key);
  if(m.role==='owner')m.role='admin';
 }
 for(const g of s.groups){const admins=s.members.filter(m=>m.groupId===g.id&&m.role==='admin');if(admins.length!==1||admins[0].userId!==g.ownerId||admins[0].active===false)throw Error('Invalid group Admin');}
 for(const g of s.groups)if(g.challenge){
  const c=g.challenge;Object.assign(c,Modules.rule(c));
  if(!validId(c.id)||!Array.isArray(c.members)||c.members.length>100000||new Set(c.members.map(m=>m.userId)).size!==c.members.length)throw Error('Invalid challenge members');
  for(const m of c.members){
   if(!isMember(m.userId,g.id)||!Number.isFinite(Date.parse(m.joinedAt)))throw Error('Invalid challenge participation');
   if(m.resumedAt&&!Number.isFinite(Date.parse(m.resumedAt)))throw Error('Invalid challenge resumption');
   if(c.metric==='planned')m.plan=Modules.planSnapshot(m.plan);
   if(m.userId===s.actorId&&!g.demo)m.paused=true;
  }
 }
 for(const p of s.posts){
  if(p.moduleEntry){const e=p.moduleEntry;
   if(!p.groupId||p.kind!=='discussion'||!validId(e.challengeId)||!validId(e.sessionId)||!Object.hasOwn(Modules.metrics,e.metric)||!(Number.isFinite(e.value)&&e.value>0)||!Number.isFinite(Date.parse(e.performed)))throw Error('Invalid challenge result');
   if(e.set&&(!Number.isFinite(e.set.weight)||e.set.weight<0||!Number.isInteger(e.set.reps)||e.set.reps<1))throw Error('Invalid challenge set');
  }
  if(p.moduleVideo&&(!p.moduleEntry||!Modules.validVideo(p.moduleVideo)))throw Error('Invalid challenge video');
 }
 if(s.posts.reduce((n,p)=>n+(p.moduleVideo?.length||0),0)>32*1024*1024)throw Error('Invalid challenge video storage');
 if(s.contacts===undefined)s.contacts=[];
 if(!Array.isArray(s.contacts)||s.contacts.length>100000||new Set(s.contacts.map(p=>p?.id)).size!==s.contacts.length)throw Error('Invalid contacts');
 for(const p of s.contacts){if(!p||!validId(p.id)||p.id===s.actorId)throw Error('Invalid contact');text(p.name,80,'Contact name');if(p.avatar!==undefined&&!A.valid(p.avatar))throw Error('Invalid avatar');if(p.averageBpm!=null&&(!Number.isInteger(p.averageBpm)||p.averageBpm<1||p.averageBpm>999))throw Error('Invalid shared average BPM');if(p.photo&&!photo(p.photo))throw Error('Invalid profile photo');if(p.bio!==undefined)text(p.bio,240,'Contact bio',false);}

 if(s.friends===undefined)s.friends=[];
 if(!Array.isArray(s.friends)||s.friends.length>100000||new Set(s.friends).size!==s.friends.length||!s.friends.every(id=>validId(id)&&id!==s.actorId&&people(s).some(p=>p.id===id)))throw Error('Invalid friends');
 for(const m of s.members){if(m.avatar!==undefined&&!A.valid(m.avatar))throw Error('Invalid avatar');if(m.bio!==undefined)text(m.bio,240,'Member bio',false);if(m.photo!==undefined){if(m.photo&&!photo(m.photo))throw Error('Invalid profile photo');}if(m.name!==undefined)text(m.name,80,'Member name');}
 for(const g of s.groups)if(!isMember(s.actorId,g.id))throw Error('Missing local membership');
 for(const p of s.posts){const participant=id=>p.groupId?isMember(id,p.groupId):id===s.actorId||people(s).some(v=>v.id===id);if((p.groupId?!hasGroup(p.groupId)||!isMember(p.authorId,p.groupId):p.audience!=='friends'||!participant(p.authorId))||!['workout','discussion','poll','conversation','achievement'].includes(p.kind)||!Number.isFinite(Date.parse(p.createdAt)))throw Error('Invalid post');text(p.title,160,'Post');text(p.body,4000,'Post text',false);if(p.averageBpm!=null&&(!Number.isInteger(p.averageBpm)||p.averageBpm<1||p.averageBpm>999))throw Error('Invalid shared average BPM');if(p.photo&&!photo(p.photo))throw Error('Invalid post photo');text(p.highlight,240,'Workout highlight',false);if(p.includeRecords!==undefined&&typeof p.includeRecords!=='boolean')throw Error('Invalid PR visibility');if(!Array.isArray(p.reactions)||!p.reactions.every(participant)||!Array.isArray(p.replies))throw Error('Invalid interactions');for(const r of p.replies){if(!r)throw Error('Invalid reply');text(r.body,2000,'Reply');if(!participant(r.authorId)||!validId(r.id))throw Error('Invalid reply');}if(p.kind==='poll'){if(!Array.isArray(p.options)||p.options.length<2||p.options.length>6||!p.votes||Array.isArray(p.votes))throw Error('Invalid poll');p.options.forEach(v=>text(v,100,'Option'));for(const [id,v] of Object.entries(p.votes))if(!participant(id)||!Number.isInteger(v)||v<0||v>=p.options.length)throw Error('Invalid vote');}if(p.kind==='workout'){const w=p.snapshot;if(!w||!Array.isArray(w.exercises)||!Array.isArray(w.records)||!w.exercises.every(e=>e&&typeof e.name==='string'&&Array.isArray(e.sets)&&e.sets.every(v=>v&&['weight','reps','duration','distance'].every(k=>v[k]==null||(typeof v[k]==='number'&&Number.isFinite(v[k])&&v[k]>=0))))||!w.records.every(r=>r&&typeof r.name==='string'&&typeof r.weight==='number'&&Number.isFinite(r.weight)&&typeof r.reps==='number'&&Number.isFinite(r.reps)))throw Error('Invalid workout snapshot');}}
 for(const g of s.goals){if(!['manual','weight','workouts','direction'].includes(g.kind)||(g.groupId?!hasGroup(g.groupId)||!isMember(g.authorId,g.groupId):g.authorId!==s.actorId))throw Error('Invalid goal');text(g.title,100,'Goal');if(g.kind==='direction'){if(g.groupId)throw Error('Training directions are personal goals');directionFields(g);if(g.target!==null)throw Error('Training directions have no numeric target');}else number(g.target,.01,100000,'target');if(!/^\d{4}-\d{2}-\d{2}$/.test(g.startDay))throw Error('Invalid date');if(g.kind==='weight'){text(g.exerciseId,160,'Exercise');number(g.minReps,1,1000,'reps');}}
 for(const g of s.goals)if(!g.groupId)goalContext(g);
 for(const p of s.participations){if(!p)throw Error('Invalid participation');const g=s.goals.find(g=>g.id===p.goalId);if(!g||!(p.userId===s.actorId||(g.groupId&&isMember(p.userId,g.groupId))))throw Error('Invalid goal participation');number(p.manual??0,0,100000,'progress');}
 s.autoFriendsSince=null;
 s.finishFriends=s.finishFriends!==false;
 if(s.feedHiddenGroups===undefined)s.feedHiddenGroups=[];
 if(!Array.isArray(s.feedHiddenGroups)||!s.feedHiddenGroups.every(validId))throw Error('Invalid feed preferences');
 if(s.workoutAudiences===undefined)s.workoutAudiences=[];
 if(!Array.isArray(s.workoutAudiences)||s.workoutAudiences.length>100000||new Set(s.workoutAudiences.map(v=>v?.sessionId)).size!==s.workoutAudiences.length)throw Error('Invalid workout audiences');
 for(const v of s.workoutAudiences){if(!v||!validId(v.sessionId)||typeof v.friends!=='boolean'||!Array.isArray(v.groupIds)||!v.groupIds.every(validId))throw Error('Invalid workout audience');}
 // Restore must not publish anything, including a pending per-workout choice.
 s.workoutAudiences=s.workoutAudiences.map(v=>({...v,friends:false,groupIds:[]}));
 if(!s.suppressed.every(k=>typeof k==='string'&&k.length<600))throw Error('Invalid share history');return s;
}
return {canViewPost,activityFeed,workoutSharing,membership,role,permissions,canManageMember,people,photo,friendIds,demoPartner,friendDirectory,contactDirectory,friendActivity,activityTime,sharedProfile,initial,apply,reconcile,records,snapshot,progress,goalContext,ownGoals,activePersonal,goalIntent,goalModules,focusGoal,completed,day,themes,setupKey,validateBackup,memberName,migrate,ensureAvatars};
});
