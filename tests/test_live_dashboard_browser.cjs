/* Live dashboard projections, real set completion and offline/cross-tab delivery. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/live-dashboard-'),out=process.env.QA_OUT||dir,port=process.env.QA_PORT||'18980',base='http://127.0.0.1:'+port;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port',port,'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',timezoneId:'Australia/Perth',locale:'en-AU'});p=await c.newPage();p.setDefaultTimeout(12000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await c.addInitScript(()=>{if(localStorage.getItem('workout.settings'))return;const modules=['start-workout-pill','training-week','muscle-volume-bars','lift-progression'],mergedWidgets=[{id:'merge-live',widgets:['muscle-volume-bars','lift-progression'],emphasis:'equal'}],widgetSettings={'training-week':{day:null},'lift-progression':{exerciseId:'ex-bench-press-barbell',metric:'estimated',range:'30',setup:'unknown'},basic:{days:30,libraryDefaults:true,mappingSource:'current'}};localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreGoals:true,coreAnalytics:true,templates:true,anatomyBackgroundLoad:false,scheme:'light',theme:'graphite',motion:'reduce',dashboard:{version:1,modules,mergedWidgets,widgetSettings,days:30,activePresetId:'live',starterPresetsVersion:1,focusPresetsVersion:1,presets:[{id:'live',name:'Live training',modules,mergedWidgets,widgetSettings,days:30}]}}));});
  const ready=page=>page.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  const sync=async page=>{await page.evaluate(()=>WorkoutStore.sync());await page.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);};
  await p.goto(base);await ready(p);
  await p.evaluate(async()=>{
   const store=WorkoutStore,bench=store.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');
   const exercise=(id,sets)=>({id,exercise_id:bench.id,name:bench.name,body_part:bench.body_part,category:bench.category,measurement:bench.measurement,notes:'',rest_seconds:0,superset_id:null,setup:null,sets});
   const when=new Date(Date.now()-2*86400000).toISOString(),current=new Date(Date.now()-60000).toISOString();
   await store.save('session',{id:'live-history',name:'Previous bench workout',notes:'',status:'completed',started_at:when,ended_at:when,exercises:[exercise('history-ex',[{id:'history-set',type:'normal',weight:80,reps:5,completed:true,completed_at:when,setup:null}])]});
   await store.save('session',{id:'live-current',name:'Current bench workout',notes:'Keep this note',status:'active',started_at:current,ended_at:null,exercises:[exercise('live-ex',[{id:'live-set-1',type:'normal',weight:60,reps:5,completed:false,completed_at:null,setup:null},{id:'live-set-2',type:'normal',weight:80,reps:6,completed:false,completed_at:null,setup:null}])]});
  });await sync(p);
  const history=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions.find(s=>s.id==='live-history')));
  const expect=async(chest,estimate,scope='#app')=>{await p.waitForFunction(({chest,estimate,scope})=>{const root=document.querySelector(scope),bar=root?.querySelector('[data-basic-explain="body.Chest"]'),value=root?.querySelector('.exchart-value');return (chest===null||Number(bar?.textContent)===chest)&&(estimate===null||Math.abs(parseFloat(value?.textContent)-estimate)<.06);},{chest,estimate,scope});};
  const update=async(patch,page=p)=>{await page.evaluate(async patch=>{const row=structuredClone(WorkoutStore.getState().sessions.find(s=>s.id==='live-current'));if(patch.set){const {index,...values}=patch.set;Object.assign(row.exercises[0].sets[index],values);if('completed' in values)row.exercises[0].sets[index].completed_at=values.completed?new Date().toISOString():null;}if(patch.status){row.status=patch.status;row.ended_at=patch.status==='active'?null:new Date().toISOString();}if(patch.daysAgo)row.started_at=new Date(Date.now()-patch.daysAgo*86400000).toISOString();await WorkoutStore.save('session',row);},patch);};
  const toggle=async id=>{await p.locator('.training-start-pill').click();await p.locator(`[data-action="toggle-set"][data-set-id="${id}"]`).click();await p.locator('[data-action="minimize-editor"]').click();await p.waitForSelector('.workout-dashboard');};
  await expect(1,93.3);await toggle('live-set-1');await expect(2,70);
  assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.id==='live-current').status),'active');
  assert.equal(await p.locator('#app .exchart-dot').count(),2);assert(await p.locator('#app [data-exchart-point]').last().getAttribute('aria-label').then(s=>s.includes('In progress')));
  await p.screenshot({path:out+'/live-first-set.png'});
  await toggle('live-set-2');await expect(3,96);assert.equal(await p.locator('#app .exchart-dot').count(),2);
  await toggle('live-set-2');await expect(2,70);
  // A second open tab delivers a stored change without navigating or reloading Dashboard.
  const second=await c.newPage();second.on('pageerror',e=>errors.push(e.message));await second.goto(base);await ready(second);
  await update({set:{index:0,weight:90}},second);await expect(2,105);
  await second.close();
  // Expanded lift data and its open source evidence update in place.
  await p.locator('[data-focus-widget=lift-progression] [data-focus-action=settings]').click();await p.locator('[data-action=focus-widget-detail]').click();await expect(null,105,'#modal-root');
  await p.locator('#modal-root [data-exchart-point]').last().click();assert(await p.locator('#modal-root .widget-inspector-card').isVisible());
  await update({set:{index:0,weight:100}});await expect(null,116.7,'#modal-root');assert(await p.locator('#modal-root .widget-inspector-card').isVisible());assert.match(await p.locator('#modal-root .widget-inspector-card').innerText(),/In progress/);assert.match(await p.locator('#modal-root .widget-inspector-card').innerText(),/100 kg × 5 reps/);await p.keyboard.press('Escape');assert.equal(await p.locator('#modal-root .widget-inspector-card').count(),0);assert(await p.locator('#modal-root .dashboard-full-widget').isVisible());
  await p.locator('#modal-root [data-action="close-modal"]').last().click();await expect(2,116.7);
  // The muscle total explanation labels its active source and recalculates too.
  await p.locator('#app [data-basic-explain="body.Chest"]').first().click();assert.match(await p.locator('#basic-chart-dialog').innerText(),/In progress/);
  await update({set:{index:1,completed:true}});await p.waitForFunction(()=>document.querySelector('.basic-explained-total strong')?.textContent==='3');
  await p.locator('#basic-chart-dialog [data-basic-dismiss]').click();await expect(3,116.7);
  await sync(p);await c.setOffline(true);
  await update({set:{index:0,completed:false}});await expect(2,96);await p.reload();await ready(p);await expect(2,96);
  await c.setOffline(false);await sync(p);await expect(2,96);
  const activeCounts=await p.evaluate(()=>({dots:document.querySelectorAll('#app .exchart-dot').length,chest:document.querySelector('#app [data-basic-explain="body.Chest"]').textContent}));
  await p.locator('#app [data-exchart-point]').last().click();await update({status:'completed'});await expect(2,96);assert(await p.locator('#app .widget-inspector-card').isVisible());assert(!(await p.locator('#app .widget-inspector-card').innerText()).includes('In progress'));await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(()=>({dots:document.querySelectorAll('#app .exchart-dot').length,chest:document.querySelector('#app [data-basic-explain="body.Chest"]').textContent})),activeCounts);
  assert.equal(await p.locator('#app [data-exchart-point][aria-label*="In progress"]').count(),0);
  await update({status:'active',daysAgo:60});await expect(1,93.3);
  await p.getByRole('button',{name:'Lift progression settings',exact:true}).click();await p.locator('[data-exchart-filter="range"]').selectOption('all');await p.locator('[data-focus-action="settings-done"]').click();assert.equal(await p.locator('#app .exchart-dot').count(),2);
  await p.locator('#app [data-widget-inspect*=live-current]').click();await update({status:'discarded'});await expect(1,93.3);assert.equal(await p.locator('.widget-inspector-card').count(),0);assert.equal(await p.locator('[data-widget-inspector-host] > [inert]').count(),0);assert.equal(await p.locator('#app .exchart-dot').count(),1);
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions.find(s=>s.id==='live-history'))),history);
  assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.id==='live-current').notes),'Keep this note');assert.deepEqual(errors,[]);
  const report={passed:true,realSetCompletion:true,checkUncheck:true,edits:true,singlePointPerWorkout:true,finishingDoesNotDoubleCount:true,discardRemoval:true,selectedRange:true,crossTab:true,expandedLiveChart:true,sourceEvidence:true,offlineReloadAndSync:true,historyPreserved:true,pageErrors:errors};fs.writeFileSync(out+'/verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 }catch(error){console.error(error);if(p){await p.screenshot({path:out+'/failure.png'}).catch(()=>{});fs.writeFileSync(out+'/failure.txt',await p.locator('body').innerText().catch(()=>''));}throw error;}finally{server.kill();await browser?.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
