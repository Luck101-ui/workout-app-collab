const {spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{const dir=fs.mkdtempSync('/tmp/mapping-navigation-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18646','--db',dir+'/qa.db']);let browser,stderr='';server.stderr.on('data',d=>stderr+=d);try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)))});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:18646');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById("app-launch"));
 const sync=async()=>{await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing)};
 const sheet=p.locator('#modal-root .sheet');
 const action=name=>sheet.locator('[data-action="'+name+'"]');
 const close=()=>action('close-modal').first().click();
 const home=async()=>{
  await p.locator('[data-tab="start"]').click();
  if(!await p.locator('[data-mapping-page]').count()){
   await p.locator('[data-training-trigger="large"]').click();
   await p.locator('[data-action="training-view"][data-view="muscleMapping"]').click();
  }
  await p.locator('[data-action="mapping-review"]').click();
  await sheet.locator('[data-action="mapping-library"][data-scope="all"]').click();
  await sheet.locator('[data-tab="pending"]').click();
 };
 // Full control enables setup-specific review, including the archived reset fixture.
 await p.getByRole('button',{name:'Settings',exact:true}).click();
 await p.locator('[data-section="defaults"]').click();
 await p.locator('[data-action="complexity-select"][data-level="detailed"]').click();
 await p.locator('[data-action="complexity-apply"]').click();
 await p.locator('[data-action="settings-close"]').click();
 await p.evaluate(async()=>{
  const M=WorkoutMapping,e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-leg-press'),setup={equipment_id:'fixture',equipment_name:'Test press',confirmed:false,adjustments:[{id:'seat',label:'Seat',unit:'position',value:3}]};let mapped=M.change(e,null,M.proposalDraft(e));mapped.default_setup=setup;mapped=M.change(mapped,setup,M.draft(mapped),true);
  await WorkoutStore.save('exercise',mapped);await WorkoutStore.save('exercise',{...mapped,id:'qa-archived-mapping',name:'QA archived',archived:true,version:0});
  await WorkoutStore.save('session',{id:'qa-history',name:'Keep historical mappings',status:'completed',started_at:'2026-12-07T00:00:00.000Z',ended_at:'2026-12-07T01:00:00.000Z',template_id:null,notes:'',exercises:[{id:'instance',exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:90,superset_id:null,muscle_attribution:mapped.muscle_attribution,sets:[{id:'set',type:'normal',weight:100,reps:10,duration:null,distance:null,completed:true,completed_at:'2026-12-07T00:45:00.000Z',muscle_attribution:mapped.muscle_attribution}]}]});
 });await sync();await home();await sheet.locator('[data-mapping-search]').fill('curl');
 const queue=await action('mapping-open').evaluateAll(rows=>rows.map(e=>({id:e.dataset.id,name:e.querySelector('strong').textContent})));assert(queue.length>2);
 const beforeBrowse=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().exercises));await p.locator('[data-action="mapping-next"]').click();assert(await p.getByRole('button',{name:'Previous mapping card',exact:true}).isDisabled());assert.equal(await p.getByRole('button',{name:'Use researched proposal',exact:true}).count(),0);assert.equal(await p.getByText('Muscle-group contributions',{exact:true}).count(),0);
 await p.locator('[data-action="mapping-edit"]').click();const firstVolume=p.locator('[data-mapping-volume]:not(:disabled)').first(),target=await firstVolume.getAttribute('data-mapping-volume');await firstVolume.selectOption('none');await p.getByRole('button',{name:'Next mapping card',exact:true}).click();assert.equal(await p.locator('.mapping-card-heading h3').innerText(),queue[1].name);await p.getByRole('button',{name:'Previous mapping card',exact:true}).click();assert.equal(await p.locator(`[data-mapping-volume="${target}"]`).inputValue(),'none');assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().exercises)),beforeBrowse);
 await p.locator('[data-action="mapping-accept"]').click();await p.waitForFunction(name=>document.querySelector('.mapping-card-heading h3')?.textContent===name,queue[1].name);await p.getByRole('button',{name:'Previous mapping card',exact:true}).click();assert.equal(await p.locator('.mapping-status').innerText(),'Accepted');assert.match(await p.locator(`[data-mapping-group="${target}"]`).evaluate(e=>e.closest('.mapping-group-row').innerText),/Involvement only/);
 for(const width of [320,390,430,960]){await p.setViewportSize({width,height:844});await p.evaluate(()=>WorkoutAppearance.apply({scheme:'light',theme:'graphite',textSize:120}));assert(await p.locator('.sheet').evaluate(e=>e.scrollWidth<=e.clientWidth));for(const button of await p.locator('.mapping-card-arrow').all()){const rect=await button.boundingBox();assert(rect.width>=44&&rect.height>=44)}}
 await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply(WorkoutPreferences.get()));await p.screenshot({path:'/tmp/mapping-navigation-card.png'});await close();await sync();
 await action('mapping-open').last().click();assert(await p.getByRole('button',{name:'Next mapping card',exact:true}).isDisabled());await close();await sheet.locator('[data-mapping-search]').fill('');
 // Reset now lives at the bottom of Mapping rules, separate from Review next.
 const review=await action('mapping-next').boundingBox(),rules=await action('mapping-rules').boundingBox();
 assert(rules.y>=review.y+review.height);
 assert.equal(await action('mapping-reset').count(),0);
 await p.screenshot({path:'/tmp/mapping-navigation-home.png'});
 await action('mapping-rules').click();
 const lastGroup=await sheet.locator('.mapping-muscle-group').last().boundingBox(),reset=await action('mapping-reset').boundingBox();
 assert(reset.y>=lastGroup.y+lastGroup.height);
 const original=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().exercises));await p.locator('[data-action="mapping-reset"]').click();assert.match(await p.locator('.sheet-content').innerText(),/entire library/);await p.screenshot({path:'/tmp/mapping-navigation-warning.png'});await p.locator('[data-action="mapping-reset-cancel"]').click();assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().exercises)),original);
 // A changed record invalidates the confirmation; no other mapping may be reset.
 await p.locator('[data-action="mapping-reset"]').click();await p.evaluate(async()=>{const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-leg-press');await WorkoutStore.save('exercise',{...e,notes:'Changed while warning open'})});await sync();const changed=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().exercises));await p.locator('[data-action="mapping-reset-confirm"]').click();await p.getByText('Mappings changed while this warning was open. Cancel and open Reset all mappings again.',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().exercises)),changed);await p.locator('[data-action="mapping-reset-cancel"]').click();
 const history=await p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates,plans:WorkoutStore.getState().plans}));await p.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);await p.locator('[data-action="mapping-reset"]').click();await p.locator('[data-action="mapping-reset-confirm"]').click();await sheet.locator('.mapping-tabs').waitFor();await action('mapping-rules').click();assert(await action('mapping-reset').isDisabled());assert.equal(await p.evaluate(()=>WorkoutStore.getState().exercises.filter(WorkoutMapping.hasMapping).length),0);
 const queued=await p.evaluate(()=>WorkoutStore.getState().outbox);
 assert.deepEqual(queued.map(op=>op.entity.id).sort(),[queue[0].id,'ex-leg-press','qa-archived-mapping'].sort());
 await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById("app-launch"));assert.equal(await p.evaluate(()=>WorkoutStore.getState().exercises.filter(WorkoutMapping.hasMapping).length),0);
 assert.deepEqual(await p.evaluate(()=>WorkoutStore.getState().outbox),queued);
 await context.setOffline(false);await sync();assert.equal(await p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates,plans:WorkoutStore.getState().plans})),history);assert.equal(await p.evaluate(()=>WorkoutStore.getState().exercises.find(e=>e.id==='qa-archived-mapping').archived),true);
 const remote=await (await p.request.get('http://127.0.0.1:18646/api/state')).json();
 const resetRecords=remote.exercises.filter(e=>queued.some(op=>op.entity.id===e.id));
 assert.equal(resetRecords.length,queued.length);
 assert(resetRecords.every(e=>!e.muscle_attribution&&!e.mapping_review&&e.setup_mappings.every(s=>!s.muscle_attribution&&!s.mapping_review)));
 await home();await sheet.locator('[data-mapping-search]').fill('Leg Press');await sheet.locator('[data-action="mapping-open"][data-id="ex-leg-press"][data-setup-key="default"]').click();assert.equal(await p.locator('.mapping-status').innerText(),'Proposed');assert(await p.locator('.mapping-group-row').count()>0);await sheet.locator('.mapping-evidence summary').filter({hasText:'Revision history'}).click();await p.locator('[data-action="mapping-restore"]').first().click();await sync();assert.equal(await p.locator('.mapping-status').innerText(),'Accepted');assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),JSON.stringify(remote.sessions));assert.deepEqual(errors,[]);
 console.log('PASS: filtered card navigation, unsaved draft retention, continuous review/back, boundary arrows, mobile layout, confirmation/cancel, stale guard, offline reset/reload/sync, setup+archived coverage, historical preservation and revision restore.');
 }catch(e){console.error(stderr.slice(-1500));throw e}finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
