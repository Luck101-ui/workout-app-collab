const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const server=spawn('python3',['-u','-m','http.server','18842','--bind','127.0.0.1','--directory',path.join(require('node:path').resolve(__dirname,'..'),'static')]);let browser;
 try{
  await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('exit',c=>reject(Error('server '+c)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:18842/manual.html');
  await page.waitForSelector('#manual-index a');
  const number=await page.locator('#manual-index a').count();assert(number>100);
  const first=await page.locator('#manual-index a').first().getAttribute('href');
  await page.locator('#manual-search').fill('dashboard');
  assert(await page.locator('#manual-index a').count()>0);assert(await page.locator('#manual-index a').count()<number);
  const item=page.locator('#manual-index a').first(),title=await item.textContent(),hash=await item.getAttribute('href');
  await item.click();await page.waitForFunction(t=>document.querySelector('#entry h2').textContent===t,title);assert.equal(await page.locator('#entry h2').textContent(),title);assert.equal(await page.locator('#entry').evaluate(e=>document.activeElement===e),true);
  await page.reload();assert.equal(await page.locator('#entry h2').textContent(),title);
  assert.equal(await page.locator('#manual-index [aria-current=page]').count(),1);
  const search=page.locator('#manual-search'),results=page.locator('#manual-index a');
  for(const file of ['ui-contracts.js','ui-components.js','axo-bank.js','axo-manual.js','axo-guide.js']){
    await page.addScriptTag({url:'/'+file});
  }
  const manualLink=(question,ids)=>page.evaluate(({question,ids})=>{
    const guide=window.WorkoutAxoGuide,state={};
    guide.record(state,{page:'suggestions',ids},question,'start');
    const holder=document.createElement('div');
    holder.innerHTML=guide.transcript(state);
    return holder.querySelector('[data-guide-actions] a').href;
  },{question,ids});
  for(const [question,ids,expected] of [
    ['I entered numbers below ground. How can I keep them?', ['log-offline','sync-changes'], ['section.data','action.sync-now']],
    ['Last Tuesday my squat was 85, not 80. Where do I amend it?', ['edit-history','previous-lift'], ['action.history-edit','action.previous-set']]
  ]){
    await page.goto(await manualLink(question,ids));
    await page.waitForFunction(q=>document.getElementById('manual-search').value===q,question);
    assert.deepEqual(await results.evaluateAll(nodes=>nodes.slice(0,2).map(node=>node.dataset.entryId)),expected);
  }
  const punctuation='zxqj+vnm &entry=kfzz?';
  const hinted=await manualLink(punctuation,['log-offline','unknown-topic','log-offline']);
  await page.goto(hinted+'&entry=unknown.article');
  await page.waitForFunction(q=>document.getElementById('manual-search').value===q,punctuation);
  assert.equal(await results.first().getAttribute('data-entry-id'),'section.data');
  assert.equal(await page.locator('#manual-index [data-entry-id="unknown.article"]').count(),0);
  await page.locator('#manual-category').selectOption({label:'Exercises'});
  assert.equal(await results.count(),0);
  await page.locator('#manual-category').selectOption('');
  assert.equal(await results.count(),1);
  await search.fill('no-match-zzzzzz');assert.equal(await results.count(),0);
  await search.fill(punctuation);assert.equal(await results.count(),0);
  for(const [query,entry] of [['setting.restTimer','setting.restTimer'],['Export Backup','action.export-data']]){
    await page.goto(await manualLink(query,['log-offline']));
    await page.waitForFunction(q=>document.getElementById('manual-search').value===q,query);
    assert.equal(await results.first().getAttribute('data-entry-id'),entry);
  }
  for(const [question,entry] of [
    ['How can I import my Strong CSV file?', 'import.choose'],
    ['Where can I change how long the timer runs for rest?', 'setting.restTimer'],
    ['A spreadsheet for my exercises, please?', 'action.export-data'],
    ['Export Backup', 'action.export-data'],
    ['setting.restTimer', 'setting.restTimer']
  ]){
    await page.goto('http://127.0.0.1:18842/manual.html#search='+encodeURIComponent(question));
    await page.waitForFunction(q=>document.getElementById('manual-search').value===q,question);
    assert.equal(await results.first().getAttribute('data-entry-id'),entry,question);
  }
  await search.fill('Can I buy a train ticket to Paris here?');assert.equal(await results.count(),0);
  await search.fill('How do I open it?');assert.equal(await results.count(),0);
  await search.fill('Export Backup');
  await page.locator('#manual-category').selectOption({label:'Exercises'});
  assert.equal(await page.locator('#manual-index [data-entry-id="action.export-data"]').count(),0);
  await page.locator('#manual-category').selectOption('');
  assert.equal(await results.first().getAttribute('data-entry-id'),'action.export-data');
  await page.locator('#manual-search').fill('no-match-zzzzzz');assert.equal(await page.locator('#manual-index a').count(),0);assert.match(await page.locator('#manual-count').textContent(),/^0 functions$/);
  await page.locator('#manual-search').fill('');
  assert.equal(await results.count(),number);
  const categories=await page.locator('#manual-category option').allTextContents();assert(categories.length>1);
  await page.locator('#manual-category').selectOption({label:categories[1]});assert.equal(await page.locator('#manual-index section').count(),1);
  await page.goto('http://127.0.0.1:18842/manual.html#missing-function');assert.equal(await page.locator('#entry h2').textContent(),'Function not found');
  await page.goto('http://127.0.0.1:18842/manual.html#section.exercise-analytics');assert(await page.locator('#entry h3').count()>=4);assert.match(await page.locator('#entry').textContent(),/1 \+ reps\/30/);assert(!(await page.locator('#entry').textContent()).includes('##'));
  await page.goto('http://127.0.0.1:18842/manual.html'+first);
  for(const width of [320,390,960]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);}
  await page.emulateMedia({colorScheme:'dark'});await page.setViewportSize({width:390,height:844});
  const out=process.env.MANUAL_SCREENSHOT||'/tmp/workout-manual-reader.png';await page.evaluate(()=>window.scrollTo(0,0));await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await page.screenshot({path:out,fullPage:true});
  await page.locator('#entry').screenshot({path:out.replace('.png','-entry.png')});
  assert.deepEqual(errors,[]);
  console.log('PASS: '+number+' entries; search, categories, deep links, reload, selected state, focus, unknown links, 320/390/960px and dark mode. Screenshot '+out);
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
