const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');const c={window:{WorkoutTimePeriods:require('../static/time-periods.js')}};vm.createContext(c);vm.runInContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/analytics/core.js','utf8'),c);const overview=c.window.WorkoutCoreAnalytics.overview;
test('rolling windows, completed workouts, working sets, valid duration and missing duration',()=>{const now=new Date(2026,11,5,12).getTime(),date=days=>new Date(2026,11,5-days,10).toISOString(),s=(days,status='completed',end=true)=>({id:String(days),status,started_at:date(days),ended_at:end?new Date(Date.parse(date(days))+3600000).toISOString():null,exercises:[{sets:[{completed:true,type:'normal'},{completed:true,type:'warmup'},{completed:true,type:'drop'},{completed:false,type:'normal'}]}]});const rows=[s(0),s(6),s(7),s(29),s(30),s(-1),s(0,'active'),s(0,'discarded'),s(2,'completed',false)];const a=overview(rows,7,now);assert.equal(a.workouts,3);assert.equal(a.seconds,7200);assert.equal(a.sets,6);assert.equal(a.missingDurations,1);assert.equal(overview(rows,30,now).workouts,5);assert.equal(overview([],7,now).workouts,0);});

c.window.WorkoutAnalytics=require('../static/analytics/shared.js');
const C=c.window.WorkoutCoreAnalytics;
test('weekly frequency counts sessions separately on a day and keeps Perth Monday boundaries',()=>{
 const now=Date.parse('2026-12-08T04:00:00Z'),session=(id,time,status='completed')=>({id,started_at:time,status});
 const rows=[session('sun','2026-12-06T15:59:59Z'),session('mon-a','2026-12-06T16:00:00Z'),session('mon-b','2026-12-06T18:00:00Z'),session('active','2026-12-07T03:00:00Z','active'),session('future','2026-12-09T00:00:00Z'),session('bad','invalid')],before=JSON.stringify(rows),bins=C.weekly(rows,now);
 assert.equal(bins.length,12);assert.equal(bins.at(-1).date,'2026-12-07');assert.equal(bins.at(-1).count,2);assert.equal(bins.at(-2).count,1);assert.equal(JSON.stringify(rows),before);
});
test('weekly scale defaults to seven, supports a chosen maximum and never clips extra workouts',()=>{
 assert.equal(C.weeklyScale([],7),7);assert.equal(C.weeklyScale([{count:4}],7),7);assert.equal(C.weeklyScale([{count:9}],7),9);assert.equal(C.weeklyScale([{count:9}],14),14);for(const value of [0,6,7.5,53,Infinity,'bad'])assert.equal(C.weeklyScale([],value),7);
 const now=Date.parse('2026-12-08T04:00:00Z'),rows=Array.from({length:9},(_,i)=>({id:String(i),status:'completed',started_at:'2026-12-07T02:00:00Z'})),markup=C.weeklyMarkup(rows,7,now);
 assert.equal((markup.match(/class="weekly-segment"/g)||[]).length,9);assert.match(markup,/data-weekly-tick="9"/);assert.match(markup,/Scale zero to 9/);assert(!markup.includes('<summary>'));assert(!markup.includes('Current week'));
});
