/* Fixed profile counts use disposable records and preserve navigation preferences. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/profile-counts-'),out=process.env.QA_OUT||tmp;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18934','--db',tmp+'/qa.db']);server.stderr.resume();let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('Server '+c)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,anatomy:false,workspaceStart:'dashboard',theme:'graphite',scheme:'dark'}));localStorage.setItem('workout.profileWidgets',JSON.stringify({self:{version:1,widgets:[]}}));});
  await p.goto('http://127.0.0.1:18934');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get()&&navigator.serviceWorker.controller);
  const profile=async()=>{await p.getByRole('button',{name:'Profile',exact:true}).click();await p.locator('.profile-stats').waitFor();};
  const counts=()=>p.locator('.profile-stat strong').allTextContents();await profile();assert.deepEqual(await counts(),['0','0','0']);assert.equal(await p.locator('[data-profile-widget]').count(),0);
  assert.equal(await p.locator('.profile-avatar-edit-mark,.profile-widgets>.dashboard-heading').count(),0);
  assert.deepEqual(await p.locator('.profile-stat span').allTextContents(),['Friends','Groups','Sessions']);
  assert(await p.locator('.profile-stat').evaluateAll(es=>es.every(e=>getComputedStyle(e).borderLeftWidth==='0px')));
  await p.locator('[data-action=profile-edit]').click();
  await p.locator('[data-action=profile-widget-add]').click();
  await p.locator('#modal-root [data-action=close-modal]').last().click();
  assert(await p.locator('.profile-widgets.is-editing').count());
  await p.locator('[data-action=profile-edit]').click();
  assert.equal(await p.locator('.profile-widgets.is-editing').count(),0);
  await p.getByRole('button',{name:'Friends: 0',exact:true}).click();assert(await p.locator('.friends-empty-copy').isVisible());await profile();
  await p.getByRole('button',{name:'Groups: 0',exact:true}).click();assert.match(await p.locator('.groups-index').innerText(),/Your groups/);await profile();
  await p.getByRole('button',{name:'Sessions: 0',exact:true}).click();assert.match(await p.locator('.history-screen').innerText(),/No workouts yet/);await profile();
  const fixtures=await p.evaluate(async()=>{
   await WorkoutGroupsStore.command('demo',{},[]);const social=WorkoutGroupsStore.get(),people=WorkoutGroups.people(social);
   for(const person of people.slice(3))await WorkoutGroupsStore.command('friend-remove',{id:person.id},[]);
   const archived=await WorkoutGroupsStore.command('group-save',{title:'Archived membership'},[]);await WorkoutGroupsStore.command('group-archive',{id:archived},[]);
   const own=await WorkoutGroupsStore.command('group-save',{title:'Active membership'},[]);
   for(const [i,status] of ['completed','completed','completed','active','discarded'].entries()){
    const start=new Date(Date.now()-(i+1)*86400000);
    await WorkoutStore.save('session',{id:'profile-count-'+i,name:'Count fixture '+i,status,notes:'',template_id:null,started_at:start.toISOString(),ended_at:status==='active'?null:new Date(+start+3600000).toISOString(),version:0,exercises:[]});
   }
   await WorkoutStore.sync();return {own,friend:people[0].id};
  });await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  await p.waitForFunction(()=>document.querySelector('[data-action=profile-sessions] strong')?.textContent==='3');assert.deepEqual(await counts(),['3','2','3']);
  // Archived and inactive memberships never inflate the number; no records are changed by rendering.
  assert.deepEqual(await p.evaluate(()=>{const original=WorkoutGroupsStore.get,s=original();s.groups.push({id:'not-member',archived:false},{id:'inactive',archived:false});s.members.push({groupId:'inactive',userId:s.actorId,active:false});s.friends.push(s.friends[0],'missing-contact');WorkoutGroupsStore.get=()=>s;try{const el=document.createElement('div');el.innerHTML=WorkoutProfileUI.render();return [...el.querySelectorAll('.profile-stat strong')].map(e=>e.textContent);}finally{WorkoutGroupsStore.get=original;}}),['3','2','3']);
  assert.equal(await p.evaluate(()=>{const original=WorkoutStore.getState,s=original();WorkoutStore.getState=()=>({...s,sessions:[...s.sessions,{id:'import',status:'completed',started_at:'unconfirmed',import_source:{date_confirmed:false}}]});try{const el=document.createElement('div');el.innerHTML=WorkoutProfileUI.render();return el.querySelector('[data-action=profile-sessions] strong').textContent;}finally{WorkoutStore.getState=original;}}),'4');
  // Existing search/group detail state must not hide entries behind the headline count.
  await p.locator('[data-action=profile-friends]').click();await p.locator('[data-friends-search]').fill('no-match');await profile();await p.locator('[data-action=profile-friends]').click();assert.equal(await p.locator('[data-friends-search]').inputValue(),'');assert.equal(await p.locator('.friends-contacts .friend-row').count(),3);await profile();
  await p.locator('[data-action=profile-groups]').click();assert.equal(await p.locator('.group-list-card').count(),2);await p.locator('[data-action=groups-open]').first().click();await profile();await p.locator('[data-action=profile-groups]').click();assert.equal(await p.locator('.group-list-card').count(),2);await profile();
  await p.locator('[data-action=profile-sessions]').focus();await p.keyboard.press('Enter');assert.equal(await p.locator('.history-card').count(),3);assert.match(await p.locator('.statistics-line').innerText(),/3 workouts completed/);assert(await p.locator('.page-title-large').evaluate(e=>e===document.activeElement));await profile();
  // Live social changes refresh the fixed row; these are deliberate fixture mutations.
  await p.evaluate(async f=>{await WorkoutGroupsStore.command('friend-remove',{id:f.friend},[]);await WorkoutGroupsStore.command('group-archive',{id:f.own},[]);},fixtures);assert.deepEqual(await counts(),['2','1','3']);
  const snapshot=()=>p.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().templates,WorkoutGroupsStore.get()]));const before=await snapshot();let writes=0;p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes++;});
  // Hidden History remains available through Profile without changing the tab preference.
  await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('workout.settings'));s.historyEnabled=false;localStorage.setItem('workout.settings',JSON.stringify(s));});
  await p.locator('[data-action=profile-sessions]').click();assert.equal(await p.locator('.history-card').count(),3);assert.equal(await p.locator('[data-tab=history]').count(),0);await profile();await p.locator('[data-action=profile-back]').click();assert.equal(await p.locator('.history-card').count(),3);await profile();assert.equal(await p.evaluate(()=>WorkoutPreferences.get().historyEnabled),false);
  // Disabled Social offers its existing settings and keeps the saved counts.
  await p.evaluate(()=>localStorage.setItem('workout.groups.enabled','false'));await p.locator('[data-action=profile-friends]').click();assert(await p.getByRole('switch',{name:'Show Social in bottom navigation',exact:true}).isVisible());assert.equal(await p.getByRole('switch',{name:'Show Social in bottom navigation',exact:true}).isChecked(),false);await p.locator('[data-action=settings-close]').last().click();assert.deepEqual(await counts(),['2','1','3']);await p.evaluate(()=>localStorage.setItem('workout.groups.enabled','true'));
  await p.evaluate(()=>WorkoutProfileWidgets.handleAction('profile-widget-insert',{widget:'activity-calendar'}));
  let layouts=0;for(const scheme of ['light','dark'])for(const width of [320,390,430,960])for(const textSize of [100,120]){
   await p.setViewportSize({width,height:844});await p.evaluate(v=>WorkoutAppearance.apply({...WorkoutPreferences.get(),...v}),{scheme,textSize});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   const boxes=await p.locator('.profile-stat').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,overflow:e.scrollWidth>e.clientWidth};}));assert(boxes.every(b=>b.width>=44&&b.height>=44&&!b.overflow));assert(boxes.every(b=>b.y===boxes[0].y));
   await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
   const stats=await p.locator('.profile-stats').boundingBox(),avatar=await p.locator('.profile-avatar-button').boundingBox(),name=await p.locator('.profile-name').boundingBox(),privacy=await p.getByRole('button',{name:'Privacy',exact:true}).boundingBox();
   assert(name.y>=avatar.y&&name.y+name.height<=avatar.y+avatar.height+.5);assert(privacy.y>=avatar.y&&privacy.y+privacy.height<=avatar.y+avatar.height+.5);assert(stats.y>=avatar.y+avatar.height);assert(stats.height<=70);
   assert.equal(await p.locator('.profile-goals-link,.profile-actions').count(),0);
   await p.evaluate(async()=>{await document.fonts.ready;dispatchEvent(new Event('resize'));await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));});
   const card=await p.locator('[data-profile-widget=activity-calendar]').boundingBox(),nav=await p.locator('.bottom-nav').boundingBox();assert(card.y+card.height<nav.y-24,JSON.stringify({card,nav}));
   const height=card.height;await p.evaluate(()=>scrollTo(0,80));await p.evaluate(()=>dispatchEvent(new Event('resize')));await p.waitForTimeout(80);assert.equal((await p.locator('[data-profile-widget=activity-calendar]').boundingBox()).height,height);await p.evaluate(()=>scrollTo(0,0));
   if(width===390&&textSize===100)await p.screenshot({path:path.join(out,'profile-counts-'+scheme+'.png')});layouts++;
  }
  for(const [width,height] of [[375,667],[390,844],[430,932]]){
   await p.setViewportSize({width,height});await p.evaluate(()=>{WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'dark',textSize:100});document.documentElement.style.setProperty('--safe-top','47px');document.documentElement.style.setProperty('--safe-bottom','34px');});
   await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
   await p.evaluate(async()=>{await document.fonts.ready;dispatchEvent(new Event('resize'));await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));});
   const card=await p.locator('[data-profile-widget=activity-calendar]').boundingBox(),nav=await p.locator('.bottom-nav').boundingBox();if(height>=844)assert(card.y+card.height<nav.y-24,JSON.stringify({card,nav}));layouts++;
   if(width===390)await p.screenshot({path:path.join(out,'profile-safe-area-dark.png')});
  }
  // Profile cards use the selected grid size across viewport changes.
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutProfileWidgets.handleAction('profile-widget-insert',{widget:'profile-week'}));
  await p.locator('[data-profile-widget=profile-week]').waitFor();
  await p.evaluate(async()=>{
    await WorkoutProfileWidgets.handleAction('profile-widget-resize',{widget:'profile-week'});
    await WorkoutProfileWidgets.handleAction('profile-widget-resize-set',{widget:'profile-week',size:'medium'});
  });
  await p.locator('[data-profile-widget=profile-week].dashboard-size-medium').waitFor();
  const widgetHeights=()=>p.locator('.profile-widget-grid>.profile-widget').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().height));
  const natural=await widgetHeights();assert(natural[1]>0&&natural[1]<natural[0],JSON.stringify(natural));
  const week=await p.locator('[data-profile-widget=profile-week]').boundingBox(),choose=await p.locator('[data-profile-widget=profile-week] .profile-widget-body [data-action=profile-widget-source]').boundingBox();assert(choose.y>=week.y&&week.y+week.height>=choose.y+choose.height);
  await p.screenshot({path:path.join(out,'natural-profile-widgets.png'),fullPage:true});
  await p.setViewportSize({width:390,height:1100});await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));const tall=await widgetHeights();assert(tall[1]<tall[0]&&tall[1]>=natural[1],JSON.stringify(tall));
  await p.setViewportSize({width:960,height:844});await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));const desktop=await widgetHeights();assert(desktop[1]<desktop[0],'short desktop cards must not stretch to the adjacent card');
  await p.setViewportSize({width:390,height:844});
  await p.getByRole('button',{name:'Privacy',exact:true}).click();await p.locator('#modal-root .sheet').waitFor();assert.match(await p.locator('#modal-root .sheet').innerText(),/Privacy/);await p.locator('#modal-root [data-action=settings-close]').last().click();
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get());await profile();assert.deepEqual(await counts(),['2','1','3']);await p.locator('[data-action=profile-sessions]').click();assert.equal(await p.locator('.history-card').count(),3);await profile();await p.locator('[data-action=profile-friends]').click();assert.equal(await p.locator('.friend-row').count(),2);await profile();await p.locator('[data-action=profile-groups]').click();assert.equal(await p.locator('.group-list-card').count(),1);
  assert.equal(await snapshot(),before);assert.equal(writes,0);assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({passed:true,layouts,offline:true,apiWrites:writes,errors},null,2));console.log('PASS profile counts, empty/populated lists, membership/session boundaries, live refresh, keyboard, stale search/detail reset, hidden History/return, disabled Social, '+layouts+' layouts, offline navigation and preserved records.');
 }finally{await browser?.close();server.kill();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
