const {setSize}=require('./size-control.cjs');
const {spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/workspace-order-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18566','--db',dir+'/qa.db']);let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',no)});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized),settled=()=>p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished)));
  const settings=()=>p.getByRole('button',{name:'Settings',exact:true}).click(),close=()=>p.locator('[data-action="settings-close"]').click();
  const order=()=>p.locator('.planner-nav button').evaluateAll(es=>es.map(e=>e.dataset.view));
  const defaults=['templates','programming','core-analytics','advanced-analytics'];
  await p.goto('http://127.0.0.1:18566');await ready();
  // Upgrade existing preferences; malformed/new entries do not hide or duplicate tabs.
  await p.evaluate(()=>{const v=WorkoutPreferences.get();delete v.workspaceOrder;localStorage.setItem('workout.settings',JSON.stringify({...v,templates:true,programming:true,coreAnalytics:true,anatomy:false}));localStorage.setItem('workout.analyticsBeta','true')});await p.reload();await ready();assert.deepEqual(await order(),defaults);
  await p.evaluate(()=>localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),workspaceOrder:['core-analytics','invalid','core-analytics']})));await p.reload();await ready();assert.deepEqual(await order(),['core-analytics','templates','programming','advanced-analytics']);
  await settings();await p.locator('[data-section="layout"]').click();
  assert.equal(await p.locator('.workspace-order-row').count(),4);
  await p.getByRole('button',{name:'Move Advanced Analytics Beta up',exact:true}).click();
  await p.getByRole('button',{name:'Move Advanced Analytics Beta up',exact:true}).click();
  await p.getByRole('button',{name:'Move Advanced Analytics Beta up',exact:true}).click();
  assert(await p.getByRole('button',{name:'Move Advanced Analytics Beta up',exact:true}).isDisabled());
  const desired=['advanced-analytics','core-analytics','templates','programming'];assert.deepEqual(await order(),desired);
  await p.locator('.interface-sections>summary').click();assert(await p.locator('[data-setting="visible.empty"]').isVisible());
  await close();await p.reload();await ready();assert.deepEqual(await order(),desired);assert.equal(await p.locator('.planner-nav [aria-pressed="true"]').getAttribute('data-view'),'advanced-analytics');
  await settings();const shapes={};for(const id of ['templates','programming','coreAnalytics','analytics'])shapes[id]=await p.locator(`[data-section="feature-${id}"] svg`).first().innerHTML();await p.locator('[data-setting="programming"]').uncheck();await p.locator('[data-section="layout"]').click();assert.equal(await p.locator('[data-workspace-key="programming"]').count(),0);await close();assert.deepEqual(await order(),desired.slice(0,3));assert.equal(await p.locator('.planner-nav-icons').count(),1);
  await settings();await p.locator('[data-setting="programming"]').check();await close();assert.deepEqual(await order(),desired);
  for(const width of [320,390,430]){await p.setViewportSize({width,height:844});await settled();await p.waitForSelector('.planner-nav-icons');const dims=await p.locator('.planner-nav button').evaluateAll(es=>es.map(e=>({w:e.getBoundingClientRect().width,y:e.getBoundingClientRect().y})));assert(Math.max(...dims.map(d=>d.w))-Math.min(...dims.map(d=>d.w))<1);assert(dims.every(d=>Math.abs(d.y-dims[0].y)<1));assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  for(const [key,id] of [['templates','templates'],['programming','programming'],['core-analytics','coreAnalytics'],['advanced-analytics','analytics']]){const b=p.locator(`.planner-nav [data-view="${key}"]`);assert.equal(await b.locator('svg').innerHTML(),shapes[id]);assert(await b.getAttribute('aria-label'));await b.click();assert.equal(await b.getAttribute('aria-pressed'),'true');}
  // Icons remain visible even when there is ample width for full labels.
  await p.setViewportSize({width:1200,height:900});await p.addStyleTag({content:'.screen{max-width:1200px}'});await p.waitForFunction(()=>document.querySelector('.planner-nav').classList.contains('planner-nav-icons'));
  await p.setViewportSize({width:390,height:844});await p.waitForSelector('.planner-nav-icons');await p.reload();await ready();await settled();await p.screenshot({path:'/tmp/workout-workspace-icons.png'});
  await settings();await p.locator('[data-section="layout"]').click();await settled();await p.screenshot({path:'/tmp/workout-workspace-interface.png'});
  await p.locator('[data-action="settings-back"]').click();await settled();await p.screenshot({path:'/tmp/workout-workspace-features.png'});
  await p.locator('[data-section="display"]').click();await setSize(p.locator('[data-setting="textSize"]'),120);await p.locator('[data-setting="scheme"]').selectOption('light');await close();await p.waitForSelector('.planner-nav-icons');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await p.context().setOffline(true);await p.reload();await ready();assert.deepEqual(await order(),desired);
  await settings();await p.locator('[data-section="layout"]').click();await p.locator('[data-action="settings-reset"]').click();await close();assert.deepEqual(await order(),defaults);
  assert.deepEqual(errors,[]);console.log('PASS: legacy/malformed preference migration, saved reorder, disabled-feature position, matching icons, responsive single row, labelled tab navigation, text size/light scheme, offline persistence and reset.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
