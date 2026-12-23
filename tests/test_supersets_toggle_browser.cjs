const {spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/tracking-browser-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18594','--db',dir+'/qa.db']);let browser,stderr='';server.stderr.on('data',d=>stderr+=d);
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(()=>{window.soundCount=0;const Audio=window.AudioContext;if(Audio)window.AudioContext=class extends Audio{createOscillator(){window.soundCount++;return super.createOscillator();}};});
  await p.goto('http://127.0.0.1:18594');await p.waitForFunction(()=>WorkoutStore.getState().initialized);

  const settings=async()=>{await p.getByRole('button',{name:'Settings',exact:true}).click();await p.locator('[data-section="tracking"]').click();};
  const close=()=>p.locator('[data-action="settings-close"]').click();
  const sync=async()=>{await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);};
  await settings();assert(await p.locator('[data-setting="supersetsEnabled"]').isChecked());await close();
  await p.locator('[data-action="tab"][data-tab="start"]').click();await p.locator('[data-action="start-empty"]').click();await p.locator('[data-action="add-exercises"]').click();
  await p.locator('[data-action="pick-exercise"]').nth(0).click();await p.locator('[data-action="pick-exercise"]').nth(1).click();await p.locator('[data-picker-superset]').check();await p.locator('[data-action="add-picked"]').click();await sync();
  assert.equal(await p.locator('[data-action="superset-options"]').count(),0);
  const before=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));assert.equal(await p.locator('.exercise-card.superset').count(),2);
  await p.locator('[data-action="minimize-editor"]').click();await settings();await p.locator('[data-setting="supersetsEnabled"]').uncheck();await close();await p.locator('[data-action="resume"]').first().click();
  assert.equal(await p.locator('[data-action="superset-options"]').count(),0);assert.equal(await p.locator('.exercise-card.superset').count(),0);
  await p.locator('[data-action="exercise-options"]').first().click();assert.equal(await p.locator('[data-action="superset-options"]').count(),0);await p.locator('[data-action="close-modal"]').click();
  await p.locator('[data-action="add-exercises"]').click();await p.locator('[data-action="pick-exercise"]').nth(0).click();await p.locator('[data-action="pick-exercise"]').nth(1).click();assert.equal(await p.locator('[data-picker-superset]').count(),0);await p.locator('[data-action="close-modal"]').click();assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),before);
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await p.evaluate(()=>WorkoutTracking.preferences().supersetsEnabled),false);
  if(await p.locator('[data-action="minimize-editor"]').count())await p.locator('[data-action="minimize-editor"]').click();await settings();await p.locator('[data-setting="supersetsEnabled"]').check();await close();await p.locator('[data-action="resume"]').first().click();assert.equal(await p.locator('[data-action="superset-options"]').count(),0);assert.equal(await p.locator('.exercise-card.superset').count(),2);assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),before);assert.deepEqual(errors,[]);
  console.log('PASS: default on; group creation; hidden button/menu/picker/styling when off; unchanged saved groups; offline preference; restored controls and groups when re-enabled.');
 }catch(e){console.error('Server tail:',stderr.slice(-1000));throw e;}finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
