const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const D=require('../static/disciplines.js'),M=require('../static/mapping.js'),seed=require('../seed_exercises.json');
const exercise=id=>structuredClone(seed.find(e=>e.id===id));
test('disciplines overlap independently of equipment, movement and muscle guidance',()=>{
 const bench=exercise('ex-bench-press-barbell');assert(D.matches(bench,'powerlifting','competition'));assert(D.matches(bench,'bodybuilding'));assert(!D.matches(bench,'calisthenics'));assert.equal(bench.category,'Barbell');
 const pull=exercise('ex-pull-up');assert(D.matches(pull,'calisthenics'));assert(D.matches(pull,'bodybuilding'));
 const custom={...bench,id:'my-variant',muscle_parent_id:bench.id};assert.equal(D.resolve(custom).source,'unclassified');assert(!D.matches(custom,'powerlifting'));
});
test('competition movements and assistance have distinct, editable classifications',()=>{
 assert(D.matches(exercise('ex-snatch'),'olympic_weightlifting','competition'));assert(D.matches(exercise('ex-clean-and-jerk'),'olympic_weightlifting','competition'));assert(D.matches(exercise('ex-clean'),'olympic_weightlifting','assistance'));assert(!D.matches(exercise('ex-front-squat'),'olympic_weightlifting','competition'));
 assert.equal(M.proposal(exercise('ex-snatch')),null);assert.equal(M.proposal(exercise('ex-clean-and-jerk')),null);
});
test('explicit unassigned, override and return to defaults remain distinct',()=>{
 const bench=exercise('ex-bench-press-barbell');assert(D.matches({...bench,disciplines:[]},'unclassified'));assert(!D.matches({...bench,disciplines:[]},'powerlifting'));
 const custom={...bench,disciplines:['calisthenics'],discipline_roles:{}};assert(D.matches(custom,'calisthenics'));assert(!D.matches(custom,'powerlifting'));
 assert(D.matches({...custom,disciplines:null,discipline_roles:null},'powerlifting','competition'));
 assert.equal(D.resolve({...bench,name:'Different exercise'}).source,'unclassified');
});
test('recognised import variants have explicit defaults, unrelated custom names and unresolved imports do not',()=>{
 const e={id:'strong-custom',name:'Hack Squat (Band Variant)',import_source:{status:'create',source_name:'Hacksquat Band'}};assert(D.matches(e,'powerlifting','assistance'));assert(D.matches(e,'bodybuilding'));
 assert.equal(D.resolve({...e,import_source:{status:'defer',source_name:'Hacksquat Band'}}).source,'unclassified');assert.equal(D.resolve({...e,import_source:null}).source,'unclassified');
});
test('multi-word search includes discipline aliases and role text',()=>{
 assert(D.matchesQuery(exercise('ex-snatch'),'weightlifting snatch'));assert(D.matchesQuery(exercise('ex-bench-press-barbell'),'powerlifting bench competition'));assert(!D.matchesQuery(exercise('ex-bench-press-barbell'),'calisthenics bench'));assert(D.matchesQuery(exercise('ex-stationary-bike'),'aerobic bike'));
});
test('form selections and native export keep stable ids, explicit clearing and source state intact',()=>{
 const data=new FormData();data.set('discipline_mode','custom');data.append('disciplines','bodybuilding');data.append('disciplines','powerlifting');data.set('discipline_role:powerlifting','assistance');const r=D.read(data);assert.equal(r.discipline_roles.powerlifting,'assistance');assert.equal(r.disciplines.length,2);
 data.set('discipline_mode','catalogue');assert.deepEqual(D.read(data),{disciplines:null,discipline_roles:null});
 const e=exercise('ex-snatch'),before=JSON.stringify(e),out=D.exportExercise(e);assert.deepEqual(out.disciplines,['olympic_weightlifting']);assert.equal(out.discipline_roles.olympic_weightlifting,'competition');assert.equal(JSON.stringify(e),before);assert.deepEqual(D.exportExercise({...e,disciplines:[],discipline_roles:{}}).disciplines,[]);
});
test('launcher points to an available immutable viewer manifest',()=>{
 const launcher=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/anatomy-launcher.js','utf8'),base=launcher.match(/const BASE='([^']+)'/)[1];assert.match(base,/^\/anatomy\/releases\/[A-Za-z0-9._-]+\/$/);const manifest=JSON.parse(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static'+base+'manifest.json','utf8'));assert(Object.keys(manifest.files).length>0);for(const name of Object.keys(manifest.files))assert(fs.existsSync(require('node:path').resolve(__dirname,'..')+'/static'+base+name),name);
});

test('custom ids that match object property names remain ordinary unclassified records',()=>{for(const [id,name] of [['constructor','Object'],['toString','toString'],['hasOwnProperty','hasOwnProperty']])assert.equal(D.resolve({id,name}).source,'unclassified');});
