/* Dashboard visit lifecycle, with disposable data and real navigation clicks. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/dashboard-edit-reset-'),base='http://127.0.0.1:18771';
 const server=spawn('python3',['-B','server.py','--port','18771','--db',dir+'/qa.sqlite3'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  await context.addInitScript(()=>{
   if(localStorage.getItem('workout.settings'))return;
   const modules=['start-workout','weekly-workouts'];
   localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,coreGoals:true,templates:true,groups:true,historyEnabled:true,exercisesEnabled:true,workspaceStart:'dashboard',anatomyBackgroundLoad:false,dashboard:{version:1,activePresetId:'main',starterPresetsVersion:1,modules,days:7,presets:[{id:'main',name:'Main',modules,days:7}]}}));
  });
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  const edit=()=>p.locator('#app [data-action=dashboard-edit]'),dashboard=p.locator('.workout-dashboard');
  const editing=async(expected)=>{
   await p.waitForFunction(value=>document.querySelector('.workout-dashboard')?.classList.contains('is-editing')===value,expected);
   assert.equal(await edit().getAttribute('aria-expanded'),String(expected));
   assert.equal(await p.locator('#dashboard-preset-controls').isVisible(),expected);
   assert.equal(await p.locator('[data-action=dashboard-add-widget]').isVisible(),expected);
  };
  const begin=async()=>{await edit().click();await editing(true);};
  const tab=key=>p.locator(`.bottom-nav [data-tab="${key}"]`).click();
  const view=async key=>{if(await dashboard.evaluate(e=>e.classList.contains('is-editing')).catch(()=>false))await edit().click();await p.locator('[data-training-trigger=large]').click();await p.locator(`[data-action=training-view][data-view="${key}"]`).click();};
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','exercises'].map(k=>WorkoutStore.getState()[k])));
  const before=await records();await editing(false);
  // Every reported bottom-tab departure starts a fresh dashboard visit.
  for(const key of ['exercises','groups','history']){await begin();await tab(key);assert.equal(await dashboard.count(),0);await tab('start');await editing(false);}
  // Training view navigation uses the shared planner transition.
  for(const key of ['templates']){await begin();await view(key);assert.equal(await dashboard.count(),0);await view('dashboard');await editing(false);}
  await begin();await p.evaluate(()=>WorkoutPlanningUI.setView('templates'));await p.evaluate(()=>WorkoutPlanningUI.setView('dashboard'));await editing(false);
  // Same-page renders, overlays and saved module changes keep the current edit session.
  await begin();await tab('start');await editing(true);await p.evaluate(()=>WorkoutPlanningUI.setView('dashboard'));await editing(true);
  await p.locator('[data-action=dashboard-add-widget]').click();await p.locator('#modal-root [data-action=close-modal]').last().click();await editing(true);
  assert.equal(await p.locator('#app [data-action=settings]').count(),0);await p.getByRole('button',{name:'Manage dashboard presets',exact:true}).click();await p.locator('.preset-manager').getByRole('button',{name:'Close',exact:true}).click();await editing(true);
  await p.locator('[data-dashboard-module=weekly-workouts] [data-operation=remove]').click();await editing(true);
  const saved=await p.evaluate(()=>WorkoutPreferences.get().dashboard);assert(!saved.modules.includes('weekly-workouts'));
  await tab('history');await tab('start');await editing(false);assert.deepEqual(await p.evaluate(()=>WorkoutPreferences.get().dashboard),saved);
  // A full-screen profile is also a departure, with its own return path.
  await begin();await edit().click();await p.locator('#app [data-action=profile-open]').first().click();assert.equal(await dashboard.count(),0);await p.locator('[data-action=profile-back]').click();await editing(false);
  assert.equal(await records(),before);
  // Starting a workout leaves Dashboard even while Training remains selected.
  await begin();await p.locator('[data-action=quick-start]').first().click();await p.waitForFunction(()=>!!document.querySelector('.editor-header'));
  await p.locator('[data-action=minimize-editor]').click();await editing(false);
  // Done still works; offline navigation does not restore edit mode or lose layout.
  await begin();await edit().click();await editing(false);await context.setOffline(true);
  await begin();await tab('exercises');await tab('start');await editing(false);
  await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await editing(false);assert.deepEqual(await p.evaluate(()=>WorkoutPreferences.get().dashboard),saved);
  assert.deepEqual(errors,[]);
  console.log('PASS dashboard edit reset: three main tabs, Training views/title menu, profile/workout exits, same-page refresh, library/preset overlays, saved layout, Done and offline return/reload.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
