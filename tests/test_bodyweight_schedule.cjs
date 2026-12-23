const {test}=require('node:test'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),M=require('../static/focus-model.js');
const now=s=>new Date(s).getTime(),row=(date,weight_kg=85)=>({date,weight_kg});
test('existing settings gain an 8 am default without altering saved data',()=>{
 const opts={interval:3,range:'all'},before=JSON.stringify(opts);
 assert.deepEqual(M.weightSettings(opts),{interval:3,range:'all',logTime:'08:00'});assert.equal(JSON.stringify(opts),before);
 for(const logTime of ['',null,'24:00','08:60','7:00','oops'])assert.equal(M.weightSettings({logTime}).logTime,'08:00');
 assert.deepEqual(M.weightSettings({interval:0,range:'invalid',logTime:'00:00'}),{interval:7,range:'90',logTime:'00:00'});
});
test('next weigh-in includes local hour, days/hours, and stays overdue',()=>{
 const rows=[row('2026-12-15')],opts={interval:7,logTime:'08:30'};
 const next=M.weighInSchedule(rows,opts,now('2026-12-15T09:30:00'));
 assert.equal(next.day,'2026-12-22');assert.equal(new Date(next.due).getHours(),8);assert.equal(new Date(next.due).getMinutes(),30);
 assert.deepEqual([next.state,next.days,next.hours],['upcoming',6,23]);
 const overdue=M.weighInSchedule(rows,opts,now('2026-12-24T11:30:00'));
 assert.deepEqual([overdue.state,overdue.days,overdue.hours,overdue.day],['overdue',2,3,'2026-12-22']);
 assert.equal(M.weighInSchedule(rows,opts,next.due).state,'due');
 assert.deepEqual(Object.fromEntries(['days','hours'].map(k=>[k,M.weighInSchedule(rows,opts,next.due-60000)[k]])),{days:0,hours:0});
});
test('no history is due today; archived, invalid and future entries do not advance the schedule',()=>{
 const current=now('2026-12-15T06:00:00'),empty=M.weighInSchedule([],{},current);
 assert.equal(empty.first,true);assert.equal(empty.day,'2026-12-15');assert.equal(empty.hours,2);
 const records=[row('2026-11-01'),{...row('2026-12-15'),archived:true},row('2026-12-16'),row('invalid'),row('2026-12-14',-1)];
 const due=M.weighInSchedule(records,{range:'30'},current);assert.equal(due.day,'2026-11-08');assert.equal(due.first,false);assert.equal(due.state,'overdue');
});
test('logging advances from the latest date, including month/year and leap boundaries',()=>{
 assert.equal(M.weighInSchedule([row('2026-12-31')],{interval:1},now('2026-12-31T07:00:00')).day,'2027-01-01');
 assert.equal(M.weighInSchedule([row('2028-02-28')],{interval:1},now('2028-02-28T09:00:00')).day,'2028-02-29');
 assert.equal(M.weighInSchedule([row('2026-12-10'),row('2026-12-15')],{interval:3},now('2026-12-15T07:00:00')).day,'2026-12-18');
});
test('calendar intervals retain wall-clock time across daylight-saving changes',()=>{
 const script=`const M=require('./static/focus-model.js');const calc=(day,now)=>M.weighInSchedule([{date:day,weight_kg:85}],{interval:1,logTime:'08:00'},new Date(now).getTime());console.log(JSON.stringify([calc('2026-03-07','2026-03-07T08:00:00'),calc('2026-10-31','2026-10-31T08:00:00')].map(s=>[new Date(s.due).getHours(),s.days,s.hours])));`;
 assert.deepEqual(JSON.parse(execFileSync(process.execPath,['-e',script],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,TZ:'America/New_York'},encoding:'utf8'})),[[8,0,23],[8,1,1]]);
});
