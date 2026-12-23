/* Regression: historical cues must never stretch the narrow Previous column. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/previous-set-'),out=process.env.QA_OUT||tmp;
 fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',path.join(require('node:path').resolve(__dirname,'..'),'server.py'),'--port','18962','--db',tmp+'/qa.db']);
 let browser,p,stderr='';server.stderr.on('data',v=>stderr+=v);
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  await context.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',anatomy:false,anatomyBackgroundLoad:false,scheme:'light',theme:'graphite',restTimer:false,rirEnabled:true,tempoEnabled:true,executionEnabled:true,dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout']}}));});
  p=await context.newPage();p.setDefaultTimeout(12000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  const resume=()=>p.locator('[data-action=resume]').first().click();
  const close=()=>p.locator('#modal-root [data-action=close-modal]').last().click();
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','exercises'].map(k=>WorkoutStore.getState()[k])));
  await p.goto('http://127.0.0.1:18962');await ready();
  await p.evaluate(async()=>{
   const previousDate=new Date(Date.now()-2*86400000).toISOString();
   const kinds=['weight_reps','weighted_bodyweight','assisted_bodyweight','reps','duration','distance_duration'];
   const examples=kinds.map((kind,k)=>{
    const library=WorkoutStore.getState().exercises.find(e=>e.measurement===kind);if(!library)throw Error('Missing measurement '+kind);
    const sets=[0,1,2,3].map(i=>({id:'previous-'+k+'-'+i,type:i===0?'warmup':'normal',weight:['weight_reps','weighted_bodyweight','assisted_bodyweight'].includes(kind)?(i?10:8):null,reps:kind==='duration'||kind==='distance_duration'?null:(i===3?10:12),duration:['duration','distance_duration'].includes(kind)?90:null,distance:kind==='distance_duration'?1.25:null,completed:true,completed_at:previousDate,tempo:i>=2?'3-1-X-0':null,execution_focus:i>=2?{range:'lengthened_partial',pulses:false,control:'strict',note:'Keep the upper arm steady <cue>. '+('Controlled range. '.repeat(9))}:null,effort:i>=2?{scale:'rir',value:1}:null,target_effort:i>=2?{scale:'rir',value:2}:null}));
    return {id:'previous-ex-'+k,exercise_id:library.id,name:library.name,body_part:library.body_part,category:library.category,measurement:kind,notes:'',rest_seconds:90,superset_id:null,setup:null,muscle_attribution:null,sets};
   });
   await WorkoutStore.save('session',{id:'previous-session',name:'Previous workout',notes:'',template_id:null,status:'completed',started_at:previousDate,ended_at:previousDate,exercises:examples});
   const active=examples.map((e,k)=>({...structuredClone(e),id:'active-ex-'+k,sets:e.sets.map((s,i)=>({...s,id:'active-'+k+'-'+i,completed:i<2,completed_at:i<2?previousDate:null,execution_focus:null,tempo:null,effort:null,target_effort:null}))}));
   const unused=WorkoutStore.getState().exercises.find(e=>!examples.some(x=>x.exercise_id===e.id));
   active.push({...structuredClone(active[0]),id:'active-empty',exercise_id:unused.id,name:unused.name,sets:[{...active[0].sets[0],id:'active-empty-set'}]});
   await WorkoutStore.save('session',{id:'active-session',name:'Previous column regression',notes:'',template_id:null,status:'active',started_at:new Date().toISOString(),ended_at:null,exercises:active});
   await WorkoutStore.save('template',{id:'previous-template',name:'Previous values template',notes:'',folder:'',archived:false,exercises:[{...structuredClone(active[0]),id:'template-ex',sets:active[0].sets.map((s,i)=>({...s,id:'template-set-'+i,completed:false,completed_at:null}))}]});
   await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing).catch(async e=>{throw Error(e.message+' '+await p.evaluate(()=>WorkoutStore.getState().error));});
  const baseline=await records();await resume();
  const previous=p.locator('[data-exercise-card=active-ex-0] [data-action=previous-set]');
  assert.deepEqual(await previous.allTextContents(),['8 kg × 12','10 kg × 12','10 kg × 12','10 kg × 10']);
  assert.equal(await p.locator('[data-exercise-card=active-empty] [data-action=previous-set]').count(),0);
  assert.equal(await p.locator('[data-exercise-card=active-empty] .set-row:not(.header) .previous').innerText(),'—');
  assert.equal(await p.locator('.previous-set').count(),24);
  assert(!/Lengthened|Strict|Tempo|RIR|Controlled/.test((await p.locator('.previous-set').allTextContents()).join(' ')));
  let writes=0;p.on('request',r=>{if(r.url().includes('/api/')&&!['GET','HEAD'].includes(r.method()))writes++;});
  await p.locator('[data-exercise-card=active-ex-0] [data-set-field=weight]').nth(2).click();await p.locator('.set-pad').waitFor();await previous.nth(2).click();assert.equal(await p.locator('.set-pad').count(),0);
  const sheet=p.locator('#modal-root .sheet');assert.equal(await sheet.getAttribute('aria-label'),'Previous set');
  assert.equal(await sheet.locator('.previous-set-result').innerText(),'10 kg × 12');
  for(const value of ['Lengthened partials','Strict control','<cue>','3-1-X-0','RIR 1','RIR 2'])assert((await sheet.innerText()).includes(value),value);
  assert.equal(await sheet.locator('cue').count(),0);await p.screenshot({path:out+'/previous-details.png'});
  await close();assert(await previous.nth(2).evaluate(e=>e===document.activeElement));
  await p.keyboard.press('Enter');await sheet.waitFor();await p.keyboard.press('Escape');await sheet.waitFor({state:'detached'});
  assert.equal(await records(),baseline);assert.equal(writes,0);
  // Every set row stays aligned, including duration/distance and large text.
  let layouts=0;
  for(const scheme of ['light','dark'])for(const textSize of [100,120])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});
   await p.evaluate(v=>WorkoutAppearance.apply({...WorkoutPreferences.get(),...v}),{scheme,textSize});
   const boxes=await p.locator('.set-row:not(.header)').evaluateAll(es=>es.map(e=>({height:e.getBoundingClientRect().height,width:e.scrollWidth,available:e.clientWidth})));
   assert(boxes.every(b=>b.height>=44&&b.height<=46&&b.width<=b.available+1),JSON.stringify({scheme,textSize,width,boxes}));
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));layouts++;
   if(width===390&&textSize===100){await p.locator('[data-exercise-card=active-ex-0]').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/sets-'+scheme+'.png'});}
   await previous.nth(2).click();assert(await sheet.evaluate(e=>e.scrollWidth<=e.clientWidth));await close();
  }
  // Extra active sets retain the existing last-previous-set fallback.
  await p.locator('[data-exercise-card=active-ex-0] [data-action=add-set]').click();
  await p.waitForFunction(()=>WorkoutStore.getState().sessions.find(s=>s.id==='active-session').exercises[0].sets.length===5);
  assert.equal(await previous.last().innerText(),'10 kg × 10');
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions.find(s=>s.id==='previous-session'))),JSON.stringify(JSON.parse(baseline)[0].find(s=>s.id==='previous-session')));
  await p.locator('[data-action=minimize-editor]').click();await p.locator('[data-tab=start]').click();
  await p.locator('[data-action=quick-templates]').click();await p.locator('[data-action=template-options][data-id=previous-template]').click();await p.locator('[data-action=edit-template][data-id=previous-template]').click();
  assert.equal(await p.locator('.previous-set').count(),4);await p.locator('.previous-set').nth(2).click();assert((await sheet.innerText()).includes('Strict control'));await close();
  // Offline and disabled advanced-entry preferences must not hide saved history.
  await p.reload();await ready();await p.evaluate(()=>{const v=WorkoutPreferences.get();localStorage.setItem('workout.settings',JSON.stringify({...v,executionEnabled:false,tempoEnabled:false}));});
  await context.setOffline(true);await p.reload();await ready();await resume();await p.locator('[data-exercise-card=active-ex-0] .previous-set').nth(2).click();
  assert((await sheet.innerText()).includes('Lengthened partials'));assert((await sheet.innerText()).includes('3-1-X-0'));await close();
  const after=JSON.parse(await records()),before=JSON.parse(baseline);
  assert.deepEqual(after[0].find(s=>s.id==='previous-session'),before[0].find(s=>s.id==='previous-session'));
  assert.deepEqual(after.slice(1),before.slice(1));assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/verification.json',JSON.stringify({passed:true,layouts,measurementTypes:6,fullDetails:true,keyboard:true,noReadOnlyWrites:true,template:true,lastSetFallback:true,offline:true,historicalRecordsPreserved:true,pageErrors:errors},null,2));
  console.log('PASS compact Previous rows across six measurement types and 16 layouts; full detail sheet, keyboard/focus, template, last-set fallback, offline, hidden preferences and preserved history.');
 }catch(e){if(p)await p.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});throw e;}
 finally{await browser?.close();server.kill('SIGKILL');fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
