const {spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/checkmark-qa-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18612','--db',dir+'/qa.db']);let browser,stderr='';server.stderr.on('data',d=>stderr+=d);
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844}}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  await p.goto('http://127.0.0.1:18612');await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  await p.evaluate(()=>localStorage.setItem('workout.settings',JSON.stringify({restTimer:false})));await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  await p.locator('[data-action="start-empty"]').click();await p.locator('[data-action="add-exercises"]').click();await p.locator('[data-search="picker"]').fill('Bench Press');await p.locator('[data-action="pick-exercise"]').first().click();await p.locator('[data-action="add-picked"]').click();
  await p.locator('[data-action="toggle-set"]').first().waitFor();
  for(let count=await p.locator('[data-action="toggle-set"]').count();count<3;count++){await p.locator('[data-action="add-set"]').click();await p.locator('[data-action="toggle-set"]').nth(count).waitFor();}
  for(let i=0;i<3;i++){await p.locator('[data-set-field="weight"]').nth(i).fill('20');await p.locator('[data-set-field="reps"]').nth(i).fill('8');}
  assert(await p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active').exercises[0].rest_seconds>0));
  const checks=p.locator('[data-action="toggle-set"]');
  async function verify(expected){await p.waitForFunction(expected=>{const s=WorkoutStore.getState().sessions.find(s=>s.status==='active');return JSON.stringify(s.exercises[0].sets.map(x=>!!x.completed))===JSON.stringify(expected)},expected);assert.deepEqual(await checks.evaluateAll(es=>es.map(e=>e.getAttribute('aria-pressed')==='true')),expected,'visible checkmarks must match saved completion without another action');assert.equal(await p.locator('[data-rest-banner]').count(),0);}
  await checks.nth(0).click();await verify([true,false,false]);
  await checks.nth(1).click();await verify([true,true,false]);
  await checks.nth(2).click();await verify([true,true,true]);
  await checks.nth(1).click();await verify([true,false,true]);
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);await p.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);
  await checks.nth(1).click();await verify([true,true,true]);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-action="resume"]').first().click();await verify([true,true,true]);
  await context.setOffline(false);await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  await p.evaluate(()=>localStorage.setItem('workout.settings',JSON.stringify({restTimer:true})));await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-action="resume"]').first().click();await checks.nth(0).click();await checks.nth(0).click();await p.locator('[data-rest-banner]').waitFor();assert.equal(await checks.nth(0).getAttribute('aria-pressed'),'true');assert.deepEqual(errors,[]);
  console.log('PASS: immediate checkmarks for sequential completion/undo with rest disabled; offline save/reload/sync; enabled rest timer preserved.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
