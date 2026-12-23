/* Real DOM regressions. Isolated temporary SQL/browser storage; never uses production. */
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const dir=mkdtempSync(join(tmpdir(),'workout-input-')),port=18539,base=`http://127.0.0.1:${port}`;
 const server=spawn('python3',['-B',join(require('node:path').resolve(__dirname,'..'),'server.py'),'--port',String(port),'--db',join(dir,'qa.sqlite3')]);
 let browser;
 try{
  await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('exit',code=>reject(new Error(`QA server exited ${code}`)));server.stderr.on('data',()=>{});});
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage(),errors=[];page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.motionLog=[];const animate=Element.prototype.animate;Element.prototype.animate=function(frames,options){window.motionLog.push({className:this.className,options});return animate.call(this,frames,options);};});
  await page.goto(base);await page.waitForFunction(()=>window.WorkoutStore?.getState().exercises.length>300);
  async function stableTyping(selector,text){
   const field=page.locator(selector);await field.focus();const handle=await field.elementHandle();
   await field.pressSequentially(text,{delay:1});
   assert.equal(await field.inputValue(),text);await field.press('Backspace');assert.equal(await field.inputValue(),text.slice(0,-1));await field.pressSequentially(text.slice(-1));
   assert(await handle.evaluate(el=>el.isConnected&&document.activeElement===el),'Typing replaced the focused input');
   // Replacement/paste and IME composition must also keep the same DOM node.
   await field.evaluate(el=>{el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));el.value='Café';el.dispatchEvent(new InputEvent('input',{bubbles:true,data:'é',inputType:'insertCompositionText',isComposing:true}));el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'é'}));});
   assert.equal(await field.inputValue(),'Café');assert(await handle.evaluate(el=>el.isConnected&&document.activeElement===el));
   await field.fill('Bench');assert.equal(await field.inputValue(),'Bench');
   assert.equal(await field.evaluate(el=>getComputedStyle(el).outlineStyle),'none');await page.evaluate(()=>window.WorkoutStore.sync());assert(await handle.evaluate(el=>el.isConnected&&document.activeElement===el),'Sync replaced the active input');
   return handle;
  }
  await page.locator('[data-action="tab"][data-tab="exercises"]').click();
  await stableTyping('[data-search="library"]','Seated Bicep Curl');
  assert(await page.locator('[data-search-results="library"] .exercise-row').count()>0);
  await page.locator('[data-search="library"]').fill('zzzzzz');assert.equal(await page.locator('.exercise-row').count(),0);
  await page.locator('[data-action="tab"][data-tab="start"]').click();
  await page.locator('[data-action="start-empty"]').click();await page.locator('[data-action="add-exercises"]').click();
  await stableTyping('[data-search="picker"]','Seated Bicep Curl');
  await page.locator('[data-search="picker"]').fill('Bench Press (Barbell)');await page.locator('[data-action="pick-exercise"]').first().click();await page.locator('[data-action="add-picked"]').click();
  const name=page.locator('[data-editor-field="name"]');await name.fill('');await name.pressSequentially('Fast typing workout',{delay:1});
  const weight=page.locator('[data-set-field="weight"]').first();await weight.fill('12.5');
  await page.waitForFunction(()=>window.WorkoutStore.getState().sessions.some(s=>s.name==='Fast typing workout'&&s.exercises[0]?.sets[0]?.weight===12.5));
  await page.reload();await page.locator('[data-action="resume"]').click();assert.equal(await name.inputValue(),'Fast typing workout');assert.equal(await weight.inputValue(),'12.5');
  await page.locator('[data-action="minimize-editor"]').click();await page.locator('[data-weekly-action="new"]').click();
  const planName=page.locator('#weekly-plan-form [name="name"]'),notes=page.locator('#weekly-plan-form [name="notes"]');
  const notesHandle=await notes.elementHandle();await planName.fill('Rapid plan');await notes.click();await notes.pressSequentially('All letters retained',{delay:1});
  assert(await notesHandle.evaluate(el=>el.isConnected&&document.activeElement===el));
  await page.locator('#weekly-plan-form [type="submit"]').click();await page.waitForSelector('.wk-detail');
  await page.waitForFunction(()=>window.WorkoutStore.getState().weekly_plans.some(p=>p.name==='Rapid plan'&&p.notes==='All letters retained'));
  await page.evaluate(async()=>{const s=WorkoutStore.getState().sessions[0];await WorkoutStore.save('template',{id:'input-template',name:'Bench',folder:'',exercises:s.exercises.map(e=>({...e,sets:e.sets.map(v=>({...v,completed:false,completed_at:null,effort:null}))})),version:0});});
  await page.locator('.wk-rest [data-day="0"]').click();await stableTyping('[data-weekly-search]','Seated Bicep Curl');
  assert.equal(await page.locator('.wk-option').count(),1);
  await page.locator('[data-plan-action="modal-close"]').click();await page.waitForSelector('.planner-modal',{state:'detached'});
  const log=await page.evaluate(()=>window.motionLog);assert(log.some(a=>a.className.includes('planner-modal')));assert(log.some(a=>a.className.includes('screen')));
  await page.emulateMedia({reducedMotion:'reduce'});const count=await page.evaluate(()=>window.motionLog.length);
  await page.locator('.wk-rest [data-day="0"]').click();await page.locator('[data-plan-action="modal-close"]').click();assert.equal(await page.evaluate(()=>window.motionLog.length),count);
  assert.deepEqual(errors,[]);console.log('PASS: library, exercise and template search inputs, rapid typing/composition/replacement, result filtering, saved workout/plan fields, reload, weekly-form focus handoff, motion and reduced motion');
 }finally{await browser?.close();server.kill();await new Promise(resolve=>server.once('exit',resolve));rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
