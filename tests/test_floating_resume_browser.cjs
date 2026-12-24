const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.WORKOUT_RESUME_EVIDENCE||fs.mkdtempSync('/tmp/resume-evidence-'),dir=fs.mkdtempSync('/tmp/resume-qa-'),base='http://127.0.0.1:18875';
 const server=spawn('python3',['-B','server.py','--port','18875','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu']});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'}),p=await c.newPage(),errors=[];p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(localStorage.getItem('workout.settings'))return;localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,templates:true,coreAnalytics:true,anatomy:true,anatomyBackgroundLoad:false,scheme:'dark',theme:'graphite',motion:'reduce',dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout','template-chooser','activity-calendar','core-overview']}}));});
  const boot=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&document.querySelector('.workout-dashboard'));
  await p.goto(base);await boot();assert.equal(await p.locator('#app .active-bar').count(),0);
  const chooser=p.locator('[data-dashboard-module=start-workout] [data-action=quick-templates]');await chooser.waitFor({state:'visible'}).catch(async error=>{await p.screenshot({path:out+'/shortcut-failure.png'});console.error(await p.evaluate(()=>({templates:WorkoutPreferences.get().templates,modules:WorkoutPreferences.get().dashboard.modules,starter:document.querySelector('[data-dashboard-module=start-workout]')?.innerHTML})));throw error;});assert(await chooser.isVisible());assert.equal(await p.locator('[data-dashboard-module=template-chooser]').count(),1);await chooser.click();await p.locator('.template-chooser').waitFor();await p.locator('[data-action=close-modal]').last().click();
  await p.getByRole('button',{name:'Start Workout',exact:true}).click();await p.locator('.editor').waitFor();assert.equal(await p.getByRole('button',{name:/^Resume workout:/i}).count(),0);
  await p.locator('[data-action=add-exercises]').click();await p.locator('[data-search=picker]').fill('Bench Press');await p.locator('[data-action=pick-exercise]').first().click();await p.locator('[data-action=add-picked]').click();
  await p.locator('[data-action=minimize-editor]').click();
  // A long user-entered name remains accessible without widening the visible pill.
  await p.evaluate(async()=>{const s=structuredClone(WorkoutStore.getState().sessions.find(s=>s.status==='active'));s.name='Afternoon workout with a very long name <QA>';s.started_at=new Date(Date.now()-3661000).toISOString();await WorkoutStore.save('session',s);await WorkoutStore.sync();});
  await p.waitForFunction(()=>!WorkoutStore.getState().pending);
  const record=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));
  // Chrome headless can mispaint the existing backdrop-filter after viewport changes; omit it for captures only.
  const screenshot=async name=>{const style=await p.addStyleTag({content:'.bottom-nav{backdrop-filter:none!important}'});try{await p.screenshot({path:out+'/'+name});}finally{await style.evaluate(e=>e.remove());}};
  const pill=p.locator('#app .active-bar'),primary=p.locator('.quick-workout-actions [data-action=resume]');
  const visible=()=>p.waitForFunction(()=>document.querySelector('.active-bar')?.hidden===false);
  const bottom=async()=>{await p.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await visible();};
  const top=async()=>{await p.evaluate(()=>scrollTo(0,0));await visible();};
  const tab=async key=>{await p.locator(`[data-action=tab][data-tab=${key}]`).click();};
  const geometry=async()=>p.evaluate(()=>{const el=document.querySelector('.active-bar'),b=el.getBoundingClientRect(),nav=document.querySelector('.bottom-nav').getBoundingClientRect(),style=getComputedStyle(el);return{x:b.x,right:b.right,y:b.y,bottom:b.bottom,width:b.width,height:b.height,nav:nav.y,screen:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,background:style.backgroundColor,label:getComputedStyle(el.querySelector('strong')).color,timer:getComputedStyle(el.querySelector('.elapsed')).color};});
  await visible();assert(await primary.isVisible());assert(await chooser.isVisible());await chooser.click();await p.locator('.template-chooser').waitFor();assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),record);await p.locator('[data-action=close-modal]').last().click();await screenshot('dashboard-concurrent-resume.png');
  const activeId=await p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active').id);await primary.tap();await p.locator('.editor').waitFor();assert.equal(await p.getByRole('button',{name:/^Resume workout:/i}).count(),0);assert.equal(await p.locator('.exercise-card').count(),1);await p.locator('[data-action=minimize-editor]').click();await visible();assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active').id),activeId);
  await bottom();assert.match(await pill.getAttribute('aria-label'),/Resume workout: Afternoon/);assert.equal(await pill.locator('strong').innerText(),'Resume');assert.match(await pill.innerText(),/1:01:/);assert.equal(await pill.locator('.icon,.handle').count(),0);
  const initial=await pill.locator('[data-elapsed]').innerText();await p.waitForFunction(old=>document.querySelector('.active-bar [data-elapsed]')?.textContent!==old,initial);
  const last=await p.locator('[data-dashboard-module]').last().boundingBox();assert(last.y+last.height<=(await geometry()).y);await screenshot('dashboard-scrolled-dark.png');
  await pill.focus();await top();assert(await pill.evaluate(e=>document.activeElement===e),'Scrolling keeps keyboard focus on floating Resume');
  // A primary action partly obscured by the sticky header must not suppress the shortcut.
  await p.evaluate(()=>{const b=document.querySelector('.quick-workout-actions [data-action=resume]').getBoundingClientRect(),h=document.querySelector('.page-top').getBoundingClientRect();scrollTo(0,scrollY+b.top-h.bottom+b.height/2);});await visible();await top();
  const themes=['graphite','midnight','performance','typewriter','axo'],contrast=(a,b)=>{const luminance=c=>{const channels=c.match(/[\d.]+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return channels.reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);};const l1=luminance(a),l2=luminance(b);return(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);};
  await tab('exercises');await visible();
  for(const theme of themes)for(const scheme of ['light','dark'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(({theme,scheme})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme,scheme,textSize:120}),{theme,scheme});
   const g=await geometry();assert(!g.overflow,JSON.stringify(g));assert(g.height>=48&&g.width<190,JSON.stringify(g));assert(g.x>=12&&g.right<=g.screen-12);assert(g.bottom<=g.nav-10);assert(contrast(g.label,g.background)>=4.5);assert(contrast(g.timer,g.background)>=4.5,JSON.stringify(g));
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme:'graphite',scheme:'light',textSize:100}));await screenshot('pill-light.png');
  await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme:'graphite',scheme:'dark',textSize:100}));assert((await geometry()).width<165);await screenshot('pill-dark.png');
  for(const key of ['history','groups','exercises']){await tab(key);await visible();const g=await geometry();assert(g.width<165&&g.height>=48&&g.bottom<=g.nav-10);assert.equal(await pill.locator('strong').innerText(),'Resume');assert.equal(await p.locator('.history-resume-dock').count(),0);if(key==='history')await screenshot('history-shared-pill.png');}
  await tab('start');await top();await bottom();await pill.tap();await p.locator('.editor').waitFor();assert.equal(await p.getByRole('button',{name:/^Resume workout:/i}).count(),0);assert.equal(await p.locator('.exercise-card').count(),1);await p.locator('[data-action=minimize-editor]').click();await top();
  await tab('exercises');await visible();
  await p.locator('.header-actions [data-action=settings]').click();const buttonBox=await pill.boundingBox();assert(await p.evaluate(({x,y})=>!document.elementFromPoint(x,y)?.closest('.active-bar'),{x:buttonBox.x+buttonBox.width/2,y:buttonBox.y+buttonBox.height/2}));await p.locator('[data-action=settings-close]').last().click();
  await pill.focus();await p.keyboard.press('Enter');await p.locator('.editor').waitFor();await p.locator('[data-action=minimize-editor]').click();await visible();
  await tab('start');await top();
  // Removing or restoring the starter does not affect the floating action.
  const savedPrefs=await p.evaluate(()=>localStorage.getItem('workout.settings'));
  await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-module][data-module=start-workout][data-operation=remove]').click();await p.locator('[data-action=dashboard-edit]').click();await p.evaluate(()=>scrollTo(0,0));await visible();assert.equal(await primary.count(),0);
  await p.reload();await boot();await visible();await p.evaluate(saved=>localStorage.setItem('workout.settings',saved),savedPrefs);await p.reload();await boot();await top();
  await p.evaluate(()=>WorkoutPlanningUI.setView('anatomy'));await p.waitForFunction(()=>document.querySelector('#anatomy-workspace-root')?.dataset.state==='ready');await visible();
  for(const width of [320,390,960]){await p.setViewportSize({width,height:844});await p.evaluate(()=>{document.documentElement.style.setProperty('--safe-bottom','34px');WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:120});});const g=await geometry();const dock=await p.locator('.anatomy-view-options').boundingBox();assert(dock.y+dock.height<=g.y);assert(!g.overflow);}
  await p.setViewportSize({width:390,height:844});await screenshot('viewer-safe-area.png');
  await p.evaluate(()=>{document.documentElement.style.setProperty('--safe-bottom','0px');WorkoutPlanningUI.setView('dashboard');});await top();
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await c.setOffline(true);await p.reload();await boot();await top();await bottom();await pill.tap();await p.locator('.editor').waitFor();assert.equal(await p.locator('.exercise-card').count(),1);await p.locator('[data-action=minimize-editor]').click();assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),record);
  await top();await bottom();await screenshot('offline.png');await c.setOffline(false);
  await pill.tap();await p.locator('[data-action=cancel-workout-prompt]').click();await p.locator('[data-action=confirm-action]').click();await p.waitForFunction(()=>!WorkoutStore.getState().sessions.some(s=>s.status==='active'));await p.locator('.workout-dashboard').waitFor();assert.equal(await pill.count(),0);
  await p.getByRole('button',{name:'Start Workout',exact:true}).click();await p.locator('.editor').waitFor();await p.locator('[data-action=finish-prompt]').click();await p.locator('#finish-form button[type=submit]').click();await p.waitForFunction(()=>!WorkoutStore.getState().sessions.some(s=>s.status==='active'));assert.equal(await pill.count(),0);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,evidence:out,checks:'persistent floating Resume alongside the large starter; both actions open the same session; scrolling/sticky header and absent starter; retained keyboard focus; compact accented pill; 40 theme/scheme/width cases at 120% with text contrast; tabs; touch/keyboard; sheets; safe areas/viewer; offline retained session; finish/cancel; no page errors'}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
