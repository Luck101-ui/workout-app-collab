/* Hold optional assets and worker preparation independently: footer never shifts. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const temp=fs.mkdtempSync('/tmp/model-loading-bar-'),out=process.env.QA_OUT||temp;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18915','--db',temp+'/qa.db']);let browser;server.stderr.on('data',()=>{});
 try{
  await new Promise((yes,no)=>{server.stdout.once('data',yes);server.once('exit',c=>no(Error('server '+c)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const measurements=[];
  for(const [mode,module] of [['recent','muscle-recent-work'],['volume','muscle-estimated-sets'],['explore','muscle-visualiser']])for(const width of [320,390,430])for(const scheme of ['dark','light']){
   const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
   let release;const gate=new Promise(r=>release=r);await context.route('**/anatomy/releases/**',async route=>{await gate;await route.continue()});
   await context.addInitScript(({module,scheme})=>{
    localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',anatomy:true,anatomyBackgroundLoad:false,scheme,textSize:120,dashboard:{version:1,starterPresetsVersion:1,modules:[module]}}));
    window.qaModelJobs=[];const W=Worker;window.Worker=class extends W{postMessage(...args){qaModelJobs.push(()=>super.postMessage(...args))}};
   },{module,scheme});
   const page=await context.newPage(),errors=[],writes=[];page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
   await page.goto('http://127.0.0.1:18915');const root=page.locator('.dashboard-anatomy-root');await root.waitFor();
   const before=await page.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));
   const bar=root.locator('.anatomy-loading-bar');assert(await bar.isVisible(),mode+' loading bar before optional assets');
   assert(await bar.locator('button,select').evaluateAll(es=>es.every(e=>e.disabled)));
   const geometry=()=>root.evaluate(e=>({height:e.getBoundingClientRect().height,stage:e.querySelector('.anatomy-stage').getBoundingClientRect().height,width:e.clientWidth,overflow:e.scrollWidth}));
   const shell=await geometry();assert(shell.height>shell.stage+43);
   if(mode==='recent'&&width===390&&scheme==='dark')await page.screenshot({path:out+'/loading.png'});
   release();await page.waitForFunction(()=>qaModelJobs.length>0&&document.querySelector('link[data-anatomy-style]')?.sheet);
   const pending=await geometry();assert.equal(pending.height,shell.height,mode+' optional CSS does not resize loading bar');
   await page.evaluate(()=>qaModelJobs.splice(0).forEach(run=>run()));await page.waitForFunction(()=>document.querySelector('.dashboard-anatomy-root')?.dataset.state==='ready');
   const live=await geometry();assert.equal(live.stage,shell.stage);assert(Math.abs(live.height-shell.height)<1,JSON.stringify({mode,width,scheme,shell,live}));assert(live.overflow<=live.width);
   assert.equal(await root.locator('.anatomy-loading-bar').count(),0);
   if(mode==='recent'&&width===390&&scheme==='dark')await page.screenshot({path:out+'/ready.png'});
   assert.equal(await page.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),before);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
   measurements.push({mode,width,scheme,shell,pending,live});console.log(mode,width,scheme,live.height);await context.close();
  }
  fs.writeFileSync(out+'/geometry.json',JSON.stringify(measurements,null,2));console.log('PASS 18 delayed-asset/delayed-model cases: bottom bars visible before optional CSS, disabled until ready, stable card/model heights, no overflow, unchanged records and zero API writes/errors.');
 }finally{await browser?.close();server.kill();fs.rmSync(temp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
