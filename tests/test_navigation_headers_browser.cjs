const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/workout-headers-qa-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18647','--db',dir+'/qa.db']);let browser,stderr='';server.stderr.on('data',d=>stderr+=d);
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
  await p.goto('http://127.0.0.1:18647');await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  const baseline=await p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates}));let writes=0;p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes++;});
  const tab=async key=>{await p.locator(`.bottom-nav [data-tab="${key}"]`).click();await p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));};
  const close=async()=>{await p.locator('#modal-root [data-action="close-modal"]').first().click();await p.waitForSelector('#modal-root .sheet',{state:'detached'});};
  const check=async title=>{
   assert.equal(await p.locator('.page-top').count(),1);if(await p.locator('.page-top .header-leading>.text-button').count())assert(['New','Edit'].includes(await p.locator('.page-top .header-leading>.text-button').innerText()));assert.equal(await p.locator('.page-title').innerText(),title);
   assert.equal(await p.locator('.page-title-area h1').innerText(),title);
   assert.deepEqual(await p.locator('.page-top .header-actions button').evaluateAll(es=>es.map(e=>e.dataset.action)),['profile-open','settings']);
   const g=await p.evaluate(()=>{const h=document.querySelector('.page-top'),a=h.children[0].getBoundingClientRect(),t=h.children[1].getBoundingClientRect(),r=h.children[2].getBoundingClientRect();return {center:t.x+t.width/2,viewport:innerWidth,noOverlap:a.right<=t.left+1&&t.right<=r.left+1,overflow:document.documentElement.scrollWidth>innerWidth,targets:[...h.querySelectorAll('button')].filter(e=>e.getClientRects().length).map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height}))};});
   assert(Math.abs(g.center-g.viewport/2)<1,JSON.stringify(g));assert(g.noOverlap,JSON.stringify(g));assert(!g.overflow);assert(g.targets.every(b=>b.w>=44&&b.h>=44));
  };
  const checkProfile=async()=>{
   assert.equal(await p.locator('.page-top,.page-title-area').count(),0);assert.equal(await p.locator('h1').innerText(),'Your profile');
   assert.equal(await p.locator('.profile-back-row button').count(),3);const back=await p.locator('.profile-back-row [data-action=profile-back]').boundingBox();assert(back.width>=44&&back.height>=44);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  };
  const checkGroup=async()=>{
   await p.locator('.group-masthead').waitFor();
   assert.equal(await p.locator('.page-top,.page-title,[data-action="groups-new"]').count(),0);
   assert.deepEqual(await p.locator('.group-navigation button').evaluateAll(es=>es.map(e=>e.dataset.action)),['groups-back','profile-open','settings','groups-edit']);
   const box=await p.locator('.group-masthead').boundingBox(),banner=await p.locator('.group-masthead>.group-banner').boundingBox(),nav=await p.locator('.group-navigation').boundingBox();
   assert.equal(box.height,60);assert.equal(banner.height,60);assert(Math.abs(box.x+box.width/2-(await p.evaluate(()=>innerWidth))/2)<1);assert(nav.y>=box.y&&nav.y+nav.height<=box.y+box.height);
   assert(await p.locator('.group-navigation').evaluate(e=>[...e.querySelectorAll('button')].every(b=>{const r=b.getBoundingClientRect();return r.width>=44&&r.height>=44;})));
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  };
  for(const width of [320,390,430,960]){await p.setViewportSize({width,height:844});for(const [key,title] of [['start','Training'],['history','History'],['exercises','Exercises'],['groups','Groups']]){await tab(key);await check(title);}await p.locator('.page-top [data-action="profile-open"]').click();await checkProfile();}
  await p.setViewportSize({width:390,height:844});await tab('groups');assert.equal(await p.locator('.groups-heading [data-action="groups-settings"]').count(),0);
  await p.locator('.page-top .header-leading>.text-button').click();await p.locator('#groups-group-form').waitFor();await close();
  await p.evaluate(()=>WorkoutGroupsStore.command('demo',{},[]));await p.locator('[data-action=groups-open]').filter({hasText:'2026 Hike Everest'}).click();await checkGroup();
  await p.locator('[data-action=groups-page][data-page=activity]').click();await p.locator('[data-action="groups-feed-options"]').click();await p.locator('[data-action="groups-compose"]').click();await p.locator('#groups-post-form').waitFor();await close();
  await p.screenshot({path:'/tmp/workout-compact-group-banner.png'});
  for(const width of [320,390,430,960]){await p.setViewportSize({width,height:844});await checkGroup();}
  for(const theme of ['workout','graphite','midnight','classic','performance','soft','typewriter','pulse'])for(const scheme of ['dark','light']){
   await p.evaluate(({theme,scheme})=>{const prefs=JSON.parse(localStorage.getItem('workout.settings')||'{}');localStorage.setItem('workout.settings',JSON.stringify({...prefs,theme,scheme,textSize:120}));},{theme,scheme});
   await tab('exercises');await p.setViewportSize({width:320,height:844});await check('Exercises');await tab('start');await check('Training');assert(await p.locator('.page-title').evaluate(e=>e.scrollWidth<=e.clientWidth),'Training title fits');await p.evaluate(()=>scrollTo(0,300));await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await check('Training');assert.equal((await p.locator('.page-top').boundingBox()).y,0);await tab('groups');await checkGroup();
  }
  await p.evaluate(()=>document.documentElement.style.setProperty('--safe-top','47px'));
  await p.evaluate(()=>window.scrollTo(0,600));await checkGroup();assert.equal((await p.locator('.group-masthead').boundingBox()).y,47);assert.equal((await p.locator('.group-header').boundingBox()).y,107);
  await p.screenshot({path:'/tmp/workout-compact-group-banner-scrolled.png'});
  await p.locator('[data-action="groups-description"]').click();assert.equal(await p.locator('[data-action="groups-description"]').getAttribute('aria-expanded'),'true');await p.locator('.group-navigation [data-action="profile-open"]').click();await checkProfile();await p.getByRole('button',{name:'Back',exact:true}).click();await checkGroup();assert.equal(await p.locator('[data-action="groups-description"]').getAttribute('aria-expanded'),'false');await p.locator('[data-action="groups-description"]').click();await tab('history');await tab('groups');await checkGroup();assert.equal(await p.locator('[data-action="groups-description"]').getAttribute('aria-expanded'),'false');
  await p.locator('.group-navigation [data-action="settings"]').click();await p.locator('.settings-page').waitFor();await p.getByRole('button',{name:'Close Settings',exact:true}).click();
  await p.locator('[data-action="groups-edit"]').click();await p.locator('#groups-group-form').waitFor();await close();
  await p.locator('[data-action="groups-back"]').click();await check('Groups');await p.locator('[data-action="groups-archived"]').click();await p.locator('.page-top .header-leading>.text-button').click();await p.locator('#groups-group-form').waitFor();await close();
  await tab('history');await p.locator('.page-top .header-leading>.text-button').click();await check('Training');
  await tab('exercises');await p.locator('.page-top .header-leading>.text-button').click();await p.locator('#exercise-form').waitFor();await close();
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await tab('groups');await check('Groups');await p.locator('[data-action="groups-open"]').first().click();await checkGroup();
  assert.equal(await p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates})),baseline);assert.equal(writes,0);assert.deepEqual(errors,[]);
  console.log('PASS standard headers elsewhere; opened group uses a single 60px banner with Back/Profile/Settings/menu; 320/390/430/960, eight themes, light/dark/120%, sticky safe area, group posting and profile return, offline; no training writes.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
