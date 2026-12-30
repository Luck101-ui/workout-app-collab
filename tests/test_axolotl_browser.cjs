const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{
 const tmp=fs.mkdtempSync('/tmp/axolotl-qa-'),out=process.env.AXO_OUT||'/tmp/workout-axolotl-soft-qa';fs.mkdirSync(out,{recursive:true});
 const base=process.env.AXO_BASE||'http://127.0.0.1:18879',server=process.env.AXO_BASE?null:spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18879','--db',tmp+'/qa.db']);let browser;
 try{
 if(server)await new Promise((ok,no)=>{server.stdout.once('data',ok);server.stderr.on('data',()=>{});server.once('exit',c=>no(Error('server '+c)))});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));let writes=0;
 await context.route('**/api/**',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes++;return r.abort()}return r.continue()});
 await p.goto(base);await p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&!WorkoutStore.getState().syncing&&window.WorkoutGroupsStore?.get());await p.waitForFunction(()=>navigator.serviceWorker.controller);
 const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','exercises'].map(k=>WorkoutStore.getState()[k]))),baseline=await records();
 const checkToolbar=async()=>{assert.equal(await p.getByRole('button',{name:'Profile',exact:true}).locator('.icon').count(),1);assert.equal(await p.getByRole('button',{name:'Profile',exact:true}).locator('.person-avatar').count(),0);};
 const profile=()=>p.getByRole('button',{name:'Profile',exact:true}).click(),back=()=>p.getByRole('button',{name:'Back',exact:true}).click(),close=()=>p.locator('#modal-root [data-action=close-modal]').click();
 assert.equal(await p.evaluate(()=>WorkoutProfile.read().avatar),'axolotl');await p.evaluate(()=>WorkoutPreferences.setFlourishLevel('minimal'));
 // Old assigned defaults render as the mascot without overwriting saved identities.
 await p.evaluate(()=>localStorage.setItem('workout.profile',JSON.stringify({name:'Avatar Tester',fullName:'Retained name',metrics:['sets'],avatar:'owl',photo:''})));
 await p.reload();await p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&!WorkoutStore.getState().syncing&&window.WorkoutGroupsStore?.get());
 await checkToolbar();await profile();assert.equal(await p.locator('.profile-avatar-button .avatar-axolotl').count(),1);
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('workout.profile')).avatar),'owl');
 const themes=await p.evaluate(()=>Object.keys(WorkoutAppearance.themes)),colours={};
 for(const theme of themes)for(const scheme of ['light','dark'])for(const width of [320,390,960]){
  await p.setViewportSize({width,height:844});await p.evaluate(v=>WorkoutAppearance.apply({...WorkoutPreferences.get(),...v,textSize:120}),{theme,scheme});
  const info=await p.locator('.profile-avatar-button .person-avatar').evaluate(e=>{const s=getComputedStyle(e),svg=e.querySelector('svg'),face=getComputedStyle(svg),b=e.parentElement.getBoundingClientRect();return {width:s.width,height:s.height,radius:s.borderRadius,color:face.color,surface:getComputedStyle(svg.querySelector('circle')).fill,ring:svg.querySelector('circle').getAttribute('stroke'),target:[b.width,b.height],overflow:document.documentElement.scrollWidth>innerWidth}});
  assert.deepEqual([info.width,info.height,info.radius],['80px','80px','50%']);assert(info.target.every(n=>n>=44));assert.equal(info.ring,null);assert(!info.overflow);colours[theme+'-'+scheme]=info;
  if(width===390)await p.screenshot({path:out+'/'+theme+'-'+scheme+'.png'});
 }
 assert.notEqual(colours['graphite-light'].surface,colours['graphite-dark'].surface);assert.notEqual(colours['graphite-light'].color,colours['graphite-dark'].color);
 await p.setViewportSize({width:390,height:844});await p.emulateMedia({colorScheme:'light'});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme:'midnight',scheme:'system',accent:'#b94eaa'}));const light=await p.locator('.avatar-axolotl').evaluate(e=>getComputedStyle(e).color);
 await p.emulateMedia({colorScheme:'dark'});await p.waitForFunction(old=>getComputedStyle(document.querySelector('.avatar-axolotl')).color!==old,light);
 await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme:'graphite',scheme:'dark',increaseContrast:true}));assert.equal(await p.locator('.profile-avatar-button .avatar-axolotl').count(),1);
 await p.locator('[data-action=profile-avatar-open]').click();assert.equal(await p.locator('[data-action=profile-avatar-default]').getAttribute('aria-pressed'),'true');assert.equal(await p.locator('.avatar-choice').count(),10);await p.screenshot({path:out+'/picker.png'});
 await p.locator('[data-avatar=fox]').click();await close();assert.equal(await p.evaluate(()=>WorkoutProfile.read().avatarChosen),false);
 await p.locator('[data-action=profile-avatar-open]').click();await p.locator('[data-avatar=fox]').click();await p.locator('[data-action=profile-avatar-save]').click();assert.equal(await p.evaluate(()=>WorkoutProfile.read().avatarChosen),true);assert.equal(await p.locator('.profile-avatar-button .avatar-axolotl').count(),0);
 await p.locator('[data-action=profile-avatar-open]').click();await p.locator('[data-avatar=axolotl]').click();await p.locator('[data-action=profile-avatar-save]').click();await back();
 await p.locator('[data-tab=groups]').click();await p.evaluate(()=>WorkoutGroupsStore.command('demo',{},[]));await p.locator('[data-action=groups-open]').filter({hasText:'2026 Hike Everest'}).click();await p.locator('[data-action=groups-page][data-page=activity]').click();await p.locator('.group-post').first().waitFor();await checkToolbar();
 assert.equal(await p.locator('.group-post-header .avatar-axolotl').count(),25);
 await p.locator('[data-action=groups-back]').click();await p.locator('[data-social-trigger][tabindex="0"]').click();await p.locator('[data-view=friends][data-action=groups-view]').click();assert.equal(await p.locator('.friends-contacts .avatar-axolotl').count(),9);await p.waitForFunction(()=>!document.querySelector('#toast').classList.contains('visible'));await p.screenshot({path:out+'/friends.png'});
 const social=await p.evaluate(()=>JSON.stringify(WorkoutGroupsStore.backup().data));
 // A viewer's private contact image wins; removing it restores the mascot.
 const photo=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.fillStyle='#bd704a';x.fillRect(0,0,64,64);return c.toDataURL('image/png')});
 const id=await p.locator('.friends-contacts .friend-open').first().getAttribute('data-id');
 await p.evaluate(async ({id,photo})=>WorkoutContactPhotos.save(id,{photo,mode:'personal'}),{id,photo});assert.equal(await p.locator('.friends-contacts .friend-open').first().locator('img').getAttribute('src'),photo);
 await p.locator('.friends-contacts .friend-open').first().click();assert.equal(await p.locator('.friend-profile-heading img').getAttribute('src'),photo);await p.evaluate(id=>WorkoutContactPhotos.save(id,{photo:'',mode:'profile'}),id);assert.equal(await p.locator('.friend-profile-heading .avatar-axolotl').count(),1);assert.equal(await p.locator('.friend-profile-heading img').count(),0);await p.waitForFunction(()=>!document.querySelector('#toast').classList.contains('visible'));await p.screenshot({path:out+'/friend-profile.png'});await p.locator('[data-action=groups-person-back]').click();
 assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutGroupsStore.backup().data)),social);
 await profile();await p.evaluate(photo=>WorkoutProfile.save({...WorkoutProfile.read(),photo}),photo);await back();await checkToolbar();await profile();assert.equal(await p.locator('.profile-avatar-button img').getAttribute('src'),photo);await back();
 await profile();await p.locator('[data-action=profile-avatar-open]').click();await p.locator('[data-action=profile-avatar-remove]').click();await p.locator('[data-action=profile-avatar-save]').click();await back();await checkToolbar();
 await context.setOffline(true);await p.reload();await p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&window.WorkoutGroupsStore?.get());await checkToolbar();await p.locator('[data-tab=groups]').click();assert.equal(await p.locator('.friends-contacts .avatar-axolotl').count(),9);
 assert.equal(await records(),baseline);assert.equal(writes,0);assert.deepEqual(errors,[]);
 fs.writeFileSync(out+'/result.json',JSON.stringify({passed:true,base,themes,colours,apiWrites:writes,errors},null,2));console.log('PASS simplified neutral axolotl, standard toolbar icon even with a photo, default/legacy preservation, all themes/schemes/widths, system colour change, picker save/cancel, group authors, friends, personal photos, offline, unchanged training/social records and no API writes/errors.');
 }finally{await browser?.close();server?.kill();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
