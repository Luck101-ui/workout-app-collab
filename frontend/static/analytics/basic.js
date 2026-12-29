/* Read-only distribution projection from current reviews or recorded snapshots. */
(function(root,factory){const api=factory(typeof module==='object'?require('../mapping.js'):root.WorkoutMapping,typeof module==='object'?require('../taxonomy.js'):root.WorkoutTaxonomy,typeof module==='object'?require('../muscle-accounting.js'):root.WorkoutMuscleAccounting);if(typeof module==='object')module.exports=api;else root.WorkoutBasicAnalytics=api;})(typeof window!=='undefined'?window:globalThis,function(M,T,C){
'use strict';
const Periods=typeof module==='object'?require('../time-periods.js'):globalThis.WorkoutTimePeriods;
function effort(set){const e=set.effort;if(!e||e.status==='uncertain'||!['rir','rpe'].includes(e.scale)||typeof e.value!=='number'||!Number.isFinite(e.value)||e.value<(e.scale==='rpe'?1:0)||e.value>10||e.value*2!==Math.round(e.value*2))return null;return {score:e.scale==='rir'?10-e.value:e.value,scale:e.scale,value:e.value};}
function eligible(set){return !!set.completed&&(set.type!=='warmup'||effort(set)!==null);}
function blank(){return {sets:0,direct:0,indirect:0,rated:0,score:0,rirTotal:0,rirCount:0,rpeTotal:0,rpeCount:0};}
function attributionFor(ex,set,library,source='recorded',defaults=false){return C.resolve(ex,set,library,M,{source,defaults});}

function aggregate(sessions,days=30,now=Date.now(),options={}){
 const period=Periods.range(Periods.normalize(days),now),start=period.start;days=period.key;
 const values={},seenSessions=new Set(),seenSets=new Set(),library=new Map((options.exercises||[]).map(e=>[e.id,e])),source=options.source==='current'?'current':'recorded',coverage={current:0,recorded:0,library:0,legacyDefault:0},breakdown={},excluded={};let eligibleSets=0,unknown=0,unattributed=0,outside=0;
 for(const s of sessions||[]){const time=Date.parse(s.started_at);if(!(s.status==='completed'||options.active===true&&s.status==='active')||!Number.isFinite(time)||!Periods.contains(period,time)||time>now||seenSessions.has(s.id))continue;seenSessions.add(s.id);
 for(const e of s.exercises||[])for(const set of e.sets||[]){const key=JSON.stringify([s.id,e.id,set.id]);if(seenSets.has(key))continue;const omitted=C.exclusion(s,e,set,{now,active:options.active===true});if(omitted){excluded[omitted]=(excluded[omitted]||0)+1;continue;}if(set.completed_at&&(!Number.isFinite(Date.parse(set.completed_at))||Date.parse(set.completed_at)>now))continue;seenSets.add(key);eligibleSets++;
 const resolved=attributionFor(e,set,library,source,options.defaults===true),a=resolved.attribution;
 if((!M.reviewed(a)&&!resolved.estimated)||a.roles.some(r=>!T.groupFor(r.target_id))){unknown++;continue;}
 coverage[resolved.origin]++;if(resolved.legacyDefault)coverage.legacyDefault++;
 const contributions=new Map();for(const r of C.rows(resolved,M)){if(!['direct','indirect'].includes(r.volume))continue;const g=T.groupFor(r.target_id);for(const id of (a.mapping_version===2&&r.target_id!==g.id?[r.target_id]:[r.target_id,g.id,'body.'+g.body_region,...(r.target_id===g.id&&!(a.mapping_version===2&&(resolved.estimated?a.anatomy.roles:M.anatomicalRows(a)).some(x=>x.target_id!==g.id&&T.groupFor(x.target_id)?.id===g.id))?[g.id+'.unspecified']:[])])){if(!contributions.has(id)||r.volume==='direct')contributions.set(id,r.volume);}}
 if(!contributions.size){unattributed++;continue;}if(!T.regions.some(r=>contributions.has('body.'+r)))outside++;
 const rating=effort(set);for(const [id,kind] of contributions){
 if((options.setRole==='direct'||options.setRole==='indirect')&&kind!==options.setRole)continue;
 const v=values[id]||=blank();v.sets+=C.credit(kind);v[kind]++;(breakdown[id]??=[]).push({sessionId:s.id,exerciseId:e.exercise_id,setId:set.id,workout:s.name||'Workout',active:s.status==='active',date:s.started_at,exercise:e.name,variation:C.setupFor(e,set)?.execution?.label||'',kind,credit:C.credit(kind),origin:resolved.origin,estimated:resolved.estimated,legacyDefault:resolved.legacyDefault,inheritedFrom:resolved.inheritedFrom||null,parentOrigin:resolved.parentOrigin||null});if(rating){v.rated++;v.score+=rating.score;v[rating.scale+'Total']+=rating.value;v[rating.scale+'Count']++;}}
 }}
 for(const v of Object.values(values)){v.effort=v.rated?v.score/v.rated:null;v.rir=v.rirCount?v.rirTotal/v.rirCount:null;v.rpe=v.rpeCount?v.rpeTotal/v.rpeCount:null;}
 return {days,values,eligible:eligibleSets,unknown,unattributed,outside,start:+start,source,coverage,breakdown,excluded};
}
function axes(key='main'){
 if(key==='main')return T.regions.map(label=>({id:'body.'+label,label,open:'body.'+label}));
 if(key.startsWith('body.'))return T.groupsFor(key.slice(5)).map(g=>({id:g.id,label:g.label,open:g.id}));
 const g=T.groups.find(g=>g.id===key);return g?[{id:g.id+'.unspecified',label:'Group only · members unspecified'},...g.targets.map(id=>({id,label:M.options.find(t=>t.entity_id===id)?.label||id}))]:[];
}
function label(key){return key==='main'?'Body regions':key.startsWith('body.')?key.slice(5):T.groups.find(g=>g.id===key)?.label||M.options.find(t=>t.entity_id===key)?.label||(key.endsWith('.unspecified')?'Portion unspecified':'');}
return {effort,eligible,attributionFor,aggregate,axes,label,blank};
});
