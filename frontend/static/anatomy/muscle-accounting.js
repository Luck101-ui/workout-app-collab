/* Shared, read-only muscle accounting. Estimates never approve or edit mappings. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;root.WorkoutMuscleAccounting=api;})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const credit=kind=>kind==='direct'?1:kind==='indirect'?.5:0;
function effort(set){const e=set.effort;return e&&e.status!=='uncertain'&&['rir','rpe'].includes(e.scale)&&Number.isFinite(e.value)&&e.value>=(e.scale==='rpe'?1:0)&&e.value<=10&&Number.isInteger(e.value*2)?e:null;}
function exclusion(session,ex,set,{active=false,workingOnly=false,now=Date.now()}={}){
 if(!set.completed)return 'Set not completed';
 if(!['completed',...(active?['active']:[])].includes(session.status))return 'Workout not completed';
 if(session.import_source&&!session.import_source.date_confirmed)return 'Imported date not confirmed';
 if(ex.import_source&&!ex.import_source.comparison)return 'Imported exercise not confirmed for analysis';
 if(set.import_source?.uncertain)return 'Imported measurements need review';
 if(set.type==='warmup'&&(workingOnly||!effort(set)))return workingOnly?'Warm-up excluded from recent work':'Warm-up without a recorded effort rating';
 const start=session.started_at||(active?(set.completed_at||session.ended_at):null);
 if(!Number.isFinite(Date.parse(start))||Date.parse(start)>now||set.completed_at&&(!Number.isFinite(Date.parse(set.completed_at))||Date.parse(set.completed_at)>now))return 'Date unavailable or in the future';
 return '';
}
function setupFor(ex,set){return Object.hasOwn(set,'setup')?set.setup:ex.setup||null;}
function resolve(ex,set,library,mapper,{source='current',defaults=false}={}){
 const saved=Object.hasOwn(set,'muscle_attribution')?set.muscle_attribution:ex.muscle_attribution;
 const result=(attribution,origin,extra={})=>({attribution,origin,estimated:false,legacyDefault:false,...extra});
 if(ex.import_source&&!ex.import_source.comparison)return result(null,'excluded',{reason:'Imported exercise not confirmed for analysis'});
 if(source==='recorded')return result(saved,'recorded');
 const e=library.get(ex.exercise_id);if(!e)return result(saved,'recorded');
 const setup=setupFor(ex,set),scoped=setup&&mapper.scope(e,setup);
 const legacyDefault=!!setup&&!Object.hasOwn(setup,'mapping_policy')&&(!setup.execution||setup.execution.style==='unspecified')&&!scoped.muscle_attribution&&!scoped.mapping_review;
 const selected=legacyDefault?{...setup,mapping_policy:'default'}:setup;
 let a=mapper.resolve(e,selected);
 if(mapper.reviewed(a)||a?.anatomy?.status==='reviewed')return result(a,'current',{legacyDefault});
 // Explicit choices, deferred reviews and resets are not replaced by library estimates.
 const blocked=e.muscle_attribution||e.mapping_review||e.mapping_history?.some(h=>h.action==='reset')||scoped?.muscle_attribution||scoped?.mapping_review;
 const inherit=!selected||selected.mapping_policy==='default';
 if(!defaults||blocked||!inherit)return result(a,'current',{legacyDefault,reason:setup?'This variation needs a muscle mapping':'No reviewed mapping'});
 const from=mapper.parent?.(e);
 if(from){
  const parent=library.get(from.id);
  if(parent?.muscle_parent_id)return result(null,'current',{reason:'Invalid muscle guidance parent'});
  if(parent){
   const inherited=resolve({exercise_id:parent.id},{setup:null},library,mapper,{source:'current',defaults:true});
   if(!inherited.attribution)return result(null,'current',{reason:'Parent exercise has no available muscle guidance',inheritedFrom:from});
   if(!inherited.estimated){
    // Only the parent's approved layers transfer. The child remains an estimate.
    a=mapper.layered(inherited.attribution);
    a.roles=mapper.reviewed(inherited.attribution)?a.roles:[];
    a.anatomy.roles=a.anatomy.status==='reviewed'?a.anatomy.roles:[];
    if(!mapper.reviewed(inherited.attribution))return result(null,'current',{reason:'Parent muscle groups need review',inheritedFrom:from});
    return result(a,'library',{estimated:true,legacyDefault,inheritedFrom:from,parentOrigin:'reviewed',reason:'Inherited from '+from.name+'; not reviewed for this variant'});
   }
   return {...inherited,legacyDefault,inheritedFrom:from,parentOrigin:'library',reason:'Library estimate inherited from '+from.name};
  }
 }
 const p=mapper.proposal(e);if(!p?.roles?.length)return result(null,'current',{reason:'No library guidance for this exercise'});
 a=mapper.layered(null,p);return result(a,'library',{estimated:true,legacyDefault,...(p.inherited_from?{inheritedFrom:p.inherited_from,parentOrigin:'library'}:{}),reason:'Library estimate; not a user-reviewed mapping'});
}
function rows(resolved,mapper){
 const a=resolved.attribution;if(!a)return [];
 if(!resolved.estimated)return mapper.analysisRows(a);
 return [...a.roles,...(a.anatomy?.roles||[]).filter(r=>!r.target_id.startsWith('muscle-group.'))];
}
return {credit,effort,exclusion,setupFor,resolve,rows};
});
