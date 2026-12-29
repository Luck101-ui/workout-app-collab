/* End-to-end guided workout checks run against a disposable database. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {chromium} = require('playwright');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ask-axo-'));
  const server = spawn('python3', ['-B','server.py','--port','0','--db',path.join(dir,'test.sqlite3')], {
    cwd: path.resolve(__dirname, '..'), stdio: ['ignore','pipe','ignore']
  });
  let browser;
  try {
    const url = await new Promise((resolve,reject) => {
      server.stdout.once('data', data => resolve(data.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0]));
      server.once('exit', code => reject(Error('server '+code)));
    });
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const ctx = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
    const page = await ctx.newPage();
    page.setDefaultTimeout(5500);
    const errors = [];
    page.on('pageerror', error=>errors.push(error.message));
    page.on('console', msg=>{if(msg.type()==='error' && !msg.text().includes('Failed to load resource')) console.error(msg.text());});
    const ready = () => page.waitForFunction(()=>window.WorkoutStore?.getState().initialized && !document.getElementById('app-launch'));
    const tab = name => page.locator('.bottom-nav [data-tab="'+name+'"]').click();
    const pick = (kind,value) => page.locator('[data-action="ask-axo"][data-kind="'+kind+'"]'+
      (value===undefined?'':'[data-value="'+value+'"]')).first().click();
    const newConversation = async () => {
      assert.equal(await page.locator('.ask-screen [data-kind=new]').count(),0);
      await pick('history');
      await page.locator('.ask-drawer [data-kind=new]').click();
      await page.locator('.ask-drawer').waitFor({state:'detached'});
    };
    const shot = async name => {
      if (process.env.QA_OUT) await page.screenshot({path:path.join(process.env.QA_OUT, name+'.png')});
    };
    const text = () => page.locator('.ask-thread').innerText();
    await page.goto(url);
    await ready();
    await page.waitForFunction(()=>navigator.serviceWorker.controller);
    const order=()=>page.locator('.bottom-nav [data-tab]').evaluateAll(list=>list.map(b=>b.dataset.tab));
    assert.deepEqual(await order(),['history','exercises','start','axo','groups']);
    await page.evaluate(()=>{
      localStorage.setItem('workout.askAxo.v1', JSON.stringify({threads:Array.from({length:12},(_,i)=>({
        id:'legacy'+i,topic:'sets',time:Date.now()-i*1000,
        ...[{topic:'today'},{topic:'routine',goal:'health'}, {topic:'sets'},
          {topic:'exercise',exerciseId:'ex-leg-press'}, {topic:'routine',goal:'consistency'},
          {topic:'exercise',exerciseId:'ex-bench-press-barbell'}][i]
      }))}));
    });
    await page.reload();
    await ready();
    await tab('axo');
    const area=page.getByRole('textbox',{name:'Ask Axo',exact:true});
    const say=async value=>{await area.fill(value);await area.press('Enter');};
    const panel=page.locator('.ask-drawer[open]');
    const closed=()=>panel.waitFor({state:'detached'});
    const manage=kind=>panel.locator('[data-kind='+kind+']').first().click();
    const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('workout.askAxo.v1')));
    await area.fill('new draft');
    await newConversation();
    await pick('history');
    for(const [width,height,inset] of [[320,568,0],[390,844,47],[844,390,0],[960,900,0]]){
      await page.setViewportSize({width,height});
      const centers=await page.evaluate(inset=>{
        document.documentElement.style.setProperty('--safe-top',inset+'px');
        const center=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return r.y+r.height/2;};
        return ['.ask-screen [data-action=settings]','.ask-drawer [data-kind=back]','.ask-drawer header h2','.ask-drawer [data-kind=new]'].map(center);
      },inset);
      assert(Math.max(...centers)-Math.min(...centers)<=1,'Toolbar centers at '+width+'px: '+centers);
    }
    await page.evaluate(()=>document.documentElement.style.removeProperty('--safe-top'));
    await page.setViewportSize({width:390,height:844});
    await manage('open');
    await closed();
    assert.equal(await area.inputValue(),'new draft');
    await area.fill('What is');
    const height=(await area.boundingBox()).height;
    await area.press('Shift+Enter');
    assert((await area.boundingBox()).height>height);
    await area.fill('gobl');
    await pick('complete','Goblet Squat (Dumbbell)');
    assert.match(await text(),/Goblet Squat/);
    await say('What does RIR mean?');
    assert.match(await text(),/reps in reserve/);
    await area.fill('keep my draft');
    await tab('start');
    await tab('axo');
    assert.equal(await area.inputValue(),'keep my draft');
    await newConversation();
    await say('I want to get stronger');
    assert.match(await text(),/How many days/);
    await say('three days a week');
    assert.match(await text(),/access to this equipment/);
    await say('yes');
    await page.locator('.ask-card').waitFor();
    await say('why this plan?');
    assert.match(await text(),/Foundation A/);
    assert.equal(await page.evaluate(()=>WorkoutStore.getState().weekly_plans.length),0);
    await newConversation();
    await say('Where is <img src=x>?');
    await page.getByText('I couldn’t match that question.',{exact:true}).last().waitFor({timeout:60000});
    assert.equal(await page.locator('.ask-turn img').count(),0);
    await newConversation();
    const answers=page.locator('.ask-thread [data-kind=explain]');
    await page.evaluate(()=>WorkoutStore.setPreferredLabel('ex-romanian-deadlift-dumbbell','DB RDL'));
    await say('Explain RDL');
    assert.equal(await answers.count(),8);
    await pick('explain','ex-romanian-deadlift-dumbbell');
    assert.match(await text(),/DB RDL/);
    assert.equal(await page.locator('.ask-thread [data-action="exercise-detail"]').last().getAttribute('data-id'),'ex-romanian-deadlift-dumbbell');
    await say('how do I do goblet squat?');
    assert.deepEqual((await answers.evaluateAll(list=>list.map(b=>b.dataset.value))).sort(),
      ['ex-goblet-squat','ex-goblet-squat-kettlebell']);
    await shot('typed');
    await pick('history');
    assert(await panel.locator('header h2').evaluate(el=>el===document.activeElement));
    assert.equal(await panel.locator('[data-kind=back]').evaluate(el=>getComputedStyle(el).outlineStyle),'none');
    await page.keyboard.press('Shift+Tab');
    assert(await panel.locator('[data-kind=back]').evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')));
    await page.keyboard.press('Tab');
    assert.equal(await panel.locator('.ask-line').count(),16);
    await manage('manage');
    await manage('pin');
    await manage('manage');
    await manage('rename');
    await panel.getByLabel('Conversation name').fill('Leg day');
    await manage('apply');
    await page.setViewportSize({width:320,height:700});
    assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.setViewportSize({width:390,height:844});
    const search=panel.locator('input[type=search]');
    await search.fill('leg day');
    assert.equal(await panel.locator('.ask-line').count(),1);
    await manage('open');
    await closed();
    assert.match(await text(),/Goblet Squat/);
    await page.reload();
    await ready();
    if(!await area.count())await tab('axo');
    await pick('history');
    assert.equal(await panel.locator('h3').first().innerText(),'Pinned');
    assert.equal(await panel.locator('[data-kind=open]').first().innerText(),'Leg day');
    await manage('manage');
    await manage('delete');
    await manage('cancel');
    assert.equal((await stored()).threads.length,16);
    await manage('manage');
    await manage('delete');
    await manage('remove');
    assert.equal((await stored()).threads.length,15);
    await manage('manage');
    await manage('rename');
    await panel.getByLabel('Conversation name').fill('Training questions');
    await manage('apply');
    await manage('manage');
    await manage('pin');
    await shot('drawer');
    await search.fill('RIR');
    await manage('open');
    await closed();
    assert.equal(await area.inputValue(),'keep my draft');
    await area.fill('');
    await page.emulateMedia({reducedMotion:'no-preference'});
    const cdp=await ctx.newCDPSession(page);
    async function swipe(x,end){
      for(const [type,v] of [['touchStart',x],['touchMove',(x+end)/2],['touchMove',end],['touchEnd',null]])
        await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:v===null?[]:[{x:v,y:370}]});
    }
    await swipe(9,215);
    await panel.waitFor();
    await panel.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
    await swipe(280,50);
    await closed();
    await swipe(90,365);
    await page.locator('.bottom-nav:not(.is-paging) [data-tab=start][aria-current=page]').waitFor();
    assert.deepEqual(errors,[]);
    console.log('Axo chat, navigation and drawer checks passed');
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
