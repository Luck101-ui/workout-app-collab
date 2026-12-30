const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn,execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{const dir=fs.mkdtempSync('/tmp/alpha-browser-'),base='http://127.0.0.1:18741';
 const codes=JSON.parse(execFileSync('python3',['-B','-c',`from accounts import Accounts\nfrom database import Database\nimport json\na=Accounts('${dir}/accounts',Database('${dir}/owner.sqlite3'))\nprint(json.dumps({'owner':a.bootstrap(),'jess':a.admin({'kind':'owner'},{'action':'rotate-code','id':'jess'})['code']}))`],{cwd:require('node:path').resolve(__dirname,'..')}));
 const server=spawn('python3',['-B','server.py','--port','18741','--db',dir+'/owner.sqlite3','--accounts-root',dir+'/accounts'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{for(let i=0;i<50;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu']});const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));

 // Walk the same controls a new user sees; no developer screen selectors.
 async function setup(page,context,name,offline=false){
  const stage=key=>page.locator(`[data-setup-step="${key}"]`),forward=()=>page.locator('[data-action="onboarding-v2-next"]').click();
  const clean=async()=>{assert.equal(await page.locator('.onboarding-toolbar,#setup-screen').count(),0);assert.equal(await page.locator('#alpha-space-banner').isVisible(),false);assert.equal(await page.locator('.onboarding-account').count(),1);const r=await page.locator('.setup-footer').boundingBox(),v=page.viewportSize();assert(r.y>=0&&r.y+r.height<=v.height+1);assert(await page.locator('.onboarding-account').evaluate(e=>e.scrollWidth<=e.clientWidth+1));};
  await stage('profile').waitFor();await clean();
  assert.equal(await page.locator('[data-setup-field="consent"]').isChecked(),false);
  await page.keyboard.press('Escape');await stage('profile').waitFor();
  await forward();assert.match(await page.getByRole('alert').innerText(),/confirm/);
  await page.locator('[data-setup-field="consent"]').check();
  await page.locator('[data-setup-field="name"]').fill(' ');await forward();assert.match(await page.getByRole('alert').innerText(),/display name/);await page.locator('[data-setup-field="name"]').fill(name);await page.locator('[data-setup-field="units"]').selectOption('imperial');
  await page.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);await page.reload();await page.waitForFunction(()=>WorkoutStore.getState().initialized);await stage('profile').waitFor();assert.equal(await page.locator('[data-setup-field="name"]').inputValue(),name);assert.equal(await page.locator('[data-setup-field="units"]').inputValue(),'imperial');await clean();await context.setOffline(false);
  if(name==='Fresh Demo')for(const v of [{width:320,height:568},{width:430,height:932},{width:844,height:390}]){await page.setViewportSize(v);await page.evaluate(()=>document.documentElement.style.fontSize='120%');await clean();}
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
  await forward();await stage('experience').waitFor();
  await page.locator('[data-setup-field=experience][value=experienced]').check();
  await forward();await stage('familiarity').waitFor();
  assert(await page.locator('[data-setup-field=familiarity][value=detailed]').isChecked());
  await page.locator('[data-setup-field=support]').selectOption('occasional');
  await forward();await stage('goals').waitFor();
  await page.locator('[data-setup-field=selectedGoal][value=hypertrophy]').check();
  await forward();await stage('dashboard').waitFor();
  await page.locator('[data-setup-field=structure][value=spontaneous]').check();
  await forward();await stage('nutrition').waitFor();await forward();
  await stage('ready').waitFor();await clean();await page.screenshot({path:dir+'/'+name+'-ready.png'});
  if(offline)await context.setOffline(true);await page.locator('[data-action="onboarding-v2-apply"]').click();await page.waitForFunction(()=>!document.querySelector('.onboarding-preview'));
  const prefs=await page.evaluate(()=>WorkoutPreferences.get());assert.equal(prefs.unitSystem,'imperial');assert.equal(prefs.introSetup.familiarity,'detailed');assert.equal(prefs.rirEnabled,true);assert.equal(prefs.rpeEnabled,true);assert.equal(prefs.executionEnabled,true);assert.equal(prefs.advancedAnalytics,true);assert.equal(prefs.programming,true);assert.equal(prefs.introSetup.support,'occasional');assert.deepEqual(prefs.introSetup.configuration.selectedGoals,['hypertrophy']);assert.equal(await page.evaluate(()=>WorkoutProfile.read().name),name);assert.equal(await page.evaluate(()=>WorkoutStore.getState().sessions.length),0);assert(await page.locator('#alpha-space-banner').isVisible());await page.locator('.setup-starting-guide').waitFor();assert.equal(await page.locator('.setup-starting-guide .setup-starting-steps').count(),0);await page.screenshot({path:dir+'/'+name+'-configured.png'});
 }
 await p.goto(base+'/#access='+codes.owner);await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.evaluate(()=>{localStorage.setItem('workout.profile',JSON.stringify({name:'Owner untouched'}));});
 await p.getByRole('button',{name:'Settings',exact:true}).click();await p.locator('[data-section="alpha-testers"]').click();await p.locator('[data-alpha="manage"][data-id="jess"]').waitFor();
 await p.screenshot({path:dir+'/manager.png',fullPage:true});
 await p.goto(base+'/space/demo-fresh/1/#access='+codes.owner);await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-setup-step="profile"]').waitFor();
 assert.equal(await p.evaluate(()=>WorkoutProfile.read().name),'');
 await setup(p,ctx,'Fresh Demo');
 await p.evaluate(()=>localStorage.setItem('workout.demo-marker','fresh'));await p.locator('#app [data-action="quick-start"]').first().click();await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending);assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions.length),1);
 await ctx.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions.length),1);assert.equal(await p.evaluate(()=>WorkoutProfile.read().name),'Fresh Demo');
 await p.evaluate(async()=>{const s=WorkoutStore.getState().sessions[0];await WorkoutStore.save('session',{...s,name:'Offline demo edit'});});assert.equal(await p.evaluate(()=>WorkoutStore.getState().pending),1);
 await ctx.setOffline(false);await p.goto(base+'/space/demo-import/1/#access='+codes.owner);await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions.length),0);assert.equal(await p.evaluate(()=>localStorage.getItem('workout.demo-marker')),null);
 await p.goto(base+'/');await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await p.evaluate(()=>WorkoutProfile.read().name),'Owner untouched');assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions.length),0);
 await p.goto(base+'/space/demo-fresh/1/');await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending);assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions[0].name),'Offline demo edit');
 const reset=await p.evaluate(async()=>{const r=await fetch('/api/accounts/admin',{method:'POST',headers:{'Content-Type':'application/json','X-Workout-Client':'workout-web'},body:JSON.stringify({action:'reset',id:'demo-fresh'})});return r.status;});assert.equal(reset,200);assert.equal(await p.evaluate(async()=>(await fetch('/api/state')).status),409);
 await p.goto(base+'/space/demo-fresh/2/#access='+codes.owner);await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions.length),0);assert.equal(await p.evaluate(()=>localStorage.getItem('workout.demo-marker')),null);
 const manifest=await (await fetch(base+'/space/jess/1/manifest.webmanifest')).json();assert.equal(manifest.start_url,'/space/jess/1/');
 const jc=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),j=await jc.newPage();j.on('pageerror',e=>errors.push(e.message));await j.goto(base+'/space/jess/1/#access='+codes.jess);await j.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await j.evaluate(()=>WorkoutAccounts.context.admin),false);
 await setup(j,jc,'Jess',true);await jc.setOffline(false);await j.waitForFunction(()=>!localStorage.getItem('workout.alpha.setup-pending'));
 assert.equal(await j.evaluate(async()=> (await fetch('/api/state',{headers:{'X-Workout-Space':'owner'}})).status),200); // wrapper forces Jess, never owner
 await j.locator('#app [data-action="quick-start"]').first().click();await j.evaluate(()=>WorkoutStore.sync());await j.waitForFunction(()=>!WorkoutStore.getState().pending);await jc.setOffline(true);await j.reload();await j.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await j.evaluate(()=>WorkoutStore.getState().sessions.length),1);await j.screenshot({path:dir+'/jess-offline.png',fullPage:true});
 // A different device initialises from the saved plan, then preserves later local edits.
 const nc=await browser.newContext({viewport:{width:390,height:844}}),np=await nc.newPage();np.on('pageerror',e=>errors.push(e.message));await np.goto(base+'/space/jess/1/#access='+codes.jess);await np.waitForFunction(()=>WorkoutStore.getState().initialized&&localStorage.getItem('workout.alpha.setup-applied'));assert.equal(await np.locator('.onboarding-preview').count(),0);assert.equal(await np.evaluate(()=>WorkoutPreferences.get().introSetup.support),'occasional');assert.equal(await np.evaluate(()=>WorkoutPreferences.get().advancedAnalytics),true);assert.equal(await np.evaluate(()=>WorkoutProfile.read().name),'Jess');await np.evaluate(()=>localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),rirEnabled:false})));await np.reload();await np.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await np.evaluate(()=>WorkoutPreferences.get().rirEnabled),false);await nc.close();
 // Legacy account drafts migrate without applying settings or skipping the new questions.
 await p.goto(base+'/space/demo-fresh/2/#access='+codes.owner);await p.waitForFunction(()=>WorkoutStore.getState().initialized);
 const beforeMigration=await p.evaluate(()=>JSON.stringify({settings:WorkoutPreferences.get(),profile:WorkoutProfile.read(),sessions:WorkoutStore.getState().sessions}));
 await p.evaluate(()=>localStorage.setItem('workout.alpha.setup-draft',JSON.stringify({type:'onboarding',live:true,step:11,draft:{appearance:{theme:'graphite',scheme:'light'},name:'Legacy resume',email:'',consent:true,account:'demo',goals:['Build muscle'],experience:'Some experience',days:'3',place:'Gym',units:'imperial',reminders:false}})));
 await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-setup-step="profile"]').waitFor();
 assert.equal(await p.locator('[data-onboarding-step],.onboarding-toolbar').count(),0);
 assert.equal(await p.evaluate(()=>JSON.stringify({settings:WorkoutPreferences.get(),profile:WorkoutProfile.read(),sessions:WorkoutStore.getState().sessions})),beforeMigration);
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('workout.alpha.setup-draft')).draft.scheme),'light');
 assert(await p.locator('[data-setup-field="consent"]').isChecked());
 assert.equal(await p.locator('[data-setup-field="name"]').inputValue(),'Legacy resume');
 assert.equal(await p.locator('[data-setup-field="units"]').inputValue(),'imperial');
 const next=()=>p.locator('[data-action="onboarding-v2-next"]').click();
 await next();await p.locator('[data-setup-step="experience"]').waitFor();
 assert(await p.locator('[data-setup-field="experience"][value="developing"]').isChecked());
 await next();await p.locator('[data-setup-step="familiarity"]').waitFor();await p.locator('[data-setup-field="familiarity"][value="some"]').check();
 await ctx.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-setup-step="familiarity"]').waitFor();assert(await p.locator('[data-setup-field="familiarity"][value="some"]').isChecked());await ctx.setOffline(false);
 await next();await p.locator('[data-setup-step="goals"]').waitFor();
 assert(await p.locator('[data-setup-field=selectedGoal][value=hypertrophy]').isChecked());
 await next();await p.locator('[data-setup-step=dashboard]').waitFor();
 await next();await p.locator('[data-setup-step=nutrition]').waitFor();
 await next();await p.locator('[data-setup-step=ready]').waitFor();
 await p.screenshot({path:dir+'/legacy-migrated-ready.png'});
 await p.locator('[data-action="onboarding-v2-apply"]').click();await p.waitForFunction(()=>!document.querySelector('.onboarding-preview'));await p.waitForFunction(()=>!localStorage.getItem('workout.alpha.setup-pending'));
 assert.equal(await p.evaluate(()=>WorkoutProfile.read().name),'Legacy resume');assert.equal(await p.evaluate(()=>WorkoutPreferences.get().introSetup.familiarity),'some');assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions.length),0);assert.equal(await p.evaluate(()=>localStorage.getItem('workout.alpha.setup-draft')),null);assert.equal(await p.evaluate(()=>JSON.parse(WorkoutAccounts.context.account.setup).setupVersion),2);
 await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await p.locator('.onboarding-preview').count(),0);
 // Restart setup uses the same current flow without resetting the account generation.
 assert.equal(await p.evaluate(async()=>(await fetch('/api/accounts/admin',{method:'POST',headers:{'Content-Type':'application/json','X-Workout-Client':'workout-web'},body:JSON.stringify({action:'restart-setup',id:'demo-fresh'})})).status),200);
 await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-setup-step="profile"]').waitFor();assert.equal(await p.locator('[data-onboarding-step]').count(),0);assert.equal(await p.evaluate(()=>WorkoutProfile.read().name),'Legacy resume');assert.equal(await p.evaluate(()=>WorkoutStore.getState().sessions.length),0);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,evidence:dir}));
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
