/* First-paint launch clock, independent of account, data and feature readiness. */
(()=>{
'use strict';
const screen=document.getElementById('app-launch'),root=document.documentElement,app=document.getElementById('app');
const DURATION=1500,REVEAL=1000,BRAND_OUT=1100,APP_IN=1280;
let closed=false,started=false,appReady=false,resolveFinished,motionObserver;
const finished=new Promise(resolve=>resolveFinished=resolve),timers=[];
const timing={duration:DURATION,startedAt:null,endedAt:null,appReadyAt:null};
const motionQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
const reduced=()=>root.dataset.reducedMotion==='true'||window.WorkoutMotion?.reduced?.()||motionQuery.matches;
let syncMotion=()=>{};
function unlock(){
 root.classList.remove('app-launching');
 for(const id of ['app','modal-root']){const node=document.getElementById(id);if(node){node.inert=false;node.removeAttribute('aria-hidden');}}
}
function finish(){
 if(closed)return;closed=true;motionObserver?.disconnect();motionQuery.removeEventListener?.('change',syncMotion);for(const timer of timers)clearTimeout(timer);screen?.remove();unlock();timing.endedAt=performance.now();resolveFinished();
}
function ready(){appReady=true;timing.appReadyAt??=performance.now();clearTimeout(watchdog);return finished;}
// Sign-in and recovery replace the app content, while retaining the same launch clock.
function dismiss(){return ready();}
function fail(){
 if(appReady)return;
 if(app){
  app.innerHTML='<main class="launch-app-shell launch-recovery"><h1>Axo</h1><p>Couldn’t finish opening the app.</p><button type="button" id="startup-retry">Try again</button><a href="/api/open-workout">Open latest app</a><p>Your saved data has not been removed.</p></main>';
  document.getElementById('startup-retry').onclick=()=>location.reload();
 }
 ready();
}
const watchdog=setTimeout(fail,15000);
// This contains no account data and is replaced by the real app after initialization.
// Never reveal an empty body merely because a dependency missed the launch deadline.
if(app&&!app.hasChildNodes())app.innerHTML='<main class="launch-app-shell" aria-busy="true"><header><h1>Workout</h1></header><p role="status">Loading your workouts…</p><div class="launch-placeholder" aria-hidden="true"><span></span><span></span></div><div class="launch-placeholder launch-placeholder-chart" aria-hidden="true"><span></span><span></span><span></span></div></main>';
const links=[...document.querySelectorAll('link[data-app-style]')];
const stylesReady=new Promise((resolve,reject)=>{
 const timeout=setTimeout(()=>reject(Error('App styles could not load.')),10000);
 Promise.all(links.map(link=>new Promise((yes,no)=>{
  if(link.sheet){yes();return;}
  link.addEventListener('load',yes,{once:true});link.addEventListener('error',()=>no(Error('App styles could not load.')),{once:true});
 }))).then(()=>{clearTimeout(timeout);for(const link of links)link.media='all';resolve();},error=>{clearTimeout(timeout);reject(error);});
});
stylesReady.catch(fail);
function revealName(){
 const name=screen.querySelector('.startup-name');
 if(!name?.animate)return {animations:[],finish:()=>{}};
 // The critical HTML keeps the immutable native first frame. During motion,
 // replace its painted clip-path with a separate transform-only cover: text
 // must keep unveiling while initialization is busy on the main thread.
 Object.assign(name.style,{animation:'none',clipPath:'none',position:'relative',overflow:'hidden',willChange:'opacity,transform'});
 const cover=document.createElement('span');cover.className='startup-reveal-cover';cover.setAttribute('aria-hidden','true');
 Object.assign(cover.style,{position:'absolute',inset:'0',background:'#202020',pointerEvents:'none',transform:'translate3d(0,0,0)',willChange:'transform'});
 name.append(cover);
 const word=name.animate([
  {opacity:0,transform:'translate3d(-.12em,0,0)',offset:0},
  {opacity:0,transform:'translate3d(-.12em,0,0)',offset:.36,easing:'cubic-bezier(.4,0,.2,1)'},
  {opacity:1,transform:'translate3d(0,0,0)',offset:1}
 ],{duration:1000,easing:'linear',fill:'both'});
 const sweep=cover.animate([
  {transform:'translate3d(0,0,0)',offset:0},
  {transform:'translate3d(0,0,0)',offset:.36},
  {transform:'translate3d(101%,0,0)',offset:1}
 ],{duration:1000,easing:'linear',fill:'both'});
 return {animations:[word,sweep],finish:()=>{
  name.style.opacity='1';name.style.transform='none';name.style.willChange='';
  cover.remove();word.cancel();sweep.cancel();
 }};
}
function at(offset,callback){timers.push(setTimeout(callback,Math.max(0,timing.startedAt+offset-performance.now())));}
function start(){
 if(started||closed)return;
 if(document.visibilityState==='hidden'){document.addEventListener('visibilitychange',start,{once:true});return;}
 started=true;
 // The parser runs this controller before deferred app scripts; two frames paint
 // the native-matching mark before its independent, absolute-time sequence starts.
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(closed)return;timing.startedAt=performance.now();
  let motion=!reduced();const nameReveal=motion?revealName():null;
  screen.dataset.state=motion?'revealing':'revealed';
  const brand=screen.querySelector('.startup-lockup');let brandAnimation;
  if(motion&&brand?.animate){
   brandAnimation=brand.animate([{opacity:1,offset:0},{opacity:1,offset:BRAND_OUT/DURATION},{opacity:0,offset:APP_IN/DURATION},{opacity:0,offset:1}],{duration:DURATION,easing:'linear',fill:'forwards'});
   screen.animate([{opacity:1,offset:0},{opacity:1,offset:APP_IN/DURATION},{opacity:0,offset:1}],{duration:DURATION,easing:'linear',fill:'forwards'});
  }
  syncMotion=()=>{
   if(closed||!motion||!reduced())return;motion=false;nameReveal?.finish();
   for(const animation of screen.getAnimations({subtree:true}))animation.cancel();
   screen.dataset.state='revealed';screen.style.opacity='1';if(brand)brand.style.opacity='1';
  };
  motionObserver=new MutationObserver(syncMotion);motionObserver.observe(root,{attributes:true,attributeFilter:['data-reduced-motion']});motionQuery.addEventListener?.('change',syncMotion);
  at(REVEAL,()=>{nameReveal?.finish();screen.dataset.state='revealed';screen.dataset.phase='hold';});
  at(BRAND_OUT,()=>{screen.dataset.phase='brand-out';});
  at(APP_IN,()=>{if(!motion)return;brandAnimation?.cancel();if(brand)brand.style.opacity='0';screen.dataset.phase='app-in';unlock();screen.setAttribute('aria-hidden','true');screen.style.pointerEvents='none';});
  at(DURATION,finish);
 }));
}
window.WorkoutStartup={stylesReady,ready,dismiss,timing};
start();
})();
