// This regression exercises the full standalone card; merge coverage has its own suite.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/bodyweight-dashboard-'),qa=process.env.QA_ARTIFACT_DIR||'/tmp/bodyweight-dashboard-evidence';fs.mkdirSync(qa,{recursive:true});
 const server=spawn('python3',['-B',path.join(require('node:path').resolve(__dirname,'..'),'server.py'),'--port','18904','--db',dir+'/qa.db']);let browser,p;
 try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)));});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',timezoneId:'Australia/Perth',locale:'en-AU'});p=await context.newPage();p.setDefaultTimeout(10000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,coreGoals:true,templates:true,coreAnalytics:true,workspaceStart:'dashboard',scheme:'light',theme:'graphite',dashboard:{version:1,modules:['start-workout'],days:7,starterPresetsVersion:1}}));});
 const ready=async()=>{await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);await p.locator('.training-toolbar').waitFor();};
 const reload=async()=>{await p.reload();await ready();};
 const sync=async()=>{await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);};
 const choose=async name=>{await p.getByRole('button',{name:'Customise dashboard',exact:true}).click();await p.getByRole('button',{name:'Manage dashboard presets',exact:true}).click();await p.getByRole('tab',{name:'Strength',exact:true}).click();await p.getByRole('button',{name:'Use '+name,exact:true}).click();await p.locator('.preset-manager').getByRole('button',{name:'Close',exact:true}).click();if(name==='Strength + Weight loss'&&await p.locator('[data-merge-operation=unmerge]').count())await p.locator('[data-merge-operation=unmerge]').click();await p.getByRole('button',{name:'Finish editing dashboard',exact:true}).click();};
 const widget=p.locator('#app [data-focus-widget=bodyweight-trend]'),schedule=widget.locator('.focus-weigh-in'),settings=()=>p.getByRole('button',{name:'Bodyweight settings',exact:true}).click(),done=()=>p.locator('[data-focus-action=settings-done]').click();
 const save=async value=>{await widget.getByRole('button',{name:'Log weight',exact:true}).click();await p.locator('[name=bodyweight_value]').fill(value);await p.getByRole('button',{name:'Save weight',exact:true}).click();await p.waitForSelector('#focus-weight-form',{state:'detached'});};
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Perth',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 await p.clock.install({time:new Date(today+'T06:00:00+08:00')});await p.clock.setFixedTime(new Date(today+'T06:00:00+08:00'));
 await p.goto('http://127.0.0.1:18904');await ready();await choose('Strength + Weight loss');
 assert.match(await schedule.innerText(),/First weigh-in\nIn 0d 2h/);assert.match(await schedule.innerText(),/8:00 am/);assert.equal(await widget.locator('select,input').count(),0);
 await save('85');await sync();assert.match(await schedule.innerText(),/Next weigh-in\nIn 7d 2h/);assert.match(await widget.locator('.focus-weight-current').innerText(),/Log weight\n85 kg/);assert.doesNotMatch(await widget.innerText(),/Latest|Next log:/);
 const layout=await widget.evaluate(el=>{const box=e=>e.getBoundingClientRect(),button=box(el.querySelector('[data-focus-action=log-weight]')),value=box(el.querySelector('.focus-weight-current>strong')),panel=box(el.querySelector('.focus-weigh-in'));return {buttonBottom:button.bottom,valueTop:value.top,buttonLeft:button.left,valueLeft:value.left,panelLeft:panel.left,valueRight:value.right};});
 assert(layout.buttonBottom<=layout.valueTop);assert.equal(layout.buttonLeft,layout.valueLeft);assert(layout.panelLeft>layout.valueRight);
 await settings();assert.equal(await p.locator('[data-focus-setting=logTime]').inputValue(),'08:00');await p.locator('[data-focus-setting=interval]').selectOption('3');await p.locator('[data-focus-setting=logTime]').fill('06:30');await p.locator('[data-focus-setting=logTime]').blur();await done();assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Bodyweight settings');
 assert.match(await schedule.innerText(),/In 3d 0h/);assert.match(await schedule.innerText(),/6:30 am/);assert.match(await schedule.innerText(),/Every 3 days/);
 // Minute refresh updates the countdown without replacing the focused logging form.
 await p.clock.setSystemTime(new Date(today+'T06:29:30+08:00'));await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await widget.getByRole('button',{name:'Log weight',exact:true}).click();await p.locator('[name=bodyweight_value]').fill('84.9');await p.clock.runFor(60000);assert.match(await schedule.innerText(),/In 2d 23h/);assert.equal(await p.locator('[name=bodyweight_value]').inputValue(),'84.9');assert.equal(await p.evaluate(()=>document.activeElement.name),'bodyweight_value');await p.keyboard.press('Escape');
 // The per-preset time survives true offline reload, as does the existing weight record.
 await context.setOffline(true);await reload();assert.match(await schedule.innerText(),/6:30 am/);assert.match(await widget.locator('.focus-weight-current').innerText(),/85 kg/);await context.setOffline(false);await sync();
 await choose('Strength');assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSettings['bodyweight-trend'].logTime),undefined);await choose('Strength + Weight loss');await settings();assert.equal(await p.locator('[data-focus-setting=logTime]').inputValue(),'06:30');await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Bodyweight settings');
 // Schedule uses the latest record even when the chart period hides it.
 const old=await p.evaluate(async()=>{const date=WorkoutFocusModel.addDays(WorkoutFocusModel.today(),-40);await WorkoutStore.save('bodyweight',{id:'bodyweight-'+WorkoutFocusModel.today(),date:WorkoutFocusModel.today(),weight_kg:85,name:'Bodyweight',notes:'',archived:true});await WorkoutStore.save('bodyweight',{id:'bodyweight-'+date,date,weight_kg:84,name:'Bodyweight',notes:'',archived:false});return date;});await sync();await settings();await p.locator('[data-focus-setting=range]').selectOption('30');await done();assert.match(await schedule.innerText(),/Overdue/);assert.match(await widget.innerText(),/No entries in this period/);await settings();await p.locator('[data-focus-setting=range]').selectOption('all');await done();assert.equal(await widget.locator('svg.focus-weight-chart circle').count(),1);
 await save('85');await sync();assert.match(await schedule.innerText(),/Next weigh-in/);assert.doesNotMatch(await schedule.innerText(),/Overdue/);
 // Matching chart geometry, both units/schemes and narrow / desktop layouts at enlarged text.
 let layouts=0;
 for(const units of ['metric','imperial'])for(const scheme of ['light','dark']){
  await p.evaluate(({units,scheme})=>localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),unitSystem:units,scheme,textSize:120})),{units,scheme});await reload();assert.match(await widget.locator('.focus-weight-current').innerText(),units==='imperial'?/187.39 lb/:/85 kg/);
  for(const width of [320,390,960]){
   await p.setViewportSize({width,height:844});await widget.scrollIntoViewIfNeeded();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert(await widget.locator('.focus-weight-amount').evaluate(el=>el.getBoundingClientRect().height<parseFloat(getComputedStyle(el).fontSize)*1.5),'Weight digits must stay on one line');
   const geometry=await widget.locator('.focus-weight-chart').evaluate(svg=>{const matrix=svg.getScreenCTM(),bounds=svg.getBoundingClientRect(),point=svg.createSVGPoint();point.x=356;point.y=16;const tick=point.matrixTransform(matrix);return {gap:bounds.right-tick.x,height:bounds.height,fill:getComputedStyle(svg.querySelector('circle')).fill,stroke:getComputedStyle(svg.querySelector('circle')).stroke,lastDate:svg.lastElementChild.textContent};});
   assert(geometry.gap<7);assert(geometry.height<=240);assert.notEqual(geometry.fill,geometry.stroke);assert(!/^\d{4}-/.test(geometry.lastDate));
   await settings();assert(await p.locator('.sheet-content').evaluate(el=>el.scrollWidth<=el.clientWidth));await done();layouts++;
   if(width===390||width===320)await widget.screenshot({path:path.join(qa,`${scheme}-${units}-${width}-bodyweight.png`)});
  }
 }
 await p.setViewportSize({width:390,height:844});await settings();await p.screenshot({path:path.join(qa,'bodyweight-settings.png')});await done();assert.deepEqual(errors,[]);
 console.log(`PASS bodyweight compact layout, button/value alignment, timed schedule, live countdown without focus loss, overdue/range behavior, per-preset and offline persistence, chart edge/hollow points/short dates, ${layouts} responsive layouts and zero page errors.`);
 }catch(e){if(p){await p.screenshot({path:path.join(qa,'failure.png'),fullPage:true}).catch(()=>{});fs.writeFileSync(path.join(qa,'failure.txt'),await p.locator('body').innerText().catch(()=>''));}throw e;}finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
