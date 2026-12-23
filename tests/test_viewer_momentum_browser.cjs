const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/viewer-momentum-'),out=process.env.QA_OUT||'/tmp/viewer-momentum-evidence';fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18905','--db',dir+'/qa.db']);let browser,p;
 try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)))});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'no-preference'});p=await context.newPage();const errors=[],writes=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(30000);
 await p.addInitScript(()=>localStorage.getItem('workout.settings')||localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',anatomy:true,anatomyBackgroundLoad:false,anatomyAutoReveal:false,theme:'graphite',scheme:'dark',dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout','muscle-recent-work','muscle-visualiser']}})));
 await p.addInitScript(()=>{window.momentumTrace=[];for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','scroll'])window.addEventListener(type,e=>{momentumTrace.push({type,t:e.timeStamp,now:performance.now(),target:e.target.tagName,state:document.querySelector('.dashboard-anatomy-root')?.dataset.rotationMomentum});if(momentumTrace.length>20)momentumTrace.shift();},true);});
 await p.goto('http://127.0.0.1:18905');const ready=async()=>{await p.waitForFunction(()=>document.querySelectorAll('.dashboard-anatomy-root[data-state=ready]').length===2);await p.locator('#app-launch').waitFor({state:'hidden'});};await ready();await p.waitForFunction(()=>navigator.serviceWorker.controller&&!WorkoutStore.getState().syncing);
 const records=()=>p.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().exercises,WorkoutStore.getState().templates])),before=await records();p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method())});
 let root=p.locator('.dashboard-anatomy-root').first();const cdp=await context.newCDPSession(p),touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id,radiusX:4,radiusY:4}))});
 const frame=()=>p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
 const pose=async()=>{await frame();return root.evaluate(e=>({position:e.dataset.cameraPosition.split(',').map(Number),target:e.dataset.cameraTarget.split(',').map(Number),center:e.dataset.modelCenter.split(',').map(Number)}))};
 const diff=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),radius=s=>diff(s.position,s.target),stable=async(message)=>{const a=await pose();await p.waitForTimeout(250);assert(diff((await pose()).position,a.position)<1e-5,message);};
 const center=async()=>{await root.locator('.anatomy-stage').evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await p.waitForTimeout(180);await frame();return root.locator('canvas').boundingBox()};
 let point;
 const drag=async(dx=65,dy=0)=>{const b=await center(),x=b.x+b.width*.35,y=b.y+b.height*.58;await touch('touchStart',[[x,y]]);for(let i=1;i<=5;i++){point=[x+dx*i/5,y+dy*i/5];await touch('touchMove',[point]);if(i<5)await p.waitForTimeout(12);}};
 const release=()=>touch('touchEnd',[]),cancel=()=>touch('touchCancel',[]);
 // Holding the render never runs the momentum animation, even after a fast move.
 await drag();assert.notEqual(await root.getAttribute('data-rotation-momentum'),'coasting');await stable('no drift while finger is held');await release();await stable('a stationary hold does not fling');
 // Release-only coast follows the direction, slows down and preserves yaw height/radius.
 await drag();await release();assert.equal(await root.getAttribute('data-rotation-momentum'),'coasting');const a=await pose();await p.waitForTimeout(100);const b=await pose();await p.waitForTimeout(100);const c=await pose();assert(diff(a.position,b.position)>.05,'released flick continues');assert(diff(b.position,c.position)<diff(a.position,b.position),'coast slows');assert(Math.abs(c.position[1]-a.position[1])<1e-5);assert(Math.abs(radius(c)-radius(a))<1e-5);assert(diff(c.target,a.target)<1e-5);
 const yaw=s=>Math.atan2(s.position[0]-s.center[0],s.position[2]-s.center[2]),angle=(x,y)=>Math.atan2(Math.sin(x-y),Math.cos(x-y));assert(angle(yaw(b),yaw(a))<0,'rightward flick keeps its direction');
 await p.waitForFunction(()=>document.querySelector('.dashboard-anatomy-root').dataset.rotationMomentum==='idle');await stable('coast comes to rest');
 // A new touch catches the model immediately and does not inherit its old speed.
 await drag();await release();const box=await root.locator('canvas').boundingBox();await touch('touchStart',[[box.x+box.width*.1,box.y+box.height*.5]]);assert.equal(await root.getAttribute('data-rotation-momentum'),'idle');await stable('fresh touch catches ongoing coast');await cancel();
 await drag(-65);await release();assert.equal(await root.getAttribute('data-rotation-momentum'),'coasting');await root.getByRole('button',{name:'Reset',exact:true}).click();await stable('Reset cancels coast');
 await drag();await cancel();await stable('pointer cancellation never flings');
 await drag();await touch('touchStart',[point,[5,point[1]]]);await release();await stable('additional finger cancels fling');
 // Gentle movement must stop on release, including after an earlier fast move.
 const gentle=async(brake=false,steps=10)=>{const box=await center(),x=box.x+box.width*.3,y=box.y+box.height*.58;await touch('touchStart',[[x,y]]);let offset=0;if(brake){offset=55;await touch('touchMove',[[x+offset,y]]);}for(let i=0;i<steps;i++){await p.waitForTimeout(60);offset+=2;await touch('touchMove',[[x+offset,y]]);}await release();assert.equal(await root.getAttribute('data-rotation-momentum'),'idle');await stable('gentle terminal movement stops immediately');};
 await gentle();await gentle(true);await gentle(false,6);
 // Observe every rendered frame through more than a full lap in BOTH directions.
 // A deliberately timed single movement spans > PI without an unrealistically
 // instantaneous automated flick. Accumulating frames avoids mistaking wrapping
 // back to the front for an incomplete or reversed rotation.
 const laps=[];
 for(const direction of [-1,1]){
  await root.getByRole('button',{name:'Reset',exact:true}).click();const box=await center(),x=box.x+box.width*(direction>0?.15:.8),y=box.y+box.height*.58;
  await touch('touchStart',[[x,y]]);await p.waitForTimeout(120);await touch('touchMove',[[x+direction*box.width*.6,y]]);await release();assert.equal(await root.getAttribute('data-rotation-momentum'),'coasting');
  const trace=await root.evaluate(el=>new Promise(resolve=>{const points=[],start=performance.now();function sample(t){const p=el.dataset.cameraPosition.split(',').map(Number),c=el.dataset.modelCenter.split(',').map(Number);points.push({t,yaw:Math.atan2(p[0]-c[0],p[2]-c[2])});if(el.dataset.rotationMomentum==='idle'||t-start>5000)resolve(points);else requestAnimationFrame(sample);}requestAnimationFrame(sample);}));
  let total=0;for(let i=1;i<trace.length;i++){const delta=angle(trace[i].yaw,trace[i-1].yaw);assert(-direction*delta>=-1e-6,'each visible frame continues in the flick direction');total+=delta;}
  assert(Math.abs(total)>Math.PI*2,'fast coast completes a full lap');assert.equal(await root.getAttribute('data-rotation-momentum'),'idle');laps.push({direction,radians:total,frames:trace.length,durationMs:trace.at(-1).t-trace[0].t});
 }
 await root.getByRole('button',{name:'Reset',exact:true}).click();
 // Page scrolling cancels pending motion and remains available while Interactive is Off.
 const scrolled=await center(),scroll=await p.evaluate(()=>scrollY);await touch('touchStart',[[scrolled.x+scrolled.width*.5,scrolled.y+scrolled.height*.6]]);for(let i=1;i<=5;i++){await touch('touchMove',[[scrolled.x+scrolled.width*.5,scrolled.y+scrolled.height*.6-i*18]]);await p.waitForTimeout(15);}await release();await stable('vertical scrolling does not spin');assert((await p.evaluate(()=>scrollY))>scroll+20);
 // Off-mode pinching catches a coast and cannot resume it when either finger lifts.
 await center();await drag();await release();assert.equal(await root.getAttribute('data-rotation-momentum'),'coasting');const offBox=await center(),offX=offBox.x+offBox.width*.5,offY=offBox.y+offBox.height*.6;
 await touch('touchStart',[[offX-20,offY],[offX+20,offY]]);const beforePinch=await pose();await touch('touchMove',[[offX-40,offY],[offX+40,offY]]);await release();await stable('Off pinch catches momentum and ends without fling');const afterPinch=await pose();assert(radius(afterPinch)<radius(beforePinch)*.8);assert(diff(afterPinch.target,beforePinch.target)<1e-5);
 await root.getByRole('button',{name:'Reset',exact:true}).click();
 // Two-finger zoom/pan has no release momentum; one-finger free orbit does.
 await center();await root.getByRole('button',{name:'Interactive model',exact:true}).click();await drag(50,-30);await release();assert.equal(await root.getAttribute('data-rotation-momentum'),'coasting');const free=await pose();await p.waitForTimeout(150);const freeAfter=await pose();assert(diff(free.position,freeAfter.position)>.03);assert(Math.abs(radius(freeAfter)-radius(free))<1e-5);assert(diff(freeAfter.target,free.target)<1e-5);
 const pinch=await center(),px=pinch.x+pinch.width*.5,py=pinch.y+pinch.height*.6;await touch('touchStart',[[px-20,py],[px+20,py]]);await touch('touchMove',[[px-40,py],[px+40,py]]);await release();await stable('pinch zoom ends exactly on release');
 // Reduced motion retains exact direct dragging and skips the extra coast.
 await p.emulateMedia({reducedMotion:'reduce'});await drag();await release();await stable('reduced motion has no coast');await p.emulateMedia({reducedMotion:'no-preference'});
 // The dedicated viewer shares this behavior; leaving disposes a running animation.
 const view=async name=>{await p.locator('[data-training-trigger][tabindex="0"]').click();await p.locator(`[data-action=training-view][data-view=${name}]`).click()};
 await view('anatomy');root=p.locator('#anatomy-workspace-root');await root.and(p.locator('[data-state=ready]')).waitFor();await drag(55,-20);await release();assert.equal(await root.getAttribute('data-rotation-momentum'),'coasting');await p.evaluate(()=>window.oldViewer=document.querySelector('#anatomy-workspace-root'));await view('dashboard');await ready();assert.equal(await p.evaluate(()=>oldViewer.dataset.rotationMomentum),'idle');root=p.locator('.dashboard-anatomy-root').first();
 await context.setOffline(true);await p.reload();await ready();await drag();await release();assert.equal(await root.getAttribute('data-rotation-momentum'),'coasting');await root.getByRole('button',{name:'Reset',exact:true}).click();await stable('offline reset');
 await root.locator('.anatomy-stage').screenshot({path:path.join(out,'viewer.png')});assert.equal(await records(),before);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({passed:true,laps,checks:['direct tracking/held stability','gentle terminal cutoff and braking','full laps in both directions with frame-by-frame continuity','release-only deceleration','height/radius/target preservation','same-direction fling','fresh-touch catch','hold-to-stop','reset/cancel/multitouch/scroll','free orbit/pinch distinction','reduced motion','full viewer/disposal','offline','unchanged records and no API writes']},null,2));console.log('PASS viewer release momentum, direct touch/hold, deceleration, catch/reset/cancel, scroll/pinch, reduced motion, full viewer/disposal and offline; no record writes or page errors.');
 }catch(e){if(p)console.log(await p.evaluate(()=>({trace:window.momentumTrace,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,flag:document.documentElement.dataset.reducedMotion})).catch(()=>({})));if(p)await p.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});throw e;}finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
