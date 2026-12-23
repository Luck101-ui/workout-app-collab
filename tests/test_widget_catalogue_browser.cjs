/* Widget discovery and safe placement against disposable data only. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/widget-catalogue-qa-'),out=process.env.QA_OUT||dir;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port','18793','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:18793/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'}),p=await context.newPage(),errors=[],writes=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(new URL(r.url()).pathname.includes('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,templates:true,anatomy:false,anatomyBackgroundLoad:false,scheme:'light',theme:'axo',dashboard:{version:1,modules:['start-workout'],starterPresetsVersion:1,focusPresetsVersion:1}}));});
  await p.goto('http://127.0.0.1:18793');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  const records=()=>p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates,plans:WorkoutStore.getState().weekly_plans,weights:WorkoutStore.getState().bodyweights}));
  const initialRecords=await records(),analytics=await p.evaluate(()=>JSON.stringify(WorkoutPreferences.get().analyticsWidgets));
  const dashboard=()=>p.evaluate(()=>JSON.stringify(WorkoutPreferences.get().dashboard)),close=()=>p.getByRole('button',{name:'Close',exact:true}).click();
  const open=async()=>{if(await p.locator('[data-action=dashboard-edit][aria-pressed=false]').count())await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();};
  await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();
  const search=p.getByRole('searchbox',{name:'Search widgets'}),detail=p.getByRole('combobox',{name:'Widget detail level'}),added=p.getByRole('checkbox',{name:'Added only'});
  const ids=()=>p.locator('[data-widget-choice]').evaluateAll(es=>es.map(e=>e.dataset.widgetChoice));
  assert.equal(await p.locator('.widget-library-browser [role=tab]').count(),5);
  assert.equal((await ids()).length,await p.evaluate(()=>WorkoutDashboard.libraryCatalogue('all',WorkoutPreferences.get()).length));
  assert.equal(await detail.count(),0);await p.getByRole('tab',{name:'Analytics',exact:true}).click();assert.deepEqual(await detail.locator('option').evaluateAll(es=>es.map(e=>e.value)),['all','simple','detailed','advanced']);await p.getByRole('tab',{name:'All',exact:true}).click();
  for(const [query,id] of [['protein','macros'],['caloris','macros'],['schedule','training-week'],['resume','start-workout'],['3d','muscle-visualiser'],['body weight','bodyweight-trend']]){await search.fill(query);assert((await ids()).includes(id),query);}
  await search.fill('Training week');assert.equal((await ids())[0],'training-week');
  await p.getByRole('tab',{name:'Health',exact:true}).click();assert.equal(await search.inputValue(),'Training week');assert.equal((await ids()).length,0);await p.getByRole('button',{name:'Clear search and filters'}).click();assert.equal(await search.inputValue(),'');assert.equal(await detail.count(),0);assert(await search.evaluate(e=>e===document.activeElement));
  await added.check();assert.deepEqual((await ids()).sort(),await p.evaluate(()=>WorkoutDashboard.libraryCatalogue('all',WorkoutPreferences.get()).filter(w=>WorkoutPreferences.get().dashboard.modules.includes(w.id)).map(w=>w.id).sort()));await added.uncheck();
  // Query/expanded state survives adding; Undo restores exact preceding layout.
  await search.fill('schedule');const initialDashboard=await dashboard();
  await p.getByRole('button',{name:'Show preview of Training week',exact:true}).press('Enter');assert(await p.locator('#dashboard-preview-training-week').isVisible());
  await p.getByRole('button',{name:'Add Training week',exact:true}).click();await p.getByRole('button',{name:'Manage Training week',exact:true}).waitFor();assert.equal(await search.inputValue(),'schedule');assert(await p.locator('#dashboard-preview-training-week').isVisible());
  await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await dashboard(),initialDashboard);assert(await p.getByRole('button',{name:'Add Training week',exact:true}).isEnabled());
  await p.getByRole('button',{name:'Add Training week',exact:true}).click();await p.getByRole('button',{name:'Manage Training week',exact:true}).click();assert.equal(await p.locator('.dashboard-widget-browser').count(),0);assert(await p.locator('[data-dashboard-module=training-week]').isVisible());
  await open();await search.fill('start pill');const beforePill=await dashboard();await p.getByRole('button',{name:'Add Start pill',exact:true}).click();assert(await p.evaluate(()=>WorkoutPreferences.get().dashboard.modules.includes('start-workout-pill')));assert(!await p.evaluate(()=>WorkoutPreferences.get().dashboard.modules.includes('start-workout')));await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await dashboard(),beforePill);
  // Failed persistence cannot report success or mutate placement.
  await search.fill('protein');const beforeFailure=await dashboard();await p.evaluate(()=>{window.qaSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='workout.settings')throw Error('QA storage full');return window.qaSetItem.call(this,key,value);};});
  await p.getByRole('button',{name:'Add Calories & macros',exact:true}).click();assert(await p.getByRole('button',{name:'Add Calories & macros',exact:true}).isEnabled());assert.equal(await dashboard(),beforeFailure);await p.evaluate(()=>{Storage.prototype.setItem=window.qaSetItem;delete window.qaSetItem;});
  await p.getByRole('button',{name:'Add Calories & macros',exact:true}).click();await p.getByRole('button',{name:'Manage Calories & macros',exact:true}).waitFor();
  await p.evaluate(()=>{const pref=WorkoutPreferences.get();pref.dashboard.days=pref.dashboard.days===7?30:7;localStorage.setItem('workout.settings',JSON.stringify(pref));document.dispatchEvent(new Event('workout-preferences-changed'));});const newer=await dashboard();await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await dashboard(),newer);assert.match(await p.locator('.widget-library-feedback').innerText(),/Dashboard changed/);
  // Preserve available/hidden provider contract and another destination's layout.
  await search.fill('');await p.getByRole('tab',{name:'All',exact:true}).click();
  const beforeViews=await p.evaluate(()=>({coreAnalytics:WorkoutPreferences.get().coreAnalytics,anatomy:WorkoutPreferences.get().anatomy}));
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutPreferences.get().analyticsWidgets)),analytics);
  assert.equal(beforeViews.anatomy,false);
  // Provider library preferences and archive round trips retain the query and placement.
  const beforeLibrary=await p.evaluate(()=>WorkoutPreferences.get());
  await p.evaluate(()=>{const v=WorkoutPreferences.get();v.dashboardLibrary.coreAnalytics=false;localStorage.setItem('workout.settings',JSON.stringify(v));document.dispatchEvent(new Event('workout-preferences-changed'));});
  assert(!(await ids()).includes('core-overview'));assert((await ids()).includes('goal-progress'));
  await p.evaluate(v=>{localStorage.setItem('workout.settings',JSON.stringify(v));document.dispatchEvent(new Event('workout-preferences-changed'));},beforeLibrary);
  await p.evaluate(()=>{const v=WorkoutPreferences.get();v.analyticsArchive['core-overview']={page:2,dashboard:-1};localStorage.setItem('workout.settings',JSON.stringify(v));document.dispatchEvent(new Event('workout-preferences-changed'));});
  await search.fill('totals');await p.getByRole('tab',{name:'Analytics',exact:true}).click();await detail.selectOption('simple');await p.getByRole('button',{name:'Open archive',exact:true}).click();assert(await p.locator('[data-library-view=archive]').isVisible());await close();assert.equal(await search.inputValue(),'totals');assert.equal(await detail.inputValue(),'simple');
  await p.evaluate(v=>{localStorage.setItem('workout.settings',JSON.stringify(v));document.dispatchEvent(new Event('workout-preferences-changed'));},beforeLibrary);
  await close();await open();await p.waitForFunction(()=>!document.querySelector('#toast.visible'));
  // Narrow/wide, dark/light and larger text; all controls and last row remain reachable.
  let layouts=0;
  for(const scheme of ['light','dark'])for(const textSize of [100,120])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(({scheme,textSize})=>{const v=WorkoutPreferences.get();localStorage.setItem('workout.settings',JSON.stringify({...v,scheme,textSize}));document.dispatchEvent(new Event('workout-preferences-changed'));WorkoutAppearance.apply({...v,scheme,textSize});},{scheme,textSize});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   assert(await p.locator('.widget-preview-toggle,.widget-library-row .library-card-action').evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44&&e.getBoundingClientRect().width>=44)));
   assert.equal(await p.locator('.widget-library-row').evaluateAll(es=>es.filter(e=>e.scrollWidth>e.clientWidth+1).length),0);
   await p.locator('[data-widget-choice]').last().scrollIntoViewIfNeeded();assert(await p.locator('[data-widget-choice]').last().isVisible());
   await p.locator('.sheet-content').evaluate(e=>e.scrollTop=0);layouts++;
   if(width===390&&textSize===100)await p.screenshot({path:path.join(out,'library-'+scheme+'.png')});
   if(width===320&&textSize===120)await p.screenshot({path:path.join(out,'library-narrow-'+scheme+'.png')});
  }
  await p.setViewportSize({width:390,height:844});await close();await p.locator('[data-action=dashboard-edit]').click();await p.locator('.training-toolbar [data-action=profile-open]').click();await p.locator('[data-action=profile-widget-options]').click();
  assert(await p.getByRole('heading',{name:'Profile widget library',exact:true}).isVisible());
  assert.equal(await p.locator('[data-action=profile-widget-add]').count(),0,'the library opens directly without a second Add menu');
  for(const scheme of ['light','dark'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120}),scheme);
   assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   assert(await p.getByRole('button',{name:'Edit widgets',exact:true}).isVisible());assert(await p.getByRole('button',{name:'Merge widgets',exact:true}).isVisible());
   await p.locator('[data-widget-choice]').last().scrollIntoViewIfNeeded();assert(await p.locator('[data-widget-choice]').last().isVisible());
   await p.locator('.sheet-content').evaluate(e=>e.scrollTop=0);
   if(width===390)await p.screenshot({path:path.join(out,'profile-library-'+scheme+'.png')});
  }
  await p.setViewportSize({width:390,height:844});
  const profileBefore=await p.evaluate(()=>JSON.stringify(WorkoutProfileWidgets.read('self'))),dashboardBeforeProfile=await dashboard();
  await search.fill('schedule');assert.deepEqual(await ids(),['profile-week']);await p.getByRole('button',{name:'Add Weekly plan',exact:true}).click();await p.getByRole('button',{name:'Manage Weekly plan',exact:true}).waitFor();await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutProfileWidgets.read('self'))),profileBefore);assert.equal(await dashboard(),dashboardBeforeProfile);
  await p.getByRole('button',{name:'Add Weekly plan',exact:true}).click();await p.getByRole('button',{name:'Manage Weekly plan',exact:true}).click();assert.equal(await p.locator('.profile-widget-browser').count(),0);assert.equal(await p.locator('.profile-widgets.is-editing').count(),1);
  // Merge cancellation returns to this same library, including its filters/preview.
  await p.locator('[data-action=profile-widget-options]').click();await search.fill('plan');await added.check();
  await p.getByRole('button',{name:'Show preview of Weekly plan',exact:true}).click();
  const beforeMerge=await p.evaluate(()=>JSON.stringify(WorkoutProfileWidgets.read('self')));
  await p.getByRole('button',{name:'Merge widgets',exact:true}).click();await p.locator('[data-merge-operation=cancel]').click();
  assert.equal(await search.inputValue(),'plan');assert(await added.isChecked());assert(await p.locator('#profile-preview-profile-week').isVisible());
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutProfileWidgets.read('self'))),beforeMerge);
  assert(await p.locator('#profile-library-merge').evaluate(e=>e===document.activeElement));await close();
  // Reload offline and add through the cached library; no records or APIs are changed.
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();await search.fill('body weight');assert((await ids()).includes('bodyweight-trend'));await p.getByRole('button',{name:'Add Bodyweight',exact:true}).click();await p.getByRole('button',{name:'Manage Bodyweight',exact:true}).waitFor();await close();await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert(await p.evaluate(()=>WorkoutPreferences.get().dashboard.modules.includes('bodyweight-trend')));
  assert.equal(await records(),initialRecords);assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutPreferences.get().analyticsWidgets)),analytics);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  const result={passed:true,responsiveLayouts:layouts,allCatalogue:true,synonymsAndTypos:true,filters:true,preservedQueryAndPreview:true,exactUndo:true,replacementUndo:true,staleUndoGuard:true,storageFailure:true,profileManagement:true,directProfileLibrary:true,profileLibraryLayouts:8,mergeReturnState:true,offlineAdd:true,recordsPreserved:true,apiWrites:writes.length,pageErrors:errors};fs.writeFileSync(path.join(out,'catalogue-verification.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
 }finally{await browser?.close();server.kill('SIGKILL');fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
