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
      const input = page.getByRole('textbox',{name:'Search the app guide',exact:true});
      await input.fill(text);
      await input.press('Enter');
    };
    const open=async name=>page.locator('[data-guide-results]').getByRole('button',{name,exact:true}).click();
    const answer = page.locator('[data-axo-guide] [data-guide-prompt]');
    await page.goto(url);
    await ready();
    await page.locator('[data-tab=axo]').first().click();
    await ask('Why is my estimated 1RM missing?');
    await answer.waitFor();
    assert(!requests.some(u => u.includes('/axo-search/')));
    await ask('Where is the app icon?');await open('App icon');
    await page.locator('[data-axo-guide] a[href*="#section.app-icon"]').waitFor();
    assert.match(await page.locator('[data-axo-guide]').innerText(),/Muscle/);
    assert(!requests.some(u => u.includes('/axo-search/')));
    await page.evaluate(()=>localStorage.removeItem('workout.askAxo.v1'));
    await page.reload();
    await ready();
    await page.locator('[data-tab=axo]').first().click();
    await ask('How can I keep this session to repeat it next week?');await open('Reuse a completed workout');
    await page.waitForFunction(() => document.querySelector('[data-axo-guide] a[href*="template"]'),{},{timeout:60000});
    console.log('Online semantic answer:', await answer.textContent());
    assert(requests.some(u => u.endsWith('model_quantized.onnx')));
    await page.waitForFunction(async () => (await caches.open('workout-axo-search-minilm-v1')).match('/axo-search/minilm-v1/minilm/onnx/model_quantized.onnx').then(Boolean));
    await context.setOffline(true);
    await page.reload();
    await ready();
    await page.locator('[data-tab=axo]').first().click();
    await ask('Where do I begin recording my lifts at the gym?');await open('Start a workout');
    await page.waitForFunction(() => document.querySelector('[data-axo-guide] a[href*="start-empty"]'),{},{timeout:30000});
    console.log('Offline semantic answer:', await answer.textContent());
    await ask('Where can I buy a ticket to the opera?');
    await page.getByText('Browse help topics',{exact:true}).last().waitFor();
    const active=page.locator('[data-axo-guide]');
    assert(await active.getByRole('link',{name:'Search the app manual'}).isVisible());
    assert.equal(await active.locator('[data-guide-choices] button').count(),4);
    await active.getByRole('button',{name:'Back',exact:true}).click();
    assert(await active.locator('a[href*="start-empty"]').isVisible());
    await ask('How do I delete a set from this exercise?');await open('Remove one set');
    await active.locator('a[href*="#action.delete-set"]').waitFor();
    assert.match(await active.innerText(),/swipe left/i);
    assert(requests.some(u=>u.endsWith('/engine-v2/passages.bin')));
    // Verify the offline worker uses current section text even after an edit
    // and preserves row numbers for the rest of the manual.
    const check=await page.evaluate(async()=>{
      const m=WorkoutAxoManual, rows=m.passages(WorkoutManual);
      const idx=rows.findIndex(p=>p.entry==='action.delete-set'&&p.heading==='Remove one set');
      const inputs=rows.map(m.input);
      const worker=new Worker('/axo-search/engine-v2/search.js',{type:'module'});
      const query=(question,inputs)=>new Promise((resolve,reject)=>{
        worker.onerror=event=>reject(Error(event.message));
        worker.onmessage=({data})=>data.passages?.length?resolve(data.passages[0].row):reject(Error('Missing offline match'));
        worker.postMessage({request:crypto.randomUUID(),question,edition:WorkoutAxoBank.edition,
          fingerprint:WorkoutAxoBank.searchFingerprint,inputs});
      });
      try{
        inputs[0]='Synthetic manual change about a purple lighthouse on a remote island.';
        return [idx,await query(inputs[idx],inputs),await query(inputs[0])];
      }finally{worker.terminate();}
    });
    assert(check[0]>0);
    assert.deepEqual(check.slice(1),[check[0],0]);
    assert.deepEqual(errors, []);
    assert(requests.every(u => u.startsWith(url+'/') || !u.startsWith('http')));
    console.log('Passed local-only requests, exact match, optional load, offline reload and unsupported question.');
  } finally { await browser?.close(); server.kill(); }
})().catch(error => {console.error(error);process.exitCode=1;});
