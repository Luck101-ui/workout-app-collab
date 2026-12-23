/* Network-only repair entry point: no workout reads, writes or storage resets. */
(()=>{
'use strict';
const status=document.querySelector('#update-status'),open=document.querySelector('#open-workout'),retry=document.querySelector('#retry-update');
const expected=document.querySelector('meta[name="workout-release"]').content;
// Keep recovery in the selected account without reading any personal storage.
const requestedSpace=new URLSearchParams(location.search).get('space');
const space=/^\/space\/[a-z0-9-]+\/\d+\/$/.test(requestedSpace||'')?requestedSpace:'/';
const route=/^#[a-z0-9_-]+$/i.test(location.hash)?location.hash:'#plan';
const destination='/api/open-workout'+(space==='/'?'':'?space='+encodeURIComponent(space))+route;
open.href=destination;
const back=document.querySelector('.back');if(back)back.href=destination;
let running=false;
function awaitCurrentVersion(sw){
 let done=false,resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 function cleanup(){clearTimeout(timeout);sw.removeEventListener('message',message);sw.removeEventListener('controllerchange',query);}
 function finish(error){if(done)return;done=true;cleanup();error?reject(error):resolve();}
 function query(){try{sw.controller?.postMessage({type:'WORKOUT_VERSION_REQUEST'});}catch{}}
 function message(event){if(sw.controller&&event.source===sw.controller&&event.data?.type==='WORKOUT_VERSION'&&event.data.version===expected)finish();}
 const timeout=setTimeout(()=>finish(Error('The update is taking longer than expected. Keep your Mac and Tailscale connected, then try again.')),25000);
 sw.addEventListener('message',message);sw.addEventListener('controllerchange',query);
 return {promise,query,cancel:()=>finish(Error('Could not download the update. Check your connection and try again.'))};
}
async function run(){
 if(running)return;running=true;retry.hidden=true;open.hidden=false;status.textContent='Getting the latest version…';
 let waiter;
 try{
  if(!('serviceWorker' in navigator))throw Error('This browser cannot install the offline app. Open Workout to use the latest version online.');
  if(!/^[A-Za-z0-9._-]+$/.test(expected))throw Error('The update is not ready. Try again shortly.');
  const sw=navigator.serviceWorker;
  waiter=awaitCurrentVersion(sw);
  // Attach a rejection handler immediately, including while registration waits.
  waiter.promise.catch(()=>{});
  const registration=await Promise.race([sw.register('/sw.js',{updateViaCache:'none'}),waiter.promise.then(()=>null)]);
  if(registration){await Promise.race([registration.update(),waiter.promise]);waiter.query();}
  await waiter.promise;
  status.textContent='Workout is up to date. Open it to use the latest features.';open.hidden=false;
 }catch(error){waiter?.cancel();status.textContent=(error.message||'Could not finish offline setup.')+' You can still choose Open Workout to try the latest version online.';retry.hidden=false;}
 finally{running=false;}
}
retry.addEventListener('click',run);
run();
})();
