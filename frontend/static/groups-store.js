/* Device store plus a separate, authenticated community API. */
(()=>{'use strict';
const D=window.WorkoutGroups;let db,state,error=null,channel;const listeners=new Set();
const clone=v=>structuredClone(v),emit=()=>listeners.forEach(fn=>fn());
// Keep clip bytes out of render snapshots and routine change comparisons.
function view(s){return {...s,posts:s.posts.map(p=>p.moduleVideo?{...p,moduleVideo:true}:p)};}
function transaction(change){return new Promise((resolve,reject)=>{if(!db)return reject(Error(error||'Groups storage is unavailable'));const tx=db.transaction('state','readwrite'),object=tx.objectStore('state'),request=object.get('main');let next,result,changed=false;request.onsuccess=()=>{try{next=request.result||D.initial();const clips=new Map(next.posts.filter(p=>p.moduleVideo).map(p=>[p.id,p.moduleVideo]));const before=JSON.stringify(view(next));result=change(next);changed=JSON.stringify(view(next))!==before||next.posts.some(p=>p.moduleVideo&&p.moduleVideo!==clips.get(p.id))||!request.result;if(changed)object.put(next,'main');}catch(e){error=e.message;tx.abort();reject(e);}};tx.oncomplete=()=>{state=next;error=null;if(changed){emit();channel?.postMessage('changed');}resolve(result);};tx.onerror=()=>reject(tx.error||Error('Could not save Groups'));tx.onabort=()=>reject(tx.error||Error(error||'Could not save Groups'));});}
async function reload(){if(!db)return;const tx=db.transaction('state'),r=tx.objectStore('state').get('main');r.onsuccess=()=>{state=r.result;emit();};}
async function initDevice(){try{await new Promise((resolve,reject)=>{const r=indexedDB.open('workout-groups-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Close other app windows and reopen Groups'));r.onsuccess=()=>{db=r.result;db.onversionchange=()=>db.close();resolve();};});await transaction(s=>D.migrate(s));if(typeof BroadcastChannel==='function'){channel=new BroadcastChannel('workout-groups-v1');channel.onmessage=reload;}return true;}catch(e){error=e.message;return false;}}
// Existing local groups, demos and personal goals stay in the device store.
// The online projection is held in memory and always comes from the server.
let remote=null,chain=Promise.resolve(),lastRead=0;
const demoPreference='workout.social.showDemoFriends';
function workspace(){
 const native=window.WorkoutNative;
 if(native)return native.syncEnabled?.()?native.workspace?.():null;
 const context=window.WorkoutAccounts?.context;
 if(canSelectSource()&&(localStorage.getItem('workout.social.source')==='device'||localStorage.getItem(demoPreference)==='on'))return null;
 return context?.sync_id && (context.community || context.account?.consent) ? context.sync_id:null;
}
function canSelectSource(){
 return !window.WorkoutNative&&!!window.WorkoutAccounts?.context?.social_bridge;
}
function selectSource(source){
 if(!canSelectSource()||!['device','shared'].includes(source))throw Error('Social view is unavailable.');
 return serial(()=>{
  localStorage.setItem('workout.social.source',source);
  if(source==='shared')localStorage.setItem(demoPreference,'off');
  remote=null;
  error=null;
  refreshOnline();
 });
}
function demoFriendsShown(){
 return !connected()&&localStorage.getItem(demoPreference)!=='off'&&!!state?.groups.some(group=>group.demo);
}
async function setDemoFriends(show,rows,addMissing=false){
 if(show&&connected()&&!canSelectSource())throw Error('Demo friends are available on this device only.');
 return serial(async()=>{
  if(show){
   await transaction(s=>{
    if(!addMissing&&s.groups.some(group=>group.demo))return;
    D.apply(s,'demo',{},rows);
    for(const person of D.people(s).filter(p=>p.demo))D.apply(s,'friend-add',{id:person.id},rows);
   });
  }
  localStorage.setItem(demoPreference,show?'on':'off');
  error=null;
  emit();
  refreshOnline();
 });
}
function connected(){return !!workspace();}
function deviceView(){
 if(localStorage.getItem(demoPreference)!=='off'||!state.groups.some(group=>group.demo))return state;
 // Filter the display copy only. Backups and edits retain the full device records.
 const groups=new Set(state.groups.filter(g=>g.demo).map(g=>g.id));
 const friends=new Set(D.people(state).filter(p=>p.demo).map(p=>p.id));
 const goals=new Set(state.goals.filter(g=>groups.has(g.groupId)).map(g=>g.id));
 return {...state,groups:state.groups.filter(g=>!groups.has(g.id)),
  members:state.members.filter(m=>!groups.has(m.groupId)&&!friends.has(m.userId)),
  contacts:(state.contacts||[]).filter(p=>!friends.has(p.id)),friends:D.friendIds(state).filter(id=>!friends.has(id)),
  posts:state.posts.filter(p=>!groups.has(p.groupId)&&!friends.has(p.authorId)),
  goals:state.goals.filter(g=>!goals.has(g.id)),participations:state.participations.filter(p=>!goals.has(p.goalId)),
  demoPartnerId:null};
}
function onlineView(){
 if(!connected())return deviceView();
 // Offline startup must never reuse a local preview's automatic audience.
 const social=remote?clone(view(remote)):{...D.initial(),actorId:state.actorId,connected:true,finishFriends:false};

 // Keep personal goals usable in both modes. Do not send them to other users.
 const goals=state.goals.filter(g=>!g.groupId);
 const ids=new Set(goals.map(g=>g.id));
 social.goalLimits=state.goalLimits;
 social.goalMatching=state.goalMatching===true;
 social.goals.push(...goals.map(g=>({...g,authorId:social.actorId})));
 social.participations.push(...state.participations.filter(p=>ids.has(p.goalId)).map(p=>({...p,userId:social.actorId})));
 return social;
}
function serial(action){
 const pending=chain.then(action);
 chain=pending.catch(()=>{});
 return pending;
}
async function send(command,args={},op_id=crypto.randomUUID()){
 const scope=workspace();
 if(!scope)throw Error('Connect to your private server first.');
 const body=JSON.stringify({command,args,op_id});
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
 let response;
 try{
  response=await fetch('/api/community',{method:'POST',cache:'no-store',signal:controller.signal,
   headers:{'Content-Type':'application/json','X-Workout-Client':'workout-web'},body});
 }finally{clearTimeout(timer);}
 if(scope!==workspace())throw Error('Profile changed. Reopen Social.');
 const value=await response.json();
 if(!response.ok){
  if([401,403].includes(response.status)){remote=null;emit();}
  throw Error(value.message||'Social is unavailable.');
 }
 if(!value.state?.actorId)throw Error('Incomplete Social response.');
 lastRead=Date.now();
 const changed=!!error||JSON.stringify(remote)!==JSON.stringify(value.state);
 remote=value.state;
 error=null;
 if(changed)emit();
 return value.result;
}
function onlineError(e){
 const message=e.message||'Connect to your private server to refresh Social.';
 if(error!==message){error=message;emit();}
}
async function updateOnline(){
 if(!connected()||!state||navigator.onLine===false)return;
 const data=window.WorkoutStore?.getState();
 if(!data||data.pending||data.conflict||!data.online)return;
 const scope=workspace();
 for(const item of state.pendingAudiences||[]){
  if(item.scope!==scope || !data.sessions.some(s=>s.id===item.args.sessionId&&s.status==='completed'))continue;
  await send('workout-audience',item.args,item.id);
  await transaction(s=>{s.pendingAudiences=s.pendingAudiences.filter(v=>v.id!==item.id);});
 }
 await send('reconcile');
}
function refreshOnline(){
 if(connected())serial(updateOnline).catch(onlineError);
 else {remote=null;emit();}
}
async function init(){
 if(canSelectSource()&&!localStorage.getItem('workout.social.source')&&localStorage.getItem('workout.social.view')==='device'){
  localStorage.setItem('workout.social.source','device');
 }
 if(!await initDevice())return false;
 if(connected())serial(()=>send('state')).catch(onlineError);
 if(!window.addEventListener||typeof setInterval==='undefined')return true;
 window.addEventListener('workout-linked',refreshOnline);
 window.addEventListener('workout-social-ready',refreshOnline);
 window.addEventListener('workout-synced',()=>{if(connected()&&(state.pendingAudiences?.length||Date.now()-lastRead>15000))refreshOnline();});
 window.addEventListener('online',refreshOnline);
 setInterval(()=>{
  if(connected()&&document.visibilityState==='visible'&&navigator.onLine!==false&&Date.now()-lastRead>20000)
   serial(()=>send('state')).catch(onlineError);
 },30000);
 return true;
}
async function command(name,args={},rows=[]){
 if(!connected())return transaction(s=>D.apply(s,name,args,rows));
 if(name==='reconcile'){
  await transaction(s=>D.apply(s,name,{},rows));
  refreshOnline();
  return;
 }
 if(name==='workout-audience'){
  // Finishing must never depend on connectivity. Send only after the
  // workout itself was committed and acknowledged by the private API.
  return transaction(s=>{
   const scope=workspace();
   s.pendingAudiences=(s.pendingAudiences||[]).filter(v=>v.scope!==scope||v.args.sessionId!==args.sessionId);
   s.pendingAudiences.push({scope,id:crypto.randomUUID(),args:clone(args)});
  });
 }
 if(['goal-primary','goal-matching','goal-limit'].includes(name))return transaction(s=>D.apply(s,name,args,rows));
 if(name.startsWith('goal-') && (args.id?state.goals.some(g=>g.id===args.id&&!g.groupId):!args.groupId))
  return transaction(s=>D.apply(s,name,args,rows));
 if(name==='presence-contact')return;
 if(name==='friend-add')throw Error('Exchange activity codes in both directions to add a friend.');
 if(name==='friend-remove')return serial(()=>send('state'));
 if(name.startsWith('demo'))throw Error('Demo groups are available in local mode.');
 if(!remote)await serial(()=>send('state'));
 if(name==='workout-post'||name==='share'){
  const data=window.WorkoutStore.getState();
  if(data.conflict||data.pending||!data.online)throw Error('Sync the workout first, then choose the audience.');
 }
 return serial(()=>send(name,args));
}
function restore(value){
 const next=D.validateBackup(value);
 delete next.pendingAudiences;
 next.goalMatching=false;
 return transaction(s=>{
  const pending=s.pendingAudiences;
  for(const k of Object.keys(s))delete s[k];
  Object.assign(s,next);
  if(pending)s.pendingAudiences=pending;
 });
}
function backup(){
 const data=clone(state);
 delete data.pendingAudiences;
 return {format:'workout-groups-backup',exportedAt:new Date().toISOString(),data};
}
window.WorkoutGroupsStore={
 init,command,restore,connected,canSelectSource,selectSource,setDemoFriends,demoFriendsShown,refreshSocial:()=>serial(()=>send('state')),backup,get:()=>state?clone(view(onlineView())):null,
 video:id=>{const data=connected()?remote:state;return data?.posts.find(p=>p.id===id&&D.canViewPost(data,p))?.moduleVideo||null;},
 error:()=>error,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}
};
})();
