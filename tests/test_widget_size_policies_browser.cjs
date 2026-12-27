/* Size policies, real card content, corner anchoring and full gallery frames. Disposable records only. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/widget-policies-'),out=process.env.QA_OUT||'../evidence/policies';fs.mkdirSync(out,{recursive:true});
 const base='http://127.0.0.1:18859',server=spawn('python3',['-B','server.py','--port','18859','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});p=await c.newPage();p.setDefaultTimeout(10000);const errors=[],writes=[];let checking=false;
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(checking&&new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreAnalytics:true,coreGoals:true,templates:true,anatomy:false,anatomyBackgroundLoad:false,scheme:'dark',theme:'axo',motion:'reduce',dashboard:{version:1,modules:['start-workout'],starterPresetsVersion:1,focusPresetsVersion:1}}));});
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  await p.evaluate(async()=>{const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');for(let i=0;i<4;i++){const start=Date.now()-(i+1)*86400000;await WorkoutStore.save('session',{id:'sizing-history-'+i,name:'Sizing fixture '+i,notes:'',status:'completed',started_at:new Date(start).toISOString(),ended_at:new Date(start+3600000).toISOString(),template_id:null,version:0,exercises:[{id:'sizing-ex-'+i,exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:0,sets:[{id:'sizing-set-'+i,type:'normal',weight:60+i*2.5,reps:8,duration:null,distance:null,completed:true,completed_at:new Date(start+1800000).toISOString(),effort:null,target_effort:null}]}]});}await WorkoutStore.sync();});
  await p.evaluate(async()=>{for(let i=0;i<4;i++){const date=new Date(Date.now()-(i+1)*86400000).toISOString().slice(0,10);await WorkoutStore.save('bodyweight',{id:'bodyweight-'+date,name:'Bodyweight',date,weight_kg:78+i,notes:'',archived:false});}await WorkoutStore.sync();});
  const layout=async(modules,sizes={})=>{await p.evaluate(({modules,sizes})=>{const v=WorkoutPreferences.get();v.dashboard=WorkoutDashboard.presets({version:1,modules,widgetSizes:sizes,starterPresetsVersion:1,focusPresetsVersion:1,widgetSettings:{'lift-progression':{exerciseId:'ex-bench-press-barbell',metric:'estimated',range:'all'},'exercise-watchlist':{records:['weight','reps','volume','performance:5'].map((key,i)=>({id:'record-'+i,exerciseId:'ex-bench-press-barbell',measurement:'weight_reps',key:key.startsWith('performance')?key:'metric:'+key,setups:null}))}}});localStorage.setItem('workout.settings',JSON.stringify(v));document.dispatchEvent(new Event('workout-preferences-changed'));},{modules,sizes});await p.locator('.bottom-nav [data-tab=history]').click();await p.locator('.bottom-nav [data-tab=start]').click();await p.waitForTimeout(80);};
  const card=id=>p.locator(`[data-dashboard-module="${id}"]`),close=()=>p.locator('#modal-root [data-action=close-modal]').first().click();
  const contained=async(loc,label)=>{const r=await loc.evaluate(e=>{const b=e.getBoundingClientRect();return {scroll:e.scrollHeight,client:e.clientHeight,width:e.scrollWidth,own:e.clientWidth,children:[...e.querySelectorAll('button,svg, .exchart-value,.focus-weight-current strong')].filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden').map(n=>{const a=n.getBoundingClientRect();return {name:n.getAttribute('aria-label')||n.className?.baseVal||n.className,top:a.top-b.top,bottom:a.bottom-b.top,left:a.left-b.left,right:a.right-b.left};}),height:b.height,w:b.width};});assert(r.width<=r.own+1,label+' horizontal overflow '+JSON.stringify(r));assert(r.scroll<=r.client+2,label+' vertical overflow '+JSON.stringify(r));};
  // Empty slots are actual Create actions; two real templates replace both medium slots.
  await layout(['template-chooser'],{'template-chooser':'medium'});assert.equal(await card('template-chooser').locator('.dashboard-template-empty').count(),2);
  for(let i=0;i<3;i++){
   await p.evaluate(async i=>{await WorkoutStore.save('template',{id:'policy-template-'+i,name:'Foundation '+String.fromCharCode(65+i),notes:'',folder:'',pinned:false,archived:false,exercises:[]});await WorkoutStore.sync();},i);
   await layout(['template-chooser'],{'template-chooser':'medium'});assert.equal(await card('template-chooser').locator('.dashboard-template-option').count(),2);assert.equal(await card('template-chooser').locator('.dashboard-template-empty').count(),Math.max(0,1-i));
  }
  await p.evaluate(async()=>{const template=WorkoutStore.getState().templates[0];await WorkoutStore.save('weekly_plan',{id:'policy-week',name:'Foundation week',notes:'',week_start:null,phase_id:null,pinned:true,archived:false,slots:[{id:'monday',weekday:0,template_id:template.id,template}]});await WorkoutStore.sync();});
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','bodyweights','journal'].map(k=>WorkoutStore.getState()[k]))),baseline=await records();checking=true;
  let cases=0;
  for(const width of [320,390,430])for(const textSize of [100,120]){
   await p.setViewportSize({width,height:844});await p.evaluate(textSize=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize}),textSize);
   for(const size of ['small','medium','large']){
    const ids=['template-chooser','lift-progression','bodyweight-trend','body-measurements','muscle-volume-bars'];await layout(ids,Object.fromEntries(ids.map(id=>[id,size])));
    assert.equal(await card('template-chooser').locator('.dashboard-template-option').count(),size==='medium'?2:4);
    if(size==='small'){const squares=await card('template-chooser').locator('.dashboard-template-option').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,y:r.top};}));assert(squares.every(r=>Math.abs(r.w-r.h)<1&&Math.abs(r.y-squares[0].y)<1),'four squares in a row');}
    for(const id of ['template-chooser','lift-progression','bodyweight-trend',...(size==='small'?['body-measurements','muscle-volume-bars']:[])])await contained(card(id),id+' '+size+' '+width+' '+textSize);
    for(const [id,plot,value] of [['lift-progression','.exercise-specific-chart','.exchart-value'],['bodyweight-trend','.focus-weight-chart','.focus-weight-current strong']]){const a=await card(id).locator(plot).boundingBox(),b=await card(id).locator(value).boundingBox();assert(a.height>20&&a.width>40,id+' visible chart');if(size==='large')assert(a.y>=b.y+b.height-1,id+' chart below');else assert(a.x>=b.x+b.width-1,id+' side chart '+JSON.stringify({a,b}));}
    if(width===390&&textSize===100){await card('template-chooser').screenshot({path:out+'/templates-'+size+'.png'});await card('lift-progression').screenshot({path:out+'/lift-'+size+'.png'});await card('bodyweight-trend').screenshot({path:out+'/weight-'+size+'.png'});}cases++;
   }
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:100}));
  await layout(['training-week','exercise-watchlist'],{'exercise-watchlist':'medium'});
  assert.equal(await card('exercise-watchlist').locator('.record-book>li').count(),2);
  const week=card('training-week'),preview=week.locator('.focus-day-preview');
  assert(await preview.isHidden());
  for(const viewport of [{width:320,height:640},{width:900,height:700},{width:760,height:280},{width:390,height:844}]){
   await p.setViewportSize(viewport);
   await week.locator('[data-focus-action=day][data-day="0"]').click();
   assert(await preview.isVisible());
   assert(await preview.evaluate(el=>el.scrollHeight<=el.clientHeight+1));
   assert(await week.evaluate(el=>el.scrollHeight<=el.clientHeight+1));
   await week.locator('[data-focus-action=day][data-day="1"]').click();
   assert(await preview.getByRole('button',{name:'Add workout'}).isVisible());
   await week.locator('[data-focus-action=day][data-day="1"]').click();
   assert(await preview.isHidden());
  }
  // Earlier four-record books retain the fourth entry in Previous records.
  await layout(['exercise-watchlist','template-chooser'],{'exercise-watchlist':'large'});assert.equal(await card('exercise-watchlist').locator('.record-book>li').count(),3);
  // Exercise the corner with actual phone touch events, including a cancelled drag.
  await p.locator('[data-action=dashboard-edit]').click();
  const book=card('exercise-watchlist'),bookBody=book.locator(':scope > .dashboard-module-body'),bookGrip=book.locator('.widget-resize-handle');
  const opacity=locator=>locator.evaluate(el=>Number(getComputedStyle(el).opacity));
  const cdp=await c.newCDPSession(p);
  const touch=async(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
  await bookGrip.scrollIntoViewIfNeeded();
  const box=await bookGrip.boundingBox(),point={x:Math.round(box.x+22),y:Math.round(box.y+22)};
  await touch('touchStart',point);assert.equal(await opacity(bookBody),1);
  await touch('touchMove',{x:point.x,y:point.y-40});
  assert(await opacity(bookBody)<.6);assert.equal(await opacity(bookGrip),1);
  assert.equal(await opacity(bookGrip.locator('.widget-resize-preview')),1);
  assert.equal(await opacity(card('template-chooser').locator('.dashboard-module-body')),1);
  await touch('touchCancel');assert.equal(await opacity(bookBody),1);
  assert(await book.evaluate(el=>el.classList.contains('dashboard-size-large')));
  // A committed drag can replace the entire card. Sample the newly rendered body
  // through its height snap to verify that it regains contrast on landing.
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.evaluate(()=>{localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),motion:'system'}));WorkoutMotion.configure('system');});
  const distance=await book.evaluate(el=>el.offsetHeight-parseFloat(getComputedStyle(el).getPropertyValue('--dashboard-medium-height'))-25);
  await touch('touchStart',point);await touch('touchMove',{x:point.x,y:Math.round(point.y-distance)});
  await book.evaluate(el=>{
   const selector='[data-dashboard-module="exercise-watchlist"]';
   window.resizeContrast=new Promise(resolve=>el.addEventListener('pointerup',()=>{
    const samples=[],start=performance.now();
    function measure(){
     const current=document.querySelector(selector);
     samples.push(Number(getComputedStyle(current.querySelector('.dashboard-module-body')).opacity));
     if(performance.now()-start<430)requestAnimationFrame(measure);else resolve(samples);
    }
    requestAnimationFrame(measure);
   },{once:true}));
  });
  await touch('touchEnd');
  const contrast=await p.evaluate(()=>window.resizeContrast);
  assert(await book.evaluate(el=>el.classList.contains('dashboard-size-medium')));
  assert(contrast.some(value=>value<.6));assert.equal(contrast.at(-1),1);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.locator('[data-action=dashboard-edit]').click();
  const fixed=['training-week','start-workout','core-overview','macros','monthly-workouts','muscle-distribution'];
  await layout(['template-chooser',...fixed,'activity-calendar'],{'template-chooser':'small','activity-calendar':'medium'});await p.locator('[data-action=dashboard-edit]').click();
  for(const id of fixed)assert.equal(await card(id).locator('.widget-resize-handle').count(),0,id+' fixed');
  const grip=id=>card(id).locator('.widget-resize-handle');
  const corner=async id=>{const d=await card(id).evaluate(e=>{const c=e.getBoundingClientRect(),h=e.querySelector('.widget-resize-handle').getBoundingClientRect();return {right:c.right-h.right,bottom:c.bottom-h.bottom};});assert(Math.abs(d.right)<2&&Math.abs(d.bottom)<2,id+' corner '+JSON.stringify(d));};
  await corner('template-chooser');await grip('template-chooser').focus();await p.keyboard.press('End');await p.waitForTimeout(500);await corner('template-chooser');await grip('template-chooser').focus();await p.keyboard.press('Home');await p.waitForTimeout(500);await corner('template-chooser');
  // A delayed style/height change must not leave the grip at its old position.
  await card('template-chooser').evaluate(e=>{e.style.height='310px';});await p.waitForTimeout(100);await corner('template-chooser');await card('template-chooser').evaluate(e=>e.style.removeProperty('height'));
  await grip('activity-calendar').scrollIntoViewIfNeeded();await grip('activity-calendar').click();assert.deepEqual(await p.locator('.widget-size-options [data-size]').evaluateAll(es=>es.map(e=>e.dataset.size)),['medium','large']);await close();
  await grip('activity-calendar').focus();await p.keyboard.press('Home');assert(await card('activity-calendar').evaluate(e=>e.classList.contains('dashboard-size-medium')));
  await grip('template-chooser').scrollIntoViewIfNeeded();const r=await grip('template-chooser').boundingBox();await p.mouse.move(r.x+28,r.y+28);await p.mouse.down();await p.mouse.move(r.x+28,r.y+155,{steps:8});await p.mouse.up();await p.waitForTimeout(500);await corner('template-chooser');assert(await card('template-chooser').evaluate(e=>e.classList.contains('dashboard-size-medium')));
  await p.locator('[data-action=dashboard-add-widget]').click();await p.locator('[data-widget-group=templates]').click();
  for(const id of ['training-week','template-chooser']){
   await p.locator(`[data-widget-gallery-dot="${id}"]`).click();await p.waitForFunction(id=>document.querySelector('.widget-gallery-slide[aria-hidden=false]')?.dataset.galleryWidget===id,id);
   const active=p.locator('.widget-gallery-slide[aria-hidden=false]');await contained(active.locator('.dashboard-widget-preview'),'gallery '+id);
   const frame=await active.locator('.widget-preview-stage').evaluate(e=>{const a=e.getBoundingClientRect(),b=e.closest('.sheet-content').getBoundingClientRect();return {top:a.top-b.top,bottom:b.bottom-a.bottom};});assert(frame.top>=-1&&frame.bottom>=-1,'whole preview visible '+id+' '+JSON.stringify(frame));await p.screenshot({path:out+'/gallery-'+id+'.png'});
  }
  const slide=p.locator('.widget-gallery-slide[aria-hidden=false]'),stage=slide.locator('.widget-preview-stage'),handle=stage.locator('.widget-resize-handle');
  const savedSizes=()=>p.evaluate(()=>JSON.stringify(WorkoutPreferences.get().dashboard.widgetSizes));
  const beforeSizes=await savedSizes();
  await handle.click();await stage.locator('[data-action=preview-size][data-size=medium]').click();
  assert.equal(await stage.getAttribute('data-preview-size'),'medium');
  assert.equal(await stage.locator('.dashboard-template-option').count(),2);
  await handle.scrollIntoViewIfNeeded();
  const cornerBox=await handle.boundingBox();
  await p.mouse.move(cornerBox.x+24,cornerBox.y+24);await p.mouse.down();
  const canvas=stage.locator('.widget-preview-canvas');
  assert.equal(await opacity(canvas),1);
  await p.mouse.move(cornerBox.x+24,cornerBox.y+180,{steps:12});
  assert(await opacity(canvas)<.6);assert.equal(await opacity(handle),1);
  await p.mouse.up();assert.equal(await opacity(canvas),1);
  assert.equal(await stage.getAttribute('data-preview-size'),'large');
  assert.equal(await stage.locator('.dashboard-template-option').count(),4);
  assert.equal(await savedSizes(),beforeSizes);
  await close();await p.locator('[data-action=dashboard-edit]').click();assert.equal(await records(),baseline);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  const result={passed:true,sizeLayoutCases:cases,templateEmptySlots:true,mediumTwoRecords:true,largeThreeRecords:true,compactTrainingWeek:true,trainingWeekPreviewLayouts:4,fixedWidgetsNoGrip:true,allowedSizeMenu:true,keyboard:true,mouseResize:true,lateLayoutCorner:true,unclippedGalleryFrames:true,unchangedRecords:true,apiWrites:0,errors};fs.writeFileSync(out+'/verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }catch(e){if(p){fs.writeFileSync(out+'/geometry.json',JSON.stringify(await p.locator('[data-dashboard-module=bodyweight-trend] *').evaluateAll(es=>es.map(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {tag:e.tagName,cls:e.className?.baseVal||e.className,display:s.display,cols:s.gridTemplateColumns,rows:s.gridTemplateRows,grid:s.gridArea,width:s.width,height:s.height,x:r.x,y:r.y};})),null,2));await p.screenshot({path:out+'/failure.png'});fs.writeFileSync(out+'/failure.txt',await p.locator('body').innerText());}throw e;}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
