/* History preview boundaries, readable truncation, and the shared floating Resume pill. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/history-preview-'),out=process.env.QA_OUT||dir,port=process.env.QA_PORT||'18993',base='http://127.0.0.1:'+port;
 fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port',port,'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',timezoneId:'Australia/Perth',locale:'en-AU'}),p=await ctx.newPage(),errors=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await ctx.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,appComplexity:'detailed',workspaceStart:'dashboard',coreDashboard:true,historyEnabled:true,anatomyBackgroundLoad:false,scheme:'light',theme:'graphite',motion:'reduce'}));});
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  const tab=key=>p.locator(`[data-action="tab"][data-tab="${key}"]`).click();
  await p.goto(base);await ready();
  const longName='Single Arm Overhead Tricep Extension (Dumbbell) <QA>';
  await p.evaluate(async longName=>{
   const exercise=(n,i,completed=true)=>({id:`ex-${n}-${i}`,exercise_id:'ex-back-extension',name:i===0?longName:['Leg Press','Back Extension','Hip Adduction (Machine)','Calf Raise'][i-1]||'Unfinished exercise',body_part:'Back',category:'Machine',measurement:'weight_reps',notes:'',rest_seconds:0,superset_id:null,sets:[...(i===0&&completed?[{id:`warmup-${n}`,type:'warmup',weight:5,reps:8,completed:true,completed_at:'2026-12-15T08:00:00Z'}]:[]),{id:`set-${n}-${i}`,type:'normal',weight:20,reps:10,completed,completed_at:completed?'2026-12-15T08:00:00Z':null}]});
   for(let n=0;n<=5;n++)await WorkoutStore.save('session',{id:'preview-'+n,name:n===5?'Evening Workout':n===2?'Afternoon Workout':'Workout '+n,notes:'Preserve my notes',status:'completed',started_at:`2026-12-${10+n}T07:15:00Z`,ended_at:`2026-12-${10+n}T08:35:00Z`,exercises:[...Array.from({length:n},(_,i)=>exercise(n,i)),exercise(n,99,false)]});
   const detail=structuredClone(WorkoutStore.getState().sessions.find(s=>s.id==='preview-5'));
   detail.exercises[0].setup={equipment_id:'qa-bench',equipment_name:'Revo Innaloo · Adjustable Bench <QA>',confirmed:true,adjustments:[{id:'backrest',label:'Backrest position',unit:'position',value:5},{id:'seat',label:'Seat position',unit:'position',value:2}],execution:{style:'unspecified'},mapping_policy:'default'};
   detail.exercises[0].notes='Strict control <QA>';detail.exercises[0].sets[1].effort={scale:'rir',value:2.5};detail.exercises[0].sets[1].execution_focus={control:'strict',note:'Keep stable <QA>'};detail.exercises[0].sets[1].tempo='3-0-1-0';
   for(const [index,measurement] of [[1,'duration'],[2,'distance_duration'],[3,'reps'],[4,'assisted_bodyweight']]){const e=detail.exercises[index];e.measurement=measurement;e.sets[0].duration=90;e.sets[0].distance=1.5;}
   await WorkoutStore.save('session',detail);
   await WorkoutStore.save('session',{id:'preview-active',name:'Active workout',notes:'Keep this draft',status:'active',started_at:new Date(Date.now()-917000).toISOString(),ended_at:null,exercises:[exercise('active',0,false)]});
   await WorkoutStore.sync();
  },longName);
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));
  await tab('history');
  for(let n=0;n<=5;n++){
   const card=p.locator(`[data-action="open-session"][data-id="preview-${n}"]`);
   assert.equal(await card.locator('.history-exercise').count(),Math.min(n,3));
   assert.equal(await card.locator('.history-more').count(),n>3?1:0);
   if(n>3)assert.equal(await card.locator('.history-more').innerText(),`+${n-3} more exercise${n===4?'':'s'}`);
   assert.match(await card.locator('.history-metrics').innerText(),new RegExp(`${n} working set${n===1?'':'s'}`));
   assert(!/kg|reps|Volume/.test(await card.locator('.history-metrics').innerText()));
   if(n)assert.equal(await card.locator('.set-count').first().innerText(),'2 ×');
  }
  assert.equal(await p.locator('button button').count(),0);
  const card=p.locator('[data-action="open-session"][data-id="preview-5"]');
  assert.equal(await card.locator('.history-exercise-name').first().getAttribute('title'),longName);
  const layouts=[];
  for(const scheme of ['light','dark'])for(const textSize of [100,120])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});
   await p.evaluate(({scheme,textSize})=>{WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize});document.documentElement.style.setProperty('--safe-bottom','34px');scrollTo(0,document.documentElement.scrollHeight);},{scheme,textSize});
   const g=await p.evaluate(()=>{
    const rect=e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    const names=[...document.querySelectorAll('.history-exercise-name')],last=[...document.querySelectorAll('.history-menu-card')].at(-1),menu=document.querySelector('.history-menu-card>[data-action=history-options]');
    return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,nav:rect(document.querySelector('.bottom-nav')),button:rect(document.querySelector('.active-bar')),last:rect(last),menu:rect(menu),menuBackground:getComputedStyle(menu).backgroundColor,oneLine:names.every(e=>e.getBoundingClientRect().height<=parseFloat(getComputedStyle(e).lineHeight)+1),ellipsis:names.every(e=>getComputedStyle(e).textOverflow==='ellipsis'),firstTruncated:names[0].scrollWidth>names[0].clientWidth};
   });
   assert(!g.overflow,JSON.stringify(g));assert(g.oneLine&&g.ellipsis);if(width<=430)assert(g.firstTruncated);
   assert(g.menu.width>=44&&g.menu.height>=44);assert.equal(g.menuBackground,'rgba(0, 0, 0, 0)');
   assert(g.button.height>=48&&g.button.x>=12&&g.button.right<=width-12);
   assert(g.button.width<190&&g.button.bottom<=g.nav.y-10);assert(g.last.bottom<=g.button.y,JSON.stringify(g));
   layouts.push({scheme,textSize,...g});
  }
  await p.setViewportSize({width:390,height:844});
  await p.evaluate(()=>{WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'light',textSize:100});document.documentElement.style.setProperty('--safe-bottom','0px');scrollTo(0,0);});
  const capture=async name=>{const paint=await p.addStyleTag({content:'.bottom-nav{backdrop-filter:none!important}'});try{await p.screenshot({path:out+'/'+name});}finally{await paint.evaluate(el=>el.remove());}};
  await capture('history-light.png');
  await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'dark',textSize:100}));
  await capture('history-dark.png');
  await card.click();await p.locator('.history-summary-exercise').first().waitFor();
  assert.equal(await p.locator('.history-summary-exercise').count(),5);
  assert.equal(await p.locator('.history-exercise-heading h3').first().innerText(),longName);
  assert.match(await p.locator('#modal-root').innerText(),/kg/);
  assert.equal(await p.locator('#modal-root input').count(),0);
  const summary=p.locator('.history-summary-sheet'),detailCards=summary.locator('.history-summary-exercise'),setup=summary.locator('.history-setup');
  assert.equal(await summary.locator('.history-set-marker.warmup').innerText(),'W');
  assert.equal(await summary.locator('.history-set-marker.warmup').getAttribute('aria-label'),'Warm-up');
  assert(await detailCards.evaluateAll(cards=>cards.every(el=>getComputedStyle(el).borderTopWidth==='0px')));
  assert(await summary.locator('.history-summary-stats>div').evaluateAll(rows=>rows.every(el=>getComputedStyle(el).borderLeftWidth==='0px')));
  assert.equal(await summary.locator('.history-summary-set').count(),6);
  assert.match(await detailCards.first().locator('.history-exercise-note').innerText(),/Exercise note.*Strict control <QA>/);
  assert.match(await detailCards.first().locator('.history-set-annotation').innerText(),/Set details.*Strict control.*Keep stable <QA>.*Tempo 3-0-1-0/);
  assert.match(await summary.locator('.history-workout-note').innerText(),/Workout note.*Preserve my notes/);
  assert.equal(await setup.getAttribute('open'),null);assert(!await setup.locator('p').isVisible());
  await setup.locator('summary').focus();await p.keyboard.press('Enter');assert(await setup.locator('p').isVisible());assert.match(await setup.locator('p').innerText(),/Backrest position 5.*Seat position 2.*Revo Innaloo/);
  await capture('workout-setup-expanded.png');await p.keyboard.press('Enter');assert(!await setup.locator('p').isVisible());
  const expectedHeaders=[['Set','Weight','Reps','Effort'],['Set','Time'],['Set','Distance','Time'],['Set','Reps'],['Set','Assistance','Reps']];
  for(let i=0;i<5;i++)assert.deepEqual(await detailCards.nth(i).locator('thead th').allTextContents(),expectedHeaders[i]);
  assert.deepEqual(await detailCards.nth(1).locator('tbody td').allTextContents(),['1:30']);assert.deepEqual(await detailCards.nth(2).locator('tbody td').allTextContents(),['1.5 km','1:30']);assert.deepEqual(await detailCards.nth(3).locator('tbody td').allTextContents(),['10']);
  await p.evaluate(()=>document.activeElement?.blur());
  const detailLayouts=[];
  for(const scheme of ['light','dark'])for(const textSize of [100,120])for(const width of [320,390,430,960]){
   await p.setViewportSize({width,height:844});await p.evaluate(({scheme,textSize})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize}),{scheme,textSize});
   const shape=await summary.evaluate(el=>{const body=el.querySelector('.sheet-content'),label=el.querySelector('.history-set-marker.warmup'),meta=el.querySelector('.history-setup>summary'),r=meta.getBoundingClientRect();return {width:innerWidth,sheetFits:el.scrollWidth<=el.clientWidth+1,contentFits:body.scrollWidth<=body.clientWidth+1,tablesFit:[...el.querySelectorAll('table')].every(t=>t.scrollWidth<=t.clientWidth+1),warmupFits:label.getBoundingClientRect().width<=label.closest('th').clientWidth&&label.scrollWidth<=label.clientWidth,setupHeight:r.height,card:getComputedStyle(el.querySelector('.history-summary-exercise')).backgroundColor,canvas:getComputedStyle(body).backgroundColor,statTiles:[...el.querySelectorAll('.history-summary-stats>div')].map(t=>getComputedStyle(t).backgroundColor)};});
   assert(shape.sheetFits&&shape.contentFits&&shape.tablesFit&&shape.warmupFits,JSON.stringify(shape));assert(shape.setupHeight>=44);assert(shape.statTiles.every(c=>c==='rgba(0, 0, 0, 0)'));if(scheme==='light'){assert.equal(shape.card,'rgb(255, 255, 255)');assert.equal(shape.canvas,'rgb(245, 245, 245)');}
   await summary.locator('.sheet-content').evaluate(el=>el.scrollTop=el.scrollHeight);assert(await summary.locator('.sheet-grabber[data-action="close-modal"]').isVisible());await summary.locator('.sheet-content').evaluate(el=>el.scrollTop=0);
   if(width===390)await capture(`workout-detail-${scheme}-${textSize}.png`);detailLayouts.push({scheme,textSize,...shape});
  }
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),records);
  await p.locator('#modal-root [data-action="close-modal"]').last().click();
  await p.locator('.history-menu-card [data-action="history-options"]').first().click();
  assert(await p.locator('[data-action="history-edit"]').isVisible());
  await p.locator('#modal-root [data-action="close-modal"]').last().click();
  const resume=p.locator('.active-bar');await resume.focus();await p.keyboard.press('Enter');await p.locator('.editor').waitFor();
  assert.equal(await p.locator('.history-resume-dock').count(),0);
  await p.locator('[data-action="minimize-editor"]').click();await resume.waitFor();
  const previous=await resume.locator('[data-elapsed]').innerText();
  await p.waitForFunction(value=>document.querySelector('.active-bar [data-elapsed]').textContent!==value,previous);
  await tab('exercises');assert.equal(await p.locator('.history-resume-dock').count(),0);assert(await p.locator('.active-bar').isVisible());
  await ctx.setOffline(true);await p.reload();await ready();await tab('history');
  await card.tap();assert.equal(await p.locator('.history-summary-exercise').count(),5);await p.locator('#modal-root [data-action="close-modal"]').last().click();
  await resume.tap();await p.locator('.editor').waitFor();await p.locator('[data-action="minimize-editor"]').click();
  assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),records);
  assert.deepEqual(errors,[]);
  const report={passed:true,layouts:layouts.length,detailLayouts:detailLayouts.length,setupKeyboard:true,allMeasurementColumns:true,visibleSetsAndNotes:true,readOnly:true,checks:'0–5 completed exercises; unfinished rows excluded; correct singular/plural remainder; warm-up labels; full detail and volume; read-only actions; options; 320–960px/light-dark/100–120%/safe-area geometry; keyboard and touch resume; live timer; other tabs; offline reload; unchanged session records',geometry:layouts};
  fs.writeFileSync(out+'/results.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({...report,geometry:undefined}));
 }finally{server.kill();if(browser)await Promise.race([browser.close(),new Promise(r=>setTimeout(r,5000))]);}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
