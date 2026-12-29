const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'template-widgets-'));
  const server = spawn('python3', ['-B', 'server.py', '--port', '0', '--db', path.join(dir, 'qa.db')]);
  let browser;
  try {
    const [line] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Disposable server failed'); })]);
    const url = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const context = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      if (!localStorage.getItem('workout.basicAnalytics')) localStorage.setItem('workout.basicAnalytics',JSON.stringify({mappingSource:'recorded'}));
      if (!localStorage.getItem('workout.settings')) localStorage.setItem('workout.settings', JSON.stringify({
        navigationVersion:2, workspaceStart:'templates', weeklyExpanded:true, templatesExpanded:true, coreAnalytics:true,
        coreDashboard:true, theme:'graphite', scheme:'dark'
      }));
    });
    await page.goto(url);
    await page.waitForFunction(() => window.WorkoutStore?.getState().initialized && navigator.serviceWorker.controller);
    await page.evaluate(async () => {
      const id = WorkoutPresetCatalogue.starter.id;
      await WorkoutStore.saveBatch(WorkoutSplitLibrary.prepare(id, WorkoutStore.getState()));
      const exercise = WorkoutStore.getState().exercises.find(e => e.measurement==='weight_reps');
      const now = new Date().toISOString();
      const sets = ['direct','indirect'].map((volume,i) => ({
        id:'set-'+i,type:'normal',weight:20,reps:8,completed:true,effort:{scale:'rpe',value:i?4:8},
        muscle_attribution:{catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.1.0',source:'manual',
          roles:[{target_id:'muscle.biceps_brachii',role:i?'assisting':'direct',volume}]}
      }));
      await WorkoutStore.save('session',{id:'role-example',name:'Role example',status:'completed',started_at:now,ended_at:now,
        exercises:[{...exercise,id:'example-instance',exercise_id:exercise.id,sets}]});
      await WorkoutStore.sync();
    });
    const widget = page.locator('[data-library-week]').first();
    const monday = widget.locator('.focus-day').first();
    await monday.waitFor();
    assert.equal(await widget.locator('.focus-day').count(), 7);
    assert.equal(await widget.locator('.focus-day-preview').isVisible(), false);
    await monday.click();
    assert(await widget.locator('.focus-day-preview').isVisible());
    await monday.click();
    assert.equal(await widget.locator('.focus-day-preview').isVisible(), false);
    assert.equal(await page.getByRole('button',{name:/View plan|Add day templates to My Templates/}).count(), 0);
    const tile = page.locator('.home-template-section .template-card').first();
    assert.equal(await tile.evaluate(e => getComputedStyle(e).borderTopWidth), '0px');
    assert.equal(await tile.evaluate(e => getComputedStyle(e).backgroundColor), await widget.evaluate(e => getComputedStyle(e.closest('.dashboard-module')).backgroundColor));
    await page.locator('[data-training-trigger][tabindex="0"]').click();
    await page.locator('.training-view-option[data-view="core-analytics"]').click();
    const main = page.locator('.basic-main');
    const role = main.getByRole('combobox', {name:'Set contribution'});
    const period = main.getByRole('combobox', {name:'Muscle distribution period'});
    assert.equal(await role.inputValue(), 'mixed');
    assert.equal(await main.locator('[data-basic-settings], [data-basic-explain]').count(), 0);
    assert.equal(await main.locator('.basic-volume-key').innerText(), 'Sets');
    await period.selectOption('7');
    const arms=main.locator('.basic-dot.volume title').first();
    assert.equal(await arms.textContent(),'Arms: 1.5 set equivalents');
    await role.selectOption('direct');
    assert.equal(await arms.textContent(),'Arms: 1 set equivalents');
    await main.getByRole('button', {name:'Effort'}).click();
    assert.equal(await main.locator('polygon.effort').count(), 1);
    await role.selectOption('indirect');
    assert.equal(await arms.textContent(),'Arms: 0.5 set equivalents');
    assert.equal(await main.locator('.basic-dot.effort title').first().textContent(),'Arms: 4 / 10 effort');
    const readout=main.locator('.basic-region-detail');
    const inspectArms=main.getByRole('button',{name:'Inspect Arms',exact:true});
    const overlay=main.locator('polygon.effort');
    assert.deepEqual(await overlay.evaluate(el=>{
      const style=getComputedStyle(el);return [style.fill,style.strokeDasharray!=='none'];
    }),['none',true]);
    assert.equal(await main.locator('.basic-volume-key').evaluate(el=>getComputedStyle(el).borderTopWidth),'0px');
    assert.equal(await readout.count(),0);
    await inspectArms.locator('text').click();
    assert.equal(await page.locator('#basic-chart-dialog').count(),0);
    assert.equal(await inspectArms.getAttribute('aria-pressed'),'true');
    assert.equal(await main.locator('.basic-inspected-point').count(),1);
    assert.equal(await readout.innerText(),'Arms · 0.5 sets · 4/10 effort');
    await role.selectOption('mixed');
    assert.equal(await readout.innerText(),'Arms · 1.5 sets · 6/10 effort');
    await main.getByRole('button',{name:'Effort',exact:true}).click();
    assert.equal(await overlay.count(),0);
    assert.equal(await readout.innerText(),'Arms · 1.5 sets · 6/10 effort');
    await main.getByRole('button',{name:'Effort',exact:true}).click();
    const inspectBack=main.getByRole('button',{name:'Inspect Back',exact:true});
    await inspectBack.press('Space');
    assert.equal(await readout.innerText(),'Back · 0 sets · No logged effort');
    await inspectBack.press('Enter');
    assert.equal(await readout.count(),0);
    // Hit the plotted Arms point, independently of the text label.
    const point=await main.locator('.basic-dot.volume').first().boundingBox();
    await page.mouse.click(point.x+point.width/2,point.y+point.height/2);
    assert.equal(await inspectArms.getAttribute('aria-pressed'),'true');
    await role.selectOption('indirect');
    await readout.click();
    const details=page.locator('#basic-chart-dialog');
    assert.equal(await details.locator('[data-basic-explain="muscle-group.biceps"]').first().textContent(),'0.5');
    await details.getByRole('button',{name:'Close chart',exact:true}).click();
    assert(await readout.evaluate(el=>document.activeElement===el));
    for (const scheme of ['light','dark']) {
      await page.evaluate(scheme => WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120}), scheme);
      for (const width of [320,390,430]) {
        await page.setViewportSize({width,height:844});
        const header = await main.locator('header').boundingBox();
        const time = await period.boundingBox();
        const type = await role.boundingBox();
        const layers = await main.locator('.basic-layers').boundingBox();
        assert(time.x >= header.x && Math.abs(time.x + time.width - header.x - header.width) < 2);
        assert(type.x + type.width <= layers.x && Math.abs(type.y - layers.y) < 4);
        assert(await readout.evaluate(el=>{
          const b=el.getBoundingClientRect(),card=el.closest('.dashboard-module').getBoundingClientRect();
          return b.height>=44 && b.left>=card.left && b.right<=card.right+1 && b.bottom<=card.bottom+1;
        }));
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
    }
    if(process.env.QA_SCREENSHOT) await main.screenshot({path:process.env.QA_SCREENSHOT});
    await page.evaluate(() => {
      const settings=JSON.parse(localStorage.getItem('workout.settings'));
      localStorage.setItem('workout.settings',JSON.stringify({...settings,workspaceStart:'core-analytics'}));
    });
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => window.WorkoutStore?.getState().initialized);
    assert.equal(await role.inputValue(), 'indirect');
    assert.equal(await period.inputValue(), '7');
    assert.equal(await readout.count(),0);
    await inspectArms.press('Enter');
    assert.equal(await readout.innerText(),'Arms · 0.5 sets · 4/10 effort');
    await readout.press('Enter');
    assert.equal(await details.locator('[data-basic-explain="muscle-group.biceps"]').first().textContent(),'0.5');
    assert.deepEqual(errors, []);
    console.log('PASS inline week, template surfaces, distribution controls, mobile layout and offline choices');
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(e => {console.error(e); process.exitCode=1;});
