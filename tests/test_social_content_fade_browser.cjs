/* Real-frame Social soft blend, interruption and navigation boundaries. Disposable data only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/social-content-fade-'),out=process.env.QA_OUT||dir,port=18966,base='http://127.0.0.1:'+port;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port',String(port),'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'no-preference'}),p=await c.newPage(),errors=[],writes=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',anatomy:false,anatomyBackgroundLoad:false,theme:'graphite',scheme:'dark',motion:'system'}));});
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get()&&navigator.serviceWorker.controller);
  await p.evaluate(async()=>{await WorkoutGroupsStore.command('demo',{},[]);for(let i=0;i<7;i++)await WorkoutGroupsStore.command('group-save',{title:'Fade test group '+i},[]);});
  const records=()=>p.evaluate(()=>JSON.stringify([WorkoutGroupsStore.get(),WorkoutStore.getState().sessions,WorkoutStore.getState().templates,WorkoutPreferences.get().dashboard])),baseline=await records();
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  const settle=()=>p.waitForFunction(()=>!WorkoutMotion.tabBusy()&&!document.querySelector('.social-content-fade')&&!document.querySelector('#app>.screen>.groups-page')?.getAnimations().length);
  const choose=async view=>{await p.locator('.social-section[data-view='+view+']').click();await settle();};
  await p.locator('[data-tab=groups]').click();await settle();await p.waitForTimeout(260);await choose('activity');
  const sample=async(view,refresh=false)=>p.evaluate(async({view,refresh})=>{
   const root=()=>document.querySelector('#app>.screen>.groups-page'),header=()=>[...document.querySelectorAll('.social-header .header-actions button,.social-section')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height,+getComputedStyle(e).opacity,getComputedStyle(e).transform];});
   const original=header(),before=root().firstElementChild.getBoundingClientRect(),rows=[];let continuity=null;
   await WorkoutGroupsUI.handleAction('groups-section',{view});
   const first={opacity:+getComputedStyle(root()).opacity,selected:document.querySelector('.social-section[aria-current=page]').dataset.view,focused:document.activeElement?.dataset.view};
   const old=document.querySelector('.social-content-fade'),clone=old?.firstElementChild,anchor=clone?.firstElementChild.getBoundingClientRect();
   const inert=!!old?.inert&&!!clone?.inert,ids=old?.querySelectorAll('[id]').length||0,clip=old?.getBoundingClientRect(),headerBottom=document.querySelector('.social-header').getBoundingClientRect().bottom;
   const start=performance.now();
   while(performance.now()-start<360){
    await new Promise(requestAnimationFrame);const el=root(),out=document.querySelector('.social-content-fade')?.firstElementChild;
    rows.push({time:performance.now()-start,in:+getComputedStyle(el).opacity,out:out?+getComputedStyle(out).opacity:0,header:header(),transform:getComputedStyle(el).transform});
    if(refresh&&!continuity&&performance.now()-start>105){const before=+getComputedStyle(el).opacity,beforeTime=el.getAnimations()[0]?.currentTime,stamp=performance.now();await WorkoutGroupsUI.handleAction('groups-activity-more');continuity={before,beforeTime,after:+getComputedStyle(root()).opacity,elapsed:performance.now()-stamp,animations:root().getAnimations().map(a=>({time:a.currentTime,timing:a.effect.getTiming()}))};}
   }
   return {original,first,rows,continuity,inert,ids,anchorError:anchor?anchor.top-before.top:null,clipTop:clip?.top,headerBottom,finalInert:root().inert,overlays:document.querySelectorAll('.social-content-fade').length};
  },{view,refresh});
  const samples=[];
  for(const [view,refresh] of [['friends',false],['groups',false],['activity',true]]){
   const r=await sample(view,refresh);samples.push(r);assert.equal(r.first.selected,view);assert.equal(r.first.focused,view);assert(r.first.opacity<.05);assert(r.inert);assert.equal(r.ids,0);assert(Math.abs(r.anchorError)<1);assert(r.clipTop>=r.headerBottom-1);
   assert(r.rows.some(x=>x.out>0&&x.out<.95));assert(r.rows.some(x=>x.in>0&&x.in<.95));assert(r.rows.some(x=>x.in>.2&&x.out>.2),'views overlap through the handoff');assert(r.rows.every(x=>x.in+x.out>=.93),'no empty/dark phase');assert(r.rows.every(x=>x.out+x.in*(1-x.out)>=.70),'visible content remains throughout the blend');assert(r.rows.every(x=>x.transform==='none'));
   for(const row of r.rows)assert.deepEqual(row.header,r.original,'header must stay stationary and fully visible');
   assert.equal(r.rows.at(-1).in,1);assert.equal(r.overlays,0);assert.equal(r.finalInert,false);if(r.continuity){const q=r.continuity;assert(q.after>=q.before-.02,JSON.stringify(q));assert(q.animations.length===1);assert(Math.abs(q.animations[0].time-q.beforeTime-q.elapsed)<25,'refresh must continue the original clock: '+JSON.stringify(q));}
  }
  // Rapid requests do not queue, flash old text back in, or leave invisible blockers.
  const rapid=await p.evaluate(async()=>{const steps=[];for(const [view,delay] of [['friends',28],['groups',28],['activity',90],['friends',0]]){await WorkoutGroupsUI.handleAction('groups-section',{view});steps.push({view,selected:document.querySelector('.social-section[aria-current=page]').dataset.view,count:document.querySelectorAll('.social-content-fade').length});if(delay)await new Promise(r=>setTimeout(r,delay));}await new Promise(r=>setTimeout(r,330));return {steps,selected:document.querySelector('.social-section[aria-current=page]').dataset.view,opacity:+getComputedStyle(document.querySelector('#app>.screen>.groups-page')).opacity,count:document.querySelectorAll('.social-content-fade').length};});
  assert(rapid.steps.every(s=>s.view===s.selected&&s.count<=1));assert.equal(rapid.selected,'friends');assert.equal(rapid.opacity,1);assert.equal(rapid.count,0);
  // An ordinary refresh after completion must not replay the animation.
  await p.evaluate(()=>WorkoutGroupsUI.handleAction('groups-activity-more'));assert.equal(await p.locator('.social-content-fade').count(),0);assert.equal(await p.locator('#app>.screen>.groups-page').evaluate(e=>e.getAnimations().length),0);
  await choose('groups');await p.evaluate(()=>scrollTo(0,350));await p.waitForTimeout(50);const scrolled=await sample('friends');assert(Math.abs(scrolled.anchorError)<1);assert.equal(scrolled.overlays,0);assert.equal(await p.evaluate(()=>scrollY),0);
  // Modal and main-tab navigation take over immediately and remove the old picture.
  await p.evaluate(async()=>{await WorkoutGroupsUI.handleAction('groups-section',{view:'activity'});document.querySelector('.activity-heading [data-action=groups-share-pick]').click();});await p.locator('#modal-root .sheet').waitFor();assert.equal(await p.locator('.social-content-fade').count(),0);await p.locator('#modal-root [data-action=close-modal]').last().click();await p.locator('#modal-root .sheet').waitFor({state:'detached'});
  await p.evaluate(async()=>{await WorkoutGroupsUI.handleAction('groups-section',{view:'activity'});document.querySelector('.bottom-nav [data-tab=exercises]').click();});await p.waitForFunction(()=>!WorkoutMotion.tabBusy()&&document.querySelector('.bottom-nav [data-tab=exercises][aria-current=page]')).catch(async error=>{fs.writeFileSync(path.join(out,'navigation-failure.json'),JSON.stringify(await p.evaluate(()=>({nav:document.querySelector('.bottom-nav')?.outerHTML,modal:document.querySelector('#modal-root')?.innerText,tab:WorkoutMotion.tabState(),overlays:document.querySelectorAll('.social-content-fade').length})),null,2));throw error;});assert.equal(await p.locator('.social-content-fade').count(),0);
  await p.locator('[data-tab=groups]').click();await settle();await p.waitForTimeout(240);
  await p.evaluate(()=>WorkoutGroupsUI.handleAction('groups-section',{view:'friends'}));await p.setViewportSize({width:430,height:932});await settle();assert.equal(await p.locator('.social-content-fade').count(),0);
  // Both accessibility settings bypass the content fade; changing OS setting cancels it.
  await p.evaluate(()=>WorkoutGroupsUI.handleAction('groups-section',{view:'groups'}));await p.emulateMedia({reducedMotion:'reduce'});await settle();
  const noFade=async view=>{await p.evaluate(view=>WorkoutGroupsUI.handleAction('groups-section',{view}),view);assert.equal(await p.locator('.social-content-fade').count(),0);assert.equal(await p.locator('#app>.screen>.groups-page').evaluate(e=>getComputedStyle(e).opacity),'1');};
  await noFade('activity');await p.emulateMedia({reducedMotion:'no-preference'});
  await p.evaluate(()=>{const v=WorkoutPreferences.get();v.motion='reduce';localStorage.setItem('workout.settings',JSON.stringify(v));document.dispatchEvent(new Event('workout-preferences-changed'));});await noFade('friends');
  await p.evaluate(()=>{const v=WorkoutPreferences.get();v.motion='system';localStorage.setItem('workout.settings',JSON.stringify(v));document.dispatchEvent(new Event('workout-preferences-changed'));});
  let layouts=0;
  for(const scheme of ['light','dark'])for(const width of [320,390,430,960])for(const textSize of [100,120]){
   await p.setViewportSize({width,height:844});await p.evaluate(v=>{const pref={...WorkoutPreferences.get(),...v};localStorage.setItem('workout.settings',JSON.stringify(pref));WorkoutAppearance.apply(pref);}, {scheme,textSize});
   await choose('groups');await choose('friends');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await p.locator('.social-content-fade').count(),0);layouts++;
   if(width===390&&textSize===100)await p.screenshot({path:path.join(out,'social-fade-'+scheme+'.png')});
  }
  await c.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-tab=groups]').click();await settle();await p.waitForTimeout(260);await choose('activity');await choose('friends');
  assert.equal(await records(),baseline);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  const result={passed:true,layouts,frameSamples:samples.reduce((n,r)=>n+r.rows.length,0),opacityOnly:true,softOverlap:true,noEmptyPhase:true,headerStationary:true,latestTapWins:true,refreshContinuity:true,scrolledSource:true,modalAndMainTabInterrupt:true,reducedMotion:true,offline:true,recordsPreserved:true,writes,errors};fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(result,null,2));fs.writeFileSync(path.join(out,'frames.json'),JSON.stringify({samples,rapid,scrolled},null,2));console.log(JSON.stringify(result));
 }finally{await browser?.close();server.kill('SIGKILL');fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
