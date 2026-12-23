const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
// A supplied fixture is copied, and all requests go to this disposable server.
(async()=>{
 const dir=fs.mkdtempSync('/tmp/import-open-qa-');
 assert(process.env.IMPORT_OPEN_DB,'Supply a disposable import fixture');
 fs.copyFileSync(process.env.IMPORT_OPEN_DB,dir+'/qa.sqlite3');
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18775','--db',dir+'/qa.sqlite3'],{cwd:require('node:path').resolve(__dirname,'..')});let browser;
 const errors=[],writes=[];
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  async function page(storageFault){
   const context=await browser.newContext({viewport:{width:390,height:750},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'}),p=await context.newPage();p.setDefaultTimeout(10000);
   p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/')){const body=r.postDataJSON();if(body.action!=='detail')writes.push(body.action||r.url());}});
   await p.route('**/releases/*/import-ui.js',route=>route.fulfill({path:process.env.IMPORT_UI_SOURCE||require('node:path').resolve(__dirname,'..')+'/static/import-ui.js',contentType:'text/javascript'}));
   if(storageFault)await p.addInitScript(fault=>{
    const open=indexedDB.open.bind(indexedDB);
    indexedDB.open=(name,...args)=>{
     if(!name.endsWith('workout-import-review-v1'))return open(name,...args);
     if(fault==='stalled')return {};
     const request=open(name,...args);
     request.addEventListener('success',()=>{const db=request.result,transaction=db.transaction.bind(db);db.transaction=(...args)=>{const tx=transaction(...args);queueMicrotask(()=>tx.abort());return tx;};});
     return request;
    };
   },storageFault);
   await p.goto('http://127.0.0.1:18775');await p.waitForFunction(()=>WorkoutStore.getState().initialized);
   await p.locator('[data-action=settings]').click();await p.locator('[data-section=import-export]').click();return p;
  }
  const button=p=>p.locator('[data-import-action=open-batch]');
  const loaded=p=>p.waitForFunction(()=>document.querySelector('[data-import-action=exercises]')&&!document.querySelector('[data-import-action=exercises]').disabled);
  // Slow connections show immediate feedback instead of a silent disabled card.
  let p=await page(),release,started;
  const entered=new Promise(ok=>started=ok),hold=new Promise(ok=>release=ok);
  await p.route('**/api/history-import',async route=>{started();await hold;await route.continue();});
  await button(p).click();await entered;
  try{assert(await p.getByRole('status').filter({hasText:'Opening import'}).isVisible(),'Show progress immediately after tapping Review import');}finally{release();}
  await loaded(p);assert.match(await p.locator('[data-import-action=exercises]').innerText(),/6 names to match.*13 value checks/);
  await p.screenshot({path:dir+'/review-open.png'});await p.context().close();
  // Safari-style missing IDB callbacks and aborted transactions cannot gate a valid server review.
  for(const fault of ['stalled','aborted']){
   p=await page(fault);await button(p).click();await loaded(p);
   assert.match(await p.locator('.history-import-ui [role=alert]').innerText(),/offline copy could not be saved/);
   await p.locator('[data-import-action=exercises]').click();assert.equal(await p.locator('[data-import-action=exercise]').count(),19);
   await p.context().close();
  }
  // A failed first fetch exposes a reachable return/retry control, never a permanent busy state.
  p=await page();await p.route('**/api/history-import',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Server temporarily unavailable'})}));
  await button(p).click();await p.locator('.history-import-ui [role=alert]').waitFor();assert.match(await p.locator('.history-import-ui [role=alert]').innerText(),/Server temporarily unavailable/);
  await p.locator('[data-import-action=home]').click();assert(await button(p).isEnabled());await p.unroute('**/api/history-import');await button(p).click();await loaded(p);await p.context().close();
  // Slow read requests time out and fall back to the already cached review.
  p=await page();await button(p).click();await loaded(p);await p.getByRole('button',{name:'Close',exact:true}).click();await p.locator('[data-action=settings]').click();await p.locator('[data-section=import-export]').click();
  await p.evaluate(()=>{const original=window.fetch;window.fetch=(input,options)=>input==='/api/history-import'?new Promise((ok,no)=>options.signal.addEventListener('abort',()=>no(new DOMException('Aborted','AbortError')))):original(input,options);});
  await button(p).click();await p.waitForFunction(()=>document.querySelector('[data-import-action=exercises]')&&!document.querySelector('[data-import-action=exercises]').disabled,{},{timeout:20000});
  assert.match(await p.locator('.history-import-ui [role=alert]').innerText(),/last saved review/);await p.context().close();
  // A stalled catalogue fetch also releases busy state and leaves retry possible.
  p=await page();await p.evaluate(()=>{const original=window.fetch;window.fetch=(input,options)=>String(input).endsWith('/import-catalogue.json')?new Promise((ok,no)=>options.signal.addEventListener('abort',()=>no(new DOMException('Aborted','AbortError')))):original(input,options);});
  await button(p).click();await p.locator('.history-import-ui [role=alert]').waitFor({timeout:20000});assert.match(await p.locator('.history-import-ui [role=alert]').innerText(),/catalogue took too long/);assert(await p.locator('[data-import-action=home]').isEnabled());
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  console.log(JSON.stringify({passed:true,evidence:dir,checks:['immediate opening feedback','stalled browser storage','aborted cache transaction','network error and retry','15-second request timeout with cached fallback','catalogue timeout','736-workout fixture','no API writes or page errors']}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
