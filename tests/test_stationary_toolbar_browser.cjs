/* Real-frame shared toolbar checks, using disposable records and local-only APIs. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/stationary-toolbar-'),out=process.env.QA_OUT||dir,port=process.env.QA_PORT||'18938',base='http://127.0.0.1:'+port;
 fs.mkdirSync(out,{recursive:true});const server=spawn('python3',['-B','server.py','--port',port,'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await context.newPage(),errors=[],writes=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreAnalytics:true,advancedAnalytics:true,helpButtonVisible:false,workspaceStart:'dashboard',scheme:'dark',motion:'system',anatomyBackgroundLoad:false,discoverEnabled:false,theme:'graphite'}));});
  await p.goto(base);await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);await p.waitForTimeout(350);
  const records=()=>p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,templates:WorkoutStore.getState().templates,social:WorkoutGroupsStore.get()})),before=await records();
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  const settle=key=>p.waitForFunction(key=>!WorkoutMotion.tabBusy()&&
    (!key||document.querySelector('.bottom-nav [aria-current=page]')?.dataset.tab===key),key);
  const tab=async key=>{await p.locator('.bottom-nav [data-tab='+key+']').click();await settle(key);};
  // Taps replace the page on the next frame. Only swipes use the moving rail.
  const cdp=await context.newCDPSession(p);
  const sample=async (key,{scroll=0,screenshot=false}={})=>{
   await p.evaluate(y=>scrollTo(0,y),scroll);await p.waitForTimeout(60);
   await p.evaluate(()=>{
    window.savedActions=document.querySelector('#app>.screen>.page-top>.header-actions');window.savedNav=document.querySelector('.bottom-nav');
    window.toolbarFrames=[];let start;
    const capture=()=>{const r=savedActions.getBoundingClientRect(),h=document.querySelector('.tab-toolbar'),left=[...document.querySelectorAll('.tab-toolbar-slot:has(>.header-leading)')].map(n=>({opacity:+getComputedStyle(n).opacity,text:n.innerText,x:n.getBoundingClientRect().x}));
     toolbarFrames.push({time:performance.now()-start,x:r.x,y:r.y,w:r.width,h:r.height,opacity:+getComputedStyle(savedActions).opacity,connected:savedActions.isConnected,host:!!h,left,rail:document.querySelector('.tab-pager-rail')?.getBoundingClientRect().x,nav:savedNav===document.querySelector('.bottom-nav')});
     if(performance.now()-start<380)requestAnimationFrame(capture);
    };start=performance.now();capture();
   });
   const width=p.viewportSize().width;
   const backward=key==='history';
   const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y:420}]});
   await touch('touchStart',backward?7:width-7);
   await touch('touchMove',width*.5);
   await p.waitForTimeout(75);
   if(screenshot)await p.screenshot({path:path.join(out,key+'-during.png')});
   await touch('touchMove',backward?width-12:12);
   await touch('touchEnd');
   await settle(key);await p.waitForTimeout(400);
   if(screenshot)await p.screenshot({path:path.join(out,key+'-header.png')});
   assert(await p.locator('.page-top>.header-actions').evaluate(el=>{
    const style=getComputedStyle(el),buttons=[...el.querySelectorAll('button')];
    return style.backgroundColor!=='rgba(0, 0, 0, 0)'&&parseFloat(style.borderRadius)>=22&&
      buttons.length===2&&buttons.every(b=>b.offsetWidth===44&&b.offsetHeight===44);
   }),key+' shared pill');
   const lead=p.locator('.page-top>.header-leading button');
   if(['groups','axo'].includes(key))assert(await lead.evaluate(el=>getComputedStyle(el).backgroundColor!=='rgba(0, 0, 0, 0)'&&el.offsetWidth===44&&el.offsetHeight===44));
   if(['history','exercises'].includes(key))assert.equal(await lead.count(),0);
   const result=await p.evaluate(()=>({frames:toolbarFrames,same:document.querySelector('#app>.screen>.page-top>.header-actions')===savedActions,scroll:scrollY,bar:document.querySelector('.tab-toolbar')!==null,overflow:document.documentElement.scrollWidth>innerWidth}));
   fs.writeFileSync(path.join(out,'latest-sample.json'),JSON.stringify({key,...result},null,2));assert(result.same,'shared action nodes survive '+key);assert(!result.bar&&!result.overflow);assert.equal(result.scroll,0);
   const [initial]=result.frames;const moving=result.frames.filter(f=>f.host);assert(moving.length>=2,'sampled motion '+key);
   for(const f of result.frames){assert(f.connected&&f.nav);assert.equal(f.opacity,1);for(const dim of ['x','y','w','h'])assert(Math.abs(f[dim]-initial[dim])<.6,JSON.stringify({key,dim,initial,f}));}
   assert(moving.some(f=>Math.abs(f.rail)>1),'page still moves');
   for(const f of moving)for(const slot of f.left)assert(slot.opacity>=0&&slot.opacity<=1);
   return result;
  };
  // Both swipe layers must preserve the original proportions and fit their SVG.
  async function checkNavIcons(weight){
   const outlines=await p.locator('.bottom-nav .nav-icon svg').evaluateAll(nodes=>nodes.map(svg=>{
    const glyph=svg.firstElementChild,box=glyph.getBBox(),m=glyph.getCTM();
    const strokes=[...glyph.querySelectorAll('path,circle')].map(el=>getComputedStyle(el))
     .filter(style=>style.stroke!=='none')
     .map(style=>parseFloat(style.strokeWidth)*(style.vectorEffect==='non-scaling-stroke'?1:m.a));
    const stroke=strokes[0],x=m.a*box.x+m.e-stroke/2,y=m.d*box.y+m.f-stroke/2;
    return {tab:svg.closest('[data-tab]').dataset.tab,sx:m.a,sy:m.d,x,y,strokes,
     width:m.a*box.width+stroke,height:m.d*box.height+stroke,viewport:svg.clientWidth};
   }));
   const ratios={history:1,exercises:18/14,start:1,axo:20/12,groups:18/16};
   assert.equal(outlines.length,10);
   for(const {tab,sx,sy,x,y,width,height,viewport,strokes} of outlines){
    assert.ok(strokes.length && strokes.every(w=>w===weight),tab+' matches History stroke');
    assert.equal(sx,sy,tab);
    const target=tab==='exercises'?17:18;
    assert.ok(Math.abs(height-target)<0.01 && Math.abs(y+height/2-12)<0.01,tab+' visible height and alignment');
    assert.ok(Math.abs((width-weight)/(height-weight)-ratios[tab])<0.001,tab+' aspect ratio');
    assert.ok(x>=0 && Math.abs(2*x+width-viewport)<0.01,tab+' centred without clipping');
   }
  }
  await checkNavIcons(2);
  const results=[];await tab('history');
  for(const key of ['exercises','start','axo','groups'])results.push({key,...await sample(key,{screenshot:true})});
  await tab('exercises');results.push(await sample('history',{screenshot:true}));
  await tab('exercises');results.push({key:'start-scrolled',...await sample('start',{scroll:600,screenshot:true})});
  // Context actions still route correctly, and empty tabs expose no placeholder control.
  await p.evaluate(()=>localStorage.setItem('workout.analyticsBeta','true'));
  for(const view of ['dashboard','core-analytics','advanced-analytics']){
   await p.evaluate(view=>WorkoutPlanningUI.setView(view),view);
   const action=view==='dashboard'?'dashboard-edit':'analytics-edit';
   const edit=p.locator('.header-leading [data-action='+action+']');
   for(const scheme of ['light','dark']){
    await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme}),scheme);
    assert.match(await edit.getAttribute('aria-label'),/^Customise /);
    assert.equal(await edit.locator('svg circle').count(),3);
    await edit.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
    assert(await edit.evaluate(el=>{
     const style=getComputedStyle(el);
     const pill=el.closest('header').querySelector('.header-actions');
     const svg=el.querySelector('svg');
     return svg.clientWidth===20&&svg.clientHeight===20&&el.offsetWidth===44&&el.offsetHeight===44&&style.borderRadius==='50%'&&
      style.backgroundColor===getComputedStyle(pill).backgroundColor&&style.color===getComputedStyle(pill.querySelector('button')).color;
    }));
    await p.screenshot({path:path.join(out,view+'-'+scheme+'.png')});
    await edit.click();
    assert.equal(await edit.innerText(),'Done');
    assert.equal(await edit.getAttribute('aria-expanded'),'true');
    await edit.click();
    assert.equal(await edit.getAttribute('aria-expanded'),'false');
    assert.equal(await edit.locator('svg circle').count(),3);
   }
  }
  await p.evaluate(()=>WorkoutPlanningUI.setView('dashboard'));
  await tab('exercises');assert.equal(await p.locator('[data-action=new-exercise]').count(),0);
  await p.locator('[data-search=library]').fill('QA missing exercise xyz');await p.locator('.empty [data-action=new-exercise]').click();await p.locator('#exercise-form').waitFor();await p.keyboard.press('Escape');await p.waitForSelector('#modal-root .sheet',{state:'detached'});
  // Restore the scrollable list for the swipe cancellation check below.
  await p.locator('[data-search=library]').fill('');
  await p.locator('.library-section').first().waitFor();
  for(const key of ['history','groups']){await tab(key);assert.equal(await p.locator('.header-leading button').count(),key==='groups'?1:0);assert.equal(await p.getByRole('button',{name:'Profile',exact:true}).count(),1);}
  await p.locator('.page-top [data-action=settings]').click();await p.getByRole('dialog',{name:'Settings',exact:true}).waitFor();await p.locator('#modal-root [data-action=settings-close]').click();await p.waitForSelector('#modal-root .sheet',{state:'detached'});
  const toolbarY=async locator=>locator.evaluate(e=>e.getBoundingClientRect().top);
  const socialY=await toolbarY(p.locator('.page-top [data-action=settings]'));
  const shade=await p.locator('.page-top .header-actions').evaluate(e=>getComputedStyle(e).backgroundColor);
  await p.locator('.page-top [data-action=profile-open]').click();
  const profile=p.locator('#app>.screen .profile-back-row');
  await profile.waitFor();await settle();
  for(const selector of ['[data-action=profile-back]','.header-actions']){
   const metrics=await profile.locator(selector).evaluate(e=>[getComputedStyle(e).backgroundColor,e.clientHeight,getComputedStyle(e).borderRadius]);
   assert.deepEqual(metrics,[shade,44,selector==='.header-actions'?'999px':'50%']);
  }
  for(const action of ['profile-back','profile-edit','settings']){
   const control=profile.locator('[data-action='+action+']');
   assert.equal(await toolbarY(control),socialY,action+' aligned with Social');
   assert.deepEqual(await control.evaluate(e=>[e.clientWidth,e.clientHeight]),[44,44]);
  }
  assert.equal(await profile.locator('.header-actions').evaluate(e=>e.clientWidth),88);
  await p.screenshot({path:path.join(out,'profile.png')});
  await profile.locator('[data-action=settings]').click();
  await p.getByRole('dialog',{name:'Settings',exact:true}).waitFor();
  await p.locator('#modal-root [data-action=settings-close]').click();
  await p.waitForSelector('#modal-root .sheet',{state:'detached'});
  await profile.getByRole('button',{name:'Back',exact:true}).click();await p.waitForTimeout(300);
  // Geometry remains fixed across responsive styles, larger type and safe areas.
  let layouts=0;
  for(const theme of ['graphite','typewriter'])for(const scheme of ['dark','light'])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(({theme,scheme})=>{const prefs={...WorkoutPreferences.get(),theme,scheme,textSize:120};localStorage.setItem('workout.settings',JSON.stringify(prefs));WorkoutAppearance.apply(prefs);document.documentElement.style.setProperty('--safe-top','47px');},{theme,scheme});await p.evaluate(()=>document.fonts.ready);
   await checkNavIcons(theme==='typewriter'?1.65:2);
   await tab('exercises');await sample('start');await tab('axo');await sample('groups');layouts++;
   const top=await toolbarY(p.locator('.page-top [data-action=settings]'));
   await p.locator('.page-top [data-action=profile-open]').click();
   await profile.waitFor();await settle();
   for(const action of ['profile-back','profile-edit','settings']){
    assert.equal(await toolbarY(profile.locator('[data-action='+action+']')),top,action+' aligned at '+width);
   }
   if(width===390&&scheme==='dark'&&theme==='graphite')await p.screenshot({path:path.join(out,'profile-safe-area.png')});
   await profile.locator('[data-action=profile-back]').click();await settle('groups');
  }
  // A held and cancelled swipe restores the identical actions and scroll position.
  await p.setViewportSize({width:390,height:844});await tab('exercises');await p.evaluate(()=>scrollTo(0,500));await p.waitForTimeout(100);
  await p.evaluate(()=>{window.originalActions=document.querySelector('.page-top>.header-actions');window.originalLeading=document.querySelector('.page-top>.header-leading');window.originalScroll=scrollY;});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:6,y:260}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:201,y:260}]});await p.waitForTimeout(100);
  assert(await p.locator('.tab-toolbar').isVisible());await p.screenshot({path:path.join(out,'held-swipe.png')});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await settle();
  const restored=await p.evaluate(()=>({
   actions:document.querySelector('.page-top>.header-actions')===originalActions,
   leading:document.querySelector('.page-top>.header-leading')===originalLeading,
   scroll:scrollY,originalScroll
  }));
  assert(restored.actions&&restored.leading&&restored.scroll===restored.originalScroll,JSON.stringify(restored));
  await p.emulateMedia({reducedMotion:'reduce'});await tab('start');assert.equal(await p.locator('.tab-toolbar').count(),0);assert.equal(await p.evaluate(()=>document.getAnimations().filter(a=>a.effect?.target?.closest('.tab-toolbar')).length),0);
  await p.emulateMedia({reducedMotion:'no-preference'});await p.evaluate(()=>{const prefs=WorkoutPreferences.get();localStorage.setItem('workout.settings',JSON.stringify({...prefs,motion:'reduce'}));});await tab('exercises');assert.equal(await p.locator('.tab-toolbar').count(),0);
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await tab('start');await tab('exercises');assert.equal(await p.locator('.header-leading button').count(),0);assert.equal(await p.locator('[data-action=new-exercise]').count(),0);await p.locator('[data-search=library]').fill('Offline exercise xyz');assert(await p.getByRole('button',{name:'Create exercise'}).isVisible());
  assert.equal(await records(),before);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({passed:true,layouts,results,pageErrors:errors,writes},null,2));console.log('PASS fixed shared actions in real frames; 150ms contextual fades; five main tabs, scrolled departure, '+layouts+' responsive/theme layouts, action routing, swipe cancellation, reduced motion, offline and preserved records.');
 }finally{server.kill();await browser?.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
