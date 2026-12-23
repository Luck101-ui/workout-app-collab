/* Setups workspace and workout dismissal with disposable records. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const pw=require('playwright');
(async()=>{
 const engine=process.env.QA_BROWSER||'chromium',tmp=fs.mkdtempSync('/tmp/setups-workspace-'),out=process.env.QA_OUT||tmp,port=engine==='webkit'?18996:18995,base='http://127.0.0.1:'+port;
 fs.mkdirSync(out,{recursive:true});const server=spawn('python3',['-B','server.py','--port',String(port),'--db',tmp+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true}:{headless:true,executablePath:process.env.QA_WEBKIT_PATH});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce',timezoneId:'Australia/Perth'});p=await c.newPage();p.setDefaultTimeout(12000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({appComplexity:'detailed',navigationVersion:2,workspaceStart:'dashboard',anatomy:false,anatomyBackgroundLoad:false,scheme:'dark',theme:'graphite',motion:'reduce',advancedSetMeasures:true,rirEnabled:true,rpeEnabled:false,tempoEnabled:true,executionEnabled:true,warmupEnabled:true,dropEnabled:true,failureEnabled:true,dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout']}}));});
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  await p.goto(base);await ready();
  await p.evaluate(async()=>{
   const lib=WorkoutStore.getState().exercises.find(e=>e.measurement==='weight_reps');
   const sets=Array.from({length:4},(_,i)=>({id:'compact-set-'+i,type:i===0?'warmup':'normal',weight:20,reps:8,completed:false,effort:i===0?{scale:'rir',value:1}:null,target_effort:null,tempo:i===0?'2-0-1-0':null,execution_focus:null}));
   await WorkoutStore.save('session',{id:'compact-session',name:'Morning Workout',status:'active',notes:'',started_at:new Date().toISOString(),ended_at:null,exercises:[{id:'compact-ex',exercise_id:lib.id,name:lib.name,body_part:lib.body_part,category:lib.category,measurement:lib.measurement,notes:'',rest_seconds:90,sets}]});
   for(let g=0;g<2;g++)await WorkoutStore.save('gym',{id:'compact-gym-'+g,name:g?'Travel Gym':'Revo Innaloo',notes:'',archived:false,version:0});
   for(let i=0;i<40;i++)await WorkoutStore.save('equipment',{id:'compact-equipment-'+i,name:(i<20?'Revo Innaloo':'Travel Gym')+' • Machine '+String(i).padStart(2,'0'),label:'Machine '+String(i).padStart(2,'0'),gym_id:'compact-gym-'+(i<20?0:1),adjustments:[{id:'seat',label:'Seat position',unit:'position'},{id:'back',label:'Backrest position',unit:'position'}],notes:'',archived:false,version:0});
   await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const view=()=>p.evaluate(()=>WorkoutPreferences.workspaces().find(item=>item.key==='setups'));
  assert((await view()).enabled);
  await p.locator('[data-training-trigger][tabindex="0"]').click();
  await p.locator('[data-action=training-view][data-view=setups]').click();
  const library=p.locator('.setups-workspace'),search=library.locator('input[type=search]');
  await search.fill('Travel Gym');assert.equal(await library.locator('.equipment-option').count(),20);
  await search.fill('');await p.screenshot({path:out+'/setups.png'});
  const snapshot=()=>p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));
  const before=await snapshot();
  await library.getByText('Add equipment').click();await p.locator('[data-equipment-gym]').fill('Test Gym');
  await p.locator('[data-equipment-label]').fill('Press');await p.locator('[data-action=equipment-add-component]').click();
  await p.locator('[data-setup-label]').fill('Incline dial');const save=p.locator('#equipment-profile-form [type=submit]');
  await save.click();await save.waitFor({state:'detached'});await search.fill('incline dial');
  const machine=library.locator('.equipment-option');assert.equal(await machine.count(),1);
  await machine.click();await p.locator('[data-equipment-label]').fill('Bench');await save.click();
  await library.getByText('Bench',{exact:true}).click();await p.locator('[data-action=equipment-archive]').click();
  await library.getByText('Archived',{exact:true}).click();await machine.click();await machine.waitFor({state:'detached'});
  await library.getByText('Active',{exact:true}).click();await search.fill('bench');assert.equal(await machine.count(),1);
  assert.equal(await snapshot(),before);
  await p.getByRole('button',{name:'Settings',exact:true}).click();await p.locator('[data-section=display]').click();await p.locator('[data-settings-target=layout]').click();
  await p.locator('[data-workspace-visible=setups]').uncheck({force:true});await p.locator('[data-action=settings-close]').click();
  await p.reload();await ready();assert(!(await view()).enabled);
  assert(await p.evaluate(()=>WorkoutSetupApplication.exerciseSetupsEnabled()));
  await p.locator('[data-tab=groups]').click();
  await p.locator('[data-action=resume]').first().click();
  const card=p.locator('.quick-card'),pad=p.locator('.set-pad-dock'),set=p.locator('.set-number').first();
  await set.click();assert(await card.locator('[data-action=equipment-setup]').isVisible());
  await card.locator('[data-action=equipment-setup]').click();await p.locator('[data-equipment-search]').fill('bench');
  assert.equal(await p.locator('#equipment-results .equipment-option').count(),1);await p.keyboard.press('Escape');
  await p.emulateMedia({reducedMotion:'no-preference'});await p.evaluate(()=>{const settings=JSON.parse(localStorage.getItem('workout.settings'));settings.motion='system';localStorage.setItem('workout.settings',JSON.stringify(settings));WorkoutMotion.configure('system');});
  await set.tap();await p.waitForTimeout(270);
  const start=(await card.boundingBox()).y;
  await card.locator('[data-action=set-effort]').tap();
  const frames=await p.evaluate(async()=>{
   const points=[];
   for(let i=0;i<22;i++){
    await new Promise(requestAnimationFrame);
    const menu=document.querySelector('.quick-card').getBoundingClientRect(),dock=document.querySelector('.set-pad-dock').getBoundingClientRect();
    points.push([menu.top,dock.top-menu.bottom]);
   }
   return points;
  });
  assert(frames.every(([y,gap])=>gap>=0)&&frames[0][0]>frames.at(-1)[0]&&frames.at(-1)[0]<start,JSON.stringify(frames));
  await pad.locator('[data-key=next]').tap();await p.waitForTimeout(320);
  assert(Math.abs((await card.boundingBox()).y-start)<1);await p.keyboard.press('Escape');
  const grip=p.locator('.workout-collapse'),shade=p.locator('.workout-scrim');
  const alpha=()=>shade.evaluate(el=>parseFloat(getComputedStyle(el).backgroundColor.split(',').at(-1)));
  const pull=async distance=>{const b=await grip.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+distance,{steps:7});};
  const full=await alpha();await pull(75);assert((await alpha())<full);await p.mouse.up();
  await p.waitForTimeout(250);assert.equal(await alpha(),full);
  await pull(380);const mid=await alpha();assert(mid>0&&mid<full*.65);
  await p.screenshot({path:out+'/drag.png'});await p.mouse.up();
  await shade.waitFor({state:'detached'});assert.equal(await grip.count(),0);
  await p.locator('[data-action=resume]').first().click();await p.waitForTimeout(500);
  const tapFaded=await p.evaluate(async()=>{
   const shade=document.querySelector('.workout-scrim');
   document.querySelector('.workout-collapse').click();
   for(let t=0;t<50&&shade.isConnected;t++){
    await new Promise(requestAnimationFrame);
    const alpha=parseFloat(getComputedStyle(shade).backgroundColor.split(',').at(-1));
    if(alpha>0&&alpha<.47)return true;
   }
   return false;
  });
  assert(tapFaded);await shade.waitFor({state:'detached'});
  for(const level of ['some','simple','detailed']){
   await p.evaluate(level=>{const settings=JSON.parse(localStorage.getItem('workout.settings'));settings.appComplexity=level;settings.hiddenWorkspaces=[];localStorage.setItem('workout.settings',JSON.stringify(settings));},level);
   assert.equal((await view()).enabled,level==='detailed');
  }
  assert.deepEqual(errors,[]);console.log('PASS Setups library, history isolation, independent visibility, complexity, live picker, shared menu motion and Social swipe, reversal and tap shade.');
 }catch(e){if(p){await p.screenshot({path:out+'/'+engine+'-failure.png'}).catch(()=>{});fs.writeFileSync(out+'/'+engine+'-failure.txt',await p.locator('body').innerText().catch(()=>''));}throw e;}finally{await browser?.close();server.kill();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
