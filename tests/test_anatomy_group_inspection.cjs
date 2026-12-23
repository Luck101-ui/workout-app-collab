const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../static/mapping.js'),groups=require('../static/taxonomy.js').groups,targets=require('../static/anatomy/mapping.json').targets;
const load=()=>import('../static/anatomy/group-inspection.js'),now=Date.parse('2026-12-12T10:00:00+08:00');
const row=(target_id,volume='direct')=>({target_id,volume,role:volume==='direct'?'direct':volume==='indirect'?'assisting':'stabilizing'});
const attr=roles=>({catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.1.0',source:'manual',roles});
const session=(id,roles,age=12,name=id)=>({id,name:'Workout '+id,status:'completed',started_at:new Date(now-age*3600000-1000).toISOString(),ended_at:new Date(now-age*3600000).toISOString(),exercises:[{id:'instance-'+id,exercise_id:'exercise-'+id,name,muscle_attribution:attr(roles),sets:[{id:'set-'+id,type:'normal',completed:true,completed_at:new Date(now-age*3600000).toISOString()}]}]});
const inspect=async(s,options={})=>{const I=await load(),g=I.inspectionGroups(groups,targets).find(g=>g.id==='muscle-group.chest');return I.inspectGroup(g,targets,{sessions:s,exercises:[]},{now,kind:'fatigue',mapper:M,groups,source:'recorded',...options})};
test('whole canonical group includes both sides, disjoint areas, unchanged history colours and full contributors',async()=>{
 const a=session('press',[row('muscle.pectoralis_major'),row('region.pectoralis_major.clavicular','indirect')]),b=session('fly',[row('region.pectoralis_major.clavicular','indirect')],6),c=session('stabilizer',[row('region.pectoralis_major.sternocostal','none')],1);
 const data=[a,a,b,c],before=JSON.stringify(data),r=await inspect(data),H=await import('../static/anatomy/history.js'),h=H.historyMetrics(data,targets,{now,kind:'fatigue',mapper:M,groups});
 assert.equal(r.intensity,.75);assert.equal(r.exercises.length,3);assert.equal(r.exercises[0].sets.length,1);assert.equal(r.total,1.5);assert.equal(new Set(r.group.parts.flatMap(p=>p.names)).size,r.group.names.length);
 assert(r.group.names.some(n=>/left/i.test(n))&&r.group.names.some(n=>/right/i.test(n)));
 for(const p of r.parts)assert.equal(p.intensity,Math.max(0,...p.names.map(n=>h.surfaces[n]?.intensity||0)));
 assert.equal(JSON.stringify(data),before);assert(!Object.hasOwn(h,'contributions'));
 const collected=H.historyMetrics(data,targets,{now,kind:'fatigue',mapper:M,groups,collectContributions:true}),{contributions,...rest}=collected;assert.deepEqual(rest,h);assert.equal(contributions.length,3);
});
test('area contributors recompute mixed roles and include earlier work even when another area is active',async()=>{
 const s=session('mixed',[row('region.pectoralis_major.clavicular'),row('region.pectoralis_major.sternocostal','indirect')],12),r=await inspect([s]);
 const I=await load(),area=r.group.parts.find(p=>p.id==='region.pectoralis_major.sternocostal'),scoped=I.scopedExercises(r,area.names);
 assert.equal(r.intensity,.75);assert(Math.abs(scoped[0].intensity-.45)<1e-12);assert.equal(scoped[0].sets[0].credit,.5);
 const old=session('old',[row('region.pectoralis_major.sternocostal')],72,'Mixed');old.exercises[0].exercise_id='same';
 const recent=session('recent',[row('region.pectoralis_major.clavicular')],1,'Mixed');recent.exercises[0].exercise_id='same';
 const result=await inspect([old,recent]),only=I.scopedExercises(result,area.names);assert.equal(only.length,1);assert.equal(only[0].current.length,0);assert.equal(only[0].sets.length,1);
});
test('unknown, elapsed, invalid, excluded and future work remain distinct and exercises keep stable identity',async()=>{
 const old=session('old',[row('muscle.pectoralis_major')],49),future=session('future',[row('muscle.pectoralis_major')],-1),warm=session('warm',[row('muscle.pectoralis_major')]),unchecked=session('unchecked',[row('muscle.pectoralis_major')]);warm.exercises[0].sets[0].type='warmup';unchecked.exercises[0].sets[0].completed=false;
 let r=await inspect([old,future,warm,unchecked]);assert(r.known);assert.equal(r.intensity,0);assert.equal(r.exercises.length,1);assert.equal(r.exercises[0].current.length,0);
 r=await inspect([]);assert(!r.known);assert.equal(r.exercises.length,0);
 r=await inspect([session('a',[row('muscle.pectoralis_major')],12,'Same name'),session('b',[row('muscle.pectoralis_major')],6,'Same name')]);assert.equal(r.exercises.length,2);
 const invalid=session('invalid',[row('muscle.pectoralis_major')]);invalid.exercises[0].muscle_attribution=null;r=await inspect([invalid]);assert(!r.known);assert.equal(r.unknown,1);
});
test('estimate switch and current versus recorded mappings are shared with viewer',async()=>{
 const s=session('broad',[row('muscle-group.chest')]),r=await inspect([s]);assert(r.estimated);assert.equal(r.intensity,.75);assert(!(await inspect([s],{includeEstimates:false})).known);
 const missing=session('missing',[]);missing.exercises[0].muscle_attribution=null;const I=await load(),g=I.inspectionGroups(groups,targets).find(g=>g.id==='muscle-group.chest'),data={sessions:[missing],exercises:[{id:missing.exercises[0].exercise_id,muscle_attribution:attr([row('muscle.pectoralis_major')])}]};
 assert(!I.inspectGroup(g,targets,data,{now,kind:'fatigue',mapper:M,groups,source:'recorded'}).known);assert(I.inspectGroup(g,targets,data,{now,kind:'fatigue',mapper:M,groups,source:'current'}).known);
});
test('volume includes whole-group sets without assigning those sets to individual areas',async()=>{
 const s=[session('a',[row('muscle.pectoralis_major'),row('region.pectoralis_major.clavicular')]),session('b',[row('region.pectoralis_major.clavicular','indirect')]),session('old',[row('muscle.pectoralis_major')],240),session('broad',[row('muscle-group.chest')])];
 const r=await inspect(s,{kind:'volume'});assert.equal(r.total,2.5);assert.equal(r.unspecifiedTotal,1);assert.equal(r.exercises.length,3);assert(r.exercises.every(e=>e.current.length===1));
 const I=await load(),part=r.parts.find(p=>p.id==='region.pectoralis_major.clavicular');assert.equal(part.total,1.5);assert(!I.scopedExercises(r,part.names).some(e=>e.name==='broad'));
 const broad=await inspect([s[3]],{kind:'volume'});assert.equal(broad.total,1);assert(broad.parts.every(p=>!p.known&&p.total===0));assert.equal(broad.exercises[0].sets[0].groupOnly,true);
 assert.equal((await inspect(s,{kind:'volume',includeEstimates:false})).total,1.5);
});
