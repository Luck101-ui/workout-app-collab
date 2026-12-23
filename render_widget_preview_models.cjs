/* Regenerate library model snapshots from the real viewer and disposable sample history.
   Requires the current shell + optional viewer builds. No production data is read. */
const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/widget-model-samples-'),server=spawn('python3',['-B','server.py','--port','18779','--db',dir+'/sample.db'],{cwd:__dirname,stdio:'ignore'});let browser;
 try{
  for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:18779/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const p=await browser.newPage({viewport:{width:390,height:900},deviceScaleFactor:1,reducedMotion:'reduce'});
  await p.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-15T04:00:00Z');localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'dashboard',coreDashboard:true,anatomy:false,anatomyBackgroundLoad:false,scheme:'dark',dashboard:{version:1,starterPresetsVersion:1,focusPresetsVersion:1,modules:['muscle-visualiser','muscle-estimated-sets','muscle-recent-work']}}));});
  await p.goto('http://127.0.0.1:18779');await p.waitForFunction(()=>WorkoutStore.getState().initialized);
  await p.evaluate(async()=>{
   const e=WorkoutStore.getState().exercises.find(x=>x.id==='ex-leg-press');
   for(const [n,target,hours,count] of [[0,'muscle.pectoralis_major',2,6],[1,'muscle.rectus_femoris',24,3],[2,'muscle.biceps_brachii',40,2]]){
    const at=new Date(Date.now()-hours*3600000).toISOString();
    await WorkoutStore.save('session',{id:'preview-'+n,name:'Sample workout',template_id:null,status:'completed',started_at:at,ended_at:at,notes:'',version:0,exercises:[{...e,id:'preview-ex-'+n,exercise_id:e.id,muscle_attribution:{catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.1.0',source:'manual',roles:[{target_id:target,volume:'direct',role:'direct'}]},sets:Array.from({length:count},(_,i)=>({id:'preview-set-'+n+'-'+i,type:'normal',weight:20,reps:10,completed:true,completed_at:at}))}]});
   }
  });
  await p.waitForFunction(()=>document.querySelectorAll('.dashboard-anatomy-root[data-state=ready]').length===3,{},{timeout:60000});
  await p.addStyleTag({content:'.anatomy-stage{width:240px!important;height:300px!important;min-height:0!important;max-height:none!important;background:transparent!important}.anatomy-stage>*:not(canvas){visibility:hidden!important}html,body,.app-shell,#app,.workout-dashboard,.dashboard-modules,.dashboard-module,.dashboard-module-body,.dashboard-anatomy-root,.anatomy-viewer{background:transparent!important;box-shadow:none!important;border-color:transparent!important}'});
  fs.mkdirSync(__dirname+'/static/widget-previews',{recursive:true});
  for(const [id,name] of [['muscle-visualiser','explore'],['muscle-estimated-sets','sets'],['muscle-recent-work','recent']]){
   const root=p.locator('[data-dashboard-module="'+id+'"] .dashboard-anatomy-root');
   await root.scrollIntoViewIfNeeded();
   if(name!=='explore')assert(Number(await root.getAttribute('data-history-colored'))>0);
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const box=await root.locator('canvas').boundingBox();
   await p.screenshot({path:__dirname+'/static/widget-previews/'+name+'.png',clip:{...box,height:box.height-4},omitBackground:true});
  }
  console.log('Captured three actual model modes using sample records.');
 }finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
