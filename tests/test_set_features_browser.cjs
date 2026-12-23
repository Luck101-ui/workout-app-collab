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
  const current=()=>p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active').exercises[0].sets[0]);
  await settings();
  for(const key of ['rpeEnabled','warmupEnabled','dropEnabled','failureEnabled'])await p.locator(`[data-setting="${key}"]`).uncheck();
  await p.locator('[data-setting="tempoEnabled"]').check();
  for(const width of [320,390,430]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  await p.setViewportSize({width:390,height:844});await p.screenshot({path:'/tmp/workout-tempo-settings.png'});await close();
  await p.locator('[data-action="tab"][data-tab="start"]').click();await p.locator('[data-action="start-empty"]').click();await p.locator('[data-action="add-exercises"]').click();await p.locator('[data-search="picker"]').fill('Bench Press');await p.locator('[data-action="pick-exercise"][data-id="ex-bench-press-barbell"]').click();await p.locator('[data-action="add-picked"]').click();
  await p.locator('[data-action="set-options"]').first().click();
  assert.equal(await p.locator('[data-action="set-type"]').count(),1);assert.match(await p.locator('[data-action="set-effort"]').last().innerText(),/RIR/);
  await p.locator('[data-action="set-tempo"]').click();await p.locator('[name="tempo"]').fill('3-1-x-0');await p.locator('#tempo-form [type="submit"]').click();await sync();assert.equal((await current()).tempo,'3-1-X-0');
  await p.locator('.effort-add').first().click();assert.equal(await p.locator('[data-action="effort-scale"]').count(),1);assert.equal(await p.locator('[data-action="effort-scale"]').innerText(),'RIR');await p.locator('[data-effort-input]').fill('0.5');await p.screenshot({path:'/tmp/workout-tempo-rir.png'});await p.locator('#effort-form [type="submit"]').click();await sync();assert.deepEqual((await current()).effort,{scale:'rir',value:0.5});
  await p.locator('[data-action="minimize-editor"]').click();await settings();await p.locator('[data-setting="rirEnabled"]').uncheck();await p.locator('[data-setting="tempoEnabled"]').uncheck();await close();await p.locator('[data-action="resume"]').first().click();assert.equal(await p.locator('[data-action="set-effort"]').count(),0);
  await p.locator('[data-action="set-options"]').first().click();assert.equal(await p.locator('[data-action="set-tempo"]').count(),0);assert.equal(await p.locator('[data-action="set-effort"]').count(),0);await p.locator('[data-action="close-modal"]').click();assert.equal((await current()).tempo,'3-1-X-0');assert.equal((await current()).effort.scale,'rir');
  await p.locator('[data-action="minimize-editor"]').click();await settings();await p.locator('[data-setting="rpeEnabled"]').check();await close();await p.locator('[data-action="resume"]').first().click();await p.locator('[data-action="set-options"]').first().click();await p.locator('[data-action="set-effort"]').last().click();assert.equal(await p.locator('[data-action="effort-scale"]').count(),1);assert.equal(await p.locator('[data-action="effort-scale"]').innerText(),'RPE');assert.equal(await p.locator('[data-effort-input]').inputValue(),'');await p.locator('#effort-form [type="submit"]').click();assert.equal((await current()).effort.scale,'rir','untouched disabled rating survives');
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal((await current()).tempo,'3-1-X-0');assert.equal(await p.evaluate(()=>WorkoutTracking.scales().join(',')),'rpe');assert.deepEqual(errors,[]);
  console.log('PASS: feature toggles, normal-only menu, RIR-only/RPE-only/no-effort menus, no silent rating conversion, tempo save/sync, hidden-data preservation, offline persistence, phone widths.');
 }catch(e){console.error('Server tail:',stderr.slice(-1000));throw e;}finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
