/* App-wide Settings entry and shared-header handoff; disposable local data. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.QA_OUT||fs.mkdtempSync('/tmp/profile-settings-evidence-');fs.mkdirSync(out,{recursive:true});
 const tmp=fs.mkdtempSync('/tmp/profile-settings-'),base='http://127.0.0.1:18973';
 const server=spawn('python3',['-B','server.py','--port','18973','--db',tmp+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await c.newPage(),errors=[],frames=[];p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',scheme:'dark',motion:'system',anatomyBackgroundLoad:false}));});
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  await p.evaluate(()=>WorkoutGroupsStore.command('demo',{},[]));
  const records=()=>p.evaluate(()=>JSON.stringify({social:WorkoutGroupsStore.get(),sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates})),baseline=await records();
  let writes=0;p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes++;});
  const settle=()=>p.waitForFunction(()=>!WorkoutMotion.tabBusy());
  const profile=async()=>{await p.locator('#app>.screen [data-action=profile-open]').first().click();await settle();await p.locator('.profile-back-row [data-action=settings]').waitFor();};
  const back=async()=>{await p.locator('.profile-back-row [data-action=profile-back]').click();await settle();};
  const settings=async()=>{await p.locator('.profile-back-row [data-action=settings]').click();await p.getByRole('dialog',{name:'Settings',exact:true}).waitFor();await p.locator('[data-action=settings-data]').click();await p.getByRole('dialog',{name:'App & data',exact:true}).waitFor();await p.locator('[data-action=settings-close]').click();await p.locator('.settings-page').waitFor({state:'detached'});assert.equal(await p.locator('.profile-page:not(.friend-profile)').count(),1);};
  for(const tab of ['history','start','exercises','groups']){
   await p.locator(`[data-tab=${tab}]`).click();await settle();
   assert.deepEqual(await p.locator('#app>.screen>.page-top>.header-actions button').evaluateAll(es=>es.map(e=>e.dataset.action)),['profile-open','settings']);
   await p.locator('#app>.screen>.page-top [data-action=settings]').click();await p.getByRole('dialog',{name:'Settings',exact:true}).waitFor();assert.equal(await p.locator('.profile-page:not(.friend-profile)').count(),0);await p.locator('[data-action=settings-close]').click();await p.locator('.settings-page').waitFor({state:'detached'});assert.equal(await p.evaluate(()=>document.activeElement.dataset.action),'settings');
   await profile();await settings();await back();assert.equal(await p.locator(`.bottom-nav [data-tab=${tab}]`).getAttribute('aria-current'),'page');
  }
  // Activity preferences remain reachable after removing their feed heading button.
  await profile();await p.locator('.profile-back-row [data-action=settings]').click();
  await p.locator('[data-action=settings-section][data-section=core-features]').click();
  await p.locator('[data-action=groups-feed-settings]').click();await p.getByRole('dialog',{name:'Activity settings',exact:true}).waitFor();
  assert(await p.locator('[data-friends-auto]').isVisible());await p.getByRole('button',{name:'Close sheet',exact:true}).click();
  await p.getByRole('dialog',{name:'Core Features',exact:true}).waitFor();await p.locator('[data-action=settings-close]').click();await p.locator('.settings-page').waitFor({state:'detached'});await back();
  await p.locator('.social-section[data-view=groups]').click();await p.locator('.group-list-open').first().click();
  assert.equal(await p.locator('.group-navigation [data-action=settings]').count(),1);
  await p.locator('[data-action=groups-edit]').click();await p.locator('#groups-group-form').waitFor();await p.locator('[data-action=close-modal]').click();await p.locator('#groups-group-form').waitFor({state:'detached'});
  await profile();await settings();await back();assert.equal(await p.locator('.group-masthead').count(),1);
  await p.locator('.group-author[data-action=groups-person]').first().click();await p.locator('.friend-profile-toolbar').waitFor();
  assert.equal(await p.locator('.friend-profile-toolbar [data-action=settings]').count(),1);
  const friend=await p.locator('.friend-profile-name').innerText();await profile();await settings();await back();assert.equal(await p.locator('.friend-profile-name').innerText(),friend);
  await p.locator('[data-action=groups-person-back]').click();await p.locator('[data-action=groups-back]').click();
  await p.screenshot({path:out+'/social-groups-390-dark.png'});
  await p.locator('.social-section[data-view=activity]').click();await p.waitForTimeout(300);await p.screenshot({path:out+'/social-activity-390-dark.png'});
  // The common Settings target stays anchored across direct tab switches.
  for(const tab of ['exercises','groups','start','groups']){
   const result=await p.evaluate(async tab=>{
    const initial=document.querySelector('#app>.screen>.page-top [data-action=settings]').getBoundingClientRect();
    document.querySelector(`[data-tab=${tab}]`).click();const samples=[];
    for(let i=0;i<30;i++){
     await new Promise(requestAnimationFrame);
     const toolbar=document.querySelector('.tab-toolbar'),node=toolbar?.querySelector('[data-action=settings]')||document.querySelector('#app>.screen>.page-top [data-action=settings]'),r=node.getBoundingClientRect();
     samples.push({moving:!!toolbar,x:r.x,y:r.y,opacity:+getComputedStyle(node).opacity,overflow:document.documentElement.scrollWidth>innerWidth});
    }
    return {tab,initial:{x:initial.x,y:initial.y},samples};
   },tab);
   await settle();assert(result.samples.every(s=>!s.moving),'bottom taps switch directly without a two-page toolbar');
   for(const s of result.samples){assert(!s.overflow);assert(Math.abs(s.x-result.initial.x)<1);assert(Math.abs(s.y-result.initial.y)<1);assert.equal(s.opacity,1);}
   frames.push(result);
  }
  for(const width of [320,390,430,960]){await p.setViewportSize({width,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:120}));const box=await p.locator('#app>.screen>.page-top .header-actions').evaluate(e=>{const a=e.getBoundingClientRect();return {right:a.right,width:a.width,overflow:document.documentElement.scrollWidth>innerWidth,targets:[...e.querySelectorAll('button')].map(b=>({w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height}))};});assert(!box.overflow&&box.right<=width&&box.targets.every(b=>b.w>=44&&b.h>=44));}await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:100}));await p.locator('[data-tab=start]').click();await settle();await p.screenshot({path:out+'/training-settings-wheel.png'});
  await profile();await p.screenshot({path:out+'/profile-settings-entry.png'});await settings();await back();
  await c.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById('app-launch'));
  await profile();await settings();await back();
  assert.equal(await records(),baseline);assert.equal(writes,0);assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/verification.json',JSON.stringify({passed:true,frames,checks:['four main tabs','group contextual options','friend profile return','Settings App & data','direct header Settings and focus return','anchored Settings during tab transition','offline Settings','unchanged records'],writes,errors},null,2));
  console.log(JSON.stringify({passed:true,sequences:frames.length,frames:frames.reduce((n,r)=>n+r.samples.length,0),writes,errors}));
 }finally{server.kill();if(browser)await Promise.race([browser.close(),new Promise(r=>setTimeout(r,5000))]);fs.rmSync(tmp,{recursive:true,force:true});}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
