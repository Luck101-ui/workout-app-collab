const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{const dir=fs.mkdtempSync('/tmp/anatomy-history-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18735','--db',dir+'/qa.db']);let browser;try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)))});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Australia/Perth',reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:18735');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
 await p.evaluate(async()=>{
  const r=(id,v='direct')=>({target_id:id,volume:v,role:v==='direct'?'direct':'assisting'}),attr=roles=>({catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.1.0',source:'manual',roles});
  let ex=WorkoutStore.getState().exercises.find(x=>x.id==='ex-leg-press');ex=await WorkoutStore.save('exercise',{...ex,muscle_attribution:attr([r('muscle.gastrocnemius')])});
  const today=Date.now()-3600000,lastMonth=+new Date(new Date().getFullYear(),new Date().getMonth()-1,15,12),lastYear=+new Date(new Date().getFullYear()-1,6,15,12);
  const proposed={...attr([r('muscle-group.biceps')]),catalogue_version:'1.3.0',mapping_version:2,group_status:'proposed',anatomy:{schema_version:1,status:'proposed',roles:[r('muscle-group.biceps')],emphasis:[],assumptions:'Sample recorded proposal'}};
  window.addHistoryFixture=async(id,mapping,count=1,time=today)=>{const at=new Date(time).toISOString();await WorkoutStore.save('session',{id,name:id,template_id:null,started_at:at,ended_at:at,status:'completed',notes:'',version:0,exercises:[{id:'e-'+id,exercise_id:ex.id,name:ex.name,body_part:ex.body_part,category:ex.category,measurement:ex.measurement,notes:'',rest_seconds:0,superset_id:null,muscle_attribution:mapping,sets:Array.from({length:count},(_,i)=>({id:'s-'+id+'-'+i,type:'normal',weight:20,reps:10,duration:null,distance:null,completed:true,completed_at:at}))}]});};
  await addHistoryFixture('direct',attr([r('muscle.pectoralis_major')]),3);await addHistoryFixture('indirect',attr([r('muscle.pectoralis_major','indirect')]),2);
  await addHistoryFixture('proposed',proposed,2);await addHistoryFixture('missing',null);await addHistoryFixture('triceps',attr([r('muscle.triceps_brachii')]));
  await addHistoryFixture('last-month',attr([r('muscle.pectoralis_major')]),1,lastMonth);await addHistoryFixture('last-year',attr([r('muscle.pectoralis_major')]),1,lastYear);
  await WorkoutStore.sync();
 });
 await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
 const snap=()=>p.evaluate(()=>JSON.stringify([WorkoutStore.getState().sessions,WorkoutStore.getState().exercises,localStorage.getItem('workout.settings')]));let before=await snap(),writes=0;
 p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes++});
 await p.evaluate(async()=>{const launcher=await (await fetch(document.querySelector('script[src$="/anatomy-launcher.js"]').src)).text(),base=launcher.match(/const BASE='([^']+)'/)[1],T=await import(base+'vendor/build/three.module.js'),add=T.Scene.prototype.add;window.historyModule=await import(base+'history.js');window.recoveryModule=await import(base+'recovery.js');T.Scene.prototype.add=function(...objects){for(const o of objects)if(o.isGroup&&o.children.some(c=>c.userData.layer))window.qaModel=o;return add.apply(this,objects)};});
 await p.locator('[data-view="anatomy"]').click();const root=p.locator('#anatomy-workspace-root');await p.waitForFunction(()=>document.querySelector('#anatomy-workspace-root')?.dataset.state==='ready'&&window.qaModel);
 const mode=async key=>{const menu=p.locator('.anatomy-menu');if(await menu.getAttribute('open')===null)await menu.locator(':scope > summary').click();await p.locator(`[data-anatomy-view="${key}"]`).click();if(key!=='explore')await menu.locator(':scope > summary').click()};
 const period=async key=>{const opened=await p.locator('.anatomy-menu').getAttribute('open')!==null;if(opened)await p.keyboard.press('Escape');await p.locator('[data-range-open=presets]').click();await p.locator('[data-range-preset="'+key+'"]').click();if(opened)await p.locator('.anatomy-menu>summary').click();};
 const colors=id=>p.evaluate(id=>qaModel.children.filter(m=>m.userData.targets.includes(id)).map(m=>m.material.color.getHex()),id);
 const equalColor=async(id,color)=>{const values=await colors(id);assert(values.length);assert(values.every(v=>v===color),id+' colour: '+values.map(x=>x.toString(16)))};
 const equalRecovery=async id=>{const color=await p.evaluate(id=>{const el=document.createElement('div');el.innerHTML=document.querySelector('#anatomy-workspace-root').anatomyInfo.detail;return recoveryModule.recoveryColor(Number(el.querySelector(`[data-recovery-target="${id}"]`).dataset.recoveryIntensity));},id);await equalColor(id,color);};
 await mode('volume');assert.equal(await p.locator('[data-anatomy-role]').inputValue(),'total');
 assert.equal(await root.getAttribute('data-volume-maximum'),'5');assert.equal(await root.getAttribute('data-history-estimated'),'3');
 await equalColor('muscle.pectoralis_major',0x087443);await equalColor('muscle.triceps_brachii',0xc9f1da);
 await p.locator('[data-anatomy-role]').selectOption('direct');assert.equal(await root.getAttribute('data-volume-maximum'),'3');
 await p.locator('[data-anatomy-role]').selectOption('assisting');assert.equal(await root.getAttribute('data-volume-maximum'),'2');await equalColor('muscle.triceps_brachii',0xb9bec1);
 await p.locator('[data-anatomy-role]').selectOption('total');await p.getByRole('switch',{name:'Include estimated mappings',exact:true}).uncheck();
 assert.equal(await root.getAttribute('data-history-estimated'),'0');await equalColor('muscle.gastrocnemius',0xb9bec1);await equalColor('muscle.biceps_brachii',0xb9bec1);
 await p.getByRole('switch',{name:'Include estimated mappings',exact:true}).check();await equalColor('muscle.gastrocnemius',0xc9f1da);
 for(const key of ['last7','last14','last30','last90','rolling-year','last-week','last-month','last-3-months','last-year']){
  await period(key);
  const expected=await p.evaluate(key=>{const data=WorkoutStore.getState(),now=Date.now(),range=historyModule.historyRange(key,now);return data.sessions.reduce((n,s)=>n+s.exercises.reduce((v,e)=>v+e.sets.filter(st=>{const t=Date.parse(st.completed_at);return t>=range.start&&(range.exclusiveEnd?t<range.end:t<=range.end)}).length,0),0)},key);
  assert.equal(Number(await root.getAttribute('data-history-eligible')),expected,key);
 }
 await period('last-year');assert.equal(await root.getAttribute('data-history-eligible'),'1');await equalColor('muscle.pectoralis_major',0x087443);
 await period('last7');await p.locator('.anatomy-view-options').scrollIntoViewIfNeeded();await p.keyboard.press('Escape');assert(await p.locator('.anatomy-view-options>.anatomy-volume-scale').isVisible());assert.equal(await p.locator('[data-anatomy-camera]:visible').count(),0);assert.match(await p.locator('.anatomy-volume-scale').innerText(),/5 sets/);await p.screenshot({path:'/tmp/viewer-scale-volume.png'});
 await mode('recent');assert.equal(await p.locator('.fatigue-swatch').count(),4);await equalRecovery('muscle.pectoralis_major');await equalRecovery('muscle.biceps_brachii');await equalRecovery('muscle.gastrocnemius');
 await p.getByRole('switch',{name:'Include estimated mappings',exact:true}).uncheck();await equalColor('muscle.gastrocnemius',0xb9bec1);await equalColor('muscle.biceps_brachii',0xb9bec1);await p.getByRole('switch',{name:'Include estimated mappings',exact:true}).check();
 await p.locator('.anatomy-stage').scrollIntoViewIfNeeded();await p.keyboard.press('Escape');assert.deepEqual(await p.locator('.anatomy-view-options>.anatomy-fatigue-scale strong').allTextContents(),['Direct','Indirect','Involved','Elapsed']);assert.equal(await p.locator('[data-anatomy-camera]:visible').count(),0);await p.screenshot({path:'/tmp/viewer-scale-fatigue.png'});
 assert.equal(await snap(),before);assert.equal(writes,0);
 // An actual store update on the isolated server must repaint the same canvas.
 await p.evaluate(()=>window.oldCanvas=document.querySelector('.anatomy-stage canvas'));await mode('volume');
 await p.evaluate(async()=>{await addHistoryFixture('live-update',{catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.1.0',source:'manual',roles:[{target_id:'muscle.pectoralis_major',role:'direct',volume:'direct'}]},4);await WorkoutStore.sync()});await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
 assert.equal(await root.getAttribute('data-volume-maximum'),'9');assert(await p.evaluate(()=>oldCanvas===document.querySelector('.anatomy-stage canvas')));before=await snap();writes=0;
 for(const width of [320,390,430,960]){await p.setViewportSize({width,height:844});for(const key of ['volume','recent']){await mode(key);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}}
 await p.setViewportSize({width:320,height:844});await p.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme:'light',textSize:120}));await mode('volume');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.locator('.anatomy-view-options').scrollIntoViewIfNeeded();await p.keyboard.press('Escape');await p.screenshot({path:'/tmp/viewer-scale-small-light.png'});
 await p.evaluate(()=>WorkoutAppearance.apply(WorkoutPreferences.get()));await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('[data-view="anatomy"]').click();await p.waitForFunction(()=>document.querySelector('#anatomy-workspace-root')?.dataset.state==='ready');await mode('volume');assert.equal(await root.getAttribute('data-volume-maximum'),'9');await mode('recent');assert(Number(await root.getAttribute('data-history-colored'))>0);
 assert.equal(await snap(),before);assert.equal(writes,0);assert.deepEqual(errors,[]);
 console.log('PASS nine date ranges, aggregate/direct/indirect and actual green mesh colours, proposed/missing history fatigue colours, reviewed-only switch, live store repaint with same canvas, mobile/desktop/light enlarged text, offline reload, unchanged records and zero control-triggered API writes.');
}finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
