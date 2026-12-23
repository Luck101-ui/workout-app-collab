const {test}=require('node:test'),assert=require('node:assert/strict');
const P=require('../static/profile.js');
test('profile names and selections normalize safely without inventing identity',()=>{
 assert.deepEqual(P.normalize(null),P.defaults);
 assert.deepEqual(P.normalize({name:'  Luis  ',fullName:42,metrics:['sets','sets','bad','days']}),{name:'Luis',fullName:'',avatar:'',avatarChosen:false,photo:'',metrics:['days','sets']});
 assert.deepEqual(P.normalize({metrics:[]}).metrics,[]);
 assert.equal(P.normalize({name:'x'.repeat(100)}).name.length,50);
});
test('calendar handles leap years, Monday alignment, year changes and multiple workouts',()=>{
 const now=new Date(2024,2,1,12).getTime(),s=(id,date,status='completed')=>({id,started_at:new Date(2024,1,date,10).toISOString(),status});
 const rows=[s('a',29),s('b',29),s('c',1),s('d',10,'active'),s('e',11,'discarded'),s('a',29),{id:'bad',status:'completed',started_at:'invalid'}];
 const before=JSON.stringify(rows),c=P.calendar(rows,'2024-02',now);
 assert.equal(c.days.length,29);assert.equal(c.offset,3);assert.equal(c.days[28].count,2);assert.equal(c.trainingDays,2);assert.equal(c.workouts,3);
 assert.equal(P.shiftMonth('2024-01',-1),'2023-12');assert.equal(P.shiftMonth('2024-12',1),'2025-01');assert.equal(JSON.stringify(rows),before);
});
test('calendar uses the device date, counts midnight-spanning workouts once, excludes future records',()=>{
 const now=new Date(2026,11,7,12).getTime(),row={id:'a',status:'completed',started_at:new Date(2026,11,6,23,30).toISOString(),ended_at:new Date(2026,11,7,0,30).toISOString()};
 const c=P.calendar([row,{...row,id:'future',started_at:new Date(2026,11,8,10).toISOString()}],'2026-12',now);
 assert.equal(c.days[5].count,1);assert.equal(c.days[6].count,0);assert.equal(c.days[7].count,0);assert(c.days[6].today);assert(c.days[7].future);
});
test('metrics define working sets, actual load volume and missing duration without rewriting history',()=>{
 const now=new Date(2026,11,7,12).getTime(),start=new Date(2026,11,1,10).toISOString();
 const set=(weight,reps,type='normal',completed=true)=>({weight,reps,type,completed});
 const row={id:'a',status:'completed',started_at:start,ended_at:new Date(2026,11,1,11).toISOString(),exercises:[
  {measurement:'weight_reps',sets:[set(50,10),set(20,10,'warmup'),set(90,2,'normal',false),set(null,10)]},
  {measurement:'weighted_bodyweight',sets:[set(10,5,'drop'),set(0,5)]},
  {measurement:'assisted_bodyweight',sets:[set(40,5)]},{measurement:'reps',sets:[set(999,10)]},
 ]};
 const rows=[row,{...row,id:'missing',ended_at:null,exercises:[]},{...row,id:'old',started_at:new Date(2026,9,1).toISOString(),ended_at:null,exercises:[]}],before=JSON.stringify(rows);
 assert.deepEqual(P.totals(rows,'month',now),{workouts:2,days:1,sets:6,minutes:60,volume:550,missingDurations:1,missingLoads:1});
 assert.equal(P.totals(rows,'all',now).workouts,3);assert.equal(JSON.stringify(rows),before);
});
test('30-day window includes local midnight on the first day and excludes earlier history',()=>{
 const now=new Date(2026,11,7,12).getTime(),row=(id,t)=>({id,status:'completed',started_at:t.toISOString(),ended_at:t.toISOString(),exercises:[]});
 const rows=[row('inside',new Date(2026,10,8,0)),row('outside',new Date(2026,10,7,23,59))];
 assert.equal(P.totals(rows,'30',now).workouts,1);assert.equal(P.totals(rows,'month',now).workouts,0);
});
