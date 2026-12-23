/* Tall Settings sheet retains shared dismissal; exercise real touch with disposable state. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/settings-pull-qa-'),out=process.env.QA_OUT||dir,port=18915,base='http://127.0.0.1:'+port;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port',String(port),'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await c.newPage(),errors=[],writes=[];p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(new URL(r.url()).pathname.includes('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',scheme:'dark',motion:'system',anatomyBackgroundLoad:false,discoverEnabled:false}));});
  await p.goto(base);assert.equal(await p.locator('meta[name=workout-release]').getAttribute('content'),fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/manual/VERSION','utf8').trim());await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  const snapshot=()=>p.evaluate(()=>JSON.stringify({preferences:WorkoutPreferences.get(),sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates,plans:WorkoutStore.getState().weekly_plans,weights:WorkoutStore.getState().bodyweights})),before=await snapshot();
  const sheet=()=>p.locator('#modal-root .settings-page'),header=()=>sheet().locator('.sheet-header h2'),handle=()=>sheet().locator('.sheet-grabber'),close=()=>sheet().locator('.sheet-grabber');
  const cdp=await c.newCDPSession(p);let origin,last;
  async function begin(point){origin=last=point;await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});}
  async function move(dx,dy){last={x:origin.x+dx,y:origin.y+dy};await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[last]});await p.waitForTimeout(30);}
  async function end(cancel=false){await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});await p.waitForTimeout(240);}
  async function point(loc,rx=.5,ry=.5){const b=await loc.boundingBox();assert(b);return{x:b.x+b.width*rx,y:b.y+b.height*ry};}
  async function drag(loc,dx,dy,opts={}){await begin(await point(loc,opts.rx??.5,opts.ry??.5));for(let i=1;i<=6;i++)await move(dx*i/6,dy*i/6);await end(opts.cancel);}
  async function open(){await p.getByRole('button',{name:'Settings',exact:true}).click();await sheet().waitFor();await sheet().evaluate(async e=>{await Promise.all(e.getAnimations().map(a=>a.finished));});}
  async function gone(){await sheet().waitFor({state:'detached'});assert.equal(await p.locator('.gesture-background,.gesture-sheet-layer').count(),0);}
  await open();assert.equal(await handle().count(),1);assert.equal(await handle().getAttribute('data-action'),'settings-close');
  const original=await sheet().boundingBox();await begin(await point(header()));await move(0,60);assert(Math.abs((await sheet().boundingBox()).y-original.y-60)<2);await p.screenshot({path:out+'/settings-dragging.png'});await move(0,20);await end();assert(Math.abs((await sheet().boundingBox()).y-original.y)<2);assert.equal(await sheet().evaluate(e=>e.style.transform),'');
  await drag(header(),0,150,{cancel:true});assert(await sheet().isVisible());assert.equal(await sheet().evaluate(e=>e.style.transform),'');
  await drag(header(),100,15);assert(await sheet().isVisible());
  // Header controls retain tap semantics and never become drag handles.
  await drag(sheet().locator('[data-action=screen-help]'),0,150);assert(await sheet().isVisible());assert.equal(await sheet().evaluate(e=>e.style.transform),'');
  const search=p.getByRole('searchbox',{name:'Search settings'});await search.fill('appearance');await drag(header(),0,20);assert.equal(await search.inputValue(),'appearance');assert(await p.locator('[data-section=display]').isVisible());
  await search.fill('');await search.blur();
  // List scrolling remains native, including pulling downward while scrolled.
  const content=sheet().locator('.sheet-content');await drag(content,0,-200,{rx:.98,ry:.7});assert(await content.evaluate(e=>e.scrollTop)>0);const scroll=await content.evaluate(e=>e.scrollTop);await drag(content,0,90,{rx:.98,ry:.5});assert(await content.evaluate(e=>e.scrollTop)<scroll);assert(await sheet().isVisible());
  await drag(header(),0,150);await gone();assert(await p.getByRole('button',{name:'Settings',exact:true}).evaluate(e=>e===document.activeElement));
  await open();await close().click();await gone();
  await open();await handle().focus();await p.keyboard.press('Enter');await gone();
  await open();await handle().focus();await p.keyboard.press('Space');await gone();
  await open();await p.keyboard.press('Escape');await gone();
  // Back navigates within Settings; drag dismisses the same destination as Close.
  await open();await p.locator('[data-section=display]').click();assert.equal(await sheet().getAttribute('aria-label'),'Appearance');await p.getByRole('button',{name:'Back to Settings',exact:true}).click();assert.equal(await sheet().getAttribute('aria-label'),'Settings');
  await p.locator('[data-section=privacy]').click();await p.locator('[data-action=privacy-data]').click();assert.equal(await sheet().getAttribute('aria-label'),'App & data');
  await begin(await point(header()));await move(0,55);assert.equal(await p.locator('.gesture-background').count(),1);assert(await p.locator('.gesture-background').evaluate(e=>e.inert));await move(0,150);await end();assert.equal(await sheet().getAttribute('aria-label'),'Privacy');assert(await p.locator('[data-action=privacy-data]').evaluate(e=>e===document.activeElement));await drag(header(),0,150);await gone();
  // Configuration persists; setting controls remain usable after a cancelled pull.
  await open();await p.locator('[data-section=defaults]').click();await drag(header(),0,22);await p.locator('[data-setting=startTab]').selectOption('history');const configured=await snapshot();await drag(handle(),0,150);await gone();assert.equal(await snapshot(),configured);
  // All supported widths, both schemes, larger text and iPhone safe areas.
  let layouts=0;
  for(const scheme of ['light','dark'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(({scheme})=>{WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120});document.documentElement.style.setProperty('--safe-top','47px');document.documentElement.style.setProperty('--safe-bottom','34px');},{scheme});await open();
   const b=await sheet().evaluate(e=>{const s=e.getBoundingClientRect(),r=e.querySelector('[data-sheet-drag-region]').getBoundingClientRect();return {top:s.top,left:r.left-s.left,right:s.right-r.right,headerTop:r.top,overflow:document.documentElement.scrollWidth>innerWidth,contentOverflow:e.querySelector('.sheet-content').scrollWidth>e.querySelector('.sheet-content').clientWidth};});
   assert(b.top>0&&b.left<=1&&b.right<=1&&b.headerTop>=b.top&&!b.overflow&&!b.contentOverflow,JSON.stringify(b));assert(await handle().evaluate(e=>{const a=e.getBoundingClientRect(),b=e.closest('.sheet').getBoundingClientRect();return Math.abs(a.x+a.width/2-b.x-b.width/2)<1&&a.width>=b.width-40&&getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)';}));assert(await close().evaluate(e=>{const b=e.getBoundingClientRect();return b.width>=44&&b.height>=44;}));
   if(width===390||width===320)await p.screenshot({path:out+`/settings-${scheme}-${width}.png`});
   await drag(sheet().locator('[data-sheet-drag-region]'),0,150,{rx:.015,ry:.4});await gone();layouts++;
  }
  // Reduced Motion and offline launches retain the same direct manipulation.
  await c.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.emulateMedia({reducedMotion:'reduce'});await open();assert.equal(await sheet().evaluate(e=>e.getAnimations().length),0);await drag(header(),0,25);assert(await sheet().isVisible());await drag(header(),0,150);await gone();
  const after=JSON.parse(await snapshot()),first=JSON.parse(before);delete after.preferences;delete first.preferences;assert.deepEqual(after,first);assert.equal(await snapshot(),configured);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  const result={passed:true,responsiveLayouts:layouts,titleAndHandleDrag:true,trackingAndReversal:true,cancelAndHorizontal:true,controlsAndSearch:true,nativeListScroll:true,nestedReturnAndFocus:true,keyboardClose:true,settingsPersist:true,safeAreas:true,reducedMotion:true,offline:true,recordsPreserved:true,apiWrites:writes.length,pageErrors:errors};fs.writeFileSync(out+'/verification.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
