/* Measured four-unit fit across combinations, viewport changes and scrolling. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/four-unit-layout-'),out=process.env.QA_OUT||'../evidence/four-unit';fs.mkdirSync(out,{recursive:true});
 const base='http://127.0.0.1:19016',server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','19016','--db',tmp+'/qa.db'],{stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce',timezoneId:'Australia/Perth'});p=await c.newPage();p.setDefaultTimeout(10000);
  const errors=[],writes=[],layouts=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().includes('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method()+' '+r.url());});
  const ids=['core-overview','weekly-workouts','monthly-workouts','activity-calendar','goal-progress'];
  await c.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreGoals:true,anatomy:false,anatomyBackgroundLoad:false,scheme:'dark',theme:'graphite',motion:'reduce',dashboard:{version:1,modules:['core-overview','weekly-workouts','monthly-workouts','activity-calendar','goal-progress'],widgetSizes:{'core-overview':'small','weekly-workouts':'small','monthly-workouts':'small','activity-calendar':'small','goal-progress':'small'},starterPresetsVersion:1,focusPresetsVersion:1}}));});
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  const frames=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await p.goto(base);await ready();
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','exercises'].map(k=>WorkoutStore.getState()[k]))),baseline=await records();
  const geometry=()=>p.evaluate(()=>{const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height}};return {cards:[...document.querySelectorAll('#app .dashboard-modules>.dashboard-module')].map(e=>({...rect(e),id:e.dataset.dashboardModule})),nav:rect(document.querySelector('#app>.bottom-nav')),toolbar:rect(document.querySelector('#app>.screen>.page-top')),profile:rect(document.querySelector('#app>.screen>.page-top [data-action=profile-open]')),title:rect(document.querySelector('#app>.screen>.page-title-area')),titleGap:getComputedStyle(document.querySelector('#app>.screen>.page-title-area')).paddingBottom,gap:getComputedStyle(document.querySelector('#app .dashboard-modules')).rowGap,overflow:document.documentElement.scrollWidth-innerWidth};});
  for(const [name,sizes] of [['four-small',['small','small','small','small']],['two-medium',['medium','medium']],['medium-two-small',['medium','small','small']],['small-large',['small','large']],['large-small',['large','small']]]){
   await p.evaluate(({ids,sizes})=>{const prefs=WorkoutPreferences.get();prefs.dashboard=WorkoutDashboard.presets({version:1,modules:[...ids.slice(0,sizes.length),ids[4]],widgetSizes:Object.fromEntries([...sizes.map((size,i)=>[ids[i],size]),[ids[4],'small']]),starterPresetsVersion:1,focusPresetsVersion:1});localStorage.setItem('workout.settings',JSON.stringify(prefs));},{ids,sizes});await p.reload();await ready();
   for(const [width,height,safeTop,safeBottom] of [[375,812,44,34],[390,844,47,34],[430,932,59,34]])for(const textSize of [100,120]){
    await p.setViewportSize({width,height});await p.evaluate(({safeTop,safeBottom,textSize})=>{WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize});document.documentElement.style.setProperty('--safe-top',safeTop+'px');document.documentElement.style.setProperty('--safe-bottom',safeBottom+'px');scrollTo(0,0);window.dispatchEvent(new Event('resize'));},{safeTop,safeBottom,textSize});await frames();
    const g=await geometry(),available=g.nav.top-g.cards[0].top,small=Math.max(120,(available-30)/4),expected=sizes.map(s=>({small,medium:2*small+10,large:3*small+20})[s]);assert(g.cards.slice(0,sizes.length).every((c,i)=>Math.abs(c.height-expected[i])<.1),JSON.stringify(g));assert.equal(g.gap,'10px');
    const fits=available>=510;
    if(fits)assert(Math.abs(g.cards[sizes.length-1].bottom-g.nav.top)<1,JSON.stringify({name,width,textSize,...g}));
    assert(g.cards[sizes.length].top>=g.nav.top,'The next widget stays below the four-unit edge');assert(g.overflow<=1);assert(g.profile.top>=safeTop+19);assert(g.profile.height>=44);assert.equal(parseFloat(g.titleGap),20);
    layouts.push({name,width,height,textSize,fits,...g});if(width===390&&textSize===100)await p.screenshot({path:out+'/'+name+'.png'});
   }
  }
  // Actual rendered navigation height can differ from CSS viewport/safe-area estimates.
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:100});scrollTo(0,0);document.querySelector('#app>.bottom-nav').style.height='120px';});await frames();await p.waitForTimeout(80);
  let measured=await geometry();assert(Math.abs(measured.cards[1].bottom-measured.nav.top)<.1,JSON.stringify(measured));
  const beforeScroll=measured.cards.map(c=>c.height);await p.evaluate(()=>{scrollTo(0,160);dispatchEvent(new Event('resize'));});await frames();await p.waitForTimeout(80);assert.deepEqual((await geometry()).cards.map(c=>c.height),beforeScroll,'Scrolling must not change unit sizes');
  await p.evaluate(()=>{document.querySelector('#app>.bottom-nav').style.removeProperty('height');scrollTo(0,0);});await frames();await p.waitForTimeout(80);
  measured=await geometry();assert(Math.abs(measured.cards[1].bottom-measured.nav.top)<.1);
  // Main tabs keep the lowered Profile action stationary, and titles share clearance.
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:100}));
  const profileTops=[];
  for(const tab of ['start','history','exercises','groups','start']){
   await p.locator(`#app>.bottom-nav [data-tab=${tab}]`).click();await frames();await p.evaluate(()=>scrollTo(0,0));await frames();
   profileTops.push(await p.locator('#app>.screen>.page-top [data-action=profile-open]').evaluate(e=>e.getBoundingClientRect().top));
   if(['history','exercises'].includes(tab)){const gap=await p.locator('#app>.screen>.page-title-area').evaluate(e=>parseFloat(getComputedStyle(e).paddingBottom));assert(gap>=20);await p.screenshot({path:out+'/'+tab+'.png'});}
  }
  assert(Math.max(...profileTops)-Math.min(...profileTops)<1,JSON.stringify(profileTops));
  await p.locator('[data-action=dashboard-edit]').click();const edited=await p.locator('.dashboard-modules').evaluate(e=>e.getBoundingClientRect().top);await p.locator('[data-action=dashboard-edit]').click();assert(Math.abs(edited-await p.locator('.dashboard-modules').evaluate(e=>e.getBoundingClientRect().top))<1);
  // Small displays retain scroll access; rotating returns to the compact landscape header.
  await p.setViewportSize({width:320,height:568});await frames();assert.equal((await geometry()).cards[0].height,380);await p.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await frames();assert(await p.evaluate(()=>scrollY>0));
  await p.setViewportSize({width:844,height:390});await p.evaluate(()=>scrollTo(0,0));await frames();assert.equal((await geometry()).toolbar.height,56);
  assert.equal(await records(),baseline);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({layouts,profileTops,recordsPreserved:true,errors,writes},null,2));console.log('PASS 30 measured layouts, all five combinations, actual bar-height changes, stable scrolled sizes, main-tab alignment, editing, short-screen fallback, landscape and unchanged records.');
 }catch(e){if(p)await p.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});throw e;}finally{await browser?.close();server.kill('SIGKILL');fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
