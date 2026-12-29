/* The Training title follows the large-to-pinned header handoff. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'training-dropdown-'));
  const server = spawn('python3', ['-B', 'server.py', '--port', '18982', '--db', path.join(dir, 'qa.db')], {cwd:path.resolve(__dirname,'..')});
  let browser;
  try {
    await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Fixture server exited'); })]);
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      if (!localStorage.getItem('workout.settings')) localStorage.setItem('workout.settings',JSON.stringify({
        navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,templates:true,coreAnalytics:true,
        anatomy:true,anatomyBackgroundLoad:false,theme:'graphite',scheme:'dark',motion:'system'
      }));
    });
    await page.goto('http://127.0.0.1:18982');
    await page.waitForFunction(() => WorkoutStore.getState().initialized && navigator.serviceWorker.controller);
    const title = page.locator('[data-training-trigger][tabindex="0"]');
    const menu = page.getByRole('dialog', {name:'Training views',exact:true});
    const selected = menu.locator('[aria-current=page]');
    const handle = menu.locator('[data-reorder-handle]').first();
    async function open() {
      await title.tap();
      await menu.waitFor();
      assert.equal(await title.getAttribute('aria-expanded'),'true');
      const anchor = await title.boundingBox(), box = await menu.boundingBox(), {width,height} = page.viewportSize();
      assert(Math.abs(box.y - (anchor.y+anchor.height+4)) <= 1, JSON.stringify({anchor,box}));
      assert(Math.abs(box.x - Math.max(12, Math.min(anchor.x,width-12-box.width))) <= 1);
      assert(box.width <= 268 && box.y+box.height <= height-11);
      assert.equal(await menu.locator('[data-sheet-drag-region]').count(),0);
      assert.equal(await menu.evaluate(e=>getComputedStyle(e.parentElement).backgroundColor),'rgba(0, 0, 0, 0)');
      assert.equal(await selected.count(),1);
    }
    await open();
    assert.equal(await selected.getAttribute('data-view'),'dashboard');
    const originalFirst = await handle.evaluate(e=>e.closest('[data-reorder-key]').dataset.reorderKey);
    await handle.focus();
    for (const key of ['Space','End','Enter']) await page.keyboard.press(key);
    assert.equal(await menu.locator('[data-reorder-key]').last().getAttribute('data-reorder-key'),originalFirst);
    await page.touchscreen.tap(3,3);
    await menu.waitFor({state:'detached'});
    assert.equal(await title.getAttribute('aria-expanded'),'false');
    assert(await title.evaluate(e=>e===document.activeElement));
    await open();
    await menu.locator('[data-view=templates]').tap();
    await menu.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>WorkoutPlanningUI.getView()),'templates');
    await context.setOffline(true);
    await open();
    assert.equal(await selected.getAttribute('data-view'),'templates');
    await menu.locator('[data-view=dashboard]').tap();
    await menu.waitFor({state:'detached'});
    await page.setViewportSize({width:320,height:360});
    await page.evaluate(()=>{ WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'light',textSize:135}); scrollTo(0,300); });
    await page.waitForFunction(()=>document.querySelector('[data-training-trigger=compact]')?.tabIndex===0);
    await open();
    await menu.locator('[data-action=training-view]').last().scrollIntoViewIfNeeded();
    await page.keyboard.press('Escape');
    await menu.waitFor({state:'detached'});
    assert(await title.evaluate(e=>e===document.activeElement));
    assert.deepEqual(errors,[]);
    console.log('Passed Training dropdown anchor, viewport bounds, current view, reorder, outside tap, offline selection and Escape focus.');
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{ console.error(error); process.exitCode=1; });
