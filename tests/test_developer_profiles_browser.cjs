const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/developer-profiles-'),base='http://127.0.0.1:18742';
 const codes=JSON.parse(execFileSync('python3',['-B','-c',`from accounts import Accounts\nfrom database import Database\nimport json\na=Accounts('${dir}/accounts',Database('${dir}/owner.sqlite3'))\nprint(json.dumps({'owner':a.bootstrap(),'jess':a.admin({'kind':'owner'},{'action':'rotate-code','id':'jess'})['code']}))`],{cwd:require('node:path').resolve(__dirname,'..')}));
 const server=spawn('python3',['-B','server.py','--port','18742','--db',dir+'/owner.sqlite3','--accounts-root',dir+'/accounts'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
 for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto(base+'/#access='+codes.owner);await p.waitForFunction(()=>WorkoutStore.getState().initialized);
 await p.getByRole('button',{name:'Settings',exact:true}).click();
 // Theme matches the user's screenshot, while keeping only disposable fixture preferences.
 await p.locator('[data-section="display"]').click();
 await p.locator('[data-section="style"]').click();
 const themes=await p.locator('#appearance-theme option').evaluateAll(os=>os.map(o=>({value:o.value,text:o.textContent})));
 const purple=themes.find(t=>/axo/i.test(t.text));if(purple)await p.locator('#appearance-theme').selectOption(purple.value);
 await p.locator('#appearance-flourishes').selectOption('minimal');
 await p.locator('[data-action="settings-back"]').click();
 await p.locator('[data-action="settings-back"]').click();
 const group=p.locator('.settings-index-group').filter({has:p.getByRole('heading',{name:'Developer',exact:true})});
 assert.equal(await group.locator('.settings-link').count(),4);
 await group.locator('[data-section="setup-launcher"]').waitFor();
 await group.scrollIntoViewIfNeeded();await p.screenshot({path:dir+'/01-developer-settings.png'});
 await p.locator('[data-section="developer"]').click();await p.getByRole('heading',{name:'Flourish appearance',exact:true}).waitFor();assert.equal(await p.locator('[data-section="alpha-testers"]').count(),0);await p.locator('[data-action="settings-back"]').click();
 await p.locator('[data-section="alpha-testers"]').click();await p.locator('[data-alpha="manage"][data-id="jess"]').waitFor();assert.equal(await p.locator('.alpha-profile-row').count(),1);assert.equal(await p.locator('[data-alpha="reset"]').count(),0);await p.screenshot({path:dir+'/02-alpha-testers.png'});
 await p.locator('[data-alpha="manage"]').click();await p.getByRole('heading',{name:'Jess',exact:true}).waitFor();assert.equal(await p.locator('[data-alpha="access"]').isVisible(),false);await p.screenshot({path:dir+'/03-tester-profile.png'});
 await p.getByText('Manage profile',{exact:true}).click();await p.locator('[data-alpha="access"]').click();await p.getByText('Access suspended',{exact:true}).waitFor();await p.getByText('Manage profile',{exact:true}).click();await p.locator('[data-alpha="access"]').click();await p.getByText('Access enabled',{exact:true}).waitFor();
 await p.locator('[data-alpha="inspect"]').click();await p.getByRole('dialog',{name:'Jess · Read-only support'}).waitFor();await p.getByRole('button',{name:'Close',exact:true}).click();
 await p.getByRole('button',{name:'Back to Alpha testers',exact:true}).click();assert.equal(await p.locator('.alpha-profile-row').count(),1);await p.getByRole('button',{name:'Back to Settings',exact:true}).click();
 await p.locator('[data-section="demo-profiles"]').click();await p.locator('[data-alpha="manage"][data-id="demo-fresh"]').waitFor();assert.equal(await p.locator('.alpha-profile-row').count(),2);assert.equal(await p.locator('[data-id="jess"]').count(),0);await p.screenshot({path:dir+'/04-demo-profiles.png'});
 await p.locator('[data-alpha="manage"][data-id="demo-fresh"]').click();await p.getByRole('heading',{name:'Fresh user',exact:true}).waitFor();assert.equal(await p.locator('[data-alpha="rotate-code"]').count(),0);await p.screenshot({path:dir+'/05-demo-profile.png'});
 await p.getByText('Manage profile',{exact:true}).click();await p.locator('[data-alpha="duplicate"]').click();await p.getByRole('button',{name:'Back to Demo profiles',exact:true}).click();await p.waitForFunction(()=>document.querySelectorAll('.alpha-profile-row').length===3);
 await p.locator('[data-alpha="create"]').click();await p.getByLabel('Name',{exact:true}).fill('Long illustrative demo profile name for small phone layout');await p.getByRole('button',{name:'Create account',exact:true}).click();await p.waitForFunction(()=>document.querySelectorAll('.alpha-profile-row').length===4);assert.equal(await p.locator('dialog[open]').count(),0);
 for(const width of [320,390,430,960]){await p.setViewportSize({width,height:844});await p.waitForTimeout(100);assert.ok(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));const buttons=await p.locator('.alpha-profile-row').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().height));assert.ok(buttons.every(h=>h>=44));}
 // Long profile headings and enlarged text stay within a narrow screen.
 await p.setViewportSize({width:320,height:640});await p.locator('.alpha-profile-row').filter({hasText:'Long illustrative'}).click();
 assert.ok(await p.locator('.sheet').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 await p.getByRole('button',{name:'Back to Demo profiles',exact:true}).click();await p.getByRole('button',{name:'Back to Settings',exact:true}).click();
 await p.locator('[data-section="accessibility"]').click();await p.locator('#accessibility-size').selectOption('120');await p.locator('[data-action="settings-back"]').click();await p.locator('[data-section="display"]').click();
 await p.locator('[data-section="style"]').click();
 await p.locator('#appearance-scheme').selectOption('light');
 await p.locator('[data-action="settings-back"]').click();
 await p.locator('[data-action="settings-back"]').click();
 await p.locator('[data-section="demo-profiles"]').click();
 assert.ok(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 await p.locator('.alpha-profile-row').first().focus();await p.keyboard.press('Enter');await p.getByRole('heading',{name:'Fresh user',exact:true}).waitFor();await p.getByRole('button',{name:'Back to Demo profiles',exact:true}).click();
 // A failed refresh is recoverable without repeatedly requesting the server.
 await p.route('**/api/accounts/admin',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Temporarily unavailable'})}));await p.locator('[data-alpha="refresh"]').click();await p.getByRole('status').filter({hasText:'Temporarily unavailable'}).waitFor();await p.unroute('**/api/accounts/admin');await p.locator('[data-alpha="refresh"]').click();await p.waitForFunction(()=>document.querySelectorAll('.alpha-profile-row').length===4);
 await p.getByRole('button',{name:'Back to Settings',exact:true}).click();await p.getByRole('searchbox',{name:'Search settings'}).fill('demo');assert.ok(await p.locator('[data-section="demo-profiles"]').isVisible());assert.equal(await p.locator('[data-section="alpha-testers"]').isVisible(),false);
 // No creation, access-code, backup or reset operation was needed for screenshots.
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,evidence:dir}));
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
