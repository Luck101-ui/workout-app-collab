/* Library presentation and inline filter behavior against disposable records. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const pw=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/exercise-library-layout-'),out=process.env.QA_OUT||dir,engine=process.env.QA_ENGINE||'chromium',port=engine==='webkit'?'18883':'18881';fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',path.join(require('node:path').resolve(__dirname,'..'),'server.py'),'--port',port,'--db',path.join(dir,'qa.db')]);let browser,page,stderr='',offlineReload=true,offlineReloadError=null;server.stderr.on('data',d=>stderr+=d);
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)))});
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true}:{headless:true,executablePath:process.env.QA_WEBKIT_PATH});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),p=await context.newPage(),errors=[],writes=[];page=p;p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,templates:true,workspaceStart:'dashboard',theme:'graphite',scheme:'dark'}));});
  await p.goto('http://127.0.0.1:'+port);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  await p.evaluate(async()=>{const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell'),at=new Date(Date.now()-86400000).toISOString();await WorkoutStore.save('session',{id:'qa-library-history',name:'Library layout fixture',status:'completed',started_at:at,ended_at:new Date(Date.parse(at)+1800000).toISOString(),template_id:null,notes:'',version:0,exercises:[{id:'qa-instance',exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:0,superset_id:null,sets:[{id:'qa-set',type:'normal',weight:10,reps:10,duration:null,distance:null,completed:true,completed_at:at}]}]});await WorkoutStore.sync();});
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify({exercises:WorkoutStore.getState().exercises,sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates})),baseline=await records();
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  const tab=name=>p.locator('.bottom-nav [data-tab="'+name+'"]'),filters=()=>p.locator('[data-action="library-filters"]'),dialog=()=>p.getByRole('dialog',{name:'Exercise filters',exact:true}),search=()=>p.getByRole('searchbox',{name:'Search exercises',exact:true});
  const open=async()=>{await filters().click();assert.equal(await filters().getAttribute('aria-expanded'),'true');assert.equal(await dialog().count(),0);},done=async()=>{await filters().click();assert.equal(await filters().getAttribute('aria-expanded'),'false');},select=(key,value)=>p.locator('#app [data-filter="'+key+'"]').selectOption(value);
  await tab('exercises').click();await p.locator('.exercise-library-quick-filters').waitFor();assert.equal(await p.locator('#app [data-filter]').count(),1);assert.equal(await p.locator('#app .advanced-search-toggle').count(),0);assert(await p.locator('.library-section').count()>10);
  assert.equal(await p.locator('.library-section').first().locator('h2').innerText(),'A');assert(await p.locator('.exercise-equipment').count()>0);
  const create=p.getByRole('button',{name:'Create exercise',exact:true});
  assert.equal(await create.count(),0);
  await search().fill('   ');assert.equal(await create.count(),0);
  await search().fill('press');assert.equal(await create.count(),0);
  await search().fill('');
  const fullCount=await p.locator('.library-group .exercise-row').count();
  assert.equal(fullCount,356);
  await search().fill('Romanian Deadlift');
  const rdls=p.locator('.library-group .exercise-row');
  assert.equal(await rdls.count(),8);
  for(const label of ['Barbell','Trap Bar','Cable','Smith Machine','Dumbbell','Kettlebell']){
    const row=rdls.filter({hasText:'Romanian Deadlift ('+label+')'}).first();
    assert.equal((await row.locator('.exercise-equipment').textContent()).trim(),'('+label+')');
  }
  await search().fill('');
  const quickBody=()=>p.locator('#app [data-focus="library-quick-body"]'),performed=()=>p.getByRole('button',{name:'Previously performed',exact:true});
  assert.equal(await performed().getAttribute('aria-pressed'),'false');assert.equal(await quickBody().locator('option:checked').innerText(),'All regions');
  await quickBody().focus();await quickBody().selectOption('Chest');assert(await quickBody().evaluate(e=>e===document.activeElement));
  await performed().click();assert.equal(await performed().getAttribute('aria-pressed'),'true');assert.equal(await p.locator('.library-group .exercise-row').count(),1);assert(await performed().evaluate(e=>e===document.activeElement));
  await quickBody().selectOption('Back');
  assert.equal(await p.locator('.library-group .exercise-row').count(),0);
  assert.equal(await create.count(),0);
  await quickBody().selectOption('Chest');
  assert.equal(await p.locator('.library-filter-chips').count(),0);await p.screenshot({path:path.join(out,'quick-filters-active.png')});
  await search().fill('press');await performed().press('Space');assert.equal(await performed().getAttribute('aria-pressed'),'false');assert.equal(await quickBody().inputValue(),'Chest');assert.equal(await search().inputValue(),'press');assert(await p.locator('.library-group .exercise-row').count()>1);
  await performed().press('Enter');assert.equal(await performed().getAttribute('aria-pressed'),'true');
  await open();assert.equal(await p.locator('#app [data-filter="activity"]').inputValue(),'performed');assert.equal(await p.locator('.library-inline-filters label').count(),0);for(const el of await p.locator('.library-inline-filters select').all())assert(await el.getAttribute('aria-label'));
  await select('activity','recent');await done();assert.equal(await performed().getAttribute('aria-pressed'),'false');assert.equal(await p.locator('.library-filter-chips').count(),0);
  await performed().click();await open();assert.equal(await p.locator('#app [data-filter="activity"]').inputValue(),'performed');await select('activity','');await select('body','Back');await done();assert.equal(await quickBody().inputValue(),'Back');assert.equal(await performed().getAttribute('aria-pressed'),'false');
  await open();await p.getByRole('button',{name:'Clear filters',exact:true}).click();await done();assert.equal(await quickBody().inputValue(),'');assert.equal(await search().inputValue(),'press');
  await open();await quickBody().focus();await select('body','Chest');assert(await quickBody().evaluate(e=>e===document.activeElement));await done();assert(await filters().evaluate(e=>e===document.activeElement));await quickBody().selectOption('');
  await open();await select('discipline','powerlifting');await select('disciplineRole','competition');await select('discipline','');assert.equal(await p.locator('[data-filter="disciplineRole"]').count(),0);await done();
  await open();await select('body','Arms');await select('group','muscle-group.biceps');await select('muscle','muscle.biceps_brachii');await select('body','Back');assert.equal(await p.locator('[data-filter="muscle"]').inputValue(),'');await p.getByRole('button',{name:'Clear filters',exact:true}).click();await done();assert.equal(await search().inputValue(),'press');
  await search().fill('no matching movement xyz');assert(await p.getByRole('heading',{name:'No matching exercises',exact:true}).isVisible());
  assert.equal(await p.locator('.page-top [data-action=new-exercise]').count(),0);
  await p.screenshot({path:path.join(out,'no-matches.png')});
  await create.click();
  assert.equal(await p.locator('#exercise-form [name=name]').inputValue(),'no matching movement xyz');
  await p.keyboard.press('Escape');
  await p.locator('#exercise-form').waitFor({state:'detached'});
  assert.equal(await search().inputValue(),'no matching movement xyz');
  await search().fill('');assert.equal(await create.count(),0);
  await open();await p.locator('[data-action="sort-exercises"]').click();await done();const descending=await p.locator('.library-section h2').allTextContents();assert(descending[0]>descending.at(-1));await open();await p.locator('[data-action="sort-exercises"]').click();await done();assert.equal(await p.locator('.library-group .exercise-row').count(),fullCount);
  const row=p.locator('.library-group .exercise-row').first(),name=await row.locator('strong').innerText();await row.click();assert(await p.getByRole('dialog',{name,exact:true}).isVisible());await p.keyboard.press('Escape');await p.locator('#modal-root .sheet').waitFor({state:'detached'});assert(await row.evaluate(e=>e===document.activeElement));
  let layouts=0;
  for(const theme of ['graphite','typewriter'])for(const scheme of ['dark','light'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(({theme,scheme})=>{const s={...WorkoutPreferences.get(),theme,scheme,textSize:120};localStorage.setItem('workout.settings',JSON.stringify(s));WorkoutAppearance.apply(s)},{theme,scheme});await p.evaluate(()=>document.fonts.ready);
   await tab('history').click();await p.locator('.history-menu-card').first().waitFor();const history=await p.locator('.history-menu-card').first().evaluate(e=>{const s=getComputedStyle(e);return {background:s.backgroundColor,radius:s.borderRadius}});
   await tab('exercises').click();await p.locator('.exercise-library-quick-filters').waitFor();const layout=await p.evaluate(()=>{const group=document.querySelector('.library-group'),s=getComputedStyle(group),rows=[...group.querySelectorAll('.exercise-row')],filter=document.querySelector('[data-action="library-filters"]').getBoundingClientRect(),search=document.querySelector('.exercise-library-search .search').getBoundingClientRect();return {background:s.backgroundColor,radius:s.borderRadius,overflow:document.documentElement.scrollWidth>innerWidth,rows:rows.map(e=>{const r=e.getBoundingClientRect();return {height:r.height,right:r.right}}),filter:{width:filter.width,height:filter.height,left:filter.left},searchRight:search.right}});
   assert.equal(layout.background,history.background);assert.equal(layout.radius,history.radius);assert(!layout.overflow,JSON.stringify({theme,scheme,width,layout}));assert(layout.rows.every(r=>r.height>=44&&r.right<=width));assert(layout.filter.width>=44&&layout.filter.height>=44&&layout.filter.left>=layout.searchRight);
   const quick=await p.locator('.exercise-library-quick-filters').evaluate(e=>{const r=e.getBoundingClientRect(),children=[...e.children].map(x=>{const b=x.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height,right:b.right,textFits:x.scrollWidth<=x.clientWidth+1}}),search=e.previousElementSibling.getBoundingClientRect();return {row:{x:r.x,width:r.width,y:r.y,right:r.right},searchBottom:search.bottom,children};});
   const [region,toggle]=quick.children;assert(region.x===quick.row.x&&Math.abs(region.width-toggle.width)<1&&Math.abs(region.y-toggle.y)<1&&Math.abs(region.height-toggle.height)<1,'equal left/right controls on one line');assert(region.height>=44&&toggle.height>=44&&region.right<toggle.x&&toggle.right<=width&&region.y>=quick.searchBottom,'touch targets and search spacing');assert(toggle.textFits,'full toggle text fits at enlarged size');
   if(theme==='graphite'&&[320,390].includes(width))await p.screenshot({path:path.join(out,`library-${scheme}-${width}.png`)});
   await open();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await p.locator('#modal-root .sheet').count(),0);for(const el of await p.locator('.library-inline-filters select').all())assert(await el.evaluate(e=>{const r=e.getBoundingClientRect();return r.right<=innerWidth&&r.height>=44}));
   if(theme==='graphite'&&width===390)await p.screenshot({path:path.join(out,`filters-${scheme}.png`)});await done();layouts++;
  }
  for(const size of [{width:320,height:568},{width:844,height:390}]){await p.setViewportSize(size);await open();await p.getByRole('button',{name:'Clear filters',exact:true}).scrollIntoViewIfNeeded();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await done();}

  await context.setOffline(true);if(engine==='webkit'){offlineReload=false;offlineReloadError='WebKit offline reload fails on the unchanged baseline; verified separately. This run checks offline interactions in the initialized page.';}else{await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);}await tab('exercises').click();await p.locator('.exercise-library-quick-filters').waitFor();await open();await select('activity','performed');await done();assert.equal(await p.locator('.library-group .exercise-row').count(),1);assert.equal(await p.locator('.library-section h2').innerText(),'Chest');assert.equal(await performed().getAttribute('aria-pressed'),'true');await quickBody().selectOption('Back');assert.equal(await p.locator('.library-group .exercise-row').count(),0);await performed().click();assert.equal(await performed().getAttribute('aria-pressed'),'false');assert(await p.locator('.library-group .exercise-row').count()>1);await quickBody().selectOption('');
  assert.equal(await records(),baseline);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  const result={passed:true,engine,layouts,evidence:out,quickFilterRow:true,keyboardToggle:true,inlineStateSync:true,offlineInteractions:true,offlineReload,offlineReloadError,apiWrites:writes.length,errors,checks:'rounded groups match History; compact search; all filters accessible; live result updates; no applied chips, no visible field labels, dependent clearing; clear preserves query; sorting; detail/focus; enlarged text and four widths; offline activity and unchanged records; no API writes or page errors'};fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }catch(e){if(page){await page.screenshot({path:path.join(out,'failure.png')});fs.writeFileSync(path.join(out,'failure.txt'),await page.locator('body').innerText());}throw e;}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
