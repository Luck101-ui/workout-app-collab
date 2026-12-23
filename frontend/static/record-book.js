/* Record book projects chosen Records-board results; it never stores performance data. */
(function(root,factory){const api=factory(root?root.WorkoutExerciseRecords:require('./exercise-records.js'));if(typeof module==='object')module.exports=api;if(root)root.WorkoutRecordBook=api;})(typeof window==='undefined'?null:window,R=>{
'use strict';
const limit=3,measurements=['weight_reps','weighted_bodyweight','assisted_bodyweight','reps','duration','distance_duration'];
const metricIds=['weight','volume','reps','duration','distance'];
function validKey(key){return typeof key==='string'&&(metricIds.some(id=>key==='metric:'+id)||/^performance:[1-9]\d{0,5}$/.test(key)&&Number(key.split(':')[1])<=100000);}
function readEntries(records){return Array.isArray(records)?records.filter(e=>e&&typeof e.id==='string'&&typeof e.exerciseId==='string'&&measurements.includes(e.measurement)&&validKey(e.key)).map(e=>({...e,setups:Array.isArray(e.setups)?[...new Set(e.setups.filter(k=>typeof k==='string'))]:null})):[];}
function entries(settings){return readEntries(settings?.records).slice(0,limit);}
function previousEntries(settings){
 const active=entries(settings),ids=new Set(active.map(e=>e.id)),keys=new Set(active.map(identity));
 return [...readEntries(settings?.records).slice(limit),...readEntries(settings?.previousRecords)].filter(e=>{const key=identity(e);if(ids.has(e.id)||keys.has(key))return false;ids.add(e.id);keys.add(key);return true;});
}
function normalizeSettings(settings){return {...settings,records:entries(settings),previousRecords:previousEntries(settings),recordBookVersion:2};}
function identity(e){return JSON.stringify([e.exerciseId,e.measurement,e.key,e.setups===null?null:[...e.setups].sort()]);}
function validate(rows){
 if(!Array.isArray(rows)||rows.length>limit)throw Error('Choose up to three records.');
 if(rows.some(e=>!e||typeof e.id!=='string'||!e.id||typeof e.exerciseId!=='string'||!e.exerciseId||!measurements.includes(e.measurement)||!validKey(e.key)||!(e.setups===null||Array.isArray(e.setups)&&e.setups.length&&e.setups.every(k=>typeof k==='string'))))throw Error('Choose an exercise and a record for each entry.');
 if(new Set(rows.map(e=>e.id)).size!==rows.length)throw Error('A record entry was duplicated. Reopen settings.');
 if(new Set(rows.map(identity)).size!==rows.length)throw Error('That record is already in your Record book.');
 return rows.map(e=>({...e,setups:e.setups===null?null:[...new Set(e.setups)]}));
}
function choices(data,exerciseId,setups=null,now=Date.now(),includeKey=''){
 const exercise=(data.exercises||[]).find(e=>e.id===exerciseId);if(!exercise||!measurements.includes(exercise.measurement))return [];
 const extra=includeKey.startsWith('performance:')?[Number(includeKey.split(':')[1])]:[];
 const board=R.model(data.sessions,exerciseId,exercise.measurement,now,setups,extra);
 return [...board.metrics.filter(m=>m.id!=='estimated').map(m=>({key:'metric:'+m.id,label:m.id==='weight'&&exercise.measurement==='weight_reps'?'Heaviest set':m.id==='volume'?'Highest set volume':m.label,row:m.record?.row||null})),...board.performances.map(p=>({key:'performance:'+p.reps,label:`Best at ${p.reps}+ rep${p.reps===1?'':'s'}`,row:p.best}))];
}
function defaultRecord(exercise,id){
 const metric={weight_reps:'weight',weighted_bodyweight:'weight',assisted_bodyweight:'weight',reps:'reps',duration:'duration',distance_duration:'distance'}[exercise?.measurement];
 if(!metric||exercise.archived)throw Error('Choose an available exercise with supported tracking.');
 return validate([{id,exerciseId:exercise.id,measurement:exercise.measurement,key:'metric:'+metric,setups:null}])[0];
}
function resolve(data,entry,now=Date.now()){
 const exercise=(data.exercises||[]).find(e=>e.id===entry.exerciseId);
 if(!exercise)return {entry,exercise:null,row:null,label:'Exercise unavailable',unavailable:true};
 if(exercise.measurement!==entry.measurement)return {entry,exercise,row:null,label:'Tracking type changed',unavailable:true};
 const choice=choices(data,entry.exerciseId,entry.setups,now,entry.key).find(c=>c.key===entry.key);
 return {entry,exercise,label:choice?.label||'Record unavailable',row:choice?.row||null,unavailable:!choice};
}
return Object.freeze({limit,measurements:Object.freeze([...measurements]),entries,previousEntries,normalizeSettings,validate,choices,defaultRecord,resolve});
});
