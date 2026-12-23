const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/bottom-order-'),output='/tmp/workout-bottom-order';fs.mkdirSync(output,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18745','--db',dir+'/qa.db']);let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',no)});server.stderr.on('data',()=>{});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:700},reducedMotion:'reduce'}),page=await context.newPage(),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));context.on('request',r=>{if(r.url().includes('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.url())});
  const ready=async()=>{await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&document.querySelector('.bottom-nav')&&navigator.serviceWorker.controller);await page.locator('.bottom-nav').waitFor({state:'visible'});};
  const tabs=()=>page.locator('.bottom-nav [data-tab]').evaluateAll(es=>es.map(e=>e.dataset.tab));
  const rows=()=>page.locator('[data-bottom-tab-key]').evaluateAll(es=>es.map(e=>e.dataset.bottomTabKey));
  const workspace=()=>page.locator('.planner-nav [data-view]').evaluateAll(es=>es.map(e=>e.dataset.view));
  const saved=()=>page.evaluate(()=>WorkoutPreferences.get().bottomTabOrder);
  const snapshot=()=>page.evaluate(()=>JSON.stringify(['sessions','exercises','templates','weekly_plans'].map(k=>WorkoutStore.getState()[k])));
  const settings=async(section='layout')=>{await page.getByRole('button',{name:'Settings',exact:true}).click();await page.locator(`[data-section="${section}"]`).click()};
  const close=()=>page.locator('[data-action="settings-close"]').click();
  const move=(key,dir)=>page.locator(`[data-bottom-tab-key="${key}"] [data-direction="${dir}"]`);
  const reset=()=>page.getByRole('button',{name:'Use default order',exact:true}).click();
  const groups=async(on)=>{await settings('groups');await page.locator('[data-groups-enabled]').setChecked(on);await close()};
  const discover=async(on)=>{await settings('discover');await page.getByRole('switch',{name:'Enable Discover',exact:true}).setChecked(on);await close()};
  const place=async(value)=>{await settings('discover');await page.locator('[data-setting="discoverPlacement"]').selectOption(value);await close()};
  const defaults=['history','exercises','start','groups','discover'];
  await page.goto('http://127.0.0.1:18745/');await ready();const before=await snapshot(),trainingOrder=await workspace();
  assert.deepEqual(await tabs(),defaults);assert.equal(await saved(),null);
  assert.match(await page.locator('[data-tab="start"] svg').innerHTML(),/M12 5v14M5 12h14/);
  await page.getByRole('button',{name:'Settings',exact:true}).click();await page.locator('#settings-search').fill('bottom tabs');assert(await page.locator('[data-section="layout"]').isVisible());await page.locator('[data-section="layout"]').click();assert.deepEqual(await rows(),defaults);
  assert(await move('history',-1).isDisabled());assert(await move('discover',1).isDisabled());assert(await page.getByRole('button',{name:'Use default order',exact:true}).isDisabled());
  await page.screenshot({path:output+'/default-settings.png'});await close();
  // Default positioning adapts to both four-tab combinations, three tabs, and Discover in Training.
  await discover(false);assert.deepEqual(await tabs(),['history','start','exercises','groups']);
  await groups(false);assert.deepEqual(await tabs(),['history','start','exercises']);
  await discover(true);assert.deepEqual(await tabs(),['history','start','exercises','discover']);
  await groups(true);assert.deepEqual(await tabs(),defaults);
  await place('training');assert.deepEqual(await tabs(),['history','start','exercises','groups']);assert.equal(await page.locator('[data-view="discover"]').count(),1);
  await place('bottom');assert.deepEqual(await tabs(),defaults);assert.equal(await saved(),null);
  // Bottom ordering is independent of the Training workspace and launch preferences.
  await settings();await page.locator('[data-workspace-key="templates"] [data-direction="-1"]').click();const changedWorkspace=await workspace();assert.notDeepEqual(changedWorkspace,trainingOrder);assert.deepEqual(await tabs(),defaults);
  await close();await settings('defaults');await page.locator('[data-setting="startTab"]').selectOption('exercises');await close();await settings();
  await move('start',-1).click();assert.deepEqual(await rows(),['history','start','exercises','groups','discover']);
  await move('start',-1).focus();await page.keyboard.press('Enter');assert.deepEqual(await tabs(),['start','history','exercises','groups','discover']);assert(await move('start',-1).isDisabled());assert(await move('start',1).evaluate(e=>e===document.activeElement));
  assert.deepEqual(await workspace(),changedWorkspace);await close();await page.reload();await ready();assert.equal(await page.locator('[aria-current="page"]').getAttribute('data-tab'),'exercises');assert.deepEqual(await tabs(),['start','history','exercises','groups','discover']);
  await page.locator('[data-tab="start"]').click();assert.deepEqual(await workspace(),changedWorkspace);
  // Hidden destinations retain their custom slot; moves cross hidden gaps in one click.
  await discover(false);await groups(false);assert.deepEqual(await tabs(),['start','history','exercises']);
  await settings();await move('exercises',-1).click();await move('exercises',-1).click();assert.deepEqual(await rows(),['exercises','start','history']);await close();
  await groups(true);await discover(true);const custom=['exercises','start','history','groups','discover'];assert.deepEqual(await tabs(),custom);
  await place('training');await place('bottom');assert.deepEqual(await tabs(),custom);
  await groups(false);await settings();await move('discover',-1).click();assert.deepEqual(await rows(),['exercises','start','discover','history']);await close();await groups(true);assert.deepEqual(await tabs(),['exercises','start','discover','groups','history']);
  // The local default-order reset does not reset workspace order, launch choice, placement or visibility.
  await settings();await reset();assert.deepEqual(await tabs(),defaults);assert.deepEqual(await workspace(),changedWorkspace);assert.equal(await page.evaluate(()=>WorkoutPreferences.get().startTab),'exercises');await close();
  await groups(false);await place('training');await settings();await move('start',-1).click();await reset();await close();assert.deepEqual(await tabs(),['history','start','exercises']);assert.equal(await page.evaluate(()=>WorkoutPreferences.get().discoverPlacement),'training');assert.equal(await page.evaluate(()=>WorkoutGroupsUI.enabled()),false);
  await place('bottom');await groups(true);
  // Older and corrupted preferences recover; partial valid custom orders are completed without duplicates.
  for(const value of [null,'start',[],['invalid','invalid'],{start:0}]){await page.evaluate(value=>{localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),bottomTabOrder:value}));},value);await page.reload();await ready();assert.deepEqual(await tabs(),defaults);assert.equal(await saved(),null);}
  await page.evaluate(()=>{const p=WorkoutPreferences.get();delete p.bottomTabOrder;localStorage.setItem('workout.settings',JSON.stringify(p))});await page.reload();await ready();assert.deepEqual(await tabs(),defaults);
  await page.evaluate(()=>localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),bottomTabOrder:['discover','invalid','discover','start']})));await page.reload();await ready();assert.deepEqual(await tabs(),['discover','start','history','exercises','groups']);assert.equal(new Set(await saved()).size,5);
  // Offline edits/reloads and full Interface reset use the same behavior.
  await context.setOffline(true);await settings();await move('groups',-1).click();const offlineOrder=await tabs();await close();await page.reload();await ready();assert.deepEqual(await tabs(),offlineOrder);await settings();await reset();await close();await page.reload();await ready();assert.deepEqual(await tabs(),defaults);
  await settings();await move('start',1).click();await page.locator('[data-action="settings-reset"]').click();assert.equal(await saved(),null);assert.deepEqual(await tabs(),defaults);await close();await context.setOffline(false);
  // Match the existing arrow controls and keep the list/bar usable on small phones and large type.
  for(const width of [320,390,430,960]){
   await page.setViewportSize({width,height:700});await page.evaluate(()=>{const p=WorkoutPreferences.get();localStorage.setItem('workout.settings',JSON.stringify({...p,theme:'typewriter',scheme:'light',textSize:120}))});await page.reload();await ready();
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
   const geometry=await page.locator('.bottom-nav [data-tab]').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,w:r.width,h:r.height,label:e.querySelector('span').getBoundingClientRect().width}}));
   assert(geometry.every(e=>e.w>=44&&e.h>=44&&e.label<=e.w),JSON.stringify({width,geometry}));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await settings();assert.deepEqual(await rows(),defaults);const bounds=await page.locator('.bottom-tab-order button').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right,w:r.width,h:r.height}}));assert(bounds.every(e=>e.x>=0&&e.right<=width&&e.w>=44&&e.h>=44));assert(await page.evaluate(()=>document.querySelector('.sheet-content').scrollWidth<=document.querySelector('.sheet-content').clientWidth));
   if(width===320)await page.screenshot({path:output+'/narrow-settings.png'});await close();if(width===390)await page.screenshot({path:output+'/default-bar.png'});
  }
  assert.equal(await snapshot(),before);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log('PASS bottom-tab defaults (3/4/5), custom order/keyboard/focus, hidden-slot retention, independent Training/launch settings, malformed/legacy preferences, both resets, offline persistence, 320–960px large-text layout, unchanged records and zero API writes/errors');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
