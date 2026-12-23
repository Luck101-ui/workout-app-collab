/* Dashboard projections and private, device-local journal validation. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;if(root)root.WorkoutNeeds=api;})(typeof window!=='undefined'?window:null,()=>{
'use strict';
const Periods=typeof module==='object'?require('./time-periods.js'):globalThis.WorkoutTimePeriods;
const DAY=86400000,copy=x=>JSON.parse(JSON.stringify(x));
const date=(value=new Date())=>{const d=new Date(value);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T12:00:00Z'))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
const addDays=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*DAY).toISOString().slice(0,10);
const monday=d=>addDays(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));
function completed(data,start,end,now=Date.now()){const seen=new Set();return (data.sessions||[]).filter(s=>{const time=Date.parse(s.started_at),day=date(time);if(s.archived||s.status!=='completed'||!Number.isFinite(time)||time>now||day<start||day>end||seen.has(s.id))return false;seen.add(s.id);return true;});}
function weekly(data,opts={},today=date(),now=Date.now()){
 const start=monday(today),end=addDays(start,6),sessions=completed(data,start,end,now),plan=(data.weekly_plans||[]).find(p=>p.id===opts.planId&&!p.archived&&!p.deleted);
 const slots=plan&&(!plan.week_start||plan.week_start===start)?(plan.slots||[]).filter(s=>s.template&&!s.template.archived):[];
 const counts=new Map();for(const s of sessions){const w=s.plan_snapshot?.weekly_plan;if(!plan||!w||w.id!==plan.id)continue;const k=w.weekday+'|'+w.template_id;counts.set(k,(counts.get(k)||0)+1);}
 const planned=slots.map(s=>{const key=s.weekday+'|'+s.template.id,done=(counts.get(key)||0)>0;if(done)counts.set(key,counts.get(key)-1);return {id:s.id,name:s.template.name,date:addDays(start,s.weekday),done};});
 const mode=opts.mode==='planned'?'planned':'count',target=mode==='planned'?planned.length:Number(opts.target)||null,value=mode==='planned'?planned.filter(s=>s.done).length:sessions.length;
 return {start,end,sessions,planned,mode,target,value,remaining:target==null?null:Math.max(0,target-value),plan};
}
function effort(data,opts={},today=date(),now=Date.now()){
 const period=Periods.range(Periods.normalize(opts.days,'7'),now),days=period.key,rows=completed(data,'0000-01-01',today,now).filter(s=>Periods.contains(period,s.started_at)),buckets={rpe:{},rir:{}};let total=0,rated=0;
 for(const s of rows)for(const e of s.exercises||[]){if(opts.exerciseId&&e.exercise_id!==opts.exerciseId)continue;for(const set of e.sets||[]){if(!set.completed||set.type==='warmup')continue;total++;const r=set.effort;if(!r||r.status==='uncertain'||!Object.hasOwn(buckets,r.scale)||typeof r.value!=='number'||!Number.isFinite(r.value)||r.value<(r.scale==='rpe'?1:0)||r.value>10||r.value*2!==Math.round(r.value*2))continue;rated++;buckets[r.scale][r.value]=(buckets[r.scale][r.value]||0)+1;}}
 return {days,periodLabel:period.label,total,rated,missing:total-rated,buckets};
}
function conditioning(data,opts={},today=date(),now=Date.now()){
 const start=monday(today),library=new Map((data.exercises||[]).map(e=>[e.id,e])),weeks=[];
 for(let w=3;w>=0;w--){const from=addDays(start,-7*w),to=addDays(from,6),activities=new Map();let seconds=0,sets=0;
  for(const s of completed(data,from,to,now))for(const e of s.exercises||[]){const ex=library.get(e.exercise_id)||e,isCardio=(ex.disciplines||e.disciplines||[]).includes('cardio');if(opts.exerciseId?e.exercise_id!==opts.exerciseId:!isCardio)continue;if(!['duration','distance_duration'].includes(e.measurement))continue;
   for(const set of e.sets||[]){if(!set.completed||set.type==='warmup'||set.import_source?.uncertain||!Number.isFinite(set.duration)||set.duration<=0)continue;sets++;seconds+=set.duration;const row=activities.get(e.exercise_id)||{id:e.exercise_id,name:e.name||ex.name,seconds:0,distance:0,distanceSets:0};row.seconds+=set.duration;if(e.measurement==='distance_duration'&&Number.isFinite(set.distance)&&set.distance>=0&&set.import_source?.distance_unit!=='unknown'){row.distance+=set.distance;row.distanceSets++;}activities.set(e.exercise_id,row);}}
  weeks.push({start:from,end:to,seconds,sets,activities:[...activities.values()]});
 }return {weeks,current:weeks.at(-1),target:Number(opts.minutes)||null};
}
function watch(data,ids,setupKey=x=>JSON.stringify(x||null),now=Date.now()){
 return ids.slice(0,5).map(id=>{const exercise=(data.exercises||[]).find(e=>e.id===id),type=exercise?.measurement,rows=[];
 for(const session of completed(data,'0000-01-01','9999-12-31',now))for(const e of session.exercises||[]){if(e.exercise_id!==id||e.measurement!==type||e.import_source&&!e.import_source.comparison)continue;for(const set of e.sets||[]){if(!set.completed||set.type==='warmup'||set.import_source?.uncertain||set.import_source?.weight_unit==='unknown'||set.import_source?.distance_unit==='unknown')continue;const field=['weight_reps','weighted_bodyweight','assisted_bodyweight'].includes(type)?'weight':type==='reps'?'reps':type==='distance_duration'?'distance':'duration';if(!Number.isFinite(set[field])||set[field]<0||['weight','reps'].includes(field)&&(!Number.isInteger(set.reps)||set.reps<1))continue;rows.push({sessionId:session.id,time:Date.parse(session.started_at),date:date(session.started_at),set,field,setup:setupKey(set.setup||e.setup),confirmed:!!(set.setup||e.setup)?.confirmed});}}
 rows.sort((a,b)=>b.time-a.time);const anchor=rows[0];if(!anchor)return {id,exercise,empty:true};
 const same=rows.filter(r=>r.setup===anchor.setup&&(anchor.field!=='weight'||r.set.reps===anchor.set.reps));
 const best=sessionId=>same.filter(r=>r.sessionId===sessionId).reduce((best,r)=>!best||(type==='assisted_bodyweight'?r.set[r.field]<best.set[best.field]:r.set[r.field]>best.set[best.field])?r:best,null);
 const latest=best(anchor.sessionId),previousId=same.find(r=>r.sessionId!==anchor.sessionId)?.sessionId,previous=previousId?best(previousId):null;
 return {id,exercise,latest,previous,delta:previous?latest.set[latest.field]-previous.set[previous.field]:null,lowerIsBetter:type==='assisted_bodyweight',confirmed:anchor.confirmed};
 });
}
function weightTrend(rows,{range='90',smooth=false}={},today=date()){
 const sorted=rows.filter(r=>!r.archived&&validDate(r.date)&&r.date<=today&&Number.isFinite(r.weight_kg)&&r.weight_kg>0).sort((a,b)=>a.date.localeCompare(b.date));
 const period=Periods.range(Periods.normalize(range,'90'),+new Date(today+'T12:00:00')),shown=sorted.filter(r=>Periods.includesDate(period,r.date));
 const points=shown.map(r=>{const window=sorted.filter(x=>x.date<=r.date&&x.date>=addDays(r.date,-6));return {...r,weight_kg:smooth?window.reduce((sum,x)=>sum+x.weight_kg,0)/window.length:r.weight_kg};});
 return {points,count:shown.length,days:new Set(shown.map(r=>r.date)).size,change:points.length>1?points.at(-1).weight_kg-points[0].weight_kg:null};
}
function nutritionWeek(state,summary,today=date(),source='manual'){
 const days=Array.from({length:7},(_,i)=>{const day=addDays(today,i-6);return {date:day,...summary(state,day,source)};}),logged=days.filter(d=>d.hasData),averages=Object.fromEntries(['calories','protein','carbs','fat'].map(k=>[k,logged.length?logged.reduce((s,d)=>s+d.totals[k],0)/logged.length:null]));
 return {days,logged:logged.length,averages};
}
const sites=Object.freeze({waist:'Waist',hips:'Hips',chest:'Chest',arm:'Upper arm',thigh:'Thigh',calf:'Calf'});
const emptyJournal=()=>({schema_version:1,checkins:[],measurements:[]});
function validateRecord(kind,input,today=date()){
 if(!['checkins','measurements'].includes(kind))throw Error('Choose a valid journal type.');
 if(!validDate(input.date)||input.date>today)throw Error('Choose today or an earlier date.');
 const note=String(input.note||'').trim();if(note.length>500)throw Error('Use a note of 500 characters or fewer.');
 const row={date:input.date,note};
 if(kind==='checkins'){for(const key of ['energy','sleep','soreness']){const n=input[key]===''||input[key]==null?null:Number(input[key]);if(n!==null&&(!Number.isInteger(n)||n<1||n>5))throw Error('Choose ratings from 1 to 5.');row[key]=n;}if(!['energy','sleep','soreness'].some(k=>row[k]!==null)&&!note)throw Error('Add a rating or note.');}
 else {if(!Object.hasOwn(sites,input.site))throw Error('Choose a measurement.');const value=Number(input.cm);if(!Number.isFinite(value)||value<=0||value>500)throw Error('Enter a measurement between 0 and 500 cm.');Object.assign(row,{site:input.site,cm:Math.round(value*100)/100});}
 return row;
}
function saveRecord(state,kind,input,id,at){const row=validateRecord(kind,input),current=state[kind].find(x=>x.id===input.id);if(input.id&&(!current||current.version!==input.version))throw Error('This entry changed. Reopen it before editing.');const next={...row,id:current?.id||id,version:(current?.version||0)+1,updated_at:at};if(current)state[kind][state[kind].indexOf(current)]=next;else state[kind].push(next);return copy(next);}
function removeRecord(state,kind,id,version){if(!['checkins','measurements'].includes(kind))throw Error('Invalid journal type.');const i=state[kind].findIndex(x=>x.id===id);if(i<0||state[kind][i].version!==version)throw Error('This entry changed. Reopen it before deleting.');state[kind].splice(i,1);}
function validateBackup(input){const data=input?.format==='workout-journal-v1'?input.journal:input?.format==='workout-device-backup-v1'?input.journal:null;if(data?.schema_version!==1)throw Error('Choose a Workout journal or device backup.');const result=emptyJournal();for(const kind of ['checkins','measurements']){if(!Array.isArray(data[kind])||data[kind].length>50000)throw Error('Invalid journal backup.');const ids=new Set();result[kind]=data[kind].map(r=>{if(typeof r.id!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(r.id)||ids.has(r.id)||!Number.isInteger(r.version)||r.version<1||!Number.isFinite(Date.parse(r.updated_at)))throw Error('Invalid or duplicate journal record.');ids.add(r.id);return {...validateRecord(kind,r),id:r.id,version:r.version,updated_at:r.updated_at};});}return result;}
function restoreJournal(state,backup){let added=0,skipped=0;for(const kind of ['checkins','measurements'])for(const row of backup[kind]){if(state[kind].some(x=>x.id===row.id)){skipped++;continue;}state[kind].push(copy(row));added++;}return {added,skipped};}
return {date,validDate,addDays,monday,completed,weekly,effort,conditioning,watch,weightTrend,nutritionWeek,sites,emptyJournal,validateRecord,saveRecord,removeRecord,validateBackup,restoreJournal};
});
