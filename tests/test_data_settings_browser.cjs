const {spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/data-settings-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18567','--db',dir+'/qa.db']);let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',no)});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const p=await browser.newPage({serviceWorkers:'block',reducedMotion:'reduce',viewport:{width:390,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  const settings=()=>p.getByRole('button',{name:'Settings',exact:true}).click(),close=async()=>{await p.getByRole('button',{name:'Close Settings sheet',exact:true}).click();await p.locator('.settings-page').waitFor({state:'hidden'});},settled=()=>p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished)));
  await p.goto('http://127.0.0.1:18567');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.querySelector("#app-launch"));
  await settings();await p.locator('[data-section="layout"]').click();await settled();const rect=await p.locator('.settings-page').boundingBox();await p.getByRole('button',{name:'Back to Settings',exact:true}).click();
  await p.getByRole('searchbox').fill('backup');await p.locator('[data-action="settings-data"]').click();await settled();const dataRect=await p.locator('.settings-page').boundingBox();assert.equal(dataRect.y,rect.y);assert.equal(dataRect.height,rect.height);assert.equal(await p.locator('.settings-page').getAttribute('aria-label'),'Data & sync');assert.equal(await p.locator('[data-action="settings-reset"]').count(),0);
  for(const action of ['sync-now','export-data','check-app-update'])assert.equal(await p.locator(`.settings-group [data-action="${action}"]`).count(),1);
  await p.getByRole('button',{name:'Back to Settings',exact:true}).click();assert.equal(await p.getByRole('searchbox').inputValue(),'backup');await p.locator('[data-action="settings-data"]').click();
  await p.getByRole('button',{name:'Sync Now',exact:true}).click();await p.waitForFunction(()=>!WorkoutStore.getState().syncing);assert.equal(await p.locator('[data-sync-settings-status]').innerText(),'Synced');
  const downloadPromise=p.waitForEvent('download');await p.getByRole('button',{name:'Export Backup',exact:true}).click();const download=await downloadPromise;assert.match(download.suggestedFilename(),/^workout-backup-/);assert.equal(JSON.parse(fs.readFileSync(await download.path(),'utf8')).format,'workout-device-backup-v1');
  for(const width of [320,390,430]){await p.setViewportSize({width,height:844});await settled();assert(await p.locator('.settings-page').evaluate(e=>e.scrollWidth<=e.clientWidth));assert(await p.getByRole('button',{name:'Close Settings sheet',exact:true}).isVisible());}
  await p.setViewportSize({width:390,height:844});await settled();await p.screenshot({path:'/tmp/workout-data-settings.png'});
  // Failed update uses the real handler while preserving its row icon and label.
  await p.route('**/api/mutate',route=>route.abort());
  await p.evaluate(async()=>{
   await WorkoutStore.save('session',{id:'retry-session',name:'Update retry test',status:'active',started_at:new Date().toISOString(),ended_at:null,template_id:null,notes:'Queued before update',exercises:[],version:0});
   await WorkoutStore.sync();
  });
  let releaseRequest;const requested=new Promise(ok=>releaseRequest=ok);let releaseResponse;const releaseGate=new Promise(ok=>releaseResponse=ok);
  await p.route('**/api/app-release*',async route=>{releaseRequest();await releaseGate;await route.fulfill({status:503,body:'unavailable'})});
  await p.getByRole('button',{name:'Update App',exact:true}).click();await requested;assert(await p.locator('[data-action="check-app-update"]').isDisabled());assert.equal(await p.locator('[data-app-update-label]').innerText(),'Checking…');releaseResponse();await p.waitForFunction(()=>!document.querySelector('[data-action="check-app-update"]').disabled);assert.equal(await p.locator('[data-action="check-app-update"] svg').count(),2);assert.equal(await p.locator('[data-app-update-label]').innerText(),'Update App');
  assert.match(await p.locator('[data-app-update-status]').innerText(),/try again/i);
  await p.unroute('**/api/app-release*');
  const original=p.url();
  await p.route('**/releases/*/app.js',route=>route.abort());
  await p.getByRole('button',{name:'Update App',exact:true}).click();
  await p.waitForFunction(()=>document.querySelector('[data-app-update-status]')?.textContent.includes('could not finish downloading'));
  assert.equal(p.url(),original);
  assert(await p.getByRole('button',{name:'Update App',exact:true}).isEnabled());
  await p.unroute('**/releases/*/app.js');
  await p.getByRole('button',{name:'Update App',exact:true}).click();
  await p.waitForURL('**/api/open-workout?**');
  await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.querySelector('#app-launch'));
  assert(await p.evaluate(()=>WorkoutStore.getState().pending>0&&WorkoutStore.getState().sessions.some(s=>s.id==='retry-session'&&s.status==='active'&&s.notes==='Queued before update')));
  await p.unroute('**/api/mutate');
  await p.evaluate(()=>WorkoutStore.sync());
  await p.waitForFunction(()=>!WorkoutStore.getState().pending);
  await settings();
  await p.locator('[data-section="about"]').click();
  assert(await p.getByRole('button',{name:'Update App',exact:true}).isVisible());
  await p.getByRole('button',{name:'Add to Home Screen',exact:true}).click();
  assert.equal(await p.locator('.install-steps li').count(),4);
  await close();assert.equal(await p.locator('.settings-page').count(),0);await settings();await p.locator('[data-action="settings-data"]').click();assert.equal(await p.locator('.settings-page').getAttribute('aria-label'),'Data & sync');
  await p.context().setOffline(true);await p.getByRole('button',{name:'Sync Now',exact:true}).click();await p.waitForFunction(()=>!WorkoutStore.getState().syncing);assert.match(await p.locator('[data-sync-settings-status]').innerText(),/Offline|Server unavailable/);
  await close();await p.context().setOffline(false);
  // Simulate a pending conflict only in this isolated browser's view state.
  await p.evaluate(async()=>{const get=WorkoutStore.getState;WorkoutStore.getState=()=>({...get(),conflict:{kind:'session'}});await WorkoutStore.sync()});await p.locator('[data-sync-line]').click();assert(await p.getByRole('button',{name:'Keep This Phone’s Version',exact:true}).isVisible());assert(await p.getByRole('button',{name:'Use Server Version',exact:true}).isVisible());
  assert.deepEqual(errors,[]);console.log('PASS: shared Settings geometry, back/search/close, installation subpage, sync status, backup download, update busy/error labels, Settings entry and sync warning shortcut, offline/conflict display and phone widths.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
