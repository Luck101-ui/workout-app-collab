/* Profile geometry and library-based composition, with a disposable app and data store. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium,webkit}=require('playwright');

(async()=>{
 const port=process.env.QA_PORT||'18958',base='http://127.0.0.1:'+port;
 const dir=fs.mkdtempSync('/tmp/profile-library-merge-'),out=process.env.QA_OUT||dir;
 fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port',port,'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..')});
 let browser;
 try{
  await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('exit',code=>reject(Error('Server exited '+code)));server.stderr.resume();});
  browser=process.env.QA_BROWSER==='webkit'?await webkit.launch({executablePath:process.env.QA_WEBKIT_PATH}):await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',timezoneId:'Australia/Perth'});
  const page=await context.newPage(),errors=[],writes=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/api/')&&request.method()==='POST'&&new URL(request.url()).pathname!=='/api/sync')writes.push(request.url());});
  await page.addInitScript(()=>{
   if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreAnalytics:true,templates:true,anatomy:false,anatomyBackgroundLoad:false,motion:'reduce',theme:'graphite',dashboard:{version:1,modules:['start-workout'],starterPresetsVersion:1,focusPresetsVersion:1}}));
  });
  await page.goto(base);
  await page.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById('app-launch'));
  const modal=page.locator('#modal-root'),close=()=>modal.locator('[data-action=close-modal]').last().click();
  const records=()=>page.evaluate(()=>JSON.stringify(['sessions','weekly_plans','templates','bodyweights'].map(key=>WorkoutStore.getState()[key])));
  const baseline=await records();

  await page.locator('[data-action=dashboard-edit]').click();
  assert.equal(await page.locator('.training-toolbar [data-merge-operation=open]').count(),0);
  await page.getByRole('button',{name:'Manage dashboard presets'}).click();await close();
  const library=async scope=>{
   const anchor=page.locator(`[data-action=${scope==='profile'?'profile-widget-add':'dashboard-add-widget'}]`);
   assert.equal(await anchor.innerText(),'');assert.equal(await anchor.locator('svg').count(),1);
   await anchor.click();const merge=modal.getByRole('button',{name:'Merge widgets',exact:true});
   if(scope==='dashboard')assert(await merge.evaluate(el=>!!el.nextElementSibling?.querySelector('[data-widget-added]')));
   await merge.click();
  };
  const pick=async(first,second)=>{
   const search=modal.getByRole('searchbox',{name:'Search mergeable widgets'}),one=modal.getByLabel('First widget'),two=modal.getByLabel('Second widget');
   await search.fill('no matching zz987');assert(await modal.getByText('No compatible widgets match your search.').isVisible());
   await search.fill(first.query);await one.selectOption(first.id);
   await search.fill(second.query);assert.equal(await one.inputValue(),first.id);await two.selectOption(second.id);
   assert(await modal.locator('[data-merge-operation=save]').isEnabled());
  };
  const dash=()=>page.evaluate(()=>WorkoutPreferences.get().dashboard),profile=()=>page.evaluate(()=>WorkoutProfileWidgets.read());
  const dashBefore=await dash(),profileBefore=await profile();
  await library('dashboard');
  await pick({query:'lift progression',id:'lift-progression'},{query:'bodyweight',id:'bodyweight-trend'});
  assert.deepEqual(await dash(),dashBefore);
  await modal.getByRole('button',{name:'Cancel'}).click();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'dashboard-library-merge');await close();
  await library('dashboard');await pick({query:'lift progression',id:'lift-progression'},{query:'bodyweight',id:'bodyweight-trend'});
  await modal.locator('[data-merge-operation=save]').click();await modal.getByRole('dialog').waitFor({state:'hidden'});
  assert.deepEqual((await dash()).modules,[...dashBefore.modules,'lift-progression','bodyweight-trend']);
  assert.deepEqual((await dash()).mergedWidgets[0].widgets,['lift-progression','bodyweight-trend']);
  assert.deepEqual(await profile(),profileBefore);

  await page.locator('[data-action=dashboard-edit]').click();await page.locator('[data-action=profile-open]').click();
  const identity=page.locator('.profile-identity'),toolbar=page.getByRole('navigation',{name:'Profile navigation'});
  const editButton=toolbar.locator('[data-action=profile-edit]'),edit=()=>editButton.click();
  const nextAction=()=>editButton.evaluate(el=>el.nextElementSibling?.dataset.action);
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const geometry=()=>page.evaluate(()=>['.profile-identity','.profile-avatar-button','.profile-name h1','.profile-name p','.profile-privacy-link','.profile-stats','.profile-widget-grid'].map(selector=>{
   const {x,y,width,height}=document.querySelector(selector).getBoundingClientRect();return [x,y,width,height];
  }));
  let layouts=0;
  for(const width of [320,390,760])for(const textSize of [100,120])for(const scheme of ['light','dark']){
   await page.setViewportSize({width,height:844});
   await page.evaluate(({textSize,scheme})=>(()=>{const p={...WorkoutPreferences.get(),textSize,scheme};localStorage.setItem('workout.settings',JSON.stringify(p));WorkoutAppearance.apply(p);})(),{textSize,scheme});
   assert.equal(await nextAction(),'settings');assert.equal(await editButton.getAttribute('aria-label'),'Edit profile');
   await settle();const before=await geometry();await edit();await settle();const after=await geometry();
   assert.equal(await nextAction(),'profile-widget-add');assert.equal(await editButton.innerText(),'Done');
   assert(await editButton.evaluate(el=>el===document.activeElement));
   assert(await identity.locator('[data-profile-inline]').evaluateAll(fields=>fields.every(field=>{
    const style=getComputedStyle(field);
    return style.backgroundColor!=='rgba(0, 0, 0, 0)'&&style.boxShadow.includes('inset');
   })));
   after.forEach((rect,i)=>rect.forEach((value,j)=>assert(Math.abs(value-before[i][j])<1,JSON.stringify({width,textSize,element:i,before:before[i],after:rect}))));
   await edit();layouts++;
  }
  await page.setViewportSize({width:390,height:844});await edit();
  await identity.getByRole('textbox',{name:'Profile name',exact:true}).fill('Training profile');
  await identity.getByRole('textbox',{name:'Name, optional',exact:true}).fill('Test name');
  await page.locator('[data-action=profile-widget-add]').click();
  const track=modal.locator('[data-widget-gallery-track]'),slides=track.locator('[data-gallery-widget]');
  assert.deepEqual(await slides.evaluateAll(items=>items.map(item=>item.dataset.galleryWidget)),[
   'activity-calendar','exercise-watchlist','profile-goals','recent-history','core-overview','profile-week'
  ]);
  assert.equal(await modal.locator('[data-widget-group],input[type=search]').count(),0);
  assert.deepEqual(await slides.locator('[data-preview-size]').evaluateAll(items=>items.map(item=>item.dataset.previewSize)),
   ['large','large','medium','large','small','medium']);
  assert.equal(await slides.locator('.profile-widget[inert]').count(),6);
  assert.equal(await slides.locator('.record-book time').count(),2);
  assert.equal(await slides.locator('.record-book-add').count(),1);
  await page.screenshot({path:path.join(out,'profile-picker.png')});
  const previewHeight=await slides.locator('.widget-gallery-preview-space').evaluateAll(items=>items.map(item=>item.getBoundingClientRect().height));
  assert.equal(new Set(previewHeight).size,1);
  await modal.getByRole('button',{name:'Next widget'}).click();
  const sample=slides.locator('[data-preview-size=large]').nth(1).locator('.profile-widget');
  const unscaled=element=>element.evaluate(el=>[el.offsetWidth,el.offsetHeight]);
  const previewDimensions=await unscaled(sample);
  const recordSlide=track.locator('[data-gallery-widget="exercise-watchlist"]');
  const grip=recordSlide.locator('.widget-resize-handle');
  const checkPreviewSlot=async()=>{
   const empty=await recordSlide.locator('.record-book-add').boundingBox();
   const record=await recordSlide.locator('[data-needs-action=record-board]').first().boundingBox();
   assert(Math.abs(empty.width-record.width)<1&&Math.abs(empty.height-record.height)<1,JSON.stringify({empty,record}));
  };
  await checkPreviewSlot();
  await grip.click();await recordSlide.locator('[data-action=preview-size][data-size=medium]').click();
  assert.equal(await recordSlide.locator('.record-book>li').count(),2);
  await checkPreviewSlot();
  assert.equal(await recordSlide.locator('.record-book-add').count(),1);
  await modal.getByRole('button',{name:'Add Record book',exact:true}).click();
  await modal.getByRole('dialog').waitFor({state:'hidden'});
  assert.equal((await profile()).widgetSizes['exercise-watchlist'],'large');
  const placed=page.locator('[data-profile-unit=exercise-watchlist]');
  assert.deepEqual(previewDimensions,await unscaled(placed));
  await placed.locator('[data-action=profile-widget-remove]').click();
  assert.deepEqual((await profile()).widgets,profileBefore.widgets);
  await page.locator('[data-action=profile-widget-add]').click();
  await track.press('End');
  assert(await modal.getByRole('button',{name:'Add Weekly plan',exact:true}).isVisible());
  await track.press('Home');
  assert(await modal.getByRole('button',{name:'Manage Workout calendar',exact:true}).isVisible());
  await close();
  await library('profile');await pick({query:'record book',id:'exercise-watchlist'},{query:'training totals',id:'core-overview'});
  assert.deepEqual((await profile()).widgets,profileBefore.widgets);
  await modal.locator('[data-merge-operation=save]').click();await modal.getByRole('dialog').waitFor({state:'hidden'});
  assert.deepEqual((await profile()).widgets,[...profileBefore.widgets,'exercise-watchlist','core-overview']);
  assert.equal(await identity.getByRole('textbox',{name:'Profile name',exact:true}).inputValue(),'Training profile');
  await page.screenshot({path:path.join(out,'profile-edit.png')});
  await edit();
  assert.equal(await identity.locator('h1').innerText(),'Training profile');
  assert.equal(await identity.locator('.profile-name p').innerText(),'Test name');
  await page.locator('.profile-merge-parts').getByRole('button',{name:'Record book settings'}).click();
  assert(await modal.getByRole('heading',{name:'Record book settings'}).isVisible());
  await close();
  assert.equal(await records(),baseline);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  const result={passed:true,profileGeometryLayouts:layouts,shadedUnderlinedFields:true,editButtonOrder:true,libraryMerges:['Dashboard','Profile'],cancelRestoredFocus:true,profileDraftSaved:true,recordsPreserved:true};
  fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
