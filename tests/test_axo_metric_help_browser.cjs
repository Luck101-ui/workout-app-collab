/* Exercise the installed shell, conversation router, independent update and offline guide. */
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
    const ask=async (text,selection)=>{
      const input=p.getByRole('textbox',{name:'Search the app guide',exact:true});
      const count=await p.locator('.ask-answer').count();
      await input.fill(text);await input.press('Enter');
      await p.waitForFunction(n=>document.querySelectorAll('.ask-answer').length>n,count);
      if(selection)await button(selection);
    };
    await p.goto(url);await ready();await tab('axo');
    const broken=await p.evaluate(()=>{
      const {view,resolve}=WorkoutAxoGuide;
      return WorkoutAxoBank.topics.filter(t=>{
        for(const [facet,examples] of Object.entries(t.examples)){
          for(const text of examples){
            const match=resolve(text,null,true);
            if(match.id!==t.id||match.facet!==facet)return true;
          }
        }
        const found=resolve(t.title,null,true);
        return found?.id!==t.id ||
          ['meaning','how','where','missing'].some(facet=>!view({...found,facet}).lines[0]);
      }).map(t=>t.id);
    });
    assert.deepEqual(broken,[]);
    // Even with full motion enabled, fixed guide content and choices are immediately available.
    await p.emulateMedia({reducedMotion:'no-preference'});
    await p.getByRole('button',{name:'Browse help topics',exact:true}).click();
    const visibleChoices=()=>p.locator('[data-axo-guide] [data-guide-actions]').evaluate(el=>
      !el.hidden && [...el.querySelectorAll('button')].every(row=>getComputedStyle(row).visibility==='visible' && !row.hidden));
    assert(await visibleChoices());
    const animation=await p.locator('[data-axo-guide]').evaluate(el=>el.getAnimations({subtree:true}).filter(a=>a.id==='axo-guide-reveal').map(a=>a.effect.getTiming().delay));
    assert(animation.length>1 && new Set(animation).size>1,'whole guide blocks enter in sequence');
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
    assert(await visibleChoices());
    const tour=p.locator('[data-axo-guide]').getByRole('button',{name:'Read the muscle chart',exact:true});
    await tour.focus();
    await p.keyboard.press('Enter');
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.waitForFunction(()=>document.documentElement.dataset.reducedMotion==='true');
    const nextStep=p.getByRole('button',{name:'Next · Direct and indirect set equivalents',exact:true});
    await nextStep.waitFor();
    assert(await p.locator('[data-guide-actions]').evaluate(el=>!el.hidden && !el.getAnimations({subtree:true}).length));
    await button('Next · Direct and indirect set equivalents');
    assert.match(await answer(),/0.5/);
    await button('All help topics');await button('How do I do something?');await button('Logging a set');await button('Reps in reserve (RIR)');
    assert.match(await answer(),/cell beside Reps/);
    await ask('Why can’t I see it?','Reps in reserve (RIR)');assert.match(await answer(),/Enable Reps in reserve \(RIR\) in Settings/);
    await button('Back to results');await button('Back');assert.match(await answer(),/cell beside Reps/);
    await button('All help topics');await button('I can’t find something');await button('Strength and records');await button('Estimated one-rep max');
    assert.match(await answer(),/1–10/);
    await button('All help topics');await button('What does something mean?');await button('Personal records');await button('Best at N+ reps and predicted weight');
    assert.match(await answer(),/Predicted loads reverse/);
    await ask('What is volume?');assert.match(await answer(),/Which one/);await button('Single-set volume record');assert.match(await answer(),/one eligible working set/);
    await ask('What does the orange line mean?','Orange effort line');await ask('Which sets count?','Orange effort line');assert.match(await answer(),/10 − RIR/);
    await ask('How do I add an exercise?');
    assert.match(await answer(),/Which one/);
    await button('Create a custom exercise');
    assert.match(await answer(),/tap Create exercise/);
    await ask('Where do I find it?','Create a custom exercise');assert.match(await answer(),/Exercise Library → Search/);
    assert.match(await p.getByRole('link',{name:'Read the manual entry'}).getAttribute('href'),/#action.new-exercise$/);
    await ask('How do I add a widget?','Add a dashboard widget');assert.match(await answer(),/sliders to edit/);await button('Back to results');
    await button('All help topics');await button('I can’t find something');
    await button('Dashboard widgets and app settings');await button('Add a dashboard widget');
    const card=p.locator('.ask-thread [data-axo-guide]');
    assert.equal(await card.locator('ol li').count(),3);
    assert.equal(await card.locator('[data-guide-choices] button').count(),1);
    await button('Open Training dashboard');await p.locator('.workout-dashboard').waitFor();
    await tab('axo');await button('My widget isn’t listed');assert.match(await answer(),/Show in widget library/);
    await ask('The add widget button disappeared','Add a dashboard widget');assert.match(await answer(),/plus appears while you are editing/);
    await ask('I can’t find my widget');await button('The plus button');assert.match(await answer(),/plus appears while you are editing/);
    await ask('Arrange the tabs','Arrange the tabs');assert.match(await answer(),/six-dot handle/);
    await button('Open Navigation & layout');await p.locator('[data-groups-enabled]').waitFor();
    await p.locator('[data-action=settings-close]').click();
    await ask('How do I delete this account?');await p.locator('[data-axo-guide] a[href*="#search="]').waitFor({timeout:30000});assert.match(await answer(),/Browse help topics/);
    await ask('unknown aardvark');assert.match(await answer(),/Search the app manual/);
    await ask('What weight should I lift today?');assert.match(await answer(),/Axo Pro/);

    await tab('start');

    const longAnswer='A revised synthetic RIR explanation. '+('A logged rating describes that set. '.repeat(54)).trim();
    bank.edition=updated;bank.topics.find(t=>t.id==='rir').answer=longAnswer;
    await tab('axo');await ask('What does RIR mean?','Reps in reserve (RIR)');await p.waitForFunction(expected=>WorkoutAxoGuide.edition()===expected,updated);
    await ask('What does RIR mean?','Reps in reserve (RIR)');assert.match(await answer(),/revised synthetic/);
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
    await ask('How do I update my app?','Update the web app');assert.match(await answer(),/tap Update App/);
    await ask('What does RIR mean?','Reps in reserve (RIR)');assert.match(await answer(),/revised synthetic/);
    await ask('Where do I enter it?','Reps in reserve (RIR)');assert.match(await answer(),/cell beside Reps/);
    await button('Back to results');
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
    assert.equal(await body.textContent(),longAnswer);
    assert(await topicList.evaluate(el=>el.isConnected && el.hasAttribute('data-guide-history')));
    assert.match(await live.evaluate(el=>el.previousElementSibling.textContent),/Reps in reserve/);
    assert(await visibleChoices());
    await p.evaluate(()=>window.scrollTo(0,0));
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    assert(await p.evaluate(()=>scrollY<4),'reader can scroll back through complete articles');
    await button('Where do I find it?');
    assert.equal(await p.locator('.ask-thread [aria-busy=true]').count(),0);
    await p.reload();await ready();await tab('axo');
    assert.match(await answer(),/RIR beside Reps/);
    assert.equal(await p.locator('.ask-thread [aria-busy=true]').count(),0);
    assert(await p.locator('.ask-thread [data-guide-history]').count()>2);
    assert(await p.locator('.ask-thread [data-guide-actions]').evaluate(el=>!el.hidden && !el.getAnimations({subtree:true}).length));
    assert.deepEqual(errors,[]);
    console.log('PASS four branches, ambiguity, topic switching, follow-ups, newer edition, failed updates and offline reload');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
