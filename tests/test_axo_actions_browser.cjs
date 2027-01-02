// Exercise the six local functions through chat with disposable personal records.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'axo-actions-'));
 const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(tmp,'qa.db')]);
 let browser;
 try{
  const [line]=await once(server.stdout,'data'),url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser=await chromium.launch({channel:'chrome'});
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Australia/Perth'});
  const page=await ctx.newPage(),errors=[],remote=[];
  page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/axo/chat',route=>{remote.push(route.request().postData());return route.fulfill({json:{reply:'General reply'}});});
  await page.clock.setFixedTime(new Date('2027-01-08T12:00:00+08:00'));
  await page.goto(url);await page.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get()&&navigator.serviceWorker.controller);
  await page.evaluate(async()=>{
   const store=WorkoutStore,state=store.getState(),bench=state.exercises.find(e=>e.id==='ex-bench-press-barbell');
   const db=state.exercises.find(e=>e.id==='ex-bench-press-dumbbell');
   const ex=(e,id,weight,reps,stamp)=>({id,exercise_id:e.id,name:e.name,measurement:e.measurement,category:e.category,body_part:e.body_part,notes:'',rest_seconds:90,sets:[{id:id+'-1',type:'normal',reps,weight,completed:!!stamp,completed_at:stamp}]});
   const tpl={id:'qa-push',name:'Push A',folder:'',notes:'',exercises:[ex(bench,'press',55,8,null)]};
   await store.save('template',tpl);await store.save('template',{...tpl,id:'qa-push-b',name:'Push B'});
   const week={id:'qa-week',name:'Winter block',archived:false,slots:[{id:'wed',weekday:2,template_id:tpl.id,template:tpl}]};
   await store.save('weekly_plan',week);
   for(const [day,e,load] of [['2027-01-01',bench,50],['2027-01-02',db,20]]){
    const t=day+'T04:00:00Z';
    await store.save('session',{id:'qa-'+day,name:'Earlier workout',status:'completed',started_at:t,ended_at:day+'T05:00:00Z',exercises:[ex(e,'lift',load,8,t)]});
   }
   const date='2026-12-20T04:00:00Z',older=ex(bench,'older',64,2,date);
   older.sets.push({...older.sets[0],id:'heavy-warmup',type:'warmup',weight:90});
   await store.save('session',{id:'qa-older-best',name:'Earlier strength day',status:'completed',started_at:date,ended_at:'2026-12-20T05:00:00Z',exercises:[older]});
   const thursday='2027-01-07T03:00:00Z';
   const completed=WorkoutPlanner.buildWeeklySession(store.getState(),week,'wed',{now:thursday,date:'2027-01-07'});
   await store.save('session',{...completed,status:'completed',ended_at:'2027-01-07T04:00:00Z',exercises:[ex(bench,'last',55,8,thursday)]});
   await WorkoutGroupsStore.command('goal-save',{title:'Bench target',kind:'weight',target:70,exerciseId:bench.id,minReps:5,startDay:'2027-01-01',priority:'primary'});
   await store.sync();
  });
  await page.locator('[data-tab=axo]').click();
  const area=page.locator('.ask-composer textarea'),cards=page.locator('.axo-training-card');
  const ask=async q=>{
   await area.waitFor();const bubbles=page.locator('.ask-answer').filter({has:page.getByText(q,{exact:true})});
   const sent=bubbles.nth(await bubbles.count());
   await area.fill(q);await area.press('Enter');
   const reply=sent.locator('xpath=following-sibling::*[1]');
   try{await reply.waitFor({timeout:16000});}catch(e){throw Error(q+' · '+(await page.locator('.ask-thread').innerText()).slice(-400)+' · '+errors.join(' '));}
   return reply;
  };
  let card=await ask('What did I bench last time?');await card.getByText('Which exercise did you mean?').waitFor();
  await card.getByRole('button',{name:/barbell/i}).click();await card.getByText(/55 kg × 8/).waitFor();
  card=await ask('And the time before that?');await card.getByText(/50 kg × 8/).waitFor();
  for(const question of ['What’s my max bench','What is my max vench']){
   card=await ask(question);await card.getByText('Which exercise did you mean?').waitFor();
   if(question.includes('vench')){
    card=await ask('dumbbell');await card.getByText(/Heaviest logged set · 20 kg × 8/).waitFor();
   }else{
    await card.getByRole('button',{name:/barbell/i}).click();
    await card.getByText(/Heaviest logged set · 64 kg × 2/).waitFor();
    assert.match(await card.innerText(),/Estimated 1RM · 69[.,]67 kg from 55 kg × 8/);
   }
  }
  card=await ask('What is my max goblet squat?');
  if(await card.getByText('Which exercise did you mean?').isVisible())await card.getByRole('button',{name:/goblet squat/i}).first().click();
  assert.match(await card.innerText(),/No qualifying working sets/);
  for(const text of ['What is a 1RM?','How can I improve my bench max?','What is my max heart rate?','What is the world record for bench?'])
   assert.equal(await page.evaluate(q=>WorkoutAxoIntents.direct(q),text),null,text);
  card=await ask('Did I do my Wednesday upper body workout?');assert.match(await card.innerText(),/Completed Thu/);
  card=await ask('How close am I to my bench goal?');assert.match(await card.innerText(),/55 \/ 70 kg/);
  card=await ask('Find my bench goal');const goal=card.getByRole('button',{name:'Bench target'});
  await goal.click();await page.getByRole('region',{name:'Goal details'}).getByRole('heading',{name:'Bench target',exact:true}).first().waitFor();
  await page.locator('[data-tab=axo]').click();
  card=await ask('Find my saved Winter block plan');await card.getByRole('button',{name:'Weekly plan · Winter block'}).waitFor();
  card=await ask('Find my saved Push A template');assert.equal(await card.getByRole('button').count(),1);
  await card.getByRole('button',{name:/Push A/}).click();await page.locator('#modal-root').getByRole('button',{name:'Edit template',exact:true}).waitFor();assert.match(await page.locator('#modal-root').innerText(),/Push A/);
  await page.reload();await page.waitForFunction(()=>WorkoutStore.getState().initialized);
  await page.locator('[data-tab=axo]').click();
  card=await ask('Where was I?');await card.getByText('You have no workout in progress.').waitFor();
  await page.evaluate(async()=>{
   const t=WorkoutStore.getState().templates.find(e=>e.id==='qa-push'),start='2027-01-08T03:00:00Z';
   const e=t.exercises[0],v=e.sets[0];
   await WorkoutStore.save('session',{id:'qa-active',name:'Active training',status:'active',started_at:start,exercises:[{...e,sets:[{...v,completed:true,completed_at:start},{...v,id:'next',completed:false}]}]});
   await WorkoutStore.sync();
  });
  card=await ask('How many sets do I have left in this workout?');await card.getByText(/1 set left/).waitFor();await card.getByRole('button',{name:'Resume workout'}).waitFor();
  card=await ask('Start a 90-second rest timer');await card.getByRole('timer').getByText('1:30').waitFor();
  card=await ask('Add thirty seconds');await card.getByRole('timer').getByText('2:00').waitFor();
  await card.getByRole('button',{name:'Pause',exact:true}).click();await card.getByRole('button',{name:'Resume timer'}).waitFor();
  await page.reload();await page.waitForFunction(()=>WorkoutStore.getState().initialized);await page.locator('[data-tab=axo]').click();
  card=cards.last();await card.getByRole('timer').getByText('2:00').waitFor();
  await card.getByRole('button',{name:'Resume timer'}).click();await card.getByRole('button',{name:'Cancel timer'}).click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('workout.rest'))),null);
  assert.equal(await page.evaluate(()=>WorkoutAxoIntents.direct('How do I set a timer for 30 seconds?')),null);
  card=await ask('How close am I to my weekly workout target?');assert.match(await card.innerText(),/Weekly workout target/);
  const paraphrase='Which parts of my lifting session are still outstanding?';
  assert.equal(await page.evaluate(q=>WorkoutAxoIntents.direct(q),paraphrase),null);
  card=await ask(paraphrase);await card.getByText(/1 set left/).waitFor();
  for(const [query,expected] of [
   ['Can you remind me how heavy I went on deadlifts previously?','history'],
   ['Was the lifting session on Tuesday actually recorded?','adherence'],
   ['How near am I to achieving the milestone I set?','goals'],
   ['Hold my countdown for a moment','timer'],
   ['What was on my shopping list?',null],
   ['How should I train to reach my goals?',null]
  ])assert.equal(await page.evaluate(q=>WorkoutAxoIntents.semantic(q),query),expected,query);
  await page.locator('.ask-composer [data-kind=mode]').click();
  await page.getByRole('dialog').getByRole('button',{name:/^Axo Pro/}).click();
  const routed=[];
  const thresholdQuestion='Did any of my sets clear the sixty kilo mark on flat barbell?';
  const equalQuestion='Did the same lift get beyond 64 kg?';
  await page.route('**/api/axo/route',route=>{
   const body=route.request().postDataJSON();
   assert.deepEqual(Object.keys(body).sort(),['model','question']);
   assert.equal(body.model,'gpt-6.1-terra');
   routed.push(body.question);
   const selection=body.question.includes('training plan')?{tool:'training_week',arguments:{period:'this'}}:
    {tool:'exercise_performance',arguments:{
     exercise:body.question===thresholdQuestion?'barbell bench press':body.question===equalQuestion?'':'bench',
     measure:[thresholdQuestion,equalQuestion].includes(body.question)?'over':'record',
     load:body.question===thresholdQuestion?60:body.question===equalQuestion?64:null,unit:'kg'}};
   return route.fulfill({json:selection});
  });
  await page.evaluate(()=>Object.defineProperty(WorkoutAccounts,'context',{value:{account:{kind:'owner'}}}));
  await ask('What is this weeks training plan');await cards.last().locator('[data-day="4"]').waitFor();
  card=await ask('What’s my max bench');await card.getByRole('button',{name:/barbell/i}).click();
  assert.match(await card.innerText(),/Heaviest logged set · 64 kg × 2/);
  card=await ask('What is my max vench');await card.getByRole('button',{name:/dumbbell/i}).click();
  assert.match(await card.innerText(),/Heaviest logged set · 20 kg × 8/);
  card=await ask(thresholdQuestion);await card.getByText(/Yes · You logged a set over 60 kg/).waitFor();
  card=await ask(equalQuestion);await card.getByText(/No · No logged set was over 64 kg/).waitFor();
  assert.deepEqual(routed,['What is this weeks training plan','What’s my max bench','What is my max vench',thresholdQuestion,equalQuestion]);
  // A late model selection cannot consume a newer draft or append its card.
  let finishSelection,sawRequest;
  const started=new Promise(resolve=>{sawRequest=resolve;});
  await page.route('**/api/axo/route',async route=>{
   sawRequest();await new Promise(resolve=>{finishSelection=resolve;});
   await route.fulfill({json:{tool:'active_workout',arguments:{}}});
  });
  const previousCount=await cards.count();
  await area.fill('Where was I?');await area.press('Enter');await started;
  await area.fill('Keep this new draft');finishSelection();
  await page.waitForFunction(()=>!document.querySelector('.ask-composer [data-kind=send]').disabled);
  assert.equal(await area.inputValue(),'Keep this new draft');assert.equal(await cards.count(),previousCount);
  await page.unroute('**/api/axo/route');
  await page.route('**/api/axo/route',route=>route.fulfill({status:503,json:{message:'Fixture unavailable'}}));
  card=await ask('What’s my max bench');await card.getByRole('button',{name:/barbell/i}).click();
  await card.getByText(/Heaviest logged set · 64 kg × 2/).waitFor();
  await ctx.setOffline(true);
  card=await ask('What did I bench last time?');await card.getByText(/55 kg × 8/).waitFor();
  card=await ask('What is my barbell bench press PR?');await card.getByText(/Heaviest logged set · 64 kg × 2/).waitFor();
  assert.deepEqual(remote,[]);assert.deepEqual(errors,[]);
  console.log('Passed all three screenshot prompts in Pro, personal records and estimates from separate source workouts, typed and tapped exercise selection, empty records, offline lookups and the existing six local tools.');
 }finally{await browser?.close();server.kill();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
