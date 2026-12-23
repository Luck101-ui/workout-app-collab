const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../static/mapping.js'),G=require('../static/taxonomy.js').groups;
const targets=require('../static/anatomy/mapping.json').targets;
const load=()=>import('../static/anatomy/history.js');
const now=Date.parse('2026-12-08T12:00:00+08:00');
const attr=(rows)=>({catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.1.0',roles:rows,source:'manual'});
const row=(target_id,volume='direct')=>({target_id,volume,role:volume==='direct'?'direct':volume==='indirect'?'assisting':'stabilizing'});
const session=(id,mapping,time=now-3600000,sets=1)=>({id,status:'completed',started_at:new Date(time-1000).toISOString(),ended_at:new Date(time).toISOString(),exercises:[{id:'e',exercise_id:'library',muscle_attribution:mapping,sets:Array.from({length:sets},(_,i)=>({id:'set'+i,type:'normal',completed:true,completed_at:new Date(time).toISOString()}))}]});
const run=async(s,options={})=>(await load()).historyMetrics(s,targets,{now,mapper:M,groups:G,...options});
test('calendar periods use local Monday/month/year boundaries; rolling ranges end now and clamp leap day',async()=>{
 const {historyRange:R}=await load();
 const local=new Date(2026,11,8,12).getTime();
 assert.equal(R('last7',local).start,local-7*86400000);assert.equal(R('last30',local).start,local-30*86400000);
 for(const [key,start,end] of [['last-week',new Date(2026,10,30),new Date(2026,11,7)],['last-month',new Date(2026,10,1),new Date(2026,11,1)],['last-year',new Date(2025,0,1),new Date(2026,0,1)]]){
  assert.equal(R(key,local).start,+start);assert.equal(R(key,local).end,+end);assert.equal(R(key,local).exclusiveEnd,true);
 }
 assert.equal(R('rolling-year',+new Date(2024,1,29,12)).start,+new Date(2023,1,28,12));
 assert.equal(R('last-week',+new Date(2027,0,4)).start,+new Date(2026,11,28));
 assert.equal(R('last-month',+new Date(2027,0,1)).start,+new Date(2026,11,1));
});
test('range includes its start, excludes calendar end, and excludes future/unchecked/warmup/discarded duplicates',async()=>{
 const {historyRange}=await load(),range=historyRange('last-week',now),a=attr([row('muscle.triceps_brachii')]);
 const valid=session('start',a,range.start),s=[valid,valid,session('end',a,range.end),session('before',a,range.start-1),session('future',a,now+1),{...session('discarded',a,range.start),status:'discarded'}];
 const extra=session('extra',a,range.start,2);extra.exercises[0].sets[0].type='warmup';extra.exercises[0].sets[1].completed=false;s.push(extra);
 assert.equal((await run(s,{range})).eligible,1);
});
test('aggregate uses direct plus half indirect; overlapping parent/member rows count once on each rendered surface',async()=>{
 const a=session('a',attr([row('muscle.pectoralis_major'),row('region.pectoralis_major.clavicular','indirect')]),now-1000,3),b=session('b',attr([row('region.pectoralis_major.clavicular','indirect')]),now-1000,2);
 const r=await run([a,b]);const name=targets.find(t=>t.entity_id==='region.pectoralis_major.clavicular').names[0];
 assert.equal(r.surfaces[name].direct,3);assert.equal(r.surfaces[name].indirect,2);assert.equal(r.surfaces[name].total,4);assert.equal(r.surfaces[name].raw,5);
});
test('saved proposed detail and broad group history produce labelled estimates without changing records',async()=>{
 const a={...attr([row('muscle-group.chest')]),catalogue_version:'1.3.0',mapping_version:2,group_status:'proposed',anatomy:{status:'proposed',roles:[row('region.pectoralis_major.clavicular')]}};
 const s=[session('proposed',a),session('group',attr([row('muscle-group.biceps')]))],before=JSON.stringify(s),r=await run(s,{kind:'fatigue'});
 assert.equal(r.targets['region.pectoralis_major.clavicular'].intensity,47/48);assert.equal(r.targets['muscle.biceps_brachii'].intensity,47/48);assert.equal(r.estimatedSets,2);assert.equal(r.proposedSets,1);assert.equal(r.groupSets,1);
 const strict=await run(s,{kind:'fatigue',includeEstimates:false});assert.equal(strict.mapped,0);assert.equal(strict.unknown,2);assert.equal(JSON.stringify(s),before);
});
test('recorded mode preserves missing, empty and original targets without borrowing current library mappings',async()=>{
 const current={id:'library',muscle_attribution:attr([row('muscle.biceps_brachii')])};
 const unknown=session('unknown',null),none=session('none',attr([])),recorded=session('recorded',attr([row('muscle.triceps_brachii')]));
 const before=JSON.stringify([unknown,none,recorded,current]);
 const r=await run([unknown,none,recorded],{exercises:[current],kind:'fatigue'});
 assert.equal(r.targets['muscle.biceps_brachii'].direct,0);assert.equal(r.targets['muscle.triceps_brachii'].direct,1);assert.equal(r.fallbackSets,0);assert.equal(r.explicitNone,1);assert.equal(r.estimatedSets,0);assert.equal(r.unknown,1);
 assert.equal((await run([unknown],{exercises:[{...current,id:'different'}]})).unknown,1);
 assert.equal((await run([unknown],{exercises:[current],includeEstimates:false})).unknown,1);
 assert.equal(JSON.stringify([unknown,none,recorded,current]),before);
});
test('recorded null never leaks instance or current mappings and invalid catalogue stays unknown',async()=>{
 const s=session('override',attr([row('muscle.triceps_brachii')]));s.exercises[0].sets[0].muscle_attribution=null;
 const r=await run([s],{exercises:[{id:'library',muscle_attribution:attr([row('muscle.biceps_brachii')])}]});
 assert.equal(r.targets['muscle.triceps_brachii'].total,0);assert.equal(r.targets['muscle.biceps_brachii'].estimated,0);assert.equal(r.unknown,1);
 s.exercises[0].sets[0].muscle_attribution={...attr([row('muscle.triceps_brachii')]),catalogue_version:'99'};
 assert.equal((await run([s],{exercises:[{id:'library',muscle_attribution:attr([row('muscle.biceps_brachii')])}]})).unknown,1);
});
test('recovery uses continuous colour with indirect work included and future times excluded',async()=>{
 for(const [age,intensity] of [[0,1],[12,.75],[24,.5],[36,.25],[48,0]])assert.equal((await run([session('s',attr([row('muscle.triceps_brachii')]),now-age*3600000)],{kind:'fatigue'})).targets['muscle.triceps_brachii'].intensity,intensity);
 const s=session('assist',attr([row('muscle.biceps_brachii','indirect')]));assert(Math.abs((await run([s],{kind:'fatigue'})).targets['muscle.biceps_brachii'].intensity-.5875)<1e-12);
 const future=session('future',attr([row('muscle.triceps_brachii')]),now+1);assert.equal((await run([future],{kind:'fatigue'})).eligible,0);
});
test('green scale is neutral for zero, pale for fewest, darkest for most, including empty/single/equal counts',async()=>{
 const {setColor,greenScale}=await load();assert.equal(setColor(0,0),greenScale.neutral);assert.equal(setColor(0,8),greenScale.neutral);assert.equal(setColor(.5,8),greenScale.low);assert.equal(setColor(8,8),greenScale.high);assert.equal(setColor(1,1),greenScale.high);assert.notEqual(setColor(4,8),setColor(3,8));
});
test('group-only volume shades a display projection without inventing individual-muscle totals',async()=>{
 const a=session('direct',attr([row('muscle-group.chest'),row('muscle-group.chest','indirect')]),now-1000,3),b=session('indirect',attr([row('muscle-group.chest','indirect')]),now-1000,2),s=[a,a,b],before=JSON.stringify(s);
 const r=await run(s,{collectContributions:true}),names=targets.find(t=>t.entity_id==='muscle.pectoralis_major').names;
 assert.equal(r.mapped,5);assert.equal(r.unknown,0);assert.equal(r.estimatedSets,5);assert.equal(r.volumeGroups['muscle-group.chest'].total,4);
 for(const name of names){assert.equal(r.volumeSurfaces[name].total,4);assert.equal(r.volumeSurfaces[name].raw,5);assert.equal(r.surfaces[name],undefined);}
 assert.equal(r.targets['muscle.pectoralis_major'].total,0);assert(r.contributions.every(c=>c.surfaces.length===0&&c.groups.length===1));assert.equal(JSON.stringify(s),before);
 const strict=await run(s,{includeEstimates:false});assert.equal(strict.mapped,0);assert.deepEqual(strict.volumeSurfaces,{});
});
test('current reviewed groups with proposed anatomy use groups while specific approved detail takes priority',async()=>{
 const a={...attr([row('muscle-group.chest')]),catalogue_version:'1.3.0',mapping_version:2,group_status:'reviewed',anatomy:{status:'proposed',roles:[row('region.pectoralis_major.clavicular')]}},s=session('s',null),e={id:'library',muscle_attribution:a},before=JSON.stringify([s,e]);
 let r=await run([s],{source:'current',exercises:[e]});assert.equal(r.mapped,1);assert.equal(r.volumeGroups['muscle-group.chest'].total,1);assert.equal(r.targets['region.pectoralis_major.clavicular'].total,0);
 assert.equal((await run([s],{source:'recorded',exercises:[e]})).mapped,0);assert.equal(JSON.stringify([s,e]),before);
 e.muscle_attribution={...a,anatomy:{...a.anatomy,status:'reviewed'}};r=await run([s],{source:'current',exercises:[e]});assert.deepEqual(r.volumeGroups,{});assert.equal(r.targets['region.pectoralis_major.clavicular'].total,1);assert.deepEqual(Object.keys(r.volumeSurfaces),Object.keys(r.surfaces));for(const name of Object.keys(r.surfaces))for(const key of ['total','direct','indirect','raw'])assert.equal(r.volumeSurfaces[name][key],r.surfaces[name][key]);
});
test('group display respects empty/review-required choices, date range and volume exclusions',async()=>{
 const broad=attr([row('muscle-group.chest')]),s=[session('old',broad,now-30*86400000),session('active',broad),session('unchecked',broad),session('warmup',broad),session('import',broad)];
 s[1].status='active';s[2].exercises[0].sets[0].completed=false;s[3].exercises[0].sets[0].type='warmup';s[4].import_source={date_confirmed:false};assert.equal((await run(s)).mapped,0);
 const a={...broad,catalogue_version:'1.3.0',mapping_version:2,group_status:'proposed',anatomy:{status:'proposed',roles:[]}};assert.equal((await run([session('proposal',a)])).mapped,0);assert.equal((await run([session('none',attr([]))])).explicitNone,1);
});
test('extended rolling ranges and previous three calendar months remain distinct',async()=>{
 const {historyRange:R,periods}=await load(),time=+new Date(2027,1,12,10);
 assert.deepEqual(periods.map(([k])=>k),['7','30','90','365','all','last-week','last-month','last-year','calendar-all']);
 for(const n of [7,14,30,90]){assert.equal(R('last'+n,time).start,time-n*86400000);assert.equal(R('last'+n,time).end,time)}
 const calendar=R('last-3-months',time);assert.equal(calendar.start,+new Date(2026,10,1));assert.equal(calendar.end,+new Date(2027,1,1));assert(calendar.exclusiveEnd);
});
test('custom dates include the entire end day and reject reversed or impossible dates',async()=>{
 const {dateRange:R}=await load(),range=R('2026-03-08','2026-03-08');assert.equal(range.start,+new Date(2026,2,8));assert.equal(range.end,+new Date(2026,2,9));assert(range.exclusiveEnd);
 for(const [s,e] of [['2026-02-30','2026-03-01'],['2026-04-31','2026-05-01'],['2026-12-09','2026-12-08'],['','2026-12-08']])assert.throws(()=>R(s,e),RangeError);
 const mapping=attr([row('muscle.triceps_brachii')]);assert.equal((await run([session('start',mapping,range.start),session('end-day',mapping,range.end-1),session('end-boundary',mapping,range.end)],{now:range.end+1000,range})).eligible,2);
});
test('periodization uses its inclusive date window and missing phases show no unrelated history',async()=>{
 const {historyRange:R}=await load(),phase={id:'p',name:'Build',start_date:'2026-11-01',end_date:'2026-11-30'},range=R('phase',now,{phase});assert.equal(range.label,'Build');assert.equal(range.phaseId,'p');assert.equal(range.start,+new Date(2026,10,1));assert.equal(range.end,+new Date(2026,11,1));
 const missing=R('phase',now);assert(missing.unavailable);assert.equal((await run([session('s',attr([row('muscle.triceps_brachii')]))],{range:missing})).eligible,0);
});
