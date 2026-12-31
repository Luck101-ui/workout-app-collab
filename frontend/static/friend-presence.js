/* Signed-in, opt-in friend activity plus fixed local demo examples. No persistent live-status cache. */
(()=>{'use strict';
let wallReceived=0,lastTraining,lease='',venues={},sequence=0;
const demoStatuses=new Map();
let api, snapshot=null, received=0, failed=false, busy=false, next=0, rerun=false, invite='', lastInput=Date.now();
const device=crypto.randomUUID(), interval=45000, prefix='presence:', idle=15*60000;
const esc=v=>api.esc(v), button=(action,label,cls='text-button',attrs='')=>api.button(action,label,cls,attrs);
const eligible=()=>{const a=window.WorkoutAccounts?.context?.account;return !!a&&a.kind!=='demo'&&(a.kind==='owner'||!!a.consent);};
const ownName=()=>window.WorkoutProfile.read().name?.trim()||'Workout friend';
const visible=()=>document.visibilityState==='visible'&&navigator.onLine&&Date.now()-lastInput<idle;
const elapsed=()=>Math.max(performance.now()-received,Date.now()-wallReceived);
function status(id){
 if(!id?.startsWith(prefix))return demoStatuses.get(id)||{kind:'unconnected'};
 if(!snapshot||failed||!navigator.onLine||elapsed()>90000)return {kind:'unavailable'};
 const p=snapshot.friends.find(x=>prefix+x.id===id);
 if(!p||!p.shared)return {kind:'private'};
 const now=snapshot.server_now+elapsed()/1000;
 return p.training_until>now?{kind:'training',startedAt:p.training_started_at,last:p.last_active}:{kind:'past',last:p.last_active};
}
const dayLabel=days=>days===0?'Today':days===1?'Yesterday':`${days} days ago`;
function lastActive(value){
 if(!Number.isFinite(value))return 'Not available yet';
 const d=new Date(value*1000),now=new Date(),day=x=>Date.UTC(x.getFullYear(),x.getMonth(),x.getDate());
 const days=Math.max(0,Math.round((day(now)-day(d))/86400000));
 return dayLabel(days);
}
function badgeContent(id,compact){
 if(status(id).kind!=='training')return '';
 return compact?'<span class="friend-training-dot" role="img" aria-label="Training now"></span>':'<span class="friend-training-dot" aria-hidden="true"></span><span>Training</span>';
}
function badge(id,compact=false){return `<span class="friend-training-status" data-training-status="${esc(id)}"${compact?' data-compact':''}>${badgeContent(id,compact)}</span>`;}
function profileContent(id,demo=false){
 const s=status(id),gym=window.WorkoutSharing.gym(id);
 const label=s.kind==='unconnected'?(demo?'Demo profile':'Not connected'):s.kind==='unavailable'?'Status unavailable':s.kind==='private'?'Not shared':s.demo?dayLabel(s.days):lastActive(s.last);
 const training=gym||s.kind==='training';
 return `<div class="friend-presence-detail">${training?`<strong class="friend-training-label"><span class="friend-training-dot" aria-hidden="true"></span>Training now${gym?' · '+esc(gym[0]):''}</strong>`:s.kind==='past'?`Last active <span>${esc(label)}</span>`:`<span>${esc(label)}</span>`}</div>`;
}
function profile(id,demo){return `<section class="friend-presence-profile" aria-label="Friend activity" data-presence-profile="${esc(id)}" data-demo="${!!demo}">${profileContent(id,demo)}</section>`;}
function update(){
 if(!api)return;
 window.WorkoutSharing.update();
 document.querySelectorAll('[data-training-status]').forEach(el=>{const text=badgeContent(el.dataset.trainingStatus,el.hasAttribute('data-compact'));if(el.innerHTML!==text)el.innerHTML=text;});
 document.querySelectorAll('[data-presence-profile]').forEach(el=>{const text=profileContent(el.dataset.presenceProfile,el.dataset.demo==='true');if(el.innerHTML!==text)el.innerHTML=text;});
}
function live(){
 const age=elapsed()/1000;
 return snapshot&&!failed&&navigator.onLine&&age<90?{...snapshot,venues,now:snapshot.server_now+age}:null;
}
async function request(payload){
 const seq=++sequence;
 if(payload.action==='pulse'&&snapshot?.together?.state==='joined'&&payload.session===snapshot.together.session){
  const timer=api.exerciseTimer(),enabled=window.WorkoutTracking.preferences().restTimer;
  payload.exercise_rest={token:snapshot.together.token,enabled,
   slot:enabled?timer?.exId:null,seconds:enabled&&timer?Math.ceil((timer.until-Date.now())/1000):0};
 }
 const r=await fetch(window.WorkoutAccounts?.context?.social_bridge&&window.WorkoutGroupsStore?.connected()?'/api/shared-presence':'/api/accounts/presence',{method:'POST',headers:{'Content-Type':'application/json','X-Workout-Client':'workout-web'},body:JSON.stringify({...payload,messages:true,together_client:true,joint_client:true,partner_view:payload.partner_view||(api.getModal()?.type==='share-live-workout'?api.getModal().id.replace(/^presence:/,''):undefined)}),cache:'no-store',signal:AbortSignal.timeout(10000)});
 const d=await r.json();if(!r.ok)throw Error(d.message||'Activity is unavailable. Try again online.');return {...d,seq};
}
function accept(d){if(d.seq<(snapshot?.seq||0))return;
 if(d.venues)venues=d.venues;
 if(d.lease)lease=d.lease;
 if(!d.checkin)lease='';
 const changedPosts=JSON.stringify(d.joint_posts||[])!==JSON.stringify(snapshot?.joint_posts||[]);
 const {items,reports,threads,...summary}=d;snapshot=summary;received=performance.now();wallReceived=Date.now();failed=false;update();if(changedPosts&&document.querySelector('#app>.screen .activity-page'))api.render();}
async function refresh(force=false){
 update();if(!eligible()||!visible())return;
 if(busy){rerun=rerun||force;return;}if(!force&&Date.now()<next)return;
 busy=true;next=Date.now()+interval;
 try{accept(await request(snapshot?.me.enabled||lease?{action:'pulse',device,session:api.getTraining()||(snapshot?.together?api.activeSession():null)||null,lease}:{action:'state'}));await window.WorkoutTogether.syncFinishes();await window.WorkoutSharing.refreshMessages();}
 catch{failed=true;update();}finally{busy=false;if(rerun){rerun=false;refresh(true);}}
}
function changed(){if(!api)return;const value=api.getTraining();if(value!==lastTraining){lastTraining=value;if(snapshot?.me.enabled||lease)refresh(true);}}
async function remove(id){if(!id.startsWith(prefix))return;if(!live())await command({action:'state'});const peer=id.slice(prefix.length);if([...snapshot.friends,...snapshot.viewers].some(p=>p.id===peer))await command({action:'unfriend',peer});}
function link(){return eligible()?button('presence-open','Activity sharing','text-button'):'';}
function settings(){return eligible()?`<div class="settings-group">${button('presence-open',`<span>Training status</span>${api.icon('chevron')}`,'settings-link')}</div>`:'';}
function modal(m){
 if(m.type!=='presence')return null;
 const online=!!snapshot&&!failed,enabled=online&&!!snapshot.me.enabled;
 return api.sheet('Activity sharing',`${!eligible()?'<p>Open your personal account to connect with friends.</p>':`<p class="sheet-note">Friends you connect with can see when you are Training, how long that session has been running, and the day you last used the app. Only a mutually selected training partner can see live exercises and set progress.</p>${!online?'<p role="status">Connect to the server to load activity sharing.</p>':''}<div class="settings-group"><label class="setting-toggle"><span>Share my activity</span><span class="core-switch"><input type="checkbox" role="switch" aria-label="Share my activity" data-presence-sharing ${enabled?'checked':''} ${online?'':'disabled'}><span class="core-switch-track" aria-hidden="true"></span></span></label></div>${enabled?`${button('presence-invite','Create connection code','secondary full')}${invite?`<label class="field">Your connection code<input value="${esc(invite)}" readonly autocomplete="off" aria-label="Your connection code" data-presence-code></label>${button('presence-copy','Copy code','text-button')}<p class="sheet-note">Share privately with one friend. Expires in 15 minutes; creating another replaces it. This lets that friend see your activity.</p>`:''}`:''}<h3 class="appearance-heading">Connect a friend</h3><form id="presence-connect-form"><label class="field">Friend’s connection code<input name="code" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="80" required></label><p class="sheet-note">Your display name, ${esc(ownName())}, will be visible to them. This connects their activity; exchange codes to share both ways.</p><button type="submit" class="secondary full" ${online?'':'disabled'}>Connect friend</button></form>${snapshot?.viewers.length?`<h3 class="appearance-heading">Who can see my activity</h3>${snapshot.viewers.map(p=>`<div class="presence-viewer"><span>${esc(p.name)}</span>${button('presence-revoke','Remove','text-button',`data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}’s activity access"`)}</div>`).join('')}`:''}`}${m.error?`<p class="avatar-upload-error" role="alert">${esc(m.error)}</p>`:''}`, '',true);
}
async function command(payload){
 const d=await request(payload);accept(d);return d;
}
async function handle(action,d){
 if(!action.startsWith('presence-'))return false;
 try{
  if(action==='presence-open'){const parent=api.getModal();invite='';try{accept(await request({action:'state'}));}catch{failed=true;}api.openModal({type:'presence',returnTo:parent});}
  else if(action==='presence-invite'){const r=await command({action:'invite'});invite=r.invite;api.renderModal();}
  else if(action==='presence-copy'){await navigator.clipboard.writeText(invite);api.toast('Connection code copied');}
  else if(action==='presence-revoke'){await command({action:'revoke',id:d.id});api.renderModal();}
  else if(action==='presence-disconnect'){await command({action:'disconnect',id:d.id});api.render();api.toast('Activity disconnected');}
 }catch(e){const m=api.getModal();if(m?.type==='presence'){m.error=e.message;api.renderModal();}else api.toast(e.message);}
 return true;
}
async function init(context){
 api=context;
 window.WorkoutSharing.init(context,{live,eligible,status,command,device,stop:()=>{lease='';},last:()=>snapshot});
 const syncDemo=()=>{const social=window.WorkoutGroupsStore.get();demoStatuses.clear();if(social)for(const person of window.WorkoutGroups.people(social)){if(person.id.startsWith(prefix))continue;const sample=window.WorkoutSocialDemo.presence(person);if(sample)demoStatuses.set(person.id,sample);}update();};
 syncDemo();window.WorkoutGroupsStore.subscribe(syncDemo);
 document.addEventListener('pointerdown',()=>{lastInput=Date.now();refresh();},{passive:true});
 document.addEventListener('keydown',()=>{lastInput=Date.now();refresh();},{passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){lastInput=Date.now();refresh(true);}else update();});
 window.addEventListener('offline',()=>{failed=true;update();});window.addEventListener('online',()=>refresh(true));
 window.WorkoutStore.subscribe(()=>{if(snapshot?.me.enabled||lease)refresh(true);});
 setInterval(()=>refresh(),interval);
 setInterval(()=>{
  const m=api.getModal();
  if(snapshot?.together||m?.type==='share-live-workout'&&m.id.startsWith(prefix)||api.getTraining()&&snapshot?.friends?.some(p=>p.training_partner))refresh(true);
 },5000);
 document.addEventListener('change',async e=>{
  if(!e.target.matches('[data-presence-sharing]'))return;
  const value=e.target.checked;e.target.disabled=true;
  try{await command({action:'sharing',enabled:value,name:ownName()});invite='';await refresh(true);api.renderModal();}
  catch(err){const m=api.getModal();if(m?.type==='presence'){m.error=err.message;api.renderModal();}}
 });
 document.addEventListener('submit',async e=>{
  if(e.target.id!=='presence-connect-form')return;e.preventDefault();e.stopImmediatePropagation();
  const code=new FormData(e.target).get('code');e.target.querySelector('button').disabled=true;
  try{const d=await command({action:'connect',code,name:ownName()});await window.WorkoutGroupsStore.command('presence-contact',{id:prefix+d.connected.id,name:d.connected.name},[]);api.closeModal(true);api.render();api.toast('Friend activity connected');}
  catch(err){const m=api.getModal();if(m?.type==='presence'){m.error=err.message;api.renderModal();}}
 },true);
 refresh(true);
}
window.WorkoutFriendPresence={init,badge,profile,settings,link,modal,handle,update,refresh,status,lastActive,changed,remove};
})();
