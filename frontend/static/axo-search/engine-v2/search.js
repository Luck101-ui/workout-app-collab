import { encode } from '../minilm-v1/encoder.js';
const indexes=new Map();
async function loadIndex(edition,fingerprint){
  const directory=new URL('../edition-'+edition+'/',import.meta.url);
  const responses=await Promise.all(['topics.json','vectors.bin'].map(name=>fetch(new URL(name,directory))));
  if(responses.some(r=>!r.ok))throw Error('Missing index');
  const meta=await responses[0].json();
  const vectors=new Int8Array(await responses[1].arrayBuffer());
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',vectors));
  const hash=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
  if(meta.edition!==edition||meta.fingerprint!==fingerprint||hash!==meta.vectorsHash||vectors.length!==meta.routes.length*384)throw Error('Incompatible index');
  return {routes:meta.routes,vectors};
}
// The seed is an acceleration cache. New or edited sections are encoded on
// this device from the shipped manual. An older row can never supply an answer.
const seedHash='e3c8a769077563d387534bafff9dffc1bade12ea52d12869dd6e561ad3bab94f';
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const digest=async bytes=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
async function loadManual(inputs){
  const response=await fetch(new URL('./passages.bin',import.meta.url));
  if(!response.ok)throw Error('Missing reference index');
  const seed=await response.arrayBuffer(), stride=32+384;
  if(seed.byteLength%stride||await digest(seed)!==seedHash)throw Error('Invalid reference index');
  const byHash=new Map(),encoder=new TextEncoder();
  for(let offset=0;offset<seed.byteLength;offset+=stride)
    byHash.set(hex(new Uint8Array(seed,offset,32)),new Int8Array(seed,offset+32,384));
  const keys=await Promise.all(inputs.map(s=>digest(encoder.encode(s))));
  const missing=keys.flatMap((id,i)=>byHash.has(id)?[]:[i]);
  for(let start=0;start<missing.length;start+=8){
    const batch=missing.slice(start,start+8);
    const result=await encode(batch.map(i=>inputs[i]));
    for(const [i,row] of batch.entries())
      byHash.set(keys[row],Int8Array.from(result.data.subarray(i*384,(i+1)*384),x=>Math.round(x*127)));
  }
  return keys.map(k=>byHash.get(k));
}
function dot(embedding,vectors,offset=0){
  let score=0;
  for(let i=0;i<384;i++)score+=embedding[i]*vectors[offset+i]/127;
  return score;
}
const byScore=(a,b)=>b.score-a.score;
let manual;
self.onmessage=async({data:{request,question,edition,fingerprint,inputs}})=>{
  const key=edition+':'+fingerprint;
  try {
    if(!indexes.has(key))indexes.set(key,loadIndex(edition,fingerprint).catch(()=>{indexes.delete(key);return null;}));
    // The guide and manual indexes fail independently. Local keyword search
    // remains available even with neither optional index cached.
    const query=encode(question);
    if(inputs)manual=loadManual(inputs).catch(()=>[]);
    const [guide,rows,embedding]=await Promise.all([indexes.get(key),manual,query]);
    const scores=new Map();
    guide?.routes.forEach(([id,facet],row)=>{
      const score=dot(embedding.data,guide.vectors,row*384);
      if(score>(scores.get(id)?.score??-1))scores.set(id,{id,facet,score});
    });
    const passages=rows.map((vector,row)=>({row,score:dot(embedding.data,vector)})).sort(byScore).slice(0,24);
    self.postMessage({request,matches:[...scores.values()].sort(byScore).slice(0,3),passages});
  }catch{
    self.postMessage({request,error:true});
  }
};
