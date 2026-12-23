/* Real UI coverage with a disposable database and device preferences. */
const {spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/dashboard-library-qa-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18645','--db',dir+'/qa.db']);let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[],writes=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await context.route('**/api/**',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().method());return r.abort();}return r.continue();});
  const reload=async()=>{await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);};
  const pref=()=>p.evaluate(()=>WorkoutPreferences.get());
  const configure=async patch=>{await p.evaluate(patch=>localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),...patch})),patch);await reload();};
  const snapshot=()=>p.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().exercises,WorkoutStore.getState().templates,WorkoutStore.getState().weekly_plans]));
  const open=()=>p.getByRole('button',{name:'Add widgets',exact:true}).click();
  const close=()=>p.locator('#modal-root [data-action=close-modal]').click();
  const tab=name=>p.getByRole('tab',{name,exact:true});
  const add=name=>p.getByRole('button',{name:'Add '+name,exact:true});
  const edit=()=>p.getByRole('button',{name:'Edit dashboard',exact:true}).click();
  const done=()=>p.getByRole('button',{name:'Finish editing dashboard',exact:true}).click();
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout'],days:7}}));});
  await p.goto('http://127.0.0.1:18645');await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  const initial=await snapshot(),sourceLayouts=(await pref()).analyticsWidgets;
  assert(await p.locator('.workout-dashboard').isVisible());assert.equal(await p.getByRole('button',{name:'Add widgets',exact:true}).innerText(),'');
  await edit();assert(await p.getByRole('button',{name:'Move Current workout up',exact:true}).isDisabled());assert(await p.getByRole('button',{name:'Move Current workout down',exact:true}).isDisabled());await done();
  await open();assert.equal(await p.getByRole('tab').count(),4);assert.equal(await tab('Core functions').getAttribute('aria-selected'),'true');assert(await p.getByRole('button',{name:'Added Current workout',exact:true}).isDisabled());
  await tab('Core functions').focus();await p.keyboard.press('ArrowRight');assert.equal(await tab('Basic Analytics').getAttribute('aria-selected'),'true');assert.equal(await p.locator('[data-dashboard-choice]').count(),4);
  assert(await add('Training totals').isEnabled());assert.equal(await p.getByRole('button',{name:'Plugin settings',exact:true}).count(),0);assert.equal((await pref()).coreAnalytics,false);
  await p.getByRole('searchbox',{name:'Search widgets'}).fill('totals');assert.equal(await p.locator('[data-dashboard-choice]').count(),1);await add('Training totals').click();assert.deepEqual((await pref()).dashboard.modules,['start-workout','core-overview']);assert.deepEqual((await pref()).analyticsWidgets,sourceLayouts);
  await p.locator('#dashboard-add-core-overview').dispatchEvent('click');assert.equal((await pref()).dashboard.modules.length,2);
  await tab('Advanced Analytics').click();assert.equal(await p.locator('[data-dashboard-choice]').count(),8);await p.screenshot({path:'/tmp/independent-widgets-library.png'});assert(await add('Heaviest set').isEnabled());await add('Heaviest set').click();await close();assert.equal((await pref()).advancedAnalytics,false);assert.equal((await pref()).coreAnalytics,false);assert.equal(await p.locator('[data-view=core-analytics],[data-view=advanced-analytics]').count(),0);
  assert.equal(await p.locator('[data-dashboard-module]').count(),3);await p.screenshot({path:'/tmp/independent-widgets-dashboard.png'});await p.getByRole('button',{name:'Settings for Heaviest set',exact:true}).click();assert(await p.locator('[data-analytics-widget=exercise-weight]').last().isVisible());await close();await edit();await p.getByRole('button',{name:'Move Heaviest set up',exact:true}).click();assert.deepEqual(await p.locator('[data-dashboard-module]').evaluateAll(es=>es.map(e=>e.dataset.dashboardModule)),['start-workout','exercise-weight','core-overview']);
  assert(await p.getByRole('button',{name:'Move Heaviest set up',exact:true}).evaluate(e=>e===document.activeElement));await p.getByRole('button',{name:'Remove Current workout',exact:true}).click();assert.deepEqual((await pref()).dashboard.modules,['exercise-weight','core-overview']);await done();await reload();assert.deepEqual((await pref()).dashboard.modules,['exercise-weight','core-overview']);assert.equal(await p.locator('.dashboard-inline-controls').count(),0);
  // Switching a provider off keeps selected widgets visible and usable.
  await configure({coreAnalytics:true});await configure({coreAnalytics:false});assert(await p.locator('[data-dashboard-module=core-overview]').isVisible());assert(!await p.locator('[data-dashboard-module=core-overview]').innerText().then(t=>t.includes('Plugin off')));await edit();await p.getByRole('button',{name:'Remove Training totals',exact:true}).click();await done();assert.equal((await pref()).coreAnalytics,false);assert.equal(await p.locator('[data-dashboard-module=core-overview]').count(),0);
  // Archive routing returns to the same source/search; restoring observes existing page-placement rules.
  await configure({analyticsArchive:{'core-overview':{page:2,dashboard:-1}}});await open();await tab('Basic Analytics').click();await p.getByRole('searchbox',{name:'Search widgets'}).fill('totals');await p.getByRole('button',{name:'Open archive',exact:true}).click();assert.equal(await p.locator('[data-library-view=archive]').count(),1);await p.locator('[data-action=library-browser-restore][data-id=core-overview]').first().click();await close();assert.equal(await p.getByRole('searchbox',{name:'Search widgets'}).inputValue(),'totals');assert(await add('Training totals').isEnabled());await add('Training totals').click();await close();assert.deepEqual((await pref()).analyticsWidgets,sourceLayouts);
  // Light-bulb mode must intercept layout actions without changing preferences.
  const beforeHelp=await pref();await p.locator('#app [data-action=screen-help]').click();await p.getByRole('button',{name:'Edit dashboard',exact:true}).click();assert.match(await p.locator('#element-help-dialog').innerText(),/move-up, move-down/);assert.equal(await p.locator('.dashboard-inline-controls').count(),0);await p.locator('[data-help-close]').first().click();await p.locator('[data-help-done]').click();assert.deepEqual(await pref(),beforeHelp);
  // Preview cards and edit controls fit narrow phones in both schemes and large text.
  for(const scheme of ['light','dark']){
   await configure({scheme,theme:scheme==='light'?'axo':'graphite',textSize:120});
   for(const width of [320,390,430,960]){
    await p.setViewportSize({width,height:844});await open();await tab('Basic Analytics').click();
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth));
    assert.equal(await tab('Basic Analytics').evaluate(e=>getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)'),false);
    await p.getByRole('searchbox',{name:'Search widgets'}).fill('zzzz no result');assert.match(await p.locator('.library-browser-empty').innerText(),/No widgets/);await p.getByRole('searchbox',{name:'Search widgets'}).fill('');
    if(width===390)await p.screenshot({path:`/tmp/dashboard-library-${scheme}.png`});await close();await edit();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));if(width===390)await p.screenshot({path:`/tmp/dashboard-edit-${scheme}.png`});await done();
   }
  }
  // Removing every widget is intentional and does not reset the default on reload.
  await p.setViewportSize({width:390,height:844});await edit();for(const id of ['exercise-weight','core-overview'])await p.locator(`[data-dashboard-module=${id}] [data-operation=remove]`).click();await done();await reload();assert.equal(await p.locator('[data-dashboard-module]').count(),0);assert.deepEqual((await pref()).dashboard.modules,[]);
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);await reload();await open();await tab('Basic Analytics').click();await add('Workouts per week').click();await tab('Core functions').click();await add('Current workout').click();await close();await edit();await p.getByRole('button',{name:'Move Current workout up',exact:true}).click();await done();await reload();assert.deepEqual((await pref()).dashboard.modules,['start-workout','weekly-workouts']);assert.deepEqual((await pref()).analyticsWidgets,sourceLayouts);
  assert.equal(await snapshot(),initial);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log('PASS Dashboard source tabs, previews/search, disabled-provider additions, duplicate protection, independent placement, inline order/removal/focus, plugin-independent rendering, archive restore/return, help interception, light/dark 320–960px at 120%, empty persistence and offline add/reorder/reload; unchanged records and no API writes/errors.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
