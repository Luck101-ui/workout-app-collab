/* Real HTTP + SQLite integration, using an isolated temporary database.
 * Requires fake-indexeddb only for the test harness, never in the web app.
 * Run: node --test test_store_http.cjs
 */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {randomUUID}=require('node:crypto');
const {IDBFactory}=require(process.env.FAKE_INDEXEDDB || 'fake-indexeddb');
const code=fs.readFileSync(path.join(require('node:path').resolve(__dirname,'..'),'static/store.js'),'utf8');
const copy=value=>JSON.parse(JSON.stringify(value));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function settled(store){for(let i=0;i<1000;i++){if(!store.getState().syncing)return;await wait(5);}throw Error('Sync did not settle');}

async function serverFixture(t,cwd=path.resolve(__dirname,'..')){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'workout-http-store-'));
  const database=path.join(directory,'test.sqlite3');
  const process=spawn('python3',['-B','server.py','--db',database,'--port','0'],{cwd,stdio:['ignore','pipe','pipe']});
  let log='';process.stderr.on('data',chunk=>{log+=chunk.toString();});
  t.after(async()=>{if(process.exitCode===null){process.kill('SIGTERM');await once(process,'exit');}fs.rmSync(directory,{recursive:true,force:true});});
  const origin=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Server startup timed out: '+log)),6000);
    process.once('error',error=>{clearTimeout(timer);reject(error);});
    process.once('exit',code=>{clearTimeout(timer);reject(Error('Server exited '+code+': '+log));});
    let stdout='';process.stdout.on('data',chunk=>{stdout+=chunk.toString();const match=stdout.match(/http:\/\/127\.0\.0\.1:\d+/);if(match){clearTimeout(timer);resolve(match[0]);}});
  });
  let online=true,loseNext=false;
  return {
    origin,database,
    set online(value){online=value;},
    set loseNext(value){loseNext=value;},
    async fetch(url,options={}){
      if(!online)throw Error('Test phone is offline');
      const headers={...options.headers};if(options.method==='POST')headers.Origin=origin;
      const response=await fetch(origin+url,{...options,headers});
      if(loseNext&&options.method==='POST'&&response.ok){loseNext=false;await response.arrayBuffer();throw Error('Test dropped response after SQL commit');}
      return response;
    },
    rows(sql){return JSON.parse(execFileSync('python3',['-c','import json,sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.row_factory=sqlite3.Row; print(json.dumps([dict(r) for r in c.execute(sys.argv[2])]))',database,sql],{encoding:'utf8'}));},
  };
}

function phone(server,idb=new IDBFactory()){
  const window={WorkoutExerciseIdentity:require('../static/exercise-identity.js'),addEventListener(){}},document={visibilityState:'visible',addEventListener(){},createElement(){return {click(){}}}};
  const context={window,document,indexedDB:idb,navigator:{},crypto:{randomUUID},fetch:server.fetch.bind(server),setTimeout,clearTimeout,setInterval:()=>0,AbortController,console,Blob,URL};
  vm.createContext(context);vm.runInContext(code,context);return {store:window.WorkoutStore,idb};
}

function session(){return {id:randomUUID(),name:'HTTP integration workout',template_id:null,started_at:'2026-11-22T00:00:00.000Z',ended_at:null,status:'active',notes:'',exercises:[]};}
function instance(){return {id:randomUUID(),exercise_id:'ex-bench-press-barbell',name:'Bench Press (Barbell)',body_part:'Chest',category:'Barbell',measurement:'weight_reps',notes:'',rest_seconds:90,superset_id:null,sets:[{id:randomUUID(),type:'normal',weight:45,reps:10,duration:null,distance:null,completed:true,completed_at:'2026-11-22T00:10:00.000Z'}]};}

test('offline workout start, set completion and finish survive reopening and reach SQL once',async t=>{
  const server=await serverFixture(t),first=phone(server);
  await first.store.init();await settled(first.store);
  assert.equal(first.store.getState().initialized,true);
  assert.equal(first.store.getState().exercises.length,JSON.parse(fs.readFileSync(path.join(require('node:path').resolve(__dirname,'..'),'seed_exercises.json'),'utf8')).length);
  server.online=false;
  let workout=await first.store.save('session',session());
  workout.exercises.push(instance());
  workout=await first.store.save('session',workout);
  workout.status='completed';workout.ended_at='2026-11-22T01:00:00.000Z';
  await first.store.save('session',workout);await settled(first.store);
  assert.equal(first.store.getState().pending,3);
  assert.equal(server.rows('SELECT COUNT(*) AS n FROM sessions')[0].n,0);
  const reopened=phone(server,first.idb);await reopened.store.init();await settled(reopened.store);
  assert.equal(reopened.store.getState().sessions[0].status,'completed');
  assert.equal(reopened.store.getState().sessions[0].exercises[0].sets[0].weight,45);
  server.online=true;await reopened.store.sync();
  assert.equal(reopened.store.getState().pending,0);
  const rows=server.rows('SELECT status,version,started_at,ended_at FROM sessions');
  assert.equal(rows.length,1);assert.equal(rows[0].status,'completed');assert.equal(rows[0].version,3);
  const sets=server.rows('SELECT weight,reps,set_type FROM completed_workout_sets');
  assert.deepEqual(sets,[{weight:45,reps:10,set_type:'normal'}]);
  assert.equal(server.rows('SELECT COUNT(*) AS n FROM mutation_log')[0].n,3);
  const secondDevice=phone(server);await secondDevice.store.init();await settled(secondDevice.store);
  assert.equal(secondDevice.store.getState().sessions[0].exercises[0].sets[0].reps,10);
});

test('response lost after actual SQL commit retries without duplicate operation or record',async t=>{
  const server=await serverFixture(t),{store}=phone(server);
  await store.init();await settled(store);server.loseNext=true;
  await store.save('session',session());await settled(store);
  assert.equal(store.getState().pending,1);
  assert.equal(server.rows('SELECT COUNT(*) AS n FROM sessions')[0].n,1);
  await store.sync();assert.equal(store.getState().pending,0);
  assert.equal(server.rows('SELECT version FROM sessions')[0].version,1);
  assert.equal(server.rows('SELECT COUNT(*) AS n FROM mutation_log')[0].n,1);
});

test('two offline devices resolve real SQL version conflict with a retained recovery copy',async t=>{
  const server=await serverFixture(t),first=phone(server),second=phone(server);
  await first.store.init();await settled(first.store);
  let workout=await first.store.save('session',session());await settled(first.store);
  await second.store.init();await settled(second.store);
  server.online=false;
  const one=copy(first.store.getState().sessions[0]);one.notes='First device notes';
  const two=copy(second.store.getState().sessions[0]);two.notes='Second device notes';
  await first.store.save('session',one);await settled(first.store);
  await second.store.save('session',two);await settled(second.store);
  server.online=true;await first.store.sync();await second.store.sync();
  assert.equal(second.store.getState().conflict.current.notes,'First device notes');
  await second.store.resolveConflict('local');
  assert.equal(second.store.getState().pending,0);
  assert.equal(second.store.getState().recovery[0].server.notes,'First device notes');
  const saved=JSON.parse(server.rows('SELECT snapshot FROM sessions')[0].snapshot);
  assert.equal(saved.notes,'Second device notes');assert.equal(saved.version,3);
});

test('correcting a rejected intermediate edit unblocks the outbox without inventing server versions',async t=>{
  const server=await serverFixture(t),{store}=phone(server);
  await store.init();await settled(store);
  const invalid=session();invalid.name='';
  await store.save('session',invalid);await settled(store);
  assert.equal(store.getState().pending,1);
  assert.match(store.getState().error,/cannot be empty/);
  assert.equal(server.rows('SELECT COUNT(*) AS n FROM sessions')[0].n,0);
  const corrected=copy(store.getState().sessions[0]);corrected.name='Corrected workout';
  await store.save('session',corrected);await settled(store);
  assert.equal(store.getState().pending,0);
  assert.equal(store.getState().conflict,null);
  assert.ok(store.getState().recovery.length>=1);
  const row=server.rows('SELECT name,version FROM sessions')[0];
  assert.equal(row.name,'Corrected workout');assert.equal(row.version,1);
  assert.equal(store.getState().sessions[0].version,1);
  const next=copy(store.getState().sessions[0]);next.notes='A later valid edit';
  await store.save('session',next);await settled(store);
  assert.equal(store.getState().pending,0);
  assert.equal(server.rows('SELECT version FROM sessions')[0].version,2);
});

test('effort and plan targets survive offline reopen, reach SQL, and clear explicitly',async t=>{
  const server=await serverFixture(t),first=phone(server);
  await first.store.init();await settled(first.store);server.online=false;
  const record=session();record.exercises=[instance()];record.status='completed';record.ended_at='2026-11-22T01:00:00.000Z';
  const one=record.exercises[0].sets[0];one.effort={scale:'rpe',value:9.5};one.target_effort={scale:'rir',value:2};
  await first.store.save('session',record);await settled(first.store);
  const reopened=phone(server,first.idb);await reopened.store.init();await settled(reopened.store);
  assert.deepEqual(copy(reopened.store.getState().sessions[0].exercises[0].sets[0].effort),{scale:'rpe',value:9.5});
  assert.deepEqual(copy(reopened.store.getState().sessions[0].exercises[0].sets[0].target_effort),{scale:'rir',value:2});
  server.online=true;await reopened.store.sync();assert.equal(reopened.store.getState().pending,0);
  assert.deepEqual(server.rows('SELECT effort_scale,effort_value,target_effort_scale,target_effort_value FROM completed_workout_sets'),[{effort_scale:'rpe',effort_value:9.5,target_effort_scale:'rir',target_effort_value:2}]);
  const second=phone(server);await second.store.init();await settled(second.store);server.online=false;
  const edited=copy(second.store.getState().sessions[0]);edited.exercises[0].sets[0].effort=null;await second.store.save('session',edited);await settled(second.store);
  server.online=true;await second.store.sync();assert.equal(second.store.getState().pending,0);
  assert.deepEqual(server.rows('SELECT effort_scale,effort_value,target_effort_scale,target_effort_value FROM session_sets'),[{effort_scale:null,effort_value:null,target_effort_scale:'rir',target_effort_value:2}]);
});

test('offline day plan and phase sync to SQL while started workout keeps its original prescription',async t=>{
  const server=await serverFixture(t),first=phone(server);
  await first.store.init();await settled(first.store);server.online=false;
  const exercise=instance();exercise.muscle_roles=[{muscle:'chest',role:'direct'},{muscle:'triceps',role:'assisting'}];
  exercise.sets[0]={...exercise.sets[0],completed:false,completed_at:null,effort:null,target_effort:{scale:'rir',value:2},target_reps:{min:8,max:10}};
  const phase={id:'build-phase',name:'Build',notes:'',start_date:'2026-11-16',end_date:'2026-11-22',archived:false,rules:{chest:{volume_enabled:true,volume_min:8,volume_max:12,frequency_enabled:true,frequency:3,spacing_enabled:true,spacing_hours:48,effort_enabled:true,effort_scale:'rir',effort_min:2,effort_max:3}}};
  const plan={id:'plan-2026-11-22',name:'Sunday',notes:'',date:'2026-11-22',time:'18:00',utc_offset_minutes:480,archived:false,exercises:[exercise]};
  const savedPhase=await first.store.save('phase',phase),savedPlan=await first.store.save('plan',plan);
  const draft={...session(),source_plan_id:plan.id,plan_snapshot:{plan:copy(savedPlan),phase:copy(savedPhase)},exercises:[copy(exercise)]};
  let savedWorkout=await first.store.save('session',draft);
  savedPlan.exercises[0].sets[0].target_effort.value=4;await first.store.save('plan',savedPlan);
  savedWorkout.exercises[0].sets[0].completed=true;savedWorkout.exercises[0].sets[0].completed_at='2026-11-22T00:10:00.000Z';savedWorkout.exercises[0].sets[0].reps=9;savedWorkout.exercises[0].sets[0].effort={scale:'rir',value:0};
  savedWorkout.status='completed';savedWorkout.ended_at='2026-11-22T01:00:00.000Z';await first.store.save('session',savedWorkout);await settled(first.store);
  const reopened=phone(server,first.idb);await reopened.store.init();await settled(reopened.store);assert.equal(reopened.store.getState().sessions[0].plan_snapshot.plan.exercises[0].sets[0].target_effort.value,2);
  server.online=true;await reopened.store.sync();assert.equal(reopened.store.getState().pending,0,reopened.store.getState().error);
  const sqlPlan=JSON.parse(server.rows('SELECT snapshot FROM plans')[0].snapshot),sqlSession=JSON.parse(server.rows('SELECT snapshot FROM sessions')[0].snapshot);
  assert.equal(sqlPlan.exercises[0].sets[0].target_effort.value,4);
  assert.equal(sqlSession.plan_snapshot.plan.exercises[0].sets[0].target_effort.value,2);
  assert.equal(sqlSession.plan_snapshot.phase.rules.chest.frequency,3);
  assert.equal(sqlSession.exercises[0].sets[0].effort.value,0);
  assert.equal(server.rows('SELECT COUNT(*) AS n FROM phases')[0].n,1);
  assert.equal(server.rows('SELECT COUNT(*) AS n FROM completed_workout_sets')[0].n,1);
});

test('bundled variants work on an older service, with no seed writes and an offline edit across two clients',async t=>{
  const server=await serverFixture(t,process.env.QA_PREVIOUS_ROOT);
  const first=phone(server),other=phone(server);
  const raw=()=>server.rows('SELECT id,name FROM exercises ORDER BY id');
  const before=raw(),variant='ex-romanian-deadlift-cable';
  const find=(client,id)=>client.store.getState().exercises.find(e=>e.id===id);
  await first.store.init();await settled(first.store);
  assert.equal(first.store.getState().exercises.length,356);
  assert.equal(find(first,'ex-romanian-deadlift').name,'Romanian Deadlift (Barbell)');
  assert.deepEqual(raw(),before);
  assert.equal(first.store.getState().pending,0);
  const e=find(first,variant);
  const existing=before.some(row=>row.id===variant);
  assert.equal(e.version||0,existing?1:0);
  server.online=false;
  const saved=await first.store.save('exercise',{...e,notes:'My setting',movement_family:null,disciplines:[],discipline_roles:{}});
  const workout=session();
  workout.exercises=[{...instance(),exercise_id:variant,name:e.name,body_part:e.body_part,category:e.category}];
  await first.store.save('session',workout);await settled(first.store);
  const reopened=phone(server,first.idb);
  await reopened.store.init();await settled(reopened.store);
  assert.equal(reopened.store.getState().outbox[0].base_version,existing?1:0);
  assert.equal(find(reopened,variant).version,saved.version);
  assert.equal(reopened.store.getState().pending,2);
  assert.deepEqual(raw(),before);
  server.online=true;
  await reopened.store.sync();await settled(reopened.store);
  assert.equal(reopened.store.getState().pending,0);
  await other.store.init();await settled(other.store);
  const received=find(other,variant);
  assert.equal(received.notes,'My setting');
  assert.equal(received.movement_family,null);
  assert.equal(received.disciplines.length,0);
  assert.equal(other.store.getState().sessions[0].exercises[0].exercise_id,variant);
  assert.equal(other.store.getState().exercises.length,356);
  assert.equal(raw().length,before.length+(existing?0:1));
  assert.deepEqual(raw().filter(r=>r.id!==variant),before.filter(r=>r.id!==variant));
});
