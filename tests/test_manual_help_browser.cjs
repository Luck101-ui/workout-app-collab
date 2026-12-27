const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/manual-help-'),server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port','18824','--db',dir+'/qa.db']);let browser;
 try{
  await new Promise((yes,no)=>{server.stdout.once('data',yes);server.once('exit',c=>no(Error('Server '+c)))});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'}),p=await context.newPage();
  p.setDefaultTimeout(12000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,templates:true,coreAnalytics:true,coreDashboard:true,workspaceStart:'core-analytics',flourishLevel:'none'}));});
  await p.goto('http://127.0.0.1:18824');await p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&navigator.serviceWorker.controller&&window.WorkoutManual);
  const records=()=>p.evaluate(()=>JSON.stringify(['sessions','templates','weekly_plans','plans','phases','exercises'].map(k=>WorkoutStore.getState()[k]))),before=await records();
  const audit=[];const capture=async name=>audit.push({screen:name,controls:await p.evaluate(()=>WorkoutElementHelp.audit())});
  let writes=0;p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method()))writes++});
  const dialog=p.locator('#element-help-dialog'),on=()=>p.evaluate(()=>WorkoutElementHelp.toggle(true)),off=()=>p.evaluate(()=>WorkoutElementHelp.toggle(false));
  const explain=async target=>{await target.tap();await dialog.waitFor();const result=await dialog.innerText();await p.locator('[data-help-close]').first().click();return result;};
  // Exact recorded workflow: the exercise list has one explanatory region, not repeated row outlines.
  await p.locator('.bottom-nav [data-tab=exercises]').click();await on();
  await capture('Exercises');
  const list=p.locator('[data-search-results=library]');assert(await list.getAttribute('data-help-target')!==null);assert.equal(await list.locator('[data-help-target]').count(),0);
  assert(await list.locator('.exercise-row').count()>1);assert.equal(await list.locator('.exercise-row:not([tabindex="-1"])').count(),0);
  assert.match(await explain(list.locator('.exercise-row').first()),/Exercise list/i);assert.equal(await p.locator('.exercise-detail-tabs').count(),0);
  const body=await explain(p.locator('[data-filter=body]')),activity=await explain(p.locator('[data-filter=activity]'));assert.notEqual(body,activity);assert.match(body,/region/i);assert.match(activity,/completed|performed/i);
  // The deep link opens the exact canonical entry without replacing the current app/draft.
  await p.locator('[data-filter=activity]').tap();const link=p.locator('#element-help-dialog [data-help-manual]');assert.match(await link.getAttribute('href'),/#attribute.filter.activity$/);assert.equal(await link.getAttribute('target'),'_blank');
  const popupPromise=p.waitForEvent('popup');await link.click();const reader=await popupPromise;await reader.waitForLoadState();assert.match(await reader.locator('body').innerText(),/Exercise activity|Previously performed|completed/i);await reader.close();await p.locator('[data-help-close]').first().click();
  // Both presentations use exactly the same authored body.
  const entry=await p.evaluate(()=>WorkoutManual.byId['attribute.filter.activity'].body);assert(activity.includes(entry));
  await off();await p.getByRole('button',{name:'Settings',exact:true}).click();await p.locator('[data-section=display]').click();await p.locator('[data-setting=flourishLevel]').selectOption('minimal');await p.locator('[data-action=settings-close]').click();await on();await p.locator('[data-filter=activity]').tap();assert(await dialog.evaluate(e=>e.classList.contains('axo-dialogue')));assert((await dialog.innerText()).includes(entry));await p.locator('[data-help-close]').first().click();
  // Responsive help dock and grouped target at small widths / enlarged text.
  for(const width of [320,390,430,960]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.screenshot({path:dir+`/help-${width}.png`});}
  await off();await p.locator('.bottom-nav [data-tab=start]').click();await p.evaluate(()=>WorkoutPlanningUI.setView('core-analytics'));await on();
  await capture('Basic Analytics');
  const metrics=p.locator('.core-metrics>article');assert.equal(await metrics.count(),3);const summaries=[];for(const metric of await metrics.all())summaries.push(await explain(metric));assert.equal(new Set(summaries).size,3);
  const settingsControl=p.locator('[data-basic-settings=overview]');assert.equal(await settingsControl.getAttribute('data-help-target'),null);assert.equal(await settingsControl.evaluate(el=>WorkoutElementHelp.resolveEntry(el)),'attribute.basicSettings');await settingsControl.tap();assert(!await dialog.isVisible(),'A familiar settings control must not open the surrounding chart explanation');
  // Self-evident inputs don't add meaningless outlines, and cannot mutate a draft in help mode.
  await off();await p.locator('.bottom-nav [data-tab=exercises]').click();await p.locator('[data-search=library]').fill('QA missing exercise xyz');await p.locator('[data-action=new-exercise]').first().click();await p.locator('#exercise-form [name=name]').fill('Unchanged draft');await on();
  const name=p.locator('#exercise-form [name=name]');assert.equal(await name.getAttribute('data-help-target'),null);await name.focus();await p.keyboard.type(' no');assert.equal(await name.inputValue(),'Unchanged draft');
  await off();await p.locator('[data-action=close-modal]').click();
  for(const tab of await p.locator('.bottom-nav [data-tab]').evaluateAll(es=>es.map(e=>e.dataset.tab))){await p.locator(`.bottom-nav [data-tab="${tab}"]`).click();await capture('Tab '+tab);}
  await p.getByRole('button',{name:'Settings',exact:true}).click();await capture('Settings');
  const sections=await p.locator('[data-action=settings-section]').evaluateAll(es=>es.map(e=>e.dataset.section));
  for(const section of sections){await p.locator(`[data-action=settings-section][data-section="${section}"]`).click();await capture('Settings '+section);await p.locator('[data-action=settings-back]').click();}
  await p.locator('[data-action=settings-close]').click();fs.writeFileSync(dir+'/runtime-audit.json',JSON.stringify(audit,null,2));
  const gaps=audit.flatMap(s=>s.controls.filter(c=>c.status==='unreviewed').map(c=>({screen:s.screen,...c})));fs.writeFileSync(dir+'/unreviewed.json',JSON.stringify(gaps,null,2));console.log('Runtime audit '+audit.length+' views; '+gaps.length+' unreviewed controls; '+dir);assert.deepEqual(gaps,[]);
  // Auxiliary developer editor controls are covered without saving or downloading artwork.
  await p.evaluate(async()=>{WorkoutPreferences.setFlourishLevel('high');await WorkoutFlourishStudio.setEnabled(true)});await p.locator('.axo-launcher').waitFor();await on();assert.match(await explain(p.locator('.axo-launcher')),/illustration|placement/i);assert(!await p.evaluate(()=>WorkoutFlourishStudio.status().editing));
  await off();await p.locator('.axo-launcher').click();await on();assert.match(await explain(p.locator('[data-axo=save]')),/save/i);assert(await p.evaluate(()=>WorkoutFlourishStudio.status().editing));await off();await p.locator('[data-axo=cancel]').click();await p.evaluate(()=>WorkoutFlourishStudio.setEnabled(false));
  await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.locator('.bottom-nav [data-tab=exercises]').click();await on();assert.match(await explain(p.locator('[data-filter=activity]')),/completed|performed/i);
  assert.equal(await records(),before);assert.equal(writes,0);assert.deepEqual(errors,[]);console.log('PASS shared exercise-list target; distinct filters/metrics/settings; manual deep links; identical plain/Axo content; 320–960px; protected drafts; offline; zero training writes. Evidence '+dir);
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
