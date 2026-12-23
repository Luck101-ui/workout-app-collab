import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { NodeDriver } from '../database/node-driver.mjs';
import { Repository,migrate } from '../database/repository.mjs';
import { readMigrations } from '../database/files.mjs';

async function phone(network){
  const driver=new NodeDriver();await migrate(driver,await readMigrations());const repo=new Repository(driver);await repo.init();
  const window={addEventListener(){},WorkoutNative:{open:async()=>repo,load:async()=>structuredClone(repo.state),transaction:change=>repo.transact(change),syncEnabled:()=>!!network?.enabled}};
  const context={window,document:{addEventListener(){},visibilityState:'visible'},navigator:{storage:{persist:async()=>true}},crypto,console,AbortController,fetch:(...args)=>network.fetch(...args),setInterval(){},setTimeout,clearTimeout,structuredClone};
  vm.runInNewContext(await readFile(new URL('../dist/native/store.js',import.meta.url),'utf8'),context);
  await window.WorkoutStore.init();return{driver,repo,store:window.WorkoutStore};
}
test('existing store API saves offline and rejects stale editor versions',async()=>{const{driver,store,repo}=await phone();const gym=await store.save('gym',{id:'gym',name:'Gym',notes:'',archived:false});assert.equal(gym.version,1);const edited=await store.save('gym',{...gym,name:'Updated'});assert.equal(edited.version,2);await assert.rejects(store.save('gym',{...gym,name:'Stale'}),/changed/);await repo.load();assert.equal(repo.state.gyms[0].name,'Updated');assert.equal(repo.state.outbox.length,2);driver.close();});
test('multi-record save is atomic even if a later record fails',async()=>{const{driver,store,repo}=await phone();await assert.rejects(store.saveBatch([{kind:'gym',entity:{id:'g',name:'Gym',notes:'',archived:false}},{kind:'equipment',entity:{id:'e',name:'Machine',gym_id:'missing',notes:'',archived:false,adjustments:[]}}]));await repo.load();assert.equal(repo.state.gyms.length,0);assert.equal(repo.state.outbox.length,0);driver.close();});
test('clean native startup needs no backend request',async()=>{const{driver,store}=await phone();assert.equal(store.getState().initialized,true);assert.equal(store.getState().online,false);assert.equal(store.getState().pending,0);driver.close();});
test('lost acknowledgement retries the same operation and keeps offline data',async()=>{
  const remote={gyms:[]},received=new Map();let disconnect=true;
  const network={enabled:false,async fetch(url,options){if(url==='/api/state')return{ok:true,json:async()=>remote};const op=JSON.parse(options.body);if(!received.has(op.op_id)){received.set(op.op_id,op);remote.gyms=[op.entity];}if(disconnect){disconnect=false;throw Error('Connection lost after commit');}return{ok:true,json:async()=>({entity:received.get(op.op_id).entity})};}};
  const{driver,store,repo}=await phone(network);await store.save('gym',{id:'g',name:'Offline gym',notes:'',archived:false});const opId=repo.state.outbox[0].op_id;network.enabled=true;await store.sync();assert.equal(repo.state.outbox[0].op_id,opId);assert.equal(repo.state.gyms[0].name,'Offline gym');await store.sync();assert.equal(repo.state.outbox.length,0);assert.equal(received.size,1);await repo.load();assert.equal(repo.state.gyms.length,1);driver.close();
});
test('concurrent server edit requires an explicit choice and retains recovery',async()=>{
  let conflict=true;const server={id:'g',name:'Remote edit',notes:'',archived:false,version:2,updated_at:'2026-12-21T02:00:00Z'};
  const network={enabled:false,async fetch(url,options){if(url==='/api/state')return{ok:true,json:async()=>({gyms:[server]})};if(conflict)return{ok:false,status:409,json:async()=>({message:'Changed remotely',current:server})};return{ok:true,json:async()=>({entity:JSON.parse(options.body).entity})};}};
  const{driver,store,repo}=await phone(network);await store.save('gym',{id:'g',name:'Phone edit',notes:'',archived:false});network.enabled=true;await store.sync();assert.equal(repo.state.conflict.current.name,'Remote edit');assert.equal(repo.state.gyms[0].name,'Phone edit');await repo.load();assert.equal(repo.state.conflict.current.version,2);conflict=false;await store.resolveConflict('server');await repo.load();assert.equal(repo.state.gyms[0].name,'Remote edit');assert.equal(repo.state.recovery[0].local.name,'Phone edit');assert.equal(repo.state.outbox.length,0);driver.close();
});
