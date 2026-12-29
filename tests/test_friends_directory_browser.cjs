/* Activity, contacts and group navigation against disposable local data. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/social-activity-'),out=process.env.QA_OUT||tmp;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18863','--db',tmp+'/qa.db']);let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),p=await context.newPage(),errors=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));let writes=0;
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,theme:'graphite',scheme:'dark',anatomy:false,coreDashboard:true}));});
  await p.route('**/api/**',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes++;return r.abort();}return r.continue()});
  await p.goto('http://127.0.0.1:18863');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get()&&navigator.serviceWorker.controller);
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))),choose=async view=>{await p.locator(`.social-sections [data-view=${view}]`).click();await settle();},close=()=>p.locator('#modal-root [data-action=close-modal]').last().click();
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','exercises'].map(k=>WorkoutStore.getState()[k]))),baseline=await records();
  await p.locator('[data-tab=groups]').click();assert.equal(await p.locator('.social-section[aria-current=page]').innerText(),'Activity');assert.match(await p.locator('.activity-empty').innerText(),/No shared workouts yet/);
  assert.deepEqual(await p.locator('.social-section').allTextContents(),['Activity','Friends','Groups']);
  const emptyCard=p.locator('.social-empty-card');
  const activityBox=await emptyCard.boundingBox();
  for(const view of ['friends','groups']){
   await choose(view);
   const box=await emptyCard.boundingBox();
   assert.equal(box.x,activityBox.x);assert.equal(box.width,activityBox.width);assert.equal(box.y,activityBox.y);
   assert.equal(await emptyCard.locator('.primary').count(),1);
  }
  await emptyCard.getByRole('button',{name:'Archived groups'}).click();
  assert(await p.getByText('No archived groups',{exact:true}).isVisible());
  await p.getByRole('button',{name:'Back to active groups'}).click();
  await emptyCard.getByRole('button',{name:'Create a group'}).click();
  assert(await p.locator('#groups-group-form').isVisible());await close();
  await choose('friends');assert.equal(await p.locator('.friends-activity,.friend-activity-card').count(),0);assert.equal(await p.locator('.friends-letter-index [data-letter]').count(),0);assert.match(await p.locator('.friends-directory').innerText(),/No friends yet/);
  await p.locator('.friends-directory [data-action=groups-find-friends]').click();await p.locator('[data-action=groups-demo-friends]').click();await p.waitForFunction(()=>document.querySelectorAll('.friends-contacts .friend-open').length===9);
  await choose('activity');await p.locator('.friend-activity-card').first().waitFor();
  const total=await p.evaluate(()=>WorkoutGroups.activityFeed(WorkoutGroupsStore.get()).length);assert(total>0);assert.equal(await p.locator('.friend-activity-card').count(),total);assert.equal(await p.locator('.activity-feed .friend-training-status').count(),total);assert.equal(await p.locator('.friends-activity-rail').count(),0);
  for(const row of await p.locator('.friend-activity-author').all()){
   const text=await row.innerText();assert.equal(await row.locator('.friend-training-status').innerText(),/Jess|Maya|Theo/.test(text)?'Training':'');
  }
  const cards=p.locator('.friend-activity-card'),workout=cards.first();assert.deepEqual(await workout.locator('.activity-stats dt').allTextContents(),['Time','Volume','Records','Avg BPM']);assert.match(await workout.locator('.activity-stats dd').last().textContent(),/Not shared/);assert.match(await workout.locator('.friend-activity-exercises').innerText(),/Squat|Row|Step/);
  const markers=cards.locator('.activity-exercise-tile');
  assert.equal(await markers.count(),await cards.locator('.activity-exercise').count());
  assert(await markers.evaluateAll(nodes=>nodes.length>0&&nodes.every(node=>{
   const box=node.getBoundingClientRect();
   return node.textContent.trim().length>0&&node.getAttribute('aria-hidden')==='true'&&box.width===36&&box.height===36&&getComputedStyle(node).borderRadius==='50%';
  })));
  const timestamps=await cards.locator('time').evaluateAll(es=>es.map(e=>Date.parse(e.dateTime)));assert(timestamps.every((t,i)=>!i||timestamps[i-1]>=t));
  const noPR=await p.evaluate(()=>{const s=WorkoutGroupsStore.get();return s.posts.find(p=>p.kind==='workout'&&!p.snapshot.records.length)?.id;});assert(noPR);assert.equal(await p.locator(`[data-activity="${noPR}"] .activity-record`).count(),0);assert.equal(await p.locator('.activity-record').count(),0);assert((await cards.locator('.activity-stats div:nth-child(3) dd').allTextContents()).some(text=>Number(text)>0));
  await workout.locator('.friend-activity-open').click();assert.equal(await p.locator('#groups-reply-form').count(),0);assert(await p.locator('.history-summary-sheet').isVisible());assert.match(await p.locator('.history-summary-sheet').innerText(),/8|10/);await close();assert(await workout.locator('.friend-activity-open').evaluate(e=>e===document.activeElement));
  // The author opens the existing shared profile and Back retains the feed position.
  const author=cards.last().locator('.friend-activity-author');await author.scrollIntoViewIfNeeded();const scroll=await p.evaluate(()=>scrollY);await author.click();await p.locator('.friend-profile').waitFor();assert.equal(await p.locator('.friend-profile-heading [data-training-status]').count(),0);await p.locator('[data-action=groups-person-back]').click();assert(Math.abs((await p.evaluate(()=>scrollY))-scroll)<3);assert(await author.evaluate(e=>e===document.activeElement));
  // More than 100 entries remain reachable, and unsafe text remains text.
  await p.evaluate(async()=>{const b=WorkoutGroupsStore.backup(),s=b.data,w=s.posts.find(p=>p.kind==='workout');for(let i=0;i<105;i++){const p=structuredClone(w);p.id='activity-qa-'+i;p.createdAt=new Date(Date.parse(w.createdAt)-(i+10)*86400000).toISOString();p.snapshot.sessionId='activity-session-'+i;p.snapshot.startedAt=new Date(Date.parse(w.snapshot.startedAt)-(i+10)*86400000).toISOString();p.title=i===0?'<img src=x onerror=alert(1)>':`Older workout ${i}`;s.posts.push(p);}await WorkoutGroupsStore.restore(b);});
  const socialBaseline=await p.evaluate(()=>JSON.stringify(WorkoutGroupsStore.get()));
  // Restored posts wait behind New posts. Older, already seen cards have a separate page limit.
  await p.locator('[data-action=groups-activity-new]').click();
  const fresh=p.locator('.activity-feed:not(.activity-history) .friend-activity-card'),more=p.locator('[data-action=groups-activity-more]');
  assert.equal(await fresh.count(),20);
  // Activate without scrolling into the automatic loading zone.
  await more.evaluate(el=>el.click());assert.equal(await fresh.count(),40);
  while(await more.count())await more.evaluate(el=>el.click());
  assert(await cards.count()>100);assert.equal(await cards.locator('img[src=x]').count(),0);assert(await p.getByText('<img src=x onerror=alert(1)>',{exact:true}).isVisible());
  await choose('friends');const search=p.getByRole('searchbox',{name:'Search friends'});await search.fill('je');assert.equal(await p.locator('.friends-contacts .friend-open').count(),1);assert.match(await p.locator('.friends-contacts .friend-identity strong').innerText(),/Jess/);assert(await search.evaluate(e=>e===document.activeElement));await search.fill('unknown');assert.match(await p.locator('.friends-directory-results').innerText(),/No friends found/);await search.fill('');
  const j=p.locator('.friends-contacts .friend-open').filter({hasText:'Jess'});await j.click();await p.locator('.friend-profile').waitFor();assert.equal(await p.locator('.friend-profile-heading [data-training-status]').count(),0);await p.locator('[data-action=groups-person-back]').click();assert(await j.evaluate(e=>e===document.activeElement));
  assert.equal(await p.locator('.friends-directory .friend-message-button,.friends-directory .friends-letter-index').count(),0);
  const shortList=await p.evaluate(()=>WorkoutGroupsStore.backup());
  await p.evaluate(async()=>{const backup=WorkoutGroupsStore.backup();for(let i=0;i<15;i++){const id='qa-contact-'+i;backup.data.contacts.push({id,name:'Extra '+i});backup.data.friends.push(id);}await WorkoutGroupsStore.restore(backup);});
  await p.getByRole('button',{name:'Jump to Z',exact:true}).click();assert((await p.locator('#friends-letter-Z').boundingBox()).y>=59);await p.getByRole('button',{name:'Jump to A',exact:true}).click();assert(Math.abs((await p.locator('#friends-letter-A').boundingBox()).y-(await p.locator('.social-header').boundingBox()).height)<2);
  await p.getByRole('button',{name:'Jump to A',exact:true}).focus();await p.keyboard.press('End');assert.equal(await p.evaluate(()=>document.activeElement.dataset.letter),'Z');await p.keyboard.press('Home');assert.equal(await p.evaluate(()=>document.activeElement.dataset.letter),'A');
  await p.evaluate(backup=>WorkoutGroupsStore.restore(backup),shortList);
  await choose('groups');await p.locator('.group-list-open').first().click();await p.locator('.group-forum').waitFor();await p.screenshot({path:out+'/group-feed.png'});assert.equal(await p.locator('.social-sections').count(),0);await p.locator('[data-action=groups-back]').click();await choose('activity');
  // A single title-navigation row replaces the former dropdown and duplicated controls.
  assert.equal(await p.locator('#social-view-menu,[data-social-trigger]').count(),0);assert.equal(await p.locator('.social-sections').count(),1);
  await p.locator('.social-header [data-action=settings]').click();await p.locator('[data-action=settings-screen-help]').click();await p.locator('.social-section[data-view=friends]').click();await p.locator('#element-help-dialog').waitFor();assert.equal(await p.locator('.social-section[aria-current=page]').innerText(),'Activity');await p.locator('[data-help-close]').first().click();await p.locator('[data-help-done]').click();
  let layouts=0;
  for(const scheme of ['light','dark'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(v=>{const prefs={...WorkoutPreferences.get(),...v,textSize:120};localStorage.setItem('workout.settings',JSON.stringify(prefs));WorkoutAppearance.apply(prefs);},{scheme});
   for(const view of ['activity','friends','groups']){await choose(view);assert.equal(await p.locator('.social-header .header-leading button[data-action=share-inbox]').count(),1);if(width===390){await p.evaluate(()=>scrollTo(0,0));await settle();await p.screenshot({path:out+`/${view}-${width}-${scheme}.png`});}assert.equal(await p.locator('html').getAttribute('data-color-scheme'),scheme);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert(await p.locator('.social-section').evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44)));layouts++;}
   await choose('activity');
   const stats=p.locator('.activity-stats').filter({hasText:'3,220 kg'}).first();
   const values=await stats.locator('dd').evaluateAll(items=>items.map(item=>{
    const range=document.createRange();range.selectNodeContents(item.querySelector('span'));
    return {top:item.parentElement.offsetTop,lines:range.getClientRects().length};
   }));
   assert.equal(values.length,4);assert(values.every(v=>v.top===values[0].top));assert.equal(values[1].lines,1);
   await p.screenshot({path:out+`/activity-${width}-${scheme}.png`});
  }
  for(const theme of ['midnight','performance','typewriter','axo']){await p.setViewportSize({width:320,height:844});await p.evaluate(theme=>{const prefs={...WorkoutPreferences.get(),theme,scheme:'light',textSize:120};localStorage.setItem('workout.settings',JSON.stringify(prefs));WorkoutAppearance.apply(prefs);},theme);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutGroupsStore.get())),socialBaseline);
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply(WorkoutPreferences.get()));await choose('activity');await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get());await p.locator('[data-tab=groups]').click();assert.equal(await p.locator('.social-section[aria-current=page]').innerText(),'Activity');assert.equal(await fresh.count(),20);await cards.first().locator('.friend-activity-open').click();assert(await p.locator('.history-summary-sheet').isVisible());await close();
  await choose('friends');await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-tab=groups]').click();assert.equal(await p.locator('.social-section[aria-current=page]').innerText(),'Friends');await choose('activity');
  await p.evaluate(async()=>{const s=WorkoutGroupsStore.get();await WorkoutGroupsStore.command('friend-remove',{id:s.members.find(m=>m.name==='Jess').userId});});assert(await p.locator('.friend-activity-author').filter({hasText:'Jess'}).count()>0);
  await p.evaluate(async()=>{const b=WorkoutGroupsStore.backup();b.data.groups.forEach(g=>g.archived=true);await WorkoutGroupsStore.restore(b);});assert.match(await p.locator('.activity-empty').innerText(),/No shared workouts yet/);
  assert.equal(await records(),baseline);assert.equal(writes,0);assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/verification.json',JSON.stringify({passed:true,layouts,paginationBeyond100:true,offline:true,workoutDetails:true,profileReturn:true,friendAndGroupFiltering:true,apiWrites:writes,pageErrors:errors},null,2));console.log('PASS Activity/Friends/Groups, completed workouts and PRs, chronological feed, pagination beyond 100, detail/profile return, contacts, Help, 24 layouts, offline and preserved data.');
 }finally{await browser?.close();server.kill('SIGKILL');fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
