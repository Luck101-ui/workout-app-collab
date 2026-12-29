const {test}=require('node:test');
const assert=require('node:assert/strict');
const {interpret,complete}=require('../static/axo-language.js');
const I=require('../static/exercise-identity.js');
const library=require('../seed_exercises.json');
const {shared_keys}=require('../database/alias_sources.json');
const question=(text,rows=library)=>interpret(text,null,rows);

test('Axo identifies each supplied title and display choice and keeps shared terms ambiguous',()=>{
  for (const e of library) assert.equal(question(e.name).exerciseId,e.id,e.name);
  for(const a of I.catalogue.aliases.filter(a=>a.scope==='display')){
    assert.equal(question(a.label).exerciseId,a.exercise_id,a.label);
  }
  for(const key of shared_keys){
    const ids=I.candidates(key).map(e=>e.id).sort();
    assert.deepEqual(question(key).candidates?.sort(),ids,key);
  }
});

test('a shared alias requires a choice even with an exact personal title or hidden variants',()=>{
  const db=library.find(e=>e.id==='ex-romanian-deadlift-dumbbell');
  const personal={id:'private',name:'RDL'};
  assert.equal(question('What is a DB RDL?').exerciseId,db.id);
  assert.equal(question('How do I do a D.B. R.D.L.?').exerciseId,db.id);
  assert.equal(question('Explain R.D.L.').candidates.length,8);
  assert.deepEqual(question('Explain RDL',[db,personal]).candidates.sort(),[db.id,personal.id]);
  assert.deepEqual(question('RDL',[db,{...personal,archived:true}]).candidates,[db.id]);
  assert.deepEqual(question('Box Jump Hieght'),{});
  assert.equal(complete('db rdl',library)[0],db.name);
  assert.equal(question('Explain gobelt squat').topic,'exercise');
  assert.equal(question('Explain plank').exerciseId,'ex-plank');
  assert.equal(question('My next workout').topic,'today');
  assert.equal(question('How do I use RIR?').term,'rir');
  assert.deepEqual(question('no'),{});
});
