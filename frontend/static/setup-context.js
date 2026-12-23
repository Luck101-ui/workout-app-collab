/* Execution is part of a setup, separate from printed equipment positions. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;if(root)root.WorkoutSetupContext=api;})(typeof window==='undefined'?null:window,()=>{
'use strict';
const normalize=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
function execution(s){const e=s?.execution;if(!e||e.style==='unspecified')return null;return [e.style,e.style==='custom'?normalize(e.label):''];}
function key(s){if(!s)return 'default';const parts=[s.equipment_id,(s.adjustments||[]).map(f=>[f.id,f.unit,f.value??null]).sort((a,b)=>a[0].localeCompare(b[0]))];const e=execution(s);if(e)parts.push(['execution',...e]);return JSON.stringify(parts);}
function label(s){const e=s?.execution;return e?.style==='custom'?e.label:({hip_hinge:'Hip hinge',spinal_extension:'Spinal extension'})[e?.style]||'';}
function policy(s){return s?.mapping_policy||'review';}
return {key,execution,label,policy};
});
