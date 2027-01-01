const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{const dir=fs.mkdtempSync('/tmp/library-browser-qa-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18753','--db',dir+'/qa.db']);let browser,page;const errors=[];try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)))});server.stderr.on('data',()=>{});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',timezoneId:'Australia/Perth'});page=await context.newPage();page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'templates',templatesExpanded:true,weeklyExpanded:true,coreAnalytics:true,coreDashboard:true}));});
 let downloads=0;page.on('request',r=>{if(r.url().includes('/preset-packs/'))downloads++;});
 const ready=()=>page.waitForFunction(()=>WorkoutStore.getState().initialized&&document.querySelector('.bottom-nav')&&navigator.serviceWorker.controller),click=a=>page.locator(`[data-action="${a}"]`).last().click(),lb=(a,id)=>page.locator(`[data-action="library-browser-${a}"]${id?`[data-id="${id}"]`:''}`).first().click(),tab=t=>page.locator(`[data-action="library-browser-tab"][data-tab="${t}"]`).click(),close=()=>page.locator('#modal-root [data-action="close-modal"]').first().click(),snap=()=>page.evaluate(()=>WorkoutStore.getState()),view=v=>page.locator('.library-browser').getAttribute('data-library-view').then(x=>assert.equal(x,v)),setting=async s=>{await page.getByRole('button',{name:'Settings',exact:true}).click();await page.locator(`[data-section="${s}"]`).click();},item=id=>page.locator(`[data-library-item="${id}"]`);
 await page.goto('http://127.0.0.1:18753');await ready();const initial=JSON.stringify((await snap()).sessions);
 await click('template-add');await view('created');await tab('browse');await view('browse');assert.equal(await page.locator('.library-browser-card').count(),24);assert.equal(downloads,0);assert.equal((await snap()).templates.length,0);
 const search=page.locator('#library-browser-query');
 for(const scheme of ['light','dark']){
  await page.evaluate(scheme=>WorkoutAppearance.apply({scheme,theme:'graphite'}),scheme);
  const firstCard=page.locator('.library-browser-card').first();
  assert.equal(await firstCard.evaluate(el=>getComputedStyle(el).backgroundColor),scheme==='dark'?'rgb(25, 25, 25)':'rgb(255, 255, 255)');
  await search.click();
  const focusStyle=()=>search.evaluate(el=>{
   const field=getComputedStyle(el.parentElement);
   return {outline:field.outlineStyle,border:field.borderColor,shadow:field.boxShadow};
  });
  const pointer=await focusStyle();
  assert.equal(pointer.outline,'none');
  assert.equal(pointer.border,scheme==='dark'?'rgb(170, 170, 170)':'rgb(98, 98, 98)');
  assert(pointer.shadow.includes(pointer.border));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  assert(await search.evaluate(el=>document.activeElement===el));
  assert.deepEqual(await focusStyle(),pointer);
 }
 await page.locator('#library-browser-query').fill('No such item');assert(await page.getByText('No matching items',{exact:true}).isVisible());await page.locator('#library-browser-query').fill('');await page.locator('#library-browser-sort').selectOption('name');let names=await page.locator('.library-card-title').allTextContents();assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b)));
 await page.locator('#library-browser-filter').selectOption('included');assert.equal(await page.locator('.library-browser-card').count(),3);await page.locator('#library-browser-filter').selectOption('all');
 await item('bench-strength:0').locator('.library-card-title').click();await page.locator('.library-destination .exercise-card').first().waitFor();assert.equal(await page.locator('.sheet').count(),1);assert.equal(downloads,1);await click('library-browser-back');assert.equal(await page.locator('#library-browser-sort').inputValue(),'name');assert.equal(await page.evaluate(()=>document.activeElement.id),'library-title-bench-strength%3A0');
 for(const width of [320,390,430,960]){await page.setViewportSize({width,height:844});for(const scheme of ['dark','light']){await page.evaluate(s=>WorkoutAppearance.apply({scheme:s,textSize:s==='light'?120:100}),scheme);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert(await page.locator('.library-browser-card').evaluateAll(es=>es.every(e=>e.scrollWidth<=e.clientWidth+1)));if([320,390].includes(width))await page.screenshot({path:`/tmp/library-browser-templates-${width}-${scheme}.png`});}}
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>WorkoutAppearance.apply({scheme:'dark',textSize:100}));
 // Downloading is independent of adding, and saved copies survive download removal.
 assert.equal((await snap()).templates.length,0);await lb('add','bench-strength:0');await page.waitForFunction(()=>WorkoutStore.getState().templates.length===1);await lb('open-added','bench-strength:0');await view('detail');await lb('edit',(await snap()).templates[0].id);await click('save-editor');await view('detail');await lb('back');await tab('browse');await item('bench-strength:0').locator('.library-card-title').click();assert(await page.locator('[data-action="split-download"]').isDisabled());await click('pack-remove');await close();assert(await page.locator('[data-action="pack-remove"]').isVisible());await click('pack-remove');await click('confirm-action');await page.waitForSelector('[data-action="pack-download"]');assert.equal((await snap()).templates.length,1);await click('library-browser-back');
 // Offline included presets, error feedback, archive/restore and duplicate protection.
 await context.setOffline(true);await lb('download','general-strength:0');await page.waitForSelector('.library-browser [role="alert"]');assert.equal((await snap()).templates.length,1);await page.locator('#library-browser-filter').selectOption('included');await lb('add','functional-strength:0');await page.waitForFunction(()=>WorkoutStore.getState().templates.length===2);await lb('open-added','functional-strength:0');const single=(await snap()).templates.find(x=>x.id.includes('functional'));await lb('archive',single.id);await click('library-apply');await page.waitForFunction(id=>WorkoutStore.getState().templates.find(t=>t.id===id).archived,single.id);await lb('back');await tab('archive');await lb('detail',single.id);await lb('restore',single.id);await click('library-apply');await page.waitForFunction(id=>!WorkoutStore.getState().templates.find(t=>t.id===id).archived,single.id);assert.equal((await snap()).templates.length,2);await lb('back');await close();
 await click('weekly-add');await view('created');await tab('browse');await view('browse');assert.equal(await page.locator('.library-browser-card').count(),6);await lb('add','functional-strength');await page.waitForFunction(()=>WorkoutStore.getState().weekly_plans.length===1);const imported=await snap(),plan=imported.weekly_plans[0];
 const dayIds=new Set(plan.slots.map(slot=>slot.template_id).filter(Boolean));
 assert.equal(dayIds.size,3);
 assert.equal(imported.templates.length,2+dayIds.size);
 for(const id of dayIds)assert(imported.templates.some(template=>template.id===id));
 await lb('open-added','functional-strength');await lb('edit',plan.id);assert(await page.locator('.wk-detail').isVisible());await page.locator('#app [data-weekly-action="back"]').click();await view('detail');await lb('back');await page.screenshot({path:'/tmp/library-browser-weekly.png'});await close();
 await context.setOffline(false);await page.waitForFunction(()=>!WorkoutStore.getState().syncing);await page.evaluate(()=>WorkoutStore.sync());await page.waitForFunction(()=>!WorkoutStore.getState().pending);
 // Creation and editor returns use one sheet and preserve the library context.
 await click('template-add');await lb('create');await close();await view('created');await lb('create');await page.locator('#template-form [name="name"]').fill('QA own template');await page.locator('#template-form [type="submit"]').click();await click('save-editor');await view('created');assert(await page.locator('.library-browser').getByText('QA own template',{exact:true}).isVisible());await tab('archive');await lb('bulk');assert(await page.getByText('Select all',{exact:true}).isVisible());await close();await view('archive');await close();
 await click('weekly-add');await lb('create');assert.equal(await page.locator('#modal-root .sheet').count(),0);await page.locator('[data-plan-action=modal-close]').click();await view('created');await lb('create');await page.locator('#weekly-plan-form [name="name"]').fill('QA own week');await page.locator('#weekly-plan-form [type="submit"]').click();await view('created');assert(await page.locator('.library-browser').getByText('QA own week',{exact:true}).isVisible());await close();
 // The settings entry is the same manager, including when a plugin is disabled.
 await setting('feature-templates');await page.locator('[data-setting="templates"]').uncheck();await click('library-manage');await view('created');assert(await page.getByText('Templates is off.',{exact:false}).isVisible());await lb('enable');await page.locator('[data-setting="templates"]').check();await click('settings-back');await view('created');await close();await click('settings-close');
 // The shared analytics picker uses the Training switcher and widget gallery.
 const switchView=async id=>{
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.locator('[data-training-trigger][tabindex="0"]').press('Enter');
  await page.locator('.training-view-option[data-view="'+id+'"]').click();
 };
 const widget='weekly-workouts';
 const widgetGroup=await page.evaluate(id=>WorkoutDashboard.libraryGroup(id),widget);
 const chooseWeekly=async()=>{
  await page.locator('[data-widget-group="'+widgetGroup+'"]').click();
  await page.locator('[data-widget-gallery-dot="'+widget+'"]').click();
 };
 const analyticsIds=()=>page.evaluate(()=>WorkoutPreferences.get().analyticsWidgets.basic);
 const removeWidget=()=>page.locator('[data-action=analytics-widget-remove][data-widget=weekly-workouts]').click();
 await switchView('core-analytics');await click('analytics-edit');
 if((await analyticsIds()).includes(widget))await removeWidget();
 await click('analytics-widgets');await chooseWeekly();
 assert(await page.locator('.widget-gallery-slide[aria-hidden=false] .analytics-widgets[inert]').isVisible());
 await page.locator('#analytics-add-weekly-workouts').click();
 await page.waitForSelector('[data-analytics-widget-id=weekly-workouts]');
 await page.locator('[data-action=analytics-widget-move][data-widget=weekly-workouts][data-direction="1"]').click();
 assert.equal((await analyticsIds())[1],widget);
 await page.screenshot({path:'/tmp/library-browser-analytics.png'});
 await click('analytics-edit');await switchView('dashboard');await click('dashboard-edit');await click('dashboard-add-widget');
 await chooseWeekly();await page.locator('#dashboard-add-weekly-workouts').click();
 await page.waitForSelector('[data-dashboard-module=weekly-workouts]');await click('dashboard-edit');
 await switchView('core-analytics');await click('analytics-edit');await removeWidget();await click('analytics-edit');
 assert((await page.evaluate(()=>WorkoutPreferences.get().dashboard.modules)).includes(widget));
 const chart=page.locator('[data-analytics-widget-id="muscle-distribution"]');
 await chart.locator('[data-basic-inspect]').first().click();
 await chart.locator('.basic-region-detail').click();
 await page.locator('#basic-chart-dialog [data-basic-settings]').first().click();
 assert(await page.locator('#basic-chart-dialog').isVisible());
 await page.locator('[data-basic-dismiss]').click();
 await page.evaluate(()=>{const settings=JSON.parse(localStorage.getItem('workout.settings'));settings.workspaceStart='core-analytics';localStorage.setItem('workout.settings',JSON.stringify(settings));});
 await context.setOffline(true);await page.reload();await ready();
 await page.waitForFunction(()=>!document.querySelector('#app-launch')&&WorkoutPlanningUI.getView()==='core-analytics');
 assert(!(await analyticsIds()).includes(widget));await click('analytics-edit');
 await click('analytics-widgets');await chooseWeekly();await page.locator('#analytics-add-weekly-workouts').click();
 await page.waitForSelector('[data-analytics-widget-id=weekly-workouts]');await click('analytics-edit');
 await switchView('templates');await click('template-add');await view('created');
 assert.equal(await page.locator('.library-browser-card').count(),3+dayIds.size);
 assert.equal(JSON.stringify((await snap()).sessions),initial);assert.deepEqual(errors,[]);
 console.log('PASS template and weekly libraries, preview return, download and add, archive and restore, plan-owned sessions, offline persistence, analytics placement and settings, order.');
 }catch(e){console.error('PAGE ERRORS',errors);if(page)console.error('SYNC',await page.evaluate(()=>{const s=WorkoutStore.getState();return {pending:s.pending,syncing:s.syncing,error:s.error,conflict:s.conflict};}));if(page){await page.screenshot({path:'/tmp/library-browser-failure.png'}).catch(()=>{});fs.writeFileSync('/tmp/library-browser-failure.txt',await page.locator('body').innerText());}throw e;}finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1});
