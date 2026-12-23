const {spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const source=process.env.ANATOMY_APP_ROOT||require('node:path').resolve(__dirname,'..'),label=process.env.ANATOMY_LABEL||'candidate',dir=fs.mkdtempSync('/tmp/anatomy-speed-');
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/benchmark_anatomy_server.py',source,'18843',dir+'/qa.db',process.env.ANATOMY_MBPS||'10']);let browser;
 try{
  server.stderr.on('data',()=>{});await new Promise((yes,no)=>{server.stdout.once('data',yes);server.once('exit',code=>no(Error('server '+code)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),page=await context.newPage(),errors=[],requests=[];page.setDefaultTimeout(60000);
  page.on('pageerror',error=>errors.push(error.message));
  await context.addInitScript(()=>{window.qa={tasks:[],workers:[]};new PerformanceObserver(l=>qa.tasks.push(...l.getEntries().map(e=>({start:e.startTime,duration:e.duration})))).observe({type:'longtask',buffered:true});const W=Worker;window.Worker=class extends W{constructor(...a){super(...a);const t=performance.now();this.addEventListener('message',e=>{if(e.data.data)qa.workers.push({ms:performance.now()-t});});}};});
  await page.goto('http://127.0.0.1:18843');await page.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))requests.push(r.url());});
  const snapshot=()=>page.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().exercises]));const before=await snapshot(),results=[];
  for(const run of ['cold','reopen','reload','offline']){
   if(run==='offline'&&label==='baseline')continue;
   if(run==='reopen')await page.locator('[data-tab="history"]').click();
   if(run==='offline')await context.setOffline(true);
   if(['reload','offline'].includes(run)){await page.reload();await page.waitForFunction(()=>WorkoutStore.getState().initialized);}
   await page.evaluate(()=>{performance.clearResourceTimings();qa.tasks=[];qa.workers=[];qa.start=performance.now();});
   if(run==='reopen')await page.locator('[data-tab="start"]').click();else await page.locator('[data-view="anatomy"]').click();
   await page.waitForFunction(()=>document.querySelector('#anatomy-workspace-root')?.dataset.state==='ready');
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const result={label,run,...await page.evaluate(async()=>({ms:performance.now()-qa.start,workers:qa.workers,tasks:qa.tasks,groups:document.querySelector('#anatomy-workspace-root').dataset.renderGroups,caches:await caches.keys()}))};results.push(result);console.log(JSON.stringify(result));
   assert.equal(await snapshot(),before);assert.equal(result.groups,'363');
   if(run==='cold')await page.screenshot({path:'/tmp/anatomy-'+label+'.png'});
   if(label!=='baseline')assert(result.ms<(run==='cold'?7000:1500),run+' startup performance budget');
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);fs.writeFileSync('/tmp/anatomy-'+label+'-timings.json',JSON.stringify(results,null,2));
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
