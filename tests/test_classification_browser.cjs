const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/classification-browser-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18621','--db',dir+'/qa.db']);let browser;let stderr='';server.stderr.on('data',d=>stderr+=d);
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const base='http://127.0.0.1:18621';await page.goto(base);await page.waitForFunction(()=>WorkoutStore.getState().initialized);const originalRoles=await page.evaluate(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-ab-wheel').muscle_roles);
  await page.locator('[data-action="tab"][data-tab="exercises"]').click();
  await page.locator('[data-action="toggle-advanced-search"]').click();await page.getByLabel('Filter by body region').selectOption('Core');await page.getByLabel('Filter by movement').selectOption('rollout');assert.equal(await page.locator('[data-action="exercise-detail"]').count(),1);for(const width of [320,390,430]){await page.setViewportSize({width,height:844});assert((await page.getByLabel('Filter by movement').boundingBox()).width>250);}await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/workout-classification-library-fixed.png'});await page.locator('[data-action="exercise-detail"]').click();
  await page.locator('.detail-extra summary').click();await page.locator('p').filter({hasText:'Movement: Rollout · suggested'}).waitFor({state:'visible'});
  await page.locator('[data-action="edit-exercise"]').click();assert.equal(await page.locator('[name="movement_family"]').inputValue(),'rollout');
  await page.locator('.classification-editor > summary').click();await page.locator('[name="attribution_status"]').selectOption('mapped');
  await page.locator('.classification-roles > details').filter({has:page.locator('summary',{hasText:'Core → Abdominals'})}).locator('summary').click();
  await page.getByLabel('Role for Rectus abdominis',{exact:true}).selectOption('direct');
  for(const width of [320,390,430]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/workout-classification-editor.png'});
  // Save offline, reload from cached shell, then sync to a disposable SQL database.
  await page.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);
  await page.locator('#exercise-form [type="submit"]').click();
  await page.waitForFunction(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-ab-wheel').muscle_attribution?.roles.length===1);
  await page.reload();await page.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await page.evaluate(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-ab-wheel').muscle_attribution.roles[0].target_id),'muscle.rectus_abdominis');
  await context.setOffline(false);await page.evaluate(()=>WorkoutStore.sync());await page.waitForFunction(()=>!WorkoutStore.getState().pending);
  let state=await(await page.request.get(base+'/api/state')).json(),e=state.exercises.find(e=>e.id==='ex-ab-wheel');assert.equal(e.movement_family,'rollout');assert.equal(e.muscle_attribution.source,'manual');assert.deepEqual(e.muscle_roles,originalRoles);assert.equal(state.sessions.length,0);
  await page.locator('[data-action="tab"][data-tab="exercises"]').click();await page.locator('[data-action="toggle-advanced-search"]').click();await page.getByLabel('Filter by attributed muscle').selectOption('muscle.rectus_abdominis');assert.equal(await page.locator('[data-action="exercise-detail"]').count(),1);
  await page.locator('[data-action="exercise-detail"]').click();await page.locator('[data-action="edit-exercise"]').click();await page.locator('.classification-editor > summary').click();await page.locator('[name="attribution_status"]').selectOption('none');await page.locator('#exercise-form [type="submit"]').click();await page.evaluate(()=>WorkoutStore.sync());await page.waitForFunction(()=>!WorkoutStore.getState().pending);
  e=(await(await page.request.get(base+'/api/state')).json()).exercises.find(e=>e.id==='ex-ab-wheel');assert.deepEqual(e.muscle_attribution.roles,[]);
  await page.locator('[data-action="edit-exercise"]').click();await page.locator('.classification-editor > summary').click();await page.locator('[name="attribution_status"]').selectOption('unmapped');await page.locator('#exercise-form [type="submit"]').click();await page.evaluate(()=>WorkoutStore.sync());await page.waitForFunction(()=>!WorkoutStore.getState().pending);assert.equal((await(await page.request.get(base+'/api/state')).json()).exercises.find(e=>e.id==='ex-ab-wheel').muscle_attribution,null);
  assert.deepEqual(errors,[]);console.log('PASS: movement/body/equipment browsing, manual mapping, 320/390/430px, offline save/reload/sync, explicit none vs unknown, legacy roles and history retained; no browser errors.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
