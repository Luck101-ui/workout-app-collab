const {spawn}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

// Exercise the packaged native UI and generated store against a disposable
// bridge. No personal database, account, payment or remote sync is involved.
const bridge=`(()=>{
 const key='qa.native.state';let state=JSON.parse(localStorage.getItem(key)||'null')||window.__nativeSeed;
 const clone=value=>structuredClone(value);
 window.WorkoutNative={
  open:async()=>{},load:async()=>clone(state),syncEnabled:()=>false,syncConfigured:()=>false,
  transaction:async change=>{if(window.__failSave)throw Error('Device storage is full');const next=clone(state),result=await change(next);localStorage.setItem(key,JSON.stringify(next));state=next;return {state:clone(state),result};},
  exportData:async data=>{window.__exported=clone(data);return data;}
 };
 window.WorkoutNativeUpdates={init:async()=>{},check:async()=>null,refresh:async()=>null};
 const fetch=window.fetch.bind(window);window.fetch=(input,options)=>{
  const pathname=new URL(typeof input==='string'?input:input.url,location.href).pathname;
  if(pathname==='/api/accounts/context')return Promise.resolve(Response.json({enabled:false,admin:true,account:{id:'qa-local',kind:'owner',name:'Local profile',active:true}}));
  if(pathname.startsWith('/api/'))return Promise.reject(Error('This feature needs a configured server connection. Your workouts are saved locally.'));
  return fetch(input,options);
 };
})();`;

(async()=>{
 const {NodeDriver}=await import('../native/database/node-driver.mjs');
 const {Repository,migrate}=await import('../native/database/repository.mjs');
 const {readMigrations}=await import('../native/database/files.mjs');
 const driver=new NodeDriver();await migrate(driver,await readMigrations());
 await driver.execute(fs.readFileSync(path.join(require('node:path').resolve(__dirname,'..'),'native/database/catalogue.sql'),'utf8'));
 const repository=new Repository(driver);await repository.init();const seed=structuredClone(repository.state);driver.close();
 const out=process.env.QA_OUT||path.join(require('node:path').resolve(__dirname,'..'),'native/artifacts/sync-pro-ui');fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-u','-m','http.server','18613','--bind','127.0.0.1','--directory',path.join(require('node:path').resolve(__dirname,'..'),'native/dist')]);
 let browser,stderr='';server.stderr.on('data',data=>stderr+=data);
 try{
  await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('exit',code=>reject(Error('Preview server '+code+' '+stderr)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await context.addInitScript(seed=>{window.__nativeSeed=seed;},seed);
  await context.route('**/native/runtime.js',route=>route.fulfill({contentType:'application/javascript',body:bridge}));
  const page=await context.newPage(),errors=[],requests=[];page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))requests.push(r.url());});
  const ready=()=>page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&document.querySelector('[data-action="settings"]'));
  const settled=()=>page.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
  const settings=async()=>{
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.locator('[data-action="settings-data"]').waitFor();
    assert.equal(await page.locator('[data-section=server-admin]').count(),0);
    await page.locator('[data-action="settings-data"]').click();
    await settled();
  };
  const toggle=()=>page.getByRole('switch',{name:'Sync · Pro',exact:true});
  const persisted=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('qa.native.state')));
  await page.goto('http://127.0.0.1:18613/');await ready();await page.getByRole('button',{name:'History',exact:true}).click();
  console.log('Visible Social controls:', await page.locator('[data-tab="groups"]:visible').count());
  // Three actual saves through the packaged store create three queued changes.
  await page.evaluate(async()=>{for(let i=1;i<=3;i++)await WorkoutStore.save('gym',{id:'qa-gym-'+i,name:'QA gym '+i,notes:'',archived:false});});
  await page.waitForFunction(()=>WorkoutStore.getState().pending===3);
  const before=await persisted();
  assert.equal(await page.locator('[data-sync-line]:visible').count(),0);
  await page.screenshot({path:path.join(out,'history-sync-off.png')});
  await settings();assert.equal(await toggle().isChecked(),false);
  assert.equal(await page.locator('[data-sync-settings-status]').innerText(),'Saved on this phone');
  assert.equal(await page.getByRole('button',{name:'Sync Now',exact:true}).isVisible(),false);
  await page.screenshot({path:path.join(out,'sync-off.png')});
  const center=page.locator('[data-sync-center]');
  assert.match(await center.textContent(),/Pending changes3/);
  assert.match(await center.textContent(),/Sync off/);
  await page.getByRole('button',{name:'Check integrity'}).click();
  await page.waitForFunction(()=>document.querySelector('[data-sync-center]').textContent.includes('Could not check SQLite'));
  assert.match(await center.textContent(),/Pending changes3/);
  assert.deepEqual(await persisted(),before);
  await toggle().check();assert.equal(await toggle().isChecked(),true);
  assert.equal(await page.locator('[data-sync-settings-status]').innerText(),'Saved on phone · 3 waiting to sync');
  assert.equal(await page.locator('[data-sync-line]:visible').innerText(),'Saved on phone · 3 waiting to sync');
  assert(await page.getByRole('button',{name:'Sync Now',exact:true}).isDisabled());
  assert(await page.getByRole('button',{name:'Connect account',exact:true}).isEnabled());
  assert.equal(await page.locator('[data-sync-preview-note]:visible').innerText(),'Connect your personal profile to sync existing workouts and future edits.');
  await page.locator('[data-action="settings-close"]').click();await settled();await page.screenshot({path:path.join(out,'history-sync-on.png')});await settings();
  await toggle().focus();await page.keyboard.press('Space');
  assert.equal(await toggle().isChecked(),false);assert(await toggle().evaluate(el=>el===document.activeElement));
  assert.equal(await page.locator('[data-sync-line]:visible').count(),0);
  await page.keyboard.press('Space');assert.equal(await toggle().isChecked(),true);
  for(const width of [320,390,430]){
   await page.setViewportSize({width,height:844});await settled();
   const frame=await page.locator('.settings-page').boundingBox();assert(frame.y>=0&&frame.y+frame.height<=845,'Settings must fit the viewport');
   const switchBox=await toggle().boundingBox();assert(switchBox.y>=frame.y&&switchBox.y+switchBox.height<=845);
   assert(await page.locator('.settings-page').evaluate(el=>el.scrollWidth<=el.clientWidth));
   assert(await toggle().isVisible());
  }
  await page.setViewportSize({width:390,height:844});await settled();await page.screenshot({path:path.join(out,'sync-on.png')});
  assert.deepEqual(await persisted(),before,'Toggling must not mutate data or queued revisions');
  await page.reload();await ready();assert.equal(await page.locator('[data-sync-line]:visible').innerText(),'Saved on phone · 3 waiting to sync');
  await settings();assert(await toggle().isChecked());await toggle().uncheck();
  await page.reload();await ready();assert.equal(await page.locator('[data-sync-line]:visible').count(),0);
  await settings();assert.equal(await toggle().isChecked(),false);
  await page.getByRole('button',{name:'Export Backup',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.__exported.outbox.length),3);
  // A local save error is always visible, even with sync status switched off.
  await page.evaluate(async()=>{window.__failSave=true;try{await WorkoutStore.save('gym',{id:'qa-failed',name:'Must not save',notes:'',archived:false});}catch{}});
  await page.waitForFunction(()=>document.querySelector('[data-sync-line]')?.textContent.includes('Not saved'));
  assert.match(await page.locator('[data-sync-line]:visible').innerText(),/Not saved.*Device storage is full/);
  // The local save error uses the live status line. The separate alert is for server warnings.
  assert.match(await page.locator('[data-sync-settings-status]:visible').innerText(),/Not saved.*Device storage is full/);
  assert.equal(await page.locator('[data-sync-settings-error]:visible').count(),0);
  assert.deepEqual(await persisted(),before,'Failed save must preserve the existing records and queue');
  await page.evaluate(async()=>{window.__failSave=false;await WorkoutStore.save('gym',{id:'qa-recovered',name:'Recovered save',notes:'',archived:false});});
  await page.waitForFunction(()=>!WorkoutStore.getState().saveError);
  assert.equal(await page.locator('[data-sync-line]:visible').count(),0);
  // A never-linked phone can review local duplicates without an HTTP call.
  await page.evaluate(async()=>{
    window.WorkoutNative.workspace=()=>'';
    const base={status:'completed',name:'Local training',notes:'',template_id:null,exercises:[],
      started_at:'2026-11-09T03:00:00Z',ended_at:'2026-11-09T04:00:00Z'};
    for(const id of ['local-one','local-two'])await WorkoutStore.save('session',{...base,id});
    const item=WorkoutStore.reviewItems().pending[0];
    if(item?.mode!=='duplicate')throw Error('Missing local duplicate');
    await WorkoutStore.applyReview(item,'archive-a');
    const decision=WorkoutStore.reviewItems().history[0];
    if(WorkoutStore.getState().sessions.filter(w=>w.status==='completed').length!==1)throw Error('Local archive failed');
    await WorkoutStore.applyReview(decision,'undo-a');
    if(WorkoutStore.getState().sessions.filter(w=>w.status==='completed').length!==2)throw Error('Local restore failed');
  });
  assert.deepEqual((await persisted()).outbox.slice(0,3),before.outbox);
  // Simulate a conflict in the isolated view; do not resolve or discard it.
  await page.evaluate(()=>{const get=WorkoutStore.getState;WorkoutStore.getState=()=>({...get(),conflict:{kind:'session'}});window.dispatchEvent(new Event('offline'));});
  await page.waitForFunction(()=>document.querySelector('[data-sync-line]')?.textContent.includes('needs your review'));
  assert.match(await page.locator('[data-sync-line]:visible').innerText(),/needs your review/);
  assert(await page.getByRole('button',{name:'Keep This Phone’s Version',exact:true}).isVisible());
  assert.deepEqual(requests,[],'Preview toggles must not initiate API, account or sync requests');
  assert.deepEqual(errors,[]);
  console.log('PASS: packaged native UI; default off; three pending changes; on/off/keyboard focus; 320/390/430px; reload persistence; unchanged records and queue; export; visible save failures and conflicts; zero backend requests.');
 }finally{await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
