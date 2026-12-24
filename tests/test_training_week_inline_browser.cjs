/* Exercise the live dashboard entry point using a disposable week and profile. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright');

(async () => {
  const root = path.resolve(__dirname, '..');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'training-week-inline-'));
  const server = spawn('python3', ['-B', 'server.py', '--port', '18974', '--db', path.join(dir, 'qa.db')], {cwd: root});
  let browser;
  try {
    await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Fixture server exited'); })]);
    browser = await chromium.launch({executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      if (localStorage.getItem('workout.settings')) return;
      localStorage.setItem('workout.settings', JSON.stringify({
        navigationVersion:2, workspaceStart:'dashboard', coreDashboard:true, templates:true,
        theme:'graphite', scheme:'dark', motion:'reduce', anatomy:false, anatomyBackgroundLoad:false,
        dashboard:{version:1,modules:['training-week','start-workout'],starterPresetsVersion:1,focusPresetsVersion:1,
          widgetSettings:{'training-week':{day:3}}}
      }));
    });
    await page.goto('http://127.0.0.1:18974');
    await page.waitForFunction(() => window.WorkoutStore?.getState().initialized && navigator.serviceWorker.controller);
    await page.evaluate(async () => {
      const source = WorkoutStore.getState().exercises.find(e => e.id==='ex-bench-press-barbell');
      const exercises = Array.from({length:14}, (_,i) => ({
        id:'week-ex-'+i,exercise_id:source.id,name:'Exercise '+(i+1),measurement:source.measurement,
        category:source.category,body_part:source.body_part,notes:'',rest_seconds:60,
        sets:[{id:'week-set-'+i,type:'normal',reps:8,weight:40,completed:false}]
      }));
      const template={id:'fixture-long',name:'Bench practice + lower body strength',exercises,notes:'',folder:'',archived:false};
      const short={...template,id:'fixture-short',name:'Technique',exercises:exercises.slice(0,1)};
      const slots = [[3,template],[0,short],[0,template]].map(([weekday,t],i)=>({id:'slot-'+i,weekday,template_id:t.id,template:t}));
      await WorkoutStore.save('weekly_plan',{id:'fixture-week',name:'Fixture week',pinned:true,archived:false,slots});
      await WorkoutStore.sync();
    });
    await page.reload();
    const card=page.locator('[data-dashboard-module="training-week"]');
    const day=n=>card.locator('[data-focus-action=day][data-day="'+n+'"]');
    const preview=card.locator('.focus-day-preview');
    const note=preview.locator('.history-more:visible');
    assert.equal(await day(3).getAttribute('aria-pressed'),'true');
    assert.equal(await day(3).getAttribute('aria-expanded'),'false');
    await day(3).click();
    for (const [width,height,textSize] of [[390,844,100],[320,640,120],[760,300,100],[430,932,100]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(textSize=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize}),textSize);
      await page.waitForTimeout(150);
      const size=await card.evaluate(el=>[el.getBoundingClientRect().height,parseFloat(getComputedStyle(el).getPropertyValue('--dashboard-medium-height'))]);
      assert(Math.abs(size[0]-size[1])<=1,String(size));
      const title=preview.locator('h4');
      assert(await title.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
      assert(await preview.locator('footer').getByRole('button',{name:'Start workout'}).isVisible());
      if(process.env.QA_OUT)await page.screenshot({path:process.env.QA_OUT+'/week-'+width+'.png'});
      const count=await preview.locator('li:visible').count();
      assert(count>0&&count<14,'visible exercise count '+count);
      assert.equal(await note.innerText(),'+'+(14-count)+' more exercises');
      const clipped=await preview.evaluate(el=>el.scrollHeight-el.clientHeight);
      assert(clipped<=1,'single workout requires scrolling by '+clipped);
    }
    await note.click();
    const dialog=page.getByRole('dialog',{name:'Bench practice + lower body strength'});
    assert.equal(await dialog.locator('li').count(),14);
    await dialog.locator('.sheet-grabber').click();
    assert.equal(await day(3).getAttribute('aria-expanded'),'true');
    await day(0).click();
    assert.equal(await preview.locator('article').count(),2);
    assert.equal(await preview.locator('article').first().locator('.history-more:visible').count(),0);
    await day(4).click();
    assert(await preview.getByRole('button',{name:'Start workout',exact:true}).isVisible());
    await preview.getByRole('button',{name:'Add workout',exact:true}).click();
    await page.locator('#weekly-assignment-form').waitFor();
    await page.locator('[role=dialog] .sheet-grabber').click();
    await context.setOffline(true);
    await page.reload();
    assert.equal(await day(4).getAttribute('aria-expanded'),'true');
    await day(4).press('Enter');
    assert(await preview.isHidden());
    assert.deepEqual(errors,[]);
    console.log('PASS inline week, Medium geometry, counted overflow, full list, multiple workouts, empty day, offline selection and collapse');
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
