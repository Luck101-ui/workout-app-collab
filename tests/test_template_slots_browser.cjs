const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.QA_OUT||fs.mkdtempSync('/tmp/template-slots-evidence-');fs.mkdirSync(out,{recursive:true});
 const dir=fs.mkdtempSync('/tmp/template-slots-'),base='http://127.0.0.1:18963',server=spawn('python3',['-B','server.py','--port','18963','--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});p=await c.newPage();p.setDefaultTimeout(15000);const errors=[],layouts=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,templates:true,theme:'graphite',scheme:'dark',motion:'reduce',anatomyBackgroundLoad:false,dashboard:{version:1,starterPresetsVersion:1,modules:['start-workout','template-chooser']}}));});
  const boot=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&document.querySelector('.dashboard-template-chooser'));
  await p.goto(base);await boot();const widget=p.locator('.dashboard-template-chooser'),slots=widget.locator('.dashboard-template-empty'),saved=widget.locator('[data-action=template-preview]'),close=()=>p.locator('#modal-root [data-action=close-modal]').first().click();
  const count=async(n)=>{await p.waitForFunction(n=>document.querySelector('.dashboard-template-chooser')&&document.querySelectorAll('.dashboard-template-chooser [data-action=template-preview]').length===Math.min(n,4)&&document.querySelectorAll('.dashboard-template-empty').length===Math.max(0,4-n),n);assert.equal(await saved.count(),Math.min(n,4));assert.equal(await widget.locator('.dashboard-template-option').count(),4);assert.equal(await widget.locator('[data-action=quick-templates]').count(),n>4?1:0);};
  const add=async(id,name,archived=false)=>p.evaluate(async({id,name,archived})=>{await WorkoutStore.save('template',{id,name,folder:'',notes:'Fixture',archived,pinned:id==='slot-2',version:0,exercises:[]});await WorkoutStore.sync();},{id,name,archived});
  await add('archived','Archived template',true);await count(0);
  for(let n=1;n<=5;n++){await add('slot-'+n,'Foundation '+String.fromCharCode(64+n));await count(n);}
  assert.equal(await saved.first().getAttribute('data-id'),'slot-2');
  await widget.locator('[data-action=quick-templates]').click();await p.locator('.template-chooser').waitFor();assert.equal(await p.locator('.template-chooser .template-card').count(),5);await close();
  await saved.first().click();await p.getByRole('heading',{name:'Foundation B',exact:true}).waitFor();await close();
  await p.evaluate(async()=>{for(const t of WorkoutStore.getState().templates.filter(t=>['slot-4','slot-5'].includes(t.id)))await WorkoutStore.save('template',{...structuredClone(t),archived:true});await WorkoutStore.save('session',{id:'kept-workout',name:'Ongoing workout',status:'active',started_at:new Date().toISOString(),ended_at:null,notes:'',template_id:null,exercises:[],version:0});await WorkoutStore.sync();});await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);await count(3);
  const record=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),templates=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().templates));
  await slots.first().click();await p.locator('#template-form').waitFor();assert.equal(await p.locator('.library-browser').count(),0);await close();assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().templates)),templates);await count(3);
  await p.screenshot({path:out+'/three-templates-dark.png'});
  await p.evaluate(async()=>{const t=WorkoutStore.getState().templates.find(t=>t.id==='slot-3');await WorkoutStore.save('template',{...structuredClone(t),archived:true});await WorkoutStore.sync();});await count(2);
  for(const width of [320,390,430,960])for(const scheme of ['dark','light'])for(const textSize of [100,120]){
   await p.setViewportSize({width,height:844});await p.evaluate(options=>WorkoutAppearance.apply({...WorkoutPreferences.get(),...options}),{scheme,textSize});
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
   const geometry=await widget.evaluate(e=>{const card=e.closest('[data-dashboard-module]'),rows=[...e.querySelectorAll('.dashboard-template-option')];return{overflow:document.documentElement.scrollWidth>innerWidth+1,cardOverflow:card.scrollHeight>card.clientHeight+1,rows:rows.map(row=>({height:row.getBoundingClientRect().height,width:row.clientWidth,scrollWidth:row.scrollWidth,overflow:row.scrollWidth>row.clientWidth+1})),empty:[...e.querySelectorAll('.dashboard-template-empty')].map(row=>({border:getComputedStyle(row).borderStyle,text:row.textContent.trim()}))};});
   assert(!geometry.overflow&&!geometry.cardOverflow,JSON.stringify({width,scheme,textSize,geometry}));assert(geometry.rows.every(row=>row.height>=44&&!row.overflow),JSON.stringify({width,scheme,textSize,geometry}));assert(geometry.empty.every(row=>row.border==='dashed'&&row.text==='Create template'));layouts.push({width,scheme,textSize});
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'light',textSize:100}));await p.screenshot({path:out+'/two-templates-light.png'});
  // Either empty row supports keyboard creation, and no active workout changes.
  await slots.last().focus();await p.keyboard.press('Enter');await p.locator('#template-form [name=name]').fill('Personal template');await p.locator('#template-form [type=submit]').click();await p.locator('.editor').waitFor();await p.locator('[data-action=save-editor]').click();await count(3);
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);await c.setOffline(true);
  await slots.first().click();await p.locator('#template-form [name=name]').fill('Offline template');await p.locator('#template-form [type=submit]').click();await p.locator('.editor').waitFor();await p.locator('[data-action=save-editor]').click();await count(4);
  await p.reload();await boot();await count(4);assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),record);assert(await p.evaluate(()=>WorkoutStore.getState().templates.some(t=>t.name==='Offline template')));
  assert.deepEqual(errors,[]);const evidence={passed:true,templateCounts:[0,1,2,3,4,5],layouts:layouts.length,cancelNoWrite:true,keyboardCreation:true,offlineCreation:true,activeWorkoutPreserved:true,archivedExcluded:true,pinnedFirst:true,pageErrors:errors};fs.writeFileSync(out+'/verification.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence));
 }catch(e){if(p)await p.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{server.kill();await browser?.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
