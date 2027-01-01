const {setSize}=require('./size-control.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/appearance-filters-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18749','--db',dir+'/qa.db']);let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  await p.goto('http://127.0.0.1:18749');await ready();
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','phases','exercises'].map(k=>WorkoutStore.getState()[k]))),before=await records();
  let writes=0;p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes++;});
  const open=async()=>{await p.getByRole('button',{name:'Settings',exact:true}).click();await p.locator('[data-section=display]').click();};
  const button=id=>p.locator('[data-settings-target='+id+']');
  const visible=()=>p.locator('.appearance-sections > section:visible').evaluateAll(es=>es.map(e=>e.dataset.settingsGroup));
  const all=['display','app-icon','accessibility','layout'];
  const verify=async selected=>{assert.deepEqual(await visible(),selected?[selected]:all);for(const id of all)assert.equal(await button(id).getAttribute('aria-pressed'),String(id===selected));assert.equal(await p.locator('.settings-page').getAttribute('aria-label'),'Appearance');};
  await open();await verify('');
  const preferences=await p.evaluate(()=>localStorage.getItem('workout.settings')),url=p.url(),historyLength=await p.evaluate(()=>history.length);
  await p.evaluate(()=>{window.originalAppearancePage=document.querySelector('.settings-page');window.originalScheme=document.querySelector('#appearance-scheme');});
  for(const id of all){await button(id).click();await verify(id);await button(id).click();await verify('');}
  await button('display').click();await button('accessibility').click();await verify('accessibility');
  assert(await p.evaluate(()=>document.querySelector('.settings-page')===originalAppearancePage&&document.querySelector('#appearance-scheme')===originalScheme));
  assert.equal(await p.evaluate(()=>localStorage.getItem('workout.settings')),preferences);assert.equal(p.url(),url);assert.equal(await p.evaluate(()=>history.length),historyLength);
  // Native button keyboard behavior toggles without moving focus to a heading.
  await button('accessibility').focus();await p.keyboard.press('Space');await verify('');assert(await button('accessibility').evaluate(e=>document.activeElement===e));
  await p.keyboard.press('Enter');await verify('accessibility');assert(await button('accessibility').evaluate(e=>document.activeElement===e));
  await setSize(p.locator('[data-setting=textSize]'),120);await verify('accessibility');
  await p.locator('[data-reset-section=accessibility]').click();await verify('accessibility');
  await button('display').click();await p.locator('[data-setting=theme]').selectOption('graphite');await verify('display');
  await p.locator('[data-section=themes]').click();await p.getByRole('button',{name:'Back to Appearance',exact:true}).click();await verify('display');
  await p.getByRole('button',{name:'Back to Settings',exact:true}).click();assert.equal(await p.locator('.settings-page').getAttribute('aria-label'),'Settings');
  await p.locator('[data-section=display]').click();await verify('');
  await p.waitForFunction(()=>!document.querySelector('#toast').classList.contains('visible'));
  const shots=path.resolve(require('node:path').resolve(__dirname,'..'),'..');
  for(const scheme of ['dark','light']){
   await button('display').click();await p.locator('[data-setting=scheme]').selectOption(scheme);await button('accessibility').click();await setSize(p.locator('[data-setting=textSize]'),120);
   for(const width of [320,390,430,960]){
    await p.setViewportSize({width,height:844});await p.locator('.sheet-content').evaluate(e=>e.scrollTop=0);
    assert(await p.locator('.settings-page').evaluate(e=>e.scrollWidth<=e.clientWidth));assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert(await p.locator('.appearance-section-filter').evaluateAll(es=>es.every(e=>{const b=e.getBoundingClientRect();return b.height>=44&&b.left>=0&&b.right<=innerWidth;})));
    await button('layout').click();await verify('layout');await button('layout').click();await verify('');await button('accessibility').click();await verify('accessibility');
    if([320,390].includes(width))await p.screenshot({path:path.join(shots,'appearance-filter-'+scheme+'-'+width+'.png')});
   }
   await button('accessibility').click();await verify('');
  }
  await p.setViewportSize({width:390,height:844});await button('display').click();await p.locator('[data-setting=scheme]').selectOption('dark');await button('accessibility').click();await setSize(p.locator('[data-setting=textSize]'),100);await button('accessibility').click();await verify('');
  await p.locator('.sheet-content').evaluate(e=>e.scrollTop=0);await p.screenshot({path:path.join(shots,'appearance-filters-all.png')});
  await p.getByRole('button',{name:'Close Settings',exact:true}).click();
  await context.setOffline(true);await p.reload();await ready();await open();await verify('');await button('layout').click();await verify('layout');await button('layout').click();await verify('');
  assert.equal(await records(),before);assert.equal(writes,0);assert.deepEqual(errors,[]);
  console.log('PASS Appearance section toggle/clear/switch, same DOM/page/history, keyboard focus, setting edits/resets, theme return, reopen default, 320/390/430/960 light/dark large-text layouts, offline filters, unchanged training records and zero API writes.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
