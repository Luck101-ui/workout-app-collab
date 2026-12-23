/* npm install --prefix /tmp/workout-app-test-tools --no-save fake-indexeddb */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {randomUUID}=require('node:crypto');
const {IDBFactory}=require(process.env.FAKE_INDEXEDDB || 'fake-indexeddb');
const code=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/store.js','utf8');
const copy=v=>JSON.parse(JSON.stringify(v));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function settled(store){for(let i=0;i<600;i++){if(!store.getState().syncing)return;await wait(5);}throw Error('Sync did not settle');}
function backend(){
 const data={exercises:[],templates:[],sessions:[],bodyweights:[]},ops=new Map();let available=true,lost=false,hold;
 const kinds={exercise:'exercises',template:'templates',session:'sessions',bodyweight:'bodyweights'};
 return {data,ops,set available(v){available=v},set lost(v){lost=v},set hold(v){hold=v},async fetch(url,opts){
  if(!available)throw Error('Offline');
  if(hold){const promise=hold;hold=null;await promise;}
  if(url==='/api/state')return {ok:true,json:async()=>copy(data)};
  const op=JSON.parse(opts.body), key=kinds[op.kind], i=data[key].findIndex(x=>x.id===op.entity.id),current=data[key][i];
  if(ops.has(op.op_id))return {ok:true,json:async()=>({entity:copy(ops.get(op.op_id)),replayed:true})};
  if((current?.version||0)!==op.base_version)return {ok:false,status:409,json:async()=>({error:'conflict',current:copy(current||null)})};
  const entity={...op.entity,version:op.base_version+1};if(i<0)data[key].push(entity);else data[key][i]=entity;ops.set(op.op_id,copy(entity));
  if(lost){lost=false;throw Error('Response lost after server commit');}
  return {ok:true,json:async()=>({entity:copy(entity),replayed:false})};
 }};
}
function phone(server,idb=new IDBFactory()){
 const window={WorkoutMapping:require('../static/mapping.js'),addEventListener(){}},document={visibilityState:'visible',addEventListener(){},createElement(){return {click(){}}}};
 const context={window,document,indexedDB:idb,navigator:{},crypto:{randomUUID},fetch:server.fetch.bind(server),setTimeout,clearTimeout,setInterval:()=>0,AbortController,console,Blob,URL};
 vm.createContext(context);vm.runInContext(code,context);return {store:window.WorkoutStore,idb};
}
const exercise=(name='Bench Press')=>({id:'bench',name,body_part:'Chest',category:'Barbell',measurement:'weight_reps',notes:'',archived:false});
test('reset over 100 library mappings commits atomically, survives offline reload and syncs once',async()=>{
 const server=backend(),p=phone(server);await p.store.init();await settled(p.store);server.available=false;
 const attr={catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.3.0',source:'manual',roles:[{target_id:'muscle-group.chest',role:'direct',volume:'direct'}]};
 const rows=Array.from({length:121},(_,i)=>({kind:'exercise',entity:{...exercise(),id:'e'+i,archived:i===120,muscle_attribution:copy(attr)}}));
 await p.store.saveBatch(rows.slice(0,100));await p.store.saveBatch(rows.slice(100));await p.store.save('session',{id:'history',exercises:[{muscle_attribution:attr,sets:[{completed:true,muscle_attribution:attr}]}]});await settled(p.store);
 const before=p.store.getState(),notifications=[];p.store.subscribe(s=>notifications.push(s.exercises.filter(e=>e.muscle_attribution).length));
 await p.store.resetMappings(before.exercises);await settled(p.store);assert(notifications.every(n=>n===0));assert.equal(p.store.getState().pending,before.pending+121);assert.deepEqual(p.store.getState().sessions,before.sessions);
 const reopened=phone(server,p.idb);await reopened.store.init();await settled(reopened.store);assert(reopened.store.getState().exercises.every(e=>e.muscle_attribution===null&&e.mapping_history.at(-1).action==='reset'));assert(reopened.store.getState().exercises.at(-1).archived);
 server.available=true;server.lost=true;await reopened.store.sync();await reopened.store.sync();assert.equal(reopened.store.getState().pending,0);assert(server.data.exercises.every(e=>e.muscle_attribution===null&&e.version===2));assert.deepEqual(copy(reopened.store.getState().sessions),copy(before.sessions));
});
test('stale reset confirmation rejects every change, retaining current mappings and queue',async()=>{
 const server=backend(),p=phone(server);await p.store.init();await settled(p.store);server.available=false;
 const e={...exercise(),muscle_attribution:{catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.3.0',source:'manual',roles:[]}};
 await p.store.save('exercise',e);await settled(p.store);const expected=p.store.getState().exercises;await p.store.save('exercise',{...expected[0],notes:'Changed after confirmation'});await settled(p.store);const before=p.store.getState();
 await assert.rejects(p.store.resetMappings(expected),/Mappings changed/);const after=p.store.getState();assert.deepEqual(after.exercises,before.exercises);assert.deepEqual(after.outbox,before.outbox);
});
test('offline save survives reopening and synchronizes once',async()=>{
 const server=backend();const p=phone(server);await p.store.init();await settled(p.store);server.available=false;
 await p.store.save('exercise',exercise());await settled(p.store);assert.equal(p.store.getState().pending,1);
 const reopened=phone(server,p.idb);await reopened.store.init();await settled(reopened.store);assert.equal(reopened.store.getState().exercises[0].name,'Bench Press');
 server.available=true;await reopened.store.sync();assert.equal(reopened.store.getState().pending,0);assert.equal(server.data.exercises.length,1);
});
test('lost response replays exact operation without duplicate or version advance',async()=>{
 const server=backend(),{store}=phone(server);await store.init();await settled(store);server.lost=true;
 await store.save('exercise',exercise());await settled(store);assert.equal(store.getState().pending,1);assert.equal(server.data.exercises[0].version,1);
 await store.sync();assert.equal(store.getState().pending,0);assert.equal(server.data.exercises[0].version,1);assert.equal(server.ops.size,1);
});
test('successive offline edits use local version chain and keep newest values',async()=>{
 const server=backend(),{store}=phone(server);await store.init();await settled(store);server.available=false;
 await store.save('exercise',exercise('First'));await store.save('exercise',exercise('Second'));await store.save('exercise',exercise('Third'));await settled(store);
 assert.equal(store.getState().pending,3);server.available=true;await store.sync();assert.equal(server.data.exercises[0].name,'Third');assert.equal(server.data.exercises[0].version,3);
});
test('conflict blocks sync, local resolution preserves recovery and rebases all queued changes',async()=>{
 const server=backend(),{store}=phone(server);await store.init();await settled(store);await store.save('exercise',exercise());await settled(store);
 server.available=false;await store.save('exercise',exercise('Phone'));await store.save('exercise',exercise('Phone latest'));await settled(store);
 server.data.exercises[0]={...server.data.exercises[0],name:'Other device',version:2};server.available=true;await store.sync();assert.equal(store.getState().conflict.current.name,'Other device');
 await store.resolveConflict('local');assert.equal(server.data.exercises[0].name,'Phone latest');assert.equal(store.getState().pending,0);assert.equal(store.getState().recovery.length,1);
});
test('server conflict resolution retains local recovery without overwriting server',async()=>{
 const server=backend(),{store}=phone(server);await store.init();await settled(store);await store.save('exercise',exercise());await settled(store);server.available=false;
 await store.save('exercise',exercise('Phone'));await settled(store);server.data.exercises[0]={...server.data.exercises[0],name:'Server',version:2};server.available=true;await store.sync();await store.resolveConflict('server');
 assert.equal(store.getState().exercises[0].name,'Server');assert.equal(store.getState().recovery[0].local.name,'Phone');assert.equal(store.getState().pending,0);
});
test('editing while a response is in flight cannot replace the new local value',async()=>{
 const server=backend(),{store}=phone(server);await store.init();await settled(store);let release;server.hold=new Promise(r=>release=r);
 await store.save('exercise',exercise('One'));await wait(20);await store.save('exercise',exercise('Two'));release();await settled(store);
 assert.equal(store.getState().exercises[0].name,'Two');assert.equal(server.data.exercises[0].name,'Two');assert.equal(store.getState().pending,0);
});
test('a delayed response in one tab never regresses newer state committed by another tab',async()=>{
 const server=backend();let hold=false,release,committed;
 const arrived=new Promise(r=>committed=r),barrier=new Promise(r=>release=r);
 const delayed={async fetch(url,options){const result=await server.fetch(url,options);if(hold&&url==='/api/mutate'){hold=false;committed();await barrier;}return result;}};
 const first=phone(delayed);await first.store.init();await settled(first.store);
 const second=phone(server,first.idb);await second.store.init();await settled(second.store);
 hold=true;await first.store.save('exercise',exercise('One'));await arrived;
 await second.store.save('exercise',exercise('Two'));await settled(second.store);
 assert.equal(server.data.exercises[0].version,2);
 const observations=[];first.store.subscribe(s=>observations.push(s.exercises.find(e=>e.id==='bench')?.version));
 release();await settled(first.store);
 assert.ok(observations.every(v=>v===2),'No UI notification may regress to the older response');
 assert.equal(first.store.getState().exercises[0].name,'Two');
});
test('a stale GET snapshot cannot overwrite a newer committed row from another tab',async()=>{
 const server=backend();let hold=false,release,captured;
 const arrived=new Promise(r=>captured=r),barrier=new Promise(r=>release=r);
 const delayed={async fetch(url,options){const result=await server.fetch(url,options);if(hold&&url==='/api/state'){hold=false;const stale=await result.json();captured();await barrier;return {ok:true,json:async()=>copy(stale)};}return result;}};
 const first=phone(delayed);await first.store.init();await settled(first.store);
 await first.store.save('exercise',exercise('One'));await settled(first.store);
 const second=phone(server,first.idb);await second.store.init();await settled(second.store);
 hold=true;const pending=first.store.sync();await arrived;
 await second.store.save('exercise',exercise('Two'));await settled(second.store);
 release();await pending;
 assert.equal(first.store.getState().exercises[0].name,'Two');
 assert.equal(first.store.getState().exercises[0].version,2);
});
test('stale editor version is rejected without replacing another tab’s saved data',async()=>{
 const server=backend(),first=phone(server);await first.store.init();await settled(first.store);
 await first.store.save('exercise',exercise('One'));await settled(first.store);
 const stale=copy(first.store.getState().exercises[0]);
 const second=phone(server,first.idb);await second.store.init();await settled(second.store);
 await second.store.save('exercise',{...second.store.getState().exercises[0],name:'Two'});await settled(second.store);
 stale.name='Stale draft';await assert.rejects(first.store.save('exercise',stale),/changed in another tab or device/);
 await first.store.sync();assert.equal(first.store.getState().pending,0);
 assert.equal(first.store.getState().exercises[0].name,'Two');
 assert.equal(server.data.exercises[0].version,2);
});

test('bodyweight persists offline, reloads and syncs edits/removal without duplicating a day',async()=>{
 const server=backend(),p=phone(server);await p.store.init();await settled(p.store);server.available=false;
 const entry={id:'bodyweight-2026-12-01',name:'Bodyweight',date:'2026-12-01',weight_kg:82.5,archived:false};
 await p.store.save('bodyweight',entry);await settled(p.store);const q=phone(server,p.idb);await q.store.init();await settled(q.store);assert.equal(q.store.getState().bodyweights[0].weight_kg,82.5);
 await q.store.save('bodyweight',{...q.store.getState().bodyweights[0],weight_kg:82});await settled(q.store);server.available=true;server.lost=true;await q.store.sync();await q.store.sync();assert.equal(server.data.bodyweights.length,1);assert.equal(server.data.bodyweights[0].weight_kg,82);
 await q.store.save('bodyweight',{...q.store.getState().bodyweights[0],archived:true});await settled(q.store);await q.store.sync();assert.equal(server.data.bodyweights[0].archived,true);assert.equal(q.store.getState().pending,0);assert.deepEqual(server.data.sessions,[]);
});
