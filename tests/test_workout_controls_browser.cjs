/* Quiet workout controls, anchored cards and effort annotations; disposable data. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/workout-controls-'),out=process.env.QA_OUT||tmp,base='http://127.0.0.1:18984';fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port','18984','--db',tmp+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await context.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',theme:'graphite',scheme:'light',anatomyBackgroundLoad:false,restTimer:false,rirEnabled:true,rpeEnabled:true,advancedSetMeasures:true,dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout']}}));});
  p=await context.newPage();p.setDefaultTimeout(12000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  await p.evaluate(async()=>{
   const exercises=['weight_reps','weighted_bodyweight','assisted_bodyweight','reps','duration','distance_duration'].map((measurement,i)=>{
    const lib=WorkoutStore.getState().exercises.find(e=>e.measurement===measurement);
    return {id:'controls-ex-'+i,exercise_id:lib.id,name:i===0?'Back Extension':lib.name,body_part:lib.body_part,category:lib.category,measurement,notes:'',rest_seconds:90,sets:[0,1,2,3].map(j=>({id:`controls-${i}-${j}`,type:['warmup','normal','drop','failure'][j],weight:12.5,reps:11,duration:60,distance:1,completed:false,effort:j===1?{scale:'rir',value:0}:j===2?{scale:'rpe',value:null,status:'uncertain'}:j===3?{scale:'rir',value:1}:null,target_effort:j===3?{scale:'rir',value:2}:null}))};
   });
   await WorkoutStore.save('session',{id:'controls-history',name:'Previous',status:'completed',notes:'',started_at:new Date(Date.now()-86400000).toISOString(),ended_at:new Date(Date.now()-86000000).toISOString(),exercises:exercises.map(e=>({...structuredClone(e),sets:e.sets.map(s=>({...s,completed:true}))}))});
   await WorkoutStore.save('session',{id:'controls-active',name:'Evening Workout',status:'active',notes:'',started_at:new Date().toISOString(),ended_at:null,exercises});await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),before=await records();
  await p.locator('[data-action=resume]').first().click();
  const first=p.locator('[data-exercise-card=controls-ex-0]'),set=i=>first.locator('.set-entry').nth(i),card=p.locator('#modal-root .quick-card');
  assert.equal(await p.locator('.exercise-tools [data-reorder-handle]').count(),0);assert.equal(await p.locator('.workout-edit').innerText(),'Edit');assert.equal(await p.locator('.with-rir-column').count(),4);
  assert.equal(await set(0).locator('.effort-tag').count(),0);assert.equal(await set(1).locator('.effort-tag').innerText(),'0');assert.equal(await set(2).locator('.effort-tag').innerText(),'RPE ?');assert.deepEqual(await set(3).locator('.effort-tag').allTextContents(),['1','Target RIR 2']);
  for(const e of await p.locator('.with-rir-column').all()){
   assert.deepEqual((await e.locator('.header > span').allTextContents()).slice(-3,-1),['Reps','RIR']);
   assert.equal(await e.locator('.set-entry .set-row > .set-effort').count(),4);
  }
  assert.equal(await p.locator('.set-table:not(.with-rir-column) .set-value-cell .set-effort').count(),8);
  await set(0).getByRole('button',{name:'Set 1: add RIR',exact:true}).click();
  const pad=p.locator('#workout-set-keypad'),key=k=>pad.locator('[data-key="'+k+'"]');
  assert(await pad.locator('[aria-label="RIR rating"]').isVisible());
  await p.keyboard.press('Escape');
  const geometry=await set(1).evaluate(e=>{const r=s=>e.querySelector(s).getBoundingClientRect(),badge=r('.effort-tag'),input=r('[data-set-field=reps]'),previous=r('.previous-set-value');return {badge,input,previous,line:parseFloat(getComputedStyle(e.querySelector('.previous-set-value')).lineHeight)};});
  assert(geometry.badge.left>=geometry.input.right);assert(geometry.previous.height<=geometry.line+1,'ordinary Previous value fits one line at 390px');
  await set(1).locator('.effort-tag').click();assert.equal(await key('custom').innerText(),'0');await p.keyboard.press('Escape');
  await p.screenshot({path:out+'/workout.png'});
  await p.locator('[data-action=editor-options]').click();assert(await card.isVisible());assert.equal(await card.locator('.sheet-grabber').count(),0);await card.locator('[data-action=reorder-exercises]').click();assert.equal(await p.locator('.exercise-tools [data-reorder-handle]').count(),6);assert.equal(await p.locator('.workout-edit').innerText(),'Done');await p.locator('.workout-edit').click();assert.equal(await p.locator('.exercise-tools [data-reorder-handle]').count(),0);
  await first.locator('[data-action=exercise-options]').click();await p.screenshot({path:out+'/exercise-menu.png'});await p.mouse.click(2,2);assert.equal(await card.count(),0);assert(await first.locator('[data-action=exercise-options]').evaluate(e=>e===document.activeElement));
  let layouts=0;
  for(const scheme of ['light','dark'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120}),scheme);
   assert(await set(3).evaluate(e=>{
    const row=e.querySelector('.set-row'),inputs=row.querySelector('[data-set-field=reps]').getBoundingClientRect(),effort=row.querySelector('.set-effort').getBoundingClientRect(),check=row.querySelector('.set-check').getBoundingClientRect();
    return inputs.right<=effort.left&&effort.right<=check.left&&check.right<=innerWidth;
   }),'RIR fits between Reps and completion');
   await set(3).locator('.set-number').click();assert.equal(await card.locator('[data-type=normal]').count(),0);
   const bounds=await card.evaluate(e=>{const b=e.getBoundingClientRect();return {left:b.left,top:b.top,right:b.right,bottom:b.bottom,overflow:e.scrollWidth>e.clientWidth+1};});
   assert(bounds.left>=11&&bounds.right<=width-11&&bounds.top>=11&&bounds.bottom<=833&&!bounds.overflow,JSON.stringify(bounds));
   await card.locator('button').first().focus();await p.keyboard.press('Shift+Tab');assert.equal(await p.evaluate(()=>document.activeElement.dataset.action),await card.locator('button:visible').last().getAttribute('data-action'));await p.keyboard.press('Tab');assert(await card.locator('button').first().evaluate(e=>e===document.activeElement));
   if(width===390)await p.screenshot({path:out+'/set-menu-'+scheme+'.png'});
   await p.keyboard.press('Escape');assert(await set(3).locator('.set-number').evaluate(e=>e===document.activeElement));layouts++;
  }
  // The keypad retains its invoking menu.
  await p.setViewportSize({width:390,height:844});await set(3).locator('.set-number').click();await card.locator('[data-action=set-execution]').click();assert(await p.locator('.set-pad-keys[data-mode=execution]').isVisible());await p.keyboard.press('Escape');assert(await card.isVisible());await p.keyboard.press('Escape');
  assert.equal(await records(),before);
  // Exercise ordering is explicit, cancellable and durable without touching sets.
  const normalize=es=>es.map(e=>({...e,muscle_attribution:e.muscle_attribution??null,sets:e.sets.map(s=>({...s,muscle_attribution:s.muscle_attribution??null}))}));
  const exercises=async()=>normalize(await p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.id==='controls-active').exercises)),original=await exercises();
  await p.locator('[data-action=editor-options]').click();await card.locator('[data-action=reorder-exercises]').click();
  const handle=p.locator('[data-exercise-card=controls-ex-2] [data-reorder-handle]');
  await handle.focus();await p.keyboard.press('Space');await p.keyboard.press('Home');await p.keyboard.press('Escape');assert.deepEqual(await exercises(),original);
  await context.setOffline(true);await handle.focus();await p.keyboard.press('Space');await p.keyboard.press('Home');await p.keyboard.press('Enter');
  await p.waitForFunction(()=>WorkoutStore.getState().sessions.find(s=>s.id==='controls-active').exercises[0].id==='controls-ex-2');
  const expected=[original[2],original[0],original[1],...original.slice(3)];assert.deepEqual(await exercises(),expected);
  await p.locator('.workout-edit').click();assert.equal(await p.locator('.exercise-tools [data-reorder-handle]').count(),0);
  await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-action=resume]').first().click();assert.deepEqual(await exercises(),expected);assert.equal(await p.locator('.exercise-tools [data-reorder-handle]').count(),0);
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions.find(s=>s.id==='controls-history'))),JSON.stringify(JSON.parse(before).find(s=>s.id==='controls-history')));assert.deepEqual(errors,[]);
  await set(0).getByRole('button',{name:'Set 1: add RIR',exact:true}).click();
  await key('rate-0').click();await key('next').click();
  await set(0).getByRole('button',{name:/logged effort: RIR 0/}).waitFor();
  await p.waitForFunction(()=>WorkoutStore.getState().sessions.find(s=>s.id==='controls-active').exercises.find(e=>e.id==='controls-ex-0').sets[0].effort?.value===0);
  // Both badges share the keypad and write only the selected field.
  const stored=async i=>(await exercises()).find(e=>e.id==='controls-ex-0').sets[i];
  await set(3).locator('.effort-target').click();
  assert.equal(await key('unsure').count(),0);
  await key('half').click();await key('next').click();
  assert.equal((await stored(3)).target_effort.value,2.5);assert.equal((await stored(3)).effort.value,1);
  await set(3).locator('.effort-rating').click();await key('unsure').click();await key('next').click();
  assert.equal((await stored(3)).effort.status,'uncertain');
  await set(3).locator('.effort-rating').click();await key('clear').click();
  await key('custom').click();await key('7').click();await key('apply-rir').click();await key('next').click();
  assert.equal((await stored(3)).effort.value,7);assert.equal((await stored(3)).reps,11);
  await set(2).locator('.effort-rating').click();assert(await pad.locator('[aria-label="RPE rating"]').isVisible());
  await key('effort').click();await key('next').click();assert.equal((await stored(2)).effort.scale,'rpe');
  await set(2).locator('.effort-rating').click();await key('effort').click();await key('rate-2').click();await key('next').click();
  assert.deepEqual((await stored(2)).effort,{scale:'rir',value:2});
  assert.deepEqual(errors,[]);
  await p.evaluate(()=>{const prefs=JSON.parse(localStorage.getItem('workout.settings'));prefs.rirEnabled=false;localStorage.setItem('workout.settings',JSON.stringify(prefs));});
  await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  await p.locator('[data-action=resume]').first().click();
  assert.equal(await p.locator('.with-rir-column').count(),0);
  assert.equal(await set(0).locator('.set-value-cell .effort-rating').innerText(),'0');
  fs.writeFileSync(out+'/results.json',JSON.stringify({passed:true,layouts,checks:['Edit and explicit reorder mode','no blank badges; zero/Unsure/targets preserved','dedicated RIR on four rep measurements, two timed layouts retained, offline zero RIR save','Previous fits one line','outside/Escape dismissal and focus restoration','focus trap includes Advanced','viewport fitting with expanded Advanced','nested editor returns to quick card','offline reorder and reload preserve all set values; history unchanged'],errors},null,2));console.log('PASS workout controls: '+layouts+' layouts, floating cards, focus, reorder visibility and all measurement annotations.');
 }catch(e){if(p){await p.screenshot({path:out+'/failure.png'}).catch(()=>{});fs.writeFileSync(out+'/failure.txt',await p.locator('body').innerText().catch(()=>''));}throw e;}finally{await browser?.close();server.kill();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
