/* Renderer routing and cooperative, optional preparation. No hidden render loop. */
(()=>{
const BASE='/anatomy/releases/20261219-shared-periods-viewer-1/';const viewers=new Map();let lastInfo=null,resourcesPromise,resources,started=false,timer=0,idle=0,warm=null,failed=false,lastInput=performance.now(),phase='off';
const PREVIEW=new URL('anatomy-preview.webp',document.currentScript.src).href;
function loadingBar({dashboard=false,initialMode=null,exerciseId=null}={}){
 if(!dashboard)return '';
 const mode=exerciseId?'exercise':initialMode||window.WorkoutAnatomySettings.normalize(preferences()).anatomyViewOrder[0];
 const select=(name,text)=>`<label><span class="sr-only">${name}</span><select aria-label="${name}" disabled><option>${text}</option></select></label>`;
 const steps=(name,cls)=>`<div class="${cls}" role="group" aria-label="Step through ${name}s"><button type="button" aria-label="Previous ${name}" disabled>‹</button><button type="button" aria-label="Next ${name}" disabled>›</button></div>`;
 if(mode==='recent')return `<section class="anatomy-dashboard-bar anatomy-recent-bar anatomy-loading-bar" aria-label="Recent muscle work">${select('Recent work muscle group','Muscle group')}<output class="anatomy-work-age"><small>Last logged work</small><span>Loading…</span></output>${steps('muscle group','anatomy-recent-steps')}</section>`;
 if(mode==='volume')return `<section class="anatomy-dashboard-bar anatomy-volume-bar anatomy-loading-bar" aria-label="Estimated sets controls"><div class="anatomy-range-rail"><button type="button" aria-label="Working set time range" disabled>7 days</button></div><div class="anatomy-metric-controls">${select('Set type','Total')}</div></section>`;
 if(mode==='exercise')return '<section class="anatomy-loading-bar anatomy-loading-exercise" aria-label="Exercise mapping controls"><button type="button" disabled><span>Choose an exercise</span><span>Options ›</span></button></section>';
 return `<section class="anatomy-loading-bar anatomy-loading-explore" aria-label="Explore muscles controls">${select('Region','Visible muscles')}${select('Muscle','Loading…')}${steps('muscle','anatomy-loading-steps')}</section>`;
}
function placeholder(api){return `<div class="anatomy-preview anatomy-stage" data-anatomy-preview><img src="${PREVIEW}" width="600" height="800" alt="" decoding="async"><p role="status" data-anatomy-loading>Preparing model…</p></div>`+loadingBar(api);}
let config={};const preferences=()=>config;
const getResources=()=>resourcesPromise??=import(BASE+'resources.js').then(m=>(resources=m)).catch(e=>{resourcesPromise=null;throw e;});
function setPhase(value){if(phase===value)return;phase=value;document.dispatchEvent(new Event('workout-anatomy-loading'));}
function loadingStatus(){return {off:'Loads when you open the viewer.',waiting:'Waiting for the app to be idle.',loading:'Preparing the live model in the background…',ready:'Live model prepared for this visit.',paused:'Paused to keep the app responsive.',limited:'Waiting for a faster connection or Data Saver to be off.',unavailable:'Background preparation is unavailable. Open the viewer to load it.',error:'Could not prepare in the background. Open the viewer to retry.'}[phase]||'';}
function cancelSchedule(){clearTimeout(timer);timer=0;if(idle){window.cancelIdleCallback?.(idle);idle=0;}}
function stopWarm(){cancelSchedule();if(warm){warm.abort();warm=null;}resources?.cancelBackground();}
function enabled(){const p=preferences();return p.anatomy&&p.anatomyBackgroundLoad&&p.anatomyRenderMode==='live';}
function constrained(){const c=navigator.connection;return c?.saveData||['slow-2g','2g'].includes(c?.effectiveType);}
// Prepare the selected opening screen alongside local data initialization. No
// startup await, service-worker gate, main-thread decode or hidden WebGL canvas.
async function preload(){
 if(document.hidden||constrained()||typeof Worker==='undefined'||warm||resources?.state()==='ready')return;
 const job=new AbortController();warm=job;setPhase('loading');
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopWarm();},{signal:job.signal});
 try{const r=await getResources();if(job.signal.aborted)return;await r.prepare({background:true});if(!job.signal.aborted)setPhase('ready');}
 catch(error){if(!job.signal.aborted&&error.name!=='AbortError')setPhase('error');}
 finally{job.abort();if(warm===job)warm=null;}
}
function schedule(){
 cancelSchedule();if(!started)return;
 // Opening a visible viewer promotes preparation in the next microtask.
 if(viewers.size)return;
 if(!enabled()){stopWarm();failed=false;if(!preferences().anatomy&&!viewers.size)resources?.release();setPhase('off');return;}
 if(resources?.state()==='ready'){setPhase('ready');return;}
 if(document.hidden){stopWarm();setPhase('paused');return;}
 if(constrained()){stopWarm();setPhase('limited');return;}
 if(typeof Worker==='undefined'){setPhase('unavailable');return;}
 if(failed||warm)return;
 setPhase('waiting');timer=setTimeout(()=>{
  timer=0;if(document.readyState!=='complete'||(navigator.serviceWorker&&!navigator.serviceWorker.controller)){schedule();return;}
  const run=()=>{idle=0;if(performance.now()-lastInput<1500){schedule();return;}startWarm();};
  if(window.requestIdleCallback)idle=requestIdleCallback(deadline=>{if(deadline.timeRemaining()<8){schedule();return;}run();});else run();
 },Math.max(1500-(performance.now()-lastInput),250));
}
async function startWarm(){
 if(!enabled()||document.hidden||constrained()||viewers.size)return schedule();
 const job=new AbortController();warm=job;setPhase('loading');
 try{
  const r=await getResources();if(job.signal.aborted)return;
  // Fetch UI modules without evaluating Three.js on the app's main thread.
  const response=await fetch(BASE+'manifest.json',{signal:job.signal,priority:'low'});if(!response.ok)throw Error('Optional manifest unavailable');const manifest=await response.json();
  for(const file of Object.keys(manifest.files).filter(n=>/\.(js|css)$/.test(n))){if(job.signal.aborted)return;const asset=await fetch(BASE+file,{signal:job.signal,priority:'low'});if(!asset.ok)throw Error('Optional asset unavailable');await asset.arrayBuffer();}
  if(job.signal.aborted)return;await r.prepare({background:true});if(!job.signal.aborted)setPhase('ready');
 }catch(error){if(!job.signal.aborted&&error.name!=='AbortError'){failed=true;setPhase('error');}}
 finally{if(warm===job)warm=null;}
}
function activity(event){if(!enabled())return;lastInput=performance.now();if(event.target?.closest?.('[data-view="anatomy"],[data-action="anatomy-open"],[data-feature="anatomy"]'))return;if(warm){stopWarm();setPhase('paused');}schedule();}
function close(element){if(!element){for(const root of [...viewers.keys()])close(root);return;}if(!viewers.has(element))return;lastInfo=element.anatomyInfo||lastInfo;viewers.delete(element);element.anatomyDispose?.();schedule();}
const providers={live:{async open(element,api,token){
 const r=await getResources();if(viewers.get(element)!==token||!element.isConnected)return;
 // Promote an in-flight background worker before cancelling its idle fetch loop.
 const prepared=r.prepare({onProgress:message=>{if(viewers.get(element)===token&&element.isConnected){const status=element.querySelector('[data-anatomy-loading]');if(status)status.textContent=message;}}});prepared.catch(()=>{});stopWarm();
 if(!document.querySelector('link[data-anatomy-style]')){const css=document.createElement('link');css.rel='stylesheet';css.href=BASE+'viewer.css';css.dataset.anatomyStyle='true';document.head.append(css);}
 const viewer=await import(BASE+'viewer.js');if(viewers.get(element)!==token||!element.isConnected)return;await viewer.mount(element,{...api,prepared});if(r.state()==='ready'&&enabled())setPhase('ready');
}}};
async function open(element,api){close(element);element.dataset.state='loading';element.setAttribute('aria-busy','true');element.innerHTML=placeholder(api);const token={};viewers.set(element,token);cancelSchedule();try{const mode=window.WorkoutAnatomySettings.normalize(preferences()).anatomyRenderMode;await providers[mode].open(element,api,token);}catch{if(viewers.get(element)===token&&element.isConnected){element.dataset.state='error';element.setAttribute('aria-busy','false');const status=element.querySelector('[data-anatomy-loading]');if(status){status.setAttribute('role','alert');status.textContent='Connect to your Mac and reopen the anatomy view to finish downloading it.';}}}}
function boot(){if(started)return;started=true;config=window.WorkoutPreferences?.get()||{};for(const type of ['pointerdown','keydown','input','scroll'])document.addEventListener(type,activity,{passive:true,capture:true});document.addEventListener('visibilitychange',schedule);document.addEventListener('workout-preferences-changed',()=>{config=window.WorkoutPreferences?.get()||{};failed=false;schedule();});window.addEventListener('online',()=>{failed=false;schedule();});window.addEventListener('load',schedule);navigator.connection?.addEventListener('change',schedule);navigator.serviceWorker?.addEventListener('controllerchange',schedule);schedule();}
window.WorkoutAnatomy={open,close,boot,preload,placeholder,loadingStatus,loadingState:()=>phase,referenceMarkup:()=>window.WorkoutAnatomySettings.referenceMarkup([...viewers.keys()].reverse().find(r=>r.anatomyInfo)?.anatomyInfo||lastInfo,BASE)};
})();
