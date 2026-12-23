const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.QA_OUT||fs.mkdtempSync('/tmp/navigation-anchor-evidence-');fs.mkdirSync(out,{recursive:true});
 const dir=fs.mkdtempSync('/tmp/navigation-anchor-'),base='http://127.0.0.1:18962';
 const server=spawn('python3',['-B','server.py','--port','18962','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await c.newPage(),errors=[],results=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
  await p.addInitScript(()=>localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',scheme:'dark',motion:'system',anatomyBackgroundLoad:false})));
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  await p.evaluate(async()=>{await WorkoutStore.save('session',{id:'navigation-anchor-workout',name:'Navigation anchor QA',status:'active',started_at:new Date().toISOString(),ended_at:null,template_id:null,notes:'',version:0,exercises:[]});await WorkoutStore.sync();});
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);await p.locator('.active-bar').waitFor();
  const original=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));
  const cdp=await c.newCDPSession(p);
  const rects=()=>p.evaluate(()=>Object.fromEntries(['.bottom-nav','.active-bar'].map(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return[selector,{x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom}];})));
  function same(actual,expected,label){for(const selector of Object.keys(expected))for(const key of Object.keys(expected[selector]))assert(Math.abs(actual[selector][key]-expected[selector][key])<.5,`${label}: ${selector}.${key}: ${actual[selector][key]} != ${expected[selector][key]}`);}
  async function touch(type,point){await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});}
  async function open(){await p.locator('.active-bar').click();await p.locator('.active-workout').waitFor();await p.waitForTimeout(360);}
  for(const config of [
   {width:390,height:844,top:47,bottom:34,scroll:0},
   {width:390,height:844,top:47,bottom:34,scroll:500},
   {width:320,height:568,top:0,bottom:0,scroll:0},
   {width:430,height:932,top:59,bottom:34,scroll:0},
   {width:844,height:390,top:0,bottom:21,scroll:0},
   {width:1024,height:900,top:0,bottom:0,scroll:0}
  ])for(const motion of ['no-preference','reduce']){
   await p.setViewportSize(config);await p.emulateMedia({reducedMotion:motion});
   await p.evaluate(({top,bottom,scroll})=>{document.documentElement.style.setProperty('--safe-top',top+'px');document.documentElement.style.setProperty('--safe-bottom',bottom+'px');window.scrollTo(0,scroll);},config);
   await p.waitForTimeout(100);const origin=await rects(),scroll=await p.evaluate(()=>scrollY);
   await p.evaluate(()=>window.anchorNav=document.querySelector('.bottom-nav'));
   await open();same(await rects(),origin,'open');
   // iOS standalone can size the snapshot wrapper short of the screen. Model
   // that geometry explicitly; its fixed children must still use the viewport.
   await p.locator('.gesture-background-floating').evaluate((e,gap)=>{e.style.bottom='auto';e.style.height=`calc(100dvh - ${gap}px)`;},47);
   same(await rects(),origin,'short snapshot wrapper');
   if(!results.length){
    // Negative control: the previous transform reproduces the 47px lift under
    // the same containing-box mismatch, proving this check catches the bug.
    await p.locator('.gesture-background-floating').evaluate(e=>e.style.transform='translateZ(0)');
    const before=await rects();assert(Math.abs(before['.bottom-nav'].y-origin['.bottom-nav'].y+47)<.5);
    await p.locator('.gesture-background-floating').evaluate(e=>e.style.removeProperty('transform'));
   }
   const b=await p.locator('.workout-collapse').boundingBox(),point={x:b.x+b.width/2,y:b.y+b.height/2};
   await touch('touchStart',point);await touch('touchMove',{x:point.x,y:point.y+Math.min(190,config.height/2)});await p.waitForTimeout(100);
   same(await rects(),origin,'held');await touch('touchCancel');await p.waitForTimeout(250);same(await rects(),origin,'cancelled');
   await p.evaluate(()=>{window.navFrames=[];window.sampleNavigation=true;function frame(){const nav=document.querySelector('.bottom-nav'),pill=document.querySelector('.active-bar');window.navFrames.push({nav:nav?.getBoundingClientRect().toJSON(),pill:pill?.getBoundingClientRect().toJSON(),sheet:!!document.querySelector('.active-workout')});if(window.sampleNavigation)requestAnimationFrame(frame);}requestAnimationFrame(frame);});
   await touch('touchStart',point);await touch('touchMove',{x:point.x,y:point.y+Math.min(190,config.height/2)});await p.waitForTimeout(100);
   if(!results.length)await p.screenshot({path:out+'/held-collapse.png'});
   await touch('touchEnd');await p.locator('.active-workout').waitFor({state:'detached'});await p.waitForTimeout(200);
   const frames=await p.evaluate(()=>{window.sampleNavigation=false;return window.navFrames;});
   assert(frames.some(f=>f.sheet)&&frames.some(f=>!f.sheet));
   for(const [i,frame] of frames.entries())for(const [name,selector] of [['nav','.bottom-nav'],['pill','.active-bar']]){assert(frame[name],`${name} missing at frame ${i}`);same({[selector]:frame[name]},{[selector]:origin[selector]},`frame ${i}`);}
   same(await rects(),origin,'returned');assert.equal(await p.evaluate(()=>scrollY),scroll);assert(await p.evaluate(()=>window.anchorNav===document.querySelector('.bottom-nav')));
   await open();await p.locator('[data-action=minimize-editor]').click();await p.locator('.active-workout').waitFor({state:'detached'});same(await rects(),origin,'tap minimize');
   results.push({...config,motion,frames:frames.length,origin});
  }
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),original);assert.deepEqual(errors,[]);
  await p.screenshot({path:out+'/returned-navigation.png'});
  const evidence={passed:true,layouts:results.length,frames:results.reduce((n,r)=>n+r.frames,0),negativeControlLift:47,results,pageErrors:errors};
  fs.writeFileSync(out+'/verification.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify({passed:true,layouts:evidence.layouts,frames:evidence.frames,negativeControlLift:47,pageErrors:errors}));
 }finally{server.kill();if(browser)await browser.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
