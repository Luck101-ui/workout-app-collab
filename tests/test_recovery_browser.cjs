// Exercise the real browser store and sync queue against a temporary server.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workout-recovery-ui-'));
  const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'qa.db')],{stdio:['ignore','pipe','ignore']});
  let browser;
  try{
    const [line]=await once(server.stdout,'data'),url=line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser=await chromium.launch({channel:'chrome'});
    const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const page=await ctx.newPage(),errors=[];
    page.setDefaultTimeout(10000);
    page.on('pageerror',err=>errors.push(err.message));
    const act=key=>page.locator('[data-action="'+key+'"]:visible');
    const openHistory=()=>page.locator('.bottom-nav [data-tab=history]').click();
    await page.goto(url);
    await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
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
    const before=await page.evaluate(()=>WorkoutStore.getState().sessions[0]);
    await openHistory();
    await act('history-options').first().click();
    await act('history-delete').click();
    await act('confirm-action').click();
    await page.waitForFunction(()=>WorkoutStore.getState().sessions[0]?.status==='discarded'&&!WorkoutStore.getState().pending);
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&!document.getElementById('app-launch'));
    await openHistory();
    await act('history-recovery').click();
    await act('history-recovery-preview').click();
    assert.match(await page.locator('#modal-root').innerText(),/Private note/);
    assert.match(await page.locator('#modal-root').innerText(),/55/);
    assert.equal(await act('history-options').count(),0);
    for(const width of [320,390,430]){
      await page.setViewportSize({width,height:844});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    const version=await page.evaluate(()=>WorkoutStore.getState().sessions[0].version);
    await assert.rejects(page.evaluate(v=>WorkoutStore.restoreWorkout('removed',v-1),version),/changed/);
    await act('history-restore').click();
    await page.waitForFunction(()=>WorkoutStore.getState().pending===1&&WorkoutStore.getState().sessions[0].status==='completed');
    await assert.rejects(page.evaluate(v=>WorkoutStore.restoreWorkout('removed',v),version),/changed/);
    await ctx.setOffline(false);
    await page.evaluate(()=>WorkoutStore.sync());
    await page.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
    const remote=await (await ctx.request.get(url+'/api/state')).json();
    assert.equal(remote.sessions.length,1);
    assert.deepEqual(remote.sessions[0],{...before,version:before.version+2,updated_at:remote.sessions[0].updated_at});
    assert.equal(await act('history-recovery').count(),0);
    // A duplicate interval may already exist under another ID on an older phone.
    await page.evaluate(async()=>{
      const original=WorkoutStore.getState().sessions[0];
      await WorkoutStore.save('session',{...original,id:'old-copy',version:0,status:'discarded',exercises:[]});
    });
    await assert.rejects(page.evaluate(()=>WorkoutStore.restoreWorkout('old-copy',1)),/already exists/);
    assert.equal(await page.evaluate(()=>WorkoutStore.getState().sessions.filter(s=>s.status==='completed').length),1);
    assert.deepEqual(errors,[]);
    console.log('PASS History removal, offline reopen, preview, stale and repeat protection, original sets and sync.');
  }finally{
    await browser?.close();
    server.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
