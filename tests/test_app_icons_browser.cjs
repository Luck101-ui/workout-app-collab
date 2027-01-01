const {setSize}=require('./size-control.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const temp=fs.mkdtempSync('/tmp/workout-icons-'),evidence=process.env.ICON_EVIDENCE||temp;
 fs.mkdirSync(evidence,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18773','--db',temp+'/test.sqlite3']);server.stderr.on('data',()=>{});let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',code=>no(Error('server '+code)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),errors=[];let mutations=0;
  page.on('pageerror',error=>errors.push(error.message));page.on('request',request=>{if(request.url().includes('/api/')&&request.method()==='POST')mutations++;});
  const base='http://127.0.0.1:18773';
  const ready=()=>page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&navigator.serviceWorker.controller);
  const open=async()=>{await page.getByRole('button',{name:'Settings',exact:true}).click();await page.locator('[data-section=display]').click();};
  const choose=key=>page.locator('[data-action=app-icon-select][data-key='+key+']').click();
  const selected=()=>page.locator('.app-icon-card[aria-pressed=true]').getAttribute('data-key');
  await page.goto(base);await ready();await open();assert.equal(await selected(),'original');
  const before=await page.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));
  await choose('muscle');assert.equal(await selected(),'muscle');
  assert.equal(await page.evaluate(()=>WorkoutPreferences.get().appIcon),'muscle');
  await page.reload();await ready();await open();assert.equal(await selected(),'muscle');
  await page.locator('[data-setting=theme]').selectOption('typewriter');assert.equal(await selected(),'muscle');
  await page.locator('[data-reset-section=style]').click();assert.equal(await selected(),'muscle');
  const index=()=>page.locator('.settings-page [data-action=settings-back]').click();
  await index();await page.locator('[data-section=accessibility]').click();
  await setSize(page.locator('[data-setting=textSize]'),120);
  await index();await page.locator('[data-section=display]').click();
  for(const width of [320,390,430,960]){
   await page.setViewportSize({width,height:900});await page.locator('.app-icon-gallery').scrollIntoViewIfNeeded();
   const bounds=await page.locator('.app-icon-gallery').evaluate(element=>{const r=element.getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth};});
   assert(bounds.left>=0&&bounds.right<=bounds.width+1);
   for(const card of await page.locator('.app-icon-card').all()){const box=await card.boundingBox();assert(box.width>=44&&box.height>=44);}
   await page.screenshot({path:path.join(evidence,'gallery-'+width+'.png')});
  }
  await page.setViewportSize({width:390,height:844});await page.locator('.app-icon-instructions summary').click();
  const setup=await page.locator('#app-icon-setup-link').inputValue();assert.equal(new URL(setup).searchParams.get('icon'),'muscle');assert.equal(new URL(setup).searchParams.get('space'),'/');
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copiedIconLink=text;}}}));
  await page.locator('[data-action=app-icon-copy]').click();assert.equal(await page.evaluate(()=>window.copiedIconLink),setup);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Unavailable');}}}));
  await page.locator('[data-action=app-icon-copy]').click();assert(await page.locator('#app-icon-setup-link').evaluate(element=>document.activeElement===element&&element.selectionEnd===element.value.length));
  const popupPromise=context.waitForEvent('page');await page.getByRole('link',{name:'Open setup page',exact:true}).click();const popup=await popupPromise;await popup.waitForLoadState();
  assert.equal(await popup.title(),'Workout');assert.match(await popup.locator('link[rel=apple-touch-icon]').getAttribute('href'),/\/app-icons\/v3\/muscle-192\.png$/);assert(await popup.getByRole('heading',{name:'Add this icon in Safari'}).isVisible());
  const manifest=await (await context.request.get(base+await popup.locator('link[rel=manifest]').getAttribute('href'))).json();
  assert.equal(manifest.id,'/');assert.equal(manifest.start_url,'/?appIcon=muscle');await popup.screenshot({path:path.join(evidence,'safari-setup.png')});await popup.close();
  await context.setOffline(true);await page.reload();await ready();await open();assert.equal(await selected(),'muscle');await choose('dumbbell');
  assert(await page.locator('.app-icon-card img').evaluateAll(images=>images.every(image=>image.complete&&image.naturalWidth>0)));
  await page.reload();await ready();await open();assert.equal(await selected(),'dumbbell');
  await page.locator('[data-reset-section=app-icon]').click();assert.equal(await selected(),'original');assert.equal(await page.evaluate(()=>WorkoutPreferences.get().textSize),120);
  await context.setOffline(false);
  assert.equal(await page.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),before);assert.equal(mutations,0);
  const account=await context.newPage();await account.goto(base+'/space/test/3/?appIcon=muscle#dashboard');await account.waitForFunction(()=>WorkoutStore.getState().initialized);
  assert.equal(await account.evaluate(()=>WorkoutPreferences.get().appIcon),'muscle');assert.equal(new URL(account.url()).pathname,'/space/test/3/');assert.equal(new URL(account.url()).search,'');
  const accountLink=await account.evaluate(()=>WorkoutAppIcons.setupURL('dumbbell'));assert.equal(new URL(accountLink).searchParams.get('space'),'/space/test/3/');
  assert(!accountLink.includes('access'));assert.equal(await page.evaluate(()=>WorkoutPreferences.get().appIcon),'original');
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,mutations,errors,evidence,checks:'selection, preview, theme/reset independence, reload/offline, clipboard fallback, installation metadata, account-scoped launch, four widths'}));
 }finally{if(browser)await browser.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
