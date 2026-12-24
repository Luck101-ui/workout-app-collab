/* Settings hierarchy, native-sized previews and completed widget insertion with disposable data. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium,webkit}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/settings-library-'),out=process.env.QA_OUT||dir,port=process.env.QA_PORT||'18963';fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port',port,'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..')});let browser,page;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)));server.stderr.resume();});
  browser=process.env.QA_BROWSER==='webkit'?await webkit.launch({executablePath:process.env.QA_WEBKIT_PATH}):await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:process.env.QA_MOTION==='system'?'no-preference':'reduce'});page=await context.newPage();page.setDefaultTimeout(12000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(motion=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,templates:true,coreAnalytics:true,anatomy:false,anatomyBackgroundLoad:false,theme:'graphite',scheme:'dark',motion,dashboard:{version:1,modules:['start-workout','weekly-workouts'],starterPresetsVersion:1,focusPresetsVersion:1}}));},process.env.QA_MOTION==='system'?'system':'reduce');
  const ready=()=>page.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById('app-launch'));
  await page.goto('http://127.0.0.1:'+port);await ready();
  const records=()=>page.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','exercises'].map(k=>WorkoutStore.getState()[k]))),baseline=await records();
  const modal=page.locator('#modal-root'),close=async()=>{await modal.locator('[data-action=close-modal],[data-action=settings-close]').last().click();await modal.locator('[role=dialog]').waitFor({state:'hidden'});};
  await page.locator('#app [data-action=settings]').click();await page.waitForFunction(()=>!document.querySelector('.settings-page').getAnimations().some(a=>a.playState==='running'));
  const groups=await modal.locator('.settings-index-group').evaluateAll(nodes=>nodes.map(n=>({name:n.querySelector('h3').textContent,features:[...n.querySelectorAll('[data-section^="feature-"]')].map(x=>x.dataset.section)})));
  assert.deepEqual(groups.find(g=>g.name==='Features').features,['feature-coreDashboard','feature-templates','feature-coreAnalytics','feature-muscleMapping','feature-anatomy']);
  assert.deepEqual(groups.find(g=>g.name==='In development').features,['feature-adaptiveTemplates','feature-coreGoals','feature-analytics','feature-programming']);
  assert(groups.some(g=>g.name==='Developer'));assert.equal(await modal.locator('[data-section=tracking]').count(),1);
  await page.getByRole('searchbox',{name:'Search settings'}).fill('programming');assert(await modal.locator('#settings-development').isVisible());await page.getByRole('searchbox',{name:'Search settings'}).fill('');
  let layouts=0;
  for(const width of [320,390,760])for(const textSize of [100,120]){
   await page.setViewportSize({width,height:844});await page.evaluate(textSize=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize}),textSize);
   const rect=await modal.locator('.settings-page').boundingBox();assert(rect.y>=0&&rect.y+rect.height<=845);
   assert(rect.y>0&&Math.abs(rect.height-844*(width<700?.92:.90))<2,'Settings uses the shared tall sheet');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));layouts++;
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:100}));await page.screenshot({path:out+'/settings.png'});
  await modal.locator('[data-section=tracking]').click();assert.equal(await modal.locator('[role=dialog]').getAttribute('aria-label'),'Workout settings');await close();
  await page.locator('[data-action=dashboard-edit]').click();
  const bar=page.locator('.training-toolbar');
  for(const width of [320,390,760])for(const textSize of [100,120]){
   await page.setViewportSize({width,height:844});await page.evaluate(textSize=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize}),textSize);
   const done=await bar.locator('[data-action=dashboard-edit]').boundingBox(),plus=await bar.locator('[data-action=dashboard-add-widget]').boundingBox(),presets=await bar.getByRole('button',{name:'Presets',exact:true}).boundingBox();
   assert(done.x+done.width<presets.x&&presets.x+presets.width<=plus.x);assert(plus.x+plus.width<=width);assert(plus.width>=44&&done.height>=44);layouts++;
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:100}));
  await bar.getByRole('button',{name:'Presets',exact:true}).click();assert(await modal.getByRole('dialog',{name:'Dashboard presets',exact:true}).isVisible());await close();
  await page.screenshot({path:out+'/dashboard-edit.png'});
  await bar.locator('[data-action=dashboard-add-widget]').click();
  const merge=modal.getByRole('button',{name:'Merge widgets',exact:true});assert(await merge.evaluate(e=>getComputedStyle(e).backgroundColor!=='rgba(0, 0, 0, 0)'));await merge.click();await modal.getByRole('button',{name:'Cancel',exact:true}).click();
  await modal.getByRole('searchbox',{name:'Search widgets'}).fill('muscle');await modal.locator('[data-widget-preview-open=muscle-visualiser]').click();
  const anatomy=modal.locator('[data-gallery-widget=muscle-visualiser]');
  await anatomy.locator('img').evaluate(i=>i.decode());
  assert.equal(await anatomy.locator('.widget-sample-rotation').count(),0);assert.equal(await modal.getByText('Illustrative sample',{exact:true}).count(),0);
  assert(await anatomy.locator('.widget-model-select').filter({hasText:'Visible muscles'}).isVisible());assert(await anatomy.getByText('Reset',{exact:true}).isVisible());
  const model=await anatomy.locator('.widget-model-stage').boundingBox();assert(model.height>260,'Model fills the preview');
  assert(await anatomy.evaluate(e=>e.scrollWidth<=e.clientWidth+1));await page.screenshot({path:out+'/anatomy-preview.png'});
  await modal.getByRole('button',{name:'Back to results'}).click();await modal.getByRole('searchbox',{name:'Search widgets'}).fill('');
  await modal.locator('[data-widget-group]').first().click();assert(await modal.getByRole('button',{name:'Back to collections'}).isVisible());await modal.getByRole('button',{name:'Back to collections'}).click();
  await modal.getByRole('searchbox',{name:'Search widgets'}).fill('training totals');await modal.locator('[data-widget-preview-open=core-overview]').click();
  const beforeFailedSave=await page.evaluate(()=>JSON.stringify(WorkoutPreferences.get().dashboard));
  await page.evaluate(()=>{window.qaOriginalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.endsWith('workout.settings'))throw new DOMException('Test storage full','QuotaExceededError');return window.qaOriginalSetItem.call(this,key,value);};});
  await modal.locator('[data-action=dashboard-browser-add][data-widget=core-overview]').click();
  assert(await modal.locator('[role=dialog]').isVisible());assert.equal(await page.evaluate(()=>JSON.stringify(WorkoutPreferences.get().dashboard)),beforeFailedSave);
  await page.evaluate(()=>{Storage.prototype.setItem=window.qaOriginalSetItem;delete window.qaOriginalSetItem;});
  await modal.locator('[data-action=dashboard-browser-add][data-widget=core-overview]').click();await modal.locator('[role=dialog]').waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.activeElement?.dataset.dashboardModule==='core-overview');assert(await page.locator('[data-dashboard-module=core-overview]').isVisible());
  await bar.locator('[data-action=dashboard-edit]').click();await page.locator('[data-action=profile-open]').click();
  const placed=page.locator('#app [data-profile-unit=activity-calendar]');await page.getByRole('button',{name:'Edit profile',exact:true}).click();await page.locator('[data-action=profile-widget-add]').click();
  const preview=modal.locator('[data-gallery-widget=activity-calendar] .profile-widget');
  for(const theme of ['graphite','clean','axo'])for(const scheme of ['dark','light']){
   await page.evaluate(({theme,scheme})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme,scheme}),{theme,scheme});
   const style=el=>{const s=getComputedStyle(el);return [s.backgroundColor,s.borderTopWidth,s.borderRadius];};
   assert.deepEqual(await preview.evaluate(style),await placed.evaluate(style),theme+' '+scheme);layouts++;
  }
  await page.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme:'graphite',scheme:'dark'}));await page.screenshot({path:out+'/profile-preview.png'});
  await modal.getByRole('button',{name:'Next widget'}).click();await modal.getByRole('button',{name:'Add Record book',exact:true}).click();await modal.locator('[role=dialog]').waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.activeElement?.dataset.profileUnit==='exercise-watchlist');
  await page.waitForFunction(()=>{const r=document.querySelector('[data-profile-unit=exercise-watchlist]').getBoundingClientRect();return r.y>=0&&r.y+Math.min(r.height,500)<=innerHeight;});
  assert.equal(await records(),baseline);assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/verification.json',JSON.stringify({passed:true,layouts,groups,settingsHeight:true,toolbar:true,anatomyPreview:true,previewThemeParity:true,insertAndReveal:true,recordsPreserved:true,errors},null,2));console.log(JSON.stringify({passed:true,layouts,out}));
 }catch(e){if(page)await page.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});throw e;}
 finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
