/* First-launch preparation, non-blocking preview, reuse, cancellation and offline. */
const {spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const temp=fs.mkdtempSync('/tmp/model-startup-'),output=process.env.WORKOUT_QA_OUTPUT||temp;fs.mkdirSync(output,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18735','--db',temp+'/qa.db']);let browser;
 server.stderr.on('data',data=>process.stderr.write(data));
 try{
  await new Promise((yes,no)=>{server.stdout.once('data',yes);server.once('exit',code=>no(Error('Server '+code)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  async function setup({model=true,tab='start',delay=0,saveData=false,noWorker=false,blocked=false,scheme='light',motion='reduce'}={}){
   const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:motion,serviceWorkers:blocked?'block':'allow'});
   await context.addInitScript(({model,tab,delay,saveData,noWorker,scheme,modelModule})=>{
    if(!localStorage.getItem('qa-startup')){
     localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',startTab:tab,anatomy:true,anatomyBackgroundLoad:false,scheme,dashboard:{version:1,starterPresetsVersion:1,modules:model?['start-workout',modelModule]:['start-workout'],days:7}}));
     localStorage.setItem('qa-startup','1');
    }
    window.qa={workers:0,webgl:0,storeStart:0,storeEnd:0,workerStart:0};
    let store;Object.defineProperty(window,'WorkoutStore',{configurable:true,get:()=>store,set(value){store=value;const init=value.init;value.init=async function(...args){qa.storeStart=performance.now();await new Promise(r=>setTimeout(r,400));const result=await init.apply(this,args);qa.storeEnd=performance.now();return result;};}});
    const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){if(kind.startsWith('webgl'))qa.webgl++;return get.call(this,kind,...args);};
    if(noWorker)window.Worker=undefined;
    else{const W=Worker;window.Worker=class extends W{constructor(...args){super(...args);qa.workers++;qa.workerStart=performance.now();}postMessage(...args){this.qaTimer=setTimeout(()=>super.postMessage(...args),delay);}terminate(){clearTimeout(this.qaTimer);super.terminate();}};}
    if(saveData)Object.defineProperty(navigator,'connection',{value:{saveData:true,effectiveType:'4g',addEventListener(){}}});
   },{model,tab,delay,saveData,noWorker,scheme,modelModule:process.env.QA_MODEL||'muscle-estimated-sets'});
   // Inject only simulated safe-area/header styles: request routing disables the
   // HTTP cache and would invalidate this first-visit offline-cache test.
   if(process.env.QA_SAFEAREAS==='1')await context.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{const style=document.createElement('style');style.textContent=':root{--safe-top:47px;--safe-bottom:34px}@media(orientation:portrait){.screen>.page-top{min-height:76px;padding-top:16px}}';document.head.append(style);},{once:true}));
   const page=await context.newPage(),errors=[],writes=[];page.setDefaultTimeout(20000);
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
   await page.goto('http://127.0.0.1:18735');
   await page.waitForFunction(()=>WorkoutStore.getState().initialized&&document.querySelector('.bottom-nav')&&WorkoutStartup.timing.endedAt!==null);
   return {context,page,errors,writes};
  }
  const root='.dashboard-anatomy-root';
  const ready=page=>page.waitForFunction(()=>WorkoutStartup.timing.endedAt!==null&&document.querySelector('.dashboard-anatomy-root')?.dataset.state==='ready');
  const records=page=>page.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().exercises,WorkoutStore.getState().templates]));
  let {context,page,errors,writes}=await setup({delay:3000,motion:'no-preference'});
  const before=await records(page),preview=page.locator('[data-anatomy-preview]');
  await preview.locator('img').evaluate(image=>image.decode());
  assert(await preview.isVisible());assert.equal(await page.locator(root).getAttribute('aria-busy'),'true');
  const timing=await page.evaluate(()=>qa);assert(timing.workerStart>0&&timing.workerStart<timing.storeEnd,'model preparation begins before local store initialization finishes');assert.equal(timing.webgl,0,'no renderer while preparation is pending');
  const placeholderBox=await preview.boundingBox();
  await page.screenshot({path:output+'/loading-light.png'});
  await page.locator('[data-tab=history]').click();assert.equal(await page.locator(root).count(),0);
  assert(await page.locator('[data-tab=history]').getAttribute('aria-current')==='page','navigation works while preparing');
  await page.locator('[data-tab=start]').click();await ready(page);
  assert.equal(await page.evaluate(()=>qa.workers),1,'navigation promotes/reuses the in-flight worker');
  await page.waitForFunction(()=>!document.querySelector('[data-anatomy-preview]'));
  const canvasBox=await page.locator(root+' canvas').boundingBox();assert(Math.abs(canvasBox.height-placeholderBox.height)<1,'model frame height is stable');
  assert.equal(await page.locator(root).getAttribute('aria-busy'),'false');
  await page.screenshot({path:output+'/ready-light.png'});
  assert.equal(await records(page),before);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  await page.waitForFunction(()=>navigator.serviceWorker.controller);
  await context.setOffline(true);await page.reload();await ready(page);assert.equal(await records(page),before);assert.deepEqual(errors,[]);
  await page.screenshot({path:output+'/offline.png'});await context.close();
  // A hidden tab keeps its preview until a real frame can be drawn on return.
  ({context,page,errors}=await setup({delay:2000}));
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
  await page.waitForTimeout(2600);assert.equal(await page.locator(root).getAttribute('data-state'),'loading');assert(await page.locator('[data-anatomy-preview]').count());
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));});
  await ready(page);assert.equal(await page.locator('[data-anatomy-preview]').count(),0);assert.deepEqual(errors,[]);await context.close();
  // A different starting tab or a dashboard without a model stays lazy.
  for(const options of [{model:false},{tab:'history'}]){
   ({context,page,errors}=await setup(options));await page.waitForTimeout(1800);
   assert.equal(await page.evaluate(()=>qa.workers),0);assert.equal(await page.evaluate(()=>qa.webgl),0);assert.deepEqual(errors,[]);await context.close();
  }
  // Data Saver skips speculative work; a visible requested model still works.
  ({context,page,errors}=await setup({saveData:true,delay:2000,scheme:'dark'}));
  const saver=await page.evaluate(()=>qa);assert(saver.workerStart>=saver.storeEnd,'Data Saver defers preparation until the visible viewer requests it');
  await page.locator('[data-anatomy-preview] img').evaluate(image=>image.decode());await page.screenshot({path:output+'/loading-dark.png'});await ready(page);
  assert.equal(await page.locator('[data-anatomy-preview]').count(),0,'reduced motion removes the preview without a fade');await page.screenshot({path:output+'/ready-dark.png'});assert.deepEqual(errors,[]);await context.close();
  // No worker support still loads on demand and never blocks application boot.
  ({context,page,errors}=await setup({noWorker:true}));await ready(page);assert.equal(await page.evaluate(()=>qa.workers),0);assert.deepEqual(errors,[]);await context.close();
  // Errors clear busy state and leave navigation available; a reload can retry.
  ({context,page,errors}=await setup({model:false,blocked:true}));
  await page.evaluate(()=>{const p=WorkoutPreferences.get();p.dashboard.modules.push('muscle-estimated-sets');p.dashboard.presets.find(v=>v.id===p.dashboard.activePresetId).modules=p.dashboard.modules;localStorage.setItem('workout.settings',JSON.stringify(p));});
  await context.route('**/anatomy/**',route=>route.abort());await page.reload();
  await page.waitForFunction(()=>WorkoutStartup.timing.endedAt!==null&&document.querySelector('.dashboard-anatomy-root')?.dataset.state==='error');assert.equal(await page.locator(root).getAttribute('aria-busy'),'false');
  assert(await page.locator(root+' [role=alert]').isVisible());assert(await page.locator(root+' .anatomy-loading-bar').isVisible(),'failed loading retains the bottom bar');assert(await page.locator(root+' .anatomy-loading-bar button, '+root+' .anatomy-loading-bar select').evaluateAll(es=>es.every(e=>e.disabled)));await page.locator('[data-tab=history]').click();
  await context.unroute('**/anatomy/**');await page.reload();await ready(page);assert.deepEqual(errors,[]);await context.close();
  console.log('PASS startup overlap, neutral preview, live first-frame reveal, usable navigation, one worker, lazy unrelated screens, Data Saver, reduced motion, offline, worker fallback and failure/retry; unchanged records and no API writes.');
  console.log(JSON.stringify({startup:timing,placeholderBox,canvasBox}));
 }finally{await browser?.close();server.kill();fs.rmSync(temp,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
