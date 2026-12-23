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
    await page.locator('[data-mapping-search]').fill('bench press');
    await click('[data-action="mapping-open"][data-id="ex-bench-press-dumbbell"]');
    await click('[data-action="mapping-layer"][data-layer="anatomy"]');
    await click('[data-action="mapping-layer"][data-layer="groups"]');
    await action('mapping-defer');
    await page.locator('#modal-root .sheet').waitFor({state:'hidden'});
    await click('[data-action="mapping-tab"][data-tab="deferred"]');
    assert(await home.locator('[data-id="ex-bench-press-dumbbell"]').count());
    await action('mapping-undo');
    await click('[data-action="mapping-tab"][data-tab="pending"]');
    await page.locator('[data-mapping-mine-filter]').check();
    assert.equal(await home.locator('[data-action=mapping-open]').count(),0);
    await page.locator('[data-mapping-mine-filter]').uncheck();
    assert(await home.locator('[data-action=mapping-open]').count());
    await action('mapping-rules');
    await action('close-modal');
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
