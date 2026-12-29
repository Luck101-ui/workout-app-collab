/* Grouped period selectors, native totals controls and unchanged records. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const pw=require('playwright');
(async()=>{
 const engine=process.env.QA_ENGINE||'chromium',dir=fs.mkdtempSync('/tmp/widget-periods-'),out=process.env.QA_OUT||dir,port=engine==='webkit'?18912:18911;fs.mkdirSync(out,{recursive:true});
 const server=spawn('python3',['-B','server.py','--port',String(port),'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser,p;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(`http://127.0.0.1:${port}/api/health`)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true}:{headless:true,executablePath:process.env.QA_WEBKIT_PATH});
  const c=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Australia/Perth',hasTouch:true,reducedMotion:'reduce'});p=await c.newPage();p.setDefaultTimeout(15000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   const NativeDate=Date,now=+new NativeDate('2026-12-19T12:00:00+08:00');window.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}};
   if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,coreAnalytics:true,templates:true,anatomy:false,anatomyBackgroundLoad:false,theme:'default',scheme:'dark',dashboard:{version:1,modules:['core-overview','weekly-workouts','muscle-distribution','muscle-volume-bars','effort-profile','bodyweight-trend','lift-progression'],starterPresetsVersion:1,focusPresetsVersion:1,widgetSettings:{basic:{days:30,weeklyMax:20},'lift-progression':{exerciseId:'ex-bench-press-barbell',range:'all'},'bodyweight-trend':{range:'90'}}}}));
  });
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&!document.getElementById('app-launch'));
  await p.goto(`http://127.0.0.1:${port}`);await ready();
  await p.evaluate(async()=>{
   const lib=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');
   for(const [i,day] of ['2024-06-01','2025-01-01','2025-12-31','2026-01-01','2026-11-01','2026-11-30','2026-12-10','2026-12-14','2026-12-19'].entries()){
    const start=new Date(day+'T10:00:00'),end=new Date(+start+3600000),set={id:'set-'+i,type:'normal',weight:50+i,reps:5,distance:null,duration:null,completed:true,completed_at:end.toISOString(),effort:{scale:'rir',value:2}};
    await WorkoutStore.save('session',{id:'period-'+i,name:'Period test '+i,notes:'',template_id:null,status:'completed',started_at:start.toISOString(),ended_at:end.toISOString(),exercises:[{id:'instance-'+i,exercise_id:lib.id,name:lib.name,body_part:lib.body_part,category:lib.category,measurement:'weight_reps',notes:'',rest_seconds:90,superset_id:null,sets:[set]}]});
   }await WorkoutStore.sync();
  });await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=()=>p.evaluate(()=>JSON.stringify({sessions:WorkoutStore.getState().sessions,weights:WorkoutStore.getState().bodyweights,pending:WorkoutStore.getState().pending})),before=await records(),writes=[];
  p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes.push(r.method());});
  const total=()=>p.locator('#app .basic-overview [data-basic-period]'),close=()=>p.locator('#modal-root [data-action=close-modal]').last().click();
  const groups=[['Rolling',['7 days','30 days','90 days','1 year','All time']],['Calendar',['Last week','Last month','Last year','All time']]];
  const menu=async loc=>assert.deepEqual(await loc.locator('optgroup').evaluateAll(es=>es.map(e=>[e.label,[...e.children].map(o=>o.textContent)])),groups);
  assert.equal(await p.locator('[data-basic-settings=weekly],[data-basic-settings=overview]').count(),0,'both icons removed');assert.equal(await p.locator('.basic-weekly [data-weekly-tick="20"]').count(),0,'legacy manual scale no longer controls the chart');await menu(total());
  for(const [key,count] of [['7',2],['30',4],['90',5],['365',7],['all',9],['last-week',1],['last-month',2],['last-year',2],['calendar-all',9]]){
   await total().selectOption(key);await p.waitForFunction(({key,count})=>document.querySelector('#app .basic-overview [data-basic-period]')?.value===key&&Number(document.querySelector('#app .basic-overview .core-metrics strong')?.textContent)===count,{key,count});
   assert(await total().evaluate(e=>e===document.activeElement),'focus remains on totals');assert.equal(await p.locator('#app .basic-main [data-basic-period]').inputValue(),key,'shared Basic Analytics period');
  }
  const prefsBeforeFailure=await p.evaluate(()=>JSON.stringify(WorkoutPreferences.get()));
  await p.evaluate(()=>{window.qaSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='workout.settings')throw Error('QA storage full');return qaSet.call(this,k,v);};});
  await total().selectOption('7');assert.equal(await total().inputValue(),'calendar-all');assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutPreferences.get())),prefsBeforeFailure);await p.evaluate(()=>Storage.prototype.setItem=qaSet);await total().selectOption('30');
  await p.getByRole('button',{name:'Effort profile settings',exact:true}).click();const effort=p.locator('#needs-settings-form [name=days]');await menu(effort);await effort.selectOption('last-month');await p.getByRole('button',{name:'Save settings',exact:true}).click();assert.match(await p.locator('[data-needs-widget=effort-profile] .needs-effort-summary').innerText(),/2\s*\/ 2 sets rated[\s\S]*Last month/);
  await p.getByRole('button',{name:'Bodyweight settings',exact:true}).click();const weight=p.locator('#modal-root [data-focus-setting=range]');await menu(weight);await weight.selectOption('last-year');assert.equal(await p.locator('#modal-root [data-focus-setting=range]').inputValue(),'last-year');await close();
  await p.getByRole('button',{name:'Lift progression settings',exact:true}).click();const lift=p.locator('#modal-root [data-exchart-filter=range]');await menu(lift);await lift.selectOption('last-month');assert.equal(await p.locator('#modal-root [data-exchart-filter=range]').inputValue(),'last-month');await close();
  await p.getByRole('button',{name:'Muscle volume options',exact:true}).click();await menu(p.locator('#basic-chart-dialog [data-basic-period]'));await p.keyboard.press('Escape');
  let layouts=0;for(const scheme of ['dark','light'])for(const width of [320,390,430]){
   await p.setViewportSize({width,height:844});await total().selectOption('last-year');await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme,textSize:120}),scheme);
   assert(await p.locator('#app .basic-overview').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'totals do not overflow');const target=await total().evaluate(e=>{const a=e.getBoundingClientRect(),b=e.closest('.dashboard-module').getBoundingClientRect();return {width:a.width,height:a.height,right:a.right,cardRight:b.right};});assert(target.width>=44&&target.height>=44&&target.right<=target.cardRight+1,'usable period target '+JSON.stringify({width,scheme,target}));
   await p.locator('#app .dashboard-module:has(>.basic-overview)').screenshot({path:`${out}/totals-${scheme}-${width}.png`});layouts++;
  }
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'dark',textSize:100}));await p.reload();await ready();assert.equal(await total().inputValue(),'last-year');assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSettings['bodyweight-trend'].range),'last-year');assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSettings['lift-progression'].range),'last-month');
  // The independent viewer's dropdown shares the exact same groups without loading WebGL.
  const anatomy=await c.newPage();await anatomy.goto(`http://127.0.0.1:${port}`);await anatomy.waitForFunction(()=>WorkoutStore.getState().initialized);
  await anatomy.evaluate(async()=>{const base=WorkoutAnatomy;const release='20261229-exercise-names-viewer-1';const {createRangePicker}=await import('/anatomy/releases/'+release+'/range-picker.js');const {historyRange}=await import('/anatomy/releases/'+release+'/history.js');document.body.innerHTML='<div class="sheet" style="height:700px"><div id="sample-anatomy" style="height:600px"></div></div>';const controller=new AbortController();window.qaRange=historyRange();const picker=createRangePicker(document.getElementById('sample-anatomy'),{signal:controller.signal,onOpen(){},getPhases:()=>[],onChange:v=>{window.qaRange=historyRange(v.key);picker.update(true,qaRange);}});picker.update(true,qaRange);});
  await anatomy.locator('.anatomy-range-rail button').first().click();assert.deepEqual(await anatomy.locator('.anatomy-range-popover h4').allTextContents(),['Rolling','Calendar']);assert.equal(await anatomy.locator('[data-range-preset]').count(),9);await anatomy.locator('[data-range-preset="calendar-all"]').click();assert.equal(await anatomy.locator('.anatomy-range-rail button').first().innerText(),'All time');assert(await anatomy.evaluate(()=>qaRange.start===-Infinity));await anatomy.close();
  await p.evaluate(()=>WorkoutPlanningUI.setView('core-analytics'));await total().waitFor();await menu(total());await total().selectOption('last-month');assert.equal(await p.locator('#app .basic-overview .core-metrics strong').first().innerText(),'2');assert.equal(await p.evaluate(()=>WorkoutPreferences.get().dashboard.widgetSettings.basic.days),'last-year','Analytics page keeps its own period');
  await p.evaluate(()=>WorkoutPlanningUI.setView('dashboard'));await total().waitFor();assert.equal(await total().inputValue(),'last-year');
  await c.setOffline(true);await total().selectOption('all');assert.equal(await p.locator('#app .basic-overview .core-metrics strong').first().innerText(),'9');
  if(engine==='chromium'){await p.reload();await ready();assert.equal(await total().inputValue(),'all');}
  await p.locator('[data-action=dashboard-edit]').click();await p.locator('[data-action=dashboard-add-widget]').click();await p.getByRole('searchbox',{name:'Search widgets'}).fill('Training totals');await p.locator('[data-widget-preview-open=core-overview]').click();assert(await p.locator('[data-widget-preview=core-overview] [inert] select').count());assert.equal(await p.locator('[data-widget-preview=core-overview] [data-basic-settings=overview]').count(),0);await close();
  assert.equal(await records(),before);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  const result={passed:true,engine,rangeChoices:9,groups:2,layouts,iconsRemoved:true,automaticWeeklyScale:true,selectors:['Training totals','Muscle distribution','Muscle volume','Effort profile','Bodyweight','Lift progression','Estimated sets'],dateCounts:true,persistence:true,failedSavePreserved:true,offlineChanges:true,offlineReload:engine==='chromium',recordsUnchanged:true,apiWrites:0,errors};fs.writeFileSync(out+'/verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }catch(e){if(p){await p.screenshot({path:out+'/failure.png'});fs.writeFileSync(out+'/failure.txt',await p.locator('body').innerText());}throw e;}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
