// Exercise the assistant via the composer, then inspect the real library and logger.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'axo-guided-drafts-'));
 const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(tmp,'qa.db')]);
 let browser;
 try{
  const [line]=await once(server.stdout,'data'),url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser=await chromium.launch({channel:'chrome'});
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await ctx.newPage();
  const errors=[],remote=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().endsWith('/api/axo/chat'))remote.push(r.url());});
  p.setDefaultTimeout(7000);
  await p.goto(url);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  const axo=()=>p.locator('.bottom-nav [data-tab=axo]').click();
  const ask=async text=>{const box=p.locator('.ask-composer textarea');await box.fill(text);await box.press('Enter');};
  const card=p.locator('.axo-training-card').last();
  const sync=async()=>{await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().conflict);};
  await axo();await ask('Could you put together a plan to get stronger on Tuesdays and Thursdays?');
  await card.getByText('What would you like to get stronger at?').waitFor();
  for(const colorScheme of ['light','dark']){
   await p.emulateMedia({colorScheme});
   const colors=await p.locator('.ask-answer span').last().evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).color]);
   assert.deepEqual(colors,['rgb(36, 92, 148)','rgb(255, 255, 255)']);
  }
  await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await axo();
  // Hold the real download at its boundary so the live status is observable.
  await p.evaluate(()=>{
   const library=WorkoutSplitLibrary,download=library.download;
   library.download=async(...args)=>{
    library.download=download;
    await new Promise(resolve=>{window.releaseDownload=resolve;});
    return download(...args);
   };
  });
  await ask('My bench press, please.');
  const status=p.locator('[data-local-activity]');
  await status.getByText('Loading the Bench press specialization program…',{exact:true}).waitFor();
  assert.equal(await status.getAttribute('role'),'status');
  assert(!await p.evaluate(()=>localStorage.getItem('workout.askAxo.v1').includes('Loading the Bench press')));
  await p.evaluate(()=>releaseDownload());

  await card.getByRole('button',{name:'Save',exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>WorkoutStore.getState().weekly_plans.length),0);
  assert.match(await card.innerText(),/Bench heavy/);
  assert.equal(await status.count(),0);
  await card.locator('[data-day="3"]').click();
  assert.equal(await card.getByLabel('Workout for Thursday').locator('option:checked').innerText(),'Bench volume');
  await card.getByRole('button',{name:'Save',exact:true}).click();await card.getByRole('button',{name:'View plan'}).waitFor();await sync();
  const slots=await p.evaluate(()=>WorkoutStore.getState().weekly_plans[0].slots);
  assert.deepEqual(slots.map(s=>s.weekday),[1,3]);assert(slots.every(s=>s.template.exercises.every(e=>e.exercise_id&&e.sets.length)));
  assert.equal(await p.evaluate(()=>WorkoutStore.getState().templates.length),0);
  await ask('Give me a reusable template for general fitness');
  await card.getByRole('button',{name:'Start workout'}).click();await p.locator('.active-workout').waitFor();
  assert.equal(await p.evaluate(()=>WorkoutStore.getState().templates.length),0);
  const finishFixture=async()=>{await p.locator('[data-action=minimize-editor]').click();await p.evaluate(async()=>{
   const s=WorkoutStore.getState().sessions.find(x=>x.status==='active');await WorkoutStore.save('session',{...s,status:'completed',ended_at:new Date().toISOString()});
  });await sync();await axo();};
  await finishFixture();
  await card.getByRole('button',{name:'Save',exact:true}).click();await card.getByRole('button',{name:'View template'}).waitFor();
  await ask('Generate a template to build muscle');
  await card.getByRole('button',{name:'Save',exact:true}).click();await card.getByRole('button',{name:'View template'}).waitFor();await sync();
  await card.getByRole('button',{name:'Start workout'}).click();await p.locator('.active-workout').waitFor();
  assert(await p.evaluate(()=>WorkoutStore.getState().templates.some(t=>t.id===WorkoutStore.getState().sessions.find(s=>s.status==='active').template_id)));
  await finishFixture();
  await ctx.setOffline(true);
  await ask('Make me a session');await card.getByRole('button',{name:'General fitness'}).click();
  await card.getByRole('button',{name:'Start workout'}).click();await p.locator('.active-workout').waitFor();
  const data=await p.evaluate(()=>WorkoutStore.getState().sessions.filter(s=>s.status==='active'));
  assert.equal(data.length,1);assert(data[0].exercises.length>1);assert.equal(data[0].template_id,null);
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  console.log('Passed guided weekly plan, persisted clarification, goal-based template/save/start, offline session, local isolation and sent-message colors.');
 }finally{await browser?.close();server.kill();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
