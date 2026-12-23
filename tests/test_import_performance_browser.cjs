/* Synthetic large history; every database write stays in a disposable directory. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/import-performance-'),base='http://127.0.0.1:18783',baseline=process.env.IMPORT_PERF_BASELINE==='1';
 execFileSync('python3',['-B','-c',`
import sys,datetime,json
from pathlib import Path
from database import Database
from history_import import handle
from test_history_import import export
rows=[]
for i in range(7628):
 w=i%736
 date=datetime.datetime(2023,1,1,10)+datetime.timedelta(days=w)
 rows.append({'Date':str(date),'Workout Name':'Synthetic '+str(w),'Exercise Name':'Source movement '+str(i%124).zfill(3),'Set Order':str(i//736+1)})
db=Database(Path(sys.argv[1]))
decisions={'Source movement '+str(i).zfill(3):{'action':'map','target_id':'ex-seated-cable-row','comparison':False} for i in range(116)}
result=handle(db,{'action':'commit','text':export(rows),'request_id':'performance-fixture','auto_match':False,'decisions':decisions})
assert result['batch']['counts']['workouts']==736
assert result['batch']['counts']['sets']==7628
`,dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..')});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18783','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
 for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});p=await context.newPage();p.setDefaultTimeout(120000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutStore.getState().sessions.length===736);await p.waitForFunction(()=>navigator.serviceWorker.controller);
 const before=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));
 const cdp=await context.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 const act=a=>p.locator(`[data-import-action="${a}"]`),field=a=>p.locator(`[data-import-field="${a}"]`),ready=()=>p.waitForFunction(()=>!document.querySelector('.history-import-ui [role=status]'));
 async function open(){await p.locator('[data-action=settings]').click();await p.locator('[data-section=import-export]').click();await act('open-batch').click();await ready();}
 await open();await p.evaluate(()=>{const get=WorkoutStore.getState;window.perfReads=0;WorkoutStore.getState=(...args)=>{perfReads++;return get(...args);};});
 const list=await p.evaluate(()=>{const t=performance.now(),reads=(window.perfReads||0);document.querySelector('[data-import-action=exercises]').click();return {ms:performance.now()-t,reads:(window.perfReads||0)-reads};});
 assert.equal(await act('exercise').count(),8);
 await p.locator('[data-import-pending]').uncheck();assert.equal(await act('exercise').count(),30);
 if(!baseline){await act('next').click();assert.match(await p.locator('.import-pagination').innerText(),/31–60 of 124/);}
 async function search(selector,values){return p.evaluate(({selector,values})=>{
  const original=document.querySelector(selector);original.focus();const samples=[];
  for(const value of values){const el=document.querySelector(selector);el.value=value;el.setSelectionRange(value.length,value.length);const t=performance.now(),reads=(window.perfReads||0);el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}));samples.push({ms:performance.now()-t,reads:(window.perfReads||0)-reads,sameNode:el===document.querySelector(selector),focused:document.activeElement===original,caret:document.querySelector(selector).selectionStart,value:document.querySelector(selector).value});}
  return samples;
 },{selector,values});}
 const exerciseSearch=await search('[data-import-search]',['0','00','001']);assert.equal(await act('exercise').count(),1);
 await act('exercise').click();const target=await field('target_id').inputValue();assert.equal(target,'ex-seated-cable-row');
 const targetSearch=await search('[data-import-target-search]',['b','be','ben','bench','bench ','bench p','bench pr','bench pre','bench press']);
 assert.equal(await field('target_id').inputValue(),target,'Filtering must retain the selected target');assert(await field('target_id').locator('option').count()>2);
 if(!baseline){
  for(const sample of [...exerciseSearch,...targetSearch]){assert(sample.sameNode&&sample.focused,'Typing retains the same focused field');assert.equal(sample.reads,0,'Typing never copies workout history');assert.equal(sample.caret,sample.value.length);assert(sample.ms<150,'Each input handler stays under 150 ms with 4× CPU slowdown');}
  assert.equal(list.reads,0,'Review list uses the existing state snapshot');
  // Composition must leave the keyboard, caret and results alone until committed.
  const ime=await p.evaluate(()=>{const el=document.querySelector('[data-import-target-search]'),select=document.querySelector('[data-import-field=target_id]'),before=select.innerHTML;el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));el.value='no matching movement';el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));const unchanged=select.innerHTML===before;el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:el.value}));return {unchanged,same:el===document.activeElement,count:select.options.length};});
  assert.deepEqual(ime,{unchanged:true,same:true,count:2});
  await search('[data-import-target-search]',['']);assert((await field('target_id').locator('option').count())>300);
  const input=p.locator('[data-import-target-search]');
  await input.pressSequentially('banch',{delay:20});await input.evaluate(el=>el.setSelectionRange(1,2));await input.press('e');assert.equal(await input.inputValue(),'bench');
  await input.press('Backspace');assert.equal(await input.inputValue(),'bnch');await input.fill('');
  await field('target_id').selectOption('ex-bench-press-barbell');assert.equal(await field('target_id').inputValue(),'ex-bench-press-barbell');
  await p.locator('.import-advanced > summary').click();await field('note').fill('Preserved offline after search');
  await p.waitForTimeout(500);
 }
 await act('exercises').click();await act('back').click();await p.locator('.import-advanced > summary').click();await act('workouts').click();
 const workoutSearch=await search('[data-import-search]',['Synthetic 735']);assert.equal(await act('workout').count(),1);
 if(!baseline){assert(workoutSearch[0].sameNode&&workoutSearch[0].focused);assert.equal(workoutSearch[0].reads,0);}
 const after=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));assert.equal(after,before,'Review/search never writes history');
 if(!baseline){
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  await p.locator('[data-action=settings]').click();await p.locator('[data-section=import-export]').click();await act('source').click();await act('resume').click();await ready();await act('exercises').click();await p.locator('[data-import-pending]').uncheck();await search('[data-import-search]',['001']);await act('exercise').click();assert.equal(await field('target_id').inputValue(),'ex-bench-press-barbell');assert.equal(await field('note').inputValue(),'Preserved offline after search');
  assert.equal(await p.evaluate(()=>WorkoutStore.getState().pending),0);await p.screenshot({path:dir+'/offline-review.png'});
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,baseline,fixture:{workouts:736,sets:7628,names:124},cpuSlowdown:4,list,exerciseSearch,targetSearch,workoutSearch,evidence:dir}));
 }catch(e){await p?.screenshot({path:dir+'/failure.png'}).catch(()=>{});console.error('Evidence: '+dir);throw e;}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
