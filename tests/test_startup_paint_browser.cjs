/* First-paint and real-time launch regression; all data is disposable. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
// Styles are intentionally blocked in the first-paint fixture; do not wait for their fonts.
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY='1';
const {chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/axo-paint-'),out=process.env.QA_OUT||tmp,base='http://127.0.0.1:18780';fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port','18780','--db',tmp+'/qa.sqlite3'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(8000);
  // Hold only the launch clock for an exact initial-raster capture. Real-time deadlines are tested below.
  await page.addInitScript(()=>Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'}));
  let release;const gate=new Promise(resolve=>release=resolve),held=[];
  await page.route('**/releases/**',async route=>{if(/\.(css|js)(\?|$)/.test(route.request().url())){held.push(route.request().url());await gate;}await route.continue();});
  await page.goto(base,{waitUntil:'commit'});
  await page.locator('.startup-screen').waitFor({state:'visible',timeout:2500});
  const first=await page.evaluate(()=>{const node=document.querySelector('.startup-screen'),b=node.getBoundingClientRect(),svg=node.querySelector('svg');return {width:b.width,height:b.height,viewport:[innerWidth,innerHeight],color:getComputedStyle(svg).color,bg:getComputedStyle(node).backgroundColor,accountLoaded:!!window.WorkoutAccounts};});
  assert.equal(first.accountLoaded,false);assert.equal(first.width,first.viewport[0]);assert.equal(first.height,first.viewport[1]);assert.notEqual(first.color,first.bg);assert(held.length>10);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const firstPaint=await page.screenshot({path:out+'/first-paint-with-assets-blocked.png'});
  assert(firstPaint.equals(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/startup-images/v1/1170x2532.png')),'native launch image must match the real first painted frame pixel for pixel');
  const matching=await page.evaluate(()=>[...document.querySelectorAll('link[rel=apple-touch-startup-image]')].filter(link=>matchMedia(link.media).matches).map(link=>new URL(link.href).pathname));
  assert.deepEqual(matching,['/startup-images/v1/1170x2532.png']);await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'));});release();
  await page.locator('.bottom-nav').waitFor();await page.waitForFunction(()=>!document.querySelector('.startup-screen'));
  assert.equal(await page.locator('#app').getAttribute('inert'),null);
  await context.close();
  // Media selection must choose one exact raster on both install and app paths.
  const installHtml=await (await fetch(base+'/api/app-icon?icon=muscle&space=%2Fspace%2Fdemo%2F1%2F')).text(),mediaCases=[];
  for(const [width,height,scale] of [[320,568,2],[390,844,3],[440,956,3],[820,1180,2]])for(const landscape of [false,true]){
   const viewport={width:landscape?height:width,height:landscape?width:height};
   const c=await browser.newContext({viewport,screen:{width,height},deviceScaleFactor:scale,isMobile:true,serviceWorkers:'block'}),p=await c.newPage();
   await p.setContent(installHtml);
   const matches=await p.evaluate(()=>[...document.querySelectorAll('link[rel=apple-touch-startup-image]')].filter(link=>matchMedia(link.media).matches).map(link=>link.getAttribute('href')));
   assert.deepEqual(matches,[`/startup-images/v1/${viewport.width*scale}x${viewport.height*scale}.png`]);
   mediaCases.push({width,height,scale,landscape,matches});await c.close();
  }
  const timings=[];
  for(const reducedMotion of ['no-preference','reduce']){
   const c=await browser.newContext({viewport:{width:390,height:844},reducedMotion,serviceWorkers:'block'});
   await c.addInitScript(()=>{window.launchFrames=[];function sample(){const el=document.querySelector('.startup-screen');if(!el){window.launchFinished=performance.now();return;}const name=el.querySelector('.startup-name');if(name)launchFrames.push({time:performance.now(),state:el.dataset.state,phase:el.dataset.phase,brandOpacity:Number(getComputedStyle(el.querySelector('.startup-lockup')).opacity),opacity:Number(getComputedStyle(name).opacity),inert:document.querySelector('#app').inert});requestAnimationFrame(sample);}new MutationObserver(()=>{if(document.querySelector('.startup-screen')&&!window.sampling){window.sampling=true;requestAnimationFrame(sample);}}).observe(document,{childList:true,subtree:true});});
   const p=await c.newPage();await p.goto(base);await p.waitForFunction(()=>!!window.launchFinished);
   const frames=await p.evaluate(()=>({frames:launchFrames,finished:launchFinished}));assert(frames.frames.some(x=>x.opacity>.95),'wordmark must actually reach a painted frame');
   if(reducedMotion==='no-preference'){const begin=frames.frames.find(x=>x.state==='revealing');assert(begin);assert(frames.finished-begin.time>=1400);assert(frames.finished-begin.time<1800);assert(frames.frames.some(x=>x.state==='revealing'&&x.inert));const hold=frames.frames.filter(x=>x.phase==='hold'&&x.opacity>.99&&x.brandOpacity>.99);assert(hold.length>1);assert(hold.at(-1).time-hold[0].time>=50);assert(frames.frames.some(x=>x.phase==='brand-out'&&x.inert));assert(frames.frames.some(x=>x.phase==='app-in'&&!x.inert));assert(!frames.frames.some(x=>!x.inert&&x.brandOpacity>.01),'brand must clear before dashboard is uncovered');}
   else {assert(!frames.frames.some(x=>x.state==='revealing'));const t=await p.evaluate(()=>WorkoutStartup.timing);assert(t.endedAt-t.startedAt>=1480&&t.endedAt-t.startedAt<1800);}
   assert.equal(await p.locator('#app').getAttribute('inert'),null);timings.push({reducedMotion,...frames});await c.close();
  }
  // A missing style cannot leave an endless logo; retry restores the real app.
  {
   const c=await browser.newContext({serviceWorkers:'block'}),p=await c.newPage();let releaseStyle;const gate=new Promise(resolve=>releaseStyle=resolve);let failed=false;
   await p.route('**/style.css',async route=>{if(failed){await route.continue();return;}failed=true;await gate;await route.abort();});
   await p.goto(base,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>!!window.WorkoutStartup);releaseStyle();await p.locator('#startup-retry').waitFor();assert(await p.getByRole('link',{name:'Open latest app'}).isVisible());
   await p.locator('#startup-retry').click();await p.waitForFunction(()=>!document.querySelector('.startup-screen'));assert(await p.locator('.bottom-nav').isVisible());await c.close();
  }
  // The standalone controller asset is no longer needed to start the launch clock.
  {
   const c=await browser.newContext({serviceWorkers:'block'}),p=await c.newPage();await p.route('**/startup.js',route=>route.abort());await p.goto(base);await p.waitForFunction(()=>WorkoutStartup.timing.endedAt!==null);assert(await p.locator('.bottom-nav').isVisible());assert.equal(await p.locator('.startup-screen').count(),0);await c.close();
  }
  fs.writeFileSync(out+'/paint-results.json',JSON.stringify({passed:true,first,mediaCases,nativeFirstFrameMatches:true,timings,styleFailureAndRetry:true,inlineControllerIndependent:true},null,2));
  console.log('PASS: branded first paint with all app assets blocked; settled wordmark and separate handoff, real-time fast launch, Reduce Motion, failed style/retry and inline controller without a script request.');
 }finally{await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
