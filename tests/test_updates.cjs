/* Release-authoritative update fixtures; no browser, real storage or live network. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/updates.js','utf8');
const VERSION=source.match(/const REVISION=['"]([^'"]+)['"]/)[1];
function events(){const listeners=new Map();return {addEventListener(type,fn){const list=listeners.get(type)||[];list.push(fn);listeners.set(type,list);},emit(type,event={}){for(const fn of listeners.get(type)||[])fn(event);}};}
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function client({workerVersion=VERSION,serverVersion=VERSION,documentVersion=VERSION,unsupported=false,networkFailure=false,workerFailure=false}={}){
 let now=100000,nextTimer=0,registerFailures=0,release=serverVersion,failNetwork=networkFailure,failWorker=workerFailure;
 const timers=new Map(),registrations=[],updates=[],requests=[],messages=[],navigations=[],ready=[],statuses=[],responses=[];
 const sw=events(),document={...events(),visibilityState:'visible',querySelector(){return documentVersion===null?null:{content:documentVersion};}},window=events();
 function makeWorker(version=VERSION){return {...events(),state:'activated',version,postMessage(message){messages.push(message);if(version!==null)sw.emit('message',{source:this,data:{type:'WORKOUT_VERSION',version}});}};}
 sw.controller=makeWorker(workerVersion);
 const registration={...events(),installing:null,async update(){updates.push(now);if(failWorker)throw Error('Worker download failed');return registration;}};
 sw.register=async(url,options)=>{registrations.push({url,options});if(registerFailures){registerFailures--;throw Error('Registration unavailable');}return registration;};
 const navigator=unsupported?{}:{serviceWorker:sw};
 const forbidden=new Proxy({}, {get(_,key){throw Error('Update must not touch personal storage: '+String(key));}});
 const context={window,document,navigator,indexedDB:forbidden,localStorage:forbidden,sessionStorage:forbidden,caches:forbidden,location:{hash:'#plan',reload(){throw Error('Updates must use fresh launch, not cached reload');},assign(){throw Error('Updates must replace the old document, not add browser history');},replace(path){navigations.push(path);}},AbortController,
  fetch:async(url,options)=>{requests.push({url,options});if(responses.length)return responses.shift();if(failNetwork)throw Error('Offline');return {ok:true,json:async()=>({version:release}),text:async()=>url.startsWith('/api/open-workout')?`<meta content="${release}"><script src="/releases/${release}/app.js"></script>`:'app content'};},Date:{now:()=>now},setTimeout(fn,delay){const id=++nextTimer;timers.set(id,{fn,at:now+delay});return id;},clearTimeout(id){timers.delete(id);}};
 vm.runInNewContext(source,context);
 const api=window.WorkoutUpdates;
 function init(options={}){return api.init({onReady:value=>ready.push(value),onStatus:(kind,message)=>statuses.push({kind,message}),...options});}
 function advance(ms){now+=ms;for(const [id,timer]of [...timers])if(timer.at<=now){timers.delete(id);timer.fn();}}
 function takeover(worker){sw.controller=worker;sw.emit('controllerchange');}
 return {api,init,ready,statuses,navigations,window,document,sw,registration,registrations,updates,requests,messages,makeWorker,advance,takeover,
  server(value){release=value;},networkFails(value=true){failNetwork=value;},workerFails(value=true){failWorker=value;},failRegistration(){registerFailures++;},respondNext(value){responses.push(value);}};
}
function assertFresh(path,version=VERSION){const url=new URL(path,'https://workout.test');assert.equal(url.pathname,'/api/open-workout');assert.equal(url.searchParams.get('release'),version);assert(url.searchParams.get('reload'));assert.equal(url.hash,'#plan');}

test('old controller plus current document never announces a false update',async()=>{
 const c=client({workerVersion:'older-worker'});assert.equal(await c.init(),false);await settle();
 assert.deepEqual(c.ready,[null]);assert.deepEqual(c.statuses,[]);assert.deepEqual(c.navigations,[]);
 assert.equal(c.requests.length,1);assert.equal(c.requests[0].url,'/api/app-release');assert.equal(c.requests[0].options.cache,'no-store');
 assert.equal(c.registrations[0].options.updateViaCache,'none');assert.equal(c.updates.length,1);
 c.takeover(c.makeWorker(VERSION));await settle();assert.deepEqual(c.ready,[null]);
});
test('only the authoritative server release raises a banner regardless of worker age',async()=>{
 const c=client({workerVersion:'worker-looking-newer',serverVersion:'server-next'});assert.equal(await c.init(),true);assert.deepEqual(c.ready,['server-next']);
 c.sw.emit('message',{source:c.makeWorker('untrusted'),data:{type:'WORKOUT_VERSION',version:'untrusted'}});await settle();assert.deepEqual(c.ready,['server-next']);
 c.server(VERSION);c.advance(60000);c.takeover(c.makeWorker('still-other'));await settle();assert.deepEqual(c.ready,['server-next',null]);
});
test('background checks are quiet and throttled; reconnect and forced checks recheck the server',async()=>{
 const c=client();await c.init();c.document.emit('visibilitychange');c.sw.emit('controllerchange');await settle();assert.equal(c.requests.length,1);
 c.advance(60000);c.document.emit('visibilitychange');await settle();assert.equal(c.requests.length,2);
 c.window.emit('online');await settle();assert.equal(c.requests.length,3);await c.api.check(true);assert.equal(c.requests.length,4);
 c.networkFails();c.advance(60000);c.document.emit('visibilitychange');await settle();assert.deepEqual(c.statuses,[]);assert.deepEqual(c.navigations,[]);
});
test('a current-server click hides stale banner and explicitly reports up to date',async()=>{
 const c=client({serverVersion:'server-next'});await c.init();c.server(VERSION);
 let guards=0;await c.api.init({beforeReload(){guards++;}});
 assert.equal(await c.api.apply(),false);assert.deepEqual(c.ready,['server-next',null]);assert.equal(guards,0);
 assert.deepEqual(c.statuses.map(s=>s.kind),['checking','current']);assert.match(c.statuses.at(-1).message,/already up to date/);assert.deepEqual(c.navigations,[]);
});
test('banner apply rechecks network, waits for durable save and opens a unique fresh URL',async()=>{
 const c=client({serverVersion:'server-next'}),saving=deferred();let guards=0;
 await c.init({beforeReload(){guards++;return saving.promise;}});
 const applying=c.api.apply();await settle();assert.equal(guards,1);assert.deepEqual(c.navigations,[]);assert.equal(await c.api.apply(),false);
 c.takeover(c.makeWorker(null));saving.resolve(true);assert.equal(await applying,true);
 assert.equal(c.navigations.length,1);assertFresh(c.navigations[0],'server-next');assert.deepEqual(c.statuses.map(s=>s.kind),['checking','checking','opening']);
});
test('controller changes during save do not cancel an authorized fresh launch',async()=>{
 const c=client({serverVersion:'server-next'}),saving=deferred();await c.init({beforeReload:()=>saving.promise});
 const applying=c.api.apply();await settle();c.takeover(c.makeWorker(VERSION));c.takeover(c.makeWorker(null));saving.resolve(true);
 assert.equal(await applying,true);assertFresh(c.navigations[0],'server-next');
});
test('refused or failed saves show a retryable blocked status without navigation',async()=>{
 const c=client({serverVersion:'server-next'});let mode='refuse';await c.init({beforeReload(){if(mode==='fail')throw Error('Local save failed');return mode==='save';}});
 assert.equal(await c.api.apply(),false);assert.equal(c.statuses.at(-1).kind,'blocked');assert.match(c.statuses.at(-1).message,/Update paused/);
 mode='fail';await assert.rejects(c.api.apply(),/Local save failed/);assert.equal(c.statuses.at(-1).kind,'blocked');assert.deepEqual(c.navigations,[]);
 mode='save';assert.equal(await c.api.apply(),true);assert.equal(c.navigations.length,1);
});
test('offline or malformed release responses report visible errors and preserve the current page',async()=>{
 const c=client({serverVersion:'server-next'});await c.init();c.networkFails();
 await assert.rejects(c.api.apply(),/Cannot reach your Mac/);assert.equal(c.statuses.at(-1).kind,'offline');assert.deepEqual(c.navigations,[]);
 c.networkFails(false);c.respondNext({ok:true,json:async()=>({version:'not a safe version'})});
 await assert.rejects(c.api.apply(),/Cannot reach your Mac/);assert.equal(c.statuses.at(-1).kind,'offline');assert.deepEqual(c.navigations,[]);
 assert.equal(await c.api.apply(),true);
});
test('manual refresh deliberately opens current code and repeated clicks get different URLs',async()=>{
 const c=client();let guards=0;await c.init({beforeReload(){guards++;return true;}});
 assert.equal(await c.api.refresh(),true);assert.equal(await c.api.refresh(),true);assert.equal(guards,4);
 c.navigations.forEach(path=>assertFresh(path));assert.notEqual(c.navigations[0],c.navigations[1]);
 assert.deepEqual(c.statuses.map(s=>s.kind),['checking','checking','opening','checking','checking','opening']);
});
test('missing or mismatched document metadata remains repairable even when scripts match server',async()=>{
 for(const documentVersion of [null,'older-document']){
  const c=client({documentVersion});assert.equal(await c.init(),true);assert.deepEqual(c.ready,[VERSION]);
  assert.equal(await c.api.apply(),true);assertFresh(c.navigations[0]);
 }
});
test('worker installation errors and unsupported workers do not block fresh online launch',async()=>{
 for(const options of [{workerFailure:true},{unsupported:true}]){
  const c=client({...options,serverVersion:'server-next'});assert.equal(await c.init(),true);await settle();
  assert.equal(await c.api.apply(),true);assertFresh(c.navigations[0],'server-next');
 }
 const retry=client();retry.failRegistration();await retry.init();await settle();await retry.api.check(true);await settle();assert.equal(retry.registrations.length,2);
});
test('a slow background response cannot overwrite a later explicit verified release',async()=>{
 const c=client(),slow=deferred();c.respondNext(slow.promise);const initial=c.init();await settle();
 c.server('server-next');await c.api.apply();assert.deepEqual(c.ready,['server-next']);assertFresh(c.navigations[0],'server-next');
 slow.resolve({ok:true,json:async()=>({version:VERSION})});await initial;assert.deepEqual(c.ready,['server-next']);
});

test('offline startup stays quiet while the cached app remains usable',async()=>{
 const c=client({networkFailure:true});assert.equal(await c.init(),false);await settle();
 assert.deepEqual(c.statuses,[]);assert.deepEqual(c.ready,[]);assert.deepEqual(c.navigations,[]);
 await assert.rejects(c.api.refresh(),/Cannot reach your Mac/);assert.equal(c.statuses.at(-1).kind,'offline');
});

 test('stalled asset download times out before navigation and preserves the current page',async()=>{
 const c=client();await c.init();
 c.respondNext({ok:true,json:async()=>({version:VERSION})});
 c.respondNext({ok:true,text:async()=>`<meta content="${VERSION}"><script src="/releases/${VERSION}/app.js"></script>`});
 c.respondNext(new Promise(()=>{}));
 const update=c.api.refresh();const rejection=assert.rejects(update,/could not finish downloading/);await settle();c.advance(60001);await rejection;
 assert.deepEqual(c.navigations,[]);assert.equal(c.statuses.at(-1).kind,'offline');
 });
 test('missing asset is detected before leaving the current workout',async()=>{
 const c=client();await c.init();c.respondNext({ok:true,json:async()=>({version:VERSION})});c.respondNext({ok:true,text:async()=>`<meta content="${VERSION}"><script src="/releases/${VERSION}/app.js"></script>`});c.respondNext({ok:false});await assert.rejects(c.api.refresh(),/could not finish downloading/);assert.deepEqual(c.navigations,[]);
 });

test('font downloads finish before opening a new release; missing or empty fonts preserve the current page',async()=>{
 for(const [response,success] of [[{ok:false},false],[{ok:true,arrayBuffer:async()=>new ArrayBuffer(0)},false],[{ok:true,arrayBuffer:async()=>new Uint8Array([119,79,70,50]).buffer},true]]){
  const c=client();await c.init();c.respondNext({ok:true,json:async()=>({version:VERSION})});
  c.respondNext({ok:true,text:async()=>`<meta content="${VERSION}"><script src="/releases/${VERSION}/app.js"></script><link rel="preload" as="font" href="/releases/${VERSION}/iAWriterQuattroS-Regular.woff2">`});
  c.respondNext({ok:true,text:async()=>'app content'});c.respondNext(response);
  if(success){assert.equal(await c.api.refresh(),true);assertFresh(c.navigations[0]);}
  else{await assert.rejects(c.api.refresh(),/could not finish downloading/);assert.deepEqual(c.navigations,[]);}
  assert(c.requests.some(r=>r.url.endsWith('.woff2')));
 }
});

test('a progressing download can take longer than twelve seconds without abandoning the workout update',async()=>{
 const c=client(),asset=deferred();await c.init();
 c.respondNext({ok:true,json:async()=>({version:VERSION})});
 c.respondNext({ok:true,text:async()=>`<meta content="${VERSION}"><script src="/releases/${VERSION}/app.js"></script>`});
 c.respondNext(asset.promise);
 const update=c.api.refresh();let failed=false;update.catch(()=>{failed=true;});await settle();c.advance(15000);await settle();
 assert.equal(failed,false);assert.deepEqual(c.navigations,[]);
 asset.resolve({ok:true,text:async()=>'verified asset'});assert.equal(await update,true);assertFresh(c.navigations[0]);
});

test('preflight bounds simultaneous downloads and checks every asset before navigation',async()=>{
 const c=client(),pending=Array.from({length:10},()=>deferred());await c.init();
 c.respondNext({ok:true,json:async()=>({version:VERSION})});
 c.respondNext({ok:true,text:async()=>`<meta content="${VERSION}">`+Array.from({length:10},(_,i)=>`<script src="/releases/${VERSION}/${i?'extra-'+i:'app'}.js"></script>`).join('')});
 pending.forEach(d=>c.respondNext(d.promise));const update=c.api.refresh();await settle();
 const assets=()=>c.requests.filter(r=>r.url.startsWith('/releases/'));
 assert.equal(assets().length,6);assert.deepEqual(c.navigations,[]);
 pending[0].resolve({ok:true,text:async()=>'content'});await settle();assert.equal(assets().length,7);
 for(const d of pending)d.resolve({ok:true,text:async()=>'content'});
 assert.equal(await update,true);assert.equal(assets().length,10);assertFresh(c.navigations[0]);
});
