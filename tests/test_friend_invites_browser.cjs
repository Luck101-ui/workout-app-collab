/* Phone-sized normal Social entry, synthetic identities and camera frames. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {once} = require('node:events');
const {spawn} = require('node:child_process');
const {chromium} = require('playwright');

(async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'workout-friend-pass-'));
  const server = spawn('python3', ['-B', 'server.py', '--port', '0', '--db', path.join(folder,'fixture.db')]);
  let browser;
  try {
    const [line] = await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Fixture stopped');})]);
    const url = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH||(fs.existsSync(chrome)?chrome:undefined)});
    const context = await browser.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true,
      reducedMotion:'no-preference',serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});
    const p = await context.newPage();
    p.setDefaultTimeout(9000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const token='unit'.repeat(8);
    let accepts=0,creations=0,release,expired=false;
    const firstCreate=new Promise(resolve=>{release=resolve;});
    await p.route('**/api/accounts/context',r=>r.fulfill({json:{
      account:{id:'owner',kind:'owner',name:'Oak',url:'/'},sync_id:'test',community:true}}));
    await p.route('**/api/community',async r=>{
      const state=await p.evaluate(()=>({...WorkoutGroups.initial(),actorId:'presence:own',connected:true}));
      return r.fulfill({json:{state}});
    });
    await p.route('**/api/friends',async r=>{
      const body=r.request().postDataJSON();
      if(body.action==='create'){if(++creations===1)await firstCreate;return r.fulfill({json:{token,expires:new Date(Date.now()+86400000).toISOString()}});}
      assert.equal(body.token,token);
      if(expired)return r.fulfill({status:400,json:{error:'invite',message:'This invitation is unavailable. Ask for a fresh link.'}});
      if(body.action==='accept')accepts++;
      return r.fulfill({json:{name:'Fern',connected:accepts>0}});
    });
    await p.goto(url);
    await p.waitForFunction(()=>window.WorkoutGroupsStore?.get()&&!document.querySelector('#app-launch'));
    await p.locator('[data-tab=groups]').click();
    await p.locator('[data-action=groups-find-friends]').first().click();
    assert.equal(await p.getByRole('button',{name:'My invite link & QR code'}).count(),0);
    const qr=p.locator('[data-friend-qr]');
    const sheet=p.locator('#modal-root .sheet');
    const share=p.getByRole('button',{name:'Share link'}),scan=p.getByRole('button',{name:'Scan code'});
    assert(await share.isDisabled());
    await sheet.evaluate(async el=>{window.openingSheet=el;await Promise.allSettled(el.getAnimations().map(a=>a.finished));});
    const before=await sheet.boundingBox();
    release();
    await qr.waitFor();
    assert(await sheet.evaluate(el=>el===window.openingSheet));
    assert(Math.abs((await sheet.boundingBox()).y-before.y)<1);
    assert.equal((await share.boundingBox()).y,(await scan.boundingBox()).y);
    assert.equal(await share.locator('svg').count(),1);assert.equal(await scan.locator('svg').count(),1);
    assert.equal(await p.getByText('More invite options').count(),0);
    const bounds=await qr.boundingBox();
    assert(bounds.width>=180&&bounds.width===bounds.height);
    await p.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:undefined}));
    await share.click();
    const link=await p.evaluate(()=>navigator.clipboard.readText());
    assert.equal(link,url+'/api/open-workout?friend=1#friend='+token);
    await p.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.sharedInvite=data.url;}}));
    await p.getByRole('button',{name:'Share link'}).click();
    assert.equal(await p.evaluate(()=>window.sharedInvite),link);
    const image=await qr.evaluate(node=>new XMLSerializer().serializeToString(node));
    await p.evaluate(async svg=>{
      const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
      await image.decode();
      const canvas=document.createElement('canvas');canvas.width=480;canvas.height=480;
      const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,480,480);
      const pass=WorkoutFriendQR.decode(ctx.getImageData(0,0,480,480).data,480,480);
      if(!pass)throw Error('Displayed QR cannot be decoded');
      navigator.mediaDevices.getUserMedia=async()=>{
        const stream=canvas.captureStream(10);window.testCamera=stream.getVideoTracks()[0];
        setTimeout(()=>ctx.drawImage(image,0,0,480,480),80);return stream;
      };
    },image);
    if(process.env.QA_OUT)await p.screenshot({path:path.join(process.env.QA_OUT,'friend-pass.png')});
    await p.locator('.sheet-grabber').click();
    await p.locator('[data-action=groups-find-friends]').first().click();
    await scan.click();
    await p.getByRole('button',{name:'Add friend',exact:true}).waitFor();
    assert.equal(await p.locator('[data-friend-person] strong').textContent(),'Fern');
    assert.equal(accepts,0);
    assert.equal(await p.evaluate(()=>window.testCamera.readyState),'ended');
    await p.getByRole('button',{name:'Later in Messages'}).click();
    await p.reload();
    await p.waitForFunction(()=>window.WorkoutGroupsStore?.get()&&!document.querySelector('#app-launch'));
    await p.locator('[data-tab=groups]').click();
    await p.locator('[data-action=share-inbox]').first().click();
    const accept=p.getByRole('button',{name:'Accept request from Fern'});
    await accept.waitFor();
    await accept.click();
    await p.getByText('No pending requests',{exact:true}).waitFor();
    await p.locator('.sheet-grabber').click();
    await p.waitForFunction(()=>!document.querySelector('[data-friend-pass]'));
    assert.equal(accepts,1);assert.equal(creations,2);
    await p.locator('[data-action=groups-find-friends]').first().click();
    await p.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('Camera permission denied');};});
    await scan.click();
    await p.getByText('Camera unavailable.',{exact:false}).waitFor();
    await p.getByRole('button',{name:'Paste a link instead'}).click();
    await p.locator('[data-friend-url]').fill(link);
    await p.getByRole('button',{name:'Continue',exact:true}).click();
    await p.getByText('Already friends',{exact:true}).waitFor();
    await p.getByRole('button',{name:'Done',exact:true}).click();
    assert.equal(accepts,1);
    // Reopening a received link keeps one request. A pass used elsewhere
    // disappears on the next acceptance attempt; no friendship is created.
    accepts=0;
    async function openIncoming(){
      await p.evaluate(value=>{location.hash='friend='+value;},token);
      await p.getByRole('button',{name:'Later in Messages'}).click();
    }
    await openIncoming();
    await openIncoming();
    await p.route('**/api/accounts/presence',r=>r.fulfill({json:{
      me:{id:'fixture',enabled:false},viewers:[],friends:[],threads:[],venues:{},options:{},server_now:Date.now()/1000
    }}));
    await p.locator('[data-action=share-inbox]').first().click();
    await accept.waitFor();
    assert.equal(await p.locator('[data-friend-request]').count(),1);
    expired=true;
    await accept.click();
    await p.getByText('No pending requests',{exact:true}).waitFor();
    await p.locator('.sheet-grabber').click();
    assert.equal(accepts,0);
    expired=false;
    let attempts=0;
    await p.route('**/api/friends',r=>++attempts===1?r.fulfill({status:503,json:{message:'Try again when online.'}}):r.fallback());
    await p.locator('[data-action=groups-find-friends]').first().click();
    await p.getByText('Try again when online.').waitFor();
    assert.equal(await p.getByRole('button',{name:'Copy link'}).count(),0);
    await p.getByRole('button',{name:'Try again',exact:true}).click();
    await qr.waitFor();
    assert.deepEqual(errors,[]);
    console.log('Stable sheet, inline actions, share fallback, decodable QR, camera, deferred inbox acceptance and replay passed at 375 × 667.');
  }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
