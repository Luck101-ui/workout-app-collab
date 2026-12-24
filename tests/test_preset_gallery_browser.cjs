/* Browse every starter without writes; create explicitly and retain existing layouts. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/preset-gallery-qa-'),out=process.env.QA_OUT||dir;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18963','--db',dir+'/qa.db'],{stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:18963/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});p=await c.newPage();p.setDefaultTimeout(12000);
  const errors=[],writes=[],viewer=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().includes('/anatomy/'))viewer.push(r.url());});
  await c.route('**/api/**',r=>{if(!['GET','HEAD'].includes(r.request().method())){writes.push(r.request().method());return r.abort();}return r.continue();});
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',anatomy:false,anatomyBackgroundLoad:false,theme:'graphite',scheme:'dark',dashboard:{version:1,modules:['start-workout'],starterPresetsVersion:1,focusPresetsVersion:1}}));});
  const ready=async()=>{await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);await p.locator('.training-toolbar').waitFor({state:'visible'});};
  const reload=async()=>{await p.reload();await ready();};
  const prefs=()=>p.evaluate(()=>JSON.stringify(WorkoutPreferences.get())),data=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','exercises','bodyweights','journal'].map(k=>WorkoutStore.getState()[k])));
  const btn=name=>p.getByRole('button',{name,exact:true});
  const open=async()=>{if(!await btn('Finish editing dashboard').count())await btn('Customise dashboard').click();await btn('Manage dashboard presets').click();};
  const explore=()=>btn('Explore layouts').click(),card=id=>p.locator(`[data-action="dashboard-preset-gallery-preview"][data-starter-id="${id}"]`);
  const back=()=>p.locator('.sheet-footer').getByRole('button',{name:'Back to layouts',exact:true}).click();
  await p.goto('http://127.0.0.1:18963');await ready();const original=await prefs(),records=await data();
  await open();assert.equal(await p.locator('.preset-row').count(),1);await explore();assert.equal(await p.locator('[data-starter-card]').count(),31);assert.equal(await prefs(),original);
  const starters=await p.evaluate(()=>[...WorkoutDashboard.starters.filter(s=>s.needsStarter),...WorkoutDashboard.starters.filter(s=>!s.needsStarter)].map(s=>({id:s.id,name:s.name,widgets:WorkoutDashboard.dashboardUnits(s).flatMap(u=>u.widgets)})));
  // The list is a bottom sheet. Its viewport snapshot stays anchored while
  // the genuinely full-screen preview slides over it, in either direction.
  await p.emulateMedia({reducedMotion:'no-preference'});
  for(const [navigate,stationary,moving] of [
   [()=>card(starters[0].id).click(),'old','page-enter-right'],
   [back,'new','page-leave-right']
  ]){
   await navigate();
   await p.waitForFunction(name=>document.getAnimations().some(a=>a.animationName===name),moving);
   assert.equal(await p.evaluate(side=>{
    return getComputedStyle(document.documentElement,'::view-transition-'+side+'(root)').animationName;
   },stationary),'none');
   await p.waitForFunction(()=>!document.documentElement.dataset.pageSlide);
  }
  await p.emulateMedia({reducedMotion:'reduce'});
  // Every full layout preview has the exact ordered widget set and remains non-mutating.
  await card(starters[0].id).focus();await p.keyboard.press('Enter');
  for(let i=0;i<starters.length;i++){
   assert.equal(await p.locator('.preset-preview-name').innerText(),starters[i].name);
   assert.deepEqual(await p.locator('.library-destination [data-widget-preview]').evaluateAll(es=>es.map(e=>e.dataset.widgetPreview)),starters[i].widgets);
   assert.match(await p.locator('.preset-sample-note').innerText(),/Sample data/);
   assert.equal(await p.locator('.preset-manager canvas').count(),0);
   assert.equal(await btn('Previous').isDisabled(),i===0);
   if(i+1<starters.length)await btn('Next').click();else assert(await btn('Next').isDisabled());
  }
  assert.equal(await prefs(),original);await back();assert.equal(await p.evaluate(()=>document.activeElement.dataset.starterId),starters.at(-1).id);
  const goal=p.getByRole('combobox',{name:'Layout goal',exact:true}),detail=p.getByRole('combobox',{name:'Tracking detail',exact:true}),search=p.getByRole('searchbox',{name:'Search starter layouts',exact:true});
  await goal.selectOption('hypertrophy');await detail.selectOption('some');await search.fill('muscle');assert.equal(await p.locator('[data-starter-card]').count(),1);assert(await search.evaluate(e=>e===document.activeElement));
  await card('needs-hypertrophy-some').click();assert.equal(await p.locator('.library-destination .dashboard-merged').count(),1);assert.equal(await p.locator('.library-destination .training-toolbar').count(),1);await back();assert.equal(await goal.inputValue(),'hypertrophy');assert.equal(await detail.inputValue(),'some');assert.equal(await search.inputValue(),'muscle');
  await search.fill('no-such-layout');assert(await btn('Clear search and filters').isVisible());await btn('Clear search and filters').click();assert.equal(await p.locator('[data-starter-card]').count(),31);assert.equal(await prefs(),original);
  await card('needs-conditioning-detailed').click();await back();const scroll=await p.locator('.sheet-content').evaluate(e=>e.scrollTop);assert(scroll>0);await card('needs-conditioning-detailed').click();await back();assert.equal(await p.locator('.sheet-content').evaluate(e=>e.scrollTop),scroll);
  // Archived widgets affect the preview and eventual copy without touching older presets.
  await p.evaluate(()=>{const x=WorkoutPreferences.get();x.analyticsArchive['muscle-distribution']={date:'2026-12-17'};localStorage.setItem('workout.settings',JSON.stringify(x));});
  await card('needs-review-some').click();assert.equal(await p.locator('.library-destination [data-widget-preview="muscle-distribution"]').count(),0);assert.match(await p.locator('.sheet-content').innerText(),/archived widgets are excluded/);await back();
  await p.evaluate(()=>{const x=WorkoutPreferences.get();delete x.analyticsArchive['muscle-distribution'];localStorage.setItem('workout.settings',JSON.stringify(x));});
  const beforeCreate=await prefs();await card('needs-hypertrophy-some').click();await btn('Add to My layouts').click();assert.equal(await p.getByRole('combobox',{name:'Start with',exact:true}).inputValue(),'needs-hypertrophy-some');assert.equal(await p.locator('input:focus').count(),0);await btn('Cancel').click();assert(await btn('Add to My layouts').isVisible());assert.equal(await prefs(),beforeCreate);
  await btn('Add to My layouts').click();await p.getByRole('textbox',{name:'Preset name',exact:true}).fill('My muscle < & >');
  await p.evaluate(()=>{const write=Storage.prototype.setItem;window.restoreGalleryWrites=()=>Storage.prototype.setItem=write;Storage.prototype.setItem=function(k,v){if(k==='workout.settings')throw Error('quota');return write.call(this,k,v);};});
  await btn('Create preset').click();assert.match(await p.locator('[role=alert]').innerText(),/Could not save/);assert.equal(await prefs(),beforeCreate);assert.equal(await p.getByRole('textbox',{name:'Preset name',exact:true}).inputValue(),'My muscle < & >');await p.evaluate(()=>restoreGalleryWrites());await btn('Create preset').click();
  const saved=await p.evaluate(()=>WorkoutPreferences.get().dashboard),prior=JSON.parse(beforeCreate).dashboard;
  assert.equal(saved.presets.length,prior.presets.length+1);assert.deepEqual(saved.presets.slice(0,-1),prior.presets);assert.equal(saved.presets.at(-1).name,'My muscle < & >');assert.equal(saved.presets.at(-1).starterId,'needs-hypertrophy-some');assert.equal(saved.presets.at(-1).mergedWidgets.length,1);assert.equal(saved.activePresetId,prior.activePresetId);
  await btn('Options for My muscle < & >').click();await btn('Preview My muscle < & >').click();assert.equal(await p.locator('.library-destination .dashboard-merged').count(),1);assert.equal(await p.locator('.library-destination [data-widget-preview]').count(),saved.presets.at(-1).modules.length);await p.locator('.sheet-footer [data-action="dashboard-preset-cancel"]').click();await explore();assert.match(await p.locator('[data-starter-card="needs-hypertrophy-some"] .preset-gallery-meta').innerText(),/Saved copy/);
  await p.waitForFunction(()=>!document.querySelector('#toast').classList.contains('visible'));
  const layouts=[];
  for(const theme of ['graphite','typewriter'])for(const scheme of ['light','dark'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(({theme,scheme})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme,scheme,textSize:120}),{theme,scheme});
   await p.locator('.sheet-content').evaluate(e=>e.scrollTop=0);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth));
   assert(await p.locator('.preset-library-controls').evaluate(e=>{const r=e.getBoundingClientRect();return [...e.querySelectorAll('input,select,button')].every(b=>{const x=b.getBoundingClientRect();return x.height>=44&&x.left>=r.left-1&&x.right<=r.right+1;});}));
   assert(await p.locator('.preset-gallery-open').evaluateAll(es=>es.every(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44;})));
   if(width===390)await p.screenshot({path:out+`/gallery-${theme}-${scheme}.png`});
   await card('strength-weight-loss').click();assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth));assert((await btn('Add to My layouts').boundingBox()).y<844);if(width===390)await p.screenshot({path:out+`/preview-${theme}-${scheme}.png`});await back();layouts.push({theme,scheme,width});
  }
  await p.setViewportSize({width:320,height:568});await card('needs-hypertrophy-some').click();assert((await btn('Add to My layouts').boundingBox()).y<568);await btn('Add to My layouts').click();assert((await btn('Create preset').boundingBox()).y<568);await btn('Cancel').click();await back();await btn('My layouts').click();await p.locator('#modal-root .sheet-grabber').click();
  // A full offline reload retains the existing and newly created layouts; gallery remains usable.
  await c.setOffline(true);await reload();assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.activePresetId),saved.activePresetId);await open();await explore();await search.fill('conditioning');assert.equal(await p.locator('[data-starter-card]').count(),5);await card('needs-conditioning-simple').click();assert(await p.locator('.library-destination [data-widget-preview="conditioning"]').isVisible());await btn('Add to My layouts').click();await btn('Create preset').click();await p.locator('#modal-root .sheet-grabber').click();await reload();assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.presets.length),prior.presets.length+2);assert.equal(await data(),records);
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(viewer,[]);
  const result={passed:true,starters:starters.length,layouts,nonMutatingBrowsing:true,exactWidgetOrder:true,archiveAware:true,guardedCreate:true,offline:true,recordsPreserved:true,apiWrites:0,viewerRequests:0,pageErrors:[]};fs.writeFileSync(out+'/results.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
 }catch(e){if(p){await p.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});fs.writeFileSync(out+'/failure.txt',await p.locator('body').innerText().catch(()=>''));}throw e;}finally{await browser?.close();server.kill('SIGKILL');fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
