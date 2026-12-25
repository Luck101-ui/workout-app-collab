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
  const key=value=>pad.locator('[data-letter="'+value+'"]');
  await input.tap();
  await pad.waitFor();
  await p.screenshot({path:out+'/graphite.png'});
  assert.equal(await input.getAttribute('inputmode'),'none');
  for(const letter of 'press') await key(letter).tap();
  assert.equal(await input.inputValue(),'Press');
  assert.match(await p.locator('[data-search-results=library]').innerText(),/Bench Press/i);
  await input.evaluate(el=>el.setSelectionRange(1,4));
  await key('delete').tap();
  assert.equal(await input.inputValue(),'Ps');
  await key('shift').tap();
  await key('a').tap();
  assert.equal(await input.inputValue(),'PAs');
  await key('done').tap();
  await pad.waitFor({state:'hidden'});
  await input.tap();
  await key('globe').tap();
  assert.equal(await input.getAttribute('inputmode'),null);
  assert(await input.evaluate(el=>el===document.activeElement));
  await input.evaluate(el=>el.blur());
  await context.setOffline(true);
  await p.setViewportSize({width:320,height:568});
  await input.tap();
  await pad.waitFor();
  assert(await pad.evaluate(el=>el.scrollWidth<=innerWidth));
  await p.evaluate(()=>{
    window.SpeechRecognition=class {
      start(){this.onresult({results:[[{transcript:'squat'}]]});this.onend();}
      abort(){}
    };
  });
  await input.evaluate(el=>el.select());
  await key('mic').tap();
  assert.equal(await input.inputValue(),'squat');
  const box=await key('delete').boundingBox();
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await p.mouse.down();
  await p.waitForFunction(()=>document.querySelector('[data-search=library]').value==='');
  await p.mouse.up();
  await key('done').tap();
  await p.setViewportSize({width:390,height:844});
  await p.locator('.bottom-nav [data-tab=start]').tap();
  await p.locator('[data-action=quick-start]').first().tap();
  await p.locator('[data-action=add-exercises]').first().tap();
  const picker=p.locator('[data-search=picker]');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.evaluate(()=>{
    window.keyboardHeights=[];
    function measure(){
      const dock=document.querySelector('[data-search-keyboard-dock]');
      window.keyboardHeights.push(dock?.getBoundingClientRect().height||0);
      if(window.keyboardHeights.length<90)requestAnimationFrame(measure);
    }
    requestAnimationFrame(measure);
  });
  await picker.tap();await pad.waitFor();await p.waitForTimeout(300);
  const grip=pad.getByRole('button',{name:'Collapse keyboard'}),rect=await grip.boundingBox();
  const height=await pad.evaluate(el=>el.offsetHeight);
  assert(await p.evaluate(h=>keyboardHeights.some(y=>y>3&&y<h-3),height));
  await p.evaluate(()=>keyboardHeights.length=0);
  await p.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await p.mouse.down();
  await p.mouse.move(rect.x+rect.width/2,rect.y+65,{steps:5});await p.mouse.up();
  await pad.waitFor({state:'detached'});assert(await picker.isVisible());
  assert(await p.evaluate(h=>keyboardHeights.some(y=>y>3&&y<h-3),height));
  await picker.tap();
  await p.screenshot({path:out+'/picker.png'});
  assert(await picker.evaluate(el=>el===document.activeElement));
  await key('b').tap();
  assert.equal(await picker.inputValue(),'B');
  for(const letter of 'ench press') await key(letter===' '?'space':letter).tap();
  await p.locator('[data-action=pick-exercise][data-id=ex-bench-press-barbell]').tap();
  await p.locator('[data-action=add-picked]:enabled').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Graphite search passed including selection, offline input and simulated speech.');
 } finally {await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
