/* Observe real rendered frames using an isolated server, browser and disposable records. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/sheet-motion-'),out=process.env.QA_OUT||'../evidence/motion';fs.mkdirSync(out,{recursive:true});
 const port=18927,base='http://127.0.0.1:'+port,server=spawn('python3',['-B','server.py','--port',String(port),'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await c.newPage(),errors=[],results=[];
  p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',motion:'system',anatomyBackgroundLoad:false})));
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById('app-launch'));
  await p.evaluate(async()=>{
   const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');
   const ex={id:'motion-ex',exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:0,sets:[{id:'motion-set',type:'normal',weight:60,reps:8,duration:null,distance:null,completed:false,completed_at:null,effort:null,target_effort:null}]};
   await WorkoutStore.save('session',{id:'motion-active',name:'Motion check',notes:'',status:'active',started_at:new Date().toISOString(),ended_at:null,template_id:null,version:0,exercises:[ex]});
   await WorkoutStore.save('session',{id:'motion-history',name:'History check',notes:'',status:'completed',started_at:new Date(Date.now()-3600000).toISOString(),ended_at:new Date().toISOString(),template_id:null,version:0,exercises:[ex]});
   await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));
  async function action(name,id,plan=false){await p.evaluate(({name,id,plan})=>{const b=document.createElement('button');b.dataset[plan?'planAction':'action']=name;if(id)b.dataset.id=id;document.body.append(b);b.click();b.remove();},{name,id,plan});}
  async function trace(selector,trigger,exit=false){
   const frames=await p.evaluate(async({selector,trigger})=>{
    const frames=[],start=performance.now();
    if(trigger.name){const b=document.createElement('button');b.dataset[trigger.plan?'planAction':'action']=trigger.name;if(trigger.id)b.dataset.id=trigger.id;document.body.append(b);b.click();b.remove();}
    else document.querySelector(trigger.click).click();
    for(let i=0;i<30;i++)await Promise.resolve();
    await new Promise(resolve=>{function tick(){const e=document.querySelector(selector);frames.push(e?{time:performance.now()-start,y:new DOMMatrix(getComputedStyle(e).transform).m42,top:e.getBoundingClientRect().top,opacity:getComputedStyle(e).opacity,height:e.offsetHeight}:null);if(performance.now()-start<600)requestAnimationFrame(tick);else resolve();}tick();});return frames;
   },{selector,trigger});
   const visible=frames.filter(Boolean);assert(visible.length>3,'Motion must retain the visible surface');
   assert(visible.every(f=>f.opacity==='1'),'The surface slides at full opacity');
   if(exit==='parent'){assert(visible.some(f=>f.y>40));assert.equal(frames.at(-1).y,0);}
   else if(exit){assert.equal(frames.at(-1),null);assert(visible.some(f=>f.y>40),'Exit must travel down, beyond the old 6px fade');}
   else{assert(visible[0].y>visible[0].height*.7,'Entrance starts below the screen');assert(visible.some(f=>f.y>10&&f.y<visible[0].y*.8));assert.equal(visible.at(-1).y,0);}
   results.push({selector,trigger,exit,frames});return frames;
  }
  for(const [width,height] of [[320,568],[390,844],[768,900]]){
   await p.setViewportSize({width,height});
   await trace('.active-workout',{name:'resume'});
   await trace('.set-pad-dock',{click:'[data-set-field=weight]'});
   await p.screenshot({path:out+'/keypad-'+width+'.png'});
   await p.locator('[data-set-field=reps]').evaluate(e=>e.click());assert.equal(await p.locator('.set-pad-dock').evaluate(e=>e.getAnimations().length),0,'Switching fields must not replay entrance');
   await trace('.set-pad-dock',{click:'.set-pad-grip'},true);
   await trace('.set-pad-dock',{click:'[data-set-field=weight]'});
   // Reopen during exit. The old callback must not remove the reused keypad.
   await p.evaluate(()=>{document.querySelector('.set-pad-grip').click();setTimeout(()=>document.querySelector('[data-set-field=reps]').click(),75);});
   await p.waitForTimeout(600);assert.equal(await p.locator('.set-pad-dock').count(),1);assert.equal(await p.locator('.set-pad-dock').evaluate(e=>e.inert),false);assert.equal(await p.locator('.set-pad-active').getAttribute('data-set-field'),'reps');
   await trace('.set-pad-dock',{click:'.editor h1,.editor .editor-toolbar'},true);
   await trace('#modal-root .sheet',{name:'timer-open'});
   await trace('#modal-root .sheet',{click:'#modal-root .sheet-grabber'},true);
   await trace('.active-workout',{name:'minimize-editor'},true);
   await trace('#modal-root .sheet',{name:'open-session',id:'motion-history'});
   await trace('#modal-root .sheet',{click:'#modal-root [data-action=history-options]'});
   await trace('#modal-root .sheet',{click:'#modal-root .sheet-grabber'},'parent');
   // Nested close retains the parent; it should not itself rise again.
   assert.equal(await p.locator('#modal-root .history-summary-sheet').count(),1);
   await trace('#modal-root .sheet',{click:'#modal-root .sheet-grabber'},true);
   await trace('#planner-modal-root .planner-modal',{name:'choose-muscles',plan:true});
   await trace('#planner-modal-root .planner-modal',{click:'#planner-modal-root .sheet-grabber'},true);
  }
  await p.emulateMedia({reducedMotion:'reduce'});await action('resume');await p.locator('.active-workout').waitFor();
  await p.locator('[data-set-field=weight]').evaluate(e=>e.click());assert.equal(await p.locator('.set-pad-dock').evaluate(e=>e.getAnimations().length),0);
  await p.locator('.set-pad-grip').evaluate(e=>e.click());assert.equal(await p.locator('.set-pad-dock').count(),0);
  await action('minimize-editor');await p.locator('.active-workout').waitFor({state:'detached'});
  await action('timer-open');await p.locator('#modal-root .sheet-grabber').evaluate(e=>e.click());assert.equal(await p.locator('#modal-root .sheet').count(),0);
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),records);assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/frames.json',JSON.stringify(results,null,2));console.log(JSON.stringify({passed:true,layouts:3,sequences:results.length,frames:results.reduce((n,r)=>n+r.frames.length,0),reopen:true,reducedMotion:true,recordsUnchanged:true,errors}));
 }finally{server.kill();if(browser)await browser.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
