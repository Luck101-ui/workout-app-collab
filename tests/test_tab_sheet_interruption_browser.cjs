/* Header and edge gestures: disposable records, real browser touch input. */
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.WORKOUT_INTERRUPT_EVIDENCE||'../evidence/tab-sheet-interruption';fs.mkdirSync(out,{recursive:true});
 const dir=fs.mkdtempSync('/tmp/sheet-nav-qa-'),port=process.env.QA_PORT||'18906',base='http://127.0.0.1:'+port;
 const server=spawn('python3',['-B','server.py','--port',port,'--db',dir+'/qa.db'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),p=await c.newPage(),errors=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',scheme:'dark',motion:'system',anatomyBackgroundLoad:false,discoverEnabled:false}));});
  await p.goto(base);assert.equal(await p.locator('meta[name=workout-release]').getAttribute('content'),fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/manual/VERSION','utf8').trim(),'Test server must serve this checkout');await p.waitForFunction(()=>WorkoutStore.getState().initialized);await p.waitForTimeout(350);
  await p.evaluate(async()=>{
   const lib=WorkoutStore.getState().exercises.find(e=>e.measurement==='weight_reps');
   const ex={id:'sheet-ex',exercise_id:lib.id,name:lib.name,body_part:lib.body_part,category:lib.category,measurement:lib.measurement,notes:'',rest_seconds:90,sets:Array.from({length:12},(_,i)=>({id:'sheet-set-'+i,type:'normal',weight:35,reps:10,completed:true,completed_at:new Date().toISOString(),duration:null,distance:null,effort:null,target_effort:null,muscle_attribution:null}))};
   for(let i=0;i<12;i++)await WorkoutStore.save('session',{id:'sheet-history-'+i,name:'Afternoon Workout '+i,notes:'',status:'completed',started_at:new Date(Date.now()-3600000-i*86400000).toISOString(),ended_at:new Date(Date.now()-i*86400000).toISOString(),template_id:null,version:0,exercises:[structuredClone(ex)]});
   await WorkoutStore.sync();
  });
  await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);
  const records=await p.evaluate(()=>structuredClone(WorkoutStore.getState().sessions));
  const cdp=await c.newCDPSession(p);let origin,last;
  async function begin(point){origin=last=point;await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});}
  async function move(dx,dy){last={x:origin.x+dx,y:origin.y+dy};await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[last]});await p.waitForTimeout(35);}
  async function end(cancel=false){await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});await p.waitForTimeout(350);}
  async function point(loc,rx=.5,ry=.5){const b=await loc.boundingBox();assert(b);return{x:b.x+b.width*rx,y:b.y+b.height*ry};}
  async function drag(loc,dx,dy,options={}){await begin(await point(loc,options.rx??.5,options.ry??.5));for(let i=1;i<=6;i++)await move(dx*i/6,dy*i/6);await end(options.cancel);}
  async function action(action,id,plan=false){await p.evaluate(({action,id,plan})=>{const b=document.createElement('button');b.dataset[plan?'planAction':'action']=action;if(id)b.dataset.id=id;document.body.append(b);b.click();b.remove();},{action,id,plan});}
  const sheet=()=>p.locator('#modal-root .sheet'),title=()=>sheet().locator('.sheet-header h2'),selected=()=>p.locator('.bottom-nav [aria-current=page]').getAttribute('data-tab');
  async function choose(tab){await p.locator(`.bottom-nav [data-tab=${tab}]`).click();await p.waitForFunction(tab=>document.querySelector('.bottom-nav [aria-current=page]')?.dataset.tab===tab,tab);await p.waitForTimeout(250);}
  async function openHistory(){await action('open-session','sheet-history-0');await sheet().waitFor();await p.waitForTimeout(280);}
  await choose('history');await p.evaluate(()=>scrollTo(0,200));await p.waitForTimeout(150);
  for(let i=0;i<16;i++){
   await p.locator('.bottom-nav [data-tab=exercises]').click();await p.waitForTimeout([0,15,35,60][i%4]);await openHistory();await p.waitForTimeout(300);
   assert.equal(await selected(),'exercises');await begin(await point(title()));await move(0,75);const y=(await sheet().boundingBox()).y;await p.evaluate(()=>WorkoutStore.sync());await p.waitForTimeout(160);assert.equal((await sheet().boundingBox()).y,y);await move(0,150);await end();
   const count=await sheet().count();
   assert.equal(count,0,'Interrupted sheet cycle '+i);
  }
  assert.deepEqual(await p.evaluate(()=>structuredClone(WorkoutStore.getState().sessions)),records);assert.deepEqual(errors,[]);const result={passed:true,cycles:16,pageErrors:errors};fs.writeFileSync(out+'/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{server.kill();if(browser)await Promise.race([browser.close(),new Promise(r=>setTimeout(r,5000))]);fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
