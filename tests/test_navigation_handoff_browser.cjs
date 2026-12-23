/* Measure the live handoff, including the first frames after the overlay leaves. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const pw=require('playwright');
(async()=>{
 const engine=process.env.QA_ENGINE||'chromium',out=process.env.QA_OUT||'../evidence/handoff-'+engine;
 const dir=fs.mkdtempSync('/tmp/navigation-handoff-'),port=Number(process.env.QA_PORT)||(engine==='webkit'?19007:19006),base='http://127.0.0.1:'+port;
 fs.mkdirSync(out,{recursive:true});let browser,p;
 const server=spawn('python3',['-B','server.py','--port',String(port),'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});
 const failures=[],reports=[];
 const check=(ok,message)=>{if(!ok)failures.push(message);};
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await pw[engine].launch({headless:true,executablePath:engine==='webkit'?process.env.QA_WEBKIT_PATH:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,timezoneId:'Australia/Perth'});p=await c.newPage();p.setDefaultTimeout(15000);
  const errors=[],writes=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',anatomy:false,anatomyBackgroundLoad:false,discoverEnabled:false,theme:'graphite',scheme:'dark',motion:'system',bottomTabOrder:['history','start','exercises','groups']})));
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById('app-launch'));
  assert.equal(await p.locator('meta[name=workout-release]').getAttribute('content'),fs.readFileSync(path.join(require('node:path').resolve(__dirname,'..'),'manual/VERSION'),'utf8').trim());
  await p.evaluate(async()=>{
   for(let i=0;i<12;i++)await WorkoutStore.save('session',{id:'handoff-'+i,name:'Navigation fixture '+i,status:i?'completed':'active',started_at:new Date(Date.now()-i*86400000).toISOString(),ended_at:i?new Date().toISOString():null,template_id:null,notes:'',version:0,exercises:[]});
   await WorkoutStore.sync();
  });await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);await p.waitForTimeout(300);
  const records=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  await p.evaluate(()=>{
   window.handoffSample=()=>{
    const root=document.querySelector('[data-tab-page=incoming]>.screen')||document.querySelector('#app>.screen:not(.active-workout)');
    const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {top:r.top,left:r.left,width:r.width,height:r.height,bottom:r.bottom};};
    const title=root?.querySelector(':scope>.page-title-area'),children=[...(root?.children||[])];
    const content=children.slice(children.indexOf(title)+1).find(e=>e.getBoundingClientRect().height>0);
    return {time:performance.now(),paging:WorkoutMotion.tabBusy(),sheet:!!document.querySelector('.active-workout'),title:rect(title),content:rect(content),nav:rect(document.querySelector('.bottom-nav')),pill:rect(document.querySelector('.active-bar')),appHeight:document.getElementById('app').getBoundingClientRect().height,scroll:scrollY,icons:[...document.querySelectorAll('.bottom-nav .nav-item')].map(b=>({tab:b.dataset.tab,selected:b.classList.contains('selected'),color:getComputedStyle(b.querySelector(':scope>.nav-icon')).color,overlay:getComputedStyle(b.querySelector('.nav-highlight')).visibility}))};
   };
   window.startHandoffTrace=()=>{window.handoffFrames=[];window.handoffTracing=true;function tick(){handoffFrames.push(handoffSample());if(handoffTracing)requestAnimationFrame(tick);}tick();};
  });
  async function choose(tab){await p.locator(`.bottom-nav [data-tab=${tab}]`).click();await p.waitForFunction(t=>document.querySelector('.bottom-nav [aria-current=page]')?.dataset.tab===t&&!WorkoutMotion.tabBusy(),tab);await p.waitForTimeout(200);}
  const cdp=engine==='chromium'?await c.newCDPSession(p):null;
  async function down(x,y){if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});else{await p.mouse.move(x,y);await p.mouse.down();}}
  async function move(x,y){if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});else await p.mouse.move(x,y);await p.waitForTimeout(25);}
  async function up(cancel=false){if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});else if(cancel)await p.evaluate(()=>WorkoutGestures.reset());else await p.mouse.up();if(cancel&&!cdp)await p.mouse.up();}
  async function frames(){await p.waitForTimeout(500);return p.evaluate(()=>{handoffTracing=false;return handoffFrames;});}
  const sameBox=(a,b)=>a&&b&&['top','left','width','height','bottom'].every(k=>Math.abs(a[k]-b[k])<.5);
  for(const config of [
   {width:390,height:844,top:47,bottom:34,textSize:100,scheme:'dark'},
   {width:320,height:568,top:0,bottom:0,textSize:120,scheme:'light'},
   {width:430,height:932,top:59,bottom:34,textSize:100,scheme:'light'},
   {width:844,height:390,top:0,bottom:21,textSize:100,scheme:'dark'}
  ]){
   await p.setViewportSize({width:config.width,height:config.height});await p.evaluate(o=>{document.documentElement.style.setProperty('--safe-top',o.top+'px');document.documentElement.style.setProperty('--safe-bottom',o.bottom+'px');const prefs={...WorkoutPreferences.get(),textSize:o.textSize,scheme:o.scheme};localStorage.setItem('workout.settings',JSON.stringify(prefs));WorkoutAppearance.apply(prefs);},config);
   for(const target of ['history','exercises']){
    await choose(target);await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(50);
    const expected=await p.evaluate(()=>handoffSample());await choose('start');
    const direction=target==='history'?1:-1,x=direction>0?6:config.width-6,y=Math.min(260,config.height*.5);
    await p.evaluate(()=>startHandoffTrace());await down(x,y);for(const amount of [.15,.35,.6])await move(x+direction*config.width*amount,y);
    await up();const samples=await frames();
    const incoming=samples.filter(f=>f.paging&&f.content),settled=samples.filter(f=>!f.paging&&f.icons.some(i=>i.tab===target&&i.selected));
    assert(incoming.length&&settled.length,'Both sides of swipe handoff must be sampled');
    const shifts=[...incoming,...settled].map(f=>f.content.top-expected.content.top);
    check(shifts.every(d=>Math.abs(d)<.5),`${config.width}/${target}: content moves ${Math.min(...shifts).toFixed(2)}..${Math.max(...shifts).toFixed(2)}px`);
    const color=expected.icons.find(i=>i.tab===target).color,badColors=settled.filter(f=>f.icons.find(i=>i.tab===target).color!==color);
    check(!badColors.length,`${config.width}/${target}: ${badColors.length} settled frames flash away from ${color}`);
    reports.push({kind:'swipe',config,target,expected,samples});
   }
   await choose('history');await p.evaluate(()=>scrollTo(0,180));await p.waitForTimeout(100);
   for(const mode of ['drag','tap','cancel']){
    const expected=await p.evaluate(()=>handoffSample());await p.evaluate(()=>{window.savedNav=document.querySelector('.bottom-nav');window.savedPill=document.querySelector('.active-bar');startHandoffTrace();});
    await p.locator('.active-bar').click();await p.locator('.active-workout').waitFor();await p.waitForTimeout(460);
    const open=await p.evaluate(()=>handoffSample());check(Math.abs(open.appHeight-expected.appHeight)<.5,`${config.width}/${mode}: opening workout collapses document ${expected.appHeight} -> ${open.appHeight}px`);
    const b=await p.locator('.workout-collapse').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
    if(mode==='tap')await p.locator('.workout-collapse').click();else{await down(x,y);for(let i=1;i<=5;i++)await move(x,y+Math.min(210,config.height*.45)*i/5);await up(mode==='cancel');}
    if(mode==='cancel'){await p.waitForTimeout(250);assert.equal(await p.locator('.active-workout').count(),1);await p.locator('.workout-collapse').click();}
    await p.locator('.active-workout').waitFor({state:'detached'});const samples=await frames();
    check(samples.every(f=>sameBox(f.nav,expected.nav)&&sameBox(f.pill,expected.pill)),`${config.width}/${mode}: fixed controls moved`);
    assert(await p.evaluate(()=>savedNav===document.querySelector('.bottom-nav')&&savedPill===document.querySelector('.active-bar')),'Retain fixed nodes');
    assert(Math.abs((await p.evaluate(()=>scrollY))-expected.scroll)<1,'Restore document scroll');
    reports.push({kind:'workout',config,mode,expected,samples});
   }
   await p.screenshot({path:path.join(out,`settled-${config.width}.png`)});
  }
  await p.emulateMedia({reducedMotion:'reduce'});await choose('exercises');await choose('history');await p.locator('.active-bar').click();await p.locator('.active-workout').waitFor();await p.locator('.workout-collapse').click();await p.locator('.active-workout').waitFor({state:'detached'});
  await c.setOffline(true);await choose('exercises');await choose('history');await p.locator('.active-bar').click();await p.locator('.active-workout').waitFor();await p.locator('.workout-collapse').click();await p.locator('.active-workout').waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),records);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  fs.writeFileSync(path.join(out,'frames.json'),JSON.stringify(reports,null,2));
  const result={engine,passed:!failures.length,sequences:reports.length,frames:reports.reduce((n,r)=>n+r.samples.length,0),failures,recordsUnchanged:true,offline:true,reducedMotion:true,errors,writes};
  fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));assert.deepEqual(failures,[]);
 }catch(error){await p?.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});throw error;}
 finally{server.kill();await browser?.close();fs.rmSync(dir,{recursive:true,force:true});}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
