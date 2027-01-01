const {setSize}=require('./size-control.cjs');
const {spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/workout-themes-qa-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18643','--db',dir+'/qa.db']);let browser,stderr='';server.stderr.on('data',d=>stderr+=d);
 try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)))});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',timezoneId:'Australia/Perth'}),p=await context.newPage(),errors=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({scheme:'dark',theme:'journal',accent:'#b451d7',font:'rounded',textSize:110,density:'compact',startTab:'history'}));});
 await p.goto('http://127.0.0.1:18643');await p.waitForFunction(()=>WorkoutStore.getState().initialized);
 assert.equal(await p.locator('html').getAttribute('data-appearance-theme'),'typewriter');
 await p.evaluate(async()=>{const date=new Date(Date.now()-86400000);await WorkoutStore.save('session',{id:'theme-history',name:'Upper body strength',status:'completed',notes:'Focus on steady, controlled reps.',template_id:null,started_at:date.toISOString(),ended_at:new Date(+date+2700000).toISOString(),version:0,exercises:[{id:'theme-instance',exercise_id:'ex-bench-press-barbell',name:'Bench Press (Barbell)',body_part:'Chest',category:'Barbell',measurement:'weight_reps',notes:'',rest_seconds:90,superset_id:null,sets:[0,1,2].map(i=>({id:'theme-set-'+i,type:'normal',weight:60,reps:8,completed:true,completed_at:new Date(+date+1800000).toISOString()}))}]});await WorkoutStore.save('session',{id:'theme-active',name:'Unfinished workout',status:'active',notes:'Keep this draft',template_id:null,started_at:new Date().toISOString(),ended_at:null,version:0,exercises:[]});await WorkoutStore.sync();});
 await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
 const baseline=await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));let writes=0;p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes++;});
 const open=async()=>{await p.getByRole('button',{name:'Settings',exact:true}).click();await p.locator('[data-section="display"]').click();};
 const close=()=>p.getByRole('button',{name:'Close Settings',exact:true}).click();
 const fit=async()=>{assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));if(await p.locator('.settings-page').count())assert(await p.locator('.settings-page .sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth));};
 await open();
 assert.equal(await p.locator('#appearance-theme option:checked').innerText(),'Typewriter');
 assert.equal(await p.getByText('Journal',{exact:true}).count(),0);
 assert.deepEqual(await p.locator('#appearance-theme optgroup').evaluateAll(es=>es.map(e=>({name:e.label,options:[...e.children].map(o=>o.value)}))),[{name:'Standard themes',options:['graphite','midnight','performance','typewriter','axo']}]);
 for(const mode of ['light','dark'])for(const theme of ['graphite','midnight','performance','typewriter','axo']){
  await p.locator('#appearance-theme').selectOption('graphite');await p.locator('#appearance-scheme').selectOption(mode);await p.locator('#appearance-theme').selectOption(theme);
  assert.equal(await p.locator('#appearance-accent').inputValue(),theme==='typewriter'?'#000000':theme==='axo'?'#a97ca6':'#b451d7');assert.equal(await p.locator('#appearance-font').inputValue(),'rounded');assert.equal(await p.evaluate(()=>String(WorkoutPreferences.get().textSize)),'110');
  for(const width of [320,390,430]){await p.setViewportSize({width,height:844});await fit();}
  await p.setViewportSize({width:390,height:844});await close();await fit();
  const styles=await p.locator('.history-card h3').first().evaluate(e=>({font:getComputedStyle(e).fontFamily,weight:getComputedStyle(e).fontWeight}));if(theme==='typewriter'){assert.match(styles.font,/iA Writer Quattro S/);for(const width of [320,390,430,960]){await p.setViewportSize({width,height:844});await fit();}await p.setViewportSize({width:390,height:844});}if(theme==='performance')assert.equal(styles.weight,'750');
  await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:`/tmp/theme-${theme}-${mode}.png`});
  await open();await p.locator('[data-section="themes"]').click();assert.equal(await p.locator('[data-theme-card]').count(),8);assert.equal(await p.locator('[data-action="appearance-theme"][aria-pressed=true]').count(),1);
  await p.locator(`[data-theme-card="${theme}"]`).screenshot({path:`/tmp/theme-preview-${theme}-${mode}.png`});await p.locator('[data-action="settings-back"]').click();
 }
 // New-to-original switches restore original rendering, not just colours.
 for(const theme of ['graphite','midnight']){
  await p.locator('#appearance-theme').selectOption(theme);await close();
  const styles=()=>p.locator('.page-title,.history-card,.history-card h3,.bottom-nav,.secondary,.nav-item').evaluateAll(es=>es.map(e=>{const s=getComputedStyle(e);return [s.fontFamily,s.fontSize,s.fontWeight,s.letterSpacing,s.borderRadius,s.background,s.boxShadow,s.padding,s.color];}));
  const original=await styles();await p.locator('link[href$="/themes.css"]').evaluate(e=>e.disabled=true);assert.deepEqual(await styles(),original);await p.locator('link[href$="/themes.css"]').evaluate(e=>e.disabled=false);await open();
 }
 await p.locator('#appearance-theme').selectOption('performance');await p.locator('[data-action=settings-back]').click();await p.locator('[data-section=accessibility]').click();await setSize(p.locator('#accessibility-size'),120);await p.locator('[data-action=settings-back]').click();await p.locator('[data-section=display]').click();await p.locator('[data-section="themes"]').click();
 for(const width of [320,390,430,960]){await p.setViewportSize({width,height:844});await fit();}
 await p.setViewportSize({width:390,height:844});await p.locator('[data-theme-card="typewriter"]').scrollIntoViewIfNeeded();const pos=await p.locator('.sheet-content').evaluate(e=>e.scrollTop);await p.locator('[data-action=appearance-theme][data-theme="typewriter"]').click();assert(Math.abs(await p.locator('.sheet-content').evaluate(e=>e.scrollTop)-pos)<80);await p.locator('[data-action="settings-back"]').click();assert.equal(await p.locator('#appearance-theme').inputValue(),'typewriter');
 await p.locator('#appearance-theme').selectOption('graphite');await p.locator('#appearance-scheme').selectOption('system');await p.emulateMedia({colorScheme:'light'});await p.waitForFunction(()=>document.documentElement.dataset.colorScheme==='light');await p.emulateMedia({colorScheme:'dark'});await p.waitForFunction(()=>document.documentElement.dataset.colorScheme==='dark');
 await close();await p.locator('[data-tab="groups"]').click();await p.evaluate(()=>WorkoutGroupsStore.command('demo',{},[]));await p.locator('[data-action=groups-open]').filter({hasText:'2026 Hike Everest'}).click();await p.locator('[data-action=groups-page][data-page=activity]').click();
 for(const theme of ['graphite','midnight','performance','typewriter','axo']){
  await open();await p.locator('#appearance-theme').selectOption(theme);await close();
  assert.equal(await p.locator('.group-feed>.group-post').count(),25);
  assert(await p.locator('.group-feed>.group-post').evaluateAll(es=>es.every(e=>{const s=getComputedStyle(e);return s.borderTopWidth==='0px'&&parseFloat(s.borderRadius)===parseFloat(s.getPropertyValue(document.documentElement.dataset.themeCollection==='new'?'--theme-card-radius':'--card-radius'))&&s.backgroundColor!=='rgba(0, 0, 0, 0)'})),theme+' preserves current Social cards');
  assert((await p.locator('.group-post-workout').count())>0);assert.equal(await p.locator('.group-post-workout .activity-stats').count(),await p.locator('.group-post-workout').count());await fit();
 }
 await p.screenshot({path:'/tmp/theme-standard-groups.png',fullPage:true});
 await open();await p.locator('#appearance-theme').selectOption('typewriter');assert(await p.locator('#appearance-scheme').isDisabled());await close();await p.waitForFunction(()=>navigator.serviceWorker.controller);await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);
 assert.equal(await p.locator('html').getAttribute('data-appearance-theme'),'typewriter');assert.equal(await p.locator('html').getAttribute('data-color-scheme'),'light');
 const loaded=await p.evaluate(async()=>{const faces=await Promise.all(['400 16px "iA Writer Quattro S"','700 16px "iA Writer Quattro S"','400 16px "iA Writer Mono S"'].map(spec=>document.fonts.load(spec)));return faces.map(fs=>fs.length>0&&fs.every(f=>f.status==='loaded'));});assert.deepEqual(loaded,[true,true,true]);
 for(const width of [320,390,430,960]){await p.setViewportSize({width,height:844});for(const tab of ['history','start','exercises','groups']){await p.locator(`.bottom-nav [data-tab="${tab}"]`).click();await fit();const header=p.locator('.screen>.page-top:has(.page-title)');if(await header.count()){assert(await header.evaluate(e=>{const t=e.querySelector('.page-title'),h=t.getBoundingClientRect(),a=e.querySelector('.header-actions').getBoundingClientRect();return h.right<=a.left+1&&(Number(getComputedStyle(t).opacity)===0||t.scrollWidth<=t.clientWidth);}), 'visible title and actions do not overlap');}}}
 await p.setViewportSize({width:320,height:844});await p.locator('[data-tab="exercises"]').click();await p.evaluate(()=>scrollTo(0,600));assert.equal(Math.round((await p.locator('.page-top').boundingBox()).y),0);await p.screenshot({path:'/tmp/typewriter-narrow-sticky.png'});
assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--accent-fill')),'#000000');await fit();
 await open();assert(await p.locator('[data-action="appearance-accent-reset"]').isDisabled());assert.equal(await p.locator('#appearance-accent').inputValue(),'#000000');assert.equal(await p.locator('#appearance-theme').inputValue(),'typewriter');
 await p.locator('[data-action="settings-reset"]').click();assert.equal(await p.locator('#appearance-theme').inputValue(),'graphite');assert.equal(await p.evaluate(()=>String(WorkoutPreferences.get().textSize)),'120');assert.equal(await p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions)),baseline);assert.equal(writes,0);assert.deepEqual(errors,[]);
 console.log('PASS grouped picker/manager; four dual-scheme themes including mauve-accent Axo and light-only black-accent Typewriter; accent/font/size preservation; original UI restoration; 320/390/430/960 layouts; 120% text; current Social cards and workout summaries; system changes; offline reload; scoped resets; unchanged workouts and zero API writes.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
