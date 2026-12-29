const {spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{const dir=fs.mkdtempSync('/tmp/guidance-browser-'),server=spawn('python3',['-B',require('node:path').resolve(process.env.QA_GUIDANCE_SERVER||__dirname+'/..','server.py'),'--port','18782','--db',dir+'/qa.db']);let browser,stderr='';server.stderr.on('data',d=>stderr+=d);try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)))});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:18782');await p.waitForFunction(()=>WorkoutStore.getState().initialized);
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
 await sync();
 const before=await p.evaluate(()=>WorkoutStore.getState().pending);
 await home();
 await open('ex-clean');
 assert.match(await sheet.locator('.mapping-attention').innerText(),/power work/);
 assert.match(await sheet.innerText(),/Involvement only/);
 await sheet.locator('.mapping-evidence summary').first().click();
 assert.match(await sheet.innerText(),/IWF/);
 await anatomy('quads');
 assert.equal(await group('quads').locator('[data-mapping-target="collection.vasti"]').count(),1);
 await close();
 await open('ex-incline-bench-press-barbell');
 assert.match(await sheet.locator('.mapping-attention').innerText(),/actual incline/);
 await sheet.locator('.mapping-evidence summary').first().click();
 assert.equal(await sheet.locator('a[href*="33049982"]').count(),1);
 await close();
 await open('ex-tibialis-raise');
 assert.match(await sheet.locator('.mapping-attention').innerText(),/Tibialis anterior/);
 assert.equal(await p.evaluate(()=>WorkoutStore.getState().pending),before);
 await action('mapping-defer').click();
 await p.locator('.mapping-tabs').waitFor();
 await sync();
 const deferred=await p.evaluate(()=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-tibialis-raise'));
 assert.equal(deferred.mapping_review.status,'deferred');
 assert.equal(deferred.muscle_attribution??null,null);
 await p.waitForFunction(()=>navigator.serviceWorker.controller);
 await context.setOffline(true);
 await open('ex-romanian-deadlift-cable');
 await sheet.locator('.mapping-evidence summary').first().click();
 assert.match(await sheet.innerText(),/pulley/i);
 for(const width of [320,390,430]){
   await p.setViewportSize({width,height:844});
   assert.ok(await sheet.evaluate(s=>s.scrollWidth<=s.clientWidth+1));
 }
 await action('mapping-accept').click();
 await p.locator('.mapping-tabs').waitFor();
 await p.waitForFunction(()=>WorkoutStore.getState().pending===1&&!WorkoutStore.getState().syncing);
 await p.reload();
 await p.waitForFunction(()=>WorkoutStore.getState().initialized);
 await home();
 await open('ex-romanian-deadlift-cable','mapped');
 assert.equal(await action('mapping-preview-update').count(),0);
 await close();
 await context.setOffline(false);await sync();
 const remote=await p.evaluate(async()=>(await (await fetch('/api/state')).json()).exercises);
 const rdl=remote.find(e=>e.id==='ex-romanian-deadlift-cable').muscle_attribution;
 assert.equal(rdl.group_status,'reviewed');
 assert.equal(rdl.anatomy.status,'proposed');
 assert.deepEqual(rdl.basis_proposal,{id:'ex-romanian-deadlift-cable',version:'3.1.0'});
 assert.deepEqual(rdl.anatomy.basis_proposal,rdl.basis_proposal);
 assert.equal(remote.find(e=>e.id==='ex-clean').muscle_attribution??null,null);
 assert.deepEqual(errors,[]);
 console.log('PASS guidance sources, setup cautions, deferral, offline acceptance and independent anatomy after sync');
 }catch(e){console.error(stderr.slice(-240));throw e;}
 finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
