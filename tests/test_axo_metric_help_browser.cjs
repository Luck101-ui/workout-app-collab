/* Exercise the installed shell, conversation router, contextual overlay and independent update. */
const assert=require('node:assert/strict');
const {execFileSync,spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {chromium}=require('playwright');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'metric-help-'));
  execFileSync('python3',['-B','build_axo_help.py','--publish',dir]);
  const folder=path.join(dir,'axo-help/v2');
  const published=JSON.parse(fs.readFileSync(path.join(folder,'latest.json')));
  const initial=JSON.parse(fs.readFileSync(path.join(folder,'edition-'+published.edition+'.json')));
  const updated=initial.edition+1;
  const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'qa.sqlite3')]);
  let browser;
  try{
    const line=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Disposable server failed');})]);
    const url=String(line[0]).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
    const p=await ctx.newPage();
    p.setDefaultTimeout(7000);
    await p.addInitScript(()=>{
      if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreAnalytics:true,workspaceStart:'core-analytics',analyticsWidgets:{basic:['muscle-distribution','core-overview']}}));
    });
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    let bank=structuredClone(initial), badDigest=false, offeredContract=2;
    await ctx.route('**/axo-help/v2/**',async route=>{
      const bytes=JSON.stringify(bank);
      const meta={contract:offeredContract,edition:bank.edition,sha256:badDigest?'0'.repeat(64):crypto.createHash('sha256').update(bytes).digest('hex')};
      await route.fulfill({contentType:'application/json',body:route.request().url().endsWith('latest.json')?JSON.stringify(meta):bytes});
    });
    const ready=()=>p.waitForFunction(()=>window.WorkoutStore?.getState().initialized && !document.getElementById('app-launch') && navigator.serviceWorker.controller);
    const tab=name=>p.locator('[data-tab="'+name+'"]').first().click();
    const button=name=>p.locator('[data-axo-guide]:visible').getByRole('button',{name,exact:true}).click();
    const answer=()=>p.locator('[data-axo-guide]:visible').innerText();
    const ask=async text=>{const input=p.getByRole('textbox',{name:'Ask Axo',exact:true});await input.fill(text);await input.press('Enter');};
    await p.goto(url);await ready();await tab('axo');
    const broken=await p.evaluate(()=>{
      const {view,fromEntry,resolve}=WorkoutAxoGuide;
      return WorkoutAxoBank.topics.filter(t=>{
        const node=fromEntry(t.entry);
        const found=resolve(t.title,null,true);
        return node?.id!==t.id || found?.id!==t.id ||
          ['meaning','how','where','missing'].some(facet=>!view({...node,facet}).lines[0]);
      }).map(t=>t.id);
    });
    assert.deepEqual(broken,[]);
    // Observe the real entrance. The first choice becomes usable while later
    // choices are still hidden, and the prompt uses ordinary conversation type.
    await p.emulateMedia({reducedMotion:'no-preference'});
    await p.getByRole('button',{name:'Help me use the app',exact:true}).click();
    await p.waitForFunction(()=>{
      const actions=document.querySelector('[data-guide-actions]');
      if(!actions || actions.hidden)return false;
      const rows=actions.querySelectorAll('button');
      const first=getComputedStyle(rows[0]),last=getComputedStyle(rows[rows.length-1]);
      return first.visibility==='visible' && +first.opacity>0 && +first.opacity<1 && last.visibility==='hidden';
    });
    const promptType=await p.evaluate(()=>{
      const type=el=>[getComputedStyle(el).fontSize,getComputedStyle(el).fontWeight];
      return [type(document.querySelector('[data-guide-prompt]')),type(document.querySelector('.ask-answer span'))];
    });
    assert.deepEqual(promptType[0],promptType[1]);
    await p.waitForFunction(()=>!document.querySelector('[data-guide-actions]').getAnimations({subtree:true}).length);
    assert.equal(await p.locator('[data-guide-actions]').getByRole('button').count(),4);
    assert.equal(await p.getByText('Common questions',{exact:true}).count(),0);
    for(const colorScheme of ['light','dark']){
      await p.emulateMedia({colorScheme});
      assert(await p.locator('[data-guide-actions] button').first().evaluate(el=>{
        const style=getComputedStyle(el);
        return style.color===getComputedStyle(el.closest('section')).color &&
          style.backgroundColor.includes('0.09');
      }));
    }
    await button('Show me around');
    await p.waitForFunction(()=>{
      const actions=document.querySelector('[data-guide-actions]');
      const first=actions.querySelector('button'),last=actions.querySelector('nav button:last-child');
      return !actions.hidden && last && +getComputedStyle(first).opacity>.15 && getComputedStyle(last).visibility==='hidden';
    });
    const tour=p.locator('[data-axo-guide]').getByRole('button',{name:'Read the muscle chart',exact:true});
    await tour.focus();
    await p.keyboard.press('Enter');
    await p.emulateMedia({reducedMotion:'reduce'});
    const nextStep=p.getByRole('button',{name:'Next · Direct and indirect set equivalents',exact:true});
    await nextStep.waitFor();
    assert(await p.locator('[data-guide-actions]').evaluate(el=>!el.hidden && !el.getAnimations({subtree:true}).length));
    await button('Next · Direct and indirect set equivalents');
    assert.match(await answer(),/0.5/);
    await button('All help topics');await button('How do I do something?');await button('Logging a set');await button('Reps in reserve (RIR)');
    assert.match(await answer(),/cell beside Reps/);
    await ask('Why can’t I see it?');assert.match(await answer(),/Enable RIR/);
    await button('Back');assert.match(await answer(),/cell beside Reps/);
    await button('All help topics');await button('I can’t find something');await button('Strength and records');await button('Estimated one-rep max');
    assert.match(await answer(),/1–10/);
    await button('All help topics');await button('What does something mean?');await button('Personal records');await button('Best at N+ reps and predicted weight');
    assert.match(await answer(),/Predicted loads reverse/);
    await ask('What is volume?');assert.match(await answer(),/Which one/);await button('Single-set volume record');assert.match(await answer(),/one eligible working set/);
    await ask('What does the orange line mean?');await ask('Which sets count?');assert.match(await answer(),/10 − RIR/);
    await ask('How do I add an exercise?');
    assert.match(await answer(),/Which one/);
    await button('Create a custom exercise');
    assert.match(await answer(),/tap Create exercise/);
    await ask('Where do I find it?');assert.match(await answer(),/Exercise Library → Search/);
    assert.match(await p.getByRole('link',{name:'Read the manual entry'}).getAttribute('href'),/#action.new-exercise$/);
    await ask('How do I add a widget?');assert.match(await answer(),/sliders to edit/);
    await button('All help topics');await button('I can’t find something');
    await button('Dashboard widgets and app settings');await button('Add a dashboard widget');
    const card=p.locator('.ask-thread [data-axo-guide]');
    assert.equal(await card.locator('ol li').count(),3);
    assert.equal(await card.locator('[data-guide-choices] button').count(),1);
    await button('Open Training dashboard');await p.locator('.workout-dashboard').waitFor();
    await tab('axo');await button('My widget isn’t listed');assert.match(await answer(),/Show in widget library/);
    await ask('The add widget button disappeared');assert.match(await answer(),/plus appears while you are editing/);
    await ask('I can’t find my widget');await button('The plus button');assert.match(await answer(),/plus appears while you are editing/);
    await ask('Arrange the tabs');assert.match(await answer(),/six-dot handle/);
    await button('Open Navigation & layout');await p.locator('[data-groups-enabled]').waitFor();
    await p.locator('[data-action=settings-close]').click();
    await ask('How do I delete this account?');await p.locator('[data-axo-guide]').getByText('These guide topics may help',{exact:true}).waitFor({timeout:30000});assert.match(await answer(),/Search the app manual/);
    await ask('unknown aardvark');assert.match(await answer(),/Search the app manual/);
    await ask('What should I do today?');assert.equal(await p.locator('[data-axo-guide]:visible').count(),0);

    // Test the actual context help entry point on a live analytics screen.
    await tab('start');await p.evaluate(()=>WorkoutPlanningUI.setView('core-analytics'));
    await p.getByRole('button',{name:'Settings',exact:true}).click();
    await p.locator('[data-action=settings-screen-help]').click();
    const target=p.locator('.basic-volume-key[data-help-target],.core-metrics>article[data-help-target],.basic-radar[data-help-target]').first();
    await target.click();
    const dialog=p.locator('#element-help-dialog[open]');
    await dialog.getByRole('button',{name:'Ask Axo about this'}).click();
    assert(await dialog.locator('[data-axo-guide]').isVisible());
    await dialog.locator('[data-guide-query]').fill('unknown aardvark');await dialog.locator('[data-guide-query]').press('Enter');
    await dialog.getByText('These guide topics may help',{exact:true}).waitFor();
    await dialog.locator('[data-axo-guide] [data-guide-choices] button').first().click();
    await dialog.getByRole('link',{name:'Read the manual entry'}).waitFor();
    await dialog.locator('[data-guide-query]').fill('What is RIR?');await dialog.locator('[data-guide-query]').press('Enter');
    assert.match(await answer(),/reps in reserve/i);
    await p.emulateMedia({reducedMotion:'no-preference'});
    const contextualReply=await dialog.locator('[data-axo-guide]').elementHandle();
    await dialog.getByRole('button',{name:'Where do I find it?',exact:true}).click();
    await p.waitForFunction(()=>document.querySelector('#element-help-dialog [data-axo-guide] p:not([data-guide-prompt])')?.textContent.length>2);
    const contextBody=dialog.locator('[data-axo-guide] p:not([data-guide-prompt])').first();
    const firstWords=await contextBody.textContent();
    await p.waitForFunction(()=>!document.querySelector('#element-help-dialog [aria-busy=true]'));
    const fullReply=await contextBody.textContent();
    assert(fullReply.startsWith(firstWords)&&fullReply.length>firstWords.length);
    assert(await contextualReply.evaluate(el=>el.isConnected&&el.hasAttribute('data-guide-history')));
    assert.match(fullReply,/beside Reps/);
    const contextActions=dialog.locator('[data-guide-actions]');
    await p.waitForFunction(()=>document.querySelector('#element-help-dialog [data-guide-actions]').getAnimations({subtree:true}).length>0);
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.waitForFunction(()=>!document.querySelector('#element-help-dialog [data-guide-actions]').getAnimations({subtree:true}).length);
    assert(await contextActions.getByRole('button',{name:'All help topics'}).isVisible());
    await p.keyboard.press('Escape');await p.locator('[data-help-done]').click();

    const longAnswer='A revised synthetic RIR explanation. '+('A logged rating describes that set. '.repeat(54)).trim();
    bank.edition=updated;bank.topics.find(t=>t.id==='rir').answer=longAnswer;
    await tab('axo');await ask('What does RIR mean?');await p.waitForFunction(expected=>WorkoutAxoGuide.edition()===expected,updated);
    await ask('What does RIR mean?');assert.match(await answer(),/revised synthetic/);
    for(const problem of ['digest','contract','broken link','older']){
      const good=structuredClone(bank);
      bank.edition=problem==='older'?initial.edition:updated+1;badDigest=problem==='digest';offeredContract=problem==='contract'?3:2;
      if(problem==='broken link')bank.featured.push('broken-link');
      await p.evaluate(()=>WorkoutAxoGuide.refresh());
      assert.equal(await p.evaluate(()=>WorkoutAxoGuide.edition()),updated,problem);
      bank=good;badDigest=false;offeredContract=2;
    }
    await ctx.unroute('**/axo-help/v2/**');
    await ctx.setOffline(true);await p.reload();await ready();await tab('axo');
    await ask('How do I update my app?');assert.match(await answer(),/tap Update App/);
    await ask('What does RIR mean?');assert.match(await answer(),/revised synthetic/);
    await ask('Where do I enter it?');assert.match(await answer(),/cell beside Reps/);
    // Watch actual frames with normal motion. New messages must append below
    // the selected bubble and keep the reading position when the user scrolls up.
    await p.setViewportSize({width:320,height:580});
    await button('All help topics');
    await p.emulateMedia({reducedMotion:'no-preference'});
    await button('What does something mean?');
    await button('Logging a set');
    const topicList=await p.locator('.ask-thread [data-axo-guide]').elementHandle();
    await button('Reps in reserve (RIR)');
    const live=p.locator('.ask-thread [data-axo-guide]');
    const body=live.locator('p:not([data-guide-prompt])').first();
    await p.waitForFunction(()=>document.querySelector('.ask-thread [data-axo-guide] p:not([data-guide-prompt])')?.textContent.length>40);
    const partial=await body.textContent(), y=await p.evaluate(()=>scrollY);
    assert(longAnswer.startsWith(partial) && partial.length<longAnswer.length);
    assert(await topicList.evaluate(el=>el.isConnected && el.hasAttribute('data-guide-history')));
    assert.match(await live.evaluate(el=>el.previousElementSibling.textContent),/Reps in reserve/);
    await p.waitForFunction(start=>scrollY>start+20,y,{timeout:4000});
    await p.evaluate(()=>window.scrollTo(0,0));
    await p.waitForFunction(()=>!document.querySelector('.ask-thread [aria-busy=true]'));
    assert.equal(await body.textContent(),longAnswer);
    assert(await p.evaluate(()=>scrollY<4),'reader can scroll back while Axo finishes');
    await button('Where do I find it?');
    await p.waitForFunction(()=>!!document.querySelector('.ask-thread [aria-busy=true]'));
    await p.reload();await ready();await tab('axo');
    assert.match(await answer(),/RIR beside Reps/);
    assert.equal(await p.locator('.ask-thread [aria-busy=true]').count(),0);
    assert(await p.locator('.ask-thread [data-guide-history]').count()>2);
    assert(await p.locator('.ask-thread [data-guide-actions]').evaluate(el=>!el.hidden && !el.getAnimations({subtree:true}).length));
    assert.deepEqual(errors,[]);
    console.log('PASS four branches, ambiguity, context, topic switching, follow-ups, newer edition, failed updates and offline reload');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
