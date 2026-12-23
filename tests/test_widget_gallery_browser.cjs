/* Collection browsing, sizes and reversible additions using a disposable database. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/widget-gallery-qa-'),out=process.env.QA_OUT||dir;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port','18849','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:18849/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'}),p=await c.newPage(),errors=[],writes=[];p.setDefaultTimeout(10000);
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreAnalytics:true,templates:true,anatomy:false,anatomyBackgroundLoad:false,scheme:'dark',theme:'axo',dashboard:{version:1,modules:['start-workout'],starterPresetsVersion:1,focusPresetsVersion:1},analyticsWidgets:{basic:['weekly-workouts'],advanced:[]}}));});
  await p.goto('http://127.0.0.1:18849');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  const records=()=>p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates,plans:WorkoutStore.getState().weekly_plans,weights:WorkoutStore.getState().bodyweights,pending:WorkoutStore.getState().pending}));
  const initialRecords=await records(),prefs=()=>p.evaluate(()=>JSON.stringify(WorkoutPreferences.get())),dashboard=()=>p.evaluate(()=>JSON.stringify(WorkoutPreferences.get().dashboard)),close=()=>p.locator('#modal-root [data-action=close-modal]').first().click();
  const search=()=>p.getByRole('searchbox',{name:'Search widgets'}),track=()=>p.locator('[data-widget-gallery-track]'),active=()=>p.locator('.widget-gallery-slide[aria-hidden=false]'),back=()=>p.locator('[data-widget-library-back]').click();
  const waitWidget=async id=>{await p.waitForFunction(id=>document.querySelector('.widget-gallery-slide[aria-hidden=false]')?.dataset.galleryWidget===id,id);};
  const choose=async id=>{await p.locator(`[data-widget-gallery-dot="${id}"]`).click();await waitWidget(id);};
  await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();
  const initialPrefs=await prefs();
  assert.deepEqual(await p.locator('[data-widget-group]').evaluateAll(es=>es.map(e=>e.dataset.widgetGroup)),['essentials','templates','activity','training-insights','health','anatomy']);
  assert.deepEqual(await p.locator('[data-widget-group] small').allTextContents(),['2 widgets','2 widgets','5 widgets','5 widgets','3 widgets','3 widgets']);
  await p.screenshot({path:out+'/collection-homes.png'});
  for(const [query,expected] of [['training insights',['exercise-watchlist','lift-progression','effort-profile','muscle-volume-bars','muscle-distribution']],['recovery fatigue',['muscle-recent-work']]]){
   await search().fill(query);assert.deepEqual((await p.locator('[data-widget-choice]').evaluateAll(es=>es.map(e=>e.dataset.widgetChoice))).sort(),expected.sort());
   if(query==='recovery fatigue')assert.equal(await p.locator('.widget-library-name').innerText(),'Recent muscle work');
  }
  await search().fill('');await p.locator('[data-widget-group=essentials]').click();await waitWidget('start-workout');
  assert.equal(await p.locator('[data-widget-choice]').count(),0,'collection goes directly to previews');assert.equal(await p.locator('[data-widget-preview-size]').count(),0);assert.equal(await p.locator('.widget-gallery-slide').count(),2);assert(await active().locator('[data-widget-preview]').isVisible());
  assert(await p.getByRole('button',{name:'Previous widget',exact:true}).isDisabled());await track().press('ArrowRight');await waitWidget('start-workout-pill');assert(await p.getByRole('button',{name:'Next widget',exact:true}).isDisabled());assert(await active().locator('.is-header').count());
  const beforePill=await dashboard();await p.locator('#dashboard-add-start-workout-pill').click();await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await dashboard(),beforePill);
  await back();assert(await p.locator('#dashboard-collection-essentials').evaluate(e=>e===document.activeElement));
  // All collection previews are present immediately and every page has its own matching action.
  let previews=0;const groups=await p.locator('[data-widget-group]').evaluateAll(es=>es.map(e=>e.dataset.widgetGroup));
  const memberships=[];for(const group of groups){await p.locator(`[data-widget-group="${group}"]`).click();const ids=await p.locator('.widget-gallery-slide').evaluateAll(es=>es.map(e=>e.dataset.galleryWidget));memberships.push(...ids);for(const [i,id] of ids.entries()){assert.equal(await p.evaluate(id=>WorkoutDashboard.libraryGroup(id),id),group);if(i){await track().press('ArrowRight');await waitWidget(id);}assert.equal(await p.locator('.widget-library-detail-footer>.library-card-action').getAttribute('data-widget'),id);assert(await active().locator('.widget-preview-stage').evaluate(e=>{const grid=document.querySelector('#app .workout-dashboard .dashboard-modules'),card=grid.querySelector(':scope > article,:scope > .dashboard-module'),size=e.dataset.previewSize,style=getComputedStyle(e),expected=size==='header'?72:parseFloat(getComputedStyle(grid).getPropertyValue('--dashboard-'+size+'-height'));return Math.abs(parseFloat(style.width)-parseFloat(getComputedStyle(card).width))<1&&Math.abs(parseFloat(style.height)-expected)<1&&style.transform==='none'&&(size==='header'||style.boxShadow!=='none');}),'actual page dimensions, flat cards and retained shadow');assert(await active().locator('.dashboard-widget-preview').evaluate(e=>e.scrollHeight<=e.clientHeight+2),'sample content fits '+id);previews++;}await back();}
  assert.equal(memberships.length,new Set(memberships).size,'one collection home per widget');
  // A tall neighbouring template preview must not peek into the compact week page.
  await p.locator('[data-widget-group=templates]').click();
  for(const id of ['training-week','template-chooser']){
   await choose(id);
   await p.waitForFunction(()=>{const t=document.querySelector('[data-widget-gallery-track]'),a=t.querySelector('[aria-hidden=false]');return Math.abs(a.getBoundingClientRect().left-t.getBoundingClientRect().left)<1;});
   const geometry=await track().evaluate(t=>{const viewport=t.getBoundingClientRect();return [...t.children].map(s=>{const r=s.getBoundingClientRect(),c=s.querySelector('.widget-preview-stage').getBoundingClientRect();return {active:s.getAttribute('aria-hidden')==='false',left:r.left-viewport.left,right:r.right-viewport.right,width:r.width,viewport:viewport.width,overflow:getComputedStyle(s).overflow,cardLeft:c.left-r.left,cardRight:r.right-c.right};});});
   assert(geometry.every(s=>s.overflow==='hidden'&&Math.abs(s.width-s.viewport)<1&&s.cardLeft>=0&&s.cardRight>=0),'card contained by full-width slide');
   assert(geometry.every(s=>s.active?Math.abs(s.left)<1:s.right<=-s.viewport+1||s.left>=s.viewport-1),'neighbour outside settled viewport');
   await p.screenshot({path:out+'/flat-'+id+'.png'});
  }
  await back();
  assert.equal(await prefs(),initialPrefs,'browsing preserves preferences');
  // Mouse drags move with the pointer, then snap. Native touch swipes use the same gallery.
  await p.locator('[data-widget-group=activity]').click();const galleryIds=await p.locator('.widget-gallery-slide').evaluateAll(es=>es.map(e=>e.dataset.galleryWidget)),box=await track().evaluate(e=>{const a=e.getBoundingClientRect(),b=e.closest('.sheet-content').getBoundingClientRect();return {x:a.x,width:a.width,y:Math.max(a.y,b.y),height:Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)};});
  await p.mouse.move(box.x+box.width*.8,box.y+box.height*.55);await p.mouse.down();await p.mouse.move(box.x+box.width*.3,box.y+box.height*.55,{steps:10});assert(await track().evaluate(e=>e.scrollLeft)>20,'continuous mouse movement');await p.mouse.up();await waitWidget(galleryIds[1]);
  await track().press('Home');await waitWidget(galleryIds[0]);const cdp=await c.newCDPSession(p),y=box.y+box.height*.55;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width*.8,y}]});
  for(let i=1;i<=8;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:box.x+box.width*(.8-.65*i/8),y}]});await new Promise(r=>setTimeout(r,20));}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await waitWidget(galleryIds[1]);await cdp.detach();assert.equal(await p.locator('.widget-library-browser').count(),1);
  await track().press('End');await waitWidget(galleryIds.at(-1));await track().press('Home');await waitWidget(galleryIds[0]);await back();
  // Search opens a gallery of matching widgets; new additions use only the base size.
  await search().fill('protein');await p.locator('[data-widget-preview-open=macros]').click();await waitWidget('macros');const beforeAdd=await dashboard();
  await p.evaluate(()=>{window.qaSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='workout.settings')throw Error('QA full');return qaSet.call(this,k,v);};});await p.locator('#dashboard-add-macros').click();assert.equal(await dashboard(),beforeAdd);await p.evaluate(()=>Storage.prototype.setItem=qaSet);
  await p.locator('#dashboard-add-macros').click();await p.getByRole('button',{name:'Manage Calories & macros',exact:true}).waitFor();assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSizes.macros),await p.evaluate(()=>WorkoutDashboard.widgetSize('macros')));await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await dashboard(),beforeAdd);await back();assert.equal(await search().inputValue(),'protein');assert(await p.locator('#dashboard-preview-toggle-macros').evaluate(e=>e===document.activeElement));await search().fill('');
  let layouts=0;await p.waitForFunction(()=>!document.querySelector('#toast.visible'));
  for(const scheme of ['dark','light'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120}),scheme);await p.locator('[data-widget-group=health]').click();
   assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));assert(await p.locator('.sheet-footer').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+1));assert(await active().locator('.widget-preview-stage').evaluate(e=>{const scene=e.closest('.widget-gallery-preview-space'),a=e.getBoundingClientRect(),b=scene.getBoundingClientRect();return Math.abs((a.top+a.bottom-b.top-b.bottom)/2)<4;}),'preview vertically centred');
   await choose('bodyweight-trend');assert.equal(await p.locator('.widget-library-detail-footer>.library-card-action').getAttribute('data-widget'),'bodyweight-trend');
   if(width===390)await p.screenshot({path:out+'/gallery-'+scheme+'.png'});await back();assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));assert(await p.locator('.widget-collection-list').evaluate(e=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d');const luminance=color=>{ctx.fillStyle=color;ctx.fillRect(0,0,1,1);const a=ctx.getImageData(0,0,1,1).data;return .2126*a[0]+.7152*a[1]+.0722*a[2];};return luminance(getComputedStyle(e).backgroundColor)<luminance(getComputedStyle(e.closest('.sheet')).backgroundColor);}),'collection card darker than sheet');layouts+=2;
  }
  // A one-widget result still has a complete preview and bounded navigation.
  await search().fill('Training totals');await p.locator('[data-widget-preview-open=core-overview]').click();assert.equal(await p.locator('.widget-gallery-slide').count(),1);assert(await p.getByRole('button',{name:'Next widget',exact:true}).isDisabled());await close();
  await p.locator('[data-action=dashboard-edit]').click();await p.locator('.training-toolbar [data-action=profile-open]').click();await p.locator('[data-action=profile-edit]').click();await p.locator('[data-action=profile-widget-add]').click();
  assert.equal(await p.locator('[data-widget-group]').count(),0);
  assert.deepEqual(await p.locator('.widget-gallery-slide').evaluateAll(es=>es.map(e=>e.dataset.galleryWidget)),['activity-calendar','exercise-watchlist','profile-goals','recent-history','core-overview','profile-week']);
  await p.screenshot({path:out+'/profile-picker.png'});
  await choose('profile-week');
  const profileBefore=await p.evaluate(()=>JSON.stringify(WorkoutProfileWidgets.read()));
  await p.locator('#profile-add-profile-week').click();
  assert.equal(await p.evaluate(()=>WorkoutProfileWidgets.read().widgetSizes['profile-week']),'medium');
  await p.getByRole('button',{name:'Undo',exact:true}).click();
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutProfileWidgets.read())),profileBefore);
  await p.locator('#profile-add-profile-week').click();await close();
  const profileAfter=await p.evaluate(()=>JSON.stringify(WorkoutProfileWidgets.read()));
  await p.locator('[data-action=profile-back]').click();
  await p.evaluate(()=>WorkoutDashboardBrowser.openAnalytics('basic'));assert.deepEqual(await p.locator('[data-widget-group]').evaluateAll(es=>es.map(e=>e.dataset.widgetGroup)),['activity','training-insights']);await p.locator('[data-widget-group=activity]').click();await choose('core-overview');
  const analytics=()=>p.evaluate(()=>JSON.stringify({ids:WorkoutPreferences.get().analyticsWidgets.basic,sizes:WorkoutPreferences.get().analyticsWidgetSizes?.basic||{}})),analyticsBefore=await analytics();await p.locator('#analytics-add-core-overview').click();assert.equal(await p.evaluate(()=>WorkoutPreferences.get().analyticsWidgetSizes.basic['core-overview']),'small');await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await analytics(),analyticsBefore);await p.locator('#analytics-add-core-overview').click();
  await p.evaluate(()=>{const v=WorkoutPreferences.get();v.analyticsWidgetSizes.basic['core-overview']='large';localStorage.setItem('workout.settings',JSON.stringify(v));document.dispatchEvent(new Event('workout-preferences-changed'));});assert.equal(await active().locator('[data-preview-size]').getAttribute('data-preview-size'),'small','base preview ignores placed size');const changed=await analytics();await p.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await analytics(),changed);await close();
  await p.evaluate(()=>WorkoutDashboardBrowser.openAnalytics('advanced'));assert.equal(await p.locator('[data-widget-group]').count(),0);await close();
  await c.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();assert.equal(await p.locator('[data-widget-group=coreGoals]').count(),0);assert(await p.locator('[data-widget-group=training-insights]').count());await p.locator('[data-widget-group=health]').click();await choose('bodyweight-trend');assert(await active().locator('.widget-preview-stage').isVisible());assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutProfileWidgets.read())),profileAfter);
  assert.equal(await records(),initialRecords);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  const result={passed:true,previewedWidgets:previews,layoutCases:layouts,destinations:['Dashboard','Profile','Analytics'],singleCollectionHome:true,emptyGoalsHidden:true,profileGoalsPreserved:true,collectionSearch:true,legacyNameSearch:true,directCollectionGallery:true,nativeTouchSwipe:true,continuousMouseDrag:true,keyboardAndDots:true,baseSizes:true,actualDimensions:true,verticalCentering:true,flatCardsWithShadow:true,containedSlides:true,darkerCollectionCards:true,undo:true,staleUndo:true,failedSave:true,headerPlacement:true,offline:true,apiWrites:0,errors};fs.writeFileSync(out+'/verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }catch(e){if(browser){const pages=browser.contexts()[0]?.pages();if(pages?.[0]){await pages[0].screenshot({path:out+'/failure.png'});fs.writeFileSync(out+'/failure.txt',await pages[0].locator('body').innerText());}}throw e;
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
