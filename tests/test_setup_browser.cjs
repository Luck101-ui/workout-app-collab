/* Isolated real browser, offline IndexedDB, HTTP and both SQL databases. */
const assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');const {join}=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const dir=mkdtempSync(join(tmpdir(),'workout-setup-qa-')),port=18543,base=`http://127.0.0.1:${port}`,db=join(dir,'qa.db'),central=join(dir,'central.db');
 execFileSync('python3',['-B','-c','import time_accounting; import sys; time_accounting._pipeline.initialize(sys.argv[1])',central],{cwd:require('node:path').resolve(__dirname,'..')});
 const server=spawn('python3',['-B',join(require('node:path').resolve(__dirname,'..'),'server.py'),'--port',String(port),'--db',db,'--time-db',central]);let browser;
 try{
  await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('exit',code=>reject(Error(`server ${code}`)));server.stderr.on('data',()=>{});});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();page.setDefaultTimeout(10000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);await page.waitForFunction(()=>window.WorkoutStore?.getState().exercises.length>300);
  // Start an isolated workout two hours ago, so forgotten finish corrections are realistic.
  await page.locator('[data-action="start-empty"]').click();await page.locator('[data-action="editor-options"]').click();await page.locator('[data-action="edit-workout-date"]').click();
  const started=new Date(Date.now()-2*3600000);const local=new Date(started-started.getTimezoneOffset()*60000).toISOString().slice(0,16);
  await page.locator('[name="started"]').fill(local);await page.locator('#date-form button[type="submit"]').click();
  await page.locator('[data-action="add-exercises"]').click();await page.locator('[data-search="picker"]').fill('Back Extension');await page.locator('[data-action="pick-exercise"]').first().click();await page.locator('[data-action="add-picked"]').click();
  await page.locator('[data-action="equipment-setup"]').click();await page.locator('[data-setup-name]').fill('Main gym · Roman chair');
  assert.equal(await page.locator('[data-setup-value]').count(),2);
  await page.locator('[data-setup-value="0"]').fill('40');await page.locator('[data-setup-value="1"]').fill('7');
  await page.setViewportSize({width:320,height:750});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished)));await page.screenshot({path:'/private/tmp/workout-setup-form.png'});
  await page.locator('#equipment-setup-form button[type="submit"]').click();await page.waitForSelector('#equipment-setup-form',{state:'detached'});
  await page.locator('[data-set-field="reps"]').first().fill('12');await page.locator('[data-action="toggle-set"]').first().click();
  await page.locator('[data-action="add-set"]').click();await page.locator('[data-action="equipment-setup"]').click();
  assert.equal(await page.locator('[data-setup-scope]').inputValue(),'remaining');await page.locator('[data-setup-value="1"]').fill('8');await page.locator('#equipment-setup-form button[type="submit"]').click();await page.waitForSelector('#equipment-setup-form',{state:'detached'});
  let state=await page.evaluate(()=>window.WorkoutStore.getState());let ex=state.sessions[0].exercises[0];assert.equal(ex.sets[0].setup.adjustments[1].value,7);assert.equal(ex.sets[1].setup.adjustments[1].value,8);
  // Queue another adjustment offline, reopen, and sync it to SQL exactly once.
  await page.evaluate(()=>window.WorkoutStore.sync());await context.setOffline(true);await page.locator('[data-action="equipment-setup"]').click();await page.locator('[data-setup-value="1"]').fill('9');await page.locator('#equipment-setup-form button[type="submit"]').click();await page.waitForSelector('#equipment-setup-form',{state:'detached'});
  await page.reload();await page.locator('[data-action="resume"]').click();state=await page.evaluate(()=>window.WorkoutStore.getState());assert(state.pending>0);assert.equal(state.sessions[0].exercises[0].setup.adjustments[1].value,9);
  await page.locator('[data-set-field="reps"]').nth(1).fill('10');await page.locator('[data-action="toggle-set"]').nth(1).click();
  await context.setOffline(false);await page.evaluate(()=>window.WorkoutStore.sync());await page.waitForFunction(()=>!window.WorkoutStore.getState().pending);
  await page.locator('[data-action="finish-prompt"]').click();await page.locator('[name="duration_minutes"]').fill('45');await page.locator('#finish-form button[type="submit"]').click();await page.locator('[data-action="show-history"]').click();
  await page.locator('[data-action="open-session"]').first().click();await page.locator('[data-action="editor-options"]').click();await page.locator('[data-action="edit-workout-duration"]').click();await page.locator('[name="duration_minutes"]').fill('30');await page.locator('#duration-form button[type="submit"]').click();await page.waitForSelector('#duration-form',{state:'detached'});
  await page.evaluate(()=>window.WorkoutStore.sync());await page.waitForFunction(()=>!window.WorkoutStore.getState().pending);
  const record=await page.evaluate(()=>window.WorkoutStore.getState().sessions[0]);assert.equal(Date.parse(record.ended_at)-Date.parse(record.started_at),1800000);
  const sql=JSON.parse(execFileSync('python3',['-c',`import sqlite3,json,sys,time
with sqlite3.connect(sys.argv[1]) as c:
 rows=c.execute("SELECT value FROM completed_workout_setup_values WHERE adjustment_label='Pad position' ORDER BY set_id").fetchall()
for attempt in range(100):
 with sqlite3.connect(sys.argv[2]) as c:
  duration=c.execute('SELECT ended_at_utc-started_at_utc FROM workout_time_sessions').fetchone()[0]
 if duration==1800:break
 time.sleep(0.1)
print(json.dumps({'values':sorted([r[0] for r in rows]),'duration':duration}))`,db,central],{encoding:'utf8'}));
  assert.deepEqual(sql,{values:[7,9],duration:1800});
  // Repeat retains suggestions, never confirmed historical settings.
  await page.locator('[data-action="repeat-workout"]').click();await page.waitForFunction(()=>window.WorkoutStore.getState().sessions.some(s=>s.status==='active'));state=await page.evaluate(()=>window.WorkoutStore.getState());ex=state.sessions.find(s=>s.status==='active').exercises[0];assert.equal(ex.setup.confirmed,false);assert(ex.sets.every(s=>s.setup===null));
  await page.locator('[data-action="equipment-confirm"]').click();await page.waitForFunction(()=>window.WorkoutStore.getState().sessions.find(s=>s.status==='active')?.exercises[0]?.setup?.confirmed);state=await page.evaluate(()=>window.WorkoutStore.getState());assert.equal(state.sessions.find(s=>s.status==='active').exercises[0].setup.confirmed,true);
  // Another exercise on the same apparatus shares definitions but no guessed values.
  await page.locator('[data-action="add-exercises"]').click();await page.locator('[data-search="picker"]').fill('Leg Extension');await page.locator('[data-action="pick-exercise"]').first().click();await page.locator('[data-action="add-picked"]').click();await page.locator('[data-action="equipment-setup"]').last().click();
  const equipId=state.equipment[0].id;await page.locator('[data-setup-equipment]').selectOption(equipId);assert.equal(await page.locator('[data-setup-value="0"]').inputValue(),'');
  await page.locator('[data-action="equipment-customize"]').click();await page.locator('[data-setup-add]').click();await page.locator('[data-setup-label="2"]').fill('Support marking');await page.locator('[data-setup-unit="2"]').selectOption('letter');await page.locator('[data-setup-value="2"]').fill('B');
  await page.locator('#equipment-setup-form button[type="submit"]').click();await page.waitForSelector('#equipment-setup-form',{state:'detached'});
  await page.evaluate(()=>window.WorkoutStore.sync());await page.waitForFunction(()=>!window.WorkoutStore.getState().pending);assert.deepEqual(errors,[]);
  console.log('PASS: mobile setup form, independent completed sets, offline reload/sync, both duration controls, normalized and central SQL, repeat confirmation, cross-exercise profiles and letter adjustments');
 }finally{await browser?.close();server.kill();await new Promise(resolve=>server.once('exit',resolve));rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
