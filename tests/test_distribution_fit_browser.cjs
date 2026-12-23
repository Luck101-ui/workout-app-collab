const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.FIT_EVIDENCE||'/tmp/distribution-fit-evidence';fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[],writes=[],layouts=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,theme:'graphite',scheme:'dark',templates:true,coreDashboard:true,coreAnalytics:true,workspaceStart:'dashboard',dashboard:{version:1,modules:['start-workout','muscle-distribution'],days:30}}));});
  await p.goto(process.env.FIT_URL||'http://127.0.0.1:18871');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  const snapshot=()=>p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates})),before=await snapshot();
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  const card=p.locator('[data-dashboard-module="muscle-distribution"]'),chart=card.locator('.basic-main>.basic-radar');
  async function settle(){await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));await p.waitForTimeout(100);}
  async function measure(){await settle();return chart.evaluate(e=>{const box=e.getBoundingClientRect(),card=e.closest('.dashboard-module').getBoundingClientRect(),nav=document.querySelector('.bottom-nav').getBoundingClientRect(),labels=[...e.querySelectorAll('text')].map(t=>{const b=t.getBoundingClientRect();return {x:b.left,right:b.right,top:b.top,bottom:b.bottom,font:parseFloat(getComputedStyle(t).fontSize)*e.getScreenCTM().a};});return {height:box.height,maxHeight:parseFloat(e.style.maxHeight),bottom:card.bottom,nav:nav.top,left:card.left,right:card.right,overflow:document.documentElement.scrollWidth>innerWidth,labels};});}
  for(const textSize of [100,120])for(const scheme of ['dark','light']){
   await p.evaluate(({textSize,scheme})=>localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),textSize,scheme})),{textSize,scheme});await p.reload();await p.waitForSelector('.basic-compact');
   for(const [width,height,top,bottom] of [[320,568,0,0],[375,667,20,0],[390,844,47,34],[393,852,59,34],[430,932,59,34],[844,390,0,21]]){
    await p.setViewportSize({width,height});await p.evaluate(({top,bottom})=>{document.documentElement.style.setProperty('--safe-top',top+'px');document.documentElement.style.setProperty('--safe-bottom',bottom+'px');scrollTo(0,0);},{top,bottom});
    const g=await measure();assert.equal(g.overflow,false);assert(g.height>=Math.min(220,(width-58)*.95)-1);
    if(g.maxHeight>220)assert(g.bottom<=g.nav-6,JSON.stringify({width,height,textSize,scheme,g}));
    if(width>=390&&height>=844)assert(g.bottom<=g.nav-6,'portrait pair must fit');
    for(const l of g.labels){assert(l.x>=g.left&&l.right<=g.right);assert(l.font>=13.9);assert(l.bottom<=g.bottom);}
    layouts.push({width,height,textSize,scheme,...g});
    if(width===390)await p.screenshot({path:out+`/portrait-${scheme}-${textSize}.png`});
   }
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{document.documentElement.style.setProperty('--safe-top','47px');document.documentElement.style.setProperty('--safe-bottom','34px');scrollTo(0,0);});
  const initial=await measure();await p.evaluate(()=>scrollTo(0,150));await settle();assert.equal((await measure()).maxHeight,initial.maxHeight,'scroll must not resize the chart');await p.evaluate(()=>scrollTo(0,0));
  await card.locator('[data-basic-layer="effort"]').click();assert.equal(await card.locator('polygon.effort').count(),1);await p.getByRole('combobox',{name:'Muscle distribution period'}).selectOption('7');
  await card.locator('[data-basic-open="body.Arms"]').press('Enter');assert(await p.locator('#basic-chart-dialog').evaluate(d=>d.open));await p.locator('[data-basic-pin="body.Arms"]').click();assert.equal(await card.locator('.basic-pinned').count(),1);assert((await measure()).maxHeight>220);
  await card.locator('[data-basic-settings="main"]').click();assert.match(await p.locator('#basic-chart-dialog').innerText(),/Values and rated sets/);await p.keyboard.press('Escape');
  await p.locator('.training-toolbar').getByRole('button',{name:'Customise dashboard',exact:true}).click();assert.equal(await chart.evaluate(e=>e.style.maxHeight),'');await p.getByRole('button',{name:'Finish editing dashboard',exact:true}).click();assert((await measure()).maxHeight>0);
  await context.setOffline(true);await p.reload();await p.waitForSelector('.basic-compact');await p.evaluate(()=>{document.documentElement.style.setProperty('--safe-top','47px');document.documentElement.style.setProperty('--safe-bottom','34px');});
  assert.equal(await p.getByRole('combobox',{name:'Muscle distribution period'}).inputValue(),'7');assert.equal(await card.locator('.basic-pinned').count(),1);assert((await measure()).maxHeight>0);assert.equal(await snapshot(),before);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/layouts.json',JSON.stringify(layouts,null,2));console.log('PASS 24 viewport/theme/text layouts; safe-area portrait fit, legible labels, short-screen scrolling, resize, stable scrolling, edit/restore, overlays, period, keyboard drill-down, pins, settings and offline persistence; no record writes or page errors.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
