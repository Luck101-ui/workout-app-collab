// Exercise the device preference against a disposable account and active workout.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
  const dir = fs.mkdtempSync('/tmp/resume-layout-');
  const port = process.env.QA_PORT || '18987';
  const server = spawn('python3', ['-B', 'server.py', '--port', port, '--db', dir + '/qa.db']);
  let browser;
  try {
    await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Disposable server stopped'); })]);
    browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
    const context = await browser.newContext({viewport: {width: 390, height: 844}, reducedMotion: 'reduce'});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const ready = () => page.waitForFunction(() => window.WorkoutStore?.getState().initialized && !document.getElementById('app-launch'));
    const resume = page.locator('#app > .active-bar');
    const openLayout = async () => {
      await page.locator('#app [data-action=settings]').first().click();
      await page.getByRole('searchbox', {name: 'Search settings'}).fill('resume workout');
      await page.locator('[data-section=layout]').click();
      return page.getByLabel('Resume workout control', {exact: true});
    };
    const close = () => page.locator('.settings-page [data-action=settings-close]').last().click();
    await page.goto('http://127.0.0.1:' + port);
    await ready();
    const choice = await openLayout();
    assert.equal(await choice.inputValue(), 'pill');
    await choice.selectOption('bar');
    await close();
    assert.equal(await resume.count(), 0);
    await page.evaluate(async () => {
      await WorkoutStore.save('session', {id:'layout-qa', name:'Layout test', status:'active',
        started_at:new Date(Date.now() - 5070000).toISOString(), ended_at:null, template_id:null, version:0, exercises:[], notes:''});
      await WorkoutStore.sync();
    });
    const checkBar = async () => {
      const bar = await resume.boundingBox(), tabs = await page.locator('#app > .bottom-nav').boundingBox();
      assert.equal(bar.x, tabs.x);
      assert.equal(bar.width, tabs.width);
      assert.equal(bar.y + bar.height, tabs.y);
      assert(bar.height >= 44 && bar.height < 48);
      assert.equal(await resume.locator('strong').innerText(), 'Resume workout');
      assert.equal(await resume.locator(':scope > svg').count(), 1);
      assert.equal(await resume.locator(':scope > svg:last-child').count(), 1);
      const [title, elapsed, arrow] = await resume.locator(':scope > *').evaluateAll(nodes =>
        nodes.map(node => { const {left, right} = node.getBoundingClientRect(); return {left, right}; }));
      const inset = await resume.evaluate(node => parseFloat(getComputedStyle(node).paddingLeft));
      assert.equal(title.left, bar.x + inset);
      assert(title.right <= elapsed.left && elapsed.right <= arrow.left && arrow.right < bar.x + bar.width);
    };
    const checkAxoGap=async()=>{
      await page.locator('[data-tab=axo]').click();
      for(const width of [320,390,960]){
        await page.setViewportSize({width,height:844});
        const box=await page.locator('.ask-composer').boundingBox();
        const gap=(await resume.boundingBox()).y-box.y-box.height;
        assert(Math.abs(gap-12)<=1, 'Axo composer gap at '+width+'px: '+gap);
      }
    };
    await checkAxoGap();
    await page.locator('[data-tab=groups]').click();
    for (const width of [320, 390, 960]) {
      await page.setViewportSize({width, height:844});
      await page.evaluate(() => document.documentElement.style.setProperty('--safe-bottom', '34px'));
      await checkBar();
    }
    await page.locator('.social-section[data-view=friends]').click();
    await checkBar();
    await page.setViewportSize({width:390, height:844});
    for (const scheme of ['light','dark']) {
      await page.evaluate(scheme => WorkoutAppearance.apply({...WorkoutPreferences.get(), theme:'graphite', scheme, textSize:120}), scheme);
      await checkBar();
      const background = await resume.evaluate(node => getComputedStyle(node).backgroundColor);
      assert.equal(background, scheme === 'dark' ? 'rgb(25, 25, 25)' : 'rgb(255, 255, 255)');
    }
    if (process.env.QA_RESUME_PREVIEW) {
      await page.evaluate(() => WorkoutAppearance.apply({...WorkoutPreferences.get(), scheme:'dark', textSize:100}));
      await page.screenshot({path:process.env.QA_RESUME_PREVIEW, clip:{x:0,y:642,width:390,height:202}});
    }
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const directory = await page.locator('.friends-directory').boundingBox();
    assert(directory.y + directory.height <= (await resume.boundingBox()).y);
    await page.waitForFunction(() => navigator.serviceWorker.controller && !WorkoutStore.getState().pending);
    await context.setOffline(true);
    await page.reload();
    await ready();
    await checkBar();
    await resume.focus();
    await page.keyboard.press('Enter');
    await page.locator('.active-workout').waitFor();
    assert.equal(await page.evaluate(() => WorkoutStore.getState().sessions.find(s => s.status === 'active').id), 'layout-qa');
    await page.locator('[data-action=minimize-editor]').click();
    await checkBar();
    await openLayout();
    assert.equal(await choice.inputValue(), 'bar');
    await choice.selectOption('pill');
    await close();
    const pill = await resume.boundingBox(), tabs = await page.locator('.bottom-nav').boundingBox();
    assert(pill.width < tabs.width / 2 && pill.y + pill.height < tabs.y);
    assert.equal(await resume.locator('strong').innerText(), 'Resume');
    assert.equal(await resume.locator('svg').count(), 0);
    await checkAxoGap();
    await openLayout();
    await choice.selectOption('bar');
    await close();
    await checkBar();
    assert.deepEqual(errors, []);
    console.log('Resume layouts passed: settings search, default, both choices, active-only visibility, three widths, safe area, offline reload and keyboard resume.');
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
