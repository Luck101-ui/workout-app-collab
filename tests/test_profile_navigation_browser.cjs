const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.QA_OUT||fs.mkdtempSync('/tmp/profile-navigation-evidence-');fs.mkdirSync(out,{recursive:true});
 const dir=fs.mkdtempSync('/tmp/profile-navigation-'),base='http://127.0.0.1:18971';
 const server=spawn('python3',['-B','server.py','--port','18971','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await c.newPage(),errors=[],results=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',scheme:'dark',motion:'system',anatomyBackgroundLoad:false}));});
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  await p.evaluate(async()=>{await WorkoutStore.save('session',{id:'profile-navigation-workout',name:'Navigation QA',status:'active',started_at:new Date().toISOString(),ended_at:null,template_id:null,notes:'',version:0,exercises:[]});await WorkoutStore.sync();});
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);await p.locator('.active-bar').waitFor();
  console.log('Setup complete');
  const baseline=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));
  const settled=async()=>{await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await p.waitForFunction(()=>!WorkoutMotion.tabBusy());};
  const open=async()=>{await p.locator('#app>.screen [data-action=profile-open]').click();await settled();await p.locator('#app>.screen .profile-identity').waitFor();};
  const back=async()=>{await p.locator('#app>.screen [data-action=profile-back]').click();await settled();};
  const rects=()=>p.evaluate(()=>Object.fromEntries(['.bottom-nav','.active-bar'].map(s=>{const n=document.querySelector('#app>'+s),r=n.getBoundingClientRect();return[s,{x:r.x,y:r.y,w:r.width,h:r.height}];})));
  const sample=action=>p.evaluate(async action=>{
   document.querySelector('[data-action="'+action+'"]').click();const frames=[];
   for(let i=0;i<26;i++){await new Promise(requestAnimationFrame);const rail=document.querySelector('.tab-pager-rail'),page=document.querySelector('[data-tab-page=incoming]');frames.push({moving:!!rail,x:rail?new DOMMatrix(getComputedStyle(rail).transform).m41:0,incomingX:page?.getBoundingClientRect().x,duration:rail?.getAnimations()[0]?.effect.getTiming().duration,navY:document.querySelector('#app>.bottom-nav').getBoundingClientRect().y,resumeY:document.querySelector('#app>.active-bar').getBoundingClientRect().y,overflow:document.documentElement.scrollWidth>innerWidth});}return frames;
  },action);
  for(const [width,height,scheme] of [[320,568,'light'],[390,844,'dark'],[430,932,'light'],[844,390,'dark']]){
   await p.setViewportSize({width,height});await p.evaluate(scheme=>{const prefs=JSON.parse(localStorage.getItem('workout.settings'));prefs.scheme=scheme;localStorage.setItem('workout.settings',JSON.stringify(prefs));},scheme);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById('app-launch'));
   await p.locator('[data-tab=exercises]').click();await settled();await p.evaluate(()=>scrollTo(0,240));await p.waitForTimeout(60);
   const scroll=await p.evaluate(()=>scrollY),fixed=await rects();assert(scroll>0);
   await p.evaluate(()=>window.fixedNodes=[document.querySelector('#app>.bottom-nav'),document.querySelector('#app>.active-bar')]);
   for(const [action,direction] of [['profile-open',-1],['profile-back',1]]){
    const frames=await sample(action);await settled();const moving=frames.filter(f=>f.moving);assert(moving.length>2,JSON.stringify(frames));assert.equal(moving.find(f=>f.duration)?.duration,300);
    for(let i=1;i<moving.length;i++)assert(direction*(moving[i].x-moving[i-1].x)>=-.2,'monotonic slide');
    for(const f of frames){assert(!f.overflow);assert(Math.abs(f.navY-fixed['.bottom-nav'].y)<.5);assert(Math.abs(f.resumeY-fixed['.active-bar'].y)<.5);}
    assert.deepEqual(await rects(),fixed);assert(await p.evaluate(()=>fixedNodes.every(n=>n.isConnected&&n.parentNode.id==='app')));
    if(action==='profile-open'){assert.equal(await p.evaluate(()=>scrollY),0);await p.screenshot({path:out+`/profile-${width}-${scheme}.png`});}
    else assert.equal(await p.evaluate(()=>scrollY),scroll);
    results.push({width,height,scheme,action,frames:frames.length,moving:moving.length});
   }
  }
  console.log('Animated layouts passed');
  await p.setViewportSize({width:390,height:844});await open();
  const cdp=await c.newCDPSession(p),touch=(type,x=0,y=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y}]});
  async function drag(start,end,finish='touchEnd'){
   await touch('touchStart',start,350);for(let i=1;i<=7;i++){await touch('touchMove',start+(end-start)*i/7,350);await p.waitForTimeout(20);}await p.waitForTimeout(130);await touch(finish);await settled();
  }
  await drag(180,350);assert.equal(await p.locator('#app>.screen .profile-identity').count(),1,'content swipe is not Back');
  await drag(12,70);assert.equal(await p.locator('#app>.screen .profile-identity').count(),1,'short edge pull cancels');
  await drag(12,260,'touchCancel');assert.equal(await p.locator('#app>.screen .profile-identity').count(),1,'system cancellation restores Profile');
  await touch('touchStart',12,350);await touch('touchMove',130,350);await p.waitForTimeout(80);await p.screenshot({path:out+'/edge-swipe-held.png'});await touch('touchCancel');await settled();
  await touch('touchStart',20,350);await touch('touchMove',170,350);await p.waitForTimeout(50);await touch('touchMove',10,350);await touch('touchEnd');await settled();assert.equal(await p.locator('#app>.screen .profile-identity').count(),1,'reversing beyond the edge restores Profile');
  await drag(12,310);assert.equal(await p.locator('#app>.screen .profile-identity').count(),0,'edge swipe returns');
  await open();await p.locator('[data-action=profile-edit]').click();await p.locator('#profile-name-input').fill('Swipe saved name');
  await drag(12,310);assert.equal(await p.locator('#app>.screen .profile-identity').count(),0);await open();assert.equal(await p.locator('.profile-name h1').innerText(),'Swipe saved name');
  await p.locator('[data-action=profile-edit]').click();await p.locator('#profile-name-input').fill('Retained draft');
  await p.evaluate(()=>{window.originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.includes('profile'))throw Error('QA quota');return originalSetItem.call(this,key,value);};});
  await drag(12,310);assert.equal(await p.locator('#profile-name-input').inputValue(),'Retained draft');assert(await p.locator('#toast.visible').isVisible());
  await touch('touchStart',12,350);await touch('touchMove',70,350);await p.waitForTimeout(130);await touch('touchEnd');await p.locator('#app>.active-bar').evaluate(e=>e.click());await settled();assert.equal(await p.locator('#profile-name-input').inputValue(),'Retained draft');assert.equal(await p.locator('.active-workout').count(),0);
  await p.evaluate(()=>Storage.prototype.setItem=window.originalSetItem);await back();await open();assert.equal(await p.locator('.profile-name h1').innerText(),'Retained draft');
  console.log('Edge gestures and edit guards passed');
  await p.locator('.profile-back-row [data-action=settings]').click();await drag(12,310);assert.equal(await p.locator('.profile-identity').count(),1);await p.locator('#modal-root [data-action=settings-close]').last().click();
  await back();
  for(const motion of ['system','reduce']){
   await p.emulateMedia({reducedMotion:motion==='system'?'reduce':'no-preference'});await p.evaluate(m=>WorkoutMotion.configure(m),motion);
   await open();assert.equal(await p.locator('.tab-pager').count(),0);assert.equal(await p.locator('#app>.screen').evaluate(n=>n.getAnimations().length),0);await back();
  }
  await p.emulateMedia({reducedMotion:'no-preference'});await p.evaluate(()=>WorkoutMotion.configure('system'));
  console.log('Child sheet and Reduce Motion passed');
  // A background store repaint waits for navigation; Resume can interrupt safely.
  await p.locator('[data-action=profile-open]').evaluate(e=>e.click());await p.waitForFunction(()=>WorkoutMotion.tabBusy());
  await p.locator('#app>.active-bar').evaluate(e=>e.click());await p.locator('.active-workout').waitFor();await p.locator('[data-action=minimize-editor]').click();await p.locator('.active-workout').waitFor({state:'detached'});assert.equal(await p.locator('.profile-identity').count(),1);
  await back();await c.setOffline(true);await open();await back();await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById('app-launch'));await open();await back();
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),baseline);assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/verification.json',JSON.stringify({passed:true,results,pageErrors:errors,checks:['animated open/back','scroll restoration','fixed nav/resume','edge only','cancel','edit save','failed save','child sheet','OS/app Reduce Motion','resume interruption','offline reload','record retention']},null,2));console.log(JSON.stringify({passed:true,sequences:results.length,frames:results.reduce((n,r)=>n+r.frames,0),pageErrors:errors}));
 }finally{server.kill();if(browser)await browser.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
