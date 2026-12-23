const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const evidence=fs.mkdtempSync('/tmp/starting-dashboard-'),base='http://127.0.0.1:18862';
 const codes=JSON.parse(execFileSync('python3',['-B','-c',`from accounts import Accounts\nfrom database import Database\nimport json\na=Accounts('${evidence}/accounts',Database('${evidence}/owner.db'))\nprint(json.dumps({'owner':a.bootstrap(),'tester':a.admin({'kind':'owner'},{'action':'rotate-code','id':'jess'})['code']}))`],{cwd:require('node:path').resolve(__dirname,'..')}));
 const server=spawn('python3',['-B','server.py','--port','18862','--db',evidence+'/owner.db','--accounts-root',evidence+'/accounts'],{cwd:require('node:path').resolve(__dirname,'..')});let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',code=>no(Error('Server '+code)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(15000);
  await p.goto(base+'/#access='+codes.owner);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  await p.evaluate(async()=>{
   const P=WorkoutPreferences.get(),D=WorkoutDashboard;let dashboard=D.presets({version:1,modules:['start-workout','muscle-recent-work'],days:30});dashboard=D.createPreset(dashboard,'Keep this dashboard','keep');dashboard=D.selectPreset(dashboard,'default');
   localStorage.setItem('workout.settings',JSON.stringify({...P,dashboard,theme:'graphite',scheme:'dark',restSound:false,analyticsArchive:{'muscle-distribution':{archivedAt:'fixture'},'core-overview':{archivedAt:'fixture'}}}));
   for(const [id,name] of [['one','Full body'],['two','Upper body'],['three','Lower body'],['four','Fourth template'],['five','Fifth template']])await WorkoutStore.save('template',{id,name,folder:'',notes:'Fixture',archived:false,version:0,exercises:[]});
   const today=new Date();today.setHours(8,0,0,0);const previous=new Date(today);previous.setDate(0);
   for(const [id,date,status] of [['today',today,'completed'],['today-2',today,'completed'],['previous',previous,'completed'],['unfinished',today,'active']])await WorkoutStore.save('session',{id,name:'Fixture '+id,status,notes:'',template_id:null,started_at:date.toISOString(),ended_at:status==='completed'?new Date(+date+3600000).toISOString():null,version:0,exercises:[]});
   await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  const records=()=>p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates}));const baseline=await records();
  const keep=await p.evaluate(()=>JSON.stringify(WorkoutPreferences.get().dashboard.presets.find(x=>x.id==='keep')));
  async function open(){await p.getByRole('button',{name:'Settings',exact:true}).click();await p.locator('[data-section=setup-launcher]').click();await p.locator('[data-action=onboarding-v2-configure]').click();}
  async function reachChoices(){for(let i=0;i<11;i++){const key=await p.locator('[data-setup-step]').getAttribute('data-setup-step');if(key==='dashboard')return;if(key==='profile')await p.locator('[data-setup-field=name]').fill('Dashboard Test');if(key==='support')await p.locator('[data-setup-field=support][value=minimal]').check();await p.locator('[data-action=onboarding-v2-next]').click();}throw Error('Dashboard chooser not reached');}
  const fit=async page=>{const g=await page.locator('[data-setup-step]').evaluate(e=>{const c=e.querySelector('.onboarding-content').getBoundingClientRect(),f=e.querySelector('.setup-footer').getBoundingClientRect();return {content:c.bottom,footer:f.top,bottom:f.bottom,height:innerHeight,overflow:e.scrollWidth>e.clientWidth+1};});assert(g.content<=g.footer+1);assert(g.bottom<=g.height+1);assert.equal(g.overflow,false);};
  await open();await reachChoices();assert.equal(await p.locator('[data-setup-field=dashboardChoice]').count(),5);assert.equal(await p.locator('.setup-dashboard-choices canvas').count(),0);assert.equal(await p.locator('.setup-dashboard-choices input:checked').count(),0);
  await p.locator('[data-action=onboarding-v2-next]').click();assert.match(await p.getByRole('alert').innerText(),/Choose one widget/);
  for(const scheme of ['light','dark']){
   await p.evaluate(s=>document.querySelector('.setup-v2').style.colorScheme=s,scheme);
   for(const viewport of [{width:320,height:568},{width:390,height:844},{width:430,height:932},{width:844,height:390},{width:1280,height:900}]){
    await p.setViewportSize(viewport);await p.evaluate(()=>document.documentElement.style.fontSize='120%');await fit(p);
   }
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
  await p.locator('.setup-dashboard-choice img').evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
  await p.screenshot({path:evidence+'/chooser-phone.png'});
  // Cancel is non-mutating, including the existing model dashboard and its presets.
  await p.locator('[data-action=onboarding-v2-exit]').click();await p.locator('[data-action=settings-close]').click();
  assert.deepEqual(await p.evaluate(()=>WorkoutPreferences.get().dashboard.modules),['start-workout','muscle-recent-work']);
  const choices=['monthly-workouts','template-chooser','muscle-distribution','weekly-workouts','muscle-recent-work'];
  for(const id of choices){
   await open();await reachChoices();await p.locator(`[data-setup-field=dashboardChoice][value=${id}]`).check();
   await p.locator('[data-action=onboarding-v2-back]').click();await p.locator('[data-action=onboarding-v2-next]').click();assert(await p.locator(`[data-setup-field=dashboardChoice][value=${id}]`).isChecked());
   await p.locator('[data-action=onboarding-v2-next]').click();await p.locator('[data-setup-step=ready]').waitFor();assert.match(await p.locator('.onboarding-content').innerText(),/replaces this profile/);
   await p.locator('[data-action=onboarding-v2-apply]').click();await p.waitForFunction(()=>!document.querySelector('.onboarding-preview'));
   assert.deepEqual(await p.evaluate(()=>WorkoutPreferences.get().dashboard.modules),['start-workout',id]);
   assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutPreferences.get().dashboard.presets.find(x=>x.id==='keep'))),keep);
   assert.deepEqual(await p.locator('[data-dashboard-module]').evaluateAll(es=>es.map(e=>e.dataset.dashboardModule)),['start-workout',id]);
   assert.equal(await p.locator('[data-dashboard-module=start-workout] [data-action=quick-templates]').count(),1);
   if(id==='monthly-workouts'){assert.equal(await p.locator('.monthly-workouts-total>strong').innerText(),'2');assert.match(await p.locator('.monthly-workouts-total').innerText(),/1 training day/);}
   if(id==='template-chooser'){
    assert.equal(await p.locator('.dashboard-template-option').count(),4);await p.locator('.dashboard-template-option').first().click();await p.locator('[data-action=close-modal]').last().click();
    await p.locator('.dashboard-template-chooser [data-action=quick-templates]').click();await p.locator('.template-chooser').waitFor();await p.locator('[data-action=close-modal]').last().click();
   }
   if(id==='muscle-distribution'){assert.equal(await p.evaluate(()=>WorkoutPreferences.get().analyticsArchive['muscle-distribution']),undefined);assert(await p.evaluate(()=>!!WorkoutPreferences.get().analyticsArchive['core-overview']));}
   await p.screenshot({path:evidence+'/dashboard-'+id+'.png'});
   await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert.deepEqual(await p.evaluate(()=>WorkoutPreferences.get().dashboard.modules),['start-workout',id]);assert.equal(await records(),baseline);await context.setOffline(false);
  }
  // A real account in the disposable server takes the short path, resumes its
  // chosen widget offline and sends a plan that initialises another device.
  const tc=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),t=await tc.newPage();t.on('pageerror',e=>errors.push(e.message));
  await t.goto(base+'/space/jess/1/#access='+codes.tester);await t.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  await t.locator('[data-setup-step=quick]').waitFor();await t.locator('[data-setup-field=name]').fill('New Tester');await t.locator('[data-setup-field=consent]').check();await t.locator('[data-action=onboarding-v2-quick-next]').click();
  await t.locator('[data-setup-field=dashboardChoice][value=template-chooser]').check();await tc.setOffline(true);await t.reload();await t.waitForFunction(()=>WorkoutStore.getState().initialized);assert(await t.locator('[data-setup-field=dashboardChoice][value=template-chooser]').isChecked());
  await t.locator('.setup-dashboard-choice img').evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
  await t.locator('[data-action=onboarding-v2-back]').click();await t.locator('[data-setup-step=quick]').waitFor();assert.equal(await t.locator('[data-setup-field=name]').inputValue(),'New Tester');await t.locator('[data-action=onboarding-v2-quick-next]').click();await t.locator('[data-action=onboarding-v2-next]').click();await t.locator('[data-action=onboarding-v2-apply]').click();await t.waitForFunction(()=>!document.querySelector('.onboarding-preview'));
  assert.deepEqual(await t.evaluate(()=>WorkoutPreferences.get().dashboard.modules),['start-workout','template-chooser']);assert.equal(await t.locator('.dashboard-template-chooser [data-action=new-template]').count(),4);
  await tc.setOffline(false);await t.waitForFunction(()=>!localStorage.getItem('workout.alpha.setup-pending'));
  const nc=await browser.newContext(),np=await nc.newPage();np.on('pageerror',e=>errors.push(e.message));await np.goto(base+'/space/jess/1/#access='+codes.tester);await np.waitForFunction(()=>WorkoutStore.getState().initialized&&localStorage.getItem('workout.alpha.setup-applied'));
  assert.deepEqual(await np.evaluate(()=>WorkoutPreferences.get().dashboard.modules),['start-workout','template-chooser']);assert.equal(await np.locator('.onboarding-preview').count(),0);assert.equal(await np.evaluate(()=>WorkoutPreferences.get().introSetup.dashboardChoice),'template-chooser');
  assert.equal(await records(),baseline);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,evidence,checks:['five applied layouts','static/offline previews','phone/desktop geometry','repeat setup and cancellation','other presets and records retained','monthly counting','template links and independent starter chooser action','offline account draft/application','new device initialisation']}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
