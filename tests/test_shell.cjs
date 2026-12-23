/* Service-worker lifecycle fixtures: no browser, personal storage or live network. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/sw.js','utf8');
const VERSION=source.match(/const VERSION=['"]([^'"]+)['"]/)[1];
const CURRENT='workout-shell-'+VERSION;
const PREFIX='/releases/'+VERSION+'/';
function worker({failPrecache=false,online=false,networkOK=true,existing={}}={}){
 const handlers={},calls=[],deleted=[],opened=[],requests=[],origin='https://workout.example.test';
 const cacheData=new Map(Object.entries(existing).map(([name,items])=>[name,new Map(Object.entries(items))]));
 const self={location:{origin},addEventListener(type,fn){handlers[type]=fn;},async skipWaiting(){calls.push('activate-permitted');},clients:{async claim(){calls.push('claim-clients');}}};
 const pathOf=value=>new URL(typeof value==='string'?value:value.url,origin).pathname;
 const caches={
  async open(name){opened.push(name);if(!cacheData.has(name))cacheData.set(name,new Map());const entries=cacheData.get(name);return {
   async addAll(files){calls.push('precache-start');requests.push(...files);if(failPrecache)throw Error('Network interrupted');for(const file of files){const path=pathOf(file);entries.set(path,{source:'cache',path,release:VERSION});}calls.push('precache-complete');},
   async match(key){return entries.get(pathOf(key));}
  };},
  async has(name){return cacheData.has(name);},async keys(){return [...cacheData.keys()];},async delete(key){deleted.push(key);return cacheData.delete(key);},
  async match(){throw Error('Unscoped lookup could return an unrelated or older shell');}
 };
 const network=async(request,options)=>{calls.push('network');requests.push({networkRequest:request,options});if(!online)throw Error('Offline');return {source:'network',path:pathOf(request),ok:networkOK};};
 vm.runInNewContext(source,{self,caches,URL,Request,fetch:network});
 async function lifecycle(type){let work;handlers[type]({waitUntil(p){work=p;}});await work;}
 function fetch(path,options={}){let response;handlers.fetch({request:{method:'GET',mode:'cors',url:origin+path,...options},respondWith(p){response=p;}});return response;}
 return {handlers,calls,cacheData,deleted,opened,requests,lifecycle,fetch};
}

test('installation reloads HTTP requests and activates only after the complete immutable release is cached',async()=>{
 const w=worker();await w.lifecycle('install');assert(w.calls.indexOf('precache-complete')<w.calls.indexOf('activate-permitted'));
 const entries=w.cacheData.get(CURRENT);
 assert(entries.has('/index.html'));for(const file of ['app.js','store.js','updates.js','planner.js','planner-ui.js','planner.css'])assert(entries.has(PREFIX+file));
 assert(!entries.has('/app.js'));assert(![...entries.keys()].some(path=>path.startsWith('/api/')));
 assert(w.requests.every(request=>request instanceof Request&&request.cache==='reload'));
});
test('an interrupted precache cannot activate, claim clients or replace a previous release',async()=>{
 const previous={'/index.html':{release:'previous'},'/releases/previous/app.js':{release:'previous-code'}};
 const w=worker({failPrecache:true,existing:{'workout-shell-previous':previous}});
 await assert.rejects(w.lifecycle('install'),/Network interrupted/);assert(!w.calls.includes('activate-permitted'));assert(!w.calls.includes('claim-clients'));
 assert.deepEqual(Object.fromEntries(w.cacheData.get('workout-shell-previous')),previous);assert.deepEqual(w.deleted,[]);
});
test('native startup artwork is included in installation and works offline',async()=>{
 const w=worker();await w.lifecycle('install');
 const image='/startup-images/v1/1170x2532.png';
 assert(w.cacheData.get(CURRENT).has(image));
 assert.equal((await w.fetch(image)).source,'cache');
 assert(!w.calls.includes('network'));
});
test('personal API requests, writes, recovery endpoints and other origins are never intercepted',async()=>{
 const w=worker();await w.lifecycle('install');
 for(const path of ['/api/state','/api/export','/api/health','/api/mutate','/api/release','/api/app-update','/api/app-update.js','/api/app-icon','/api/app-icon-manifest']){
  assert.equal(w.fetch(path),undefined);assert.equal(w.fetch(path,{mode:'navigate'}),undefined);
 }
 assert.equal(w.fetch('/api/open-workout'),undefined); // Special handling is document navigation only.
 assert.equal(w.fetch('/api/open-workout',{method:'POST',mode:'navigate'}),undefined);
 assert.equal(w.fetch(PREFIX+'app.js',{method:'POST'}),undefined);
 assert.equal(w.fetch(PREFIX+'app.js',{url:'https://other.example.test'+PREFIX+'app.js'}),undefined);
 assert(!w.calls.includes('network'));
});
test('offline navigation and immutable scripts always use the current scoped shell',async()=>{
 const w=worker({existing:{'workout-shell-previous':{'/index.html':{release:'wrong-old-html'}},'unrelated-app':{'/index.html':{release:'wrong-unrelated-html'}}}});
 await w.lifecycle('install');
 assert.deepEqual(await w.fetch('/',{mode:'navigate'}),{source:'cache',path:'/index.html',release:VERSION});
 assert.deepEqual(await w.fetch(PREFIX+'app.js'),{source:'cache',path:PREFIX+'app.js',release:VERSION});
 assert.deepEqual(await w.fetch(PREFIX+'planner-ui.js'),{source:'cache',path:PREFIX+'planner-ui.js',release:VERSION});
 assert(!w.calls.includes('network'));assert(w.opened.every(name=>name===CURRENT));
});
test('an older document stays coherent after takeover by requesting its own immutable release',async()=>{
 const old='20261122-before',path='/releases/'+old+'/app.js',oldCode={source:'cache',path,release:old};
 const w=worker({existing:{['workout-shell-'+old]:{[path]:oldCode,'/index.html':{release:old}},'unrelated-app':{[path]:{release:'wrong'}}}});
 await w.lifecycle('install');await w.lifecycle('activate');
 assert.deepEqual(await w.fetch(path),oldCode);
 assert.equal((await w.fetch(PREFIX+'app.js')).release,VERSION);
 assert.equal((await w.fetch('/',{mode:'navigate'})).release,VERSION);
 assert.deepEqual(w.deleted,[]);assert(!w.calls.includes('network'));
});
test('an unavailable old release never receives the current release as a substitute',async()=>{
 const w=worker();await w.lifecycle('install');
 await assert.rejects(w.fetch('/releases/not-cached/app.js'),/Offline/);
 assert(!w.cacheData.has('workout-shell-not-cached'));
 assert(!w.opened.includes('workout-shell-not-cached'));
});
test('an uncached immutable release may use the network without creating an empty cache',async()=>{
 const w=worker({online:true});await w.lifecycle('install');
 assert.deepEqual(await w.fetch('/releases/not-cached/app.js'),{source:'network',path:'/releases/not-cached/app.js',ok:true});
 assert(!w.cacheData.has('workout-shell-not-cached'));
});
test('explicit fresh launch reaches network without caching that API response',async()=>{
 const w=worker({online:true});await w.lifecycle('install');
 assert.deepEqual(await w.fetch('/api/open-workout',{mode:'navigate'}),{source:'network',path:'/api/open-workout',ok:true});
 assert.equal(w.requests.at(-1).options.cache,'no-store');
 assert(![...w.cacheData.values()].some(entries=>entries.has('/api/open-workout')));
});
test('fresh launch falls back only to the current cached document offline or on server failure',async()=>{
 for(const options of [{online:false},{online:true,networkOK:false}]){
  const w=worker({...options,existing:{'workout-shell-previous':{'/index.html':{release:'old'}}}});await w.lifecycle('install');
  assert.deepEqual(await w.fetch('/api/open-workout',{mode:'navigate'}),{source:'cache',path:'/index.html',release:VERSION});
 }
 const absent=worker();await assert.rejects(absent.fetch('/api/open-workout',{mode:'navigate'}),/Offline/);
});
test('worker version handshake does not read personal data or open any cache',()=>{
 const w=worker(),messages=[];
 w.handlers.message({data:{type:'WORKOUT_VERSION_REQUEST'},source:{postMessage(message){messages.push(message);}}});
 assert.equal(messages.length,1);assert.equal(messages[0].type,'WORKOUT_VERSION');assert.equal(messages[0].version,VERSION);
 w.handlers.message({data:{type:'OTHER'},source:{postMessage(){throw Error('Unexpected response');}}});
 assert.deepEqual(w.opened,[]);assert.deepEqual(w.calls,[]);
});
test('activation preserves older static shells and unrelated caches without navigating pages',async()=>{
 const w=worker({existing:{'workout-shell-two-releases-ago':{},'workout-shell-previous':{},'unrelated-app':{}}});
 await w.lifecycle('activate');assert.deepEqual(w.deleted,[]);assert.deepEqual(w.calls,['claim-clients']);
 assert.equal(w.cacheData.size,3);
});

test('manual navigation stays on its release document offline instead of receiving the app shell',async()=>{
 const old='previous',path='/releases/'+old+'/manual.html',doc={source:'cache',path,release:old};
 const w=worker({existing:{['workout-shell-'+old]:{[path]:doc}}});await w.lifecycle('install');
 for(const name of ['manual.html','manual-data.js','manual-reader.js','manual.css'])assert(w.cacheData.get(CURRENT).has(PREFIX+name));
 assert.deepEqual(await w.fetch(PREFIX+'manual.html',{mode:'navigate'}),{source:'cache',path:PREFIX+'manual.html',release:VERSION});
 assert.deepEqual(await w.fetch(path,{mode:'navigate'}),doc);
 await assert.rejects(w.fetch('/releases/unavailable/manual.html',{mode:'navigate'}),/Offline/);
});

test('merged-widget renderer and stylesheet are installed for cache-independent offline use',async()=>{
 const w=worker();await w.lifecycle('install');
 for(const file of ['dashboard-merge.js','dashboard-merge.css']){assert(w.cacheData.get(CURRENT).has(PREFIX+file));assert.equal((await w.fetch(PREFIX+file)).source,'cache');}
});
