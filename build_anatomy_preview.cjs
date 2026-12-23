/* Render the existing licensed model, without personal data, into the core preview.
 * Run after building the shell/viewer. No image generation or new model geometry.
 */
const {spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const temp=fs.mkdtempSync('/tmp/workout-model-preview-');let browser;
 const server=spawn('python3',['-B',path.join(__dirname,'server.py'),'--port','18734','--db',temp+'/preview.db']);
 try{
  await new Promise((yes,no)=>{server.stdout.once('data',yes);server.once('exit',code=>no(Error('Preview server '+code)));});
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const page=await browser.newPage({viewport:{width:800,height:1200},deviceScaleFactor:1,reducedMotion:'reduce'});
  await page.addInitScript(()=>{
   localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreDashboard:true,workspaceStart:'dashboard',anatomy:false,dashboard:{version:1,starterPresetsVersion:1,modules:['muscle-estimated-sets'],days:7}}));
   const get=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,options){return get.call(this,type,type.startsWith('webgl')?{...options,preserveDrawingBuffer:true}:options);};
  });
  await page.goto('http://127.0.0.1:18734');
  await page.waitForFunction(()=>document.querySelector('.dashboard-anatomy-root')?.dataset.state==='ready');
  await page.addStyleTag({content:'.dashboard-anatomy-root{width:600px!important}.workout-dashboard .dashboard-anatomy-root .anatomy-stage{width:600px!important;height:800px!important;min-height:800px!important}'});
  await page.waitForFunction(()=>document.querySelector('.anatomy-stage canvas')?.height===800);
  await page.locator('[data-anatomy-camera=reset]').evaluate(button=>button.click());
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const data=await page.locator('.anatomy-stage canvas').evaluate(canvas=>{
   const output=document.createElement('canvas');output.width=600;output.height=800;
   output.getContext('2d').drawImage(canvas,0,0,600,800);return output.toDataURL('image/webp',.88).split(',')[1];
  });
  const file=path.join(__dirname,'static/anatomy-preview.webp');fs.writeFileSync(file,Buffer.from(data,'base64'));
  console.log('Rendered neutral model preview:',fs.statSync(file).size,'bytes');
 }finally{await browser?.close();server.kill();fs.rmSync(temp,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
