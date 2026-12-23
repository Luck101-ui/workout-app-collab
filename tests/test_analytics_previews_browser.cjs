/* Real analytics components, complete gallery frames and read-only sample data. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const pw=require('playwright');
(async()=>{
 const engine=process.env.QA_ENGINE||'chromium',dir=fs.mkdtempSync('/tmp/analytics-previews-'),out=process.env.QA_OUT||dir,port=engine==='webkit'?18872:18871;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port',String(port),'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(`http://127.0.0.1:${port}/api/health`)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true}:{headless:true,executablePath:process.env.QA_WEBKIT_PATH});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});p=await c.newPage();p.setDefaultTimeout(10000);const errors=[],writes=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  await p.addInitScript(()=>{localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreAnalytics:true,templates:true,anatomy:false,anatomyBackgroundLoad:false,theme:'default',scheme:'dark',motion:'reduced',dashboard:{version:1,modules:['start-workout'],starterPresetsVersion:1,focusPresetsVersion:1}}));localStorage.setItem('workout.basicAnalytics',JSON.stringify({days:90,weeklyMax:20,layers:{main:{effort:true}},pins:['arms']}));});
  await p.goto(`http://127.0.0.1:${port}`);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById('app-launch'));
  await p.addStyleTag({content:':root{--safe-top:47px;--safe-bottom:34px}'});
  const snapshot=()=>p.evaluate(()=>JSON.stringify({prefs:WorkoutPreferences.get(),basic:localStorage.getItem('workout.basicAnalytics'),days:WorkoutBasicAnalyticsUI.period(),max:WorkoutBasicAnalyticsUI.weeklyMax(),sessions:WorkoutStore.getState().sessions,pending:WorkoutStore.getState().pending}));const before=await snapshot();
  await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();
  const ids=['effort-profile','muscle-volume-bars','muscle-distribution','activity-calendar','monthly-workouts','weekly-workouts','core-overview'],rect=r=>({x:r.x,y:r.y,width:r.width,height:r.height});
  const cases=[];
  for(const [width,height,textSize,scheme] of [[390,844,100,'dark'],[430,932,100,'dark'],[390,844,100,'light'],[320,700,120,'dark'],[844,390,120,'dark']]){
   await p.setViewportSize({width,height});await p.evaluate(({textSize,scheme})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize,scheme}),{textSize,scheme});let currentGroup,reference;
   for(const id of ids){
    const group=await p.evaluate(id=>WorkoutDashboard.libraryGroup(id),id);
    if(group!==currentGroup){if(currentGroup)await p.locator('[data-widget-library-back]').click();await p.locator(`[data-widget-group="${group}"]`).click();currentGroup=group;reference=null;}
    await p.locator(`[data-widget-gallery-dot="${id}"]`).click();await p.waitForFunction(id=>{const s=document.querySelector(`[data-gallery-widget="${id}"]`),t=s.parentElement;return s.getAttribute('aria-hidden')==='false'&&Math.abs(s.getBoundingClientRect().left-t.getBoundingClientRect().left)<1;},id);
    const sample=p.locator(`.widget-gallery-slide[aria-hidden=false] [data-widget-preview="${id}"]`);
    assert(await sample.locator('[inert]').count(),'sample controls inert');
    const g=await sample.evaluate(e=>{const stage=e.closest('.widget-preview-stage'),slide=e.closest('.widget-gallery-slide'),content=e.closest('.sheet-content'),box=stage.getBoundingClientRect(),caption=slide.querySelector('.widget-gallery-caption'),module=e.querySelector('.dashboard-module'),m=module.getBoundingClientRect(),bounds=content.getBoundingClientRect(),grid=document.querySelector('#app .workout-dashboard .dashboard-modules'),style=getComputedStyle(grid),size=stage.dataset.previewSize;return {top:box.top,bottom:box.bottom,height:box.height,width:box.width,visibleTop:bounds.top,visibleBottom:bounds.bottom,title:caption.querySelector('h3').getBoundingClientRect().top,description:caption.querySelector('p').getBoundingClientRect().top,center:(box.top+box.bottom)/2,moduleHeight:m.height,moduleWidth:m.width,overflow:module.scrollWidth-module.clientWidth,nativeHeight:parseFloat(style.getPropertyValue('--dashboard-'+size+'-height')),nativeWidth:grid.firstElementChild.getBoundingClientRect().width,inner:module.scrollHeight-module.clientHeight};});
    assert(Math.abs(g.height-g.nativeHeight)<1&&Math.abs(g.width-g.nativeWidth)<1,'native dimensions '+JSON.stringify({id,g}));assert(g.overflow<=1,'no horizontal overflow '+id);
    assert(Math.abs(g.moduleHeight-(g.height-2))<1,'native component fills frame '+id+' '+JSON.stringify(g));
    if(textSize===100){assert(g.top>=g.visibleTop&&g.bottom<=g.visibleBottom-1,'complete card visible above footer '+JSON.stringify({id,g}));assert(g.inner<=2,'component content fits '+JSON.stringify({id,g}));}
    if(reference){for(const k of ['title','description','center'])assert(Math.abs(reference[k]-g[k])<1,'fixed '+k);}else reference=g;
    if(id==='muscle-volume-bars'){assert.equal(await sample.locator('.basic-bar-row').count(),6);assert(await sample.locator('.basic-bar-track').first().evaluate(e=>e.getBoundingClientRect().width>200));assert.equal(await sample.locator('svg.basic-radar').count(),0);}
    if(id==='muscle-distribution'){assert.equal(await sample.locator('.basic-radar text').count(),6);assert(await sample.locator('.basic-radar').evaluate(e=>e.getBoundingClientRect().height>200));assert.equal(await sample.locator('.basic-shape.effort').count(),0,'sample ignores saved effort overlay');}
    if(id==='weekly-workouts'){assert.equal(await sample.locator('.weekly-bar').count(),12);assert(await sample.locator('.weekly-segment').count()>30);assert(await sample.locator('.analytics-chart').evaluate(e=>e.getBoundingClientRect().width>250));}
    if(id==='effort-profile'){assert.equal(await sample.locator('.needs-effort').count(),2);assert.equal(await sample.locator('.needs-effort>div').count(),3);}
    if(width===390&&scheme==='dark')await p.screenshot({path:`${out}/${id}.png`});
    cases.push({width,height,textSize,scheme,id,...g});
   }
   if(textSize>100){assert(await p.locator('.sheet-content').evaluate(e=>{e.scrollTop=e.scrollHeight;return e.scrollTop>0;}),'short screens can scroll');}
   await p.locator('[data-widget-library-back]').click();
  }
  await p.locator('#modal-root [data-action=close-modal]').first().click();
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:100,scheme:'dark'}));
  await p.evaluate(()=>WorkoutDashboardBrowser.openAnalytics('basic'));let analyticsGroup;
  for(const id of ids.filter(id=>id!=='effort-profile')){
   const group=await p.evaluate(id=>WorkoutDashboard.libraryGroup(id),id);
   if(group!==analyticsGroup){if(analyticsGroup)await p.locator('[data-widget-library-back]').click();await p.locator(`[data-widget-group="${group}"]`).click();analyticsGroup=group;}
   await p.locator(`[data-widget-gallery-dot="${id}"]`).click();
   await p.waitForFunction(id=>document.querySelector('.widget-gallery-slide[aria-hidden=false]')?.dataset.galleryWidget===id,id);
   const sample=p.locator(`.widget-gallery-slide[aria-hidden=false] [data-widget-preview="${id}"]`);
   assert(await sample.locator('.analytics-widgets[inert]').count(),'Analytics destination uses its native wrapper');
   assert(await sample.evaluate(e=>Math.abs(e.closest('.widget-preview-stage').getBoundingClientRect().width-(innerWidth-32))<1),'no gallery self-measurement when the destination grid is absent');
   assert(await sample.locator('.dashboard-module').evaluate(e=>e.scrollHeight<=e.clientHeight+2),'Analytics component content fits '+id);
   if(['muscle-volume-bars','muscle-distribution'].includes(id))await p.screenshot({path:`${out}/analytics-${id}.png`});
  }
  assert.equal(await snapshot(),before,'browsing leaves preferences and records unchanged');assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  const result={passed:true,engine,cases,realComponents:7,inertControls:true,nativeSizes:true,portraitFramesComplete:true,sharedTitleAndCenter:true,shortScreensScrollable:true,apiWrites:0,errors};fs.writeFileSync(out+'/verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify({...result,cases:cases.length}));
 }catch(e){if(p){await p.screenshot({path:out+'/failure.png'});fs.writeFileSync(out+'/failure.txt',await p.locator('body').innerText());}throw e;}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
