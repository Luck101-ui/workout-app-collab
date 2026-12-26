/* Exercise personal records. Derived from completed sets; no storage writes. */
(function(root,factory){const api=factory(root?root.WorkoutAnalytics:require('./analytics/shared.js'),root?root.WorkoutProgression:require('./analytics/progression.js'),root?root.WorkoutExerciseDetails:require('./exercise-details.js'),root);if(typeof module==='object')module.exports=api;if(root)root.WorkoutExerciseRecords=api;})(typeof window==='undefined'?null:window,(A,P,D,root)=>{
'use strict';
const loaded=['weight_reps','weighted_bodyweight','assisted_bodyweight'];
const positive=n=>A.numeric(n)&&n>0,nonnegative=n=>A.numeric(n)&&n>=0,reps=n=>Number.isInteger(n)&&n>0;
function definitions(type){
 if(type==='weight_reps')return [{id:'estimated',label:'Estimated 1RM',value:s=>P.estimate(s)},{id:'weight',label:'Weight',value:s=>s.weight},{id:'volume',label:'Max volume',value:s=>s.weight*s.reps}];
 if(loaded.includes(type))return [{id:'weight',label:type==='assisted_bodyweight'?'Least assistance':'Most added weight',lower:type==='assisted_bodyweight',value:s=>s.weight},{id:'reps',label:'Most reps',value:s=>s.reps}];
 if(type==='reps')return [{id:'reps',label:'Most reps',value:s=>s.reps}];
 return [...(type==='distance_duration'?[{id:'distance',label:'Longest distance',value:s=>s.distance}]:[]),{id:'duration',label:'Longest duration',value:s=>s.duration}];
}
function model(sessions,exerciseId,measurement,now=Date.now(),selected=null,requestedReps=[]){
 const rows=A.records(sessions,now).filter(r=>{
  if(r.exerciseId!==exerciseId||r.measurement!==measurement||(selected!==null&&!selected.includes(D.key(r.set.setup))))return false;
  const s=r.set;
  if(loaded.includes(measurement))return nonnegative(s.weight)&&reps(s.reps)&&s.import_source?.weight_unit!=='unknown';
  if(measurement==='reps')return reps(s.reps);
  return positive(s.duration)&&(measurement!=='distance_duration'||nonnegative(s.distance)&&s.import_source?.distance_unit!=='unknown');
 }).sort((a,b)=>a.time-b.time||String(a.sessionId).localeCompare(String(b.sessionId))||a.index-b.index);
 const metrics=definitions(measurement).map(d=>({...d,record:null})),history=[],workouts=new Map();
 const better=(a,b,lower=false)=>b==null||(lower?a<b-1e-9:a>b+1e-9);
 const sourceBetter=(a,b)=>!b||a.set.reps>b.set.reps;
 for(const r of rows){if(!workouts.has(r.sessionId))workouts.set(r.sessionId,[]);workouts.get(r.sessionId).push(r);}
 for(const group of workouts.values()){
  const changes=[];
  for(const metric of metrics){
   let winner=null;
   for(const row of group){const value=metric.value(row.set);if(!A.numeric(value))continue;if(better(value,winner?.value,metric.lower)||(winner&&Math.abs(value-winner.value)<1e-9&&sourceBetter(row,winner.row)))winner={value,row};}
   if(winner&&better(winner.value,metric.record?.value,metric.lower)){metric.record=winner;changes.push({id:metric.id,label:metric.label,...winner});}
   else if(winner&&metric.record&&Math.abs(winner.value-metric.record.value)<1e-9&&sourceBetter(winner.row,metric.record.row))metric.record=winner;
  }
  if(changes.length)history.push({sessionId:group[0].sessionId,sessionName:group[0].sessionName,date:group[0].date,changes});
 }
 const estimate=metrics.find(m=>m.id==='estimated')?.record||null;
 const targets=measurement==='weight_reps'?[...new Set([...Array.from({length:12},(_,i)=>i+1),...rows.map(r=>r.set.reps),...requestedReps.filter(n=>Number.isInteger(n)&&n>0&&n<=100000)])].sort((a,b)=>a-b):[];
 const performances=targets.map(target=>{
  let best=null;
  for(const row of rows.filter(r=>r.set.reps>=target))if(!best||row.set.weight>best.set.weight||(row.set.weight===best.set.weight&&sourceBetter(row,best)))best=row;
  return {reps:target,best,predicted:estimate&&target<=10?estimate.value/(target===1?1:1+target/30):null};
 });
 return {measurement,metrics,history:history.reverse(),performances,estimate,workouts:workouts.size,sets:rows.length,maxReps:rows.length?Math.max(...rows.map(r=>r.set.reps||0)):0};
}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=x=>new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',year:'numeric',timeZone:'Australia/Perth'}).format(new Date(x+'T12:00:00+08:00'));
const time=n=>{const s=Math.floor(n);return s>=3600?`${Math.floor(s/3600)}:${String(Math.floor(s/60)%60).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`:`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};
const method='Estimated 1RM uses the same Epley formula as Charts: load × (1 + reps / 30) for 2–10 reps; a single uses its recorded load. Predicted loads reverse that estimate for 1–10 reps. They are estimates, not tested maximums or prescribed weights. Higher-rep sets still count toward logged performance, weight and volume records.';
const inclusion='Completed working sets from finished workouts, within the selected setups. Warm-ups, unfinished or future-dated workouts, uncertain imported sets and unknown units are excluded. Imported comparisons and dates must be confirmed. Logged loads are used as entered; per-dumbbell weights are not doubled.';
const performance='Best performance is the heaviest logged set completed for at least the listed reps. The actual reps and workout date appear below. Equal weights prefer more reps, then the earliest occurrence. Different selected setups may use different equipment.';
function render(sessions,exerciseId,measurement,history=false,selected=null){
 const data=model(sessions,exerciseId,measurement,Date.now(),selected),T=root.WorkoutTracking;
 const weight=n=>`${T.format(n,'weight')} ${T.unit('weight')}`;
 const source=row=>loaded.includes(measurement)?`${weight(row.set.weight)} × ${row.set.reps}`:measurement==='reps'?`${row.set.reps} reps`:measurement==='distance_duration'?`${T.format(row.set.distance,'distance')} ${T.unit('distance')} · ${time(row.set.duration)}`:time(row.set.duration);
 const value=(id,record,withReps=false)=>!record?'—':id==='duration'?time(record.value):id==='distance'?`${T.format(record.value,'distance')} ${T.unit('distance')}`:id==='reps'?`${record.value} reps`:id==='volume'?`${weight(record.value)}·reps`:`${weight(record.value)}${withReps&&id==='weight'?' (×'+record.row.set.reps+')':''}`;
 const context=notes=>`data-help-context="${esc(JSON.stringify(notes))}" data-help-copy="${esc(notes.join("\n\n"))}"`;
 const help=`<template data-help-page="exercise-records" data-help-title="Exercise records">${esc(JSON.stringify([inclusion,performance,method,'Records history shows the first result and each later improvement, taking the best result per metric in each workout. Equal results do not create another milestone.']))}</template>`;
 if(!data.sets)return `<section class="exercise-records">${help}<div class="empty compact"><h3>No records yet</h3><p>Complete working sets to build your personal records.</p><p>Only confirmed, comparable entries are included.</p></div></section>`;
 const meta=`<p class="exrecords-count">${data.workouts} workout${data.workouts===1?'':'s'} · ${data.sets} working set${data.sets===1?'':'s'}${measurement==='weight_reps'?' · Most reps: '+data.maxReps:''}</p>`;
 if(history)return `<section class="exercise-records">${help}<button type="button" class="text-button exrecords-back" data-action="detail-records-back">← Back to records</button><h3 class="exrecords-history-title" tabindex="-1">Records history</h3><p class="exrecords-note">First results and improvements, newest first.</p>${data.history.map(event=>`<article class="exrecords-milestone"><header><time datetime="${esc(event.date)}">${esc(date(event.date))}</time><h4>${esc(event.sessionName)}</h4></header>${event.changes.map(change=>`<div class="exrecords-history-row"><strong>${esc(change.label)}</strong><div><span>${esc(value(change.id,change))}</span><small>Set ${change.row.index} · ${esc(source(change.row))}</small>${change.row.set.setup?`<small>${esc(root.WorkoutSetup.summary(change.row.set.setup))}</small>`:''}</div></div>`).join('')}</article>`).join('')}${meta}</section>`;
 return `<section class="exercise-records">${help}<h3 class="exrecords-label">Personal records</h3><dl class="exrecords-summary">${data.metrics.map(metric=>`<div data-help-topic="${esc(metric.label)}" ${context([metric.id==='estimated'?method:metric.id==='volume'?'Highest load × repetitions in a single completed working set; not total workout volume.':metric.id==='weight'?'Best logged load, with the repetition count of its source set. Assisted movements use the lowest assistance.':'Best logged result for this tracking type.',inclusion])}><dt>${esc(metric.label)}</dt><dd>${esc(value(metric.id,metric.record,true))}</dd></div>`).join('')}</dl>${root.WorkoutUI.button({action:'detail-records-history',className:'settings-link exrecords-history-button',html:'View Records History <span aria-hidden="true">›</span>',attributes:context(['See the first result and each improvement in your personal records, with workout dates and source sets. This uses the same selected setups as the summary.'])})}${measurement==='weight_reps'?`<table class="exrecords-table" aria-label="Best performance and predicted weight by repetitions"><thead><tr><th scope="col">Reps</th><th scope="col">Best performance</th><th scope="col">Predicted</th></tr></thead><tbody>${data.performances.map(row=>`<tr><th scope="row">${row.reps}</th><td>${row.best?`<span>${esc(weight(row.best.set.weight))} (×${row.best.set.reps})</span><time datetime="${esc(row.best.date)}">${esc(date(row.best.date))}</time>`:'<span aria-label="No logged performance">—</span>'}</td><td>${row.predicted===null?'<span aria-label="No prediction">—</span>':esc(weight(row.predicted))}</td></tr>`).join('')}</tbody></table><p class="exrecords-note">Predicted weights are estimates. Best performances are logged sets.</p>`:''}<details class="exrecords-method"><summary>How records are calculated</summary>${measurement==='weight_reps'?`<p>${esc(performance)}</p><p>${esc(method)}</p>`:''}<p>${esc(inclusion)}</p></details>${meta}</section>`;
}
return {model,render};
});
