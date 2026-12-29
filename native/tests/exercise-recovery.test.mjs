import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFile, mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {NodeDriver} from '../database/node-driver.mjs';
import {readMigrations} from '../database/files.mjs';
import {Repository, SCHEMA_VERSION, migrate} from '../database/repository.mjs';
import {installExerciseIdentity} from '../database/exercise-identity.mjs';
import Identity from '../../frontend/static/exercise-identity.js';

const migrations=await readMigrations();
const rdl='ex-romanian-deadlift',cable=rdl+'-cable';
const chosen={id:'custom-00000000-0000-4000-8000-000000000010',name:'Hinges',version:1,exercise_ids:[cable,rdl]};
async function withDatabase(path,work){
  const db=new NodeDriver(path);
  try{return await work(db);}finally{db.close();}
}

// An existing v6 profile can contain a subset of the catalogue. Its active
// workout refers to the original ID and its outbox contains a frozen revision.
async function legacy(db){
  await migrate(db,migrations.filter(m=>m.version<=6));
  await db.execute(`
    INSERT INTO users(user_id,display_name) VALUES ('fixture','Fixture');
    INSERT INTO devices VALUES ('device','fixture','test','2026-01-01');
    INSERT INTO native_settings VALUES ('device_id','device');
    INSERT INTO body_parts VALUES ('Legs');
    INSERT INTO exercise_categories VALUES ('Barbell');
    INSERT INTO measurement_types VALUES ('weight_reps');
    INSERT INTO entity_versions VALUES ('pending','fixture','exercise','ex-romanian-deadlift','2026-01-01');
    INSERT INTO exercises(exercise_id,version_id,name,body_part,category,measurement,version,notes,disciplines_present)
      VALUES ('ex-romanian-deadlift',NULL,'Romanian Deadlift','Legs','Barbell','weight_reps',2,'Keep my note',2),
             ('revision:pending','pending','Romanian Deadlift','Legs','Barbell','weight_reps',2,'Keep my note',2);
    INSERT INTO sync_operations(op_id,user_id,device_id,entity_kind,entity_id,base_version,version_id,queued_at,position)
      VALUES ('pending','fixture','device','exercise','ex-romanian-deadlift',1,'pending','2026-01-01',0);
    INSERT INTO workout_contents VALUES (1,'session');
    INSERT INTO sessions(session_id,user_id,content_id,name,started_at,status,version)
      VALUES ('live','fixture',1,'Active fixture','2026-01-01T01:00:00Z','active',1);
    INSERT INTO workout_exercises(workout_exercise_id,content_id,original_instance_id,exercise_id,position,recorded_name)
      VALUES (1,1,'row','ex-romanian-deadlift',0,'Recorded hinge');
    INSERT INTO workout_sets(workout_exercise_id,original_set_id,position,type,weight,reps,completed)
      VALUES (1,'set',0,'normal',50,8,1);
  `);
}

async function open(db,first=false){
  await migrate(db,migrations);
  assert.equal(await installExerciseIdentity(db,Identity.catalogue,Identity),first);
  const repo=new Repository(db);
  await repo.init();
  assert.ok((await repo.integrity()).ok);
  return repo;
}

test('cold recovery retains the active workout, exact pending revision, ordered collection and personal label',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'exercise-recovery-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const profile=join(dir,'profile.sqlite'),snapshot=join(dir,'snapshot.sqlite'),copy=join(dir,'recovery.sqlite');
  await withDatabase(profile,legacy);
  const expected=await withDatabase(profile,async db=>{
    const repo=await open(db,true),before=await repo.load();
    const active=before.sessions[0],row=active.exercises[0],set=row.sets[0];
    assert.deepEqual([active.id,active.status,row.id,row.exercise_id,row.name],['live','active','row',rdl,'Recorded hinge']);
    assert.deepEqual([set.id,set.completed,set.weight,set.reps],['set',true,50,8]);
    const op=before.outbox[0];
    assert.deepEqual([op.op_id,op.kind,op.base_version,op.entity.id,op.entity.notes],['pending','exercise',1,rdl,'Keep my note']);
    const exercise=before.exercises.find(e=>e.id===rdl);
    assert.equal(exercise.movement_family,null);
    assert.deepEqual(exercise.disciplines,[]);
    assert.equal(Identity.libraryRows([exercise])[0].name,'Romanian Deadlift (Barbell)');
    assert.equal(before.exercises.filter(e=>e.id===cable).length,1);
    await repo.transact(s=>{
      s.exercise_display_labels={[rdl]:'BB RDL'};
      s.exercise_collections=[structuredClone(chosen)];
    });
    const after=await repo.load();
    assert.deepEqual(after,{...before,exercise_display_labels:{[rdl]:'BB RDL'},exercise_collections:[chosen]});
    return after;
  });

  // Cold copies only. Never open a live profile with a downgrade candidate.
  await copyFile(profile,snapshot);
  await copyFile(snapshot,copy);
  const bytes=await readFile(snapshot);
  if(process.env.QA_NATIVE_SCHEMA7_ROOT){
    const file=name=>pathToFileURL(join(process.env.QA_NATIVE_SCHEMA7_ROOT,'native','database',name+'.mjs'));
    const older=await import(file('repository'));
    assert.equal(older.SCHEMA_VERSION,7);
    const oldMigrations=await (await import(file('files'))).readMigrations();
    await withDatabase(copy,db=>assert.rejects(older.migrate(db,oldMigrations),/newer application/));
    assert.deepEqual(await readFile(copy),bytes);
    t.diagnostic('Previous schema 7 reader refused this database without changing its bytes');
  }
  await withDatabase(copy,async db=>{
    // Also exercise the current guard in a checkout without prior releases.
    await db.execute('BEGIN;');
    await db.batch([{statement:'INSERT INTO schema_migrations VALUES (?,?)',values:[SCHEMA_VERSION+1,'2026-01-01']}]);
    await assert.rejects(migrate(db,migrations),/newer application/);
    await db.execute('ROLLBACK;');
    await assert.rejects(installExerciseIdentity(db,{...Identity.catalogue,version:1}),/newer application/);
  });
  for(const path of [profile,copy,copy]){
    await withDatabase(path,async db=>{
      const repo=await open(db);
      assert.deepEqual(await repo.load(),expected);
      assert.deepEqual((await db.query('SELECT version FROM schema_migrations ORDER BY version')).map(r=>r.version),
        migrations.map(m=>m.version));
    });
  }
  assert.deepEqual(await readFile(snapshot),bytes);
});
