/* All Settings destinations use the shared tall sheet, including short pages and nested routes. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium,webkit}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/settings-fullscreen-'),out=process.env.QA_OUT||dir,port=process.env.QA_PORT||'18968';fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port',port,'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..')});server.stderr.resume();let browser,p;
 const timer=setTimeout(()=>{console.error('Fullscreen Settings test exceeded 120 seconds');server.kill();process.exit(1);},120000);
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('Server exited '+c)));});
  browser=process.env.QA_BROWSER==='webkit'?await webkit.launch({executablePath:process.env.QA_WEBKIT_PATH}):await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true,isMobile:true});p=await ctx.newPage();p.setDefaultTimeout(10000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',anatomyBackgroundLoad:false,theme:'graphite',scheme:'dark',motion:'reduce'}));});
  await p.goto('http://127.0.0.1:'+port);await p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&!document.getElementById('app-launch'));
  const state=()=>p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates,exercises:WorkoutStore.getState().exercises,queue:WorkoutStore.getState().pending})),baseline=await state();
  const modal=p.locator('#modal-root'),sheet=modal.locator('.sheet'),open=()=>p.locator('#app [data-action=settings]').click(),close=async()=>{await modal.locator('[data-action=settings-close]').click();await sheet.waitFor({state:'hidden'});};let layouts=0;
  async function checkSheet(label){
   const bounds=await sheet.evaluate(e=>{
    const r=e.getBoundingClientRect(),header=e.querySelector('.sheet-header').getBoundingClientRect();
    const style=getComputedStyle(e),body=e.querySelector('.sheet-content');
    return {top:r.top,left:r.left,width:r.width,height:r.height,vw:innerWidth,vh:innerHeight,
     headerTop:header.top,headerBottom:header.bottom,radius:parseFloat(style.borderTopLeftRadius),
     rightRadius:parseFloat(style.borderTopRightRadius),overflow:body.scrollWidth>body.clientWidth+1};
   });
   const b=bounds,wide=b.vw>=700;
   const height=wide?Math.min(b.vh*.9,b.vh-48):Math.min(b.vh*.92,b.vh-47);
   const width=Math.min(b.vw,760),top=(b.vh-height)/(wide?2:1);
   assert(Math.abs(b.top-top)<1&&Math.abs(b.left-(b.vw-width)/2)<1&&Math.abs(b.width-width)<1&&Math.abs(b.height-height)<1,JSON.stringify({label,...b}));
   assert(b.radius>0&&b.rightRadius===b.radius&&!b.overflow,JSON.stringify({label,...b}));
   assert(b.headerTop>=b.top&&b.headerBottom<b.vh-34,label+' safe header');layouts++;
  }
  await p.evaluate(()=>{document.documentElement.style.setProperty('--safe-top','47px');document.documentElement.style.setProperty('--safe-bottom','34px');});
  await open();const sections=await modal.locator('[data-action=settings-section]:visible,[data-action=settings-data]:visible').evaluateAll(nodes=>nodes.map(e=>e.dataset.section));
  for(const section of sections){await modal.locator('[data-section="'+section+'"]').first().click();await checkSheet(section);await modal.locator('[data-action=settings-back]').click();assert.equal(await sheet.getAttribute('aria-label'),'Settings');}
  // Representative sections at each phone width, plus landscape and desktop sizing.
  for(const size of [{width:320,height:568},{width:390,height:844},{width:430,height:932},{width:844,height:390},{width:960,height:800}]){
   await p.setViewportSize(size);await checkSheet('index '+size.width);
   for(const section of ['defaults','layout','accessibility','tracking','display','data','about','groups','feature-templates','feature-coreAnalytics','setup-launcher']){
    await modal.locator('[data-section="'+section+'"]').first().click();await checkSheet(section+' '+size.width);await modal.locator('[data-action=settings-back]').click();
   }
  }
  await p.setViewportSize({width:390,height:844});
  await modal.locator('[data-section=data]').click();await modal.locator('[data-section=import-export]').click();await modal.locator('[data-import-action=source][data-source=strong]').click();await checkSheet('Strong import source');await modal.locator('[data-action=settings-back]').click();await modal.locator('[data-action=settings-back]').click();await modal.locator('[data-action=settings-back]').click();await p.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});await open();
  for(const theme of ['graphite','clean','axo','typewriter'])for(const scheme of ['light','dark']){
   await p.evaluate(({theme,scheme})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme,scheme,textSize:120}),{theme,scheme});await modal.locator('[data-section=defaults]').click();await checkSheet(theme+' '+scheme);await modal.locator('[data-action=settings-back]').click();
  }
  await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme:'graphite',scheme:'dark',textSize:100}));
  for(const subsection of ['style','type','app-icon','accessibility']){
   await modal.locator('[data-section=display]').click();
   await modal.locator('[data-section="'+subsection+'"]').click();await checkSheet(subsection);
   await modal.getByRole('button',{name:'Back to Appearance'}).click();
   assert.equal(await sheet.getAttribute('aria-label'),'Appearance');await modal.locator('[data-action=settings-back]').click();
  }
  await modal.locator('#settings-search').fill('RIR');await modal.locator('[data-section=tracking]').click();
  assert.match(await modal.locator('.settings-match').innerText(),/RIR/);
  await modal.locator('[data-action=settings-back]').click();assert.equal(await modal.locator('#settings-search').inputValue(),'RIR');
  await modal.locator('#settings-search').fill('');
  // A short page keeps the shared height and a long page scrolls beneath a fixed header.
  await modal.locator('[data-section=defaults]').click();await p.screenshot({path:out+'/general.png'});await modal.locator('[data-action=settings-back]').click();await modal.locator('[data-section=layout]').click();await modal.locator('[data-setting=startTab]').selectOption('history');await modal.locator('[data-action=settings-back]').click();
  const general=()=>modal.locator('[data-section=defaults]').click();
  const selectLevel=level=>modal.locator('[data-action=complexity-select][data-level='+level+']').click();
  const prefSnapshot=()=>p.evaluate(()=>[localStorage.getItem('workout.settings'),localStorage.getItem('workout.analyticsBeta')]);
  const originalPreferences=await prefSnapshot();
  await general();await selectLevel('detailed');await checkSheet('Advanced change preview');
  await modal.locator('[data-action=complexity-cancel]').click();
  assert.deepEqual(await prefSnapshot(),originalPreferences);
  await selectLevel('simple');await modal.locator('[data-action=settings-back]').click();
  assert.deepEqual(await prefSnapshot(),originalPreferences);
  await general();assert.equal(await modal.locator('[data-action=complexity-apply]').count(),0);
  await selectLevel('some');await modal.locator('[data-action=complexity-apply]').click();
  assert.equal(await modal.locator('[data-level=some]').getAttribute('aria-pressed'),'true');
  const effective=await p.evaluate(()=>WorkoutPreferences.get());
  assert.equal(effective.appComplexity,'some');assert.equal(effective.programming,false);
  assert.equal(effective.advancedAnalytics,false);assert.equal(effective.rirEnabled,true);
  assert.equal(effective.rpeEnabled,true);assert.equal(effective.executionEnabled,false);
  await modal.locator('[data-action=settings-back]').click();
  const header=await modal.locator('.sheet-header').boundingBox();assert(await modal.locator('.sheet-content').evaluate(e=>{e.scrollTop=e.scrollHeight;return e.scrollTop>0;}));assert.deepEqual(await modal.locator('.sheet-header').boundingBox(),header);
  await modal.locator('[data-section=data]').click();await checkSheet('App & data');await p.screenshot({path:out+'/app-data.png'});await modal.locator('[data-action=settings-back]').click();
  await modal.locator('#settings-search').fill('privacy');await modal.locator('[data-section=privacy]').click();await p.screenshot({path:out+'/privacy.png'});await modal.locator('[data-action=privacy-data]').click();await checkSheet('Privacy to App & data');await modal.locator('[data-action=settings-back]').click();assert.equal(await sheet.getAttribute('aria-label'),'Privacy');await close();
  // Normal-motion entry settles into the inset frame; closing restores the underlying screen.
  await p.emulateMedia({reducedMotion:'no-preference'});await p.evaluate(()=>WorkoutMotion.configure('system'));await open();await sheet.evaluate(async e=>Promise.all(e.getAnimations().map(a=>a.finished)));await checkSheet('normal motion');await close();
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await ctx.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>{document.documentElement.style.setProperty('--safe-top','47px');document.documentElement.style.setProperty('--safe-bottom','34px');});
  await open();await modal.locator('[data-section=defaults]').click();await checkSheet('offline');assert.equal(await modal.locator('[data-level=some]').getAttribute('aria-pressed'),'true');await modal.locator('[data-action=settings-back]').click();await modal.locator('[data-section=layout]').click();assert.equal(await modal.locator('[data-setting=startTab]').inputValue(),'history');await close();assert.equal(await state(),baseline);assert.deepEqual(errors,[]);
  const result={passed:true,layouts,sections,browser:process.env.QA_BROWSER||'chromium',safeAreas:true,nestedBack:true,scrolling:true,persistence:true,offline:true,recordsUnchanged:true};fs.writeFileSync(out+'/verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify({...result,evidence:out}));
 }catch(e){if(p){await p.screenshot({path:out+'/failure.png'}).catch(()=>{});}throw e;}
 finally{clearTimeout(timer);await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
