/* Real touch routing between main tabs; Social sections remain tap-only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/social-swipes-'),out=process.env.QA_OUT||'../evidence/swipes',base='http://127.0.0.1:18994';fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18994','--db',path.join(tmp,'qa.db')],{stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,timezoneId:'Australia/Perth'});p=await context.newPage();p.setDefaultTimeout(12000);
  const errors=[],writes=[];p.on('pageerror',e=>errors.push(e.stack));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',anatomy:false,anatomyBackgroundLoad:false,coreDashboard:true,discoverEnabled:false,bottomTabOrder:['history','start','exercises','groups'],theme:'graphite',scheme:'dark',motion:'system'}));});
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get()&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  const settle=()=>p.waitForFunction(()=>!WorkoutMotion.tabBusy()&&!document.querySelector('.social-content-fade'));
  await p.goto(base);await ready();await p.addStyleTag({content:':root{--safe-top:47px;--safe-bottom:34px}'});
  await p.evaluate(async()=>{await WorkoutGroupsStore.command('demo',{},[]);for(let i=0;i<8;i++)await WorkoutGroupsStore.command('group-save',{title:'Swipe group '+i},[]);});
  const records=()=>p.evaluate(()=>JSON.stringify([WorkoutGroupsStore.get(),...['sessions','templates','weekly_plans','exercises'].map(k=>WorkoutStore.getState()[k])])),baseline=await records();
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  const tab=()=>p.locator('#app>.bottom-nav [aria-current=page]').getAttribute('data-tab');
  const view=()=>p.evaluate(()=>WorkoutGroupsUI.swipeState().view);
  const choose=async name=>{await p.locator(`.bottom-nav [data-tab=${name}]`).click();await settle();};
  const section=async name=>{await p.locator(`.social-section[data-view=${name}]`).click();await settle();};
  await p.evaluate(()=>{window.touchDebug=[];for(const type of ['touchstart','touchmove','touchend','touchcancel'])document.addEventListener(type,e=>touchDebug.push({type,point:[...e.changedTouches].map(t=>[t.clientX,t.clientY]),viewport:{width:innerWidth,scale:visualViewport.scale,offset:visualViewport.offsetLeft},target:e.target.outerHTML.slice(0,180),prevented:e.defaultPrevented,motion:WorkoutMotion.tabState()}));});
  const cdp=await context.newCDPSession(p);let origin;
  const begin=async(x,y=500)=>{origin={x,y};await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[origin]});};
  const move=async(dx,dy=0)=>{await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:origin.x+dx,y:origin.y+dy}]});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
  const end=async cancel=>{await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});await settle();};
  // Keep page gestures on a contact row. The Friends search owns horizontal input.
  const pageY=()=>p.evaluate(()=>{
   const row=document.querySelector('#app>.screen .friends-contacts .friend-open');
   if(!row||!row.getClientRects().length)return 500;
   row.scrollIntoView({block:'center',behavior:'instant'});
   const box=row.getBoundingClientRect();return box.y+box.height/2;
  });
  const swipe=async direction=>{const width=p.viewportSize().width;await begin(direction>0?width*.7:width*.3,await pageY());await move(-direction*width*.65);await end();};
  const reports=[];
  for(const width of [320,390,760])for(const scheme of ['dark','light']){
   await p.setViewportSize({width,height:844});await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme}),scheme);
   await choose('groups');
   for(const selected of ['activity','friends','groups']){
    await section(selected);await swipe(-1);assert.equal(await tab(),'exercises');
    await swipe(1);assert.equal(await tab(),'groups');assert.equal(await view(),selected);
    // Social is the final main tab here: the boundary cannot change its section.
    await swipe(1);assert.equal(await tab(),'groups');assert.equal(await view(),selected);
   }
   reports.push({width,scheme});
  }
  await p.setViewportSize({width:390,height:844});await section('friends');
  await begin(30,await pageY());await move(130);assert.equal(await p.evaluate(()=>WorkoutMotion.tabState().key),'exercises');await end(true);assert.equal(await tab(),'groups');assert.equal(await view(),'friends');
  const search=p.locator('[data-friends-search]').first();await search.scrollIntoViewIfNeeded();
  {const r=await search.boundingBox();await begin(r.x+r.width*.25,r.y+r.height/2);await move(100);assert.equal(await p.locator('.tab-pager').count(),0);await end();}
  await p.evaluate(()=>{const value={...WorkoutPreferences.get(),discoverEnabled:true,bottomTabOrder:['history','groups','start','exercises','discover']};localStorage.setItem('workout.settings',JSON.stringify(value));document.dispatchEvent(new Event('workout-preferences-changed'));});
  await choose('groups');await section('friends');await swipe(-1);assert.equal(await tab(),'history');await swipe(1);assert.equal(await view(),'friends');await swipe(1);assert.equal(await tab(),'start');await swipe(-1);assert.equal(await view(),'friends');
  await p.emulateMedia({reducedMotion:'reduce'});await swipe(1);assert.equal(await tab(),'start');await swipe(-1);assert.equal(await view(),'friends');
  await context.setOffline(true);await p.reload();await ready();await choose('groups');assert.equal(await view(),'friends');await swipe(-1);assert.equal(await tab(),'history');
  assert.equal(await records(),baseline);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  fs.writeFileSync(out+'/verification.json',JSON.stringify({passed:true,reports,mainTabSwipesOnly:true,tapSections:true,cancellation:true,nativeOwnership:true,customOrder:true,savedSection:true,reducedMotion:true,offline:true,recordsPreserved:true,writes,errors},null,2));console.log(JSON.stringify({passed:true,layouts:reports.length,writes,errors}));
 }catch(e){if(p){fs.writeFileSync(out+'/debug.json',JSON.stringify(await p.evaluate(()=>({touchDebug,scrollY,view:WorkoutGroupsUI.swipeState(),markup:document.querySelector('#app>.screen')?.outerHTML.slice(0,2200)})),null,2));await p.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});fs.writeFileSync(out+'/failure.txt',e.stack+'\n'+await p.locator('body').innerText().catch(()=>''));}throw e;}
 finally{server.kill();if(browser)await Promise.race([browser.close(),new Promise(r=>setTimeout(r,5000))]);fs.rmSync(tmp,{recursive:true,force:true});}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
