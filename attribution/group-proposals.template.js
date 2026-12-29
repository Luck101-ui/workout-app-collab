/* Generated offline editorial proposals. Loading never accepts a mapping. */
(function(root,factory){const api=factory(typeof module==='object'?require('./exercise-identity.js'):root?.WorkoutExerciseIdentity);if(typeof module==='object')module.exports=api;else root.WorkoutGroupProposals=api;})(typeof window!=='undefined'?window:globalThis,function(identity){
'use strict';
const DATA=__DATA__;
const {catalogue,proposals,portionCatalogue,previousProposals,currentProposals,emphasisProposals}=DATA,options=catalogue.groups.map(g=>({entity_id:g.id,label:g.label}));
const byTarget=new Map(catalogue.groups.flatMap(g=>[g.id,...g.targets].map(id=>[id,g])));
function evidence(ref){const data=[currentProposals,previousProposals,proposals].find(d=>d.version===ref?.version);if(!data)return null;const e=data.exercises[ref.id],p=data.schema_version===2?e:e&&data.profiles[e.profile_id];return p?{...structuredClone(p),name:e.name,note:e.note||'',reference:{id:ref.id,version:data.version},sources:[...new Set([...p.sources,...Object.values(p.assessments||{}).flatMap(a=>a.evidence_ids)])].map(id=>({id,...data.sources[id]}))}:null;}
// Parent pickers show today's verified library title. Leave the original
// evidence and revision labels untouched for historical review.
const parentName=(id,entry)=>identity?.resolve({id,name:entry.name})?.name||entry.name;
const parentOptions=Object.entries(currentProposals.exercises).filter(([,e])=>e.roles?.length).map(([id,e])=>({id,name:parentName(id,e)})).sort((a,b)=>a.name.localeCompare(b.name));
function parent(e){const id=e?.muscle_parent_id,entry=currentProposals.exercises[id];return id&&id!==e.id&&!currentProposals.exercises[e.id]&&entry?.roles?.length?{id,name:parentName(id,entry)}:null;}
function proposal(e){
 const from=parent(e),id=from?.id||e?.id,entry=currentProposals.exercises[id];
 if(!Object.hasOwn(currentProposals.exercises,id))return null;
 // Imported children use their guidance parent. Non-supplied editorial records still require the original name.
 if(!from&&!(identity?.has(id)?identity.matches(e,entry.name):e.name?.trim()===entry.name))return null;
 const p=evidence({id,version:currentProposals.version});
 return from?{...p,inherited_from:from}:p;
}
function toGroups(rows){const result=new Map(),rank={none:1,indirect:2,direct:3};for(const r of rows||[]){const g=byTarget.get(r.target_id);if(!g)throw Error('This mapping contains a target outside the current taxonomy.');const volume=r.volume||(r.role==='direct'?'direct':r.role==='assisting'?'indirect':'none'),value={target_id:g.id,role:r.role,volume};if(!result.has(g.id)||rank[volume]>rank[result.get(g.id).volume])result.set(g.id,value);}return [...result.values()];}
return {parent,parentOptions,emphasisProposals,catalogue,options,proposal,evidence,toGroups,byTarget,proposals,portionCatalogue,previousProposals,currentProposals};
});
