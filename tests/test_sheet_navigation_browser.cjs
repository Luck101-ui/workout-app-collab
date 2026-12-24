/* Header and edge gestures: disposable records, real browser touch input. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.WORKOUT_SHEET_NAV_EVIDENCE||'../evidence/sheet-navigation';fs.mkdirSync(out,{recursive:true});
 const dir=fs.mkdtempSync('/tmp/sheet-nav-qa-'),port=process.env.QA_PORT||'18904',base='http://127.0.0.1:'+port;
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
  async function end(cancel=false){await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});await p.waitForTimeout(350);}
  async function point(loc,rx=.5,ry=.5){await loc.evaluate(e=>Promise.allSettled((e.closest('.sheet,.planner-modal')?.getAnimations()||[]).map(a=>a.finished)));const b=await loc.boundingBox();assert(b);return{x:b.x+b.width*rx,y:b.y+b.height*ry};}
  async function drag(loc,dx,dy,options={}){await begin(await point(loc,options.rx??.5,options.ry??.5));for(let i=1;i<=6;i++)await move(dx*i/6,dy*i/6);await end(options.cancel);}
  async function action(action,id,plan=false){await p.evaluate(({action,id,plan})=>{const b=document.createElement('button');b.dataset[plan?'planAction':'action']=action;if(id)b.dataset.id=id;document.body.append(b);b.click();b.remove();},{action,id,plan});}
  const sheet=()=>p.locator('#modal-root .sheet'),title=()=>sheet().locator('.sheet-header h2'),selected=()=>p.locator('.bottom-nav [aria-current=page]').getAttribute('data-tab');
  async function choose(tab){await p.locator(`.bottom-nav [data-tab=${tab}]`).click();await p.waitForFunction(tab=>document.querySelector('.bottom-nav [aria-current=page]')?.dataset.tab===tab,tab);await p.waitForTimeout(250);}
  async function openHistory(){await action('open-session','sheet-history-0');await sheet().waitFor();await sheet().evaluate(e=>Promise.allSettled(e.getAnimations().map(a=>a.finished)));}
  await choose('history');
  // Sample the real opening animation at its start, midpoint and settled endpoint.
  const entrances=[];
  for(const config of [{width:390,scheme:'dark',textSize:100},{width:320,scheme:'light',textSize:120},{width:960,scheme:'dark',textSize:100}]){
   await p.setViewportSize({width:config.width,height:844});await p.evaluate(config=>WorkoutAppearance.apply({...WorkoutPreferences.get(),...config}),config);
   for(const spec of [{action:'open-session',id:'sheet-history-0'},{action:'training-views'},{action:'choose-muscles',plan:true},{action:'new',weekly:true}]){
    const sample=await p.evaluate(async spec=>{
     const b=document.createElement('button');b.dataset[spec.weekly?'weeklyAction':spec.plan?'planAction':'action']=spec.action;if(spec.id)b.dataset.id=spec.id;document.body.append(b);b.click();b.remove();
     const selector=spec.plan||spec.weekly?'#planner-modal-root .planner-modal':'#modal-root .sheet';for(let i=0;i<30&&!document.querySelector(selector);i++)await Promise.resolve();const node=document.querySelector(selector),a=node?.getAnimations()[0];if(!a)throw Error('Missing sheet entrance: '+spec.action);
     a.pause();a.currentTime=0;const start=node.getBoundingClientRect().top;a.currentTime=150;const middle=node.getBoundingClientRect().top;a.currentTime=a.effect.getTiming().duration;const end=node.getBoundingClientRect().top;window.qaEntrance={node,a};
     return{start,middle,end,height:innerHeight,opacity:getComputedStyle(node).opacity};
    },spec);
    assert(sample.start>=sample.height-1,JSON.stringify({spec,...sample}));assert(sample.middle>sample.end+2&&sample.middle<sample.start-2);assert.equal(sample.opacity,'1');
    if(config.width===390&&spec.action==='open-session'){await p.evaluate(()=>qaEntrance.a.currentTime=90);await p.screenshot({path:out+'/history-sheet-entering.png'});}
    await p.evaluate(()=>qaEntrance.a.finish());await p.waitForTimeout(20);const locator=p.locator(spec.plan||spec.weekly?'#planner-modal-root .planner-modal':'#modal-root .sheet');await locator.locator('.sheet-grabber').click();await locator.waitFor({state:'detached'});assert.equal(await locator.count(),0);
    entrances.push({config,spec,...sample});
   }
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'dark',textSize:100}));await openHistory();
  // Full title area follows the finger, reverses, rebounds and dismisses.
  const original=await sheet().boundingBox();await begin(await point(title()));await move(0,55);
  assert(Math.abs((await sheet().boundingBox()).y-original.y-55)<2);await move(0,20);await end();assert(await sheet().isVisible());assert(Math.abs((await sheet().boundingBox()).y-original.y)<2);
  await drag(title(),0,150,{cancel:true});assert(await sheet().isVisible());
  // A header button never starts a drag; a deliberate click retains its action.
  const more=sheet().locator('[data-action=history-options]');await drag(more,0,100);assert(await p.locator('.history-summary-sheet').isVisible());assert.equal(await sheet().evaluate(e=>e.style.transform),'');
  await more.click();await p.waitForTimeout(300);await drag(title(),0,150);assert(await p.locator('.history-summary-sheet').isVisible());
  // Padding along the full width of the top bar is also a drag target.
  await drag(sheet().locator('[data-sheet-drag-region]'),0,150,{rx:.01,ry:.96});assert.equal(await sheet().count(),0);
  await openHistory();await sheet().locator('[data-action=close-modal]').last().click();await sheet().waitFor({state:'detached'});assert.equal(await sheet().count(),0);
  // Every sampled main sheet uses one full header region and preserves content scrolling.
  for(const [name,id] of [['open-session','sheet-history-0'],['training-views'],['exercises-views']]){
   await action(name,id);await sheet().waitFor();await p.waitForTimeout(330);
   assert.equal(await sheet().locator('[data-sheet-drag-region] .sheet-grabber').count(),1,name);
   await drag(title(),0,150);assert.equal(await sheet().count(),0,name);
  }
  await openHistory();const content=sheet().locator('.sheet-content');await drag(content,0,-180);assert(await content.evaluate(e=>e.scrollTop)>0);assert(await sheet().isVisible());await drag(title(),0,150);assert.equal(await sheet().count(),0,'Header dismissal after content scrolling');
  // Planner/weekly sheets previously had a decorative, nonfunctional handle.
  await choose('start');await action('choose-muscles',null,true);const planner=p.locator('#planner-modal-root .planner-modal');await planner.waitFor();await p.waitForTimeout(330);
  assert.equal(await planner.locator('[data-sheet-drag-region] .sheet-grabber').count(),1);
  await drag(planner.locator('.pl-modal-heading h2'),0,25);assert(await planner.isVisible());
  await drag(planner.locator('.pl-modal-heading h2'),0,150);assert.equal(await planner.count(),0);
  await action('choose-muscles',null,true);await p.waitForTimeout(330);await planner.locator('.sheet-grabber').focus();await p.keyboard.press('Enter');await planner.waitFor({state:'detached'});assert.equal(await planner.count(),0);
  await p.evaluate(()=>{const b=document.createElement('button');b.dataset.weeklyAction='new';document.body.append(b);b.click();b.remove();});await planner.waitFor();await p.waitForTimeout(330);
  await planner.locator('[name=name]').fill('Unsaved gesture test');await drag(planner.locator('.pl-modal-heading h2'),0,150);assert.equal(await planner.count(),0);
  // Responsive header bounds, both schemes and enlarged type; geometry survives dismissal.
  for(const scheme of ['light','dark'])for(const width of [320,390,430]){
   await p.setViewportSize({width,height:844});await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120}),scheme);await openHistory();
   const bounds=await sheet().evaluate(e=>{const s=e.getBoundingClientRect(),r=e.querySelector('[data-sheet-drag-region]').getBoundingClientRect(),h=e.querySelector('.sheet-header').getBoundingClientRect();return{left:r.left-s.left,right:s.right-r.right,top:r.top-s.top,bottom:r.bottom-h.bottom,overflow:document.documentElement.scrollWidth>innerWidth};});
   assert(bounds.left<=1&&bounds.right<=1&&bounds.top<=1&&bounds.bottom>=-1&&!bounds.overflow,JSON.stringify(bounds));
   await p.screenshot({path:out+`/sheet-${scheme}-${width}.png`});await drag(title(),0,150);assert.equal(await sheet().count(),0);
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'dark',textSize:100}));
  // Taps commit directly. Check directional travel on the interactive swipe rail below.
  await choose('history');await p.evaluate(()=>{window.motionSamples=[];const original=Element.prototype.animate;Element.prototype.animate=function(frames,options){if(this.matches('.tab-pager-rail'))window.motionSamples.push({frames,options});return original.call(this,frames,options);};});
  const navBefore=await p.locator('.bottom-nav').boundingBox();await choose('exercises');const forward=await p.evaluate(()=>motionSamples.splice(0));
  assert.deepEqual(forward,[]);assert.deepEqual(await p.locator('.bottom-nav').boundingBox(),navBefore);
  await choose('history');assert.deepEqual(await p.evaluate(()=>motionSamples.splice(0)),[]);
  async function edge(side){return p.evaluate(side=>{const x=side==='left'?6:innerWidth-6;for(let y=190;y<650;y+=10){const e=document.elementFromPoint(x,y);if(e?.closest('[data-tab-swipe]')&&!e.closest('button,a,input,textarea,select,summary,[role=button],canvas'))return{x,y};}throw Error('No edge point');},side);}
  // One adjacent tab per complete edge swipe, with live feedback and no bottom-bar movement.
  await begin(await edge('right'));await move(-45,0);assert.equal(await selected(),'history');assert(await p.locator('.tab-pager-rail').evaluate(e=>new DOMMatrix(getComputedStyle(e).transform).m41)<0);assert.deepEqual(await p.locator('.bottom-nav').boundingBox(),navBefore);await move(-225,0);await end();assert.equal(await selected(),'start');
  const slides=await p.evaluate(()=>motionSamples.splice(0));
  assert(slides.some(x=>x.frames.at(-1).transform==='translate3d(-390px,0,0)'));
  assert(!slides.some(x=>x.frames.some(f=>/translateY/.test(f.transform||''))));
  await begin(await edge('right'));await move(-130,0);await end();assert.equal(await selected(),'exercises');
  await begin(await edge('left'));await move(225,0);await end();assert.equal(await selected(),'start');
  assert((await p.evaluate(()=>motionSamples.splice(0))).some(x=>x.frames.at(-1).transform==='translate3d(390px,0,0)'));
  await begin(await edge('left'));await move(40,0);await end();assert.equal(await selected(),'start');
  await begin(await edge('left'));await move(130,0);await move(15,0);await end();assert.equal(await selected(),'start');
  await begin(await edge('left'));await move(130,0);await end(true);assert.equal(await selected(),'start');
  await begin(await edge('left'));await move(40,90);await end();assert.equal(await selected(),'start');
  // A native field owns horizontal gestures. A fixed empty-page coordinate can
  // legitimately page between tabs; do not depend on incidental dashboard layout.
  await p.evaluate(()=>{const input=document.createElement('input');input.id='qa-native-field';input.setAttribute('aria-label','Gesture test field');Object.assign(input.style,{position:'fixed',left:'160px',top:'240px',width:'80px',height:'44px',zIndex:'30'});document.querySelector('#app .screen').append(input);});
  await begin(await point(p.locator('#qa-native-field')));await move(-130,0);await end();assert.equal(await selected(),'start');await p.locator('#qa-native-field').evaluate(e=>e.remove());
  await choose('history');await begin(await edge('left'));await move(130,0);await end();assert.equal(await selected(),'history');
  // Vertical edge dragging keeps scrolling; overlays cannot change tabs.
  await begin(await edge('right'));await move(0,-150);await end();assert.equal(await selected(),'history');assert(await p.evaluate(()=>scrollY)>0);
  await openHistory();await begin({x:384,y:300});await move(-130,0);await end();assert.equal(await selected(),'history');await drag(title(),0,150);
  // Rapid alternating requests settle on the final requested tab and leave no transforms.
  await p.evaluate(()=>{document.querySelector('[data-tab=exercises]').click();document.querySelector('[data-tab=start]').click();document.querySelector('[data-tab=history]').click();});await p.waitForTimeout(400);assert.equal(await selected(),'history');assert.equal(await p.locator('[data-tab-swipe]').evaluate(e=>getComputedStyle(e).transform),'none');
  // Opening a sheet before a pending tab tap paints cancels stale navigation.
  await p.evaluate(()=>{document.querySelector('.bottom-nav [data-tab=exercises]').click();document.querySelector('[data-action=open-session][data-id="sheet-history-0"]').click();});await sheet().waitFor();await p.waitForTimeout(300);assert.equal(await selected(),'history');await p.screenshot({path:out+'/interrupt-sheet-before.png'});await drag(title(),0,150);await p.screenshot({path:out+'/interrupt-sheet-after.png'});assert.equal(await sheet().count(),0);
  // Interrupted pointer sequences clean up; another swipe still works afterward.
  await choose('start');await begin(await edge('left'));await move(60,0);await p.setViewportSize({width:430,height:844});await end();assert.equal(await selected(),'start');assert.equal(await p.locator('[data-tab-swipe]').evaluate(e=>e.style.transform),'');await p.setViewportSize({width:390,height:844});
  await begin(await edge('left'));await move(60,0);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:0,...last},{id:1,x:last.x+30,y:last.y+30}]});await end();assert.equal(await selected(),'start');
  // Non-tab subpages can still leave using the bottom bar.
  await action('profile-open');await p.locator('.profile-back-row').waitFor();await choose('history');assert.equal(await selected(),'history');
  // A native horizontal scroller remains usable away from the navigation edges.
  await p.evaluate(()=>{const strip=document.createElement('div');strip.id='qa-horizontal';strip.style.cssText='position:fixed;top:250px;left:40px;width:300px;height:80px;overflow:auto;z-index:20';strip.innerHTML='<div style="width:900px;height:80px;background:linear-gradient(90deg,#369,#963)"></div>';document.querySelector('[data-tab-swipe]').append(strip);});
  await begin({x:260,y:290});await move(-60,0);await move(-130,0);await end();assert(await p.locator('#qa-horizontal').evaluate(e=>e.scrollLeft)>0);assert.equal(await selected(),'history');await p.locator('#qa-horizontal').evaluate(e=>e.remove());
  // Custom order is authoritative and Reduce Motion skips automatic animation.
  await p.evaluate(()=>{const prefs=WorkoutPreferences.get();prefs.bottomTabOrder=['exercises','start','history','groups'];localStorage.setItem('workout.settings',JSON.stringify(prefs));});await choose('start');await begin(await edge('right'));await move(-130,0);await end();assert.equal(await selected(),'history');
  await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>{WorkoutMotion.configure('system');motionSamples.length=0;});await choose('exercises');assert.equal((await p.evaluate(()=>motionSamples)).length,0);
  await openHistory();assert.equal(await sheet().evaluate(e=>e.getAnimations().length),0);await drag(title(),0,150);
  // Existing service worker keeps the gestures usable offline without modifying records.
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await c.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await choose('history');await openHistory();await drag(title(),0,150);assert.equal(await sheet().count(),0);
  assert.deepEqual(await p.evaluate(()=>structuredClone(WorkoutStore.getState().sessions)),records);assert.deepEqual(errors,[]);
  const result={passed:true,entrances,layouts:6,checks:'full title/padding drag, reversal/cancel, excluded buttons, nested return, content scroll, main and planner handles, keyboard, direct taps, directional edge swipes, bounds, custom order, rapid requests, reduced motion, offline and unchanged records',pageErrors:errors};fs.writeFileSync(out+'/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{server.kill();if(browser)await Promise.race([browser.close(),new Promise(r=>setTimeout(r,5000))]);fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
