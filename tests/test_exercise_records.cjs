const {test}=require('node:test'),assert=require('node:assert/strict'),R=require('../static/exercise-records'),D=require('../static/exercise-details'),P=require('../static/analytics/progression');
const now=Date.parse('2026-12-10T12:00Z');
function session(id,day,sets,measurement='weight_reps'){return {id,name:id,status:'completed',started_at:`2026-12-${String(day).padStart(2,'0')}T10:00Z`,exercises:[{exercise_id:'e',name:'Press',measurement,sets:sets.map(([weight,reps])=>({completed:true,type:'normal',weight,reps}))}]};}
const fixtures=()=>[session('a',1,[[20,5]]),session('b',2,[[25,8]]),session('c',3,[[22,12]]),session('tie',4,[[25,8]])];
test('Strong-style summary, source dates and rep predictions use the existing chart estimate',()=>{
 const input=fixtures(),before=JSON.stringify(input),m=R.model(input,'e','weight_reps',now),metric=id=>m.metrics.find(m=>m.id===id).record;
 assert.equal(metric('weight').value,25);assert.equal(metric('weight').row.set.reps,8);assert.equal(metric('volume').value,264);
 assert.equal(metric('estimated').value,P.estimate({weight:25,reps:8}));assert.equal(m.performances[0].predicted,25*(1+8/30));assert.equal(m.performances[7].predicted,25);assert.equal(m.performances[9].predicted,23.75);assert.equal(m.performances[10].predicted,null);
 assert.equal(m.performances[7].best.sessionId,'b');assert.equal(m.performances[8].best.sessionId,'c');assert.equal(m.workouts,4);assert.equal(m.sets,4);assert.equal(JSON.stringify(input),before);
});
test('record history retains first achievements and strict improvements per workout, not repeated ties',()=>{
 const input=fixtures();input[1].exercises[0].sets.unshift({completed:true,type:'normal',weight:24,reps:8});
 const m=R.model(input,'e','weight_reps',now);assert.deepEqual(m.history.map(h=>[h.sessionId,h.changes.map(c=>c.id)]),[['c',['volume']],['b',['estimated','weight','volume']],['a',['estimated','weight','volume']]]);assert.equal(m.history[1].changes[1].row.index,2);
});
test('eligibility excludes unfinished, warmup, uncertain, unknown-unit, future and incompatible data',()=>{
 const input=fixtures();for(const [id,change] of [['active',{status:'active'}],['future',{started_at:'2030-01-01'}],['unconfirmed',{import_source:{date_confirmed:false}}]])input.push({...session(id,5,[[999,1]]),...change});
 const extra=session('invalid',6,[[999,1]]);extra.exercises[0].sets=[{completed:false,weight:999,reps:1},{completed:true,type:'warmup',weight:999,reps:1},{completed:true,weight:999,reps:1,import_source:{uncertain:true}},{completed:true,weight:999,reps:1,import_source:{weight_unit:'unknown'}},{completed:true,weight:null,reps:5},{completed:true,weight:NaN,reps:5},{completed:true,weight:999,reps:0},{completed:true,weight:999,reps:2.5}];input.push(extra,session('other-type',5,[[999,1]],'assisted_bodyweight'));
 const unreviewed=session('unreviewed',7,[[999,1]]);unreviewed.exercises[0].import_source={comparison:false};input.push(unreviewed);
 assert.equal(R.model(input,'e','weight_reps',now).sets,4);
});
test('setup choices filter both current records and their milestone history',()=>{
 const input=fixtures();input[1].exercises[0].sets[0].setup={equipment_id:'a',adjustments:[]};input[2].exercises[0].sets[0].setup={equipment_id:'b',adjustments:[]};
 const filtered=D.filterRecords(input,'e',[D.key({equipment_id:'b',adjustments:[]})]),m=R.model(filtered,'e','weight_reps',now);assert.equal(m.sets,1);assert.equal(m.metrics[0].record,null);assert.deepEqual(m.history.map(h=>h.sessionId),['c']);
 assert.equal(R.model(D.filterRecords(input,'e',[]),'e','weight_reps',now).sets,0);
});
test('source set numbers survive warm-up and setup exclusion',()=>{
 const input=fixtures(),set=input[1].exercises[0].sets[0];set.setup={equipment_id:'b',adjustments:[]};input[1].exercises[0].sets.unshift({completed:true,type:'warmup',weight:10,reps:5},{completed:true,weight:15,reps:5});
 const m=R.model(input,'e','weight_reps',now,[D.key(set.setup)]);assert.equal(m.sets,1);assert.equal(m.history[0].changes[0].row.index,3);assert.equal(m.performances[0].best.index,3);
});
test('non-load tracking keeps meaningful personal records without predicted maximums',()=>{
 const assisted=R.model([session('a',1,[[40,5],[20,8],[0,2]],'assisted_bodyweight')],'e','assisted_bodyweight',now);assert.equal(assisted.metrics[0].record.value,0);assert.equal(assisted.metrics[1].record.value,8);assert.equal(assisted.performances.length,0);
 const s=session('time',1,[],'distance_duration');s.exercises[0].sets=[{completed:true,duration:300,distance:1},{completed:true,duration:600,distance:2}];const timed=R.model([s],'e','distance_duration',now);assert.deepEqual(timed.metrics.map(m=>m.record.value),[2,600]);assert.equal(timed.estimate,null);
 const body=R.model([session('body',1,[[null,12]],'reps')],'e','reps',now);assert.equal(body.metrics[0].record.value,12);
});
test('empty data, singles and high reps retain honest estimate boundaries',()=>{
 assert.equal(R.model([],'e','weight_reps',now).sets,0);assert.equal(P.estimate({weight:100,reps:1}),100);assert.equal(P.estimate({weight:100,reps:11}),null);
 const m=R.model([session('high',1,[[20,50]])],'e','weight_reps',now);assert.equal(m.metrics[0].record,null);assert(m.performances.every(r=>r.predicted===null));assert.equal(m.performances.at(-1).reps,50);assert.equal(m.performances.length,13);
});
