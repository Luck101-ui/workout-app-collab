/* Launch transitions, accessibility and recovery on an isolated disposable server. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const temp=fs.mkdtempSync('/tmp/workout-startup-'),out=process.env.QA_OUT||temp,base='http://127.0.0.1:18781';fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port','18781','--db',temp+'/qa.sqlite3'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 const errors=[],writes=[],results=[];
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  async function pageFor({width=390,scheme='dark',theme='graphite',motion='system',reducedMotion='no-preference',serviceWorkers='block'}={}){
   const context=await browser.newContext({viewport:{width,height:844},reducedMotion,serviceWorkers});
   await context.addInitScript(settings=>{
    if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,anatomyBackgroundLoad:false,...settings}));
    window.startupProbe={appearances:0};let wasPresent=false;
    new MutationObserver(()=>{const present=!!document.querySelector('.startup-screen');if(present&&!wasPresent)startupProbe.appearances++;if(!present&&wasPresent)startupProbe.removedAt=performance.now();wasPresent=present;}).observe(document,{childList:true,subtree:true});
   },{scheme,theme,motion});
   const page=await context.newPage();page.setDefaultTimeout(15000);
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().includes('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method()+' '+r.url());});
   return {context,page};
  }
  const ready=async page=>{await page.locator('.bottom-nav').waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('.startup-screen'));};
  async function instrument(page,failure=false){
   await page.route('**/app.js',async route=>{const response=await route.fetch();const prefix=failure?"WorkoutStore.init=async()=>{throw Error('QA device storage unavailable');};\n":"const realInit=WorkoutGroupsUI.init;WorkoutGroupsUI.init=async function(...args){const result=await realInit.apply(this,args);startupProbe.readyAt=performance.now();return result;};\n";await route.fulfill({response,body:prefix+await response.text()});});
  }
  // Slow account readiness cannot lengthen the branded sequence or expose data early.
  for(const options of [{},{width:320,scheme:'light'},{width:960,theme:'midnight'},{width:390,theme:'typewriter'},{motion:'reduce'},{reducedMotion:'reduce'}]){
   const {context,page}=await pageFor(options);await instrument(page);
   let release;const gate=new Promise(resolve=>release=resolve);await page.route('**/api/accounts/context',async route=>{await gate;await route.continue();});
   await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>WorkoutStartup.timing.endedAt!==null);
   const before=await page.evaluate(()=>({timing:WorkoutStartup.timing,initialized:WorkoutStore.getState().initialized,app:document.querySelector('#app').innerText,bg:getComputedStyle(document.body).backgroundColor}));
   assert(before.timing.endedAt-before.timing.startedAt>=1480);assert(before.timing.endedAt-before.timing.startedAt<1800,JSON.stringify(before));assert.equal(before.initialized,false);assert.match(before.app,/Loading your workouts/);assert.equal(await page.locator('.startup-screen').count(),0);assert.equal(await page.locator('#app').getAttribute('inert'),null);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.screenshot({path:out+'/deadline-'+results.length+'.png'});
   release();await ready(page);const probe=await page.evaluate(()=>startupProbe);assert.equal(probe.appearances,1);assert(before.timing.endedAt<probe.readyAt,'cover ends before slow account/data initialization');
   await page.locator('[data-tab=history]').click();await page.locator('[data-tab=start]').click();await page.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));return WorkoutStore.sync();});assert.equal(await page.evaluate(()=>startupProbe.appearances),1);
   results.push({options,...before});await context.close();
  }
  // Even delayed deferred JavaScript or app styles cannot postpone the launch clock.
  for(const kind of ['scripts','styles']){
   const {context,page}=await pageFor();let release;const gate=new Promise(resolve=>release=resolve);let held=0;
   await page.route('**/releases/**',async route=>{const path=new URL(route.request().url()).pathname;if(kind==='scripts'?path.endsWith('.js'):path.endsWith('.css')){held++;await gate;}await route.continue();});
   await page.goto(base,{waitUntil:'commit'});await page.waitForFunction(()=>window.WorkoutStartup?.timing.endedAt!==null&&window.WorkoutStartup?.timing.endedAt!==undefined);
   const t=await page.evaluate(()=>WorkoutStartup.timing);assert(t.endedAt-t.startedAt<1800,JSON.stringify(t));assert(held>3);assert(await page.locator('.launch-app-shell').isVisible());assert.equal(await page.locator('.startup-screen').count(),0);
   if(kind==='scripts')assert.equal(await page.evaluate(()=>!!window.WorkoutAccounts),false);
   release();await ready(page);await context.close();
  }
  // A saved motion preference arriving after the early controller stops motion without changing duration.
  {
   const {context,page}=await pageFor();await page.goto(base,{waitUntil:'commit'});await page.waitForFunction(()=>window.WorkoutStartup?.timing.startedAt!==null&&window.WorkoutStartup?.timing.startedAt!==undefined);
   await page.evaluate(()=>document.documentElement.dataset.reducedMotion='true');await page.waitForFunction(()=>document.querySelector('.startup-screen')?.dataset.state==='revealed');
   assert.equal(await page.locator('.startup-screen').evaluate(e=>e.getAnimations({subtree:true}).length),0);await ready(page);const t=await page.evaluate(()=>WorkoutStartup.timing);assert(t.endedAt-t.startedAt>=1480&&t.endedAt-t.startedAt<1800);await context.close();
  }
  // The account boundary replaces the startup screen with usable sign-in controls.
  {
   const {context,page}=await pageFor();let attempts=0;
   await page.route('**/api/accounts/context',route=>route.fulfill({status:++attempts===1?401:200,contentType:'application/json',body:JSON.stringify(attempts===1?{message:'Enter your private account access code.'}:{enabled:false})}));
   await page.goto(base);await page.locator('#alpha-code').waitFor();await page.waitForFunction(()=>WorkoutStartup.timing.endedAt!==null);assert.equal(await page.locator('.startup-screen').count(),0);
   await page.locator('#alpha-code').fill('qa-disposable-code');await page.getByRole('button',{name:'Open my account'}).click();await ready(page);await context.close();
  }
  // Failed storage initialization leaves recovery visible, never behind a splash.
  {
   const {context,page}=await pageFor();await instrument(page,true);await page.goto(base);
   await page.getByText('QA device storage unavailable',{exact:true}).waitFor();await page.waitForFunction(()=>WorkoutStartup.timing.endedAt!==null);assert(await page.locator('#retry-boot').isVisible());assert(await page.getByRole('link',{name:'Open latest app'}).isVisible());assert.equal(await page.locator('.startup-screen').count(),0);await context.close();
  }
  // A cached installation still opens offline; the logo is inline and needs no request.
  {
   const {context,page}=await pageFor({serviceWorkers:'allow'});await page.goto(base);await ready(page);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
   await context.setOffline(true);await page.reload({waitUntil:'domcontentloaded'});await ready(page);assert.equal(await page.locator('.startup-screen').count(),0);assert.equal(await page.evaluate(()=>WorkoutStore.getState().initialized),true);await context.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  fs.writeFileSync(out+'/startup-results.json',JSON.stringify({passed:true,layouts:results,signIn:true,recovery:true,offline:true,noReplay:true,errors,writes},null,2));
  console.log('PASS: fixed 1500 ms launch across six appearance/motion cases, slow account/scripts/styles, honest loading layout, sign-in, recovery, no replay and offline; no writes/errors.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
