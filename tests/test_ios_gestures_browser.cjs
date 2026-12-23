/* Real touch gestures with disposable workout records; no live accounts. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.WORKOUT_GESTURE_EVIDENCE||fs.mkdtempSync('/tmp/gesture-evidence-');fs.mkdirSync(out,{recursive:true});
 const dir=fs.mkdtempSync('/tmp/gesture-qa-'),base='http://127.0.0.1:18896';
 const server=spawn('python3',['-B','server.py','--port','18896','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'}),p=await c.newPage(),errors=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',scheme:'light',motion:'reduce',anatomyBackgroundLoad:false,rirEnabled:true}));});
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  await p.evaluate(async()=>{
   const lib=WorkoutStore.getState().exercises.find(e=>e.measurement==='weight_reps');
   const exercise={id:'gesture-ex',exercise_id:lib.id,name:'Gesture exercise',body_part:lib.body_part,category:lib.category,measurement:lib.measurement,notes:'',rest_seconds:90,sets:Array.from({length:12},(_,i)=>({id:'gesture-set-'+i,type:i===0?'warmup':'normal',weight:30+i,reps:8,completed:i===1,completed_at:i===1?new Date().toISOString():null,effort:null,target_effort:null,muscle_attribution:null,duration:null,distance:null}))};
   await WorkoutStore.save('session',{id:'gesture-workout',name:'Gesture QA',notes:'',status:'active',started_at:new Date(Date.now()-100000).toISOString(),ended_at:null,template_id:null,version:0,exercises:[exercise]});
   await WorkoutStore.save('template',{id:'gesture-template',name:'Gesture template',notes:'',folder:'',archived:false,pinned:false,version:0,exercises:[{...structuredClone(exercise),sets:exercise.sets.map(s=>({...s,completed:false,completed_at:null}))}]});
   await WorkoutStore.sync();
  });
  await p.locator('[data-action=resume]').first().click();
  const cdp=await c.newCDPSession(p);
  async function drag(locator,dx,dy,{cancel=false,hold=false,ratio=.65}={}){
   if(await locator.evaluate(e=>e.matches('[data-swipe-set]')))await locator.evaluate(e=>e.scrollIntoView({block:'center'}));else await locator.scrollIntoViewIfNeeded();await p.waitForTimeout(100);
   const b=await locator.boundingBox(),x=b.x+b.width*ratio,y=b.y+b.height/2;
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   for(let i=1;i<=8;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/8,y:y+dy*i/8}]});await p.waitForTimeout(20);}
   if(hold)return {x:x+dx,y:y+dy};
   await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});await p.waitForTimeout(240);
  }
  const row=i=>p.locator(`[data-set-entry="gesture-set-${i}"] [data-swipe-set]`);
  const records=()=>p.evaluate(()=>structuredClone(WorkoutStore.getState().sessions.find(s=>s.id==='gesture-workout')));
  const sets=async()=>(await records()).exercises[0].sets;
  const original=await sets();
  const offset=loc=>loc.evaluate(el=>parseFloat(el.style.getPropertyValue('--set-swipe-offset'))||0);
  assert.equal(await row(0).locator('button.set-swipe-delete').getAttribute('tabindex'),'-1');
  await drag(row(0),-60,0,{hold:true});assert.equal(await offset(row(0)),-60);assert.equal(await row(0).locator('button.set-swipe-delete').getAttribute('tabindex'),'-1');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(150);assert.equal(await offset(row(0)),-72);assert.deepEqual(await sets(),original);assert.equal(await p.locator('#modal-root .sheet').count(),0);
  await p.screenshot({path:out+'/swipe-light.png'});
  // Long swipes only reveal, reversals close, and a second row closes the first.
  await drag(row(0),65,0);assert.equal(await offset(row(0)),0);
  await drag(row(0),-180,0);assert.equal(await offset(row(0)),-72);assert.deepEqual(await sets(),original);
  await drag(row(1),-65,0);assert.equal(await offset(row(0)),0);assert.equal(await offset(row(1)),-72);
  assert.equal(await row(1).locator('.set-row').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(220, 239, 227)');
  await p.keyboard.press('Escape');assert.equal(await offset(row(1)),0);
  await drag(row(0),-20,0);assert.equal(await offset(row(0)),0);
  await drag(row(0),-60,0,{cancel:true});assert.equal(await offset(row(0)),0);assert.deepEqual(await sets(),original);
  // Vertical touch scroll is still native and cannot delete or open set options.
  await drag(row(3),0,-130);assert(await p.locator('.active-workout').evaluate(e=>e.scrollTop>0));assert.equal(await p.locator('.swipe-revealed').count(),0);assert.deepEqual(await sets(),original);
  await p.locator('.active-workout').evaluate(e=>e.scrollTo(0,0));await p.waitForTimeout(150);
  // Ordinary input, completion, options and keyboard deletion remain usable.
  const weight=row(0).locator('[data-set-field=weight]');await weight.fill('42');await weight.blur();await p.waitForTimeout(100);
  await row(0).locator('[data-action=toggle-set]').click();await p.waitForFunction(()=>WorkoutStore.getState().sessions.find(s=>s.id==='gesture-workout').exercises[0].sets[0].completed);
  assert(await p.locator('.rest-banner').isVisible());const restBefore=await p.evaluate(()=>localStorage.getItem('workout.rest'));
  await drag(row(2),-65,0);const deleteId='gesture-set-2';await row(2).locator('.set-swipe-delete').click();await p.waitForFunction(id=>!WorkoutStore.getState().sessions.find(s=>s.id==='gesture-workout').exercises[0].sets.some(s=>s.id===id),deleteId);
  assert.equal((await sets()).length,11);assert.deepEqual((await sets()).filter(s=>!['gesture-set-0','gesture-set-2'].includes(s.id)),original.filter(s=>!['gesture-set-0','gesture-set-2'].includes(s.id)));
  // A short header pull rebounds; a completed pull minimizes without finishing.
  const grabber=p.locator('.workout-collapse');await drag(grabber,0,30);assert(await p.locator('.editor').isVisible());
  await drag(grabber,0,170);assert.equal(await p.locator('.editor').count(),0);assert.equal((await records()).status,'active');assert.equal(await p.evaluate(()=>localStorage.getItem('workout.rest')),restBefore);
  await p.locator('[data-action=resume]').first().click();assert.equal((await sets())[0].weight,42);assert.equal((await sets()).length,11);
  // Invalid input blocks a gesture dismissal using the same validation as a tap.
  await row(0).locator('[data-set-field=reps]').fill('-1');await drag(grabber,0,170);assert(await p.locator('.editor').isVisible());await row(0).locator('[data-set-field=reps]').fill('8');await row(0).locator('[data-set-field=reps]').blur();
  // A failed local write also keeps the active editor open.
  await p.evaluate(()=>{window.originalSave=WorkoutStore.save;WorkoutStore.save=async()=>{throw Error('QA save failure');};});
  await row(0).locator('[data-set-field=weight]').fill('43');await row(0).locator('[data-set-field=weight]').blur();await p.waitForTimeout(150);await drag(grabber,0,170);assert(await p.locator('.editor').isVisible());
  await p.evaluate(()=>{WorkoutStore.save=window.originalSave;});await row(0).locator('[data-set-field=weight]').fill('44');await row(0).locator('[data-set-field=weight]').blur();await p.waitForTimeout(150);
  // Shared sheets follow Close, including nested return destinations.
  await row(0).locator('[data-action=set-options]').click();await drag(p.locator('.sheet-grabber'),0,25);assert.equal(await p.locator('#modal-root .sheet').count(),1);
  await drag(p.locator('.sheet-grabber'),0,150);assert.equal(await p.locator('#modal-root .sheet').count(),0);assert(await p.locator('.editor').isVisible());
  await p.locator('[data-action=add-exercises]').click();const beforeScroll=await p.locator('.sheet-content').evaluate(e=>e.scrollTop);await drag(p.locator('.sheet-content [data-action=pick-exercise]').nth(3),0,-150);assert.equal(await p.locator('#modal-root .sheet').count(),1);assert(await p.locator('.sheet-content').evaluate(e=>e.scrollTop)>beforeScroll);await p.locator('.sheet-grabber').click();
  // Responsive and colour checks, with the real deletion button exposed.
  for(const scheme of ['light','dark'])for(const width of [320,390,430]){
   await p.setViewportSize({width,height:844});await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:110}),scheme);await drag(row(0),-65,0,{ratio:.35});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await row(0).locator('.set-swipe-delete').evaluate(e=>Math.round(e.getBoundingClientRect().width)),72);
   assert(await row(0).locator('.set-swipe-delete').isVisible(),`${scheme}/${width} ${await offset(row(0))}`);await p.screenshot({path:out+`/row-${scheme}-${width}.png`});await p.keyboard.press('Escape');
  }
  await p.setViewportSize({width:390,height:844});
  // Offline deletion and minimized active workout survive a reload.
  await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing&&navigator.serviceWorker.controller);
  await c.setOffline(true);await drag(row(4),-65,0);await row(4).locator('.set-swipe-delete').click();await p.waitForTimeout(150);await drag(grabber,0,170);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-action=resume]').first().click();assert.equal((await records()).status,'active');assert(!(await sets()).some(s=>s.id==='gesture-set-4'));assert((await p.evaluate(()=>WorkoutStore.getState().pending))>0);
  // Menu deletion remains accessible without swiping.
  await row(3).locator('[data-action=set-options]').click();await p.locator('.sheet [data-action=delete-set]').focus();await p.keyboard.press('Enter');await p.waitForTimeout(150);assert(!(await sets()).some(s=>s.id==='gesture-set-3'));
  await c.setOffline(false);await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  // Mouse and normal animation use the same actions; touch multitouch cancels.
  await p.emulateMedia({reducedMotion:'no-preference'});await p.evaluate(()=>WorkoutMotion.configure('system'));
  await row(5).evaluate(e=>e.scrollIntoView({block:'center'}));await p.waitForTimeout(150);let b=await row(5).boundingBox();await p.mouse.move(b.x+b.width*.35,b.y+b.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width*.35-65,b.y+b.height/2,{steps:8});await p.mouse.up();await p.waitForTimeout(200);assert.equal(await offset(row(5)),-72);await p.keyboard.press('Escape');
  const held=await drag(row(5),-55,0,{hold:true,ratio:.35});await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:0,x:held.x,y:held.y},{id:1,x:held.x+30,y:held.y+30}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(200);assert.equal(await offset(row(5)),0);
  await drag(grabber,0,170);await p.locator('[data-action=resume]').first().waitFor();assert.equal((await records()).status,'active');
  // Open an existing template through the normal action dispatcher.
  async function action(name,id){await p.evaluate(({name,id})=>{const b=document.createElement('button');b.dataset.action=name;b.dataset.id=id;document.body.append(b);b.click();b.remove();},{name,id});}
  await action('edit-template','gesture-template');await row(0).waitFor();await drag(row(0),-65,0);await row(0).locator('.set-swipe-delete').click();await p.waitForFunction(()=>WorkoutStore.getState().templates.find(t=>t.id==='gesture-template').exercises[0].sets.length===11);
  assert(!(await p.evaluate(()=>WorkoutStore.getState().templates.find(t=>t.id==='gesture-template').exercises[0].sets)).some(s=>s.id==='gesture-set-0'));
  await p.locator('[data-action=save-editor]').click();
  const count=(await sets()).length;
  await p.evaluate(async()=>{const s=structuredClone(WorkoutStore.getState().sessions.find(s=>s.id==='gesture-workout'));await WorkoutStore.save('session',{...s,id:'gesture-history',status:'completed',ended_at:new Date().toISOString(),version:0});await WorkoutStore.sync();});
  await action('open-session','gesture-history');await p.locator('[data-action=history-options]').click();await drag(p.locator('.sheet-grabber'),0,150);await p.locator('.history-summary-sheet').waitFor();
  await drag(p.locator('.history-summary-sheet .sheet-grabber'),0,150);assert.equal(await p.locator('.history-summary-sheet').count(),0);await action('open-session','gesture-history');await p.locator('.history-summary-sheet').waitFor();
  await p.locator('[data-action=history-options]').click();await p.locator('[data-action=history-duration]').click();await p.locator('.sheet-grabber').click();assert(await p.locator('.editor-readonly').isVisible());assert.equal(await p.locator('[data-swipe-set],.set-swipe-delete').count(),0);assert.equal((await sets()).length,count);
  assert.deepEqual(errors,[]);console.log('PASS: real touch reveal, direct tracking, explicit deletion, reversal/cancel, single open row, vertical scroll, input/check/menu actions, minimize/resume with timers, validation/save guards, sheet drag/scroll, six layouts, offline deletion and resume.');
 }finally{server.kill();if(browser)await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,5000))]);fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
