/* Catalogue-wide thumbnail fidelity, layout, lazy loading and offline regression. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/widget-preview-qa-'),out=process.env.QA_OUT||dir;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port','18778','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:18778/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'}),p=await context.newPage(),errors=[],writes=[],viewerRequests=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{const u=new URL(r.url());if(u.pathname.includes('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());if(u.pathname.includes('/anatomy/'))viewerRequests.push(u.pathname);});
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,templates:true,anatomy:false,anatomyBackgroundLoad:false,scheme:'light',theme:'axo',dashboard:{version:1,modules:['start-workout','health-calendar'],starterPresetsVersion:1,focusPresetsVersion:1}}));});
  await p.goto('http://127.0.0.1:18778');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  assert.equal(await p.locator('#app [data-dashboard-module=health-calendar]').count(),0);assert.equal(await p.locator('#app [data-dashboard-module=monthly-workouts]').count(),1);
  const snapshot=()=>p.evaluate(()=>JSON.stringify({settings:WorkoutPreferences.get(),sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates,plans:WorkoutStore.getState().weekly_plans,weights:WorkoutStore.getState().bodyweights})),before=await snapshot();
  await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();
  const collapsed=async page=>{assert.equal(await page.locator('[data-widget-preview-toggle][aria-expanded=true]').count(),0);assert(await page.locator('.widget-preview-panel').evaluateAll(es=>es.every(e=>e.hidden&&e.getBoundingClientRect().height===0)));assert(await page.locator('[data-widget-preview-toggle]').evaluateAll(es=>es.every(e=>e.getBoundingClientRect().width>=44&&e.getBoundingClientRect().height>=44)));};
  const expand=async(page=p)=>{const closed=page.locator('[data-widget-preview-toggle][aria-expanded=false]');while(await closed.count())await closed.first().click();};
  const source=async id=>{await p.getByRole('combobox',{name:'Widget category'}).selectOption(({workout:'training',coreGoals:'progress',coreAnalytics:'progress',anatomy:'all'})[id]||id);const expanded=p.locator('[data-widget-preview-toggle][aria-expanded=true]');while(await expanded.count())await expanded.first().click();await collapsed(p);await expand();},close=()=>p.getByRole('button',{name:'Close',exact:true}).click();
  await collapsed(p);await p.screenshot({path:out+'/dashboard-collapsed.png'});
  const training=p.locator('[data-widget-choice=training-week]'),arrow=training.locator('[data-widget-preview-toggle]'),shortHeight=await training.evaluate(e=>e.getBoundingClientRect().height);
  await arrow.focus();await p.keyboard.press('Enter');assert.equal(await arrow.getAttribute('aria-expanded'),'true');assert(await training.locator('.dashboard-widget-preview').isVisible());assert(await training.evaluate(e=>e.getBoundingClientRect().height)>shortHeight+100);assert.equal(await p.locator('[data-widget-preview-toggle][aria-expanded=true]').count(),1);assert(await p.getByRole('button',{name:'Add Training week',exact:true}).isEnabled());assert.equal(await snapshot(),before);await p.screenshot({path:out+'/dashboard-expanded.png'});
  await p.keyboard.press('Space');assert.equal(await arrow.getAttribute('aria-expanded'),'false');assert.equal(await training.evaluate(e=>e.getBoundingClientRect().height),shortHeight);assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('data-widget-preview-toggle')),'');await arrow.tap();assert.equal(await arrow.getAttribute('aria-expanded'),'true');await expand();
  const preview=id=>p.locator('[data-widget-preview="'+id+'"]');
  assert.equal(await preview('training-week').locator('svg').count(),0);assert.equal(await preview('training-week').locator('.widget-sample-days>span').count(),7);assert.match(await preview('training-week').innerText(),/3 × Bench press/);
  assert.equal(await preview('start-workout').locator('.widget-sample-button').count(),2);assert.equal(await preview('template-chooser').locator('.widget-sample-row').count(),3);
  await source('coreGoals');assert.equal(await preview('health-calendar').count(),0);assert(!/Training consistency/.test(await p.locator('#modal-root').innerText()));assert.match(await preview('bodyweight-trend').innerText(),/Log weight[\s\S]*78.4 kg[\s\S]*Next weigh-in/);assert(await preview('goal-progress').locator('.widget-sample-progress').count());
  await source('coreAnalytics');const calendar=preview('activity-calendar');
  assert.equal(await calendar.locator('.profile-day').count(),31);assert.equal(await calendar.locator('.profile-day.trained').count(),9);assert.equal(await calendar.locator('.profile-day[aria-disabled=true]').count(),15);
  assert((await calendar.locator('.profile-day').allTextContents()).every(t=>!t.trim()));assert.equal(await calendar.locator('.profile-calendar-caption').innerText(),'9 workouts · 9 training days');assert.equal(await calendar.locator('button,[data-action],[tabindex]').count(),0);
  assert.equal(await preview('monthly-workouts').locator('.widget-sample-calendar>span:not(.is-blank)').count(),31);assert.match(await preview('monthly-workouts').innerText(),/12\s+completed workouts/);
  await source('anatomy');for(const id of ['muscle-visualiser','muscle-estimated-sets','muscle-recent-work']){await preview(id).scrollIntoViewIfNeeded();await preview(id).locator('img').evaluate(e=>e.decode());}assert.equal(new Set(await p.locator('.widget-sample-model img').evaluateAll(es=>es.map(e=>e.src))).size,3);assert.deepEqual(viewerRequests,[]);
  const sources=await p.locator('[data-widget-category=dashboard] option').evaluateAll(es=>es.map(e=>e.value)),dashboard=[];
  for(const id of sources){await source(id);dashboard.push(...await p.locator('[data-widget-choice]').evaluateAll(es=>es.map(e=>({id:e.dataset.widgetChoice,html:e.outerHTML}))));}
  await close();await p.locator('[data-action=dashboard-edit]').click();await p.locator('.training-toolbar [data-action=profile-open]').click();await p.locator('[data-action=profile-widget-options]').click();await p.locator('[data-action=profile-widget-add]').click();
  assert.equal(await p.locator('[data-action=profile-widget-provider]').count(),0);
  await collapsed(p);await expand();
  const profile=await p.locator('[data-widget-choice]').evaluateAll(es=>es.map(e=>({id:e.dataset.widgetChoice,html:e.outerHTML})));
  assert(!profile.some(w=>['muscle-visualiser','muscle-estimated-sets','muscle-recent-work'].includes(w.id)));
  const all=[...new Map([...dashboard,...profile].map(row=>[row.id,row])).values()];
  assert.deepEqual(all.map(r=>r.id).sort(),await p.evaluate(()=>[...new Set([...WorkoutDashboard.modules,...WorkoutProfileWidgets.catalogue()].map(w=>w.id))].sort()));
  assert(!all.some(r=>r.html.includes('widget-sample-unavailable')));assert(!all.some(r=>r.html.includes('Example preview')));
  for(const shared of dashboard.filter(d=>profile.some(v=>v.id===d.id))){const body=html=>html.match(/<div class="library-card-preview[\s\S]*?<p class="widget-library-examples"/)[0];assert.equal(body(shared.html),body(profile.find(v=>v.id===shared.id).html));}
  await close();assert.equal(await snapshot(),before);
  // Review the complete renderer output in a gallery, including every less-used Profile item.
  const gallery=await context.newPage();await gallery.goto('http://127.0.0.1:18778');await gallery.waitForFunction(()=>WorkoutStore.getState().initialized);
  await gallery.evaluate(rows=>{document.body.innerHTML='<main class="widget-review widget-library-browser"><h1>Widget preview review</h1><p>Illustrative sample data</p><div class="library-browser-list">'+rows.map(r=>r.html).join('')+'</div></main>';},all);
  await gallery.addStyleTag({content:'.widget-review{padding:18px;max-width:1400px;margin:auto}.widget-review>p{color:var(--muted)}.widget-review .library-browser-list{grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));align-items:start}.widget-review .library-template-footer{display:none}.widget-review .library-browser-list{background:none}.widget-review .widget-library-card{align-self:start}.widget-review h1{font-size:1.3rem}'});
  await expand(gallery);
  let cases=0;
  for(const scheme of ['light','dark'])for(const textSize of [100,120])for(const width of [320,390,430,1100]){
   await gallery.setViewportSize({width,height:1000});await gallery.evaluate(({scheme,textSize})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize}),{scheme,textSize});
   assert(await gallery.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),JSON.stringify({scheme,textSize,width}));
   const overflow=await gallery.locator('.dashboard-widget-preview').evaluateAll(es=>es.filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1).map(e=>e.dataset.widgetPreview));assert.deepEqual(overflow,[],JSON.stringify({scheme,textSize,width}));
   assert.equal(await gallery.locator('.dashboard-widget-preview button,.dashboard-widget-preview input,.dashboard-widget-preview select,.dashboard-widget-preview [data-action],.dashboard-widget-preview [tabindex]').count(),0);
   for(const img of await gallery.locator('.widget-sample-model img').all()){await img.scrollIntoViewIfNeeded();await img.evaluate(e=>e.decode());}
   cases++;
   if(textSize===100&&width===1100)await gallery.screenshot({path:out+'/all-'+scheme+'.png',fullPage:true});
   if(textSize===120&&width===320)await gallery.screenshot({path:out+'/narrow-'+scheme+'.png',fullPage:true});
   if(textSize===100&&width===390)for(const id of ['activity-calendar','training-week','start-workout','template-chooser','monthly-workouts','bodyweight-trend','muscle-estimated-sets','muscle-recent-work'])await gallery.locator('[data-widget-choice="'+id+'"]').screenshot({path:out+'/'+id+'-'+scheme+'.png'});
  }
  await gallery.close();await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();await source('anatomy');
  for(const img of await p.locator('.widget-sample-model img').all()){await img.scrollIntoViewIfNeeded();await img.evaluate(e=>e.decode());}
  assert.deepEqual(viewerRequests,[]);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.equal(await snapshot(),before);
  // The improved pictures remain separate from the real Add action, including offline search.
  await source('workout');await p.getByRole('searchbox',{name:'Search widgets'}).fill('training week');
  assert.equal(await p.locator('[data-widget-choice]').first().getAttribute('data-widget-choice'),'training-week');await p.getByRole('button',{name:'Add Training week',exact:true}).click();
  await p.locator('[data-dashboard-module=training-week]').waitFor();
  assert(await p.getByRole('button',{name:'Manage Training week',exact:true}).isEnabled());
  await p.getByRole('searchbox',{name:'Search widgets'}).fill('');
  assert(await p.evaluate(()=>WorkoutPreferences.get().dashboard.modules.includes('training-week')));
  await source('coreAnalytics');await p.getByRole('searchbox',{name:'Search widgets'}).fill('workout days active');await p.getByRole('button',{name:'Add Workout days active',exact:true}).click();
  const live=p.locator('#app [data-dashboard-module=activity-calendar]');await live.waitFor();await close();await p.locator('[data-action=dashboard-edit]').click();
  assert((await live.locator('.profile-day').allTextContents()).every(t=>!t.trim()));const month=await live.locator('.profile-month h2').innerText();
  await live.locator('[data-action=activity-widget-month-prev]').click();assert.notEqual(await live.locator('.profile-month h2').innerText(),month);await live.locator('[data-action=activity-widget-month-current]').click();assert.equal(await live.locator('.profile-month h2').innerText(),month);assert(await live.locator('[data-action=activity-widget-month-next]').isDisabled());
  await live.locator('.profile-day:not(:disabled)').first().click();assert(await p.locator('#modal-root [role=dialog]').isVisible());await close();
  const afterAdd=JSON.parse(await snapshot()),original=JSON.parse(before);delete afterAdd.settings;delete original.settings;assert.deepEqual(afterAdd,original);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  const result={passed:true,uniqueWidgets:all.length,responsiveCases:cases,sharedRenderer:true,collapsedByDefault:true,keyboardAndTouchDisclosure:true,independentAdd:true,unnumberedCalendar:true,calendarSampleTotals:true,liveMonthAndDayActions:true,offlineImages:true,offlineSearchAndAdd:true,liveViewerDownloads:viewerRequests.length,apiWrites:writes.length,pageErrors:errors};fs.writeFileSync(out+'/verification.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
