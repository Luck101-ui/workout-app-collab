// A Saturday just after New Year in Perth. All records and the Pro transport are synthetic.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'axo-plan-days-'));
 const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'test.db')]);
 let browser;
 try{
  const [line]=await once(server.stdout,'data'),url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser=await chromium.launch({channel:'chrome'});
  const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'en-AU',timezoneId:'Australia/Perth',reducedMotion:'reduce'});
  const page=await ctx.newPage(),requests=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/axo/chat',async route=>{requests.push(route.request().postDataJSON());await route.fulfill({json:{reply:'Fixture answer'}});});
  page.setDefaultTimeout(7000);
  await page.clock.setFixedTime(new Date('2027-01-02T00:15:00+08:00'));
  await page.goto(url);await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&navigator.serviceWorker.controller);
  await page.locator('[data-tab=axo]').click();
  const composer=page.locator('.ask-composer textarea'),mode=page.locator('.ask-composer [data-kind=mode]');
  await mode.click();await page.getByRole('dialog').getByRole('button',{name:/^Axo Pro/}).click();
  const ask=async question=>{await composer.fill(question);await composer.press('Enter');};
  const question='What was on my training plan on Friday?';
  const card=page.locator('.axo-training-card').last();
  await ask('How many minutes are in two hours?');
  await page.locator('.ask-thread > p').last().getByText('120 minutes.',{exact:true}).waitFor();
  await ask(question);await card.getByText('There’s no saved schedule for this date.').waitFor();
  const dateHeading=date=>page.evaluate(day=>new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric',year:'numeric'}),date);
  assert.equal(await card.locator('h2').innerText(),await dateHeading('2027-01-01'));
  await page.evaluate(async()=>{
   Object.defineProperty(WorkoutAccounts,'context',{value:{account:{kind:'owner'}}});
   const ex=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');
   const row={id:'row',name:ex.name,exercise_id:ex.id,body_part:ex.body_part,category:ex.category,measurement:ex.measurement,sets:[{id:'set',type:'normal',reps:8}]};
   const template={id:'upper',name:'Upper Body',folder:'',notes:'',exercises:[row],archived:false};
   await WorkoutStore.save('weekly_plan',{id:'training',name:'Weekly',archived:false,slots:[{id:'fri',weekday:4,template_id:template.id,template}]});
  });
  await ask(question);await card.getByText('Upper Body',{exact:true}).waitFor();
  assert.match(await card.innerText(),/current repeating plan/);
  assert.equal(await card.getByRole('button').count(),0);
  await page.evaluate(async()=>{
   const state=WorkoutStore.getState(),week=state.weekly_plans[0];
   const saved=WorkoutPlanner.buildWeeklySession(state,week,'fri',{now:'2027-01-01T03:00:00Z',date:'2027-01-01'});
   saved.plan_snapshot.plan.name='Original Friday session';saved.plan_snapshot.plan.exercises[0].sets[0].reps=12;
   await WorkoutStore.save('session',{...saved,status:'completed',ended_at:'2027-01-01T04:00:00Z'});
   const monday='2027-01-04';
   await WorkoutStore.save('plan',{...saved.plan_snapshot.plan,id:'plan-'+monday,date:monday,name:'Dated Monday workout'});
   await WorkoutStore.sync();
  });
  await page.waitForFunction(()=>!WorkoutStore.getState().syncing);
  await page.evaluate(()=>WorkoutStore.sync());
  await page.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing).catch(async err=>{
   const {error,saveError,conflict,pending}=await page.evaluate(()=>WorkoutStore.getState());throw Error(err.message+' '+JSON.stringify({error,saveError,conflict,pending}));
  });
  await ctx.setOffline(true);
  await ask(question);await card.getByText('Original Friday session').waitFor();
  assert.match(await card.innerText(),/1 × 12 reps/);assert.doesNotMatch(await card.innerText(),/current repeating plan|Upper Body/);
  const expectDay=async(text,heading,content)=>{
   await ask(text);await card.getByRole('heading',{name:await dateHeading(heading),exact:true}).waitFor();
   assert.match(await card.innerText(),content);
  };
  await expectDay('What about tomorrow?','2027-01-03',/No workout is scheduled/);
  await expectDay('Which workout is scheduled on Monday?', '2027-01-04',/Dated Monday workout/);
  await expectDay('Show my plan next Friday','2027-01-08',/Upper Body/);
  await expectDay('What was on my plan last week on Friday?','2026-12-25',/current repeating plan/);
  const week=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  for(const [index,name] of week.entries()){
   await expectDay('What is on my plan this '+name+'?',new Date(Date.UTC(2026,11,28+index)).toISOString().slice(0,10),index===4?/Original Friday session/:/No workout is scheduled/);
  }
  await expectDay('What’s on my plan 3 days after 1 January 2027?', '2027-01-04',/Dated Monday workout/);
  await expectDay('What do I have on Jan 4th, 2027?', '2027-01-04',/Dated Monday workout/);
  const response=page.locator('.ask-thread > p').last();
  await ask('What day does February 29, 2028 fall on?');
  await response.getByText(/Tuesday.*29.*February.*2028/).waitFor();
  await ask('Is 4 January 2027 a Sunday?');
  await response.getByText(/No.*Monday/).waitFor();
  await ask('What date is 03/04/2027?');await response.getByText(/month name/).waitFor();
  await ask('How long between 11:45 pm and 12:15 am?');await response.getByText('30 minutes.').waitFor();
  await ask('What time will it be in 90 minutes?');await response.getByText(/1:45:00/).waitFor();
  await ask('Show my plan for Monday and Tuesday');
  await page.locator('.ask-thread').getByText(/Which day should I look up/).last().waitFor();
  await expectDay('2027-01-01','2027-01-01',/Original Friday session/);
  await page.reload();await page.waitForFunction(()=>WorkoutStore.getState().initialized);
  await page.locator('[data-tab=axo]').click();await card.getByText('Original Friday session').waitFor();
  assert.deepEqual(requests,[]);
  await ctx.setOffline(false);
  await page.evaluate(()=>Object.defineProperty(WorkoutAccounts,'context',{value:{account:{kind:'owner'}}}));
  await ask('Explain a rest timer');await page.locator('.ask-thread').getByText('Fixture answer').waitFor();
  assert.deepEqual(requests[0].messages,[{role:'user',content:'Explain a rest timer'}]);
  assert.deepEqual(errors,[]);
  console.log('Passed all seven calendar and schedule routes, clock calculations and Friday question in Pro and preview, date and week boundaries, historical prescription, recurring and no-plan answers, offline follow-up and provider isolation.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
