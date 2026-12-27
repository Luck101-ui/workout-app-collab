const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
const dir=fs.mkdtempSync('/tmp/sheet-profile-'),out=process.env.QA_OUT||dir,port=18961;fs.mkdirSync(out,{recursive:true});
const server=spawn('python3',['-B','server.py','--port',String(port),'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:['ignore','pipe','pipe']});let browser,p;
try{
await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)));server.stderr.resume();});
browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true}),errors=[];p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings')){localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreAnalytics:true,anatomyBackgroundLoad:false,scheme:'dark',theme:'graphite',motion:'system',dashboard:{version:1,modules:['start-workout','activity-calendar','core-overview'],starterPresetsVersion:1,focusPresetsVersion:1}}));localStorage.setItem('workout.profileWidgets',JSON.stringify({self:{version:1,widgets:['activity-calendar','core-overview','profile-week']}}));}});
const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
await p.goto('http://127.0.0.1:'+port);await ready();
const sheet=p.locator('#app .active-workout'),minimize=async()=>{await p.locator('[data-action=minimize-editor]').click();await sheet.waitFor({state:'detached'});},resume=()=>p.locator('.quick-workout-actions [data-action=resume]').evaluate(e=>e.click());
await p.getByRole('button',{name:'Start Workout',exact:true}).click();await sheet.waitFor();
await sheet.evaluate(e=>Promise.allSettled(e.getAnimations().map(a=>a.finished)));
const geometry=()=>sheet.evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return{top:r.top,bottom:r.bottom,width:r.width,radius:parseFloat(s.borderTopLeftRadius),overflow:e.scrollWidth>e.clientWidth+1,position:s.position};});
const initialGeometry=await geometry(),initialTop=844*.08;assert(Math.abs(initialGeometry.top-initialTop)<.1);assert.deepEqual({...initialGeometry,top:0},{top:0,bottom:844,width:390,radius:22,overflow:false,position:'fixed'});
await minimize();await resume();
const frames=await sheet.evaluate(async e=>{const frames=[],end=performance.now()+600;while(performance.now()<end){await new Promise(requestAnimationFrame);frames.push({top:e.getBoundingClientRect().top,animations:e.getAnimations().length});}return frames;});
assert(frames[0].top>35,JSON.stringify(frames));assert(Math.abs(frames.at(-1).top-initialTop)<1,JSON.stringify([initialTop,frames[0],frames.at(-1)]));assert(frames.some(f=>f.animations));
await p.screenshot({path:path.join(out,'workout-sheet-dark.png')});
await p.locator('[data-action=add-exercises]').click();await p.locator('[data-search=picker]').fill('Bench Press');await p.locator('[data-action=pick-exercise]').first().click();await p.locator('[data-action=add-picked]').click();await sheet.waitFor();
// A content refresh must not replay the opening animation, and the sheet scrolls independently.
await p.waitForFunction(()=>!WorkoutStore.getState().pending);
assert.equal(await sheet.evaluate(e=>e.getAnimations().length),0);
await p.evaluate(()=>{const editor=document.querySelector('.active-workout');const spacer=document.createElement('div');spacer.style.height='1400px';spacer.dataset.qaSpacer='';editor.append(spacer);editor.scrollTop=180;});
const bar=await p.locator('#app .editor-toolbar').evaluate(e=>({y:e.getBoundingClientRect().y}));assert(Math.abs(bar.y-initialTop)<1);assert.equal(await p.evaluate(()=>scrollY),0);
// Real touch drag from the pinned toolbar minimizes the same saved session.
const client=await c.newCDPSession(p),x=195,y=bar.y+30;
await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
for(let i=1;i<=8;i++){await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+i*35}]});await p.waitForTimeout(20);}
await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sheet.waitFor({state:'detached'});
assert.equal(await p.locator('.gesture-background').count(),0);
await resume();await sheet.waitFor();assert.equal(await p.locator('.exercise-card').count(),1);await sheet.evaluate(e=>Promise.allSettled(e.getAnimations().map(a=>a.finished)));
// Compare the active page with the actual long workout-history sheet at each viewport.
await p.evaluate(async()=>{const current=structuredClone(WorkoutStore.getState().sessions.find(s=>s.status==='active'));await WorkoutStore.save('session',{...current,id:'height-history',version:0,name:'Sheet height reference',status:'completed',ended_at:new Date().toISOString(),exercises:Array.from({length:10},(_,i)=>({...structuredClone(current.exercises[0]),id:'height-ex-'+i,sets:current.exercises[0].sets.map((set,j)=>({...set,id:`height-set-${i}-${j}`,completed:true}))}))});});
const heightChecks=[];
for(const [width,height,safeTop] of [[320,568,0],[390,844,47],[430,932,59],[390,420,59],[960,844,0],[960,420,0]]){
 await minimize();await p.setViewportSize({width,height});await p.evaluate(safe=>{document.documentElement.style.setProperty('--safe-top',safe+'px');document.documentElement.style.setProperty('--safe-bottom','34px');},safeTop);
 await p.locator('[data-action=tab][data-tab=history]').click();await p.locator('[data-action=open-session][data-id=height-history]').first().click();await p.locator('.history-summary-sheet').waitFor();await p.waitForFunction(()=>!document.querySelector('.history-summary-sheet')?.getAnimations().length);
 const reference=await p.locator('.history-summary-sheet').evaluate(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height};});if(width===390&&height===844)await p.screenshot({path:path.join(out,'history-height-reference.png')});
 await p.locator('[data-action=close-modal]').last().click();await p.locator('[data-action=tab][data-tab=start]').click();await resume();await sheet.waitFor();await p.waitForFunction(()=>!document.querySelector('.active-workout')?.getAnimations().length);
 const g=await geometry();assert(Math.abs(g.top-reference.top)<.5&&Math.abs(g.bottom-reference.bottom)<.5,JSON.stringify({width,height,safeTop,g,reference}));assert(g.radius>0&&!g.overflow&&g.width<=760);heightChecks.push({width,height,safeTop,active:g,reference});if(width===390&&height===844)await p.screenshot({path:path.join(out,'workout-height-matched.png')});
 const task=p.locator('#modal-root .large-task-sheet');
 const checkFrame=async(label)=>{
  await task.waitFor();
  await task.evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
  const frame=await task.boundingBox();
  assert(Math.abs(frame.y-g.top)<1&&Math.abs(frame.y+frame.height-g.bottom)<1&&Math.abs(frame.width-g.width)<1,JSON.stringify({label,width,height,frame,g}));
 };
 await p.locator('[data-action=add-exercises]').click();await checkFrame('Choose Exercises');
 await task.locator('[data-action=pick-exercise]').first().click();
 await task.locator('[data-action=picker-detail]').first().click();await checkFrame('Exercise details');
 await task.getByRole('button',{name:'Back',exact:true}).click();
 assert.equal(await task.locator('[data-action=pick-exercise][aria-pressed=true]').count(),1);
 await task.getByRole('button',{name:'Back',exact:true}).click();await minimize();
 await p.locator('#app [data-action=settings]:visible').first().click();await checkFrame('Settings');
 await task.locator('[data-action=settings-section][data-section=display]').first().click();await checkFrame('Appearance');
 await p.keyboard.press('Escape');await task.locator('#settings-search').waitFor();
 await task.locator('[data-action=settings-close]').first().click();
 await p.locator('[data-action=dashboard-edit]').first().click();
 await p.locator('[data-action=dashboard-add-widget]').first().click();await checkFrame('Widget library');
 await task.locator('[data-widget-group]').first().click();await checkFrame('Widget preview');
 await p.keyboard.press('Escape');await task.locator('[data-widget-group]').first().waitFor();
 await task.locator('[data-action=close-modal]').first().click();
 await p.locator('[data-action=dashboard-edit]').first().click();await resume();
}
fs.writeFileSync(path.join(out,'height-comparisons.json'),JSON.stringify(heightChecks,null,2));
await p.setViewportSize({width:390,height:844});await minimize();
const records=()=>p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));const baseline=await records();
await p.locator('[data-action=profile-open]').click();await p.locator('.profile-identity').waitFor();assert.equal(await p.locator('[data-action=profile-widget-options]').count(),0);
await p.locator('[data-action=profile-edit]').click();assert.equal(await p.locator('#modal-root .sheet').count(),0);await p.locator('#profile-name-input').fill('Inline profile');await p.locator('#profile-full-name-input').fill('Test Person');
assert.equal(await p.locator('.profile-back-row [data-action=settings]').count(),0);assert(await p.locator('.profile-back-row [data-action=profile-widget-add]').isVisible());assert.equal(await p.locator('.profile-widget-grid>.profile-widget>.dashboard-inline-controls').count(),3);
// Stop the continuous editing wiggle while targeting individual widget buttons.
await p.emulateMedia({reducedMotion:'reduce'});
const widgetsBefore=await p.evaluate(()=>WorkoutProfileWidgets.read().widgets);
await p.locator('[data-profile-widget=core-overview] [data-action=profile-widget-move][data-direction="-1"]').click();assert.equal(await p.locator('#profile-name-input').inputValue(),'Inline profile');assert.notDeepEqual(await p.evaluate(()=>WorkoutProfileWidgets.read().widgets),widgetsBefore);
await p.locator('.profile-back-row [data-action=profile-widget-add]').click();await p.locator('#modal-root .sheet').waitFor();await p.locator('#modal-root [data-action=close-modal]').last().click();assert.equal(await p.locator('#profile-full-name-input').inputValue(),'Test Person');
await p.locator('.profile-back-row [data-action=profile-widget-add]').click();await p.locator('#profile-library-merge').click();await p.locator('[data-merge-field=first]').selectOption('activity-calendar');await p.locator('[data-merge-field=second]').selectOption('core-overview');await p.locator('[data-merge-operation=save]').click();await p.locator('.profile-merged').waitFor();assert.equal(await p.locator('#profile-name-input').inputValue(),'Inline profile');
await p.locator('.profile-merged [data-merge-operation=unmerge]').click();
// Save failure keeps inline draft and edit controls available for retry.
await p.evaluate(()=>{window.originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='workout.profile')throw Error('full');return window.originalSetItem.call(this,k,v);};});
await p.locator('[data-action=profile-edit]').click();await p.locator('#toast.visible').waitFor();assert.equal(await p.locator('#profile-name-input').inputValue(),'Inline profile');await p.evaluate(()=>Storage.prototype.setItem=window.originalSetItem);
let layouts=0;for(const width of [320,390,430,960])for(const scheme of ['light','dark'])for(const textSize of [100,120]){await p.setViewportSize({width,height:844});await p.evaluate(({scheme,textSize})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize}),{scheme,textSize});const g=await p.locator('.profile-name').evaluate(e=>{const b=e.getBoundingClientRect(),stats=document.querySelector('.profile-stats').getBoundingClientRect();return{overflow:document.documentElement.scrollWidth>innerWidth+1,bottom:b.bottom,stats:stats.top,width:b.width};});assert(!g.overflow&&g.bottom<g.stats&&g.width>80,JSON.stringify(g));layouts++;}
await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'dark',textSize:100}));await p.locator('[data-action=profile-edit]').click();await p.locator('[data-action=profile-edit]').click();await p.waitForTimeout(3500);await p.screenshot({path:path.join(out,'profile-edit-dark.png'),fullPage:true});
await p.locator('[data-action=profile-edit]').click();assert.equal(await p.locator('#profile-inline-form').count(),0);assert.equal(await p.locator('.profile-widget-grid>.profile-widget>.dashboard-inline-controls').count(),0);assert(await p.locator('.profile-back-row [data-action=settings]').isVisible());assert.equal(await p.locator('.profile-name h1').innerText(),'Inline profile');
await c.setOffline(true);await p.reload();await ready();await p.locator('[data-action=profile-open]').click();assert.equal(await p.locator('.profile-name h1').innerText(),'Inline profile');assert.equal(await records(),baseline);
await p.locator('[data-action=profile-back]').click();await p.emulateMedia({reducedMotion:'reduce'});await resume();await sheet.waitFor();assert.equal(await sheet.evaluate(e=>e.getAnimations().length),0);await minimize();assert.deepEqual(errors,[]);
const result={passed:true,openingFrames:frames.length,layouts,workoutRoundedInset:true,matchingHistoryHeights:heightChecks.length,touchMinimize:true,resumeRetainsExercises:true,inlineNames:true,addMergeReorder:true,failedSaveRetry:true,offline:true,recordsPreserved:true,reducedMotion:true,errors};fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}catch(e){if(p){await p.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});fs.writeFileSync(path.join(out,'failure.txt'),await p.locator('body').innerText().catch(()=>''));}throw e;}finally{server.kill();await browser?.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
