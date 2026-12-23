/* Local nutrition contract. Tracker snapshots replace a provider/day total;
   they never add to manual entries. No provider, credentials or network here. */
((root)=>{
'use strict';
const fields=['calories','protein','carbs','fat'];
const energyUnit=value=>value==='kJ'?'kJ':'kcal';
const displayEnergy=(calories,unit='kcal')=>Math.round(Number(calories)*(energyUnit(unit)==='kJ'?4.184:1)*100000)/100000;
function readEnergy(value,unit='kcal'){
 if(value===''||value===null||value===undefined)return value;
 const factor=energyUnit(unit)==='kJ'?4.184:1;
 if(!['string','number'].includes(typeof value)||!Number.isFinite(Number(value))||Number(value)<0||Number(value)>100000*factor)throw Error('Enter a valid non-negative energy amount.');
 return Number(value)/factor;
}
const empty=()=>({schema_version:1,entries:[],targets:{},snapshots:[]});
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
function validDate(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+'T12:00:00Z');return !isNaN(d)&&d.toISOString().slice(0,10)===value;}
function number(value,key,optional=false){
 if(value===''||value===null||value===undefined){if(optional)return null;throw Error(`Enter ${key}, including 0 if none.`);}
 if(!['string','number'].includes(typeof value)||!Number.isFinite(Number(value))||Number(value)<0||Number(value)>(key==='calories'?100000:10000))throw Error(`Enter a valid non-negative ${key} amount.`);
 return Math.round(Number(value)*100)/100;
}
function totals(input){return Object.fromEntries(fields.map(k=>[k,number(input?.[k],k)]));}
function entry(input){
 if(!validDate(input.date)||input.date>today())throw Error('Choose today or an earlier date.');
 const name=String(input.name||'').trim();if(!name||name.length>120)throw Error('Enter a meal or food name of up to 120 characters.');
 const macros=Object.fromEntries(fields.slice(1).map(k=>[k,number(input[k],k)]));
 const calories=number(input.calories,'calories',true),estimated=calories===null;
 return {date:input.date,name,...macros,calories:estimated?Math.round((macros.protein*4+macros.carbs*4+macros.fat*9)*100)/100:calories,calories_estimated:estimated,source:'manual'};
}
function saveEntry(state,input,id,at){
 const value=entry(input),current=state.entries.find(e=>e.id===input.id);
 if(input.id&&(!current||current.version!==input.version))throw Error('This entry changed or was removed in another tab. Reopen it before editing.');
 const row={...value,id:current?.id||id,version:(current?.version||0)+1,created_at:current?.created_at||at,updated_at:at};
 if(current)state.entries[state.entries.indexOf(current)]=row;else state.entries.push(row);return row;
}
function removeEntry(state,id,version){const index=state.entries.findIndex(e=>e.id===id);if(index<0||state.entries[index].version!==version)throw Error('This entry changed or was removed in another tab. Reopen it before deleting.');state.entries.splice(index,1);}
function targets(input){return Object.fromEntries(fields.map(k=>{const n=number(input[k],k,true);if(n===0)throw Error('Use a positive target, or leave it blank.');return [k,n];}));}
function snapshot(input){
 if(input.schema_version!==1||!/^[-a-z0-9]{1,64}$/.test(input.provider_id||'')||input.provider_id==='manual')throw Error('Unsupported nutrition provider snapshot.');
 const name=String(input.provider_name||'').trim();if(!name||name.length>80||!validDate(input.date))throw Error('A tracker name and valid local date are required.');
 if(typeof input.captured_at!=='string'||!/(Z|[+-]\d{2}:\d{2})$/.test(input.captured_at)||!Number.isFinite(Date.parse(input.captured_at)))throw Error('A timestamp with a timezone is required.');
 return {schema_version:1,provider_id:input.provider_id,provider_name:name,date:input.date,captured_at:new Date(input.captured_at).toISOString(),totals:totals(input.totals)};
}
function applySnapshot(state,input){const row=snapshot(input),index=state.snapshots.findIndex(s=>s.provider_id===row.provider_id&&s.date===row.date),previous=state.snapshots[index];if(previous&&previous.captured_at>=row.captured_at)return previous;if(index<0)state.snapshots.push(row);else state.snapshots[index]=row;return row;}
function summary(state,date,source='manual'){
 if(source!=='manual'){const s=state.snapshots.find(s=>s.provider_id===source&&s.date===date);return {totals:s?.totals||Object.fromEntries(fields.map(k=>[k,0])),entries:[],hasData:!!s,source:state.snapshots.find(s=>s.provider_id===source)?.provider_name||'Another tracker',captured_at:s?.captured_at||null};}
 const entries=state.entries.filter(e=>e.date===date).sort((a,b)=>b.created_at.localeCompare(a.created_at)||a.id.localeCompare(b.id));
 return {totals:Object.fromEntries(fields.map(k=>[k,Math.round(entries.reduce((n,e)=>n+e[k],0)*100)/100])),entries,hasData:entries.length>0,source:'Manual · This device',estimated:entries.some(e=>e.calories_estimated)};
}
const api={energyUnit,displayEnergy,readEnergy,fields,empty,today,validDate,entry,saveEntry,removeEntry,targets,snapshot,applySnapshot,summary};
if(typeof module!=='undefined')module.exports=api;else root.WorkoutNutrition=api;
})(typeof window==='undefined'?globalThis:window);
