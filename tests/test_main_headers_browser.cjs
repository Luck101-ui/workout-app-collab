/* Shared main-header behavior, scroll handoff and keyboard routing; disposable data only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/main-headers-qa-'),out=process.env.QA_OUT||dir;
 fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18865','--db',dir+'/qa.db']);let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',code=>no(Error('server '+code)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'no-preference'}),p=await context.newPage(),errors=[],writes=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  // Optional geometry simulation of iPhone Home Screen clearance, not an iOS renderer.
  const homeScreen=process.env.WORKOUT_TEST_HOME_SCREEN==='1';
  if(homeScreen)await context.route('**/releases/*/style.css',async route=>{
   const response=await route.fetch();let css=await response.text();
   assert(css.includes('@supports (-webkit-touch-callout:none)'));
   css=css.replace('@supports (-webkit-touch-callout:none)','@supports (display:grid)').replace('(display-mode:standalone)','(min-width:0px)');
   await route.fulfill({response,body:css+'\n:root{--safe-top:47px}'});
  });
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,templates:true,workspaceStart:'dashboard',theme:'graphite',scheme:'dark',motion:'system',dashboard:{version:1,modules:['start-workout','recent-history','weekly-review'],starterPresetsVersion:1}}));});
  await p.goto('http://127.0.0.1:18865');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  await p.evaluate(async()=>{const exercise=WorkoutStore.getState().exercises.find(e=>e.measurement==='weight_reps');for(let i=0;i<20;i++){const at=new Date(Date.now()-86400000*(i+1));await WorkoutStore.save('session',{id:'header-session-'+i,name:'Afternoon Workout '+(i+1),notes:'',status:'completed',template_id:null,started_at:at.toISOString(),ended_at:new Date(+at+3600000).toISOString(),exercises:[{id:'header-exercise-'+i,exercise_id:exercise.id,name:exercise.name,body_part:exercise.body_part,category:exercise.category,measurement:exercise.measurement,notes:'',rest_seconds:90,superset_id:null,sets:[{id:'header-set-'+i,type:'normal',weight:50,reps:8,completed:true,completed_at:at.toISOString()}]}],version:0});}for(let i=0;i<10;i++)await WorkoutGroupsStore.command('group-save',{title:'Training group '+(i+1),description:'Header test',theme:'mountains'},[]);await WorkoutStore.sync();});
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify({social:WorkoutGroupsStore.get(),sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates})),baseline=await records();
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  const frames=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))),settle=async()=>{await p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));await frames()},scroll=async y=>{await p.evaluate(y=>scrollTo(0,y),y);await frames()},tab=async id=>{await p.locator('.bottom-nav [data-tab="'+id+'"]').click();await settle()};
  const metrics=()=>p.evaluate(()=>{const h=document.querySelector('.page-top'),large=document.querySelector('.page-title-area h1'),small=h.querySelector('.page-title'),left=h.querySelector('.header-leading'),right=h.querySelector('.header-actions'),a=left.getBoundingClientRect(),t=small.getBoundingClientRect(),b=right.getBoundingClientRect(),l=large.getBoundingClientRect(),bar=h.getBoundingClientRect();return {smallOpacity:+getComputedStyle(small).opacity,largeOpacity:+getComputedStyle(large).opacity,center:t.x+t.width/2,viewport:innerWidth,overlap:a.right>t.left+1||t.right>b.left+1,overflow:document.documentElement.scrollWidth>innerWidth,top:bar.top,bottom:bar.bottom,titleTop:l.top,titleHeight:l.height,documentHeight:document.documentElement.scrollHeight,targets:[...h.querySelectorAll('button')].filter(e=>e.getClientRects().length).map(e=>{const x=e.getBoundingClientRect();return {width:x.width,height:x.height}})}});
  for(const [id,title,left] of [['start','Training','Edit'],['history','History','New'],['exercises','Exercises','New'],['groups','Groups','New']]){
   await tab(id);await scroll(0);assert.equal(await p.locator('.page-title-area h1').innerText(),title);assert.equal(await p.locator('.header-leading').innerText(),left);
   assert.deepEqual(await p.locator('.page-top .header-actions button').evaluateAll(es=>es.map(e=>e.dataset.action)),['profile-open','settings']);assert.equal(await p.locator('.page-top [data-action=screen-help],.page-top [data-action=training-menu]').count(),0);
   const start=await metrics();if(homeScreen){assert.equal(start.top,47);assert.equal(start.bottom-start.top,76)}assert.equal(start.smallOpacity,0);assert.equal(start.largeOpacity,1);assert(!start.overlap&&!start.overflow);assert(start.targets.every(x=>x.width>=44&&x.height>=44));
   await p.screenshot({path:path.join(out,id+'-expanded.png')});
   await scroll(start.titleTop-start.bottom+start.titleHeight*.6);const middle=await metrics();assert.equal(middle.smallOpacity,1);assert.equal(middle.largeOpacity,0);assert.equal(middle.documentHeight,start.documentHeight);
   // Sweep both directions, including either side of the snap, without a duplicate/faded title.
   const snap=start.titleTop-start.bottom+start.titleHeight*.5;
   for(const y of [0,snap*.2,snap*.5,snap-2,snap+2,snap+8,snap-2,snap+2,0]){await scroll(y);const m=await metrics();assert.equal(m.smallOpacity,m.titleTop+m.titleHeight*.5<=m.bottom?1:0,JSON.stringify({id,y,m}));assert.equal(m.largeOpacity,1-m.smallOpacity);assert.equal(m.documentHeight,start.documentHeight)}
   if(id==='exercises'){await scroll(snap-2);await p.screenshot({path:path.join(out,'exercises-before-snap.png')});await scroll(snap+2);await p.screenshot({path:path.join(out,'exercises-after-snap.png')});}
   await scroll(300);let end=await metrics();assert.equal(end.smallOpacity,1);assert.equal(end.largeOpacity,0);assert(Math.abs(end.center-end.viewport/2)<1);assert.equal(end.documentHeight,start.documentHeight);
   await p.screenshot({path:path.join(out,id+'-collapsed.png')});
   await p.locator('.page-top [data-action=profile-open]').click();await p.locator('[data-action=profile-back]').click();await settle();assert.equal((await metrics()).smallOpacity,1);
   await p.locator('.page-top [data-action=settings]').click();assert(await p.getByRole('dialog',{name:'Settings',exact:true}).isVisible());await p.locator('[data-action=settings-close]').click();assert.equal(await p.evaluate(()=>document.activeElement.dataset.action),'settings');
   await p.locator('.page-top [data-action=settings]').click();await p.locator('[data-action=settings-screen-help]').click();assert.equal(await p.getByRole('dialog',{name:'Settings',exact:true}).count(),0);await p.locator('[data-help-overview]').click();assert(await p.locator('#element-help-dialog').isVisible());await p.locator('[data-help-close]').first().click();await p.locator('[data-help-done]').click();assert.equal(await p.evaluate(()=>document.activeElement.dataset.action),'settings');
  }
  // Training has one accessible view switch, with focus transferred through either scroll direction.
  await tab('start');const trigger=()=>p.locator('[data-training-trigger][tabindex="0"]');await scroll(0);await trigger().focus();await scroll(300);assert.equal(await trigger().getAttribute('data-training-trigger'),'compact');assert(await trigger().evaluate(e=>e===document.activeElement));
  await trigger().click();await p.keyboard.press('Escape');await p.locator('#modal-root .sheet').waitFor({state:'detached'});assert(await trigger().evaluate(e=>e===document.activeElement));await scroll(0);assert.equal(await trigger().getAttribute('data-training-trigger'),'large');assert(await trigger().evaluate(e=>e===document.activeElement));
  for(const theme of ['graphite','typewriter'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(theme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme,scheme:'light',textSize:120}),theme);await p.evaluate(()=>document.fonts.ready);
   await scroll(300);const m=await metrics();assert(!m.overlap&&!m.overflow);assert(Math.abs(m.center-width/2)<1);assert(m.targets.every(x=>x.width>=44&&x.height>=44));assert.equal(await p.getByRole('button',{name:'Training — switch Training view',exact:true}).count(),1);
   if(width===320)await p.screenshot({path:path.join(out,'training-'+theme+'-320.png')});
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{WorkoutAppearance.apply(WorkoutPreferences.get());document.documentElement.style.setProperty('--safe-top','47px')});await scroll(300);assert.equal((await metrics()).top,47);
  await p.emulateMedia({reducedMotion:'reduce'});await scroll(0);const reduced=await metrics();await scroll(reduced.titleTop-reduced.bottom+reduced.titleHeight*.3);assert.equal((await metrics()).smallOpacity,0);await scroll(300);assert.equal((await metrics()).smallOpacity,1);
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await tab('start');await scroll(300);assert.equal((await metrics()).smallOpacity,1);await trigger().click();await p.locator('[data-action=training-view][data-view=templates]').click();assert.equal(await p.locator('.header-leading').innerText(),'New');await p.locator('.header-leading [data-action=template-add]').click();assert(await p.getByRole('dialog').isVisible());await p.keyboard.press('Escape');
  assert.equal(await records(),baseline);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,evidence:out,checks:'four main pages; profile/settings order; page actions; binary title handoff in both directions; centred geometry; no scroll jumps; view-switch accessibility and focus; Settings Help; 320–960px/120%/themes; safe areas/reduced motion; offline and preserved records'}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
