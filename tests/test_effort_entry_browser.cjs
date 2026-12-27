/* Effort purpose and data preservation through the real UI; disposable data only. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/effort-entry-'),base='http://127.0.0.1:18791',server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18791','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});p=await context.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
  await p.addInitScript(()=>{if(!localStorage.getItem("workout.settings"))localStorage.setItem("workout.settings",JSON.stringify({navigationVersion:2,rirEnabled:true,rpeEnabled:true,effortScale:"rpe"}));});
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  await p.evaluate(async()=>{
   const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell'),now=new Date().toISOString();
   const sets=[1,2].map(i=>({id:'effort-set-'+i,type:'normal',weight:20,reps:8,duration:null,distance:null,completed:false,completed_at:null,effort:null,target_effort:i===1?{scale:'rir',value:2}:null}));
   const ex={id:'effort-instance',exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:0,superset_id:null,setup:null,muscle_attribution:null,sets};
   await WorkoutStore.save('session',{id:'effort-active',name:'Effort entry fixture',notes:'',template_id:null,status:'active',started_at:now,ended_at:null,version:0,exercises:[ex]});
   await WorkoutStore.save('template',{id:'effort-template',name:'Target template',folder:'',notes:'',archived:false,version:0,exercises:[{...structuredClone(ex),id:'template-instance',sets:[{...structuredClone(sets[1]),id:'template-set'}]}]});
  });
  const sync=async()=>{await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);};await sync();
  const action=a=>p.locator(`[data-action="${a}"]`),row=i=>p.locator('.set-entry').nth(i),set=i=>p.evaluate(i=>WorkoutStore.getState().sessions.find(s=>s.id==='effort-active').exercises[0].sets[i],i);
  const resume=()=>action('resume').first().click(),minimize=()=>action('minimize-editor').click(),settings=async()=>{await action('settings').click();await p.locator('[data-section="tracking"]').click();},closeSettings=()=>p.getByRole('button',{name:'Close Settings sheet',exact:true}).click();
  const pad=p.locator('#workout-set-keypad'),key=k=>pad.locator('[data-key="'+k+'"]');
  const badge=(i,field)=>row(i).locator('[data-effort-field="'+field+'"]');
  const save=async k=>{await key(k).click();await key('next').click();await sync();};
  await resume();await badge(0,'effort').click();await key('rate-1').click();await save('half');
  assert.deepEqual((await set(0)).effort,{scale:'rir',value:1.5});assert.deepEqual((await set(0)).target_effort,{scale:'rir',value:2});
  await badge(0,'target_effort').click();assert.equal(await key('unsure').count(),0);await save('half');
  assert.equal((await set(0)).effort.value,1.5);assert.equal((await set(0)).target_effort.value,2.5);
  await badge(1,'effort').click();await save('rate-0');assert.equal((await set(1)).effort.value,0);assert.equal((await set(1)).target_effort,null);
  await minimize();await settings();assert.equal(await p.locator('[data-setting="effortEntry"]').inputValue(),'logged');
  const before=await p.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().templates]));
  await p.locator('[data-setting="effortEntry"]').selectOption('target');await p.locator('[data-setting="effortScale"]').selectOption('rir');assert.equal(await p.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().templates])),before);
  for(const width of [320,390,430]){await p.setViewportSize({width,height:844});assert(await p.locator('.sheet-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1));}await p.setViewportSize({width:390,height:844});await p.screenshot({path:dir+'/settings.png'});
  await closeSettings();await resume();await badge(1,'target_effort').click();assert.equal(await key('unsure').count(),0);await save('rate-3');
  assert.equal((await set(1)).effort.value,0);assert.equal((await set(1)).target_effort.value,3);
  await badge(1,'effort').click();await save('unsure');assert.deepEqual((await set(1)).effort,{scale:'rir',value:null,status:'uncertain'});assert.equal((await set(1)).target_effort.value,3);
  await minimize();await settings();await p.locator('[data-setting="effortEntry"]').selectOption('logged');await closeSettings();await resume();await badge(1,'effort').click();await save('rate-0');await minimize();
  await p.evaluate(()=>WorkoutPlanningUI.setView('templates'));
  await p.locator('[data-action="template-options"][data-id="effort-template"]').click();await action('edit-template').click();
  await row(0).locator('.set-number').click();await p.locator('#modal-root [data-action=set-effort]').click();
  assert.equal(await key('unsure').count(),0);await save('rate-2');await p.keyboard.press('Escape');
  await badge(0,'target_effort').click();await save('half');await action('save-editor').click();await sync();
  const planned=await p.evaluate(()=>WorkoutStore.getState().templates.find(t=>t.id==='effort-template').exercises[0].sets[0]);assert.equal(planned.effort,null);assert.deepEqual(planned.target_effort,{scale:'rir',value:2.5});
  await settings();await p.locator('[data-setting="effortEntry"]').selectOption('target');const offlineBefore=await p.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().templates]));
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await settings();assert.equal(await p.locator('[data-setting="effortEntry"]').inputValue(),'target');await action('settings-reset').click();assert.equal(await p.locator('[data-setting="effortEntry"]').inputValue(),'logged');assert.equal(await p.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().templates])),offlineBefore);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,evidence:dir,checks:['default logged entry without purpose switch','settings-controlled target entry','existing logged/target badges preserve their meaning','zero RIR and unsure remain separate from targets','template always targets with logged default','320–430px settings layout','offline preference persistence and reset','no record changes when setting preferences']}));
 }catch(e){await p?.screenshot({path:dir+'/failure.png'}).catch(()=>{});console.error('Evidence: '+dir);throw e;}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
