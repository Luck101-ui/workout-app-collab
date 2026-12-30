// Exercise the real browser store and sync queue against a temporary server.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workout-review-'));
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
      const row={id:'removed',name:'Upper body',notes:'',template_id:null,status:'completed',
        started_at:'2026-10-12T08:00:00Z',ended_at:'2026-10-12T09:00:00Z',exercises:[
          {id:'bench',exercise_id:'ex-bench-press-barbell',name:'Bench Press',body_part:'Chest',category:'Barbell',
            measurement:'weight_reps',rest_seconds:90,notes:'Slow',superset_id:null,sets:[
              {id:'one',type:'normal',weight:80,reps:8,completed:true,completed_at:'2026-10-12T08:12:00Z',
                duration:null,distance:null,effort:{scale:'rir',value:2}}]}]};
      await WorkoutStore.save('session',row);
    });
    await page.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
    // A second client writes to the real test API. The cached client then
    // submits a different edit from the same base.
    await page.evaluate(async()=>{
      const s=WorkoutStore.getState().sessions[0],remote=structuredClone(s);
      remote.exercises[0].sets[0].reps=5;
      const response=await fetch('/api/mutate',{method:'POST',headers:{'Content-Type':'application/json','X-Workout-Client':'workout-web'},
        body:JSON.stringify({kind:'session',op_id:crypto.randomUUID(),base_version:s.version,entity:remote,mapping_format:2,setup_format:1})});
      if(!response.ok)throw Error('Remote edit failed');
      const sets=s.exercises[0].sets;
      sets[0].reps=6;
      sets.push({...sets[0],id:'extra',reps:4,weight:95,effort:null});
      await WorkoutStore.save('session',s);
    });
    await page.waitForFunction(()=>WorkoutStore.getState().conflict&&!WorkoutStore.getState().syncing);
    const review=page.locator('.workout-review');
    const press=async label=>review.getByRole('button',{name:label,exact:true}).click();
    const get=()=>page.evaluate(()=>WorkoutStore.getState());
    const original=await get();
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await act('settings-data').click();
    await act('workout-review').click();
    await review.waitFor();
    assert.equal(await review.locator('.review-change').count(),2);
    assert(await review.getByRole('button',{name:'Preview merge'}).isDisabled());
    await review.locator('[data-side="b"]').first().click();
    assert(await review.getByRole('button',{name:'Preview merge'}).isEnabled());
    for(const width of [320,390,430,1024]){
      await page.setViewportSize({width,height:844});
      assert(await review.locator('.sheet-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Review overflow at '+width);
    }
    await page.setViewportSize({width:390,height:844});
    if(process.env.REVIEW_SCREENSHOTS)await page.screenshot({path:process.env.REVIEW_SCREENSHOTS+'/review.png'});
    await press('Preview merge');
    assert.match(await review.innerText(),/95 .*4/);
    assert.match(await review.innerText(),/80 .*5/);
    assert.deepEqual((await get()).outbox,original.outbox);
    await press('Back');
    assert.deepEqual((await get()).sessions,original.sessions);
    await press('Preview merge');
    if(process.env.REVIEW_SCREENSHOTS)await page.screenshot({path:process.env.REVIEW_SCREENSHOTS+'/preview.png'});
    await press('Confirm');
    await review.locator('[data-review=past]').first().waitFor();
    const changed=await get();
    assert.equal(changed.conflict,null);
    assert.equal(changed.pending,0);
    assert.equal(changed.sessions.length,1);
    assert.deepEqual(changed.sessions[0].exercises[0].sets.map(s=>s.reps),[5,4]);
    await review.locator('[data-review=past]').first().click();
    await press('Restore device version');await press('Confirm');
    await review.locator('[data-review=past]').first().waitFor();
    assert.deepEqual((await get()).sessions[0].exercises[0].sets.map(s=>s.reps),[6,4]);
    await press('Done');
    await page.evaluate(async()=>{
      const s=WorkoutStore.getState().sessions[0];
      await WorkoutStore.save('session',{...s,id:'other',name:'<img src=x>',version:0,started_at:'2026-10-12T08:01:00Z'});
    });
    await page.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
    await act('workout-review').click();
    await review.locator('[data-review=inspect]').first().click();
    assert.equal(await review.locator('img').count(),0);
    assert.match(await review.innerText(),/Possible duplicate/);
    await review.locator('[data-choice=archive-a]').click();
    await ctx.setOffline(true);
    await press('Confirm');
    await review.getByRole('alert').waitFor();
    assert.equal((await get()).sessions.filter(s=>s.status==='completed').length,2);
    await ctx.setOffline(false);
    await press('Confirm');
    await review.locator('[data-review=past]').first().waitFor();
    assert.equal((await get()).sessions.filter(s=>s.status==='completed').length,1);
    await review.locator('[data-review=past]').first().click();
    await press('Undo decision');await press('Confirm');
    await review.locator('[data-review=inspect]').first().waitFor();
    assert.equal((await get()).sessions.filter(s=>s.status==='completed').length,2);
    assert.deepEqual(errors,[]);
    console.log('PASS Workout comparison, preview, undo, duplicate detection, offline interruption and restore.');
  }finally{
    await browser?.close();
    server.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
