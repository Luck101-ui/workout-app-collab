/* Workspace and contextual review share a disposable exercise library. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

async function run() {
  const dir = fs.mkdtempSync('/tmp/workout-mapping-workspace-');
  const server = spawn('python3', ['-B', 'server.py', '--port', '18972', '--db', dir+'/test.db']);
  let browser;
  try {
    await new Promise((ok, fail) => {
      server.stdout.once('data', ok);
      server.once('exit', code => fail(Error('Test server exited '+code)));
      server.stderr.on('data', chunk => process.stderr.write(chunk));
    });
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const page = await browser.newPage({ viewport:{width:390,height:844}, reducedMotion:'reduce' });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:18972');
    await page.waitForFunction(() => WorkoutStore.getState().initialized && !document.getElementById('app-launch'));
    const click = selector => page.locator(selector).first().click();
    const action = name => click('[data-action="'+name+'"]');
    const records = () => page.evaluate(() => JSON.stringify(WorkoutStore.getState().exercises));
    const before = await records();
    const setup = {equipment_id:'test-bench',equipment_name:'Test bench',confirmed:false,adjustments:[]};
    await page.evaluate(async setup => {
      const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-dumbbell');
      await WorkoutStore.save('exercise',{...e,default_setup:setup});
    },setup);
    async function setLevel(level){
      await action('settings');
      await click('[data-section="defaults"]');
      await click('[data-action="complexity-select"][data-level="'+level+'"]');
      await action('complexity-apply');
      await action('settings-close');
    }
    await setLevel('some');
    await click('[data-tab="exercises"]');
    await click('[data-action="exercise-detail"][data-id="ex-bench-press-dumbbell"]');
    assert.equal(await page.locator('[data-about-setup]').count(),0);
    assert(await page.getByRole('heading',{name:'Your notes',exact:true}).isVisible());
    await action('close-modal');
    await setLevel('detailed');
    await click('[data-tab="start"]');
    await action('settings');
    const toggle = page.locator('#core-switch-muscleMapping');
    assert.equal(await toggle.isChecked(), false);
    await toggle.check();
    await action('settings-close');
    await click('[data-training-trigger="large"]');
    await click('[data-action="training-view"][data-view="muscleMapping"]');
    const home = page.locator('[data-mapping-page]');
    await home.waitFor();
    assert.equal(await page.locator('#modal-root .sheet').count(),0);
    const sheet = page.locator('#modal-root .sheet');
    const modalAction = name => sheet.locator('[data-action="'+name+'"]').first().click();
    const capture = async name => {
      if(process.env.QA_OUT) await page.screenshot({path:process.env.QA_OUT+'/'+name+'.png'});
    };
    assert.equal(await home.locator('[data-mapping-library]').inputValue(),'mine');
    assert.equal(await home.locator('[data-action=mapping-open],[data-action=mapping-next]').count(),0);
    await page.evaluate(async()=>{
      const e=WorkoutStore.getState().exercises.find(x=>x.id==='ex-leg-press');
      const instance={id:'performed',exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:90,superset_id:null,sets:[
        {id:'done',type:'normal',weight:50,reps:8,duration:null,distance:null,completed:true,completed_at:'2026-12-07T00:30:00.000Z'}]};
      await WorkoutStore.save('session',{id:'history',name:'History',status:'completed',started_at:'2026-12-07T00:00:00.000Z',ended_at:'2026-12-07T01:00:00.000Z',template_id:null,notes:'',exercises:[instance]});
    });
    const history=()=>page.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions.find(x=>x.id==='history').exercises));
    await page.evaluate(()=>WorkoutStore.sync());
    await page.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
    const snapshots=await history();
    await home.locator('[data-mapping-library]').selectOption('all');
    await home.locator('[data-mapping-library]').selectOption('mine');
    assert.deepEqual(await home.locator('[data-action=mapping-open]').evaluateAll(els=>els.map(el=>el.dataset.id)),['ex-leg-press']);
    await home.locator('[data-mapping-library]').selectOption('all');
    for(const width of [320,390,430]){
      await page.setViewportSize({width,height:844});
      assert(await home.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      assert(await page.locator('.mapping-title').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await page.setViewportSize({width:390,height:844});
    await capture('landing');
    await page.locator('[data-mapping-search]').fill('bench press');
    await click('[data-action="mapping-open"][data-id="ex-bench-press-dumbbell"]');
    await click('[data-action="mapping-layer"][data-layer="anatomy"]');
    await click('[data-action="mapping-layer"][data-layer="groups"]');
    await action('mapping-defer');
    await page.locator('#modal-root .sheet').waitFor({state:'hidden'});
    await action('mapping-menu');
    await capture('menu');
    await modalAction('mapping-review');
    assert.equal(await sheet.locator('[data-mapping-library]').inputValue(),'mine');
    assert.equal(await sheet.locator('[data-action=mapping-open]').count(),1);
    await sheet.locator('[data-mapping-level]').selectOption('anatomy');
    await modalAction('mapping-next');
    assert.equal(await sheet.getAttribute('aria-label'),'Review anatomical detail');
    await modalAction('mapping-accept');
    await sheet.locator('[data-tab=mapped]').click();
    assert.equal(await sheet.locator('[data-action=mapping-open]').count(),1);
    await sheet.locator('[data-mapping-level]').selectOption('groups');
    assert.equal(await sheet.locator('[data-action=mapping-open]').count(),1);
    assert.equal(await history(),snapshots);
    await sheet.locator('[data-mapping-library]').selectOption('all');
    await sheet.locator('[data-tab=deferred]').click();
    assert(await sheet.locator('[data-id="ex-bench-press-dumbbell"]').count());
    await sheet.locator('[data-tab=pending]').click();
    await sheet.locator('[data-mapping-search]').fill('crunch');
    await capture('queue');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.evaluate(()=>{
      window.reviewEntry=[];
      const animate=Element.prototype.animate;
      Element.prototype.animate=function(frames,options){
        if(this.matches('.sheet')&&frames[0]?.transform)window.reviewEntry.push(frames[0].transform);
        return animate.call(this,frames,options);
      };
    });
    await modalAction('mapping-next');
    assert(await page.evaluate(()=>window.reviewEntry.some(t=>new DOMMatrix(t).m42>500)));
    await sheet.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
    await page.emulateMedia({reducedMotion:'reduce'});
    await capture('review');
    const cardName = () => sheet.locator('.mapping-card-heading h3').innerText();
    const firstCard = await cardName();
    assert(await sheet.locator('.mapping-group-reason').count());
    assert(await sheet.locator('.mapping-evidence').count());
    await modalAction('mapping-defer');
    await page.waitForFunction(name=>document.querySelector('.mapping-card-heading h3')?.textContent!==name,firstCard);
    const resumed = await cardName();
    await modalAction('close-modal');
    await modalAction('close-modal');
    await action('mapping-menu');
    await modalAction('mapping-review');
    assert.equal(await sheet.locator('[data-action=mapping-next]').innerText(),'Resume review');
    await modalAction('mapping-next');
    assert.equal(await cardName(),resumed);
    await modalAction('close-modal');
    await modalAction('mapping-undo');
    await modalAction('close-modal');
    await action('mapping-menu');
    await action('mapping-rules');
    await action('close-modal');
    await home.locator('[data-mapping-search]').fill('abdominal crunch');
    const crunch=home.locator('[data-action=mapping-open]').first();
    await crunch.click();
    await modalAction('mapping-accept');
    await sheet.waitFor({state:'hidden'});
    assert.match(await crunch.innerText(),/Default/);
    await crunch.click();
    await modalAction('mapping-edit');
    await sheet.locator('[data-mapping-volume]:enabled').first().selectOption('none');
    await modalAction('mapping-accept');
    await sheet.waitFor({state:'hidden'});
    assert.match(await crunch.innerText(),/Custom/);
    await home.locator('[data-tab=custom]').click();
    assert.equal(await home.locator('[data-action=mapping-open]').count(),1);
    await crunch.click();
    await modalAction('mapping-edit');
    await modalAction('mapping-default');
    await modalAction('mapping-accept');
    await sheet.waitFor({state:'hidden'});
    assert.equal(await home.locator('[data-action=mapping-open]').count(),0);
    await home.locator('[data-tab=default]').click();
    assert.match(await crunch.innerText(),/Default/);
    await action('mapping-volume');
    await modalAction('close-modal');
    await click('[data-tab="exercises"]');
    await click('[data-action="exercise-detail"][data-id="ex-bench-press-dumbbell"]');
    assert.equal(await page.locator('[data-movement-preview]').innerHTML(),'');
    const widget=page.locator('[data-exercise-about] [data-inline-mapping]');
    const inlineAction = name => widget.locator('[data-action="'+name+'"]').first().click();
    assert.match(await page.locator('[data-about-setup] option:checked').innerText(),/Test bench/);
    assert.equal(await page.locator('[data-exercise-about] .settings-card, [data-movement-preview]').evaluateAll(
      cards=>cards.every(card=>getComputedStyle(card).borderTopWidth==='0px')),true);
    await inlineAction('mapping-edit');
    const roles=widget.locator('[data-mapping-role]');
    const first=roles.first(),target=await first.getAttribute('data-mapping-role');
    await first.selectOption('stabilizing');
    await page.locator('[data-about-setup]').selectOption('');
    assert.equal(await roles.count(),0);
    await page.locator('[data-about-setup]').selectOption('0');
    assert.equal(await widget.locator('[data-mapping-role="'+target+'"]').inputValue(),'stabilizing');
    await inlineAction('mapping-accept');
    await page.waitForFunction(()=>document.querySelector('[data-inline-mapping] .mapping-status')?.textContent==='Accepted');
    const savedRole=await page.evaluate(target=>WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-dumbbell')
      .setup_mappings[0].muscle_attribution.roles.find(r=>r.target_id===target)?.role,target);
    assert.equal(savedRole,'stabilizing');
    await widget.locator('[data-layer="anatomy"]').first().click();
    await inlineAction('mapping-defer');
    await page.waitForFunction(()=>document.querySelector('[data-inline-mapping] .mapping-status')?.textContent==='Deferred');
    await inlineAction('mapping-undo');
    await page.waitForFunction(()=>document.querySelector('[data-inline-mapping] .mapping-status')?.textContent!=='Deferred');
    assert.equal(await widget.locator('[data-layer="anatomy"]').first().getAttribute('aria-pressed'),'true');
    await page.locator('[data-about-setup]').selectOption('');
    assert.equal(await widget.locator('.mapping-status').innerText(),'Proposed');
    for (const width of [320,390,430]) {
      await page.setViewportSize({width,height:844});
      assert(await page.locator('[data-exercise-about]').evaluate(el => el.scrollWidth<=el.clientWidth+1));
    }
    for (const tab of ['history','records','analytics','about']) await click('[data-action="detail-tab"][data-tab="'+tab+'"]');
    await action('close-modal');
    await action('settings');
    await toggle.uncheck();
    await action('settings-close');
    assert.equal(await page.evaluate(() => WorkoutPreferences.workspaces().some(f=>f.key==='muscleMapping'&&f.enabled)),false);
    await click('[data-action="exercise-detail"][data-id="ex-bench-press-dumbbell"]');
    assert.equal(await widget.count(),0);
    assert(await page.getByText('Muscles worked',{exact:true}).isVisible());
    const original=JSON.parse(before),after=JSON.parse(await records());
    assert.equal(after.length,original.length);
    assert.deepEqual(after.find(e=>e.id==='ex-bench-press-dumbbell').muscle_attribution??null,original.find(e=>e.id==='ex-bench-press-dumbbell').muscle_attribution??null);
    await action('close-modal');
    const advancedLibrary=await records();
    for(const level of ['simple','some','detailed']){
      await setLevel(level);
      await click('[data-action="exercise-detail"][data-id="ex-bench-press-dumbbell"]');
      assert.equal(await page.locator('[data-about-setup]').count(),level==='detailed'?1:0);
      await action('close-modal');
    }
    assert.equal(await records(),advancedLibrary);
    await setLevel('some');
    await click('[data-tab="start"]');
    await click('[data-training-trigger="large"]');
    await click('[data-action="training-view"][data-view="dashboard"]');
    await action('quick-start');
    await action('add-exercises');
    await page.locator('[data-search=picker]').fill('Bench Press (Dumbbell)');
    await click('[data-action=pick-exercise][data-id="ex-bench-press-dumbbell"]');
    await action('add-picked');
    assert.equal(await page.locator('[data-action=setup-overview]').count(),0);
    await action('add-set');
    await action('set-options');
    assert.equal(await page.locator('[data-action=equipment-setup]').count(),0);
    const instance=await page.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active').exercises[0]);
    assert.equal(instance.setup,null);
    assert(instance.sets.length>=2&&instance.sets.every(set=>set.setup===null));
    assert.equal(await records(),advancedLibrary);
    assert.deepEqual(errors,[]);
    console.log('Passed enablement, Training navigation, search and scope, review, defer/undo, About and mobile widths.');
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
