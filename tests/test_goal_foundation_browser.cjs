/* Goals integration against a disposable database and browser profile. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/goals-qa-'),out=process.env.QA_OUT||tmp;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port','18874','--db',tmp+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..')});let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',code=>no(Error('Server '+code)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[],writes=[];p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,coreGoals:true,templates:true,anatomy:false,workspaceStart:'goals',theme:'graphite',scheme:'dark',dashboard:{version:1,modules:['start-workout'],starterPresetsVersion:1}}));});
  await p.goto('http://127.0.0.1:18874');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get()&&navigator.serviceWorker.controller);await p.locator('.training-toolbar').waitFor();
  const fixture=await p.evaluate(async()=>{
   localStorage.setItem('workout.profileWidgets',JSON.stringify({self:{version:1,widgets:['profile-goals']}}));
   const exercise=WorkoutStore.getState().exercises.find(e=>e.measurement==='weight_reps');
   await WorkoutStore.save('template',{id:'goal-upper',name:'Upper body plan',folder:'',notes:'Goal fixture',archived:false,version:0,exercises:[]});
   await WorkoutStore.save('session',{id:'goal-history',name:'Existing bench session',status:'completed',started_at:'2026-01-02T10:00:00Z',ended_at:'2026-01-02T11:00:00Z',notes:'',template_id:null,version:0,exercises:[{id:'goal-set-exercise',exercise_id:exercise.id,name:exercise.name,body_part:exercise.body_part,category:exercise.category,measurement:exercise.measurement,notes:'',rest_seconds:90,superset_id:null,sets:[{id:'goal-set',type:'normal',weight:60,reps:5,completed:true,completed_at:'2026-01-02T10:05:00Z'}]}]});
   await WorkoutStore.sync();
   const legacy=WorkoutGroups.initial();WorkoutGroups.apply(legacy,'goal-save',{title:'Legacy consistency',kind:'workouts',target:12,startDay:'2026-01-01'});for(const key of ['priority','templateId','reviewDay','note'])delete legacy.goals[0][key];
   await WorkoutGroupsStore.restore({format:'workout-groups-backup',data:legacy});await WorkoutGroupsUI.reconcile();return {exerciseId:exercise.id,legacyId:legacy.goals[0].id};
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates})),baseline=await records();
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  await p.getByRole('button',{name:'Profile',exact:true}).click();await p.evaluate(()=>WorkoutProfileWidgets.handleAction('profile-widget-insert',{widget:'profile-goals'}));await p.locator('[data-profile-widget=profile-goals] [data-action=groups-my-goals]').click();
  const close=async()=>{await p.locator('[data-action=close-modal]').last().click();};
  const view=async id=>{
   await p.locator('[data-training-trigger][tabindex="0"]').click();
   await p.locator('[data-action=training-view][data-view="'+id+'"]').click();
   await p.locator(id==='goals'?'.goals-workspace':'.workout-dashboard').waitFor();
  };
  const allGoals=async()=>{await p.getByRole('button',{name:'All goals',exact:true}).click();await p.locator('.goals-workspace').waitFor();};
  const custom=async()=>{await p.locator('.training-toolbar [data-action=groups-goal-start]').click();await p.getByRole('button',{name:'Create a custom target',exact:true}).click();};
  assert.match(await p.locator('.goals-workspace').innerText(),/Legacy consistency/);
  await custom();await p.locator('[name=title]').fill('Bench 100 × 5');await p.locator('[name=kind]').selectOption('weight');await p.getByRole('button',{name:'Choose exercise',exact:true}).click();await p.locator('[data-action=pick-exercise][data-id="'+fixture.exerciseId+'"]').click();await p.locator('[data-action=add-picked]').click();await p.locator('[name=minReps]').fill('5');await p.locator('[name=target]').fill('100');await p.locator('[name=startDay]').fill('2026-01-01');
  await p.locator('.goal-planning-fields summary').click();await p.locator('[name=priority]').selectOption('primary');await p.locator('[name=templateId]').selectOption('goal-upper');await p.locator('[name=reviewDay]').fill('2027-01-01');await p.locator('[name=note]').fill('Build strength alongside my bulk. <img src=x>');await p.locator('#groups-goal-form [type=submit]').click();
  await p.locator('[data-action=groups-goal-edit]').waitFor();const bench=await p.evaluate(()=>WorkoutGroupsStore.get().goals.find(g=>g.title==='Bench 100 × 5').id);
  assert.match(await p.locator('[data-manager-goal]').innerText(),/60 kg \/ 100 kg/);assert.equal(await p.locator('.goal-note img').count(),0);
  await p.locator('[data-action=groups-goal-template]').last().click();assert.equal(await p.locator('[data-action=start-template]').count(),1);await close();await p.locator('[data-action=groups-goal-exercise]').last().click();assert.equal(await p.locator('[data-action=detail-tab][data-tab=analytics]').getAttribute('aria-selected'),'true');await close();await allGoals();
  assert.equal(await p.locator('.goals-list .group-goal').first().getAttribute('data-goal-id'),bench);
  await p.screenshot({path:out+'/goals-phone.png'});
  await p.getByRole('button',{name:'Profile',exact:true}).click();await p.locator('[data-action=groups-my-goals]').click();await p.locator('.goals-workspace').waitFor();
  // Manual goal progress, archive and restore all use the original records.
  await custom();await p.locator('[name=title]').fill('Meal preparation habit');await p.locator('[name=kind]').selectOption('manual');await p.locator('[name=target]').fill('4');await p.locator('[name=unit]').fill('weeks');await p.locator('#groups-goal-form [type=submit]').click();await p.locator('#groups-progress-form [name=value]').fill('4');await p.locator('#groups-progress-form [type=submit]').click();await p.waitForFunction(()=>WorkoutGroupsStore.get().participations.some(x=>x.manual===4));await allGoals();
  await p.locator('[data-action=groups-goal-filter][data-filter=achieved]').click();assert.match(await p.locator('.goals-list').innerText(),/Meal preparation habit/);await p.locator('.goals-list [data-action=groups-goal-open]').click();await p.locator('[data-action=groups-goal-archive]').click();await allGoals();await p.locator('[data-filter=archived]').click();assert.match(await p.locator('.goals-list').innerText(),/Meal preparation habit/);await p.locator('.goals-list [data-action=groups-goal-open]').click();await p.locator('[data-action=groups-goal-archive]').click();await allGoals();await p.locator('[data-filter=active]').click();
  // The Goals shortcut belongs to the selected dashboard preset.
  await view('dashboard');
  const edit=p.locator('[data-action=dashboard-edit]');
  await edit.click();await p.getByRole('button',{name:'Add widgets',exact:true}).click();
  await p.getByRole('searchbox',{name:'Search widgets'}).fill('Goals');
  await p.locator('[data-widget-preview-open=training-goals]').click();
  await p.locator('[data-action=dashboard-browser-add][data-widget=training-goals]').click();
  await edit.click();
  const shortcut=p.locator('[data-dashboard-module=training-goals] button');
  await shortcut.waitFor();
  await p.evaluate(()=>{
   const prefs=WorkoutPreferences.get();
   prefs.dashboard=WorkoutDashboard.createPreset(prefs.dashboard,'Other goals','other',false);
   localStorage.setItem('workout.settings',JSON.stringify(prefs));
  });
  await p.reload();await p.locator('.workout-dashboard').waitFor();
  assert.equal(await shortcut.count(),0);
  await p.evaluate(()=>{
   const prefs=WorkoutPreferences.get();
   prefs.dashboard=WorkoutDashboard.selectPreset(prefs.dashboard,'default');
   localStorage.setItem('workout.settings',JSON.stringify(prefs));
  });
  await p.reload();await shortcut.click();await p.locator('.goals-workspace').waitFor();
  for(const scheme of ['light','dark'])for(const width of [320,390,430,1280]){
   await p.setViewportSize({width,height:844});await p.evaluate(s=>{WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:s,textSize:120});},scheme);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.equal(await p.evaluate(()=>document.documentElement.dataset.colorScheme),scheme);
   if(width===320)await p.screenshot({path:out+'/goals-'+scheme+'-320.png'});
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
  // Losing a template never removes the goal, and does not expose a broken Start button.
  await p.evaluate(()=>WorkoutGroupsStore.command('goal-save',{...WorkoutGroupsStore.get().goals.find(g=>g.title==='Bench 100 × 5'),templateId:'removed-template'},WorkoutStore.getState().sessions));
  await p.locator('.goals-list [data-goal-id="'+bench+'"]').click();
  assert.match(await p.locator('[data-manager-goal]').innerText(),/unavailable or archived/);
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await view('goals');assert.match(await p.locator('.goals-workspace').innerText(),/Bench 100/);assert.equal(await records(),baseline);
  const saved=await p.evaluate(()=>WorkoutGroupsStore.backup());assert.equal(saved.data.goals.length,3);assert.equal(saved.data.goals.find(g=>g.id===bench).note,'Build strength alongside my bulk. <img src=x>');
  await p.evaluate(()=>{const prefs=WorkoutPreferences.get();prefs.coreGoals=false;localStorage.setItem('workout.settings',JSON.stringify(prefs));});await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await view('dashboard');await shortcut.click();await p.locator('.goals-workspace').waitFor();

  assert.equal(await records(),baseline);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,evidence:out,checks:['legacy goals','create/edit/context','template and analytics links','manual progress','archive/restore','preset-specific shortcut','phone/desktop overflow','offline persistence','plugin-off access','unchanged workouts and templates','zero API writes/page errors']}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
