/* Real pointer/touch/keyboard ordering against disposable data. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/workout-reorder-'),out=process.env.QA_OUT||dir,base='http://127.0.0.1:18861';fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18861','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});p=await context.newPage();p.setDefaultTimeout(12000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  const prefs=()=>p.evaluate(()=>WorkoutPreferences.get());
  const setPrefs=async patch=>{await p.evaluate(patch=>{localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),...patch}));},patch);await p.reload();await ready();};
  const close=()=>p.locator('#modal-root [data-action=close-modal]').click();
  const settings=async section=>{await p.locator('[data-action=settings]').click();await p.locator(`[data-section="${section}"]`).first().click();};
  const leaveSettings=()=>p.locator('[data-action=settings-close]').click();
  const list=kind=>p.locator(`[data-reorder-list="${kind}"]`).filter({visible:true});
  const order=kind=>list(kind).locator('[data-reorder-key]').evaluateAll(es=>es.map(e=>e.dataset.reorderKey));
  const row=(kind,key)=>list(kind).locator(`[data-reorder-key="${key}"]`),handle=(kind,key)=>row(kind,key).locator('[data-reorder-handle]');
  const startExerciseReorder=async()=>{
   await p.locator('[data-action=editor-options]').click();
   await p.locator('[data-action=reorder-exercises]').click();
  };
  async function keyboard(kind,key,moves,save=true){const h=handle(kind,key);await h.scrollIntoViewIfNeeded();await h.focus();await p.keyboard.press('Space');for(const move of moves)await p.keyboard.press(move);await p.keyboard.press(save?'Enter':'Escape');await p.waitForFunction(()=>!document.querySelector('.is-reordering'));}
  async function drag(kind,from,to,after=false,touch=false){
   await handle(kind,from).scrollIntoViewIfNeeded();const a=await handle(kind,from).boundingBox(),b=await row(kind,to).boundingBox();const x=a.x+a.width/2,y=a.y+a.height/2,tx=Math.min(b.x+b.width-8,x),ty=b.y+(after?b.height-6:6);
   assert(ty>0&&ty<844,'target must be visible');
   if(touch){const c=await context.newCDPSession(p);await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=12;i++)await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(tx-x)*i/12,y:y+(ty-y)*i/12}]});await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach();}
   else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(tx,ty,{steps:12});await p.mouse.up();}
   await p.waitForFunction(()=>!document.querySelector('.is-reordering'));
  }
  await p.goto(base);await ready();
  // The sparse list represents the supplied screenshot; hidden slots stay fixed.
  await setPrefs({coreDashboard:true,templates:true,coreAnalytics:true,anatomy:true,programming:false,hiddenWorkspaces:[],workspaceStart:'dashboard',workspaceOrder:['templates','programming','core-analytics','advanced-analytics','anatomy','dashboard','discover']});
  const normalized=rows=>rows.map(ex=>({...ex,muscle_attribution:ex.muscle_attribution??null,sets:ex.sets.map(s=>({...s,muscle_attribution:s.muscle_attribution??null}))}));
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','exercises','plans','weekly_plans'].map(k=>WorkoutStore.getState()[k]))),before=await records();
  await settings('layout');await p.getByRole('button',{name:'Reorder training views'}).click();await list('workspace').scrollIntoViewIfNeeded();assert.deepEqual(await order('workspace'),['templates','core-analytics','anatomy','dashboard']);
  await drag('workspace','dashboard','templates',false,true);assert.deepEqual(await order('workspace'),['dashboard','templates','core-analytics','anatomy']);assert.equal(await p.evaluate(()=>WorkoutPlanningUI.getView()),'dashboard');assert.equal((await prefs()).workspaceOrder[1],'programming');assert.equal((await prefs()).workspaceOrder[3],'advanced-analytics');
  await p.screenshot({path:out+'/training-views.png'});
  const saved=(await prefs()).workspaceOrder;
  await keyboard('workspace','dashboard',['End'],false);assert.deepEqual((await prefs()).workspaceOrder,saved);assert(await list('workspace').isVisible());
  await keyboard('workspace','dashboard',['End']);assert.deepEqual(await order('workspace'),['templates','core-analytics','anatomy','dashboard']);assert.equal(await p.evaluate(()=>document.activeElement.closest('[data-reorder-key]')?.dataset.reorderKey),'dashboard');
  await drag('workspace','templates','anatomy',true);assert.deepEqual(await order('workspace'),['core-analytics','anatomy','templates','dashboard']);await drag('workspace','templates','core-analytics',false);
  // Failed preference storage retains the previous order and reports the failure.
  const beforeFailure=(await prefs()).workspaceOrder;
  await p.evaluate(()=>{window.savedSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='workout.settings')throw Error('Storage full');return savedSetItem.call(this,key,value);};});
  await keyboard('workspace','dashboard',['Home']);assert.deepEqual((await prefs()).workspaceOrder,beforeFailure);assert.match(await p.locator('[aria-live=polite][aria-atomic=true]').innerText(),/Could not save/);
  await p.evaluate(()=>{Storage.prototype.setItem=window.savedSetItem;delete window.savedSetItem;});
  // Pointer cancellation, a tap, and a drop outside the list cannot reorder or navigate.
  const h=handle('workspace','templates'),box=await h.boundingBox();await h.click();assert(await list('workspace').isVisible());
  await p.mouse.move(box.x+20,box.y+20);await p.mouse.down();await p.mouse.move(box.x+20,box.y+80);await p.keyboard.press('Escape');await p.mouse.up();assert.deepEqual(await order('workspace'),['templates','core-analytics','anatomy','dashboard']);
  await p.mouse.move(box.x+20,box.y+20);await p.mouse.down();await p.mouse.move(0,box.y+100,{steps:8});await p.mouse.up();assert.deepEqual(await order('workspace'),['templates','core-analytics','anatomy','dashboard']);
  // A concurrently changed setting rejects a stale drag instead of overwriting it.
  await h.focus();await p.keyboard.press('Space');await p.keyboard.press('End');await p.evaluate(()=>{const p=WorkoutPreferences.get();p.workspaceOrder.reverse();localStorage.setItem('workout.settings',JSON.stringify(p));});const concurrent=(await prefs()).workspaceOrder;await p.keyboard.press('Enter');assert.deepEqual((await prefs()).workspaceOrder,concurrent);
  await p.keyboard.press('Escape');await p.reload();await ready();await p.locator('.training-title-area [data-action=training-views]').click();assert.deepEqual(await p.locator('.training-view-option').evaluateAll(es=>es.map(e=>e.dataset.view)),concurrent.filter(k=>['templates','core-analytics','anatomy','dashboard'].includes(k)));
  // Row body still chooses a view after dragging.
  await p.locator('.training-view-option[data-view=templates]').click();assert.equal(await p.evaluate(()=>WorkoutPlanningUI.getView()),'templates');
  await p.evaluate(()=>WorkoutPlanningUI.setView('dashboard'));
  await settings('layout');await p.getByRole('button',{name:'Reorder training views'}).click();
  let ids=await order('bottom');await keyboard('bottom',ids.at(-1),['Home']);assert.deepEqual(await order('bottom'),[ids.at(-1),...ids.slice(0,-1)]);
  await p.locator('[data-action=settings-bottom-reset]').click();assert.equal((await prefs()).bottomTabOrder,null);
  ids=await order('workspace');await keyboard('workspace',ids.at(-1),['Home']);assert.deepEqual(await order('workspace'),[ids.at(-1),...ids.slice(0,-1)]);

  // All controls fit narrow phones, enlarged text, and both colour schemes.
  for(const scheme of ['dark','light'])for(const width of [320,390,430]){await p.setViewportSize({width,height:844});await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:120,scheme}),scheme);assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1),`settings overflow ${width}/${scheme}`);assert(await p.locator('[data-reorder-handle]').evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44)));}
  await p.screenshot({path:out+'/settings-320.png'});await p.setViewportSize({width:390,height:844});await leaveSettings();
  await settings('feature-templates');await p.getByRole('button',{name:'Reorder page sections'}).click();
  ids=await order('sections');await keyboard('sections',ids.at(-1),['Home']);
  assert.deepEqual((await prefs()).order,[ids.at(-1),...ids.slice(0,-1)]);await leaveSettings();
  await settings('feature-anatomy');ids=await order('anatomy');await keyboard('anatomy',ids.at(-1),['Home']);assert.deepEqual((await prefs()).anatomyViewOrder,[ids.at(-1),...ids.slice(0,-1)]);await leaveSettings();
  // Dashboard remains preset-specific, and Basic/Advanced widget order is independent.
  await setPrefs({dashboard:{version:1,modules:['start-workout','training-week','template-chooser'],days:7}});
  const other=(await prefs()).analyticsWidgets;
  await p.locator('.training-toolbar [data-action=dashboard-edit]').click();await keyboard('dashboard','template-chooser',['Home']);assert.deepEqual((await prefs()).dashboard.modules,['template-chooser','start-workout','training-week']);assert.deepEqual((await prefs()).analyticsWidgets,other);
  await keyboard('dashboard','training-week',['Home']);assert.deepEqual((await prefs()).dashboard.modules,['training-week','template-chooser','start-workout']);await p.locator('[data-action=dashboard-edit]').click();
  await p.evaluate(()=>localStorage.setItem('workout.analyticsBeta','true'));await setPrefs({analyticsWidgets:{basic:['muscle-distribution','weekly-workouts','core-overview'],advanced:['exercise-weight','muscle-volume']}});
  const dash=(await prefs()).dashboard;
  await settings('feature-analytics');assert.equal(await p.locator('[data-reorder-list=analytics-advanced]').count(),0);assert.deepEqual((await prefs()).analyticsWidgets.advanced,[]);assert.deepEqual((await prefs()).dashboard,dash);await leaveSettings();
  await p.evaluate(()=>WorkoutPlanningUI.setView('core-analytics'));
  await p.locator('[data-action=analytics-edit]').click();
  ids=await order('analytics-basic');await keyboard('analytics-basic',ids.at(-1),['Home']);
  assert.deepEqual((await prefs()).analyticsWidgets.basic,[ids.at(-1),...ids.slice(0,-1)]);
  await p.locator('[data-action=analytics-widgets]').click();
  await p.getByRole('searchbox',{name:'Search widgets'}).fill('workout');
  const full=(await prefs()).analyticsWidgets.basic;
  assert.equal(await p.locator('#modal-root [data-reorder-list=analytics-basic]').count(),0);
  await close();assert.deepEqual((await prefs()).analyticsWidgets.basic,full);
  await p.evaluate(()=>WorkoutPlanningUI.setView('dashboard'));
  await p.evaluate(()=>localStorage.setItem('workout.profileWidgets',JSON.stringify({self:{widgets:['activity-calendar','recent-history','core-overview']},'person:other':{widgets:['recent-history','activity-calendar']}})));
  await p.locator('[data-action=profile-open]').click();await p.locator('[data-action=profile-edit]').click();await keyboard('profile','core-overview',['Home']);assert.deepEqual(await p.evaluate(()=>WorkoutProfileWidgets.read().widgets),['core-overview','activity-calendar','recent-history']);assert.deepEqual(await p.evaluate(()=>WorkoutProfileWidgets.read('person:other').widgets),['recent-history','activity-calendar']);
  await p.locator('[data-action=profile-back]').click();assert.equal(await records(),before);
  // Reordering exercise instances retains their complete values and superset IDs.
  await p.evaluate(async()=>{const lib=WorkoutStore.getState().exercises.find(e=>e.measurement==='weight_reps');const exercises=[0,1,2].map(i=>({id:'order-ex-'+i,exercise_id:lib.id,name:'Exercise '+i,body_part:lib.body_part,category:lib.category,measurement:lib.measurement,notes:'Keep '+i,rest_seconds:90,superset_id:i<2?'pair':null,sets:[{id:'order-set-'+i,type:'normal',weight:30+i,reps:8,completed:false,effort:null,target_effort:null,duration:null,distance:null}]}));await WorkoutStore.save('session',{id:'order-workout',name:'Ordering QA',notes:'Keep workout',status:'active',started_at:new Date().toISOString(),ended_at:null,template_id:null,version:0,exercises});await WorkoutStore.save('template',{id:'order-template',name:'Ordering template',notes:'Keep template',folder:'',archived:false,pinned:false,version:0,exercises:structuredClone(exercises)});await WorkoutStore.sync();});
  await p.locator('[data-action=resume]').first().click();const original=await p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.id==='order-workout').exercises);
  await startExerciseReorder();await keyboard('exercises','order-ex-2',['Home']);await p.waitForFunction(()=>WorkoutStore.getState().sessions.find(s=>s.id==='order-workout').exercises[0].id==='order-ex-2');
  assert.deepEqual(normalized(await p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.id==='order-workout').exercises)),normalized([original[2],original[0],original[1]]));
  // Autoscroll enables a long touch drag without turning a normal row into a gesture target.
  await handle('exercises','order-ex-2').scrollIntoViewIfNeeded();const a=await handle('exercises','order-ex-2').boundingBox();await p.mouse.move(a.x+20,a.y+20);await p.mouse.down();await p.mouse.move(a.x+20,815,{steps:8});await p.waitForFunction(()=>document.querySelector('.active-workout').scrollTop>200);await p.keyboard.press('Escape');await p.mouse.up();assert.equal((await order('exercises'))[0],'order-ex-2');
  await p.locator('[data-action=minimize-editor]').click();await p.evaluate(()=>WorkoutPlanningUI.setView('templates'));await p.locator('[data-action=template-options][data-id=order-template]').click();await p.locator('[data-action=edit-template]').click();
  const templateBefore=await p.evaluate(()=>WorkoutStore.getState().templates.find(s=>s.id==='order-template').exercises);await startExerciseReorder();await keyboard('exercises','order-ex-2',['Home']);await p.locator('[data-action=save-editor]').click();assert.deepEqual(normalized(await p.evaluate(()=>WorkoutStore.getState().templates.find(s=>s.id==='order-template').exercises)),normalized([templateBefore[2],templateBefore[0],templateBefore[1]]));
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);const savedPrefs=await prefs();await context.setOffline(true);await p.reload();await ready();assert.deepEqual((await prefs()).workspaceOrder,savedPrefs.workspaceOrder);assert.deepEqual((await prefs()).dashboard,savedPrefs.dashboard);
  await settings('layout');await p.getByRole('button',{name:'Reorder training views'}).click();ids=await order('workspace');await keyboard('workspace',ids.at(-1),['Home']);const offlineOrder=(await prefs()).workspaceOrder;await p.reload();await ready();assert.deepEqual((await prefs()).workspaceOrder,offlineOrder);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,evidence:out,checks:'touch/mouse/keyboard; sparse hidden positions; drop/tap/Escape/stale cancellation; focus; navigation; all active ordering surfaces; mobile/light/dark/large text; autoscroll; offline persistence; preserved workout/template data and superset membership'}));
 }catch(e){await p?.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error('Evidence: '+out);throw e;}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
