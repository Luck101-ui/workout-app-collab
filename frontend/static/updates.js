/* Updates are checked against the server release, never a worker's apparent age.
   Navigation is explicit and waits for local saves; personal storage is untouched. */
(()=>{
'use strict';
const REVISION='20261231-social-invites-private-1';
const CHECK_INTERVAL=60000;
let registrationPromise=null,maintaining=null,checking=null,lastCheck=-Infinity,listening=false;
let readyVersion=null,hasVerifiedRelease=false,requestSequence=0,verifiedSequence=0,applying=false;
let beforeReload=async()=>true,onReady=()=>{},onStatus=()=>{};
const documentVersion=()=>document.querySelector?.('meta[name="workout-release"]')?.content;
const isCurrent=version=>version===REVISION&&documentVersion()===version;

function publishRelease(version,sequence){
 // A slow background response must not overwrite a later explicit check.
 if(sequence<verifiedSequence)return;
 verifiedSequence=sequence;
 const next=isCurrent(version)?null:version;
 const notify=!hasVerifiedRelease||readyVersion!==next;
 hasVerifiedRelease=true;readyVersion=next;
 if(notify)onReady(next);
}
async function requestRelease(){
 const sequence=++requestSequence,abort=new AbortController();
 const timeout=setTimeout(()=>abort.abort(),10000);
 try{
  const response=await fetch('/api/app-release',{cache:'no-store',signal:abort.signal,credentials:'same-origin'});
  if(!response.ok)throw Error('Release request failed');
  const release=await response.json();
  if(typeof release.version!=='string'||!/^[A-Za-z0-9._-]+$/.test(release.version))throw Error('Invalid release');
  return {version:release.version,sequence};
 }catch{
  const error=Error('Cannot reach your Mac to check the app update. Keep Tailscale connected and try again. Your saved workouts are still here.');
  error.updateStatus='offline';throw error;
 }finally{clearTimeout(timeout);}
}
function backgroundCheck(force=false){check(force).catch(()=>{});}
function observeInstall(worker){
 if(!worker)return;
 worker.addEventListener('statechange',()=>{if(worker.state==='activated')backgroundCheck();});
}
function register(){
 if(!registrationPromise){
  registrationPromise=navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(registration=>{
   registration.addEventListener('updatefound',()=>observeInstall(registration.installing));
   observeInstall(registration.installing);return registration;
  }).catch(error=>{registrationPromise=null;throw error;});
 }
 return registrationPromise;
}
function maintainOfflineShell(){
 if(!('serviceWorker' in navigator)||maintaining)return;
 // Offline installation is independent of the fresh online launch. A worker
 // from an earlier release must not block the user from opening current code.
 maintaining=register().then(registration=>registration.update()).catch(()=>{}).finally(()=>{maintaining=null;});
}
function init(options={}){
 if(typeof options.beforeReload==='function')beforeReload=options.beforeReload;
 if(typeof options.onReady==='function')onReady=options.onReady;
 if(typeof options.onStatus==='function')onStatus=options.onStatus;
 if(!listening){
  listening=true;
  if('serviceWorker' in navigator){
   navigator.serviceWorker.addEventListener('controllerchange',()=>backgroundCheck());
   navigator.serviceWorker.addEventListener('message',event=>{
    const controller=navigator.serviceWorker.controller;
    if(controller&&event.source===controller&&event.data?.type==='WORKOUT_VERSION')backgroundCheck();
   });
  }
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')backgroundCheck();});
  window.addEventListener('online',()=>backgroundCheck(true));
 }
 // A cached app can start normally without reaching the Mac. Only explicit
 // update actions report network failures to the user.
 return check().catch(()=>false);
}
function check(force=false){
 if(checking)return checking;
 if(!force&&Date.now()-lastCheck<CHECK_INTERVAL)return Promise.resolve(readyVersion!==null);
 lastCheck=Date.now();maintainOfflineShell();
 checking=(async()=>{
  const release=await requestRelease();publishRelease(release.version,release.sequence);
  return readyVersion!==null;
 })().finally(()=>{checking=null;});
 return checking;
}
async function verifyFreshShell(version){
 const abort=new AbortController();let timeout;
 const work=(async()=>{
  const response=await fetch('/api/open-workout?preflight='+encodeURIComponent(version),{cache:'no-store',signal:abort.signal,credentials:'same-origin'});
  if(!response.ok)throw Error('App document unavailable');
  const html=await response.text();
  if(!html.includes('content="'+version+'"'))throw Error('App release changed; retry');
  const assets=[...html.matchAll(/(?:src|href)="(\/releases\/[^" ]+\.(?:js|css|woff2))"/g)].map(match=>match[1]);
  if(!assets.some(path=>path.endsWith('/app.js'))||!assets.every(path=>path.startsWith('/releases/'+version+'/')))throw Error('App files do not match the release');
  // Keep the phone connection usable while the offline worker also installs.
  // Every asset is still validated before leaving the current document.
  const queue=[...new Set(assets)];let next=0;
  await Promise.all(Array.from({length:Math.min(6,queue.length)},async()=>{
   while(next<queue.length){
    if(abort.signal.aborted)throw Error('App download cancelled');
    const path=queue[next++];
    const file=await fetch(path,{cache:'reload',signal:abort.signal,credentials:'same-origin'});
    if(!file.ok||(path.endsWith('.woff2')?(await file.arrayBuffer()).byteLength===0:!(await file.text()).trim()))throw Error('App file unavailable');
   }
  }));
 })();
 try{await Promise.race([work,new Promise((_,reject)=>{timeout=setTimeout(()=>{abort.abort();reject(Error('App download timed out'));},60000);})]);}
 catch{abort.abort();const error=Error('The app update could not finish downloading. You are still in your current workout. Keep Tailscale connected and try again.');error.updateStatus='offline';throw error;}
 finally{clearTimeout(timeout);}
}
async function openFresh(always){
 if(applying)return false;
 applying=true;onStatus('checking','Checking the latest app…');
 try{
  // Always recheck on a user click, even if a banner was raised earlier.
  const release=await requestRelease();publishRelease(release.version,release.sequence);
  if(!always&&isCurrent(release.version)){
   onStatus('current','This app is already up to date.');return false;
  }
  if(await beforeReload()===false){
   onStatus('blocked','Update paused. Finish saving or close the open form, then try again.');return false;
  }
  onStatus('checking','Downloading the latest app…');
  await verifyFreshShell(release.version);
  // Recheck local saves after the download in case the user edited meanwhile.
  if(await beforeReload()===false){onStatus('blocked','Update paused. Finish saving or close the open form, then try again.');return false;}
  onStatus('opening','Opening the latest app…');
  const nonce=Date.now()+'-'+release.sequence;
  location.replace('/api/open-workout?space='+encodeURIComponent(window.WorkoutAccounts?.path||'/')+'&release='+encodeURIComponent(release.version)+'&reload='+nonce+(location.hash||''));
  return true;
 }catch(error){
  onStatus(error.updateStatus||'blocked',error.message||'The update could not finish. Your saved workouts remain on this device.');
  throw error;
 }finally{applying=false;}
}
const apply=()=>openFresh(false);
const refresh=()=>openFresh(true);
window.WorkoutUpdates=Object.freeze({version:REVISION,init,check,apply,refresh});
})();
