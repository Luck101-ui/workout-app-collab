const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {mkdtempSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {chromium} = require('playwright');

(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'retired-context-help-'));
  const server = spawn('python3', ['-B', 'server.py', '--port', '0', '--db', join(dir, 'test.sqlite3')]);
  let browser;
  try {
    const [message] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Server stopped'); })]);
    const origin = String(message).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    for (const visible of [true, false]) {
      const context = await browser.newContext({viewport:{width:390,height:844}, reducedMotion:'reduce'});
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(visible => {
        if (!localStorage.getItem('workout.settings')) localStorage.setItem('workout.settings', JSON.stringify({
          helpButtonVisible:visible, theme:'axo', flourishLevel:'minimal', navigationVersion:2
        }));
      }, visible);
      const ready = () => page.waitForFunction(() => window.WorkoutStore?.getState().initialized && navigator.serviceWorker.controller && !document.getElementById('app-launch'));
      const check = async () => {
        assert.equal(await page.locator('[data-action=screen-help],[data-action=settings-screen-help],[data-setting=helpButtonVisible],[data-help-target],#element-help-status,#element-help-dialog').count(), 0);
        assert(await page.evaluate(() => !window.WorkoutElementHelp && !performance.getEntriesByType('resource').some(r => /\/element-help\.(js|css)$/.test(r.name))));
      };
      await page.goto(origin);
      await ready();
      await page.getByRole('button', {name:'Settings',exact:true}).click();
      await check();
      await page.locator('[data-section=defaults]').click();
      await check();
      await page.locator('[data-action=settings-close]').click();
      await page.locator('.bottom-nav [data-tab=exercises]').click();
      await page.locator('[data-action=exercise-detail]').first().click();
      await page.locator('[data-action=detail-tab][data-tab=records]').click();
      await check();
      await page.getByRole('button', {name:'Close sheet',exact:true}).click();
      await context.setOffline(true);
      await page.reload();
      await ready();
      await page.locator('.bottom-nav [data-tab=axo]').click();
      await page.getByRole('button', {name:'Help me use the app',exact:true}).click();
      await page.locator('[data-axo-guide]').waitFor();
      await check();
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log('Passed retirement checks for both legacy preferences, Settings, exercise records and offline Axo.');
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
