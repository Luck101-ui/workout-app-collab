/* Two authenticated accounts, disposable databases, real UI and presence API. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/friend-presence-'),out=process.env.QA_OUT||dir,base='http://127.0.0.1:18761';fs.mkdirSync(out,{recursive:true});
 const codes=JSON.parse(execFileSync('python3',['-B','-c',`from accounts import Accounts,CONSENT\nfrom database import Database\nimport json\na=Accounts('${dir}/accounts',Database('${dir}/owner.sqlite3'))\na.update(a.row('jess'),a.row('jess'),{'action':'setup','draft':{'name':'Jess'},'consent':CONSENT})\nprint(json.dumps({'owner':a.bootstrap(),'jess':a.admin({'kind':'owner'},{'action':'rotate-code','id':'jess'})['code']}))`],{cwd:require('node:path').resolve(__dirname,'..')}));
 const server=spawn('python3',['-B','server.py','--port','18761','--db',dir+'/owner.sqlite3','--accounts-root',dir+'/accounts'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const errors=[];
  async function person(who){const c=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(({who})=>{const prefix=who==='owner'?'':'alpha-space:jess:1:';localStorage.setItem(prefix+'workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,anatomy:false,workspaceStart:'dashboard',theme:'graphite',scheme:'dark',dashboard:{version:1,modules:['start-workout'],starterPresetsVersion:1}}));localStorage.setItem(prefix+'workout.profile',JSON.stringify({name:who==='owner'?'Alex':'Jess'}));localStorage.setItem(prefix+'workout.alpha.setup-applied','true');localStorage.setItem(prefix+'workout.social.view','friends');},{who});
   await p.goto(base+(who==='owner'?'/':'/space/jess/1/')+'#access='+codes[who]);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get()&&navigator.serviceWorker.controller);return {c,p};}
  const alex=await person('owner'),jess=await person('jess');
  const friends=async p=>{await p.locator('[data-tab=groups]').click();await p.locator('[aria-label="Friends list"]').waitFor();};
  const open=async p=>{await friends(p);await p.locator('.friends-sharing-action [data-action=presence-open]').click();await p.locator('[data-presence-sharing]').waitFor();};
  const close=async p=>p.locator('#modal-root [data-action=close-modal]').last().click();
  await open(alex.p);assert.equal(await alex.p.locator('[data-presence-sharing]').isChecked(),false);await alex.p.locator('[data-presence-sharing]').check();await alex.p.locator('[data-action=presence-invite]').click();await alex.p.locator('[data-presence-code]').waitFor();const code=await alex.p.locator('[data-presence-code]').inputValue();assert(code.length>20);await close(alex.p);
  await open(jess.p);await jess.p.locator('#presence-connect-form [name=code]').fill(code);await jess.p.locator('#presence-connect-form [type=submit]').click();
  const row=jess.p.locator('.friends-contacts .friend-open').filter({hasText:'Alex'});await row.waitFor();assert.equal(await row.locator('.friend-training-status').innerText(),'');
  // Mutual connection with disposable identities. No service account is touched.
  const click=(p,a)=>p.locator('[data-action=share-'+a+']').first().click();
  await jess.p.locator('.friends-sharing-action [data-action=presence-open]').click();
  await jess.p.locator('[data-presence-sharing]').check();
  await jess.p.locator('[data-action=presence-invite]').click();
  const reverse=await jess.p.locator('[data-presence-code]').inputValue();
  await close(jess.p);await open(alex.p);
  await alex.p.locator('#presence-connect-form [name=code]').fill(reverse);
  await alex.p.locator('#presence-connect-form [type=submit]').click();
  await alex.p.locator('.friends-contacts .friend-open').filter({hasText:'Jess'}).waitFor();
  await alex.p.evaluate(async()=>{
   const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-ab-wheel');
   const t={id:'qa-template',version:0,name:'Core',notes:'PRIVATE',folder:'',archived:false,pinned:false,exercises:[{id:'test-ex',exercise_id:e.id,name:e.name,measurement:e.measurement,category:e.category,body_part:e.body_part,rest_seconds:45,notes:'PRIVATE',sets:[{id:'set-1',reps:10,type:'normal',completed:false}]}]};
   await WorkoutStore.saveBatch([{kind:'template',entity:t},{kind:'weekly_plan',entity:{id:'qa-week',version:0,name:'Training week',slots:[{id:'slot-1',weekday:3,template_id:t.id,template:t}]}}]);await WorkoutStore.sync();
  });
  await click(alex.p,'inbox');await alex.p.getByText('No conversations yet').waitFor();
  const header=alex.p.locator('.message-sheet .sheet-heading');
  assert.equal(await header.getByRole('button',{name:'Sharing options',exact:true}).count(),0);
  await header.getByRole('button',{name:'New message',exact:true}).click();
  await alex.p.locator('#modal-root .friends-contacts .friend-open').filter({hasText:'Jess'}).click();
  await alex.p.locator('#friend-message-draft').fill('Training guide');
  await click(alex.p,'attachments');await click(alex.p,'link');
  await alex.p.locator('[data-message-url]').fill('https://example.org/guide');
  await click(alex.p,'attach-link');assert.equal(await alex.p.locator('#friend-message-draft').inputValue(),'Training guide');
  await click(alex.p,'reply');
  await alex.p.locator('.message-entry a[href="https://example.org/guide"]').waitFor();
  await close(alex.p);await close(alex.p);
  for(const [index,category] of [[0,'templates'],[1,'weekly_plans']]){
   await click(alex.p,'inbox');await alex.p.locator('#modal-root .message-row').filter({hasText:'Jess'}).click();
   await click(alex.p,'attachments');await click(alex.p,'compose');
   await alex.p.locator('[data-plan-choice]').selectOption({index});
   await alex.p.locator('[data-plan-message]').fill('Try this');
   await click(alex.p,'review');await click(alex.p,'send');
   await alex.p.locator('[data-action=share-preview]').first().waitFor();await close(alex.p);await close(alex.p);
   await jess.p.evaluate(()=>WorkoutLibraryBrowser.open('template'));
   if(index)await jess.p.locator('#library-browser-kind').selectOption('weekly');
   await jess.p.locator('[data-tab=shared]').click();
   await jess.p.locator('[data-share-query]').fill('no matches');
   assert.equal(await jess.p.locator('[data-action=share-preview]').count(),0);
   await jess.p.locator('[data-share-query]').fill('Alex');await click(jess.p,'dismiss');
   assert.equal(await jess.p.locator('[data-action=share-preview]').count(),0);
   await click(jess.p,'show-dismissed');await click(jess.p,'dismiss');
   await click(jess.p,'preview');
   await jess.p.locator('[data-action=share-save]').waitFor();assert.match(await jess.p.locator('.library-destination').innerText(),/Try this/);
   await click(jess.p,'save');
   await jess.p.waitForFunction(k=>WorkoutStore.getState()[k].length===1,category);
   await jess.p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
   const saved=await jess.p.evaluate(k=>WorkoutStore.getState()[k][0],category);
   assert(!JSON.stringify(saved).includes('PRIVATE'));
   assert(!saved.id.startsWith('qa-'));
   assert.equal((index?saved.slots[0].template:saved).exercises[0].sets[0].reps,10);
   if(index)assert.equal(saved.slots[0].weekday,3);
   await jess.p.locator('.library-destination .sheet-footer [data-action=close-modal]').click();await click(jess.p,'open-copy');
   assert(await jess.p.locator('.library-destination').isVisible());
   await jess.p.locator('[data-action=library-browser-back]').click();await close(jess.p);await close(jess.p);
  }
  await jess.p.getByRole('button',{name:'Message Alex',exact:true}).last().click();
  await click(jess.p,'preview');
  assert(await jess.p.getByRole('button',{name:'Saved to library',exact:true}).isDisabled());
  await jess.p.locator('.library-destination .sheet-footer [data-action=close-modal]').click();
  await click(jess.p,'quote');
  await jess.p.locator('#friend-message-draft').fill('Thursday works for me');
  await click(jess.p,'reply');await jess.p.locator('.message-entry p').getByText('Thursday works for me').waitFor();
  await alex.p.evaluate(()=>WorkoutFriendPresence.refresh(true));
  await alex.p.getByRole('button',{name:'Messages, 1 unread'}).click();
  await alex.p.locator('#modal-root [data-action=share-thread]').first().waitFor();
  assert.equal(await alex.p.locator('#modal-root [data-action=share-thread]').count(),1);
  await alex.p.locator('#toast.visible').waitFor({state:'hidden'});
  await alex.p.screenshot({path:out+'/messages-list.png'});
  await alex.p.locator('#modal-root [data-action=share-thread]').click();
  const received=alex.p.locator('.message-entry').filter({hasText:'Thursday works for me'});
  assert.match(await received.innerText(),/Re: /);
  await alex.p.locator('#friend-message-draft').fill('See you then');
  await click(alex.p,'reply');await alex.p.getByText('See you then',{exact:true}).waitFor();
  await jess.p.evaluate(()=>WorkoutFriendPresence.refresh(true));
  await jess.p.getByText('See you then',{exact:true}).waitFor();
  await jess.p.locator('#toast.visible').waitFor({state:'hidden'});
  await jess.p.screenshot({path:out+'/messages-thread.png'});
  await close(jess.p);await close(alex.p);await close(alex.p);
  await alex.p.locator('.social-header [data-action=settings]').click();
  await alex.p.locator('[data-action=settings-section][data-section=groups]').click();
  await alex.p.getByRole('button',{name:'Plan & gym sharing'}).click();
  await alex.p.locator('[data-key=counts]').click();
  await alex.p.locator('[data-key=counts][aria-checked=true]').waitFor();
  await alex.p.locator('[data-key=venues]').click();
  await alex.p.locator('[data-key=venues][aria-checked=true]').waitFor();
  await close(alex.p);
  await alex.p.locator('.settings-page [data-action=settings-close]').first().click();
  await alex.p.locator('.settings-page').waitFor({state:'detached'});
  // A forgotten active workout is not Training until its editor is opened.
  await alex.p.evaluate(async()=>{await WorkoutStore.save('session',{id:'presence-test-session',name:'Bench session',status:'active',notes:'',template_id:null,started_at:new Date(Date.now()-65*60000).toISOString(),ended_at:null,version:0,exercises:[]});await WorkoutStore.sync();});
  await alex.p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);await jess.p.evaluate(()=>WorkoutFriendPresence.refresh(true));assert.equal(await row.locator('.friend-training-status').innerText(),'');
  await alex.p.locator('[data-action=resume]').click();await alex.p.locator('[data-editor-elapsed]').waitFor();await alex.p.evaluate(()=>WorkoutFriendPresence.refresh(true));await jess.p.evaluate(()=>WorkoutFriendPresence.refresh(true));await row.locator('.contact-status-avatar').getByRole('img',{name:'Training now'}).waitFor();assert.doesNotMatch(await row.innerText(),/Training/);
  await click(alex.p,'checkin');
  await alex.p.locator('[data-share-venue]').selectOption('belmont');
  await alex.p.locator('[data-share-peer]').check();await click(alex.p,'start');
  await alex.p.locator('[data-action=share-stop]').waitFor();
  await jess.p.evaluate(()=>WorkoutFriendPresence.refresh(true));
  await jess.p.locator('[data-working-now] .training-contact').getByText('Alex',{exact:true}).waitFor();const clock=jess.p.getByRole('timer',{name:'Elapsed workout time'}),time=await clock.innerText();
  assert.match(time,/^1:05:\d{2}$/);
  await clock.evaluate(el=>{window.clockNode=el;el.closest('button').focus();});
  await jess.p.waitForFunction(value=>window.clockNode.textContent!==value,time);
  assert(await clock.evaluate(el=>el===window.clockNode&&el.closest('button')===document.activeElement));
  await jess.c.setOffline(true);await clock.waitFor({state:'detached'});
  await jess.c.setOffline(false);await jess.p.evaluate(()=>WorkoutFriendPresence.refresh(true));await clock.waitFor();
  const working=jess.p.locator('[data-working-now]');
  assert.equal(await working.getByRole('img',{name:'Training now'}).count(),1);
  assert.equal(await working.locator('.training-contact small').count(),1);
  assert.equal(await working.locator('.training-contact small').innerText(),await jess.p.evaluate(()=>{
   const friend=WorkoutGroups.people(WorkoutGroupsStore.get()).find(p=>p.name==='Alex');
   return WorkoutSharing.gym(friend.id)[0];
  }));
  assert.equal(await working.getByRole('button',{name:'View live workout'}).count(),0);
  await jess.p.evaluate(()=>WorkoutSharing.handle('share-live-workout',{id:document.querySelector('[data-working-now] .training-contact').dataset.id}));
  assert.equal(await jess.p.getByRole('dialog').count(),0);
  // Demo gyms are illustrative. Only the connected person's permitted venue feeds the map.
  const saved=await jess.p.evaluate(()=>WorkoutGroupsStore.backup());
  await jess.p.locator('[data-action=groups-find-friends]').click();
  await jess.p.locator('[data-action=groups-demo-friends]').click();
  await jess.p.getByRole('dialog',{name:'Add friends',exact:true}).waitFor({state:'detached'});
  await working.getByRole('heading',{name:'Demo workouts',exact:true}).waitFor();
  assert.deepEqual(await working.getByRole('heading').allTextContents(),['Working out now (1)','Demo workouts']);
  assert.equal(await working.locator('[data-action=share-map]').count(),1);
  assert.equal(await working.locator('[data-action=share-live-workout]').count(),1);
  assert.equal(await working.locator('[data-action=share-live-workout]').getAttribute('data-id'),await working.locator('.training-contact').filter({hasText:'Jess'}).getAttribute('data-id'));
  await jess.p.route('https://www.openstreetmap.org/**',r=>r.fulfill({contentType:'text/html',body:'Map fixture'}));
  await click(jess.p,'map');assert.match(await jess.p.locator('.gym-map').getAttribute('src'),/marker=-31.9652,115.9336/);
  await jess.p.locator('[data-action=share-view][data-view=List]').click();
  assert.equal(await jess.p.locator('.gym-map').count(),0);
  await click(alex.p,'stop');await alex.p.locator('[data-action=share-stop]').waitFor({state:'hidden'});
  await jess.p.evaluate(()=>WorkoutFriendPresence.refresh(true));
  await jess.p.getByText('No gyms are currently shared with you.').waitFor();await close(jess.p);
  await jess.p.evaluate(saved=>WorkoutGroupsStore.restore(saved),saved);
  const connectedId=await working.locator('.training-contact').getAttribute('data-id');
  const choosePartner=async(p,id)=>{
   await p.locator('.social-header [data-action=settings]').click();
   await p.locator('[data-action=settings-section][data-section=groups]').click();
   await click(p,'partner');await p.locator('[data-training-partner]').selectOption(id);
   await click(p,'partner-save');await p.getByRole('dialog',{name:'Social Beta',exact:true}).waitFor();
   await p.locator('.settings-page [data-action=settings-close]').first().click();
   await p.locator('.settings-page').waitFor({state:'detached'});
  };
  await choosePartner(jess.p,connectedId);
  assert.equal(await working.locator('[data-action=share-live-workout]').count(),0);
  await alex.p.locator('[data-action=minimize-editor]').click();
  await alex.p.locator('[data-tab=groups]').click();
  await alex.p.locator('.social-section[data-view=friends]').click();
  const jessId=await alex.p.locator('.friends-contacts .friend-open').filter({hasText:'Jess'}).getAttribute('data-id');
  await choosePartner(alex.p,jessId);
  await alex.p.locator('[data-action=resume]').first().click();
  await alex.p.evaluate(()=>WorkoutFriendPresence.refresh(true));
  await jess.p.evaluate(()=>WorkoutFriendPresence.refresh(true));
  const partnerView=working.getByRole('button',{name:'View live workout'});
  await partnerView.waitFor();
  const viewBox=await partnerView.boundingBox(),clockBox=await clock.boundingBox();
  assert(viewBox.x+viewBox.width<=clockBox.x+1);
  await partnerView.click();await jess.p.getByText('No exercises added yet.').waitFor();
  await close(jess.p);await choosePartner(jess.p,'');
  assert.equal(await working.locator('[data-action=share-live-workout]').count(),0);
  await working.getByRole('heading',{name:'Demo workouts',exact:true}).waitFor({state:'detached'});
  // Shared identity slots follow real presence across Activity, posts, replies and members.
  const fixture=await jess.p.evaluate(async()=>{
   const friend=WorkoutGroups.people(WorkoutGroupsStore.get()).find(p=>p.name==='Alex');
   const group=await WorkoutGroupsStore.command('group-save',{title:'Presence QA',description:'',theme:'mountains'});
   await WorkoutGroupsStore.command('member-add',{id:group,userId:friend.id});
   const backup=WorkoutGroupsStore.backup();backup.data.posts.push({id:'presence-qa-post',groupId:group,authorId:friend.id,kind:'conversation',title:'Shared conversation',body:'A local shared fixture',createdAt:new Date().toISOString(),reactions:[],replies:[{id:'presence-qa-reply',authorId:friend.id,body:'A reply',createdAt:new Date().toISOString()}]});
   await WorkoutGroupsStore.restore(backup);return {id:friend.id,group};
  });
  const choose=async view=>jess.p.locator(`.social-sections [data-view=${view}]`).click();
  await choose('activity');await jess.p.locator('.friend-activity-author').getByText('Training',{exact:true}).waitFor();
  assert.match(await jess.p.locator('.friend-activity-author').getAttribute('title'),/View Alex/);
  await jess.p.locator('.friend-activity-open').click();
  for(const selector of ['.group-post-detail .group-author','.group-reply-author'])await jess.p.locator('#modal-root '+selector).getByText('Training',{exact:true}).waitFor();
  const draft=jess.p.locator('#groups-reply-form textarea');await draft.fill('Keep my unsent reply');await draft.focus();
  await jess.c.setOffline(true);await jess.p.waitForFunction(()=>![...document.querySelectorAll('[data-training-status]')].some(e=>e.textContent));
  assert.equal(await draft.inputValue(),'Keep my unsent reply');assert(await draft.evaluate(e=>e===document.activeElement));
  await jess.c.setOffline(false);await jess.p.evaluate(()=>WorkoutFriendPresence.refresh(true));await jess.p.locator('.group-reply-author').getByText('Training',{exact:true}).waitFor();
  assert.equal(await draft.inputValue(),'Keep my unsent reply');await close(jess.p);
  await choose('groups');await jess.p.locator('.group-list-open').click();await jess.p.locator('.group-author').getByText('Training',{exact:true}).waitFor();await jess.p.locator('.group-chat-preview').getByText('Training',{exact:true}).waitFor();
  await jess.p.locator('[data-action=groups-edit]').click();await jess.p.locator('[data-action=groups-members]').click();
  const member=jess.p.locator('.group-member-row').filter({hasText:'Alex'});await member.getByText('Training',{exact:true}).waitFor();
  await member.locator('[data-action=groups-member-manage]').click();await jess.p.locator('#modal-root .group-member-person').getByText('Training',{exact:true}).waitFor();
  for(const scheme of ['light','dark'])for(const width of [320,390,430]){
   await jess.p.setViewportSize({width,height:844});await jess.p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120}),scheme);
   assert(await jess.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await jess.p.screenshot({path:out+`/member-status-${width}-${scheme}.png`});
  }
  while(await jess.p.locator('#modal-root [data-action=close-modal]').count())await close(jess.p);
  await jess.p.locator('[data-action=groups-back]').click();await choose('friends');
  await jess.p.screenshot({path:out+'/training-friends-dark.png',fullPage:true});await row.click();
  const profile=jess.p.getByRole('dialog',{name:'Shared profile',exact:true});
  assert(await profile.getByRole('heading',{name:'Alex',exact:true}).isVisible());
  assert(await profile.getByText('Training now',{exact:true}).isVisible());
  await jess.c.setOffline(true);
  await profile.getByText('Status unavailable',{exact:true}).waitFor();
  assert.equal(await profile.locator('.friend-training-dot').count(),0);
  await jess.c.setOffline(false);await jess.p.evaluate(()=>WorkoutFriendPresence.refresh(true));
  await profile.getByText('Training now',{exact:true}).waitFor();
  assert.equal(await jess.p.locator('.friend-profile-heading [data-training-status]').count(),0);await jess.p.locator('.friend-presence-profile').getByText('Training now',{exact:true}).waitFor();assert((await jess.p.locator('.friend-profile-name').boundingBox()).height>=20);
  assert.equal(await jess.p.locator('[data-friend-count] strong').innerText(),'1');
  await jess.p.screenshot({path:out+'/training-profile-dark.png',fullPage:true});
  // A viewer cannot see private workouts via presence.
  assert.equal(await jess.p.evaluate(()=>WorkoutStore.getState().sessions.length),0);
  for(const scheme of ['light','dark'])for(const width of [320,390,430]){await jess.p.setViewportSize({width,height:844});await jess.p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120}),scheme);assert(await jess.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await jess.p.locator('[data-action=groups-person-back]').click();assert(await jess.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await row.click();}
  // Offline clears the green state, preserves normal local friend navigation.
  await jess.c.setOffline(true);await jess.p.waitForFunction(()=>document.querySelector('.friend-presence-profile')?.textContent.includes('Status unavailable'));assert.equal(await jess.p.locator('.friend-presence-profile .friend-training-dot').count(),0);await jess.c.setOffline(false);await jess.p.evaluate(()=>WorkoutFriendPresence.refresh(true));
  // Finishing the synced session invalidates Training even with a fresh heartbeat.
  await alex.p.evaluate(async()=>{const s=WorkoutStore.getState().sessions.find(x=>x.id==='presence-test-session');await WorkoutStore.save('session',{...s,status:'completed',ended_at:new Date().toISOString()});await WorkoutStore.sync();});
  await alex.p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);await jess.p.evaluate(()=>WorkoutFriendPresence.refresh(true));await jess.p.locator('.friend-presence-profile').getByText('Today',{exact:true}).waitFor();
  await jess.p.locator('[data-action=groups-person-back]').click();await choose('activity');
  assert.equal(await jess.p.locator('.friend-activity-author .friend-training-status').innerText(),'');
  await jess.p.locator('.friend-activity-author').click();
  // Disable sharing and revoke access using the actual settings UI.
  await alex.p.reload();await alex.p.waitForFunction(()=>WorkoutStore.getState().initialized);await open(alex.p);await alex.p.locator('[data-presence-sharing]').uncheck();await alex.p.waitForFunction(()=>!document.querySelector('[data-presence-sharing]')?.checked);await jess.p.evaluate(()=>WorkoutFriendPresence.refresh(true));await jess.p.locator('.friend-presence-profile').getByText('Not shared',{exact:true}).waitFor();
  await alex.p.locator('[data-action=presence-revoke]').click();await alex.p.waitForFunction(()=>!document.querySelector('[data-action=presence-revoke]'));await close(alex.p);
  // Recency handles calendar days, not rounded elapsed hours.
  assert.equal(await jess.p.evaluate(()=>WorkoutFriendPresence.lastActive((Date.now()-2*86400000)/1000)),'2 days ago');
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/verification.json',JSON.stringify({passed:true,twoAccounts:true,optIn:true,singleUseConnection:true,training:true,forgottenSession:false,profileRecency:true,offlineClearsStatus:true,privateWorkoutIsolation:true,disableAndRevoke:true,responsiveCases:12,inlineActivityAndGroups:true,replyDraftAndFocusPreserved:true,profileHasNoDuplicate:true,errors},null,2));console.log('PASS plan copies, check-in, map, Stop, live Training across Activity, posts, replies, conversation previews and members; offline clearing, draft/focus preservation, profile exclusion, completion, privacy and 12 responsive cases');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
