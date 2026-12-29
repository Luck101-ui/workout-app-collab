/* Compact Training navigation regression, using a disposable server/database. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/compact-training-qa-'),out=process.env.QA_OUT||dir;
 fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18843','--db',dir+'/qa.db']);let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[],writes=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,templates:false,programming:false,coreAnalytics:false,anatomy:false,discoverEnabled:false,workspaceStart:'dashboard',theme:'graphite',scheme:'dark',motion:'reduce',dashboard:{version:1,modules:['start-workout','recent-history'],starterPresetsVersion:1}}));});
  const ready=async()=>{await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!WorkoutStore.getState().syncing);await p.locator('.training-toolbar').waitFor();};
  await p.goto('http://127.0.0.1:18843');await ready();
  await p.evaluate(async()=>{const ex=WorkoutStore.getState().exercises.find(e=>e.measurement==='weight_reps'),at=new Date(Date.now()-86400000).toISOString();await WorkoutStore.save('session',{id:'compact-header-history',name:'Afternoon Workout',notes:'Preserve history',template_id:null,status:'completed',started_at:at,ended_at:new Date(Date.parse(at)+3600000).toISOString(),version:0,exercises:[{id:'compact-exercise',exercise_id:ex.id,name:ex.name,body_part:ex.body_part,category:ex.category,measurement:ex.measurement,notes:'',rest_seconds:90,superset_id:null,sets:[{id:'compact-set',type:'normal',weight:50,reps:8,duration:null,distance:null,completed:true,completed_at:at}]}]});await WorkoutStore.sync();});
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','exercises','weekly_plans'].map(k=>WorkoutStore.getState()[k]))),before=await records();
  let readonly=true;p.on('request',r=>{if(readonly&&new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  const account=()=>p.locator('.training-toolbar [data-action=settings]');
  const close=()=>p.locator('#modal-root [data-action=close-modal]').click();
  const prefs=()=>p.evaluate(()=>WorkoutPreferences.get());
  const setPrefs=async patch=>{await p.evaluate(patch=>{const {advancedAnalytics,...rest}=patch;if(advancedAnalytics!==undefined)localStorage.setItem('workout.analyticsBeta',JSON.stringify(advancedAnalytics));localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),...rest}));},patch);await p.reload();await ready();};
  assert.equal(await p.locator('.training-toolbar button').count(),3);
  assert.equal(await p.locator('.training-title-area h1').innerText(),'Training');
  assert.equal(await p.locator('.planner-nav,.dashboard-heading,.dashboard-edit-toolbar').count(),0);
  assert.equal(await p.locator('.training-toolbar [data-action=start-empty],.training-toolbar [data-action=screen-help]').count(),0);
  assert.equal(await p.locator('[data-dashboard-module=start-workout] .primary').count(),1);
  assert.equal(await p.locator('[data-dashboard-module=start-workout] .secondary').count(),0);
  assert.equal(await p.locator('[data-dashboard-module=recent-history] [data-action=weekly-review]').count(),1);
  await p.screenshot({path:path.join(out,'training-default-dark.png')});
  // Menus restore keyboard focus; Profile, Settings and Help remain reachable.
  await account().click();await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('#modal-root .sheet'));assert.equal(await p.evaluate(()=>document.activeElement.dataset.action),'settings');
  await p.locator('.training-toolbar [data-action=profile-open]').click();assert.equal(await p.locator('#modal-root .sheet').count(),0);await p.locator('[data-action=profile-back]').click();
  await account().click();assert(await p.getByRole('dialog',{name:'Settings',exact:true}).isVisible());await p.locator('[data-action=settings-close]').click();
  await account().click();assert(await p.locator('#settings-core-plugins').isVisible());await p.locator('[data-action=settings-close]').click();
  await account().click();await p.locator('[data-action=settings-screen-help]').click();assert(await p.locator('[data-help-done]').isVisible());await p.locator('[data-action=quick-start]').click();assert(await p.locator('#element-help-dialog').isVisible());await p.locator('[data-help-close]').first().click();await p.locator('[data-help-done]').click();assert.equal(await p.evaluate(()=>document.activeElement.dataset.action),'settings');
  // Edit mode retains the exact existing presets; layout controls disappear on Done/reload.
  const presets=JSON.stringify((await prefs()).dashboard);
  await p.getByRole('button',{name:'Customise dashboard',exact:true}).click();assert.equal(await p.locator('[data-dashboard-preset]').count(),0);assert(await p.locator('.dashboard-preset-title').isVisible());assert(await p.getByRole('button',{name:'Manage dashboard presets',exact:true}).isVisible());assert(await p.getByRole('button',{name:'Add widgets',exact:true}).isVisible());
  await p.getByRole('button',{name:'Add widgets',exact:true}).click();assert(await p.locator('.dashboard-widget-browser').isVisible());await close();
  await p.getByRole('button',{name:'Finish editing dashboard',exact:true}).click();assert.equal(await p.locator('[data-dashboard-preset]').count(),0);assert.equal(JSON.stringify((await prefs()).dashboard),presets);
  await p.locator('[data-action=weekly-review]').click();assert(await p.getByRole('dialog',{name:'Weekly review',exact:true}).isVisible());await close();
  // Selected optional views use labelled choices in the title, with no extra navigation row.
  await setPrefs({templates:true,programming:true,coreAnalytics:true,advancedAnalytics:true,anatomy:true,discoverEnabled:true,discoverPlacement:'training'});
  const views=['dashboard','templates','programming','core-analytics','advanced-analytics','anatomy','discover'];
  for(const view of views){await p.locator('[data-training-trigger][tabindex="0"]').click();assert.equal(await p.locator('.training-view-option').count(),7);await p.locator('.training-view-option[data-view="'+view+'"]').click();assert.equal(await p.evaluate(()=>WorkoutPlanningUI.getView()),view);assert.equal(await p.locator('.planner-nav').count(),0);assert.deepEqual(await p.locator('.training-toolbar .header-actions button').evaluateAll(es=>es.map(e=>e.dataset.action)),['profile-open','settings']);}
  await p.locator('[data-training-trigger][tabindex="0"]').click();await p.locator('.training-view-option[data-view=dashboard]').click();
  await p.screenshot({path:path.join(out,'training-optional-dark.png')});
  await p.locator('[data-training-trigger][tabindex="0"]').click();await p.screenshot({path:path.join(out,'training-views.png')});await p.keyboard.press('Escape');
  // Light/dark and enlarged text fit a narrow phone; controls retain touch targets.
  for(const scheme of ['light','dark']){
   await setPrefs({scheme,textSize:120});
   for(const width of [320,390,430,960]){
    await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert(await p.locator('.training-toolbar button').evaluateAll(items=>items.every(e=>e.getBoundingClientRect().height>=44)));
    await account().click();assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));if(width===320)await p.screenshot({path:path.join(out,'settings-'+scheme+'-320.png')});await p.locator('[data-action=settings-close]').click();
   }
  }
  await setPrefs({scheme:'dark',textSize:100,templates:false,programming:false,coreAnalytics:false,advancedAnalytics:false,anatomy:false,discoverEnabled:false});
  await p.setViewportSize({width:390,height:844});
  for(const safe of [0,47]){await p.evaluate(safe=>{document.documentElement.style.setProperty('--safe-top',safe+'px');scrollTo(0,300);},safe);assert.equal(await p.locator('.training-toolbar').evaluate(e=>Math.round(e.getBoundingClientRect().top)),safe);}
  await p.evaluate(()=>{document.documentElement.style.removeProperty('--safe-top');scrollTo(0,0);});
  assert.equal(await records(),before);assert.deepEqual(writes,[]);
  // No enabled plugin still has a start action; existing sessions resume offline.
  await setPrefs({coreDashboard:false});assert.equal(await p.evaluate(()=>WorkoutPlanningUI.getView()),'home');assert(await p.getByRole('button',{name:'Start Workout',exact:true}).isVisible());
  readonly=false;await p.getByRole('button',{name:'Start Workout',exact:true}).click();await p.locator('[data-action=minimize-editor]').click();await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing&&navigator.serviceWorker.controller);
  await context.setOffline(true);await p.reload();await ready();assert(await p.getByRole('button',{name:'Resume Workout',exact:true}).isVisible());await account().click();await p.keyboard.press('Escape');await p.getByRole('button',{name:'Resume Workout',exact:true}).click();assert(await p.locator('.editor-toolbar').isVisible());
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,evidence:out,checks:'consistent toolbar and title; zero/single/seven views; profile/settings/help; focus; presets and widget library; weekly review; 320–960px/light/dark/120%; safe areas; unchanged records and zero writes during navigation; offline start/resume'}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
