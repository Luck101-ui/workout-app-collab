/* Full-screen and edge gestures: disposable records, real browser touch input. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.WORKOUT_PAGER_EVIDENCE||'../evidence/interactive-pager';fs.mkdirSync(out,{recursive:true});
 const dir=fs.mkdtempSync('/tmp/sheet-nav-qa-'),port=process.env.QA_PORT||'18905',base='http://127.0.0.1:'+port;
 const server=spawn('python3',['-B','server.py','--port',port,'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await c.newPage(),errors=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',scheme:'dark',motion:'system',anatomyBackgroundLoad:false,discoverEnabled:false}));});
  await p.goto(base);assert.equal(await p.locator('meta[name=workout-release]').getAttribute('content'),fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/manual/VERSION','utf8').trim(),'Test server must serve this checkout');await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.waitForTimeout(350);
  await p.evaluate(async()=>{
   const lib=WorkoutStore.getState().exercises.find(e=>e.measurement==='weight_reps');
   const ex={id:'sheet-ex',exercise_id:lib.id,name:lib.name,body_part:lib.body_part,category:lib.category,measurement:lib.measurement,notes:'',rest_seconds:90,sets:Array.from({length:12},(_,i)=>({id:'sheet-set-'+i,type:'normal',weight:35,reps:10,completed:true,completed_at:new Date().toISOString(),duration:null,distance:null,effort:null,target_effort:null,muscle_attribution:null}))};
   for(let i=0;i<12;i++)await WorkoutStore.save('session',{id:'sheet-history-'+i,name:'Afternoon Workout '+i,notes:'',status:'completed',started_at:new Date(Date.now()-3600000-i*86400000).toISOString(),ended_at:new Date(Date.now()-i*86400000).toISOString(),template_id:null,version:0,exercises:[structuredClone(ex)]});
   await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=await p.evaluate(()=>structuredClone(WorkoutStore.getState().sessions));
  const cdp=await c.newCDPSession(p);let origin,last;
  async function begin(point){origin=last=point;await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});}
  async function move(dx,dy){last={x:origin.x+dx,y:origin.y+dy};await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[last]});await p.waitForTimeout(35);}
  async function end(cancel=false){await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});await p.waitForTimeout(450);}
  async function point(loc,rx=.5,ry=.5){const b=await loc.boundingBox();assert(b);return{x:b.x+b.width*rx,y:b.y+b.height*ry};}
  async function drag(loc,dx,dy,options={}){await begin(await point(loc,options.rx??.5,options.ry??.5));for(let i=1;i<=6;i++)await move(dx*i/6,dy*i/6);await end(options.cancel);}
  async function action(action,id,plan=false){await p.evaluate(({action,id,plan})=>{const b=document.createElement('button');b.dataset[plan?'planAction':'action']=action;if(id)b.dataset.id=id;document.body.append(b);b.click();b.remove();},{action,id,plan});}
  const sheet=()=>p.locator('#modal-root .sheet'),title=()=>sheet().locator('.sheet-header h2'),selected=()=>p.locator('.bottom-nav [aria-current=page]').getAttribute('data-tab');
  async function choose(tab){await p.locator(`.bottom-nav [data-tab=${tab}]`).click();await p.waitForFunction(tab=>document.querySelector('.bottom-nav [aria-current=page]')?.dataset.tab===tab,tab);await p.waitForTimeout(250);}
  async function openHistory(){await action('open-session','sheet-history-0');await sheet().waitFor();await p.waitForTimeout(280);}
  const nav=await p.locator('.bottom-nav').boundingBox(),initialURL=p.url();
  let documentLoads=0;p.on('framenavigated',frame=>{if(frame===p.mainFrame())documentLoads++;});
  await p.evaluate(()=>{window.edgeDefaults=[];document.addEventListener('touchstart',e=>edgeDefaults.push(e.defaultPrevented));});
  const geometry=()=>p.evaluate(()=>{const pages=[...document.querySelectorAll('.tab-pager-page')];return pages.map(e=>({left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right,scroll:e.scrollTop,title:e.querySelector('h1')?.textContent}));});
  await choose('exercises');await p.evaluate(()=>{scrollTo(0,650);window.originalPage=document.querySelector('#app>.screen');window.originalNav=document.querySelector('.bottom-nav');});await p.waitForTimeout(150);
  const scroll=await p.evaluate(()=>scrollY),header=await p.locator('#app>.screen>.page-top').boundingBox();
  await begin({x:6,y:260});assert.equal(await p.evaluate(()=>edgeDefaults.at(-1)),true);
  for(const dx of [45,100,195,280,195]){
   await move(dx,0);const [outgoing,incoming]=await geometry();assert(Math.abs(outgoing.left-dx)<1);assert(Math.abs(incoming.right-outgoing.left)<1);assert(Math.abs(outgoing.scroll-scroll)<=2,'Pager preserves document scroll within two pixels');assert.deepEqual(await p.locator('.bottom-nav').boundingBox(),nav);
   assert.equal(await selected(),'exercises');assert.equal((await p.locator('[data-tab-page=outgoing] .page-top').boundingBox()).y,header.y);
  }
  await p.waitForTimeout(450);assert(Math.abs((await geometry())[0].left-195)<1);await p.screenshot({path:out+'/held-halfway.png'});
  // A background refresh cannot detach either page under a held finger.
  await p.evaluate(()=>WorkoutStore.sync());await p.waitForTimeout(250);assert.equal((await geometry()).length,2);assert(Math.abs((await geometry())[0].left-195)<1);
  await move(35,0);await p.waitForTimeout(150);await end();assert.equal(await selected(),'exercises');assert.equal(await p.evaluate(()=>scrollY),scroll);
  assert(await p.evaluate(()=>document.querySelector('.bottom-nav')===originalNav));
  assert.equal(await p.locator('.tab-pager').count(),0);
  // Without a data refresh, cancel restores the identical DOM, not a screenshot or rebuild.
  await p.evaluate(()=>window.originalPage=document.querySelector('#app>.screen'));
  await begin({x:6,y:260});await move(195,0);await end(true);assert(await p.evaluate(()=>document.querySelector('#app>.screen')===originalPage));assert.equal(await p.evaluate(()=>scrollY),scroll);
  // Hold and commit in either direction; no document navigation or update launcher.
  await begin({x:6,y:260});await move(210,0);await p.waitForTimeout(160);await end();assert.equal(await selected(),'start');assert.equal(await p.evaluate(()=>scrollY),0);await p.screenshot({path:out+'/before-forward.png'});
  await begin({x:384,y:260});await move(-195,0);await p.waitForTimeout(160);await p.screenshot({path:out+'/held-forward.png'});fs.writeFileSync(out+'/forward-geometry.json',JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('.tab-pager-page')].map(e=>({box:e.getBoundingClientRect().toJSON(),scroll:e.scrollTop,html:e.querySelector('main').outerHTML.slice(0,600),mainBox:e.querySelector('main').getBoundingClientRect().toJSON(),children:[...e.querySelector('main').children].map(c=>({cls:c.className,box:c.getBoundingClientRect().toJSON(),opacity:getComputedStyle(c).opacity,visibility:getComputedStyle(c).visibility}))}))),null,2));await end();assert.equal(await selected(),'exercises');
  // Catch a settling transition in flight, hold it, then reverse it without a jump.
  await begin({x:6,y:260});await move(210,0);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(40);
  const before=(await geometry())[0].left;assert(before>0&&before<390);
  await begin({x:6,y:260});const held=(await geometry())[0].left;assert(held>=before&&held<390);
  await p.waitForTimeout(180);assert(Math.abs((await geometry())[0].left-held)<1);
  await move(-Math.min(held,120),0);assert((await geometry())[0].left<held);await end(true);assert.equal(await selected(),'exercises');
  // Alternating deliberate taps during settling remain continuous and the last request wins.
  await p.locator('.bottom-nav [data-tab=history]').click();await p.waitForTimeout(35);
  await p.locator('.bottom-nav [data-tab=groups]').click();await p.waitForTimeout(35);
  await p.locator('.bottom-nav [data-tab=start]').click();await p.waitForTimeout(900);assert.equal(await selected(),'start');assert.equal(await p.locator('.tab-pager').count(),0);
  // Saving guards still own navigation; refusal or failure returns to the source.
  await p.evaluate(()=>{window.originalBeforeLeave=WorkoutPlanningUI.beforeLeave;WorkoutPlanningUI.beforeLeave=async()=>false;});
  await begin({x:384,y:260});await move(-210,0);await end();assert.equal(await selected(),'start');assert.equal(await p.locator('.tab-pager').count(),0);
  await p.evaluate(()=>WorkoutPlanningUI.beforeLeave=async()=>{throw Error('Simulated save failure');});
  await begin({x:384,y:260});await move(-210,0);await end();assert.equal(await selected(),'start');assert.equal(await p.locator('.tab-pager').count(),0);
  await p.evaluate(()=>WorkoutPlanningUI.beforeLeave=originalBeforeLeave);
  // Gutters at list boundaries suppress native history too; central scrolling stays native.
  await choose('history');await begin({x:6,y:260});assert.equal(await p.evaluate(()=>edgeDefaults.at(-1)),true);await move(180,0);await end();assert.equal(await selected(),'history');
  await begin({x:195,y:260});assert.equal(await p.evaluate(()=>edgeDefaults.at(-1)),false);await move(0,-180);await end();assert(await p.evaluate(()=>scrollY)>0);
  // Centre/card/button starts retain taps, native scroll, and both directions.
  await choose('exercises');await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(100);
  await begin({x:195,y:280});assert.equal(await p.evaluate(()=>edgeDefaults.at(-1)),false);
  await move(120,0);assert(Math.abs((await geometry())[0].left-120)<1);
  await move(-120,0);assert(Math.abs((await geometry())[0].left+120)<1,'crossing origin reveals other neighbour');await end(true);
  assert.equal(await selected(),'exercises');
  const settings=p.locator('.page-top [data-action=settings]');
  await begin(await point(settings));await move(-140,0);assert.equal((await geometry()).length,2);await end(true);
  assert.equal(await p.locator('#modal-root .sheet').count(),0,'dragging a button must not click it');
  await settings.tap();await p.getByRole('dialog',{name:'Settings',exact:true}).waitFor();
  await begin({x:195,y:400});await move(-100,0);assert.equal((await geometry()).length,0,'sheets own input');await end();
  await p.getByRole('button',{name:'Close Settings sheet',exact:true}).tap();await p.waitForSelector('#modal-root .sheet',{state:'detached'});
  await p.evaluate(()=>{window.flickTrace=[];for(const type of ['touchstart','touchmove','touchend'])document.addEventListener(type,e=>flickTrace.push({type,time:performance.now(),x:e.touches[0]?.clientX,progress:WorkoutMotion.tabState()?.progress}),{capture:true});window.qaEndTab=WorkoutMotion.endTab;window.WorkoutMotion={...WorkoutMotion,endTab:(...args)=>{flickTrace.push({end:args,time:performance.now()});return qaEndTab(...args);}};});
  // A brief middle flick advances, a paused short drag returns, and release curves
  // retain measured velocity rather than starting a fixed ease-out from rest.
  await choose('exercises');await begin({x:195,y:280});await move(20,0);for(const x of [240,275,300])await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:280}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.waitForTimeout(450);fs.writeFileSync(out+'/flick-trace.json',JSON.stringify(await p.evaluate(()=>flickTrace),null,2));assert.equal(await selected(),'start','short quick flick');
  await choose('exercises');await begin({x:195,y:280});await move(65,0);await p.waitForTimeout(160);await end();assert.equal(await selected(),'exercises','held short drag');
  await begin({x:195,y:280});await move(90,0);await move(145,0);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const spring=await p.evaluate(()=>{const a=document.querySelector('.tab-pager-rail')?.getAnimations()[0];return a?{duration:a.effect.getTiming().duration,easing:a.effect.getTiming().easing,frames:a.effect.getKeyframes().map(f=>({x:new DOMMatrix(f.transform).m41,offset:f.offset}))}:null;});
  assert(spring&&spring.frames.length>10&&spring.easing==='linear');
  for(let i=1;i<spring.frames.length;i++)assert(spring.frames[i].x>=spring.frames[i-1].x-.1,'no overshoot or backwards restart');
  assert(spring.frames[1].x>spring.frames[0].x,'momentum continues immediately');
  fs.writeFileSync(out+'/release-spring.json',JSON.stringify(spring,null,2));await p.waitForTimeout(450);
  // Nested gesture controls retain ownership even at either end of their range.
  await choose('exercises');
  await p.evaluate(()=>{window.qaControls=document.createElement('div');qaControls.style='position:fixed;left:80px;top:300px;width:230px;z-index:10';qaControls.innerHTML='<input aria-label="Swipe test slider" type="range" style="width:230px" value="50"><div id="qa-horizontal" style="overflow-x:auto;width:230px;height:70px"><div style="width:900px;height:65px">Horizontal content</div></div><div data-page-swipe="ignore" id="qa-owned" style="height:70px">Owned gesture</div><canvas width="230" height="70"></canvas>';document.querySelector('#app>.screen').append(qaControls);});
  const slider=p.getByRole('slider',{name:'Swipe test slider'}),oldValue=await slider.inputValue();await drag(slider,65,0);assert.notEqual(await slider.inputValue(),oldValue);assert.equal((await geometry()).length,0);
  await drag(p.locator('#qa-horizontal'),-85,0);assert(await p.locator('#qa-horizontal').evaluate(n=>n.scrollLeft)>0);assert.equal((await geometry()).length,0);
  for(const loc of [p.locator('#qa-owned'),p.locator('canvas')]){await drag(loc,80,0);assert.equal((await geometry()).length,0);}
  await p.evaluate(()=>qaControls.remove());assert.equal(await selected(),'exercises');
  // Pinch/cancellation abandons paging without activating the starting control.
  await begin({x:195,y:280});await move(90,0);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...last,id:0},{x:310,y:420,id:1}]});await end(true);assert.equal(await selected(),'exercises');
  await choose('exercises');await begin(await point(p.locator('.bottom-nav [data-tab=exercises]')));await move(100,0);assert.equal((await geometry()).length,2,'bottom bar permits deliberate swipes');await end(true);assert.equal(await selected(),'exercises');
  // Bounds are resisted, and screen resize never leaves a detached page behind.
  await choose('history');await begin({x:195,y:280});await move(160,0);const edgePull=(await geometry())[0].left;assert(edgePull>0&&edgePull<60);await end();assert.equal(await selected(),'history');
  await choose('exercises');await begin({x:195,y:280});await move(100,0);await p.setViewportSize({width:430,height:900});await end(true);assert.equal((await geometry()).length,0);await p.setViewportSize({width:390,height:844});
  // Leaving a page disposes its viewer resources; cancelling retains the canvas.
  await choose('start');await p.evaluate(()=>{window.qaViewer=document.createElement('div');qaViewer.className='dashboard-anatomy-root';qaViewer.append(document.createElement('canvas'));document.querySelector('#app>.screen').append(qaViewer);window.viewerClosed=false;window.originalViewerClose=WorkoutAnatomy.close;WorkoutAnatomy.close=node=>{if(node===qaViewer)viewerClosed=true;return originalViewerClose(node);};});
  await begin({x:384,y:260});await move(-180,0);await end(true);assert(await p.evaluate(()=>qaViewer.isConnected&&!viewerClosed));
  await choose('exercises');assert(await p.evaluate(()=>!qaViewer.isConnected&&viewerClosed));await p.evaluate(()=>WorkoutAnatomy.close=originalViewerClose);
  // Reduced motion retains direct dragging but removes the released/tapped animation.
  await p.emulateMedia({reducedMotion:'reduce'});await choose('start');await begin({x:6,y:260});await move(195,0);assert.equal((await geometry())[0].left,195);await end();assert.equal(await selected(),'history');
  await p.emulateMedia({reducedMotion:'no-preference'});await p.locator('.bottom-nav [data-tab=exercises]').click();await p.waitForTimeout(35);await p.emulateMedia({reducedMotion:'reduce'});await p.waitForTimeout(100);assert.equal(await p.locator('.tab-pager').count(),0);assert.equal(await selected(),'exercises');
  assert.equal(documentLoads,0);assert.equal(p.url(),initialURL);assert.equal(await p.locator('#app-update').isVisible(),false);
  assert.deepEqual(await p.evaluate(()=>structuredClone(WorkoutStore.getState().sessions)),records);assert.deepEqual(errors,[]);
  const result={passed:true,documentLoads,pageErrors:errors,checks:'full-screen/card/button/header/bottom-bar starts, tap preservation, nested slider/scroller/model/explicit ownership, sparse-event velocity, short flick and paused drag, spring frames, pinch cancellation, resisted boundaries, resize, two-page geometry, one-to-one movement, hold/reverse, exact scroll and DOM restoration, sticky header, stationary retained nav, sync during drag, settling interruption, latest rapid tap, touchstart ownership, boundaries, native central scroll, reduced motion, unchanged records'};
  fs.writeFileSync(out+'/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{server.kill();if(browser)await Promise.race([browser.close(),new Promise(r=>setTimeout(r,5000))]);fs.rmSync(dir,{recursive:true,force:true});}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
