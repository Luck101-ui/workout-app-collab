// A synthetic profile changes its settings storage location between a change and Undo.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'axo-settings-'));
 const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'fixture.db')]);let browser;
 try{
  const [out]=await once(server.stdout,'data'),url=String(out).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser=await chromium.launch({channel:'chrome'});
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await ctx.addInitScript(()=>{
   const get=Storage.prototype.getItem,put=Storage.prototype.setItem;
   const where=(obj,key)=>key==='workout.settings'&&get.call(obj,'fixture.moved')?'fixture.settings.v2':key;
   Storage.prototype.getItem=function(k){return get.call(this,where(this,k));};
   Storage.prototype.setItem=function(k,v){
    if(k==='workout.settings'&&get.call(this,'fixture.failWrite'))throw new DOMException('Fixture write failed','QuotaExceededError');
    put.call(this,where(this,k),v);
   };
  });
  const p=await ctx.newPage(),errors=[],chats=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',req=>{if(req.url().endsWith('/api/axo/chat'))chats.push(req.url());});
  let selection;
  await p.route('**/api/axo/route',route=>{
   assert.deepEqual(Object.keys(route.request().postDataJSON()).sort(),['model','question']);
   assert.equal(route.request().headers()['x-workout-settings-tools'],'1');
   return route.fulfill({json:selection});
  });
  await p.goto(url);
  const open=async()=>{
   await p.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&navigator.serviceWorker.controller);
   await p.evaluate(()=>Object.defineProperty(WorkoutAccounts,'context',{value:{account:{kind:'owner'}}}));
   await p.locator('[data-tab=axo]').click();
  };
  await open();await p.locator('.ask-composer [data-kind=mode]').click();
  await p.getByRole('dialog').getByRole('button',{name:/^Axo Pro/}).click();
  const cards=p.locator('.axo-training-card'),area=p.locator('.ask-composer textarea');
  const sound='workout.rest_timer_sound',timer='workout.automatic_rest_timer';
  async function ask(text,id,enabled){
   selection=enabled===undefined?{tool:'get_setting',arguments:{setting:id}}:{tool:'set_setting',arguments:{setting:id,enabled}};
   const card=cards.nth(await cards.count());await area.fill(text);await area.press('Enter');await card.waitFor();return card;
  }
  const on=()=>p.evaluate(()=>WorkoutTracking.preferences().restSound);
  await (await ask('Does my rest alarm beep?',sound)).getByText('Rest timer sound is on.').waitFor();
  const changed=await ask('Mute the beep between sets',sound,false);
  await changed.getByRole('button',{name:'Undo'}).waitFor();assert.equal(await on(),false);
  const repeated=await ask('Mute it again',sound,false);assert.match(await repeated.innerText(),/already off/);
  assert.equal(await repeated.getByRole('button',{name:'Undo'}).count(),0);
  // Move the entire preference backing store; the saved chat contains only the public ID and undo receipt.
  await p.evaluate(()=>{
   const saved=localStorage.getItem('workout.settings');localStorage.setItem('fixture.settings.v2',saved);
   localStorage.removeItem('workout.settings');localStorage.setItem('fixture.moved','yes');
  });
  await p.reload();await open();
  await changed.getByRole('button',{name:'Undo'}).click();await changed.getByText('Rest timer sound is on again.').waitFor();assert.equal(await on(),true);
  const second=await ask('Mute the timer beep',sound,false);
  await p.getByRole('button',{name:'Settings',exact:true}).click();await p.locator('[data-section=tracking]').first().click();
  const toggle=p.locator('[data-setting-id="workout.rest_timer_sound"]');assert.equal(await toggle.isChecked(),false);
  await toggle.check();await p.waitForFunction(()=>WorkoutTracking.preferences().restSound===true);
  await toggle.uncheck();await p.waitForFunction(()=>WorkoutTracking.preferences().restSound===false);
  await p.locator('[data-action=settings-close]').click();
  await second.getByRole('button',{name:'Undo'}).click();await second.getByText(/no longer be undone/).waitFor();
  assert.equal(await on(),false);
  const timerCard=await ask('Disable automatic rest timers',timer,false);
  await (await ask('Make my rest timer audible',sound,true)).getByText('Turn on Rest timer to change this setting.').waitFor();
  assert.equal(await on(),false);
  const unavailable=await ask('Unsupported older binding','workout.unknown',true);assert.match(await unavailable.innerText(),/does not support/);
  await ctx.setOffline(true);
  await timerCard.getByRole('button',{name:'Undo'}).click();
  await timerCard.getByText('Rest timer is on again.').waitFor();assert.equal(await p.evaluate(()=>WorkoutTracking.preferences().restTimer),true);
  await ctx.setOffline(false);
  const catalogue=await p.evaluate(()=>WorkoutSettingCatalogue);
  for(const [id,entry] of Object.entries(catalogue)){
   if(id===sound||id===timer)continue;
   const status=await ask('Check '+entry.label,id),wasOn=(await status.innerText()).includes(' is on.');
   await status.getByText(entry.label+' is '+(wasOn?'on.':'off.'),{exact:true}).waitFor();
   const update=await ask('Change '+entry.label,id,!wasOn);
   await update.getByRole('button',{name:'Undo'}).waitFor();
   assert.equal(await p.evaluate(key=>JSON.parse(localStorage.getItem('workout.settings'))[key],entry.preference),!wasOn,id);
   await update.getByRole('button',{name:'Undo'}).click();
   await update.getByText(entry.label+' is '+(wasOn?'on':'off')+' again.',{exact:true}).waitFor();
  }
  await p.evaluate(()=>localStorage.setItem('fixture.failWrite','yes'));
  const failed=await ask('Enable the rest beep',sound,true);
  await failed.getByText(/could not be saved/i).waitFor();
  assert.equal(await on(),false);
  assert.equal(await failed.getByRole('button',{name:'Undo'}).count(),0);
  await p.evaluate(()=>localStorage.removeItem('fixture.failWrite'));
  assert.deepEqual(errors,[]);assert.deepEqual(chats,[]);
  console.log('PASS settings read/write, native Settings parity, storage relocation, reload, redundant writes, stale and offline Undo, dependencies and unsupported IDs.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
