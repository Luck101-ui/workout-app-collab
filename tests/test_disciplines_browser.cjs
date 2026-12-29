const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/disciplines-browser-'),origin='http://127.0.0.1:18788',server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18788','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(origin+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Australia/Perth',reducedMotion:'reduce'});p=await context.newPage();p.setDefaultTimeout(15000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);const sync=async()=>{await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);};
  await p.evaluate(async()=>{const date=new Date(Date.now()-3600000).toISOString(),items=['ex-bench-press-barbell','ex-pull-up'].map((id,i)=>{const e=WorkoutStore.getState().exercises.find(e=>e.id===id);return {id:'instance-'+i,exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:0,superset_id:null,muscle_attribution:null,setup:null,sets:[{id:'set-'+i,type:'normal',weight:20,reps:5,duration:null,distance:null,completed:true,completed_at:date,muscle_attribution:null,setup:null}]};});await WorkoutStore.save('session',{id:'classification-history',name:'Existing history',notes:'',template_id:null,status:'completed',started_at:date,ended_at:date,version:0,exercises:items});});await sync();const original=(await(await p.request.get(origin+'/api/state')).json()).sessions;
  await p.evaluate(async()=>{
   const bench=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');
   await WorkoutStore.save('exercise',WorkoutMapping.change(bench,null,WorkoutMapping.draft(bench,null)));
  });
  await sync();
  await p.locator('[data-action="tab"][data-tab="exercises"]').click();const discipline=()=>p.locator('[data-filter="discipline"][data-context="library"]'),search=()=>p.locator('[data-search="library"]'),rows=()=>p.locator('[data-action="exercise-detail"]');
  await p.screenshot({path:dir+'/library-collapsed.png'});await p.locator('#app [data-action="library-filters"]').click();await p.screenshot({path:dir+'/library-expanded.png'});await discipline().selectOption('olympic_weightlifting');await p.locator('[data-filter="disciplineRole"]').selectOption('competition');assert.deepEqual((await rows().evaluateAll(es=>es.map(e=>e.dataset.id))).sort(),['ex-clean-and-jerk','ex-snatch']);
  await p.locator('[data-filter="disciplineRole"]').selectOption('assistance');await search().fill('front squat');assert.equal(await rows().count(),1);assert.equal(await rows().getAttribute('data-id'),'ex-front-squat');
  await discipline().selectOption('powerlifting');assert.equal(await p.locator('[data-filter="disciplineRole"]').inputValue(),'');assert.equal(await discipline().locator('option[value=bodybuilding]').count(),0);
  await search().fill('bodybuilding bench competition');assert.equal(await rows().count(),0);
  await search().fill('power lifting bench competition');assert.equal(await rows().count(),1);assert.equal(await rows().getAttribute('data-id'),'ex-bench-press-barbell');
  await search().fill('');await discipline().selectOption('calisthenics');await p.locator('[data-filter="activity"][data-context="library"]').selectOption('performed');assert.deepEqual(await rows().evaluateAll(es=>es.map(e=>e.dataset.id)),['ex-pull-up']);await p.locator('[data-filter="activity"][data-context="library"]').selectOption('');await discipline().selectOption('');await search().fill('bench press barbell');await p.locator('[data-action="exercise-detail"][data-id="ex-bench-press-barbell"]').click();
  await p.getByRole('button',{name:'Edit',exact:true}).click();
  const back=p.getByRole('button',{name:'Back',exact:true});
  const name=p.locator('#exercise-form [name=name]');
  const originalName=await name.inputValue();
  for(const pair of await p.locator('.exercise-pair').all()){
   const [left,right]=await pair.locator('select').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect()));
   assert(Math.abs(left.top-right.top)<2 && Math.abs(left.width-right.width)<2 && right.left>left.right);
  }
  const controls=p.locator('#exercise-form input[name=name],.exercise-pair select');
  assert.deepEqual(await controls.evaluateAll(items=>items.map(item=>item.offsetHeight)),[48,48,48,48,48]);
  const aliases=p.getByRole('combobox',{name:'Choose exercise alias'});
  assert.equal(await aliases.inputValue(),originalName);
  assert.deepEqual(await aliases.locator('option').evaluateAll(rows=>rows.map(r=>r.value)),[originalName,'Barbell Bench Press','Flat Barbell Bench Press']);
  await aliases.selectOption('Flat Barbell Bench Press');
  assert.equal(await name.inputValue(),'Flat Barbell Bench Press');
  await aliases.selectOption(originalName);
  assert.equal(await name.inputValue(),originalName);
  await back.click();
  await p.getByRole('button',{name:'Edit',exact:true}).click();
  await p.screenshot({path:dir+'/paired.png'});
  await name.fill('Disposable edit');
  await p.locator('#exercise-form [data-action=mapping-open]').click();
  await p.getByRole('button',{name:'Back to Edit Exercise'}).waitFor();
  assert.equal(await p.locator('.mapping-card-arrow').count(),0);
  await p.screenshot({path:dir+'/single-review.png'});
  await p.evaluate(()=>WorkoutMappingUI.handleAction('mapping-forward',{}));
  assert.equal(await p.locator('.mapping-card-heading h3').innerText(),originalName);
  await p.getByRole('button',{name:'Back to Edit Exercise'}).click();
  assert.equal(await name.inputValue(),'Disposable edit');
  await p.locator('#exercise-form [data-action=mapping-open]').click();
  await p.locator('[data-action=mapping-defer]').click();
  assert.equal(await name.inputValue(),'Disposable edit');
  await back.click();
  await p.locator('[data-action=exercise-keep]').click();
  assert.equal(await name.inputValue(),'Disposable edit');
  await back.click();
  await p.locator('[data-action=exercise-discard]').click();
  await p.getByRole('button',{name:'Edit',exact:true}).click();
  assert.equal(await name.inputValue(),originalName);
  await p.locator('.discipline-editor summary').click();assert.equal(await p.locator('[name="discipline_mode"]').inputValue(),'catalogue');assert(await p.locator('[name="disciplines"][value="powerlifting"]').isDisabled());await p.locator('[name="discipline_mode"]').selectOption('custom');await p.locator('[name="disciplines"][value="calisthenics"]').check();await p.locator('[name="discipline_role:powerlifting"]').selectOption('assistance');
  assert.match(await p.locator('.discipline-editor summary small').innerText(),/Calisthenics/);
  const submit=p.getByRole('button',{name:'Save Exercise'});
  const position=await submit.boundingBox();
  await p.locator('[name=notes]').scrollIntoViewIfNeeded();
  assert.deepEqual(await submit.boundingBox(),position);
  assert(position.y+position.height<=844);
  for(const scheme of ['light','dark']){
   await p.evaluate(s=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:s,textSize:120}),scheme);
   for(const width of [320,390,430]){
    await p.setViewportSize({width,height:844});
    assert(await p.locator('.sheet').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const heights=await controls.evaluateAll(items=>items.map(item=>item.offsetHeight));
    assert.equal(new Set(heights).size,1);
    const fields=p.locator('.exercise-fields');
    assert(await fields.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await fields.evaluate(el=>el.scrollTop=0);
    const top=await submit.boundingBox();
    await fields.evaluate(el=>el.scrollTop=el.scrollHeight);
    assert.deepEqual(await submit.boundingBox(),top);
    assert(top.y+top.height<=844);
   }
   await p.locator('.discipline-editor').scrollIntoViewIfNeeded();
   await p.screenshot({path:dir+'/editor-'+scheme+'.png'});
  }
  const save=async()=>{await p.locator('#exercise-form [type="submit"]').click();await p.locator('#exercise-form').waitFor({state:'hidden'});};await save();await sync();let bench=(await(await p.request.get(origin+'/api/state')).json()).exercises.find(e=>e.id==='ex-bench-press-barbell');assert(bench.disciplines.includes('calisthenics'));assert.equal(bench.discipline_roles.powerlifting,'assistance');
  await p.getByRole('button',{name:'Edit',exact:true}).click();await p.locator('.discipline-editor summary').click();for(const input of await p.locator('[name="disciplines"]').all())await input.uncheck();await save();await sync();assert.equal(await p.evaluate(()=>WorkoutDisciplines.resolve(WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell')).disciplines.length),0);
  await p.getByRole('button',{name:'Edit',exact:true}).click();await p.locator('.discipline-editor summary').click();await p.locator('[name="discipline_mode"]').selectOption('catalogue');await save();await sync();assert(await p.evaluate(()=>WorkoutDisciplines.matches(WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell'),'powerlifting','competition')));
  await p.getByRole('button',{name:'Edit',exact:true}).click();await p.locator('.discipline-editor summary').click();await p.locator('[name="discipline_mode"]').selectOption('custom');await p.locator('[name="disciplines"][value="calisthenics"]').check();await context.setOffline(true);await save();await p.waitForFunction(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell').disciplines.includes('calisthenics'));await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert(await p.evaluate(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell').disciplines.includes('calisthenics')));await context.setOffline(false);await sync();
  const downloadPromise=p.waitForEvent('download');await p.evaluate(()=>WorkoutStore.exportData());const download=await downloadPromise;await download.saveAs(dir+'/backup.json');const backup=JSON.parse(fs.readFileSync(dir+'/backup.json'));assert.equal(backup.discipline_catalogue.version,require('../attribution/disciplines.json').version);assert.equal(backup.discipline_catalogue.definitions.length,5);assert(backup.discipline_catalogue.definitions.some(d=>d.id==='bodybuilding'));assert(backup.exercises.find(e=>e.id==='ex-bench-press-barbell').disciplines.includes('calisthenics'));assert.deepEqual(backup.exercises.find(e=>e.id==='ex-snatch').disciplines,['olympic_weightlifting']);assert.equal(backup.exercises.find(e=>e.id==='ex-snatch').discipline_roles.olympic_weightlifting,'competition');assert.deepEqual((await(await p.request.get(origin+'/api/state')).json()).sessions,original);
  await p.locator('[data-action="tab"][data-tab="exercises"]').click();await p.locator('[data-search=library]').fill('QA missing exercise xyz');await p.locator('[data-action="new-exercise"]').first().click();await p.locator('#exercise-form [name="name"]').fill('QA Hybrid');await p.locator('.discipline-editor summary').click();assert.equal(await p.locator('[name="discipline_mode"]').inputValue(),'custom');assert.equal(await p.locator('[name="disciplines"][value="bodybuilding"]').count(),0);await p.locator('[name="disciplines"][value="cardio"]').check();await p.locator('[name="disciplines"][value="calisthenics"]').check();await save();await sync();await p.getByRole('button',{name:'Edit',exact:true}).click();assert.match(await p.locator('.discipline-editor summary').innerText(),/Calisthenics, Cardio/);
  // A record written by an older client survives an unrelated edit, including its hidden classification.
  await p.evaluate(async()=>{
   const hybrid=WorkoutStore.getState().exercises.find(e=>e.name==='QA Hybrid');
   await WorkoutStore.save('exercise',{...hybrid,id:'qa-legacy',name:'QA Legacy',disciplines:['bodybuilding'],version:0});
  });await sync();
  await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  await p.locator('[data-action="tab"][data-tab="exercises"]').click();
  await search().fill('QA Legacy');await p.locator('#app [data-action="library-filters"]').click();
  await discipline().selectOption('unclassified');
  assert.equal(await rows().getAttribute('data-id'),'qa-legacy');await rows().click();
  await p.getByRole('button',{name:'Edit',exact:true}).click();
  assert.equal(await p.locator('.discipline-editor summary small').innerText(),'Not assigned');
  await p.locator('#exercise-form [name=notes]').fill('Edited offline-compatible notes');await save();await sync();
  const legacy=(await(await p.request.get(origin+'/api/state')).json()).exercises.find(e=>e.id==='qa-legacy');
  assert.equal(legacy.notes,'Edited offline-compatible notes');assert.deepEqual(legacy.disciplines,['bodybuilding']);
  await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-action="tab"][data-tab="start"]').click();await p.locator('[data-action="quick-start"]').first().click();await p.locator('[data-action="add-exercises"]').click();await p.locator('[data-action="library-filters"][data-context="picker"]').click();assert.equal(await p.locator('[data-filter="discipline"][data-context="picker"] option[value=bodybuilding]').count(),0);await p.locator('[data-filter="discipline"][data-context="picker"]').selectOption('olympic_weightlifting');await p.locator('[data-filter="disciplineRole"][data-context="picker"]').selectOption('competition');assert.deepEqual((await p.locator('[data-action="pick-exercise"]').evaluateAll(es=>es.map(e=>e.dataset.id))).sort(),['ex-clean-and-jerk','ex-snatch']);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,evidence:dir,checks:['overlapping catalogue classifications','competition/assistance and combined filters','search aliases','custom edits, clear and defaults','320–430px light/dark enlarged text','offline reload and reconnect','native export defaults and overrides','custom exercise and workout picker','historical snapshots unchanged']}));
 }catch(e){if(p){await p.screenshot({path:dir+'/failure.png'}).catch(()=>{});console.error((await p.locator('body').innerText()).slice(-2200));}throw e;}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
