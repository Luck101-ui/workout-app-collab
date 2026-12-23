/* Private profile preferences and completed-workout calendar/metrics. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.WorkoutProfile=api;})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const key='workout.profile',A=typeof module==='object'&&module.exports?require('./avatars.js'):globalThis.WorkoutAvatars;
const metrics=[{id:'workouts',label:'Workouts'},{id:'days',label:'Training days'},{id:'sets',label:'Working sets'},{id:'minutes',label:'Training time'},{id:'volume',label:'Load volume'}];
const defaults={name:'',fullName:'',avatar:'',avatarChosen:false,photo:'',metrics:['workouts','days','sets']};
function normalize(value){const v=value&&typeof value==='object'?value:{};return {avatar:A.valid(v.avatar)?v.avatar:'',avatarChosen:v.avatarChosen===true,photo:A.photo(v.photo),name:typeof v.name==='string'?v.name.trim().slice(0,50):'',fullName:typeof v.fullName==='string'?v.fullName.trim().slice(0,80):'',metrics:Array.isArray(v.metrics)?metrics.filter(m=>v.metrics.includes(m.id)).map(m=>m.id):[...defaults.metrics]};}
function read(){let raw;try{raw=JSON.parse(localStorage.getItem(key));}catch{}const p=normalize(raw);if(!p.avatar){p.avatar=A.defaultId;try{localStorage.setItem(key,JSON.stringify(p));}catch{}}return p;}
function save(value){const p=normalize(value);if(!p.avatar)p.avatar=read().avatar;localStorage.setItem(key,JSON.stringify(p));return p;}
function dayKey(value){const d=new Date(value);return Number.isFinite(d.getTime())?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:'';}
function monthKey(value){return dayKey(value).slice(0,7);}
function monthDate(value){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(value||''))return null;return new Date(Number(value.slice(0,4)),Number(value.slice(5))-1,1,12);}
function shiftMonth(value,delta){const d=monthDate(value);if(!d)return '';d.setMonth(d.getMonth()+delta);return monthKey(d);}
function completed(sessions,now=Date.now()){
 const seen=new Set();return (sessions||[]).filter(s=>{const t=Date.parse(s.started_at);if(s.status!=='completed'||s.import_source&&!s.import_source.date_confirmed||!Number.isFinite(t)||t>now||seen.has(s.id))return false;seen.add(s.id);return true;}).sort((a,b)=>Date.parse(b.started_at)-Date.parse(a.started_at));
}
function calendar(sessions,month=monthKey(Date.now()),now=Date.now()){
 const first=monthDate(month);if(!first)throw new Error('Invalid calendar month');const counts=new Map();
 for(const s of completed(sessions,now)){const day=dayKey(s.started_at);counts.set(day,(counts.get(day)||0)+1);}
 const length=new Date(first.getFullYear(),first.getMonth()+1,0).getDate(),today=dayKey(now),offset=(first.getDay()+6)%7;
 const days=Array.from({length},(_,i)=>{const date=new Date(first.getFullYear(),first.getMonth(),i+1,12),key=dayKey(date);return {key,number:i+1,date,count:counts.get(key)||0,today:key===today,future:key>today};});
 return {month,offset,days,workouts:days.reduce((n,d)=>n+d.count,0),trainingDays:days.filter(d=>d.count).length};
}
function totals(sessions,period='30',now=Date.now()){
 const start=new Date(now);start.setHours(0,0,0,0);if(period==='month')start.setDate(1);else start.setDate(start.getDate()-29);
 const rows=completed(sessions,now).filter(s=>period==='all'||Date.parse(s.started_at)>=start.getTime());
 let seconds=0,sets=0,volume=0,missingDurations=0,missingLoads=0;const days=new Set();
 for(const s of rows){days.add(dayKey(s.started_at));const end=Date.parse(s.ended_at),begin=Date.parse(s.started_at);if((!s.import_source||s.import_source.duration_confirmed)&&Number.isFinite(end)&&end>=begin&&end<=now)seconds+=(end-begin)/1000;else missingDurations++;
  for(const ex of s.exercises||[])for(const set of ex.sets||[]){if(!set.completed||set.type==='warmup')continue;sets++;if(!['weight_reps','weighted_bodyweight'].includes(ex.measurement))continue;
   if((!ex.import_source||ex.import_source.comparison)&&!set.import_source?.uncertain&&typeof set.weight==='number'&&Number.isFinite(set.weight)&&set.weight>=0&&Number.isInteger(set.reps)&&set.reps>=0)volume+=set.weight*set.reps;else missingLoads++;
  }
 }
 return {workouts:rows.length,days:days.size,sets,minutes:Math.round(seconds/60),volume,missingDurations,missingLoads};
}
return {key,defaults,metrics,normalize,read,save,dayKey,monthKey,monthDate,shiftMonth,completed,calendar,totals};
});
