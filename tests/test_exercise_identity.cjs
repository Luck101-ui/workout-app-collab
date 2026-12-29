const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {IDBFactory} = require('fake-indexeddb');
const identity = require('../static/exercise-identity.js');
const catalogue = require('../database/seeds/exercise_identity.json');
const seed = require('../seed_exercises.json');
const bar = seed.find(e => e.id==='ex-romanian-deadlift');
const db = seed.find(e => e.id==='ex-romanian-deadlift-dumbbell');
const alias = (e,label,scope,source='',locale='en') =>
  ({exercise_id:e.id,label,key:identity.key(label),scope,locale,source});
const labels = identity.create({...catalogue, aliases:[
  alias(bar,'RDL','search'),alias(db,'RDL','search'),
  alias(db,'DB RDL','display'),alias(bar,'Earlier name','historical'),
  alias(bar,'Source spelling','import','one'),alias(db,'Source spelling','import','two'),
  alias(bar,'Soulevé','search','','fr')
]});

test('offline package has immutable identity and variant references',()=>{
  assert.deepEqual(identity.catalogue,catalogue);
  for(const e of seed){
    const row=identity.resolve(e);
    assert.equal(row.id,e.id);
    assert.equal(row.name,e.name);
    assert.ok(Object.isFrozen(row));
    assert.ok(identity.variants(row.family_id).includes(row));
  }
  const family=identity.variants('romanian_deadlift');
  assert.equal(new Set(family.map(e=>e.id)).size,8);
  assert.equal(family.find(v=>v.name.includes('Smith')).equipment_id,'smith_machine');
  assert.equal(identity.get('constructor'),null);
  family.pop();
  assert.equal(identity.variants('romanian_deadlift').length,8);
});

test('multiple discovery matches, historical spelling, display choices and source rules stay separate',()=>{
  assert.equal(labels.key(' ÉZ–Bar / 2.0 '),'ez bar 2 0');
  assert.notEqual(labels.key('high to low'),labels.key('low to high'));
  assert.deepEqual(labels.candidates('rdl').map(e=>e.id),[bar.id,db.id]);
  assert.deepEqual(labels.displayLabels(db),['DB RDL']);
  assert.deepEqual(labels.displayLabels(bar),[]);
  assert.deepEqual(labels.candidates('Source spelling'),[]);
  assert.deepEqual(labels.candidates('RDL',{source:'one'}),[]);
  assert.equal(labels.candidates('Source spelling',{source:'two'})[0].id,db.id);
  assert.deepEqual(labels.candidates('Soulevé'),[]);
  assert.equal(labels.candidates('souleve',{locale:'fr'})[0].id,bar.id);
  assert(labels.matches({...bar,name:'Earlier name'},bar.name));
  assert(!labels.matches({...db,name:'Earlier name'},db.name));
  assert(!labels.matches({...bar,name:'RDL'},bar.name));
  assert(!labels.matches({...db,name:'DB RDL'},db.name));
  assert(!labels.resolve({...db,measurement:'duration'}));
});

async function open(indexedDB,reference,remote){
  const window={WorkoutExerciseIdentity:reference, addEventListener(){}};
  const noop=()=>{};
  const context=vm.createContext({window,indexedDB,navigator:{},document:{addEventListener:noop,createElement:()=>({click:noop})},
    Blob,URL:{createObjectURL:()=>'',revokeObjectURL:noop},console,setInterval:noop,setTimeout:noop,clearTimeout:noop,
    AbortController,crypto:require('node:crypto').webcrypto,fetch:async (url,options)=>{
      if(options.method==='POST')throw Error('Offline');
      return {ok:true,json:async()=>structuredClone(remote)};
    }});
  vm.runInContext(fs.readFileSync(require.resolve('../static/store.js'),'utf8'),context);
  const store=window.WorkoutStore;
  await store.init();
  for(let i=0;i<200&&store.getState().syncing;i++)await new Promise(resolve=>setTimeout(resolve,5));
  assert(!store.getState().syncing);
  return store;
}

test('a preferred label survives a reopen, export and sync without changing exercises, snapshots or queues',async()=>{
  const local=new IDBFactory(),remote={exercises:[db,bar],sessions:[{id:'active',exercises:[{exercise_id:db.id,name:db.name}]}]};
  const store=await open(local,labels,remote);
  assert.equal(await store.preferredLabel(db.id),null);
  await store.save('exercise',{...bar,notes:'pending'});
  const before=store.getState();
  assert.equal(before.outbox.length,1);
  await assert.rejects(store.setPreferredLabel(db.id,'RDL'));
  await assert.rejects(store.setPreferredLabel(bar.id,'DB RDL'));
  await assert.rejects(store.setPreferredLabel('constructor','bad'));
  await store.setPreferredLabel(db.id,'DB RDL');
  const after=store.getState();
  for(const k of ['exercises','sessions','outbox','conflict','recovery'])assert.deepEqual(after[k],before[k]);
  assert.equal(store.exportData().exercise_display_labels[db.id],'DB RDL');
  const read=async (idb,ref)=> (await open(idb,ref,remote)).preferredLabel(db.id);
  assert.equal(await read(new IDBFactory(),labels),null);
  const historyOnly=identity.create({...catalogue,aliases:catalogue.aliases.filter(a=>a.scope==='historical')});
  assert.equal(await read(local,historyOnly),null);
  assert.equal(await read(local,identity),'DB RDL');
  assert.equal(await read(local,labels),'DB RDL');
  const reopened=await open(local,labels,remote);
  await reopened.save('exercise',{...db,name:'Personal movement'});
  assert.equal(await reopened.preferredLabel(db.id),null);
  await assert.rejects(reopened.setPreferredLabel(db.id,'DB RDL'));
  await reopened.setPreferredLabel(db.id,null);
  assert(!Object.hasOwn(reopened.getState(),'exercise_display_labels'));
});

test('edition 2 qualifies verified names and protects personal names, archived variants and queued snapshots',async()=>{
  const historical=catalogue.aliases.filter(a=>a.scope==='historical');
  assert.equal(historical.length,66);
  const added=identity.missingAdditions([]);
  assert.equal(added.length,8);
  const v1=seed.filter(e=>!added.some(a=>a.id===e.id)).map(e=>({...e,
    name:historical.find(a=>a.exercise_id===e.id)?.label||e.name}));
  const before=structuredClone(v1);
  const projected=identity.libraryRows(v1);
  assert.deepEqual(projected.concat(identity.missingAdditions(v1)),seed);
  assert.deepEqual(v1,before);
  assert.deepEqual(identity.missingAdditions(seed),[]);
  const prior=v1.find(e=>e.id===bar.id);
  const custom={...bar,id:'my-own-barbell',name:'Romanian Deadlift - BARBELL'};
  assert.deepEqual(identity.libraryRows([prior,custom]),[prior,custom]);
  const personal=[{...prior,name:'My own hinge'},{...prior,category:'Dumbbell'},{...prior,measurement:'reps'}];
  assert.deepEqual(identity.libraryRows(personal),personal);
  const first={...added[0],id:'my-import',name:'Romanian deadlift - TRAP bar',archived:true};
  const second={...added[1],name:'My own variant'};
  assert.deepEqual(identity.missingAdditions([first,second]),added.slice(2));
  const store=await open(new IDBFactory(),identity,{exercises:[...v1,first,second]});
  assert.equal(store.exportData().exercises.length,350);
  assert.equal(store.getState().exercises.length,356);
  assert.equal(store.getState().pending,0);
  await store.save('exercise',{...prior,notes:'A queued change'});
  assert.equal(store.getState().outbox[0].entity.name,prior.name);
  assert.equal(store.getState().exercises.find(e=>e.id===bar.id).name,bar.name);
});

test('reviewed terms resolve to the right variants without becoming identity or source rules',()=>{
  const find=q=>identity.candidates(q).map(e=>e.id).sort();
  const variants=identity.variants('romanian_deadlift').map(e=>e.id).sort();
  assert.deepEqual(find('RDL'),variants);
  assert.deepEqual(find('Romanian deadlift'),variants);
  assert.deepEqual(find(' DB–rdl '),[db.id]);
  assert.deepEqual(find('bb RDL'),[bar.id]);
  assert.deepEqual(find('smith RDL'),['ex-romanian-deadlift-smith-machine']);
  assert.deepEqual(find('SLDL'),[...variants.filter(id=>id.includes('single-leg')),seed.find(e=>e.name.startsWith('Stiff Leg Deadlift')).id].sort());
  assert.deepEqual(find('Air Squat'),[seed.find(e=>e.name==='Squat (Bodyweight)').id]);
  assert.equal(find('PU').length,5);
  assert.equal(find('RFESS').length,4);
  assert.deepEqual(find('Box Jump Hieght'),[]);
  assert.deepEqual(identity.candidates('Box Jump Hieght',{source:'strong'}).map(e=>e.id),['ex-box-jump']);
  assert.deepEqual(identity.candidates('RDL',{source:'strong'}),[]);
  assert.deepEqual(identity.candidates('DB RDL',{source:'strong'}),[]);
  for (const a of catalogue.aliases) {
    const e=identity.get(a.exercise_id);
    assert.equal(identity.key(a.label),a.key);
    const ids=identity.candidates(a.label,a.scope==='import'?{source:a.source}:{}).map(row=>row.id);
    assert.ok(ids.includes(e.id));
    if (a.scope==='display') assert.deepEqual(ids,[e.id]);
    if (a.scope!=='historical') assert.equal(identity.resolve({...e,name:a.label}),null);
  }
});

const ranked=query=>seed.map(e=>({e,rank:identity.searchRank(e,query)}))
  .filter(x=>Number.isFinite(x.rank)).sort((a,b)=>a.rank-b.rank || a.e.name.localeCompare(b.e.name)).map(x=>x.e);

test('all names and public aliases are discoverable without granting defaults to unverified identities',()=>{
  const rank=identity.searchRank;
  for(const e of seed){
    assert.equal(identity.displayName(e),e.name);
    assert.equal(rank(e,e.name),0,e.name);
    assert.equal(rank(e,'   '),0);
    for(const scope of ['search','display','historical']){
      for(const a of identity.aliases(e.id,scope)){
        assert.ok(Number.isFinite(rank(e,a.label)),a.label);
        if(scope==='display')assert.equal(rank(e,a.label,'',a.label),0,a.label);
        if(scope==='historical')assert.equal(rank({...e,name:a.label},e.name),0,e.name);
      }
    }
  }
  assert.equal(ranked('Box Jump Hieght').length,0);
  assert.equal(labels.searchRank(bar,'Source spelling'),Infinity);
  assert.equal(labels.searchRank(bar,'souleve'),Infinity);
  assert.equal(rank(bar,'DB RDL','','DB RDL'),Infinity);
  assert.equal(rank(db,'Shared term','','Shared term'),Infinity);
  for(const e of [{...db,id:'custom'},{...db,name:'Personal hinge'},{...db,category:'Barbell'},{...db,measurement:'duration'}]){
    assert.equal(rank(e,'DB RDL','','DB RDL'),Infinity);
  }
  assert.ok(Number.isFinite(rank({...db,name:'My personal hinge'},'personal hinge')));
});

test('short exercise and equipment codes use whole words and keep ambiguous results',()=>{
  for(const [abbr,implement] of [['BB','barbell'],['DB','dumbbell'],['KB','kettlebell']]){
    const expected=catalogue.exercises.filter(x=>x.equipment_id===implement).map(x=>x.id).sort();
    assert.deepEqual(ranked(abbr).map(x=>x.id).sort(),expected);
  }
  for(const q of ['RDL','PU','SU','SLDL','RFESS','C&J']){
    assert.deepEqual(ranked(q).map(e=>e.id).sort(),identity.candidates(q).map(e=>e.id).sort(),q);
  }
  assert.equal(identity.searchKey('What about D.B. R.D.L.?'),'what about db rdl');
  assert.deepEqual(identity.candidates('D.B. R.D.L.'),[]);
  for(const q of ['db rdl','RDL DB','D.B. R.D.L.','RDL Dumbbell','db–rdl']){
    const [first,...others]=ranked(q);
    assert.equal(first.id,db.id,q);
    assert.ok(others.every(e=>e.name.includes('Dumbbell')));
  }
  assert.equal(ranked('BB bench')[0].name,'Bench Press (Barbell)');
  assert.equal(ranked('DB bench')[0].name,'Bench Press (Dumbbell)');
  assert.equal(ranked('ohp db')[0].name,'Shoulder Press (Dumbbell)');
  assert.equal(ranked('ÉZ-Bar Curl')[0].name,'EZ Bar Curl');
  assert.equal(ranked('DB overhead press')[0].name,'Shoulder Press (Dumbbell)');
  assert.ok(ranked('overhead press dumbbell').every(e=>!e.name.includes('Tricep')));
  assert.ok(Number.isFinite(identity.searchRank(db,'rdl powerlifting hip','Powerlifting · Hip hinge')));
  assert.ok(Number.isFinite(identity.searchRank(bar,'romanian dead')));
});

test('search keeps high-to-low and low-to-high exercise directions separate',()=>{
  for(const [q,name] of [['high to low fly','High to Low Cable Fly'],['low-high fly','Low to High Cable Fly'],
    ['fly high cable low','High to Low Cable Fly'],['low to high cable crossover','Low to High Cable Fly']]){
    assert.deepEqual(ranked(q).map(e=>e.name),[name]);
  }
});
