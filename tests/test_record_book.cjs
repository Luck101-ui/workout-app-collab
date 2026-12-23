const {test}=require('node:test'),assert=require('node:assert/strict'),B=require('../static/record-book.js'),R=require('../static/exercise-records.js'),D=require('../static/exercise-details.js');
const now=Date.parse('2026-12-17T12:00Z');
const ex={id:'bench',name:'Bench',measurement:'weight_reps'};
const entry=(key='performance:2',extra={})=>({id:'a',exerciseId:'bench',measurement:'weight_reps',key,setups:null,...extra});
const session=(id,day,weight,reps,extra={})=>({id,name:id,status:'completed',started_at:`2026-12-${String(day).padStart(2,'0')}T10:00Z`,exercises:[{exercise_id:'bench',measurement:'weight_reps',sets:[{type:'normal',completed:true,weight,reps,...extra}]}]});
test('best performance uses the Records board, displays actual reps and updates on a new best',()=>{
 const data={exercises:[ex],sessions:[session('old',1,100,2),session('best',2,110,3)]},before=JSON.stringify(data),r=B.resolve(data,entry(),now),board=R.model(data.sessions,'bench','weight_reps',now);assert.deepEqual(r.row,board.performances[1].best);assert.equal(r.row.set.reps,3);assert.equal(r.row.date,'2026-12-02');assert.equal(JSON.stringify(data),before);
 data.sessions.push(session('new',3,115,2));assert.equal(B.resolve(data,entry(),now).row.sessionId,'new');data.sessions.push(session('tie',4,115,2));assert.equal(B.resolve(data,entry(),now).row.sessionId,'new');
});
test('selected rep thresholds continue following higher-rep records after original rows disappear',()=>{
 const data={exercises:[ex],sessions:[session('high',4,50,30)]};assert.equal(B.resolve(data,entry('performance:20'),now).row.set.reps,30);assert.equal(R.model(data.sessions,'bench','weight_reps',now).performances.some(p=>p.reps===20),false);
});
test('only logged achievements are offered; predictions and estimates never become pinned results',()=>{const choices=B.choices({exercises:[ex],sessions:[session('one',1,100,5)]},'bench',null,now);assert(choices.some(c=>c.key==='metric:weight'));assert(choices.some(c=>c.key==='metric:volume'));assert(!choices.some(c=>c.key.includes('estimated')||c.key.includes('predicted')));});
test('setup scope, unfinished sets, warmups, imports and future workouts follow Records eligibility',()=>{
 const setup={equipment_id:'a',adjustments:[]},data={exercises:[ex],sessions:[session('allowed',1,100,2,{setup}),session('other-setup',2,200,2),session('warmup',3,999,2,{type:'warmup'}),session('uncertain',3,999,2,{import_source:{uncertain:true}}),session('unknown-unit',3,999,2,{import_source:{weight_unit:'unknown'}}),{...session('active',4,999,2),status:'active'}, {...session('future',5,999,2),started_at:'2999-01-01'}]};
 assert.equal(B.resolve(data,entry('metric:weight',{setups:[D.key(setup)]}),now).row.sessionId,'allowed');assert.equal(B.resolve(data,entry('metric:weight'),now).row.sessionId,'other-setup');
});
test('assistance, added load, reps, distance and duration retain board meaning',()=>{
 for(const measurement of ['assisted_bodyweight','weighted_bodyweight','reps','duration','distance_duration']){
  const data={exercises:[{...ex,measurement}],sessions:[session('a',1,20,8),session('b',2,10,12)]};for(const s of data.sessions){s.exercises[0].measurement=measurement;Object.assign(s.exercises[0].sets[0],{duration:s.id==='a'?100:200,distance:s.id==='a'?2:3});}
  for(const c of B.choices(data,'bench',null,now)){const model=R.model(data.sessions,'bench',measurement,now);assert.deepEqual(c.row,model.metrics.find(m=>'metric:'+m.id===c.key)?.record?.row||null);}
 }
});
test('one through three entries are valid; duplicate records and invalid configurations reject without mutation',()=>{
 const rows=[entry('metric:weight'),entry('metric:volume',{id:'b'}),entry('performance:2',{id:'c'}),entry('performance:3',{id:'d'})],before=JSON.stringify(rows);for(let n=0;n<=3;n++)assert.equal(B.validate(rows.slice(0,n)).length,n);assert.equal(JSON.stringify(rows),before);assert.throws(()=>B.validate(rows),/three/);assert.throws(()=>B.validate([rows[0],{...rows[0],id:'other'}]),/already/);assert.throws(()=>B.validate([entry('metric:estimated')]),/Choose/);assert.throws(()=>B.validate([entry('metric:weight',{setups:[]})]),/Choose/);
});
test('legacy watchlists stay untouched and missing or changed records are honest empty states',()=>{const old={exerciseIds:['a','b','c','d','e']},before=JSON.stringify(old);assert.deepEqual(B.entries(old),[]);assert.equal(JSON.stringify(old),before);assert(B.resolve({exercises:[],sessions:[]},entry(),now).unavailable);assert(B.resolve({exercises:[{...ex,measurement:'reps'}],sessions:[]},entry(),now).unavailable);assert.equal(B.resolve({exercises:[ex],sessions:[]},entry(),now).row,null);});

test('batch defaults cover each tracking type and preserve honest empty results',()=>{
 const cases={weight_reps:'weight',weighted_bodyweight:'weight',assisted_bodyweight:'weight',reps:'reps',duration:'duration',distance_duration:'distance'};
 for(const [measurement,metric] of Object.entries(cases)){
  const exercise={id:measurement,name:measurement,measurement},before=JSON.stringify(exercise),entry=B.defaultRecord(exercise,'record-'+measurement);
  assert.equal(entry.key,'metric:'+metric);assert.equal(entry.setups,null);assert.equal(B.resolve({exercises:[exercise],sessions:[]},entry).row,null);assert.equal(JSON.stringify(exercise),before);
 }
 assert.throws(()=>B.defaultRecord({...ex,archived:true},'x'),/available/);assert.throws(()=>B.defaultRecord(undefined,'x'),/available/);assert.throws(()=>B.defaultRecord({...ex,measurement:'unsupported'},'x'),/supported/);
});

test('four-entry settings retain order and preserve extra record configuration without eager mutation',()=>{
 const records=[entry('metric:weight'),entry('metric:volume',{id:'b'}),entry('performance:2',{id:'c'}),entry('performance:3',{id:'d',setups:['fixed-setup']})],old={records,recordBookVersion:1,exerciseIds:['legacy']},before=JSON.stringify(old);
 assert.equal(B.limit,3);assert.deepEqual(B.entries(old),records.slice(0,3));assert.deepEqual(B.previousEntries(old),[records[3]]);
 const normalized=B.normalizeSettings(old);assert.equal(JSON.stringify(old),before);assert.deepEqual(normalized.records,records.slice(0,3));assert.deepEqual(normalized.previousRecords,[records[3]]);assert.equal(normalized.recordBookVersion,2);assert.deepEqual(normalized.exerciseIds,['legacy']);assert.deepEqual(B.normalizeSettings(normalized),normalized);assert.doesNotThrow(()=>B.validate(normalized.records));
 const swapped={...normalized,records:[records[0],records[1],records[3]]};assert.deepEqual(B.previousEntries(swapped),[]);assert.throws(()=>B.validate([...normalized.records,records[3]]),/three/);
 normalized.previousRecords[0].setups.push('another');assert.deepEqual(old.records[3].setups,['fixed-setup']);
});
