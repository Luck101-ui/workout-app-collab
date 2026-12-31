/* Account boundary loads before every other app script. A space is fixed for the
   document lifetime; switching navigates and never retargets an existing outbox. */
(()=>{
'use strict';
if(location.pathname==='/api/open-workout'&&new URLSearchParams(location.search).get('space')?.startsWith('/space/'))history.replaceState(null,'',new URLSearchParams(location.search).get('space')+location.hash);
const friendPattern=/^[A-Za-z0-9_-]{32}$/;
const profileKey='workout.last-social-profile';
const inviteArrival=location.pathname==='/api/open-workout'&&new URLSearchParams(location.search).get('friend')==='1';
if(inviteArrival){
 let path=window.localStorage.getItem(profileKey);
 if(!path){
  const candidates=Object.keys(window.localStorage).filter(k=>k.endsWith('workout.alpha.context')).flatMap(k=>{
   try{const a=JSON.parse(window.localStorage.getItem(k)).account,prefix=k.slice(0,-'workout.alpha.context'.length);
    return a&&a.kind!=='demo'&&window.localStorage.getItem(prefix+'workout.alpha.code')?[a.url]:[];}catch{return [];}
  });
  if(candidates.length===1)path=candidates[0];
 }
 if(path==='/'||/^\/space\/[a-z0-9-]+\/\d+\/$/.test(path))history.replaceState(null,'',path+location.hash);
}
const match=location.pathname.match(/^\/space\/([a-z0-9-]+)\/(\d+)\/$/),space=match?match[1]:'owner',generation=match?match[2]:'1',prefix=window.WorkoutNativeProfile?.prefix||(space==='owner'?'':`alpha-space:${space}:${generation}:`);
const rawLocal=window.localStorage,rawSession=window.sessionStorage;
function scoped(raw){
 const keys=()=>Object.keys(raw).filter(k=>prefix?k.startsWith(prefix):!k.startsWith('alpha-space:')&&!k.startsWith('native-demo:')&&k!=='workout.native.profiles.v1').map(k=>k.slice(prefix.length));
 const api={getItem:k=>raw.getItem(prefix+k),setItem:(k,v)=>raw.setItem(prefix+k,String(v)),removeItem:k=>raw.removeItem(prefix+k),clear:()=>keys().forEach(k=>raw.removeItem(prefix+k)),key:i=>keys()[i]??null};
 return new Proxy(api,{get:(o,k)=>k==='length'?keys().length:k in o?o[k]:typeof k==='string'?raw.getItem(prefix+k):undefined,set:(o,k,v)=>(api.setItem(k,v),true),ownKeys:keys,getOwnPropertyDescriptor:(o,k)=>keys().includes(k)?{enumerable:true,configurable:true,value:api.getItem(k)}:undefined});
}
Object.defineProperty(window,'localStorage',{value:scoped(rawLocal)});Object.defineProperty(window,'sessionStorage',{value:scoped(rawSession)});
const idbOpen=indexedDB.open.bind(indexedDB),idbDelete=indexedDB.deleteDatabase.bind(indexedDB);
indexedDB.open=(name,...args)=>idbOpen(prefix+name,...args);indexedDB.deleteDatabase=name=>idbDelete(prefix+name);
if(window.BroadcastChannel){const BC=window.BroadcastChannel;window.BroadcastChannel=class extends BC{constructor(name){super(prefix+name);}};}
// Storage notifications from other accounts must never trigger this document.
window.addEventListener('storage',e=>{if(e.key&&(prefix?!e.key.startsWith(prefix):(e.key.startsWith('alpha-space:')||e.key.startsWith('native-demo:')||e.key==='workout.native.profiles.v1')))e.stopImmediatePropagation();},true);
let context=null,host=null,adminData=null,lastError='',busy=false,selected=null;
let code=localStorage.getItem('workout.alpha.code')||'';
const fragment=new URLSearchParams(location.hash.slice(1));
if(friendPattern.test(fragment.get('friend'))){
 localStorage.setItem('workout.friend.pending',fragment.get('friend'));
 if(!fragment.has('access'))history.replaceState(null,'',location.pathname+location.search);
}
window.addEventListener('hashchange',()=>{
 const incoming=new URLSearchParams(location.hash.slice(1));
 if(incoming.has('access')){location.reload();return;}
 if(friendPattern.test(incoming.get('friend'))){
  localStorage.setItem('workout.friend.pending',incoming.get('friend'));
  history.replaceState(null,'',location.pathname+location.search);
  window.WorkoutFriendInvites?.incoming();
 }
});
let invitation=fragment.get('access')||'';
if(fragment.has('access')){
 fragment.delete('access');
 history.replaceState(null,'',location.pathname+location.search);
 // Reopening the same private link in this profile should reuse the browser session.
 if(!code.startsWith('ws1.'))code=invitation;
}
let ended=false;
function deviceSession(){return !window.WorkoutNative&&context?.device_sessions===true&&code.startsWith('ws1.');}
function clearSessionCache(value){
 // A demo opened by an administrator uses that browser's session.
 for(const key of Object.keys(rawLocal)){
  if(/^(?:alpha-space:[a-z0-9-]+:\d+:)?workout\.alpha\.code$/.test(key)&&rawLocal.getItem(key)===value){
   rawLocal.removeItem(key);
   rawLocal.removeItem(key.replace(/code$/,'context'));
  }
 }
}
function endSession(){
 if(ended)return;
 ended=true;
 clearSessionCache(code);
 if(context)delete context.server_admin;
 window.dispatchEvent(new Event('workout-session-ended'));
}
const nativeFetch=window.fetch.bind(window);
window.fetch=(input,options={})=>{
 const url=new URL(typeof input==='string'?input:input.url,location.href);
 if(url.origin===location.origin&&url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/api/app-')&&url.pathname!='/api/open-workout'){
  const headers=new Headers(input instanceof Request?input.headers:undefined);new Headers(options.headers).forEach((v,k)=>headers.set(k,v));
  if(code)headers.set('Authorization','Bearer '+code);headers.set('X-Workout-Space',space);headers.set('X-Workout-Generation',generation);
  options={...options,headers};
  if(!window.WorkoutNative&&code.startsWith('ws1.')){
   const sent=code;
   return nativeFetch(input,options).then(r=>{
    if(r.status===401&&sent===code&&context)endSession();
    return r;
   });
  }
 }
 return nativeFetch(input,options);
};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(path,payload){
 const r=await fetch('/api/accounts/'+path,{method:payload?'POST':'GET',headers:payload?{'Content-Type':'application/json','X-Workout-Client':'workout-web'}:{},body:payload?JSON.stringify(payload):undefined,cache:'no-store',signal:AbortSignal.timeout(10000)});
 const d=await r.json();if(!r.ok){const e=Error(d.message||'Account request failed');e.status=r.status;throw e;}return d;
}
function browserName(){
 const ua=navigator.userAgent;
 const device=/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1?'iPad':
  /Macintosh/.test(ua)?'Mac':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':'Computer';
 const browser=/Edg/.test(ua)?'Edge':/Chrome|CriOS/.test(ua)?'Chrome':/Firefox|FxiOS/.test(ua)?'Firefox':/Safari/.test(ua)?'Safari':'Browser';
 return device+' · '+browser;
}
async function authorize(){
 const open=async()=>{
  const cached=localStorage.getItem('workout.alpha.code');
  if(cached?.startsWith('ws1.')&&cached!==code&&!ended)code=cached;
  let profile;
  try{profile=await api('context');}
  catch(e){
   if(e.status===401&&code.startsWith('ws1.'))clearSessionCache(code);
   if(e.status!==401||!invitation||invitation===code)throw e;
   code=invitation;profile=await api('context');
  }
  if(profile.device_sessions&&profile.account?.id===space&&!window.WorkoutNative&&!code.startsWith('ws1.')){
   const result=await api('devices',{action:'register',client:'web',name:browserName()});
   if(!result.credential?.startsWith('ws1.'))throw Error('Device registration failed.');
   // Replace legacy copies of this same administrator code in scoped demos.
   const original=code;
   code=result.credential;
   if(profile.admin)for(const key of Object.keys(rawLocal)){
    if(/^alpha-space:[a-z0-9-]+:\d+:workout\.alpha\.code$/.test(key)&&rawLocal.getItem(key)===original)
     rawLocal.setItem(key,code);
   }
  }
  if(code&&!window.WorkoutNative)localStorage.setItem('workout.alpha.code',code);
  invitation='';ended=false;
  localStorage.setItem('workout.alpha.context',JSON.stringify(profile));
  context=profile;
  return profile;
 };
 return navigator.locks?.request?navigator.locks.request('workout-login:'+prefix,open):open();
}
function login(message){return new Promise(resolve=>{
 document.querySelector('#app').innerHTML=`<main class="loading"><h1>${space==='owner'?'Workout':'Welcome to Workout'}</h1><p>${esc(message||'Enter your private account access code. Tailscale must be connected.')}</p><form id="alpha-login"><label>Access code<input id="alpha-code" type="password" autocomplete="off" required></label><button class="primary">Open my account</button></form>${['127.0.0.1','localhost'].includes(location.hostname)?'<a href="http://127.0.0.1:8506/">Set up / recover my administrator access on this Mac</a>':''}<p id="alpha-login-error" role="alert"></p></main>`;
 if(inviteArrival&&friendPattern.test(localStorage.getItem('workout.friend.pending'))){
  fetch('/api/friend-site',{cache:'no-store'}).then(r=>r.json()).then(({origin})=>{
   if(!origin||new URL(origin).protocol!=='https:')return;
   const a=document.createElement('a');a.href=origin+'/api/open-workout?friend=1#friend='+localStorage.getItem('workout.friend.pending');
   a.className='primary full';
   a.textContent='Open invitation in my Tailscale app';document.querySelector('#alpha-login')?.before(a);
  }).catch(()=>{});
 }
 window.WorkoutStartup?.dismiss();
 document.querySelector('#alpha-login').onsubmit=async e=>{e.preventDefault();code=document.querySelector('#alpha-code').value.trim();try{
 if(inviteArrival){
  const target=await api('home'),token=localStorage.getItem('workout.friend.pending');
  if(target.url!=='/'&&!/^\/space\/[a-z0-9-]+\/\d+\/$/.test(target.url))throw Error('Open your personal account link.');
  if(target.url!==location.pathname){
   const params=new URLSearchParams({access:code});if(friendPattern.test(token))params.set('friend',token);
   localStorage.removeItem('workout.friend.pending');location.replace(target.url+'#'+params);return;
  }
 }
 invitation=code;resolve(await authorize());}catch(e){document.querySelector('#alpha-login-error').textContent=e.message;}};
});}
async function ready(){
 try{return await authorize();}
 catch(e){if(!e.status){try{context=JSON.parse(localStorage.getItem('workout.alpha.context'));if(context&&(code||context.enabled===false))return context;}catch{}}
 return login(inviteArrival?'Open your personal Workout profile to accept this invitation. You can also paste the link in Social → Friends → Add friends on your usual Workout app.':e.message);}
}
function queue(kind,detail={}){if(!context?.account||['real','developer'].includes(context.account.kind)&&!context.account.consent)return;const items=JSON.parse(localStorage.getItem('workout.alpha.events')||'[]');items.push({id:crypto.randomUUID(),kind,detail,occurred:new Date().toISOString()});localStorage.setItem('workout.alpha.events',JSON.stringify(items.slice(-500)));}
let flushing=false;
async function flush(){if(window.WorkoutNativeProfiles)return;if(flushing||!context?.account)return;flushing=true;try{await saveSetup();const items=JSON.parse(localStorage.getItem('workout.alpha.events')||'[]'),batch=items.slice(0,50);await api('update',{action:'activity',events:batch,release:document.querySelector('meta[name="workout-release"]').content,pending:window.WorkoutStore?.getState().pending??0,profile:window.WorkoutProfile?.read()||{},preferences:host?.preferences()||{}});const sent=new Set(batch.map(x=>x.id));localStorage.setItem('workout.alpha.events',JSON.stringify(JSON.parse(localStorage.getItem('workout.alpha.events')||'[]').filter(x=>!sent.has(x.id))));}catch{}finally{flushing=false;}}
// The store signals this only after committing a clean local sync.
window.addEventListener('workout-sync-complete',()=>{
 if(!ended&&(deviceSession()||window.WorkoutNative?.deviceSession?.()))
  api('devices',{action:'synced'}).catch(()=>{});
});
function init(h){host=h;}
function mounted(){
 if(window.WorkoutNativeProfiles){window.WorkoutNativeProfiles.mounted();return;}
 if(!context?.account)return;
 if(context.account.kind!=='demo'&&code)rawLocal.setItem(profileKey,match?location.pathname:'/');
 if(!localStorage.getItem('workout.alpha.setup-pending')&&(context.account.setup||context.account.kind==='owner'))window.WorkoutFriendInvites?.incoming();
 if(match){const manifest=document.querySelector('link[rel="manifest"]');if(manifest)manifest.href=location.pathname+'manifest.webmanifest';}
 if(space!=='owner'){
  const bar=document.createElement('div');bar.id='alpha-space-banner';bar.className='alpha-space-banner';bar.textContent=(context.account.kind==='demo'?'Demo · ':'')+context.account.name;
  if(context.admin&&context.account.kind==='demo'){const a=document.createElement('a');a.href=profileLink();a.textContent='Return to my profile';bar.append(' · ',a);}
  document.body.prepend(bar);
 }
 if(context.account.kind!=='owner'&&!context.account.setup){localStorage.removeItem('workout.alpha.setup-applied');window.WorkoutOnboarding.startAccount();}
 else if(context.account.kind!=='owner'&&!localStorage.getItem('workout.alpha.setup-applied')&&context.account.setup){applySetup(JSON.parse(context.account.setup));}
 queue('app-open');flush();window.addEventListener('online',flush);setInterval(flush,60000);
 document.addEventListener('click',e=>{const el=e.target.closest('[data-tab],[data-view]');if(el)queue('feature-open',{feature:(el.dataset.tab||el.dataset.view||'').slice(0,60)});});
 window.addEventListener('error',()=>queue('client-error',{code:'javascript-error'}));
}
function applySetup(d){if(d.setupVersion!==2)window.WorkoutProfile.save({...window.WorkoutProfile.read(),name:d.name});host.applyPreferences(d);localStorage.setItem('workout.alpha.setup-applied','1');}
async function finishSetup(d){
 if(!String(d.name||'').trim())throw Error('Please enter a display name on the Your profile screen.');
 if(!d.consent)throw Error('Please confirm the alpha data explanation.');
 // Commit locally first: setup can finish offline after the account's first connection.
 const pending=localStorage.getItem('workout.alpha.setup-pending');localStorage.setItem('workout.alpha.setup-pending',JSON.stringify(d));try{applySetup(d);}catch(e){pending===null?localStorage.removeItem('workout.alpha.setup-pending'):localStorage.setItem('workout.alpha.setup-pending',pending);throw e;}
 context.account.setup=JSON.stringify(d);context.account.consent=JSON.stringify({version:context.consent_version,pending:true});localStorage.setItem('workout.alpha.context',JSON.stringify(context));
 await saveSetup().catch(()=>{});
 window.WorkoutStore?.sync();
}
async function saveSetup(){const d=JSON.parse(localStorage.getItem('workout.alpha.setup-pending')||'null');if(!d)return;await api('update',{action:'setup',draft:d,consent:context.consent_version});context=await api('context');localStorage.setItem('workout.alpha.context',JSON.stringify(context));localStorage.removeItem('workout.alpha.setup-pending');localStorage.removeItem('workout.alpha.setup-draft');setTimeout(()=>window.dispatchEvent(new Event('workout-social-ready')),0);}
window.addEventListener('online',async()=>{
 if(!window.WorkoutNative&&!ended&&context?.account&&code&&!code.startsWith('ws1.')){
  try{await authorize();}catch{return;}
 }
 await saveSetup().catch(()=>{});
});
function actionButton(action,label,row,cls=''){return `<button type="button" class="${cls}" data-alpha="${action}" data-id="${esc(row.id)}" ${action==='access'?`data-active="${row.active?'false':'true'}"`:''}>${label}</button>`;}
function timeLabel(value){if(!value)return 'Not connected yet';const date=new Date(value);return Number.isNaN(date.getTime())?'Not available':date.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}
function inList(row,kind){return row.kind===kind||(kind==='real'&&row.kind==='developer');}
function profileLink(access=code.startsWith('ws1.')?'':code){const path=context?.administrator?.url||'/';return '/api/open-workout'+(path==='/'?'':'?space='+encodeURIComponent(path))+(access?'#access='+encodeURIComponent(access):'');}
function selectedRow(kind){return adminData?.accounts.find(r=>r.id===selected&&inList(r,kind));}
function title(kind){return selectedRow(kind)?.name||(kind==='demo'?'Demo profiles':'Alpha testers');}
function back(){const had=!!selected;selected=null;lastError='';return had;}
function detail(row){
 const demo=row.kind==='demo';
 return `<div class="alpha-profile-heading"><span class="alpha-avatar" aria-hidden="true">${esc(row.name.slice(0,1).toUpperCase())}</span><div><span class="alpha-badge ${row.active?'':'is-paused'}">${row.active?(demo?'Demo profile':row.kind==='developer'?'Developer access enabled':'Access enabled'):'Access suspended'}</span><p>${row.setup?'Setup complete':'Awaiting setup'}</p></div></div>
 <div class="alpha-stats"><div><strong>${row.workouts}</strong><span>Completed workouts</span></div><div><strong>${row.last_seen?'Connected':'Not connected'}</strong><span>${row.last_seen?esc(timeLabel(row.last_seen)):'No activity received yet'}</span></div></div>
 <div class="alpha-primary-actions">${demo?actionButton('open','Open demo',row,'primary'):actionButton('rotate-code','Issue access code',row,'primary')}${actionButton('inspect','View activity & data',row,'secondary')}</div>
 <details class="alpha-disclosure"><summary>Profile details</summary><dl class="alpha-facts"><div><dt>App version</dt><dd>${esc(row.release||'Not reported')}</dd></div><div><dt>Pending changes</dt><dd>${row.pending??'Not reported'}</dd></div><div><dt>Data acknowledgement</dt><dd>${row.consent?'Recorded during setup':'Awaiting setup'}</dd></div></dl><p class="sheet-note">Activity updates when the device reconnects.</p></details>
 <details class="alpha-disclosure"><summary>Manage profile</summary><div class="alpha-management">${actionButton('backup','Back up server data',row)}${demo?actionButton('duplicate','Duplicate demo',row)+actionButton('restart-setup','Restart setup',row):actionButton('access',row.active?'Suspend access':'Restore access',row,row.active?'alpha-danger':'')}</div><p class="sheet-note">${demo?'Restarting setup keeps workouts. Duplication and backups include server data, not unsent device changes.':'Suspending access stops server access. Offline copies stay on the device. Backups include server data only.'}</p>${demo?`<div class="alpha-reset">${actionButton('reset','Reset demo',row,'alpha-danger')}<p class="sheet-note">Start empty. Older tabs and their pending changes will no longer sync.</p></div>`:''}</details>`;
}
function markup(kind='real'){
 if(!context?.admin)return '<p>Administrator access is required.</p>';
 if(!adminData&&!busy&&!lastError){busy=true;api('admin',{action:'list'}).then(d=>adminData=d).catch(e=>lastError=e.message).finally(()=>{busy=false;host.render();});}
 const row=selectedRow(kind),rows=(adminData?.accounts||[]).filter(r=>inList(r,kind)),demo=kind==='demo';
 const status=lastError?`<p class="alpha-notice" role="status">${esc(lastError)}</p>`:'';
 if(row)return `<div class="alpha-manager">${status}${detail(row)}</div>`;
 const list=rows.map(r=>`<button type="button" class="alpha-profile-row" data-alpha="manage" data-id="${esc(r.id)}"><span class="alpha-avatar" aria-hidden="true">${esc(r.name.slice(0,1).toUpperCase())}</span><span class="alpha-profile-copy"><strong>${esc(r.name)}</strong><span>${r.setup?r.workouts+' completed workouts':'Awaiting setup'}</span></span><span class="alpha-row-end"><span class="alpha-badge ${r.active?'':'is-paused'}">${r.active?(demo?'Demo':r.kind==='developer'?'Developer':'Enabled'):'Suspended'}</span><span class="alpha-chevron" aria-hidden="true">›</span></span></button>`).join('');
 return `<div class="alpha-manager">${status}<p class="sheet-note alpha-intro">${demo?'Isolated profiles for trying setup, workouts and imports.':'Manage private access for testers and developer collaborators.'}</p><div class="alpha-list-heading"><span>${rows.length} ${demo?'demo profile':'profile'}${rows.length===1?'':'s'}</span><button type="button" class="text-button" data-alpha="refresh" ${busy?'disabled':''}>${busy?'Loading…':'Refresh'}</button></div><div class="alpha-profile-list">${list||`<p class="alpha-empty">${busy?'Loading profiles…':lastError?'Profiles could not be loaded. Try Refresh.':demo?'No demo profiles yet.':'No alpha testers yet.'}</p>`}</div><button type="button" class="secondary full alpha-add" data-alpha="create" data-kind="${kind}">+ ${demo?'Add demo profile':'Add alpha tester'}</button>${!demo&&(context.administrator?.kind==='owner'||context.account.kind==='owner')?'<button type="button" class="secondary full alpha-add" data-alpha="create" data-kind="developer">+ Add developer profile</button>':''}${!demo?'<details class="alpha-disclosure"><summary>Your devices</summary><button type="button" class="text-button" data-alpha="my-access">Connect my other device</button></details>':''}</div>`;
}
function dialog(title,build){const d=document.createElement('dialog');d.className='alpha-dialog';const h=document.createElement('h2');h.textContent=title;h.id='alpha-dialog-'+crypto.randomUUID();d.setAttribute('aria-labelledby',h.id);d.append(h);build(d);const close=document.createElement('button');close.textContent='Close';close.onclick=()=>d.close();d.append(close);d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();}
async function act(el){
 const action=el.dataset.alpha,id=el.dataset.id,row=adminData?.accounts.find(r=>r.id===id);
 if(action==='manage'){selected=id;lastError='';host.render();return;}
 if(action==='my-access'){
  if(ended||code.startsWith('ws1.')&&!deviceSession())throw Error('Open your own active administrator profile first.');
  const access=deviceSession()?(await api('devices',{action:'pair'})).link:code;
  dialog('Your administrator access',d=>{const p=document.createElement('p');p.textContent=access.startsWith('pair1.')?'This private administrator link works once for 10 minutes. Creating a new link replaces it.':'Use this private administrator link only on your devices. Each collaborator needs a separate profile.';const input=document.createElement('input');input.readOnly=true;input.setAttribute('aria-label','Private administrator link');input.value=location.origin+profileLink(access);d.append(p,input);});return;}
 if(action==='refresh'){adminData=null;lastError='';host.render();return;}
 if(action==='open'){
  if(code.startsWith('ws1.'))rawLocal.setItem('alpha-space:'+row.id+':'+row.generation+':workout.alpha.code',code);
  location.assign('/api/open-workout?space='+encodeURIComponent(row.url)+(code.startsWith('ws1.')?'':'#access='+encodeURIComponent(code)));return;
 }
 if(action==='create'){
  dialog(el.dataset.kind==='developer'?'Add developer profile':el.dataset.kind==='real'?'Add alpha tester':'Add demo profile',d=>{const f=document.createElement('form');f.innerHTML='<label>Name<input name="name" required maxlength="60"></label><button class="primary">Create account</button>';f.onsubmit=async e=>{e.preventDefault();f.querySelector('button').disabled=true;try{const result=await api('admin',{action:'create',kind:el.dataset.kind,name:f.elements.name.value});d.close();adminData=null;lastError='';host.render();if(el.dataset.kind!=='demo')await showResult(result);}catch(err){let note=f.querySelector('[role=alert]');if(!note){note=document.createElement('p');note.setAttribute('role','alert');f.append(note);}note.textContent=err.message;}finally{f.querySelector('button').disabled=false;}};if(el.dataset.kind==='developer'){const note=document.createElement('p');note.textContent='Developer access includes managing testers, reading their support data and using demo profiles. Personal workouts stay separate. Only the owner can manage developer access.';d.append(note);}d.append(f);});return;
 }
 if(['reset','restart-setup','rotate-code','access'].includes(action)&&!confirm(action==='reset'?'Reset this demo to a fresh setup? Older tabs and pending changes will no longer sync.':action==='restart-setup'?'Restart this demo’s setup while retaining its workout data?':action==='rotate-code'?'Issue a new private code? The previous code will stop working.':'Change this account’s server access?'))return;
 const result=await api('admin',{action,id,active:el.dataset.active==='true'});
 if(action==='inspect')dialog(row.name+' · Read-only support',d=>{
  const profile=JSON.parse(result.account.device_state||'{}').profile||{},setup=JSON.parse(result.account.setup||'{}');
  const summary=document.createElement('p');summary.textContent=`${profile.name||setup.name||row.name} · ${result.account.workouts} completed workouts · ${result.account.setup?'Setup completed':'Setup not completed'}`;d.append(summary);
  const note=document.createElement('p');note.textContent='Latest data received from the device. This support view cannot edit the account.';d.append(note);
  const h=document.createElement('h3');h.textContent='Recent activity';d.append(h);const list=document.createElement('ol');
  if(!result.events.length){const empty=document.createElement('p');empty.className='sheet-note';empty.textContent='No activity received yet.';d.append(empty);}
  for(const event of result.events){const item=document.createElement('li'),detail=JSON.parse(event.detail||'{}');item.textContent=event.kind.replaceAll('-',' ')+' · '+new Date(event.occurred||event.received).toLocaleString()+(detail.feature?' · '+detail.feature:'')+(detail.code?' · '+detail.code:'');list.append(item);}d.append(list);
  const workouts=document.createElement('h3');workouts.textContent='Workouts';d.append(workouts);const sessions=document.createElement('ul');
  if(!(result.data.sessions||[]).some(s=>!s.deleted)){const empty=document.createElement('p');empty.className='sheet-note';empty.textContent='No workouts yet.';d.append(empty);}
  for(const session of result.data.sessions||[]){if(session.deleted)continue;const item=document.createElement('li');item.textContent=(session.name||'Workout')+' · '+session.status+' · '+(session.started_at?new Date(session.started_at).toLocaleString():'');sessions.append(item);}d.append(sessions);
  const details=document.createElement('details'),label=document.createElement('summary');label.textContent='Full profile, workout and diagnostic data';details.append(label);const pre=document.createElement('pre');pre.textContent=JSON.stringify(result,null,2);details.append(pre);d.append(details);
 });
 else await showResult(result);
 adminData=null;host.render();
}
async function showResult(result){if(result.code)dialog('Private account access',d=>{const p=document.createElement('p');p.textContent='Send this personal sign-in link privately to the account holder. It opens their profile and starts setup.';d.append(p);const a=document.createElement('input');a.readOnly=true;a.setAttribute('aria-label','Account link');a.value=location.origin+'/api/open-workout?space='+encodeURIComponent(result.account.url)+'#access='+encodeURIComponent(result.code);const b=document.createElement('input');b.readOnly=true;b.setAttribute('aria-label','Private access code');b.value=result.code;d.append(a);
const copy=document.createElement('div');
copy.innerHTML=WorkoutUI.button({action:'copy-personal-invite',html:'Copy personal link',variant:'primary'});
copy.firstElementChild.onclick=async event=>{event.stopPropagation();try{await navigator.clipboard.writeText(a.value);event.currentTarget?.blur();host.toast?.('Link copied');}catch{a.select();}};
d.append(copy);
if(WorkoutGroupsStore.connected()&&result.account.kind==='real'){
 const invite=document.createElement('div');
 invite.innerHTML=WorkoutUI.button({action:'include-friend-invite',html:'Include a friend invitation from me',variant:'secondary'});
 invite.firstElementChild.onclick=async event=>{
  event.stopPropagation();const control=invite.firstElementChild;control.disabled=true;
  try{const pass=await WorkoutFriendInvites.request('create');a.value+='&friend='+encodeURIComponent(pass.token);control.textContent='Friend invitation included';}
  catch(e){control.disabled=false;control.textContent='Retry friend invitation';}
 };d.append(invite);
}
const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Manual access code';details.append(summary,b);d.append(details);});else if(result.message)lastError=result.message;}
document.addEventListener('click',e=>{const el=e.target.closest('[data-alpha]');if(!el)return;e.preventDefault();e.stopImmediatePropagation();if(!context?.admin)return;el.disabled=true;act(el).catch(err=>{lastError=err.message;host.render();}).finally(()=>el.disabled=false);},true);
window.WorkoutAccounts={ready,init,mounted,markup,title,back,deviceSession,endSession,get sessionEnded(){return ended;},hasSelection:()=>!!selected,finishSetup,queue,get context(){return context;},get space(){return space;},get path(){return match?location.pathname:'/';}};
})();
