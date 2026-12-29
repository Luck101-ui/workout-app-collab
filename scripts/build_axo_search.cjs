// Generate only public question vectors. Reuse the immutable offline encoder.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
(async () => {
  const {edition, fingerprint, rows} = JSON.parse(execFileSync('python3',['-B','build_axo_help.py','--rows'],{cwd:root}));
  const server = spawn('python3', ['-u','-m','http.server','0','--bind','127.0.0.1','--directory',path.join(root,'frontend/static')],{stdio:['ignore','pipe','ignore']});
  let browser;
  try {
    const [line] = await once(server.stdout,'data');
    const port = /port (\d+)/.exec(line.toString())[1];
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:'+port+'/axo-search/minilm-v1/minilm/config.json');
    const bytes = await page.evaluate(async phrases=>{
      const {encode} = await import('/axo-search/minilm-v1/encoder.js');
      const result = [];
      for(let i=0;i<phrases.length;i+=12){
        const output=await encode(phrases.slice(i,i+12));
        for(const value of output.data)result.push(Math.round(value*127));
      }
      return result;
    },rows.map(row=>row[2]));
    const vectors=Buffer.from(Int8Array.from(bytes).buffer);
    const directory=path.join(root,'frontend/static/axo-search','edition-'+edition);
    const meta={edition,fingerprint,vectorsHash:createHash('sha256').update(vectors).digest('hex'),routes:rows.map(row=>row.slice(0,2))};
    fs.mkdirSync(directory,{recursive:true});
    fs.writeFileSync(path.join(directory,'vectors.bin'),vectors);
    fs.writeFileSync(path.join(directory,'topics.json'),JSON.stringify(meta)+'\n');
    console.log('Encoded',rows.length,'guide phrases for edition',edition);
  } finally {await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
