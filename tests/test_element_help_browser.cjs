const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/element-help-qa-');
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18771','--db',dir+'/qa.db']);server.stderr.on('data',()=>{});
 let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'}),p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings')){localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'templates',coreDashboard:true,templates:true,coreAnalytics:true,anatomy:true,programming:true}));localStorage.setItem('workout.analyticsBeta','true')}});
  await p.goto('http://127.0.0.1:18771');await p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&navigator.serviceWorker.controller);
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','plans','phases','exercises'].map(k=>WorkoutStore.getState()[k]))),before=await records();
  const prefs=()=>p.evaluate(()=>JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k])=>k!=='workout.clientId'))));
  let writes=0;p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes++});
  const help=p.locator('#element-help-dialog'),closeHelp=()=>p.locator('[data-help-close]').first().click();
  const bulb=()=>p.locator('#modal-root [data-action=screen-help]').count().then(n=>n?p.locator('#modal-root [data-action=screen-help]'):p.locator('#app [data-action=screen-help]').first());
  const on=async()=>{if(!await p.evaluate(()=>WorkoutElementHelp.isActive()))await(await bulb()).click();};
  const off=async()=>{if(await help.isVisible())await closeHelp();if(await p.evaluate(()=>WorkoutElementHelp.isActive()))await p.locator('[data-help-done]').click();};
  const explain=async(locator,match,{touch=false,key=false}={})=>{const old=await prefs();if(key){await locator.focus();await p.keyboard.press('Space');}else if(touch)await locator.tap();else await locator.click();await help.waitFor();assert.match(await help.innerText(),match);assert.equal(await prefs(),old);await closeHelp();assert(await p.evaluate(()=>WorkoutElementHelp.isActive()));};
  await on();assert(await p.locator('[data-action=start-empty]').getAttribute('data-help-target')!==null);await explain(p.locator('[data-action=start-empty]'),/New workout/);assert.equal(await p.locator('.editor-header').count(),0);
  // Navigation is deliberately exempt and new-screen controls are decorated.
  await p.locator('.bottom-nav [data-tab=exercises]').click();assert(await p.evaluate(()=>WorkoutElementHelp.isActive()));assert.equal(await p.locator('.bottom-nav [data-help-target]').count(),0);
  const search=p.locator('#app input[type=search]').first();await search.tap();assert(!await help.isVisible());assert.equal(await search.getAttribute('data-help-target'),null);assert.equal(await search.inputValue(),'');await off();
  await p.getByRole('button',{name:'Settings',exact:true}).click();await p.locator('[data-section=layout]').click();await p.screenshot({path:'/tmp/element-help-interface.png'});
  assert.equal(await p.locator('.settings-purpose').count(),0);assert.equal(await p.locator('.setting-toggle small').count(),0);
  const scroll=p.locator('.settings-page .sheet-content');await scroll.evaluate(e=>e.scrollTop=20);const y=await scroll.evaluate(e=>e.scrollTop);
  await on();await p.screenshot({path:'/tmp/element-help-highlights.png'});await explain(p.locator('[data-setting=density]'),/Comfortable.*Compact/,{touch:true});assert.equal(await scroll.evaluate(e=>e.scrollTop),y);
  const previews=p.locator('[data-setting=previews]'),checked=await previews.isChecked();await explain(previews,/exercise list preview/);assert.equal(await previews.isChecked(),checked);
  await explain(p.locator('[data-setting=setupSummary]').locator('..').locator('..'),/Equipment setup summaries/,{key:true});
  // Clicking disabled buttons is explained via pointer events, without enabling them.
  const disabled=p.locator('[data-action=settings-bottom-move]:disabled').first();await disabled.scrollIntoViewIfNeeded();await disabled.dispatchEvent('pointerdown',{pointerId:1,clientX:10,clientY:10});await disabled.dispatchEvent('pointerup',{pointerId:1,clientX:10,clientY:10});await help.waitFor();assert.match(await help.innerText(),/Availability/);await closeHelp();assert(await disabled.isDisabled());
  await p.locator('[data-help-overview]').click();assert.match(await help.innerText(),/Interface|Arrange navigation/);await closeHelp();
  await p.locator('[data-action=settings-back]').click();assert(await p.evaluate(()=>WorkoutElementHelp.isActive()));await explain(p.locator('[data-section=tracking]'),/Set Options/);assert.equal(await p.locator('.settings-page').getAttribute('aria-label'),'Settings');await off();
  await p.locator('[data-section=tracking]').click();await on();for(const key of ['unitSystem','rpeEnabled','rirEnabled','warmupEnabled','tempoEnabled','effortScale','restTimer'])await explain(p.locator(`[data-setting=${key}]`),/What it does/);
  await p.locator('[data-setting=tempoEnabled]').click();await p.screenshot({path:'/tmp/element-help-explanation.png'});await p.keyboard.press('Escape');assert(await p.evaluate(()=>WorkoutElementHelp.isActive()));assert.equal(await p.locator('.settings-page').getAttribute('aria-label'),'Set Options');await p.keyboard.press('Escape');assert(!await p.evaluate(()=>WorkoutElementHelp.isActive()));assert.equal(await p.locator('.settings-page').getAttribute('aria-label'),'Set Options');
  // Normal controls work again after help ends.
  const tempo=p.locator('[data-setting=tempoEnabled]'),was=await tempo.isChecked();await tempo.click();assert.notEqual(await tempo.isChecked(),was);await tempo.click();assert.equal(await tempo.isChecked(),was);
  await p.locator('[data-action=settings-back]').click();await p.locator('[data-section=feature-anatomy]').click();await on();const lighting=p.locator('[data-setting=anatomyLighting]');await lighting.scrollIntoViewIfNeeded();await explain(lighting,/lighting|illumination/i);await lighting.focus();const saved=await prefs();await p.keyboard.press('ArrowRight');await help.waitFor();assert.equal(await prefs(),saved);await closeHelp();await off();await p.locator('[data-action=settings-close]').click();
  // Analytics get interpretation and limitations, rather than a generic action label.
  await p.locator('.bottom-nav [data-tab=start]').click();await p.evaluate(()=>WorkoutPlanningUI.setView('core-analytics'));await on();await explain(p.locator('.basic-radar'),/set equivalents[\s\S]*average effort[\s\S]*overlap/i);await explain(p.locator('[data-basic-layer=effort]'),/0–10/);assert.equal(await p.locator('[data-basic-period]').getAttribute('data-help-target'),null);await explain(p.locator('.basic-volume-key'),/set equivalents/);
  await explain(p.locator('.weekly-workout-chart svg'),/Perth time/);await p.screenshot({path:'/tmp/element-help-analytics.png'});await off();
  await p.locator('[data-basic-settings=main]').click();await p.locator('#basic-chart-dialog').waitFor();await p.locator('#basic-chart-dialog [data-action=screen-help]').click();await explain(p.locator('[data-basic-mapping-source]'),/Neither choice rewrites workouts/);assert(await p.locator('#basic-chart-dialog').isVisible());await p.keyboard.press('Escape');await p.locator('[data-basic-dismiss]').click();
  // Preserve an unfinished form while a separate explanation opens and closes.
  await p.locator('.bottom-nav [data-tab=exercises]').click();await p.locator('[data-search=library]').fill('QA missing exercise xyz');await p.locator('[data-action=new-exercise]').first().click();await p.locator('#exercise-form [name=name]').fill('Unsaved help check');await on();await p.locator('#exercise-form [name=name]').tap();assert(!await help.isVisible());assert.equal(await p.locator('#exercise-form [name=name]').inputValue(),'Unsaved help check');await p.locator('[data-help-overview]').click();await help.waitFor();await closeHelp();assert(await p.locator('#exercise-form').isVisible());await off();await p.locator('[data-action=close-modal]').click();
  // Every settings section keeps a help entry, concise controls and usable widths.
  for(const width of [320,390,430,960]){await p.setViewportSize({width,height:740});await p.getByRole('button',{name:'Settings',exact:true}).click();for(const section of ['display','accessibility','defaults','layout','privacy','feature-templates','feature-coreAnalytics','groups','discover','import-export']){
   await p.locator(`[data-section="${section}"]`).click();await on();assert.equal(await p.locator('.settings-page [data-action=screen-help]').count(),1);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   const controls=p.locator('.settings-page [data-setting]');for(const el of await controls.all()){const description=await el.evaluate(e=>WorkoutElementHelp.describe(e));assert(!description.sections[0][1].startsWith('Change this preference'),`Unauthored setting: ${await el.getAttribute('data-setting')}`);}
   await off();await p.locator('[data-action=settings-back]').click();
  }await p.locator('[data-action=settings-close]').click();}
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert(!await p.evaluate(()=>WorkoutElementHelp.isActive()));await on();await explain(p.locator('[data-action=start-empty]').first(),/New workout/);await off();
  assert.equal(await records(),before);assert.equal(writes,0);assert.deepEqual(errors,[]);
  console.log('PASS tap/touch/keyboard interception, disabled controls, inputs/ranges/selects, data/prefs preservation, bottom navigation, nested chart dialogs, unfinished forms, compact settings, authored setting coverage, 320–960px, offline.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
