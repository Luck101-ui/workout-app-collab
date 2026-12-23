/* Optional artwork export. PNGs are checked in; the app needs no browser tooling. */
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const requested=process.argv.slice(2);
 if(requested.some(name=>!['muscle','dumbbell'].includes(name)))throw Error('Choose muscle or dumbbell.');
 const artworks=[['muscle','v3'],['dumbbell','v1']].filter(([name])=>!requested.length||requested.includes(name));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{const page=await browser.newPage({deviceScaleFactor:1});
  for(const [name,version] of artworks)for(const size of [192,512]){
   await page.setViewportSize({width:size,height:size});
   const root=path.join(__dirname,'static/app-icons',version);
   await page.setContent('<style>html,body{margin:0}svg{display:block;width:100vw;height:100vh}</style>'+fs.readFileSync(path.join(root,name+'.svg'),'utf8'));
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const target=path.join(root,name+'-'+size+'.png'),png=await page.screenshot();
   if(fs.existsSync(target)&&!fs.readFileSync(target).equals(png))throw Error('Artwork already exists with different bytes. Use a fresh artwork version: '+target);
   if(!fs.existsSync(target))fs.writeFileSync(target,png);
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
