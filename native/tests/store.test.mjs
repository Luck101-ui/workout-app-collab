import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { NodeDriver } from '../database/node-driver.mjs';
import { Repository,migrate } from '../database/repository.mjs';
import { readMigrations } from '../database/files.mjs';
import { installExerciseIdentity } from '../database/exercise-identity.mjs';
import { prepareBackupImport } from '../import-backup.mjs';
import { emptyState } from '../database/codec.mjs';
import Identity from '../../frontend/static/exercise-identity.js';

async function phone(network,edition,backup){
  const identity=edition===Identity.catalogue?Identity:edition&&Identity.create(edition);
  const driver=new NodeDriver();await migrate(driver,await readMigrations());
  if(edition){
    await driver.execute(await readFile(new URL('../dist/native/catalogue.sql',import.meta.url),'utf8'));
    await installExerciseIdentity(driver,edition,identity);
  }
  const repo=new Repository(driver);await repo.init();
  if(backup)await repo.importState(prepareBackupImport(repo.state,backup,identity));
  const window={WorkoutExerciseIdentity:identity,addEventListener(){},WorkoutNative:{exportData:async data=>data,open:async()=>repo,load:async()=>structuredClone(repo.state),transaction:change=>repo.transact(change),syncEnabled:()=>!!network?.enabled}};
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

test('packaged native store validates offline display choices and backups without queueing edits',async t=>{
  const data=JSON.parse(await readFile(new URL('../dist/native/exercise_identity.json',import.meta.url),'utf8'));
  assert.deepEqual(data,Identity.catalogue);
  const id='ex-romanian-deadlift',label='Test barbell preference';
  const edition={...data,version:data.version+1,aliases:[{exercise_id:id,label,key:Identity.key(label),locale:'en',scope:'display',source:''}]};
  const {driver,store,repo}=await phone(null,edition);
  t.after(()=>driver.close());
  const original=repo.state.exercises.find(e=>e.id===id);
  await assert.rejects(store.setPreferredLabel(id+'-dumbbell',label),/display alias/);
  await store.setPreferredLabel(id,label);
  assert.equal(await store.preferredLabel(id),label);
  assert.equal((await repo.load()).exercise_display_labels[id],label);
  assert.equal(store.getState().pending,0);
  assert.deepEqual(repo.state.exercises.find(e=>e.id===id),original);
  const backup=store.exportData();
  assert.equal(prepareBackupImport(emptyState(),backup).exercise_display_labels[id],label);
  // In a later edition this phrase belongs to a different ID. Preserve the
  // transferred choice for recovery without showing it for either exercise.
  const changed={...edition,version:edition.version+1,aliases:[{...edition.aliases[0],exercise_id:id+'-dumbbell'}]};
  const transferred=await phone(null,changed,backup);
  t.after(()=>transferred.driver.close());
  assert.equal(await transferred.store.preferredLabel(id),null);
  assert.equal(await transferred.store.preferredLabel(id+'-dumbbell'),null);
  await assert.rejects(transferred.store.setPreferredLabel(id,label),/display alias/);
  assert.deepEqual(structuredClone(transferred.store.exportData().exercise_display_labels),{[id]:label});
  await transferred.store.setPreferredLabel(id+'-dumbbell',label);
  assert.equal(await transferred.store.preferredLabel(id+'-dumbbell'),label);
  assert.equal(await transferred.store.preferredLabel(id),null);
  assert.equal(transferred.store.getState().pending,0);
  await store.setPreferredLabel(id,null);
  assert.equal(await store.preferredLabel(id),null);
  assert.equal((await repo.load()).exercise_display_labels,undefined);
  assert.equal(store.getState().pending,0);
});

test('an offline variant survives sync with an older library, and its first edit starts at version zero',async t=>{
  const sent=[],remote={exercises:[]};
  const network={enabled:false,async fetch(url,options){
    if(url==='/api/state')return{ok:true,json:async()=>remote};
    const op=JSON.parse(options.body);
    sent.push(op);
    remote.exercises.push(op.entity);
    return{ok:true,json:async()=>({entity:op.entity})};
  }};
  const {driver,store,repo}=await phone(network,Identity.catalogue);
  t.after(()=>driver.close());
  const id='ex-romanian-deadlift-cable',lookup=s=>s.exercises.find(e=>e.id===id);
  assert.equal(lookup(repo.state).version,null);
  const original=repo.state.exercises.find(e=>e.id==='ex-romanian-deadlift-trap-bar');
  remote.exercises.push({...original,id:'my-original-trap',version:1,updated_at:new Date().toISOString()});
  await repo.transact(s=>{s.templates=[{id:'local',name:'Offline template',version:1,
    exercises:[{id:'slot',exercise_id:id,name:lookup(s).name,sets:[]}]}];});
  network.enabled=true;
  await store.sync();
  assert.equal(store.getState().error,'');
  assert.equal(lookup(await repo.load()).version,null);
  const matches=store.getState().exercises.filter(e=>e.name===original.name);
  assert.equal(matches.length,1);
  assert.equal(matches[0].id,'my-original-trap');
  assert.ok(repo.state.exercises.some(e=>e.id===original.id));
  assert.equal(repo.state.templates[0].exercises[0].exercise_id,id);
  assert.equal(sent.length,0);
  network.enabled=false;
  await store.save('exercise',{...lookup(store.getState()),notes:'First edit'});
  assert.equal(repo.state.outbox[0].base_version,0);
  network.enabled=true;
  await store.sync();
  assert.equal(sent.length,1);
  assert.equal(sent[0].entity.id,id);
  assert.equal(sent[0].base_version,0);
  assert.equal(lookup(await repo.load()).version,1);
  assert.equal(repo.state.outbox.length,0);
  assert.ok((await repo.integrity()).ok);
});

test('saving a note and a display name is one offline transaction with only the exercise queued',async t=>{
  const {driver,store,repo}=await phone(null,Identity.catalogue);
  t.after(()=>driver.close());
  const id='ex-romanian-deadlift-dumbbell';
  const original=structuredClone(store.getState().exercises.find(e=>e.id===id));
  const edit={...original,notes:'Control the descent'};
  await assert.rejects(store.save('exercise',edit,{preferredLabel:'BB RDL'}),/display alias/);
  await repo.load();
  assert.equal(repo.state.outbox.length,0);
  assert.deepEqual(repo.state.exercises.find(e=>e.id===id),original);
  assert.equal(await store.preferredLabel(id),null);
  const saved=await store.save('exercise',edit,{preferredLabel:'DB RDL'});
  await repo.load();
  assert.equal(store.exerciseName(saved),'DB RDL');
  assert.equal(repo.state.exercise_display_labels[id],'DB RDL');
  assert.equal(repo.state.outbox.length,1);
  assert.equal(repo.state.outbox[0].entity.name,original.name);
  assert.equal(repo.state.outbox[0].entity.notes,edit.notes);
  assert.doesNotMatch(JSON.stringify(repo.state.outbox),/DB RDL|preferredLabel/);
  await store.setPreferredLabel(id,null);
  assert.equal(store.exerciseName(saved),original.name);
  assert.equal(store.getState().pending,1);
});

test('offline exercise collections protect stale edits and transfer by device backup without queueing',async t=>{
  const {driver,store,repo}=await phone(null,Identity.catalogue);
  t.after(()=>driver.close());
  const input={id:'custom-'+crypto.randomUUID(),version:0,name:'Home gym',
    exercise_ids:['ex-romanian-deadlift-dumbbell','ex-bench-press-barbell']};
  const saved=await store.saveExerciseCollection(input);
  const changed=await store.saveExerciseCollection({...saved,exercise_ids:[...input.exercise_ids].reverse()});
  assert.equal(changed.version,2);
  await assert.rejects(store.saveExerciseCollection(saved),/changed/);
  await assert.rejects(store.deleteExerciseCollection(saved.id,saved.version),/changed/);
  const rows=[structuredClone(changed)];
  assert.deepEqual((await repo.load()).exercise_collections,rows);
  const backup=store.exportData();
  assert.equal(backup.outbox.length,0);
  assert.deepEqual(structuredClone(backup.exercise_collections),rows);
  const copy=await phone(null,Identity.catalogue,backup);
  t.after(()=>copy.driver.close());
  assert.deepEqual((await copy.repo.load()).exercise_collections,rows);
  await copy.store.deleteExerciseCollection(changed.id,changed.version);
  assert.equal((await copy.repo.load()).exercise_collections,undefined);
  assert.equal(copy.store.getState().pending,0);
  assert.deepEqual((await repo.load()).exercise_collections,rows);
});
