const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const identity=require('../static/exercise-identity.js');
const seed=require('../seed_exercises.json');
const exercise=id=>seed.find(e=>e.id===id);

// Exercise each independently bundled consumer with disposable historical labels.
function modules(catalogue){
 const window={WorkoutExerciseIdentity:catalogue};
 const context=vm.createContext({window,structuredClone});
 for(const file of ['classification','disciplines','exercise-collections','group-proposals','exercise-details']){
  const script=fs.readFileSync(path.join(__dirname,'..','static',file+'.js'),'utf8');
  vm.runInContext(script,context,{filename:file+'.js'});
 }
 return {C:window.WorkoutClassification,D:window.WorkoutDisciplines,K:window.WorkoutExerciseCollections,
  G:window.WorkoutGroupProposals,E:window.WorkoutExerciseDetails};
}
const priorName=e=>'Previous '+e.id;
const aliases=seed.map(e=>({exercise_id:e.id,scope:'historical',source:'',locale:'en',label:priorName(e),
 key:priorName(e).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}));
const {C,D,K,G,E}=modules(identity.create({...identity.catalogue,aliases:[...identity.catalogue.aliases,...aliases]}));
const original=modules(identity);
const prior=e=>({...e,name:priorName(e)});

test('registered historical names keep all supplied lookups without mutating the record',()=>{
 for(const e of seed){
  const old=Object.freeze(prior(e));
  assert.deepEqual(D.defaults(old),original.D.defaults(e),e.id);
  assert.equal(D.resolve(old).source,'catalogue',e.id);
  assert.deepEqual({...C.movement(old)},{...original.C.movement(e)},e.id);
  assert.deepEqual(structuredClone(C.proposal(old)),structuredClone(original.C.proposal(e)),e.id);
  assert.deepEqual(structuredClone(G.proposal(old)),structuredClone(original.G.proposal(e)),e.id);
  assert.equal(E.description(old),original.E.description(e),e.id);
  for(const {id} of K.definitions)assert.equal(K.matches(old,id),original.K.matches(e,id),e.id);
 }
});

test('new catalogue names retain evidence under the original name, while search terms never grant identity',()=>{
 const e=exercise('ex-leg-press'),name='Revised name',term='Index term';
 const {C,D,G,E}=modules(identity.create({...identity.catalogue,
  exercises:identity.catalogue.exercises.map(x=>x.id===e.id?{...x,name}:x),
  aliases:[{exercise_id:e.id,scope:'historical',label:e.name,key:identity.key(e.name),locale:'en',source:''},
   {exercise_id:e.id,scope:'search',label:term,key:identity.key(term),locale:'en',source:''}]
 }));
 const revised={...e,name},searchOnly={...e,name:term};
 assert(C.movement(revised).id&&C.proposal(revised)&&D.defaults(revised)&&G.proposal(revised));
 assert.equal(E.description(revised),original.E.description(e));
 assert(!C.movement(searchOnly).id&&!C.proposal(searchOnly)&&!D.defaults(searchOnly)&&!G.proposal(searchOnly));
 assert.match(E.description(searchOnly),/custom exercise/);
});

test('historical lookups respect saved clears, manual choices, instance IDs and stale edits',()=>{
 const e=prior(exercise('ex-leg-press'));
 assert.equal(C.movement({...e,movement_family:null}).id,null);
 assert.equal(C.movement({...e,movement_family:'row'}).id,'row');
 assert.equal(D.resolve({...e,disciplines:[]}).disciplines.length,0);
 assert.equal(C.proposal({...e,muscle_attribution:{roles:[]}}),null);
 assert.throws(()=>C.proposalBatch([e],[exercise(e.id)]),/changed/);
 const instance={...e,id:'set-instance',exercise_id:e.id};
 assert.equal(C.movement(instance).id,C.movement(e).id);
 assert.deepEqual(D.defaults(instance),D.defaults(e));
 assert.equal(E.description(instance),E.description(e));
 const jump=prior(exercise('ex-jump-rope'));
 assert(K.matches({...jump,disciplines:[]},'hiit'));
 assert(K.matches(jump,'plyometrics'));
 assert(!K.matches({...jump,archived:true},'hiit'));
});

test('unregistered labels, mismatched equipment or tracking and unrelated IDs cannot inherit defaults',()=>{
 const e=exercise('ex-leg-press');
 for(const other of [{...e,id:'custom'}, {...e,name:'Another movement'}, {...e,category:'Dumbbell'},
  {...prior(e),measurement:'duration'}, {...e,name:priorName(exercise('ex-jump-rope'))}]){
  assert.equal(D.defaults(other),null);
  assert.equal(C.movement(other).id,null);
  assert.equal(C.proposal(other),null);
  assert.equal(G.proposal(other),null);
  assert.match(E.description(other),/custom exercise/);
 }
 for(const id of ['constructor','__proto__','toString']){
  const record={id,name:Object.prototype[id]?.name};
  assert.equal(C.proposal(record),null);
  assert.equal(G.proposal(record),null);
 }
 assert(!K.matches({...exercise('ex-jump-rope'),category:'Dumbbell'},'hiit'));
});

test('non-supplied evidence and explicit guidance parents retain separate rules',()=>{
 for(const [id,entry] of Object.entries(G.currentProposals.exercises)){
  if(identity.has(id))continue;
  assert.equal(G.proposal({id,name:entry.name}).reference.id,id);
  assert.equal(G.proposal({id,name:'Something else'}),null);
 }
 const child={id:'personal',name:'Custom lift',muscle_parent_id:'ex-leg-press'};
 assert.equal(G.proposal(child).inherited_from.id,child.muscle_parent_id);
 assert.equal(D.defaults(child),null);
});

test('a standalone script without the identity bundle accepts only the exact supplied name',()=>{
 const {C,D,K,G,E}=modules(undefined),e=exercise('ex-leg-press'),old=prior(e);
 assert(C.movement(e).id&&C.proposal(e)&&D.defaults(e)&&G.proposal(e));
 assert(!C.movement(old).id&&!C.proposal(old)&&!D.defaults(old)&&!G.proposal(old));
 assert.notEqual(E.description(old),E.description(e));
 assert(!K.matches(prior(exercise('ex-jump-rope')),'hiit'));
});

test('all prior titles retain their review links and the current guidance parent names',()=>{
 const {G,C,D,E}=original;
 for(const alias of identity.catalogue.aliases.filter(a=>a.scope==='historical')){
  const e=exercise(alias.exercise_id),old={...e,name:alias.label};
  assert.deepEqual(G.proposal(e),G.proposal(old),e.id);
  assert.deepEqual(C.proposal(e),C.proposal(old),e.id);
  assert.deepEqual(C.movement(e),C.movement(old),e.id);
  assert.deepEqual(D.defaults(e),D.defaults(old),e.id);
  assert.equal(E.description(e),E.description(old),e.id);
  const option=G.parentOptions.find(x=>x.id===e.id);
  if(G.proposal(e)?.roles?.length){
   assert.equal(option.name,e.name);
   assert.equal(G.parent({id:'personal',muscle_parent_id:e.id}).name,e.name);
  }
 }
 const originalRows=seed.filter(e=>!identity.missingAdditions([]).some(a=>a.id===e.id));
 assert.equal(originalRows.filter(e=>C.movement(e).id).length,347);
 assert.equal(originalRows.filter(e=>G.proposal(e)?.roles?.length).length,344);
 assert.equal(originalRows.filter(e=>C.proposal(e)).length,104);
});
