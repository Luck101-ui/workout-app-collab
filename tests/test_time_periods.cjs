const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const T=require('../static/time-periods.js'),B=require('../static/analytics/basic.js'),N=require('../static/needs-model.js'),E=require('../static/exercise-analytics.js');
const ctx={window:{WorkoutTimePeriods:T}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/analytics/core.js','utf8'),ctx);const C=ctx.window.WorkoutCoreAnalytics;
test('the same nine choices form the two requested groups, including both All time choices',()=>{
 assert.deepEqual(T.groups.map(g=>[g.label,g.options.map(p=>p[1])]),[['Rolling',['7 days','30 days','90 days','1 year','All time']],['Calendar',['Last week','Last month','Last year','All time']]]);
 for(const key of ['all','calendar-all','7','last-year'])assert.equal((T.options(key).match(/ selected/g)||[]).length,1);
 assert.equal(T.normalize(30),'30');assert.equal(T.normalize('last7'),'7');assert.equal(T.normalize('rolling-year'),'365');assert.equal(T.normalize('bad'),'30');
});
test('rolling timestamp boundaries include the start and now; leap-year subtraction clamps February',()=>{
 const now=+new Date(2024,1,29,12);for(const days of [7,30,90]){const r=T.range(days,now);assert.equal(r.start,now-days*86400000);assert(T.contains(r,r.start));assert(!T.contains(r,r.start-1));assert(T.contains(r,now));assert(!T.contains(r,now+1));}
 assert.equal(T.range('365',now).start,+new Date(2023,1,28,12));
});
test('calendar windows are complete local periods, exclude their upper boundary and handle year/DST crossings',()=>{
 const now=+new Date(2027,0,5,12);for(const [key,start,end] of [['last-week',new Date(2026,11,28),new Date(2027,0,4)],['last-month',new Date(2026,11,1),new Date(2027,0,1)],['last-year',new Date(2026,0,1),new Date(2027,0,1)]]){const r=T.range(key,now);assert.equal(r.start,+start);assert.equal(r.end,+end);assert(T.contains(r,+start));assert(T.contains(r,+end-1));assert(!T.contains(r,+end));}
 const r=T.range('last-week',+new Date(2026,2,10));assert.equal(r.start,+new Date(2026,2,2));assert.equal(r.end,+new Date(2026,2,9));
});
test('both All time choices include old records but never future or invalid timestamps',()=>{
 const now=+new Date(2026,11,19,12);for(const key of ['all','calendar-all']){const r=T.range(key,now);assert(T.contains(r,'1900-01-01T00:00:00Z'));assert(T.contains(r,now));assert(!T.contains(r,now+1));assert(!T.contains(r,'bad'));}
});
test('totals, effort, muscle analytics and progression agree on selected timestamp boundaries without mutating records',()=>{
 const now=+new Date(2026,11,19,12),days=['2024-06-01','2025-01-01','2025-12-31','2026-01-01','2026-11-01','2026-11-30','2026-12-10','2026-12-14','2026-12-19','2026-12-20'];
 const sessions=days.map((day,i)=>({id:String(i),status:'completed',started_at:day+'T10:00:00',ended_at:day+'T11:00:00',exercises:[{id:'e'+i,exercise_id:'bench',measurement:'weight_reps',sets:[{id:'s'+i,type:'normal',completed:true,weight:50,reps:5,effort:{scale:'rir',value:2}}]}]})),before=JSON.stringify(sessions);
 for(const [key,count] of [['7',2],['30',4],['90',5],['365',7],['all',9],['last-week',1],['last-month',2],['last-year',2],['calendar-all',9]]){
  assert.equal(C.overview(sessions,key,now).workouts,count,key+' totals');assert.equal(N.effort({sessions},{days:key},'2026-12-19',now).total,count,key+' effort');assert.equal(B.aggregate(sessions,key,now).eligible,count,key+' muscles');assert.equal(E.model(sessions,'bench',{range:key},now).series.weight.length,count,key+' progression');
 }
 assert.equal(JSON.stringify(sessions),before);
});
test('date-only bodyweight journals use inclusive local dates and exclude the current period in calendar mode',()=>{
 const rows=['2025-12-31','2026-11-01','2026-11-30','2026-12-01','2026-12-13','2026-12-19','2026-12-20'].map((date,i)=>({date,weight_kg:70+i}));
 for(const [key,count] of [['7',2],['last-month',2],['last-year',1],['all',6],['calendar-all',6]])assert.equal(N.weightTrend(rows,{range:key},'2026-12-19').count,count,key);
});
test('the independent anatomy viewer uses the same ranges and keeps custom-date/phase support',async()=>{
 const A=await import('../static/anatomy/history.js'),now=+new Date(2026,11,19,12);for(const [key]of T.choices){const a=A.historyRange(key,now),b=T.range(key,now);assert.equal(a.start,b.start);assert.equal(a.end,b.end);assert.equal(a.exclusiveEnd,b.exclusiveEnd);}
 assert.equal(A.historyRange('custom',now,{start:'2026-11-01',end:'2026-11-30'}).end,+new Date(2026,11,1));assert(A.historyRange('phase',now,{}).unavailable);
});
