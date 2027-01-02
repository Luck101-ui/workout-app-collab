/* End-to-end guide-only chat checks run against a disposable database. */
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
    const action = name => page.locator('[data-action="'+name+'"]').first().click();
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
    const countPlans = () => page.evaluate(()=>WorkoutStore.getState().weekly_plans.length);
    await page.goto(url);
    await ready();
    await page.waitForFunction(()=>navigator.serviceWorker.controller);
    await page.evaluate(()=>WorkoutSetupPreview.startAccount(null));
    const next=()=>action('onboarding-v2-next');
    await next();
    await page.locator('[data-setup-field=name]').fill('Sample');
    await next();
    await page.locator('[data-setup-field=experience][value=new]').check();
    await next();
    await page.locator('[data-setup-field=familiarity][value=some]').check();
    await next();
    await page.locator('[data-setup-field=selectedGoal][value=consistency]').check();
    await next();
    await page.getByRole('radio',{name:/Browse workout help/}).check();
    await next();
    await page.getByRole('button',{name:'Save setup & open guide'}).click();
    await page.locator('.ask-thread').waitFor();
    assert.match(await text(),/Browse help topics/);
    assert.doesNotMatch(await text(),/Build a habit|Choose a routine/);
    const axoTab = page.locator('.bottom-nav').getByRole('button',{name:'Axo',exact:true});
    const verifyIcon = async selected => {
      assert.equal(await axoTab.getAttribute('aria-current'),selected?'page':'false');
      const icon = axoTab.locator('.nav-icon > svg');
      assert.equal(await icon.locator('circle').count(),2);
      assert(await icon.evaluate((el,selected)=>{
        const style = getComputedStyle(el);
        const peer = document.querySelector('.bottom-nav [data-tab=exercises] .nav-icon > svg');
        const expected = document.createElement('span');
        expected.style.color=selected?'var(--blue)':'var(--muted)';
        el.parentElement.append(expected);
        const ok = style.stroke===getComputedStyle(expected).color &&
          style.strokeWidth===getComputedStyle(peer).strokeWidth && style.width===getComputedStyle(peer).width &&
          getComputedStyle(el.querySelector('circle')).fill===style.stroke;
        expected.remove();
        return ok;
      },selected));
    };
    assert.equal(await page.locator('.ask-screen h1.visually-hidden').innerText(),'Axo');
    await verifyIcon(true);
    assert.equal(await countPlans(),0);
    await newConversation();
    await page.locator('.ask-welcome').waitFor();
    if (process.env.QA_OUT) await page.waitForFunction(()=>getComputedStyle(document.querySelector('#toast')).opacity==='0');
    await shot('welcome');
    await tab('exercises');
    await page.locator('.bottom-nav:not(.is-paging) [data-tab=exercises][aria-current=page]').waitFor();
    await verifyIcon(false);
    await page.locator('[data-action=exercise-detail][data-id=ex-goblet-squat]').first().click();
    await page.getByRole('button',{name:'Search the app guide',exact:true}).click();
    await page.locator('.ask-thread').waitFor();
    assert.match(await text(),/Goblet Squat/);
    assert.match(await text(),/What would you like to do with this exercise/);
    await newConversation();
    const input=page.getByRole('textbox',{name:'Search the app guide',exact:true});
    const reply=page.locator('[data-axo-guide]');
    const ask=async question=>{
      await input.fill(question);
      await input.press('Enter');
      await page.locator('.ask-answer').getByText(question,{exact:true}).last().waitFor();
      // This suite is offline without a cached model. Open the leading text match.
      const results=reply.locator('[data-guide-results] button');
      if(await results.count()&&question!=='How do I change the weight?')await results.first().click();
      return reply.innerText();
    };
    const records=()=>page.evaluate(()=>{
      const {weekly_plans,templates,sessions}=WorkoutStore.getState();
      return {weekly_plans,templates,sessions};
    });
    const before=await records();
    const model=[];
    ctx.on('request',r=>{if(r.url().includes('/axo-search/'))model.push(r.url());});
    await ctx.setOffline(true);
    assert.match(await ask('I’m busy on Tuesday. What do I do?'),/Axo Pro/);
    const explore=reply.getByRole('button',{name:'Explore Axo Pro'});
    await reply.getByText('Axo Pro · Coming soon',{exact:true}).waitFor();
    await explore.click();
    await page.locator('[data-plan-card=axo]').getByText('Coming soon',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Close sheet'}).click();
    await reply.getByRole('button',{name:'Show me how'}).click();
    assert.match(await reply.innerText(),/original weekday.*Start workout/s);
    assert.match(await reply.innerText(),/Open weekly plan.*Save assignment/s);
    for(const question of ['Build me a workout plan','What should I do today?','Can you reschedule my Tuesday workout?','Choose a routine for me','I want to get stronger','How many reps should I do?','What should my RIR be?','Review my last workout','Explain goblet squat','Log my sets']){
      assert.match(await ask(question),/Axo Pro/,question);
      assert(await explore.isVisible(),question);
      assert.equal(await reply.locator('[data-kind=save],[data-kind=start],.ask-card').count(),0);
    }
    assert.match(await ask('Can the camera count my reps?'),/Browse help topics/);
    assert.equal(await explore.count(),0);
    assert.deepEqual(model,[]);
    assert.deepEqual(await records(),before);
    for(const [question,pattern] of [
      ['I’m busy on Tuesday. How do I move my workout to Friday?',/Save assignment/],
      ['How do I edit a finished workout?',/Edit Workout/],
      ['What is RIR?',/reps in reserve/i],
      ['How do I log a set?',/checkmark/],
      ['How do I open a new chat?',/speech bubble/],
      ['Can I rename an Axo chat?',/Rename.*Save/s],
      ['How do I pin a conversation?',/Pin.*top/s],
      ['Where can I search old conversations?',/Search conversations/],
      ['How do I delete several chats?',/Select chats.*confirm/s],
      ['How do I change the weight?',/Which weight/],
      ['How can I talk to Axo?',/microphone/],
      ['Can I fix what it heard?',/edit any words/],
      ['How do I make an exercise collection?',/Save Collection/],
      ['Can I change the order?',/Tap Edit.*arrows/s],
      ['How do I set up a weekly plan?',/Week of blank.*Open weekly plan/s],
      ['How do I start a poll in my group?',/Poll.*Post to group/s],
      ['How do I remove a picture from my workout post?',/Remove photo.*Keep the audiences/s]
    ])assert.match(await ask(question),pattern,question);
    assert.deepEqual(await records(),before);
    await ctx.setOffline(false);
    await page.evaluate(()=>{
      const id='legacy-plan';
      localStorage.setItem('workout.askAxo.v1',JSON.stringify({open:id,threads:[{id,topic:'routine',time:Date.now(),days:'3',goal:'strength',equipment:'yes',name:'Old plan',pinned:true,draft:'keep my draft'}]}));
    });
    await page.reload();await ready();await tab('axo');
    assert.equal(await input.inputValue(),'keep my draft');
    assert.match(await text(),/Get stronger.*3 days.*earlier conversation/s);
    await page.evaluate(async()=>{
      for(const kind of ['start','download','save','equipment','plan'])await WorkoutAskAxo.handle({kind,value:'yes'});
    });
    assert.deepEqual(await records(),before);
    await ask('How do I start a workout?');
    assert.match(await text(),/Get stronger.*Start Workout/s);
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('workout.askAxo.v1')).threads[0]);
    assert.equal(saved.id,'legacy-plan');assert.equal(saved.name,'Old plan');assert(saved.pinned);
    assert.equal(saved.topic,'guide');
    await page.locator('.ask-screen [data-action=settings]').click();
    await page.locator('[data-section=layout]').click();
    assert.equal(await page.locator('[data-setting=axoEnabled]').getAttribute('aria-label'),'Axo');
    await page.locator('[data-setting=startTab]').selectOption({label:'Axo'});
    await page.locator('[data-setting=axoEnabled]').uncheck();
    await page.getByText(/Axo is hidden/).waitFor();
    await action('settings-close');
    await page.reload();
    await ready();
    assert.equal(await page.locator('.bottom-nav [data-tab=axo]').count(),0);
    assert.equal(await page.locator('.bottom-nav [aria-current=page]').getAttribute('data-tab'),'start');
    await page.locator('.training-toolbar [data-action=settings]').click();
    await page.locator('[data-section=layout]').click();
    await page.locator('[data-setting=axoEnabled]').check();
    await action('settings-close');
    await page.reload();
    await ready();
    assert.equal(await page.locator('.bottom-nav [aria-current=page]').getAttribute('data-tab'),'axo');
    assert.deepEqual(await records(),before);
    assert.deepEqual(errors,[]);
    console.log('Axo browser checks passed');
  } finally {
    await browser?.close();
    server.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
