const {test}=require('node:test'),assert=require('node:assert/strict');
const B=require('../static/analytics/basic.js'),E=require('../static/exercise-analytics.js'),A=require('../static/analytics/shared.js'),M=require('../static/mapping.js');
const now=Date.parse('2026-12-16T12:00:00+08:00');
const attribution={catalogue_id:M.catalogue.catalogue_id,catalogue_version:'1.1.0',roles:[{target_id:'muscle.biceps_brachii',role:'direct',volume:'direct'},{target_id:'muscle.brachioradialis',role:'assisting',volume:'indirect'}]};
function workout(id='live',status='active',started_at='2026-12-16T09:00:00+08:00'){
 return {id,name:id,status,started_at,ended_at:status==='completed'?'2026-12-16T10:00:00+08:00':null,exercises:[{id:'exercise-row',exercise_id:'curl',name:'Curl',measurement:'weight_reps',muscle_attribution:attribution,sets:[{id:'s1',completed:true,completed_at:'2026-12-16T09:10:00+08:00',type:'normal',weight:60,reps:5},{id:'s2',completed:false,type:'normal',weight:80,reps:5}]}]};
}
const muscle=rows=>B.aggregate(rows,30,now,{active:true});
const lift=(rows,options={})=>E.model(rows,'curl',{active:true,range:'30',...options},now).series;
test('active opt-in counts checked sets while completed-only projections stay unchanged',()=>{
 const live=workout(),before=JSON.stringify(live);
 assert.equal(B.aggregate([live],30,now).eligible,0);assert.equal(A.records([live],now).length,0);assert.equal(E.model([live],'curl',{},now).series.weight.length,0);
 assert.equal(muscle([live]).eligible,1);assert.equal(muscle([live]).values['body.Arms'].sets,1);assert.equal(muscle([live]).values['muscle-group.forearms'].sets,.5);
 assert.equal(muscle([live]).breakdown['body.Arms'][0].active,true);
 const points=lift([live]);assert.equal(points.estimated[0].value,70);assert.equal(points.weight[0].value,60);assert.equal(points.volume[0].value,300);assert.equal(points.reps[0].value,5);assert.equal(points.pr[0].value,70);assert(points.weight[0].rows[0].active);
 assert.equal(JSON.stringify(live),before);
});
test('checking, correcting, unchecking and deleting a set recomputes the current point',()=>{
 const live=workout();live.exercises[0].sets[1].completed=true;
 assert.equal(muscle([live]).eligible,2);assert.equal(lift([live]).weight.length,1);assert.equal(lift([live]).weight[0].value,80);assert.equal(lift([live]).volume[0].value,700);
 live.exercises[0].sets[1].weight=70;assert.equal(lift([live]).volume[0].value,650);
 live.exercises[0].sets[0].completed=false;assert.equal(muscle([live]).eligible,1);assert.equal(lift([live]).volume[0].value,350);
 live.exercises[0].sets.splice(1,1);assert.equal(muscle([live]).eligible,0);assert.equal(lift([live]).weight.length,0);
});
test('finishing retains one contribution and discarding removes the active contribution',()=>{
 const old=workout('old','completed','2026-12-14T09:00:00+08:00'),live=workout(),before=lift([old,live]);
 live.status='completed';live.ended_at=new Date(now).toISOString();const after=lift([old,live]);
 for(const key of ['estimated','weight','volume','reps','pr'])assert.deepEqual(after[key].map(p=>[p.sessionId,p.value]),before[key].map(p=>[p.sessionId,p.value]));
 assert.equal(muscle([old,live]).eligible,2);assert.equal(after.weight.at(-1).rows[0].active,false);
 live.status='discarded';assert.equal(muscle([old,live]).eligible,1);assert.equal(lift([old,live]).weight.length,1);
});
test('selected periods, future dates, exercise and recorded setup still partition live results',()=>{
 const old=workout('old','active','2026-11-16T09:00:00+08:00'),edge=workout('edge','active','2026-11-17T00:00:00+08:00'),future=workout('future','active','2026-12-17T09:00:00+08:00');
 assert.equal(muscle([old,edge,future]).eligible,1);assert.deepEqual(lift([old,edge,future]).weight.map(p=>p.sessionId),['edge']);assert.equal(lift([old],{range:'all'}).weight.length,1);
 const live=workout();live.exercises[0].exercise_id='other';assert.equal(lift([live]).weight.length,0);
 const history=workout('history','completed'),different=workout();different.exercises[0].sets[0].setup={equipment_id:'cable',equipment_name:'Cable',confirmed:true};
 assert.deepEqual(lift([history,different],{setup:'unknown'}).weight.map(p=>p.sessionId),['history']);
});
test('warm-up, future completion and import-review exclusions remain intact',()=>{
 const live=workout(),set=live.exercises[0].sets[0];
 set.type='warmup';assert.equal(muscle([live]).eligible,0);assert.equal(lift([live]).weight.length,0);
 set.effort={scale:'rir',value:2};assert.equal(muscle([live]).eligible,1);assert.equal(lift([live]).weight.length,0);
 set.type='normal';set.completed_at='2026-12-17T09:00:00+08:00';assert.equal(muscle([live]).eligible,0);assert.equal(lift([live]).weight.length,0);
 set.completed_at='invalid';assert.equal(muscle([live]).eligible,0);assert.equal(lift([live]).weight.length,0);
 set.completed_at='2026-12-16T09:00:00+08:00';live.import_source={date_confirmed:false};assert.equal(muscle([live]).eligible,0);assert.equal(lift([live]).weight.length,0);
 live.import_source.date_confirmed=true;live.exercises[0].import_source={comparison:false};assert.equal(muscle([live]).eligible,0);assert.equal(lift([live]).weight.length,0);
 delete live.exercises[0].import_source;set.import_source={uncertain:true};assert.equal(muscle([live]).eligible,0);assert.equal(lift([live]).weight.length,0);
});
