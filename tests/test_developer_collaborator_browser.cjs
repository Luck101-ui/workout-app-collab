const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/developer-collaborator-'),base='http://127.0.0.1:18743';
 const owner=execFileSync('python3',['-B','-c',`from accounts import Accounts\nfrom database import Database\na=Accounts('${dir}/accounts',Database('${dir}/owner.sqlite3'))\nprint(a.bootstrap())`],{cwd:require('node:path').resolve(__dirname,'..'),encoding:'utf8'}).trim();
 const server=spawn('python3',['-B','server.py','--port','18743','--db',dir+'/owner.sqlite3','--accounts-root',dir+'/accounts'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try {
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const ownerCtx=await browser.newContext({viewport:{width:390,height:844}}),p=await ownerCtx.newPage(),errors=[];
  p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  const boot=page=>page.waitForFunction(()=>window.WorkoutStore?.getState().initialized);
  const settings=async(page,section)=>{await page.getByRole('button',{name:'Settings',exact:true}).click();await page.locator(`[data-section="${section}"]`).click();};
  const closeSettings=page=>page.getByRole('button',{name:'Close',exact:true}).click();
  await p.goto(base+'/#access='+owner);await boot(p);
  await settings(p,'alpha-testers');await p.locator('[data-alpha="manage"][data-id="jess"]').waitFor();
  await p.getByRole('button',{name:'+ Add developer profile',exact:true}).click();
  await p.getByLabel('Name',{exact:true}).fill('Dimas');await p.getByRole('button',{name:'Create account',exact:true}).click();
  await p.getByRole('dialog',{name:'Private account access'}).waitFor();
  const url=await p.getByLabel('Account link',{exact:true}).inputValue(),code=await p.getByLabel('Private access code',{exact:true}).inputValue();
  const path=new URL(url).searchParams.get('space'),id=path.split('/')[2];
  await p.getByRole('button',{name:'Close',exact:true}).click();
  await p.locator(`[data-alpha="manage"][data-id="${id}"]`).waitFor();
  assert.match(await p.locator(`[data-id="${id}"]`).innerText(),/Developer/);
  for(const width of [320,390,960]){await p.setViewportSize({width,height:844});assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));}
  await p.setViewportSize({width:390,height:844});await p.screenshot({path:dir+'/owner-developer-list.png'});
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),d=await ctx.newPage();d.setDefaultTimeout(15000);d.on('pageerror',e=>errors.push(e.message));d.on('dialog',dialog=>dialog.accept());
  await d.goto(url+'#access='+code);await boot(d);
  await d.locator('[data-setup-step="quick"]').waitFor();assert.equal(await d.locator('[data-setup-field="name"]').inputValue(),'Dimas');
  assert.match(await d.locator('.setup-data-explanation').textContent(),/account administrators/);
  assert.equal(await d.locator('.setup-data-explanation').evaluate(e=>e.open),false);
  assert.equal(await d.locator('[data-setup-field="consent"]').isChecked(),false);
  await d.locator('[data-action="onboarding-v2-quick-next"]').click();assert.match(await d.getByRole('alert').innerText(),/confirm/);
  for(const [width,height,text] of [[390,640,'100%'],[320,568,'120%'],[430,760,'100%']]){
   await d.setViewportSize({width,height});await d.evaluate(text=>document.documentElement.style.fontSize=text,text);
   assert(await d.locator('.onboarding-preview').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   const footer=await d.locator('.setup-footer').boundingBox();assert(footer.y>=0&&footer.y+footer.height<=height+1);
   await d.locator('[data-setup-field="consent"]').scrollIntoViewIfNeeded();const consent=await d.locator('.setup-quick-consent').boundingBox();assert(consent.y+consent.height<=footer.y+1);
  }
  await d.setViewportSize({width:390,height:640});await d.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
  await d.getByText('About your data',{exact:true}).click();assert(await d.locator('.setup-data-explanation').evaluate(e=>e.open));
  await d.getByText('About your data',{exact:true}).click();await d.locator('.onboarding-content').evaluate(e=>e.scrollTop=0);
  await d.locator('[data-setup-field="consent"]').check();await d.locator('[data-setup-field="consent"]').uncheck();
  await d.screenshot({path:dir+'/quick-onboarding.png'});
  const continueBox=await d.locator('.setup-footer').boundingBox(),optionsBox=await d.locator('[data-action="onboarding-v2-detailed"]').boundingBox();assert(optionsBox.y+optionsBox.height<=continueBox.y);
  await d.waitForFunction(()=>navigator.serviceWorker.controller);await ctx.setOffline(true);await d.locator('[data-setup-field="units"]').selectOption('imperial');await d.reload();await boot(d);
  assert.equal(await d.locator('[data-setup-field="name"]').inputValue(),'Dimas');assert.equal(await d.locator('[data-setup-field="units"]').inputValue(),'imperial');assert.equal(await d.locator('[data-setup-field="consent"]').isChecked(),false);await ctx.setOffline(false);
  await d.locator('[data-action="onboarding-v2-detailed"]').click();await d.locator('[data-setup-step="appearance"]').waitFor();
  await d.reload();await boot(d);await d.locator('[data-setup-step="appearance"]').waitFor();
  // Restore the disposable account's unfinished quick draft to continue the existing end-to-end test.
  await d.evaluate(()=>{const draft=JSON.parse(localStorage.getItem('workout.alpha.setup-draft'));draft.quickStart=true;localStorage.setItem('workout.alpha.setup-draft',JSON.stringify(draft));});await d.reload();await boot(d);

  await d.locator('[data-setup-field="consent"]').check();await d.locator('[data-action="onboarding-v2-quick-next"]').click();
  await d.locator('[data-setup-field="dashboardChoice"][value="weekly-workouts"]').check();
  for(let i=0;i<4&&!await d.locator('[data-setup-step="ready"]').count();i++)await d.locator('[data-action="onboarding-v2-next"]').click();
  await d.locator('[data-action="onboarding-v2-apply"]').click();await d.waitForFunction(()=>!document.querySelector('.onboarding-preview')&&!localStorage.getItem('workout.alpha.setup-pending'));
  assert.equal(await d.evaluate(()=>WorkoutProfile.read().name),'Dimas');assert.equal(await d.evaluate(()=>WorkoutStore.getState().sessions.length),0);
  assert.equal(await d.locator('#alpha-space-banner a').count(),0);
  await settings(d,'alpha-testers');await d.locator('[data-alpha="manage"][data-id="jess"]').waitFor();
  assert.equal(await d.locator('[data-kind="developer"]').count(),0);assert.equal(await d.locator(`[data-id="${id}"]`).count(),0);
  await d.getByText('Your devices',{exact:true}).click();await d.getByRole('button',{name:'Connect my other device',exact:true}).click();
  const ownLink=await d.getByLabel('Private administrator link').inputValue();assert.equal(new URL(ownLink).searchParams.get('space'),path);assert.equal(new URLSearchParams(new URL(ownLink).hash.slice(1)).get('access'),code);
  await d.getByRole('button',{name:'Close',exact:true}).click();
  await d.locator('[data-alpha="manage"][data-id="jess"]').click();await d.getByText('Manage profile',{exact:true}).click();await d.locator('[data-alpha="access"]').click();await d.getByText('Access suspended',{exact:true}).waitFor();
  await d.getByText('Manage profile',{exact:true}).click();await d.locator('[data-alpha="access"]').click();await d.getByText('Access enabled',{exact:true}).waitFor();
  await d.locator('[data-alpha="inspect"]').click();await d.getByRole('dialog',{name:'Jess · Read-only support'}).waitFor();await d.getByRole('button',{name:'Close',exact:true}).click();
  await d.getByRole('button',{name:'Back to Alpha testers',exact:true}).click();await d.getByRole('button',{name:'Back to Settings',exact:true}).click();await d.locator('[data-section="demo-profiles"]').click();
  await d.locator('[data-id="demo-fresh"]').waitFor();await d.screenshot({path:dir+'/developer-demo-manager.png'});
  await d.locator('[data-id="demo-fresh"]').click();await d.locator('[data-alpha="open"]').click();await boot(d);await d.locator('[data-setup-step="quick"]').waitFor();
  // Complete only the disposable demo fixture so the return link is visible.
  await d.locator('[data-setup-field="consent"]').check();await d.locator('[data-action="onboarding-v2-quick-next"]').click();await d.locator('[data-setup-field="dashboardChoice"][value="weekly-workouts"]').check();
  for(let i=0;i<4&&!await d.locator('[data-setup-step="ready"]').count();i++)await d.locator('[data-action="onboarding-v2-next"]').click();
  await d.locator('[data-action="onboarding-v2-apply"]').click();await d.waitForFunction(()=>!document.querySelector('.onboarding-preview'));
  await d.getByRole('link',{name:'Return to my profile',exact:true}).click();await boot(d);assert.equal(new URL(d.url()).pathname,path);assert.equal(await d.evaluate(()=>WorkoutProfile.read().name),'Dimas');
  await d.waitForFunction(()=>navigator.serviceWorker.controller);await ctx.setOffline(true);await d.reload();await boot(d);assert.equal(await d.evaluate(()=>WorkoutProfile.read().name),'Dimas');await ctx.setOffline(false);
  const forbidden=await fetch(base+'/api/state',{headers:{Authorization:'Bearer '+code,'X-Workout-Space':'owner','X-Workout-Generation':'1'}});assert.equal(forbidden.status,403);
  await p.locator(`[data-id="${id}"]`).click();await p.getByText('Manage profile',{exact:true}).click();await p.locator('[data-alpha="access"]').click();await p.getByText('Access suspended',{exact:true}).waitFor();
  assert.equal((await fetch(base+'/api/accounts/context',{headers:{Authorization:'Bearer '+code,'X-Workout-Space':id,'X-Workout-Generation':'1'}})).status,401);
  assert.equal((await fetch(base+'/api/accounts/context',{headers:{Authorization:'Bearer '+owner}})).status,200);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,evidence:dir,scenarios:['owner creation and revocation','developer onboarding','tester management','demo roundtrip','own-device link','offline profile','owner isolation']}));
 } finally {if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
