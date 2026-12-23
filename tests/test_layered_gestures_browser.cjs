const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.WORKOUT_LAYER_EVIDENCE||fs.mkdtempSync('/tmp/layer-evidence-');fs.mkdirSync(out,{recursive:true});
 const dir=fs.mkdtempSync('/tmp/layer-qa-'),base='http://127.0.0.1:18897';
 const server=spawn('python3',['-B','server.py','--port','18897','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'}),p=await c.newPage(),errors=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',scheme:'light',motion:'reduce',anatomyBackgroundLoad:false,rirEnabled:true}));});
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  await p.evaluate(async()=>{const lib=WorkoutStore.getState().exercises.find(e=>e.measurement==='weight_reps');const ex={id:'layer-ex',exercise_id:lib.id,name:'Layer QA exercise',body_part:lib.body_part,category:lib.category,measurement:lib.measurement,notes:'',rest_seconds:90,sets:Array.from({length:15},(_,i)=>({id:'layer-set-'+i,type:'normal',weight:30+i,reps:8,completed:false,completed_at:null,effort:null,target_effort:null,muscle_attribution:null,duration:null,distance:null}))};await WorkoutStore.save('session',{id:'layer-workout',name:'Layer QA workout',status:'active',started_at:new Date().toISOString(),ended_at:null,template_id:null,notes:'',version:0,exercises:[ex]});await WorkoutStore.sync();});
  await p.locator('[data-action=tab][data-tab=exercises]').click();await p.locator('[data-search=library]').fill('');await p.evaluate(()=>scrollTo(0,600));await p.waitForTimeout(180);
  const origin=await p.evaluate(()=>({scroll:scrollY,bar:document.querySelector('.screen>.page-top').getBoundingClientRect().top,resume:document.querySelector('.active-bar').getBoundingClientRect().top}));assert(origin.scroll>=500);
  await p.screenshot({path:out+'/origin-exercises.png'});
  await p.locator('.active-bar').click();await p.locator('.editor').waitFor();await p.evaluate(()=>document.querySelector('.active-workout').scrollTop=420);await p.waitForTimeout(100);
  const editorScroll=await p.locator('.active-workout').evaluate(e=>e.scrollTop);assert(editorScroll>200);
  const cdp=await c.newCDPSession(p),grabber=()=>p.locator('#app .workout-collapse'),row=i=>p.locator(`#app [data-set-entry="layer-set-${i}"] [data-swipe-set]`);
  let finger;
  async function start(locator,ratio=.65){const b=await locator.boundingBox();finger={x:b.x+b.width*ratio,y:b.y+b.height/2};await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger]});return {...finger};}
  async function move(x,y){finger={x,y};await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[finger]});await p.waitForTimeout(50);}
  async function end(cancel=false){await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});await p.waitForTimeout(250);}
  const records=()=>p.evaluate(()=>structuredClone(WorkoutStore.getState().sessions.find(s=>s.id==='layer-workout')));
  const sets=async()=>(await records()).exercises[0].sets;
  const original=await sets();const sheetTop=await p.locator('.active-workout').evaluate(e=>e.getBoundingClientRect().y);
  let originPoint=await start(grabber());await move(originPoint.x,originPoint.y+80);await move(originPoint.x,originPoint.y+170);
  await p.locator('[data-gesture-background=workout]').waitFor();
  const held=await p.evaluate(()=>({y:document.querySelector('.active-workout').getBoundingClientRect().y,scroll:document.querySelector('.active-workout').scrollTop,underScroll:document.querySelector('.gesture-background').scrollTop,inert:document.querySelector('.gesture-background').inert,bar:document.querySelector('.gesture-background .screen>.page-top').getBoundingClientRect().top,title:document.querySelector('.gesture-background .page-title-large').textContent}));
  assert(Math.abs(held.y-sheetTop-170)<.1);assert.equal(held.scroll,editorScroll);assert.equal(held.underScroll,origin.scroll);assert.equal(held.bar,origin.bar);assert(held.inert);assert.match(held.title,/Exercises/);assert.equal(await p.locator('.gesture-background-floating .active-bar').evaluate(e=>e.getBoundingClientRect().top),origin.resume);assert.deepEqual(await sets(),original);
  await p.screenshot({path:out+'/held-reveal-170.png'});await p.waitForTimeout(300);assert(Math.abs(await p.locator('.active-workout').evaluate(e=>e.getBoundingClientRect().y)-sheetTop-170)<.1);
  // Reverse continuously, then release below the dismissal threshold.
  await move(originPoint.x,originPoint.y+55);assert(Math.abs(await p.locator('.active-workout').evaluate(e=>e.getBoundingClientRect().y)-sheetTop-55)<.1);await p.screenshot({path:out+'/reversed-reveal-55.png'});await end();
  assert.equal(await p.locator('.gesture-background,.active-workout').count(),2);assert(await p.locator('.editor').isVisible());assert.equal(await p.locator('.active-workout').evaluate(e=>e.scrollTop),editorScroll);
  originPoint=await start(grabber());await move(originPoint.x,originPoint.y+170);await end();assert.equal(await p.locator('.editor').count(),0);assert.equal(await p.evaluate(()=>scrollY),origin.scroll);assert.equal(await p.locator('[data-action=tab][data-tab=exercises]').getAttribute('aria-current'),'page');assert.equal((await records()).status,'active');
  await p.screenshot({path:out+'/returned-exercises.png'});await p.locator('.active-bar').click();
  // Short reveal parks. Continued swiping works from either the row or its trash button.
  async function rowStart(i,ratio=.9){await row(i).evaluate(e=>e.scrollIntoView({block:'center'}));await p.waitForTimeout(100);return start(row(i),ratio);}
  originPoint=await rowStart(0);await move(originPoint.x-70,originPoint.y);await end();assert.equal(await row(0).evaluate(e=>e.style.getPropertyValue('--set-swipe-offset')),'-72px');await p.waitForTimeout(1100);assert(await row(0).locator('.set-swipe-delete').isVisible());assert.deepEqual(await sets(),original);
  await p.screenshot({path:out+'/parked-delete.png'});
  originPoint=await start(row(0).locator('.set-swipe-delete'));await move(originPoint.x-100,originPoint.y);await move(originPoint.x-240,originPoint.y);assert(await row(0).evaluate(e=>e.classList.contains('swipe-armed')));assert.deepEqual(await sets(),original);await p.screenshot({path:out+'/armed-delete.png'});
  // Back out of an armed gesture without deleting, leaving the action parked.
  await move(originPoint.x-10,originPoint.y);await end();assert.equal((await sets()).length,15);assert.equal(await row(0).evaluate(e=>e.style.getPropertyValue('--set-swipe-offset')),'-72px');
  originPoint=await start(row(0).locator('.set-swipe-delete'));await move(originPoint.x-240,originPoint.y);await end();await row(0).waitFor({state:'detached'});assert.equal((await sets()).length,14);assert.deepEqual(await sets(),original.slice(1));
  // One uninterrupted swipe and pointer cancellation beyond the threshold.
  originPoint=await rowStart(1);await move(originPoint.x-140,originPoint.y);await move(originPoint.x-290,originPoint.y);await end(true);assert.equal((await sets()).length,14);
  await p.emulateMedia({reducedMotion:'no-preference'});await p.evaluate(()=>WorkoutMotion.configure('system'));assert.equal(await p.evaluate(()=>WorkoutMotion.reduced()),false);
  originPoint=await rowStart(1);await move(originPoint.x-140,originPoint.y);await move(originPoint.x-290,originPoint.y);await end();await row(1).waitFor({state:'detached'});assert.deepEqual(await sets(),original.slice(2));await p.emulateMedia({reducedMotion:'reduce'});

  // Failed local deletion restores exactly that set. The ordinary trash tap remains.
  await p.evaluate(()=>{window.originalSave=WorkoutStore.save;WorkoutStore.save=async()=>{throw Error('QA deletion failure');};});
  originPoint=await rowStart(2);await move(originPoint.x-290,originPoint.y);await end();assert(await row(2).isVisible());assert.deepEqual(await sets(),original.slice(2));assert.equal(await p.locator('.editor').getAttribute('inert'),null);
  await p.evaluate(()=>{WorkoutStore.save=window.originalSave;});originPoint=await rowStart(2);await move(originPoint.x-70,originPoint.y);await end();await row(2).locator('.set-swipe-delete').click();await row(2).waitFor({state:'detached'});assert.deepEqual(await sets(),original.slice(3));
  // Offline full-swipe persistence and origin selection survive the app's existing reload path.
  await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing&&navigator.serviceWorker.controller);await c.setOffline(true);
  originPoint=await rowStart(3);await move(originPoint.x-290,originPoint.y);await end();await row(3).waitFor({state:'detached'});
  await p.locator('[data-action=minimize-editor]').click();await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-action=resume]').first().click();assert(!(await sets()).some(s=>s.id==='layer-set-3'));assert((await records()).status==='active');
  // A root sheet reveals the editor; a nested sheet reveals its parent, not an empty layer.
  await p.locator('[data-action=finish-prompt]').click();originPoint=await start(p.locator('#modal-root .sheet-grabber'));await move(originPoint.x,originPoint.y+50);assert.equal(await p.locator('#modal-root .sheet').count(),1);await end(true);await p.locator('#modal-root [data-action=close-modal]').first().click();
  await p.locator('[data-action=minimize-editor]').click();await c.setOffline(false);await p.evaluate(()=>WorkoutStore.sync());
  await p.evaluate(async()=>{const s=structuredClone(WorkoutStore.getState().sessions.find(s=>s.id==='layer-workout'));await WorkoutStore.save('session',{...s,id:'layer-history',status:'completed',ended_at:new Date().toISOString(),exercises:s.exercises.map(ex=>({...ex,sets:ex.sets.map(set=>({...set,completed:true,completed_at:new Date().toISOString()}))})),version:0});await WorkoutStore.sync();const b=document.createElement('button');b.dataset.action='open-session';b.dataset.id='layer-history';document.body.append(b);b.click();b.remove();});
  await p.locator('#modal-root [data-action=history-options]').click();originPoint=await start(p.locator('#modal-root .sheet-grabber'));await move(originPoint.x,originPoint.y+60);assert(await p.locator('.gesture-background .history-summary-sheet').isVisible());assert(await p.locator('.gesture-background').evaluate(e=>e.inert));await p.screenshot({path:out+'/nested-sheet-reveal.png'});await move(originPoint.x,originPoint.y+150);await end();await p.locator('#modal-root .history-summary-sheet').waitFor();assert.equal(await p.locator('.gesture-background').count(),0);
  await p.locator('#modal-root [data-action=close-modal]').first().click();
  // The background reflows with phone widths; safe-area insets and cancellation remain aligned.
  for(const scheme of ['light','dark'])for(const width of [320,390,430]){
   await p.setViewportSize({width,height:844});await p.evaluate(scheme=>{const prefs={...WorkoutPreferences.get(),scheme,textSize:110};localStorage.setItem('workout.settings',JSON.stringify(prefs));WorkoutAppearance.apply(prefs);document.documentElement.style.setProperty('--safe-top','24px');document.documentElement.style.setProperty('--safe-bottom','20px');},scheme);
   await p.locator('[data-action=resume]').first().click();try{await p.locator('.editor').waitFor();}catch(error){await p.screenshot({path:out+`/failed-${scheme}-${width}.png`});console.log(await p.evaluate(()=>({text:document.body.innerText,modal:document.body.className,buttons:[...document.querySelectorAll('[data-action=resume]')].map(e=>e.outerHTML)})));throw error;}await p.evaluate(()=>scrollTo(0,250));await p.waitForTimeout(120);originPoint=await start(grabber());await move(originPoint.x,originPoint.y+140);
   assert(await p.locator('.gesture-background').evaluate(e=>e.scrollWidth<=innerWidth));assert.equal(await p.locator('.active-workout').evaluate(e=>Math.round(e.getBoundingClientRect().width)),width);
   await p.screenshot({path:out+`/reveal-${scheme}-${width}.png`});await end(true);assert.equal(await p.locator('.gesture-background,.active-workout').count(),2);await p.locator('[data-action=minimize-editor]').click();await p.locator('.editor').waitFor({state:'detached'});
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{document.documentElement.style.removeProperty('--safe-top');document.documentElement.style.removeProperty('--safe-bottom');});
  // A ready 3D view retains the same canvas rather than being rebuilt behind the drag.
  await p.locator('[data-action=tab][data-tab=start]').click();await p.evaluate(()=>WorkoutPlanningUI.setView('anatomy'));await p.waitForFunction(()=>document.querySelector('#anatomy-workspace-root')?.dataset.state==='ready');
  await p.evaluate(()=>window.keptCanvas=document.querySelector('#anatomy-workspace-root canvas'));
  await p.locator('.active-bar').click();originPoint=await start(grabber());await move(originPoint.x,originPoint.y+170);assert(await p.evaluate(()=>document.querySelector('.gesture-background canvas')===window.keptCanvas));await end();assert(await p.evaluate(()=>document.querySelector('#anatomy-workspace-root canvas')===window.keptCanvas));
  // Entering a workout before an optional viewer loads must not strand that viewer on return.
  const c2=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'}),p2=await c2.newPage();p2.setDefaultTimeout(15000);p2.on('pageerror',e=>errors.push(e.message));
  await p2.addInitScript(()=>localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',motion:'reduce',anatomy:true,anatomyBackgroundLoad:false})));
  let releaseViewer,intercepted=false;const viewerGate=new Promise(resolve=>releaseViewer=resolve);
  await p2.route('**/anatomy/releases/**/viewer.js',async route=>{intercepted=true;await viewerGate;await route.continue();});
  try{await p2.goto(base);await p2.waitForFunction(()=>WorkoutStore.getState().initialized);await p2.evaluate(()=>WorkoutPlanningUI.setView('anatomy'));for(let i=0;i<100&&!intercepted;i++)await p2.waitForTimeout(50);assert(intercepted);await p2.locator('.active-bar').click();releaseViewer();await p2.waitForTimeout(300);await p2.locator('[data-action=minimize-editor]').click();await p2.waitForFunction(()=>document.querySelector('#anatomy-workspace-root')?.dataset.state==='ready');}finally{releaseViewer();await c2.close();}
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,origin,held,layouts:6,viewerRetention:true,interruptedViewer:true,checks:'interactive reveal at held/reversed positions and scrolled editor; original tab/scroll restoration; parked, continued and full swipe; threshold reversal/cancel; exact row removal; failed-save restoration; tap deletion; offline reload; root/nested sheets',pageErrors:errors}));
 }finally{server.kill();if(browser)await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,5000))]);fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
