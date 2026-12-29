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
self.onmessage=async({data:{request,question,edition,fingerprint}})=>{
  const key=edition+':'+fingerprint;
  try {
    if(!indexes.has(key))indexes.set(key,loadIndex(edition,fingerprint));
    const [{routes,vectors},embedding]=await Promise.all([indexes.get(key),encode(question)]);
    const scores=new Map();
    routes.forEach(([id,facet],row)=>{
      let score=0;
      for(let i=0;i<384;i++)score+=embedding.data[i]*vectors[row*384+i]/127;
      if(score>(scores.get(id)?.score??-1))scores.set(id,{id,facet,score});
    });
    self.postMessage({request,matches:[...scores.values()].sort((a,b)=>b.score-a.score).slice(0,3)});
  }catch{
    indexes.delete(key);
    self.postMessage({request,error:true});
  }
};
