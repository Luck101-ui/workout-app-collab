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
  await page.locator('#manual-search').fill('no-match-zzzzzz');assert.equal(await page.locator('#manual-index a').count(),0);assert.match(await page.locator('#manual-count').textContent(),/^0 functions$/);
  await page.locator('#manual-search').fill('');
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
