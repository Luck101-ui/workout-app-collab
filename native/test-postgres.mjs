// Invoked by tests/test_postgres.py only against its disposable HTTP server.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {enrollDevice} from './device-session.mjs';
import {NodeDriver} from './database/node-driver.mjs';
import {Repository,migrate} from './database/repository.mjs';
import {readMigrations} from './database/files.mjs';
import {destination,verifyAccount,prepareInitialSync,uploadInitial} from './sync.mjs';

let input='';
for await (const chunk of process.stdin) input+=chunk;
const {url,token,session,filename,space,owner}=JSON.parse(input);
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
const headers={Authorization:'Bearer '+token,Origin:url,'X-Workout-Space':space,'X-Workout-Generation':'1'};
const account=await (await fetch(url+'/api/accounts/context',{headers})).json();
const link=destination({url:'https://example.test/api/open-workout?space='+encodeURIComponent(account.account.url)+'#access=sample'});
verifyAccount(account,link,'');
assert.throws(()=>verifyAccount(account,link,'different'));
assert.throws(()=>destination({url:'http://example.test',token:'sample'}));
headers['X-Workout-Workspace']=account.sync_id;
// Exercise native transfer, retries and conflict handling through an enrolled session.
const http={request:async({url,headers,method,data})=>{
  const r=await fetch(url,{headers,method,body:JSON.stringify(data),redirect:'error'});
  return {status:r.status,data:await r.json()};
}};
const phoneKey=await enrollDevice(http,{base:url,code:token,space,generation:'1'},account.sync_id,account);
assert.ok(phoneKey.startsWith('ws1.'));
headers.Authorization='Bearer '+phoneKey;
const getRemote=async()=> (await fetch(url+'/api/state',{headers})).json();
let enabled=false,loseReply=true;
const program=await readFile('native/dist/native/store.js','utf8');
async function phone(file=filename){
  const driver=new NodeDriver(file);
  await migrate(driver,await readMigrations());
  const repo=new Repository(driver);
  if(!(await driver.query('SELECT 1 FROM exercises LIMIT 1')).length)
    await driver.execute(await readFile('database/seeds/catalogue.sql','utf8'));
  await repo.init();
  const native={repository:repo,open:async()=>repo,load:async()=>structuredClone(repo.state),
    transaction:change=>repo.transact(change),syncEnabled:()=>enabled,uploadInitial};
  const window={WorkoutNative:native,addEventListener(){}};
  const context={window,document:{addEventListener(){}},navigator:{},crypto,AbortController,
    structuredClone,console,setTimeout,clearTimeout,setInterval(){},fetch:async(path,options)=>{
      const response=await fetch(url+path,{...options,headers:{...options.headers,...headers}});
      if(!response.ok && response.status!==409)console.error(response.status,await response.clone().text());
      if(path==='/api/native-import' && loseReply && response.ok){
        await response.text();loseReply=false;throw Error('Interrupted after commit');
      }
      return response;
    }};
  vm.runInNewContext(program,context);
  await window.WorkoutStore.init();
  return {driver,repo,store:window.WorkoutStore};
}

let {driver,repo,store}=await phone();
session.version=7;
session.updated_at=session.ended_at;
const custom={id:'custom-row',name:'Custom row',body_part:'Back',category:'Cable',measurement:'weight_reps',archived:false,notes:'',version:4};
session.exercises[0].exercise_id=custom.id;
session.exercises[0].name=custom.name;
await repo.importState({...repo.state,exercises:[...repo.state.exercises,custom],sessions:[session]});
await store.save('gym',{id:'gym',name:'Local gym',archived:false,notes:''});
await prepareInitialSync(repo,account.sync_id,account.catalogue_ids);
const queue=repo.state.outbox.map(x=>x.op_id);
assert.equal(queue.length,3);
enabled=true;
await store.sync();
assert.equal(loseReply,false);
assert.equal(store.getState().lastSyncAt,null);
assert.equal((await getRemote()).sessions.length,1);
assert.equal(repo.state.sessions.length,1);
driver.close();
enabled=false;
({driver,repo,store}=await phone());
await prepareInitialSync(repo,account.sync_id,account.catalogue_ids);
assert.deepEqual(repo.state.outbox.map(x=>x.op_id),queue);
enabled=true;
await store.sync();
assert.equal(store.getState().error,'');
assert.equal(repo.state.outbox.length,0);
assert.equal(repo.state.sessions[0].version,7);
assert.equal(repo.state.sessions[0].exercises[0].sets.length,3);
enabled=false;
await store.save('session',{...repo.state.sessions[0],name:'Offline change'});
enabled=true;
await store.sync();
assert.equal(store.getState().error,'');
const remote=await getRemote();
assert.equal(remote.sessions.length,1);
assert.equal(remote.sessions[0].name,'Offline change');
assert.equal(remote.sessions[0].version,8);
assert.ok(remote.exercises.some(x=>x.id===custom.id));
// Replaying a restored snapshot under a different operation ID must not
// duplicate the record. A changed snapshot needs a decision, even at version 8.
const post=async(path,body,extra={})=>fetch(url+path,{method:'POST',
  headers:{...headers,'Content-Type':'application/json','X-Workout-Client':'workout-web',...extra},
  body:JSON.stringify(body)});
const initial=(entity,extra)=>post('/api/native-import',{operations:[{op_id:'initial-'+crypto.randomUUID(),
  kind:'session',base_version:0,entity,setup_format:1,mapping_format:2}]},extra);
const current=remote.sessions[0];
assert.equal((await initial(current,{'X-Workout-Workspace':'wrong'})).status,403);
assert.equal((await fetch(url+'/api/sync-status',{headers:{...headers,'X-Workout-Workspace':'wrong'}})).status,403);
assert.equal((await (await initial({...current,version:1})).json()).results.length,1);
assert.equal((await (await initial({...current,name:'Different local revision'})).json()).conflict.current.name,current.name);
assert.equal((await (await initial({...current,id:'different-id'})).json()).error,'duplicate_candidate');
assert.equal((await getRemote()).sessions.length,1);
const editRemote=async(entity,name)=>{
  const res=await post('/api/mutate',{op_id:crypto.randomUUID(),kind:'session',base_version:entity.version,
    entity:{...entity,name},setup_format:1,mapping_format:2});
  assert.equal(res.status,200);
  return (await res.json()).entity;
};
const pulled=await editRemote(current,'Server only');
await store.sync();
assert.equal(repo.state.sessions[0].name,'Server only');
enabled=false;
await store.save('session',{...repo.state.sessions[0],name:'Phone revision'});
await editRemote(pulled,'Server revision');
enabled=true;
await store.sync();
assert.equal(repo.state.conflict.current.name,'Server revision');
const paused=structuredClone(repo.state);
assert.equal((await store.inspectSync(true)).match,false);
assert.deepEqual(repo.state,paused);
assert.equal(repo.state.sessions[0].name,'Phone revision');
await store.resolveConflict('local');
assert.equal(repo.state.conflict,null);
assert.equal(repo.state.recovery.at(-1).server.name,'Server revision');
const final=await getRemote();
assert.equal(final.sessions.length,1);
assert.equal(final.sessions[0].name,'Phone revision');
assert.equal(final.sessions[0].exercises[0].sets.length,3);
// Recover after a cold SQLite restart, with a different active session and
// a later edit still in the offline outbox. No new training ID is minted.
enabled=false;
const original=structuredClone(repo.state.sessions[0]);
const removed=await store.save('session',{...original,status:'discarded'});
const active=await store.save('session',{...original,id:'active-other',version:0,status:'active',
  name:'Current training',started_at:'2026-12-02T10:00:00Z',ended_at:null,exercises:[]});
driver.close();
({driver,repo,store}=await phone());
assert.equal(store.deletedWorkouts(store.getState()).length,1);
await assert.rejects(store.restoreWorkout(removed.id,removed.version-1),/changed/);
await store.restoreWorkout(removed.id,removed.version);
await assert.rejects(store.restoreWorkout(removed.id,removed.version),/changed/);
assert.equal(repo.state.outbox.length,3);
assert.equal(repo.state.sessions.find(s=>s.id===active.id).status,'active');
enabled=true;
await store.sync();
await store.sync();
assert.equal(store.getState().error,'');
assert.equal(repo.state.outbox.length,0);
const restored=(await getRemote()).sessions.filter(r=>r.id===original.id);
assert.equal(restored.length,1);
assert.equal(restored[0].status,'completed');
assert.equal(restored[0].version,original.version+2);
assert.deepEqual(restored[0].exercises,final.sessions[0].exercises);
assert.equal(restored[0].started_at,final.sessions[0].started_at);
assert.equal(restored[0].ended_at,final.sessions[0].ended_at);
const backup=await driver.query("SELECT value FROM native_settings WHERE setting='sync_before_link'");
assert.equal(JSON.parse(backup[0].value).sessions[0].name,session.name);
assert.ok((await repo.integrity()).ok);
driver.close();

// A second offline phone with three batches must merge the prior server
// record. Lose the first response, edit one of its rows offline, retry twice.
enabled=false;
loseReply=true;
({driver,repo,store}=await phone(filename+'.second'));
const history=Array.from({length:65},(_,i)=>{
  const entry=structuredClone(session);
  const time=Date.UTC(2025,0,i+1,8);
  entry.id='batch-'+i;
  entry.started_at=new Date(time).toISOString();
  entry.ended_at=entry.updated_at=new Date(time+3600000).toISOString();
  entry.exercises[0].id='slot-'+i;
  entry.exercises[0].sets.forEach((set,j)=>{
    set.id='set-'+i+'-'+j;
    if(set.completed_at)set.completed_at=new Date(time+600000).toISOString();
  });
  return entry;
});
await repo.importState({...repo.state,exercises:[...repo.state.exercises,custom],sessions:history});
await prepareInitialSync(repo,account.sync_id,account.catalogue_ids);
enabled=true;
await store.sync();
assert.equal(loseReply,false);
enabled=false;
await store.save('session',{...history[0],name:'Changed during retry'});
enabled=true;
await store.sync();
assert.equal(store.getState().error,'');
await store.sync();
assert.equal(repo.state.outbox.length,0);
const beforeCheck=structuredClone(repo.state);
const syncedAt=store.getState().lastSyncAt;
assert.ok(syncedAt>0);
const report=await store.inspectSync(true);
assert.equal(report.storage,'postgresql');
assert.equal(report.sqlite,'ok');
assert.equal(report.count,66);
assert.equal(report.match,true);
assert.equal(report.setsMatch,true);
assert.equal(store.canManageServer(),false);
assert.deepEqual(repo.state,beforeCheck);
assert.equal(store.getState().lastSyncAt,syncedAt);
enabled=false;
assert.equal((await store.inspectSync(true)).server,'local');
enabled=true;
const detailed=await fetch(url+'/api/sync-status',{headers:{...headers,'X-Workout-Integrity':'sets-v1'}});
assert.equal(detailed.headers.get('Cache-Control'),'no-store');
const status=await detailed.json();
assert.equal(status.completed.length,66);
assert.equal(status.completed.flatMap(row=>row.exercises.flatMap(ex=>ex.sets)).length,198);
assert.ok(!JSON.stringify(status.completed).includes('notes'));
assert.ok(!JSON.stringify(status.completed).includes('name'));
const combined=await getRemote();
for(const copy of [combined,repo.state]){
  assert.equal(copy.sessions.length,67);
  assert.equal(new Set(copy.sessions.map(row=>row.id)).size,67);
  assert.equal(copy.sessions.filter(row=>row.status==='completed').length,66);
  assert.equal(copy.sessions.find(row=>row.id===history[0].id).name,'Changed during retry');
  assert.equal(copy.sessions.flatMap(row=>row.exercises.flatMap(ex=>ex.sets)).length,198);
}
assert.ok((await repo.integrity()).ok);
driver.close();

// A first transfer matches a different ID even with a small clock shift.
// Acknowledged operations must survive the pause and the conflicting pair
// must still be reviewable after a cold SQLite restart.
enabled=false;
const file=filename+'.duplicate';
({driver,repo,store}=await phone(file));
const candidate=structuredClone(session);
candidate.id='different-workout';
candidate.started_at=new Date(Date.parse(session.started_at)+60000).toISOString();
candidate.ended_at=new Date(Date.parse(session.ended_at)+60000).toISOString();
candidate.exercises[0].sets[0].reps=12;
await repo.importState({...repo.state,exercises:[...repo.state.exercises,custom],sessions:[candidate]});
await prepareInitialSync(repo,account.sync_id,account.catalogue_ids);
enabled=true;
await store.sync();
assert.equal(repo.state.conflict?.id,candidate.id,store.getState().error);
assert.equal(repo.state.conflict.current.id,session.id);
assert.equal(repo.state.outbox.length,1);
assert.equal((await getRemote()).sessions.length,67);
driver.close();
enabled=false;
({driver,repo,store}=await phone(file));
const pair=store.reviewItems().pending[0];
assert.equal(pair.mode,'transfer');
assert.equal(pair.a.exercises[0].sets[0].reps,12);
await assert.rejects(store.applyReview(pair,'archive-a'),/Reconnect/);
assert.equal(repo.state.outbox.length,1);
assert.equal(repo.state.recovery.length,0);
enabled=true;
loseReply=true;
await store.applyReview(pair,'archive-a');
assert.equal(repo.state.conflict,null);
assert.equal(repo.state.outbox.length,1);
assert.equal(repo.state.recovery.length,1);
assert.equal(repo.state.recovery[0].local.status,'completed');
assert.equal(repo.state.recovery[0].server.id,session.id);
driver.close();
enabled=false;
({driver,repo,store}=await phone(file));
enabled=true;
await store.sync();
assert.equal(repo.state.outbox.length,0,store.getState().error);
assert.equal(repo.state.sessions.filter(x=>x.status==='completed').length,66);
assert.equal(repo.state.sessions.find(x=>x.id===candidate.id).status,'discarded');
const decision=store.reviewItems().history[0];
assert.equal(decision.choice,'archive-a');
await store.applyReview(decision,'undo-a');
assert.equal(repo.state.sessions.filter(x=>x.status==='completed').length,67);
assert.equal((await getRemote()).sessions.filter(x=>x.id===candidate.id).length,1);
assert.equal(repo.state.sessions.find(x=>x.id===candidate.id).exercises[0].sets[0].reps,12);
const possible=store.reviewItems().pending.find(x=>x.mode==='duplicate');
assert.ok(possible);
await store.applyReview(possible,'both');
assert.equal(store.reviewItems().pending.filter(x=>x.mode==='duplicate').length,0);
assert.ok((await repo.integrity()).ok);
driver.close();

// Merge the first phone's extra set with another device's updated reps.
enabled=false;
({driver,repo,store}=await phone(file));
const localEdit=structuredClone(repo.state.sessions.find(row=>row.id===session.id));
const otherEdit=structuredClone(localEdit);
const localSets=localEdit.exercises[0].sets;
localSets.push({...localSets[0],id:'last-extra-set',reps:4});
await store.save('session',localEdit);
otherEdit.exercises[0].sets[0].reps=5;
await editRemote(otherEdit,otherEdit.name);
enabled=true;
await store.sync();
const clash=store.reviewItems().pending.find(item=>item.mode==='conflict');
assert.ok(clash,store.getState().error);
const plan=store.reviewPlan(clash);
assert.equal(plan.blocked,'');
const change=plan.rows.find(r=>r.kind==='set'&&r.left?.id==='set-1');
assert.ok(change?.different);
const picks=Object.fromEntries(plan.rows.filter(r=>r.different&&r.left&&r.right).map(r=>[r.key,'b']));
await store.applyReview(clash,'merge',picks);
assert.equal(repo.state.outbox.length,0,store.getState().error);
const merged=(await getRemote()).sessions.find(row=>row.id===session.id);
assert.equal(merged.exercises[0].sets.length,4);
assert.equal(merged.exercises[0].sets[0].reps,5);
assert.equal(merged.exercises[0].sets.at(-1).reps,4);
driver.close();
enabled=false;
({driver,repo,store}=await phone(file));
assert.equal(store.reviewItems().history[0].choice,'merge');
enabled=true;
await store.applyReview(store.reviewItems().history[0],'undo-b');
assert.equal(repo.state.outbox.length,0,store.getState().error);
assert.equal((await getRemote()).sessions.find(row=>row.id===session.id).exercises[0].sets.length,3);
assert.ok((await repo.integrity()).ok);
driver.close();

// Use a separate SQLite file to check that server privileges are granted
// by a bound sync only and are cleared when the server rejects the binding.
enabled=false;
headers.Authorization='Bearer '+owner;
headers['X-Workout-Space']='owner';
delete headers['X-Workout-Workspace'];
const admin=await (await fetch(url+'/api/accounts/context',{headers})).json();
assert.equal(admin.server_admin,true);
headers['X-Workout-Workspace']=admin.sync_id;
const manager=await phone(filename+'.admin');
assert.equal(manager.store.canManageServer(),false);
await prepareInitialSync(manager.repo,admin.sync_id,admin.catalogue_ids);
enabled=true;
await manager.store.sync();
assert.equal(manager.store.canManageServer(),true);
assert.equal(JSON.stringify(manager.repo.state).includes('server_admin'),false);
headers['X-Workout-Workspace']='invalid';
await manager.store.sync();
assert.equal(manager.store.canManageServer(),false);
assert.ok((await manager.repo.integrity()).ok);
manager.driver.close();
