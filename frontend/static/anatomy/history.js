import './muscle-accounting.js';
import './time-periods.js';
const Periods=globalThis.WorkoutTimePeriods;
const C=globalThis.WorkoutMuscleAccounting;
import {recoveryEstimate,recoveryWindow} from './recovery.js';
/* Display-only history projection. Never edits snapshots or analytics accounting. */
export const periodGroups=Periods.groups;
export const periods=Periods.choices;
export function dateKey(value=new Date()){
 const d=new Date(value);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function localDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new RangeError('Choose valid start and end dates.');
 const [y,m,d]=value.split('-').map(Number),result=new Date(0);result.setFullYear(y,m-1,d);result.setHours(0,0,0,0);
 if(y<1||dateKey(result)!==value)throw new RangeError('Choose valid start and end dates.');return result;
}
const formatDate=value=>new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',year:'numeric'}).format(value);
export function dateRange(startDate,endDate,{key='custom',label='Custom range'}={}){
 const start=localDate(startDate),end=localDate(endDate);if(end<start)throw new RangeError('End date must be on or after start date.');
 end.setDate(end.getDate()+1);
 return {key,start:+start,end:+end,exclusiveEnd:true,label,description:`${formatDate(start)} – ${formatDate(new Date(+end-1))} · both dates included · device local time`};
}
export function historyRange(key='last7',now=Date.now(),options={}){
 if(key==='custom')return dateRange(options.start,options.end);
 if(key==='phase'){
  const p=options.phase;try{if(p)return {...dateRange(p.start_date,p.end_date,{key,label:p.name||'Periodization'}),phaseId:p.id};}catch{}
  return {key,start:0,end:0,exclusiveEnd:true,label:'Phase unavailable',description:'This periodization is no longer available. Choose another phase or time range.',unavailable:true};
 }
 return Periods.range(Periods.normalize(key,'7'),now);
}
export const greenScale={neutral:0xb9bec1,low:0xc9f1da,high:0x087443};
export function setColor(count,max){
 if(!(count>0)||!(max>0))return greenScale.neutral;
 const t=max<=.5?1:Math.min(1,Math.max(0,(count-.5)/(max-.5)));
 return [16,8,0].reduce((color,shift)=>color|(Math.round(((greenScale.low>>shift)&255)*(1-t)+((greenScale.high>>shift)&255)*t)<<shift),0);
}
const valid=a=>a?.catalogue_id==='workout.hypertrophy.luck101'&&['1.0.0','1.1.0','1.2.0','1.3.0'].includes(a.catalogue_version)&&Array.isArray(a.roles);
const rank={direct:3,indirect:2,none:1};
function mappingRows(a,estimates,kind){
 if(!valid(a))return {rows:[],unknown:true};
 let rows=a.roles,estimated=false;
 if(a.mapping_version===2){
  if(a.anatomy?.status==='reviewed')rows=a.anatomy.roles||[];
  else if(estimates&&a.anatomy?.roles?.length){rows=a.anatomy.roles;estimated=true;}
  else if(a.group_status==='reviewed')rows=a.roles;
  else if(estimates){rows=a.roles;estimated=true;}
  else return {rows:[],unknown:true};
 }
 if(!rows.length)return {rows:[],explicitNone:true};
 const result=[];
 for(const row of rows){
  const volume=row.volume||(row.role==='direct'?'direct':row.role==='assisting'?'indirect':'none');
  const inferred=!row.volume&&kind==='volume';
  if(!rank[volume]||(volume==='none'&&kind==='volume')||(inferred&&!estimates))continue;
  result.push({...row,volume,estimated:estimated||inferred});
 }
 return {rows:result,explicitNone:result.length===0,proposed:estimated};
}
function recordedRows(ex,set,library,mapper,estimates,kind,source='recorded'){
 if(mapper&&(source==='current'||kind==='volume')){
  const resolved=C.resolve(ex,set,library,mapper,{source,defaults:estimates}),a=resolved.attribution;
  if(!valid(a)||!resolved.estimated&&!mapper.reviewed(a)&&a.anatomy?.status!=='reviewed')return {rows:[],unknown:true};
  const rows=C.rows(resolved,mapper).filter(r=>kind!=='volume'||['direct','indirect'].includes(r.volume));
  return {rows:rows.map(r=>({...r,estimated:resolved.estimated})),explicitNone:!rows.length,fallback:resolved.origin==='library',proposed:resolved.estimated};
 }
 // Recorded mode never substitutes today's library for a missing snapshot.
 // Recent work may display explicitly stored proposed anatomy as a labelled estimate.
 const recorded=Object.hasOwn(set,'muscle_attribution')?set.muscle_attribution:ex.muscle_attribution;
 return recorded?mappingRows(recorded,estimates,kind):{rows:[],unknown:true};
}
const blank=()=>({direct:0,indirect:0,involvement:0,total:0,raw:0,estimated:0,exposures:{},last:null,intensity:0});
function add(item,row,time,exercise){
 const role=row.volume==='none'?'involvement':row.volume;
 item[role]++;if(role!=='involvement'){item.total+=C.credit(row.volume);item.raw++;}if(row.estimated)item.estimated++;
 const old=item.exposures[role];
 if(!old||time>old.time||(time===old.time&&old.estimated&&!row.estimated))item.exposures[role]={time,exercise,estimated:!!row.estimated};
}
function strongest(map,key,row){const old=map.get(key);if(!old||rank[row.volume]>rank[old.volume]||(rank[row.volume]===rank[old.volume]&&old.estimated&&!row.estimated))map.set(key,row);}
export function historyMetrics(sessions,targets,{now=Date.now(),range=historyRange('last7',now),kind='volume',includeEstimates=true,recoveryHours=48,exercises=[],mapper,groups=[],source='recorded',collectContributions=false}={}){
 const targetById=new Map(targets.map(t=>[t.entity_id,t])),groupById=new Map(groups.map(g=>[g.id,g]));
 const library=new Map(exercises.map(e=>[e.id,e])),seen=new Set();
 const result={...(collectContributions?{contributions:[]}:{}),...(kind==='volume'?{volumeSurfaces:{},volumeGroups:{}}:{}),targets:Object.fromEntries(targets.map(t=>[t.entity_id,blank()])),surfaces:{},eligible:0,mapped:0,unknown:0,explicitNone:0,estimatedSets:0,groupSets:0,fallbackSets:0,proposedSets:0,excluded:{},range};
 for(const session of sessions||[]){
  if(!['active','completed'].includes(session.status))continue;
  for(const ex of session.exercises||[])for(const set of ex.sets||[]){
   const time=Date.parse(set.completed_at||session.ended_at||session.started_at),key=JSON.stringify([session.id,ex.id,set.id]);
   if(seen.has(key))continue;const omitted=C.exclusion(session,ex,set,{active:kind!=='volume',workingOnly:kind!=='volume',now});if(omitted){result.excluded[omitted]=(result.excluded[omitted]||0)+1;continue;}if(!Number.isFinite(time)||time>now)continue;
   const countedAt=kind==='volume'?Date.parse(session.started_at):time;if(kind==='volume'&&(countedAt<range.start||(range.exclusiveEnd?countedAt>=range.end:countedAt>range.end)))continue;
   seen.add(key);result.eligible++;
   const chosen=recordedRows(ex,set,library,mapper,includeEstimates,kind,source),targetRows=new Map(),surfaceRows=new Map(),groupRows=new Map();let broad=false;
   for(const row of chosen.rows){
    const isGroup=row.target_id.startsWith('muscle-group.');
    if(isGroup&&kind==='volume'){broad=true;if(includeEstimates&&groupById.has(row.target_id))strongest(groupRows,row.target_id,row);continue;}if(isGroup&&!includeEstimates)continue;
    const ids=isGroup?groupById.get(row.target_id)?.targets||[]:[row.target_id];
    for(const id of ids){if(!targetById.has(id))continue;strongest(targetRows,id,{...row,estimated:row.estimated||isGroup});if(isGroup)broad=true;}
   }
   // Keep exact anatomical accounting separate from display-only whole-group shading.
   for(const [id,row] of targetRows)for(const name of targetById.get(id).names||[])strongest(surfaceRows,name,row);
   const displayRows=new Map(surfaceRows),displayGroups=[];
   for(const [id,row] of groupRows){
    const names=[...new Set(groupById.get(id).targets.flatMap(target=>targetById.get(target)?.names||[]))];
    // Reviewed anatomical detail already resolves this group's areas for this set.
    if(!names.length||names.some(name=>surfaceRows.has(name)))continue;
    const projected={...row,estimated:true};displayGroups.push({id,role:row.volume,estimated:!!row.estimated});
    add(result.volumeGroups[id]??=blank(),projected,time,ex.name);
    for(const name of names)strongest(displayRows,name,projected);
   }
   if(!targetRows.size&&!displayGroups.length){if(broad)result.groupSets++;if(chosen.explicitNone)result.explicitNone++;else result.unknown++;continue;}
   result.mapped++;if(displayGroups.length||[...targetRows.values()].some(r=>r.estimated))result.estimatedSets++;
   if(broad)result.groupSets++;if(chosen.fallback)result.fallbackSets++;if(chosen.proposed)result.proposedSets++;
   for(const [id,row] of targetRows)add(result.targets[id],row,time,ex.name);
   if(collectContributions)result.contributions.push({key,sessionId:session.id,sessionName:session.name||'Workout',exerciseId:ex.exercise_id||ex.id,exerciseName:ex.name||'Logged exercise',setId:set.id,time,...(kind==='volume'?{groups:displayGroups}:{}),surfaces:[...surfaceRows].map(([name,row])=>({name,role:row.volume==='none'?'involvement':row.volume,estimated:!!row.estimated}))});
   // A collection and a member may overlap. Each set counts once per model surface.
   for(const [name,row] of surfaceRows)add(result.surfaces[name]??=blank(),row,time,ex.name);
   if(kind==='volume')for(const [name,row] of displayRows)add(result.volumeSurfaces[name]??=blank(),row,time,ex.name);
  }
 }
 const hours=recoveryWindow(recoveryHours);
 for(const item of [...Object.values(result.targets),...Object.values(result.surfaces)])Object.assign(item,recoveryEstimate(item.exposures,now,hours));
 return {...result,recoveryHours:hours};
}
