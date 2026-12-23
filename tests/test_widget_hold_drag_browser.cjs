/* Editing-only hold, full original-card movement, cancellation and native touch scrolling. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const pw=require('playwright');
(async()=>{
 const engine=process.env.QA_ENGINE||'chromium',dir=fs.mkdtempSync('/tmp/widget-hold-'),out=process.env.QA_OUT||dir,port=engine==='webkit'?18877:18876;fs.mkdirSync(out,{recursive:true});
 const base=`http://127.0.0.1:${port}`,server=spawn('python3',['-B','server.py','--port',String(port),'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p,cdp;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true}:{headless:true,executablePath:process.env.QA_WEBKIT_PATH});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});p=await c.newPage();p.setDefaultTimeout(12000);const errors=[],writes=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreAnalytics:true,templates:true,anatomy:false,anatomyBackgroundLoad:false,theme:'default',scheme:'dark',motion:'system',dashboard:{version:1,modules:['core-overview','training-week','start-workout','activity-calendar'],starterPresetsVersion:1,focusPresetsVersion:1},analyticsWidgets:{basic:['core-overview','weekly-workouts'],advanced:[]}}));});
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','bodyweights','journal','pending'].map(k=>WorkoutStore.getState()[k]))),beforeRecords=await records();
  const card=id=>p.locator(`#app [data-dashboard-module="${id}"]`),order=()=>p.evaluate(()=>WorkoutPreferences.get().dashboard.modules),moving=()=>p.locator('.widget-dragging'),edit=()=>p.locator('[data-action=dashboard-edit]').click();
  const point=async loc=>{await loc.evaluate(e=>e.scrollIntoView({block:'nearest'}));const r=await loc.boundingBox();return {x:r.x+8,y:r.y+Math.min(r.height-12,45)};};
  const mouseHold=async loc=>{const a=await point(loc);await p.mouse.move(a.x,a.y);await p.mouse.down();await p.waitForTimeout(520);return a;};
  const clean=async()=>{assert.equal(await moving().count(),0);assert.equal(await p.locator('.widget-drag-placeholder').count(),0);assert.equal(await p.locator('.widget-hold-pending').count(),0);assert.equal(await p.locator('body.is-reordering').count(),0);};
  // Lists outside widget Edit mode retain their original handle interaction.
  await p.locator('[data-action=training-views][data-training-trigger=large]').click();const menuHandle=p.locator('[data-reorder-list=workspace] [data-reorder-handle]').first(),mh=await menuHandle.boundingBox();await p.mouse.move(mh.x+22,mh.y+22);await p.mouse.down();await p.mouse.move(mh.x+22,mh.y+40);assert.equal(await p.locator('.reorder-drag-label').count(),1);assert.equal(await moving().count(),0);await p.keyboard.press('Escape');await p.mouse.up();await p.locator('[data-action=close-modal]').first().click();
  const initial=await order();await mouseHold(card('core-overview'));assert.equal(await moving().count(),0,'not editable');await p.mouse.up();
  // Native text selection is disabled on the card, without cancelling its controls.
  await card('core-overview').locator('h3').click({clickCount:3});assert.equal(await p.evaluate(()=>getSelection().toString()),'');
  await edit();
  const geom=await card('core-overview').evaluate(e=>{window.qaOriginal=e;window.qaChildren=[...e.querySelectorAll('*')];return {width:e.offsetWidth,height:e.offsetHeight,text:e.textContent};});
  let a=await mouseHold(card('core-overview'));assert.equal(await moving().count(),1,'hold picks up');assert.equal(await p.locator('.reorder-drag-label').count(),0,'no small substitute');
  assert(await moving().evaluate(e=>e===qaOriginal&&qaChildren.every(n=>e.contains(n))),'the original card and all children move');
  assert.equal(await moving().evaluate(e=>e.offsetWidth),geom.width);assert.equal(await moving().evaluate(e=>e.offsetHeight),geom.height);
  const lifted=await moving().boundingBox();await p.mouse.move(a.x+24,a.y+40,{steps:4});const moved=await moving().boundingBox();assert(Math.abs(moved.x-lifted.x-24)<2&&Math.abs(moved.y-lifted.y-40)<2,'card follows finger offset exactly');
  assert.equal(await moving().textContent(),geom.text,'widget text remains intact');
  const dest=await card('start-workout').boundingBox();await p.mouse.move(a.x,dest.y+dest.height-8,{steps:8});await p.screenshot({path:out+'/whole-card-drag.png'});await p.mouse.up();await clean();assert.deepEqual(await order(),['training-week','start-workout','core-overview','activity-calendar']);
  assert(await card('core-overview').locator('[data-reorder-handle]').evaluate(e=>e===document.activeElement),'focus follows moved card');
  // Escape, outside drops, stale layouts and failed saves never commit the preview order.
  const saved=await order();a=await mouseHold(card('core-overview'));await p.mouse.move(a.x,a.y-150,{steps:5});await p.keyboard.press('Escape');await p.mouse.up();await clean();assert.deepEqual(await order(),saved);
  a=await mouseHold(card('core-overview'));await p.mouse.move(0,a.y-120,{steps:5});await p.mouse.up();await clean();assert.deepEqual(await order(),saved);
  a=await mouseHold(card('core-overview'));await p.mouse.move(a.x,220,{steps:5});await p.evaluate(()=>{window.qaSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='workout.settings')throw Error('QA save failure');return qaSet.call(this,k,v);};});await p.mouse.up();await clean();assert.deepEqual(await order(),saved);await p.evaluate(()=>Storage.prototype.setItem=qaSet);
  a=await mouseHold(card('core-overview'));await p.mouse.move(a.x,220,{steps:5});await p.evaluate(()=>{const v=WorkoutPreferences.get();v.dashboard=WorkoutDashboard.reorderDashboard(v.dashboard,[...v.dashboard.modules].reverse());localStorage.setItem('workout.settings',JSON.stringify(v));});const concurrent=await order();await p.mouse.up();await clean();assert.deepEqual(await order(),concurrent);
  await edit();await edit();
  // A quick tap and movement before the hold threshold remain ordinary input.
  a=await point(card('core-overview'));await p.mouse.click(a.x,a.y);await p.waitForTimeout(500);await clean();a=await point(card('core-overview'));await p.mouse.move(a.x,a.y);await p.mouse.down();await p.mouse.move(a.x,a.y-30,{steps:3});await p.waitForTimeout(500);await clean();await p.mouse.up();
  // Editable fields inside a card remain selectable and cannot initiate pickup.
  await card('core-overview').evaluate(e=>{const input=document.createElement('input');input.value='Selectable text';input.id='hold-test-input';e.append(input);});
  const input=p.locator('#hold-test-input');assert.equal(await input.evaluate(e=>getComputedStyle(e).userSelect||getComputedStyle(e).webkitUserSelect),'text');await input.focus();await p.keyboard.press('Meta+a');assert.equal(await input.evaluate(e=>e.selectionEnd-e.selectionStart),15);await input.evaluate(e=>e.remove());
  // Existing handles and keyboard ordering still work on the same original widget.
  const handle=card('core-overview').locator('[data-reorder-handle]');await handle.focus();await p.keyboard.press('Space');await p.keyboard.press('Home');await p.keyboard.press('Enter');assert.equal((await order())[0],'core-overview');
  const h=await handle.boundingBox();await p.mouse.move(h.x+22,h.y+22);await p.mouse.down();await p.mouse.move(h.x+22,h.y+42,{steps:3});assert.equal(await moving().count(),1,'handle also moves the full card');await p.keyboard.press('Escape');await p.mouse.up();await clean();
  if(engine==='chromium'){
   cdp=await c.newCDPSession(p);
   const touch=async(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y}]});
   await p.evaluate(()=>scrollTo(0,0));a=await point(card('core-overview'));const scroll=await p.evaluate(()=>scrollY);await touch('touchStart',a.x,a.y);for(let i=1;i<=8;i++){await touch('touchMove',a.x,a.y-100*i/8);await p.waitForTimeout(20);}await touch('touchEnd');await p.waitForTimeout(550);await clean();assert(await p.evaluate(()=>scrollY)>scroll+10,'quick touch movement scrolls normally');
   await p.evaluate(()=>scrollTo(0,0));a=await point(card('core-overview'));await touch('touchStart',a.x,a.y);await p.waitForTimeout(520);assert.equal(await moving().count(),1,'native touch hold pickup');const before=await moving().boundingBox();await touch('touchMove',a.x+18,a.y+30);await p.waitForTimeout(50);assert.equal(await moving().count(),1,'native pan did not cancel pickup');const after=await moving().boundingBox();assert(Math.abs(after.x-before.x-18)<2&&Math.abs(after.y-before.y-30)<2,'native touch full card follows');await touch('touchCancel');await clean();
   const touchOrder=await order();await p.evaluate(()=>scrollTo(0,0));a=await point(card('core-overview'));const next=await card(touchOrder[1]).boundingBox();await touch('touchStart',a.x,a.y);await p.waitForTimeout(520);for(let i=1;i<=8;i++){await touch('touchMove',a.x,a.y+(Math.min(710,next.y+next.height/2+16)-a.y)*i/8);await p.waitForTimeout(20);}await touch('touchEnd');await p.waitForFunction(()=>WorkoutPreferences.get().dashboard.modules[1]==='core-overview');await clean();assert.deepEqual(await order(),[touchOrder[1],'core-overview',...touchOrder.slice(2)],'native touch release saves order');
   a=await point(card('core-overview'));await touch('touchStart',a.x,a.y);await p.waitForTimeout(520);await touch('touchMove',a.x,810);await p.waitForTimeout(500);assert(await p.evaluate(()=>scrollY)>20,'drag autoscroll');await touch('touchCancel');await clean();
   // Second finger cancels the held drag.
   await p.evaluate(()=>scrollTo(0,0));a=await point(card('core-overview'));await touch('touchStart',a.x,a.y);await p.waitForTimeout(520);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a.x,y:a.y,id:0},{x:a.x+50,y:a.y+20,id:1}]});await clean();await touch('touchEnd');
  }
  // Editor destinations keep independent saved layouts, and changing views cancels pickup.
  await edit();await p.evaluate(()=>localStorage.setItem('workout.profileWidgets',JSON.stringify({self:{widgets:['activity-calendar','core-overview','recent-history']}})));await p.locator('[data-action=profile-open]').click();await p.locator('[data-action=profile-edit]').click();
  let target=p.locator('.profile-widget.widget-editable').first();a=await mouseHold(target);assert.equal(await moving().count(),1,'Profile pickup');await p.keyboard.press('Escape');await p.mouse.up();await p.locator('[data-action=profile-edit]').click();await p.locator('[data-action=profile-back]').click();
  await p.evaluate(()=>WorkoutPlanningUI.setView('core-analytics'));await p.locator('[data-action=analytics-edit]').click();target=p.locator('.analytics-widget-unit.widget-editable').first();a=await mouseHold(target);assert.equal(await moving().count(),1,'Analytics pickup');await p.evaluate(()=>WorkoutPlanningUI.setView('dashboard'));await p.mouse.up();await clean();
  await edit();const d=card('core-overview');a=await mouseHold(d);await p.setViewportSize({width:430,height:932});await p.waitForFunction(()=>!document.querySelector('.widget-dragging'));await clean();await p.keyboard.press('Escape');await p.mouse.up();await clean();await edit();
  await c.setOffline(true);await edit();a=await mouseHold(card('core-overview'));assert.equal(await moving().count(),1,'offline pickup');await p.keyboard.press('Escape');await p.mouse.up();await edit();
  assert.equal(await records(),beforeRecords);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  const result={passed:true,engine,nativeTouch:engine==='chromium',wholeOriginalWidget:true,holdOnlyWhileEditing:true,scrollBeforeHold:true,cancellation:true,failedSave:true,staleLayout:true,keyboardAndHandle:true,profileAndAnalytics:true,offline:true,apiWrites:0,errors};fs.writeFileSync(out+'/verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }catch(e){console.error(e);if(p){await p.screenshot({path:out+'/failure.png'}).catch(()=>{});fs.writeFileSync(out+'/failure.txt',await p.locator('body').innerText().catch(()=>''));}throw e;}finally{await cdp?.detach().catch(()=>{});await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
