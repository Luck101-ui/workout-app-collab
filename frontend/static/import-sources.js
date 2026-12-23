/* Import source registry. Each supported adapter owns its file flow and batch review. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.WorkoutImportSources=api;})(typeof window==='undefined'?null:window,()=>{
'use strict';
const sources=new Map();
function register(source){
 if(!source||typeof source.id!=='string'||!/^[a-z][a-z0-9-]*$/.test(source.id)||['name','format','description'].some(k=>typeof source[k]!=='string'||!source[k].trim())||typeof source.render!=='function'||typeof source.openBatch!=='function'||(source.matchesLegacyBatch!==undefined&&typeof source.matchesLegacyBatch!=='function')||(source.keywords!==undefined&&(!Array.isArray(source.keywords)||source.keywords.some(k=>typeof k!=='string'))))throw Error('Import sources need an ID, name, format, description and working entry/review handlers.');
 if(sources.has(source.id))throw Error('Import source already registered: '+source.id);
 const entry=Object.freeze({...source,keywords:Object.freeze([...(source.keywords||[])])});sources.set(entry.id,entry);return entry;
}
function requireSource(id){const source=sources.get(id);if(!source)throw Error('This import source is not available in this app version. Update the app to check for support.');return source;}
function sourceId(batch,sessions=[]){
 if(batch?.source)return batch.source;
 if(!batch?.id)return null;
 const recorded=sessions.find(s=>s.import_source?.batch_id===batch.id&&s.import_source?.source)?.import_source.source;
 if(recorded)return recorded;
 const matches=[...sources.values()].filter(s=>s.matchesLegacyBatch?.(batch));return matches.length===1?matches[0].id:null;
}
return Object.freeze({register,get:id=>sources.get(id),require:requireSource,list:()=>[...sources.values()],label:id=>sources.get(id)?.name||'Unavailable source',sourceId,searchTerms:()=>[...sources.values()].flatMap(s=>[s.name,s.format,s.description,...s.keywords]).join(' ')});
});
