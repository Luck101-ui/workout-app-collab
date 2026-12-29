const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const {loadCorpus} = require('./corpus.cjs');
const {withEncoder} = require('./encoder.cjs');
const root = path.resolve(__dirname, '../..');
const pack = path.join(root, 'frontend/static/axo-search/minilm-v1');
const folder = path.resolve(process.env.AXO_MANUAL_DIR || path.join(root,'frontend/static'));
const corpus = loadCorpus(folder);

const cacheDir = process.env.AXO_INDEX_CACHE || path.join(os.tmpdir(),'workout-axo-retrieval');

async function loadKeywordIndex() {
  const {buildKeywordIndex}=require('./resolver.cjs');
  const fingerprint=crypto.createHash('sha256').update(JSON.stringify(corpus.passages))
    .update(await fs.readFile(path.join(__dirname,'resolver.cjs'))).digest('hex');
  await fs.mkdir(cacheDir,{recursive:true});
  const file=path.join(cacheDir,fingerprint+'.keyword.json');
  try { return JSON.parse(await fs.readFile(file,'utf8')); }
  catch (error) { if(error.code!=='ENOENT') throw error; }
  const index=buildKeywordIndex(corpus.passages);
  const temp=file+'.'+crypto.randomUUID();
  await fs.writeFile(temp,JSON.stringify(index));
  await fs.rename(temp,file);
  return index;
}

function documentInputs() {
  const original = corpus.original.map(row => row.input);
  const passages = corpus.passages.map(row =>
    [row.title, row.heading, row.text].filter(Boolean).join('. ').split(/\s+/).slice(0, 100).join(' '));
  return {original, passages};
}

async function loadVectors(encode) {
  const {original, passages} = documentInputs();
  const unique = [...new Set([...original,...passages])];
  const fingerprint = crypto.createHash('sha256').update(JSON.stringify(unique))
    .update(await fs.readFile(path.join(pack,'encoder.js')))
    .update(await fs.readFile(path.join(pack,'NOTICE.txt'))).digest('hex');
  await fs.mkdir(cacheDir,{recursive:true});
  const file = path.join(cacheDir,fingerprint+'.f32');
  let data;
  try { data = await fs.readFile(file); } catch (error) { if(error.code!=='ENOENT') throw error; }
  if (data?.length !== unique.length*384*4) {
    if (!encode) throw Error('Run the build command first, or use --lexical.');
    console.error('Encoding '+unique.length+' distinct public passages and baseline articles…');
    data = Buffer.from((await encode(unique)).buffer);
    const temp = file+'.'+crypto.randomUUID();
    await fs.writeFile(temp,data);
    await fs.rename(temp,file);
  }
  const matrix = new Float32Array(data.buffer,data.byteOffset,data.length/4);
  const lookup = new Map(unique.map((s,i)=>[s,matrix.subarray(i*384,(i+1)*384)]));
  return {original:original.map(s=>lookup.get(s)), passages:passages.map(s=>lookup.get(s))};
}
module.exports={corpus,loadKeywordIndex,loadVectors,withModel:fn=>withEncoder(pack,fn)};
