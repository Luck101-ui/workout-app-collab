/* Profile-owned goal management and dashboard focus; disposable records only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/profile-goals-'),out=process.env.QA_OUT||tmp;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18914','--db',tmp+'/qa.db']);server.stderr.resume();let browser,p;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('Server '+c)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});p=await context.newPage();p.setDefaultTimeout(15000);const errors=[],writes=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,coreGoals:true,templates:true,anatomy:false,workspaceStart:'goals',workspaceOrder:['goals','dashboard','templates','core-analytics'],theme:'graphite',scheme:'dark',dashboard:{version:1,modules:['start-workout','goal-progress','template-chooser'],starterPresetsVersion:1}}));});
  await p.goto('http://127.0.0.1:18914');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get()&&navigator.serviceWorker.controller);await p.locator('.training-toolbar').waitFor();
  assert.equal(await p.evaluate(()=>WorkoutPlanningUI.getView()),'dashboard','legacy Goals opening screen migrates to Dashboard');
  assert(!(await p.evaluate(()=>WorkoutPreferences.workspaces().map(w=>w.key))).includes('goals'));
  await p.locator('[data-training-trigger][tabindex="0"]').click();assert.equal(await p.locator('[data-action=training-view][data-view=goals]').count(),1);await p.keyboard.press('Escape');
  const fixture=await p.evaluate(async()=>{
   WorkoutProfile.save({...WorkoutProfile.read(),name:'Luis'});
   await WorkoutStore.save('template',{id:'manager-plan',name:'Upper body plan',folder:'',notes:'',archived:false,version:0,exercises:[]});await WorkoutStore.sync();
   const goal=await WorkoutGroupsStore.command('goal-save',{title:'Existing target',kind:'manual',target:10,unit:'sessions',startDay:'2026-01-01'},[]);
   WorkoutPreferences.saveDashboardWidgetSettings('goalFocus',{id:goal,collapsed:false},WorkoutPreferences.get().dashboard.activePresetId);return goal;
  });await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().templates,WorkoutStore.getState().exercises]));const originalRecords=await records();
  const layout=()=>p.evaluate(()=>JSON.stringify(WorkoutPreferences.get().dashboard.presets.map(x=>({id:x.id,modules:x.modules}))));const originalLayout=await layout();
  const focus=()=>p.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSettings.goalFocus?.id);
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  const profile=async()=>{await p.getByRole('button',{name:'Profile',exact:true}).click();await p.locator('.profile-page').waitFor();};
  const manager=async()=>{await p.locator('[data-profile-widget=profile-goals] [data-action=groups-my-goals]').click();await p.locator('.goals-workspace').waitFor();};
  const list=async()=>{if(await p.locator('[data-manager-goal]').count())await p.getByRole('button',{name:'All goals',exact:true}).click();await p.locator('.goals-workspace').waitFor();};
  const dashboard=async()=>{
   await p.locator('[data-training-trigger][tabindex="0"]').click();
   await p.locator('[data-action=training-view][data-view=dashboard]').click();
  };
  const detail=async id=>{await p.locator(`.goals-list [data-action=groups-goal-open][data-id="${id}"]`).click();await p.locator(`[data-manager-goal="${id}"]`).waitFor();};
  const close=()=>p.locator('[data-action=close-modal]').last().click();
  await profile();await p.evaluate(()=>WorkoutProfileWidgets.handleAction('profile-widget-insert',{widget:'profile-goals'}));assert.equal(await p.locator('.profile-name h1').innerText(),'Luis');
  assert.equal(await p.locator('.profile-goals-link').count(),0);assert(await p.getByRole('button',{name:'Privacy',exact:true}).isVisible());
  await p.locator('[data-profile-widget=profile-goals] [data-action=groups-my-goals]').focus();await p.keyboard.press('Enter');await p.locator('.goals-workspace').waitFor();assert.equal(await p.getByRole('dialog').count(),0,'manager is a screen');assert.equal(await p.getByRole('heading',{name:'Goals',exact:true}).count(),1);assert.equal(await focus(),fixture);assert.equal(await layout(),originalLayout);
  await detail(fixture);assert.equal(await focus(),fixture);await list();await profile();
  await manager();await p.locator('.training-toolbar [data-action=groups-goal-start]').click();await p.getByRole('button',{name:'Create a custom target',exact:true}).click();
  await p.locator('[name=title]').fill('Five useful sessions');await p.locator('[name=kind]').selectOption('manual');await p.locator('[name=target]').fill('5');await p.locator('[name=unit]').fill('sessions');
  await p.locator('.goal-planning-fields summary').click();await p.locator('[name=templateId]').selectOption('manager-plan');await p.locator('[name=note]').fill('Keep this personal <img src=x>');await p.locator('#groups-goal-form [type=submit]').click();
  await p.locator('[data-manager-goal]').waitFor();const goal=await p.locator('[data-manager-goal]').getAttribute('data-manager-goal');assert.equal(await focus(),fixture,'creation does not change dashboard focus');assert.equal(await layout(),originalLayout);assert.equal(await p.locator('.goal-note img').count(),0);
  await p.locator('[data-manager-goal] [data-action=groups-goal-template]').click();await p.locator('[data-action=start-template]').waitFor();await close();assert.equal(await p.locator('[data-manager-goal]').getAttribute('data-manager-goal'),goal);
  await p.locator('[data-manager-goal] [data-action=groups-goal-edit]').click();await p.locator('[name=title]').fill('Five steady sessions');await p.locator('#groups-goal-form [type=submit]').click();await p.getByRole('dialog').waitFor({state:'detached'});assert.equal(await p.locator('[data-manager-goal]').getAttribute('data-manager-goal'),goal);assert.equal(await p.getByRole('dialog').count(),0);assert.equal(await focus(),fixture);
  await p.locator('#groups-progress-form [name=value]').fill('5');await p.locator('#groups-progress-form [type=submit]').click();await list();await p.locator('[data-action=groups-goal-filter][data-filter=achieved]').click();await detail(goal);await p.locator('[data-manager-goal] [data-action=groups-goal-archive]').click();await p.getByRole('button',{name:'Restore goal',exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:'Restore goal',exact:true}).count(),1);await list();await p.locator('[data-action=groups-goal-filter][data-filter=archived]').click();await detail(goal);await p.getByRole('button',{name:'Restore goal',exact:true}).click();
  await p.getByRole('button',{name:'Use on dashboard',exact:true}).click();await p.locator('.workout-dashboard[data-goal-focus]').waitFor();assert.equal(await focus(),goal);assert.equal(await layout(),originalLayout,'focus keeps saved widget layout');assert.deepEqual(await p.locator('[data-dashboard-module]').evaluateAll(els=>els.map(el=>el.dataset.dashboardModule)),['start-workout','template-chooser']);
  await p.getByRole('button',{name:'Goal details',exact:true}).click();await p.locator(`[data-manager-goal="${goal}"]`).waitFor();await list();await dashboard();assert(await p.getByRole('button',{name:'Goal details',exact:true}).isVisible());
  await p.locator('[data-action=groups-goal-picker]').click();await p.locator('[data-action=groups-goal-select]:not([data-id])').click();assert.equal(await p.locator('[data-goal-focus]').count(),0);assert.equal(await layout(),originalLayout);
  await profile();await manager();await p.locator('[data-action=groups-goal-filter][data-filter=active]').click();await p.locator('.training-toolbar [data-action=groups-goal-start]').click();await p.locator('[data-action=groups-goal-bench-example]').click();await p.locator('#groups-goal-start-form [type=submit]').click();await p.locator('[data-manager-goal]').waitFor();const strength=await p.locator('[data-manager-goal]').getAttribute('data-manager-goal');assert.equal(await focus(),null,'direction creation leaves focus alone');
  await p.getByRole('button',{name:'Use on dashboard',exact:true}).click();assert.equal(await p.locator('[data-goal-charts]').count(),1);assert.equal(await layout(),originalLayout);await p.getByRole('button',{name:'Goal details',exact:true}).click();assert.equal(await p.locator('[data-manager-goal]').getAttribute('data-manager-goal'),strength);await list();
  // Full-page manager and entry links fit phone/desktop widths and enlarged text.
  for(const scheme of ['light','dark'])for(const width of [320,390,430,1280])for(const textSize of [100,120]){
   await p.setViewportSize({width,height:844});await p.evaluate(v=>WorkoutAppearance.apply({...WorkoutPreferences.get(),...v}),{scheme,textSize});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.equal(await p.locator('.training-title[aria-label=Goals]').count(),1);if(textSize===120&&[320,390].includes(width)){await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(250);await p.screenshot({path:path.join(out,`manager-${scheme}-${width}.png`),fullPage:true});}
  }
  await dashboard();await profile();
  for(const width of [320,390,430]){await p.setViewportSize({width,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'light',textSize:120}));assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert(await p.locator('[data-profile-widget=profile-goals] [data-action=groups-my-goals]').isVisible());if(width===390)await p.screenshot({path:path.join(out,'profile-entry.png')});}
  await p.getByRole('button',{name:'Privacy',exact:true}).click();await p.getByRole('button',{name:'Back to Profile',exact:true}).click();assert(await p.locator('.profile-page').isVisible());
  await p.evaluate(()=>{const value=WorkoutPreferences.get();value.coreGoals=false;localStorage.setItem('workout.settings',JSON.stringify(value));});await context.setOffline(true);await p.reload();await p.locator('.training-toolbar').waitFor();assert.equal(await p.locator('[data-goal-focus]').count(),0);await profile();await manager();assert.equal(await p.locator('.goals-list .group-goal').count(),2,'manager retains active goals when dashboard goal tools are off');
  await p.goto('http://127.0.0.1:18914/#goals');await p.reload();await p.locator('.training-title[aria-label=Goals]').waitFor();assert.equal(await p.getByRole('dialog').count(),0,'legacy link opens full manager offline');
  assert.equal(await records(),originalRecords);assert.equal(await layout(),originalLayout);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,checks:'Profile Goals widget entry/keyboard/Training view navigation; full manager/details; old Training preference/link migration; create/edit/progress/archive/restore; existing identity/template links; no automatic dashboard mutation; explicit focus/clear; charts stay on Dashboard; 16 manager layouts and profile widths; privacy; disabled tools and offline; no workout writes or page errors',evidence:out}));
 }catch(e){if(p)await p.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});throw e;}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
