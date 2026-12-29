const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/classification-browser-');
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','0','--db',dir+'/qa.db']);
 let browser,page,stderr='';server.stderr.on('data',d=>stderr+=d);
 try{
  const address=await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)))});
  const base=String(address).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),errors=[];
  page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
  const ready=()=>page.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  const sync=async()=>{
   await page.evaluate(()=>WorkoutStore.sync());
   await page.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  };
  const record=()=>page.evaluate(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-ab-wheel'));
  const persisted=async()=>{
   const state=await(await page.request.get(base+'/api/state')).json();
   assert.equal(state.sessions.length,0);
   return state.exercises.find(e=>e.id==='ex-ab-wheel');
  };
  const openFilters=async()=>{
   await page.locator('[data-action="tab"][data-tab="exercises"]').click();
   await page.locator('#app [data-action="library-filters"]').click();
   await page.getByLabel('Filter by movement').waitFor({state:'visible'});
  };
  const openExercise=async()=>{
   const rows=page.locator('[data-action="exercise-detail"]');
   assert.equal(await rows.count(),1);
   assert.equal(await rows.getAttribute('data-id'),'ex-ab-wheel');
   await rows.click();
  };
  const movement=page.locator('#exercise-form [name="movement_family"]');
  const edit=async()=>{
   await page.getByRole('button',{name:'Edit',exact:true}).click();
   assert.equal(await movement.inputValue(),'rollout');
   await page.locator('.classification-editor > summary').click();
  };
  const status=page.locator('#exercise-form [name="attribution_status"]');
  const save=async()=>{
   await page.locator('#exercise-form [type="submit"]').click();
   await page.locator('#exercise-form').waitFor({state:'hidden'});
  };
  await page.goto(base);await ready();await sync();
  const originalRoles=(await record()).muscle_roles;
  await openFilters();
  await page.getByLabel('Filter by body region').selectOption('Core');
  await page.getByLabel('Filter by equipment').selectOption('Bodyweight');
  await page.getByLabel('Filter by movement').selectOption('rollout');
  for(const width of [320,390,430]){
   await page.setViewportSize({width,height:844});
   assert((await page.getByLabel('Filter by movement').boundingBox()).width>250);
  }
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:dir+'/library.png'});
  await openExercise();
  await page.locator('[data-exercise-about] p').filter({hasText:'Rollout · suggested'}).waitFor({state:'visible'});
  await edit();
  assert.equal(await status.inputValue(),'unmapped');
  await status.selectOption('mapped');
  await page.locator('.classification-roles > details').filter({has:page.locator('summary',{hasText:'Core → Abdominals'})}).locator('summary').click();
  await page.getByLabel('Role for Rectus abdominis',{exact:true}).selectOption('direct');
  for(const width of [320,390,430]){
   await page.setViewportSize({width,height:844});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:dir+'/editor.png'});

  // Confirm the suggested movement and assign a target with the server unreachable.
  await context.setOffline(true);await save();
  await page.waitForFunction(()=>WorkoutStore.getState().pending&&WorkoutStore.getState().exercises.find(e=>e.id==='ex-ab-wheel').muscle_attribution?.roles.length===1);
  await page.reload();await ready();
  const roles=[{target_id:'muscle.rectus_abdominis',role:'direct'}];
  const offline=await record();
  assert.deepEqual(offline.muscle_attribution.roles,roles);
  assert.equal(offline.movement_family,'rollout');
  assert(await page.evaluate(()=>WorkoutStore.getState().pending));
  await context.setOffline(false);await sync();
  let e=await persisted();
  assert.equal(e.movement_family,'rollout');assert.equal(e.muscle_attribution.source,'manual');
  assert.deepEqual(e.muscle_attribution.roles,roles);assert.deepEqual(e.muscle_roles,originalRoles);
  await openFilters();
  await page.getByLabel('Filter by attributed muscle').selectOption('muscle.rectus_abdominis');
  await openExercise();await edit();
  assert.equal(await status.inputValue(),'mapped');
  await status.selectOption('none');await save();await sync();
  e=await persisted();assert.deepEqual(e.muscle_attribution.roles,[]);
  await edit();
  assert.equal(await status.inputValue(),'none');
  await status.selectOption('unmapped');
  await movement.selectOption('');
  await save();await sync();
  e=await persisted();
  assert.equal(e.muscle_attribution,null);
  assert.equal(e.movement_family,null);
  assert.deepEqual(e.muscle_roles,originalRoles);
  await page.reload();await ready();
  assert.deepEqual(await page.evaluate(()=>WorkoutClassification.movement(WorkoutStore.getState().exercises.find(e=>e.id==='ex-ab-wheel'))),{source:'saved',id:null});
  assert.deepEqual(errors,[]);
  console.log('PASS movement, body and equipment filters, manual mapping, 320/390/430px, offline save, reload and sync, explicit none vs unknown, cleared movement, preserved legacy roles and history.');
 }catch(error){
  if(page)console.error((await page.locator('body').innerText()).slice(-1600));
  throw error;
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
