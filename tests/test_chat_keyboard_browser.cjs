/* Exercise the dock in a real conversation with disposable preview messages. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright');

(async () => {
  const dir = fs.mkdtempSync('/tmp/workout-chat-pad-');
  const port = 19362;
  const server = spawn('python3', ['-B','server.py','--port',String(port),'--db',dir+'/qa.db']);
  let browser;
  try {
    await Promise.race([once(server.stdout,'data'),once(server,'exit').then(() => {throw Error('Server exited');})]);
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(6000);
    await page.goto('http://127.0.0.1:'+port);
    await page.waitForFunction(() => window.WorkoutGroupsStore?.get() && WorkoutStore.getState().initialized);
    const action = name => page.locator('[data-action="'+name+'"]').first();
    await page.locator('[data-tab=groups]').tap();
    await page.locator('[data-action=groups-section][data-view=friends]').tap();
    await action('groups-find-friends').tap();
    await action('groups-demo-friends').tap();
    await page.locator('.friend-message-button').first().tap();
    const input = page.locator('#modal-root #friend-message-draft');
    const sheet = page.locator('#modal-root .message-sheet');
    const pad = sheet.locator('.search-keyboard');
    const key = value => pad.locator('[data-letter="'+value+'"]');
    const scroller = sheet.locator('.sheet-content');
    const scroll = () => scroller.evaluate(el => [el.scrollTop, el.scrollHeight-el.clientHeight-el.scrollTop]);
    const geometry = () => sheet.evaluate(el => {
      const rect = selector => el.querySelector(selector)?.getBoundingClientRect();
      return {header:rect('.sheet-header').top, composer:rect('.message-compose').bottom,
        pad:rect('.search-keyboard')?.top, bottom:rect('.search-keyboard')?.bottom, sheet:el.getBoundingClientRect().bottom,
        page:window.scrollY};
    });
    const settle = () => sheet.evaluate(async el => {
      await Promise.allSettled(el.getAnimations({subtree:true}).map(animation => animation.finished));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    await input.waitFor();
    await settle();
    const before = await geometry();
    await sheet.evaluate(el => {
      window.chatFrames = [];
      el.addEventListener('focusin', function record() {
        const field = el.querySelector('.message-compose');
        const header = el.querySelector('.sheet-header');
        const sample = () => {
          window.chatFrames.push([field.getBoundingClientRect().bottom, header.getBoundingClientRect().top]);
          if (window.chatFrames.length < 30) requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      }, {once:true});
    });
    await input.tap();
    await pad.waitFor();
    await settle();
    const after = await geometry();
    const frames = await page.evaluate(() => window.chatFrames);
    assert(frames.some(([bottom]) => bottom > after.composer+2 && bottom < before.composer-2));
    assert(frames.every(([,top]) => top === before.header));
    assert.equal(after.header,before.header);
    assert.equal(after.page,before.page);
    assert(after.composer < before.composer-100);
    assert(Math.abs(after.pad-after.composer-6)<2);
    assert(Math.abs(after.bottom-after.sheet)<2);
    assert.equal(await input.getAttribute('inputmode'),'none');
    await key('h').tap(); await key('i').tap(); await key('layout').tap();
    await key('2').tap(); await key('!').tap();
    assert.equal(await input.inputValue(),'Hi2!');
    await input.evaluate(el => el.setSelectionRange(2,3)); await key('delete').tap();
    await action('share-preview-message').tap();
    assert.equal(await sheet.locator('.message-entry p').last().innerText(),'Hi!');
    assert.equal(await input.inputValue(),'');
    assert(await pad.isVisible());
    for (let i=0; i<18; i++) {
      await input.fill('Preview message '+i);
      await action('share-preview-message').tap();
    }
    await pad.getByRole('button',{name:'Collapse keyboard'}).tap(); await pad.waitFor({state:'detached'});
    assert.equal((await geometry()).composer,before.composer);
    await input.tap(); await settle();
    assert((await scroll())[1]<=2);
    await key('done').tap(); await pad.waitFor({state:'detached'});
    await scroller.evaluate(el => {el.scrollTop=80;});
    await input.tap(); await settle();
    assert.equal((await scroll())[0],80);
    await key('globe').tap(); assert.equal(await input.getAttribute('inputmode'),null);
    assert(await input.evaluate(el => document.activeElement===el));
    await input.evaluate(el => el.blur());
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width:320,height:568});
    await input.tap();
    assert.equal(await sheet.locator('[data-chat-keyboard]').evaluate(el=>el.getAnimations().length),0);
    assert(await pad.evaluate(el=>el.scrollWidth<=innerWidth));
    await action('share-attachments').tap();
    await sheet.locator('dialog[open]').waitFor();
    await pad.waitFor({state:'detached'});
    assert.deepEqual(errors,[]);
    console.log('Passed chat keyboard geometry, editing, send, scroll anchoring, fallback, attachments and reduced motion.');
  } finally {await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
