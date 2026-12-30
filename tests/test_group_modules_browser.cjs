const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workout-group-modules-'));
 const server=spawn('python3',['-B','server.py','--port','0','--db',dir+'/qa.db'],{stdio:['ignore','pipe','ignore']});
 let browser;
 try{
  const [line]=await once(server.stdout,'data'),url=line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(9000);
  const act=a=>p.locator('[data-action="'+a+'"]');
  const moduleAction=a=>act('groups-module-'+a);
  const click=a=>moduleAction(a).click();
  await p.goto(url);
  await p.waitForFunction(()=>window.WorkoutGroupsStore?.get()&&WorkoutStore.getState().initialized&&navigator.serviceWorker.controller);
  const gid=await p.evaluate(()=>WorkoutGroupsStore.command('group-save',{title:'Bench club',theme:'mountains'}));
  await p.locator('.bottom-nav [data-tab=groups]').click();
  await p.locator('.social-section[data-view=groups]').click();
  await act('groups-open').click();await click('library');
  assert.equal(await moduleAction('setup').count(),4);
  await moduleAction('setup').filter({hasText:'Leaderboard'}).click();
  await p.locator('[name=title]').fill('Best bench set');
  await p.locator('[name=exerciseId]').selectOption('ex-bench-press-barbell');
  await p.getByText('More rules',{exact:true}).click();
  await p.locator('[name=proof]').check();
  await click('preview');await p.getByRole('heading',{name:'Preview module'}).waitFor();
  await click('save');await click('join');await click('enroll');
  await p.waitForFunction(()=>WorkoutGroupsStore.get().groups[0].challenge.members.length===1);
  assert.equal(await p.locator('.group-module-grid>div').count(),3);
  await p.evaluate(async()=>{
   const now=new Date().toISOString(),e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');
   await WorkoutStore.save('session',{id:'proof-session',name:'Private name',status:'completed',notes:'Private note',started_at:now,ended_at:now,template_id:null,version:0,exercises:[{id:'ex1',exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'',rest_seconds:90,superset_id:null,sets:[{id:'s1',type:'normal',weight:90,reps:5,completed:true,completed_at:now}]}]});
   await WorkoutStore.sync();await WorkoutGroupsUI.reconcile();
  });
  await p.locator('[data-action=groups-page][data-page=activity]').click();
  await act('groups-post-open').filter({hasText:'Best bench set'}).click();
  await p.getByText('Awaiting video · unscored').last().waitFor();
  // Generate an actual small video on this test page.
  const bytes=await p.evaluate(async()=>{
   const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;
   const stream=canvas.captureStream(10),rec=new MediaRecorder(stream,{mimeType:'video/webm'}),chunks=[];
   rec.ondataavailable=e=>chunks.push(e.data);const result=new Promise(ok=>rec.onstop=ok);
   rec.start();canvas.getContext('2d').fillRect(0,0,32,32);await new Promise(ok=>setTimeout(ok,250));rec.stop();await result;stream.getTracks().forEach(t=>t.stop());
   return [...new Uint8Array(await new Blob(chunks).arrayBuffer())];
  });
  await p.locator('[data-module-video]').setInputFiles({name:'set.webm',mimeType:'video/webm',buffer:Buffer.from(bytes)});
  await p.locator('#modal-root [data-action=groups-module-clip]').click();
  await p.waitForFunction(()=>document.querySelector('.module-player')?.readyState>=1);
  const clip=p.locator('.module-player'),clipURL=await clip.getAttribute('src');
  assert.deepEqual(await p.evaluate(async href=>{const r=await fetch(href,{headers:{Range:'bytes=0-3'}});return [r.status,[...new Uint8Array(await r.arrayBuffer())]];},clipURL),[206,bytes.slice(0,4)]);
  await ctx.setOffline(true);await p.reload();
  await p.waitForFunction(()=>window.WorkoutGroupsStore?.get()&&WorkoutStore.getState().initialized);
  await p.locator('.bottom-nav [data-tab=groups]').click();await act('groups-open').click();
  assert.match(await p.locator('.group-module-grid').innerText(),/105 kg/);
  for(const width of [320,390,768]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  await click('library');await moduleAction('setup').filter({hasText:'Shared total'}).click();await click('preview');await click('save');
  await p.waitForFunction(()=>WorkoutGroupsStore.get().groups[0].challenge.kind==='total'&&!document.querySelector('#modal-root .sheet'));
  assert.match(await p.locator('.group-module-grid').innerText(),/My contribution/);
  const backup=await p.evaluate(()=>WorkoutGroupsStore.backup());
  assert.equal(backup.data.groups.find(g=>g.id===gid).challenge.kind,'total');
  assert(backup.data.posts.find(p=>p.moduleEntry)?.moduleVideo?.startsWith('data:video/webm;'));
  assert.deepEqual(errors,[]);console.log('PASS module library, organizer preview and replacement, joining, automatic 1RM, proof-gated entry, real video playback/range, offline layout and backup');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
