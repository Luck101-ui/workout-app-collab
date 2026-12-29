const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../static/import-model.js'),I=require('../static/exercise-identity.js');
const catalogue=require('../static/import-catalogue.json');
const library=new Map(require('../seed_exercises.json').map(e=>[e.id,{...e,version:1}]));
const db='ex-romanian-deadlift-dumbbell',bar='ex-romanian-deadlift';
const source=(name,measurement='weight_reps')=>({name,measurement});
const ids=(name,rows=library)=>M.aliasTargets(source(name),rows,I).map(e=>e.id);

test('Strong candidates offer only synced verified destinations, with no assignment or tracking inference',async()=>{
 const text='Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds\n'+
   ['RDL','DB RDL','PU','Bench Press'].map((n,i)=>'2026-11-20 10:00:00,Review,1h,'+n+','+(i+1)+',40,8,,').join('\n');
 const result=await M.inspect(text,[...library.values()],catalogue,I);
 assert.ok(result.exercises.every(e=>!e.suggested_id&&!e.auto_decision));
 assert.equal(ids('RDL').length,8);
 assert.deepEqual(ids('db-RDL'),[db]);
 assert.equal(ids('PU').length,5);
 assert.deepEqual(ids('Box Jump Hieght'),['ex-box-jump']);
 assert.deepEqual(I.candidates('Box Jump Hieght'),[]);
 assert.deepEqual(ids('Chest Dip'),['ex-dip']);
 assert.deepEqual(M.aliasTargets(source('DB RDL','duration'),library,I),[]);
 for(const changes of [{archived:true},{version:null},{name:'Something else'},{category:'Barbell'},{measurement:'reps'}]){
  const custom=new Map(library);
  custom.set(db,{...custom.get(db),...changes});
  assert.deepEqual(ids('DB RDL',custom),[]);
  assert.equal(ids('RDL',custom).length,7);
 }
});

test('ambiguous automatic proposals stay unresolved without undoing prior or source-specific decisions',()=>{
 const d={action:'map',target_id:'ex-pull-up',match_origin:'automatic',comparison:false};
 function changes(name,method='exact',decision=d,draft={decisions:{}}){
  const preview={exercises:[{name,match_method:method}],decisions:{[name]:decision}};
  return M.legacyCorrections(preview,draft,catalogue,I);
 }
 for(const name of ['PU','RDL','Pull Up','Bench Press','Running (Treadmill)','Cycling (Indoor)']){
  assert.deepEqual(changes(name),{[name]:{action:'defer',keep_unresolved:true}});
  assert.equal(changes(name,'personal'),null);
  assert.equal(changes(name,'exact',{...d,match_origin:'manual'}),null);
  assert.equal(changes(name,'exact',d,{batch_id:'saved',decisions:{[name]:d}}),null);
 }
 assert.equal(changes('Chest Dip','alias'),null);
 assert.equal(changes('Lat Pushdown','alias',{...d,action:'create'}),null);
 assert.equal(changes('DB RDL','none',{action:'defer',keep_unresolved:true}),null);
});
test('review searches source text and the actual destination without using a lookup to change the match',()=>{
 const row=source('Original source label'), choice={action:'map',target_id:db,comparison:false,weight_mode:'unknown'};
 const match=(q,e=row,d=choice)=>Number.isFinite(M.reviewRank(e,d,library,q,I));
 assert.ok(match('Original source'));
 assert.ok(match('RDL'));
 assert.ok(match('DB RDL'));
 assert.ok(match('Romanian Deadlift (Dumbbell)'));
 assert.ok(!match('BB RDL'));
 assert.ok(!match('BB',source('Dumbbell')));
 assert.ok(!match('DB RDL',row,{action:'skip'}));
 assert.ok(match('new exercise',row,{action:'create',name:'My new exercise'}));
 assert.ok(match('DB RDL',source('RDL'),{action:'defer'}));
 assert.ok(match('Box Jump',source('Box Jump Hieght'),{action:'defer'}));
 assert.ok(!match('Box Jump Hieght',row,{action:'map',target_id:'ex-box-jump'}));
 assert.deepEqual(choice,{action:'map',target_id:db,comparison:false,weight_mode:'unknown'});
});

test('legacy activity aliases stay unresolved when the source equipment would be lost',async()=>{
 const text='Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds\n'+
   ['Running (Treadmill)','Cycling (Indoor)'].map((name,i)=>'2026-11-20 10:00:00,Review,1h,'+name+','+(i+1)+',,,5,1200').join('\n');
 const result=await M.inspect(text,[...library.values()],catalogue,I);
 for(const source of result.exercises){
  assert.equal(source.suggested_id,undefined);
  assert.deepEqual(M.aliasTargets(source,library,I),[]);
  assert.equal(M.reviewState(source).kind,'identity');
 }
});
