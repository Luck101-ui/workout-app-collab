/* Optional preset packs are device-local cache data, separate from saved workouts. */
(()=>{
'use strict';
const principles="Heavier loading supports maximal strength; multiple working sets support hypertrophy. Training to failure is not required. These are original starter routines informed by those principles, not clinically tested programs. Exact exercises, RIR targets and block lengths are programming choices. Adjust volume to your experience and recovery.";
const catalogue=window.WorkoutPresetCatalogue, CACHE='workout-preset-packs-v1';
const loaded=new Map([[catalogue.starter.id,catalogue.starter]]),pending=new Map();
function packs(){return catalogue.packs.map(meta=>({...meta,...(loaded.get(meta.id)||{}),starter:meta.starter}));}
const isReady=id=>loaded.has(id);
const isDownloaded=id=>loaded.has(id)&&!catalogue.packs.find(p=>p.id===id)?.starter;
async function decode(response,meta){
 if(!response?.ok)throw Error('This pack could not be downloaded. Try again when connected.');
 const bytes=await response.arrayBuffer();
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
 if(digest!==meta.sha256)throw Error('The pack download was incomplete or has changed. Update the app and try again.');
 const pack=JSON.parse(new TextDecoder().decode(bytes));
 if(pack.id!==meta.id||pack.version!==meta.version||!Array.isArray(pack.days)||pack.days.length!==meta.days.length||pack.days.some(d=>!Array.isArray(d.exercises)))throw Error('This pack is invalid. Update the app and try again.');
 return pack;
}
async function init(){
 try{const cache=await caches.open(CACHE);for(const meta of catalogue.packs.filter(p=>!p.starter)){const response=await cache.match(meta.url);if(response){try{loaded.set(meta.id,await decode(response,meta));}catch{await cache.delete(meta.url);}}}}catch{/* Starter and personal templates still work when optional storage is unavailable. */}
}
async function download(id){
 const meta=catalogue.packs.find(p=>p.id===id);if(!meta)throw Error('This pack is unavailable.');if(isReady(id))return;
 if(pending.has(id))return pending.get(id);
 const task=(async()=>{const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);try{
  const response=await fetch(meta.url,{cache:'no-store',signal:controller.signal}),pack=await decode(response.clone(),meta);
  const cache=await caches.open(CACHE);await cache.put(meta.url,response);loaded.set(id,pack);
 }catch(error){if(error.name==='QuotaExceededError')throw Error('Not enough device storage to download this pack. Remove an unused download and try again.');if(error.name==='AbortError'||error instanceof TypeError)throw Error('Connect to the Workout server to download this pack, then try again.');throw error;}finally{clearTimeout(timeout);pending.delete(id);}})();pending.set(id,task);return task;
}
async function removeDownload(id){
 const meta=catalogue.packs.find(p=>p.id===id);if(!meta||meta.starter)throw Error('The Starter collection is included with the app.');
 const cache=await caches.open(CACHE);await cache.delete(meta.url);loaded.delete(id);
}

const recordId=p=>'split-'+p.id+'-v'+p.version;
function available(p,data){return p.days.flatMap(d=>d.exercises).filter(e=>!data.exercises.some(x=>x.id===e.key&&!x.archived&&['weight_reps','reps','weighted_bodyweight','assisted_bodyweight'].includes(x.measurement))).map(e=>e.key);}
function installed(p,data){return (data.weekly_plans||[]).find(w=>w.id===recordId(p));}
function prepare(packId,data,phaseId=null,uuid=()=>crypto.randomUUID(),dayIndex=null,previewOnly=false){
 const p=loaded.get(packId);if(!p)throw Error('Download this pack before adding it to your library.');
 const single=dayIndex!==null; if(single&&(!Number.isInteger(dayIndex)||!p.days[dayIndex]))throw Error('This template is unavailable.');
 const singleId=recordId(p)+'-single-'+dayIndex;
 if(!previewOnly&&(single?(data.templates||[]).some(t=>t.id===singleId):installed(p,data)))throw Error('These preset templates have already been added. Edit your existing templates.');
 if(available(single?{days:[p.days[dayIndex]]}:p,data).length)throw Error('Some required exercises are unavailable. Sync your exercise library or restore archived exercises before downloading.');
 if(phaseId&&!(data.phases||[]).some(x=>x.id===phaseId&&!x.archived))throw Error('Choose an available periodization period.');
 const notes=`${p.name} · Library v${p.version} · Suggested ${p.weeks}-week block.\n${p.description}\n${p.guidance||''}\n${p.progression}\n${principles}\nSources: ${p.sources.map(s=>s.url).join(' ; ')}`;
 const templates=(single?[p.days[dayIndex]]:p.days).map((d,i)=>({kind:'template',entity:{id:single?singleId:recordId(p)+'-day-'+i,version:0,name:d.name,folder:'',notes,archived:false,pinned:false,exercises:d.exercises.map(spec=>{
 const e=data.exercises.find(x=>x.id===spec.key),roles=window.WorkoutPlanner?.rolesInfo(e);
 return {id:uuid(),exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'Working sets only. Warm up as needed. Choose your own load; keep '+spec.rir+' reps in reserve.',rest_seconds:spec.rest,superset_id:null,setup:null,muscle_roles:roles?.source!=='unmapped'?roles?.roles||e.muscle_roles||null:null,muscle_attribution:e.muscle_attribution?structuredClone(e.muscle_attribution):null,sets:Array.from({length:spec.sets},()=>({id:uuid(),type:'normal',weight:null,reps:null,duration:null,distance:null,effort:null,target_effort:{scale:'rir',value:spec.rir},target_reps:{min:spec.min,max:spec.max},setup:null,completed:false,completed_at:null}))};
 })}}));
 if(single)return templates;
 return [...templates.filter(row=>!data.templates?.some(t=>t.id===row.entity.id)),{kind:'weekly_plan',entity:{id:recordId(p),version:0,name:p.name,notes,week_start:null,phase_id:phaseId,archived:false,pinned:false,slots:p.days.map((d,i)=>({id:'linked-'+uuid(),weekday:d.weekday,template_id:templates[i].entity.id,template:structuredClone(templates[i].entity)}))}}];
}
function preview(packId,data,uuid=()=>crypto.randomUUID()){
 const plan=prepare(packId,data,null,uuid,null,true).at(-1).entity;
 // A catalogue preview can be opened or started before it has library records.
 for(const slot of plan.slots)slot.id=slot.id.slice('linked-'.length);
 return plan;
}
function singles(){return packs().flatMap(p=>p.days.map((d,index)=>({...d,id:p.id+':'+index,pack:p,index})));}
function prepareSingle(key,data){const item=singles().find(x=>x.id===key);if(!item)throw Error('This template is unavailable.');return prepare(item.pack.id,data,null,()=>crypto.randomUUID(),item.index);}
function singleInstalled(item,data){return (data.templates||[]).find(t=>t.id===recordId(item.pack)+'-single-'+item.index);}
window.WorkoutSplitLibrary={get singles(){return singles();},get packs(){return packs();},init,download,removeDownload,isDownloaded,isReady,preview,prepareSingle,singleInstalled,principles,recordId,available,installed,prepare};
})();
