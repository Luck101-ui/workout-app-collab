// Custom collections share the exercise picker but own their draft and membership.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {mkdtempSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {chromium}=require('playwright');

(async()=>{
 const dir=mkdtempSync(join(tmpdir(),'custom-collections-'));
 const server=spawn('python3',['-B','server.py','--port','0','--db',join(dir,'fixture.sqlite3')],
  {cwd:join(__dirname,'..'),stdio:['ignore','pipe','ignore']});
 let browser,p;
 try{
  const [data]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Test server stopped')})]);
  const origin=String(data).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const ctx=await browser.newContext({viewport:{width:320,height:720},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  p=await ctx.newPage();
  p.setDefaultTimeout(8500);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));

  const bench='ex-bench-press-barbell',db='ex-romanian-deadlift-dumbbell',jump='ex-box-jump',pull='ex-pull-up';
  const title='Hinge & "press" <b id="qa-markup">A</b> '+'x'.repeat(39);
  const action=(name,id)=>p.locator('[data-action="'+name+'"]'+(id?'[data-id="'+id+'"]':''));
  const cards=p.locator('[data-action="exercise-collection"][data-id^="custom-"]');
  const name=p.locator('#collection-form input[name=name]'),search=p.locator('[data-search=picker]');
  const ids=list=>list.evaluateAll(els=>els.map(e=>e.dataset.id));
  const draft=()=>ids(action('collection-remove'));
  const shown=()=>ids(p.locator('[data-search-results=collection] [data-action=exercise-detail]'));
  const collections=()=>p.evaluate(()=>WorkoutStore.getState().exercise_collections||[]);
  const records=()=>p.evaluate(()=>{
   const {exercises,exercise_display_labels,sessions,templates,outbox,conflict}=WorkoutStore.getState();
   return JSON.stringify({exercises,exercise_display_labels,sessions,templates,outbox,conflict});
  });
  const fits=async()=>{
   assert.equal(await p.locator('#qa-markup').count(),0);
   assert.deepEqual(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('#collection-form,.sheet-content')]
    .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.tagName,e.className,e.scrollWidth,e.clientWidth])),[]);
  };
  async function openCollections(){
   await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
   await p.locator('.bottom-nav [data-tab=exercises]').click();
   await p.locator('[data-exercises-trigger][tabindex="0"]').click();
   await p.locator('[data-action="exercises-view"][data-view=collections]').click();
   await action('collection-new').waitFor();
  }
  async function pick(query,id){
   await search.fill(query);
   await p.locator('[data-search-results=picker] [data-action=pick-exercise][data-id="'+id+'"]').click();
  }
  async function save(){
   await action('collection-save').click();
   await name.waitFor({state:'detached'});
   await action('collection-edit').waitFor();
  }
  async function archiveBench(archived){
   await p.evaluate(async({id,archived})=>{
    const record=WorkoutStore.getState().exercises.find(e=>e.id===id);
    await WorkoutStore.save('exercise',{...record,archived});
   },{id:bench,archived});
   await p.waitForFunction(()=>!WorkoutStore.getState().syncing);
   await action('exercise-detail',bench).waitFor({state:archived?'detached':'visible'});
  }

  await p.goto(origin);
  await openCollections();
  await p.waitForFunction(()=>!WorkoutStore.getState().syncing);
  assert.equal(await action('exercise-collection').count(),6);
  assert.equal(await cards.count(),0);
  assert.ok((await action('collection-new').boundingBox()).x<80);
  await p.evaluate(async id=>{await WorkoutStore.setPreferredLabel(id,'DB RDL');},db);
  await ctx.setOffline(true);
  // Keep a real historical set queued while editing and deleting its collection.
  await p.evaluate(async id=>{
   const {name,body_part,measurement,category}=WorkoutStore.getState().exercises.find(e=>e.id===id);
   const ended_at=new Date().toISOString(),started_at=new Date(Date.now()-1800000).toISOString();
   await WorkoutStore.save('session',{id:'fixture-session',name:'Test workout',status:'completed',notes:'',template_id:null,
    started_at,ended_at,version:0,exercises:[{id:'fixture-instance',exercise_id:id,name,body_part,measurement,category,
    notes:'',rest_seconds:0,superset_id:null,sets:[{id:'fixture-set',type:'normal',weight:15,reps:8,
    duration:null,distance:null,completed:true,completed_at:ended_at}]}]});
  },bench);
  await p.waitForFunction(()=>!WorkoutStore.getState().syncing);
  const baseline=await records();
  assert.equal(JSON.parse(baseline).outbox.length,1);

  await action('collection-new').click();
  assert.equal(await name.inputValue(),'');
  assert.deepEqual(await draft(),[]);
  await p.screenshot({path:join(dir,'empty.png')});
  await name.fill(title);
  await action('collection-add').click();
  await pick('BB bench',bench);
  await action('task-back').click();
  assert.equal(await name.inputValue(),title);
  assert.deepEqual(await draft(),[]);
  await action('collection-add').click();
  await pick('BB bench',bench);
  await p.locator('[data-context=picker][data-filter=body]').first().selectOption('Legs');
  await pick('D.B. R.D.L.',db);
  await p.locator('[data-context=picker][data-filter=body]').first().selectOption('');
  await pick('plyo box jump',jump);
  assert.deepEqual(await ids(p.locator('.picker-selected-chips [data-action=pick-exercise]')),[bench,db,jump]);
  await action('add-picked').click();
  assert.equal(await name.inputValue(),title);
  assert.deepEqual(await draft(),[bench,db,jump]);
  await action('collection-up',jump).click();
  await action('collection-down',bench).click();
  assert.deepEqual(await draft(),[jump,bench,db]);
  await fits();
  await p.screenshot({path:join(dir,'draft.png')});
  assert.deepEqual(await collections(),[]);
  await save();
  const [saved]=await collections();
  assert.deepEqual(saved,{id:saved.id,name:title,version:1,exercise_ids:[jump,bench,db]});
  assert.deepEqual(await shown(),saved.exercise_ids);
  await fits();
  await p.screenshot({path:join(dir,'detail.png')});
  await action('exercise-collections-back').click();
  assert.ok((await cards.textContent()).includes(title));
  await fits();
  await p.screenshot({path:join(dir,'list.png')});
  assert.equal(await records(),baseline);

  await p.reload();
  await openCollections();
  await cards.click();
  assert.deepEqual(await shown(),saved.exercise_ids);
  const filter=p.locator('[data-search=collection]');
  await filter.fill('RDL');
  assert.deepEqual(await shown(),[db]);
  assert.equal(await action('exercise-detail',db).locator('strong').innerText(),'DB RDL');
  await filter.fill('BB RDL');
  assert.deepEqual(await shown(),[]);
  await filter.fill('');
  await action('toggle-advanced-search').click();
  for(const order of [[bench,jump,db],[db,jump,bench],saved.exercise_ids]){
   await action('sort-exercises').click();
   assert.deepEqual(await shown(),order);
  }
  assert.equal(await p.locator('[data-search-results=collection] .letter-heading').count(),0);
  await action('collection-edit').click();
  const header=p.locator('#modal-root .sheet-heading');
  await header.locator('[data-action=screen-help]').waitFor();
  const boxes=await header.locator('h2,button').evaluateAll(els=>els.map(el=>{
   const {left,right}=el.getBoundingClientRect();
   return {key:el.dataset.action||el.textContent,left,right};
  }));
  assert.deepEqual(boxes.map(b=>b.key),['collection-back','Edit Collection','screen-help','collection-delete']);
  assert.ok(boxes.every((b,i)=>b.left>=0&&b.right<=p.viewportSize().width&&(!i||boxes[i-1].right<=b.left)),JSON.stringify(boxes));
  await p.screenshot({path:join(dir,'edit.png')});
  await name.fill('Unsaved');
  await action('collection-remove',jump).click();
  await action('collection-back').click();
  await p.locator('#modal-root .sheet-content [data-action=close-modal]').click();
  assert.equal(await name.inputValue(),'Unsaved');
  assert.deepEqual(await draft(),[bench,db]);
  await action('collection-back').click();
  await action('confirm-action').click();
  await action('collection-edit').waitFor();
  assert.deepEqual(await collections(),[saved]);
  assert.equal(await records(),baseline);

  // Archiving controls availability, not membership. Reordering and additions
  // must not drop hidden IDs, even when the picker cannot show them.
  await archiveBench(true);
  const archived=await records();
  assert.deepEqual(await shown(),[jump,db]);
  await action('collection-edit').click();
  assert.deepEqual(await draft(),[jump,bench,db]);
  assert.match(await p.locator('#collection-form').innerText(),/archived/i);
  await name.fill('Bodybuilding');
  await action('collection-remove',jump).click();
  await action('collection-add').click();
  await search.fill('RDL');
  assert.equal(await action('pick-exercise',db).count(),0);
  await pick('Pull up',pull);
  await action('add-picked').click();
  assert.deepEqual(await draft(),[bench,db,pull]);
  await save();
  assert.deepEqual(await collections(),[{id:saved.id,name:'Bodybuilding',exercise_ids:[bench,db,pull],version:2}]);
  assert.equal(await records(),archived);
  await archiveBench(false);
  const restored=await records();
  const backup=join(dir,'backup.json');
  const download=p.waitForEvent('download');
  await p.evaluate(()=>{WorkoutStore.exportData();});
  await (await download).saveAs(backup);
  assert.deepEqual(await shown(),[bench,db,pull]);
  await action('collection-edit').click();
  await action('collection-delete').click();
  await p.locator('#modal-root .sheet-content [data-action=close-modal]').click();
  assert.equal(await name.inputValue(),'Bodybuilding');
  await action('collection-delete').click();
  await action('confirm-action').click();
  await action('collection-new').waitFor();
  assert.deepEqual(await collections(),[]);
  assert.equal(await action('exercise-collection').count(),6);
  assert.equal(await records(),restored);
  await p.reload();
  await openCollections();
  assert.equal(await cards.count(),0);
  assert.equal(await records(),restored);
  // Restore only collections, even when the full device backup contains
  // workouts and a pending queue. Require confirmation and keep existing data.
  await action('collection-new').click();
  await name.fill('At home');
  await save();
  assert.deepEqual(await shown(),[]);
  await action('exercise-collections-back').click();
  const [existing]=await collections();
  async function preview(){
   const chooser=p.waitForEvent('filechooser');
   await action('collection-restore').click();
   await (await chooser).setFiles(backup);
   await action('confirm-action').waitFor();
  }
  await preview();
  await p.locator('#modal-root .sheet-content [data-action=close-modal]').click();
  assert.deepEqual(await collections(),[existing]);
  await preview();
  await action('confirm-action').click();
  await cards.nth(1).waitFor();
  const [first,copy]=await collections();
  assert.deepEqual(first,existing);
  assert.notEqual(copy.id,saved.id);
  assert.deepEqual(copy,{id:copy.id,name:'Bodybuilding',version:1,exercise_ids:[bench,db,pull]});
  assert.deepEqual(await ids(cards),[existing.id,copy.id]);
  await cards.nth(1).click();
  assert.deepEqual(await shown(),copy.exercise_ids);
  await action('collection-edit').click();
  await name.fill(' AT  HOME ');
  await action('collection-save').click();
  await p.locator('.collection-save-note').filter({hasText:/already have/i}).waitFor();
  assert.deepEqual(await collections(),[existing,copy]);
  assert.deepEqual(await draft(),copy.exercise_ids);
  assert.equal(await records(),restored);
  assert.deepEqual(errors,[]);
  console.log('PASS offline custom collections, picker draft, aliases, 320px, order, archive, delete, backup restore, intact exercises/history/queue',dir);
 }catch(e){
  console.error('Collection evidence:',dir);
  await p?.screenshot({path:join(dir,'failure.png')}).catch(()=>{});
  throw e;
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
