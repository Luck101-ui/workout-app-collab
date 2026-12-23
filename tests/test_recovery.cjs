const {test}=require('node:test'),assert=require('node:assert/strict');
const targets=require('../static/anatomy/mapping.json').targets,groups=require('../static/taxonomy.js').groups,mapper=require('../static/mapping.js');
const now=Date.parse('2026-12-10T09:00:00Z'),hour=3600000;
const row=(target_id,volume='direct')=>({target_id,volume,role:volume==='direct'?'direct':'assisting'});
const attr=roles=>({catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.3.0',roles});
const session=(id,rows,age=0)=>({id,status:'completed',started_at:new Date(now-age*hour).toISOString(),exercises:[{id:'e',name:id,exercise_id:'library',muscle_attribution:attr(rows),sets:[{id:'s',type:'normal',completed:true,completed_at:new Date(now-age*hour).toISOString()}]}]});
const run=async(sessions,options={})=>(await import('../static/anatomy/history.js')).historyMetrics(sessions,targets,{now,kind:'fatigue',groups,mapper,...options});
const chest='muscle.pectoralis_major',get=async(s,o)=>(await run(s,o)).targets[chest];
test('beta weights fade continuously to the exact grey boundary',async()=>{
 for(const [volume,start,half] of [['direct',1,.5],['indirect',.6,.3],['none',.3,.15]]){
  assert.equal((await get([session('a',[row(chest,volume)])])).intensity,start);
  assert.equal((await get([session('a',[row(chest,volume)],24)])).intensity,half);
  assert((await get([session('a',[row(chest,volume)],47.999)])).intensity>0);
  for(const age of [48,72]){const r=await get([session('a',[row(chest,volume)],age)]);assert.equal(r.intensity,0);assert.equal(r.recoveryState,'elapsed');}
 }
 assert.equal((await get([])).recoveryState,'unknown');
});
test('mixed roles use the maximum remaining value, with independent clocks',async()=>{
 const s=[session('direct',[row(chest)],24),session('involved',[row(chest,'none')])],before=JSON.stringify(s);
 let r=await get(s);assert.equal(r.intensity,.5);assert.equal(r.dominant.role,'direct');assert.equal(r.dominant.exercise,'direct');assert.equal(r.elapsedHours,24);
 r=await get([...s,session('indirect',[row(chest,'indirect')])]);assert.equal(r.intensity,.6);assert.equal(r.dominant.role,'indirect');
 assert.equal((await get([session('indirect',[row(chest,'indirect')]),session('involved',[row(chest,'none')])])).intensity,.6);
 assert.equal((await get([session('direct',[row(chest)],60),session('indirect',[row(chest,'indirect')])])).intensity,.6);
 assert.equal(JSON.stringify(s),before);
});
test('repeated sets update their own role clock without stacking or changing volume accounting',async()=>{
 const old=session('old',[row(chest)],24),newer=session('new',[row(chest,'none')]);newer.exercises[0].sets.push({...newer.exercises[0].sets[0],id:'s2'});
 const r=await get([old,newer]);assert.equal(r.intensity,.5);assert.equal(r.direct,1);assert.equal(r.involvement,2);assert.equal(r.total,1);
 const volume=await get([old,newer],{kind:'volume'});assert.equal(volume.direct,1);assert.equal(volume.involvement,0);assert.equal(volume.total,1);
});
test('collection/member overlaps count once per surface and strongest role wins per set',async()=>{
 const s=session('overlap',[row(chest,'indirect'),row('region.pectoralis_major.clavicular','none')]);
 const r=await run([s,s]);const name=targets.find(t=>t.entity_id==='region.pectoralis_major.clavicular').names[0];
 assert.equal(r.surfaces[name].intensity,.6);assert.equal(r.surfaces[name].indirect,1);assert.equal(r.surfaces[name].involvement,0);assert.equal(r.eligible,1);
});
test('leg press saved proposed anatomy shades magnus and involvement without rewriting review or credit',async()=>{
 const p=require('../attribution/exercise_proposals_v3.json').exercises['ex-leg-press'];
 const s=session('Leg Press',[row('muscle-group.adductors')]);s.exercises[0].muscle_attribution={...s.exercises[0].muscle_attribution,mapping_version:2,group_status:'reviewed',anatomy:{status:'proposed',roles:p.roles}};
 const before=JSON.stringify(s),r=await run([s]);assert.equal(r.targets['muscle.adductor_magnus'].intensity,1);assert.equal(r.targets['muscle.rectus_femoris'].intensity,.3);assert.equal(r.surfaces['Left adductor magnus'].intensity,1);assert.equal(r.surfaces['Right adductor magnus'].intensity,1);
 assert.equal(r.targets['muscle.adductor_longus'].recoveryState,'unknown');assert.equal(r.estimatedSets,1);
 assert.equal((await run([s],{includeEstimates:false})).targets['muscle.adductor_magnus'].recoveryState,'unknown');assert.equal(JSON.stringify(s),before);
});
test('none is involvement only, while an explicit empty mapping remains uncoloured',async()=>{
 assert.equal((await get([session('involved',[row(chest,'none')])])).intensity,.3);
 const s=session('empty',[]),r=await run([s]);assert.equal(r.explicitNone,1);assert.equal(r.targets[chest].recoveryState,'unknown');
 const mapped=session('snapshot',[row(chest)]);mapped.exercises[0].sets[0].muscle_attribution=null;
 assert.equal((await get([mapped],{includeEstimates:false})).recoveryState,'unknown');
});
test('legacy main/assisting/stabilizing roles retain supported recovery coverage',async()=>{
 for(const [role,value] of [['direct',1],['assisting',.6],['stabilizing',.3]]){
  const s=session(role,[]);s.exercises[0].muscle_attribution={catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.0.0',roles:[{target_id:chest,role}]};assert.equal((await get([s])).intensity,value);
 }
});
test('excluded or malformed work never resets a clock, active completed work does',async()=>{
 const cases=[session('warm',[row(chest)]),session('unchecked',[row(chest)]),session('future',[row(chest)],-1),session('bad',[row(chest)]),session('discarded',[row(chest)])];
 cases[0].exercises[0].sets[0].type='warmup';cases[1].exercises[0].sets[0].completed=false;cases[3].exercises[0].sets[0].completed_at='bad';cases[4].status='discarded';
 assert.equal((await get(cases)).recoveryState,'unknown');const active=session('active',[row(chest,'indirect')],24);active.status='active';assert.equal((await get([...cases,active])).intensity,.3);
});
test('configurable window rescales all clocks without changing weights; invalid inputs use 48h',async()=>{
 const s=[session('a',[row(chest,'indirect')],24)];assert(Math.abs((await get(s,{recoveryHours:96})).intensity-.45)<1e-12);
 for(const recoveryHours of [0,-1,337,1.2,'bad',Infinity])assert.equal((await get(s,{recoveryHours})).intensity,.3);
});
test('material colours blend opaque grey to red at independently hand-calculated points',async()=>{
 const {recoveryColor}=await import('../static/anatomy/recovery.js');
 assert.equal(recoveryColor(0),0xb9bec1);assert.equal(recoveryColor(1),0xcc1717);assert.equal(recoveryColor(.5),0xc36b6c);assert.equal(recoveryColor(.6),0xc45a5b);assert.equal(recoveryColor(.3),0xbf8c8e);
 assert.equal(recoveryColor(-1),0xb9bec1);assert.equal(recoveryColor(2),0xcc1717);assert.equal(recoveryColor(NaN),0xb9bec1);
});

test('bottom-bar age uses the latest eligible work, independent of the dominant colour clock',async()=>{
 const {latestWork,workAgeLabel}=await import('../static/anatomy/recovery.js');
 const r=await get([session('stronger old work',[row(chest)],8),session('new indirect work',[row(chest,'indirect')],2)]);
 assert.equal(r.dominant.exercise,'stronger old work');assert.equal(latestWork(r.exposures,now).exercise,'new indirect work');assert.equal(workAgeLabel(latestWork(r.exposures,now).time,now),'2h ago');
 assert.equal(latestWork({future:{time:now+hour},bad:{time:NaN}},now),null);
 assert.equal(workAgeLabel(null,now),'No mapped work');assert.equal(workAgeLabel(now,now),'Just now');assert.equal(workAgeLabel(now-90*60000,now),'1h 30m ago');assert.equal(workAgeLabel(now-60*hour,now),'2d 12h ago');
 const stale=await get([session('old work',[row(chest)],60)]);assert.equal(stale.recoveryState,'elapsed');assert.equal(workAgeLabel(latestWork(stale.exposures,now).time,now),'2d 12h ago');
 const excluded=session('warm-up',[row(chest)],1);excluded.exercises[0].sets[0].type='warmup';const valid=await get([session('last working set',[row(chest)],8),excluded]);assert.equal(workAgeLabel(latestWork(valid.exposures,now).time,now),'8h ago');
});

test('group clocks combine muscle areas and both sides without stacking or resetting stronger work',async()=>{
 const {recentGroupWork,latestWork}=await import('../static/anatomy/recovery.js'),{inspectionGroups}=await import('../static/anatomy/group-inspection.js');
 const list=inspectionGroups(groups,targets),sessions=[session('old biceps',[row('muscle.biceps_brachii')],8),session('new brachialis',[row('muscle.brachialis','indirect')],2),session('old triceps',[row('muscle.triceps_brachii')],60)];
 const result=await run(sessions),before=JSON.stringify(result),summary=recentGroupWork(list,result.surfaces,now,48),biceps=summary['muscle-group.biceps'];
 assert.equal(biceps.intensity,1-8/48);assert.equal(biceps.dominant.exercise,'old biceps');assert.equal(latestWork(biceps.exposures,now).exercise,'new brachialis');
 assert.equal(summary['muscle-group.triceps'].recoveryState,'elapsed');assert.equal(summary['muscle-group.quads'].recoveryState,'unknown');
 for(const group of list)assert.equal(summary[group.id].intensity,Math.max(0,...group.names.map(n=>result.surfaces[n]?.intensity||0)));
 assert.equal(JSON.stringify(result),before);
 const broad=await run([session('group curl',[row('muscle-group.biceps')],1)]),estimated=recentGroupWork(list,broad.surfaces,now);
 assert.equal(latestWork(estimated['muscle-group.biceps'].exposures,now).estimated,true);
 const reviewed=await run([session('group curl',[row('muscle-group.biceps')],1)],{includeEstimates:false});
 assert.equal(recentGroupWork(list,reviewed.surfaces,now)['muscle-group.biceps'].recoveryState,'unknown');
});
