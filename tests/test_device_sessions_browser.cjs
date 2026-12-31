// The web gate uses a temporary server with controlled device replies.
// For the PostgreSQL integration run, a disposable server supplies its URL
// and invitation via stdin, never via command-line arguments.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workout-devices-'));
 let browser,server,url,code;
 const live=process.argv.includes('--postgres');
 try{
  if(live){
   ({url,code}=JSON.parse(fs.readFileSync(0,'utf8')));
   assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
  }else{
   server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'qa.db')],{stdio:['ignore','pipe','ignore']});
   const [line]=await once(server.stdout,'data');
   url=line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];code='test-invitation';
  }
  browser=await chromium.launch({channel:'chrome'});
  const options={serviceWorkers:'block',viewport:{width:390,height:844},reducedMotion:'reduce'};
  const errors=[];
  const make=async()=>{
   const ctx=await browser.newContext(options),p=await ctx.newPage();
   p.on('pageerror',err=>errors.push(err.message));p.setDefaultTimeout(12000);
   return p;
  };
  const p=await make(),api='**/api/accounts/devices';
  const ready=page=>page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&!WorkoutStore.getState().syncing&&!document.getElementById('app-launch'));
  const devices=async page=>{
   await page.getByRole('button',{name:'Settings',exact:true}).click();
   await page.locator('[data-section=devices]').click();
   await page.locator('.device-card').first().waitFor();
  };
  const rows=p.locator('.device-card');
  const cmd=(tag,scope=p)=>scope.locator('[data-device-command="'+tag+'"]');
  const checkSession=page=>page.evaluate(()=>localStorage.getItem('workout.alpha.code')?.startsWith('ws1.'));
  let second,registrations=0;
  if(!live){
   await p.goto(url);await ready(p);
   await p.getByRole('button',{name:'Settings',exact:true}).click();
   await p.locator('[data-action=settings-data]').waitFor();
   assert.equal(await p.locator('[data-section=devices]').count(),0);
   await p.goto('about:blank');
   const now=new Date().toISOString(),base={client:'web',seen_at:now,signed_in_at:now,recent:true,synced_at:null};
   let items=[{...base,id:'here',label:'Laptop',is_current:true},{...base,id:'away',client:'ios',label:'Phone',is_current:false}];
   await p.route('**/api/accounts/context',r=>r.fulfill({json:{enabled:false,device_sessions:true,account:{id:'owner',kind:'owner',name:'Sample'}}}));
   await p.route('**/api/accounts/update',r=>r.fulfill({json:{ok:true}}));
   await p.route(api,route=>{
    const req=route.request(),body=req.postDataJSON()||{};
    if(body.action==='register'){
     registrations++;return route.fulfill({json:{credential:'ws1.sample'}});
    }
    assert.equal(req.headers().authorization,'Bearer ws1.sample');
    if(body.action==='rename')items.find(x=>x.id===body.id).label=body.name;
    if(body.action==='revoke')items=items.filter(x=>x.id!==body.id);
    if(body.action==='synced')items[0].synced_at=now;
    return route.fulfill({json:{devices:items,checked_at:now}});
   });
  }else{
   second=await make();
   await second.goto(url+'/#access='+encodeURIComponent(code));await ready(second);
   assert(await checkSession(second));
   await second.context().setOffline(true);
   await second.evaluate(async()=>WorkoutStore.save('gym',{id:'offline-edit',name:'Offline gym',notes:'',archived:false}));
   await second.waitForFunction(()=>WorkoutStore.getState().pending===1&&!WorkoutStore.getState().syncing);
  }
  await p.goto(url+'/#access='+encodeURIComponent(code));await ready(p);
  assert(await checkSession(p));
  assert(!new URL(p.url()).hash);
  await p.reload();await ready(p);await devices(p);
  if(!live)assert.equal(registrations,1);
  const total=live?3:2;
  assert.equal(await rows.count(),total);
  await cmd('rename',rows.first()).click();
  await p.getByLabel('Device name').fill('Home Mac');
  await cmd('save').click();
  await p.getByText('Home Mac',{exact:true}).waitFor();
  assert.match(await rows.first().innerText(),/Last sync/);
  for(const width of [320,390,430,1000]){
   await p.setViewportSize({width,height:900});
   assert(await p.locator('.device-panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await p.setViewportSize({width:390,height:900});
  if(process.env.DEVICE_SCREENSHOTS)await p.screenshot({path:process.env.DEVICE_SCREENSHOTS+'/devices.png'});
  const other=live?rows.filter({hasText:'Web browser'}).last():rows.last();
  await cmd('rename',other).click();
  await p.getByLabel('Device name').fill('Travel <img src=x>');await cmd('save').click();
  await p.getByText('Travel <img src=x>',{exact:true}).waitFor();
  assert.equal(await p.locator('.device-panel img').count(),0);
  await cmd('end',other).click();await cmd('cancel').click();
  assert.equal(await rows.count(),total);
  await cmd('end',other).click();await cmd('confirm').click();
  await p.getByText(/Other devices stay connected/).waitFor();
  assert.equal(await rows.count(),total-1);
  if(live){
   await second.context().setOffline(false);
   await second.evaluate(()=>WorkoutStore.sync());
   await second.waitForFunction(()=>WorkoutAccounts.sessionEnded&&!WorkoutStore.getState().syncing);
   assert.equal(await second.evaluate(()=>WorkoutStore.getState().pending),1);
   assert.equal(await second.evaluate(()=>localStorage.getItem('workout.alpha.code')),null);
   await second.reload();await second.locator('#alpha-code').waitFor();
   await second.locator('#alpha-code').fill(code);
   await second.locator('#alpha-login button').click();
   await ready(second);
   await second.waitForFunction(()=>!WorkoutStore.getState().pending);
   await p.evaluate(()=>WorkoutStore.sync());
   assert.equal(await p.evaluate(()=>WorkoutStore.getState().gyms.filter(x=>x.id==='offline-edit').length),1);
   await cmd('refresh').click();await rows.first().waitFor();
   assert.equal(await rows.count(),3);
  }
  await p.context().setOffline(true);
  await p.getByText(/Offline. Reconnect to check devices/).waitFor();
  assert.equal(await rows.count(),0);
  await p.context().setOffline(false);
  await cmd('refresh').click();await rows.first().waitFor();
  if(live){
   await cmd('end',rows.first()).click();await cmd('confirm').click();
   await p.locator('#alpha-code').waitFor();
   assert.equal(await p.evaluate(()=>localStorage.getItem('workout.alpha.code')),null);
   assert.equal(await second.evaluate(async()=>(await fetch('/api/state')).status),200);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS device registration, reload, rename, isolation, revocation and widths. PostgreSQL:',live);
 }finally{
  await browser?.close();server?.kill();fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
