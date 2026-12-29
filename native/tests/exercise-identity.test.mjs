import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readMigrations} from '../database/files.mjs';
import {NodeDriver} from '../database/node-driver.mjs';
import {Repository,migrate} from '../database/repository.mjs';
import {installExerciseIdentity} from '../database/exercise-identity.mjs';
import {prepareBackupImport} from '../import-backup.mjs';
import {emptyState} from '../database/codec.mjs';
import Classification from '../../frontend/static/classification.js';
import Planner from '../../frontend/static/planner.js';
import Identity from '../../frontend/static/exercise-identity.js';

const read=name=>readFile(new URL('../../database/seeds/'+name,import.meta.url),'utf8');
const reference=JSON.parse(await read('exercise_identity.json'));
const seed=await read('catalogue.sql'), web=JSON.parse(await read('seed_exercises.json'));
const migrations=await readMigrations();
const id='ex-romanian-deadlift', get=(s,key=id)=>s.exercises.find(e=>e.id===key);
const choice='Test barbell hinge';
const alias=(scope,label,exercise_id=id,source='')=>({exercise_id,scope,label,key:Identity.key(label),locale:'en',source});
const edition={...reference,version:reference.version+1,aliases:[
  alias('display',choice),alias('historical','Former test name'),
  alias('search','Shared hinge'),alias('search','Shared hinge',id+'-dumbbell'),
  alias('import','Import-only test',id,'test-app')
]};
async function open(t,data=reference,identity=Identity){
  const driver=new NodeDriver();
  t.after(()=>driver.close());
  await migrate(driver,migrations);
  await driver.execute(seed);
  // The installer must not conceal an incomplete clean SQL seed.
  assert.equal((await driver.query('SELECT count(*) AS n FROM exercises'))[0].n,web.length);
  assert.equal(await installExerciseIdentity(driver,data,identity),true);
  const repo=new Repository(driver);
  await repo.init();
  return repo;
}
const keys=roles=>(roles||[]).map(r=>r.muscle+':'+r.role).sort();
function parity(state){
  assert.equal(state.exercises.length,356);
  let entries=0,suggestions=0;
  for(const source of web){
    const e=get(state,source.id);
    for(const field of ['name','category','body_part','measurement','notes','archived'])
      assert.equal(e[field],source[field],e.id+' '+field);
    assert.equal(e.version,additions.has(e.id)?null:1,e.id);
    assert.equal(Object.hasOwn(e,'movement_family'),false,e.id);
    assert.deepEqual(Classification.movement(e),Classification.movement(source),e.id);
    if(Classification.movement(e).source==='suggested')suggestions++;
    assert.deepEqual(keys(e.muscle_roles),keys(source.muscle_roles),e.id);
    assert.deepEqual(Planner.rolesInfo(e),Planner.rolesInfo(source),e.id);
    if(source.muscle_roles)entries+=Planner.rolesInfo(e).roles.length;
  }
  assert.equal(suggestions,355);
  assert.equal(entries,531);
  assert.equal(state.exercises.filter(e=>e.muscle_attribution).length,10);
}

test('fresh native library and all saved role keys match the web seed across a save and restart',async t=>{
  const repo=await open(t),driver=repo.driver;
  assert.deepEqual(Identity.catalogue,reference);
  parity(repo.state);
  const mappings=await driver.query('SELECT * FROM muscle_map_targets ORDER BY map_id,scope,target_id,role');
  const reviewed=repo.state.exercises.filter(e=>e.muscle_attribution);
  assert.equal((await driver.query('SELECT * FROM exercise_catalogue')).length,356);
  assert.equal((await driver.query('SELECT * FROM exercise_families')).length,124);
  assert.equal((await driver.query('SELECT * FROM exercise_implements')).length,33);
  assert.equal((await driver.query('SELECT * FROM exercise_aliases')).length,reference.aliases.length);
  assert.equal((await driver.query("SELECT * FROM exercise_catalogue WHERE family_id='romanian_deadlift'")).length,8);
  await repo.transact(s=>{s.gyms=[{id:'test',name:'New test gym',version:1}];});
  await migrate(driver,migrations);
  assert.equal(await installExerciseIdentity(driver,reference,Identity),false);
  const reopened=await new Repository(driver).init();
  parity(reopened);
  assert.deepEqual(reopened.exercises.filter(e=>e.muscle_attribution),reviewed);
  assert.deepEqual(await driver.query('SELECT * FROM muscle_map_targets ORDER BY map_id,scope,target_id,role'),mappings);
  assert.ok((await repo.integrity()).ok);
});

// Reconstitute the original catalogue in a disposable profile without storing
// a second copy of all seed, muscle and mapping rows.
const additions=new Set([
  'ex-romanian-deadlift-trap-bar','ex-romanian-deadlift-cable','ex-bulgarian-split-squat-barbell','ex-lunge-barbell',
  'ex-preacher-curl-barbell','ex-skull-crusher-barbell','ex-single-arm-row-dumbbell','ex-overhead-press-cable'
]);
const previousLabels=new Map(reference.aliases.filter(a=>a.scope==='historical').map(a=>[a.exercise_id,a.label]));
async function seedOriginalLibrary(driver){
  await driver.execute(seed);
  await driver.batch([
    ...[...additions].map(key=>({statement:'DELETE FROM exercises WHERE exercise_id=?',values:[key]})),
    ...[...previousLabels].map(([key,label])=>({statement:'UPDATE exercises SET name=? WHERE exercise_id=?',values:[label,key]}))
  ]);
  assert.equal((await driver.query('SELECT count(*) AS n FROM exercises'))[0].n,348);
}

test('v6 upgrade recovers only pristine defaults, preserving historical snapshots, edits, queues and reviews',async t=>{
  const driver=new NodeDriver();
  t.after(()=>driver.close());
  const old=migrations.slice(0,6),upgrade=migrations[6];
  await migrate(driver,old);
  await seedOriginalLibrary(driver);
  await driver.execute(
    "INSERT INTO users (user_id,display_name) VALUES ('profile','Testing');"+
    "INSERT INTO devices VALUES ('device','profile','test','2026-12-01');"+
    "UPDATE exercises SET movement_family='hip_hinge',version=2 WHERE exercise_id='ex-romanian-deadlift-kettlebell';"+
    "UPDATE exercises SET version=2,notes='Saved clear' WHERE exercise_id='ex-romanian-deadlift-dumbbell';"+
    "UPDATE exercises SET name='Custom test name' WHERE exercise_id='ex-romanian-deadlift-smith-machine';"+
    "INSERT INTO entity_versions VALUES ('queued','profile','exercise','ex-bench-press-barbell','2026-12-01');"+
    "INSERT INTO exercises (exercise_id,version_id,name,body_part,category,measurement) VALUES ('revision:queued','queued','Pending edit','Chest','Barbell','weight_reps');"+
    "INSERT INTO sync_operations (op_id,user_id,device_id,entity_kind,entity_id,base_version,version_id,queued_at,position) VALUES ('queued','profile','device','exercise','ex-bench-press-barbell',1,'queued','2026-12-01',0);"+
    "INSERT INTO workout_contents VALUES (1,'template');"+
    "INSERT INTO templates (template_id,user_id,content_id,name) VALUES ('test','profile',1,'Test template');"+
    "INSERT INTO workout_exercises (content_id,original_instance_id,exercise_id,position,recorded_name) VALUES (1,'row','ex-romanian-deadlift',0,'Snapshot label');"
  );
  const maps=await driver.query('SELECT * FROM muscle_maps ORDER BY map_id');
  await assert.rejects(migrate(driver,[{...upgrade,sql:upgrade.sql+'SELECT * FROM missing_test_table;'}]),/missing_test_table/);
  assert.equal((await driver.query("PRAGMA table_info(exercises)")).some(r=>r.name==='movement_present'),false);
  await migrate(driver,migrations);
  await installExerciseIdentity(driver,reference,Identity);
  await migrate(driver,migrations);
  assert.equal(await installExerciseIdentity(driver,reference,Identity),false);
  const repo=new Repository(driver),state=await repo.init();
  assert.equal(get(state).name,'Romanian Deadlift');
  assert.equal(get({exercises:Identity.libraryRows(state.exercises)}).name,'Romanian Deadlift (Barbell)');
  assert.equal(state.exercises.length,356);
  assert.equal(Classification.movement(get(state)).source,'suggested');
  assert.equal(get(state,id+'-kettlebell').movement_family,'hip_hinge');
  assert.equal(get(state,id+'-dumbbell').movement_family,null);
  assert.equal(get(state,id+'-dumbbell').notes,'Saved clear');
  assert.equal(get(state,id+'-smith-machine').name,'Custom test name');
  assert.equal(get(state,id+'-smith-machine').movement_family,null);
  assert.equal(get(state,'ex-bench-press-barbell').movement_family,null);
  assert.equal(state.outbox[0].op_id,'queued');
  assert.equal(state.outbox[0].entity.name,'Pending edit');
  assert.equal(state.outbox[0].entity.movement_family,null);
  assert.equal(state.templates[0].exercises[0].movement_family,null);
  assert.equal(state.templates[0].exercises[0].name,'Snapshot label');
  assert.deepEqual(await driver.query('SELECT * FROM muscle_maps ORDER BY map_id'),maps);
  assert.ok((await repo.integrity()).ok);
});

test('absent, cleared and selected movements remain distinct for new records and queued snapshots',async t=>{
  const repo=await open(t);
  await repo.transact(s=>{
    get(s,id+'-dumbbell').movement_family=null;
    get(s,id+'-kettlebell').movement_family='hip_hinge';
    const records=[get(s),get(s,id+'-dumbbell'),get(s,id+'-kettlebell')];
    s.templates=[{id:'t',name:'Template',exercises:records.map((e,i)=>({
      id:'row'+i,exercise_id:e.id,name:e.name,sets:[],
      ...(i?{movement_family:e.movement_family}:{})}))}];
    s.outbox=records.map((entity,i)=>({op_id:'queue'+i,kind:'exercise',base_version:1,entity}));
  });
  const reopened=await repo.load();
  for(const rows of [reopened.outbox.map(op=>op.entity),reopened.templates[0].exercises,
    [get(reopened),get(reopened,id+'-dumbbell'),get(reopened,id+'-kettlebell')]]){
    assert.equal(Object.hasOwn(rows[0],'movement_family'),false);
    assert.equal(rows[1].movement_family,null);
    assert.equal(rows[2].movement_family,'hip_hinge');
  }
  assert.ok((await repo.integrity()).ok);
});

test('atomic reference upgrades and retries keep user labels separate from names and source aliases',async t=>{
  const repo=await open(t);
  const invalid={...edition,aliases:[...edition.aliases,alias('display','No parent','unknown')]};
  await assert.rejects(installExerciseIdentity(repo.driver,invalid),/FOREIGN KEY/);
  assert.equal(await installExerciseIdentity(repo.driver,reference),false);
  assert.equal((await repo.driver.query('SELECT * FROM exercise_catalogue')).length,356);
  assert.equal(await installExerciseIdentity(repo.driver,edition),true);
  assert.equal(await installExerciseIdentity(repo.driver,edition),false);
  const matches=await repo.driver.query("SELECT exercise_id FROM exercise_aliases WHERE lookup_key='shared hinge' AND scope='search'");
  assert.deepEqual(matches.map(r=>r.exercise_id).sort(),[id,id+'-dumbbell']);
  const set=(label,key=id)=>repo.transact(s=>{s.exercise_display_labels={[key]:label};});
  for(const invalid of ['Shared hinge','Import-only test','Former test name'])await assert.rejects(set(invalid),/display alias/);
  await assert.rejects(set(choice,id+'-dumbbell'),/display alias/);
  await repo.transact(s=>{get(s).name='Repurposed record';});
  await assert.rejects(set(choice),/display alias/);
  await repo.transact(s=>{get(s).name='Former test name';});
  await set(choice);
  const before=await repo.load();
  assert.equal(before.exercise_display_labels[id],choice);
  assert.equal(get(before).name,'Former test name');
  assert.equal(before.outbox.length,0);
  const later={...reference,version:edition.version+1,aliases:[alias('display',choice,id+'-dumbbell')]};
  await installExerciseIdentity(repo.driver,later);
  await assert.rejects(installExerciseIdentity(repo.driver,edition),/newer application/);
  await repo.transact(s=>{get(s).notes='Unrelated edit';});
  const reopened=await new Repository(repo.driver).init();
  assert.deepEqual(reopened.exercise_display_labels,{[id]:choice});
  assert.ok((await repo.integrity()).ok);
});

test('transfers keep dormant choices tied to the original ID and reject overwriting profile choices',async t=>{
  const repo=await open(t);
  const backup={...emptyState(),format:'workout-device-backup-v1',exercises:[get(repo.state)],
    exercise_display_labels:{[id]:choice,'ex-older-edition':'Older test alias'}};
  const incoming=prepareBackupImport(repo.state,backup);
  await repo.importState(incoming);
  const reopened=await repo.load();
  assert.deepEqual(reopened.exercise_display_labels,backup.exercise_display_labels);
  assert.equal((await repo.driver.query('SELECT * FROM exercise_catalogue')).length,356);
  assert.throws(()=>prepareBackupImport(reopened,backup),/already has personal data/);
  assert.throws(()=>prepareBackupImport(emptyState(),{...backup,exercise_display_labels:{[id]:42}}),/Invalid exercise display labels/);
  assert.ok((await repo.integrity()).ok);
});

test('edition 2 upgrades a populated offline profile once, preserving competing custom IDs and archived names',async t=>{
  const driver=new NodeDriver();
  t.after(()=>driver.close());
  await migrate(driver,migrations);
  await seedOriginalLibrary(driver);
  const original={...reference,version:1,aliases:[],exercises:reference.exercises.filter(e=>!additions.has(e.id))
    .map(e=>({...e,name:previousLabels.get(e.id)??e.name}))};
  await installExerciseIdentity(driver,original);
  const repo=new Repository(driver);
  await repo.init();
  await repo.transact(s=>{
    const hinge=get(s);
    hinge.movement_family=null;
    hinge.disciplines=[];
    hinge.notes='Private notes';
    s.outbox=[{op_id:'pending',kind:'exercise',base_version:1,entity:structuredClone(hinge)}];
    s.templates=[{id:'t',name:'Template',exercises:[{id:'slot',exercise_id:id,name:hinge.name,sets:[]}]}];
    s.exercises.push(
      {id:'import-1',name:'Preacher Curl - BARBELL',category:'Barbell',body_part:'Arms',measurement:'weight_reps'},
      {id:'archived-1',name:'Lunge (Barbell)',archived:true,category:'Barbell',body_part:'Legs',measurement:'weight_reps'},
      {id:'ex-romanian-deadlift-cable',name:'Custom hinge',category:'Other',body_part:'Legs',measurement:'reps'}
    );
  });
  const before=await repo.load();
  await driver.execute("CREATE TRIGGER interrupt_install BEFORE INSERT ON exercises WHEN NEW.exercise_id='ex-skull-crusher-barbell' BEGIN SELECT RAISE(ABORT,'simulated interruption'); END;");
  await assert.rejects(installExerciseIdentity(driver,reference,Identity),/simulated interruption/);
  assert.deepEqual(await repo.load(),before);
  assert.equal((await driver.query('SELECT version FROM exercise_catalogue_version'))[0].version,1);
  await driver.execute('DROP TRIGGER interrupt_install;');
  assert.equal(await installExerciseIdentity(driver,reference,Identity),true);
  const after=await new Repository(driver).init();
  assert.equal(after.exercises.length,before.exercises.length+5);
  for(const old of before.exercises)assert.deepEqual(get(after,old.id),old);
  assert.equal(get(after,'ex-preacher-curl-barbell'),undefined);
  assert.equal(get(after,'ex-lunge-barbell'),undefined);
  assert.equal(get(after,'ex-romanian-deadlift-cable').name,'Custom hinge');
  assert.equal(get(after,'ex-romanian-deadlift-trap-bar').version,null);
  assert.deepEqual(after.outbox,before.outbox);
  assert.deepEqual(after.templates,before.templates);
  assert.equal(get(after).movement_family,null);
  assert.deepEqual(get(after).disciplines,[]);
  assert.equal(await installExerciseIdentity(driver,reference,Identity),false);
  assert.deepEqual(await repo.load(),after);
  assert.ok((await repo.integrity()).ok);
});

test('a legacy backup on a fresh profile restores missing additions without renaming or duplicating imports',async t=>{
  const repo=await open(t);
  const backup={...emptyState(),format:'workout-device-backup-v1',exercises:[
    {...get(repo.state),name:'Romanian Deadlift',movement_family:null},
    {...get(repo.state,'ex-overhead-press-cable'),id:'previously-imported'}
  ]};
  const next=prepareBackupImport(repo.state,backup,Identity);
  assert.equal(backup.exercises.length,2);
  await repo.importState(next);
  const restored=await repo.load();
  assert.equal(restored.exercises.length,9);
  assert.equal(get(restored).name,'Romanian Deadlift');
  assert.equal(get(restored).movement_family,null);
  assert.equal(get(restored,'ex-overhead-press-cable'),undefined);
  assert.equal(get(restored,'previously-imported').name,'Overhead Press (Cable)');
  assert.equal(get(restored,'ex-lunge-barbell').version,null);
  assert.equal(restored.outbox.length,0);
  assert.ok((await repo.integrity()).ok);
});

test('supplemental evidence, proposed anatomy and explicit movement keys round-trip independently',async t=>{
  const Mapping=(await import('../../frontend/static/mapping.js')).default;
  const repo=await open(t);
  const ids=['ex-clean','ex-romanian-deadlift-cable','ex-preacher-curl-barbell'];
  const motions=['ex-box-jump','ex-clamshell-resistance-band','ex-glute-kickback-cable','ex-tibialis-raise'];
  await repo.transact(s=>{
    for(const id of ids){
      const e=get(s,id);
      Object.assign(e,Mapping.change(e,null,Mapping.draft(e),id==='ex-clean'));
    }
    for(const id of motions){
      const e=get(s,id);
      e.movement_family=Classification.movement(e).id;
    }
  });
  const state=await new Repository(repo.driver).init();
  for(const id of ids){
    const e=get(state,id);
    const a=id==='ex-clean'?e.mapping_review.draft:e.muscle_attribution;
    assert.equal(a.group_status,id==='ex-clean'?'proposed':'reviewed');
    assert.equal(a.anatomy.status,'proposed');
    assert.deepEqual(a.basis_proposal,{id,version:'3.1.0'});
    assert.deepEqual(a.anatomy.basis_proposal,a.basis_proposal);
    assert.equal(Mapping.evidence(a,e).name,e.name);
  }
  assert.deepEqual(motions.map(id=>get(state,id).movement_family),['jump','hip_external_rotation','hip_extension','ankle_dorsiflexion']);
});

test('historical-only SQL upgrades atomically to offline search, display and import aliases',async t=>{
  const v2={...reference,version:2,aliases:reference.aliases.filter(a=>a.scope==='historical')};
  const repo=await open(t,v2,Identity.create(v2,Identity.missingAdditions([]))), {driver}=repo;
  await repo.transact(s=>{
    const e=get(s);
    e.notes='Pending local edit';
    e.movement_family=null;
    s.outbox=[{op_id:'hinge',kind:'exercise',base_version:1,entity:structuredClone(e)}];
  });
  const before=await repo.load();
  await driver.execute("CREATE TRIGGER interrupted_alias BEFORE INSERT ON exercise_aliases WHEN NEW.label='DB RDL' BEGIN SELECT RAISE(ABORT,'Interrupted aliases'); END;");
  await assert.rejects(installExerciseIdentity(driver,reference,Identity),/Interrupted aliases/);
  assert.equal((await driver.query('SELECT version FROM exercise_catalogue_version'))[0].version,2);
  assert.equal((await driver.query('SELECT count(*) AS n FROM exercise_aliases'))[0].n,66);
  await driver.execute('DROP TRIGGER interrupted_alias;');
  assert.equal(await installExerciseIdentity(driver,reference,Identity),true);
  assert.equal(await installExerciseIdentity(driver,reference,Identity),false);
  assert.deepEqual(await repo.load(),before);
  const sql=await driver.query('SELECT exercise_id, label, lookup_key AS key, scope, locale, source FROM exercise_aliases');
  const ordered=rows=>rows.map(r=>[r.exercise_id,r.label,r.key,r.scope,r.locale,r.source]).sort();
  assert.deepEqual(ordered(sql),ordered(reference.aliases));
  const set=label=>repo.transact(s=>{s.exercise_display_labels={[id]:label};});
  for(const label of ['DB RDL','RDL','Romanian Deadlift'])await assert.rejects(set(label),/display alias/);
  await set('BB RDL');
  const reopened=await new Repository(driver).init();
  assert.equal(reopened.exercise_display_labels[id],'BB RDL');
  assert.deepEqual(reopened.outbox,before.outbox);
  assert.deepEqual(reopened.exercises,before.exercises);
  assert.ok((await repo.integrity()).ok);
});
