/* Real touch events, disposable store, isolated browser and temporary server only. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/search-keyboard-'),out=process.env.QA_OUT||dir;
 fs.mkdirSync(out,{recursive:true});
 const port='18892',base='http://127.0.0.1:'+port;
 const server=spawn('python3',['-B',require('node:path').resolve(__dirname,'..')+'/server.py','--port',port,'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..')});
 let browser,p,stderr='';
 server.stderr.on('data',d=>stderr+=d);
 try{
  await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',()=>no(Error(stderr)));});
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  p=await context.newPage();
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e);});p.setDefaultTimeout(7000);
  await p.addInitScript(()=>{
   if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({
    navigationVersion:2,anatomyBackgroundLoad:false,effortScale:'rir',executionEnabled:false,tempoEnabled:false,theme:'graphite'
   }));
  });
  const ready=()=>p.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&!document.getElementById('app-launch'));
  await p.goto(base);await ready();
  await p.locator('.bottom-nav [data-tab="exercises"]').tap();
  const input=p.locator('[data-search=library]');
  const pad=p.locator('.search-keyboard');
  async function system(field) {
   await field.tap();
   assert(await field.evaluate(el=>el===document.activeElement && el.inputMode!=='none'));
   assert.equal(await pad.count(),0);
  }
  await system(input);
  await p.keyboard.type('Press');
  assert.match(await p.locator('[data-search-results=library]').innerText(),/Bench Press/i);
  await input.evaluate(el=>el.setSelectionRange(1,4));
  await p.keyboard.press('Backspace');
  assert.equal(await input.inputValue(),'Ps');
  await input.blur();
  await context.setOffline(true);
  await p.setViewportSize({width:320,height:568});
  await system(input);
  await input.fill('squat');
  assert.match(await p.locator('[data-search-results=library]').innerText(),/Goblet Squat/i);
  await input.blur();
  assert.equal(await input.inputValue(),'squat');
  await p.setViewportSize({width:390,height:844});
  await p.locator('.bottom-nav [data-tab=start]').tap();
  await p.locator('[data-action=quick-start]').first().tap();
  await p.locator('[data-action=add-exercises]').first().tap();
  const picker=p.locator('[data-search=picker]');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await system(picker);
  await p.keyboard.type('Bench press');
  await p.screenshot({path:out+'/picker.png'});
  await p.locator('[data-action=pick-exercise][data-id=ex-bench-press-barbell]').tap();
  await p.locator('[data-action=add-picked]:enabled').waitFor();
  assert.deepEqual(errors,[]);
  console.log('System keyboard passed library selection, offline search and picker entry.');
 } finally {await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
