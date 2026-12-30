const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const port=process.env.MERGE_PORT||'18916',base='http://127.0.0.1:'+port;
 const dir=fs.mkdtempSync('/tmp/dashboard-merge-'),qa=process.env.MERGE_QA||path.join(require('node:path').resolve(__dirname,'..'),'..','qa');fs.mkdirSync(qa,{recursive:true});
 const server=spawn('python3',['-B',path.join(require('node:path').resolve(__dirname,'..'),'server.py'),'--port',port,'--db',dir+'/qa.db']);let browser,p;server.stderr.resume();
 try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)));});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',timezoneId:'Australia/Perth'});p=await c.newPage();p.setDefaultTimeout(10000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,coreGoals:true,templates:true,coreAnalytics:true,workspaceStart:'dashboard',scheme:'light',theme:'graphite',anatomyBackgroundLoad:false,dashboard:{version:1,modules:['start-workout-pill','training-week','lift-progression','bodyweight-trend','weekly-workouts','core-overview','muscle-distribution'],days:30,widgetSettings:{'training-week':{day:null},'lift-progression':{exerciseId:'ex-bench-press-barbell',metric:'estimated',range:'all'},basic:{days:30,libraryDefaults:true}},starterPresetsVersion:1,focusPresetsVersion:1}}));});
 const ready=async()=>{await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);await p.locator('.training-toolbar').waitFor();};
 const reload=async()=>{await p.reload();await ready();},prefs=()=>p.evaluate(()=>WorkoutPreferences.get()),records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','exercises'].map(k=>WorkoutStore.getState()[k])));
 await p.goto(base);await ready();
 const original=await records();
 await p.evaluate(()=>{
  const prefs=WorkoutPreferences.get(),layout=prefs.dashboard;
  layout.mergedWidgets=[{id:'merge-old',widgets:['lift-progression','bodyweight-trend']}];
  layout.widgetSizes={'lift-progression':'medium','bodyweight-trend':'small'};
  localStorage.setItem('workout.settings',JSON.stringify(prefs));
  localStorage.setItem('workout.profileWidgets',JSON.stringify({self:{widgets:['recent-history','activity-calendar'],mergedWidgets:[{id:'merge-profile',widgets:['recent-history','activity-calendar']}]}}));
 });
 await c.setOffline(true);await reload();
 assert.equal(await p.locator('[data-dashboard-module=lift-progression].dashboard-size-medium').count(),1);
 assert.equal(await p.locator('[data-dashboard-module=bodyweight-trend].dashboard-size-small').count(),1);
 await p.locator('[data-focus-widget=bodyweight-trend] [data-focus-action=settings]').click();
 await p.locator('[data-action=focus-widget-detail]').click();
 await p.locator('.dashboard-full-widget [data-focus-widget=bodyweight-trend]').waitFor();
 await p.locator('#modal-root .sheet-grabber').click();
 if(await p.locator('[data-focus-action=settings-done]').count())await p.locator('[data-focus-action=settings-done]').click();
 await p.locator('[data-action=dashboard-edit]').click();
 await p.locator('[data-action=widget-resize][data-widget=lift-progression]').click();
 await p.locator('[data-action=widget-resize-set][data-size=small]').click();
 await p.locator('[data-dashboard-module=lift-progression].dashboard-size-small').waitFor();
 await p.locator('[data-action=dashboard-add-widget]').click();
 assert.equal(await p.getByRole('button',{name:'Merge widgets'}).count(),0);
 await p.locator('#modal-root .sheet-grabber').click();
 await p.locator('[data-action=dashboard-edit]').click();
 await p.locator('[data-action=profile-open]').click();
 assert.deepEqual(await p.locator('[data-profile-unit]').evaluateAll(cards=>cards.map(w=>w.dataset.profileUnit)),['recent-history','activity-calendar']);
 await p.locator('[data-action=profile-edit]').click();
 await p.locator('[data-action=profile-widget-add]').click();
 await p.locator('[data-widget-gallery-track]').waitFor();
 assert.equal(await p.getByRole('button',{name:'Merge widgets'}).count(),0);
 assert.equal(await records(),original);assert.deepEqual(errors,[]);
 console.log('PASS offline Dashboard and Profile layout upgrade and both widget pickers.');
 }catch(e){if(p){await p.screenshot({path:qa+'/failure.png',fullPage:true}).catch(()=>{});fs.writeFileSync(qa+'/failure.txt',await p.locator('body').innerText().catch(()=>''));}throw e;}finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
