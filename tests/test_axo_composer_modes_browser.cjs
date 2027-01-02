// Exercise the shipped composer with an old draft in a disposable browser profile.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'axo-composer-'));
  const server = spawn('python3', ['-B', 'server.py', '--port', '0', '--db', path.join(dir, 'qa.db')]);
  let browser;
  try {
    const [line] = await once(server.stdout, 'data');
    const url = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const ctx = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    await page.waitForFunction(() => WorkoutStore.getState().initialized && navigator.serviceWorker.controller);
    const draft = 'Keep my question about the workout';
    await page.evaluate(draft => localStorage.setItem('workout.askAxo.v1',JSON.stringify({threads:[],draft})), draft);
    await page.reload();
    const open = async () => {
      await page.locator('.bottom-nav [data-tab=axo]').click();
      await page.locator('.ask-composer textarea').waitFor();
    };
    await open();
    const field = page.locator('.ask-composer textarea');
    const mode = page.locator('.ask-composer [data-kind=mode]');
    const privacy = page.locator('.ask-composer [data-kind=privacy]');
    const send = page.locator('.ask-composer [data-kind=send]');
    const menu = page.getByRole('dialog');
    assert.equal(await field.inputValue(),draft);
    assert.equal(await mode.innerText(),'Help Search');
    assert.equal(await field.getAttribute('aria-label'),'Search the app guide');
    const flat = async locator => {
      const style=await locator.evaluate(el=>{
        const s=getComputedStyle(el);
        return [s.outlineStyle,s.boxShadow,s.borderTopWidth];
      });
      assert.deepEqual(style,['none','none','0px']);
    };
    const prompt=page.getByRole('button',{name:'Browse help topics',exact:true});
    await flat(prompt);
    await field.tap();
    await flat(field);
    await flat(page.locator('.ask-composer'));
    await mode.tap();
    const selected=menu.locator('[aria-pressed=true]');
    await flat(selected);
    assert.equal(await selected.locator('svg').count(),1);
    await page.keyboard.press('Tab');
    const focused=menu.locator('button:focus-visible');
    const rowStyle=el=>({
      decoration:getComputedStyle(el).textDecorationLine,
      background:getComputedStyle(el).backgroundColor,
      titleWeight:Number(getComputedStyle(el.querySelector('strong')).fontWeight),
      detailWeight:Number(getComputedStyle(el.querySelector('small')).fontWeight)
    });
    const checkedStyle=await selected.evaluate(rowStyle),focusStyle=await focused.evaluate(rowStyle);
    assert.equal(checkedStyle.decoration,'none');
    assert.equal(focusStyle.decoration,'none');
    assert(checkedStyle.titleWeight>checkedStyle.detailWeight);
    assert.notEqual(checkedStyle.background,'rgba(0, 0, 0, 0)');
    assert.notEqual(focusStyle.background,checkedStyle.background);
    await page.keyboard.press('Shift+Tab');
    assert(await selected.evaluate(el=>el===document.activeElement));
    assert.equal((await selected.evaluate(rowStyle)).decoration,'none');
    await page.keyboard.press('Escape');
    await flat(mode);
    assert.equal(await mode.evaluate(el=>el===document.activeElement),true);
    const requests = [];
    ctx.on('request',req=>requests.push(req));
    await ctx.setOffline(true);
    for(const width of [320,390,768]){
      await page.setViewportSize({width,height:844});
      await page.waitForFunction(width=>innerWidth===width,width);
      const {fieldBottom,buttons}=await page.locator('.ask-composer').evaluate(composer=>({
        fieldBottom:composer.querySelector('textarea').getBoundingClientRect().bottom,
        buttons:[...composer.querySelectorAll('.ask-composer-tools button')].map(button=>{
          const {x,y,width,height}=button.getBoundingClientRect();return {x,y,width,height};
        })
      }));
      assert.equal(buttons.length,6);
      for(const button of buttons){
        assert(button.y>=fieldBottom-1);
        assert(button.x>=0 && button.x+button.width<=width+1 && button.height>=44,JSON.stringify({width,buttons}));
      }
      await mode.click();
      const rect=await menu.boundingBox();
      assert(rect.x>=0 && rect.x+rect.width<=width);
      assert(rect.y>=0 && rect.y+rect.height<=(await mode.boundingBox()).y);
      await page.keyboard.press('Escape');
      assert(await mode.evaluate(el=>el===document.activeElement));
    }
    await page.setViewportSize({width:390,height:844});
    await mode.click();
    await menu.getByRole('button',{name:/^Axo Pro/}).click();
    assert.equal(await mode.innerText(),'Axo Pro');
    assert(await send.isDisabled());
    await mode.click();
    await menu.getByRole('button',{name:/Model information/}).click();
    assert.equal(await menu.getByRole('button',{name:/^GPT-6.1 Terra/}).getAttribute('aria-pressed'),'true');
    await menu.getByRole('button',{name:/^GPT-6.3 Astra/}).click();
    const info=page.locator('.ask-composer [data-kind=model]');
    assert.match(await info.getAttribute('aria-label'),/Astra/);
    await field.press('Enter');
    assert.equal(await field.inputValue(),draft);
    assert.equal(await page.locator('.ask-turn').count(),0);
    await privacy.click();
    assert.equal(await menu.getByRole('button',{name:/^Ask each time/}).getAttribute('aria-pressed'),'true');
    await menu.getByRole('button',{name:/^Allow relevant data/}).click();
    await privacy.click();
    await menu.getByRole('button',{name:/^Never share/}).click();
    assert.equal(requests.filter(req=>req.method()==='POST'||!req.url().startsWith(url+'/')).length,0);
    await page.evaluate(()=>{
      const saved=JSON.parse(localStorage.getItem('workout.askAxo.v1'));
      saved.composer.mode='coach';
      localStorage.setItem('workout.askAxo.v1',JSON.stringify(saved));
    });
    await page.reload();
    await open();
    assert.match(await info.getAttribute('aria-label'),/Astra/);
    assert.equal(await mode.innerText(),'Axo Pro');
    assert.match(await privacy.getAttribute('aria-label'),/Never share/);
    assert.equal(await field.inputValue(),draft);
    await page.getByRole('button',{name:'More questions'}).click();
    await page.getByRole('button',{name:'Plan my training week'}).click();
    assert((await field.inputValue()).includes('Plan my training week'));
    await mode.click();
    await page.mouse.click(5,15);
    assert.equal(await menu.count(),0);
    await mode.click();
    await menu.getByRole('button',{name:/^Help Search/}).click();
    assert(await send.isEnabled());
    await field.fill('Where do I start?');
    await send.click();
    await page.locator('[data-axo-guide]').waitFor();
    await ctx.setOffline(false);
    // Keep all accounts and API replies synthetic, including the follow-up history.
    await page.evaluate(()=>{
      Object.defineProperty(WorkoutAccounts,'context',{value:{account:{kind:'owner'}}});
      window.chatRequests=[];
      const original=window.fetch;
      window.fetch=(path,options)=>{
        if(path==='/api/axo/route')return Promise.resolve(Response.json({tool:'general_chat',arguments:{}}));
        if(path!=='/api/axo/chat')return original(path,options);
        chatRequests.push(JSON.parse(options.body));
        if(chatRequests.length===1){
          const bytes=new TextEncoder();
          const stream=new ReadableStream({start(controller){
            const emit=value=>controller.enqueue(bytes.encode('data: '+JSON.stringify(value)+'\n\n'));
            window.reportActivity=(activity,state)=>emit({activity,state});
            window.beginReply=()=>emit({delta:'Synthetic'});
            window.finishReply=()=>{
              emit({delta:' reply <b>plain text</b>'});
              emit({reply:'Synthetic reply <b>plain text</b>'});
              controller.close();
            };
          }});
          return Promise.resolve(new Response(stream,{headers:{'Content-Type':'text/event-stream'}}));
        }
        if(chatRequests.length===4){
          return Promise.resolve(new Response('data: {"delta":"unfinished"}\n\n',
            {headers:{'Content-Type':'text/event-stream'}}));
        }
        return Promise.resolve(Response.json(chatRequests.length===3?
          {message:'OpenAI reached a usage limit.'}:{reply:'Synthetic reply <b>plain text</b>'},
          {status:chatRequests.length===3?429:200}));
      };
    });
    await mode.click();
    await menu.getByRole('button',{name:/^Axo Pro/}).click();
    assert.equal(await page.locator('.ask-composer [data-pro-preview]').count(),0);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await field.fill('First sample');
    await send.click();
    const loadingLine=page.locator('[data-provider-activity]');
    await loadingLine.getByText('Thinking…',{exact:true}).waitFor();
    await page.evaluate(()=>reportActivity('guessed_tool','started'));
    assert.equal(await loadingLine.innerText(),'Thinking…');
    await page.evaluate(()=>reportActivity('web_search','started'));
    await loadingLine.getByText('Searching the web…').waitFor();
    await page.evaluate(()=>reportActivity('web_search','finished'));
    await loadingLine.getByText('Thinking…').waitFor();
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await loadingLine.evaluate(el=>getComputedStyle(el).animationName),'none');
    await page.emulateMedia({reducedMotion:'no-preference'});
    assert.equal(await page.locator('[data-live-reply]').innerText(),'');
    assert.equal(await page.getByText('Sending…',{exact:true}).count(),0);
    await page.evaluate(()=>{
      window.revealed=[];
      const reply=document.querySelector('[data-live-reply]');
      new MutationObserver(()=>revealed.push(reply.textContent)).observe(reply,{childList:true});
    });
    assert.equal(await field.inputValue(),'');
    assert(await send.isDisabled());
    await page.evaluate(()=>window.beginReply());
    await page.waitForFunction(()=>revealed.some(text=>text.length>0 && text.length<'Synthetic'.length));
    await field.fill('First sample');
    await page.locator('[data-live-reply]').filter({hasText:/^Synthetic$/}).waitFor();
    assert(await loadingLine.isHidden());
    await page.evaluate(()=>window.finishReply());
    await page.getByText('Synthetic reply <b>plain text</b>',{exact:true}).waitFor();
    assert.equal(await field.inputValue(),'First sample');
    assert.equal(await page.locator('[data-provider-activity]').count(),0);
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await page.evaluate(()=>chatRequests[0].model),'gpt-6.3-astra');
    assert.equal(await info.count(),0);
    await page.evaluate(()=>document.documentElement.style.setProperty('--safe-bottom','34px'));
    await field.evaluate(el=>el.blur());
    const restingBottom=await page.locator('.bottom-nav').evaluate(el=>el.getBoundingClientRect().bottom);
    await field.focus();
    await page.evaluate(()=>{
      for(const [key,value] of Object.entries({height:480,offsetTop:100}))
        Object.defineProperty(visualViewport,key,{configurable:true,value});
      visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.waitForSelector('[data-chat-typing]');
    await page.locator('.ask-thread p').last().tap();
    // Model the recording: the keyboard closes but its accessory-height
    // strip remains excluded from the reported layout viewport.
    await page.setViewportSize({width:390,height:restingBottom-47});
    await page.evaluate(()=>{
      delete visualViewport.height;
      delete visualViewport.offsetTop;
      visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(()=>!document.querySelector('[data-chat-typing]'));
    const dock=await page.evaluate(()=>({
      nav:document.querySelector('.bottom-nav').getBoundingClientRect().bottom,
      footer:document.querySelector('.ask-footer').getBoundingClientRect().bottom,
      navTop:document.querySelector('.bottom-nav').getBoundingClientRect().top,
      height:innerHeight
    }));
    assert(dock.height===restingBottom-47 && Math.abs(dock.nav-restingBottom)<2 && Math.abs(dock.footer-dock.navTop)<2,JSON.stringify(dock));
    // A second focus starts while the reported height is still short.
    await field.focus();
    await page.evaluate(()=>{
      Object.defineProperty(visualViewport,'height',{configurable:true,value:480});
      visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.waitForSelector('[data-chat-typing]');
    await field.press('Escape');
    await page.evaluate(()=>{delete visualViewport.height;visualViewport.dispatchEvent(new Event('resize'));});
    await page.waitForFunction(()=>!document.querySelector('[data-chat-typing]'));
    assert.equal(await page.locator('.bottom-nav').evaluate(el=>el.getBoundingClientRect().bottom),restingBottom);
    await page.setViewportSize({width:844,height:390});
    await page.waitForFunction(()=>Math.abs(document.querySelector('.bottom-nav').getBoundingClientRect().bottom-390)<2);
    await page.setViewportSize({width:390,height:844});
    await mode.click();
    await menu.getByRole('button',{name:/Model information/}).click();
    await menu.getByRole('button',{name:/^GPT-6.1 Terra/}).click();
    await field.fill('Another question');
    await send.click();
    await page.waitForFunction(()=>window.chatRequests.length===2);
    assert.equal(await page.evaluate(()=>chatRequests[1].model),'gpt-6.1-terra');
    const turns=await page.evaluate(()=>chatRequests[1].messages);
    assert.deepEqual(turns,[
      {role:'user',content:'First sample'},
      {role:'assistant',content:'Synthetic reply <b>plain text</b>'},
      {role:'user',content:'Another question'}
    ]);
    await field.fill('Keep on failure');
    await send.click();
    await page.getByText('OpenAI reached a usage limit.',{exact:true}).waitFor();
    assert.equal(await field.inputValue(),'Keep on failure');
    await send.click();
    await page.getByText('The reply was interrupted. Your draft is saved.',{exact:true}).waitFor();
    assert.equal(await field.inputValue(),'Keep on failure');
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('workout.askAxo.v1')));
    assert.equal(saved.threads.find(t=>t.topic==='chat').messages.length,4);
    // Send from older history, then change keyboard height under a long live reply.
    await page.evaluate(()=>{
      const saved=JSON.parse(localStorage.getItem('workout.askAxo.v1'));
      const chat=saved.threads.find(thread=>thread.topic==='chat');
      chat.messages=Array.from({length:60},(_,i)=>({
        role:i%2?'assistant':'user',content:'Earlier message '+i
      }));
      localStorage.setItem('workout.askAxo.v1',JSON.stringify(saved));
    });
    await page.reload();
    await open();
    await page.evaluate(()=>{
      Object.defineProperty(WorkoutAccounts,'context',{value:{account:{kind:'owner'}}});
      const original=window.fetch;
      window.fetch=(path,options)=>{
        if(path==='/api/axo/route')return Promise.resolve(Response.json({tool:'general_chat',arguments:{}}));
        if(path!=='/api/axo/chat')return original(path,options);
        const stream=new ReadableStream({start(controller){
          window.writeReply=event=>controller.enqueue(new TextEncoder().encode('data: '+JSON.stringify(event)+'\n\n'));
        }});
        return Promise.resolve(new Response(stream,{headers:{'Content-Type':'text/event-stream'}}));
      };
    });
    const transcript=page.locator('.ask-thread');
    const atBottom=()=>page.waitForFunction(()=>{
      const el=document.querySelector('.ask-thread');
      return el.scrollHeight-el.clientHeight-el.scrollTop<2;
    },null,{timeout:3000});
    await field.fill('Follow this reply');
    await transcript.evaluate(el=>{el.scrollTop=0;});
    assert(await transcript.evaluate(el=>el.scrollHeight-el.clientHeight>300));
    await field.press('Enter');
    await loadingLine.waitFor();
    await atBottom();
    const keyboardHeight=height=>page.evaluate(height=>{
      if(height)Object.defineProperty(visualViewport,'height',{configurable:true,value:height});
      else delete visualViewport.height;
      visualViewport.dispatchEvent(new Event('resize'));
    },height);
    await keyboardHeight(440);
    await page.waitForSelector('[data-chat-typing]');
    await atBottom();
    const paragraph='A synthetic line of the reply.\n'.repeat(40);
    await page.evaluate(delta=>writeReply({delta}),paragraph);
    await page.waitForFunction(text=>document.querySelector('[data-live-reply]').textContent===text,paragraph);
    await atBottom();
    await field.press('Escape');
    await keyboardHeight(null);
    await page.waitForFunction(()=>!document.querySelector('[data-chat-typing]'));
    await atBottom();
    await field.focus();
    await keyboardHeight(440);
    await page.waitForSelector('[data-chat-typing]');
    await atBottom();
    await transcript.evaluate(el=>{el.scrollTop=80;});
    await page.evaluate(()=>writeReply({delta:'Still generating.\n'}));
    await page.waitForFunction(()=>document.querySelector('[data-live-reply]').textContent.includes('Still generating.'));
    assert(Math.abs(await transcript.evaluate(el=>el.scrollTop)-80)<2,'streaming pulled the reader out of history');
    await transcript.evaluate(el=>{el.scrollTop=el.scrollHeight;});
    await page.evaluate(delta=>writeReply({delta}),paragraph);
    await page.waitForFunction(text=>document.querySelector('[data-live-reply]').textContent.endsWith(text),paragraph);
    await atBottom();
    await transcript.evaluate(el=>{el.scrollTop=80;});
    await page.evaluate(reply=>{
      writeReply({delta:'Last line.'});
      writeReply({reply});
    },paragraph+'Still generating.\n'+paragraph+'Last line.');
    await page.waitForFunction(()=>!document.querySelector('[data-live-reply]'));
    assert(Math.abs(await transcript.evaluate(el=>el.scrollTop)-80)<2,'finishing pulled the reader out of history');
    assert.deepEqual(errors,[]);
    console.log('Passed two-row layout, menu placement, modes, permissions, offline persistence, legacy draft, private preview, send, streaming and keyboard scroll anchoring.');
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
