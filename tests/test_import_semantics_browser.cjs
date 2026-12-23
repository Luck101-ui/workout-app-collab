const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
// Use a disposable backup containing the reviewed reference import, never a live profile.
const source=process.env.IMPORT_SEMANTICS_DB;
if(!source)throw Error('Supply IMPORT_SEMANTICS_DB with a disposable reviewed fixture');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/import-semantics-browser-');
 execFileSync('python3',['-B','-c','import sqlite3,sys\nwith sqlite3.connect("file:"+sys.argv[1]+"?mode=ro",uri=True) as a,sqlite3.connect(sys.argv[2]) as b:a.backup(b)',source,dir+'/qa.sqlite3']);
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18774','--db',dir+'/qa.sqlite3'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<60;i++){try{if((await fetch('http://127.0.0.1:18774/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const ctx=await browser.newContext({viewport:{width:390,height:750},isMobile:true,hasTouch:true,reducedMotion:'reduce'});p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const act=a=>p.locator(`[data-import-action="${a}"]`),field=a=>p.locator(`[data-import-field="${a}"]`),ready=()=>p.waitForFunction(()=>!document.querySelector('.history-import-ui [role=status]'));
  async function advanced(){const d=p.locator('.import-advanced');if(await d.getAttribute('open')===null)await d.locator(':scope > summary').click();}
  async function settings(){await p.locator('[data-action=settings]').click();await p.locator('[data-action=settings-section][data-section=import-export]').click();}
  async function search(name){await p.locator('[data-import-search]').fill(name);}
  await p.goto('http://127.0.0.1:18774');await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  const before=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));
  await settings();assert.match(await p.locator('.import-batch').innerText(),/6 names to match.*13 value checks/);
  await act('open-batch').click();await ready();assert.equal(await p.locator('.import-advanced').getAttribute('open'),null);assert.equal(await act('save').count(),0);
  assert.match(await act('exercises').innerText(),/6 names to match.*13 value checks.*124 total/);
  for(const scheme of ['light','dark']){await p.evaluate(s=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:s,textSize:100}),scheme);await p.screenshot({path:dir+'/summary-'+scheme+'.png'});}
  await act('exercises').click();assert.equal(await act('exercise').count(),19);
  assert.match(await act('exercise').filter({hasText:'Chest Dip'}).innerText(),/Matched · check recorded value/);
  assert.match(await act('exercise').filter({hasText:'Deltoid Fly'}).innerText(),/Needs movement clarification/);
  await p.screenshot({path:dir+'/review-list.png'});
  await act('exercise').filter({hasText:'Chest Dip'}).click();assert.equal(await field('target_id').inputValue(),'ex-dip');assert(await p.locator('.import-attention').isVisible());
  await p.screenshot({path:dir+'/chest-dip.png'});await advanced();assert.match(await field('variant_note').inputValue(),/chest/i);assert.equal(await field('comparison').isChecked(),false);
  await field('weight_mode').selectOption('bodyweight_only');await act('exercises').click();assert.equal(await act('exercise').count(),18);assert.equal(await act('exercise').filter({hasText:'Chest Dip'}).count(),0);
  await p.locator('[data-import-pending]').uncheck();await search('Chest Dip');await p.locator('[data-import-action=exercise][data-name="Chest Dip"]').click();await advanced();await field('weight_mode').selectOption('unknown');await act('exercises').click();await p.locator('[data-import-pending]').check();assert.equal(await act('exercise').count(),19);
  await p.locator('[data-import-pending]').uncheck();await search('Cable Iso');assert.equal(await act('exercise').count(),1);assert.match(await act('exercise').innerText(),/Matched to library/);await act('exercise').click();assert.equal(await field('target_id').inputValue(),'ex-lat-pulldown');await advanced();assert.equal(await field('laterality').inputValue(),'unspecified');assert.match(await field('variant_note').inputValue(),/ISO/i);await p.screenshot({path:dir+'/cable-iso.png'});
  for(const [width,height,size] of [[320,568,120],[390,750,100],[430,932,120],[844,390,120]]){await p.setViewportSize({width,height});await p.evaluate(textSize=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize}),size);assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));}
  await act('exercises').click();await p.locator('[data-import-pending]').check();await act('back').click();await act('check').click();await ready();assert(await act('save').isVisible());assert.match(await act('exercises').innerText(),/6 names to match.*13 value checks/);
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),before);
  // Last saved review and its separate value checks survive an offline reload.
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await ctx.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await settings();await act('open-batch').click();await ready();assert.match(await act('exercises').innerText(),/6 names to match.*13 value checks/);await act('exercises').click();assert.equal(await act('exercise').count(),19);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,evidence:dir,checks:['736-workout reviewed fixture','6 identity/13 value split','bodyweight confirmation clears value flag','unknown restores flag','ISO equipment preserved without single-arm inference','no saved data changes before Save','offline saved review','320–430 portrait and landscape at 120% text']}));
 }catch(e){if(p){await p.screenshot({path:dir+'/failure.png'}).catch(()=>{});console.error((await p.locator('body').innerText()).slice(-4500));}throw e;}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
