// A chosen title is local to this profile, even while an exercise edit is pending.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {mkdtempSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {chromium}=require('playwright');
(async()=>{
 const dir=mkdtempSync(join(tmpdir(),'exercise-names-'));
 const server=spawn('python3',['-B','server.py','--db',join(dir,'disposable.sqlite3'),'--port','0'],{cwd:join(__dirname,'..'),stdio:['ignore','pipe','ignore']});
 let browser;
 try{
  const [data]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server stopped')})]);
  const origin=String(data).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const ctx=await browser.newContext({viewport:{width:320,height:760},reducedMotion:'reduce'});
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(8500);
  const db='ex-romanian-deadlift-dumbbell',canonical='Romanian Deadlift (Dumbbell)';
  const tab=p.locator('[data-action=tab][data-tab=exercises]'),q=p.locator('[data-search=library]');
  const rows=p.locator('#app [data-action=exercise-detail]'),target=p.locator('#app [data-action=exercise-detail][data-id="'+db+'"]');
  const name=p.locator('#exercise-form input[name=name]'),select=p.getByRole('combobox',{name:'Choose exercise alias'});
  const button=name=>p.getByRole('button',{name,exact:true});
  const edit=async()=>{await button('Edit').click();await name.waitFor();};
  const save=async()=>{await button('Save Exercise').click();await button('Edit').waitFor();};
  const state=()=>p.evaluate(id=>{
   const s=WorkoutStore.getState(),e=s.exercises.find(e=>e.id===id);
   return {record:e,queue:s.outbox,preference:s.exercise_display_labels?.[id]||null,
     title:WorkoutExerciseIdentity.displayName(e),movement:WorkoutClassification.movement(e),
     guidance:WorkoutGroupProposals.proposal(e)?.reference,disciplines:WorkoutDisciplines.resolve(e)};
  },db);
  async function ready(){
   await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
   await tab.click();
   await q.waitFor();
  }
  await p.goto(origin);await ready();
  await p.evaluate(async id=>{
   const e=WorkoutStore.getState().exercises.find(e=>e.id===id);
   await WorkoutStore.save('exercise',WorkoutMapping.change(e,null,WorkoutMapping.draft(e,null)));
   await WorkoutStore.sync();
  },db);
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  await ctx.setOffline(true);
  const before=await state();
  assert.equal(before.record.name,canonical);
  await q.fill('RDL');assert.equal(await rows.count(),8);
  await q.fill('BB bench');
  assert.ok(await rows.count()>0);
  assert.ok((await rows.allInnerTexts()).every(s=>!s.includes('Dumbbell')));
  await q.fill('Box Jump Hieght');assert.equal(await rows.count(),0);
  await q.fill('db rdl');assert.equal(await rows.first().getAttribute('data-id'),db);
  await target.click();await edit();
  assert.equal(await name.inputValue(),canonical);
  assert.deepEqual(await select.locator('option').evaluateAll(opts=>opts.map(o=>o.value)),
   [canonical,'DB RDL','Dumbbell RDL','Dumbbell Romanian Deadlift']);
  await select.selectOption('DB RDL');
  await button('Back').click();
  await button('Discard changes').click();
  assert.deepEqual(await state(),before);
  await edit();
  await select.selectOption('DB RDL');
  await p.locator('#exercise-form [data-action=mapping-open]').click();
  await button('Back to Edit Exercise').click();
  assert.equal(await name.inputValue(),'DB RDL');
  await p.screenshot({path:join(dir,'edit.png')});
  await save();
  assert.deepEqual(await state(),{...before,title:'DB RDL',preference:'DB RDL'});
  assert.equal(await p.locator('#modal-root .sheet-heading h2').innerText(),'DB RDL');
  await p.reload();await ready();
  await q.fill(canonical);
  assert.equal(await target.locator('strong').innerText(),'DB RDL');
  assert.match(await target.innerText(),/Romanian Deadlift/);
  await p.screenshot({path:join(dir,'results.png')});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await target.click();await edit();
  assert.equal(await name.inputValue(),'DB RDL');
  await select.selectOption(canonical);await save();
  assert.deepEqual(await state(),before);
  await edit();await name.fill('DB RDL');
  await p.locator('#exercise-form [name=notes]').fill('Fixture note');
  await save();
  const after=await state();
  assert.equal(after.title,'DB RDL');
  assert.equal(after.queue.length,1);
  assert.equal(after.queue[0].entity.name,canonical);
  assert.ok(!JSON.stringify(after.queue).includes('DB RDL'));
  assert.equal(after.record.notes,'Fixture note');
  for(const k of ['guidance','movement','disciplines'])assert.deepEqual(after[k],before[k]);
  await ctx.setOffline(false);
  await p.evaluate(()=>WorkoutStore.sync());
  await p.waitForFunction(()=>!WorkoutStore.getState().pending);
  const local=await state();
  assert.equal(local.title,'DB RDL');
  const saved=(await (await p.request.get(origin+'/api/state')).json()).exercises.find(e=>e.id===db);
  assert.equal(saved.name,canonical);
  assert.equal(saved.notes,'Fixture note');
  const other=await browser.newPage();
  await other.goto(origin);
  await other.waitForFunction(()=>WorkoutStore.getState().initialized);
  assert.equal(await other.evaluate(id=>WorkoutStore.preferredLabel(id),db),null);
  await edit();await name.fill('My custom hinge');await save();
  const custom=await state();
  assert.equal(custom.title,'My custom hinge');
  assert.equal(custom.preference,null);
  assert.equal(custom.record.name,'My custom hinge');
  await edit();assert.equal(await select.count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS alias selection, discard, mapping return, reset, mixed save, profile isolation and offline reload',dir);
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
