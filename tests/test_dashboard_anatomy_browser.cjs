/* Disposable browser/database; model integration, lifecycle and offline coverage. */
const {spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/dashboard-anatomy-qa-'),output=process.env.WORKOUT_QA_OUTPUT||dir;
 fs.mkdirSync(output,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18666','--db',dir+'/qa.db']);let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[],writes=[],optional=[];
  p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.url().includes('/anatomy/'))optional.push(r.url());});
  let trackWrites=false;
  await context.route('**/api/**',r=>{if(trackWrites&&!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().method());return r.abort();}return r.continue();});
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',anatomy:false,anatomyBackgroundLoad:false,dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout'],days:7}}));});
  const boot=()=>p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&document.querySelector('.workout-dashboard'));
  const ready=()=>p.waitForFunction(()=>document.querySelector('#anatomy-dashboard-root')?.dataset.state==='ready');
  const root=()=>p.locator('#anatomy-dashboard-root');
  const prefs=()=>p.evaluate(()=>WorkoutPreferences.get());
  const records=()=>p.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().exercises,WorkoutStore.getState().templates,WorkoutStore.getState().weekly_plans]));
  const close=()=>p.locator('#modal-root [data-action=close-modal]').click();
  const edit=async()=>{if(!await p.getByRole('button',{name:'Finish editing dashboard',exact:true}).count()){await p.locator('.training-toolbar').getByRole('button',{name:'Customise dashboard',exact:true}).click();}};
  const done=()=>p.getByRole('button',{name:'Finish editing dashboard',exact:true}).click();
  const openLibrary=async()=>{await edit();await p.getByRole('button',{name:'Add widgets',exact:true}).click();await p.getByRole('tab',{name:'3D muscle viewer',exact:true}).click();};
  const add=()=>p.getByRole('button',{name:'Add Explore muscles',exact:true}).click();
  await p.goto('http://127.0.0.1:18666');await boot();
  await p.evaluate(async()=>{const store=WorkoutStore,e=store.getState().exercises.find(e=>e.measurement==='weight_reps'),ended=new Date(Date.now()-3600000).toISOString();await store.save('session',{id:'anatomy-dashboard-qa',name:'Viewer QA',notes:'',template_id:null,status:'completed',started_at:new Date(Date.now()-7200000).toISOString(),ended_at:ended,version:0,exercises:[{id:'qa-ex',exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:90,superset_id:null,sets:[{id:'qa-set',type:'normal',weight:40,reps:8,completed:true,completed_at:ended}]}]});await store.sync();});
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);trackWrites=true;const baseline=await records();
  assert.equal(optional.length,0);await openLibrary();assert.equal(await p.getByRole('tab').count(),4);
  await p.getByRole('searchbox',{name:'Search widgets'}).fill('Explore muscles');assert.equal(await p.locator('[data-dashboard-choice]').count(),1);
  assert.equal(optional.length,0,'catalogue preview must not load the model');await p.screenshot({path:output+'/library.png'});
  await add();assert(await p.getByRole('button',{name:'Added Explore muscles',exact:true}).isDisabled());await close();await ready();
  assert.equal((await prefs()).anatomy,false);assert.equal(await p.locator('[data-view=anatomy]').count(),0);assert.equal(await root().locator('canvas').count(),1);
  await root().locator('[data-anatomy-region]').selectOption('');await root().locator('[data-anatomy-target]').selectOption('rhomboid major');await root().locator('[data-anatomy-camera=back]').click();
  await p.evaluate(()=>{window.savedViewer=document.querySelector('#anatomy-dashboard-root');window.savedCanvas=savedViewer.querySelector('canvas');window.disposals=0;const dispose=savedViewer.anatomyDispose;savedViewer.anatomyDispose=()=>{disposals++;dispose();};});
  const preserved=async()=>{assert(await p.evaluate(()=>savedViewer===document.querySelector('#anatomy-dashboard-root')&&savedCanvas===savedViewer.querySelector('canvas')));assert.equal(await p.evaluate(()=>disposals),0);};
  await p.evaluate(()=>WorkoutStore.sync());await preserved();
  await edit();await p.getByRole('button',{name:'Move Explore muscles up',exact:true}).click();await done();await preserved();
  assert.equal(await root().locator('[data-anatomy-target]').inputValue(),'rhomboid major');
  await p.locator('.header-actions [data-action=settings]').click();await p.locator('[data-section=display]').click();await p.locator('[data-setting=theme]').selectOption('midnight');await p.locator('[data-action=settings-close]').click();await preserved();
  for(const mode of ['exercise','recent','volume','explore']){await root().locator('.anatomy-menu > summary').click();await root().locator(`[data-anatomy-view=${mode}]`).click();await preserved();}
  // Copies include placement; removing it from a different preset does not affect the copy.
  await edit();await p.getByRole('button',{name:'Manage dashboard presets',exact:true}).click();await p.getByRole('button',{name:'New preset',exact:true}).click();await p.getByRole('textbox',{name:'Preset name',exact:true}).fill('Muscles');await p.getByRole('button',{name:'Create preset',exact:true}).click();await preserved();
  await p.getByRole('button',{name:'Manage dashboard presets',exact:true}).click();await p.locator('[data-action=dashboard-preset-select][data-preset-id="default"]').click();await p.locator('.preset-manager').getByRole('button',{name:'Close',exact:true}).click();await p.getByRole('button',{name:'Remove Explore muscles',exact:true}).click();assert.equal(await root().count(),0);assert.equal(await p.evaluate(()=>disposals),1);
  await p.getByRole('button',{name:'Manage dashboard presets',exact:true}).click();await p.getByRole('button',{name:'Use Muscles',exact:true}).click();await p.locator('.preset-manager').getByRole('button',{name:'Close',exact:true}).click();await done();await ready();
  for(const scheme of ['light','dark']){
   await p.evaluate(scheme=>{const p=WorkoutPreferences.get();Object.assign(p,{scheme,theme:scheme==='light'?'axo':'graphite',textSize:120});localStorage.setItem('workout.settings',JSON.stringify(p));},scheme);await p.reload();await boot();await ready();
   for(const width of [320,390,430,960]){
    await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const box=await root().locator('canvas').boundingBox();assert(box.width>180&&box.height>=280);await root().scrollIntoViewIfNeeded();
    if(width===390)await p.screenshot({path:output+'/dashboard-'+scheme+'.png'});
    await openLibrary();assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth));await close();
   }
  }
  await p.setViewportSize({width:390,height:844});
  // Navigation disposes the card, the full workspace still mounts, and returning recreates it.
  await p.evaluate(()=>{const p=WorkoutPreferences.get();p.anatomy=true;localStorage.setItem('workout.settings',JSON.stringify(p));});await p.reload();await boot();await ready();
  await p.locator('[data-training-trigger][tabindex="0"]').click();await p.locator('[data-action=training-view][data-view=anatomy]').click();await p.waitForFunction(()=>document.querySelector('#anatomy-workspace-root')?.dataset.state==='ready');assert.equal(await root().count(),0);
  await p.locator('[data-training-trigger][tabindex="0"]').click();await p.locator('[data-action=training-view][data-view=dashboard]').click();await ready();assert.equal(await p.locator('#anatomy-workspace-root').count(),0);
  // Bottom-tab navigation also releases and remounts the dashboard viewer.
  await p.locator('[data-tab=exercises]').click();assert.equal(await root().count(),0);await p.locator('[data-tab=start]').click();await ready();
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);await p.reload();await boot();await ready();
  await root().locator('[data-anatomy-camera=back]').click();await root().locator('.anatomy-menu > summary').click();await root().locator('[data-anatomy-view=volume]').click();await p.screenshot({path:output+'/offline.png'});
  assert.equal((await prefs()).dashboard.presets.find(x=>x.id==='default').modules.includes('muscle-visualiser'),false);
  assert.equal(await records(),baseline);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  await context.setOffline(false);
  // Fresh offline/missing-assets failure stays usable and can be retried by reopening.
  const fresh=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),q=await fresh.newPage();let block=true;
  await fresh.route('**/anatomy/**',r=>block?r.abort():r.continue());
  await q.addInitScript(()=>localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',anatomy:false,dashboard:{version:1,starterPresetsVersion:1,modules:['muscle-visualiser'],days:7}})));
  await q.goto('http://127.0.0.1:18666');await q.waitForFunction(()=>document.querySelector('#anatomy-dashboard-root')?.dataset.state==='error');assert(await q.locator('#anatomy-dashboard-root [role=alert]').isVisible());
  block=false;await q.reload();await q.waitForFunction(()=>document.querySelector('#anatomy-dashboard-root')?.dataset.state==='ready');await fresh.close();
  console.log('PASS dashboard model: lazy catalogue, add/duplicates, disabled source tab, live controls/modes, canvas retention, order/removal, independent preset copies, settings, 320–960px light/dark at 120%, navigation/disposal, cached offline reload, missing-assets recovery; unchanged records and zero API mutations/page errors.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
