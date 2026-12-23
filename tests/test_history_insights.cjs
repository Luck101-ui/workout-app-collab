const {test}=require('node:test'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const A=require('../static/analytics/shared.js'),P=require('../static/analytics/progression.js'),R=require('../static/exercise-records.js');

test('imported history produces the same independently calculated records and workout totals at scale',()=>{
 const sessions=[],expected=[],now=Date.parse('2026-12-11T06:00:00Z');
 for(let day=0;day<128;day++){
  const started_at=new Date(Date.parse('2026-01-01T02:00:00Z')+day*86400000).toISOString();
  const s={id:'workout-'+day,name:'Fixture '+day,status:'completed',started_at,import_source:{date_confirmed:day%13!==0},exercises:[]};
  for(const exerciseId of ['press','row']){
   const ex={id:exerciseId+'-'+day,exercise_id:exerciseId,name:exerciseId,measurement:'weight_reps',import_source:{comparison:day%17!==0},sets:[]};
   for(let n=0;n<5;n++){
    const set={id:'set-'+n,type:n===4?'warmup':'normal',completed:n!==3||day%7!==0,weight:20+(day%23)*2+n,reps:1+(day+n)%12,setup:null,import_source:{uncertain:day%19===0,weight_unit:'kg'}};
    ex.sets.push(set);
    if(day%13!==0&&day%17!==0&&day%19!==0&&n!==4&&(n!==3||day%7!==0))expected.push({exerciseId,sessionId:s.id,set});
   }
   s.exercises.push(ex);
  }
  sessions.push(s);
 }
 sessions.reverse();const before=JSON.stringify(sessions),rows=A.records(sessions,now);
 assert.equal(rows.length,expected.length);
 for(const exerciseId of ['press','row']){
  const selected=expected.filter(r=>r.exerciseId===exerciseId),byWorkout=new Map();
  for(const row of selected){const group=byWorkout.get(row.sessionId)||[];group.push(row.set);byWorkout.set(row.sessionId,group);}
  const charts=P.charts(rows,{exerciseId,setup:'unknown'});
  assert.equal(charts.volume.length,byWorkout.size);
  for(const point of charts.volume)assert.equal(point.value,byWorkout.get(point.sessionId).reduce((n,s)=>n+s.weight*s.reps,0));
  for(const point of charts.weight)assert.equal(point.value,Math.max(...byWorkout.get(point.sessionId).map(s=>s.weight)));
  for(const point of charts.reps)assert.equal(point.value,Math.max(...byWorkout.get(point.sessionId).map(s=>s.reps)));
  const records=R.model(sessions,exerciseId,'weight_reps',now),metric=id=>records.metrics.find(m=>m.id===id).record?.value;
  assert.equal(records.sets,selected.length);assert.equal(records.workouts,byWorkout.size);
  assert.equal(metric('weight'),Math.max(...selected.map(r=>r.set.weight)));
  assert.equal(metric('volume'),Math.max(...selected.map(r=>r.set.weight*r.set.reps)));
  assert.equal(metric('estimated'),Math.max(...selected.filter(r=>r.set.reps<=10).map(r=>r.set.weight*(r.set.reps===1?1:1+r.set.reps/30))));
 }
 assert.equal(JSON.stringify(sessions),before);
 assert.deepEqual(A.records(sessions,now),rows);
});

test('Perth dates retain midnight, year and leap-day boundaries on different host timezones',()=>{
 const instants=['2025-12-31T15:59:59Z','2025-12-31T16:00:00Z','2024-02-28T16:00:00Z','2024-02-29T16:00:00Z','2026-11-29T15:59:59Z','2026-11-29T16:00:00Z'];
 const expected=['2025-12-31','2026-01-01','2024-02-29','2024-03-01','2026-11-29','2026-11-30'];
 for(const TZ of ['Australia/Perth','UTC','America/New_York']){
  const result=JSON.parse(execFileSync(process.execPath,['-e',`const A=require('./static/analytics/shared.js');process.stdout.write(JSON.stringify(${JSON.stringify(instants)}.map(A.dateKey)))`],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,TZ},encoding:'utf8'}));
  assert.deepEqual(result,expected,TZ);
 }
});
