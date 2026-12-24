const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const fs = require('node:fs');
const {once} = require('node:events');
const path = require('node:path');
const {chromium} = require('playwright');

(async () => {
 const dir = fs.mkdtempSync('/tmp/workout-page-slides-');
 const server = spawn('python3', ['-B','server.py','--port','18987','--db',path.join(dir,'qa.db')],
  {cwd:path.resolve(__dirname,'..'),stdio:['ignore','pipe','ignore']});
 let browser;
 try {
  await once(server.stdout,'data');
  browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const p = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const errors = [];
  p.on('pageerror', error => errors.push(error.message));
  await p.goto('http://127.0.0.1:18987');
  await p.waitForFunction(()=>window.WorkoutGroupsStore?.get()&&!document.getElementById('app-launch'));
  await p.evaluate(async()=>{
   await WorkoutStore.save('session',{id:'page-slides-active',name:'Navigation fixture',status:'active',
    started_at:new Date().toISOString(),ended_at:null,template_id:null,notes:'',version:0,exercises:[]});
   await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const click = action => p.locator('[data-action="'+action+'"]').first().click();
  const settled = () => p.waitForFunction(()=>!document.documentElement.dataset.pageSlide&&!WorkoutMotion.tabBusy());
  async function slide(control,back,fixed,fromSheet=false) {
   await settled();
   await control.evaluate(button=>button.click());
   const name = back?'page-enter-left':'page-enter-right';
   await p.waitForFunction(name=>{
    const a=document.getAnimations().find(a=>a.animationName===name);
    return a?.currentTime>15&&a.currentTime<230;
   },name);
   const observed = await p.evaluate(name=>{
    const animation=document.getAnimations().find(a=>a.animationName===name);
    const root=document.documentElement;
    const x=which=>new DOMMatrix(getComputedStyle(root,'::view-transition-'+which+'(root)').transform).m41;
    return {duration:animation?.effect.getTiming().duration,offset:x('new')-x('old'),width:innerWidth,
     nav:getComputedStyle(document.querySelector('.bottom-nav')).viewTransitionName,
     resume:getComputedStyle(document.querySelector('.active-bar')).viewTransitionName,
     fixed:document.documentElement.hasAttribute('data-page-fixed'),
     old:getComputedStyle(document.documentElement,'::view-transition-old(root)').animationName};
   },name);
   assert.equal(observed.duration,300);
   assert.equal(observed.old,fromSheet?'none':back?'page-leave-right':'page-leave-left');
   assert.equal(observed.fixed,fixed);
   if(fromSheet)assert(observed.offset>0&&observed.offset<observed.width);
   else assert(Math.abs(observed.offset-(back?-1:1)*observed.width)<1,'pages stay one viewport apart');
   if(fixed){assert.equal(observed.nav,'workout-nav');assert.equal(observed.resume,'workout-resume');}
   await settled();
  }
  await p.locator('[data-tab=groups]').click();
  await p.locator('[data-action=groups-section][data-view=friends]').click();
  await click('groups-find-friends'); await click('groups-demo-friends');
  const jess=p.locator('.friends-contacts .friend-open').filter({hasText:'Jess'});
  await p.waitForFunction(()=>WorkoutGroupsStore.get().friends.length===9&&!document.querySelector('#modal-root .sheet'));
  await jess.evaluate(e=>e.scrollIntoView({block:'center'})); const scroll=await p.evaluate(()=>scrollY);
  await jess.click();await p.locator('.shared-profile-window').waitFor();
  assert.equal(await p.locator('.friend-profile-name').innerText(),'Jess');
  await click('groups-person-back');await p.locator('.shared-profile-window').waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>scrollY),scroll);
  await jess.click();
  const grip=p.locator('.shared-profile-window .sheet-grabber');
  await grip.evaluate(el=>Promise.allSettled(el.closest('.sheet').getAnimations().map(a=>a.finished)));
  const box=await grip.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+450,{steps:12});await p.mouse.up();
  await grip.waitFor({state:'detached'});assert(await jess.evaluate(el=>el===document.activeElement));
  await p.locator('[data-action=groups-section][data-view=groups]').click();
  const group=p.locator('[data-action=groups-open]').first();
  await slide(group,false,true);
  await click('groups-description');
  assert.equal(await p.locator('html[data-page-slide]').count(),0);
  await slide(p.locator('[data-action=groups-back]'),true,true);
  await p.emulateMedia({reducedMotion:'reduce'});
  await group.click(); await p.locator('.group-forum').waitFor();
  assert.equal(await p.locator('html[data-page-slide]').count(),0);
  await click('groups-back');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.locator('[data-action=groups-section][data-view=friends]').click();
  // Observe actual vertical keyframes, presented browser snapshots and the
  // horizontal Web Animations fallback. A skipped snapshot never reaches ready.
  await p.evaluate(()=>{
   const native=document.startViewTransition.bind(document),animate=Element.prototype.animate;
   window.sheetTrace={entries:0,exits:0,slides:0};
   window.enableSnapshotTest=enabled=>{
    document.startViewTransition=enabled?callback=>{
     const transition=native(callback);
     transition.ready.then(()=>sheetTrace.slides++,()=>{});
     return transition;
    }:undefined;
   };
   Element.prototype.animate=function(frames,options){
    const animation=animate.call(this,frames,options);
    if(frames.some(frame=>String(frame.translate).includes('vw')))sheetTrace.slides++;
    if(this.matches('.sheet')&&frames[0].transform&&frames.at(-1).transform){
     const offset=frame=>new DOMMatrix(frame.transform==='none'?undefined:frame.transform).m42;
     const distance=offset(frames.at(-1))-offset(frames[0]);
     if(distance < -1)sheetTrace.entries++;
     if(distance > 1)sheetTrace.exits++;
    }
    return animation;
   };
  });
  const panel=p.locator('#modal-root .sheet');
  async function checkSheet(open,title,back){
   const before=await p.evaluate(()=>({...sheetTrace}));
   await open();
   await p.getByRole('dialog',{name:title,exact:true}).waitFor();
   await panel.evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
   await back();
   await panel.waitFor({state:'detached'});
   const after=await p.evaluate(()=>({...sheetTrace}));
   assert(after.entries>before.entries,title+' rises');
   assert(after.exits>before.exits,title+' dismisses down');
   assert.equal(after.slides,before.slides,title+' keeps the viewport stationary');
  }
  const close=()=>p.getByRole('button',{name:'Close sheet',exact:true}).click();
  for(const native of [true,false]){
   await p.evaluate(enabled=>enableSnapshotTest(enabled),native);
   await checkSheet(()=>jess.click(),'Shared profile',()=>click('groups-person-back'));
   await p.locator('[data-action=groups-section][data-view=activity]').click();
   const author=p.locator('.friend-activity-author[data-action=groups-person]').first();
   await checkSheet(()=>author.click(),'Shared profile',close);
   await p.locator('[data-action=groups-section][data-view=friends]').click();
   await checkSheet(()=>click('share-inbox'),'Messages',close);
   await checkSheet(()=>p.getByRole('button',{name:'Message Jess',exact:true}).first().click(),'Jess',
    ()=>panel.locator('[data-action=close-modal]').filter({hasText:'Back'}).click());
   // A future caller mistakenly nominates an ordinary sheet as a page.
   // Wait for the real inbox render inside the nominated update.
   await checkSheet(()=>p.evaluate(()=>WorkoutMotion.navigatePage(1,()=>new Promise(resolve=>{
    const root=document.getElementById('modal-root');
    const observer=new MutationObserver(()=>{if(root.querySelector('.sheet')){observer.disconnect();resolve();}});
    observer.observe(root,{childList:true,subtree:true});
    document.querySelector('[data-action=share-inbox]').click();
   }),()=>document.querySelector('#modal-root .sheet')?.getAttribute('aria-label'))),'Messages',close);
   await click('settings');
   const section=p.locator('[data-action=settings-section]').first();
   const title=await panel.getAttribute('aria-label');
   await section.click();
   await p.locator('[data-action=settings-back]').first().click();
   assert.equal(await panel.getAttribute('aria-label'),title);
   await p.locator('[data-action=settings-close]').last().click();
   await panel.waitFor({state:'detached'});
   await click('resume');
   await p.locator('.active-workout').waitFor();
   await checkSheet(()=>click('add-exercises'),'Choose exercises',close);
   await click('minimize-editor');
   await p.locator('.active-workout').waitFor({state:'detached'});
   assert.equal(await p.evaluate(()=>sheetTrace.slides),0);
  }
  assert.deepEqual(errors,[]);
  console.log('Full profile rise, drag and downward dismissal, group page slides, stationary Messages, Settings and exercise-picker backgrounds, vertical sheet entry/exit, snapshot and fallback guards, scroll return and Reduce Motion passed.');
 } finally {
  await browser?.close();
  server.kill();
  fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
