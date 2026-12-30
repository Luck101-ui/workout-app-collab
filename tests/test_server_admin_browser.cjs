// Exercise panel navigation with controlled responses. test_postgres covers the role checks.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workout-server-ui-'));
  const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'qa.db')],{stdio:['ignore','pipe','ignore']});
  let browser;
  try{
    const [line]=await once(server.stdout,'data'),url=line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser=await chromium.launch({channel:'chrome'});
    const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844},reducedMotion:'reduce'});
    const page=await ctx.newPage(),errors=[];
    page.setDefaultTimeout(10000);
    page.on('pageerror',err=>errors.push(err.message));
    const entry=page.locator('[data-section=server-admin]');
    const panel=page.locator('.server-panel'),people=page.locator('.server-person');
    const refresh=page.locator('[data-action=server-refresh]');
    const member={id:'member',name:'Marina <img src=x>',kind:'real',active:true,pending:2,workouts:4,
      training_bytes:2048,sync_bytes:512,profile_bytes:256,social_bytes:256,last_seen:null,last_change:null};
    const owner={...member,name:'Alex',id:'owner',kind:'owner',pending:null,workouts:7,training_bytes:10};
    const demo={...member,name:'Demo',id:'demo',kind:'demo',active:false,workouts:0,pending:0,training_bytes:0};
    const now=new Date();
    const data={scope:'owner',database_bytes:10485760,schema:3,release:'test',checked_at:now.toISOString(),
      backup:{state:'verified',saved:now.getTime()/1000},external:{state:'failed'},accounts:[owner,demo,member]};
    let admin=false,status=200,response=data;
    const calls=[];
    await page.route('**/api/accounts/context',r=>r.fulfill({json:{enabled:false,server_admin:admin}}));
    await page.route('**/api/server-admin',r=>{
      calls.push(r.request().method());
      return r.fulfill({status,json:response});
    });
    async function settings(){
      await page.goto(url);
      await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&!WorkoutStore.getState().syncing&&!document.getElementById('app-launch'));
      await page.getByRole('button',{name:'Settings',exact:true}).click();
      await page.locator('[data-action=settings-data]').waitFor();
    }
    await settings();
    assert.equal(await entry.count(),0);
    admin=true;
    await settings();
    const before=await page.evaluate(()=>WorkoutStore.getState().pending);
    assert.deepEqual(calls,[]);
    await entry.click();
    await panel.waitFor();
    assert.match(await panel.innerText(),/10 MiB/);
    assert.match(await panel.innerText(),/Check the backup service/);
    assert.equal(await people.count(),3);
    assert.match(await people.first().innerText(),/Marina <img src=x>/);
    assert.equal(await people.locator('img').count(),0);
    assert.match(await people.first().innerText(),/3 KiB/);
    await people.first().locator('summary').click();
    assert.match(await people.first().innerText(),/Sync & activity/);
    for(const width of [320,390,430,1024]){
      await page.setViewportSize({width,height:810});
      assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Panel overflow at '+width);
    }
    const search=page.getByRole('searchbox',{name:'Find account'});
    await search.fill('unmatched');
    assert.equal(await people.count(),0);
    await search.fill('');
    await page.getByLabel('Sort accounts').selectOption('workouts');
    assert.match(await people.first().innerText(),/Alex/);
    await page.getByLabel('Account filter').selectOption('suspended');
    assert.equal(await people.count(),1);
    assert.match(await people.first().innerText(),/Demo/);
    await page.getByLabel('Account filter').selectOption('pending');
    assert.equal(await people.count(),1);
    await search.fill('MARINA');
    assert.deepEqual(calls,['GET']);
    await refresh.click();
    await panel.waitFor();
    assert.equal(await search.inputValue(),'MARINA');
    assert.equal(await people.count(),1);
    for(const [code,message] of [[503,'Server unavailable'],[403,'Access denied'],[404,'Update the server']]){
      status=code;
      await refresh.click();
      await page.getByText(message,{exact:false}).first().waitFor();
      assert.equal(await people.count(),0);
      assert(!await page.locator('body').textContent().then(t=>t.includes(member.name)));
    }
    status=200;
    response={...data,scope:'managed',accounts:[member,demo]};
    await refresh.click();
    await panel.waitFor();
    assert.doesNotMatch(await panel.innerText(),/Database size|Alex/);
    assert.equal(await search.inputValue(),'MARINA');
    await search.fill('');
    await page.getByLabel('Account filter').selectOption('all');
    assert.equal(await people.count(),2);
    await ctx.setOffline(true);
    await page.getByText(/Offline\. Reconnect and refresh/).waitFor();
    assert.equal(await people.count(),0);
    await ctx.setOffline(false);
    await refresh.click();
    await panel.waitFor();
    await page.evaluate(()=>{
      Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.visibilityState;
    });
    await page.getByText(/Panel hidden for privacy/).waitFor();
    assert.equal(await people.count(),0);
    assert.equal(await page.evaluate(()=>WorkoutStore.getState().pending),before);
    assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('Marina')),false);
    assert.deepEqual(calls,Array(7).fill('GET'));
    assert.deepEqual(errors,[]);
    console.log('PASS Server dashboard scopes, on-demand reads, filters, widths, access failures, offline and privacy.');
  }finally{
    await browser?.close();
    server.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
