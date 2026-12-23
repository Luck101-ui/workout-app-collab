/* Sustained input must not construct superseded screens or churn install metadata. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const pw=require('playwright');
(async()=>{
 const engine=process.env.QA_ENGINE||'chromium',out=process.env.QA_OUT||'../evidence/sustained-tabs',dir=fs.mkdtempSync('/tmp/sustained-tabs-'),port=engine==='webkit'?18994:18993,base='http://127.0.0.1:'+port;fs.mkdirSync(out,{recursive:true});let browser;
 const server=spawn('python3',['-B','server.py','--port',String(port),'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
  browser=await pw[engine].launch({headless:true,executablePath:engine==='webkit'?process.env.QA_WEBKIT_PATH:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await context.newPage(),errors=[];p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
  if(process.env.QA_SOURCE)for(const name of ['app.js','gestures.js','app-icons.js'])await p.route('**/releases/*/'+name,r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/'+name,'utf8')}));
  await p.addInitScript(()=>localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',anatomy:false,anatomyBackgroundLoad:false,discoverEnabled:true,scheme:'dark'})));
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  await p.evaluate(async()=>{
   const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell'),entries=[];
   for(let i=0;i<60;i++){const started_at=new Date(Date.UTC(2026,10,30-i)).toISOString();entries.push({kind:'session',entity:{id:'burst-'+i,name:'Burst fixture '+i,status:'completed',started_at,ended_at:new Date(+new Date(started_at)+3600000).toISOString(),notes:'Synthetic burst fixture',version:0,exercises:[{id:'instance-'+i,exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:90,sets:[{id:'set-'+i,type:'normal',weight:50,reps:10,completed:true,completed_at:started_at}]}]}})}
   await WorkoutStore.saveBatch(entries);await WorkoutStore.sync();if(WorkoutStore.getState().error)throw Error(WorkoutStore.getState().error);
  });await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','exercises','templates','weekly_plans'].map(k=>WorkoutStore.getState()[k]))),before=await records();let writes=0;p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes++});
  await p.evaluate(()=>{
   window.burst={screens:0,metadata:0,taps:[],frames:[],nav:document.querySelector('.bottom-nav')};
   new MutationObserver(rs=>{for(const r of rs)for(const n of r.addedNodes)if(n.matches?.('main.screen'))burst.screens++}).observe(document.getElementById('app'),{childList:true});
   new MutationObserver(rs=>burst.metadata+=rs.length).observe(document.head,{subtree:true,attributes:true,attributeFilter:['href','type']});
   document.addEventListener('click',e=>{if(e.target.closest('.bottom-nav'))burst.taps.push(performance.now())},true);
  });
  const tabs=['history','exercises','groups','discover','start'];
  // Several input tasks can be ready before the display gets another frame.
  // Allow all save/handler microtasks to finish, without granting a paint.
  const queued=await p.evaluate(async tabs=>{
   burst.screens=0;burst.metadata=0;
   for(const tab of [...tabs,...tabs,'history']){document.querySelector('.bottom-nav [data-tab='+tab+']').click();for(let i=0;i<30;i++)await Promise.resolve()}
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   return {screens:burst.screens,metadata:burst.metadata,selected:document.querySelector('.bottom-nav [aria-current=page]').dataset.tab};
  },tabs);
  assert.equal(queued.selected,'history');assert.equal(queued.screens,1,'Render only the final destination when queued taps arrive before a paint');assert.equal(queued.metadata,0,'Navigation must not rewrite icon or manifest links');
  const points={};for(const tab of tabs){const b=await p.locator('.bottom-nav [data-tab='+tab+']').boundingBox();points[tab]={x:b.x+b.width/2,y:b.y+b.height/2}}
  const cdp=engine==='chromium'?await context.newCDPSession(p):null,samples=[];
  for(const rate of cdp?[1,6]:[1]){
   if(cdp)await cdp.send('Emulation.setCPUThrottlingRate',{rate});
   await p.evaluate(()=>{burst.screens=0;burst.metadata=0;burst.taps=[];burst.running=true;const frame=t=>{if(!burst.running)return;burst.frames.push(t);requestAnimationFrame(frame)};burst.frames=[];requestAnimationFrame(frame)});
   // Native input, no waits for selection, animation or a paint between taps.
   for(let i=0;i<60;i++){const point=points[tabs[i%tabs.length]];await p.touchscreen.tap(point.x,point.y)}
   await p.waitForFunction(()=>document.querySelector('.bottom-nav [aria-current=page]').dataset.tab==='start');await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const sample=await p.evaluate(()=>{burst.running=false;return {taps:burst.taps.length,screens:burst.screens,metadata:burst.metadata,tailMs:performance.now()-burst.taps.at(-1),retainedNav:burst.nav===document.querySelector('.bottom-nav'),maxFrameGap:Math.max(...burst.frames.slice(1).map((t,i)=>t-burst.frames[i]))}});
   assert.equal(sample.taps,60);assert.equal(sample.metadata,0);assert(sample.retainedNav);assert(sample.tailMs<500,'Final tap must not wait for a backlog');samples.push({rate,...sample});
  }
  if(cdp)await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
  // A selected-tab tap cancels a destination still waiting for paint.
  await p.evaluate(async()=>{document.querySelector('[data-tab=history]').click();for(let i=0;i<30;i++)await Promise.resolve();document.querySelector('[data-tab=start]').click()});await p.waitForTimeout(80);assert.equal(await p.locator('.bottom-nav [aria-current=page]').getAttribute('data-tab'),'start');
  // Opening Settings in the same frame must invalidate a pending switch.
  await p.evaluate(async()=>{document.querySelector('[data-tab=history]').click();for(let i=0;i<30;i++)await Promise.resolve();document.querySelector('#app>.screen [data-action=settings]').click()});await p.locator('#modal-root .sheet').waitFor();assert.equal(await p.locator('.bottom-nav [aria-current=page]').getAttribute('data-tab'),'start');await p.locator('[data-action=settings-close]').click();await p.locator('#modal-root .sheet').waitFor({state:'detached'});
  // Changed icon preferences still update all install links once.
  await p.evaluate(()=>WorkoutAppIcons.apply('muscle'));const icon=await p.locator('link[rel=apple-touch-icon]').getAttribute('href');assert.match(icon,/muscle/);await p.evaluate(()=>WorkoutAppIcons.apply('original'));assert.equal(await p.locator('link[rel=apple-touch-icon]').getAttribute('href'),'/icon-192.png');
  await context.setOffline(true);for(const tab of tabs){const point=points[tab];await p.touchscreen.tap(point.x,point.y)}await p.waitForFunction(()=>document.querySelector('.bottom-nav [aria-current=page]').dataset.tab==='start');
  assert.equal(await records(),before);assert.equal(writes,0);assert.deepEqual(errors,[]);await p.screenshot({path:out+'/sustained-tabs.png'});
  const result={passed:true,engine,queued,samples,offline:true,recordsPreserved:true,apiWrites:writes,errors};fs.writeFileSync(out+'/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{server.kill();if(browser)await Promise.race([browser.close(),new Promise(r=>setTimeout(r,5000))]);fs.rmSync(dir,{recursive:true,force:true})}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
