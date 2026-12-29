const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto').webcrypto;
const fs=require('node:fs');
const vm=require('node:vm');
const {IDBFactory}=require('fake-indexeddb');
const identity=require('../static/exercise-identity.js');
const source=fs.readFileSync(require.resolve('../static/store.js'),'utf8');
const [variant]=identity.missingAdditions([]);
const draft=(name,exercise_ids=[])=>({id:'custom-'+crypto.randomUUID(),name,exercise_ids,version:0});
const collections=store=>structuredClone(store.getState().exercise_collections);
const remote=()=>({
  exercises:[{id:'first',name:'Test lift'},{id:'second',name:'Other lift'}],
  sessions:[{id:'active',exercises:[{exercise_id:'first',name:'Test lift'}]}]
});
const noop=()=>{};
async function idle(store){
  for(let i=0;i<200&&store.getState().syncing;i++)await new Promise(resolve=>setTimeout(resolve,5));
  assert(!store.getState().syncing);
}
// Independent callers share the database but never share a JS object or
// tab notifications. Conflicts must be caught against committed data.
async function open(indexedDB,server,requests=[]){
  const window={WorkoutExerciseIdentity:identity,addEventListener:noop};
  vm.runInNewContext(source,{window,indexedDB,crypto,console,AbortController,Blob,navigator:{},
    document:{addEventListener:noop,createElement:()=>({click:noop})},
    URL:{createObjectURL:()=>'',revokeObjectURL:noop},
    setInterval:noop,setTimeout:noop,clearTimeout:noop,
    fetch:async path=>{
      requests.push(path);
      if(!server||path!=='/api/state')throw Error('Offline');
      return {ok:true,json:async()=>structuredClone(server)};
    }});
  const store=window.WorkoutStore;
  await store.init();
  await idle(store);
  return store;
}

test('collections survive offline restart, export and sync independently of protected edits',async()=>{
  const idb=new IDBFactory(),server=remote(),requests=[];
  const store=await open(idb,server,requests);
  assert(!Object.hasOwn(store.exportData(),'exercise_collections'));
  const initial=store.getState();
  // Include a projected bundled variant absent from this simulated older service.
  assert(initial.exercises.some(e=>e.id===variant.id));
  const input=draft('  Bodybuilding  ',['second',variant.id,'first']);
  const saving=store.saveExerciseCollection(input);
  input.exercise_ids.reverse();
  const saved=await saving;
  const wanted={id:input.id,name:'Bodybuilding',exercise_ids:['second',variant.id,'first'],version:1};
  assert.deepEqual(structuredClone(saved),wanted);
  saved.exercise_ids.pop();
  const empty=await store.saveExerciseCollection(draft('Cardio'));
  assert.deepEqual(collections(store),[wanted,structuredClone(empty)]);
  assert.deepEqual(requests,['/api/state']);
  assert.equal(store.getState().pending,0);
  assert.deepEqual(store.getState().sessions,initial.sessions);
  assert.deepEqual(store.getState().exercises,initial.exercises);
  server.exercise_collections=[draft('Ignore remote data')];
  await store.sync();
  assert.deepEqual(requests,['/api/state','/api/state']);
  const backup=store.exportData();
  assert.equal(backup.format,'workout-device-backup-v1');
  assert.deepEqual(structuredClone(backup.exercise_collections),[wanted,structuredClone(empty)]);
  assert.equal(collections(await open(new IDBFactory(),server)),undefined);

  const offline=await open(idb,null);
  assert.deepEqual(collections(offline),[wanted,structuredClone(empty)]);
  await offline.save('exercise',{...server.exercises[0],notes:'An unsynced note'});
  await idle(offline);
  const before=offline.getState();
  assert.equal(before.pending,1);
  const edited=await offline.saveExerciseCollection({...wanted,name:'My lifts',exercise_ids:['first',variant.id]});
  assert.deepEqual(collections(offline),[{...wanted,name:'My lifts',exercise_ids:['first',variant.id],version:2},structuredClone(empty)]);
  await offline.deleteExerciseCollection(empty.id,empty.version);
  await offline.deleteExerciseCollection(edited.id,edited.version);
  const after=offline.getState();
  assert(!Object.hasOwn(after,'exercise_collections'));
  for(const key of ['exercises','sessions','outbox','conflict','recovery'])assert.deepEqual(after[key],before[key]);
  assert(!Object.hasOwn((await open(idb,null)).exportData(),'exercise_collections'));
});

test('existing references survive archival or absence until explicitly removed',async()=>{
  const server=remote(),store=await open(new IDBFactory(),server);
  const group=await store.saveExerciseCollection(draft('Home',['first','second']));
  server.exercises=[{...server.exercises[0],archived:true},{id:'gone',deleted:true}];
  await store.sync();
  const kept=await store.saveExerciseCollection({...group,name:'Renamed',exercise_ids:['second','first']});
  assert.deepEqual(collections(store),[structuredClone(kept)]);
  for(const id of ['first','second','gone']){
    await assert.rejects(store.saveExerciseCollection(draft('New',[id])),/no longer available/);
  }
  const removed=await store.saveExerciseCollection({...kept,exercise_ids:[]});
  await assert.rejects(store.saveExerciseCollection({...removed,exercise_ids:['second']}),/no longer available/);
  assert.deepEqual(collections(store),[structuredClone(removed)]);
  server.exercises=remote().exercises;
  await store.sync();
  const restored=await store.saveExerciseCollection({...removed,exercise_ids:['second']});
  assert.deepEqual(collections(store),[structuredClone(restored)]);
});

test('simultaneous drafts reject stale saves, stale removal and resurrection after deletion',async()=>{
  const idb=new IDBFactory(),a=await open(idb,remote());
  const start=await a.saveExerciseCollection(draft('At home'));
  const b=await open(idb,null);
  const fresh=await b.saveExerciseCollection({...start,name:'Hotel',exercise_ids:['first']});
  await assert.rejects(a.saveExerciseCollection({...start,name:'Stale'}),/changed or was deleted/);
  await assert.rejects(a.deleteExerciseCollection(start.id,start.version),/changed or was deleted/);
  await assert.rejects(a.saveExerciseCollection(draft('hotel')),/already have/);
  assert.deepEqual(collections(await open(idb,null)),[structuredClone(fresh)]);
  await b.deleteExerciseCollection(fresh.id,fresh.version);
  await assert.rejects(a.saveExerciseCollection(fresh),/changed or was deleted/);
  await assert.rejects(a.deleteExerciseCollection(fresh.id,fresh.version),/changed or was deleted/);
  assert.equal(collections(await open(idb,null)),undefined);
});

test('validate normalized distinct names, versions, member IDs and built-in protection atomically',async()=>{
  const store=await open(new IDBFactory(),remote());
  const one=await store.saveExerciseCollection(draft('Ｃardio   B'));
  const two=await store.saveExerciseCollection(draft('🏋️ Training'));
  await assert.rejects(store.saveExerciseCollection({...two,name:'CARDIO B'}),/already have/);
  await assert.rejects(store.saveExerciseCollection(draft('cardio  b')),/already have/);
  for(const patch of [
    {id:'cardio'},{id:'custom-incomplete'},{version:2},{version:undefined},{version:null},
    {name:'   '},{name:'a'.repeat(81)},{name:'a\u0000b'},{name:'x\nx'},{name:'a\ud800'},
    {exercise_ids:null},{exercise_ids:['first','first']},{exercise_ids:[null]},{exercise_ids:['']},
    {exercise_ids:['bad\u0000']},{exercise_ids:['\udc01']},{exercise_ids:new Array(1)}
  ])await assert.rejects(store.saveExerciseCollection({...draft('Valid'),...patch}));
  await assert.rejects(store.deleteExerciseCollection('cardio',0),/Invalid/);
  await assert.rejects(store.deleteExerciseCollection(draft('Missing').id,0),/already deleted/);
  assert.deepEqual(collections(store),structuredClone([one,two]));
  assert.equal(store.getState().pending,0);
});

const backupOf=(...rows)=>({format:'workout-device-backup-v1',exercise_collections:rows});
test('restore copies only new collections, keeping order, missing members and existing data',async()=>{
  const idb=new IDBFactory(),store=await open(idb,remote());
  const current=await store.saveExerciseCollection(draft('Ｌifts  Ａ',['second']));
  const prior=await store.saveExerciseCollection(draft('Core',['first']));
  const snapshot=store.exportData();
  await store.deleteExerciseCollection(prior.id,prior.version);
  const byName={...draft('lifts a'),version:4};
  const byId={...current,name:'Renamed elsewhere',exercise_ids:['first']};
  const another={...draft('Travel',['missing','first']),version:5};
  const backup=backupOf(byId,byName,snapshot.exercise_collections[1],another);
  // Other backup sections can contain sensitive records or unsynced changes.
  for(const key of ['sessions','exercises','outbox','conflict','exercise_display_labels']){
    Object.defineProperty(backup,key,{enumerable:true,get(){throw Error('Unexpected read of '+key);}});
  }
  const before=store.getState();
  const preview=store.collectionRestorePreview(backup);
  assert.deepEqual(structuredClone(preview),{add:2,skip:2});
  assert.deepEqual(store.getState(),before);
  const result=await store.restoreExerciseCollections(backup,preview);
  assert.deepEqual(result,preview);
  const rows=collections(store);
  assert.equal(rows.length,3);
  assert.deepEqual(rows[0],structuredClone(current));
  for(const [i,old] of [[1,prior],[2,another]]){
    assert.notEqual(rows[i].id,old.id);
    assert.match(rows[i].id,/^custom-[a-f0-9-]{36}$/);
    assert.deepEqual(rows[i],structuredClone({...old,id:rows[i].id,version:1}));
  }
  await assert.rejects(store.saveExerciseCollection(prior),/changed or was deleted/);
  const again=store.collectionRestorePreview(backup);
  assert.deepEqual(structuredClone(again),{add:0,skip:4});
  await store.restoreExerciseCollections(backup,again);
  const after=store.getState();
  for(const key of ['exercises','sessions','outbox','conflict','recovery'])assert.deepEqual(after[key],before[key]);
  assert.deepEqual(collections(await open(idb,null)),rows);
});

test('restore validates the entire file even for skipped rows and rejects stale previews',async()=>{
  const idb=new IDBFactory(),store=await open(idb,remote());
  const a={...draft('One',['first']),version:1},b={...draft('Two'),version:2};
  const valid=backupOf(a,b),preview=store.collectionRestorePreview(valid);
  const other=await open(idb,null);
  const newer=await other.saveExerciseCollection(draft('Two',['second']));
  await assert.rejects(store.restoreExerciseCollections(valid,preview),/Review the backup/);
  assert.deepEqual(collections(await open(idb,null)),[structuredClone(newer)]);
  const checked=other.collectionRestorePreview(valid);
  assert.deepEqual(structuredClone(checked),{add:1,skip:1});
  await assert.rejects(other.restoreExerciseCollections(valid),/Review the backup/);
  const invalid=[
    null,{format:'workout-device-backup-v1'}, {...valid,format:'workout-export'},
    {...valid,exercise_collections:{}},backupOf(null),backupOf(a,a),
    backupOf(a,{...b,name:'ＯＮＥ'}),backupOf(a,{...b,id:a.id}),
    ...[{id:'cardio'},{version:0},{version:2.1},{extra:true},{name:' Two'},{name:'bad\u0000'},
        {exercise_ids:['first','first']},{exercise_ids:['\udfff']}].map(patch=>backupOf(a,{...b,...patch}))
  ];
  for(const broken of invalid){
    assert.throws(()=>other.collectionRestorePreview(broken));
    await assert.rejects(other.restoreExerciseCollections(broken,checked));
  }
  assert.deepEqual(collections(await open(idb,null)),[structuredClone(newer)]);
});
