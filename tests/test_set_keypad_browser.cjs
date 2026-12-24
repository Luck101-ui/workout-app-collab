/* Real touch events, disposable store, isolated browser and temporary server only. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/set-keypad-'),out=process.env.QA_OUT||dir;
 fs.mkdirSync(out,{recursive:true});
 const port='18864',base='http://127.0.0.1:'+port;
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port',port,'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..')});
 let browser,p,stderr='';
 server.stderr.on('data',d=>stderr+=d);
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',()=>no(Error(stderr)));});
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  p=await context.newPage();
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e);});p.setDefaultTimeout(7000);
  await p.addInitScript(()=>{
   if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({
    navigationVersion:2,anatomyBackgroundLoad:false,effortScale:'rir',executionEnabled:false,tempoEnabled:false,theme:'graphite'
   }));
  });
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  await p.goto(base);await ready();
  await p.evaluate(async()=>{
   const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');
   const sets=[1,2,3].map(i=>({id:'test-set-'+i,type:'normal',weight:60,reps:8,duration:null,distance:null,completed:false,completed_at:null,effort:null,
     target_effort:i===1?{scale:'rir',value:2}:null,execution_focus:i===2?{range:null,pulses:false,control:null,note:'Keep elbows tucked'}:null}));
   const ex={id:'test-instance',exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:0,superset_id:null,setup:null,muscle_attribution:null,sets};
   await WorkoutStore.save('session',{id:'test-active',name:'Upper body',notes:'',template_id:null,status:'active',started_at:new Date().toISOString(),ended_at:null,version:0,exercises:[ex]});
   await WorkoutStore.save('template',{id:'test-template',name:'Target template',folder:'',notes:'',archived:false,version:0,exercises:[{...structuredClone(ex),id:'template-instance',sets:[{...structuredClone(sets[2]),id:'template-set'}]}]});
  });
  const sync=async()=>{await p.evaluate(()=>WorkoutStore.sync());await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);};
  const action=a=>p.locator('[data-action="'+a+'"]'),resume=()=>action('resume').first().tap();
  const field=(name,i=0)=>p.locator('[data-set-field="'+name+'"]').nth(i);
  const key=k=>p.locator(':is(.set-pad-dock,.editor) [data-key="'+k+'"]'),pad=p.locator('.set-pad');
  const tap=async(...keys)=>{for(const k of keys)await key(k).tap();};
  const shot=name=>p.screenshot({path:out+'/'+name+'.png'});
  const cdp=await context.newCDPSession(p);
  const finger=(type,points=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
  async function pull(origin,distances,cancel=false){
   await p.locator(".set-pad-dock").evaluate(e=>Promise.allSettled(e.getAnimations().map(a=>a.finished)));
   const box=await origin.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
   const sheet=p.locator('.active-workout'),before=await sheet.boundingBox();
   const dock=p.locator('.set-pad-dock'),top=(await dock.boundingBox()).y;
   await finger('touchStart',[{x,y}]);
   for(const dy of distances){
    await finger('touchMove',[{x,y:y+dy}]);
    // CDP can acknowledge the move before the compositor delivers pointermove.
    await p.waitForFunction(y=>Math.abs(document.querySelector('.set-pad-dock').getBoundingClientRect().top-y)<1,top+dy);
    assert.equal((await sheet.boundingBox()).y,before.y);
   }
   await finger(cancel?'touchCancel':'touchEnd');
   await p.waitForFunction(()=>!WorkoutGestures.busy());
  }
  const set=i=>p.evaluate(i=>WorkoutStore.getState().sessions.find(s=>s.id==='test-active').exercises[0].sets[i],i);
  const settings=async options=>{
   await action('minimize-editor').tap();await action('settings').tap();await p.locator('[data-section="tracking"]').tap();
   for(const [key,value] of Object.entries(options)){
    const el=p.locator('[data-setting="'+key+'"]');
    if(typeof value==='boolean')await el.setChecked(value);else await el.selectOption(value);
   }
   await p.getByRole('button',{name:'Close Settings sheet',exact:true}).tap();await resume();
  };
  const fits=async()=>{
   await p.waitForFunction(()=>{
    const el=document.querySelector('.set-pad-active'),pad=document.querySelector('.set-pad-dock');
    return el&&pad&&el.getBoundingClientRect().bottom<=pad.getBoundingClientRect().top&&
     el.getBoundingClientRect().top>=document.querySelector('.editor-toolbar').getBoundingClientRect().bottom;
   });
   const overflow=await pad.evaluate(el=>[el,...el.querySelectorAll('button')].filter(b=>{
    // The shorter RiR field intentionally extends its invisible hit target to 44px.
    if(b.dataset.key==='custom'){
     const range=document.createRange();range.selectNodeContents(b);
     const r=range.getBoundingClientRect(),box=b.getBoundingClientRect();
     return r.width>box.width||r.height>box.height||parseFloat(getComputedStyle(b,'::after').height)<44;
    }
    return b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1;
   }).map(b=>b.dataset.key||'panel'));
   assert.deepEqual(overflow,[]);
  };
  await sync();await resume();
  // Check at touchend itself. Delayed compatibility clicks must not be required.
  await p.evaluate(()=>{
   window.releases=[];
   window.addEventListener('touchend',e=>{
    const a=document.querySelector('.set-pad-active'),text=document.querySelector('.set-pad-readout');
    window.releases.push([e.defaultPrevented,a?.dataset.setId,a?.dataset.setField,text?.textContent]);
   });
  });
  for(const motion of ['no-preference','reduce']){
   await p.emulateMedia({reducedMotion:motion});
   await field('reps').tap();await field('weight',1).tap();await field('reps').tap();
   assert.deepEqual(await p.evaluate(()=>releases.slice(-3)),[
    [true,'test-set-1','reps','8'],[true,'test-set-2','weight','60'],[true,'test-set-1','reps','8']
   ]);
   assert(await field('reps').evaluate(el=>{
    const text=el.nextElementSibling,box=el.getBoundingClientRect(),r=text.getBoundingClientRect();
    return document.activeElement===el.parentElement&&getComputedStyle(el).caretColor==='rgba(0, 0, 0, 0)'&&
     r.left>=box.left&&r.right<=box.right&&Math.abs(r.top+r.bottom-box.top-box.bottom)<1;
   }));
   await pull(key('2'),[20,42]);await pull(key('1'),[40,105,25]);
   await pull(p.locator('.set-pad-grip'),[40,80],true);
   assert.equal(await field('reps').inputValue(),'8');assert.equal(await pad.count(),1);
   await pull(key('2'),[30,72,118]);assert.equal(await pad.count(),0);
   assert.equal(await field('reps').inputValue(),'8');assert.equal(await p.locator('.active-workout').count(),1);
   await field('weight').tap();await fits();await pull(p.locator('.set-pad-grip'),[30,104]);
   assert.equal(await pad.count(),0);assert.equal(await p.locator('.set-pad-readout').count(),0);
  }
  // Retap the actual displayed digits, without locator scrolling or a focus shortcut.
  const centerTap=async loc=>{
   const {x,y,width,height}=await loc.boundingBox();
   await p.touchscreen.tap(x+width/2,y+height/2);
  };
  await centerTap(field('weight',1));await tap('5','5','5','5');
  const readout=p.locator('.set-pad-readout span');
  assert.equal(await readout.textContent(),'5555');
  await centerTap(readout);
  assert.equal(await p.locator('.set-pad-readout.is-selected').count(),1);
  await shot('retap');
  await tap('2');assert.equal(await field('weight',1).inputValue(),'2');
  await centerTap(field('reps',1));await tap('9');
  assert.equal(await field('reps',1).inputValue(),'9');
  assert.equal(await field('weight',1).inputValue(),'2');
  await centerTap(field('weight',1));await p.keyboard.press('6');await p.keyboard.press('0');
  assert.equal(await field('weight',1).inputValue(),'60');
  // Simulate a thumb starting sideways, then pulling down. No digit is entered.
  const grip=await key('2').boundingBox(),x=grip.x+15,y=grip.y+10;
  await finger('touchStart',[{x,y}]);await finger('touchMove',[{x:x+15,y:y+2}]);
  await finger('touchMove',[{x:x+40,y:y+58}]);await finger('touchEnd');
  await p.waitForFunction(()=>!WorkoutGestures.busy());
  assert.equal(await pad.count(),0);assert.equal(await field('weight',1).inputValue(),'60');
  await field('reps').tap();
  const two=await key('2').boundingBox();
  for(let i=0;i<2;i++)await p.touchscreen.tap(two.x+two.width/2,two.y+two.height/2);
  assert.deepEqual(await p.evaluate(()=>releases.slice(-2)),[
   [true,'test-set-1','reps','2'],[true,'test-set-1','reps','22']
  ]);
  assert.equal(await field('reps').inputValue(),'22');
  await tap('erase','erase','8','dismiss');assert.equal(await pad.count(),0);
  await field('weight').tap();await fits();
  assert.equal(await field('weight').getAttribute('inputmode'),'none');
  assert.equal(await key('effort').innerText(),'RiR');
  assert.equal(await key('execution').count(),0);
  assert.equal(await key('tempo').count(),0);
  await p.evaluate(()=>document.documentElement.style.setProperty('--safe-bottom','34px'));
  await fits();
  assert(await p.locator('.set-pad-dock').evaluate(el=>{
   const css=k=>getComputedStyle(el.querySelector('[data-key="'+k+'"]')),s=getComputedStyle(el);
   const b=el.getBoundingClientRect(),keys=el.querySelector('.set-pad').getBoundingClientRect();
   return el.parentElement===document.body&&b.x===0&&b.right===innerWidth&&b.bottom===innerHeight&&
    b.bottom-keys.bottom===34&&s.backgroundColor==='rgb(9, 9, 9)'&&
    parseFloat(s.borderTopLeftRadius)>0&&s.borderBottomLeftRadius==='0px'&&s.borderTopWidth==='0px'&&s.boxShadow==='none'&&
    css('effort').backgroundColor===css('hide').backgroundColor&&css('effort').color===css('hide').color&&
    css('next').backgroundColor!==css('effort').backgroundColor&&s.backgroundColor===getComputedStyle(el.parentElement).backgroundColor;
  }));
  await shot('safe-bottom');await p.evaluate(()=>document.documentElement.style.removeProperty('--safe-bottom'));
  await tap('8','0','.');assert.equal(await p.locator('.set-pad-readout').textContent(),'80.');
  await tap('2','erase','5');assert.equal(await field('weight').inputValue(),'80.5');
  await tap('plus');assert.equal(await field('weight').inputValue(),'83');
  await tap('minus');await shot('numeric');
  await tap('next');assert(await key('.').isDisabled());await tap('1','0','minus','plus');
  assert.equal(await field('reps').inputValue(),'10');
  const strip=p.locator('.set-pad-effort-strip'),entry=key('custom');
  const railBoxes=()=>Promise.all(['effort','next'].map(k=>key(k).boundingBox()));
  const checkDone=async(before,rir=true)=>{
   const done=await key('next').boundingBox();
   assert.equal(await key('next').innerText(),'Done');
   for(const prop of rir?['x','y','width','height']:['width','height']){
    assert(Math.abs(done[prop]-before[prop])<.1,JSON.stringify({prop,before,done}));
   }
  };
  let effortLayouts=0;
  for(const scheme of ['light','dark'])for(const [width,height] of [[320,568],[375,667],[390,844],[430,932],[844,390],[960,844]]){
   await p.setViewportSize({width,height});await p.evaluate(v=>WorkoutAppearance.apply({...WorkoutPreferences.get(),...v,textSize:120}),{scheme});
   const before=await railBoxes(),numeric=await pad.boundingBox();await tap('effort');await fits();
   const [effort,finish]=await railBoxes();
   assert.deepEqual(effort,before[0]);await checkDone(before[1]);
   assert(Math.abs((await pad.boundingBox()).height-numeric.height)<.1);
   const [u,c,v]=await Promise.all([key('unsure').locator('span').boundingBox(),key('clear').locator('span').boundingBox(),entry.boundingBox()]);
   assert(u.x===c.x&&u.y===effort.y&&u.y+u.height<c.y&&c.y+c.height===effort.y+effort.height);
   assert(v.height<37&&Math.abs(v.y+v.height/2-(effort.y+effort.height+finish.y)/2)<1);
   assert.deepEqual(await strip.locator('button').allTextContents(),['0','1','2','3','4','5']);
   const bar=await strip.boundingBox(),done=await key('next').boundingBox();
   assert(Math.abs(bar.y+bar.height/2-done.y-done.height/2)<1);
   assert((await key('rate-0').locator('span').boundingBox()).height<=34&&bar.x+bar.width<=done.x);
   assert(await strip.evaluate(e=>e.scrollWidth<=e.clientWidth&&[...e.children].every(b=>b.offsetTop===e.firstChild.offsetTop&&b.offsetWidth>=28)));
   const [unsure,clear]=await Promise.all([key('unsure').boundingBox(),key('clear').boundingBox()]);
   assert(unsure.height>=44&&clear.height>=44&&unsure.y+unsure.height<=clear.y);
   assert(u.height>=20&&Math.abs(u.height-c.height)<.1);
   if(width===390&&scheme==='dark')console.log('RiR layout',JSON.stringify({before,effort,finish,u,c}));
   assert.equal(await key('tempo').count(),0);
   assert.equal(await p.locator('.set-pad-number-ghost').count(),0);
   if(width===390)await shot('effort-grid-'+scheme);
   await tap('next');effortLayouts++;
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:100}));
  await tap('effort','unsure','next');await sync();assert.equal((await set(0)).effort.status,'uncertain');
  assert.equal(await key('effort').innerText(),'RiR');await tap('effort');assert.equal(await entry.textContent(),'Unsure');
  await tap('clear','next');await sync();assert.equal((await set(0)).effort,null);
  await tap('effort','rate-1');await sync();assert.equal((await set(0)).effort.value,1);
  await tap('half');await sync();assert.equal((await set(0)).effort.value,1.5);
  const geometry=()=>p.evaluate(()=>['.set-pad-dock','.set-pad-rir-value','.set-pad-active'].map(sel=>document.querySelector(sel).getBoundingClientRect().y));
  const origin=await geometry();
  await tap('custom','1','0');assert(await key('half').isDisabled());
  const custom=await geometry();assert.equal(custom[0],origin[0]);assert.equal(custom[2],origin[2]);assert(custom[1]<origin[1]);assert(!(await key('next').isVisible()));await shot('custom-rir');
  await tap('erase','.','2','apply-rir');assert.equal(await entry.getAttribute('aria-invalid'),'true');assert.equal((await set(0)).effort.value,1.5);
  await tap('erase','erase','erase','9','.','5','apply-rir');await sync();assert.equal((await set(0)).effort.value,9.5);
  await tap('clear');await p.keyboard.press('Escape');await tap('effort');assert.equal(await entry.textContent(),'');await sync();assert.equal((await set(0)).effort,null);
  await tap('rate-1','next');await sync();
  assert.equal((await set(0)).weight,80.5);assert.equal((await set(0)).reps,10);
  assert.deepEqual((await set(0)).effort,{scale:'rir',value:1});
  assert.deepEqual((await set(0)).target_effort,{scale:'rir',value:2});
  await tap('next');assert(await field('weight',1).evaluate(el=>document.activeElement===el.parentElement));
  await p.keyboard.press('Escape');assert.equal(await pad.count(),0);
  await field('weight',1).fill('55');await tap('plus','hide');assert.equal(await field('weight',1).inputValue(),'57.5');
  await settings({advancedSetMeasures:true});await field('weight',1).tap();
  assert.equal(await key('minus').count(),0);await tap('tempo','up0','explode');await shot('tempo');
  await tap('next','hide');await sync();assert.equal((await set(1)).tempo,'3-0-X-0');
  await settings({advancedSetMeasures:true});await field('reps',1).tap();
  assert.equal(await p.locator('.add-set + .set-pad-hide-extra').count(),1);
  assert.deepEqual(await p.locator('.set-pad-rail button').evaluateAll(es=>es.map(e=>e.dataset.key)),['effort','tempo','execution','next']);
  const advancedBoxes=railBoxes;
  const advancedRail=await advancedBoxes();await tap('effort');await checkDone(advancedRail[1]);
  assert.deepEqual((await railBoxes())[0],advancedRail[0]);
  for(const [width,height] of [[320,568],[844,390],[390,844]]){
   await p.setViewportSize({width,height});await fits();
   const row=await Promise.all(['tempo','execution','effort'].map(k=>key(k).boundingBox()));
   assert(row.every((b,i)=>b.height===row[2].height&&b.y===row[2].y&&(!i||row[i-1].x+row[i-1].width<=b.x)));
  }
  await shot('advanced-rir');await tap('custom','1','.','2');await p.keyboard.press('Escape');assert(await entry.isVisible());
  await tap('rate-2','half','tempo');assert(await key('explode').isVisible());
  await tap('effort');assert.equal(await entry.textContent(),'2.5');
  await tap('clear','execution');assert(await key('focus').isVisible());await tap('execution');
  const colors=await p.locator('.set-pad').evaluate(e=>{const color=k=>getComputedStyle(e.querySelector('[data-key="'+k+'"]')).backgroundColor;return {effort:color('effort'),tempo:color('tempo'),execution:color('execution'),next:color('next'),erase:color('erase'),body:getComputedStyle(document.body).backgroundColor,dock:getComputedStyle(e.parentElement).backgroundColor};});
  assert.equal(colors.effort,colors.tempo);assert.equal(colors.tempo,colors.execution);assert.notEqual(colors.next,colors.execution);assert.notEqual(colors.erase,colors.execution);assert.equal(colors.body,colors.dock);
  await shot('advanced-neutral-rail');
  await tap('execution');assert(await key('pulses').isDisabled());
  const railAtRest=await railBoxes();
  await tap('rom');assert.deepEqual(await railBoxes(),railAtRest);
  const list=p.locator('.execution-pad-list'),listBox=await list.boundingBox();
  const lx=listBox.x+30,ly=listBox.y+listBox.height-16;
  await finger('touchStart',[{x:lx,y:ly}]);
  for(const distance of [20,40,60,80])await finger('touchMove',[{x:lx,y:ly-distance}]);
  await finger('touchEnd');await p.waitForFunction(()=>document.querySelector('.execution-pad-list')?.scrollTop>0);
  await list.evaluate(el=>{el.scrollTop=0});
  const swipeY=listBox.y+20;
  await finger('touchStart',[{x:lx,y:swipeY}]);
  for(const distance of [20,45,72])await finger('touchMove',[{x:lx+distance,y:swipeY}]);
  await finger('touchEnd');await key('rom').waitFor();assert(await key('pulses').isDisabled());
  await tap('rom');

  await tap('lengthened_partial','pulses','focus','max_force');await sync();
  assert.equal((await set(1)).execution_focus.control,'max_force');
  await tap('focus','explosive');assert.match(await key('tempo').innerText(),/X/);
  await tap('focus','explosive');await sync();
  assert.equal((await set(1)).execution_focus.control,null);
  await tap('focus');await p.keyboard.press('Escape');assert(await key('rom').isVisible());
  await tap('focus','strict');assert.match(await key('rom').innerText(),/Lengthened partials/);
  await shot('execution');await sync();
  await pull(key('rom'),[25,94]);assert.equal(await pad.count(),0);
  await field('reps',1).tap();await tap('execution');
  assert.deepEqual((await set(1)).execution_focus,{range:'lengthened_partial',control:'strict',pulses:true,note:'Keep elbows tucked'});
  for(const [theme,scheme,width,height] of [['typewriter','light',320,568],['axo','light',390,844],['performance','dark',430,932],['midnight','dark',844,390]]){
   await p.setViewportSize({width,height});
   await p.evaluate(({theme,scheme})=>WorkoutAppearance.apply({theme,scheme,textSize:115}),{theme,scheme});
   await fits();await shot(theme);await tap('tempo');await fits();await tap('execution');
  }
  await p.setViewportSize({width:390,height:844});await tap('rom','next');assert.equal(await pad.count(),0);
  await settings({advancedSetMeasures:true,effortScale:'rpe'});await field('weight',1).tap();
  assert.equal(await key('effort').innerText(),'RPE');assert.equal(await key('plus').count(),0);
  const rpeNext=await key('next').boundingBox();await tap('effort');await checkDone(rpeNext,false);assert.equal(await strip.getAttribute('aria-label'),'RPE rating');await tap('rate-8.5','effort');assert.match(await p.locator('.set-pad-effort-hint').innerText(),/8.5 of 10/);await tap('next','hide');await sync();assert.equal((await set(1)).effort.value,8.5);
  assert.equal((await set(1)).tempo,'3-0-X-0');
  await settings({advancedSetMeasures:false,effortEntry:'target'});
  await field('reps',2).tap();const numericDone=await key('next').boundingBox();await tap('effort');await checkDone(numericDone,false);assert.equal(await strip.getAttribute('aria-label'),'Target RPE rating');assert.equal(await key('unsure').count(),0);
  await tap('rate-7');assert.equal(await key('next').innerText(),'Done');await tap('next');await sync();
  assert.equal((await set(2)).effort,null);assert.equal((await set(2)).target_effort.value,7);
  await settings({effortEntry:'logged'});await action('minimize-editor').tap();
  await p.evaluate(()=>WorkoutPlanningUI.setView('templates'));
  await p.locator('[data-action="template-options"][data-id="test-template"]').tap();await action('edit-template').tap();
  await field('weight').tap();await tap('effort','rate-8','hide');await action('save-editor').tap();await sync();
  const planned=await p.evaluate(()=>WorkoutStore.getState().templates.find(t=>t.id==='test-template').exercises[0].sets[0]);
  assert.equal(planned.effort,null);assert.equal(planned.target_effort.value,8);
  await context.setOffline(true);await p.reload();await ready();await resume();
  await field('weight').tap();await tap('9','0','next','1','2','hide');await action('minimize-editor').tap();
  assert.equal((await set(0)).weight,90);assert.equal((await set(0)).reps,12);
  await p.reload();await ready();assert.equal((await set(0)).weight,90);
  await context.setOffline(false);await sync();assert.equal((await set(0)).reps,12);
  await resume();await settings({unitSystem:'imperial',rirEnabled:false,rpeEnabled:false});
  await field('weight').tap();assert.equal(await key('effort').count(),0);
  await tap('9','5','plus','hide');await sync();assert.equal((await set(0)).weight,45.359237);
  await action('minimize-editor').tap();
  await p.evaluate(()=>WorkoutStore.save('exercise',{id:'test-run',name:'Distance fixture',body_part:'Cardio',category:'Cardio',measurement:'distance_duration',notes:'',archived:false,version:0}));
  await resume();await action('add-exercises').tap();await p.locator('[data-search=picker]').fill('Distance fixture');
  await p.locator('[data-action=pick-exercise][data-id=test-run]').tap();await action('add-picked').tap();
  await field('distance').waitFor();await sync();
  await p.setViewportSize({width:320,height:568});
  await field('reps',2).tap();await fits();await tap('next');await fits();
  assert(await field('distance').evaluate(el=>document.activeElement===el.parentElement));
  assert(await p.locator('.active-workout').evaluate(el=>el.scrollTop>0));
  await tap('5','5','5','5');await centerTap(readout);
  assert.equal(await p.locator('.set-pad-readout.is-selected').textContent(),'5555');
  assert(await field('distance').evaluate(el=>document.activeElement===el.parentElement));
  await tap('2','.','9','plus');assert.equal(await field('distance').inputValue(),'3');
  await tap('next');assert(await key('.').isDisabled());
  await tap('1','8','0','0','plus','minus');await fits();await shot('last-set');
  await tap('next');assert.equal(await pad.count(),0);await sync();
  const run=await p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.id==='test-active').exercises.at(-1).sets[0]);
  assert.equal(run.distance,4.828032);assert.equal(run.duration,1800);
  fs.writeFileSync(out+'/results.json',JSON.stringify({passed:true,effortLayouts,wholeNumberGrid:true,effortColumnRetained:true,errors},null,2));assert.deepEqual(errors,[]);console.log('Set keypad passed. Immediate taps, caret, drag and reversal, typing, navigation, settings, advanced cues, target separation, themes, offline reload and sync.',out);
 }catch(e){await p?.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error('Evidence:',out);throw e;}
 finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
