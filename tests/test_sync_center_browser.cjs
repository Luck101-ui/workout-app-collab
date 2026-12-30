// Exercise the real browser store and sync queue against a temporary server.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workout-sync-ui-'));
  const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'qa.db')],{stdio:['ignore','pipe','ignore']});
  let browser;
  try{
    const [line]=await once(server.stdout,'data'),url=line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser=await chromium.launch({channel:'chrome'});
    const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844},reducedMotion:'reduce'});
    const page=await ctx.newPage(),errors=[];
    page.setDefaultTimeout(10000);
    page.on('pageerror',err=>errors.push(err.message));
    const act=key=>page.locator('[data-action="'+key+'"]:visible');
    await page.goto(url);
    await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&!document.getElementById('app-launch'));
    await page.evaluate(async()=>{
      const row={id:'removed',name:'Monday <bench>',notes:'Private note',template_id:null,status:'completed',
        started_at:'2026-10-12T08:00:00Z',ended_at:'2026-10-12T09:00:00Z',exercises:[
          {id:'bench',exercise_id:'ex-bench-press-barbell',name:'Bench Press',body_part:'Chest',category:'Barbell',
            measurement:'weight_reps',rest_seconds:90,notes:'Slow',superset_id:null,sets:[
              {id:'one',type:'normal',weight:55,reps:8,completed:true,completed_at:'2026-10-12T08:12:00Z',
                duration:null,distance:null,effort:{scale:'rir',value:2}}]}]};
      await WorkoutStore.save('session',row);
    });
    await page.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
    const before=await page.evaluate(()=>WorkoutStore.getState());
    assert.ok(before.lastSyncAt>0);
    const requests=[];
    page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))requests.push(r);});
    const open=async()=>{
      await page.getByRole('button',{name:'Settings',exact:true}).click();
      await act('settings-data').click();
    };
    const panel=page.locator('[data-sync-center]');
    const wait=text=>page.waitForFunction(text=>document.querySelector('[data-sync-center]')?.textContent.includes(text),text);
    const check=async text=>{await act('sync-check').click();await wait(text);};
    await open();
    await wait('SQLite · Online');
    assert.equal(await page.locator('[data-sync-settings-status]').innerText(),'Synced');
    assert.deepEqual(await panel.locator('strong').allTextContents(),['1','1']);
    assert.equal(await panel.locator('dd').nth(1).innerText(),'None');
    await check('Completed workout IDs and versions match');
    await wait('Sets, weights, reps, time and distance match.');
    const row=before.sessions[0],saved=Math.floor(Date.now()/1000)-90;
    const actual={ok:true,storage:'postgresql',completed:[{id:row.id,version:row.version}],backup:{state:'verified',saved}};
    let reply=actual;
    await page.route('**/api/sync-status',route=>{
      if(typeof reply==='number')return route.fulfill({status:reply,json:{}});
      if(!reply)return route.abort();
      return route.fulfill({json:reply});
    });
    await check('Verified ·');
    assert.match(await panel.innerText(),/PostgreSQL · Online/);
    for(const width of [320,390,430]){
      await page.setViewportSize({width,height:844});
      assert.ok(await page.locator('.settings-page').evaluate(el=>el.scrollWidth<=el.clientWidth));
    }
    if(process.env.QA_SYNC_PREVIEW)await page.screenshot({path:process.env.QA_SYNC_PREVIEW});
    // The same count, IDs and revision must not conceal a measurement edit.
    for(const field of ['weight','reps','duration','distance','completed','type','removed']){
      const exercises=structuredClone(row.exercises),sets=exercises[0].sets;
      if(field==='removed')sets.pop();
      else sets[0][field]=({weight:0,reps:9,duration:0,distance:10,completed:false,type:'warmup'})[field];
      reply={...actual,integrity:'sets-v1',completed:[{id:row.id,version:row.version,exercises}]};
      await check('Set details differ in 1 workout');
      assert.match(await panel.innerText(),/Monday <bench>/);
      assert.equal(await panel.locator('bench').count(),0);
      assert.doesNotMatch(await panel.innerText(),/versions match/);
    }
    reply={...actual,external:{state:'verified',saved}};
    await check('Copied ·');
    await wait('Update the server to compare sets');
    reply={...actual,external:{state:'failed'}};
    await check('Copy failed');
    assert.match(await panel.innerText(),/Check the external drive/);
    reply={...actual,completed:[{id:'other',version:row.version}]};
    await check('Histories differ');
    assert.deepEqual(await panel.locator('strong').allTextContents(),['1','1']);
    assert.equal(await page.locator('[data-sync-settings-status]').innerText(),'Review history');
    reply={...actual,completed:[{id:row.id,version:row.version+1}],backup:{state:'failed'}};
    await check('Backup failed');
    assert.match(await panel.innerText(),/Histories differ/);
    reply={...actual,backup:{state:'overdue',saved:saved-100000}};
    await check('Overdue ·');
    assert.doesNotMatch(await panel.innerText(),/Verified/);
    for(const [status,text] of [[401,'Check account'],[404,'Update server'],[503,'Unavailable'],[null,'Unreachable']]){
      reply=status;
      await check(text);
      assert.deepEqual(await panel.locator('strong').allTextContents(),['1','—']);
      assert.doesNotMatch(await panel.innerText(),/Verified|versions match/);
    }
    assert.deepEqual(await page.evaluate(()=>WorkoutStore.getState()),before);
    assert.deepEqual(requests.filter(r=>r.method()!=='GET').map(r=>new URL(r.url()).pathname),[]);
    assert.ok(requests.filter(r=>r.url().endsWith('/api/sync-status')).every(r=>r.method()==='GET'));
    // Closing during a delayed probe must not update a newly opened panel.
    let release;
    const held=new Promise(resolve=>{release=resolve;});
    await page.route('**/api/sync-status',async route=>{
      await held;
      await route.fulfill({json:{...actual,completed:[]}}).catch(()=>{});
    },{times:1});
    const started=page.waitForRequest('**/api/sync-status');
    await act('sync-check').click();
    await started;
    await act('settings-close').click();
    await panel.waitFor({state:'hidden'});
    reply=actual;
    await open();
    await wait('Verified ·');
    const done=page.waitForResponse('**/api/sync-status');
    release();
    await done;
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.deepEqual(await panel.locator('strong').allTextContents(),['1','1']);
    await page.unroute('**/api/sync-status');
    // An actual pull must preserve both versions and signal the mismatch.
    let altered=true,backup='failed';
    await page.route('**/api/state',async route=>{
      const response=await route.fetch(),remote=await response.json();
      remote.protection={backup:{state:backup},external:{state:'off'}};
      if(altered)remote.sessions[0].exercises[0].sets[0].reps=99;
      await route.fulfill({json:remote});
    });
    await page.evaluate(()=>WorkoutStore.sync());
    await wait('Set details differ');
    const protectedState=await page.evaluate(()=>WorkoutStore.getState());
    assert.deepEqual(protectedState.sessions,before.sessions);
    assert.deepEqual(protectedState.outbox,before.outbox);
    assert.equal(protectedState.lastSyncAt,before.lastSyncAt);
    assert.deepEqual(protectedState.divergent,[row.id]);
    assert.equal(protectedState.protectionAlert,'Server backup failed');
    altered=false;
    await page.evaluate(()=>WorkoutStore.sync());
    assert.equal(await page.locator('[data-sync-settings-status]').innerText(),'Server backup failed');
    await act('settings-close').click();
    await panel.waitFor({state:'hidden'});
    await page.locator('[data-tab=history]:visible').first().click();
    assert.match(await page.locator('[data-sync-line]:visible').first().innerText(),/Server backup failed/);
    await page.locator('[data-sync-line]:visible').first().click();
    await panel.waitFor();
    backup='verified';
    await page.evaluate(()=>WorkoutStore.sync());
    assert.equal(await page.locator('[data-sync-settings-status]').innerText(),'Synced');
    await page.unroute('**/api/state');
    const lastSuccess=await page.evaluate(()=>WorkoutStore.getState().lastSyncAt);
    await ctx.setOffline(true);
    await act('sync-now').click();
    await wait('Unreachable');
    assert.equal(await page.evaluate(()=>WorkoutStore.getState().lastSyncAt),lastSuccess);
    await ctx.setOffline(false);
    await page.route('**/api/state',route=>route.abort());
    await page.goto(url);
    await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&!WorkoutStore.getState().syncing);
    assert.equal(await page.evaluate(()=>WorkoutStore.getState().lastSyncAt),lastSuccess);
    assert.deepEqual(await page.evaluate(()=>WorkoutStore.getState().sessions),before.sessions);
    assert.deepEqual(errors,[]);
    console.log('PASS Read-only checks, equal-count differences, backup states, account, offline, stale replies, persisted sync time and widths.');
  }finally{
    await browser?.close();
    server.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
