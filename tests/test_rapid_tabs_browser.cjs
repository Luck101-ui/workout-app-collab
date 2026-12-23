/* Rapid real taps, delayed save guards and offline navigation on disposable data. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.QA_OUT||'../evidence/rapid-tabs',dir=fs.mkdtempSync('/tmp/rapid-tabs-'),port=process.env.QA_PORT||'18971',base='http://127.0.0.1:'+port;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port',port,'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await context.newPage(),errors=[],timings=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',scheme:'dark',motion:'system',anatomyBackgroundLoad:false,discoverEnabled:false}));});
  const ready=()=>p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  await p.goto(base);await ready();assert.equal(await p.locator('meta[name=workout-release]').getAttribute('content'),fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/manual/VERSION','utf8').trim());
  await p.evaluate(async()=>{await WorkoutStore.save('session',{id:'rapid-history',name:'Preserved workout',status:'completed',started_at:'2026-12-01T12:00:00Z',ended_at:'2026-12-01T13:00:00Z',notes:'Navigation must not edit this',exercises:[],version:0});await WorkoutStore.sync()});
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','exercises'].map(k=>WorkoutStore.getState()[k]))),baseline=await records();let writes=0;
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes++});
  await p.evaluate(()=>{window.tapEvents=[];document.addEventListener('click',e=>{const tab=e.target.closest('.bottom-nav [data-tab]')?.dataset.tab;if(tab)tapEvents.push({tab,time:performance.now()})},true);window.retainedNav=document.querySelector('.bottom-nav')});
  const selected=()=>p.locator('.bottom-nav [aria-current=page]').getAttribute('data-tab'),settle=async()=>{await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await p.waitForFunction(()=>!WorkoutMotion.tabBusy());};
  async function tap(tab,input='touch'){
   const b=await p.locator(`.bottom-nav [data-tab=${tab}]`).boundingBox();
   if(input==='touch')await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);else await p.mouse.click(b.x+b.width/2,b.y+b.height/2);
  }
  async function choose(tab){await tap(tab);await settle();assert.equal(await selected(),tab)}
  // Taps commit directly. Repeating a selected destination retains its DOM.
  await choose('history');await p.evaluate(()=>window.firstPage=document.querySelector('#app>.screen'));
  await tap('history');assert(await p.evaluate(()=>document.querySelector('#app>.screen')===firstPage),'A repeated tap must not rebuild the page');
  assert.equal(await p.locator('.tab-pager').count(),0,'Tab taps must not build a two-page slider');
  const cdp=await context.newCDPSession(p);
  for(const rate of [1,4]){
   await cdp.send('Emulation.setCPUThrottlingRate',{rate});await choose('start');
   for(const input of ['touch','mouse']){
    for(const tab of ['history','exercises','groups','start','exercises','history','groups']){
     await tap(tab,input);
     await p.waitForFunction(tab=>!WorkoutMotion.tabBusy()&&document.querySelector('.bottom-nav [aria-current=page]')?.dataset.tab===tab,tab,{timeout:250});
     const delay=await p.evaluate(()=>performance.now()-tapEvents.at(-1).time);assert(delay<200,`Latest ${input} target delayed ${delay} ms at ${rate}x CPU`);
     timings.push({rate,input,tab,responseMs:delay});await p.waitForTimeout(20);
    }
    await settle();assert.equal(await selected(),'groups');const completion=await p.evaluate(()=>performance.now()-tapEvents.at(-1).time);assert(completion<400,'Latest request must not wait through queued slides');timings.push({rate,input,completionMs:completion});
   }
  }
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
  // The source tab reverses immediately; no stale incoming page commits later.
  await choose('start');await tap('history');await tap('start');await settle();assert.equal(await selected(),'start');await p.waitForTimeout(400);assert.equal(await selected(),'start');
  // A newer guard result owns navigation, even when older saves resolve later.
  await p.evaluate(()=>{window.beforeLeave=WorkoutPlanningUI.beforeLeave;window.guards=[];WorkoutPlanningUI.beforeLeave=()=>new Promise(resolve=>guards.push(resolve))});
  await tap('history');await tap('exercises');await p.waitForFunction(()=>guards.length===2);
  assert.equal(await selected(),'start');assert.equal(await p.locator('.tab-pager').count(),0);
  await p.evaluate(()=>guards[1](true));await settle();assert.equal(await selected(),'exercises');await p.evaluate(()=>guards[0](true));await p.waitForTimeout(250);assert.equal(await selected(),'exercises');
  await p.evaluate(()=>WorkoutPlanningUI.beforeLeave=async()=>false);await tap('history');await p.waitForTimeout(250);assert.equal(await selected(),'exercises');
  await p.evaluate(()=>WorkoutPlanningUI.beforeLeave=async()=>{throw Error('Save test: local data retained')});await tap('history');await p.waitForTimeout(250);assert.equal(await selected(),'exercises');
  await p.evaluate(()=>WorkoutPlanningUI.beforeLeave=beforeLeave);
  // Reduced motion and an in-flight Profile push also accept the latest tab.
  await p.emulateMedia({reducedMotion:'reduce'});await choose('start');assert.equal(await p.locator('.tab-pager').count(),0);await p.emulateMedia({reducedMotion:'no-preference'});
  await p.locator('#app>.screen [data-action=profile-open]').click();await tap('exercises');await settle();assert.equal(await selected(),'exercises');
  assert(await p.evaluate(()=>document.querySelector('.bottom-nav')===retainedNav),'Keep the same fixed bottom navigation');
  // The same behavior works offline; no server command or record edit is needed.
  await context.setOffline(true);await p.reload();await ready();await tap('history');await tap('exercises');await tap('groups');await settle();assert.equal(await selected(),'groups');
  await p.screenshot({path:out+'/rapid-tabs-offline.png'});assert.equal(await records(),baseline);assert.equal(writes,0);assert.deepEqual(errors,[]);
  const result={passed:true,timings,pageErrors:errors,apiWrites:writes,recordsPreserved:true,checks:'same-target DOM, rapid real touch/mouse at normal/4x CPU, direct destination, rapid return, delayed/refused/failed saves, retained nav, Profile interruption, reduced motion, offline'};
  fs.writeFileSync(out+'/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{server.kill();if(browser)await browser.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
