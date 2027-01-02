// A Thursday visit to a recurring plan. Monday and Wednesday use the same workout.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {once}=require('node:events'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'weekly-guidance-'));
 const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'qa.db')],{stdio:['ignore','pipe','ignore']});
 let browser;
 try{
  const [message]=await once(server.stdout,'data');
  const url=String(message).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser=await chromium.launch({channel:'chrome'});
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Australia/Perth',reducedMotion:'reduce'});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(7000);
  await page.clock.setFixedTime(new Date('2027-01-07T10:00:00+08:00'));
  await page.addInitScript(()=>{
   if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({
    theme:'graphite',scheme:'dark',layoutEdition:1,appComplexity:'simple',coreDashboard:true,
    workspaceStart:'dashboard',navigationVersion:2,guidance:'guided',templates:false,anatomy:false
   }));
  });
  const waitSynced=async()=>{
   await page.evaluate(()=>WorkoutStore.sync());
   try{await page.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing,null,{timeout:7000});}
   catch(err){throw Error(await page.evaluate(()=>{const s=WorkoutStore.getState();return JSON.stringify({pending:s.pending,error:s.error,saveError:s.saveError,conflict:s.conflict});}));}
  };
  await page.goto(url);await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized);
  await page.evaluate(async()=>{
   const store=WorkoutStore.getState();
   const exercises=['Bench press','Seated row','Lateral raise'].map((name,i)=>{
    const ref=store.exercises.filter(e=>e.measurement==='weight_reps')[i];
    return {id:'upper-ex-'+i,exercise_id:ref.id,name,measurement:ref.measurement,body_part:ref.body_part,category:ref.category,notes:'',rest_seconds:60,sets:Array.from({length:[3,3,2][i]},(_,j)=>({id:'set-'+i+'-'+j,type:'normal',reps:[8,10,12][i],completed:false}))};
   });
   const upper={id:'upper',name:'Upper Body',exercises,folder:'',notes:'',archived:false};
   const slots=[0,2,4].map((weekday,i)=>({id:'slot-'+weekday,weekday,template_id:i===2?'lower':'upper',template:i===2?{...upper,id:'lower',name:'Lower Body'}:upper}));
   const week=await WorkoutStore.save('weekly_plan',{id:'qa-week',name:'My training week',pinned:true,slots,archived:false});
   const monday=WorkoutPlanner.buildWeeklySession(store,week,'slot-0',{now:'2027-01-04T02:00:00Z'});
   await WorkoutStore.save('session',{...monday,status:'completed',ended_at:'2027-01-04T03:00:00Z'});
   await WorkoutStore.sync();
  });
  await waitSynced();await page.reload();
  const widget=page.locator('[data-dashboard-module="training-week"]');
  const day=n=>widget.locator('.focus-day[data-day="'+n+'"]');
  const suggestion=()=>widget.getByRole('button',{name:'Start Upper Body',exact:true});
  await suggestion().waitFor();
  assert.equal(await day(3).getAttribute('aria-expanded'),'true');
  await day(3).click();assert.equal(await day(3).getAttribute('aria-expanded'),'false');
  assert.equal(await widget.locator('.week-guidance:visible').count(),0);
  const isSmall=()=>widget.evaluate(card=>{
   const small=document.createElement('article');small.className='dashboard-module dashboard-size-small';
   card.parentElement.append(small);
   const matches=small.getBoundingClientRect().height===card.getBoundingClientRect().height;
   small.remove();return matches;
  });
  assert(await isSmall());
  await day(3).click();assert.equal(await day(3).getAttribute('aria-expanded'),'true');
  await widget.getByRole('button',{name:'Keep rest day'}).click();await page.reload();
  assert.equal(await widget.getByText('Suggested today').count(),0);
  await page.getByRole('button',{name:'Customise dashboard'}).click();
  await page.getByRole('button',{name:'Add widgets'}).waitFor();await page.getByRole('button',{name:'Finish editing dashboard'}).click();
  await widget.waitFor();
  await page.evaluate(()=>{const p=WorkoutPreferences.get();WorkoutPreferences.saveDashboardWidgetSettings('training-week',{...p.dashboard.widgetSettings['training-week'],restChoice:null},p.dashboard.activePresetId);});
  await page.reload();await suggestion().click();await page.locator('.active-workout').waitFor();
  let session=await page.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active'));
  assert.equal(session.plan_snapshot.plan.date,'2027-01-06');assert.equal(session.plan_snapshot.weekly_plan.weekday,2);
  assert.equal(session.started_at.slice(0,10),'2027-01-07');
  await page.reload();await widget.getByRole('button',{name:'Resume workout'}).click();
  await page.locator('.active-workout').waitFor();
  await page.locator('[data-action=toggle-set]').first().click();
  await page.locator('[data-action=finish-prompt]').click();
  await page.locator('#finish-form [type=submit]').click();
  await page.waitForFunction(()=>WorkoutStore.getState().sessions.some(s=>s.plan_snapshot?.weekly_plan?.weekday===2&&s.status==='completed'));
  await waitSynced();await page.reload();await day(2).click();await widget.getByText('Done Thursday').waitFor();
  assert.equal(await suggestion().count(),0);
  await page.clock.setFixedTime(new Date('2027-01-15T10:00:00+08:00'));await page.reload();
  await widget.getByRole('heading',{name:'Lower Body'}).waitFor();
  assert.equal(await widget.getByText('Choose another session').count(),0);
  await page.clock.setFixedTime(new Date('2027-01-16T10:00:00+08:00'));await page.reload();
  await widget.getByText('Choose another session').waitFor();
  await day(5).click();assert(await isSmall());
  assert.equal(await widget.getByText('Choose another session').count(),0);
  await day(4).click();assert(await widget.getByRole('heading',{name:'Lower Body'}).isVisible());
  assert.equal(await widget.getByText('Choose another session').count(),0);
  await day(5).click();await widget.getByText('Choose another session').click();
  assert(await widget.getByRole('button',{name:'Monday · Upper Body'}).isVisible());
  assert(await widget.getByRole('button',{name:'Wednesday · Upper Body'}).isVisible());
  assert(await widget.getByRole('button',{name:'Friday · Lower Body'}).isVisible());
  await page.locator('.header-actions [data-action=settings]').click();
  await page.locator('[data-section=defaults]:visible').click();
  await page.getByRole('switch',{name:'Suggest missed workouts'}).uncheck();
  await page.reload();await widget.waitFor();assert.equal(await widget.getByText('Choose another session').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Focused Training edit, collapse/reopen, rest dismissal, catch-up identity, actual training date, resume, completion, next week, scheduled-day priority and opt-out passed.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
