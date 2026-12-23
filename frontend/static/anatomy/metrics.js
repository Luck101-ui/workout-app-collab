import {historyMetrics} from './history.js';
// Layered snapshots only expose separately reviewed anatomy to detailed shading.
function recordedRoles(a){return a?.mapping_version===2?(a.anatomy?.status==='reviewed'?a.anatomy.roles:[]):a?.roles||[];}
/* Pure display rules. No current-library inference for historical sets. */
export function exposure(sessions,targets,now=Date.now(),windowHours=72,role='direct'){
 const ids=new Set(targets.map(t=>t.entity_id)), result=Object.fromEntries([...ids].map(id=>[id,{last:null,direct:0,assisting:0,intensity:0}]));
 const cutoff=now-windowHours*3600000;let unknown=0,explicitNone=0,eligible=0,groupOnly=0;const seen=new Set();
 for(const session of sessions||[]){
  if(!['completed','active'].includes(session.status))continue;
  for(const ex of session.exercises||[])for(const set of ex.sets||[]){
   if(!set.completed||set.type==='warmup')continue;
   const time=Date.parse(set.completed_at||session.ended_at||session.started_at),key=[session.id,ex.id,set.id].join(':');
   if(!Number.isFinite(time)||time>now||time<cutoff||seen.has(key))continue;seen.add(key);eligible++;
   // Explicit set null suppresses an exercise-level fallback.
   const mapping=Object.hasOwn(set,'muscle_attribution')?set.muscle_attribution:ex.muscle_attribution;
   if(!mapping||mapping.catalogue_id!=='workout.hypertrophy.luck101'||!['1.0.0','1.1.0','1.2.0','1.3.0'].includes(mapping.catalogue_version)){unknown++;continue;}
   if(!mapping.roles?.length){explicitNone++;continue;}
   if(mapping.roles.some(r=>r.target_id.startsWith('muscle-group.')))groupOnly++;
   const counted=new Set();
   for(const r of recordedRoles(mapping)){const exposureRole=mapping.catalogue_version!=='1.0.0'?(r.volume==='direct'?'direct':r.volume==='indirect'?'assisting':null):r.role;if(!ids.has(r.target_id)||!['direct','assisting'].includes(exposureRole)||counted.has(r.target_id))continue;counted.add(r.target_id);const item=result[r.target_id];item[exposureRole]++;if(exposureRole===role||role==='both')item.last=Math.max(item.last??0,time);}
  }
 }
 for(const item of Object.values(result))if(item.last!==null)item.intensity=Math.max(0,1-(now-item.last)/(windowHours*3600000));
 return {targets:result,unknown,explicitNone,eligible,groupOnly};
}
export function exerciseHighlights(exercise,targets){
 const allowed=new Set(targets.map(t=>t.entity_id));const mapping=exercise?.muscle_attribution;
 if(!mapping||mapping.catalogue_id!=='workout.hypertrophy.luck101'||!['1.0.0','1.1.0','1.2.0','1.3.0'].includes(mapping.catalogue_version)||!Array.isArray(mapping.roles))return {status:'unmapped',targets:{}};
 if(!mapping.roles.length)return {status:'none',targets:{}};
 const groups=(mapping.mapping_version===2?(mapping.anatomy?.status==='reviewed'?recordedRoles(mapping):mapping.roles):mapping.roles).filter(r=>r.target_id.startsWith('muscle-group.')),specific=Object.fromEntries(recordedRoles(mapping).filter(r=>allowed.has(r.target_id)).map(r=>[r.target_id,{role:r.role,intensity:1}]));
 return {detailStatus:mapping.mapping_version===2?(mapping.anatomy_review?'Deferred edits':mapping.anatomy.status):'reviewed',status:groups.length?(Object.keys(specific).length?'mixed':'groups'):'mapped',targets:specific,groups};
}

// Retained entry point; shares the current recovery rule with the live viewer.
export function fatigue(sessions,targets,now=Date.now(),recoveryHours=48){
 return historyMetrics(sessions,targets,{now,recoveryHours,kind:'fatigue',includeEstimates:false});
}
