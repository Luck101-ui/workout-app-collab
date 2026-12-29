// Use the actual dashboard and an isolated store to exercise the competing actions.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'action-hierarchy-'));
  const server = spawn('python3', ['-B', 'server.py', '--port', '0', '--db', path.join(dir, 'qa.db')], {cwd:path.resolve(__dirname,'..')});
  let browser;
  try {
    const [output] = await Promise.race([once(server.stdout,'data'), once(server,'exit').then(()=>{throw Error('Fixture server stopped');})]);
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    await page.addInitScript(() => {
      if(localStorage.getItem('workout.settings'))return;
      localStorage.setItem('workout.settings',JSON.stringify({workspaceStart:'dashboard',navigationVersion:2,
        coreDashboard:true,templates:true,scheme:'dark',theme:'graphite',resumeLayout:'bar',
        dashboard:{version:1,starterPresetsVersion:1,focusPresetsVersion:1,modules:['training-week','start-workout'],widgetSettings:{'training-week':{day:2,expanded:true}}}}));
    });
    await page.goto(output.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0]);
    await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized);
    await page.evaluate(async()=>{
      const bench=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');
      const template={id:'bench-day',name:'Upper strength',notes:'',exercises:[{...bench,id:'bench',exercise_id:bench.id,
        sets:[{id:'bench-set',type:'normal',reps:8,weight:40,completed:false}]}]};
      await WorkoutStore.save('weekly_plan',{id:'strength-week',name:'Strength week',pinned:true,archived:false,
        slots:[0,0,1].map((weekday,i)=>({id:'slot-'+i,weekday,template_id:template.id,template}))});
    });
    await page.reload();
    const week=page.locator('[data-dashboard-module="training-week"]');
    const day=n=>week.locator('[data-day="'+n+'"].focus-day');
    const quick=page.locator('.quick-workout-actions');
    const generic=quick.locator('[data-action=quick-start]');
    const templates=quick.locator('[data-action=quick-templates]');
    const planned=week.locator('[data-focus-action=start]');
    const empty=week.locator('[data-action=start-empty]');
    const bg=el=>el.evaluate(b=>getComputedStyle(b).backgroundColor);
    const color=token=>page.evaluate(token=>{
      const sample=document.createElement('span');
      sample.style.color='var(--'+token+')';
      document.body.append(sample);
      const resolved=getComputedStyle(sample).color;
      sample.remove();
      return resolved;
    },token);
    const capture=async name=>{
      if(process.env.WORKOUT_ACTION_PREVIEWS)await page.screenshot({path:path.join(process.env.WORKOUT_ACTION_PREVIEWS,name+'.png')});
    };
    await day(2).waitFor();
    if(await day(2).getAttribute('aria-expanded')!=='true')await day(2).click();
    await empty.waitFor();
    const primary=await bg(generic),secondary=await bg(templates);
    assert.equal(primary,await color('accent-fill'));
    assert.equal(secondary,await color('blue-soft'));
    assert.equal(await templates.evaluate(b=>getComputedStyle(b).color),await color('blue'));
    assert.equal(await bg(empty),primary);
    assert.equal(await bg(week.locator('[data-focus-action=add-workout]')),secondary);
    await capture('empty-day');
    await day(1).click();
    assert.equal(await bg(planned),secondary);
    assert.equal(await bg(generic),primary);
    await capture('planned-day');
    await day(0).click();
    assert.equal(await planned.count(),2);
    assert.equal(await bg(planned.first()),secondary);
    assert.equal(await bg(generic),primary);
    await day(1).click();
    const setModules=async modules=>{
      await page.evaluate(modules=>{
        const prefs=WorkoutPreferences.get();
        prefs.dashboard.modules=modules;
        localStorage.setItem('workout.settings',JSON.stringify(prefs));
      },modules);
      await page.reload();
      await week.waitFor();
    };
    await setModules(['training-week','start-workout-pill']);
    const headerStart=page.locator('.training-start-pill');
    assert.equal(await bg(planned),secondary);
    assert.equal(await bg(headerStart),secondary);
    await day(1).click();
    assert.equal(await bg(headerStart),secondary);
    await day(2).click();
    assert.equal(await bg(empty),primary);
    await setModules(['training-week']);
    assert.equal(await bg(empty),primary);
    await setModules(['training-week','start-workout']);
    await day(1).click();
    await planned.click();
    await page.locator('.active-workout').waitFor();
    await page.reload();
    const resume=quick.locator('[data-action=resume]');
    await resume.waitFor();
    assert.equal(await bg(resume),primary);
    const inlineResume=week.locator('[data-action=resume]');
    assert.equal(await inlineResume.count(),0);
    assert(await week.getByText('Workout in progress',{exact:true}).isVisible());
    await capture('active-workout');
    await page.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'light'}));
    assert.equal(await bg(resume),await color('accent-fill'));
    assert.equal(await bg(templates),await color('blue-soft'));
    assert.equal(await inlineResume.count(),0);
    await capture('active-light');
    await setModules(['training-week']);
    assert.equal(await bg(inlineResume),secondary);
    await inlineResume.click();
    await page.locator('[data-action=finish-prompt]').click();
    await page.getByRole('dialog').getByRole('button',{name:'Finish Workout',exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>WorkoutStore.getState().sessions.filter(s=>s.status==='active').length),1);
    console.log('Passed restored button colors for empty, single, multiple and active workouts in light and dark themes, plus Resume and Finish.');
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
