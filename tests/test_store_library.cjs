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
 const data={exercises:[],templates:[],sessions:[],weekly_plans:[]},ops=new Map();let available=true,lost=false,hold;
 const kinds={exercise:'exercises',template:'templates',session:'sessions',weekly_plan:'weekly_plans'};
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
 const window={WorkoutPlanner:require('../static/planner.js'),WorkoutMapping:require('../static/mapping.js'),addEventListener(){}},document={visibilityState:'visible',addEventListener(){},createElement(){return {click(){}}}};
 const context={window,document,indexedDB:idb,navigator:{},crypto:{randomUUID},fetch:server.fetch.bind(server),setTimeout,clearTimeout,setInterval:()=>0,AbortController,console,Blob,URL};
 vm.createContext(context);vm.runInContext(code,context);return {store:window.WorkoutStore,idb};
}

const template=()=>({id:'t',name:'Saved workout',notes:'Private notes',folder:'',archived:false,version:0,exercises:[{name:'Example'}]});
test('offline delete rejects stale editors, survives replay, and permits an explicit fresh copy',async()=>{
 const server=backend(),p=phone(server);await p.store.init();await settled(p.store);
 const original=await p.store.save('template',template());await settled(p.store);server.available=false;
 await p.store.save('template',{...original,deleted:true});await settled(p.store);
 assert.equal(p.store.getState().templates.length,0);assert.equal(p.store.getState().outbox[0].entity.notes,'');
 await assert.rejects(p.store.save('template',original),/deleted/);
 const reopened=phone(server,p.idb);await reopened.store.init();await settled(reopened.store);assert.equal(reopened.store.getState().templates.length,0);
 server.available=true;server.lost=true;await reopened.store.sync();await reopened.store.sync();assert.equal(reopened.store.getState().pending,0);assert(server.data.templates[0].deleted);assert.equal(server.data.templates[0].version,2);
 await reopened.store.save('template',template());await settled(reopened.store);assert.equal(reopened.store.getState().templates.length,1);assert.equal(server.data.templates[0].version,3);assert.equal(server.data.templates[0].deleted,false);
});
test('a stale delete confirmation commits no partial bulk changes',async()=>{
 const server=backend(),p=phone(server);await p.store.init();await settled(p.store);server.available=false;
 const first=await p.store.save('template',template()),second=await p.store.save('template',{...template(),id:'second'});
 await p.store.save('template',{...second,name:'Edited elsewhere'});await settled(p.store);const before=copy(p.store.getState());
 await assert.rejects(p.store.saveBatch([{kind:'template',entity:{...first,deleted:true}},{kind:'template',entity:{...second,deleted:true}}]),/changed/);
 const after=copy(p.store.getState());assert.deepEqual(after.templates,before.templates);assert.deepEqual(after.outbox,before.outbox);
});
test('server-side deletion wins an offline edit conflict when server version is selected',async()=>{
 const server=backend(),p=phone(server);await p.store.init();await settled(p.store);const original=await p.store.save('template',template());await settled(p.store);server.available=false;
 await p.store.save('template',{...original,name:'Offline edit'});await settled(p.store);
 server.data.templates[0]={...server.data.templates[0],deleted:true,archived:true,exercises:[],notes:'',version:2};server.available=true;await p.store.sync();assert(p.store.getState().conflict);
 await p.store.resolveConflict('server');assert.equal(p.store.getState().templates.length,0);assert.equal(p.store.getState().pending,0);assert.equal(p.store.getState().recovery[0].local.name,'Offline edit');
});

test('offline weekly copy survives library deletion, reload, replay and a second device',async()=>{
 const server=backend(),p=phone(server);await p.store.init();await settled(p.store);server.available=false;
 const original=await p.store.save('template',template());
 const week=await p.store.save('weekly_plan',{id:'week',name:'Independent week',slots:[{id:'mon',weekday:0,template_id:'t'}],version:0});
 await p.store.save('template',{...original,deleted:true});await settled(p.store);
 const reopened=phone(server,p.idb);await reopened.store.init();await settled(reopened.store);
 assert.equal(reopened.store.getState().weekly_plans[0].slots[0].template.name,'Saved workout');
 assert.equal(reopened.store.getState().templates.length,0);
 server.available=true;server.lost=true;await reopened.store.sync();await reopened.store.sync();assert.equal(reopened.store.getState().pending,0);
 const second=phone(server);await second.store.init();await settled(second.store);
 assert.deepEqual(copy(second.store.getState().weekly_plans[0].slots),copy(week.slots));assert.equal(second.store.getState().templates.length,0);
 const changed=copy(week);changed.slots[0].template.name='Plan edit';await reopened.store.save('weekly_plan',changed);await settled(reopened.store);
 assert(server.data.templates[0].deleted);assert.equal(server.data.weekly_plans[0].slots[0].template.name,'Plan edit');
});
