const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup({blocked=false,stall=false}={}){
 const handlers={},data=new Map(),requests=[],jobs=[];let online=true,releaseWrite;
 const caches={async open(name){if(blocked)throw Error('Storage unavailable');if(!data.has(name))data.set(name,new Map());return {async match(request){return data.get(name).get(request.url)?.clone()},async put(request,response){if(stall)await new Promise(r=>releaseWrite=r);data.get(name).set(request.url,response)}}}};
 const self={location:{origin:'https://test.invalid'},addEventListener:(type,fn)=>handlers[type]=fn};
 vm.runInNewContext(fs.readFileSync('./static/sw.js','utf8'),{self,caches,URL,Request,fetch:async request=>{requests.push(request.url);if(!online)throw Error('Offline');return new Response(request.url);}});
 function get(path){let result;handlers.fetch({request:new Request('https://test.invalid'+path),respondWith:r=>result=r,waitUntil:r=>jobs.push(r)});return result;}
 return {get,requests,data,jobs,offline(){online=false},finishWrite(){releaseWrite?.()}};
}
test('any document anatomy release and shared geometry survive reload offline',async()=>{
 const w=setup(),paths=['/anatomy/releases/older-core/viewer.js','/anatomy/releases/newer-viewer/mapping.json','/anatomy/models/'+'a'.repeat(64)+'.glb.gz'];
 for(const path of paths)assert.equal(await(await w.get(path)).text(),'https://test.invalid'+path);await Promise.all(w.jobs);w.offline();
 for(const path of paths)assert.equal(await(await w.get(path)).text(),'https://test.invalid'+path);
 assert.equal(w.requests.length,3);assert(w.data.has('workout-anatomy-older-core'));assert(w.data.has('workout-anatomy-newer-viewer'));assert(w.data.has('workout-anatomy-models-v1'));
 assert.equal(w.get('/api/state'),undefined);assert.equal(w.get('/anatomy/models/not-a-digest.glb.gz'),undefined);
});
test('cache persistence never delays demand and simultaneous module requests share one download',async()=>{
 const w=setup({stall:true}),path='/anatomy/releases/old/vendor/three.js';const a=w.get(path),b=w.get(path);
 const responses=await Promise.race([Promise.all([a,b]),new Promise((_,no)=>setTimeout(()=>no(Error('Response waited for storage')),500))]);
 assert.equal(w.requests.length,1);assert.equal(await responses[0].text(),await responses[1].text());w.finishWrite();await Promise.all(w.jobs);
});
test('denied optional storage still permits an online model response',async()=>{
 const w=setup({blocked:true});assert((await w.get('/anatomy/releases/viewer/model-data.js')).ok);await Promise.all(w.jobs);
});
