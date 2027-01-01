/* Settings, first-run scaling and horizontal navigation on a disposable profile. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {once} = require('node:events');
const {spawn} = require('node:child_process');
const {chromium} = require('playwright');
const {setSize} = require('./size-control.cjs');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'settings-size-'));
  const svc = spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'test.db')],
    {cwd:path.resolve(__dirname,'..'),stdio:['ignore','pipe','ignore']});
  let browser;
  try {
    const [ready] = await once(svc.stdout,'data');
    const url = String(ready).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser = await chromium.launch({channel:'chrome'});
    const ctx = await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
    const p = await ctx.newPage();
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(() => {
      window.slides=[];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function(frames,options){
        if(options?.id==='message-slide' && this.matches('#modal-root .sheet-content')) window.slides.push(parseFloat(frames[0].translate));
        return animate.call(this,frames,options);
      };
    });
    await p.goto(url);
    await p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&!document.querySelector('#app-launch'));
    const sheet=p.locator('#modal-root .settings-page');
    const settle=()=>p.locator('.message-slide-copy').waitFor({state:'detached'});
    const go=async section=>{await sheet.locator('[data-section="'+section+'"]').filter({visible:true}).click();await settle();};
    const back=async()=>{await sheet.locator('[data-action=settings-back]').click();await settle();};
    const prefs=()=>p.evaluate(()=>WorkoutPreferences.get());
    const open=()=>p.locator('#app [data-action=settings]').first().click();
    await open();
    const dash=sheet.getByRole('switch',{name:'Dashboard',exact:true});
    const before=(await prefs()).dashboard;
    await dash.uncheck();await dash.check();
    assert.deepEqual((await prefs()).dashboard,before);
    assert.equal(await sheet.locator('[data-section=feature-coreDashboard]').count(),0);
    await go('layout');assert.equal(await sheet.locator('[data-section=dashboard]').count(),0);await back();
    await go('feature-templates');
    const display=sheet.getByLabel('Weekly plans',{exact:true});
    await display.selectOption('hidden');assert.equal((await prefs()).visible.weekly,false);
    await display.selectOption('collapsed');assert.equal((await prefs()).weeklyExpanded,false);
    await display.selectOption('expanded');assert.equal((await prefs()).weeklyExpanded,true);
    await back();
    await go('display');await go('accessibility');
    const slider=sheet.getByRole('slider',{name:'Text and icon size'});
    const width=async()=> (await sheet.locator('[data-action=settings-back] svg').boundingBox()).width;
    const original=await width();
    const rail=await slider.boundingBox();
    await p.mouse.move(rail.x+rail.width*(100-90)/60,rail.y+rail.height/2);
    await p.mouse.down();await p.mouse.move(rail.x+rail.width*.8,rail.y+rail.height/2,{steps:10});await p.mouse.up();
    assert((await prefs()).textSize>125);
    await setSize(slider,137);
    assert.equal((await prefs()).textSize,137);
    assert((await width())>original*1.3);
    assert.equal(await slider.getAttribute('aria-valuetext'),'137%');
    const cdp=await ctx.newCDPSession(p);
    const rect=await sheet.locator('.sheet-content').boundingBox();
    const at=dx=>({x:rect.x+10+dx,y:rect.y+rect.height*.77});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at(0)]});
    for(const dx of [15,35,65,105,160])await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[at(dx)]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await p.waitForFunction(()=>document.querySelector('#modal-root .settings-page')?.getAttribute('aria-label')==='Appearance');
    await settle();await back();
    assert((await p.evaluate(()=>slides)).some(n=>n>0));assert((await p.evaluate(()=>slides)).some(n=>n<0));
    await go('accessibility');await setSize(slider,150);
    await p.setViewportSize({width:320,height:700});
    for(const scheme of ['light','dark']){
      await p.evaluate(scheme=>WorkoutAppearance.apply({...WorkoutPreferences.get(),scheme}),scheme);
      const colours=await sheet.evaluate(e=>[e,e.querySelector('.settings-group')].map(n=>Number(getComputedStyle(n).backgroundColor.match(/\d+/)[0])));
      assert(colours[0]>colours[1],scheme+' card shade');
      assert(await sheet.locator('.sheet-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    }
    await p.reload();await p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&!document.querySelector('#app-launch'));
    assert.equal((await prefs()).textSize,150);
    await p.evaluate(()=>WorkoutSetupPreview.startAccount(null));
    const setup=p.locator('#modal-root .setup-v2');
    const initial=setup.getByRole('slider',{name:'Text and icon size'});
    assert.equal(await initial.inputValue(),'150');
    await setSize(initial,123);
    assert.equal((await prefs()).textSize,150);
    assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).fontSize),'19.68px');
    const draft=await p.evaluate(()=>JSON.parse(localStorage.getItem('workout.alpha.setup-draft')));
    assert.equal(draft.draft.textSize,123);
    await p.evaluate(d=>WorkoutSetupPreview.startAccount(d),draft);
    assert.equal(await initial.inputValue(),'123');
    await setup.locator('[data-setup-field=name]').fill('Sample athlete');
    const next=()=>setup.locator('[data-action=onboarding-v2-next]').click();
    await next();await next();await setup.getByRole('radio',{name:/Focused/}).check();await next();
    await setup.getByRole('button',{name:'Explore Today'}).click();
    await setup.waitFor({state:'detached'});
    assert.equal((await prefs()).textSize,123);
    assert.deepEqual(errors,[]);
    console.log('Passed Dashboard switch, template states, nested slides and swipe back, Graphite shades, keyboard sizing, 320px fit and resumed setup through apply.');
  } finally {await browser?.close();svc.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
