/* Saved Explore copies remain usable after the starter gallery is retired. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/preset-gallery-qa-'),out=process.env.QA_OUT||dir;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18963','--db',dir+'/qa.db'],{stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:18963/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});p=await c.newPage();p.setDefaultTimeout(12000);
  const errors=[],writes=[],viewer=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().includes('/anatomy/'))viewer.push(r.url());});
  await c.route('**/api/**',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().method());return r.abort();}return r.continue();});
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',anatomy:false,anatomyBackgroundLoad:false,theme:'graphite',scheme:'dark',dashboard:{version:1,modules:['start-workout'],starterPresetsVersion:1,focusPresetsVersion:1}}));});
  const ready=async()=>{await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);await p.locator('.training-toolbar').waitFor({state:'visible'});};
  const reload=async()=>{await p.reload();await ready();};
  const prefs=()=>p.evaluate(()=>JSON.stringify(WorkoutPreferences.get())),data=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','exercises','bodyweights','journal'].map(k=>WorkoutStore.getState()[k])));
  const btn=name=>p.getByRole('button',{name,exact:true});
  const open=async()=>{if(!await btn('Finish editing dashboard').count())await btn('Customise dashboard').click();await btn('Manage dashboard presets').click();};
  await p.goto('http://127.0.0.1:18963');await ready();
  // Seed a named copy with the same starter identity that the retired gallery saved.
  await p.evaluate(()=>{
   const settings=WorkoutPreferences.get(),previous=settings.dashboard.activePresetId;
   const copy=WorkoutDashboard.createStarterPreset(settings.dashboard,'needs-hypertrophy-some','saved-copy','My lifting layout',settings.analyticsArchive);
   settings.dashboard=WorkoutDashboard.selectPreset(copy,previous);
   localStorage.setItem('workout.settings',JSON.stringify(settings));
  });
  await reload();
  const original=await prefs(),records=await data();
  for(const offline of [false,true]){
   if(offline){await c.setOffline(true);await reload();}
   await open();
   assert.equal(await btn('Explore layouts').count(),0);
   assert.equal(await p.locator('[data-starter-card],[data-preset-gallery-goal],[data-preset-gallery-detail],[data-preset-gallery-search]').count(),0);
   await p.locator('[data-preset-filter]').selectOption('all');
   await btn('Options for My lifting layout').click();
   const preview=btn('Preview My lifting layout'),back=p.locator('.sheet-footer [data-action="dashboard-preset-cancel"]');
   await p.emulateMedia({reducedMotion:'no-preference'});
   for(const [navigate,stationary,moving] of [
    [()=>preview.click(),'old','page-enter-right'],
    [()=>back.click(),'new','page-leave-right']
   ]){
    await navigate();
    await p.waitForFunction(name=>document.getAnimations().some(a=>a.animationName===name),moving);
    assert.equal(await p.evaluate(side=>getComputedStyle(document.documentElement,'::view-transition-'+side+'(root)').animationName,stationary),'none');
    await p.waitForFunction(()=>!document.documentElement.dataset.pageSlide);
    if(stationary==='old'){
     assert.equal(await p.locator('.preset-preview-name').innerText(),'My lifting layout');
     assert.equal(await p.locator('.library-destination .dashboard-merged').count(),1);
    }
   }
   await p.emulateMedia({reducedMotion:'reduce'});
   await p.locator('#modal-root .sheet-grabber').click();
   assert.equal(await prefs(),original);
   assert.equal(await data(),records);
  }
  await open();
  await btn('New preset').click();
  await p.getByRole('combobox',{name:'Start with'}).selectOption('empty');
  await p.getByRole('textbox',{name:'Preset name'}).fill('Weekend layout');
  await btn('Create preset').click();
  const saved=JSON.parse(await prefs()).dashboard;
  assert.equal(saved.presets.find(layout=>layout.id===saved.activePresetId).name,'Weekend layout');
  assert.deepEqual(saved.presets.find(layout=>layout.id==='saved-copy'),JSON.parse(original).dashboard.presets.find(layout=>layout.id==='saved-copy'));
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(viewer,[]);
  console.log('PASS saved starter copies retain their preview, active preset, and settings online and offline. Explore controls are absent.');
 }catch(e){if(p){await p.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});fs.writeFileSync(out+'/failure.txt',await p.locator('body').innerText().catch(()=>''));}throw e;}finally{await browser?.close();server.kill('SIGKILL');fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
