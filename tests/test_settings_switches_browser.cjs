const {spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/tracking-browser-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18594','--db',dir+'/qa.db']);let browser,stderr='';server.stderr.on('data',d=>stderr+=d);
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(()=>{window.soundCount=0;const Audio=window.AudioContext;if(Audio)window.AudioContext=class extends Audio{createOscillator(){window.soundCount++;return super.createOscillator();}};});
  await p.goto('http://127.0.0.1:18594');await p.waitForFunction(()=>WorkoutStore.getState().initialized);

  const settings=async()=>p.getByRole('button',{name:'Settings',exact:true}).click(),close=()=>p.locator('[data-action="settings-close"]').click();
  await settings();
  for(const section of ['tracking','display','accessibility','layout','feature-templates','feature-anatomy','groups']){
   await p.locator(`[data-section="${section}"]`).first().click();
   for(const el of await p.locator('.settings-page input[type="checkbox"]').all()){assert.equal(await el.getAttribute('role'),'switch');assert(await el.evaluate(e=>e.parentElement.classList.contains('core-switch')));}
   for(const width of [320,390,430]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
   await p.locator('[data-action="settings-back"]').click();
  }
  await p.setViewportSize({width:390,height:844});await p.locator('[data-section="tracking"]').click();const toggle=p.locator('[data-setting="supersetsEnabled"]');await toggle.uncheck();assert.equal(await p.evaluate(()=>WorkoutTracking.preferences().supersetsEnabled),false);await toggle.focus();await p.keyboard.press('Space');assert(await p.locator('[data-setting="supersetsEnabled"]').isChecked());
  assert.equal(await p.locator('[data-setting="rpeEnabled"]').evaluate(e=>getComputedStyle(e.nextElementSibling,'::before').backgroundColor),'rgb(255, 255, 255)');await p.locator('[data-setting="rpeEnabled"]').uncheck();assert.equal(await p.locator('[data-setting="rpeEnabled"]').evaluate(e=>getComputedStyle(e.nextElementSibling,'::before').backgroundColor),'rgb(255, 255, 255)');
  await p.locator('[data-setting="restTimer"]').uncheck();assert(await p.locator('[data-setting="restSound"]').isDisabled());assert.equal(await p.locator('[data-setting="restSound"]').evaluate(e=>getComputedStyle(e.nextElementSibling).opacity),'0.4');await p.screenshot({path:'/tmp/workout-settings-switches.png'});
  await close();await p.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await settings();await p.locator('[data-section="tracking"]').click();assert.equal(await p.locator('[data-setting="rpeEnabled"]').isChecked(),false);assert(await p.locator('[data-setting="restSound"]').isDisabled());await p.locator('[data-action="settings-reset"]').click();assert(await p.locator('[data-setting="rpeEnabled"]').isChecked());assert.equal(await p.locator('[data-setting="restSound"]').isDisabled(),false);assert.deepEqual(errors,[]);
  console.log('PASS: switches across settings sections; phone widths; keyboard/tap; white thumb both states; disabled dependency; offline persistence/reset.');
 }catch(e){console.error('Server tail:',stderr.slice(-1000));throw e;}finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
