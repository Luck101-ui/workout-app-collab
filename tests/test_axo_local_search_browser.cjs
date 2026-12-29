const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'axo-search-'));
  const server = spawn('python3', ['-B','server.py','--port','0','--db',path.join(dir,'qa.db')]);
  let browser;
  try {
    const [line] = await once(server.stdout, 'data');
    const url = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const context = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const requests = [], errors = [];
    context.on('request', req => requests.push(req.url()));
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    const ready = () => page.waitForFunction(() => window.WorkoutStore?.getState().initialized && navigator.serviceWorker.controller);
    const ask = async text => {
      const input = page.getByRole('textbox',{name:'Ask Axo',exact:true});
      await input.fill(text);
      await input.press('Enter');
    };
    const answer = page.locator('[data-axo-guide] [data-guide-prompt]');
    await page.goto(url);
    await ready();
    await page.locator('[data-tab=axo]').first().click();
    await ask('Why is my estimated 1RM missing?');
    await answer.waitFor();
    assert(!requests.some(u => u.includes('/axo-search/')));
    await page.evaluate(()=>localStorage.removeItem('workout.askAxo.v1'));
    await page.reload();
    await ready();
    await page.locator('[data-tab=axo]').first().click();
    await ask('How can I keep this session to repeat it next week?');
    await page.waitForFunction(() => document.querySelector('[data-axo-guide] a[href*="template"]'),{},{timeout:60000});
    console.log('Online semantic answer:', await answer.textContent());
    assert(requests.some(u => u.endsWith('model_quantized.onnx')));
    await page.waitForFunction(async () => (await caches.open('workout-axo-search-minilm-v1')).match('/axo-search/minilm-v1/minilm/onnx/model_quantized.onnx').then(Boolean));
    await context.setOffline(true);
    await page.reload();
    await ready();
    await page.locator('[data-tab=axo]').first().click();
    await ask('Where do I begin recording my lifts at the gym?');
    await page.waitForFunction(() => document.querySelector('[data-axo-guide] a[href*="start-empty"]'),{},{timeout:30000});
    console.log('Offline semantic answer:', await answer.textContent());
    await ask('Where can I buy a ticket to the opera?');
    await page.getByText('I couldn’t match that question.',{exact:true}).last().waitFor();
    assert.deepEqual(errors, []);
    assert(requests.every(u => u.startsWith(url+'/') || !u.startsWith('http')));
    console.log('Passed local-only requests, exact match, optional load, offline reload and unsupported question.');
  } finally { await browser?.close(); server.kill(); }
})().catch(error => {console.error(error);process.exitCode=1;});
