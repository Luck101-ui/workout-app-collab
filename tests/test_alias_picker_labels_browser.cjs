/* Shared exercise chooser and client-specific labels, on a disposable profile. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{chromium}=require('playwright');

(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'alias-picker-'));
 const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'sample.db')],
   {cwd:path.resolve(__dirname,'..'),stdio:['ignore','pipe','ignore']});
 let browser;
 try{
  const [out]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Disposable server failed to start')})]);
  const origin=String(out).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'}),errors=[];
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({
    navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreAnalytics:true,coreGoals:true,programming:true,templates:true,
    dashboard:{version:1,modules:['exercise-watchlist','lift-progression','effort-profile'],starterPresetsVersion:1,focusPresetsVersion:1}
   }));
  });
  await p.goto(origin);
  await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!WorkoutStore.getState().syncing);
  const id='ex-romanian-deadlift-dumbbell',alias='DB RDL';
  const before=await p.evaluate(async({id,alias})=>{
   const data=WorkoutStore.getState(),e=data.exercises.find(e=>e.id===id);
   await WorkoutStore.setPreferredLabel(id,alias);
   const preset=WorkoutPreferences.get().dashboard.activePresetId;
   WorkoutPreferences.saveDashboardWidgetSettings('lift-progression',{exerciseId:id},preset);
   return e;
  },{id,alias});
  const labels=await p.evaluate(id=>{
   const data=WorkoutStore.getState(),e=data.exercises.find(e=>e.id===id);
   const text=(markup,selector)=>new DOMParser().parseFromString(markup,'text/html').querySelector(selector)?.textContent.trim();
   const record=WorkoutRecordBook.defaultRecord(e,'sample-record');
   const completed={id:'sample',status:'completed',name:'Test',started_at:new Date(Date.now()-60000).toISOString(),
    ended_at:new Date().toISOString(),exercises:[{id:'slot',exercise_id:id,name:e.name,measurement:e.measurement,
    sets:[{id:'set',type:'normal',completed:true,weight:60,reps:8}]}]};
   const charts=WorkoutAnalyticsUI.renderCharts({exercises:data.exercises,sessions:[completed]});
   return [
    text(WorkoutNeedsWidgets.modal({type:'needs-settings',widgetId:'effort-profile',values:{exerciseId:id}}),'[data-needs-action=choose-exercise] > span'),
    text(WorkoutGroupsUI.modalMarkup({type:'groups-goal-start',draft:{intent:'strength',exerciseId:id}}),'[data-action=groups-goal-choose-exercise] > span'),
    text(WorkoutRecordBookUI.render({records:[record]}),'.record-book-name'),
    text(WorkoutRecordBookUI.settings({records:[record]}),'.record-book-settings strong'),
    text(WorkoutFocusWidgets.render('lift-progression'),'[data-focus-action=choose-lift] > span'),
    text(charts,'[data-analytics-exercise=chartExercise] > span')
   ];
  },id);
  assert.deepEqual(labels,Array(6).fill(alias));
  await p.evaluate(async()=>{
   await WorkoutPlanningUI.setView('plan');
   const add=document.createElement('button');
   add.dataset.planAction='add-exercises';
   document.body.append(add);
   add.click();
   add.remove();
  });
  const picker=p.locator('.exercise-picker-sheet');
  await picker.locator('[data-search=picker]').fill('D.B. R.D.L.');
  await picker.locator('.exercise-row[data-id="'+id+'"]').click();
  assert.match(await picker.locator('.picker-selected-chips').innerText(),/DB RDL/);
  await picker.locator('[data-action=add-picked]').click();
  await p.waitForFunction(()=>WorkoutStore.getState().plans.some(plan=>plan.exercises.length));
  const snapshot=await p.evaluate(id=>({
   exercise:WorkoutStore.getState().exercises.find(e=>e.id===id),
   slot:WorkoutStore.getState().plans[0].exercises[0]
  }),id);
  await p.evaluate(id=>{
   const options=document.createElement('button');
   options.dataset.planAction='exercise-options';
   options.dataset.id=id;
   document.body.append(options);
   options.click();
   options.remove();
  },snapshot.slot.id);
  assert.equal((await p.locator('#planner-modal-root .sheet-heading h2').textContent()).trim(),alias);
  assert.equal(snapshot.slot.name,before.name);
  assert.equal(snapshot.slot.exercise_id,id);
  assert.deepEqual(snapshot.exercise,before);
  assert.deepEqual(errors,[]);
  console.log('PASS aliases across planner, goals, dashboard, record book and analytics with canonical saved plan and exercise');
 }finally{
  await browser?.close();
  if(server.exitCode===null){server.kill();await once(server,'exit');}
  fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1});
