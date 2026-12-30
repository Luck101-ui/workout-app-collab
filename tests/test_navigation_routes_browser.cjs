// Follow each documented route in the installed web shell using disposable records.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const controls=require('../manual/navigation.json');
const topics=require('../manual/axo-catalogue.json').topics.filter(t=>t.route);
const route=key=>controls[key].parent?[...route(controls[key].parent),key]:[key];
const parents=new Set(Object.values(controls).map(c=>c.parent));
const leaves=Object.keys(controls).filter(k=>!parents.has(k));

async function follow(page,key){
  for(const id of route(key)){
    const {selector,label,name}=controls[id];
    // Some controls only appear for a running timer, active filter or existing record.
    if(id==='preset-undo')await page.locator(controls['preset-select'].selector).click();
    if(id==='clear-library')await page.locator('[data-action=library-toggle-performed]').click();
    if(id==='clear-collection')await page.locator('[data-search=collection]').fill('Example');
    if(['timer-more','timer-less','timer-end'].includes(id)){
      await page.locator('[data-action=timer-open]').click();
      await page.locator('[data-action=manual-timer][data-seconds="90"]').click();
    }
    const matches=page.locator(selector).filter({visible:true});
    const control=['vote','contact'].includes(id)?matches.filter({hasText:name}):matches;
    await control.waitFor();
    const actual=await control.evaluate(el=>{
      const label=el.labels?.[0]?.cloneNode(true);
      label?.querySelectorAll('select,input').forEach(child=>child.remove());
      return (el.getAttribute('aria-label')||label?.textContent||el.innerText).replace(/\s+/g,' ').trim();
    });
    const expected=(name||label).replace('{label}',label);
    if(id==='set-seconds')assert.match(await control.locator('xpath=ancestor::section[1]').locator('.set-row.header').innerText(),/Seconds/i);
    if(id==='exercise')assert(actual.startsWith(expected+' '),id+' '+actual);
    else assert.equal(actual,expected,id);
    assert(await control.isEnabled(),id+' disabled');
    // Never submit, change a setting or confirm an action at the destination.
    if(id!==key&&id!=='active')await control.click();
  }
}

async function compare(page){
  const chats=await page.evaluate(()=>{
    const {resolve,view}=WorkoutAxoGuide;
    const {sections}=WorkoutManual.navigation;
    const manual=WorkoutManual.entries.find(e=>e.id==='screen.axo');
    return Object.entries({
      'new-chat':'How do I open a new chat?', 'search-chat':'Where can I search old conversations?',
      'pin':'How can I pin a chat?', 'rename-save':'Can I rename an Axo conversation?',
      'delete-chats':'How do I delete several chats?', 'show-axo':'How do I hide the Axo tab?'
    }).map(([key,question])=>{
      const reply=view(resolve(question,null,true));
      const content=manual.sections.find(([heading])=>heading===sections[key])?.[1];
      return {key,content,steps:reply.lines.join('\n\n')};
    });
  });
  for(const {key,content,steps} of chats)assert.equal(steps,content,key);
  const results=await page.evaluate(topics=>topics.map(({id,entry})=>{
    const where=WorkoutAxoGuide.view({page:'answer',id,facet:'where'});
    const how=WorkoutAxoGuide.view({page:'answer',id,facet:'how'});
    const article=WorkoutManual.entries.find(e=>e.id===entry);
    return {location:article.location,body:article.body,entry:how.entry,where:where.lines,
      instructions:[how.prerequisite,...how.lines].filter(Boolean).join('\n\n')};
  }),topics);
  for(const [i,t] of topics.entries()){
    const r=results[i],expected=route(t.route).map(k=>controls[k].label).join(' → ');
    assert.equal(r.entry,t.entry,t.id);
    assert.deepEqual(r.where,[expected],t.id);
    if(t.entry!=='screen.axo')assert.equal(r.location,expected,t.id);
    assert(r.body.replace(/\s+/g,' ').includes(r.instructions.replace(/\s+/g,' ')),t.id+' must use the manual steps: '+r.instructions);
  }
}

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workout-navigation-'));
  const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'qa.db')],{stdio:['ignore','pipe','ignore']});
  let browser;
  try{
    const [info]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Test server stopped');})]);
    const url=String(info).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(fs.existsSync(chrome)?chrome:undefined)});
    const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(5000);
    await page.addInitScript(()=>{
      const record=sessionStorage.getItem('test-record');
      localStorage.setItem('workout.settings',JSON.stringify({dashboard:record?JSON.parse(record):undefined,navigationVersion:2,coreDashboard:true,coreAnalytics:true,
        templates:true,workspaceStart:'dashboard',theme:'graphite',axoEnabled:true,restTimer:true,advancedSetMeasures:true,warmupEnabled:true,dropEnabled:true,failureEnabled:true,rirEnabled:true,rpeEnabled:true}));
      localStorage.setItem('workout.askAxo.v1',JSON.stringify({threads:[
        {id:'route-chat',time:Date.now(),topic:'guide',name:'Sample chat'}]}));
    });
    const load=async()=>{
      await page.goto(url);
      await page.waitForFunction(()=>window.WorkoutStore?.getState().initialized&&!document.getElementById('app-launch'));
    };
    await load();
    await page.evaluate(async()=>{
      await WorkoutStore.save('template',{id:'sample-t',name:'Sample template',folder:'Sample folder',notes:'',archived:false,version:0,exercises:[]});
      await WorkoutStore.save('session',{id:'sample',name:'Sample workout',notes:'',template_id:null,status:'completed',
        started_at:'2026-11-26T08:00:00.000Z',ended_at:'2026-11-26T09:00:00.000Z',version:0,exercises:[
          {id:'sample-ex',exercise_id:'ex-goblet-squat',name:'Goblet Squat',body_part:'Legs',category:'Dumbbell',
            measurement:'weight_reps',notes:'',rest_seconds:90,superset_id:null,sets:[
              {id:'sample-set',type:'normal',weight:10,reps:8,duration:null,distance:null,completed:true,completed_at:'2026-11-26T08:30:00.000Z'}]}]});
      await WorkoutStore.sync();
    });
    await page.waitForFunction(()=>!WorkoutStore.getState().pending&&navigator.serviceWorker.controller);
    await page.context().setOffline(true);
    await load();
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    await compare(page);
    const active=leaves.filter(k=>route(k)[0]==='active');
    for(const key of [...leaves.filter(k=>!active.includes(k)),...active]){
      await load();
      if(key==='book-remove'){
        await page.evaluate(()=>{
          const dashboard={version:1,modules:['start-workout','exercise-watchlist'],starterPresetsVersion:1,focusPresetsVersion:1,
            widgetSettings:{'exercise-watchlist':{records:[{id:'sample-record',exerciseId:'ex-goblet-squat',measurement:'weight_reps',key:'metric:weight',setups:null}]}}};
          sessionStorage.setItem('test-record',JSON.stringify(dashboard));
        });
        await load();
        await page.evaluate(()=>sessionStorage.removeItem('test-record'));
      }
      if(route(key).includes('social')&&!await page.evaluate(()=>WorkoutGroupsStore.get().friends.length))
        await page.evaluate(()=>WorkoutGroupsStore.command('demo',{},[]));
      if(key==='avatar-remove')await page.evaluate(()=>WorkoutProfile.save({...WorkoutProfile.read(),photo:document.createElement('canvas').toDataURL('image/jpeg')}));
      // Render the local-only settings with a stub. Never open a native database.
      if(key==='my-profile')await page.evaluate(()=>{
        const current={id:'demo',name:'Test',demo:true};
        window.WorkoutNativeProfiles={current,list:()=>[current,{id:'owner',name:'Personal'}]};
      });
      if(key===active[0]){
        // Create the active-workout fixture only after testing the empty dashboard.
        await page.locator(controls['start-workout'].selector).click();
        await page.locator(controls['add-exercises'].selector).click();
        await page.locator('[data-action=pick-exercise][data-id=ex-goblet-squat]').click();
        await page.locator('[data-action=add-picked]').click();
        await page.locator(controls['add-set'].selector).waitFor();
        await page.waitForFunction(()=>WorkoutStore.getState().sessions.some(s=>s.status==='active'&&s.exercises.length));
      }else if(active.includes(key)){
        await page.locator('.workout-dashboard [data-action=resume]').click();
      }
      if(key==='reorder'||key==='set-seconds'){
        await page.locator(controls['add-exercises'].selector).click();
        const exercise=key==='reorder'?'ex-back-extension':'ex-plank';
        await page.locator(`[data-action=pick-exercise][data-id=${exercise}]`).click();
        await page.locator('[data-action=add-picked]').click();
      }
      try{await follow(page,key);}
      catch(error){console.error(key,error.message.slice(0,170));errors.push(route(key).join(' → ')+': '+error.message);}
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',Object.keys(controls).length,'controls,',leaves.length,'paths,',topics.length,'linked topics offline');
  }finally{
    await browser?.close();
    server.kill();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
