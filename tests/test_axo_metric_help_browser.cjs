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
  const folder=path.join(dir,'axo-help/v1');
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
    let bank=structuredClone(initial), badDigest=false, offeredContract=1;
    await ctx.route('**/axo-help/v1/**',async route=>{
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
    await p.getByRole('button',{name:'Help me use the app',exact:true}).click();
    await button('Show me around');await button('Read the muscle chart');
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
    await ask('What is volume?');assert.match(await answer(),/Which metric/);await button('Single-set volume record');assert.match(await answer(),/one eligible working set/);
    await ask('What does the orange line mean?');await ask('Which sets count?');assert.match(await answer(),/10 − RIR/);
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
    await dialog.locator('[data-guide-query]').fill('What is RIR?');await dialog.locator('[data-guide-query]').press('Enter');
    assert.match(await answer(),/reps in reserve/i);
    await p.keyboard.press('Escape');await p.locator('[data-help-done]').click();

    bank.edition=updated;bank.topics.find(t=>t.id==='rir').answer='A revised synthetic RIR explanation.';
    await tab('axo');await ask('What does RIR mean?');await p.waitForFunction(expected=>WorkoutAxoGuide.edition()===expected,updated);
    await ask('What does RIR mean?');assert.match(await answer(),/revised synthetic/);
    for(const problem of ['digest','contract','broken link','older']){
      const good=structuredClone(bank);
      bank.edition=problem==='older'?initial.edition:updated+1;badDigest=problem==='digest';offeredContract=problem==='contract'?2:1;
      if(problem==='broken link')bank.featured.push('broken-link');
      await p.evaluate(()=>WorkoutAxoGuide.refresh());
      assert.equal(await p.evaluate(()=>WorkoutAxoGuide.edition()),updated,problem);
      bank=good;badDigest=false;offeredContract=1;
    }
    await ctx.unroute('**/axo-help/v1/**');
    await ctx.setOffline(true);await p.reload();await ready();await tab('axo');
    await ask('What does RIR mean?');assert.match(await answer(),/revised synthetic/);
    await ask('Where do I enter it?');assert.match(await answer(),/cell beside Reps/);
    assert.deepEqual(errors,[]);
    console.log('PASS four branches, ambiguity, context, topic switching, follow-ups, newer edition, failed updates and offline reload');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
