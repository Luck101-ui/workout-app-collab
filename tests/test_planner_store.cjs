/* Planner mutations use the same durable, conflict-aware outbox as workouts. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {randomUUID}=require('node:crypto');
const {IDBFactory}=require(process.env.FAKE_INDEXEDDB || 'fake-indexeddb');
const code=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/store.js','utf8');
const clone=v=>JSON.parse(JSON.stringify(v));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function settled(store){for(let i=0;i<600;i++){if(!store.getState().syncing)return;await wait(5);}throw Error('Sync did not settle');}
function backend(){
 const data={exercises:[],templates:[],sessions:[],plans:[],phases:[],weekly_plans:[]}, ops=new Map();let online=true,lost=false;
 const kinds={exercise:'exercises',template:'templates',session:'sessions',plan:'plans',phase:'phases',weekly_plan:'weekly_plans'};
 return {data,ops,set online(value){online=value},set lost(value){lost=value},async fetch(path,options){
  if(!online)throw Error('Offline');
  if(path==='/api/state')return {ok:true,json:async()=>clone(data)};
  const op=JSON.parse(options.body), list=data[kinds[op.kind]], index=list.findIndex(x=>x.id===op.entity.id),current=list[index];
  if(ops.has(op.op_id))return {ok:true,json:async()=>({entity:clone(ops.get(op.op_id)),replayed:true})};
  if((current?.version||0)!==op.base_version)return {ok:false,status:409,json:async()=>({error:'conflict',current:clone(current||null)})};
  const entity={...op.entity,version:op.base_version+1};if(index<0)list.push(entity);else list[index]=entity;ops.set(op.op_id,clone(entity));
  if(lost){lost=false;throw Error('Lost response');}
  return {ok:true,json:async()=>({entity:clone(entity)})};
 }};
}
function phone(server,idb=new IDBFactory()){
 const window={addEventListener(){}},document={visibilityState:'visible',addEventListener(){},createElement(){return {click(){}}}};
 const context={window,document,indexedDB:idb,navigator:{},crypto:{randomUUID},fetch:server.fetch.bind(server),setTimeout,clearTimeout,setInterval:()=>0,AbortController,console,Blob,URL};
 vm.createContext(context);vm.runInContext(code,context);return {store:window.WorkoutStore,idb};
}
const plan=()=>({id:'plan-2026-11-23',name:'Monday',date:'2026-11-23',time:'18:00',utc_offset_minutes:480,notes:'',archived:false,exercises:[],version:0});
const phase=()=>({id:'build',name:'Build',start_date:'2026-11-23',end_date:'2026-12-20',notes:'',archived:false,rules:{},version:0});
async function seedLegacy(idb){
 const db=await new Promise((resolve,reject)=>{const req=idb.open('workout-offline-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('state');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
 await new Promise((resolve,reject)=>{const tx=db.transaction('state','readwrite');tx.objectStore('state').put({exercises:[],templates:[],sessions:[{id:'existing',name:'Kept workout',version:1}],outbox:[],conflict:null,recovery:[],initialized:true},'main');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();
}
test('legacy storage gains planner arrays without losing sessions or recreating IndexedDB',async()=>{
 const idb=new IDBFactory();await seedLegacy(idb);const server=backend();server.online=false;
 const first=phone(server,idb);await first.store.init();await settled(first.store);
 assert.equal(first.store.getState().sessions[0].name,'Kept workout');
 assert.equal(first.store.getState().plans.length,0);assert.equal(first.store.getState().phases.length,0);
 await first.store.save('plan',plan());await first.store.save('phase',phase());await settled(first.store);
 const second=phone(server,idb);await second.store.init();await settled(second.store);
 assert.equal(second.store.getState().sessions[0].id,'existing');assert.equal(second.store.getState().plans[0].date,'2026-11-23');assert.equal(second.store.getState().phases[0].id,'build');assert.equal(second.store.getState().pending,2);
 server.online=true;await second.store.sync();assert.equal(server.data.plans.length,1);assert.equal(server.data.phases.length,1);assert.equal(second.store.getState().pending,0);
});
test('offline edits and reopened phone retain exact target and muscle-role payloads',async()=>{
 const server=backend(),first=phone(server);await first.store.init();await settled(first.store);server.online=false;
 const item=plan();item.exercises=[{id:'instance',exercise_id:'bench',muscle_roles:[{muscle:'chest',role:'direct'},{muscle:'triceps',role:'assisting'}],sets:[{id:'set',target_reps:{min:8,max:10},target_effort:{scale:'rir',value:0},effort:null,completed:false}]}];
 const saved=await first.store.save('plan',item);await settled(first.store);saved.name='Updated offline';await first.store.save('plan',saved);await settled(first.store);
 const reopened=phone(server,first.idb);await reopened.store.init();await settled(reopened.store);assert.equal(reopened.store.getState().plans[0].exercises[0].sets[0].target_effort.value,0);
 server.online=true;await reopened.store.sync();assert.equal(server.data.plans[0].version,2);assert.equal(server.data.plans[0].name,'Updated offline');assert.deepEqual(server.data.plans[0].exercises,item.exercises);
});
test('lost plan response retries once without duplicating a day',async()=>{
 const server=backend(),{store}=phone(server);await store.init();await settled(store);server.lost=true;
 await store.save('plan',plan());await settled(store);assert.equal(store.getState().pending,1);assert.equal(server.data.plans.length,1);
 await store.sync();assert.equal(store.getState().pending,0);assert.equal(server.data.plans.length,1);assert.equal(server.data.plans[0].version,1);assert.equal(server.ops.size,1);
});
test('phase conflict offers original local/server recovery and rebases local rules',async()=>{
 const server=backend(),{store}=phone(server);await store.init();await settled(store);await store.save('phase',phase());await settled(store);
 server.online=false;let local=clone(store.getState().phases[0]);local.name='Phone phase';await store.save('phase',local);await settled(store);
 server.data.phases[0]={...server.data.phases[0],name:'Server phase',version:2};server.online=true;await store.sync();assert.equal(store.getState().conflict.kind,'phase');
 await store.resolveConflict('local');assert.equal(server.data.phases[0].name,'Phone phase');assert.equal(server.data.phases[0].version,3);assert.equal(store.getState().recovery[0].server.name,'Server phase');assert.equal(store.getState().pending,0);
});
test('day move batch is durable as one local transaction and rolls back every row on stale version',async()=>{
 const server=backend(),first=phone(server);await first.store.init();await settled(first.store);server.online=false;
 const mon=plan(),tue={...plan(),id:'plan-2026-11-24',date:'2026-11-24',name:'Tuesday'};
 mon.exercises=[{id:'bench-instance',name:'Bench',sets:[]}];
 await first.store.saveBatch([{kind:'plan',entity:mon},{kind:'plan',entity:tue}]);await settled(first.store);
 let [source,destination]=clone(first.store.getState().plans);
 const oldQueue=first.store.getState().pending;
 destination.exercises=source.exercises;source.exercises=[];destination.version=0;
 await assert.rejects(first.store.saveBatch([{kind:'plan',entity:source},{kind:'plan',entity:destination}]),/changed in another tab/);
 assert.equal(first.store.getState().plans[0].exercises.length,1);assert.equal(first.store.getState().plans[1].exercises.length,0);assert.equal(first.store.getState().pending,oldQueue);
 destination.version=1;
 await first.store.saveBatch([{kind:'plan',entity:source},{kind:'plan',entity:destination}]);await settled(first.store);
 const second=phone(server,first.idb);await second.store.init();await settled(second.store);
 assert.equal(second.store.getState().plans[0].exercises.length,0);assert.equal(second.store.getState().plans[1].exercises.length,1);assert.equal(second.store.getState().pending,4);
 server.online=true;await second.store.sync();assert.equal(server.data.plans[0].exercises.length,0);assert.equal(server.data.plans[1].exercises.length,1);
});

test('weekly folders and pin edits survive offline reload, replay and conflicts',async()=>{
 const server=backend(),first=phone(server);await first.store.init();await settled(first.store);server.online=false;
 await first.store.save('template',{id:'t',name:'Upper',pinned:true,version:0});
 const week={id:'week',name:'Split',pinned:true,slots:[{id:'mon',weekday:0,template_id:'t'}],version:0};
 await first.store.save('weekly_plan',week);await settled(first.store);
 const second=phone(server,first.idb);await second.store.init();await settled(second.store);
 assert.equal(second.store.getState().weekly_plans[0].slots[0].template_id,'t');assert(second.store.getState().templates[0].pinned);
 server.online=true;server.lost=true;await second.store.sync();await second.store.sync();assert.equal(server.data.weekly_plans.length,1);assert.equal(second.store.getState().pending,0);
 server.online=false;const local=clone(second.store.getState().weekly_plans[0]);local.name='Phone';await second.store.save('weekly_plan',local);await settled(second.store);
 server.data.weekly_plans[0]={...server.data.weekly_plans[0],version:2,name:'Other device'};server.online=true;await second.store.sync();assert.equal(second.store.getState().conflict.kind,'weekly_plan');
 await second.store.resolveConflict('local');assert.equal(server.data.weekly_plans[0].name,'Phone');assert.equal(server.data.weekly_plans[0].version,3);
});
