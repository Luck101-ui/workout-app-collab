/* Native sample content, safe-area gallery fit, and edit-only motion. Disposable data. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn,execFileSync}=require('node:child_process');
const pw=require('playwright');
(async()=>{
 const engine=process.env.QA_ENGINE||'chromium',baseline=process.env.QA_BASELINE==='1',dir=fs.mkdtempSync('/tmp/widget-gallery-wiggle-'),out=process.env.QA_OUT||dir,port=baseline?18875:engine==='webkit'?18874:18873;fs.mkdirSync(out,{recursive:true});
 const base=`http://127.0.0.1:${port}`,server=spawn('python3',['-B','server.py','--port',String(port),'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true}:{headless:true,...(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{})});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});p=await c.newPage();p.setDefaultTimeout(12000);const errors=[],writes=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  if(baseline)for(const file of ['dashboard-browser.js','library-browser.css','needs-widgets.js','widget-editor.js','motion.css','app.js'])await p.route('**/releases/*/'+file,r=>r.fulfill({contentType:file.endsWith('.js')?'application/javascript':'text/css',body:execFileSync('git',['show','99f6938:static/'+file],{cwd:require('node:path').resolve(__dirname,'..'),encoding:'utf8'}).replaceAll('20261220-ui-components-3',fs.readFileSync('manual/VERSION','utf8').trim())}));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreAnalytics:true,templates:true,anatomy:false,anatomyBackgroundLoad:false,theme:'default',scheme:'dark',motion:'system',dashboard:{version:1,modules:['conditioning','activity-calendar','template-chooser'],starterPresetsVersion:1,focusPresetsVersion:1},analyticsWidgets:{basic:['weekly-workouts','core-overview'],advanced:[]}}));});
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  await p.addStyleTag({content:':root{--safe-top:47px;--safe-bottom:34px}'});
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','bodyweights','journal','pending'].map(k=>WorkoutStore.getState()[k]))),initialRecords=await records();
  const close=()=>p.locator('#modal-root [data-action=close-modal]').first().click(),active=()=>p.locator('.widget-gallery-slide[aria-hidden=false]'),back=()=>p.locator('[data-widget-library-back]').click();
  const choose=async id=>{await p.locator(`[data-widget-gallery-dot="${id}"]`).click();await p.waitForFunction(id=>document.querySelector('.widget-gallery-slide[aria-hidden=false]')?.dataset.galleryWidget===id,id);};
  const galleryMetrics=()=>active().evaluate(s=>{const e=s.querySelector('.widget-preview-stage'),r=e.getBoundingClientRect(),c=e.closest('.sheet-content'),b=c.getBoundingClientRect(),inner=e.querySelector('.dashboard-module');return {top:r.top-b.top,bottom:b.bottom-r.bottom,scale:Number(e.style.getPropertyValue('--widget-preview-scale')),height:r.height,innerScroll:inner?.scrollHeight,innerClient:inner?.clientHeight,contentScroll:c.scrollHeight,contentClient:c.clientHeight,footerTop:document.querySelector('.sheet-footer').getBoundingClientRect().top,cardBottom:r.bottom};});
  await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();
  const layouts=[];
  for(const [width,height,textSize] of (baseline?[[390,844,100]]:[[390,844,100],[320,700,120],[430,932,120],[844,390,120]]))for(const scheme of baseline?['dark']:['dark','light']){
   await p.setViewportSize({width,height});await p.evaluate(({textSize,scheme})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize,scheme}),{textSize,scheme});
   for(const [group,ids] of [['activity',['conditioning','activity-calendar']],['templates',['template-chooser']]]){
    await p.locator(`[data-widget-group=${group}]`).click();
    const stable=await p.locator('[data-widget-gallery-track]').evaluate(e=>({height:e.offsetHeight,caption:e.style.getPropertyValue('--widget-gallery-caption-height')}));
    for(const id of ids){
     await choose(id);const metrics=await galleryMetrics();layouts.push({id,width,viewportHeight:height,textSize,scheme,...metrics});
     if(!baseline){
      assert.equal(await active().locator('.widget-rendered-preview').count(),1,id+' uses native renderer');
      assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'no horizontal overflow');
      assert(await p.locator('.sheet-footer').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+1),'actions stay on screen');
      if(width===390&&textSize===100){assert(metrics.top>=-1&&metrics.bottom>=-1,'whole default phone card '+id+' '+JSON.stringify(metrics));assert(metrics.innerScroll<=metrics.innerClient+2,'sample content fits '+id+' '+JSON.stringify(metrics));}
      else{await p.locator('.sheet-content').evaluate(e=>e.scrollTop=e.scrollHeight);const end=await galleryMetrics();assert(end.bottom>=-1,'card bottom reachable '+id);await p.locator('.sheet-content').evaluate(e=>e.scrollTop=0);}
      assert.deepEqual(await p.locator('[data-widget-gallery-track]').evaluate(e=>({height:e.offsetHeight,caption:e.style.getPropertyValue('--widget-gallery-caption-height')})),stable,'paging retains geometry');
      if(id==='conditioning'){assert.equal(await active().locator('.needs-week-bars>div').count(),4);assert.equal(await active().locator('.needs-list>li').count(),2);}
      if(id==='template-chooser'){assert.equal(await active().locator('.dashboard-template-option').count(),4);assert.equal(await active().locator('.dashboard-template-empty').count(),1);}
      assert.equal(await active().locator('[inert]').count(),1,'sample controls inert');
     }
     if(width===390)await p.screenshot({path:out+'/'+id+'-'+scheme+'.png'});
    }
    await back();
   }
  }
  await close();
  if(!baseline){
   await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:100}));await p.evaluate(()=>window.scrollTo(0,0));
   const cards=()=>p.locator('#app .widget-editable'),motion=()=>cards().evaluateAll(es=>es.map(e=>({id:e.dataset.reorderKey,name:getComputedStyle(e).animationName,visible:e.classList.contains('widget-wiggle-visible'),angle:getComputedStyle(e).rotate})));
   assert((await motion()).every(x=>x.name==='none'),'system Reduce Motion stops wiggle');
   await p.emulateMedia({reducedMotion:'no-preference'});await p.waitForFunction(()=>[...document.querySelectorAll('#app .widget-editable')].some(e=>getComputedStyle(e).animationName==='widget-edit-wiggle'));
   assert((await motion()).some(x=>!x.visible&&x.name==='none'),'offscreen widgets do not animate');
   const first=cards().first();const angles=[];for(let i=0;i<5;i++){angles.push(await first.evaluate(e=>getComputedStyle(e).rotate));await p.waitForTimeout(75);}assert(new Set(angles).size>1,'rotation moves');
   const layoutBefore=await first.evaluate(e=>({top:e.offsetTop,height:e.offsetHeight,width:e.offsetWidth}));await p.waitForTimeout(150);assert.deepEqual(await first.evaluate(e=>({top:e.offsetTop,height:e.offsetHeight,width:e.offsetWidth})),layoutBefore,'wiggle does not change layout');
   await p.screenshot({path:out+'/edit-mode.png'});
   await first.locator('[data-reorder-handle]').focus();await p.keyboard.press('Space');assert((await motion()).every(x=>x.name==='none'),'ordering stops wiggle');await p.keyboard.press('Escape');await p.keyboard.press('Tab');
   const grip=first.locator('.widget-resize-handle');await grip.evaluate(e=>e.scrollIntoView({block:'center'}));const g=await grip.boundingBox();await p.mouse.move(g.x+22,g.y+22);await p.mouse.down();await p.mouse.move(g.x+22,g.y-70,{steps:8});await p.locator('.widget-editable.is-resizing').waitFor();assert((await motion()).every(x=>x.name==='none'),'resizing stops wiggle');await p.mouse.up();await p.waitForTimeout(500);assert(await cards().count()>0,'editing survives resize render');
   await p.locator('[data-action=dashboard-add-widget]').click();assert((await motion()).every(x=>x.name==='none'),'modal stops background wiggle');await close();
   await p.evaluate(()=>WorkoutMotion.configure('reduce'));assert((await motion()).every(x=>x.name==='none'),'in-app Reduce Motion');await p.evaluate(()=>WorkoutMotion.configure('system'));
   await p.locator('[data-action=dashboard-edit]').click();assert.equal(await cards().count(),0,'Done removes editing motion');
   await p.locator('[data-action=dashboard-edit]').click();await first.locator('[data-reorder-handle]').focus();const original=await p.evaluate(()=>WorkoutPreferences.get().dashboard.modules);
   await p.keyboard.press('Space');await p.keyboard.press('End');await p.keyboard.press('Enter');await p.waitForFunction(id=>WorkoutPreferences.get().dashboard.modules.at(-1)===id,original[0]);
   await p.locator('[data-action=dashboard-edit]').click();
   await p.locator('.training-toolbar [data-action=profile-open]').click();await p.locator('[data-action=profile-edit]').click();await p.waitForFunction(()=>document.querySelector('.profile-widget.widget-editable.widget-wiggle-visible'));assert((await motion()).some(x=>x.name==='widget-edit-wiggle'),'Profile shared editor');await p.locator('[data-action=profile-edit]').click();await p.locator('[data-action=profile-back]').click();
   await p.evaluate(()=>WorkoutPlanningUI.setView('core-analytics')); await p.locator('[data-action=analytics-edit]').click();await p.waitForFunction(()=>document.querySelector('.analytics-widget-unit.widget-editable.widget-wiggle-visible'));assert((await motion()).some(x=>x.name==='widget-edit-wiggle'),'Analytics shared editor');await p.locator('[data-action=analytics-edit]').click();
   await c.setOffline(true);await p.evaluate(()=>WorkoutPlanningUI.setView('dashboard'));await p.locator('[data-action=dashboard-edit]').click();assert(await cards().count()>0,'editing works offline');await p.locator('[data-action=dashboard-edit]').click();
  }
  assert.equal(await records(),initialRecords);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);const result={passed:true,engine,baseline,layouts,apiWrites:0,errors};fs.writeFileSync(out+'/verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify({passed:true,engine,baseline,layouts:layouts.length,apiWrites:0}));
 }catch(e){console.error(e);if(p){await p.screenshot({path:out+'/failure.png'}).catch(()=>{});fs.writeFileSync(out+'/failure.txt',await p.locator('body').innerText().catch(()=>''));}throw e;}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
