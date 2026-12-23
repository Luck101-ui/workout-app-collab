/* Explicit artwork generation only. Normal builds validate the tracked PNGs.
   Reuse the real critical HTML/SVG so the native image meets its first frame.
   Bump startup_images.VERSION before changing published artwork. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
(async()=>{
 const spec=JSON.parse(execFileSync('python3',['-B','startup_images.py','--json'],{cwd:__dirname,encoding:'utf8'}));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const generated=[];
 try{
  for(const entry of spec.images){
   const context=await browser.newContext({viewport:{width:entry.width,height:entry.height},deviceScaleFactor:entry.scale,reducedMotion:'no-preference'});
   const page=await context.newPage();
   await page.setContent('<!doctype html><html class="app-launching"><head><style>'+spec.css+'</style></head><body>'+spec.markup+'</body></html>');
   const png=await page.screenshot({animations:'disabled'}),file=path.join(__dirname,'static',entry.url);
   if(fs.existsSync(file)&&!fs.readFileSync(file).equals(png))throw Error('Published artwork cannot be overwritten. Bump startup_images.VERSION: '+entry.url);
   generated.push({...entry,sha256:sha(png),png,file});await context.close();
  }
  const manifest={artwork_sha256:spec.artwork_sha256,images:generated.map(({png,file,...entry})=>entry)};
  const manifestFile=path.join(path.dirname(generated[0].file),'manifest.json'),manifestBytes=Buffer.from(JSON.stringify(manifest,null,2)+'\n');
  if(fs.existsSync(manifestFile)&&!fs.readFileSync(manifestFile).equals(manifestBytes))throw Error('Published manifest cannot be overwritten. Bump startup_images.VERSION.');
  // Write only after all immutable-file comparisons have succeeded.
  for(const entry of generated){fs.mkdirSync(path.dirname(entry.file),{recursive:true});fs.writeFileSync(entry.file,entry.png);}
  fs.writeFileSync(manifestFile,manifestBytes);
  execFileSync('python3',['-B','startup_images.py','--write-links'],{cwd:__dirname});
  console.log('Generated '+generated.length+' native launch images from the initial Axo frame.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
