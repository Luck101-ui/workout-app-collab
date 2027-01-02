/* Jess and all logged workouts live in a disposable browser profile and database. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'together-demo-'));
 const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'qa.db')],{cwd:path.resolve(__dirname,'..')});
 let browser;
 try{
  const origin=await new Promise((ok,no)=>{server.stdout.once('data',data=>ok(data.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0]));server.on('exit',()=>no(Error('Fixture server exited')));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const preview=async name=>{
   if(process.env.JAM_PREVIEW_DIR)await page.screenshot({path:path.join(process.env.JAM_PREVIEW_DIR,name+'.png')});
  };
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(9000);
  await page.addInitScript(()=>localStorage.setItem('workout.profile',JSON.stringify({name:'Luis'})));
  await page.goto(origin);
  await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&WorkoutGroupsStore.get()&&navigator.serviceWorker.controller);
  const click=async action=>page.locator('[data-action="'+action+'"]').first().click();
  await page.locator('[data-tab=groups]').click();
  await page.locator('[data-view=friends][data-action=groups-section]').click();
  await page.evaluate(()=>WorkoutGroupsStore.setDemoFriends(true,WorkoutStore.getState().sessions));
  const list=page.locator('[data-working-now]'),view=list.getByRole('button',{name:'View live workout'});
  await list.getByRole('heading',{name:'Training now 3'}).waitFor();
  assert.equal(await list.locator('[data-together-join]').count(),0);
  for(const width of [320,390]){
   await page.setViewportSize({width,height:844});
   await page.waitForFunction(()=>document.querySelector('[data-working-now] .training-detail-button')?.offsetWidth>=44&&document.documentElement.scrollWidth<=innerWidth);
  }
  await view.click();
  await page.getByRole('dialog').getByRole('button',{name:'Join workout with Jess'}).click();
  const sheet=page.getByRole('dialog',{name:'Train with Jess'});
  const choices=sheet.getByRole('checkbox');
  await sheet.getByRole('heading',{name:'Exercises to add'}).waitFor();
  assert.equal(await sheet.locator('p.sheet-note').count(),0);
  await sheet.getByRole('status').getByText('4 selected').waitFor();
  const full=sheet.getByRole('button',{name:'Join with 4 exercises'});
  assert.ok(await full.evaluate(el=>Math.abs(el.offsetWidth-el.parentElement.clientWidth+parseFloat(getComputedStyle(el.parentElement).paddingLeft)+parseFloat(getComputedStyle(el.parentElement).paddingRight))<2));
  await sheet.getByRole('button',{name:'Clear all'}).click();
  assert.equal(await choices.evaluateAll(nodes=>nodes.filter(n=>n.checked).length),0);
  await sheet.getByRole('status').getByText('0 selected').waitFor();
  const emptyJoin=sheet.getByRole('button',{name:'Join without exercises'});
  assert.ok(await emptyJoin.isEnabled());
  if(process.argv.includes('--empty-selection')){
   await emptyJoin.click();
   await page.locator('[data-together-header-line]').getByText('Jess',{exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active').exercises.length),0);
   console.log('PASS join without exercises');
   return;
  }
  await sheet.getByText('Bench Press (Barbell)',{exact:false}).first().click();
  await sheet.getByRole('button',{name:'Join with 1 exercise',exact:true}).waitFor();
  await sheet.getByRole('checkbox',{name:/Wrist Curl/}).check();
  await sheet.getByRole('checkbox',{name:/Lat Pulldown/}).check();
  const ordering=process.argv.includes('--program-order');
  if(!ordering)await sheet.getByRole('checkbox',{name:/Wrist Curl/}).uncheck();
  await sheet.getByRole('button',{name:ordering?'Join with 3 exercises':'Join with 2 exercises',exact:true}).click();
  await page.locator('[data-together-header-line]').getByText('Jess',{exact:true}).waitFor();
  const date=page.locator('.active-workout .editor-date');
  assert((await date.innerText()).trim());
  assert.doesNotMatch(await date.innerText(),/participants?/i);
  const program=['ex-step-up-dumbbell','ex-bench-press-barbell','ex-wrist-curl-dumbbell','ex-lat-pulldown'];
  const displayed=()=>page.locator('[data-together-list] .exercise-title').evaluateAll(nodes=>nodes.map(n=>n.dataset.id));
  assert.deepEqual(await displayed(),program);
  if(ordering){
   const step=page.locator('[data-exercise-card]').filter({has:page.locator('.exercise-title[data-id=ex-step-up-dumbbell]')});
   const join=step.locator('[data-action=share-together-participate]'),exit=step.locator('[data-action=share-together-exit]');
   assert.equal(await step.locator('.set-table').count(),0);
   await page.emulateMedia({reducedMotion:'no-preference'});
   await page.evaluate(()=>{
    window.moves=[];
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(frames,opts){
     const anim=animate.call(this,frames,opts);
     if(opts?.id?.startsWith('membership-')){
      moves.push(opts.id);
      anim.pause();anim.currentTime=100;
     }
     return anim;
    };
   });
   async function geometry(){
    return step.evaluate(card=>({top:card.getBoundingClientRect().top,height:card.getBoundingClientRect().height,
     peer:card.querySelector('[data-person=view]').getBoundingClientRect().width,
     next:document.querySelector('[data-exercise-card]:has(.exercise-title[data-id=ex-bench-press-barbell])').getBoundingClientRect().top}));
   }
   const finishMotion=async()=>{
    await page.evaluate(()=>document.getAnimations().filter(a=>a.id?.startsWith('membership-')).forEach(a=>a.finish()));
    await page.waitForFunction(()=>!document.querySelector('[data-membership-motion]'));
   };
   await step.scrollIntoViewIfNeeded();
   const folded=await geometry();
   await join.click();
   await step.locator('[data-together-people][data-joined]').waitFor();
   await page.waitForFunction(()=>document.getAnimations().some(a=>a.id==='membership-height'));
   const middle=await geometry();await finishMotion();
   const open=await geometry();
   assert(folded.height<middle.height&&middle.height<open.height);
   assert(folded.peer>middle.peer&&middle.peer>open.peer);
   assert(Math.abs(middle.top-open.top)<2);
   assert(middle.next-middle.top<open.next-open.top);
   assert.deepEqual(await displayed(),program);
   assert.deepEqual(await page.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active').exercises.map(e=>e.exercise_id)),program);
   await exit.click();
   await step.locator('[data-person=view][aria-expanded=false]').waitFor();
   const closing=await geometry();await finishMotion();
   assert(closing.height>folded.height&&closing.height<open.height);
   assert(closing.peer<folded.peer&&closing.peer>open.peer);
   assert.deepEqual(await displayed(),program);
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.evaluate(()=>moves.length=0);
   await join.click();await exit.waitFor();await exit.click();await join.waitFor();
   assert.equal(await page.evaluate(()=>moves.length),0);
   await page.reload();await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized);
   if(!await page.locator('.editor').isVisible())await click('resume');
   await join.waitFor();assert.deepEqual(await displayed(),program);
   assert.equal(await step.locator('.set-table').count(),0);
   assert.deepEqual(errors,[]);
   console.log('PASS original program order, persisted rejoin, reload, measured mid-transition geometry and Reduce Motion');
   return;
  }
  await page.getByRole('button',{name:'Join Jam'}).click();
  const invite=page.getByLabel('Jam invite link');
  await invite.fill('https://example.org/invite');
  await click('share-together-jam-save');
  await page.getByRole('status').filter({hasText:'Use the invite link'}).waitFor();
  const sample='https://spotify.link/exampleJam';
  await invite.fill(sample);await click('share-together-jam-save');
  const joinLink=page.getByRole('link',{name:'Open Jam'});
  await joinLink.waitFor();
  assert.equal(await joinLink.getAttribute('href'),sample);
  assert.equal(await joinLink.getAttribute('target'),'_blank');
  await preview('jam-workout');
  const session=()=>page.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active'));
  const started=await session();assert.equal(started.exercises.length,2);
  assert(started.exercises.every(ex=>ex.sets.every(set=>!set.completed)));
  const bench=page.locator('[data-exercise-card]').filter({hasText:'Bench Press (Barbell)'}),lat=page.locator('[data-exercise-card]').filter({hasText:'Lat Pulldown'});
  const skipped=page.locator('[data-together-drafts] [data-collapsed-exercise]');
  assert.equal(await skipped.count(),2);
  assert.equal(await skipped.locator('.set-table').count(),0);
  await skipped.first().locator('[data-person=view]').click();
  await page.locator('[data-together-drafts] [data-partner-sets]').waitFor();
  await page.locator('[data-together-drafts] [aria-expanded=true]').click();
  const load=bench.locator('input[data-set-field=weight]').first();
  await load.fill('60');await load.dispatchEvent('change');
  await bench.locator('[data-action=toggle-set]').first().click();
  await page.waitForFunction(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active')?.exercises[0].sets[0].completed);
  await page.clock.install();
  await page.clock.fastForward(41000);
  assert.equal(await page.locator('.editor-name-input').inputValue(),'Partner workout');
  assert(!await page.locator('[data-together-header]').innerText().then(value=>value.includes('Demo')));
  await page.setViewportSize({width:320,height:740});
  await page.evaluate(()=>{localStorage.setItem('workout.profile',JSON.stringify({name:'Alexandria Longname'}));WorkoutTogether.update();});
  const mine=bench.locator('[data-person=self]');
  assert.equal(await mine.locator('[data-person-name]').innerText(),'You');
  assert(await mine.evaluate(el=>el.scrollWidth<=el.clientWidth));
  assert(await bench.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await page.evaluate(()=>{localStorage.setItem('workout.profile',JSON.stringify({name:'Luis'}));WorkoutTogether.update();});
  await page.setViewportSize({width:390,height:844});
  await bench.locator('[data-person=view]').click();
  await bench.locator('[data-partner-sets]').waitFor();
  assert.equal(await bench.locator('input,[data-action=add-set],[data-action=toggle-set]').count(),0);
  await bench.locator('[data-partner-sets] .complete').first().waitFor();
  assert.match(await bench.locator('[data-partner-sets]').innerText(),/65/);
  assert.equal(await lat.locator('[data-person=self]').getAttribute('aria-pressed'),'true');
  await bench.locator('[data-person=self]').click();
  assert.equal(await load.inputValue(),'60');
  assert.equal(await bench.locator('[data-person=self] [data-progress] i').count(),3);
  // Zero checked rows keeps the preview. The partner and progress segments
  // occupy identical coordinates on either side of the membership change.
  const positions=card=>card.locator('[data-person=view]').evaluate(el=>{
   const rail=el.closest('[data-together-people]').getBoundingClientRect();
   return [el,...el.querySelectorAll('.person-avatar,[data-person-name],[data-progress],i')].map(node=>{
    const rect=node.getBoundingClientRect();
    return [rect.left-rail.left,rect.top-rail.top,rect.width,rect.height];
   });
  });
  const plus=card=>card.locator('[data-action=share-together-participate]');
  for(const width of [320,390,430]){
   await page.setViewportSize({width,height:844});
   const before=await positions(lat);
   await lat.locator('[data-action=share-together-exit]').click();
   await plus(lat).waitFor();
   assert((await positions(lat))[0][2]>before[0][2]*1.8);
   assert.equal(await lat.locator('.set-table,[data-action=add-set]').count(),0);
   assert.equal(await lat.locator('.exercise-tools button').first().innerText(),'+ Join');
   await lat.locator('[data-person=view] .person-avatar').evaluate(node=>{
    const r=node.getBoundingClientRect();
    if(document.elementFromPoint(r.left+2,r.top+r.height/2)?.closest('[data-person]')?.dataset.person!=='view')throw Error('Avatar is obstructed');
   });
   await plus(lat).click();
   await lat.locator('[data-person=self]').waitFor();
   assert.deepEqual(await positions(lat),before);
  }
  await page.setViewportSize({width:390,height:844});
  const exit=bench.locator('[data-action=share-together-exit]');
  const unfinished=bench.locator('input[data-set-field=weight]').nth(1);
  await unfinished.fill('62');
  await unfinished.dispatchEvent('change');
  const original=await positions(bench);
  await exit.click();
  await bench.locator('[data-action=share-together-participate]').waitFor();
  assert.equal(await page.getByRole('dialog',{name:'Skip exercise?'}).count(),0);
  assert.equal(await bench.locator('[data-person=self]').count(),0);
  assert((await positions(bench))[0][2]>original[0][2]*1.8);
  if(process.env.QA_OUT)await bench.screenshot({path:path.join(process.env.QA_OUT,'left-checked.png')});
  assert.equal(await bench.locator('.set-entry').count(),0);
  assert.equal(await bench.locator('[data-action=add-set]').count(),0);
  assert.equal(await bench.locator('.set-check').count(),0);
  await bench.locator('[data-person=view]').click();
  await bench.locator('[data-partner-sets]').waitFor();
  assert.equal(await bench.locator('[data-partner-sets] .set-row:not(.header)').count(),3);
  if(process.env.QA_OUT)await bench.screenshot({path:path.join(process.env.QA_OUT,'left-view.png')});
  await bench.locator('[data-person=view]').click();
  await bench.locator('[data-person=view][aria-expanded=false]').waitFor();
  await bench.locator('[data-action=share-together-participate]').click();
  await bench.locator('[data-person=self] [data-progress] [data-done]').waitFor();
  assert.equal(await bench.locator('.set-entry').count(),3);
  assert.equal(await unfinished.inputValue(),'62');assert.equal(await load.inputValue(),'60');
  await bench.locator('[data-action=set-options]').nth(1).click();
  await page.locator('[data-action=set-type][data-type=warmup]').click();
  await bench.locator('.set-number.warmup').waitFor();
  assert.deepEqual(await bench.locator('.set-number').allTextContents(),['1','W','2']);
  assert.equal(await bench.locator('[data-person=self] [data-progress] i').count(),2);
  await bench.locator('[data-action=set-options]').nth(2).click();
  await page.locator('[data-action=set-type][data-type=warmup]').click();
  await bench.locator('[data-person=self] [data-finished]').waitFor();
  await bench.locator('[data-action=add-set]').click();
  await bench.locator('.set-entry').nth(3).waitFor();
  if(await bench.locator('.set-number').last().innerText()==='W'){
   await bench.locator('[data-action=set-options]').last().click();
   await page.locator('[data-action=set-type][data-type=warmup]').click();
  }
  await bench.locator('[data-person=self] [data-progress] i').nth(1).waitFor();
  assert.equal(await bench.locator('[data-person=self] [data-finished]').count(),0);
  await bench.locator('[data-action=toggle-set]').nth(1).click();
  await bench.locator('.complete .set-number.warmup').waitFor();
  await exit.click();
  await plus(bench).waitFor();
  assert.deepEqual(await bench.locator('.set-number').allTextContents(),[]);
  await click('add-exercises');
  await page.locator('[data-search="picker"]').fill('Leg Press');
  await page.locator('[data-action=pick-exercise][data-id="ex-leg-press"]').first().click();
  await click('add-picked');
  const draft=page.locator('[data-together-drafts] .exercise-card').filter({hasText:'Leg Press'});
  await draft.locator('[data-action=share-together-participate]').waitFor();
  assert.equal(await draft.locator('[data-person]').count(),0);
  await page.waitForFunction(()=>document.querySelectorAll('[data-together-drafts] .set-entry').length===1);
  await draft.locator('[data-set-field=weight]').fill('95');
  await draft.locator('[data-set-field=reps]').fill('10');
  await draft.locator('[data-action=add-set]').click();
  assert.equal((await session()).exercises.length,2);
  assert(await draft.locator('[data-action=toggle-set]').first().isDisabled());
  if(process.env.TOGETHER_PREVIEW)await page.screenshot({path:process.env.TOGETHER_PREVIEW});
  await page.evaluate(()=>localStorage.setItem('workout.settings',JSON.stringify({...JSON.parse(localStorage.getItem('workout.settings')||'{}'),restTimer:false})));
  await page.reload();await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized);
  if(!await page.locator('.editor').isVisible())await click('resume');
  await page.locator('[data-together-header-line]').getByText('Jess',{exact:true}).waitFor();
  assert.equal(await draft.locator('[data-set-field=weight]').first().inputValue(),'95');
  assert.deepEqual(await bench.locator('.set-number').allTextContents(),[]);
  assert.equal(await bench.locator('.rest-divider,[data-countdown]').count(),0);
  await bench.locator('[data-person=view]').click();
  await bench.locator('[data-view-only]').waitFor();
  assert.equal(await bench.locator('[data-read-rest],[data-countdown]').count(),0);
  await joinLink.waitFor();
  await click('editor-options');await click('share-together-end');await page.getByRole('button',{name:'Leave session'}).click();
  await page.locator('[data-together-header-line]').waitFor({state:'detached'});
  await page.getByRole('button',{name:'Add Spotify Jam'}).click();
  assert.equal(await invite.inputValue(),'');
  await preview('jam-setup');
  // Exercise the user-initiated clipboard and platform share paths without opening Spotify.
  await page.evaluate(()=>{
   Object.defineProperty(navigator.clipboard,'readText',{value:async()=>'https://open.spotify.com/socialsession/sample'});
   Object.defineProperty(navigator,'share',{value:async({url})=>{window.fixtureShared=url;}});
  });
  await page.getByRole('button',{name:'Paste Jam link'}).click();
  await page.getByRole('button',{name:'Jam link added'}).click();
  assert.equal(await invite.inputValue(),'https://open.spotify.com/socialsession/sample');
  await click('share-together-jam-share');
  assert.equal(await page.evaluate(()=>window.fixtureShared),'https://open.spotify.com/socialsession/sample');
  await click('share-together-jam-remove');
  await page.getByRole('button',{name:'Add Spotify Jam'}).waitFor();
  const after=await session();assert.equal(after.id,started.id);assert.equal(after.exercises[0].sets[0].weight,60);
  assert(after.exercises[0].sets[0].completed);assert.equal(await page.locator('[data-together-header-line]').count(),0);
  assert.equal(after.exercises.length,3);
  assert.equal(after.exercises[0].sets.length,4);
  assert.equal(after.exercises[2].sets[0].weight,95);
  assert.equal(after.exercises[2].sets.length,2);
  assert.equal(await page.locator('[data-together-people]').count(),0);
  assert.equal(await page.locator('.editor-name-input').inputValue(),started.name);
  assert.deepEqual(errors,[]);
  console.log('PASS Jess join, selected exercises, personal logging, inline view, draft planning, resume and leave.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
