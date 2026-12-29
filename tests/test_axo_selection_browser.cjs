/* Exercise real touch holds and keyboard selection in a disposable browser profile. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {chromium}=require('playwright');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'axo-selection-'));
  const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'qa.db')]);
  let browser;
  try{
    const [banner]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server exited');})]);
    const origin=banner.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const context=await browser.newContext({viewport:{width:320,height:620},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    const page=await context.newPage();
    page.setDefaultTimeout(6500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const storeKey='workout.askAxo.v1';
    const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storeKey);
    const ready=()=>page.waitForFunction(()=>window.WorkoutStore?.getState().initialized && !document.getElementById('app-launch'));
    await page.goto(origin);
    await ready();
    await page.evaluate(key=>{
      const threads=Array.from({length:18},(_,i)=>({topic:'sets',id:'chat-'+i,time:Date.now()-i,
        name:i===2?'Keep this draft':i<2?'Same title':'Chat '+i,pinned:i===0}));
      threads[2].draft='Continue here';
      localStorage.setItem(key,JSON.stringify({threads,open:'chat-2',draft:'Separate draft'}));
    },storeKey);
    await page.reload();
    await ready();
    const axo=()=>page.locator('.bottom-nav [data-tab=axo]').click();
    const open=()=>page.locator('.ask-screen [data-kind=history]').click();
    await axo();
    await open();
    const panel=page.locator('.ask-drawer[open]');
    const button=(kind,id)=>panel.locator('[data-kind="'+kind+'"]'+(id?'[data-value="'+id+'"]':''));
    const search=panel.getByRole('searchbox');
    const heading=panel.locator(':scope > header h2');
    const cdp=await context.newCDPSession(page);
    const touch=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
    const point=async id=>{
      const r=await button('open',id).boundingBox();
      return {x:r.x+r.width/2,y:r.y+r.height/2};
    };
    for(const width of [320,390,768]){
      await page.setViewportSize({width,height:700});
      const header=await panel.locator(':scope > header').boundingBox(),compose=await button('new').boundingBox();
      assert(Math.abs(compose.x+compose.width-header.x-header.width)<=1,'Compose aligns with the drawer content edge');
      await button('manage','chat-0').tap();
      const menu=panel.getByRole('dialog',{name:'Conversation options'}),box=await menu.boundingBox();
      const anchor=await button('manage','chat-0').boundingBox();
      assert(Math.abs(box.x+box.width-anchor.x-anchor.width)<=1 && Math.abs(box.y-anchor.y-anchor.height-4)<=1);
      assert(box.width<=202 && await menu.getByRole('button').count()===4);
      assert.equal(await menu.locator('header').getAttribute('class'),'sr-only');
      await page.touchscreen.tap(box.x-3,box.y+8);
      await menu.waitFor({state:'detached'});
    }
    const start=await point('chat-1');
    await touch('touchStart',start);
    await touch('touchMove',{x:start.x,y:start.y-60});
    await page.waitForTimeout(600);
    await touch('touchEnd');
    assert.equal(await heading.innerText(),'Conversations');
    await button('open','chat-0').scrollIntoViewIfNeeded();
    await touch('touchStart',await point('chat-0'));
    await panel.getByText('1 selected',{exact:true}).waitFor();
    await touch('touchEnd');
    assert.equal(await button('toggle','chat-0').getAttribute('aria-pressed'),'true');
    await search.fill('Chat 5');
    await button('toggle','chat-5').tap();
    assert.equal(await heading.innerText(),'2 selected');
    await button('delete-selected').click();
    await panel.getByRole('heading',{name:'Delete 2 conversations?'}).waitFor();
    assert(await button('cancel').evaluate(el=>el===document.activeElement && el.getBoundingClientRect().height>=44));
    for(const kind of ['cancel','finish-selection']){
      const style=await button(kind).evaluate(el=>{
        const css=getComputedStyle(el);
        return [css.borderTopWidth,css.outlineStyle,css.boxShadow,css.backgroundColor];
      });
      assert.deepEqual(style.slice(0,3),['0px','none','none']);
      assert.notEqual(style[3],'rgba(0, 0, 0, 0)');
    }
    await page.keyboard.press('Escape');
    assert.equal(await heading.innerText(),'2 selected');
    assert.equal((await stored()).threads.length,18);

    // A failed local write must leave every selected conversation available for retry.
    await page.evaluate(()=>{
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        if(key==='workout.askAxo.v1'){Storage.prototype.setItem=write;throw Error('test write failure');}
        return write.call(this,key,value);
      };
    });
    await button('delete-selected').click();
    await button('remove').click();
    await panel.getByRole('alert').waitFor();
    assert.equal((await stored()).threads.length,18);
    await button('remove').click();
    const after=await stored();
    assert.deepEqual(after.threads.map(t=>t.id),Array.from({length:18},(_,i)=>'chat-'+i).filter(id=>!['chat-0','chat-5'].includes(id)));
    assert.equal(after.open,'chat-2');
    assert.equal(after.threads.find(t=>t.id==='chat-2').draft,'Continue here');
    await search.fill('');
    const choose=async id=>{
      await button('manage',id).focus();
      await page.keyboard.press('Enter');
      const row=button('select');
      assert(await row.evaluate(el=>el.closest('.action-list') && el.querySelector('svg') &&
        el.getBoundingClientRect().height>=44 && parseFloat(getComputedStyle(el).outlineOffset)<0));
      await row.click();
    };
    await choose('chat-2');
    await button('toggle','chat-2').press('Space');
    assert(await button('delete-selected').isDisabled());
    await page.keyboard.press('Escape');
    assert.equal(await heading.innerText(),'Conversations');
    await choose('chat-2');
    await button('toggle','chat-1').press('Enter');
    await button('delete-selected').click();
    await button('remove').click();
    assert.equal((await stored()).open,undefined);
    assert.equal((await stored()).threads.length,14);
    await button('back').click();
    assert.equal(await page.locator('.ask-composer textarea').inputValue(),'Separate draft');
    await page.waitForFunction(()=>navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await ready();
    await axo();
    await open();
    assert.equal(await button('open').count(),14);
    // A second tab may save a conversation while a delete confirmation is open.
    const other=await context.newPage();
    await other.goto(origin);
    await choose('chat-3');
    await button('delete-selected').click();
    await other.evaluate(key=>{
      const state=JSON.parse(localStorage.getItem(key));
      state.threads.push({id:'newer-chat',topic:'sets',time:Date.now()});
      localStorage.setItem(key,JSON.stringify(state));
    },storeKey);
    await button('remove').click();
    await panel.getByRole('alert').waitFor();
    assert.equal((await stored()).threads.length,15);
    await page.reload();
    await ready();
    await axo();
    await open();
    await choose('chat-3');
    // Include every remaining ID once and confirm the empty state.
    for(const row of await button('toggle').all()){
      if(await row.getAttribute('aria-pressed')==='false')await row.click();
    }
    assert.equal(await heading.innerText(),'15 selected');
    await button('delete-selected').click();
    await button('remove').click();
    await panel.getByText('No conversations yet').waitFor();
    assert.equal((await stored()).threads.length,0);
    assert.deepEqual(errors,[]);
    console.log('Axo selection passed touch, scrolling, menu and keyboard, filtered and pinned chats, cancellation, failed-write retry, drafts and offline reload.');
  }finally{
    await browser?.close();
    server.kill();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
