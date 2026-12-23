/* Fixed row geometry, persistent resize choices, retained merges and isolated records. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/widget-sizing-'),out=process.env.QA_OUT||'../evidence/sizing';fs.mkdirSync(out,{recursive:true});
 const base='http://127.0.0.1:18997',server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18997','--db',dir+'/qa.db'],{stdio:'ignore'});let browser,p;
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
  const resize=async(id,size,owner='dashboard')=>{await p.locator(`[data-action=widget-resize][data-size-owner="${owner}"][data-widget="${id}"]`).click();await p.locator(`[data-action=widget-resize-set][data-size="${size}"]`).click();};
  for(const size of ['medium','large','small']){await resize('core-overview',size);await assertSize(card('core-overview'),size);}
  await resize('lift-progression','medium');await assertSize(card('lift-progression'),'medium');assert.equal(await card('lift-progression').locator('.widget-compact-content').count(),1);
  await resize('bodyweight-trend','small');
  // Cancel and failed storage leave the current preference intact; retry succeeds.
  await p.locator('[data-action=widget-resize][data-widget=lift-progression]').click();await close();await assertSize(card('lift-progression'),'medium');
  await p.locator('[data-action=widget-resize][data-widget=lift-progression]').click();await p.evaluate(()=>{window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='workout.settings')throw Error('Fixture quota');return originalSet.call(this,k,v);};});await p.locator('[data-action=widget-resize-set][data-size=large]').click();assert(await p.locator('#modal-root [role=alert]').isVisible());await assertSize(card('lift-progression'),'medium');await p.evaluate(()=>Storage.prototype.setItem=originalSet);await close();
  await p.locator('[data-action=dashboard-add-widget]').click();await p.locator('#dashboard-library-merge').click();await p.locator('[data-merge-field=first]').selectOption('lift-progression');await p.locator('[data-merge-field=second]').selectOption('bodyweight-trend');await p.locator('[data-merge-operation=save]').click();
  const merged=p.locator('#app .dashboard-merged');await assertSize(merged,'large');assert.equal(await merged.locator('[data-action=widget-resize]').count(),0);
  const halves=await merged.locator('.dashboard-merge-part').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().height));assert.equal(halves[0],halves[1]);const mergedHeight=await height(merged);assert(halves.every(h=>Math.abs(h-(mergedHeight-4)/2)<2));
  await merged.locator('[data-merge-operation=unmerge]').click();await assertSize(card('lift-progression'),'medium');await assertSize(card('bodyweight-trend'),'small');
  // Stale preset changes are rejected without writing into the new layout.
  await p.locator('[data-action=widget-resize][data-widget=lift-progression]').click();await p.evaluate(()=>{const p=WorkoutPreferences.get();p.dashboard=WorkoutDashboard.createPreset(p.dashboard,'Other','other',true);localStorage.setItem('workout.settings',JSON.stringify(p));});await p.locator('[data-action=widget-resize-set][data-size=large]').click();assert.match(await p.locator('#modal-root [role=alert]').innerText(),/layout changed/);await close();await p.reload();await ready();await assertSize(card('lift-progression'),'medium');
  const layouts=[];
  for(const width of [320,390,430,960])for(const scheme of ['light','dark'])for(const textSize of [100,120]){
   await p.setViewportSize({width,height:width===320?568:844});await p.evaluate(({scheme,textSize})=>{WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize});document.documentElement.style.setProperty('--safe-top','47px');document.documentElement.style.setProperty('--safe-bottom','34px');window.dispatchEvent(new Event('resize'));},{scheme,textSize});await p.waitForTimeout(60);
   const geometry=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth-innerWidth,rows:[...document.querySelectorAll('.dashboard-modules>.dashboard-module')].map(e=>({id:e.dataset.dashboardModule,h:e.getBoundingClientRect().height,expected:parseFloat(getComputedStyle(e).getPropertyValue('--widget-height')),x:e.scrollWidth-e.clientWidth,scrollable:getComputedStyle(e).overflowY,gap:getComputedStyle(e.parentElement).rowGap}))}));
   assert(geometry.overflow<=1,JSON.stringify(geometry));assert(geometry.rows.every(r=>Math.abs(r.h-r.expected)<.1&&r.x<=1&&r.gap==='10px'),JSON.stringify(geometry));
   assert.equal(await p.locator('.page-title-area').evaluate(e=>getComputedStyle(e).paddingTop),'0px');
   layouts.push({width,scheme,textSize,...geometry});
   if(width===390&&textSize===100){await p.screenshot({path:out+`/dashboard-${scheme}.png`});await card('lift-progression').screenshot({path:out+`/medium-${scheme}.png`});}
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'light',textSize:100}));
  await p.evaluate(()=>WorkoutPlanningUI.setView('core-analytics'));await p.locator('.analytics-widgets').waitFor();await p.locator('[data-action=analytics-edit]').click();await resize('weekly-workouts','medium','basic');await assertSize(p.locator('[data-analytics-widget-id=weekly-workouts]'),'medium');
  await p.locator('[data-action=analytics-edit]').click();await p.locator('[data-action=profile-open]').click();await p.locator('.profile-widget-grid').waitFor();await p.locator('[data-action=profile-edit]').click();
  await p.locator('[data-action=profile-widget-resize][data-widget=activity-calendar]').click();await p.locator('[data-action=profile-widget-resize-set][data-size=medium]').click();await assertSize(p.locator('[data-profile-unit=activity-calendar]'),'medium');assert.equal(await p.locator('.profile-widget-grid').evaluate(e=>getComputedStyle(e).rowGap),'10px');await p.screenshot({path:out+'/profile-medium.png'});
  await p.locator('[data-action=profile-widget-add]').click();await p.locator('#profile-library-merge').click();await p.locator('[data-merge-field=first]').selectOption('activity-calendar');await p.locator('[data-merge-field=second]').selectOption('core-overview');await p.locator('#modal-root [data-merge-operation=save]').click();
  const profilePair=p.locator('.profile-widget-grid>.profile-merged');await assertSize(profilePair,'large');const profileHalves=await profilePair.locator('.profile-merge-part').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().height));const profileLarge=await height(profilePair);assert(profileHalves.every(h=>Math.abs(h-(profileLarge-4)/2)<.1));await profilePair.locator('[data-merge-operation=unmerge]').click();await assertSize(p.locator('[data-profile-unit=activity-calendar]'),'medium');

  await c.setOffline(true);await p.reload();await ready();await p.locator('[data-action=profile-open]').click();await assertSize(p.locator('[data-profile-unit=activity-calendar]'),'medium');assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSizes['lift-progression']),'medium');assert.equal(await p.evaluate(()=>WorkoutPreferences.get().analyticsWidgetSizes.basic['weekly-workouts']),'medium');
  assert.equal(await records(),baseline);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({layouts,recordPreservation:true,apiWrites:writes,errors,mergeHalves:halves},null,2));console.log('PASS 16 responsive layouts; exact sizes/gaps, resize/cancel/retry/stale preset, compact views, merge/unmerge, Analytics/Profile, offline persistence and unchanged records.');
 }catch(e){if(p)await p.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});throw e;}finally{await browser?.close();server.kill('SIGKILL');fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
