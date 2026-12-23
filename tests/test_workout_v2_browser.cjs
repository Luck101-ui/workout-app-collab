const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/workout-v2-browser-'),base='http://127.0.0.1:18863';
 const code=execFileSync('python3',['-B','-c',`from accounts import Accounts\nfrom database import Database\na=Accounts('${dir}/accounts',Database('${dir}/owner.sqlite3'))\nprint(a.bootstrap())`],{cwd:require('node:path').resolve(__dirname,'..'),encoding:'utf8'}).trim();
 const server=spawn('python3',['-B','server.py','--port','18863','--db',dir+'/owner.sqlite3','--accounts-root',dir+'/accounts'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu']});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/space/demo-fresh/1/#access='+code);await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  await p.locator('[data-setup-step=quick]').waitFor();assert.equal(await p.locator('.onboarding-toolbar').count(),0);
  await p.locator('[data-action=onboarding-v2-apply]').click();assert.match(await p.getByRole('alert').innerText(),/confirm/);
  await p.locator('[data-setup-field=consent]').check();await p.locator('[data-setup-field=name]').fill(' ');
  await p.locator('[data-action=onboarding-v2-apply]').click();assert.match(await p.getByRole('alert').innerText(),/display name/);
  await p.locator('[data-setup-field=name]').fill('Quick tester');await p.locator('[data-setup-field=units]').selectOption('imperial');
  for(const width of [320,390,430]){await p.setViewportSize({width,height:844});await p.evaluate(()=>document.documentElement.style.fontSize='120%');assert(await p.locator('.onboarding-preview').evaluate(e=>e.scrollWidth<=e.clientWidth+1));const box=await p.locator('.setup-footer').boundingBox();assert(box.y+box.height<=844);}
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>document.documentElement.style.removeProperty('font-size'));await p.screenshot({path:dir+'/quick-setup.png'});
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  await p.locator('[data-setup-step=quick]').waitFor();assert.equal(await p.locator('[data-setup-field=name]').inputValue(),'Quick tester');assert(await p.locator('[data-setup-field=consent]').isChecked());
  await p.locator('[data-action=onboarding-v2-apply]').click();await p.waitForFunction(()=>!document.querySelector('.onboarding-preview'));
  assert.equal(await p.evaluate(()=>WorkoutProfile.read().name),'Quick tester');assert.equal(await p.evaluate(()=>WorkoutPreferences.get().unitSystem),'imperial');assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions.length),0);
  await context.setOffline(false);await p.waitForFunction(()=>!localStorage.getItem('workout.alpha.setup-pending'));
  assert.equal(await p.getByRole('button',{name:'Import history',exact:true}).count(),0);await p.locator('.training-toolbar [data-action=settings]').click();await p.locator('[data-section=import-export]').click();await p.locator('.settings-page').waitFor();assert.match(await p.locator('.settings-page').innerText(),/Import data/);await p.locator('[data-action=settings-close]').click();
  await p.getByRole('button',{name:'Choose a Template',exact:true}).click();assert(await p.getByRole('button',{name:'Add a Template',exact:true}).isVisible());await p.locator('[data-action=close-modal]').click();
  await p.evaluate(async()=>{
   const w=WorkoutWeeklyReview.windows(),date=(start,day)=>new Date(Date.parse(start+'T02:00:00Z')+day*86400000).toISOString();
   const setup={equipment_id:'qa-barbell',equipment_name:'Same barbell',confirmed:true,adjustments:[]};
   for(const [id,start,weight] of [['before',w.previousStart,50],['after',w.start,55]]){
    const at=date(start,1),end=new Date(Date.parse(at)+3600000).toISOString();
    await WorkoutStore.save('session',{id,name:id==='after'?'Upper day <source>':'Earlier upper day',notes:'Keep original',template_id:null,status:'completed',started_at:at,ended_at:end,version:0,exercises:[{id:'exercise-'+id,exercise_id:'ex-bench-press-barbell',name:'Bench Press (Barbell)',body_part:'Chest',category:'Barbell',measurement:'weight_reps',notes:'',rest_seconds:90,superset_id:null,setup,sets:[{id:'set-'+id,type:'normal',weight,reps:8,duration:null,distance:null,setup,completed:true,completed_at:at,effort:{scale:'rir',value:2}},{id:'unused-'+id,type:'normal',weight:999,reps:99,duration:null,distance:null,completed:false,completed_at:null}]}]});
   }
   await WorkoutStore.save('template',{id:'saved-template',name:'Saved routine',notes:'Keep template',folder:'',archived:false,version:0,exercises:WorkoutStore.getState().sessions.find(s=>s.id==='after').exercises.map(e=>({...structuredClone(e),setup:{...e.setup,confirmed:false},sets:e.sets.map(set=>({...structuredClone(set),completed:false,completed_at:null,effort:null,setup:set.setup?{...set.setup,confirmed:false}:null}))}))});
   await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending);
  const original=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions.slice().sort((a,b)=>a.id.localeCompare(b.id))));
  await p.locator('.workout-dashboard [data-action=weekly-review]').first().click();await p.locator('.weekly-review-change').waitFor();
  assert.equal(await p.locator('.weekly-review-change [data-id=before]').count(),1);assert.equal(await p.locator('.weekly-review-change').count(),1);
  await p.screenshot({path:dir+'/weekly-review.png'});
  await p.locator('.weekly-review-change [data-id=after]').click();await p.getByRole('dialog',{name:'Upper day <source>',exact:true}).waitFor();assert.equal(await p.locator('#modal-root source').count(),0);
  await p.locator('[data-action=close-modal]').click();await p.locator('.weekly-review-change').waitFor();await p.locator('[data-action=close-modal]').click();
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions.slice().sort((a,b)=>a.id.localeCompare(b.id)))),original);
  for(const width of [320,390,430]){await p.setViewportSize({width,height:844});await p.evaluate(()=>document.documentElement.style.fontSize='120%');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>document.documentElement.style.removeProperty('font-size'));await p.screenshot({path:dir+'/dashboard.png'});
  assert.equal(await p.getByRole('button',{name:'Repeat last workout',exact:true}).count(),0);await p.locator('[data-action=tab][data-tab=history]').click();await p.locator('[data-action=open-session][data-id=after]').click();await p.locator('#modal-root [data-action=history-options]').click();await p.locator('[data-action=repeat-workout]').click();await p.waitForFunction(()=>WorkoutStore.getState().sessions.some(s=>s.status==='active'));
  const repeated=await p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active'));
  assert.equal(repeated.exercises.length,1);assert.equal(repeated.exercises[0].sets.length,1);assert.equal(repeated.exercises[0].sets[0].weight,55);assert.equal(repeated.exercises[0].sets[0].completed,false);assert.equal(repeated.exercises[0].sets[0].effort,null);assert.equal(repeated.exercises[0].sets[0].completed_at,null);
  await p.locator('[data-action=toggle-set]').click();await p.waitForFunction(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active').exercises[0].sets[0].completed);
  await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending);
  await p.locator('[data-action=minimize-editor]').click();await p.locator('[data-action=tab][data-tab=start]').click();assert.equal(await p.getByRole('button',{name:'Repeat last workout',exact:true}).count(),0);
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('.workout-dashboard [data-action=weekly-review]').first().click();await p.locator('.weekly-review-change').waitFor();await p.locator('[data-action=close-modal]').click();await p.getByRole('button',{name:'Resume Workout',exact:true}).click();assert.equal(await p.locator('[data-action=toggle-set]').getAttribute('aria-pressed'),'true');
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions.filter(s=>s.status==='completed').sort((a,b)=>a.id.localeCompare(b.id)))),original);
  await context.setOffline(false);await p.locator('[data-action=cancel-workout-prompt]').click();await p.locator('[data-action=confirm-action]').click();await p.getByRole('button',{name:'Choose a Template',exact:true}).click();await p.locator('.template-chooser [data-template-card=saved-template] [data-action=start-template]').click();await p.waitForFunction(()=>WorkoutStore.getState().sessions.some(s=>s.status==='active'&&s.template_id==='saved-template'));
  assert.equal(await p.evaluate(()=>WorkoutStore.getState().templates[0].notes),'Keep template');
  await p.goto(base+'/#access='+code);await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions.length),0);assert.notEqual(await p.evaluate(()=>WorkoutProfile.read().name),'Quick tester');
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,evidence:dir}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
