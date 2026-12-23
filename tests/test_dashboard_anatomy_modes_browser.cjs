/* Three independent live dashboard viewers, using disposable records only. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/workout-viewer-modes-'),out=process.env.QA_OUT||dir;
 fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18871','--db',dir+'/qa.db']);let browser;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[],writes=[],assets=[];
  p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.url().includes('/anatomy/'))assets.push(r.url())});
  await p.addInitScript(()=>localStorage.getItem('workout.settings')||localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',anatomy:false,anatomyBackgroundLoad:false,anatomyViewOrder:['exercise','recent','volume','explore'],theme:'graphite',scheme:'dark',dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout']}})));
  await p.goto('http://127.0.0.1:18871');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  await p.evaluate(async()=>{
   const e=WorkoutStore.getState().exercises.find(x=>x.id==='ex-leg-press'),at=new Date(Date.now()-3600000).toISOString();
   const mapping={catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.1.0',source:'manual',roles:[{target_id:'muscle.pectoralis_major',volume:'direct',role:'direct'}]};
   await WorkoutStore.save('session',{id:'widget-mode-session',name:'Widget mode QA',template_id:null,status:'completed',started_at:at,ended_at:at,notes:'',version:0,exercises:[{id:'widget-mode-exercise',exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:0,superset_id:null,muscle_attribution:mapping,sets:[{id:'widget-mode-set',type:'normal',weight:20,reps:10,completed:true,completed_at:at}]}]});await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().exercises,WorkoutStore.getState().templates])),before=await records();
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  const edit=async()=>{if(!await p.getByRole('button',{name:'Finish editing dashboard',exact:true}).count())await p.getByRole('button',{name:'Customise dashboard',exact:true}).click()};
  const done=()=>p.getByRole('button',{name:'Finish editing dashboard',exact:true}).click();
  const ids=['muscle-visualiser','muscle-estimated-sets','muscle-recent-work'],names=['Explore muscles','Estimated sets','Recovery / fatigue'];
  const card=i=>p.locator(`[data-dashboard-module="${ids[i]}"]`),root=i=>card(i).locator('.dashboard-anatomy-root');
  const ready=()=>p.waitForFunction(()=>document.querySelectorAll('.dashboard-anatomy-root[data-state=ready]').length===3);
  const modes=()=>p.locator('.dashboard-anatomy-root').evaluateAll(es=>es.map(e=>e.dataset.viewMode));
  assert.equal(assets.length,0);
  await edit();await p.getByRole('button',{name:'Add widgets',exact:true}).click();await p.getByRole('tab',{name:'3D muscle viewer',exact:true}).click();
  assert.deepEqual(await p.locator('[data-dashboard-choice] h3').allTextContents(),names);assert.equal(assets.length,0);
  await p.screenshot({path:path.join(out,'widget-library.png')});
  for(const name of names){await p.getByRole('button',{name:'Add '+name,exact:true}).click();assert(await p.getByRole('button',{name:'Added '+name,exact:true}).isDisabled())}
  await p.locator('#modal-root [data-action=close-modal]').click();await done();await ready();
  assert.deepEqual(await modes(),['explore','volume','recent']);assert.equal(await p.locator('.dashboard-anatomy-root canvas').count(),3);
  assert.equal(await p.evaluate(()=>WorkoutPreferences.get().anatomy),false);
  assert.deepEqual(await p.evaluate(()=>WorkoutPreferences.get().anatomyViewOrder),['exercise','recent','volume','explore']);
  assert(Number(await root(1).getAttribute('data-history-colored'))>0);assert(Number(await root(2).getAttribute('data-history-colored'))>0);
  assert(await root(1).getByRole('button',{name:/^Working set time range:/}).isVisible());
  await p.evaluate(()=>{window.viewerRefs=[...document.querySelectorAll('.dashboard-anatomy-root')];window.canvasRefs=viewerRefs.map(e=>e.querySelector('canvas'))});
  const retained=()=>p.evaluate(()=>viewerRefs.every((e,i)=>e.isConnected&&e.querySelector('canvas')===canvasRefs[i]));
  const otherCameras=await p.locator('.dashboard-anatomy-root').evaluateAll(es=>es.slice(1).map(e=>e.dataset.cameraPosition));
  await root(0).locator('[data-camera-pan=x]').evaluate(e=>{e.value='0.25';e.dispatchEvent(new Event('input',{bubbles:true}))});
  assert.deepEqual(await p.locator('.dashboard-anatomy-root').evaluateAll(es=>es.slice(1).map(e=>e.dataset.cameraPosition)),otherCameras);
  await root(1).getByRole('button',{name:/^Working set time range:/}).click();await p.locator('.anatomy-range-popover:not([hidden]) [data-range-preset=last30]').click();
  assert.deepEqual(await modes(),['explore','volume','recent']);assert.equal(await root(0).locator('[data-camera-pan=x]').inputValue(),'0.25');
  // The fading card updates on elapsed time independently of the sets/explorer cards.
  await p.evaluate(()=>{window.actualNow=Date.now;Date.now=()=>actualNow()+72*3600000;document.dispatchEvent(new Event('visibilitychange'))});
  assert.equal(await root(2).getAttribute('data-history-colored'),'0');assert(Number(await root(1).getAttribute('data-history-colored'))>0);
  await p.evaluate(()=>{Date.now=actualNow;document.dispatchEvent(new Event('visibilitychange'))});assert(Number(await root(2).getAttribute('data-history-colored'))>0);
  await edit();await p.getByRole('button',{name:'Move Recovery / fatigue up',exact:true}).click();await done();assert(await retained());
  await p.evaluate(()=>WorkoutStore.sync());assert(await retained());
  await edit();await p.getByRole('button',{name:'Manage dashboard presets',exact:true}).click();await p.getByRole('button',{name:'New preset',exact:true}).click();await p.getByRole('textbox',{name:'Preset name',exact:true}).fill('Three muscle views');await p.getByRole('button',{name:'Create preset',exact:true}).click();assert(await retained());
  await p.getByRole('button',{name:'Manage dashboard presets',exact:true}).click();await p.locator('[data-action=dashboard-preset-select][data-preset-id="default"]').click();await p.locator('.preset-manager').getByRole('button',{name:'Close',exact:true}).click();await p.getByRole('button',{name:'Remove Estimated sets',exact:true}).click();
  assert.equal(await root(1).count(),0);assert(await p.evaluate(()=>viewerRefs[0].isConnected&&viewerRefs[2].isConnected&&!viewerRefs[1].isConnected));
  await p.getByRole('button',{name:'Manage dashboard presets',exact:true}).click();await p.getByRole('button',{name:'Use Three muscle views',exact:true}).click();await p.locator('.preset-manager').getByRole('button',{name:'Close',exact:true}).click();await done();await ready();
  for(const scheme of ['light','dark'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120}),scheme);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   for(let i=0;i<3;i++){await root(i).scrollIntoViewIfNeeded();const b=await root(i).locator('canvas').boundingBox();assert(b.width>180&&b.height>=279.5,JSON.stringify({i,width,scheme,b,stage:await root(i).locator('.anatomy-stage').boundingBox()}));if(width===390)await root(i).locator('.anatomy-stage').screenshot({path:path.join(out,'model-'+i+'-'+scheme+'.png')})}
   if(width===390)await p.screenshot({path:path.join(out,'three-widgets-'+scheme+'.png'),fullPage:true});
  }
  await p.locator('.bottom-nav [data-tab=exercises]').click();assert.equal(await p.locator('.dashboard-anatomy-root,.anatomy-range-popover').count(),0);
  await p.locator('.bottom-nav [data-tab=start]').click();await ready();
  assert.equal(await root(0).getAttribute('data-view-mode'),'explore');assert.equal(await root(1).getAttribute('data-view-mode'),'volume');assert.equal(await root(2).getAttribute('data-view-mode'),'recent');
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await ready();
  for(let i=0;i<3;i++)assert.equal(await root(i).getAttribute('data-view-mode'),['explore','volume','recent'][i]);
  assert.equal(await records(),before);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,evidence:out,checks:'three lazy library choices; simultaneous independent modes/cameras/ranges; fading over time; custom global view order retained; canvas retention; reorder/remove/preset copy; 320–960px/light/dark/120%; disposal, remount and offline; unchanged records and zero API writes'}));
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
