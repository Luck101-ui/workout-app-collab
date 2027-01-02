/* Shareable friendship passes carry a single-use token, never a sign-in code. */
(()=>{
'use strict';
const pendingKey='workout.friend.pending';
const tokenPattern=/^[A-Za-z0-9_-]{32}$/;
const inboxPrefix='workout.friend.received.';
let host, camera, frame, requestId=0;
const esc=text=>host.esc(text);
const inviteControl=(action,label,variant='secondary',attributes='')=>WorkoutUI.button({action,html:label,variant,attributes,modifiers:['full']});
const personalName=()=>WorkoutProfile.read().name||WorkoutAccounts.context.account.name;
async function request(action,token){
 const response=await fetch('/api/friends',{method:'POST',cache:'no-store',
  headers:{'Content-Type':'application/json','X-Workout-Client':'workout-web'},
  body:JSON.stringify({action,token,name:personalName()}),signal:AbortSignal.timeout(15000)});
 const data=await response.json();
 if(!response.ok)throw Object.assign(Error(data.message||'Could not connect. Try again.'),{code:data.error,status:response.status});
 return data;
}
function link(token){
 const site=WorkoutAccounts.context?.friend_origin||location.origin;
 return site+'/api/open-workout?friend=1'+(site!==location.origin?'&from=private':'')+'#friend='+token;
}
function parse(text){
 let url;
 try{url=new URL(text);}catch{return null;}
 const token=new URLSearchParams(url.hash.slice(1)).get('friend');
 return ['https:','http:'].includes(url.protocol)&&url.pathname==='/api/open-workout'&&url.searchParams.get('friend')==='1'&&tokenPattern.test(token)?token:null;
}
function qr(url){
 const {modules}=WorkoutFriendQR.create(url,{errorCorrectionLevel:'M'});
 const cells=[];
 for(let y=0;y<modules.size;y++)for(let x=0;x<modules.size;x++){
  if(modules.get(y,x))cells.push('M'+(x+4)+' '+(y+4)+'h1v1h-1z');
 }
 const size=modules.size+8;
 return '<svg data-friend-qr viewBox="0 0 '+size+' '+size+'" role="img" aria-label="Scannable friend invitation" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path fill="#111" d="'+cells.join('')+'"/></svg>';
}
function stopCamera(){
 requestId++;
 cancelAnimationFrame(frame);
 camera?.getTracks().forEach(track=>track.stop());
 camera=null;
}
function open(view,props={}){
 stopCamera();
 host.openModal({type:'friend-pass',view,...props});
}
function markup(m){
 if(m.type!=='friend-pass')return null;
 let title='Add friends',body='',footer='';
 const note=t=>'<p class="sheet-note">'+esc(t)+'</p>';
 if(m.view==='show'){
  title='Your friend invite';
  body='<div data-friend-card><strong>'+esc(personalName())+'</strong><div data-friend-square>'+inviteSquare(m)+'</div><small data-friend-expiry>'+esc(expiry(m))+'</small></div>';
  footer=inviteControl('friend-pass-share',host.icon('shareInvite')+'<span>Share link</span>','primary',m.pass?'':'disabled')+
   inviteControl('friend-pass-scan',host.icon('camera')+'<span>Scan code</span>');
 }else if(m.view==='scan'){
  title='Scan a friend’s code';
  body='<video data-friend-camera playsinline muted aria-label="QR scanner"></video>'+note('Point your camera at their Workout QR code.');
  footer=inviteControl('friend-pass-paste','Paste a link instead','text');
 }else if(m.view==='paste'){
  title='Open an invitation';
  body='<label class="field">Friend invite link<input data-friend-url type="url" autocomplete="off" placeholder="Paste a Workout link"></label>';
  footer=inviteControl('friend-pass-read','Continue','primary');
 }else{
  title=m.connected?'Already friends':'Friend invitation';
  body=m.name?'<div data-friend-person><strong>'+esc(m.name)+'</strong>'+note(m.connected?'You’re already connected.':'Add each other to Friends and see workouts you choose to share.')+'</div>':note('Checking invitation…');
  if(m.name)footer=inviteControl(m.connected?'friend-pass-done':'friend-pass-accept',m.connected?'Done':'Add friend','primary');
  if(!m.connected)footer+=inviteControl('friend-pass-done',m.name?'Later in Messages':'Close','text');
 }
 if(m.error&&m.view!=='show')body+='<p role="alert" class="sheet-note">'+esc(m.error)+'</p>';
 return host.sheet(title,'<div data-friend-pass>'+body+'</div>',footer?'<div data-friend-actions="'+m.view+'">'+footer+'</div>':'');
}
function error(m,e){
 if(!m||host.getModal()!==m)return;
 if(m.view==='show'){host.toast(e.message||'Could not share the invitation.');return;}
 m.error=e.message||'Try again when connected.';host.renderModal();
}
function inviteSquare(m){
 if(m.pass)return qr(link(m.pass.token));
 if(m.error)return '<div role="alert">'+esc(m.error)+inviteControl('friend-pass-show','Try again','text')+'</div>';
 return '<span role="status">Creating invitation…</span>';
}
function expiry(m){
 return m.pass?'One person · Expires '+new Date(m.pass.expires).toLocaleDateString(undefined,{month:'short',day:'numeric'}):'One person';
}
async function createPass(m){
 try{m.pass=await request('create');}catch(e){m.error=e.message;}
 if(host.getModal()!==m)return;
 document.querySelector('[data-friend-square]').innerHTML=inviteSquare(m);
 document.querySelector('[data-friend-expiry]').textContent=expiry(m);
 document.querySelector('[data-action="friend-pass-share"]').disabled=!m.pass;
}
function clearPending(token){
 if(localStorage.getItem(pendingKey)===token)localStorage.removeItem(pendingKey);
}
function received(){
 const rows=[];
 for(const key of Object.keys(localStorage).filter(key=>key.startsWith(inboxPrefix))){
  const token=key.slice(inboxPrefix.length);
  try{
   const row=JSON.parse(localStorage.getItem(key));
   if(tokenPattern.test(token)&&row.id&&row.name&&row.until>Date.now()){rows.push({...row,token});continue;}
  }catch{}
  localStorage.removeItem(key);
 }
 return rows.sort((a,b)=>b.until-a.until);
}
function remember(token,name){
 if(!received().some(row=>row.token===token)){
  localStorage.setItem(inboxPrefix+token,JSON.stringify({id:crypto.randomUUID(),name,until:Date.now()+7*86400000}));
 }
}
function requestsSection(){
 if(!available())return '';
 const rows=received();
 return '<section data-friend-requests aria-label="Friend requests"><h3>Friend requests</h3>'+
  (rows.length?rows.map(row=>'<div data-friend-request><strong>'+esc(row.name)+'</strong>'+
   WorkoutUI.button({action:'friend-pass-inbox-accept',html:'Accept',variant:'primary',attributes:'data-id="'+esc(row.id)+'" aria-label="Accept request from '+esc(row.name)+'"'})+'</div>').join(''):
   '<p class="sheet-note">No pending requests</p>')+'</section>';
}
function updateInbox(){
 const section=document.querySelector('[data-friend-requests]');
 if(section)section.outerHTML=requestsSection();
}
function unavailable(e){return e.code==='invite'&&(e.status===400||e.status===410);}
async function preview(token){
 if(!tokenPattern.test(token))throw Error('Choose a Workout friend invitation.');
 open('accept',{token});
 const m=host.getModal();
 try{
  const d=await request('preview',token);
  if(d.connected)localStorage.removeItem(inboxPrefix+token);
  else remember(token,d.name);
  clearPending(token);
  if(host.getModal()===m){Object.assign(m,d);host.renderModal();}else updateInbox();
 }catch(e){
  if(unavailable(e)){clearPending(token);localStorage.removeItem(inboxPrefix+token);updateInbox();}
  error(m,e);
 }
}
async function scan(){
 open('scan');
 const m=host.getModal(),id=requestId;
 try{
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
  if(id!==requestId||host.getModal()!==m){stream.getTracks().forEach(t=>t.stop());return;}
  camera=stream;
  const video=document.querySelector('[data-friend-camera]'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  video.srcObject=stream;await video.play();
  let last=0;
  function tick(now){
   if(id!==requestId)return;
   if(!video.isConnected||document.hidden){stopCamera();return;}
   if(video.videoWidth && now-last>140){
    last=now;canvas.width=Math.min(640,video.videoWidth);canvas.height=Math.round(canvas.width*video.videoHeight/video.videoWidth);
    ctx.drawImage(video,0,0,canvas.width,canvas.height);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),hit=WorkoutFriendQR.decode(pixels.data,pixels.width,pixels.height);
    const token=hit&&parse(hit.data);
    if(token){preview(token);return;}
   }
   frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
 }catch{if(id!==requestId||host.getModal()!==m)return;stopCamera();error(m,Error('Camera unavailable. Allow camera access or paste the invite link.'));}
}
async function handle(action,data={}){
 if(!action.startsWith('friend-pass-'))return false;
 const kind=action.slice(12),m=host.getModal();
 try{
  if(kind==='show'){
   open('show');await createPass(host.getModal());
  }else if(kind==='scan')await scan();
  else if(kind==='paste')open('paste');
  else if(kind==='read')await preview(parse(document.querySelector('[data-friend-url]').value.trim())||'');
  else if(kind==='share'&&m?.pass){
   if(navigator.share)await navigator.share({title:'Workout friend invitation',url:link(m.pass.token)});
   else{await navigator.clipboard.writeText(link(m.pass.token));host.toast('Invite link copied');}
  }else if(kind==='accept'||kind==='inbox-accept'){
   const inbox=kind==='inbox-accept',token=inbox?received().find(row=>row.id===data.id)?.token:m?.token;
   if(!token||m.busy)return true;
   m.busy=true;
   try{
    await request('accept',token);
    clearPending(token);localStorage.removeItem(inboxPrefix+token);
    if(!inbox&&host.getModal()===m)host.closeModal(true);
    updateInbox();host.toast('Friend added');
    if(WorkoutGroupsStore.connected())await WorkoutGroupsStore.refreshSocial();
   }catch(e){
    if(unavailable(e)){localStorage.removeItem(inboxPrefix+token);clearPending(token);updateInbox();}
    if(inbox)host.toast(e.message);else error(m,e);
   }finally{m.busy=false;}
  }else if(kind==='done'){clearPending(m.token);host.closeModal(true);}
 }catch(e){if(e.name!=='AbortError')error(m,e);}
 return true;
}
function available(){return !window.WorkoutNative&&(WorkoutGroupsStore.canSelectSource()||WorkoutGroupsStore.connected());}
function incoming(){
 const token=localStorage.getItem(pendingKey);
 if(tokenPattern.test(token)&&available()&&!localStorage.getItem('workout.alpha.setup-pending'))preview(token);
}
function init(api){
 host=api;
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){const modal=host.getModal();stopCamera();if(modal?.view==='scan')error(modal,Error('Camera paused. Open the scanner again or paste a link.'));}
 });
 window.addEventListener('pagehide',stopCamera);
 window.addEventListener('storage',event=>{if(event.key?.includes(inboxPrefix))updateInbox();});
 new MutationObserver(()=>{if(camera&&!document.querySelector('[data-friend-camera]'))stopCamera();}).observe(document.querySelector('#modal-root'),{childList:true,subtree:true});
 window.addEventListener('workout-social-ready',incoming);
}
window.WorkoutFriendInvites={init,markup,handle,incoming,requestsSection,hasReceived:()=>available()&&received().length>0,available,open:()=>handle('friend-pass-show'),request};
})();
