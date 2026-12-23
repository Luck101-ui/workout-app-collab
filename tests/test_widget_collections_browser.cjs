/* Collection browsing, sizes and reversible additions using a disposable database. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/widget-collections-qa-'),out=process.env.QA_OUT||dir;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port','18848','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:18848/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'}),p=await c.newPage(),errors=[],writes=[];p.setDefaultTimeout(10000);
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreAnalytics:true,templates:true,anatomy:false,anatomyBackgroundLoad:false,scheme:'dark',theme:'axo',dashboard:{version:1,modules:['start-workout'],starterPresetsVersion:1,focusPresetsVersion:1},analyticsWidgets:{basic:['weekly-workouts'],advanced:[]}}));});
  await p.goto('http://127.0.0.1:18848');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  const records=()=>p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates,plans:WorkoutStore.getState().weekly_plans,weights:WorkoutStore.getState().bodyweights,pending:WorkoutStore.getState().pending}));
  const initialRecords=await records(),dashboard=()=>p.evaluate(()=>JSON.stringify(WorkoutPreferences.get().dashboard)),close=()=>p.locator('#modal-root [data-action=close-modal]').first().click();
  const search=()=>p.getByRole('searchbox',{name:'Search widgets'}),openPreview=id=>p.locator(`[data-widget-preview-open="${id}"]`).click(),back=()=>p.locator('[data-widget-library-back=widgets]').click(),home=()=>p.locator('[data-widget-library-back=collections]').click();
  await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();
  assert.deepEqual(await p.locator('[data-widget-group]').evaluateAll(es=>es.map(e=>e.dataset.widgetGroup)),['essentials','templates','activity','training-insights','health','anatomy']);
  await p.screenshot({path:out+'/collections-dark.png'});
  await p.locator('[data-widget-group=essentials]').click();assert.deepEqual(await p.locator('[data-widget-choice]').evaluateAll(es=>es.map(e=>e.dataset.widgetChoice)),['start-workout','start-workout-pill']);
  await openPreview('start-workout-pill');assert.equal(await p.locator('[data-widget-preview-size]').count(),0);const beforePill=await dashboard();await p.locator('#dashboard-add-start-workout-pill').click();await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await dashboard(),beforePill);await back();await home();
  await p.locator('[data-widget-group=training-insights]').click();await search().fill('protein');assert.deepEqual(await p.locator('[data-widget-choice]').evaluateAll(es=>es.map(e=>e.dataset.widgetChoice)),['macros']);assert(await search().evaluate(e=>e===document.activeElement));
  await openPreview('macros');await p.locator('[data-widget-preview-size=medium]').click();const beforeAdd=await dashboard();
  await p.evaluate(()=>{window.qaSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='workout.settings')throw Error('QA full');return qaSet.call(this,k,v);};});
  await p.locator('#dashboard-add-macros').click();assert.equal(await dashboard(),beforeAdd);await p.evaluate(()=>Storage.prototype.setItem=qaSet);
  await p.locator('#dashboard-add-macros').click();await p.getByRole('button',{name:'Manage Calories & macros',exact:true}).waitFor();assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSizes.macros),'medium');
  await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await dashboard(),beforeAdd);
  await p.locator('[data-widget-preview-size=small]').click();const small=await p.locator('.widget-preview-stage').evaluate(e=>e.getBoundingClientRect().height);await p.locator('[data-widget-preview-size=large]').click();assert(await p.locator('.widget-preview-stage').evaluate(e=>e.getBoundingClientRect().height)>small*2);
  await back();assert.equal(await search().inputValue(),'protein');assert(await p.locator('#dashboard-preview-toggle-macros').evaluate(e=>e===document.activeElement));await home();
  // Every offered widget has a reachable preview and working size choices, with no record writes.
  await p.locator('[data-widget-browse-all]').click();const available=await p.locator('[data-widget-choice]').evaluateAll(es=>es.map(e=>e.dataset.widgetChoice));
  for(const id of available){await openPreview(id);assert(await p.locator(`[data-widget-detail-preview="${id}"]`).isVisible());assert.equal(await p.locator('.widget-library-detail-footer>.library-card-action').count(),1);await back();}
  // Library preference hides offers, never placed widgets or underlying plugin state.
  await home();await p.evaluate(()=>{const v=WorkoutPreferences.get();v.dashboardLibrary.anatomy=false;localStorage.setItem('workout.settings',JSON.stringify(v));document.dispatchEvent(new Event('workout-preferences-changed'));});assert.equal(await p.locator('[data-widget-group=anatomy]').count(),0);
  let layouts=0;
  for(const scheme of ['dark','light'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120}),scheme);
   assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));assert(await p.locator('.widget-collection').evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44)));await search().fill('totals');await openPreview('core-overview');
   await p.locator('[data-widget-preview-size=large]').click();assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));assert(await p.locator('.sheet-footer').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+1));assert(await p.locator('.widget-preview-stage').evaluate(e=>e.getBoundingClientRect().bottom<=e.closest('.sheet-content').getBoundingClientRect().bottom+1),'full preview visible');assert(await p.locator('.sheet-drag-region').evaluate(e=>e.getBoundingClientRect().top>=0),'header visible');
   if(width===390)await p.waitForFunction(()=>!document.querySelector('#toast.visible'));if(width===390)await p.screenshot({path:out+'/preview-'+scheme+'.png'});await back();await home();if(width===390)await p.waitForFunction(()=>!document.querySelector('#toast.visible'));if(width===390)await p.screenshot({path:out+'/collections-'+scheme+'.png'});layouts+=2;
  }
  await p.setViewportSize({width:390,height:844});await close();await p.locator('[data-action=dashboard-edit]').click();await p.locator('.training-toolbar [data-action=profile-open]').click();await p.locator('[data-action=profile-edit]').click();await p.locator('[data-action=profile-widget-add]').click();
  assert.equal(await p.locator('[data-widget-group=essentials]').count(),0);assert.equal(await p.locator('[data-widget-group=anatomy]').count(),0);assert(await p.getByRole('button',{name:'Finish editing widgets',exact:true}).isVisible());
  await search().fill('template');await openPreview('profile-template');await p.locator('[data-widget-preview-size=small]').click();const profileBefore=await p.evaluate(()=>JSON.stringify(WorkoutProfileWidgets.read()));
  await p.locator('#profile-add-profile-template').click();assert.equal(await p.evaluate(()=>WorkoutProfileWidgets.read().widgetSizes['profile-template']),'small');await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutProfileWidgets.read())),profileBefore);await p.locator('#profile-add-profile-template').click();await close();
  const profileAfter=await p.evaluate(()=>JSON.stringify(WorkoutProfileWidgets.read()));
  await p.locator('[data-action=profile-back]').click();
  await p.evaluate(()=>WorkoutDashboardBrowser.openAnalytics('basic'));assert.deepEqual(await p.locator('[data-widget-group]').evaluateAll(es=>es.map(e=>e.dataset.widgetGroup)),['activity','training-insights']);await p.locator('[data-widget-group=activity]').click();await openPreview('core-overview');await p.locator('[data-widget-preview-size=medium]').click();
  const analytics=()=>p.evaluate(()=>JSON.stringify({ids:WorkoutPreferences.get().analyticsWidgets.basic,sizes:WorkoutPreferences.get().analyticsWidgetSizes?.basic||{}})),analyticsBefore=await analytics();await p.locator('#analytics-add-core-overview').click();assert.equal(await p.evaluate(()=>WorkoutPreferences.get().analyticsWidgetSizes.basic['core-overview']),'medium');await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await analytics(),analyticsBefore);
  await p.locator('#analytics-add-core-overview').click();await p.evaluate(()=>{const v=WorkoutPreferences.get();v.analyticsWidgetSizes.basic['core-overview']='large';localStorage.setItem('workout.settings',JSON.stringify(v));document.dispatchEvent(new Event('workout-preferences-changed'));});const changed=await analytics();await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await analytics(),changed);await close();
  await p.evaluate(()=>WorkoutDashboardBrowser.openAnalytics('advanced'));assert.equal(await p.locator('[data-widget-group]').count(),0);await close();
  await c.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();await search().fill('body weight');await openPreview('bodyweight-trend');assert(await p.locator('.widget-preview-stage').isVisible());assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutProfileWidgets.read())),profileAfter);
  assert.equal(await records(),initialRecords);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  const result={passed:true,previewedWidgets:available.length,layoutCases:layouts,destinations:['Dashboard','Profile','Analytics'],selectedSizes:true,undo:true,staleUndo:true,failedSave:true,headerPlacement:true,offline:true,apiWrites:writes.length,errors};fs.writeFileSync(out+'/verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }catch(e){if(browser){const pages=browser.contexts()[0]?.pages();if(pages?.[0]){await pages[0].screenshot({path:out+'/failure.png'});fs.writeFileSync(out+'/failure.txt',await pages[0].locator('body').innerText());}}throw e;
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
