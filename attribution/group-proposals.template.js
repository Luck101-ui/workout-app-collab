/* Generated offline editorial proposals. Loading never accepts a mapping. */
(function(root,factory){const api=factory(typeof module==='object'?require('./exercise-identity.js'):root?.WorkoutExerciseIdentity);if(typeof module==='object')module.exports=api;else root.WorkoutGroupProposals=api;})(typeof window!=='undefined'?window:globalThis,function(identity){
'use strict';
const DATA=__DATA__;
const {catalogue,proposals,portionCatalogue,previousProposals,currentProposals,supplement,reviewChecks,emphasisProposals}=DATA,options=catalogue.groups.map(g=>({entity_id:g.id,label:g.label}));
const byTarget=new Map(catalogue.groups.flatMap(g=>[g.id,...g.targets].map(id=>[id,g])));
const checks=new Map(reviewChecks.checks.flatMap(check=>check.exercises.map(id=>[id,check])));
function evidence(ref){
 const data=[supplement,currentProposals,previousProposals,proposals].find(d=>d.version===ref?.version);
 if(!data||!Object.hasOwn(data.exercises,ref.id))return null;
 const e=data.exercises[ref.id],p=data.schema_version===2?e:data.profiles[e.profile_id];
 if(!p)return null;
 const ids=new Set([...p.sources,...Object.values(p.assessments||{}).flatMap(a=>a.evidence_ids)]);
 return {...structuredClone(p),name:e.name,note:e.note||'',reference:{id:ref.id,version:data.version},
  sources:[...ids].map(id=>({id,...data.sources[id]}))};
}
// Presentation notes are independent of the evidence retained with old reviews.
function reviewCheck(p){
 if(!p)return null;
 if(p.reference?.version===reviewChecks.proposal_version){
  const check=checks.get(p.reference.id);
  if(check)return {text:check.text,sources:check.sources.filter(id=>!p.sources.some(s=>s.id===id))
   .map(id=>({id,...(reviewChecks.sources[id]||currentProposals.sources[id])}))};
 }
 if(p.reference?.version===supplement.version && p.roles.length && p.roles.every(r=>r.volume==='none'))
  return {text:'This assumes technique or power work. The suggested muscles show involvement only. Edit the volume choices if you count these as working sets.',sources:[]};
 return p.attention?{text:p.attention,sources:[]}:null;
}
// Parent pickers show today's verified library title. Leave the original
// evidence and revision labels untouched for historical review.
const parentName=(id,entry)=>identity?.resolve({id,name:entry.name})?.name||entry.name;
const roots={...currentProposals.exercises,...supplement.exercises};
const parentOptions=Object.entries(roots).filter(([,e])=>e.roles?.length)
 .map(([id,e])=>({id,name:parentName(id,e)})).sort((a,b)=>a.name.localeCompare(b.name));
function eligibleParents(e){
 if(Object.hasOwn(currentProposals.exercises,e?.id))return [];
 return Object.hasOwn(supplement.exercises,e?.id)
  ? parentOptions.filter(p=>Object.hasOwn(currentProposals.exercises,p.id)) : parentOptions;
}
function parent(e){
 const id=e?.muscle_parent_id;
 if(!id||id===e.id||!Object.hasOwn(roots,id))return null;
 const option=eligibleParents(e).find(p=>p.id===id);
 return option?{...option}:null;
}
function proposal(e){
 // Explicit parent choices made before the supplement still take priority.
 const from=parent(e),id=from?.id||e?.id;
 const data=Object.hasOwn(supplement.exercises,id)?supplement:currentProposals;
 if(!Object.hasOwn(data.exercises,id))return null;
 const entry=data.exercises[id];
 if(!from&&!(identity?.has(id)?identity.matches(e,entry.name):e.name?.trim()===entry.name))return null;
 const p=evidence({id,version:data.version});
 return from?{...p,inherited_from:from}:p;
}
function toGroups(rows){const result=new Map(),rank={none:1,indirect:2,direct:3};for(const r of rows||[]){const g=byTarget.get(r.target_id);if(!g)throw Error('This mapping contains a target outside the current taxonomy.');const volume=r.volume||(r.role==='direct'?'direct':r.role==='assisting'?'indirect':'none'),value={target_id:g.id,role:r.role,volume};if(!result.has(g.id)||rank[volume]>rank[result.get(g.id).volume])result.set(g.id,value);}return [...result.values()];}
return {parent,parentOptions,eligibleParents,supplement,reviewCheck,emphasisProposals,catalogue,options,proposal,evidence,toGroups,byTarget,proposals,portionCatalogue,previousProposals,currentProposals};
});
