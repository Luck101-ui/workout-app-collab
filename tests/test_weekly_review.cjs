const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../static/weekly-review.js');
const now=Date.parse('2026-12-12T12:00:00+08:00');
const setup={equipment_id:'rack',equipment_name:'Rack',confirmed:true,adjustments:[]};
function workout(id,date,weight=50,extra={}){
 const set={id:'set-'+id,type:'normal',completed:true,weight,reps:8,setup:structuredClone(setup),effort:{scale:'rir',status:'rated',value:2}};
 return {id,name:id,status:'completed',started_at:date,ended_at:new Date(Date.parse(date)+3600000).toISOString(),exercises:[{id:'instance-'+id,exercise_id:'squat',name:'Squat',measurement:'weight_reps',sets:[set]}],...extra};
}
test('completed Perth weeks stay fixed across device timezones and exclude the current week',()=>{
 const sessions=[workout('prior','2026-11-24T10:00:00+08:00'),workout('last','2026-12-01T10:00:00+08:00'),workout('this','2026-12-08T10:00:00+08:00')];
 for(const timezone of ['Australia/Perth','America/New_York','UTC']){const old=process.env.TZ;process.env.TZ=timezone;try{const m=R.model(sessions,now);assert.equal(m.window.start,'2026-11-30');assert.equal(m.window.end,'2026-12-07');assert.equal(m.current.workouts,1);assert.equal(m.previous.workouts,1);}finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}}
 const boundary=R.model([workout('sunday','2026-12-06T15:59:59Z'),workout('monday','2026-12-06T16:00:00Z')],now);
 assert.deepEqual(boundary.current.rows.map(s=>s.id),['sunday']);
});
test('only matching recorded context yields an increase and both sources are retained',()=>{
 const a=workout('before','2026-11-25T10:00:00+08:00',50),b=workout('after','2026-12-02T10:00:00+08:00',55);
 const baseline=JSON.stringify([a,b]),m=R.model([a,b],now);assert.equal(m.increases.length,1);assert.equal(m.increases[0].delta,5);assert.equal(m.increases[0].prior.sessionId,'before');assert.equal(m.increases[0].row.sessionId,'after');assert.equal(JSON.stringify([a,b]),baseline);
 for(const change of [s=>s.setup.confirmed=false,s=>s.setup=null,s=>s.setup.equipment_id='different',s=>s.reps=10,s=>s.effort.value=1,s=>s.effort=null,s=>s.tempo='3-1-1-0',s=>s.execution_focus={label:'Changed'}]){const altered=structuredClone(b);change(altered.exercises[0].sets[0]);assert.equal(R.model([a,altered],now).increases.length,0);}
});
test('warm-ups, uncertainty and invalid/future timestamps do not become comparable sets',()=>{
 const s=workout('mixed','2026-12-02T10:00:00+08:00');const source=s.exercises[0].sets[0];
 s.exercises[0].sets=[source,...[{type:'warmup'},{completed:false},{import_source:{uncertain:true}},{import_source:{weight_unit:'unknown'}},{completed_at:'broken'},{completed_at:'2027-01-01T00:00:00Z'}].map((patch,i)=>({...structuredClone(source),id:'excluded-'+i,...patch}))];
 assert.equal(R.model([s,s],now).current.sets,1);
 const unknown=workout('unknown','2026-12-03T10:00:00+08:00',50,{import_source:{date_confirmed:false}});
 const m=R.model([s,unknown],now);assert.equal(m.current.workouts,1);assert.equal(m.unconfirmedDates,1);
 s.exercises[0].import_source={comparison:false};assert.equal(R.model([s],now).current.sets,0);
});
test('unknown durations stay unknown and an empty previous week produces no progress claim',()=>{
 const s=workout('duration','2026-12-02T10:00:00+08:00',60,{import_source:{date_confirmed:true,duration_confirmed:false}});
 const m=R.model([s],now);assert.equal(m.current.workouts,1);assert.equal(m.current.seconds,0);assert.equal(m.current.missingDurations,1);assert.equal(m.previous.workouts,0);assert.deepEqual(m.increases,[]);assert.equal(R.model([],now).current.sets,0);
});
