/* Default Dashboard framing and landing-page space, with disposable data. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/dashboard-fit-'),out=process.env.QA_OUT||dir,port=process.env.QA_PORT||'18881',baseline=process.env.QA_BASELINE==='1';fs.mkdirSync(out,{recursive:true});
 const model=process.env.QA_MODEL||'muscle-recent-work';
 const version=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/build_anatomy.py','utf8').match(/version='([^']+)'/)[1];
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port',port,'--db',dir+'/qa.db']);let browser;
 try{
  await new Promise((yes,no)=>{server.stdout.once('data',yes);server.once('exit',c=>no(Error('server '+c)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await context.newPage(),errors=[],writes=[];p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message));
  // Simulate iPhone Home Screen clearance in Chromium; not a WebKit/device test.
  await context.route('**/releases/*/style.css',async route=>{const r=await route.fetch();let css=await r.text();css=css.replace('@supports (-webkit-touch-callout:none)','@supports (display:grid)').replace('(display-mode:standalone)','(min-width:0px)');await route.fulfill({response:r,body:css+'\n:root{--safe-top:47px;--safe-bottom:34px}'});});
  await p.addInitScript(model=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',anatomy:true,anatomyAutoReveal:false,anatomyBackgroundLoad:false,theme:'graphite',scheme:'dark',motion:'reduce',dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout',model]}}));},model);
  await p.goto('http://127.0.0.1:'+port);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized&&document.querySelector('.dashboard-anatomy-root')?.dataset.state==='ready'&&!document.querySelector('#app').inert);
  const records=()=>p.evaluate(()=>JSON.stringify([WorkoutStore.getState().exercises,WorkoutStore.getState().sessions,WorkoutStore.getState().templates])),before=await records();p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
  await p.evaluate(async version=>{window.fitThree=await import('/anatomy/releases/'+version+'/vendor/build/three.module.js');window.fitMeshes=(await (await import('/anatomy/releases/'+version+'/resources.js')).prepare()).meshes;},version);
  const frame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  async function metrics(){await frame();return p.evaluate(()=>{
   const root=document.querySelector('.dashboard-anatomy-root'),stage=root.querySelector('.anatomy-stage'),b=stage.getBoundingClientRect(),card=root.closest('.dashboard-module').getBoundingClientRect(),nav=document.querySelector('.bottom-nav').getBoundingClientRect(),T=fitThree,c=new T.PerspectiveCamera(33,b.width/b.height,.05,20);
   c.position.fromArray(root.dataset.cameraPosition.split(',').map(Number));c.lookAt(new T.Vector3(...root.dataset.cameraTarget.split(',').map(Number)));c.updateMatrixWorld();const v=new T.Vector3();let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
   for(const mesh of fitMeshes){const a=mesh.attributes.position.array;for(let i=0;i<a.length;i+=3){v.set(a[i],a[i+1],a[i+2]).project(c);minX=Math.min(minX,v.x);maxX=Math.max(maxX,v.x);minY=Math.min(minY,v.y);maxY=Math.max(maxY,v.y)}}
   return {width:innerWidth,height:innerHeight,stageHeight:b.height,stageTop:b.top,cardBottom:card.bottom,navTop:nav.top,fill:(maxY-minY)/2,topMargin:(1-maxY)*b.height/2,bottomMargin:(minY+1)*b.height/2,minX,maxX,position:root.dataset.cameraPosition,target:root.dataset.cameraTarget,overflow:document.documentElement.scrollWidth>innerWidth};
  })}
  const initial=await metrics();await p.screenshot({path:path.join(out,'landing.png')});console.log(JSON.stringify({initial}));
  if(baseline)return;
  assert(initial.stageHeight<400);assert(initial.fill>=.94&&initial.fill<=.99,JSON.stringify(initial));assert(initial.topMargin>=1&&initial.bottomMargin>=1);
  // Edit preserves the live canvas, camera and exact viewport geometry.
  await p.evaluate(()=>{window.editCanvas=document.querySelector('.dashboard-anatomy-root canvas');});
  await p.getByRole('button',{name:'Customise dashboard',exact:true}).click();const editing=await metrics();assert(await p.locator('.dashboard-anatomy-root .anatomy-menu').evaluate(el=>el.inert&&getComputedStyle(el).visibility==='hidden'));assert.deepEqual(editing,initial);assert(await p.evaluate(()=>window.editCanvas===document.querySelector('.dashboard-anatomy-root canvas')));
  await p.getByRole('button',{name:'Finish editing dashboard',exact:true}).click();assert(await p.locator('.dashboard-anatomy-root .anatomy-menu').evaluate(el=>!el.inert&&getComputedStyle(el).visibility==='visible'));assert.deepEqual(await metrics(),initial);assert(await p.evaluate(()=>window.editCanvas===document.querySelector('.dashboard-anatomy-root canvas')));
  const modeHeights={};
  for(const mode of ['exercise','recent','volume','explore']){
   await p.locator('[data-anatomy-mode]').evaluate((e,value)=>{e.value=value;e.dispatchEvent(new Event('change',{bubbles:true}));},mode);
   const m=await metrics();modeHeights[mode]=m.stageHeight;assert.equal(m.stageHeight,initial.stageHeight,'switching view keeps the original model height');
   assert.equal(await p.locator('.dashboard-anatomy-root [data-anatomy-camera]').count(),1);assert.equal(await p.locator('.dashboard-anatomy-root [data-anatomy-camera]').getAttribute('data-anatomy-camera'),'reset');
  }
  const picker=await p.locator('.dashboard-anatomy-root .anatomy-pickers').boundingBox();assert(picker.y>=initial.stageTop+initial.stageHeight,'Explore controls remain below the original model frame');
  await p.locator('[data-anatomy-mode]').evaluate((e,value)=>{e.value=value;e.dispatchEvent(new Event('change',{bubbles:true}));},model==='muscle-visualiser'?'explore':'recent');
  await p.locator('.dashboard-anatomy-root .anatomy-menu').evaluate(el=>{el.dataset.dashboardCornerHidden='false';el.inert=true;dispatchEvent(new Event('resize'));});
  await p.waitForFunction(()=>{const menu=document.querySelector('.dashboard-anatomy-root .anatomy-menu');return !menu.inert&&!menu.hasAttribute('data-dashboard-corner-hidden');});
  const reports=[];
  for(const size of [{width:320,height:740},{width:390,height:844},{width:430,height:932},{width:844,height:390}]){
   await p.setViewportSize(size);await frame();const m=await metrics();assert(!m.overflow);if(m.cardBottom>m.navTop-4){await p.evaluate(()=>{const card=document.querySelector('.dashboard-module:has(.dashboard-anatomy-root)').getBoundingClientRect(),nav=document.querySelector('.bottom-nav').getBoundingClientRect();scrollTo(0,scrollY+card.bottom-nav.top+8)});const scrolled=await metrics();assert(scrolled.cardBottom<=scrolled.navTop-4,'bottom controls are reachable by scrolling');assert.equal(scrolled.stageHeight,m.stageHeight,'scrolling keeps the model height stable');await p.evaluate(()=>scrollTo(0,0));}assert(m.topMargin>=0&&m.bottomMargin>=0,JSON.stringify(m));assert(m.minX>=-1&&m.maxX<=1,JSON.stringify(m));reports.push(m);
  }
  await p.setViewportSize({width:390,height:844});await frame();
  const root=p.locator('.dashboard-anatomy-root');await root.locator('.anatomy-menu>summary').click();await root.getByRole('button',{name:'Zoom in',exact:true}).click();await p.keyboard.press('Escape');const manual=await metrics();
  await p.setViewportSize({width:430,height:932});const resized=await metrics();assert.equal(resized.position,manual.position);assert.equal(resized.target,manual.target);
  await p.setViewportSize({width:390,height:844});await root.locator('[data-anatomy-camera=reset]').evaluate(e=>e.click());const reset=await metrics();assert(reset.fill>=.94&&reset.fill<=.99);
  await root.getByRole('button',{name:'Interactive model',exact:true}).click();await root.locator('canvas').focus();await p.keyboard.press('ArrowUp');const keyed=await metrics();await p.setViewportSize({width:430,height:932});assert.equal((await metrics()).position,keyed.position);await p.setViewportSize({width:390,height:844});
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized&&document.querySelector('.dashboard-anatomy-root')?.dataset.state==='ready'&&!document.querySelector('#app').inert);await p.evaluate(async version=>{window.fitThree=await import('/anatomy/releases/'+version+'/vendor/build/three.module.js');window.fitMeshes=(await (await import('/anatomy/releases/'+version+'/resources.js')).prepare()).meshes;},version);const offline=await metrics();assert(offline.fill>=.94&&offline.fill<=.99);
  assert.equal(await records(),before);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify({initial,editing,modeHeights,reports,manual,reset,offline},null,2));console.log('PASS: equal model height across all four views, footer below model and scroll access, full-model framing, viewport resize, retained manual camera, reset and offline; zero writes/errors.');
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
