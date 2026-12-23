/* Responsive tile geometry and frame-by-frame workout navigation continuity. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/widget-layout-nav-'),out=process.env.QA_OUT||'../evidence/layout';fs.mkdirSync(out,{recursive:true});
 const base='http://127.0.0.1:18993',server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18993','--db',dir+'/qa.db'],{stdio:'ignore'});let browser;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await c.newPage(),errors=[],layouts=[],motion=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,coreAnalytics:true,workspaceStart:'dashboard',theme:'graphite',scheme:'dark',anatomy:false,anatomyBackgroundLoad:false,dashboard:{version:1,modules:['activity-calendar','weekly-workouts','monthly-workouts','core-overview']}}));});
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  await p.evaluate(async()=>{
   const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');
   const ex={id:'layout-ex',exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:0,sets:[{id:'layout-set',type:'normal',weight:60,reps:8,duration:null,distance:null,completed:true,completed_at:new Date().toISOString(),effort:null,target_effort:null}]};
   for(let i=0;i<15;i++){const start=Date.now()-(i+1)*86400000;await WorkoutStore.save('session',{id:'layout-history-'+i,name:'Layout fixture '+i,notes:'',status:'completed',started_at:new Date(start).toISOString(),ended_at:new Date(start+3600000).toISOString(),template_id:null,version:0,exercises:[{...ex,id:'layout-ex-'+i}]});}
   await WorkoutStore.save('session',{id:'layout-active',name:'Navigation fixture',notes:'',status:'active',started_at:new Date().toISOString(),ended_at:null,template_id:null,version:0,exercises:[ex]});await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);await p.locator('.active-bar').waitFor();
  const records=()=>p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),baseline=await records();
  for(const theme of ['graphite','typewriter'])for(const scheme of ['light','dark'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:width===320?568:900});await p.evaluate(({theme,scheme,width})=>{WorkoutAppearance.apply({...WorkoutPreferences.get(),theme,scheme,textSize:width===320?120:100});document.documentElement.style.setProperty('--safe-bottom','34px');document.documentElement.style.setProperty('--safe-top','47px');window.dispatchEvent(new Event('resize'));},{theme,scheme,width});
   await p.waitForTimeout(100);
   const geometry=await p.evaluate(()=>{
    const rows=[...document.querySelectorAll('.dashboard-modules>.dashboard-module')].map(card=>{const body=card.querySelector('.basic-card'),header=body.querySelector('header'),r=card.getBoundingClientRect(),b=body.getBoundingClientRect();return {id:card.dataset.dashboardModule,height:r.height,bodyHeight:b.height,title:header?.textContent,overflowX:card.scrollWidth-card.clientWidth,overflowY:card.scrollHeight-card.clientHeight};});
    const chart=document.querySelector('.basic-weekly .weekly-workout-chart'),svg=chart.querySelector('svg');
    return {rows,horizontal:document.documentElement.scrollWidth-innerWidth,chart:chart.getBoundingClientRect().height,svg:svg.getBoundingClientRect().height};
   });
   assert(geometry.horizontal<=1,JSON.stringify(geometry));assert(geometry.rows.every(r=>r.title&&r.overflowX<=1),JSON.stringify(geometry));
   assert.equal(geometry.rows.find(r=>r.id==='core-overview').height,130);assert.equal(geometry.rows.find(r=>r.id==='weekly-workouts').height,130);assert(geometry.rows.filter(r=>!['core-overview','weekly-workouts'].includes(r.id)).every(r=>r.height>=370&&r.bodyHeight>r.height-50));
   assert(geometry.chart>=42&&geometry.chart<100);assert(Math.abs(geometry.svg-geometry.chart)<=1);
   assert(await p.locator('.basic-overview').evaluate(e=>{const h=e.querySelector('header').getBoundingClientRect(),m=e.querySelector('.core-metrics').getBoundingClientRect();return h.bottom<=m.top+1;}));
   assert(await p.locator('.monthly-workouts-widget h3').evaluate(e=>e.scrollWidth<=e.clientWidth+1));assert(geometry.svg>=geometry.chart-2);
   if(width===390){const captureStyle=await p.addStyleTag({content:'.bottom-nav,.active-bar{visibility:hidden!important}'});for(const id of ['activity-calendar','weekly-workouts','monthly-workouts','core-overview'])await p.locator(`[data-dashboard-module="${id}"]`).screenshot({path:out+`/${theme}-${scheme}-${id}.png`});await captureStyle.evaluate(e=>e.remove());}
   layouts.push({theme,scheme,width,...geometry});
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:100}));
  // Six-row month keeps the complete grid and totals inside its large card.
  for(let i=0;i<12;i++){if(await p.locator('.activity-calendar-widget .profile-days').evaluate(e=>e.style.getPropertyValue('--calendar-weeks')==='6'))break;await p.locator('[data-action=activity-widget-month-prev]').click();}
  assert.equal(await p.locator('.activity-calendar-widget .profile-days').evaluate(e=>e.style.getPropertyValue('--calendar-weeks')),'6');
  assert(await p.locator('[data-dashboard-module=activity-calendar]').evaluate(e=>e.scrollHeight<=e.clientHeight+1));
  await p.locator('[data-action=activity-widget-month-current]').click();
  await p.locator('[data-basic-settings=weekly]').click();await p.locator('[data-basic-weekly-max]').fill('52');await p.locator('[data-basic-weekly-max]').press('Tab');await p.locator('[data-basic-dismiss]').click();
  assert.equal(await p.locator('.basic-weekly [data-weekly-tick]').count(),53);assert(await p.locator('.basic-weekly .weekly-workout-chart').evaluate(e=>e.scrollHeight<=e.clientHeight+1));assert.equal(await p.locator('.basic-weekly [data-weekly-tick]:visible').count(),3);
  await p.locator('[data-basic-settings=weekly]').click();await p.locator('[data-basic-weekly-max]').fill('7');await p.locator('[data-basic-weekly-max]').press('Tab');await p.locator('[data-basic-dismiss]').click();
  await p.locator('[data-basic-settings=overview]').click();await p.locator('#basic-chart-dialog [data-basic-period]').selectOption('7');await p.locator('[data-basic-dismiss]').click();assert.match(await p.locator('.basic-overview header').innerText(),/Training totals.*7 days/s);
  await p.evaluate(()=>WorkoutPlanningUI.setView('core-analytics'));await p.locator('.analytics-widgets .basic-weekly').waitFor();
  assert.equal(await p.locator('.analytics-widgets .basic-weekly h3').innerText(),'Workouts per week');
  assert.equal(await p.locator('.analytics-widgets .basic-weekly').evaluate(e=>e.parentElement.getBoundingClientRect().height),130);
  assert.equal(await p.locator('.analytics-widgets .basic-overview').evaluate(e=>e.parentElement.getBoundingClientRect().height),130);
  await p.evaluate(()=>WorkoutPlanningUI.setView('dashboard'));await p.locator('.workout-dashboard').waitFor();
  const action=async name=>p.evaluate(name=>{const b=document.createElement('button');b.dataset.action=name;document.body.append(b);b.click();b.remove();},name);
  // Start sampling before open; identity, DOM connection and viewport geometry must survive.
  for(const [width,height] of [[320,568],[390,844],[768,900]])for(const method of ['tap','drag','reduce']){
   await p.setViewportSize({width,height});await p.emulateMedia({reducedMotion:method==='reduce'?'reduce':'no-preference'});await p.evaluate(method=>document.querySelector(`[data-action=tab][data-tab=${method==='drag'?'history':method==='reduce'?'exercises':'start'}]`).click(),method);await p.waitForTimeout(650);await p.evaluate(()=>window.scrollTo(0,250));
   const before=await p.evaluate(()=>{window.testNav=document.querySelector('#app>.bottom-nav');window.testResume=document.querySelector('#app>.active-bar');window.navMutations=[];window.navObserver=new MutationObserver(records=>{for(const record of records)for(const node of record.removedNodes)if(node===testNav||node===testResume||node.contains?.(testNav)||node.contains?.(testResume))navMutations.push(node.className);});navObserver.observe(document.body,{childList:true,subtree:true});return {nav:testNav.getBoundingClientRect().top,resume:testResume.getBoundingClientRect().top};});
   await action('resume');await p.locator('.active-workout').waitFor();await p.waitForTimeout(650);
   assert(await p.evaluate(()=>testNav===document.querySelector('#app>.bottom-nav')&&testNav.inert&&testResume.inert));
   assert(await p.evaluate(()=>Number(getComputedStyle(testNav).zIndex)>Number(getComputedStyle(document.querySelector('.gesture-background')).zIndex)));
   if(width===390&&method==='tap'){
    await p.evaluate(()=>document.querySelector('.active-workout').style.transform='translateY(100vh)');
    await p.screenshot({path:out+'/revealed-navigation.png'});
    await p.evaluate(()=>document.querySelector('.active-workout').style.removeProperty('transform'));
   }
   await p.evaluate(()=>{window.navFrames=[];window.navSampling=true;function tick(){navFrames.push({nav:testNav.getBoundingClientRect().top,resume:testResume.getBoundingClientRect().top,connected:testNav.isConnected&&testResume.isConnected});if(navSampling)requestAnimationFrame(tick);}tick();});
   if(method==='drag'){const b=await p.locator('.workout-collapse').boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width/2,b.y+b.height/2+170,{steps:8});await p.mouse.up();}else await p.locator('.workout-collapse').click();
   await p.locator('.active-workout').waitFor({state:'detached'});await p.waitForTimeout(300);
   const trace=await p.evaluate(()=>{navSampling=false;navObserver.disconnect();return {frames:navFrames,removed:navMutations,same:testNav===document.querySelector('#app>.bottom-nav')&&testResume===document.querySelector('#app>.active-bar'),inert:testNav.inert||testResume.inert,background:document.querySelectorAll('.gesture-background,.gesture-background-floating').length};});
   assert(trace.same&&!trace.inert&&!trace.background,JSON.stringify(trace));assert.deepEqual(trace.removed,[]);assert(trace.frames.every(f=>f.connected&&Math.abs(f.nav-before.nav)<1&&Math.abs(f.resume-before.resume)<1),JSON.stringify({before,trace}));motion.push({width,height,method,...trace});
  }
  assert.equal(await records(),baseline);await p.evaluate(()=>document.querySelector('[data-action=tab][data-tab=start]').click());await p.waitForTimeout(650);await c.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById('app-launch'));assert.equal(await records(),baseline);assert.equal(await p.locator('.basic-weekly h3').innerText(),'Workouts per week');assert.equal(await p.locator('.basic-overview h3').innerText(),'Training totals');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/results.json',JSON.stringify({layouts,motion},null,2));console.log(JSON.stringify({passed:true,layouts:layouts.length,sequences:motion.length,frames:motion.reduce((n,m)=>n+m.frames.length,0),offline:true,recordsUnchanged:true,errors}));
 }finally{server.kill();if(browser)await browser.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
