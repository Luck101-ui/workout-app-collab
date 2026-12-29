/* New collection navigation against disposable records and an offline shell. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const port=process.env.QA_PORT||'18877';
 const dir=fs.mkdtempSync('/tmp/exercise-collections-'),out=process.env.QA_OUT||dir;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port',port,'--db',dir+'/qa.db']);let browser,stderr='';server.stderr.on('data',d=>stderr+=d);
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',code=>no(Error('server '+code+' '+stderr)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),p=await context.newPage(),errors=[],writes=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,templates:true,workspaceStart:'dashboard',theme:'graphite',scheme:'dark',motion:'system'}));});
  await p.goto('http://127.0.0.1:'+port);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  await p.evaluate(async()=>{
   const base=WorkoutStore.getState().exercises.find(e=>e.id==='ex-pull-up');
   await WorkoutStore.save('exercise',{...base,id:'qa-custom-skill',name:'QA Custom Skill',disciplines:['calisthenics'],discipline_roles:{},version:0});
   await WorkoutStore.save('exercise',{...base,id:'qa-archived-skill',name:'QA Archived Skill',disciplines:['calisthenics'],discipline_roles:{},archived:true,version:0});
   const bench=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');await WorkoutStore.save('exercise',{...bench,disciplines:[],discipline_roles:{}});
   const fixtures=[['alpha','Alpha Curl','Arms','Dumbbell','elbow_curl','muscle.biceps_brachii'],['zeta','Zeta Curl','Arms','Dumbbell','elbow_curl','muscle.biceps_brachii'],['triceps','Triceps','Arms','Cable','elbow_extension','muscle.triceps_brachii'],['back','Back Row','Back','Cable','row','muscle.latissimus_dorsi'],['outside','Outside Curl','Arms','Dumbbell','elbow_curl','muscle.biceps_brachii']];
   for(const [id,name,body_part,category,movement_family,target_id] of fixtures)await WorkoutStore.save('exercise',{...base,id:'qa-'+id,name:'QA '+name,body_part,category,movement_family,disciplines:[id==='outside'?'bodybuilding':'calisthenics'],discipline_roles:{},archived:false,version:0,muscle_attribution:{catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.0.0',source:'manual',roles:[{target_id,role:'direct'}]}});
   for(const [id,days,ids] of [['recent',2,['alpha','triceps','back','outside']],['old',90,['zeta']]]){
    const started_at=new Date(Date.now()-days*86400000-3600000).toISOString(),ended_at=new Date(Date.parse(started_at)+1800000).toISOString();
    await WorkoutStore.save('session',{id:'qa-'+id,name:'Collection filter fixture '+id,template_id:null,status:'completed',started_at,ended_at,notes:'',version:0,exercises:ids.map((id,i)=>{const e=WorkoutStore.getState().exercises.find(e=>e.id==='qa-'+id);return {id:'instance-'+id,exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:0,superset_id:null,sets:[{id:'set-'+i,type:'normal',weight:10,reps:10,duration:null,distance:null,completed:true,completed_at:started_at}]};})});
   }
   await WorkoutStore.sync();
  });await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify({exercises:WorkoutStore.getState().exercises,sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates})),baseline=await records();
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  const settle=async()=>{
   await p.waitForFunction(()=>!document.documentElement.dataset.pageSlide&&!WorkoutMotion.tabBusy());
   await p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  };
  const scroll=async y=>{await p.evaluate(y=>scrollTo(0,y),y);await settle()};
  const trigger=()=>p.locator('[data-exercises-trigger][tabindex="0"]');
  async function view(id){await trigger().click();await p.locator('[data-action="exercises-view"][data-view="'+id+'"]').click();await settle();assert(await trigger().evaluate(e=>e===document.activeElement))}
  async function open(id){await p.locator('[data-action="exercise-collection"][data-id="'+id+'"]').click();await settle();assert(await trigger().evaluate(e=>e===document.activeElement))}
  const rowIds=()=>p.locator('[data-search-results="collection"] [data-action="exercise-detail"]').evaluateAll(es=>es.map(e=>e.dataset.id));
  const geometry=()=>p.evaluate(()=>{const bar=document.querySelector('.page-top'),title=bar.querySelector('.page-title'),left=bar.querySelector('.header-leading').getBoundingClientRect(),right=bar.querySelector('.header-actions').getBoundingClientRect(),box=title.getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth,overlap:left.right>box.left+1||box.right>right.left+1,compact:+getComputedStyle(title).opacity,large:+getComputedStyle(document.querySelector('.page-title-large')).opacity}});
  await p.locator('.bottom-nav [data-tab="exercises"]').click();await settle();
  assert.equal(await p.getByRole('button',{name:'Exercises — switch Exercises view',exact:true}).count(),1);
  await trigger().focus();await scroll(320);assert.equal(await trigger().getAttribute('data-exercises-trigger'),'compact');assert(await trigger().evaluate(e=>e===document.activeElement));
  await trigger().click();await p.keyboard.press('Escape');await p.locator('#modal-root .sheet').waitFor({state:'detached'});assert(await trigger().evaluate(e=>e===document.activeElement));await scroll(0);assert(await trigger().evaluate(e=>e===document.activeElement));
  const libraryFilters=p.locator('#app [data-action="library-filters"]'),libraryRegion=p.getByRole('group',{name:'Quick exercise filters'}).getByLabel('Filter by body region');
  await p.locator('[data-search="library"]').fill('press');
  await libraryFilters.click();assert.equal(await libraryFilters.getAttribute('aria-expanded'),'true');
  await libraryRegion.selectOption('Chest');
  await libraryFilters.click();assert.equal(await libraryFilters.getAttribute('aria-expanded'),'false');
  const libraryRows=await p.locator('[data-search-results="library"]').innerText();
  const checkLibrary=async()=>{
   assert.equal(await p.locator('[data-search="library"]').inputValue(),'press');
   assert(await libraryRegion.isVisible());assert.equal(await libraryRegion.inputValue(),'Chest');
   assert.equal(await libraryFilters.getAttribute('aria-label'),'Filter exercises, 1 active');
   assert.equal(await p.locator('[data-search-results="library"]').innerText(),libraryRows);
  };
  await view('collections');assert.equal(await p.locator('.exercise-collection-card').count(),6);assert.equal(await p.locator('[data-action="exercise-collection"][data-id="bodybuilding"]').count(),0);assert.equal(await p.locator('.bottom-nav [aria-current="page"]').getAttribute('data-tab'),'exercises');
  await p.screenshot({path:path.join(out,'collections-dark.png')});
  for(const id of ['calisthenics','plyometrics','hiit','powerlifting','olympic_weightlifting','cardio']){
   await open(id);const ids=await rowIds();assert(ids.length>0,id);assert(!ids.includes('qa-archived-skill'));assert.equal(new Set(ids).size,ids.length);
   const count=await p.locator('.collection-count').innerText();assert.equal(count,ids.length+' exercises');
   if(id==='calisthenics'){assert(ids.includes('qa-custom-skill'));assert(ids.includes('ex-pull-up'));assert(!ids.includes('ex-bench-press-barbell'));await p.screenshot({path:path.join(out,'calisthenics-dark.png')});}
   if(id==='plyometrics')assert.deepEqual(ids,['ex-box-jump','ex-jump-rope','ex-jump-squat']);
   if(id==='hiit'){assert(ids.includes('ex-air-bike'));assert(!ids.includes('ex-bench-press-barbell'));assert.match(await p.locator('.collection-overview').innerText(),/HIIT is a workout format/)}
   if(id==='powerlifting'){assert(!ids.includes('ex-bench-press-barbell'));assert(ids.includes('ex-deadlift-barbell'))}
   if(id==='olympic_weightlifting'){
    await p.getByLabel('Exercise role').selectOption('competition');assert.deepEqual(await rowIds(),['ex-clean-and-jerk','ex-snatch']);
    await p.getByLabel('Exercise role').selectOption('assistance');assert(!(await rowIds()).includes('ex-snatch'));
    await p.getByLabel('Search this collection').fill('no exercise matches');assert.equal((await rowIds()).length,0);await p.getByRole('button',{name:'Clear collection filters'}).click();assert.deepEqual(await rowIds(),ids);
   }
   const row=p.locator('[data-search-results="collection"] [data-action="exercise-detail"]').first(),name=await row.locator('strong').innerText();await row.click();assert(await p.getByRole('dialog',{name,exact:true}).isVisible());await p.keyboard.press('Escape');await p.locator('#modal-root .sheet').waitFor({state:'detached'});assert(await row.evaluate(e=>e===document.activeElement));
   await p.getByRole('button',{name:'Back to Exercise Collections'}).click();await settle();assert.equal(await p.evaluate(()=>document.activeElement.dataset.id),id);
  }
  await view('library');await checkLibrary();
  await view('collections');await open('calisthenics');
  const filter=name=>p.locator('[data-context="collection"][data-filter="'+name+'"]'),advanced=()=>p.locator('[data-context="collection"][data-action="toggle-advanced-search"]'),expectRows=async ids=>assert.deepEqual(await rowIds(),ids.map(id=>'qa-'+id));
  await p.getByLabel('Search this collection').fill('QA');await filter('body').focus();await filter('body').selectOption('Arms');await expectRows(['alpha','triceps','zeta']);assert(await filter('body').evaluate(e=>e===document.activeElement));
  await advanced().click();assert.equal(await p.locator('[data-context="collection"][data-filter="discipline"]').count(),0);
  await filter('category').selectOption('Dumbbell');await expectRows(['alpha','zeta']);await filter('movement').selectOption('elbow_extension');await expectRows([]);await filter('movement').selectOption('elbow_curl');await expectRows(['alpha','zeta']);
  await filter('group').selectOption('muscle-group.biceps');await filter('muscle').focus();await filter('muscle').selectOption('muscle.biceps_brachii');assert(await filter('muscle').evaluate(e=>e===document.activeElement));await expectRows(['alpha','zeta']);
  await p.locator('[data-context="collection"][data-action="sort-exercises"]').click();await expectRows(['zeta','alpha']);
  await filter('activity').selectOption('recent');await expectRows(['alpha']);await filter('activity').selectOption('performed');await expectRows(['zeta','alpha']);
  await advanced().click();assert.match(await advanced().innerText(),/active/);await expectRows(['zeta','alpha']);await advanced().click();
  const detail=p.locator('[data-search-results="collection"] [data-id="qa-alpha"]');await detail.click();await p.keyboard.press('Escape');await p.locator('#modal-root .sheet').waitFor({state:'detached'});assert.equal(await filter('muscle').inputValue(),'muscle.biceps_brachii');await expectRows(['zeta','alpha']);
  for(const scheme of ['dark','light'])for(const width of [320,390,430]){
   await p.setViewportSize({width,height:844});await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120}),scheme);await filter('body').scrollIntoViewIfNeeded();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(width===390)await p.screenshot({path:path.join(out,'collection-advanced-'+scheme+'.png')});
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply(WorkoutPreferences.get()));
  await filter('category').selectOption('');await filter('movement').selectOption('');await filter('body').selectOption('Back');assert.notEqual(await filter('group').inputValue(),'muscle-group.biceps');assert.equal(await filter('muscle').inputValue(),'');await expectRows(['back']);
  await p.getByRole('button',{name:'Clear collection filters'}).click();assert.equal(await filter('body').inputValue(),'');assert.equal(await filter('activity').inputValue(),'');assert.equal(await filter('category').inputValue(),'');assert.equal(await filter('muscle').inputValue(),'');assert.equal(await advanced().getAttribute('aria-expanded'),'true');assert.equal(await p.getByLabel('Search this collection').inputValue(),'');assert(!(await rowIds()).includes('qa-outside'));
  await filter('body').selectOption('Arms');await p.getByRole('button',{name:'Back to Exercise Collections'}).click();await open('olympic_weightlifting');assert.equal(await filter('body').inputValue(),'');assert.equal(await advanced().getAttribute('aria-expanded'),'false');await p.getByLabel('Exercise role').selectOption('competition');await filter('body').selectOption('Arms');await expectRows([]);await p.getByRole('button',{name:'Clear collection filters'}).click();assert.equal(await p.getByLabel('Exercise role').inputValue(),'');
  await view('library');await checkLibrary();
  await view('collections');await open('calisthenics');await p.getByLabel('Search this collection').fill('QA Custom');assert.deepEqual(await rowIds(),['qa-custom-skill']);await p.getByLabel('Search this collection').fill('');
  await p.locator('.collection-direction summary').click();assert(await p.getByRole('heading',{name:'Skill paths Preview'}).isVisible());await p.screenshot({path:path.join(out,'calisthenics-preview.png')});
  await scroll(450);assert.equal((await geometry()).compact,1);assert.equal((await geometry()).large,0);await trigger().click();assert.equal(await p.locator('[data-action="exercises-view"][aria-current="page"]').getAttribute('data-view'),'collections');await p.keyboard.press('Escape');await p.locator('#modal-root .sheet').waitFor({state:'detached'});
  // Navigation above covers animated page slides. Measure the responsive grid with motion reduced.
  await p.emulateMedia({reducedMotion:'reduce'});
  for(const theme of ['graphite','typewriter'])for(const scheme of ['dark','light'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(({theme,scheme})=>{const settings={...WorkoutPreferences.get(),theme,scheme,textSize:120};localStorage.setItem('workout.settings',JSON.stringify(settings));WorkoutAppearance.apply(settings)},{theme,scheme});await p.evaluate(()=>document.fonts.ready);
   await scroll(450);assert(!(await geometry()).overflow&&!(await geometry()).overlap,JSON.stringify({theme,scheme,width}));
   await view('collections');assert(!(await geometry()).overflow);const cards=await p.locator('.exercise-collection-card').evaluateAll(es=>es.map(e=>({height:e.getBoundingClientRect().height,width:e.getBoundingClientRect().width})));assert(cards.every(c=>c.height>=44&&c.width>0));
   if(theme==='graphite'&&scheme==='light'&&width===390)await p.screenshot({path:path.join(out,'collections-light.png')});
   await open('olympic_weightlifting');await scroll(450);assert(!(await geometry()).overlap&&!(await geometry()).overflow);
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{const settings={...WorkoutPreferences.get(),theme:'graphite',scheme:'dark',textSize:100};localStorage.setItem('workout.settings',JSON.stringify(settings));WorkoutAppearance.apply(settings)});await view('collections');await open('calisthenics');await scroll(450);assert.equal((await geometry()).compact,1);await scroll(0);assert.equal((await geometry()).large,1);
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('.bottom-nav [data-tab="exercises"]').click();await settle();await view('collections');await open('calisthenics');assert((await rowIds()).includes('qa-custom-skill'));await p.getByLabel('Search this collection').fill('Pull Up');assert((await rowIds()).includes('ex-pull-up'));
  await p.getByLabel('Search this collection').fill('QA');await filter('body').selectOption('Arms');await advanced().click();await filter('group').selectOption('muscle-group.biceps');await filter('muscle').selectOption('muscle.biceps_brachii');await expectRows(['alpha','zeta']);await filter('activity').selectOption('recent');await expectRows(['alpha']);
  assert.equal(await records(),baseline);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,evidence:out,checks:'six collections; classifications/custom/archive/overlap; explicit starter lists; body/group/muscle/equipment/movement/activity/sort filters; collection membership and role intersection; clear/reset/collapse; existing detail sheets and focus; library filter isolation; header snapping and one accessible trigger; 320–960px/themes/120% text; offline navigation; unchanged records and zero writes/errors'}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
