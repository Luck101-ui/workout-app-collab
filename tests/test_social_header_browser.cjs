/* Title navigation: touch, keyboard, scrolling, responsive text and offline use. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/social-title-tabs-'),out=process.env.QA_OUT||tmp;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18829','--db',tmp+'/qa.db']);let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'}),p=await context.newPage(),errors=[];
  p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.social.view'))localStorage.setItem('workout.social.view','groups');if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,theme:'graphite',scheme:'light',anatomy:false,coreDashboard:true}));});
  await p.goto('http://127.0.0.1:18829');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  await p.evaluate(async()=>{for(let i=0;i<10;i++)await WorkoutGroupsStore.command('group-save',{title:'Training group '+(i+1),description:'A shared space for training together.',theme:'mountains'},[]);const b=WorkoutGroupsStore.backup();for(let i=0;i<20;i++){const id='header-person-'+i;b.data.members.push({groupId:b.data.groups[0].id,userId:id,name:'Friend '+String(i+1).padStart(2,'0'),role:'member',avatar:WorkoutAvatars.fallback(id)});b.data.friends.push(id)}await WorkoutGroupsStore.restore(b)});
  const records=()=>p.evaluate(()=>JSON.stringify({social:WorkoutGroupsStore.get(),training:['sessions','templates','weekly_plans','exercises'].map(k=>WorkoutStore.getState()[k])})),baseline=await records();
  let writes=0;p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes++});
  const frames=()=>p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
  const scroll=async y=>{await p.evaluate(y=>scrollTo(0,y),y);await frames()},choose=async view=>{await p.locator(`.social-section[data-view=${view}]`).tap();await frames()};
  await p.locator('[data-tab=groups]').tap();await frames();
  assert.deepEqual(await p.locator('.social-section').allTextContents(),['Activity','Friends','Groups']);
  assert.equal(await p.locator('.social-sections').count(),1);assert.equal(await p.locator('#social-view-menu,[data-social-trigger],.social-compact-title').count(),0);
  assert.deepEqual(await p.locator('.social-header .header-leading button').evaluateAll(es=>es.map(e=>e.dataset.action)),['share-inbox']);
  assert.deepEqual(await p.locator('.social-header .header-actions button').evaluateAll(es=>es.map(e=>e.dataset.action)),['profile-open','settings']);
  assert.equal(await p.getByRole('heading',{level:1,name:'Groups',exact:true}).count(),1);
  assert.equal(await p.locator('.social-page-heading').evaluate(e=>getComputedStyle(e).position),'absolute');
  const positions=()=>p.locator('.social-section').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().x)),initial=await positions();
  for(const view of ['activity','friends','groups']){
   await choose(view);assert.equal(await p.locator('.social-header .header-leading button').count(),1);assert.equal(await p.locator('.social-section[aria-current=page]').getAttribute('data-view'),view);
   assert(await p.locator('.social-section[aria-current=page]').evaluate(e=>e===document.activeElement));
   assert.equal(await p.evaluate(()=>localStorage.getItem('workout.social.view')),view);
   assert.deepEqual(await positions(),initial,'Section targets must not move when selected');
  }
  await choose('activity');
  assert.equal(await p.locator('.activity-page [data-action=groups-feed-settings]').count(),0);assert.equal(await p.locator('.activity-heading h2').innerText(),'Workouts');
  await p.locator('.activity-heading [data-action=groups-share-pick]').tap();await p.getByRole('dialog',{name:'Share a workout'}).waitFor();
  assert.equal(await p.getByRole('dialog',{name:'Share a workout',exact:true}).count(),1);await p.getByRole('button',{name:'Close sheet',exact:true}).tap();
  await p.screenshot({path:out+'/activity-clean-header-390.png'});await choose('groups');
  await p.screenshot({path:out+'/title-tabs-groups-390.png'});
  for(const view of ['groups','friends']){
   await choose(view);await scroll(350);assert((await p.evaluate(()=>scrollY))>=300);
   const header=await p.locator('.social-header').boundingBox();assert.equal(header.y,0);
   for(const tab of await p.locator('.social-section').all()){const box=await tab.boundingBox();assert(box.y>=header.y&&box.y+box.height<=header.y+header.height);}
   await p.screenshot({path:out+`/title-tabs-${view}-scrolled.png`});
   await p.locator('.social-header [data-action=profile-open]').tap();await p.locator('[data-action=profile-back]').tap();await frames();assert.equal((await p.locator('.social-header').boundingBox()).y,0);
  }
  await choose('groups');await p.locator('.social-section[data-view=activity]').focus();await p.keyboard.press('ArrowRight');assert.equal(await p.evaluate(()=>document.activeElement.dataset.view),'friends');
  assert.equal(await p.locator('.social-section[aria-current=page]').getAttribute('data-view'),'groups');
  await p.keyboard.press('Enter');await frames();assert.equal(await p.locator('.social-section[aria-current=page]').getAttribute('data-view'),'friends');
  await p.keyboard.press('End');assert.equal(await p.evaluate(()=>document.activeElement.dataset.view),'groups');await p.keyboard.press('Home');assert.equal(await p.evaluate(()=>document.activeElement.dataset.view),'activity');
  await p.keyboard.press('Space');await frames();assert.equal(await p.locator('.social-section[aria-current=page]').getAttribute('data-view'),'activity');
  await choose('friends');await p.locator('.friends-directory [data-action=groups-find-friends]').tap();assert(await p.getByRole('dialog').isVisible());await p.getByRole('button',{name:'Close sheet',exact:true}).tap();
  await choose('groups');await p.locator('.groups-index [data-action=groups-create]').tap();assert(await p.locator('#groups-group-form').isVisible());await p.getByRole('button',{name:'Close sheet',exact:true}).tap();
  // Help explains the chosen tab without navigating away.
  await p.evaluate(()=>WorkoutElementHelp.toggle(true));await p.locator('.social-section[data-view=friends]').tap();await p.locator('#element-help-dialog').waitFor();assert.equal(await p.locator('.social-section[aria-current=page]').getAttribute('data-view'),'groups');await p.locator('[data-help-close]').first().tap();await p.locator('[data-help-done]').tap();
  // Observe real frames: direction, skip distance, refresh continuity and retargeting.
  await p.emulateMedia({reducedMotion:'no-preference'});
  const sampleMotion=async(view,interrupt=false)=>p.evaluate(async({view,interrupt})=>{
   const bar=()=>{const nav=document.querySelector('.social-sections'),r=nav.querySelector('.social-section-underline').getBoundingClientRect(),n=nav.getBoundingClientRect();return {left:r.left-n.left,width:r.width}};
   const origin=bar(),samples=[],start=performance.now();let interrupted=false,continuity=null;
   await WorkoutGroupsUI.handleAction('groups-section',{view});
   const first=bar();
   while(performance.now()-start<380){
    await new Promise(requestAnimationFrame);samples.push(bar());
    if(interrupt&&!interrupted&&performance.now()-start>75){
     const before=bar(),beforeTime=performance.now();await WorkoutGroupsUI.handleAction('groups-activity-more');continuity={before,after:bar(),elapsed:performance.now()-beforeTime};interrupted=true;
    }
   }
   const nav=document.querySelector('.social-sections'),selected=nav.querySelector('[aria-current=page]');
   return {origin,first,samples,continuity,target:selected.getBoundingClientRect().left-nav.getBoundingClientRect().left};
  },{view,interrupt});
  const motionResults=[];
  for(const [view,refresh] of [['friends',false],['groups',false],['activity',true],['groups',false]]){
   const result=await sampleMotion(view,refresh);motionResults.push(result);
   assert(Math.abs(result.first.left-result.origin.left)<5,'Starts from the visible bar');
   assert(result.samples.some(s=>s.width>30),'Stretches during travel');
   const end=result.samples.at(-1);assert(Math.abs(end.left-result.target)<1);assert(Math.abs(end.width-24)<1);
   const direction=Math.sign(result.target-result.origin.left);assert(result.samples.some(s=>(s.left-result.origin.left)*direction>3),'Travels in the selected direction');
   if(result.continuity){assert(Math.abs(result.continuity.before.left-result.continuity.after.left)<12,'Refresh retains position');assert(Math.abs(result.continuity.before.width-result.continuity.after.width)<12,'Refresh retains stretch');}
  }
  const retarget=await p.evaluate(async()=>{
   const read=()=>{const r=document.querySelector('.social-section-underline').getBoundingClientRect();return {x:r.x,width:r.width}};
   await WorkoutGroupsUI.handleAction('groups-section',{view:'activity'});
   await new Promise(resolve=>setTimeout(resolve,85));const before=read();
   await WorkoutGroupsUI.handleAction('groups-section',{view:'friends'});const after=read();
   await new Promise(resolve=>setTimeout(resolve,330));const end=read(),target=document.querySelector('.social-section[data-view=friends]').getBoundingClientRect().x;
   return {before,after,end,target};
  });
  assert(Math.abs(retarget.before.x-retarget.after.x)<5);assert(Math.abs(retarget.before.width-retarget.after.width)<5);assert(Math.abs(retarget.end.x-retarget.target)<1);assert(Math.abs(retarget.end.width-24)<1);
  await p.evaluate(()=>{const value=JSON.parse(localStorage.getItem('workout.settings'));value.motion='reduce';localStorage.setItem('workout.settings',JSON.stringify(value));});
  const reduced=await sampleMotion('activity');assert(reduced.samples.every(s=>Math.abs(s.width-24)<1&&Math.abs(s.left-reduced.target)<1),'App Reduce Motion is immediate');
  await p.evaluate(()=>{const value=JSON.parse(localStorage.getItem('workout.settings'));value.motion='system';localStorage.setItem('workout.settings',JSON.stringify(value));});
  await p.emulateMedia({reducedMotion:'reduce'});
  const systemReduced=await sampleMotion('groups');assert(systemReduced.samples.every(s=>Math.abs(s.width-24)<1&&Math.abs(s.left-systemReduced.target)<1),'OS Reduce Motion is immediate');
  fs.writeFileSync(out+'/underline-motion.json',JSON.stringify({motionResults,retarget,appReducedMotion:true,systemReducedMotion:true},null,2));
  let layouts=0;
  for(const theme of ['graphite','typewriter','performance','axo'])for(const scheme of ['light','dark'])for(const textSize of [100,120])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(v=>WorkoutAppearance.apply({...WorkoutPreferences.get(),...v}),{theme,scheme,textSize});await p.evaluate(()=>document.fonts.ready);await frames();
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${theme}/${width}/${textSize} overflow`);
   assert(await p.locator('.social-section').evaluateAll(es=>es.every(e=>{const b=e.getBoundingClientRect(),s=e.querySelector('span').getBoundingClientRect();return b.height>=44&&b.width>=44&&s.width<=b.width+1&&b.left>=0&&b.right<=innerWidth})),`${theme}/${width}/${textSize} tab fit`);
   assert.equal(await p.locator('.social-section-underline').evaluate(e=>getComputedStyle(e).height),'3px');
   assert(await p.locator('.social-header').evaluate(h=>{const profile=h.querySelector('[data-action=profile-open]').getBoundingClientRect();return [...h.querySelectorAll('.social-section')].every(e=>e.getBoundingClientRect().top>=profile.bottom);}),`${theme}/${width}/${textSize} tabs must stay below the top action row`);
   if(width===320&&textSize===120&&scheme==='light')await p.screenshot({path:out+`/title-tabs-${theme}-320-enlarged.png`});
   layouts++;
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{WorkoutAppearance.apply(WorkoutPreferences.get());document.documentElement.style.setProperty('--safe-top','47px')});await scroll(350);assert.equal((await p.locator('.social-header').boundingBox()).y,47);
  await choose('friends');await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-tab=groups]').tap();assert.equal(await p.locator('.social-section[aria-current=page]').innerText(),'Friends');await choose('groups');assert.equal(await p.locator('.group-list-card').count(),10);
  await p.locator('.group-list-open').first().tap();assert.equal(await p.locator('.social-sections').count(),0);await p.locator('[data-action=groups-back]').tap();assert.equal(await p.locator('.social-section[aria-current=page]').innerText(),'Groups');
  await p.locator('[data-tab=exercises]').tap();await p.locator('.page-title').waitFor();await frames();await scroll(350);await p.waitForFunction(()=>document.querySelector('.page-top').dataset.headerState==='pinned',null,{timeout:2500}).catch(async()=>console.log(await p.evaluate(()=>[scrollY,document.body.scrollHeight,document.body.innerText.slice(0,200)])));assert.equal(await p.locator('.page-top').getAttribute('data-header-state'),'pinned');assert.equal(await p.locator('.page-title').innerText(),'Exercises');assert.equal(await p.locator('.social-sections').count(),0);
  assert.equal(await records(),baseline);assert.equal(writes,0);assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/verification.json',JSON.stringify({passed:true,layouts,singleNavigationRow:true,fixedTargetPositions:true,keyboard:true,sticky:true,help:true,offline:true,safeArea:true,unchangedRecords:true,writes,errors},null,2));
  console.log(`PASS title tabs: directional underline, rapid retargeting, refresh continuity, Reduce Motion, fixed positions, one row, keyboard/focus, sticky navigation, Help, ${layouts} layouts, enlarged text fit, safe area, offline, group return, other headers and unchanged data.`);
 }finally{await browser?.close();server.kill('SIGKILL');fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
