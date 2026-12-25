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
        theme:'graphite', scheme:'dark', motion:'system', anatomy:false, anatomyBackgroundLoad:false,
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
      const three={...short,id:'fixture-three',name:'Bench heavy',exercises:exercises.slice(0,3)};
      const slots = [[3,template],[0,short],[0,template],[1,three]].map(([weekday,t],i)=>({id:'slot-'+i,weekday,template_id:t.id,template:t}));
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
    // Measure both directions in the live dashboard before the reduced-motion cases.
    await page.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById('app-launch'));
    const sample=()=>card.evaluate(el=>{
      const box=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
      return {days:[...el.querySelectorAll('.focus-day')].map(box),height:box(el)[3],
        next:el.nextElementSibling.getBoundingClientRect().top,top:box(el)[1]};
    });
    const base=await sample();
    const animateDay=async()=>{
      return card.evaluate(el=>{
        el.querySelector('[data-focus-action=day][data-day="3"]').click();
        const motion=el.getAnimations().find(a=>a.id==='training-week-reveal');
        const slide=el.querySelector('.focus-day-preview').getAnimations().find(a=>a.id==='training-day-slide');
        if(!motion||!slide)throw Error('Missing week or detail motion, reduced='+WorkoutMotion.reduced()+', height='+el.offsetHeight+', animations='+el.getAnimations({subtree:true}).map(a=>a.id));
        motion.pause();slide.pause();motion.currentTime=100;slide.currentTime=100;
        return Number.parseFloat(getComputedStyle(el.querySelector('.focus-day-preview')).translate.split(' ')[1]);
      });
    };
    const finish=()=>card.evaluate(async el=>{
      for(const a of el.getAnimations({subtree:true}))a.finish();
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    });
    const openingOffset=await animateDay();
    const opening=await sample();
    await finish();const open=await sample();
    const closingOffset=await animateDay();
    const closing=await sample();
    assert(openingOffset<0&&closingOffset<0);
    for(const mid of [opening,closing]){
      assert(mid.height>base.height+1&&mid.height<open.height-1);
      assert(Math.abs((mid.next-base.next)-(mid.height-base.height))<=1);
      assert.deepEqual(mid.days,base.days);
    }
    assert.deepEqual(open.days,base.days);
    // Reverse a closing animation before it finishes.
    await day(3).evaluate(el=>el.click());await finish();
    assert.equal(await day(3).getAttribute('aria-expanded'),'true');
    assert(await preview.isVisible());
    await page.evaluate(()=>WorkoutMotion.configure('reduce'));
    for (const [width,height,textSize] of [[390,844,100],[320,640,120],[760,300,100],[430,932,100]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(textSize=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize}),textSize);
      await page.waitForTimeout(150);
      const expandedCells=(await sample()).days;
      await day(3).click();assert(await preview.isHidden());
      assert.deepEqual((await sample()).days,expandedCells);
      await day(3).click();
      assert.equal(await card.evaluate(el=>el.getAnimations().filter(a=>a.id==='training-week-reveal').length),0);
      const size=await card.evaluate(el=>[el.getBoundingClientRect().height,parseFloat(getComputedStyle(el).getPropertyValue('--dashboard-medium-height'))]);
      assert(Math.abs(size[0]-size[1])<=1,String(size));
      const title=preview.locator('h4');
      assert(await title.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
      assert(await preview.locator('header').getByRole('button',{name:'Start workout'}).isVisible());
      const headingBox=await title.boundingBox(),startBox=await preview.locator('header .primary').boundingBox();
      assert(headingBox.x+headingBox.width<=startBox.x+1);
      assert(Math.abs((headingBox.y+headingBox.height/2)-(startBox.y+startBox.height/2))<=1);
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
    await day(1).click();
    assert.equal(await preview.locator('li:visible').count(),3);
    assert(await note.isHidden());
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
    await day(0).click();
    await preview.locator('article').first().getByRole('button',{name:'Start workout'}).click();
    await page.locator('.editor').waitFor();
    const started=await page.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.status==='active'));
    assert.equal(started.name,'Technique');assert.equal(started.exercises.length,1);
    assert.deepEqual(errors,[]);
    console.log('PASS fixed weekday geometry, two-way reveal and reversal, reduced motion, title actions, exercise overflow, multiple workouts, offline selection and starting the selected workout');
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
