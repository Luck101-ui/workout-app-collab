/* Pinned workout chrome and set cards, using disposable data only. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/workout-set-cards-'),out=process.env.QA_OUT||tmp,port=18981,base='http://127.0.0.1:'+port;
 fs.mkdirSync(out,{recursive:true});const server=spawn('python3',['-B','server.py','--port',String(port),'--db',tmp+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  await context.addInitScript(()=>{if(!localStorage.getItem('workout.settings')){localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',theme:'graphite',scheme:'light',anatomyBackgroundLoad:false,restTimer:true,restSound:false,rirEnabled:true,rpeEnabled:false,advancedSetMeasures:true,dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout']}}));localStorage.setItem('workout.rest',JSON.stringify({until:Date.now()+3600000,alerted:false}));}});
  p=await context.newPage();p.setDefaultTimeout(10000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller),resume=()=>p.locator('[data-action=resume]').first().click(),close=()=>p.keyboard.press('Escape');
  const row=i=>p.locator('[data-exercise-card=cards-ex-0] .set-number').nth(i),sheet=p.locator('.set-options-sheet');
  const active=()=>p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.id==='cards-active'));
  await p.goto(base);await ready();await p.evaluate(async()=>{
   const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');
   const sets=Array.from({length:8},(_,i)=>({id:'cards-set-'+i,type:['normal','warmup','drop','failure'][i%4],weight:60,reps:8,completed:i<4,completed_at:i<4?new Date().toISOString():null,tempo:i===3?'3-1-X-0':null,effort:i===3?{scale:'rir',value:1}:null,execution_focus:i===3?{range:'lengthened_partial',pulses:true,control:'strict',note:'Preserve this cue'}:null}));
   const exercises=Array.from({length:3},(_,i)=>({id:'cards-ex-'+i,exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:90,sets:sets.map(s=>({...structuredClone(s),id:s.id+'-'+i}))}));
   await WorkoutStore.save('session',{id:'cards-history',name:'Saved history',notes:'',status:'completed',started_at:new Date(Date.now()-86400000).toISOString(),ended_at:new Date(Date.now()-86000000).toISOString(),exercises:[structuredClone(exercises[0])]});
   await WorkoutStore.save('session',{id:'cards-active',name:'Workout controls',notes:'',status:'active',started_at:new Date().toISOString(),ended_at:null,exercises});await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const before=JSON.stringify(await active()),history=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions.find(s=>s.id==='cards-history')));await resume();
  async function pinned(){
   const b=await p.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();const sheet=r('.active-workout'),toolbar=r('.editor-toolbar'),rest=r('.rest-banner'),controls=r('.workout-controls');return {sheet:sheet.top,toolbar:toolbar.top,bottom:toolbar.bottom,rest:rest.top,restBottom:rest.bottom,controlsBottom:controls.bottom,left:rest.left,right:rest.right,overflow:document.querySelector('.active-workout').scrollWidth>document.querySelector('.active-workout').clientWidth+1};});
   assert(Math.abs(b.toolbar-b.sheet)<1&&Math.abs(b.rest-b.bottom)<1&&Math.abs(b.restBottom-b.controlsBottom)<1&&!b.overflow,JSON.stringify(b));
  }
  let layouts=0;
  for(const theme of ['graphite','typewriter'])for(const scheme of ['light','dark'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(v=>{WorkoutAppearance.apply({...WorkoutPreferences.get(),...v,textSize:120});document.documentElement.style.setProperty('--safe-top','47px');},{theme,scheme});await p.evaluate(()=>document.fonts.ready);
   for(const y of [0,100,900]){await p.locator('.active-workout').evaluate((e,y)=>e.scrollTop=y,y);await pinned();}
   const fills=await p.locator('[data-exercise-card=cards-ex-0] .set-number').evaluateAll(es=>es.map(e=>getComputedStyle(e).backgroundColor));
   assert.equal(new Set(fills.slice(0,4)).size,4);assert.deepEqual(fills.slice(0,4),fills.slice(4),'shaded badges survive completion state');
   await row(3).click();assert.deepEqual(await sheet.locator('.set-detail-options>button').evaluateAll(es=>es.map(e=>e.dataset.action)),['set-effort','set-tempo','set-execution']);
   assert.equal(await sheet.locator('.set-type-choice[aria-pressed=true]').getAttribute('data-type'),'failure');
   const design=await sheet.evaluate(e=>{const style=getComputedStyle(e),cards=[...e.querySelectorAll('.set-detail-card,.set-advanced-card')];return {overflow:e.scrollWidth>e.clientWidth+1,cards:cards.map(c=>({bg:getComputedStyle(c).backgroundColor,parent:style.backgroundColor,border:getComputedStyle(c).borderTopWidth})),fills:[...e.querySelectorAll('.set-type-choice')].map(c=>getComputedStyle(c).backgroundColor)};});
   assert(!design.overflow&&design.cards.length===2&&design.cards.every(c=>c.bg!==c.parent&&c.border==='0px'),JSON.stringify(design));assert.equal(new Set(design.fills).size,1);assert(await sheet.locator('.set-type-choice').evaluateAll(es=>es.every(e=>getComputedStyle(e).color===getComputedStyle(e).borderTopColor&&getComputedStyle(e).boxShadow==='none')));assert.equal(await sheet.locator('.set-type-choice').evaluateAll(es=>es.filter(e=>e.textContent.includes('✓')).length),1);
   await sheet.locator('.set-advanced-card>summary').click();assert(await sheet.getByRole('button',{name:'Setup override',exact:true}).isVisible());assert(await sheet.getByRole('button',{name:'Muscle mapping',exact:true}).isVisible());await sheet.locator('.set-advanced-card>summary').click();
   if(width===390){await p.screenshot({path:out+'/options-'+theme+'-'+scheme+'.png'});await close();await p.locator('.active-workout').evaluate(e=>e.scrollTop=0);await p.screenshot({path:out+'/workout-'+theme+'-'+scheme+'.png'});}else await close();
   await row(0).click();await sheet.locator('[data-action=set-effort]').click();const effort=p.locator('#effort-form');assert.equal(await p.locator('.effort-exercise,.effort-context,.effort-scales').count(),0);const input=p.getByRole('spinbutton',{name:'Reps in reserve',exact:true});assert(await input.isVisible());const inputBox=await input.boundingBox(),contentBox=await p.locator('#modal-root .sheet-content').boundingBox();assert(Math.abs(inputBox.y-contentBox.y)<2,'no removed-intro space');assert(await effort.evaluate(e=>e.scrollWidth<=e.clientWidth+1));const unsure=await effort.locator('[data-action=effort-uncertain]').boundingBox(),presets=await effort.locator('.effort-presets').boundingBox();assert(unsure.y>=presets.y+presets.height&&Math.abs(unsure.width-presets.width)<1);if(width===390)await p.screenshot({path:out+'/effort-'+theme+'-'+scheme+'.png'});await close();layouts++;
  }
  assert.equal(JSON.stringify(await active()),before);
  // Timer adjustments and a keypad must leave the header joined and input visible.
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:100}));
  const until=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('workout.rest')).until);const initial=await until();await p.locator('[data-action=timer-plus]').click();assert.equal(await until(),initial+15000);await p.locator('[data-action=timer-minus]').click();assert.equal(await until(),initial);await pinned();
  await p.locator('[data-exercise-card=cards-ex-0] [data-set-field=weight]').last().click();await p.locator('.set-pad').waitFor();await pinned();
  const field=await p.locator('.set-pad-active').boundingBox(),pad=await p.locator('.set-pad-dock').boundingBox(),rest=await p.locator('.rest-banner').boundingBox();assert(field.y>=rest.y+rest.height&&field.y+field.height<=pad.y);await p.locator('.set-pad-grip').click();
  await p.locator('[data-action=timer-stop]').click();assert.equal(await p.locator('.rest-banner').count(),0);
  await p.locator('[data-exercise-card=cards-ex-0] [data-action=toggle-set]').nth(4).click();await p.locator('.rest-banner').waitFor();await pinned();
  await p.locator('[data-action=minimize-editor]').click();await resume();await pinned();
  // Type choices persist offline without editing the set's other properties.
  const prior=(await active()).exercises[0].sets[3];await context.setOffline(true);
  for(const type of ['warmup','drop','failure','normal']){await row(3).click();await sheet.locator('[data-action=set-type][data-type='+type+']').click();await sheet.waitFor({state:'detached'});const s=(await active()).exercises[0].sets[3];assert.equal(s.type,type);assert.deepEqual({...s,type:prior.type},prior);assert((await row(3).getAttribute('class')).includes(type));}
  await p.reload();await ready();await resume();assert.equal((await active()).exercises[0].sets[3].type,'normal');await pinned();
  // Hidden advanced features leave no empty shaded card and retain saved cues.
  await p.evaluate(()=>{const v=WorkoutPreferences.get();localStorage.setItem('workout.settings',JSON.stringify({...v,advancedSetMeasures:false,rirEnabled:false,rpeEnabled:false,restTimer:false}));});await p.reload();await ready();await resume();assert.equal(await p.locator('.rest-banner').count(),0);await row(3).click();assert(!await sheet.locator('.set-detail-card').isVisible());assert.equal((await active()).exercises[0].sets[3].tempo,prior.tempo);await close();
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions.find(s=>s.id==='cards-history'))),history);assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({passed:true,layouts,checks:['safe-area sticky adjacency at three scroll positions','shaded badges and always-colored outlined type choices','grouped options and advanced disclosure; compact accessible effort with unchanged Unsure position','timer adjustment/stop/restart','keypad visibility','minimize/resume','offline type persistence','retained cues/history','hidden-feature cards'],errors},null,2));console.log('PASS workout controls and set cards: '+layouts+' layouts, timer/keypad, type persistence and retained records.');
 }catch(e){if(p){await p.screenshot({path:out+'/failure.png'}).catch(()=>{});fs.writeFileSync(out+'/failure.txt',await p.locator('body').innerText().catch(()=>''));}throw e;}finally{await browser?.close();server.kill();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
