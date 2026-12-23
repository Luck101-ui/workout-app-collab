/* Recovery fixtures: no real browser, persistent storage or network. */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/app-update.js','utf8');
const VERSION=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/sw.js','utf8').match(/const VERSION=['"]([A-Za-z0-9._-]+)['"]/)[1];
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function events(){const listeners=new Map();return {addEventListener(type,fn){const set=listeners.get(type)||new Set();set.add(fn);listeners.set(type,set);},removeEventListener(type,fn){listeners.get(type)?.delete(fn);},emit(type,event={}){for(const fn of [...(listeners.get(type)||[])])fn(event);},count(type){return listeners.get(type)?.size||0;}};}
function harness({version='old',registerFailure=false,updateFailure=false,unsupported=false,expected=VERSION,controller=true,search='',hash='#plan'}={}){
 const status={textContent:''},open={hidden:true},retry={...events(),hidden:true},back={},nodes={'#update-status':status,'#open-workout':open,'#retry-update':retry,'.back':back,'meta[name="workout-release"]':{content:expected}};
 const registrations=[],updates=[],messages=[],timers=new Map();let nextTimer=0,failRegister=registerFailure,failUpdate=updateFailure;
 const sw=events();
 function worker(value){return {version:value,postMessage(message){messages.push(message);if(this.version!==null)sw.emit('message',{source:this,data:{type:'WORKOUT_VERSION',version:this.version}});}};}
 sw.controller=controller?worker(version):null;
 const registration={async update(){updates.push(true);if(failUpdate)throw Error('Download interrupted');return registration;}};
 sw.register=async(...args)=>{registrations.push(args);if(failRegister)throw Error('Registration failed');return registration;};
 const navigator=unsupported?{}:{serviceWorker:sw};
 const forbidden=new Proxy({}, {get(){throw Error('Recovery must not access saved workout storage or navigate automatically');}});
 vm.runInNewContext(source,{document:{querySelector:s=>nodes[s]},navigator,setTimeout(fn){const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);},indexedDB:forbidden,localStorage:forbidden,sessionStorage:forbidden,caches:forbidden,URLSearchParams,location:{search,hash,assign:()=>{throw Error('Unexpected navigation')},replace:()=>{throw Error('Unexpected navigation')}}});
 return {status,open,retry,back,sw,worker,registrations,updates,messages,timers,expire(){for(const [id,fn] of [...timers]){timers.delete(id);fn();}},takeover(value){sw.controller=worker(value);sw.emit('controllerchange');},recover(){failRegister=false;failUpdate=false;},retryNow(){retry.emit('click');}};
}
test('fresh Open link stays available while offline installation confirms the served version',async()=>{
 const h=harness();await settle();assert(!h.open.hidden);assert.equal(h.registrations[0][0],'/sw.js');assert.equal(h.registrations[0][1].updateViaCache,'none');assert.equal(h.updates.length,1);
 h.takeover(VERSION);await settle();assert.equal(h.open.hidden,false);assert(h.retry.hidden);assert.match(h.status.textContent,/up to date/);assert.equal(h.timers.size,0);assert.equal(h.sw.count('message'),0);assert.equal(h.sw.count('controllerchange'),0);
});
test('an installing or stale worker cannot declare offline setup finished',async()=>{
 const h=harness();await settle();h.sw.emit('message',{source:h.worker(VERSION),data:{type:'WORKOUT_VERSION',version:VERSION}});await settle();assert(!h.open.hidden);
 h.takeover('different-version');await settle();assert.match(h.status.textContent,/Getting/);h.takeover(VERSION);await settle();assert(!h.open.hidden);
});
test('an uncontrolled page cannot accept a null-source version reply',async()=>{
 const h=harness({controller:false});await settle();h.sw.emit('message',{source:null,data:{type:'WORKOUT_VERSION',version:VERSION}});await settle();assert(!h.open.hidden);h.takeover(VERSION);await settle();assert(!h.open.hidden);
});
test('timeout preserves the page and permits another download attempt',async()=>{
 const h=harness({version:null});await settle();h.expire();await settle();assert(!h.open.hidden);assert.equal(h.retry.hidden,false);assert.match(h.status.textContent,/taking longer/);assert.equal(h.sw.count('message'),0);
 h.takeover(VERSION);h.retryNow();await settle();assert(!h.open.hidden);assert(h.retry.hidden);assert.equal(h.registrations.length,2);
});
test('registration and download failures do not navigate or clear storage and can be retried',async()=>{
 for(const options of [{registerFailure:true},{updateFailure:true}]){const h=harness(options);await settle();assert(!h.open.hidden);assert.equal(h.retry.hidden,false);assert.equal(h.sw.count('message'),0);h.recover();h.takeover(VERSION);h.retryNow();await settle();assert(!h.open.hidden);}
});
test('unsupported browsers and invalid release metadata fail without attempting changes',async()=>{
 for(const options of [{unsupported:true},{expected:'bad release'}]){const h=harness(options);await settle();assert(!h.open.hidden);assert.equal(h.retry.hidden,false);assert.equal(h.registrations.length,0);}
});
// Exact original pre-update fetch handler from the deployed 0136/cleanup-1 workers.
const legacyFetch=`self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;if(event.request.mode==='navigate')event.respondWith(caches.match('/index.html').then(cached=>cached||fetch(event.request)));else if(FILES.includes(url.pathname))event.respondWith(caches.match(url.pathname).then(cached=>cached||fetch(event.request)));});`;
function workerFetch(code){const handlers={};vm.runInNewContext(code,{self:{location:{origin:'https://workout.example.test'},addEventListener(type,fn){handlers[type]=fn;}},URL,FILES:['/','/index.html','/app.js'],caches:{match:async()=>({oldShell:true}),open:async()=>({match:async()=>({oldShell:true})})},fetch:async()=>({network:true})});return path=>{let result;handlers.fetch({request:{method:'GET',mode:'navigate',url:'https://workout.example.test'+path},respondWith(p){result=p;}});return result;};}
test('the recovery document and script bypass both original and current cached navigation handlers',async()=>{
 for(const code of [legacyFetch,fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/sw.js','utf8')]){const fetch=workerFetch(code);assert.equal(fetch('/api/app-update'),undefined);assert.equal(fetch('/api/app-update.js'),undefined);assert.deepEqual(await fetch('/'),{oldShell:true});}
});

test('recovery links retain valid account spaces and reject foreign or malformed paths',async()=>{
 for(const [search,expected] of [['?space=%2Fspace%2Fdemo%2F2%2F','/api/open-workout?space=%2Fspace%2Fdemo%2F2%2F#dashboard'],['?space=https://outside.test/','/api/open-workout#dashboard'],['?space=%2Fspace%2Fdemo%2F2%2F..%2F','/api/open-workout#dashboard'],['','/api/open-workout#dashboard']]){
  const h=harness({search,hash:'#dashboard'});await settle();assert.equal(h.open.href,expected);assert.equal(h.back.href,expected);
 }
});
