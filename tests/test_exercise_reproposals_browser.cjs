const {spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{const dir=fs.mkdtempSync('/tmp/reproposals-browser-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18652','--db',dir+'/qa.db']);let browser,stderr='';server.stderr.on('data',d=>stderr+=d);try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)))});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:18652');await p.waitForFunction(()=>WorkoutStore.getState().initialized);
 const sync=async()=>{await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing)};
 const sheet=p.locator('#modal-root .sheet'),action=name=>sheet.locator('[data-action="'+name+'"]');
 const close=()=>action('close-modal').first().click();
 await p.waitForFunction(()=>!document.getElementById('app-launch'));
 await p.getByRole('button',{name:'Settings',exact:true}).click();
 await p.locator('[data-section="defaults"]').click();
 await p.locator('[data-action="complexity-select"][data-level="detailed"]').click();
 await p.locator('[data-action="complexity-apply"]').click();
 await p.locator('[data-action="settings-close"]').click();
 async function home(){
  await p.waitForFunction(()=>!document.getElementById('app-launch'));
  await p.locator('[data-tab="start"]').click();
  if(!await p.locator('[data-mapping-page]').count()){
   await p.locator('[data-training-trigger="large"]').click();
   await p.locator('[data-action="training-view"][data-view="muscleMapping"]').click();
  }
  await p.locator('[data-action="mapping-review"]').click();
  await sheet.locator('[data-action="mapping-library"][data-scope="all"]').click();
 }
 async function open(id,tab='pending'){
  await sheet.locator('[data-action="mapping-tab"][data-tab="'+tab+'"]').click();
  await sheet.locator('[data-mapping-search]').fill('');
  await sheet.locator('[data-action="mapping-open"][data-id="'+id+'"][data-setup-key="default"]').first().click();
  await sheet.locator('.mapping-review-card').waitFor();
 }
 const group=name=>sheet.locator('[data-mapping-group="muscle-group.'+name+'"]');
 async function anatomy(name) {
  await group(name).locator('.mapping-group-reason > summary').click();
  await group(name).locator('[data-action="mapping-layer"]').click();
 }
 async function inspectQuads(target){
  await anatomy('quads');
  await group('quads').locator('[data-mapping-target="'+target+'"]').waitFor({state:'visible'});
  await sheet.locator('[data-action="mapping-layer"][data-layer="groups"]').click();
 }
 await p.evaluate(async()=>{
  const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-leg-press'),M=WorkoutMapping,G=WorkoutGroupProposals,old=G.evidence({id:e.id,version:'2.1.0'}),a={catalogue_id:M.reviewCatalogue.catalogue_id,catalogue_version:'1.3.0',source:'manual',roles:old.roles,basis_proposal:old.reference},setup={equipment_id:'qa-press',equipment_name:'QA machine',adjustments:[],confirmed:false};
  let saved=M.change(e,null,a);saved.default_setup=setup;saved=M.change(saved,setup,a);await WorkoutStore.save('exercise',saved);
  await WorkoutStore.save('exercise',{id:'manual-only',name:'Uncatalogued manual mapping',body_part:'Legs',category:'Machine',measurement:'weight_reps',archived:false,notes:'',version:0,muscle_attribution:{...a,basis_proposal:undefined}});
  await WorkoutStore.save('session',{id:'history',name:'Before proposal update',status:'completed',started_at:'2026-12-07T00:00:00.000Z',ended_at:'2026-12-07T01:00:00.000Z',template_id:null,notes:'',exercises:[{id:'instance',exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:90,superset_id:null,muscle_attribution:a,sets:[{id:'set',type:'normal',weight:100,reps:8,duration:null,distance:null,completed:true,completed_at:'2026-12-07T00:30:00.000Z',muscle_attribution:a}]}]});
 });await sync();const before=await p.evaluate(()=>JSON.stringify({exercises:WorkoutStore.getState().exercises,sessions:WorkoutStore.getState().sessions}));await home();
 await open('ex-reverse-curl-barbell');
 assert.equal(await action('mapping-preview-update').count(),0);
 await anatomy('forearms');
 const portion=sheet.locator('[data-mapping-target="muscle.brachioradialis"]');
 assert.match(await sheet.locator('[data-mapping-target="collection.wrist_extensors"]').innerText(),/Involvement only/);
 await portion.locator('summary').click();
 assert.match(await portion.innerText(),/Anatomy confidence/);
 await p.screenshot({path:dir+'/reproposals-curl.png'});await close();
 await open('manual-only','mapped');assert.equal(await p.locator('[data-action="mapping-preview-update"]').count(),0);await close();
 await open('ex-leg-press','mapped');await inspectQuads('muscle-group.quads');await p.locator('[data-action="mapping-preview-update"]').click();assert.equal(await sheet.getAttribute('aria-label'),'Updated proposal');await sheet.locator('.mapping-evidence summary').click();assert.match(await sheet.locator('.mapping-evidence').innerText(),/Proposed: .*Vasti/);await p.getByRole('button',{name:'Keep current',exact:true}).click();await inspectQuads('muscle-group.quads');
 await p.locator('[data-mapping-scope]').selectOption('0');await p.locator('[data-action="mapping-preview-update"]').click();assert.match(await p.locator('.sheet-content').innerText(),/exercise-default proposal/);await close();await p.locator('[data-mapping-scope]').selectOption('default');
 await p.locator('[data-action="mapping-preview-update"]').click();for(const width of [320,390,430,960]){await p.setViewportSize({width,height:844});await p.evaluate(()=>WorkoutAppearance.apply({scheme:'light',theme:'graphite',textSize:120}));assert(await p.locator('.sheet').evaluate(e=>e.scrollWidth<=e.clientWidth));assert(await p.locator('.sheet-footer').evaluate(e=>e.scrollWidth<=e.clientWidth));}await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply(WorkoutPreferences.get()));await p.screenshot({path:dir+'/reproposals-comparison.png'});
 await p.locator('[data-action="mapping-use-update"]').click();assert.match(await p.locator('.mapping-status').innerText(),/Proposed update/);await inspectQuads('collection.vasti');assert.equal(await p.evaluate(()=>JSON.stringify({exercises:WorkoutStore.getState().exercises,sessions:WorkoutStore.getState().sessions})),before);await close();await open('ex-leg-press','mapped');await inspectQuads('muscle-group.quads');
 await p.locator('[data-action="mapping-preview-update"]').click();await p.locator('[data-action="mapping-use-update"]').click();await p.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);await p.locator('[data-action="mapping-defer"]').click();await p.locator('.mapping-tabs').waitFor();let record=await p.evaluate(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-leg-press'));assert.equal(record.muscle_attribution.basis_proposal.version,'2.1.0');assert.equal(record.mapping_review.draft.basis_proposal.version,'3.0.0');
 await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await home();await open('ex-leg-press','deferred');await inspectQuads('collection.vasti');assert.equal(await p.locator('[data-action="mapping-preview-update"]').count(),0);await p.screenshot({path:dir+'/reproposals-leg-press.png'});await p.locator('[data-action="mapping-accept"]').click();await p.locator('.mapping-tabs').waitFor();await context.setOffline(false);await sync();record=await p.evaluate(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-leg-press'));assert.equal(record.muscle_attribution.basis_proposal.version,'3.0.0');assert.equal(record.setup_mappings[0].muscle_attribution.basis_proposal.version,'2.1.0');assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),JSON.stringify(JSON.parse(before).sessions));
 await p.locator('[data-action="mapping-undo"]').click();await p.waitForFunction(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-leg-press').muscle_attribution.basis_proposal.version==='2.1.0');await sync();assert.deepEqual(errors,[]);
 console.log('PASS: new proposal rationale/portions, previous evidence and manual mapping, default/setup comparison, preview/cancel/close without writes, offline deferred update/reload/accept/undo, setup and history preservation, light large-text 320–960px layouts.');
 }catch(e){console.error(stderr.slice(-170));throw e}finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
