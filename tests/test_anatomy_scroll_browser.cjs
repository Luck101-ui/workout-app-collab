/* Disposable model regression: a canvas resize must paint before the next frame. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.WORKOUT_SCROLL_EVIDENCE||fs.mkdtempSync('/tmp/viewer-scroll-evidence-'),dir=fs.mkdtempSync('/tmp/viewer-scroll-'),base='http://127.0.0.1:18876';
 const server=spawn('python3',['-B','server.py','--port','18876','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'}),p=await c.newPage(),errors=[];p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,anatomy:true,anatomyBackgroundLoad:false,scheme:'dark',theme:'graphite',motion:'reduce',dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout','muscle-visualiser','activity-calendar']}}));
   window.canvasPaints=new WeakMap();
   for(const proto of [WebGLRenderingContext.prototype,WebGL2RenderingContext.prototype])for(const name of ['drawElements','drawArrays']){const original=proto[name];proto[name]=function(...args){canvasPaints.set(this.canvas,(canvasPaints.get(this.canvas)||0)+1);return original.apply(this,args);};}
  });
  const ready=()=>p.waitForFunction(()=>document.querySelector('#anatomy-dashboard-root')?.dataset.state==='ready');
  const settle=()=>p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
  await p.goto(base);await ready();await settle();
  await p.evaluate(()=>{
   window.savedCanvas=document.querySelector('#anatomy-dashboard-root canvas');window.stage=savedCanvas.parentElement;window.resizePaints=[];window.lastPaints=canvasPaints.get(savedCanvas);
   window.resizeMonitor=new MutationObserver(records=>{if(records.some(r=>r.attributeName==='width'||r.attributeName==='height')){const paints=canvasPaints.get(savedCanvas);resizePaints.push({painted:paints>lastPaints,width:savedCanvas.width,height:savedCanvas.height});lastPaints=paints;}});resizeMonitor.observe(savedCanvas,{attributes:true,attributeFilter:['width','height']});
  });
  const same=async()=>assert(await p.evaluate(()=>savedCanvas===document.querySelector('#anatomy-dashboard-root canvas')),'Scroll/resize retains the model canvas');
  const before=await p.locator('#anatomy-dashboard-root .anatomy-stage').boundingBox();
  // Page scrolling itself must not allocate a new drawing buffer or remount the model.
  for(const y of [80,160,0,320,100,0]){await p.evaluate(y=>scrollTo(0,y),y);await settle();await same();}
  assert.equal(await p.evaluate(()=>resizePaints.length),0);
  assert.equal((await p.locator('#anatomy-dashboard-root .anatomy-stage').boundingBox()).height,before.height);
  // Safari's toolbar cannot be emulated here. Force genuine canvas-size changes
  // and inspect each mutation turn, before a deferred requestAnimationFrame draw.
  for(const h of [390,420,370,460,400]){await p.evaluate(h=>stage.style.height=h+'px',h);await settle();await same();}
  const paints=await p.evaluate(()=>resizePaints);assert.equal(paints.length,5);assert(paints.every(x=>x.painted),JSON.stringify(paints));
  // A fractional CSS resize with the same integer drawing size is a no-op.
  await p.evaluate(()=>stage.style.height='400.125px');await settle();assert.equal(await p.evaluate(()=>resizePaints.length),5);
  await p.evaluate(()=>{resizeMonitor.disconnect();stage.style.removeProperty('height');});
  for(const size of [{width:844,height:390},{width:320,height:640},{width:390,height:844}]){await p.setViewportSize(size);await settle();await same();assert(await p.locator('#anatomy-dashboard-root [data-camera-zoom=in]').isVisible());}
  await p.locator('#anatomy-dashboard-root [data-camera-zoom=in]').click();await settle();await same();
  await p.locator('#anatomy-dashboard-root').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/viewer-scroll.png'});
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await c.setOffline(true);await p.reload();await ready();await settle();assert(await p.evaluate(()=>canvasPaints.get(document.querySelector('#anatomy-dashboard-root canvas'))>0));
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,checks:'scroll retains canvas and dimensions; five real resizes paint in the mutation turn; fractional no-op; rotation/narrow viewports; controls; cached viewer offline; no page errors',resizePaints:paints,physicalSafariToolbarVerified:false}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
