/* Direction, gestures and history inside the Messages sheet, with demo data. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/message-nav-'),out=process.env.QA_OUT||tmp,port=19047;
 fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port',String(port),'--db',tmp+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});
 let browser;
 try{
  const base='http://127.0.0.1:'+port;
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'no-preference'});
  const p=await c.newPage(),cdp=await c.newCDPSession(p),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get());
  await p.evaluate(async()=>{await WorkoutSplitLibrary.download('bench-strength');WorkoutMotion.configure('system');});
  const click=action=>p.locator('[data-action="'+action+'"]').first().click();
  await p.locator('[data-tab=groups]').click();await p.locator('[data-action=groups-section][data-view=friends]').click();
  await click('groups-find-friends');await click('groups-demo-friends');
  await p.waitForFunction(()=>WorkoutGroupsStore.get().friends.length===9);
  await click('share-inbox');
  const panel=p.locator('#modal-root .sheet'),back=()=>panel.locator('[aria-label=Back]').click();
  const wait=()=>p.waitForFunction(()=>!document.querySelector('.message-slide-copy')&&!WorkoutGestures.busy());
  await panel.evaluate(n=>Promise.allSettled(n.getAnimations().map(a=>a.finished)));
  const top=(await panel.boundingBox()).y;
  async function slide(action,dir,label){
   await action();
   await p.waitForFunction(()=>document.querySelector('.message-slide-copy'));
   const motion=await panel.evaluate(n=>{
    const a=n.querySelector('.sheet-content').getAnimations().find(a=>a.id==='message-slide');
    return [n.getAttribute('aria-label'),parseFloat(a.effect.getKeyframes()[0].translate),n.getBoundingClientRect().top,n.getAnimations().length];
   });
   assert.deepEqual(motion,[label,dir*390,top,0]);
   const separation=await p.evaluate(()=>document.querySelector('.message-slide-copy>.sheet').getBoundingClientRect().x-
    parseFloat(getComputedStyle(document.querySelector('#modal-root .sheet-content')).translate));
   assert(Math.abs(separation+dir*390)<1);
   await wait();
  }
  const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:555}]:[]});
  async function swipe(distance,cancel=false){
   await touch('touchStart',38);
   for(let i=1;i<=5;i++)await touch('touchMove',38+distance*i/5);
   if(distance>150&&!cancel){
    assert(await panel.evaluate(n=>parseFloat(n.querySelector('.sheet-content').style.translate)>150));
    const parent=await p.locator('.message-slide-copy>.sheet').boundingBox();
    assert(Math.abs(parent.x+parent.width-distance)<1);
    assert.equal(parent.y,top);
    assert(await p.locator('.message-slide-copy .sheet-heading [aria-label="Explain this screen"]').count()<=1);
    await p.screenshot({path:out+'/swipe-back.png'});
   }
   await touch(cancel?'touchCancel':'touchEnd');await wait();
  }
  await slide(()=>click('share-new-message'),1,'New message');
  const search=panel.locator('[data-friends-search]');
  await search.fill('ama');
  await slide(()=>panel.locator('.friend-open').click(),1,'Amara');
  await swipe(48);assert.equal(await panel.getAttribute('aria-label'),'Amara');
  await swipe(165,true);assert.equal(await panel.getAttribute('aria-label'),'Amara');
  await swipe(195);assert.equal(await search.inputValue(),'ama');
  await slide(()=>panel.locator('.friend-open').click(),1,'Amara');
  const draft=panel.locator('#friend-message-draft');await draft.fill('Still writing');
  await click('share-attachments');
  assert.equal(await p.locator('.message-slide-copy').count(),0);
  await slide(()=>panel.locator('dialog [data-kind=template]').click(),1,'Workout templates');
  await slide(()=>panel.locator('.attachment-choice').first().click(),1,'Review template');
  await slide(back,-1,'Workout templates');await slide(back,-1,'Amara');
  assert.equal(await draft.inputValue(),'Still writing');
  await click('share-attachments');await slide(()=>panel.locator('dialog [data-kind=weekly]').click(),1,'Weekly plans');
  await slide(()=>panel.locator('.attachment-choice').first().click(),1,'Review weekly plan');
  await swipe(150);assert.equal(await panel.getAttribute('aria-label'),'Weekly plans');
  await swipe(150);assert.equal(await draft.inputValue(),'Still writing');
  await click('share-attachments');await slide(()=>click('share-link'),1,'Web link');
  await slide(()=>p.keyboard.press('Escape'),-1,'Amara');
  await slide(back,-1,'New message');assert.equal(await search.inputValue(),'ama');
  await search.fill('');
  const scroller=panel.locator('.sheet-content');
  const y=await scroller.evaluate(n=>{n.scrollTop=140;return n.scrollTop;});assert(y>0);
  await slide(()=>panel.locator('.friend-open').filter({hasText:'Maya'}).click(),1,'Maya');
  await slide(back,-1,'New message');assert.equal(await scroller.evaluate(n=>n.scrollTop),y);
  await slide(back,-1,'Messages');
  await p.emulateMedia({reducedMotion:'reduce'});await click('share-new-message');
  await search.waitFor();assert.equal(await p.locator('.message-slide-copy').count(),0);
  await swipe(140);assert.equal(await panel.getAttribute('aria-label'),'Messages');
  assert.deepEqual(errors,[]);
  console.log('PASS Messages navigation, static sheet, forward and back, touch tracking, cancellation, search, scroll, draft and reduced motion');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
