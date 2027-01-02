/* Exercise both Training entry points and local matching with disposable records. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {once} = require('node:events');
const {spawn} = require('node:child_process');
const {chromium} = require('playwright');

(async () => {
 const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'training-goals-'));
 const server = spawn('python3',['-B','server.py','--port','19362','--db',path.join(tmp,'sample.db')]);
 let browser;
 try {
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server did not start');})]);
  browser = await chromium.launch({channel:'chrome'});
  const context = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({
   coreDashboard:true,navigationVersion:2,workspaceStart:'dashboard',coreGoals:false,templates:true,coreAnalytics:true,
   dashboard:{version:1,modules:['start-workout'],starterPresetsVersion:1}
  }));});
  await page.goto('http://127.0.0.1:19362');
  await page.waitForFunction(()=>window.WorkoutGroupsStore?.get()&&navigator.serviceWorker.controller);
  const action = name=>page.locator('[data-action="'+name+'"]');
  const title=page.locator('[data-training-trigger][tabindex="0"]');
  const switchTo=async key=>{
   await title.click();
   await page.locator('[data-action=training-view][data-view="'+key+'"]').click();
  };
  assert.equal(await page.getByRole('group',{name:'Training sections'}).count(),0);
  await title.click();
  await page.locator('[data-action=training-view][data-view=goals]').click();
  await page.getByRole('heading',{name:'Goals',exact:true}).waitFor();
  assert.equal(await action('goal-manager-back').count(),0);
  assert.equal(await page.evaluate(()=>WorkoutPlanningUI.getView()),'goals');
  assert(await page.getByRole('button',{name:'Add goal',exact:true}).isVisible());
  await title.click();
  assert.equal(await page.locator('[data-view=goals][aria-current=page]').count(),1);
  await page.locator('[data-action=training-view][data-view=templates]').click();
  await page.locator('.training-title').getByText('Templates').waitFor();
  await switchTo('core-analytics');
  await page.locator('.training-title').getByText('Basic Analytics').waitFor();
  await switchTo('goals');
  await page.locator('[data-tab=history]').click();
  await page.locator('[data-tab=start]').click();
  await page.getByText('What are you working towards?').waitFor();
  assert.equal(await page.getByRole('switch',{name:'Use goals for program matching'}).isChecked(),false);
  // Confirmed goals go through the same transaction used by the goal editor.
  const second = await page.evaluate(async()=>{
   const save = (title,intent)=>WorkoutGroupsStore.command('goal-save',{title,intent,kind:'direction',startDay:'2027-01-01'});
   await save('Build muscle','muscle');
   return save('Stay consistent','fitness');
  });
  await page.locator('.training-goal-row').first().waitFor();
  assert.match(await page.locator('.training-goal-row').first().innerText(),/Build muscle/);
  await page.locator('[data-action=groups-goal-open][data-id="'+second+'"]').click();
  await action('groups-goal-primary').click();
  await page.getByRole('button',{name:'All goals',exact:true}).click();
  assert.match(await page.locator('.training-goal-row').first().innerText(),/Stay consistent/);
  const toggle=page.getByRole('switch',{name:'Use goals for program matching'});
  await toggle.check();
  const days=page.locator('[data-goal-limit=days]');
  await days.selectOption('2');
  await page.getByText('No catalogue program matches these goals and limits.').waitFor();
  await days.selectOption('3');
  await page.locator('[data-goal-limit=equipment]').selectOption('db');
  await page.getByText('No catalogue program matches these goals and limits.').waitFor();
  await page.locator('[data-goal-limit=equipment]').selectOption('cable');
  await page.locator('[data-goal-limit=minutes]').selectOption('20');
  await page.getByText('No catalogue program matches these goals and limits.').waitFor();
  await page.locator('[data-goal-limit=minutes]').selectOption('90');
  await action('groups-goal-match-preview').click();
  await page.getByRole('dialog').waitFor();
  assert.equal(await page.evaluate(()=>WorkoutStore.getState().weekly_plans.length),0);
  await page.reload();
  await action('dashboard-edit').click();
  await action('dashboard-add-widget').click();
  await page.getByRole('searchbox',{name:'Search widgets'}).fill('Goals');
  await page.locator('[data-widget-preview-open=training-goals]').click();
  await page.locator('[data-action=dashboard-browser-add][data-widget=training-goals]').click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await action('dashboard-edit').click();
  const widget=page.locator('[data-dashboard-module=training-goals]');
  assert.match(await widget.getAttribute('class'),/dashboard-size-small/);
  assert.match(await widget.innerText(),/Stay consistent[\s\S]*2 active goals/);
  await context.setOffline(true);
  await page.reload();
  await widget.locator('button').click();
  assert.equal(await toggle.isChecked(),true);
  assert.equal(await days.inputValue(),'3');
  await toggle.uncheck();
  await action('groups-goal-match-preview').waitFor({state:'detached'});
  await switchTo('dashboard');
  await widget.waitFor();
  await page.evaluate(()=>localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),layoutEdition:1,appComplexity:'simple'})));
  await page.reload();
  await title.click();
  const options=page.locator('.title-view-menu [data-view]');
  assert.deepEqual(await options.evaluateAll(rows=>rows.map(row=>row.dataset.view)),['dashboard','goals']);
  await options.filter({hasText:'Goals'}).click();
  await page.getByRole('heading',{name:'Goals',exact:true}).waitFor();
  await switchTo('dashboard');
  await page.locator('[data-focused-training]').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Passed Training title menu, primary replacement, optional Small widget, consent, three program limits, preview without enrollment and offline persistence.');
 } finally {
  await browser?.close();
  server.kill();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
