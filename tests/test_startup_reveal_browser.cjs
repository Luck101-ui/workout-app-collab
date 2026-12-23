/* Observe compositor frames while the page's main thread is deliberately busy
   at the A/x boundary. Uses only a synthetic launch document, no workout data. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const out=process.env.QA_OUT||fs.mkdtempSync('/tmp/axo-reveal-');fs.mkdirSync(out,{recursive:true});
 const html=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/index.html','utf8'),css=html.match(/<style id="startup-critical">([\s\S]*?)<\/style>/)[1],markup=html.match(/<main id="app-launch"[\s\S]*?<\/main>/)[0];
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'no-preference'}),page=await context.newPage();
  const cdp=await context.newCDPSession(page),frames=[];
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,screenWidth:390,screenHeight:844,deviceScaleFactor:1,mobile:false});
  cdp.on('Page.screencastFrame',frame=>{frames.push(frame);cdp.send('Page.screencastFrameAck',{sessionId:frame.sessionId}).catch(()=>{});});
  await page.setContent('<!doctype html><html class="app-launching"><head><style>'+css+'</style></head><body>'+markup+'<div id="app" inert></div><div id="modal-root" inert></div></body></html>');
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:100,maxWidth:390,maxHeight:844,everyNthFrame:1});
  await page.addScriptTag({content:fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/startup.js','utf8')});
  await page.evaluate(()=>new Promise(resolve=>{
   function wait(){
    const cover=document.querySelector('.startup-reveal-cover');if(!cover){requestAnimationFrame(wait);return;}
    const name=document.querySelector('.startup-name'),box=name.getBoundingClientRect(),animation=cover.getAnimations()[0];
    window.revealProbe={clip:getComputedStyle(name).clipPath,roi:{x:Math.floor(box.x-3),y:Math.floor(box.y-2),width:Math.ceil(box.width+20),height:Math.ceil(box.height+4)},frames:[],properties:[]};
    for(const anim of [animation,...name.getAnimations()])for(const keyframe of anim.effect.getKeyframes())revealProbe.properties.push(...Object.keys(keyframe).filter(key=>!['offset','computedOffset','easing','composite'].includes(key)));
    setTimeout(()=>{
     revealProbe.busyStart=(performance.timeOrigin+performance.now())/1000;
     const end=performance.now()+340;while(performance.now()<end){}
     revealProbe.busyEnd=(performance.timeOrigin+performance.now())/1000;
    },Math.max(0,500-Number(animation.currentTime||0)));
    WorkoutStartup.ready().then(()=>{revealProbe.finished=true;resolve();});
   }
   requestAnimationFrame(wait);
  }));
  await cdp.send('Page.stopScreencast');
  const probe=await page.evaluate(()=>revealProbe);
  assert.equal(probe.clip,'none');assert(probe.properties.every(key=>['opacity','transform'].includes(key)));
  const busyFrames=frames.filter(frame=>frame.metadata.timestamp>=probe.busyStart+.025&&frame.metadata.timestamp<=probe.busyEnd-.025);
  assert(busyFrames.length>=4,'Need multiple compositor frames during the blocked main thread');
  const samples=await page.evaluate(async({frames,roi,start})=>{
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');canvas.width=390;canvas.height=844;
   const result=[];
   for(const frame of frames){
    const blob=await (await fetch('data:image/jpeg;base64,'+frame.data)).blob(),bitmap=await createImageBitmap(blob);
    ctx.clearRect(0,0,390,844);ctx.drawImage(bitmap,0,0,390,844);bitmap.close();
    const pixels=ctx.getImageData(roi.x,roi.y,roi.width,roi.height).data;let right=-1;
    for(let x=0;x<roi.width;x++){let rows=0;for(let y=0;y<roi.height;y++){const i=(y*roi.width+x)*4;if(pixels[i]>55&&pixels[i+1]>55&&pixels[i+2]>55)rows++;}if(rows>=3)right=x;}
    result.push({ms:Math.round((frame.metadata.timestamp-start)*1000),right});
   }
   return result;
  },{frames:busyFrames,roi:probe.roi,start:probe.busyStart});
  const visible=samples.filter(sample=>sample.right>=0);
  assert(visible.length>=4);assert(new Set(visible.map(sample=>sample.right)).size>=4,'Text reveal must keep extending during blocked JavaScript');
  assert(visible.at(-1).right-visible[0].right>=20,'The wipe must pass from A into xo during the busy interval');
  for(let i=1;i<visible.length;i++)assert(visible[i].right>=visible[i-1].right-2,'Reveal edge must not move backwards');
  for(let i=0;i<busyFrames.length;i++)fs.writeFileSync(path.join(out,`busy-${String(i).padStart(2,'0')}.jpg`),Buffer.from(busyFrames[i].data,'base64'));
  fs.writeFileSync(path.join(out,'reveal-results.json'),JSON.stringify({passed:true,probe,samples,frames:busyFrames.length},null,2));
  console.log(`PASS: reveal advances ${visible.at(-1).right-visible[0].right}px across ${busyFrames.length} compositor frames while JavaScript is blocked for 340ms.`);
  await context.close();
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
