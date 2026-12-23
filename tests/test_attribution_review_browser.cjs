const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/attribution-browser-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18559','--db',dir+'/qa.db']);let browser;let stderr='';server.stderr.on('data',d=>stderr+=d);
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:18559';
  await page.goto(base);await page.waitForFunction(()=>WorkoutStore.getState().initialized);
  await page.evaluate(async()=>{
   const all=WorkoutStore.getState().exercises,at=new Date(Date.now()-86400000).toISOString(),ids=['ex-leg-press','ex-back-extension','ex-incline-bench-press-dumbbell'];
   const exercises=ids.map((id,i)=>{const e=all.find(x=>x.id===id);return {id:'instance-'+i,exercise_id:id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:90,superset_id:null,sets:[{id:'set-'+i,type:'normal',weight:20,reps:10,duration:null,distance:null,completed:true,completed_at:at}]};});
   await WorkoutStore.save('session',{id:'review-fixture',name:'Attribution test',started_at:at,ended_at:at,status:'completed',template_id:null,notes:'',exercises,version:0});
   const protectedEx=all.find(x=>x.id==='ex-leg-curl');await WorkoutStore.save('exercise',{...protectedEx,muscle_attribution:{catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.0.0',source:'manual',roles:[]}});
   await WorkoutStore.sync();
  });await page.waitForFunction(()=>!WorkoutStore.getState().pending);
  const before=await page.evaluate(()=>structuredClone(WorkoutStore.getState()));
  await page.locator('[data-action="tab"][data-tab="exercises"]').click();await page.locator('[data-action="review-attributions"]').click();
  assert.equal(await page.locator('[data-attribution-scope]').inputValue(),'recent');assert.equal(await page.locator('[data-attribution-card]').count(),3);assert.equal(await page.locator('[data-attribution-select]:checked').count(),0);
  assert(await page.locator('[data-action="apply-attributions"]').isDisabled());assert.equal(await page.locator('[data-attribution-card="ex-back-extension"] [data-attribution-select]').count(),0);
  assert((await page.locator('[data-attribution-card="ex-incline-bench-press-dumbbell"]').innerText()).includes('region unspecified'));
  for(const width of [320,390,430]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/workout-attribution-review.png'});await page.locator('[data-attribution-card="ex-incline-bench-press-dumbbell"] .attribution-evidence > summary').click();await page.locator('[data-attribution-card="ex-incline-bench-press-dumbbell"]').scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/workout-attribution-proposal.png'});
  await page.locator('[data-attribution-select="ex-leg-press"]').check();
  await page.locator('[data-attribution-scope]').selectOption('ready');assert.equal(await page.locator('[data-attribution-card="ex-leg-curl"]').count(),0);assert.equal(await page.locator('[data-attribution-select="ex-leg-press"]').isChecked(),true);
  await page.locator('[data-attribution-query]').fill('Incline Bench Press (Dumbbell)');await page.locator('[data-attribution-select="ex-incline-bench-press-dumbbell"]').check();
  await page.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);
  await page.locator('[data-action="apply-attributions"]').click();await page.waitForFunction(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-leg-press').muscle_attribution?.source==='reviewed_proposal');
  let saved=await page.evaluate(()=>WorkoutStore.getState());assert.deepEqual(saved.sessions,before.sessions);assert.deepEqual(saved.exercises.find(e=>e.id==='ex-leg-press').muscle_roles,before.exercises.find(e=>e.id==='ex-leg-press').muscle_roles);
  await context.setOffline(false);await page.evaluate(()=>WorkoutStore.sync());await page.waitForFunction(()=>!WorkoutStore.getState().pending);
  let remote=await(await page.request.get(base+'/api/state')).json();assert.equal(remote.exercises.find(e=>e.id==='ex-leg-press').muscle_attribution.source,'reviewed_proposal');
  await page.locator('[data-action="undo-attributions"]').click();await page.waitForFunction(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-leg-press').muscle_attribution===null);await page.evaluate(()=>WorkoutStore.sync());await page.waitForFunction(()=>!WorkoutStore.getState().pending);
  await page.locator('[data-attribution-query]').fill('Leg Press');await page.locator('[data-attribution-select="ex-leg-press"]').check();await context.setOffline(true);await page.locator('[data-action="apply-attributions"]').click();await page.waitForFunction(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-leg-press').muscle_attribution?.source==='reviewed_proposal');
  await page.reload();await page.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await page.evaluate(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-leg-press').muscle_attribution.source),'reviewed_proposal');
  await context.setOffline(false);await page.evaluate(()=>WorkoutStore.sync());await page.waitForFunction(()=>!WorkoutStore.getState().pending);
  // Editing ordinary metadata preserves the reviewed mapping; changing roles marks it manual.
  await page.locator('[data-action="tab"][data-tab="exercises"]').click();await page.locator('[data-action="exercise-detail"][data-id="ex-leg-press"]').click();await page.locator('[data-action="edit-exercise"]').click();await page.locator('[name="notes"]').fill('QA note');await page.locator('#exercise-form [type="submit"]').click();await page.evaluate(()=>WorkoutStore.sync());await page.waitForFunction(()=>!WorkoutStore.getState().pending);assert.equal(await page.evaluate(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-leg-press').muscle_attribution.source),'reviewed_proposal');
  await page.locator('[data-action="edit-exercise"]').click();await page.locator('.classification-editor > summary').click();await page.getByLabel('Role for Hip adductors',{exact:true}).selectOption('direct');await page.locator('#exercise-form [type="submit"]').click();await page.evaluate(()=>WorkoutStore.sync());await page.waitForFunction(()=>!WorkoutStore.getState().pending);assert.equal(await page.evaluate(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-leg-press').muscle_attribution.source),'manual');
  await page.locator('[data-action="close-modal"]').click();await page.locator('[data-action="review-attributions"]').click();await page.locator('[data-attribution-card="ex-back-extension"] [data-action="attribution-edit"]').click();await page.locator('[name="notes"]').fill('Technique varies');await page.locator('#exercise-form [type="submit"]').click();await page.locator('[data-attribution-scope]').waitFor();
  // A record changed after selection must be rejected, preserving the newer manual choice.
  await page.locator('[data-attribution-select="ex-incline-bench-press-dumbbell"]').check();await page.evaluate(async()=>{const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-incline-bench-press-dumbbell');await WorkoutStore.save('exercise',{...e,muscle_attribution:{catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.0.0',source:'manual',roles:[]}});});
  await page.locator('[data-action="apply-attributions"]').click();await page.getByText('An exercise changed after you selected it. Reopen the review list before applying.',{exact:true}).waitFor();assert.deepEqual(await page.evaluate(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-incline-bench-press-dumbbell').muscle_attribution.roles),[]);
  assert.deepEqual(errors,[]);console.log('PASS: recent priority, deferred execution, protected none/manual, explicit selection across lists, offline apply/reopen/sync, provenance, post-sync undo, conflict guard, manual editing return, history untouched, 320/390/430px; no browser errors.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
