/* Populated History/Exercises stay complete, readable and directly interactive. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const pw=require('playwright');
(async()=>{
 const engine=process.env.QA_ENGINE||'chromium',out=process.env.QA_OUT||'../evidence/list-navigation',dir=fs.mkdtempSync('/tmp/list-navigation-'),port=engine==='webkit'?18986:18985,base='http://127.0.0.1:'+port;fs.mkdirSync(out,{recursive:true});let browser;
 const server=spawn('python3',['-B','server.py','--port',String(port),'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
  browser=await pw[engine].launch({headless:true,executablePath:engine==='webkit'?(process.env.QA_WEBKIT_PATH):'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'en-AU',timezoneId:'Australia/Perth'}),p=await context.newPage(),errors=[],samples=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',scheme:'dark',anatomy:false,anatomyBackgroundLoad:false,discoverEnabled:false}))});
  await p.addInitScript(()=>{window.listTapTime=0;document.addEventListener('click',e=>{if(e.target.closest('.bottom-nav'))listTapTime=performance.now()},true)});
  const ready=()=>p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  await p.goto(base);await ready();await p.addStyleTag({content:':root{--safe-top:47px;--safe-bottom:34px}'});
  await p.evaluate(async()=>{
   const exercise=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell'),entries=[];
   for(let i=0;i<60;i++){
    const start=new Date(Date.UTC(2026,11,1)-i*86400000).toISOString();entries.push({kind:'session',entity:{id:'list-session-'+i,name:'List workout '+i,status:'completed',started_at:start,ended_at:new Date(Date.parse(start)+3600000).toISOString(),notes:'Preserve this history',version:0,exercises:[{id:'list-ex-'+i,exercise_id:exercise.id,name:exercise.name,body_part:exercise.body_part,category:exercise.category,measurement:exercise.measurement,notes:'',rest_seconds:90,sets:[{id:'list-set-'+i,type:'normal',weight:50+i,reps:10,completed:true,completed_at:start}]}]}});
   }
   // A newer unfinished exercise must not replace the last completed value.
   const latest=structuredClone(entries[0].entity);latest.id='list-unfinished';latest.started_at='2026-12-02T00:00:00Z';latest.ended_at='2026-12-02T01:00:00Z';latest.exercises[0].id='list-incomplete-ex';latest.exercises[0].sets=[{id:'list-incomplete-set',type:'normal',weight:999,reps:1,completed:false,completed_at:null}];entries.push({kind:'session',entity:latest});
   await WorkoutStore.saveBatch(entries);await WorkoutStore.sync();
  });await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','exercises','templates','weekly_plans'].map(k=>WorkoutStore.getState()[k]))),baseline=await records();let writes=0;
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes++});
  async function choose(tab){
   const b=await p.locator(`.bottom-nav [data-tab=${tab}]`).boundingBox();await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
   await p.waitForFunction(tab=>document.querySelector('.bottom-nav [aria-current=page]')?.dataset.tab===tab&&!WorkoutMotion.tabBusy(),tab);
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   samples.push({tab,paintMs:await p.evaluate(()=>performance.now()-listTapTime)});assert.equal(await p.locator('.tab-pager').count(),0);
  }
  for(const tab of ['history','exercises','history','exercises'])await choose(tab);
  assert.equal(await p.locator('.exercise-row').count(),await p.evaluate(()=>WorkoutStore.getState().exercises.filter(e=>!e.archived).length));
  const last=p.locator('.exercise-row').last(),lastId=await last.getAttribute('data-id'),lastName=await last.locator('strong').textContent();assert.equal(await p.getByRole('button').filter({hasText:lastName}).count(),1,'All list rows remain accessible');await last.scrollIntoViewIfNeeded();assert(await last.isVisible());await last.tap();await p.locator('#modal-root .sheet').waitFor();await p.locator('#modal-root [data-action=close-modal]').first().click();await p.locator('#modal-root .sheet').waitFor({state:'detached'});
  await p.getByRole('searchbox',{name:'Search exercises',exact:true}).fill('bench press');await p.waitForTimeout(180);const bench=p.locator('.exercise-row[data-id=ex-bench-press-barbell]');await bench.waitFor();await bench.scrollIntoViewIfNeeded();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.match(await bench.locator('.last-value').innerText(),/50.*10/);assert(!await bench.locator('.last-value').innerText().then(t=>t.includes('999')));
  await p.getByRole('searchbox',{name:'Search exercises',exact:true}).fill('');await p.waitForTimeout(180);assert.equal(await p.locator('.exercise-row').last().getAttribute('data-id'),lastId);
  await choose('history');assert.equal(await p.locator('.history-card').count(),61);
  const expected=await p.evaluate(()=>new Date('2026-12-01T00:00:00Z').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})+' · '+new Date('2026-12-01T00:00:00Z').toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}));assert.equal(await p.locator('[data-id=list-session-0] .history-date').innerText(),expected);
  const oldest=p.locator('.history-card-open[data-id=list-session-59]');await oldest.scrollIntoViewIfNeeded();await oldest.tap();await p.locator('#modal-root .sheet').waitFor();await p.locator('#modal-root [data-action=close-modal]').first().click();await p.locator('#modal-root .sheet').waitFor({state:'detached'});
  for(const [width,scheme] of [[320,'light'],[390,'dark'],[430,'light']]){
   await p.setViewportSize({width,height:844});await p.evaluate(scheme=>{const value={...WorkoutPreferences.get(),scheme,textSize:120};localStorage.setItem('workout.settings',JSON.stringify(value));WorkoutAppearance.apply(value)},scheme);
   await choose('exercises');await p.locator('.exercise-row').last().scrollIntoViewIfNeeded();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await choose('history');await p.locator('.history-card-open').last().scrollIntoViewIfNeeded();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await p.screenshot({path:out+`/history-${width}-${scheme}.png`});
  }
  // Playwright WebKit's offline reload fails identically on the baseline.
  // Verify its fresh online load followed by offline navigation; Chromium
  // additionally exercises a full reload while disconnected.
  if(engine==='webkit'){await p.reload();await ready();await context.setOffline(true)}else{await context.setOffline(true);await p.reload();await ready()}await choose('history');assert.equal(await p.locator('.history-card').count(),61);await choose('exercises');assert.equal(await records(),baseline);assert.equal(writes,0);assert.deepEqual(errors,[]);
  const result={passed:true,engine,samples,historyCards:61,recordsPreserved:true,offlineNavigation:true,offlineReload:engine==='chromium',apiWrites:writes,errors};fs.writeFileSync(out+'/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{server.kill();if(browser)await browser.close();fs.rmSync(dir,{recursive:true,force:true})}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
