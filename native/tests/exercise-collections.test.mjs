import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {NodeDriver} from '../database/node-driver.mjs';
import {readMigrations} from '../database/files.mjs';
import {Repository,migrate,SCHEMA_VERSION} from '../database/repository.mjs';
import {emptyState} from '../database/codec.mjs';
import {prepareBackupImport} from '../import-backup.mjs';

const migrations=await readMigrations();
const seed=await readFile(new URL('../database/catalogue.sql',import.meta.url),'utf8');
const bench='ex-bench-press-barbell',rdl='ex-romanian-deadlift-dumbbell';
const first={id:'custom-00000000-0000-4000-8000-000000000001',name:'Gym A',exercise_ids:[bench,rdl,'unavailable'],version:1};
const second={id:'custom-00000000-0000-4000-8000-000000000002',name:'Home',exercise_ids:[rdl,bench],version:2};
const backup=rows=>({format:'workout-device-backup-v1',...emptyState(),exercise_collections:rows});
function profile(t){
  const driver=new NodeDriver();
  t.after(()=>driver.close());
  return driver;
}

test('upgrading v7 is atomic and retains the in-progress workout, queue and preferences',async t=>{
  const driver=profile(t);
  const upgrade=migrations.find(m=>m.version===8);
  await migrate(driver,migrations.filter(m=>m.version<=7));
  await driver.execute(seed);
  await driver.execute(
    "INSERT INTO users(user_id,display_name) VALUES ('profile','Test');"+
    "INSERT INTO devices VALUES ('device','profile','test','2026-12-01');"+
    "INSERT INTO native_settings VALUES ('device_id','device');"+
    "INSERT INTO exercise_display_labels VALUES ('profile','ex-romanian-deadlift-dumbbell','DB RDL');"+
    "INSERT INTO workout_contents VALUES (1,'session');"+
    "INSERT INTO sessions(session_id,user_id,content_id,name,started_at,status,version) VALUES ('work','profile',1,'Session','2026-12-01T07:00:00Z','active',1);"+
    "INSERT INTO entity_versions VALUES ('queued','profile','exercise','ex-bench-press-barbell','2026-12-01');"+
    "INSERT INTO exercises(exercise_id,version_id,name,body_part,category,measurement) VALUES ('revision:queued','queued','Pending edit','Chest','Barbell','weight_reps');"+
    "INSERT INTO sync_operations(op_id,user_id,device_id,entity_kind,entity_id,base_version,version_id,queued_at,position) VALUES ('queued','profile','device','exercise','ex-bench-press-barbell',1,'queued','2026-12-01',0);"
  );
  const version=async()=>(await driver.query('SELECT max(version) AS n FROM schema_migrations'))[0].n;
  await assert.rejects(migrate(driver,[{...upgrade,sql:upgrade.sql+'SELECT * FROM missing_test_table;'}]),/missing_test_table/);
  assert.equal(await version(),7);
  assert.deepEqual(await driver.query("SELECT name FROM sqlite_master WHERE name LIKE 'exercise_collection%'"),[]);
  await migrate(driver,migrations);
  await migrate(driver,migrations);
  assert.equal(await version(),SCHEMA_VERSION);
  const repo=new Repository(driver),before=await repo.init();
  assert.ok(!Object.hasOwn(before,'exercise_collections'));
  assert.equal(before.exercise_display_labels[rdl],'DB RDL');
  assert.equal(before.sessions[0].status,'active');
  assert.equal(before.outbox[0].entity.name,'Pending edit');
  await repo.transact(s=>{s.exercise_collections=[first];});
  const state=await new Repository(driver).init();
  for(const key of ['exercise_display_labels','sessions','outbox','exercises'])assert.deepEqual(state[key],before[key]);
  assert.deepEqual(state.exercise_collections,[first]);
  assert.ok((await repo.integrity()).ok);
});

test('ordered lists can share exercises, reorder, survive a failed write and delete independently',async t=>{
  const driver=profile(t);
  await migrate(driver,migrations);
  await driver.execute(seed);
  const repo=new Repository(driver);
  await repo.init();
  await repo.transact(s=>{
    s.exercises.find(e=>e.id===bench).archived=true;
    s.exercise_collections=structuredClone([first,second]);
  });
  const original=await repo.load();
  assert.deepEqual(original.exercise_collections,[first,second]);
  const reversed={...first,exercise_ids:[rdl,bench,'unavailable'],version:2};
  const reorder=()=>repo.transact(s=>{s.exercise_collections[0]=reversed;});
  await driver.execute("CREATE TRIGGER fail_reorder BEFORE UPDATE ON exercise_collection_members WHEN NEW.position=0 BEGIN SELECT RAISE(ABORT,'interrupted reorder'); END;");
  await assert.rejects(reorder(),/interrupted reorder/);
  assert.deepEqual((await repo.load()).exercise_collections,[first,second]);
  await driver.execute('DROP TRIGGER fail_reorder;');
  await reorder();
  assert.deepEqual((await repo.load()).exercise_collections,[reversed,second]);
  await repo.transact(s=>{s.exercise_collections.shift();});
  assert.deepEqual((await repo.load()).exercise_collections,[second]);
  await repo.transact(s=>{s.exercise_collections=[];});
  const reopened=await new Repository(driver).init();
  assert.ok(!Object.hasOwn(reopened,'exercise_collections'));
  assert.deepEqual(reopened.exercises,original.exercises);
  assert.deepEqual(reopened.outbox,[]);
  assert.deepEqual(await driver.query('SELECT * FROM exercise_collection_members'),[]);
  const changes=await driver.query("SELECT * FROM audit_events WHERE entity_kind='exercise_collections'");
  assert.equal(changes.length,4);
  assert.ok((await repo.integrity()).ok);
});

test('first transfer preserves empty lists, unavailable members and legacy backups without overwriting existing collections',async t=>{
  const driver=profile(t);
  await migrate(driver,migrations);
  const repo=new Repository(driver),initial=await repo.init();
  const old={format:'workout-device-backup-v1',...emptyState()};
  for(const b of [old,backup([])])assert.deepEqual(prepareBackupImport(initial,b),initial);
  const rows=[first,{...second,exercise_ids:[],name:'Travel 🏕️'}];
  await repo.importState(prepareBackupImport(initial,backup(rows)));
  const state=await repo.load();
  assert.deepEqual(state.exercise_collections,rows);
  assert.throws(()=>prepareBackupImport(state,old),/personal data/);
  assert.ok((await repo.integrity()).ok);
});

test('a malformed collection cannot enter through backup import or a local write',async t=>{
  const driver=profile(t);
  await migrate(driver,migrations);
  const repo=new Repository(driver),empty=await repo.init();
  for(const rows of [null,{},[null],[first,{...second,id:first.id}],[first,{...second,name:'ＧＹＭ   a'}],
    ...[{id:'bad'},{name:'   '},{name:'Ends '},{name:'A\u0000B'},{name:'\ud800'},{name:'x'.repeat(81)},
      {exercise_ids:[bench,bench]},{exercise_ids:'bench'},{exercise_ids:[' ']},{exercise_ids:['id\n']},{exercise_ids:[5]},
      {version:0},{version:1.5},{version:Number.MAX_SAFE_INTEGER+1},{unknownField:'unmapped'}].map(change=>[{...first,...change}])]){
    assert.throws(()=>prepareBackupImport(empty,backup(rows)),/collection/);
    await assert.rejects(repo.transact(s=>{s.exercise_collections=rows;}),/collection/);
  }
  assert.deepEqual(await repo.load(),empty);
});
