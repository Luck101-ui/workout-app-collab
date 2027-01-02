const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');const {chromium}=require('playwright');
(async()=>{const native=process.env.QA_NATIVE==='1';let nativeSeed;
if(native){const {NodeDriver}=await import('../native/database/node-driver.mjs'),{Repository,migrate}=await import('../native/database/repository.mjs'),{readMigrations}=await import('../native/database/files.mjs');const driver=new NodeDriver();await migrate(driver,await readMigrations());await driver.execute(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/native/database/catalogue.sql','utf8'));const repo=new Repository(driver);await repo.init();nativeSeed=structuredClone(repo.state);driver.close();}
const dir=fs.mkdtempSync('/tmp/initial-setup-browser-'),base='http://127.0.0.1:18862',server=spawn('python3',native?['-u','-m','http.server','18862','--bind','127.0.0.1','--directory',require('node:path').resolve(__dirname,'..')+'/native/dist']:['-B','server.py','--port','18862','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..')});let browser;
server.stderr.on('data',()=>{});const timeout=setTimeout(()=>{console.error('Browser test exceeded 90 seconds');server.kill();process.exit(1);},90000);
try{await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)));});browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu']});const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));if(native){await ctx.addInitScript(seed=>window.__nativeSeed=seed,nativeSeed);const bridge=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/tests/test_native_sync_settings_browser.cjs','utf8').match(/const bridge=`([\s\S]*?)`;/)[1];await ctx.route('**/native/runtime.js',route=>route.fulfill({contentType:'application/javascript',body:bridge}));}p.setDefaultTimeout(10000);p.setDefaultNavigationTimeout(15000);await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized,{},{timeout:20000});console.log('App ready');
await p.evaluate(async()=>{await WorkoutStore.save('template',{id:'qa-preserved-template',name:'My existing workout',notes:'Keep this',archived:false,exercises:[]});});
if(!native){await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending);}
// Previous releases saved a standalone nutrition step. Resume its choice on Review.
await p.evaluate(()=>WorkoutSetupPreview.startAccount({stepKey:'nutrition',draft:{name:'Draft',setupModel:3,familiarity:'some',trackFood:true}}));
await p.locator('[data-setup-step=ready]').waitFor();
assert(await p.locator('[data-setup-field=trackFood]').isChecked());
const baseline=await p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates,plans:WorkoutStore.getState().weekly_plans}));
await p.evaluate(()=>WorkoutSetupPreview.startAccount(null));console.log('Setup opened');
const next=()=>p.locator('[data-action=onboarding-v2-next]').click(),field=(k,v)=>p.locator(`[data-setup-field="${k}"]${v?`[value="${v}"]`:''}`);
await p.getByRole('heading',{name:'Welcome to Axo'}).waitFor();
assert(await p.getByText('Smarter training at your fingertips.',{exact:true}).isVisible());
assert.equal(await p.locator('[data-setup-step=welcome] .setup-axo-portrait, [data-setup-step=welcome] img').count(),0);
assert.equal(await p.getByRole('button',{name:'Back',exact:true}).count(),0);
await next();
await p.locator('[data-setup-step=profile]').waitFor();
assert.equal(await p.getByLabel('Profile name').count(),1);
assert.equal(await p.getByLabel('Measurement units').count(),1);
const accent=await p.evaluate(()=>WorkoutAppearance.defaults.accent);
assert.equal(await p.locator('.onboarding-backdrop').evaluate(el=>getComputedStyle(el).getPropertyValue('--accent-fill').trim()),accent);
assert.equal(await p.locator('.setup-footer .primary').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(50, 168, 255)');
assert.equal(await p.getByText('More setup options',{exact:true}).count(),0);await field('name').fill('Avery');await next();assert.equal(await field('historyImport').inputValue(),'later');
await p.emulateMedia({reducedMotion:'no-preference'});
const slide=await p.evaluate(()=>{
 const track=()=>document.querySelector('.setup-stage-track');
 const first=()=>track().firstElementChild.getBoundingClientRect();
 const x=first().x,width=first().width;
 document.querySelector('[data-setup-field=experience][value=experienced]').click();
 const anim=track().getAnimations()[0];
 anim.pause();anim.currentTime=130;
 const mid=first().x;
 anim.finish();
 const end=first().x;
 return {x,mid,end,width,finalWidth:first().width};
});
assert(slide.x>slide.mid&&slide.mid>slide.end);
assert.equal(slide.width,slide.finalWidth);
await p.emulateMedia({reducedMotion:'reduce'});
await field('returning').check();
assert.equal(await field('returning').evaluate(el=>getComputedStyle(el,'::after').content),'none');
await next();
const layoutOptions=p.locator('.setup-layout-options label');
for(const width of [320,390]){
 await p.setViewportSize({width,height:844});
 const bounds=await layoutOptions.evaluateAll(labels=>labels.map(label=>label.getBoundingClientRect().top));
 assert.equal(bounds.length,3);
 assert.equal(new Set(bounds).size,3);
}
const progress=p.getByRole('progressbar',{name:'Setup progress'});
assert.equal(await progress.locator('i').count(),7);
assert.equal(await progress.locator('.setup-stage-track').evaluate(el=>getComputedStyle(el).gap),'3px');
await p.emulateMedia({reducedMotion:'no-preference'});
const reversal=await p.evaluate(()=>{
 const track=()=>document.querySelector('.setup-stage-track');
 const pos=()=>track().getBoundingClientRect().x;
 document.querySelector('[data-setup-field=familiarity][value=simple]').click();
 const shrink=track().getAnimations()[0];shrink.pause();shrink.currentTime=100;
 const turning=pos();
 document.querySelector('[data-setup-field=familiarity][value=detailed]').click();
 const expand=track().getAnimations()[0];expand.pause();expand.currentTime=0;
 const resume=pos();expand.finish();
 return {turning,resume,end:pos()};
});
assert(Math.abs(reversal.turning-reversal.resume)<1&&reversal.end<reversal.resume);
await p.emulateMedia({reducedMotion:'reduce'});
const details=name=>p.locator('summary[aria-label="Details for '+name+'"]');
const visiblePreview=p.locator('details[open] > .setup-layout-preview');
assert.equal(await visiblePreview.count(),0);
await p.emulateMedia({reducedMotion:'no-preference'});
const motion=await details('Complete').evaluate(summary=>{
 const details=summary.parentElement;
 summary.click();
 const animation=details.getAnimations()[0];
 if(!animation)return null;
 animation.pause();
 animation.currentTime=120;
 const mid=details.getBoundingClientRect().height;
 const full=Number.parseFloat(animation.effect.getKeyframes().at(-1).height);
 summary.click();
 return {mid,full};
});
assert(motion&&motion.mid>0&&motion.mid<motion.full);
await p.waitForFunction(()=>!document.querySelector('.setup-layout-card details[open]'));
await p.emulateMedia({reducedMotion:'reduce'});
await details('Complete').click();
assert(await field('familiarity','detailed').isChecked());
assert.match(await visiblePreview.innerText(),/2 reps in reserve/);
await details('Full control').click();
assert.equal(await visiblePreview.count(),1);
assert.match(await visiblePreview.innerText(),/programming blocks, muscle mapping and advanced analytics/);
await field('familiarity','detailed').focus();
await p.keyboard.press('ArrowLeft');
assert(await field('familiarity','some').isChecked());
await p.keyboard.press('ArrowRight');
assert(await field('familiarity','detailed').isChecked());
assert.equal(await p.getByText('Help me choose a layout',{exact:true}).count(),0);
const radioBox=await field('familiarity','detailed').boundingBox(),arrowBox=await details('Full control').boundingBox();
assert(arrowBox.x+arrowBox.width<=radioBox.x);
await field('familiarity','some').check();
await next();await field('selectedGoal','strength').check();await field('selectedGoal','hypertrophy').check();assert(await field('selectedGoal','health').isDisabled());await p.getByText('Optional muscle focus',{exact:true}).click();await field('muscleFocus','Glutes').check();await field('muscleFocus','Back').check();assert(await field('muscleFocus','Arms').isDisabled());await next();
await field('structure','weekly').check();await field('starterRoute','beginner').check();assert(await p.getByText('Beginner training foundations',{exact:true}).isVisible());assert.equal(await field('starterId').count(),3);await field('starterRoute','own').check();await next();await p.getByRole('heading',{name:'Ready to train?'}).waitFor();
assert.equal(await p.locator('.setup-review-row:visible').count(),3);
assert.equal(await p.locator('.setup-defaults summary').isVisible(),false);
await p.screenshot({path:dir+'/ready-overview.png'});
await p.getByText('Fine-tune setup',{exact:true}).click();await p.getByText('Optional extras',{exact:true}).click();await field('trackFood').check();await p.locator('[data-setup-step=ready]').waitFor();console.log('Review reached');assert.equal(await field('support').inputValue(),'minimal');assert(await field('previewWidget','training-week').isChecked());assert(await field('previewWidget','macros').isChecked());
await p.getByText('Customise tools',{exact:true}).click();assert(await p.getByRole('switch',{name:'Perceived exertion (RPE)',exact:true}).isChecked());assert.equal(await p.getByRole('switch',{name:'Muscle Visualizer',exact:true}).isChecked(),false);await p.getByRole('switch',{name:'Perceived exertion (RPE)',exact:true}).uncheck();await p.getByText('Edit dashboard cards',{exact:true}).click();await field('previewWidget','muscle-volume-bars').click();assert.equal(await field('previewWidget','muscle-volume-bars').count(),0);
for(const size of [{width:320,height:568},{width:844,height:390},{width:390,height:844}]){await p.setViewportSize(size);assert(await p.locator('.onboarding-preview').evaluate(e=>e.scrollWidth<=e.clientWidth+1));const rect=await p.locator('.setup-footer').boundingBox();assert(rect.y>=0&&rect.y+rect.height<=size.height+1);}
await p.screenshot({path:dir+'/review.png',fullPage:true});await p.locator('[data-action=onboarding-v2-apply]').click();await p.waitForFunction(()=>!document.querySelector('.onboarding-preview'),{},{timeout:15000});console.log('Applied');
const prefs=await p.evaluate(()=>WorkoutPreferences.get());assert.equal(prefs.accent,accent);assert.equal(prefs.rpeEnabled,false);assert.equal(prefs.rirEnabled,true);assert.equal(prefs.anatomy,false);assert.equal(prefs.executionEnabled,false);assert.equal(prefs.introSetup.support,'minimal');assert.deepEqual(prefs.introSetup.configuration.muscleFocus,['Glutes','Back']);assert(!prefs.dashboard.modules.includes('muscle-volume-bars'));assert(prefs.dashboard.modules.includes('training-week'));assert.equal(prefs.dashboard.presets.filter(x=>x.name==='My starting dashboard').length,1);assert(!prefs.dashboard.presets.some(x=>x.name==='Training review'));
assert.equal(await p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates,plans:WorkoutStore.getState().weekly_plans})),baseline);
if(!native)await ctx.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await p.evaluate(()=>WorkoutPreferences.get().rirEnabled),true);assert.equal(await p.evaluate(()=>WorkoutPreferences.get().rpeEnabled),false);await ctx.setOffline(false);
// New-account entry uses the same first screen; draft choices survive a reload.
await p.evaluate(()=>WorkoutSetupPreview.startAccount(null));await next();await field('name').fill('Draft name');await next();await field('experience','new').check();await next();await field('familiarity','detailed').check();const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('workout.alpha.setup-draft')));assert.equal(saved.stepKey,'familiarity');await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.evaluate(d=>WorkoutSetupPreview.startAccount(d),saved);assert(await field('familiarity','detailed').isChecked());// Switch a resumed draft to Focused and take the short path through review.
await field('familiarity','simple').check();
assert.equal(await field('support').count(),0);assert.equal(await progress.getAttribute('aria-valuetext'),'Step 4 of 5');
assert.equal(await progress.locator('i[data-filled=true]').count(),4);
await details('Focused').click();
assert.match(await visiblePreview.innerText(),/Training/);
await next();
await p.locator('[data-setup-step=ready]').waitFor();
await p.screenshot({path:dir+'/focused-review.png'});
assert(await field('setupWeek').count()>1);
assert.equal(await p.locator('[data-setup-field=setupWeek]:checked').count(),0);
assert(await p.getByRole('button',{name:'Use this plan'}).isDisabled());
await p.getByRole('button',{name:'Skip for now'}).click();
await p.getByRole('heading',{name:'Training',exact:true}).waitFor();
assert.deepEqual(await p.locator('.nav-item .nav-label').allTextContents(),['Training','History','Axo','Social']);
assert.equal(await p.getByRole('heading',{name:'Your starting guide'}).count(),0);
async function reviewFocused(){
 await p.evaluate(()=>WorkoutSetupPreview.startAccount(null));
 await next();await next();
 await field('experience','new').check();
 await next();
 await next();
}
await reviewFocused();
await p.getByRole('button',{name:'Skip for now'}).click();
await p.locator('[data-setup-step=ready]').waitFor({state:'hidden'});
assert.equal(await p.getByRole('dialog').count(),0);
const headerActions=p.locator('#app>.screen>.page-top>.header-actions');
let socialGear;
const gearStyle=()=>headerActions.locator('[data-action=settings]').evaluate(el=>({
 color:getComputedStyle(el).color,shade:getComputedStyle(el.parentElement).backgroundColor,
 width:el.offsetWidth,height:el.offsetHeight,iconWidth:el.querySelector('svg').getBoundingClientRect().width
}));
for(const [tab,count] of [['history',2],['axo',2],['groups',2],['start',2]]){
 await p.locator('.bottom-nav [data-tab="'+tab+'"]').click();
 await p.waitForFunction(key=>document.querySelector('.bottom-nav [aria-current=page]')?.dataset.tab===key,tab);
 assert.equal(await headerActions.locator('[data-action=settings],[data-action=profile-open]').count(),count);
 if(tab==='groups')socialGear=await gearStyle();
 if(tab==='start'){assert.deepEqual(await gearStyle(),socialGear);assert.notEqual(socialGear.shade,'rgba(0, 0, 0, 0)');}
}
assert(await headerActions.locator('[data-action=settings]').isVisible());
assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dropEnabled),false);
assert.equal(await p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates,plans:WorkoutStore.getState().weekly_plans})),baseline);
assert.equal(await p.locator('[data-action=quick-start]').count(),0);
await p.evaluate(()=>{
 document.documentElement.style.setProperty('--safe-top','47px');
 const banner=document.createElement('div');banner.className='alpha-space-banner';banner.innerHTML='<a href="#profile">Return to my profile</a>';document.body.prepend(banner);
 window.scrollTo(0,0);
});
const banner=await p.locator('.alpha-space-banner').boundingBox(),header=await p.locator('#app>.screen>.page-top').boundingBox();
assert(Math.abs(header.y-banner.y-banner.height)<=1);
assert(await p.locator('.alpha-space-banner a').evaluate(a=>{const b=a.getBoundingClientRect();return document.elementFromPoint(b.x+3,b.y+b.height/2)===a;}));
await p.getByRole('button',{name:'Choose a weekly plan'}).waitFor();
await reviewFocused();
const starterId=await p.evaluate(()=>WorkoutSplitLibrary.recordId(WorkoutPresetCatalogue.starter));
await field('setupWeek',starterId).check();
await p.getByRole('button',{name:'Use this plan'}).click();
await p.locator('[data-setup-step=ready]').waitFor({state:'hidden'});
assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSettings['training-week'].planId),starterId);
await reviewFocused();
assert.equal(await p.locator('[data-setup-field=setupWeek]:checked').count(),0);
await p.getByRole('button',{name:'Skip for now'}).click();
await p.getByRole('button',{name:'Choose a weekly plan'}).waitFor();
await reviewFocused();
await field('setupWeek',starterId).check();
await p.getByRole('button',{name:'Use this plan'}).click();
await p.locator('[data-setup-step=ready]').waitFor({state:'hidden'});
const week=p.locator('.dashboard-modules .dashboard-size-small [data-widget-size=small]');
const scheduled=week.locator('.focus-day').filter({hasText:'●'}).first();
if(await scheduled.getAttribute('aria-expanded')!=='true')await scheduled.click();
const workout=week.locator('.focus-planned-workout').first();
await p.screenshot({path:dir+'/today-week.png'});
await workout.getByRole('button',{name:'Start workout'}).click();
await p.locator('.active-workout').waitFor();
await p.reload();
const bottomResume=p.locator('#app > .active-bar[data-action=resume]');
for(const layout of ['pill','bar']){
 await p.evaluate(layout=>{
  const settings=JSON.parse(localStorage.getItem('workout.settings'));
  localStorage.setItem('workout.settings',JSON.stringify({...settings,resumeLayout:layout}));
 },layout);
 await p.reload();
 await week.getByRole('button',{name:'Resume workout'}).waitFor();
 assert(await bottomResume.isVisible());
 assert.equal(await bottomResume.evaluate(el=>el.classList.contains('resume-dock')),layout==='bar');
 await bottomResume.click();
 await p.locator('.active-workout').waitFor();
}
await p.reload();
await week.getByRole('button',{name:'Resume workout'}).click();
await p.locator('.active-workout').waitFor();
// Finish both types of starter review without adding any records.
await p.reload();
await p.waitForFunction(()=>WorkoutStore.getState().initialized);
const counts=()=>p.evaluate(()=>[WorkoutStore.getState().weekly_plans.length,WorkoutStore.getState().templates.length]);
const beforeStarters=await counts();
for(const [structure,button] of [['weekly','Save setup & preview plan'],['template','Save setup & preview workout']]){
 await p.evaluate(structure=>WorkoutSetupPreview.startAccount({stepKey:'dashboard',draft:{
  setupModel:3,name:'Starter preview',familiarity:'some',structure,starterRoute:'beginner'
 }}),structure);
 const starter=field('starterId').nth(1);
 const id=await starter.inputValue();
 await starter.check();
 await next();
 const pack=await p.evaluate(id=>WorkoutPresetCatalogue.packs.find(pack=>pack.id===id),id);
 assert((await p.locator('.onboarding-intro').innerText()).includes(pack.name));
 await p.getByRole('button',{name:button,exact:true}).click();
 const expected=structure==='weekly'?pack.name:pack.days[0].name;
 await p.getByRole('dialog').getByRole('heading',{name:expected,exact:true}).first().waitFor();
 assert.deepEqual(await counts(),beforeStarters);
}
// Graphite is scoped to the menu. A system scheme change should keep the current input and draft.
await p.evaluate(()=>{
 const settings=JSON.parse(localStorage.getItem('workout.settings')||'{}');
 localStorage.setItem('workout.settings',JSON.stringify({...settings,scheme:'system',theme:'midnight'}));
 WorkoutSetupPreview.startAccount(null);
});
await next();await field('name').fill('Graphite draft');
for(const [scheme,background] of [['light','rgb(245, 245, 245)'],['dark','rgb(32, 32, 32)']]){
 await p.emulateMedia({colorScheme:scheme});
 await p.waitForFunction(color=>getComputedStyle(document.querySelector('[data-setup-theme="graphite"]')).backgroundColor===color,background);
 assert.equal(await field('name').inputValue(),'Graphite draft');
 assert.equal(await p.evaluate(()=>WorkoutPreferences.get().theme),'midnight');
}
await p.evaluate(()=>{
 window.WorkoutAccounts={...WorkoutAccounts,context:{account:{kind:'real',name:'Example'}}};
 WorkoutSetupPreview.startAccount(null);
});
await next();
await field('name').fill('Consent example');
await p.getByRole('button',{name:'About your data'}).click();
await p.getByRole('dialog',{name:'About your data'}).waitFor();
await p.getByRole('button',{name:'Done',exact:true}).click();
assert.equal(await field('name').inputValue(),'Consent example');
assert.equal(await field('consent').isChecked(),false);
await next();
assert(await p.getByRole('alert').isVisible());
await field('consent').check();
await next();
await p.locator('[data-setup-step=experience]').waitFor();
await field('historyImport').selectOption('after');
const importDraft=await p.evaluate(()=>JSON.parse(localStorage.getItem('workout.alpha.setup-draft')));
await p.evaluate(saved=>WorkoutSetupPreview.startAccount(saved),importDraft);
assert.equal(await field('historyImport').inputValue(),'after');
await next();await field('familiarity','simple').check();await next();
// Return to the disposable owner context before applying this synthetic draft.
await p.evaluate(()=>{window.WorkoutAccounts={...WorkoutAccounts,context:{account:{kind:'owner'}}};});
await p.getByRole('button',{name:'Skip plan & import',exact:true}).click();
await p.getByRole('dialog',{name:'Import data',exact:true}).waitFor();
await p.getByRole('button',{name:'Import from Strong',exact:true}).click();
await p.getByRole('button',{name:'Choose Strong CSV',exact:true}).waitFor();
await p.getByRole('button',{name:'Back to Import data',exact:true}).click();
await p.getByRole('button',{name:'Back',exact:true}).click();
assert.equal(await p.locator('.onboarding-preview').count(),0);
// Closing a file review returns to the starter selected before the import.
if(!native){
 const pack=await p.evaluate(()=>WorkoutPresetCatalogue.packs.find(pack=>/^Beginner/i.test(pack.level)));
 await p.evaluate(pack=>WorkoutSetupPreview.startAccount({stepKey:'ready',draft:{setupModel:3,
  familiarity:'some',name:'Import review',historyImport:'after',structure:'weekly',starterRoute:'beginner',starterId:pack.id}}),pack);
 await p.getByRole('button',{name:'Save & import history'}).click();
 await p.getByRole('button',{name:'Import from Strong'}).click();
 const csv='Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds\n2026-12-01 10:00:00,Sample workout,1h,Bench Press,1,50,8,,';
 await p.locator('[data-import-file]').setInputFiles({name:'example.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
 const dialog=p.getByRole('dialog',{name:'Strong import',exact:true});
 await dialog.waitFor();
 await dialog.locator('[role=status]').waitFor({state:'hidden'});
 await dialog.getByRole('button',{name:'Close sheet',exact:true}).click();
 await p.getByRole('dialog').getByRole('heading',{name:pack.name,exact:true}).first().waitFor();
}
assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,native,evidence:dir,checks:'welcome, consent dialog, saved and catalogue plans, skip, goals/focus caps, starters, tool override, removal, responsive geometry, apply, record preservation, offline, draft resume'}));
}finally{clearTimeout(timeout);if(browser)await browser.close();server.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
