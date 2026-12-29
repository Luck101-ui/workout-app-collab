const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/fixed-viewer-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18742','--db',dir+'/qa.db']);let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',no)});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const p=await browser.newPage({viewport:{width:390,height:700},reducedMotion:'reduce'}),errors=[],writes=[];p.setDefaultTimeout(20000);
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().includes('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.url())});
  await p.goto('http://127.0.0.1:18742');await p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&navigator.serviceWorker.controller);
  const trainingView=async view=>{
   await p.waitForFunction(()=>!document.getElementById('app-launch'));
   await p.locator('.bottom-nav [data-tab=start]').click();
   await p.locator('[data-training-trigger][tabindex="0"]').click();
   await p.locator(`[data-action=training-view][data-view="${view}"]`).click();
  };
  const openViewer=async()=>{
   await trainingView('anatomy');
   await p.waitForFunction(()=>document.querySelector('#anatomy-workspace-root')?.dataset.state==='ready');
   await p.evaluate(()=>{window.fixedCanvas=document.querySelector('.anatomy-stage canvas')});
  };
  await p.evaluate(()=>WorkoutStore.setPreferredLabel('ex-romanian-deadlift-dumbbell','DB RDL'));
  await openViewer();
  const records=()=>p.evaluate(()=>{
   const s=WorkoutStore.getState();
   return JSON.stringify([s.sessions,s.exercises,s.templates,s.plans,s.weekly_plans,s.outbox,s.exercise_display_labels]);
  });
  const chooseDumbbellRdl=async query=>{
   const before=await records(),writeCount=writes.length;
   const button=p.locator('[data-anatomy-exercise]'),picker=p.locator('.exercise-picker-sheet');
   await button.click();
   await picker.locator('[data-search=picker]').fill(query);
   const row=picker.locator('.exercise-row').first();
   assert.equal(await row.getAttribute('data-id'),'ex-romanian-deadlift-dumbbell');
   assert.equal(await row.locator('strong').innerText(),'DB RDL');
   await row.click();
   await picker.getByRole('button',{name:'Use exercise',exact:true}).click();
   await picker.waitFor({state:'hidden'});
   if(!await button.isVisible())await p.locator('.anatomy-context-button').click();
   assert.equal(await button.locator('span').first().innerText(),'DB RDL');
   assert.equal(await records(),before);
   assert.equal(writes.length,writeCount);
  };
  const baseline=await records();writes.length=0;
  // The default 48px Resume pill sits 6px above navigation, with 4px to the viewer controls.
  let activeWorkout=false;
  const fit=async(label)=>{
   await p.waitForTimeout(120);
   const g=await p.evaluate(()=>{const r=s=>{const b=document.querySelector(s).getBoundingClientRect();return{x:b.x,y:b.y,width:b.width,height:b.height,bottom:b.bottom,right:b.right}},stage=r('.anatomy-stage'),dock=r('.anatomy-view-options'),nav=r('.bottom-nav'),rail=r('[aria-label="Model camera"]'),active=document.querySelector('.active-bar');return {mode:document.querySelector('[data-anatomy-view][aria-pressed=true]').dataset.anatomyView,cameraHidden:document.querySelector('[aria-label="Model camera"]').hidden,header:r('.page-top'),tabs:document.querySelector('.planner-nav')?r('.planner-nav'):null,safeTop:parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top'))||0,mainScroll:document.querySelector('main').scrollTop,stage,dock,nav,rail,limit:active?active.getBoundingClientRect().top:nav.y,scroll:scrollY,docHeight:document.documentElement.scrollHeight,docWidth:document.documentElement.scrollWidth,viewport:innerHeight,width:innerWidth,buttons:[...document.querySelectorAll('[data-anatomy-camera]')].map(b=>({text:b.textContent,x:b.getBoundingClientRect().x,y:b.getBoundingClientRect().y,height:b.getBoundingClientRect().height})),sameCanvas:window.fixedCanvas===document.querySelector('.anatomy-stage canvas')};});
   assert.equal(g.scroll,0,label);assert.equal(g.mainScroll,0,label+' main scrolled');assert.equal(g.header.y,g.safeTop,label+' header offset');if(g.tabs)assert(g.tabs.y>=g.header.bottom,label+' tabs overlap toolbar');assert(g.docHeight<=g.viewport+1,label+' document overflow');assert(g.docWidth<=g.width,label+' width overflow');assert(g.dock.bottom<=g.limit+1,label+' dock hidden');assert(g.dock.y>=g.stage.bottom,label+' dock overlap');assert.equal(g.limit<g.nav.y,activeWorkout,label+' resume visibility');assert(Math.abs(g.limit-g.dock.bottom-(activeWorkout?4:6))<2,label+' wasted bottom space');assert(g.stage.height>30,label+' missing model');assert.equal(g.cameraHidden,['recent','volume'].includes(g.mode),label+' camera visibility');if(!g.cameraHidden)assert(g.rail.x>=g.stage.x&&g.rail.right<=g.stage.right,label+' rail outside render');assert.deepEqual(g.buttons.map(b=>b.text),['Front','Side','Back','Reset']);if(!g.cameraHidden)assert(g.buttons.every((b,i)=>b.height===44&&b.x===g.buttons[0].x&&(!i||b.y===g.buttons[i-1].y+44)),label+' camera order');assert(g.sameCanvas,label+' replaced canvas');
   console.log(label,JSON.stringify({height:g.stage.height,modelBottom:g.stage.bottom,dockBottom:g.dock.bottom,navTop:g.limit,viewport:g.viewport}));return g;
  };
  await fit('Phone browser');await p.screenshot({path:'/tmp/fixed-viewer-phone.png'});
  for(const camera of ['front','left','back','reset'])await p.locator('[data-anatomy-camera="'+camera+'"]').click();
  const selected=await p.locator('[data-anatomy-target]').inputValue();await p.getByRole('button',{name:'Next muscle',exact:true}).click();assert.notEqual(await p.locator('[data-anatomy-target]').inputValue(),selected);await p.getByRole('button',{name:'Previous muscle',exact:true}).click();assert.equal(await p.locator('[data-anatomy-target]').inputValue(),selected);
  for(const mode of ['volume','recent','exercise','explore']){
   await p.locator('.anatomy-menu>summary').click();await p.locator('[data-anatomy-view="'+mode+'"]').click();await fit('Mode '+mode);
   if(mode!=='explore'){
    if(mode==='exercise'){assert(await p.locator('.anatomy-context-button').isVisible());await p.locator('.anatomy-context-button').click();}else{assert(await p.locator('.anatomy-context-button').isHidden());const scale=p.locator(mode==='recent'?'.anatomy-view-options>.anatomy-fatigue-scale':'.anatomy-view-options>.anatomy-volume-scale');assert(await scale.isVisible());if(mode==='recent')assert.deepEqual(await scale.locator('strong').allTextContents(),['Direct','Indirect','Involved','Elapsed']);await p.locator('.anatomy-menu>summary').click();}assert(await p.locator('.anatomy-menu-content').isVisible());
    if(mode==='volume'){
     await p.keyboard.press('Escape');await p.locator('[data-range-open=presets]').click();const values=await p.locator('[data-range-preset]').evaluateAll(es=>es.map(e=>e.dataset.rangePreset));assert.equal(values.length,9);await p.waitForFunction(()=>document.activeElement?.matches('[data-range-preset]'));await p.keyboard.press('Escape');await p.locator('.anatomy-range-popover').waitFor({state:'hidden'});for(const range of values){await p.locator('[data-range-open=presets]').click();await p.locator('[data-range-preset="'+range+'"]').click();}await p.locator('.anatomy-menu>summary').click();
     for(const role of ['direct','assisting','total'])await p.locator('[data-anatomy-role]').selectOption(role);
    }
    if(mode==='volume'||mode==='recent'){await p.locator('[data-anatomy-estimates]').uncheck();await p.locator('[data-anatomy-estimates]').check();}
    if(mode==='exercise')await chooseDumbbellRdl('D.B. R.D.L.');
    await p.keyboard.press('Escape');await fit('Mode options '+mode);
   }
  }
  for(const [width,height] of [[320,568],[390,844],[430,932],[960,900],[844,390],[390,600]]){await p.setViewportSize({width,height});await fit(width+'×'+height);for(const mode of ['recent','volume','explore']){await p.locator('.anatomy-menu>summary').click();await p.locator('[data-anatomy-view="'+mode+'"]').click();await fit(width+'×'+height+' '+mode);}await p.locator('.anatomy-menu>summary').click();assert(await p.evaluate(()=>{const menu=document.querySelector('.anatomy-menu-content').getBoundingClientRect(),stage=document.querySelector('.anatomy-stage').getBoundingClientRect();return menu.bottom<=stage.bottom&&menu.left>=stage.left&&menu.right<=stage.right}));await p.keyboard.press('Escape');}
  await p.setViewportSize({width:320,height:700});await p.evaluate(()=>{document.documentElement.style.setProperty('--safe-top','47px');document.documentElement.style.setProperty('--safe-bottom','34px');WorkoutAppearance.apply({...WorkoutPreferences.get(),theme:'typewriter',scheme:'light',textSize:120})});await p.evaluate(()=>document.fonts.ready);await fit('Narrow, large text, safe areas');for(const mode of ['recent','volume','explore']){await p.locator('.anatomy-menu>summary').click();await p.locator('[data-anatomy-view="'+mode+'"]').click();await fit('Narrow scale '+mode);if(mode!=='explore')await p.screenshot({path:'/tmp/viewer-scale-narrow-'+mode+'.png'});}await p.screenshot({path:'/tmp/fixed-viewer-narrow.png'});
  await p.locator('.anatomy-menu>summary').click();await p.locator('.anatomy-selection-options>summary').click();await p.locator('[data-anatomy-search]').fill('not_a_real_muscle');assert.match(await p.locator('[data-anatomy-status]').innerText(),/No anatomical structures/);await p.locator('[data-anatomy-search]').fill('');await p.keyboard.press('Escape');await fit('Search reset');
  assert.equal(await records(),baseline);assert.deepEqual(writes,[]);
  await trainingView('templates');
  assert.notEqual(await p.locator('body').evaluate(e=>getComputedStyle(e).overflow),'hidden');
  await trainingView('dashboard');
  await p.locator('[data-action=quick-start]:visible').first().click();
  await p.locator('[data-action=minimize-editor]').click();
  activeWorkout=true;
  await openViewer();await fit('Active workout');for(const mode of ['recent','volume','explore']){await p.locator('.anatomy-menu>summary').click();await p.locator('[data-anatomy-view="'+mode+'"]').click();await fit('Active scale '+mode);}await p.screenshot({path:'/tmp/fixed-viewer-active.png'});
  await p.evaluate(()=>{document.documentElement.style.setProperty('--safe-top','0px');document.documentElement.style.setProperty('--safe-bottom','0px')});await p.setViewportSize({width:844,height:390});await fit('Active landscape');await p.locator('[data-anatomy-camera="reset"]').click();await fit('Landscape reset');await p.locator('.anatomy-menu>summary').click();await p.locator('[data-anatomy-view=volume]').click();await p.locator('[data-range-open=phases]').click();assert(await p.locator('.anatomy-range-popover').isVisible());assert(await p.evaluate(()=>document.querySelector('.anatomy-range-popover').getBoundingClientRect().bottom<=innerHeight));await p.waitForFunction(()=>document.activeElement?.matches('[data-range-close]'));await p.keyboard.press('Escape');await fit('Active landscape range rail');
  await p.setViewportSize({width:390,height:700});await p.getByRole('button',{name:'Settings',exact:true}).click();await p.locator('[data-section="feature-anatomy"]').click();await p.locator('[data-setting="anatomyLighting"]').fill('1.5');await p.locator('[data-setting="anatomyLighting"]').dispatchEvent('change');await p.locator('[data-action="settings-close"]').click();await fit('Settings rerender');
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await p.context().setOffline(true);await p.reload();await p.waitForFunction(()=>window.WorkoutStore?.getState().initialized);await openViewer();await fit('Offline with active workout and sync notice');
  // Search a different built-in alias after a cold offline reload, with an active workout.
  await p.locator('.anatomy-menu>summary').click();
  await p.locator('[data-anatomy-view=exercise]').click();
  await p.locator('.anatomy-context-button').click();
  await chooseDumbbellRdl('Dumbbell RDL');
  await p.keyboard.press('Escape');
  await fit('Offline preferred label');
  assert.deepEqual(errors,[]);console.log('PASS fixed viewport, modes, DB RDL alias search and preferred viewer label, phone browser heights, safe areas, active workout, landscape, settings, offline, no unintended record writes');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
