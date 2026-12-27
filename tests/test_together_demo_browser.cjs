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
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(9000);
  await page.goto(origin);
  await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&WorkoutGroupsStore.get()&&navigator.serviceWorker.controller);
  const click=async action=>page.locator('[data-action="'+action+'"]').first().click();
  await page.locator('[data-tab=groups]').click();
  await page.locator('[data-view=friends][data-action=groups-section]').click();
  await click('groups-find-friends');await click('groups-demo-friends');
  const list=page.locator('[data-working-now]'),view=list.getByRole('button',{name:'View live workout'});
  await list.getByRole('heading',{name:'Working out now 3'}).waitFor();
  assert.equal(await list.locator('[data-together-join]').count(),0);
  for(const width of [320,390]){
   await page.setViewportSize({width,height:844});
   await page.waitForFunction(()=>document.querySelector('[data-working-now] .training-detail-button')?.offsetWidth>=44&&document.documentElement.scrollWidth<=innerWidth);
  }
  await view.click();
  await page.getByRole('dialog').getByRole('button',{name:'Join workout with Jess'}).click();
  const sheet=page.getByRole('dialog',{name:'Train with Jess'});
  await sheet.getByRole('checkbox',{name:/Step-ups/}).uncheck();
  await sheet.getByRole('checkbox',{name:/Wrist Curl/}).uncheck();
  await sheet.getByRole('button',{name:'Join workout',exact:true}).click();
  await page.getByText('Training with Jess · Demo').waitFor();
  const session=()=>page.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active'));
  const started=await session();assert.equal(started.exercises.length,2);
  assert(started.exercises.every(ex=>ex.sets.every(set=>!set.completed)));
  const bench=page.locator('[data-exercise-card]').first(),lat=page.locator('[data-exercise-card]').last();
  const load=bench.locator('input[data-set-field=weight]').first();
  await load.fill('60');await load.dispatchEvent('change');
  await bench.locator('[data-action=toggle-set]').first().click();
  await page.waitForFunction(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active')?.exercises[0].sets[0].completed);
  await page.clock.install();
  await page.clock.fastForward(41000);
  await bench.getByText('Jess logged set 1').waitFor();
  assert.match(await bench.locator('[data-together-strip]').innerText(),/65 kg × 8 · 2 RIR/);
  if(process.env.TOGETHER_PREVIEW)await page.screenshot({path:process.env.TOGETHER_PREVIEW});
  await bench.locator('[data-action=exercise-options]').click();await page.getByRole('button',{name:'Do separately'}).click();
  assert.equal(await bench.locator('[data-together-cue]').count(),0);
  await bench.locator('[data-action=exercise-options]').click();await page.getByRole('button',{name:'Do together'}).click();
  await lat.getByRole('button',{name:'I’m ready'}).click();
  await lat.getByText(/Both ready/).waitFor();
  await bench.locator('[data-action=share-together-sets]').click();
  await page.getByRole('dialog',{name:'Jess’s sets'}).getByText(/65 kg/).first().waitFor();
  await page.getByRole('button',{name:'Close sheet',exact:true}).click();
  await page.reload();await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized);
  if(!await page.locator('.editor').isVisible())await click('resume');
  await page.getByText('Training with Jess · Demo').waitFor();
  await click('share-together-end');await page.getByRole('button',{name:'Leave session'}).click();
  const after=await session();assert.equal(after.id,started.id);assert.equal(after.exercises[0].sets[0].weight,60);
  assert(after.exercises[0].sets[0].completed);assert.equal(await page.locator('[data-together-header-line]').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS Jess join, selected exercises, personal logging, split, re-pair, rendezvous, partner history, resume and leave.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
