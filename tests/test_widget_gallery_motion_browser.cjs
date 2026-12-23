/* Fixed gallery geometry and settled paging with disposable records. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn,execFileSync}=require('node:child_process');
const pw=require('playwright');
(async()=>{
 const engine=process.env.QA_ENGINE||'chromium',baseline=process.env.QA_BASELINE==='1',dir=fs.mkdtempSync('/tmp/stable-gallery-'),out=process.env.QA_OUT||dir,port=engine==='webkit'?18862:18861;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port',String(port),'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(`http://127.0.0.1:${port}/api/health`)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true}:{headless:true,...(process.env.QA_WEBKIT_PATH?{executablePath:process.env.QA_WEBKIT_PATH}:{})});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'no-preference'});p=await c.newPage();p.setDefaultTimeout(12000);const errors=[],writes=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  if(baseline)for(const file of ['dashboard-browser.js','library-browser.css'])await p.route('**/releases/*/'+file,r=>r.fulfill({contentType:file.endsWith('.js')?'application/javascript':'text/css',body:execFileSync('git',['show','HEAD:static/'+file],{cwd:require('node:path').resolve(__dirname,'..')})}));
  await p.addInitScript(()=>localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreAnalytics:true,templates:true,anatomy:false,anatomyBackgroundLoad:false,theme:'default',scheme:'dark',motion:'full',dashboard:{version:1,modules:['start-workout'],starterPresetsVersion:1,focusPresetsVersion:1}})));
  await p.goto(`http://127.0.0.1:${port}`);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById('app-launch'));
  await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();
  const track=()=>p.locator('[data-widget-gallery-track]'),back=()=>p.locator('[data-widget-library-back]').click();
  const settle=async id=>{await p.waitForFunction(id=>{const t=document.querySelector('[data-widget-gallery-track]'),s=t.querySelector(`[data-gallery-widget="${id}"]`);return s.getAttribute('aria-hidden')==='false'&&Math.abs(s.getBoundingClientRect().left-t.getBoundingClientRect().left)<1;},id);};
  const geometry=()=>track().evaluate(t=>{const frame=t.getBoundingClientRect(),footer=document.querySelector('#modal-root .sheet-footer').getBoundingClientRect();return {height:frame.height,top:frame.top,footer:footer.top,rows:[...t.children].map(s=>{const title=s.querySelector('h3').getBoundingClientRect(),desc=s.querySelector('.widget-gallery-caption p').getBoundingClientRect(),space=s.querySelector('.widget-gallery-preview-space').getBoundingClientRect(),card=s.querySelector('.widget-preview-stage').getBoundingClientRect();return {title:title.top,description:desc.top,spaceTop:space.top,spaceHeight:space.height,center:(card.top+card.bottom)/2};})};});
  const fixed=async()=>{const g=await geometry();for(const r of g.rows)for(const k of ['title','description','spaceTop','spaceHeight','center'])assert(Math.abs(r[k]-g.rows[0][k])<1,'shared '+k+' '+JSON.stringify(g));return g;};
  const startCapture=()=>track().evaluate(t=>{window.qaCapture={rows:[],mutations:0,done:false};const q=qaCapture;q.observer=new MutationObserver(rs=>q.mutations+=rs.length);q.observer.observe(t,{attributes:true,attributeFilter:['style']});const tick=()=>{if(q.done)return;const s=t.firstElementChild,rect=e=>e.getBoundingClientRect(),a=rect(t),b=rect(s.querySelector('h3')),d=rect(s.querySelector('.widget-gallery-caption p')),v=rect(s.querySelector('.widget-gallery-preview-space')),f=rect(document.querySelector('#modal-root .sheet-footer'));q.rows.push({x:t.scrollLeft,top:a.top,height:a.height,title:b.top,description:d.top,spaceTop:v.top,spaceHeight:v.height,footer:f.top});requestAnimationFrame(tick);};tick();});
  const captures=[];const stopCapture=async label=>{const q=await p.evaluate(()=>{qaCapture.done=true;qaCapture.observer.disconnect();return {rows:qaCapture.rows,mutations:qaCapture.mutations};});assert.equal(q.mutations,0,label+' no layout writes during navigation');assert(q.rows.length>2,label+' sampled frames');for(const r of q.rows)for(const k of ['top','height','title','description','spaceTop','spaceHeight','footer'])assert(Math.abs(r[k]-q.rows[0][k])<1,label+' stable '+k);const moving=q.rows.filter(r=>Math.abs(r.x/390-Math.round(r.x/390))>.01).length;if(label.endsWith('normal motion'))assert(moving>=3,label+' includes animated intermediate positions');captures.push({label,frames:q.rows.length,movingFrames:moving,first:q.rows[0],last:q.rows.at(-1),mutations:q.mutations});};
  for(const group of ['templates','activity','training-insights']){
   await p.locator(`[data-widget-group=${group}]`).click();await fixed();const ids=await track().locator('.widget-gallery-slide').evaluateAll(es=>es.map(e=>e.dataset.galleryWidget));
   await startCapture();for(const id of ids.slice(1)){await p.locator(`[data-widget-gallery-dot="${id}"]`).click();await settle(id);}await track().press('Home');await settle(ids[0]);await p.waitForTimeout(220);await stopCapture(group+' normal motion');await fixed();
   if(group==='templates')for(const id of ids){await p.locator(`[data-widget-gallery-dot="${id}"]`).click();await settle(id);await p.screenshot({path:out+'/'+id+'.png'});}await back();
  }
  await p.locator('[data-widget-group=activity]').click();const ids=await track().locator('.widget-gallery-slide').evaluateAll(es=>es.map(e=>e.dataset.galleryWidget));
  if(engine==='chromium'){
   const cdp=await c.newCDPSession(p),b=await track().boundingBox(),y=b.y+Math.min(b.height*.5,300),x=b.x+b.width*.85;await startCapture();
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   for(let i=1;i<=14;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-b.width*.7*i/14,y}]});await p.waitForTimeout(25);}
   await p.waitForTimeout(260);const held=await track().evaluate(t=>t.scrollLeft);await p.waitForTimeout(260);assert(Math.abs(await track().evaluate(t=>t.scrollLeft)-held)<1,'no correction while finger held');
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await settle(ids[1]);await p.waitForTimeout(220);await stopCapture('native touch with pause');await cdp.detach();
  }
  await track().press('Home');await settle(ids[0]);await startCapture();await track().press('End');await p.waitForTimeout(90);await track().press('Home');await settle(ids[0]);await p.waitForTimeout(220);await stopCapture('interrupted smooth paging');
  await track().press('Home');await settle(ids[0]);const wheelBox=await track().boundingBox();await p.mouse.move(wheelBox.x+wheelBox.width/2,wheelBox.y+200);await startCapture();await p.mouse.wheel(310,0);await settle(ids[1]);await p.waitForTimeout(220);await stopCapture('native horizontal wheel');
  await p.emulateMedia({reducedMotion:'reduce'});await startCapture();await track().press('End');await settle(ids.at(-1));await p.waitForTimeout(220);await stopCapture('reduced motion');
  // Exercise the residual-offset fallback without relying on a browser bug.
  await track().evaluate(t=>{t.style.scrollSnapType='none';t.scrollLeft=2*t.clientWidth+45;});await settle(ids[2]);await track().evaluate(t=>t.style.removeProperty('scroll-snap-type'));
  let layouts=0;for(const [width,height,textSize] of [[320,700,120],[390,844,100],[430,932,120],[844,390,120]]){
   await p.setViewportSize({width,height});await p.evaluate(textSize=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize}),textSize);await back();await p.locator('[data-widget-group=activity]').click();await fixed();
   const a=await geometry();await track().press('End');await settle(ids.at(-1));const b=await fixed();assert.deepEqual(b,a,'same frame after size change '+width);assert(await p.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));layouts++;
  }
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);const result={passed:true,engine,baseline,layoutCases:layouts,captures,nativeTouch:engine==='chromium',fixedTitleDescription:true,fixedPreviewCenter:true,residualOffsetRecovery:true,apiWrites:0,errors};fs.writeFileSync(out+'/verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }catch(e){if(p)await p.screenshot({path:out+'/failure.png'});throw e;}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
