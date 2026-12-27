const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/focus-dashboard-'),qa=process.env.FOCUS_QA||'/tmp/focus-dashboard-evidence';fs.mkdirSync(qa,{recursive:true});
 const server=spawn('python3',['-B',path.join(require('node:path').resolve(__dirname,'..'),'server.py'),'--port','18888','--db',dir+'/qa.db']);let browser,p;
 try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)));});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});p=await context.newPage();p.setDefaultTimeout(10000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,coreGoals:true,templates:true,coreAnalytics:true,workspaceStart:'dashboard',scheme:'dark',theme:'graphite',dashboard:{version:1,modules:['start-workout'],days:7,starterPresetsVersion:1}}));});
 const ready=async()=>{await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);await p.locator('.training-toolbar').waitFor();};
 const reload=async()=>{await p.reload();await ready();},state=()=>p.evaluate(()=>WorkoutStore.getState()),prefs=()=>p.evaluate(()=>WorkoutPreferences.get());
 const sync=async()=>{await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);};
 const choose=async name=>{await p.getByRole('button',{name:'Customise dashboard',exact:true}).click();await p.getByRole('button',{name:'Manage dashboard presets',exact:true}).click();await p.getByRole('tab',{name:'Strength',exact:true}).click();await p.getByRole('button',{name:'Use '+name,exact:true}).click();await p.locator('.preset-manager').getByRole('button',{name:'Close',exact:true}).click();await p.getByRole('button',{name:'Finish editing dashboard',exact:true}).click();};
 const focus=(name)=>p.locator(`[data-focus-action="${name}"]`),close=()=>p.locator('[data-action="close-modal"]').last().click();
 const day=n=>focus('day').filter({has:p.locator('span')}).and(p.locator(`[data-day="${n}"]`)),selectDay=async n=>{if(await day(n).getAttribute('aria-pressed')!=='true')await day(n).click();};
 const wk=name=>p.locator(`[data-weekly-action="${name}"]`),act=name=>p.locator(`[data-action="${name}"]`).last(),plan=async()=>(await state()).weekly_plans.find(x=>x.id==='focus-week');
 const saveEditor=async()=>{await act('save-editor').click();await p.waitForSelector('.editor',{state:'detached'});await ready();assert.equal(await p.locator('.wk-detail').count(),0);};
 await p.goto('http://127.0.0.1:18888');await ready();assert.equal((await prefs()).dashboard.activePresetId,'default');assert.equal((await prefs()).dashboard.presets.length,5);
 await choose('Strength');assert.equal(await p.locator('[data-focus-widget]').count(),2);assert.equal(await p.locator('[data-focus-setting], [data-exchart-filter]').count(),0);await p.getByRole('button',{name:'Lift progression settings',exact:true}).click();assert(await p.getByRole('combobox',{name:'Recorded setup',exact:true}).isDisabled());await close();assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Lift progression settings');assert(await p.getByText('Your training week starts here').isVisible());assert(await p.getByText('No comparable sets yet').isVisible());
 await p.evaluate(async()=>{
  const store=WorkoutStore,bench=store.getState().exercises.find(e=>e.id==='ex-bench-press-barbell'),run=store.getState().exercises.find(e=>WorkoutDisciplines.resolve(e).disciplines.includes('cardio'));
  const ex=(e,i)=>({id:'ex-'+i,exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:90,superset_id:null,sets:[{id:'set-'+i,type:'normal',weight:e.measurement==='weight_reps'?60+i*2:null,reps:e.measurement==='weight_reps'?5:null,duration:['distance_duration','duration'].includes(e.measurement)?600:null,distance:e.measurement==='distance_duration'?2:null,completed:true,completed_at:new Date().toISOString()}]});
  for(let i=0;i<3;i++){const start=new Date(Date.now()-(4-i)*86400000).toISOString();await store.save('session',{id:'focus-history-'+i,name:'Strength day '+i,notes:'',status:'completed',template_id:null,started_at:start,ended_at:new Date(Date.parse(start)+3600000).toISOString(),exercises:[ex(bench,i)]});}
  const recent=store.getState().sessions[0].started_at;await store.save('session',{id:'focus-cardio',name:'Cardio day',notes:'',status:'completed',template_id:null,started_at:recent,ended_at:new Date(Date.parse(recent)+600000).toISOString(),exercises:[ex(run,7)]});
  const template={id:'focus-template',name:'Bench and accessories',notes:'',folder:'',archived:false,pinned:false,exercises:[ex(bench,9)]};template.exercises[0].sets=Array.from({length:3},(_,i)=>({...template.exercises[0].sets[0],id:'planned-'+i,completed:false,completed_at:null}));await store.save('template',template);
  await store.save('weekly_plan',{id:'focus-week',name:'My strength week',notes:'',week_start:null,phase_id:null,pinned:true,archived:false,slots:[{id:'monday',weekday:0,template_id:template.id,template},{id:'wednesday',weekday:2,template_id:template.id,template}]});await store.sync();
 });await sync();await reload();
 assert.equal(await p.locator('[data-exchart-card]').count(),1);assert.equal(await p.locator('[data-exchart-card=estimated]').count(),1);
 await selectDay(0);assert.match(await p.locator('.focus-day-preview').innerText(),/3 sets/);assert.match(await p.locator('.focus-day-preview').innerText(),/Bench/);
 const before=JSON.stringify((await state()).sessions);
 // Deselecting collapses the preview and persists per preset, including offline reload.
 const originalSlots=JSON.stringify((await plan()).slots),library=JSON.stringify((await state()).templates);
 await day(0).click();assert(await p.locator('.focus-day-preview').isHidden());assert.equal(await focus('day').filter({has:p.locator('span')}).and(p.locator('[aria-pressed=true]')).count(),0);assert.equal((await prefs()).dashboard.widgetSettings['training-week'].day,null);
 assert.equal(await day(0).getAttribute('aria-expanded'),'false');assert.equal(await p.evaluate(()=>document.activeElement.dataset.day),'0');
 await context.setOffline(true);await reload();assert(await p.locator('.focus-day-preview').isHidden());await context.setOffline(false);await sync();
 await choose('Strength + Hypertrophy');assert(await p.locator('.focus-day-preview').isVisible());await choose('Strength');assert(await p.locator('.focus-day-preview').isHidden());
 await p.screenshot({path:path.join(qa,'collapsed-week.png'),fullPage:true});
 await day(0).focus();await p.keyboard.press('Enter');assert(await p.locator('.focus-day-preview').isVisible());assert.equal(await day(0).getAttribute('aria-expanded'),'true');
 // Cancelling an empty-day assignment makes no changes and restores keyboard focus.
 await selectDay(1);assert(await focus('add-workout').isVisible());await p.screenshot({path:path.join(qa,'empty-day.png'),fullPage:true});
 await focus('add-workout').click();assert.match(await p.locator('#weekly-assignment-form').innerText(),/My strength week/);assert.equal(await p.locator('#weekly-assignment-form [name=weekday]').inputValue(),'1');assert(await p.locator('#weekly-assignment-form [name=weekday]').isDisabled());
 await p.locator('[data-plan-action=modal-close][aria-label=Close]').click();await p.waitForSelector('#weekly-assignment-form',{state:'detached'});assert.equal(JSON.stringify((await plan()).slots),originalSlots);assert.equal(await p.evaluate(()=>document.activeElement.dataset.day),'1');
 // Failed local creation keeps the form; retry creates a plan-owned workout on Tuesday.
 await focus('add-workout').click();await p.evaluate(()=>{window.originalPlanSave=WorkoutStore.save;WorkoutStore.save=async()=>{throw Error('Simulated plan save failure');};});await wk('create-workout').click();await p.getByText('Simulated plan save failure',{exact:true}).waitFor();assert.equal(await p.locator('.editor').count(),0);assert.equal(JSON.stringify((await plan()).slots),originalSlots);await p.evaluate(()=>WorkoutStore.save=window.originalPlanSave);
 await wk('create-workout').click();await p.waitForSelector('.editor');assert.equal(await p.locator('.center-title').textContent(),'Weekly workout');await p.getByRole('textbox',{name:'Template name',exact:true}).fill('Tuesday technique');await p.getByRole('textbox',{name:'Template name',exact:true}).blur();await saveEditor();
 assert.equal((await plan()).slots.filter(s=>s.weekday===1).length,1);assert.match(await p.locator('.focus-day-preview').innerText(),/Tuesday technique/);assert(await focus('edit-workout').isVisible());
 // A blank saved workout can be reopened and completed directly from the dashboard.
 await focus('edit-workout').click();await p.waitForSelector('.editor');await act('add-exercises').click();await p.locator('[data-action=pick-exercise][data-id=ex-bench-press-barbell]').click();await act('add-picked').click();await p.waitForSelector('[data-search=picker]',{state:'detached'});await saveEditor();assert(await focus('start').isVisible());assert.match(await p.locator('.focus-day-preview').innerText(),/Bench Press/);
 assert.equal(JSON.stringify((await state()).templates),library);assert.equal(JSON.stringify((await plan()).slots.filter(s=>[0,2].includes(s.weekday))),originalSlots);
 // Copy onto a different empty day while offline, then reload and sync without leaving the dashboard.
 await sync();await context.setOffline(true);await selectDay(3);await focus('add-workout').click();await wk('choose-template').and(p.locator('[data-template=focus-template]')).click();await p.locator('#weekly-assignment-form [type=submit]').click();await p.waitForSelector('#weekly-assignment-form',{state:'detached'});assert.equal(await p.locator('.wk-detail').count(),0);assert.equal((await plan()).slots.filter(s=>s.weekday===3).length,1);assert.equal(await day(3).getAttribute('aria-pressed'),'true');await reload();assert.match(await p.locator('.focus-day-preview').innerText(),/3 sets/);assert((await state()).pending>0);await context.setOffline(false);await sync();
 assert.equal(JSON.stringify((await state()).templates),library);assert.equal(JSON.stringify((await state()).sessions),before);
 const second=await context.newPage();await second.goto('http://127.0.0.1:18888');await second.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await second.evaluate(()=>WorkoutStore.getState().weekly_plans.find(p=>p.id==='focus-week').slots.filter(s=>[1,3].includes(s.weekday)).length),2);await second.close();await selectDay(0);

 // Starting from the preview uses the selected weekly-owned workout.
 await choose('Strength');await selectDay(0);await focus('start').click();await p.waitForSelector('.editor');const started=(await state()).sessions.find(s=>s.status==='active');assert(started);assert.equal(started.exercises[0].sets.length,3);assert.equal(started.name,'Bench and accessories');assert.deepEqual(errors,[]);
 // Empty-day Start is a live session action, separate from the reusable plan.
 const plansBeforeStart=JSON.stringify((await state()).weekly_plans),templatesBeforeStart=JSON.stringify((await state()).templates);
 await act('minimize-editor').click();await selectDay(6);
 const emptyStart=()=>p.locator('.focus-day-actions [data-action="start-empty"]');
 assert(await emptyStart().isVisible());assert(await focus('add-workout').isVisible());
 await emptyStart().click();assert(await p.getByRole('dialog',{name:'Workout in Progress',exact:true}).isVisible());
 assert.equal((await state()).sessions.filter(s=>s.status==='active').length,1);
 await p.locator('#modal-root [data-action=resume]').click();assert(await p.locator('.editor').isVisible());
 assert.equal((await state()).sessions.find(s=>s.status==='active').id,started.id);
 await act('minimize-editor').click();await emptyStart().click();await act('cancel-existing-prompt').click();await act('confirm-action').click();
 await p.waitForFunction(()=>!WorkoutStore.getState().sessions.some(s=>s.status==='active'&&!s.deleted));
 await sync();
 for(const scheme of ['light','dark']){
  await p.evaluate(scheme=>localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),scheme,textSize:120})),scheme);await reload();await selectDay(6);
  for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});
   assert(await p.locator('.focus-day-preview').evaluate(e=>e.scrollWidth<=e.clientWidth));
   assert(await p.locator('.focus-day-actions button').evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44)));
   await p.locator('[data-focus-widget=training-week]').screenshot({path:path.join(qa,`empty-day-${scheme}-${width}.png`)});
  }
 }
 await p.setViewportSize({width:390,height:844});
 await context.setOffline(true);await emptyStart().focus();await p.keyboard.press('Enter');await p.waitForSelector('.editor');
 const blank=(await state()).sessions.find(s=>s.status==='active'&&!s.deleted);assert(blank);assert.equal(blank.template_id,null);assert.deepEqual(blank.exercises,[]);
 assert.equal(JSON.stringify((await state()).weekly_plans),plansBeforeStart);assert.equal(JSON.stringify((await state()).templates),templatesBeforeStart);
 await act('minimize-editor').click();await reload();await selectDay(6);await emptyStart().click();
 assert(await p.getByRole('dialog',{name:'Workout in Progress',exact:true}).isVisible());await p.locator('#modal-root [data-action=resume]').click();
 assert.equal((await state()).sessions.find(s=>s.status==='active'&&!s.deleted).id,blank.id);
 assert.equal(JSON.stringify((await state()).sessions.filter(s=>s.status==='completed')),before);
 assert.deepEqual(errors,[]);
 console.log('PASS empty-day Start / Add separation, blank offline start/reload/resume, active-session guard, planned start, template copy/create/edit/cancel/failure, unchanged library/history/plans; eight responsive empty-day layouts and zero page errors.');
 }catch(e){if(p){console.log(await p.evaluate(()=>({error:WorkoutStore.getState().error,pending:WorkoutStore.getState().pending})).catch(()=>null));await p.screenshot({path:path.join(qa,'failure.png'),fullPage:true}).catch(()=>{});fs.writeFileSync(path.join(qa,'failure.txt'),await p.locator('body').innerText().catch(()=>''));}throw e;}finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
