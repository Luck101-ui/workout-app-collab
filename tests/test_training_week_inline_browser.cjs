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
          widgetSettings:{'training-week':{day:3,expanded:false}}}
      }));
    });
    await page.goto('http://127.0.0.1:18974');
    await page.waitForFunction(() => window.WorkoutStore?.getState().initialized && navigator.serviceWorker.controller);
    await page.evaluate(async () => {
      const source = WorkoutStore.getState().exercises.find(e => e.id==='ex-bench-press-barbell');
      const exercises = Array.from({length:40}, (_,i) => ({
        id:'week-ex-'+i,exercise_id:source.id,name:'Exercise '+(i+1),measurement:source.measurement,
        category:source.category,body_part:source.body_part,notes:'',rest_seconds:60,
        sets:[{id:'week-set-'+i,type:'normal',reps:8,weight:40,completed:false}]
      }));
      const template={id:'fixture-long',name:'Bench practice + lower body strength',exercises,notes:'',folder:'',archived:false};
      const short={...template,id:'fixture-short',name:'Technique',exercises:exercises.slice(0,1)};
      const three={...short,id:'fixture-three',name:'Bench heavy',exercises:exercises.slice(0,3)};
      const varied=three.exercises[0],baseSet=varied.sets[0];
      three.exercises=[{...varied,sets:[
        {...baseSet,id:'warm',type:'warmup',weight:20},
        ...['first','second'].map(id=>({...baseSet,id,target_reps:{min:6,max:8},target_effort:{scale:'rir',value:0}})),
        {...baseSet,id:'backoff',weight:30,reps:12}
      ]},...three.exercises.slice(1)];
      const slots = [[3,template],[0,short],[0,template],[1,three]].map(([weekday,t],i)=>({id:'slot-'+i,weekday,template_id:t.id,template:t}));
      await WorkoutStore.save('weekly_plan',{id:'fixture-week',name:'Fixture week',pinned:true,archived:false,slots});
      await WorkoutStore.save('weekly_plan',{id:'fixture-empty',name:'Recovery week',archived:false,pinned:false,slots:[]});
      await WorkoutStore.sync();
    });
    await page.reload();
    const card=page.locator('[data-dashboard-module="training-week"]');
    const day=n=>card.locator('[data-focus-action=day][data-day="'+n+'"]');
    const preview=card.locator('.focus-day-preview');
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
    const exercise=preview.locator('.week-exercise-toggle').first();
    assert.equal(await preview.locator('[data-week-row][aria-expanded=true]').count(),0);
    await exercise.focus();await page.keyboard.press('Enter');
    const halfway=await exercise.evaluate(async button=>{
      const panel=button.nextElementSibling;
      await new Promise(requestAnimationFrame);
      const animation=panel.getAnimations().find(a=>a.transitionProperty==='grid-template-rows');
      if(!animation)throw Error('Missing exercise reveal transition');
      animation.pause();animation.currentTime=90;
      return {height:panel.getBoundingClientRect().height,full:panel.firstElementChild.scrollHeight,inert:panel.inert};
    });
    assert(halfway.height>0&&halfway.height<halfway.full&&!halfway.inert);
    await page.keyboard.press('Space');
    await exercise.evaluate(async button=>{
      const panel=button.nextElementSibling;
      await new Promise(requestAnimationFrame);
      if(!panel.getAnimations().some(a=>a.transitionProperty==='grid-template-rows'))throw Error('Missing exercise close transition');
      await Promise.all(panel.getAnimations().map(a=>a.finished));
      if(panel.offsetHeight!==0||!panel.inert)throw Error('Exercise did not finish collapsed');
    });
    await page.evaluate(()=>WorkoutMotion.configure('reduce'));
    for (const [width,height,textSize] of [[390,844,100],[320,640,120],[760,300,100],[430,932,100]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(textSize=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize}),textSize);
      await page.waitForTimeout(150);
      await page.evaluate(()=>window.scrollTo(0,0));
      const expandedCells=(await sample()).days;
      await day(3).click();assert(await preview.isHidden());
      assert.deepEqual((await sample()).days,expandedCells);
      await day(3).click();
      assert.equal(await card.evaluate(el=>el.getAnimations().filter(a=>a.id==='training-week-reveal').length),0);
      const title=preview.locator('h4'),rows=preview.locator('li');
      assert.equal(await rows.count(),40);
      assert.equal(await preview.locator('.week-workout-count').innerText(),'40 exercises · 40 sets');
      assert.equal(await exercise.getAttribute('aria-expanded'),'false');
      const gap=await rows.first().evaluate(el=>el.nextElementSibling.getBoundingClientRect().top-el.getBoundingClientRect().bottom);
      assert(gap>=0&&gap<=4.5);
      await exercise.click();
      assert.deepEqual(await rows.first().locator('dt, dd').allInnerTexts(),['Set 1','40 kg · 8 reps']);
      assert.equal(await rows.first().evaluate(el=>el.getAnimations({subtree:true}).length),0);
      const heading=await title.boundingBox(),first=await rows.first().boundingBox();
      const last=await rows.last().boundingBox(),start=await preview.getByRole('button',{name:'Start workout'}).boundingBox();
      assert(heading.y+heading.height<=first.y+1);
      assert(last.y+last.height<=start.y+1);
      assert(start.width>=heading.width-1);
      for(const part of [card,preview,title])assert(await part.evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1));
      const longHeight=(await sample()).height;
      await day(1).click();
      await exercise.click();
      assert.deepEqual(await preview.locator('li').first().locator('dt, dd').allInnerTexts(),[
        'Set 1 · Warm-up','20 kg · 8 reps','Set 2','40 kg · 6–8 reps · 0 RIR',
        'Set 3','40 kg · 6–8 reps · 0 RIR','Set 4','30 kg · 12 reps'
      ]);
      await preview.locator('.week-exercise-toggle').nth(1).click();
      assert.equal(await preview.locator('[data-week-row][aria-expanded=true]').count(),2);
      const shortHeight=(await sample()).height;
      assert(shortHeight<longHeight/2,'height follows selected workout');
      const shortStart=await preview.getByRole('button',{name:'Start workout'}).boundingBox(),shortCard=await card.boundingBox();
      assert(shortCard.y+shortCard.height-shortStart.y-shortStart.height<65,'no empty space below start');
      await day(3).click();
    }
    await day(0).click();
    assert.equal(await preview.locator('article').count(),2);
    assert.equal(await preview.locator('li:visible').count(),41);
    assert.equal(await preview.getByRole('button',{name:'Start workout'}).count(),2);
    await day(1).click();
    assert.equal(await preview.locator('li:visible').count(),3);

    const trigger=card.getByRole('button',{name:'Choose weekly plan'});
    const sheet=page.getByRole('dialog',{name:'Weekly plan library'});
    const selected=()=>page.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSettings['training-week'].planId);
    await trigger.click();
    assert(await sheet.getByRole('button',{name:/Automatic/,pressed:true}).isVisible());
    await sheet.getByRole('searchbox').fill('Recovery');
    assert.equal(await sheet.getByRole('button',{name:/Fixture week/}).count(),0);
    await sheet.getByRole('button',{name:/Recovery week/}).click();
    assert.equal(await selected(),'fixture-empty');
    assert.equal(await card.locator('.focus-day-indicator').allTextContents().then(x=>x.join('')),'–––––––');
    await context.setOffline(true);await page.reload();await trigger.click();
    assert(await sheet.getByRole('button',{name:/Recovery week/,pressed:true}).isVisible());
    await page.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});
    assert.equal(await selected(),'fixture-empty');
    await trigger.click();await sheet.getByRole('button',{name:/Automatic/}).click();
    assert.equal(await selected(),'');
    assert(await trigger.evaluate(el=>document.activeElement===el));
    await context.setOffline(false);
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
