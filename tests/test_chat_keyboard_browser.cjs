/* Exercise system keyboard viewport changes in a real conversation with disposable preview messages. */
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
    // Headless Chrome has no OS keyboard. Model both resize-only and panned iOS viewports.
    const viewport = async (height,offsetTop=0) => {
      await page.evaluate(({height,offsetTop})=>{
        for(const [key,value] of Object.entries({height,offsetTop}))
          Object.defineProperty(visualViewport,key,{configurable:true,value});
        visualViewport.dispatchEvent(new Event('resize'));
        visualViewport.dispatchEvent(new Event('scroll'));
      },{height,offsetTop});
      await page.waitForTimeout(260);
    };
    const nav=page.locator('.bottom-nav');
    const capture=async name=>{
      if(process.env.QA_OUT)await page.screenshot({path:process.env.QA_OUT+'/'+name+'.png',clip:{x:0,y:0,width:390,height:470}});
    };
    const top=el=>el.evaluate(node=>node.getBoundingClientRect().top);
    const bottom=el=>el.evaluate(node=>node.getBoundingClientRect().bottom);
    const near=(actual,expected)=>assert(Math.abs(actual-expected)<2,JSON.stringify({actual,expected}));
    await page.waitForFunction(()=>!document.querySelector('#app-launch'));
    await page.locator('.bottom-nav [data-tab=axo]').tap();
    const field=page.locator('.ask-composer textarea');
    const header=page.locator('.ask-screen .page-top');
    const origin=await top(header),navY=await top(nav);
    await field.tap();
    assert(await nav.isVisible(),'hardware keyboard leaves tabs visible');
    await page.setViewportSize({width:390,height:470});
    await viewport(470);
    assert(await nav.isHidden());
    near(await bottom(page.locator('.ask-footer')),470);
    await page.setViewportSize({width:390,height:844});
    await viewport(844);
    assert(await nav.isVisible());
    await field.fill('What is RIR?');
    for(const pan of [0,120,350]){
      await viewport(470,pan);
      assert(await nav.isHidden());
      near(await top(nav),navY);
      near(await top(header)-pan,origin);
      near(await bottom(page.locator('.ask-footer'))-pan,470);
    }
    await viewport(470);
    await field.press('Enter');
    await page.locator('.ask-turn').waitFor();
    await page.waitForFunction(()=>!document.querySelector('.ask-thread [aria-busy=true]'));
    assert.match(await page.locator('.ask-thread').innerText(),/reserve/);
    await page.waitForTimeout(250);
    await capture('axo-keyboard');
    for(let i=0;i<6;i++){
      await field.fill('What are sets and reps?');
      await field.press('Enter');
    }
    await viewport(470,180);
    near(await top(header)-180,origin);
    near(await bottom(page.locator('.ask-footer'))-180,470);
    await viewport(470);
    await field.fill('Keep this draft');
    const cdp=await page.context().newCDPSession(page);
    for(const [type,y] of [['touchStart',160],['touchMove',235],['touchEnd',0]])
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:180,y}]:[]});
    await page.waitForFunction(()=>!document.activeElement.matches('textarea'));
    await viewport(844);
    assert(await nav.isVisible());
    assert.equal(await field.inputValue(),'Keep this draft');
    await page.locator('[data-tab=groups]').tap();
    await page.locator('[data-action=groups-section][data-view=friends]').tap();
    await action('groups-find-friends').tap();
    await action('groups-demo-friends').tap();
    await page.locator('.friends-contacts .friend-open').first().tap();
    await page.getByRole('button',{name:'Message',exact:true}).tap();
    const input = page.locator('#modal-root #friend-message-draft');
    const sheet = page.locator('#modal-root .message-sheet');
    const pad = sheet.locator('.search-keyboard');
    const scroller=sheet.locator('.sheet-content');
    const heading=sheet.locator('.sheet-header');
    await input.waitFor();
    await sheet.evaluate(el=>Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished)));
    const original=await top(heading);
    await input.tap();
    assert.notEqual(await input.getAttribute('inputmode'),'none');
    assert.equal(await pad.count(),0);
    await page.setViewportSize({width:390,height:470});
    await viewport(470);
    near(await top(heading),original);
    near(await bottom(input),462);
    await page.setViewportSize({width:390,height:844});
    await viewport(470);
    near(await top(heading),original);
    near(await bottom(input),462);
    await viewport(470,140);
    near(await top(heading)-140,original);
    near(await bottom(input)-140,462);
    await viewport(470);
    await page.keyboard.type('Hi2!');
    await input.evaluate(el=>el.setSelectionRange(2,3));
    await page.keyboard.press('Backspace');
    await action('share-preview-message').tap();
    assert.equal(await sheet.locator('.message-entry p').last().innerText(),'Hi!');
    assert.equal(await input.inputValue(),'');
    for(let i=0;i<18;i++){
      await input.fill('Preview message '+i);
      await action('share-preview-message').tap();
    }
    await capture('social-keyboard');
    await input.press('Enter');
    await viewport(844);
    await input.tap();
    await viewport(470);
    assert(await scroller.evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop<3));
    await scroller.evaluate(el=>el.scrollTop=80);
    await viewport(420);
    near(await scroller.evaluate(el=>el.scrollTop),80);
    await scroller.locator('.message-entry p:visible').first().click();
    await viewport(844);
    assert(await input.evaluate(el=>el!==document.activeElement));
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width:320,height:568});
    await viewport(568);
    await input.tap();
    await viewport(302);
    near(await bottom(input),294);
    assert.equal(await sheet.evaluate(el=>el.getAnimations().length),0);
    await action('share-attachments').tap();
    await viewport(568);
    await sheet.locator('dialog[open]').waitFor();
    assert.equal(await pad.count(),0);
    assert.deepEqual(errors,[]);
    console.log('Passed Axo and Messages system input, viewport pan, sticky headers, tabs, send, dismissal, scroll anchoring, attachments and reduced motion.');
  } finally {await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
