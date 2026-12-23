/* Read-only weekly review. Uses the shared analytics timezone and set contract. */
(function(root,factory){const api=factory(root?root.WorkoutAnalytics:require('./analytics/shared.js'),root);if(typeof module==='object')module.exports=api;if(root)root.WorkoutWeeklyReview=api;})(typeof window==='undefined'?null:window,(A,root)=>{
'use strict';
const shift=(date,days)=>new Date(Date.parse(date+'T12:00:00Z')+days*A.day).toISOString().slice(0,10);
function windows(now=Date.now()){
 const end=A.monday(now),start=shift(end,-7);
 return {start,end,previousStart:shift(start,-7),lastDay:shift(end,-1),previousLastDay:shift(start,-1),timezone:A.settings.timezone};
}
function usable(row,now){
 const s=row.set;
 if(s.completed_at&&(!Number.isFinite(Date.parse(s.completed_at))||Date.parse(s.completed_at)>now))return false;
 if(['weight_reps','weighted_bodyweight','assisted_bodyweight'].includes(row.measurement)&&s.import_source?.weight_unit==='unknown')return false;
 if(row.measurement==='distance_duration'&&s.import_source?.distance_unit==='unknown')return false;
 return true;
}
function summary(sessions,records,start,end,now){
 const rows=sessions.filter(s=>{const t=Date.parse(s.started_at);return s.status==='completed'&&Number.isFinite(t)&&t<=now&&(!s.import_source||s.import_source.date_confirmed)&&A.dateKey(t)>=start&&A.dateKey(t)<end;}).sort((a,b)=>Date.parse(b.started_at)-Date.parse(a.started_at));
 const ids=new Set(rows.map(s=>s.id)),sets=records.filter(r=>ids.has(r.sessionId));
 let seconds=0,missingDurations=0;
 for(const s of rows){const from=Date.parse(s.started_at),to=Date.parse(s.ended_at);if((!s.import_source||s.import_source.duration_confirmed)&&Number.isFinite(to)&&to>=from&&to<=now)seconds+=(to-from)/1000;else missingDurations++;}
 return {start,end,rows,workouts:rows.length,sets:sets.length,records:sets,seconds,missingDurations};
}
function comparisonKey(r){
 // Require confirmed equipment context; unrecorded setup is not proof of equivalence.
 if(r.measurement!=='weight_reps'||!r.set.setup?.confirmed||!A.numeric(r.set.weight)||r.set.weight<=0||!Number.isInteger(r.set.reps)||r.set.reps<=0)return null;
 return JSON.stringify([r.exerciseId,r.setup,r.set.reps,r.set.execution_focus||null,r.set.tempo||null,r.effort?[r.effort.scale,r.effort.value]:null]);
}
function increases(current,previous){
 const best=rows=>{const groups=new Map();for(const r of rows){const key=comparisonKey(r);if(key&&(!groups.has(key)||r.set.weight>groups.get(key).set.weight))groups.set(key,r);}return groups;};
 const before=best(previous),after=best(current),byExercise=new Map();
 for(const [key,row] of after){const prior=before.get(key);if(!prior||row.set.weight<=prior.set.weight)continue;const increase={row,prior,delta:row.set.weight-prior.set.weight};if(!byExercise.has(row.exerciseId)||increase.delta>byExercise.get(row.exerciseId).delta)byExercise.set(row.exerciseId,increase);}
 return [...byExercise.values()].sort((a,b)=>b.delta-a.delta||a.row.name.localeCompare(b.row.name));
}
function model(input,now=Date.now()){
 const sessions=[...new Map((input||[]).map(s=>[s.id,s])).values()],window=windows(now),records=A.records(sessions,now).filter(r=>usable(r,now));
 const current=summary(sessions,records,window.start,window.end,now),previous=summary(sessions,records,window.previousStart,window.start,now);
 const unconfirmedDates=sessions.filter(s=>s.status==='completed'&&s.import_source&&!s.import_source.date_confirmed).length;
 return {window,current,previous,increases:increases(current.records,previous.records),unconfirmedDates};
}
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=value=>new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
const delta=(a,b)=>a===b?'Same as previous week':`${Math.abs(a-b)} ${a>b?'more':'fewer'} than previous week`;
function source(row,label){return `<button type="button" class="text-button" data-action="open-session" data-id="${esc(row.sessionId||row.id)}">${esc(label)}</button>`;}
function render(sessions,{compact=false,now=Date.now()}={}){
 const data=model(sessions,now),c=data.current,p=data.previous,w=data.window;
 const metrics=`<dl class="weekly-review-metrics"><div><dt>Workouts</dt><dd>${c.workouts}</dd><small>${delta(c.workouts,p.workouts)}</small></div><div><dt>Comparable working sets</dt><dd>${c.sets}</dd><small>${delta(c.sets,p.sets)}</small></div><div><dt>Recorded minutes</dt><dd>${Math.round(c.seconds/60)}</dd><small>${c.missingDurations?`${c.missingDurations} workout duration${c.missingDurations===1?'':'s'} unconfirmed`:'Confirmed durations only'}</small></div></dl>`;
 const empty=!c.workouts?'<p class="sheet-note">No completed workouts with confirmed dates were recorded for this week. Your current week will appear after Sunday.</p>':'';
 if(compact)return `<section class="weekly-review"><p class="weekly-review-period">${esc(date(w.start))} – ${esc(date(w.lastDay))}</p>${metrics}${empty}<button type="button" class="secondary full" data-action="weekly-review">Open weekly review</button></section>`;
 const weight=n=>`${root.WorkoutTracking.format(n,'weight')} ${root.WorkoutTracking.unit('weight')}`;
 const progress=data.increases.slice(0,3).map(({row,prior,delta})=>`<article class="weekly-review-change"><h4>${esc(row.name)}</h4><p>${esc(weight(prior.set.weight))} → ${esc(weight(row.set.weight))} × ${row.set.reps} reps</p><p class="sheet-note">${esc(weight(delta))} more at matching reps and recorded context${row.effort?` · ${esc(row.effort.scale.toUpperCase())} ${row.effort.value}`:' · Effort not recorded'}.</p><div class="weekly-review-sources">${source(prior,'Previous week · set '+prior.index)}${source(row,'Reviewed week · set '+row.index)}</div></article>`).join('');
 const workouts=period=>period.rows.length?`<ul class="weekly-review-workouts">${period.rows.map(s=>`<li>${source(s,s.name)}<span>${esc(date(A.dateKey(Date.parse(s.started_at))))} · ${period.records.filter(r=>r.sessionId===s.id).length} comparable sets</span></li>`).join('')}</ul>`:'<p class="sheet-note">No recorded workouts in this period.</p>';
 return `<section class="weekly-review"><p class="weekly-review-period">${esc(date(w.start))} – ${esc(date(w.lastDay))}</p><p class="sheet-note">Last completed Monday–Sunday week · ${esc(w.timezone)}. Compared with ${esc(date(w.previousStart))} – ${esc(date(w.previousLastDay))}.</p>${metrics}${empty}<h3>Matched load increases</h3>${progress||'<p class="sheet-note">No load increases found with matching reps and confirmed setup across these two weeks. This does not establish whether your training improved.</p>'}<details class="weekly-review-method"><summary>What this review includes</summary><p>Workout counts include completed workouts with confirmed dates. Comparable working sets use the shared performance analytics rules: completed non-warm-up sets, confirmed import comparisons, known imported units and no uncertain imported sets. Unfinished, future and invalid set timestamps are excluded. Muscle charts use different attribution and warm-up rules.</p><p>Load comparisons match the exercise, repetitions, confirmed equipment setup, execution, tempo and recorded effort. The best load in each week is compared. Missing effort is shown explicitly; these are recorded results, not prescribed weights or a recovery assessment.</p><p>Minutes include confirmed workout durations only. The previous week has ${p.missingDurations} unconfirmed duration${p.missingDurations===1?'':'s'}. No percentage change is inferred from an empty baseline.</p>${data.unconfirmedDates?`<p>${data.unconfirmedDates} imported workout${data.unconfirmedDates===1?' has':'s have'} an unconfirmed date and cannot yet be assigned to a review week.</p>`:''}</details><h3>Workouts behind this review</h3>${workouts(c)}<details class="weekly-review-method"><summary>Previous week’s workouts</summary>${workouts(p)}</details><p class="sheet-note">Review the source sets before changing your next workout. This review updates from the records on this device and works offline once loaded.</p></section>`;
}
return {windows,model,render};
});
