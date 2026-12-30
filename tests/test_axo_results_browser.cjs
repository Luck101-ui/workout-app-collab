const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{chromium}=require('playwright');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'axo-results-'));
  const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'qa.db')]);
  let browser;
  try{
    const [line]=await once(server.stdout,'data');
    server.stdout.resume();
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const page=await ctx.newPage();
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>requests.push(r.url()));
    const enter=async()=>{
      await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&navigator.serviceWorker.controller);
      await page.locator('.bottom-nav [data-tab=axo]').click();
    };
    const input=page.getByRole('textbox',{name:'Search the app guide',exact:true});
    const active=page.locator('[data-axo-guide]');
    const buttons=active.locator('[data-guide-results] button');
    const labels=()=>buttons.evaluateAll(els=>els.map(el=>el.getAttribute('aria-label')));
    const log=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('workout.askAxo.v1')).threads[0].guideLog);
    const ask=async q=>{
      await input.fill(q);await input.press('Enter');
      await page.locator('.ask-answer').getByText(q,{exact:true}).last().waitFor({timeout:60000});
    };
    await page.goto(url);await enter();
    await input.fill('I need help');await input.press('Enter');
    await page.locator('[data-axo-guide]').getByText('Browse help topics',{exact:true}).waitFor();
    assert.equal(await page.locator('[data-axo-guide] [data-guide-choices] button').count(),4);
    await page.evaluate(()=>{localStorage.removeItem('workout.askAxo.v1');});
    await page.reload();await enter();
    await ask('How do I change the weight for an exercise?');
    await buttons.first().waitFor();
    const names=await labels();
    assert(names.length>1&&names.length<=5);
    assert.equal(new Set(names).size,names.length);
    assert.equal(await active.locator('a[href*="#"]').count(),0);
    const first=await log();
    const savedCount=requests.filter(u=>u.includes('/axo-search/')).length;
    const back=active.getByRole('button',{name:'Back to results',exact:true});
    await input.fill('Keep this unsent draft');
    for(let i=0;i<names.length;i++){
      await buttons.nth(i).click();
      await back.waitFor();
      assert.equal(await active.locator('[data-guide-prompt]').innerText(),names[i]);
      assert(await active.getByRole('link',{name:'Read the manual entry'}).isVisible());
      await back.click();
      assert.deepEqual(await labels(),names);
      assert(await buttons.nth(i).evaluate(el=>el===document.activeElement));
      assert.equal(await input.inputValue(),'Keep this unsent draft');
      assert.deepEqual(await log(),first);
      assert.equal(await page.locator('.ask-answer').count(),1);
    }
    assert.equal(requests.filter(u=>u.includes('/axo-search/')).length,savedCount);
    await ctx.setOffline(true);
    await page.evaluate(()=>{
      const settings={...JSON.parse(localStorage.getItem('workout.settings')||'{}'),theme:'midnight',scheme:'light',textSize:110};
      localStorage.setItem('workout.settings',JSON.stringify(settings));
      WorkoutAppearance.apply(settings);
    });
    await buttons.first().press('Enter');
    await back.waitFor();
    const articleLink=active.getByRole('link',{name:'Read the manual entry'});
    assert.equal(new URL(await articleLink.getAttribute('href')).searchParams.get('theme'),'midnight');
    await articleLink.click();
    await page.locator('#entry h1').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('theme'),'midnight',page.url());
    assert.equal(await page.locator('#directory').isVisible(),false);
    assert.deepEqual(await page.evaluate(()=>[document.documentElement.dataset.appearanceTheme,
      document.documentElement.dataset.colorScheme,getComputedStyle(document.documentElement).fontSize]),['midnight','light','17.6px']);
    await page.goBack();await enter();
    await page.reload();await enter();
    await back.click();
    assert.deepEqual(await labels(),names);
    assert.equal(await input.inputValue(),'Keep this unsent draft');
    await page.setViewportSize({width:320,height:568});
    await ask('How long does an activity sharing code last?');
    await buttons.first().waitFor();
    assert(await buttons.evaluateAll(els=>els.every(el=>el.getBoundingClientRect().height>=44&&el.getBoundingClientRect().right<=innerWidth)));
    await buttons.filter({hasText:/connection code/i}).first().click();
    assert.match(await active.innerText(),/15 minutes/);
    await ask('Where is the app icon?');
    await buttons.filter({hasText:/App icon/i}).first().click();
    assert.equal(await page.locator('[data-guide-history] button').count(),0);
    assert(await back.evaluate(el=>el===document.activeElement));
    await back.click();
    await ask('Please reschedule my Tuesday workout');
    await active.getByRole('button',{name:'Explore Axo Pro'}).waitFor();
    assert.equal(await buttons.count(),0);
    await ask('How do I delete my account?');
    assert.equal(await buttons.count(),0);
    assert.deepEqual(errors,[]);
    assert(requests.every(u=>u.startsWith(url+'/')||!u.startsWith('http')));
    console.log('Saved questions, focus, controls, local search, offline reload, draft and Pro boundary passed',names);
  }finally{
    await browser?.close();server.kill();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
