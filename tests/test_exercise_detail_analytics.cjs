const assert=require('node:assert/strict'),M=require('../static/exercise-analytics.js');
const now=Date.parse('2026-12-10T08:00:00Z');
const set=(weight,reps,extra={})=>({weight,reps,type:'normal',completed:true,...extra});
const session=(id,date,sets,extra={})=>({id,name:id,status:'completed',started_at:date,exercises:[{exercise_id:'press',name:'Press',measurement:'weight_reps',sets}],...extra});
const data=[session('old','2026-10-01T08:00:00Z',[set(100,1)]),session('boundary','2026-11-10T16:00:00Z',[set(50,5),set(40,10),set(999,5,{type:'warmup'}),set(999,5,{completed:false})]),session('recent','2026-12-09T08:00:00Z',[set(60,12)]),session('active','2026-12-09T08:00:00Z',[set(999,1)],{status:'active'}),session('future','2027-01-01',[set(999,1)])];
const before=JSON.stringify(data),m=M.model(data,'press',{range:'30'},now);
assert.deepEqual(m.series.volume.map(p=>p.value),[650,720]);assert.equal(m.series.estimated.length,1);assert.equal(m.series.pr[0].value,100);assert.equal(m.series.pr[0].rows[0].sessionId,'old');assert.equal(m.series.reps.at(-1).value,12);assert.equal(m.series.weight.at(-1).value,60);assert.equal(M.model(data,'missing',{},now).setups.length,0);
const setup={equipment_id:'bench-1',equipment_name:'Bench',confirmed:true,adjustments:[]};const second=[...data,session('other-setup','2026-12-08T08:00Z',[set(200,1,{setup})])];const split=M.model(second,'press',{setup:'unknown'},now);assert.equal(split.setups.length,2);assert.equal(split.series.weight.at(-1).value,60);assert.equal(M.model(data,'press',{range:'invalid',setup:'deleted'},now).range,'all');assert.equal(JSON.stringify(data),before);console.log('PASS: hand-calculated values, calendar cutoff, PR history, exercise/setup isolation, missing data, status/future/warm-up exclusions and nonmutation.');

// Goal summaries compare eligible workouts within the same range/setup, without inventing progress.
assert.deepEqual(M.progressionSummary(M.model([], 'press', {}, now)),{latest:null,date:null,change:null,previousDate:null,workouts:0});
assert.equal(M.progressionSummary(m).change,null);assert.equal(M.progressionSummary(m).workouts,2);
const comparison=M.progressionSummary(M.model([session('a','2026-12-01',[set(60,5)]),session('b','2026-12-05',[set(65,5)]),session('c','2026-12-09',[set(200,1,{setup})])],'press',{setup:'unknown'},now));
assert(Math.abs(comparison.latest-75.8333333333)<1e-7);assert(Math.abs(comparison.change-5.8333333333)<1e-7);assert.equal(comparison.workouts,2);
const decline=M.progressionSummary(M.model([session('a','2026-12-01',[set(70,5)]),session('b','2026-12-05',[set(60,5)])],'press',{},now));assert(decline.change<0);
console.log('PASS: progression summary empty/single-workout states, range/setup isolation and positive/negative change.');

// Dashboard scales use readable intervals around the first visible result, expanding for new extremes.
assert.deepEqual(M.progressionScale([85.3]),{min:70,max:100,step:10,ticks:[70,80,90,100]});
assert.deepEqual(M.progressionScale([85.3,91,98]),M.progressionScale([85.3]));
assert.deepEqual(M.progressionScale([85.3,105]).ticks,[70,80,90,100,110]);
assert.deepEqual(M.progressionScale([85.3*2.2046226218]).ticks,[160,180,200,220]);
for(const values of [[0],[.01],[.3],[1],[85.3,32],[85.3,250],[200,40,350],[10,50000],[6000,7500,8100],[NaN,Infinity,-5,85.3]]){
 const original=values.slice(),scale=M.progressionScale(values),valid=values.filter(v=>Number.isFinite(v)&&v>=0);
 assert(scale.min>=0&&scale.max>scale.min&&scale.step>0);assert(scale.ticks.length>=3&&scale.ticks.length<=7);assert.equal(new Set(scale.ticks).size,scale.ticks.length);
 for(const value of valid)assert(value>=scale.min&&value<=scale.max,`${value} clipped by ${JSON.stringify(scale)}`);
 for(let i=1;i<scale.ticks.length;i++)assert(Math.abs(scale.ticks[i]-scale.ticks[i-1]-scale.step)<1e-8);
 assert.deepEqual(values,original);
}
assert(M.progressionScale([1,3,17],true).ticks.every(Number.isInteger));
console.log('PASS: readable first-result scale, stable in-range axes, range expansion, pounds, tiny/flat/large values, integer reps and no clipping or mutation.');

// Inspect the actual winning sets, retaining ties and original slot numbers.
const evidence=[session('tie','2026-12-01T15:50:00Z',[set(200,1,{type:'warmup'}),set(50,5),set(60,5),set(70,1),set(20,12)])];
const snapshot=JSON.stringify(evidence),points=M.model(evidence,'press',{},now).series;
assert.deepEqual(M.sourceRows(points.estimated[0],'estimated').map(r=>r.index),[3,4]);
assert.deepEqual(M.sourceRows(points.weight[0],'weight').map(r=>r.index),[4]);
assert.deepEqual(M.sourceRows(points.reps[0],'reps').map(r=>r.index),[5]);
assert.deepEqual(M.sourceRows(points.volume[0],'volume').map(r=>r.index),[2,3,4,5]);
assert.equal(M.sourceRows(m.series.pr[0],'pr')[0].sessionId,'old');
const shifted=M.model([session('earlier','2026-11-01',[set(20,5)]),...evidence],'press',{},now).series.estimated;
assert.equal(M.pointKey('press','unknown','estimated',points.estimated[0]),M.pointKey('press','unknown','estimated',shifted[1]));
assert.notEqual(M.pointKey('press','unknown','estimated',points.estimated[0]),M.pointKey('press','unknown','volume',points.estimated[0]));
assert.equal(JSON.stringify(evidence),snapshot);
console.log('PASS: source winners/ties, original set numbers, volume contributors, carried PRs, stable point identities and nonmutation.');
