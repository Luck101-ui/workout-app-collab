const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{const tmp=fs.mkdtempSync('/tmp/friend-profiles-'),out=process.env.QA_OUT||'/tmp/friend-profiles-qa';fs.mkdirSync(out,{recursive:true});const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18871','--db',tmp+'/qa.db']);let browser;try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)))});browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));let writes=0;await context.route('**/api/**',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes++;return r.abort();}return r.continue()});
 // The monthly calendar assertions use two relative sample dates in the same month.
 await p.clock.install({time:new Date('2027-01-15T12:00:00+08:00')});
 await p.goto('http://127.0.0.1:18871');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!WorkoutStore.getState().syncing&&WorkoutGroupsStore.get());await p.waitForFunction(()=>navigator.serviceWorker.controller);
 const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','exercises'].map(k=>WorkoutStore.getState()[k]))),baseline=await records(),own=await p.evaluate(()=>JSON.stringify(WorkoutProfile.read())),close=()=>p.getByRole('button',{name:'Close sheet',exact:true}).click(),back=()=>p.locator('[data-action=groups-person-back]').click(),photo=()=>p.locator('[data-action=groups-person-photo]').click();
 await p.locator('[data-tab=groups]').click();await p.locator('[data-view=friends][data-action=groups-section]').click();await p.locator('[data-action=groups-find-friends]').click();await p.locator('[data-action=groups-demo-friends]').click();await p.waitForFunction(()=>{const s=WorkoutGroupsStore.get();return s.friends.length===9&&JSON.stringify(s.friends)===JSON.stringify(WorkoutGroups.people(s).map(p=>p.id))});const social=await p.evaluate(()=>JSON.stringify(WorkoutGroupsStore.backup().data));
 // Both row shortcuts and the inbox open the same local preview without a shared plan.
 const messageJess=p.getByRole('button',{name:'Message Jess',exact:true});
 assert.equal(await messageJess.count(),1);
 const avatar=p.locator('.friends-contacts .friend-open').filter({hasText:'Jess'}).locator('.contact-status-avatar');
 const face=await avatar.boundingBox(),dot=await avatar.getByRole('img',{name:'Training now'}).boundingBox();
 assert(dot.x>=face.x+face.width/2 && dot.y>=face.y+face.height/2);
 for(const shortcut of await messageJess.all()){
  const box=await shortcut.boundingBox();
  assert(box.width>=44 && box.height>=44);
  assert(await shortcut.evaluate(el=>{
   const sample=document.createElement('span');
   sample.style.color='var(--muted)';el.append(sample);
   const matches=getComputedStyle(el).color===getComputedStyle(sample).color;
   sample.remove();return matches;
  }));
 }

 await p.locator('[data-action=share-inbox]').click();
 await p.getByText('No conversations yet').waitFor();
 await p.screenshot({path:out+'/empty-inbox.png'});
 await p.locator('[data-message-list]').getByRole('button',{name:'New message',exact:true}).click();
 {
 const picker=p.locator('#modal-root [data-recipients]'),search=picker.locator('[data-friends-search]');
 const rows=picker.locator('.friends-contacts .friend-open');
 assert.equal(await rows.count(),9);
 await p.screenshot({path:out+'/recipient-list.png'});
 assert.equal(await picker.locator('.friends-letter-index,.friend-open>.icon,.friend-message-button').count(),0);
 await search.fill('unknown');
 await picker.getByText('No friends found').waitFor();
 await search.fill('jEss');
 assert.equal(await rows.count(),1);
 assert.match(await rows.innerText(),/Local preview/);
 assert.equal(await p.locator('.friends-page [data-friends-search]').inputValue(),'');
 assert.equal(await p.locator('.friends-page .friends-contacts .friend-open').count(),9);
 await rows.filter({hasText:'Jess'}).click();
 assert(await p.getByRole('button',{name:'Send',exact:true}).isDisabled());
 await p.screenshot({path:out+'/empty-thread.png'});
 const plus=p.locator('[data-action=share-attachments]'),card=p.locator('dialog.attachment-menu'),draft=p.locator('#friend-message-draft');
 await draft.fill('Unfinished message');
 const original=await draft.elementHandle();
 await plus.tap();
 await p.screenshot({path:out+'/attachment-menu.png'});
 const anchor=await plus.boundingBox(),menu=await card.boundingBox();
 assert(Math.abs(anchor.x-menu.x)<2&&anchor.y-menu.y-menu.height>=8&&menu.width<270&&menu.height<200);
 assert(await card.evaluate(el=>el.matches(':modal')));
 assert.deepEqual(await card.locator('.action-list>button').allInnerTexts(),['Web link','Workout template','Weekly plan']);
 await p.touchscreen.tap(310,320);
 await card.waitFor({state:'hidden'});
 assert(await original.evaluate(el=>el.isConnected));
 assert.equal(await draft.inputValue(),'Unfinished message');
 await plus.click();
 await p.keyboard.press('Escape');
 await card.waitFor({state:'hidden'});
 assert(await plus.evaluate(el=>el===document.activeElement));
 await plus.click();
 await p.getByRole('button',{name:'Web link'}).click();
 await p.locator('[data-message-url]').fill('https://example.org/preview');
 await p.getByRole('button',{name:'Add to message'}).click();
 await p.getByRole('button',{name:'Remove link'}).click();
 await plus.click();await card.getByText('Weekly plan').click();
 await p.getByText(/No weekly plans yet/).waitFor();
 await close();assert.equal(await draft.inputValue(),'Unfinished message');
 await p.evaluate(()=>WorkoutSplitLibrary.download('bench-strength'));
 await plus.click();await card.getByText('Workout template').click();
 await p.locator('.attachment-choice').first().click();
 await p.locator('[data-plan-message]').fill('Preview note');
 await p.getByRole('button',{name:'Add to preview'}).click();
 assert.equal(await draft.inputValue(),'Unfinished message');
 await p.locator('[data-action=share-local-card]').click();
 await p.getByText('Preview note').waitFor();await close();
 assert.equal(await records(),baseline);
 }
 await close();await close();
 await messageJess.first().click();
 await p.getByLabel('Message',{exact:true}).fill('Still at the gym?');
 await p.getByRole('button',{name:'Send',exact:true}).click();
 assert.equal(await p.locator('.message-entry p').innerText(),'Still at the gym?');
 await close();
 await avatar.click();
 await p.getByRole('button',{name:'Message',exact:true}).click();
 assert.equal(await p.locator('.message-entry p').innerText(),'Still at the gym?');
 await close();await back();
 await p.locator('[data-action=share-inbox]').click();
 await p.locator('.message-row').filter({hasText:'Jess'}).click();
 assert.equal(await p.locator('.message-entry p').innerText(),'Still at the gym?');
 await close();await close();
 const training=p.locator('[data-action=groups-person].training-contact').filter({hasText:'Jess'});
 const now=p.locator('[data-working-now]');
 assert(await now.getByRole('heading',{name:'Training now 3',exact:true}).isVisible());
 assert.deepEqual(await now.locator('.training-contact small').allTextContents(),['Revo Innaloo','Goodlife Malawa','Revo Scarborough']);
 assert.equal(await now.getByRole('img',{name:'Simulated workout'}).count(),3);
 const view=now.getByRole('button',{name:'View live workout',exact:true});
 assert.equal(await view.count(),1);
 const mayaId=await now.locator('.training-contact').filter({hasText:'Maya'}).getAttribute('data-id');
 await p.evaluate(id=>WorkoutSharing.handle('share-live-workout',{id}),mayaId);
 assert.equal(await p.getByRole('dialog').count(),0);
 await view.click();
 const workout=p.getByRole('dialog',{name:'Jess’s live workout (demo)'});
 assert(await workout.getByRole('heading',{name:'Step-ups'}).isVisible());
 const step=workout.locator('.exercise-card').filter({has:p.getByRole('heading',{name:'Step-ups'})});
 assert(await step.getByText('2 of 3 sets complete').isVisible());
 assert.equal(await workout.locator('.exercise-card').count(),4);
 assert.deepEqual(await step.locator('[data-partner-value]').allTextContents(),['6','12','12','10','12','10']);
 assert.deepEqual(await step.locator('.set-row.header > span').allTextContents(),['Set','Previous','kg','Reps','RIR','']);
 assert.equal(await workout.locator('.set-row.complete').count(),2);
 assert(await workout.locator('.editor-header h1').isVisible());
 assert.equal(await workout.locator('input,select,textarea,.exercise-card button').count(),0);
 assert(await workout.evaluate(el=>el.offsetHeight>=innerHeight*.89));
 await p.waitForFunction(()=>document.querySelector('[data-partner-meta] [role=timer]')?.textContent.trim());
 if(process.env.PARTNER_PREVIEW)await p.screenshot({path:process.env.PARTNER_PREVIEW});
 await close();assert(await view.evaluate(el=>el===document.activeElement));
 const demoClock=training.getByRole('timer',{name:'Simulated workout duration'});
 assert.match(await demoClock.innerText(),/^24:\d{2}$/);
 const sample=await demoClock.innerText();
 await p.waitForFunction(value=>document.querySelector('[data-demo-clock]').textContent!==value,sample);
 assert.equal(await view.innerText(),'View');
 for(const width of [320,390,430]){
  await p.setViewportSize({width,height:844});
  for(const contact of await now.locator('.training-contact').all()){
   const name=await contact.locator('strong').boundingBox(),gym=await contact.locator('small').boundingBox(),clock=await contact.getByRole('timer').boundingBox();
   assert(gym.x>=name.x+name.width&&gym.y<name.y+name.height&&name.y<gym.y+gym.height);
   const dot=await contact.getByRole('img',{name:'Simulated workout'}).boundingBox();
   assert(dot.width===dot.height&&dot.width>=7);
   assert(dot.x>=name.x+name.width-1&&dot.x-name.x-name.width<=5);
   assert(dot.y>=name.y&&dot.y+dot.height<=name.y+name.height&&dot.x+dot.width<=gym.x);
   assert(clock.x>=gym.x+gym.width);
  }
  const row=await training.boundingBox(),target=await view.boundingBox(),pill=await view.locator('span').boundingBox();
  const message=await view.locator('..').locator('.friend-message-button').boundingBox();
  const gym=await training.locator('small').boundingBox(),clock=await demoClock.boundingBox();
  assert(gym.x+gym.width<=target.x+1&&target.x+target.width<=clock.x+1);
  assert(clock.x+clock.width<=message.x+1);
  assert(await view.evaluate(el=>el.contains(document.elementFromPoint(
   el.getBoundingClientRect().x+el.offsetWidth/2,el.getBoundingClientRect().y+el.offsetHeight/2))));
  assert(Math.abs((target.y+target.height/2)-(row.y+row.height/2))<=2);
  assert(target.height>=44&&target.width>=44&&pill.height<target.height);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await p.setViewportSize({width:390,height:844});
 assert.equal(await p.locator('.friends-page [data-action=share-partner]').count(),0);
 assert(await p.locator('[data-working-now] + .friends-directory').isVisible());
 const partner=p.locator('#modal-root [data-action=share-partner]');
 const choosePartner=async id=>{
  await p.locator('.social-header [data-action=settings]').click();
  await p.locator('[data-action=settings-section][data-section=groups]').click();
  await partner.click();await p.locator('[data-training-partner]').selectOption(id);
  await p.locator('[data-action=share-partner-save]').click();
  await p.getByRole('dialog',{name:'Social Beta',exact:true}).waitFor();
  await p.locator('.settings-page [data-action=settings-close]').first().click();
  await p.locator('.settings-page').waitFor({state:'detached'});
 };
 const jessId=await training.getAttribute('data-id');
 await choosePartner(mayaId);assert.equal(await view.getAttribute('data-id'),mayaId);
 await view.click();assert(await p.getByRole('heading',{name:'Leg press'}).isVisible());await close();
 await choosePartner('');assert.equal(await view.count(),0);
 await choosePartner(jessId);
 await training.click();
 const profile=p.getByRole('dialog',{name:'Shared profile',exact:true});
 assert(await profile.getByText('Training now',{exact:false}).isVisible());
 assert(await profile.getByRole('heading',{name:'Jess',exact:true}).isVisible());
 assert(await profile.getByRole('heading',{name:'Groups in common'}).isVisible());
 assert.equal(await profile.getByRole('button',{name:'View full profile'}).count(),0);
 const panel=await profile.boundingBox(), grip=await profile.getByRole('button',{name:'Close sheet'}).boundingBox();
 assert(panel.y>0 && Math.abs(panel.y+panel.height-844)<2);
 assert(await profile.evaluate(el=>parseFloat(getComputedStyle(el).borderTopLeftRadius)>0 &&
  getComputedStyle(el.parentElement).backgroundColor==='rgba(0, 0, 0, 0.48)'));
 assert.doesNotMatch(await profile.innerText(),/Shared profile|Fictional profile|\bDone\b/i);
 const profileAvatar=await profile.locator('.profile-avatar-button').boundingBox();
 assert(profileAvatar.y>=grip.y+grip.height && profileAvatar.y-grip.y-grip.height<28);
 await close();
 assert(await training.evaluate(el=>el===document.activeElement));
 await training.click();
 await back();assert.equal(await profile.count(),0);assert(await training.evaluate(el=>el===document.activeElement));
 const row=p.locator('.friends-contacts .friend-open').filter({hasText:'Jess'});await row.evaluate(e=>e.scrollIntoView({block:'center'}));await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const listScroll=await p.evaluate(()=>scrollY);await row.click();await p.locator('.friend-profile-page').waitFor();assert.equal(await profile.count(),1);assert.equal(await p.locator('.friend-profile-name').innerText(),'Jess');
 assert.equal(await p.locator('.shared-profile-window .sheet-heading [data-action=profile-open], .shared-profile-window .sheet-heading [data-action=settings]').count(),0);
 assert.equal(await p.getByRole('heading',{name:'About',exact:true}).count(),0);
 assert.doesNotMatch(await p.locator('.friend-profile-page').innerText(),/Sessions shared with you|Training for longer trails/);
 assert(await p.getByRole('heading',{name:'Groups in common'}).isVisible());
 assert.equal(await p.locator('[data-action=privacy-open]').count(),0);assert(await p.locator('[data-action=share-options]').isVisible());await p.evaluate(()=>{const social=WorkoutGroupsStore.get(),id=WorkoutGroups.people(social).find(p=>p.name==='Jess').id;localStorage.setItem('workout.profileWidgets',JSON.stringify({['person:'+id]:{widgets:['activity-calendar','recent-history','profile-goals','core-overview']}}));});await back();await row.click();assert.equal(await p.locator('[data-profile-widget=recent-history] .profile-recent-row').count(),2);assert.equal(await p.locator('.profile-day.trained').count(),2);await p.screenshot({path:out+'/profile-top.png'});
 assert.match(await p.locator('[data-profile-widget=profile-goals]').innerText(),/Build our hiking habit/);assert.equal(await p.locator('[data-profile-widget=profile-goals] [data-action=groups-goal-edit]').count(),0);assert.equal(await p.locator('[data-action=groups-person-metrics]').count(),0);assert.equal(await p.locator('[data-profile-widget=core-overview] strong').first().innerText(),'2');
 await p.locator('.profile-day.trained').first().click();assert.equal(await p.locator('#modal-root .profile-recent-row').count(),1);await close();await p.getByRole('button',{name:'Previous month',exact:true}).click();assert.equal(await p.locator('.profile-day.trained').count(),0);await p.getByRole('button',{name:'This month',exact:true}).click();assert(await p.getByRole('button',{name:'Next month',exact:true}).isDisabled());
 // A profile opened from a post reply returns to that exact post and the previous profile.
 await p.locator('[data-profile-widget=recent-history] .profile-recent-row').filter({hasText:'Leg strength for the next trail'}).click();const reply=p.locator('.group-reply-author').filter({hasText:'Theo'}),draft=p.locator('#groups-reply-form textarea');
 await draft.fill('Unsent reply <3');await reply.click();
 const theo=p.getByRole('dialog',{name:'Shared profile',exact:true});
 assert(await theo.isVisible());await close();
 assert(await reply.evaluate(e=>e===document.activeElement));assert.equal(await draft.inputValue(),'Unsent reply <3');
 await reply.click();assert.equal(await p.locator('.friend-profile-name').innerText(),'Theo');assert.equal(await profile.count(),1);await back();assert(await p.locator('.group-snapshot').isVisible());assert.equal(await draft.inputValue(),'Unsent reply <3');assert(await reply.evaluate(e=>e===document.activeElement));await close();await p.locator('[data-profile-widget=recent-history]').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/profile-history.png'});
 await back();assert(Math.abs(await p.evaluate(()=>scrollY)-listScroll)<3,`List scroll expected ${listScroll}, got ${await p.evaluate(()=>scrollY)}`);assert(await row.evaluate(e=>e===document.activeElement));await row.click();
 // Original and personal images remain distinct, with explicit save/cancel and no export leakage.
 await photo();assert.equal(await p.locator('.contact-photo-choice').count(),2);assert(await p.locator('[data-mode=personal]').isDisabled());const image=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=700;c.height=300;const x=c.getContext('2d');x.fillStyle='#33aabb';x.fillRect(0,0,700,300);x.fillStyle='#e74466';x.fillRect(200,0,300,300);return c.toDataURL('image/png').split(',')[1]});await p.locator('[data-contact-photo-upload]').setInputFiles({name:'contact.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});await p.waitForFunction(()=>document.querySelector('[data-mode=personal] img')||document.querySelector('.avatar-upload-error'));assert.equal(await p.locator('.avatar-upload-error').count(),0);await close();assert.equal(await p.locator('.friend-profile-heading img').count(),0);
 await photo();await p.locator('[data-contact-photo-upload]').setInputFiles({name:'contact.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});await p.locator('[data-mode=personal] img').waitFor();await p.locator('[data-action=groups-person-photo-save]').click();await p.locator('.friend-profile-heading img').waitFor();const custom=await p.locator('.friend-profile-heading img').getAttribute('src');assert(custom.startsWith('data:image/jpeg;base64,'));assert.deepEqual(await p.locator('.friend-profile-heading img').evaluate(async e=>{await e.decode();return [e.naturalWidth,e.naturalHeight]}),[256,256]);assert.deepEqual(await p.evaluate(()=>WorkoutGroupsStore.backup().data),{...JSON.parse(social),demoPartnerId:jessId});assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutProfile.read())),own);
 // A second tab sees saved choices without changing shared records.
 const second=await context.newPage();second.on('pageerror',e=>errors.push(e.message));await second.goto('http://127.0.0.1:18871');await second.waitForFunction(()=>WorkoutGroupsStore.get()&&WorkoutStore.getState().initialized);await second.locator('[data-tab=groups]').click();await second.locator('.friends-contacts .friend-open').filter({hasText:'Jess'}).click();assert.equal(await second.locator('.friend-profile-heading img').getAttribute('src'),custom);
 await photo();await p.screenshot({path:out+'/photo-choices.png'});await p.locator('[data-mode=profile]').click();await p.locator('[data-action=groups-person-photo-save]').click();await p.locator('.shared-profile-window').waitFor();assert.equal(await p.locator('.friend-profile-heading img').count(),0);await second.waitForFunction(()=>!document.querySelector('.friend-profile-heading img'));await second.close();await photo();assert(await p.locator('[data-mode=personal] img').isVisible());await p.locator('[data-mode=personal]').click();await p.locator('[data-action=groups-person-photo-save]').click();await p.locator('.friend-profile-heading img').waitFor();
 await photo();await p.locator('[data-contact-photo-upload]').setInputFiles({name:'bad.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg/>')});await p.locator('.avatar-upload-error').waitFor();assert.equal(await p.locator('[data-mode=personal] img').getAttribute('src'),custom);await close();await photo();await p.locator('[data-action=groups-person-photo-remove]').click();await close();assert.equal(await p.locator('.friend-profile-heading img').getAttribute('src'),custom);
 // The choice is reflected in contacts and post authors, never in another person's identity.
 await back();assert.equal(await row.locator('img').getAttribute('src'),custom);assert.equal(await p.locator('.friends-contacts .friend-open').filter({hasText:'Ben'}).locator('img').count(),0);await p.locator('.social-section[data-view=activity]').click();await p.locator('.friend-activity-author').filter({hasText:'Jess'}).first().scrollIntoViewIfNeeded();assert.equal(await p.locator('.friend-activity-author').filter({hasText:'Jess'}).first().locator('img').getAttribute('src'),custom);await p.locator('.social-section[data-view=friends]').click();await row.click();
 // Theme/layout and safe-area checks apply to the page and photo chooser.
 for(const theme of ['graphite','midnight','performance','typewriter'])for(const width of [320,390,960]){await p.setViewportSize({width,height:844});await p.evaluate(v=>WorkoutAppearance.apply({...WorkoutPreferences.get(),...v,textSize:120,scheme:'light'}),{theme});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await photo();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await close();if(width===390){await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:out+'/profile-'+theme+'-large.png'});}}
 await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{WorkoutAppearance.apply(WorkoutPreferences.get());document.documentElement.style.setProperty('--safe-top','47px')});await p.evaluate(()=>scrollTo(0,250));assert((await profile.boundingBox()).y>=47);await p.evaluate(()=>document.documentElement.style.removeProperty('--safe-top'));
 // Removing/re-adding a friendship changes only that relationship; the shared profile remains read-only.
 await p.locator('[data-action=share-options]').click();await p.locator('[data-action=groups-friend-remove]').click();await p.locator('[data-action=groups-friend-add]').waitFor();await back();
 await p.locator('[data-action=groups-find-friends]').click();
 const candidate=p.locator('#modal-root .friend-open').filter({hasText:'Jess'});
 await candidate.click();assert(await profile.getByRole('heading',{name:'Jess',exact:true}).isVisible());await close();
 assert(await candidate.evaluate(el=>el===document.activeElement));
 await candidate.click();await back();
 assert(await candidate.evaluate(el=>el===document.activeElement));await close();
 await p.locator('[data-action=groups-section][data-view=activity]').click();
 const author=p.locator('.friend-activity-author').filter({hasText:'Jess'}).first();
 // Direct group member links remain available even without a friendship.
 await p.locator('[data-action=groups-section][data-view=groups]').click();
 await p.locator('.group-list-open').first().click();await p.locator('[data-action=groups-edit]').click();
 await p.locator('[data-action=groups-members]').click();
 const member=p.locator('.group-member-person').filter({hasText:'Jess'});
 await member.click();assert(await profile.isVisible());await close();assert(await member.evaluate(el=>el===document.activeElement));
 await member.click();
 await p.locator('[data-action=groups-friend-add]').click();await p.locator('[data-action=share-options]').waitFor();await back();assert(await member.evaluate(el=>el===document.activeElement));
 while(await p.locator('#modal-root .sheet').count())await close();
 await p.locator('[data-action=groups-back]').click();await p.locator('[data-action=groups-section][data-view=activity]').click();
 await author.click();assert(await profile.isVisible());await close();assert(await author.evaluate(el=>el===document.activeElement));
 await p.locator('[data-action=groups-section][data-view=friends]').click();
 await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get());await p.locator('[data-tab=groups]').click();await row.click();assert.equal(await p.locator('.friend-profile-heading img').getAttribute('src'),custom);assert.equal(await p.locator('[data-profile-widget=recent-history] .profile-recent-row').count(),2);assert.equal(await p.locator('[data-profile-widget=core-overview] strong').first().innerText(),'2');
 await photo();await p.locator('[data-action=groups-person-photo-remove]').click();await p.locator('[data-action=groups-person-photo-save]').click();await p.locator('.shared-profile-window').waitFor();assert.equal(await p.locator('.friend-profile-heading img').count(),0);await photo();assert(await p.locator('[data-mode=personal]').isDisabled());await close();
 assert.equal(await records(),baseline);assert.equal(writes,0);assert.deepEqual(errors,[]);fs.writeFileSync(out+'/verification.json',JSON.stringify({passed:true,sharedOnly:true,personalPhotoIsolated:true,workouts:2,themeWidthCases:12,offline:true,apiWrites:writes,errors},null,2));console.log('PASS full profiles, shared goals/calendar/totals/history, nested post/profile Back, contact return, personal image upload/crop/save/cancel/toggle/remove, export isolation, responsive themes/safe areas, offline, no workout/API changes/errors.');
 }finally{await browser?.close();server.kill();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
