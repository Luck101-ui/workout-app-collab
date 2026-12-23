/* Fixed row geometry, persistent resize choices, retained merges and isolated records. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/widget-corner-'),out=process.env.QA_OUT||'../evidence/corner';fs.mkdirSync(out,{recursive:true});
 const base='http://127.0.0.1:18998',server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18998','--db',dir+'/qa.db'],{stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce',timezoneId:'Australia/Perth'});p=await c.newPage();p.setDefaultTimeout(10000);const errors=[],writes=[];let checking=false;
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(checking&&r.url().includes('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method()+' '+r.url());});
  await c.addInitScript(()=>{if(!localStorage.getItem('workout.settings')){localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreAnalytics:true,coreGoals:true,templates:true,anatomy:false,anatomyBackgroundLoad:false,scheme:'light',theme:'graphite',motion:'reduce',dashboard:{version:1,modules:['core-overview','activity-calendar','weekly-workouts','lift-progression','bodyweight-trend','macros','exercise-watchlist','template-chooser','effort-profile','muscle-volume-bars','monthly-workouts'],widgetSettings:{'lift-progression':{exerciseId:'ex-bench-press-barbell',metric:'estimated',range:'all'}},starterPresetsVersion:1,focusPresetsVersion:1}}));localStorage.setItem('workout.profileWidgets',JSON.stringify({self:{widgets:['activity-calendar','core-overview','weekly-workouts']}}));}});
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  const close=()=>p.locator('#modal-root [data-action=close-modal]').last().click();
  const card=id=>p.locator(`#app .dashboard-modules>[data-dashboard-module="${id}"]`),height=loc=>loc.evaluate(e=>e.getBoundingClientRect().height);
  const near=(actual,expected,label='')=>assert(Math.abs(actual-expected)<.1,label+' '+actual+' != '+expected);
  const target=(loc,size)=>loc.evaluate((e,size)=>parseFloat(getComputedStyle(e).getPropertyValue('--dashboard-'+size+'-height')),size);
  const assertSize=async(loc,size)=>near(await height(loc),await target(loc,size),size);
  await p.goto(base);await ready();
  await p.evaluate(async()=>{const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');for(let i=0;i<4;i++){const start=Date.now()-(i+1)*86400000;await WorkoutStore.save('session',{id:'sizing-history-'+i,name:'Sizing fixture '+i,notes:'',status:'completed',started_at:new Date(start).toISOString(),ended_at:new Date(start+3600000).toISOString(),template_id:null,version:0,exercises:[{id:'sizing-ex-'+i,exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:0,sets:[{id:'sizing-set-'+i,type:'normal',weight:60+i*2.5,reps:8,duration:null,distance:null,completed:true,completed_at:new Date(start+1800000).toISOString(),effort:null,target_effort:null}]}]});}await WorkoutStore.sync();});
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','exercises'].map(k=>WorkoutStore.getState()[k]))),baseline=await records();checking=true;
  await assertSize(card('core-overview'),'small');await assertSize(card('activity-calendar'),'large');
  assert.equal(await p.locator('.dashboard-modules').evaluate(e=>getComputedStyle(e).rowGap),'10px');
  await p.getByRole('button',{name:'Customise dashboard',exact:true}).click();
  const grip=(id,owner='dashboard')=>p.locator(`.widget-resize-handle[data-size-owner="${owner}"][data-widget="${id}"]`);
  const mouseStart=async(id,owner='dashboard')=>{const h=grip(id,owner);await h.scrollIntoViewIfNeeded();const r=await h.boundingBox();const pt={x:r.x+28,y:r.y+28};await p.mouse.move(pt.x,pt.y);await p.mouse.down();return pt;};
  const mouseDrag=async(id,delta,owner='dashboard')=>{const pt=await mouseStart(id,owner);await p.mouse.move(pt.x,pt.y+delta,{steps:8});await p.mouse.up();await p.waitForTimeout(50);};
  assert.equal(await p.locator('.dashboard-inline-controls .widget-resize-handle').count(),0);
  // Preview without persistence, snapping on release and no click-through sheet.
  let pt=await mouseStart('core-overview');await p.mouse.move(pt.x,pt.y+100,{steps:5});
  near(await height(card('core-overview')),await target(card('core-overview'),'small')+100);assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSizes['core-overview']),undefined);
  assert.equal(await grip('core-overview').locator('.widget-resize-preview').innerText(),'Medium');
  await p.screenshot({path:out+'/drag-preview.png'});await p.mouse.up();await assertSize(card('core-overview'),'medium');assert.equal(await p.locator('#modal-root [role=dialog]').count(),0);
  await mouseDrag('core-overview',138);await assertSize(card('core-overview'),'large');
  await mouseDrag('core-overview',-276);await assertSize(card('core-overview'),'small');
  // Cancels and a small movement retain the original dimensions/preference.
  const saved=await p.evaluate(()=>localStorage.getItem('workout.settings'));
  pt=await mouseStart('core-overview');await p.mouse.move(pt.x,pt.y+110,{steps:4});await p.keyboard.press('Escape');await p.mouse.up();await assertSize(card('core-overview'),'small');
  pt=await mouseStart('core-overview');await p.mouse.move(pt.x,pt.y+120,{steps:4});await grip('core-overview').dispatchEvent('pointercancel',{pointerId:1});await p.mouse.up();await assertSize(card('core-overview'),'small');assert.equal(await p.evaluate(()=>localStorage.getItem('workout.settings')),saved);
  // Keyboard control remains available alongside the tap-to-choose sheet.
  await grip('core-overview').focus();await p.keyboard.press('ArrowDown');await assertSize(card('core-overview'),'medium');await p.keyboard.press('End');await assertSize(card('core-overview'),'large');await p.keyboard.press('Home');await assertSize(card('core-overview'),'small');
  await p.keyboard.press('Enter');await p.locator('[data-action=widget-resize-set][data-size=medium]').click();await assertSize(card('core-overview'),'medium');
  // Real touch events do not become page swipes or scroll the card.
  const cdp=await c.newCDPSession(p);
  const touchStart=async(id,owner='dashboard')=>{await grip(id,owner).scrollIntoViewIfNeeded();const r=await grip(id,owner).boundingBox();const t={x:Math.round(r.x+28),y:Math.round(r.y+28),id:7};await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[t]});return t;};
  const touchMove=async(t,delta)=>{for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...t,y:t.y+Math.round(delta*i/8)}]});};
  let t=await touchStart('core-overview');await touchMove(t,-138);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await assertSize(card('core-overview'),'small');assert.equal(await p.locator('.analytics-widgets').count(),0);
  t=await touchStart('core-overview');await touchMove(t,138);await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await assertSize(card('core-overview'),'small');
  t=await touchStart('core-overview');await touchMove(t,276);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await assertSize(card('core-overview'),'large');
  // A short screen can scroll at its edge to reach the next snapped size.
  await p.setViewportSize({width:320,height:568});await grip('weekly-workouts').scrollIntoViewIfNeeded();await grip('weekly-workouts').evaluate(e=>window.scrollBy(0,e.getBoundingClientRect().bottom-(innerHeight-document.querySelector('.bottom-nav').getBoundingClientRect().height-64)));const edgeStart=await p.evaluate(()=>scrollY);
  t=await touchStart('weekly-workouts');await touchMove(t,80);await p.waitForTimeout(500);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await assertSize(card('weekly-workouts'),'large');assert(await p.evaluate(y=>scrollY>y,edgeStart));
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>window.scrollTo(0,0));
  // Failed writes restore the old layout; retry starts from the saved size.
  await p.evaluate(()=>{window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='workout.settings')throw Error('Fixture quota');return originalSet.call(this,k,v);};});await mouseDrag('core-overview',-138);await assertSize(card('core-overview'),'large');assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSizes['core-overview']),'large');await p.evaluate(()=>Storage.prototype.setItem=originalSet);await mouseDrag('core-overview',-138);await assertSize(card('core-overview'),'medium');
  // A saved preset changed elsewhere cannot receive the in-flight resize.
  pt=await mouseStart('core-overview');await p.mouse.move(pt.x,pt.y-138,{steps:5});await p.evaluate(()=>{const p=WorkoutPreferences.get();p.dashboard=WorkoutDashboard.createPreset(p.dashboard,'Other','other',true);localStorage.setItem('workout.settings',JSON.stringify(p));});const changed=await p.evaluate(()=>localStorage.getItem('workout.settings'));await p.mouse.up();await assertSize(card('core-overview'),'medium');assert.equal(await p.evaluate(()=>localStorage.getItem('workout.settings')),changed);
  await p.reload();await ready();await p.getByRole('button',{name:'Customise dashboard',exact:true}).click();
  // Grips track the visible bottom corner, including overflowing card content.
  await card('activity-calendar').evaluate(e=>{e.scrollTop=e.scrollHeight;});await p.waitForTimeout(40);
  const anchor=await grip('activity-calendar').evaluate(e=>{const h=e.getBoundingClientRect(),c=e.parentElement.getBoundingClientRect();return {bottom:c.bottom-h.bottom,right:c.right-h.right,w:h.width,h:h.height};});assert(anchor.bottom>=0&&anchor.bottom<=2&&anchor.right>=0&&anchor.right<=2,JSON.stringify(anchor));assert.equal(anchor.w,44);assert.equal(anchor.h,44);
  const layouts=[];
  for(const width of [320,390,430,960])for(const scheme of ['light','dark'])for(const textSize of [100,120]){
   await p.setViewportSize({width,height:844});await p.evaluate(({scheme,textSize})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize}),{scheme,textSize});await p.waitForTimeout(40);
   const geometry=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth-innerWidth,grips:[...document.querySelectorAll('.widget-resize-handle')].map(e=>{const r=e.getBoundingClientRect(),c=e.parentElement.getBoundingClientRect();return {w:r.width,h:r.height,bottom:c.bottom-r.bottom,right:c.right-r.right};})}));assert(geometry.overflow<=1);assert(geometry.grips.every(g=>g.w===44&&g.h===44&&g.bottom>=0&&g.bottom<=2&&g.right>=0&&g.right<=2),JSON.stringify(geometry));layouts.push({width,scheme,textSize,...geometry});if(width===390&&textSize===100){await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:out+`/corner-${scheme}.png`});}
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'light',textSize:100}));
  // Merged groups keep their Large shape and existing merge actions.
  await p.locator('[data-merge-operation=open]').click();await p.locator('[data-merge-field=first]').selectOption('lift-progression');await p.locator('[data-merge-field=second]').selectOption('bodyweight-trend');await p.locator('[data-merge-operation=save]').click();assert.equal(await p.locator('.dashboard-merged .widget-resize-handle').count(),0);await assertSize(p.locator('.dashboard-merged'),'large');await p.locator('.dashboard-merged [data-merge-operation=unmerge]').click();
  await p.evaluate(()=>WorkoutPlanningUI.setView('core-analytics'));await p.locator('[data-action=analytics-edit]').click();await mouseDrag('weekly-workouts',138,'basic');await assertSize(p.locator('[data-analytics-widget-id=weekly-workouts]'),'medium');
  await p.locator('[data-action=analytics-edit]').click();await p.locator('[data-action=profile-open]').click();await p.locator('[data-action=profile-edit]').click();await mouseDrag('activity-calendar',-138,'profile');await assertSize(p.locator('[data-profile-unit=activity-calendar]'),'medium');await p.screenshot({path:out+'/profile-corner.png'});
  // Leaving Edit during an active drag cannot save or leave preview geometry behind.
  pt=await mouseStart('activity-calendar','profile');await p.mouse.move(pt.x,pt.y-138,{steps:5});await p.evaluate(()=>WorkoutProfileWidgets.toggleEditing());await p.mouse.up();await assertSize(p.locator('[data-profile-unit=activity-calendar]'),'medium');assert.equal(await p.locator('.widget-resize-handle').count(),0);
  await c.setOffline(true);await p.reload();await ready();await p.locator('[data-action=profile-open]').click();await assertSize(p.locator('[data-profile-unit=activity-calendar]'),'medium');assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSizes['core-overview']),'medium');assert.equal(await p.evaluate(()=>WorkoutPreferences.get().analyticsWidgetSizes.basic['weekly-workouts']),'medium');
  assert.equal(await records(),baseline);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({layouts,mouse:true,realTouch:true,keyboard:true,cancel:true,failedSave:true,stalePreset:true,merge:true,analytics:true,profile:true,offline:true,recordPreservation:true,apiWrites:writes,errors},null,2));console.log('PASS 16 corner layouts; live mouse/touch preview and snap, keyboard, cancellation, failed/stale writes, merge, Analytics/Profile, offline persistence and unchanged records.');
 }catch(e){if(p)await p.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});throw e;}finally{await browser?.close();server.kill('SIGKILL');fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
