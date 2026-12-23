/* Actual mesh raycasts, gestures and read-only contribution details, disposable data. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/workout-inspection-'),out=process.env.QA_OUT||dir,port=process.env.QA_PORT||'18891';fs.mkdirSync(out,{recursive:true});
 const version=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/build_anatomy.py','utf8').match(/version='([^']+)'/)[1];
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port',port,'--db',dir+'/qa.db']);server.stderr.resume();let browser,p;
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});p=await context.newPage();const errors=[],writes=[];p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message));
  // Simulate Home Screen safe areas in Chromium; physical WebKit remains a separate check.
  await context.route('**/releases/*/style.css',async route=>{const r=await route.fetch();const css=(await r.text()).replace('@supports (-webkit-touch-callout:none)','@supports (display:grid)').replace('(display-mode:standalone)','(min-width:0px)');await route.fulfill({response:r,body:css+'\n:root{--safe-top:47px;--safe-bottom:34px}'});});
  await p.addInitScript(()=>localStorage.setItem('workout.basicAnalytics',JSON.stringify({mappingSource:'recorded'})));
  await p.addInitScript(()=>localStorage.getItem('workout.settings')||localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',anatomy:true,anatomyBackgroundLoad:false,anatomyAutoReveal:false,theme:'graphite',scheme:'dark',dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout','muscle-recent-work','muscle-estimated-sets','muscle-visualiser']}})));
  await p.goto('http://127.0.0.1:'+port);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);await p.reload();
  const ready=()=>p.waitForFunction(()=>document.querySelectorAll('.dashboard-anatomy-root[data-state=ready]').length===3);await ready();
  await p.evaluate(async()=>{
   const e=WorkoutStore.getState().exercises.find(x=>x.id==='ex-leg-press');
   for(const [id,name,age,roles] of [['press','Chest press',12,[['muscle.pectoralis_major','direct']]],['mixed','Incline assistance',6,[['region.pectoralis_major.clavicular','direct'],['region.pectoralis_major.sternocostal','indirect']]],['old','Earlier fly',72,[['muscle.pectoralis_major','direct']]]]){
    const at=new Date(Date.now()-age*3600000).toISOString(),mapping={catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.1.0',source:'manual',roles:roles.map(([target_id,volume])=>({target_id,volume,role:volume==='direct'?'direct':'assisting'}))};
    await WorkoutStore.save('session',{id:'qa-'+id,name:'Inspection QA '+id,template_id:null,status:'completed',started_at:at,ended_at:at,notes:'',version:0,exercises:[{id:'instance-'+id,exercise_id:e.id,name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:0,superset_id:null,muscle_attribution:mapping,sets:[{id:'set-'+id,type:'normal',weight:20,reps:10,completed:true,completed_at:at}]}]});
   }await WorkoutStore.sync();
  });await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().exercises,WorkoutStore.getState().templates])),before=await records();
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  const root=p.locator('[data-dashboard-module=muscle-recent-work] .dashboard-anatomy-root'),dialog=p.getByRole('dialog',{name:'Muscle group details'}),opened=()=>p.locator('.anatomy-group-dialog:not([hidden])');
  const frame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  async function hitPoint(r=root,side='left'){
   await r.locator('canvas').evaluate(e=>e.scrollIntoView({block:'center'}));await frame();
   return r.evaluate(async(root,{version,side})=>{
    const T=await import('/anatomy/releases/'+version+'/vendor/build/three.module.js'),data=await (await import('/anatomy/releases/'+version+'/resources.js')).prepare();
    if(!window.qaPickMeshes)window.qaPickMeshes=data.meshes.map(d=>{const g=new T.BufferGeometry();for(const [k,a]of Object.entries(d.attributes))g.setAttribute(k,new T.BufferAttribute(a.array,a.itemSize,a.normalized));if(d.index)g.setIndex(new T.BufferAttribute(d.index,1));const m=new T.Mesh(g,new T.MeshBasicMaterial());m.userData=d.userData;m.updateMatrixWorld();return m});
    const b=root.querySelector('canvas').getBoundingClientRect(),c=new T.PerspectiveCamera(33,b.width/b.height,.05,20);c.position.fromArray(root.dataset.cameraPosition.split(',').map(Number));c.lookAt(new T.Vector3(...root.dataset.cameraTarget.split(',').map(Number)));c.updateMatrixWorld();
    const ray=new T.Raycaster(),pos=new T.Vector2();
    for(let y=-.05;y<.75;y+=.025)for(let x=-.35;x<.35;x+=.025){pos.set(x,y);ray.setFromCamera(pos,c);const h=ray.intersectObjects(qaPickMeshes,false)[0];if(h&&h.object.userData.targets?.some(t=>t.includes('pectoralis_major'))&&h.object.userData.name.toLowerCase().includes(side))return{x:b.left+(x+1)*b.width/2,y:b.top+(1-y)*b.height/2,name:h.object.userData.name};}
    throw Error('No visible '+side+' chest point');
   },{version,side});
  }
  const tap=async(r=root,side)=>{const pt=await hitPoint(r,side),beforeScroll=await p.evaluate(()=>scrollY);await p.touchscreen.tap(pt.x,pt.y);await opened().waitFor();assert.equal(await p.evaluate(()=>scrollY),beforeScroll,'opening must preserve page scroll');assert.equal(await opened().getAttribute('data-expanded'),'false');assert.equal(await opened().getAttribute('aria-modal'),'false');assert.equal(await p.locator(':modal').count(),0);assert.notEqual(await p.evaluate(()=>getComputedStyle(document.documentElement).overflowY),'hidden');return pt};
  const close=()=>opened().getByRole('button',{name:'Close muscle group details'}).click();
  const first=await tap();assert.equal(await root.getAttribute('data-interactive'),'false');assert.equal(await root.getAttribute('data-inspected-group'),'muscle-group.chest');assert(Number(await root.getAttribute('data-inspected-surfaces'))>=4);assert.equal(await opened().locator('[data-inspection-score]').innerText(),'87%');
  assert.equal(await root.getAttribute('data-recent-target'),'muscle-group.chest');assert(await root.locator('.anatomy-recent-bar output').getAttribute('data-last-work'));
  const compact=await opened().boundingBox();assert(compact.height<200&&compact.width<=290);assert(first.y<compact.y||first.y>compact.y+compact.height,'selected muscle stays visible');
  await p.screenshot({path:path.join(out,'compact-on-model.png')});
  await opened().getByRole('button',{name:/View details/}).click();assert((await opened().boundingBox()).height<=844*.5+1);await p.screenshot({path:path.join(out,'muscle-areas.png')});
  await opened().getByRole('tab',{name:/Exercises/}).click();assert.equal(await opened().locator('.anatomy-inspection-exercise').count(),3);await opened().locator('.anatomy-inspection-exercise').filter({hasText:'Chest press'}).locator('summary').click();assert((await opened().innerText()).includes('75% remaining'));
  await p.screenshot({path:path.join(out,'contributing-exercises.png')});
  const earlier=opened().locator('.anatomy-inspection-earlier');await earlier.locator('summary').first().click();await earlier.locator('summary').first().focus();await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));assert(await earlier.evaluate(e=>e.open));assert(await earlier.locator('summary').first().evaluate(e=>e===document.activeElement));assert(await opened().locator('.anatomy-inspection-exercise').filter({hasText:'Chest press'}).evaluate(e=>e.open));
  await opened().getByRole('tab',{name:'Muscle areas',exact:true}).click();await opened().locator('[data-inspection-area="region.pectoralis_major.sternocostal"]').click();assert((await opened().locator('.anatomy-inspection-exercise').filter({hasText:'Incline assistance'}).innerText()).includes('52%'));
  await opened().locator('[data-inspection-all]').click();await opened().locator('[data-inspection-group]').selectOption('muscle-group.quads');assert.equal(await opened().locator('[data-inspection-score]').innerText(),'—');assert.equal(await root.getAttribute('data-inspected-group'),'muscle-group.quads');assert.equal(await root.locator('[data-recovery-muscle]').inputValue(),'muscle-group.quads');await close();
  await tap(root,'right');assert.equal(await root.getAttribute('data-inspected-group'),'muscle-group.chest');await p.keyboard.press('Escape');assert.equal(await opened().count(),0);assert.equal(await root.getAttribute('data-inspected-group'),'');
  // Blank canvas, real touch scrolling, enabled drag and pinch never inspect.
  let b=await root.locator('canvas').boundingBox();await p.touchscreen.tap(b.x+6,b.y+b.height*.5);assert.equal(await opened().count(),0);
  const cdp=await context.newCDPSession(p),touch=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id,radiusX:4,radiusY:4}))});
  const drag=async pt=>{await touch('touchStart',[[pt.x,pt.y]]);for(let i=1;i<=8;i++){await touch('touchMove',[[pt.x+3*i,pt.y-12*i]]);await p.waitForTimeout(24)}await touch('touchEnd',[]);await p.waitForTimeout(300)};
  let pt=await hitPoint(),scroll=await p.evaluate(()=>scrollY);await drag(pt);assert.equal(await opened().count(),0);assert((await p.evaluate(()=>scrollY))>scroll+20);
  await root.getByRole('button',{name:'Interactive model',exact:true}).click();pt=await hitPoint();const camera=await root.getAttribute('data-camera-position');await drag(pt);assert.equal(await opened().count(),0);assert.notEqual(await root.getAttribute('data-camera-position'),camera);
  await root.locator('[data-anatomy-camera=reset]').evaluate(e=>e.click());pt=await hitPoint();await touch('touchStart',[[pt.x-12,pt.y],[pt.x+12,pt.y]]);await touch('touchMove',[[pt.x-35,pt.y],[pt.x+35,pt.y]]);await touch('touchEnd',[]);assert.equal(await opened().count(),0);
  await root.locator('[data-anatomy-camera=reset]').evaluate(e=>e.click());await tap();await close();
  // Keyboard fallback and roving tabs; floating layout at phone widths and enlarged text.
  await root.locator('.anatomy-menu>summary').click();await root.getByRole('button',{name:'Inspect muscle group',exact:true}).focus();await p.keyboard.press('Enter');await opened().waitFor();await opened().getByRole('button',{name:/View details/}).click();await opened().locator('[data-inspection-group]').selectOption('muscle-group.chest');
  await opened().getByRole('tab',{name:'Muscle areas',exact:true}).focus();await p.keyboard.press('ArrowRight');assert.equal(await opened().getByRole('tab',{name:/Exercises/}).getAttribute('aria-selected'),'true');assert.equal(await opened().getByRole('tab',{name:'Muscle areas',exact:true}).getAttribute('tabindex'),'-1');
  await opened().locator('.anatomy-inspection-body').evaluate(e=>e.scrollTop=e.scrollHeight);await frame();assert.equal(await opened().count(),1,'scrolling details does not dismiss');
  await opened().getByRole('button',{name:/Back to summary/}).click();assert.equal(await opened().getAttribute('data-expanded'),'false');
  for(const width of [320,390,430])for(const scheme of ['light','dark']){await p.setViewportSize({width,height:844});await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120}),scheme);const box=await opened().boundingBox();assert(box.x>=0&&box.x+box.width<=width);assert(box.height<230);assert(box.y+box.height<=(await p.locator('.bottom-nav').boundingBox()).y,'card clears navigation');assert(await opened().evaluate(e=>e.scrollWidth<=e.clientWidth));if(width===320)await p.screenshot({path:path.join(out,'narrow-'+scheme+'.png')});}
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'dark',textSize:100}));await p.keyboard.press('Escape');assert.equal(await opened().count(),0);
  await tap();await opened().getByRole('button',{name:/View details/}).focus();await p.keyboard.press('Tab');assert.equal(await opened().count(),0,'keyboard focus can leave the non-modal card');
  // Outside actions are not swallowed; page scroll dismisses without changing the scroll gesture.
  await tap();const preScroll=await p.evaluate(()=>scrollY);await p.evaluate(()=>window.scrollBy(0,80));await frame();assert.equal(await opened().count(),0);assert((await p.evaluate(()=>scrollY))>preScroll);
  await tap();await p.locator('.bottom-nav [data-tab=exercises]').click();assert.equal(await opened().count(),0);assert.equal(await p.locator('.anatomy-group-dialog').count(),0);await p.locator('.bottom-nav [data-tab=start]').click();await ready();
  // Volume and Explore use the same group selector; volume counts unique mapped sets.
  for(const id of ['muscle-estimated-sets','muscle-visualiser']){const r=p.locator(`[data-dashboard-module=${id}] .dashboard-anatomy-root`);await tap(r);assert.equal(await opened().locator('[data-inspection-score]').innerText(),id==='muscle-estimated-sets'?'3':'87%');await close()}
  console.log('Dashboard group taps, timing and responsive details passed.');
  // Full viewer keeps rotation and adds inspection. Disposal clears top-layer state.
  await p.locator('[data-training-trigger][tabindex="0"]').click();await p.locator('[data-action=training-view][data-view=anatomy]').click();const full=p.locator('#anatomy-workspace-root');await p.waitForFunction(()=>document.querySelector('#anatomy-workspace-root')?.dataset.state==='ready');await tap(full);assert.equal(await full.locator('[data-camera-interactive]').count(),0);await close();
  await full.locator('.anatomy-menu>summary').click();await full.locator('[data-anatomy-view=recent]').click();await full.locator('.anatomy-menu>summary').click();await full.locator('.anatomy-recovery-details>summary').click();const fullGroup=full.getByRole('combobox',{name:'Muscle group work detail',exact:true});await fullGroup.selectOption('muscle-group.chest');assert((await fullGroup.locator('option').evaluateAll(es=>es.map(e=>e.value))).every(id=>id.startsWith('muscle-group.')));assert.match(await full.locator('[data-recovery-explanation]').innerText(),/Chest press|Incline assistance/);await p.keyboard.press('Escape');
  await p.locator('[data-training-trigger][tabindex="0"]').click();await p.locator('[data-action=training-view][data-view=dashboard]').click();await ready();
  console.log('Full viewer group selection passed; checking offline reload.');
  await context.setOffline(true);await p.reload();await ready();await tap();assert.equal(await opened().locator('[data-inspection-score]').innerText(),'87%');await close();
  assert.equal(await records(),before);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,version,first,checks:'actual left/right whole-group raycasts; Off and On taps; gesture rejection; exact colour percentages, scoped contributors, elapsed/unknown, volume, Explore and full viewer; compact floating card with no page dimming/scroll lock/jump, expansion/collapse, page scroll and outside actions, internal scrolling, disposal; keyboard, responsive light/dark 120%, offline; unchanged records and zero API writes/errors'}));
 }catch(e){console.error('Inspection test failed:',e);if(p)await p.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});throw e}finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
