const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../static/mapping.js');
const I=require('../static/exercise-identity.js');
const library=require('../seed_exercises.json');

test('mapping alias search keeps setup and queue filters while ranking exact labels first',()=>{
  const db=library.find(e=>e.id==='ex-romanian-deadlift-dumbbell');
  const setup={equipment_id:'bench',equipment_name:'Bench',adjustments:[]};
  const exercises=library.map(e=>e===db?{...e,default_setup:setup}:e);
  const rows=M.rows(exercises,[],'all','RDL');
  assert.deepEqual(new Set(rows.map(r=>r.e.id)),new Set(I.variants('romanian_deadlift').map(e=>e.id)));
  assert.equal(rows.length,9);
  const matches=M.searchRows(rows,'DB RDL');
  assert.deepEqual(matches.slice(0,2).map(r=>r.e.id),[db.id,db.id]);
  assert.deepEqual(matches.map(r=>r.e.id),M.rows(exercises,[],'all','DB RDL').map(r=>r.e.id));
  assert.equal(M.rows(exercises,[],'mapped','DB RDL').length,0);
  assert.equal(M.rows(exercises,[],'all','RDL',[db.id]).length,2);
  assert.equal(M.rows(exercises,[],'all','Box Jump Hieght').length,0);
});

test('my mappings find aliases via the current verified exercise and preserve recorded snapshots',()=>{
  const db=library.find(e=>e.id==='ex-romanian-deadlift-dumbbell');
  const history=[{status:'completed',exercises:[{exercise_id:db.id,name:'Earlier workout title',sets:[{completed:true}]}]}];
  const original=structuredClone(history);
  const rows=exercises=>M.myRows(exercises,history,'all','RDL');
  const result=rows(library);
  assert.equal(result.length,1);
  assert.equal(result[0].e,db);
  assert.equal(M.proposal(result[0].e).reference.id,db.id);
  assert.deepEqual(rows([{...db,archived:true}]),[]);
  assert.deepEqual(rows([{...db,name:'Custom hinge'}]),[]);
  assert.deepEqual(history,original);
});
