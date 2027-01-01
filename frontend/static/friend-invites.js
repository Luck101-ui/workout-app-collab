/* Shareable friendship passes carry a single-use token, never a sign-in code. */
(()=>{
'use strict';
const pendingKey='workout.friend.pending';
const tokenPattern=/^[A-Za-z0-9_-]{32}$/;
let host, pass, camera, frame, requestId=0;
const esc=text=>host.esc(text);
const inviteControl=(action,label,variant='secondary')=>WorkoutUI.button({action,html:label,variant,modifiers:['full']});
const personalName=()=>WorkoutProfile.read().name||WorkoutAccounts.context.account.name;
async function request(action,token){
 const response=await fetch('/api/friends',{method:'POST',cache:'no-store',
  headers:{'Content-Type':'application/json','X-Workout-Client':'workout-web'},
  body:JSON.stringify({action,token,name:personalName()}),signal:AbortSignal.timeout(15000)});
 const data=await response.json();
 if(!response.ok)throw Error(data.message||'Could not connect. Try again.');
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
  if(pass){
   body='<div data-friend-card><strong>'+esc(personalName())+'</strong>'+qr(link(pass.token))+'<small>One person · Expires '+esc(new Date(pass.expires).toLocaleDateString(undefined,{month:'short',day:'numeric'}))+'</small></div>';
   footer=inviteControl('friend-pass-share','Share link','primary')+inviteControl('friend-pass-copy','Copy link');
  }else if(m.error)footer=inviteControl('friend-pass-show','Try again','primary');
  else body=note('Creating invitation…');
  body+='<details data-invite-options><summary>More invite options</summary>'+inviteControl('friend-pass-scan','Scan a friend’s QR code','text')+inviteControl('friend-pass-paste','Paste an invite link','text')+(pass?inviteControl('friend-pass-new','Create another invite','text'):'')+'</details>';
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
  if(!m.connected)footer+=inviteControl('friend-pass-done','Dismiss','text');
 }
 if(m.error)body+='<p role="alert" class="sheet-note">'+esc(m.error)+'</p>';
 return host.sheet(title,'<div data-friend-pass>'+body+'</div>',footer?'<div data-friend-actions>'+footer+'</div>':'');
}
function error(m,e){if(host.getModal()===m){m.error=e.message||'Try again when connected.';host.renderModal();}}
async function preview(token){
 if(!tokenPattern.test(token))throw Error('Choose a Workout friend invitation.');
 open('accept',{token});
 const m=host.getModal();
 try{const d=await request('preview',token);if(host.getModal()===m){Object.assign(m,d);if(localStorage.getItem(pendingKey)===token)localStorage.removeItem(pendingKey);host.renderModal();}}
 catch(e){error(m,e);}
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
 }catch{stopCamera();error(m,Error('Camera unavailable. Allow camera access or paste the invite link.'));}
}
async function handle(action){
 if(!action.startsWith('friend-pass-'))return false;
 const kind=action.slice(12),m=host.getModal();
 try{
  if(kind==='show'){
   pass=null;
   open('show');const current=host.getModal();
   try{const next=await request('create');if(host.getModal()===current){pass=next;host.renderModal();}}catch(e){error(current,e);}
  }else if(kind==='scan')await scan();
  else if(kind==='paste')open('paste');
  else if(kind==='read')await preview(parse(document.querySelector('[data-friend-url]').value.trim())||'');
  else if(kind==='copy'||kind==='share'){
   if(kind==='share'&&navigator.share)await navigator.share({title:'Workout friend invitation',url:link(pass.token)});
   else{await navigator.clipboard.writeText(link(pass.token));host.toast('Invite link copied');}
  }else if(kind==='accept'){
   if(m.busy)return true;
   m.busy=true;
   try{await request('accept',m.token);localStorage.removeItem(pendingKey);host.closeModal(true);host.toast('Friend added');if(WorkoutGroupsStore.connected())await WorkoutGroupsStore.refreshSocial();}finally{m.busy=false;}
  }else if(kind==='done'){localStorage.removeItem(pendingKey);host.closeModal(true);}
  else if(kind==='new'){pass=null;return handle('friend-pass-show');}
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
 new MutationObserver(()=>{if(camera&&!document.querySelector('[data-friend-camera]'))stopCamera();}).observe(document.querySelector('#modal-root'),{childList:true,subtree:true});
 window.addEventListener('workout-social-ready',incoming);
}
window.WorkoutFriendInvites={init,markup,handle,incoming,available,open:()=>handle('friend-pass-show'),request};
})();
