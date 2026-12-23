const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{const dir=fs.mkdtempSync('/tmp/discover-qa-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18744','--db',dir+'/qa.db']);let browser;try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',no)});server.stderr.on('data',()=>{});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:700},reducedMotion:'reduce'}),page=await context.newPage(),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));context.on('request',r=>{if(r.url().includes('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.url())});
 page.setDefaultTimeout(7000);
 const loaded=()=>page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&document.querySelector('.bottom-nav')&&navigator.serviceWorker.controller);
 const settings=async(section='layout')=>{await page.getByRole('button',{name:'Settings',exact:true}).click();await page.locator(`[data-section="${section}"]`).click()};
 const close=()=>page.locator('[data-action="settings-close"]').click();
 const snapshot=()=>page.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().exercises,WorkoutStore.getState().templates,WorkoutStore.getState().weekly_plans]));
 await page.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({
   startTab:'discover',discoverEnabled:true,discoverPlacement:'training',bottomTabOrder:['discover','exercises','start'],
   navigationVersion:2,workspaceStart:'discover',workspaceOrder:['discover','templates','dashboard']
 }));});
 await page.goto('http://127.0.0.1:18744/#discover');await loaded();const before=await snapshot();
 assert.equal(await page.locator('[data-tab=discover],[data-view=discover],.discover-page').count(),0);
 assert.equal(await page.locator('.bottom-nav [aria-current=page]').getAttribute('data-tab'),'start');
 await settings('core-features');assert(!/Discover/i.test(await page.locator('#modal-root').innerText()));await close();
 await settings('defaults');assert.equal(await page.locator('[data-setting=startTab] option[value=discover]').count(),0);await close();
 await settings('display');assert.equal(await page.locator('[data-setting=discoverPlacement]').count(),0);await close();
 await page.locator('[data-training-trigger="large"]').click();
 await page.locator('[data-action="training-view"][data-view="templates"]').click();
 await page.locator('[data-action=weekly-add]').click();
 await page.locator('.library-browser-tabs [data-tab=browse]').click();
 assert(await page.locator('[data-library-item]').first().isVisible());
 await page.getByRole('combobox',{name:'Library type'}).selectOption('template');
 assert(await page.locator('[data-library-item]').first().isVisible());
 await page.keyboard.press('Escape');
 await page.locator('[data-tab=exercises]').click();await page.locator('[data-action=exercise-detail]').first().waitFor();
 assert.equal(await snapshot(),before);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
 console.log('Discover removed from existing profiles, navigation and Settings. Training fallback and the exercise library passed.');
 }finally{await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
