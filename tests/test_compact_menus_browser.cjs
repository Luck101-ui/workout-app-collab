/* Compact menus, modal layering and equipment browsing with disposable records. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const pw=require('playwright');
(async()=>{
 const engine=process.env.QA_BROWSER||'chromium',tmp=fs.mkdtempSync('/tmp/compact-menus-'),out=process.env.QA_OUT||tmp,port=engine==='webkit'?18992:18991,base='http://127.0.0.1:'+port;
 fs.mkdirSync(out,{recursive:true});const server=spawn('python3',['-B','server.py','--port',String(port),'--db',tmp+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true}:{headless:true,executablePath:process.env.QA_WEBKIT_PATH});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce',timezoneId:'Australia/Perth'});p=await c.newPage();p.setDefaultTimeout(12000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({appComplexity:'detailed',navigationVersion:2,workspaceStart:'dashboard',anatomy:false,anatomyBackgroundLoad:false,scheme:'dark',theme:'graphite',motion:'reduce',advancedSetMeasures:true,rirEnabled:true,rpeEnabled:false,tempoEnabled:true,executionEnabled:true,warmupEnabled:true,dropEnabled:true,failureEnabled:true,dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout']}}));});
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  await p.goto(base);await ready();
  await p.evaluate(async()=>{
   const lib=WorkoutStore.getState().exercises.find(e=>e.measurement==='weight_reps');
   const sets=Array.from({length:4},(_,i)=>({id:'compact-set-'+i,type:i===0?'warmup':'normal',weight:20,reps:8,completed:false,effort:i===0?{scale:'rir',value:1}:null,target_effort:null,tempo:i===0?'2-0-1-0':null,execution_focus:null}));
   await WorkoutStore.save('session',{id:'compact-session',name:'Morning Workout',status:'active',notes:'',started_at:new Date().toISOString(),ended_at:null,exercises:[{id:'compact-ex',exercise_id:lib.id,name:lib.name,body_part:lib.body_part,category:lib.category,measurement:lib.measurement,notes:'',rest_seconds:90,sets}]});
   for(let g=0;g<2;g++)await WorkoutStore.save('gym',{id:'compact-gym-'+g,name:g?'Travel Gym':'Revo Innaloo',notes:'',archived:false,version:0});
   for(let i=0;i<40;i++)await WorkoutStore.save('equipment',{id:'compact-equipment-'+i,name:(i<20?'Revo Innaloo':'Travel Gym')+' • Machine '+String(i).padStart(2,'0'),label:'Machine '+String(i).padStart(2,'0'),gym_id:'compact-gym-'+(i<20?0:1),adjustments:[{id:'seat',label:'Seat position',unit:'position'},{id:'back',label:'Backrest position',unit:'position'}],notes:'',archived:false,version:0});
   await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,equipment:WorkoutStore.getState().equipment,gyms:WorkoutStore.getState().gyms})),before=await records();
  await p.locator('[data-action=resume]').first().click();
  const set=p.locator('[data-set-entry=compact-set-0] .set-number'),card=p.locator('.quick-card');
  let menuLayouts=0,equipmentLayouts=0;
  for(const theme of ['graphite','midnight','performance','typewriter','axo'])for(const scheme of ['dark','light'])for(const width of [320,390]){
   await p.setViewportSize({width,height:844});await p.evaluate(({theme,scheme})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme,scheme,textSize:135}),{theme,scheme});
   await set.click();assert.equal(await card.getAttribute('aria-label'),'Set 1 options');assert.equal(await card.locator('[data-action=delete-set]').count(),0);assert.equal(await card.locator('.set-type-choice').count(),3);
   assert.deepEqual(await card.locator('.set-detail-control').allTextContents(),['RIR','Tempo','Execution']);assert.equal(await card.locator('details,[data-action=mapping-workout]').count(),0);assert.deepEqual(await card.locator('.set-type-choice b').allTextContents(),['W','D','F']);
   assert.equal(await card.locator('[data-type=warmup]').getAttribute('aria-pressed'),'true');assert.equal(await card.locator('[data-type=warmup] .icon').count(),1);
   const box=await card.evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height,border:s.borderTopWidth,overflow:e.scrollWidth>e.clientWidth+1};});
   assert(box.width<=203&&box.x>=11&&box.right<=width-11&&box.y>=11&&box.bottom<=833&&!box.overflow,JSON.stringify({theme,scheme,width,box}));assert.equal(box.border,'0px');assert(box.height<470);
   const options=await card.locator('.set-detail-control').evaluateAll(items=>items.map(e=>e.getBoundingClientRect()));
   assert(options.every((r,i)=>!i||r.top>options[i-1].bottom));
   for(const b of await card.locator('.set-type-choice,.set-detail-control').all())assert((await b.boundingBox()).height>=44);
   await card.locator('button').first().focus();await p.keyboard.press('Shift+Tab');assert.equal(await p.evaluate(()=>document.activeElement.dataset.action),'equipment-setup');await p.keyboard.press('Tab');assert(await card.locator('button').first().evaluate(e=>e===document.activeElement));
   await p.keyboard.press('Escape');assert(await set.evaluate(e=>e===document.activeElement));menuLayouts++;
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme:'graphite',scheme:'dark',textSize:100}));
  await set.click();await p.screenshot({path:out+'/'+engine+'-set-menu.png'});
  const scrim=await p.locator('.quick-backdrop').evaluate(e=>getComputedStyle(e).backgroundColor);assert.equal(scrim,'rgba(0, 0, 0, 0.48)');
  const dock=p.locator('.quick-backdrop .set-pad-dock'),press=async(...keys)=>{for(const k of keys)await dock.locator('[data-key="'+k+'"]').tap();};
  for(const action of ['effort','tempo','execution']){
   await card.locator('[data-action=set-'+action+']').click();
   assert(await dock.locator('[data-mode='+action+']').count());
   assert.equal(await p.locator('#modal-root .modal-backdrop').count(),1);
   assert.equal(await p.locator('#modal-root .modal-backdrop').evaluate(e=>getComputedStyle(e).backgroundColor),scrim);
   const box=await card.boundingBox();assert(box.y+box.height+8<=(await dock.boundingBox()).y);
   if(action==='effort')await p.screenshot({path:out+'/'+engine+'-set-rir.png'});
   await p.keyboard.press('Escape');assert(await card.isVisible());assert.equal(await dock.count(),0);
  }
  for(const [width,height] of [[320,568],[844,390],[568,320],[390,844]]){
   await p.setViewportSize({width,height});
   await card.locator('[data-action=set-effort]').tap();
   const r=await card.boundingBox(),k=await dock.boundingBox();
   assert(r.y>=10&&r.y+r.height<=k.y&&k.y+k.height<=height+1,JSON.stringify({r,k}));
   assert(await card.locator('[data-action=set-effort]').getAttribute('aria-expanded')==='true');
   await press('tempo');assert.equal(await card.locator('[aria-expanded=true]').getAttribute('data-action'),'set-tempo');
   await press('execution');assert.equal(await card.locator('[aria-expanded=true]').getAttribute('data-action'),'set-execution');
   await p.keyboard.press('Escape');
  }
  // Native top-layer dialogs and custom sheets share one active veil, in opening order.
  await p.evaluate(()=>{const first=document.createElement('dialog');first.id='basic-chart-dialog';first.innerHTML='<button>Test chart</button>';document.body.append(first);first.showModal();const second=document.createElement('dialog');second.className='alpha-dialog';second.dataset.testOverlay='';second.innerHTML='<button>Test nested dialog</button>';document.body.prepend(second);second.showModal();});
  await p.waitForFunction(()=>document.querySelector('.quick-backdrop').hasAttribute('data-modal-covered')&&document.querySelector('#basic-chart-dialog').hasAttribute('data-modal-covered'));
  assert.equal(await p.locator('.quick-backdrop').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  assert.equal(await p.locator('#basic-chart-dialog').evaluate(e=>getComputedStyle(e,'::backdrop').backgroundColor),'rgba(0, 0, 0, 0)');
  assert.equal(await p.locator('[data-test-overlay]').evaluate(e=>getComputedStyle(e,'::backdrop').backgroundColor),scrim);
  assert.equal(await p.locator('#basic-chart-dialog').evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');
  assert.equal(await p.locator('[data-test-overlay]').evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');
  await p.locator('[data-test-overlay]').evaluate(e=>{e.close();e.remove();});await p.waitForFunction(()=>!document.querySelector('#basic-chart-dialog').hasAttribute('data-modal-covered'));
  await p.locator('#basic-chart-dialog').evaluate(e=>{e.close();e.remove();});await p.waitForFunction(()=>!document.querySelector('.quick-backdrop').hasAttribute('data-modal-covered'));
  await p.mouse.click(2,2);assert.equal(await card.count(),0);assert(await set.evaluate(e=>e===document.activeElement));
  await p.locator('[data-action=exercise-options]').first().click();assert.equal(await card.evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');await p.screenshot({path:out+'/'+engine+'-exercise-menu.png'});await p.keyboard.press('Escape');
  await set.click();await card.locator('[data-action=equipment-setup]').click();await p.locator('#equipment-search').waitFor();
  for(const scheme of ['dark','light'])for(const width of [320,390,430,960])for(const textSize of [100,135]){
   await p.setViewportSize({width,height:844});await p.evaluate(({scheme,textSize})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme:'graphite',scheme,textSize}),{scheme,textSize});
   const layout=await p.locator('.equipment-setup-sheet').evaluate(e=>{const list=e.querySelector('.equipment-results'),search=e.querySelector('#equipment-search'),footer=e.querySelector('.equipment-picker-actions'),r=list.getBoundingClientRect(),s=search.getBoundingClientRect(),f=footer.getBoundingClientRect(),b=e.getBoundingClientRect();return {list:r.height,search:s.bottom,listTop:r.top,listBottom:r.bottom,footer:f.top,footerBottom:f.bottom,sheetBottom:b.bottom,border:getComputedStyle(list).borderTopWidth,overflow:e.scrollWidth>e.clientWidth+1,scrolls:list.scrollHeight>list.clientHeight};});
   assert(layout.list>300&&layout.listTop>=layout.search&&layout.listBottom<=layout.footer+1&&layout.footerBottom<=layout.sheetBottom&&!layout.overflow&&layout.scrolls,JSON.stringify({scheme,width,textSize,layout}));assert.equal(layout.border,'0px');equipmentLayouts++;
  }
  for(const height of [340,480,600]){
   await p.setViewportSize({width:390,height});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme:'graphite',scheme:'dark',textSize:135}));
   await p.locator('[data-action=equipment-new]').scrollIntoViewIfNeeded();const b=await p.locator('[data-action=equipment-new]').boundingBox();assert(b.y>=0&&b.y+b.height<=height+1);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));equipmentLayouts++;
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme:'graphite',scheme:'dark',textSize:100}));
  await p.screenshot({path:out+'/'+engine+'-equipment.png'});
  const search=p.locator('#equipment-search'),node=await search.elementHandle();await search.fill('Travel');assert.equal(await p.locator('.equipment-option').count(),20);assert(await node.evaluate(e=>e.isConnected&&e===document.activeElement));
  await search.fill('no match');assert.equal(await p.locator('.equipment-option').count(),0);assert(await p.locator('.equipment-empty').isVisible());await search.fill('Machine 01');await search.press('ArrowDown');await search.press('Enter');
  assert.equal(await p.locator('[data-setup-value]').count(),2);await p.locator('[data-setup-value="0"]').fill('4');
  // Browsing a different machine hides settings without overwriting the draft or moving Search.
  await search.focus();await search.fill('Machine 01');assert(await p.locator('.equipment-settings').evaluate(e=>e.hidden));await search.press('ArrowDown');await search.press('Enter');
  assert.equal(await p.locator('[data-setup-value="0"]').inputValue(),'4');await search.fill('New bench');await p.locator('[data-action=equipment-new]').click();assert(await p.locator('#equipment-profile-form').isVisible());await p.locator('[data-action=equipment-profile-cancel]').click();assert.equal(await p.locator('[data-setup-value="0"]').inputValue(),'4');
  await p.keyboard.press('Escape');assert.equal(await records(),before);
  // Saving each secondary control changes only its invoking set, retaining the others.
  const second=p.locator('[data-set-entry=compact-set-1] .set-number');
  await second.click();
  await card.locator('[data-action=set-effort]').tap();await press('rate-2','half','next');
  assert.match(await card.locator('[data-action=set-effort]').getAttribute('title'),/2.5/);
  await card.locator('[data-action=set-tempo]').tap();await press('up0','up1','explode','next');
  await card.locator('[data-action=set-execution]').tap();await press('rom','full','next');
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>WorkoutStore.getState().sessions.find(s=>s.id==='compact-session').exercises[0].sets[1].execution_focus?.range==='full');
  const edited=await p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.id==='compact-session').exercises[0].sets);
  assert.equal(edited[1].effort.value,2.5);assert.equal(edited[1].tempo,'3-1-X-0');assert.equal(edited[1].execution_focus.range,'full');assert.equal(edited[0].effort.value,1);assert.equal(edited[0].tempo,'2-0-1-0');assert.equal(edited[0].execution_focus,null);
  // Selection is still functional and scoped to the invoking set.
  await set.click();await card.locator('[data-type=drop]').click();await p.waitForFunction(()=>WorkoutStore.getState().sessions.find(s=>s.id==='compact-session').exercises[0].sets[0].type==='drop');
  assert.equal(await set.innerText(),'D');
  for(const type of ['drop','warmup','failure']){
   if(type!=='drop'){await set.tap();await card.locator('[data-type='+type+']').tap();}
   await set.tap();await card.locator('[data-type='+type+'][aria-pressed=true]').tap();
   await p.waitForFunction(()=>document.querySelector('[data-set-entry=compact-set-0] .set-number').innerText==='1');
  }
  // Existing swipe deletion remains available; keyboard Delete replaces the menu entry.
  const row=p.locator('[data-set-entry=compact-set-3] [data-swipe-set]');await row.scrollIntoViewIfNeeded();let b=await row.boundingBox(),x=b.x+b.width*.6,y=b.y+b.height/2;
  if(engine==='chromium'){
   const touch=await c.newCDPSession(p);await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   for(let i=1;i<=8;i++){await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-65*i/8,y}]});await p.waitForTimeout(20);}
   await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-65,y,{steps:8});await p.mouse.up();}
  assert(await row.locator('.set-swipe-delete').isVisible());await row.locator('.set-swipe-delete').click();await p.waitForFunction(()=>!WorkoutStore.getState().sessions.find(s=>s.id==='compact-session').exercises[0].sets.some(s=>s.id==='compact-set-3'));
  await c.setOffline(true);await p.locator('[data-set-entry=compact-set-2] .set-number').focus();await p.keyboard.press('Delete');await p.waitForFunction(()=>!WorkoutStore.getState().sessions.find(s=>s.id==='compact-session').exercises[0].sets.some(s=>s.id==='compact-set-2'));
  if(engine==='chromium'){await p.reload();await ready();await p.locator('[data-action=resume]').first().click();assert.equal(await p.locator('.set-entry').count(),2);await set.click();assert.deepEqual(await card.locator('.set-detail-control').allTextContents(),['RIR','Tempo','Execution']);await p.keyboard.press('Escape');}
  const remaining=await p.evaluate(()=>WorkoutStore.getState().sessions.find(s=>s.id==='compact-session').exercises[0].sets);assert.equal(remaining[0].tempo,'2-0-1-0');assert.equal(remaining[0].effort.value,1);assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/'+engine+'-results.json',JSON.stringify({passed:true,menuLayouts,equipmentLayouts,offlineReload:engine==='chromium',errors},null,2));console.log('PASS '+engine+': '+menuLayouts+' menu and '+equipmentLayouts+' equipment layouts; scope, focus, one scrim, search, draft cancellation, swipe/keyboard deletion and offline records.');
 }catch(e){if(p){await p.screenshot({path:out+'/'+engine+'-failure.png'}).catch(()=>{});fs.writeFileSync(out+'/'+engine+'-failure.txt',await p.locator('body').innerText().catch(()=>''));}throw e;}finally{await browser?.close();server.kill();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
