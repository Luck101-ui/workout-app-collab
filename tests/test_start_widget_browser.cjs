// Measure visible button edges against the dashboard card on a disposable server.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/start-widget-'),out=process.env.QA_OUT||dir;
 fs.mkdirSync(out,{recursive:true});
 const port=process.env.QA_PORT||'19429';
 const server=spawn('python3',['-B','server.py','--port',port,'--db',path.join(dir,'qa.db')],{cwd:path.resolve(__dirname,'..'),stdio:['ignore','pipe','inherit']});
 let browser;
 try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server exited');})]);
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  p.setDefaultTimeout(10000);
  const card=p.locator('#app>.screen [data-dashboard-module="start-workout"]');
  await p.addInitScript(()=>{
   if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({
    navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,templates:true,theme:'graphite',scheme:'dark',anatomyBackgroundLoad:false
   }));
  });
  const measure=async(count)=>{
   await card.waitFor();
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
   const gaps=await card.evaluate(el=>{
    const frame=el.getBoundingClientRect();
    const buttons=[...el.querySelectorAll('.quick-workout-actions button')].map(b=>b.getBoundingClientRect());
    return {top:buttons[0].top-frame.top,bottom:frame.bottom-buttons.at(-1).bottom,
     sides:buttons.map(b=>[b.left-frame.left,frame.right-b.right])};
   });
   assert.equal(gaps.sides.length,count);
   assert.ok(gaps.top>=0&&Math.abs(gaps.top-gaps.bottom)<=1,JSON.stringify(gaps));
   for(const [left,right] of gaps.sides)assert.ok(left>=0&&Math.abs(left-right)<=1,JSON.stringify(gaps));
   return gaps;
  };
  await p.goto('http://127.0.0.1:'+port);
  await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  console.log('Default',await measure(2));
  await p.screenshot({path:path.join(out,'training.png')});
  await card.locator('[data-action=quick-templates]').click();
  await p.locator('#modal-root .template-chooser').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('#modal-root .template-chooser').waitFor({state:'detached'});
  for(const templates of [true,false]){
   if(!templates){
    await p.evaluate(()=>localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),templates:false})));
    await p.reload();
   }
   for(const [width,height] of [[320,568],[390,844],[430,932],[960,768]]){
    await p.setViewportSize({width,height});
    for(const textSize of [100,120]){
     await p.evaluate(textSize=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize}),textSize);
     await measure(templates?2:1);
    }
   }
  }
  await card.locator('[data-action=quick-start]').click();
  await p.locator('.active-workout [data-action=minimize-editor]').click();
  await p.locator('.active-workout').waitFor({state:'detached'});
  await card.locator('[data-action=resume]').waitFor();
  console.log('Resume',await measure(1));
 }finally{await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
