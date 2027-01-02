/* Dashboard-only focus widgets. Settings belong to their preset; records use the store. */
(()=>{
'use strict';
let host,ready=false;
const exerciseName=e=>window.WorkoutExerciseIdentity?.displayName(e)||e?.name||'';
const M=()=>window.WorkoutFocusModel,T=()=>window.WorkoutTracking;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const intervals=[[1,'Day'],[3,'3 days'],[7,'Week'],[14,'2 weeks'],[30,'30 days']];
const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],metrics=[['estimated','Estimated 1RM'],['weight','Heaviest set'],['pr','PR progression'],['volume','Volume load'],['reps','Maximum reps']];
const prefs=()=>host.prefs(),data=()=>host.data(),settings=id=>prefs().dashboard.widgetSettings[id]||{};
const action=(name,label,attrs='',style='secondary')=>window.WorkoutUI.button({namespace:"focus-action",action:name,html:label,className:style,attributes:attrs});
const option=(value,label,current)=>`<option value="${esc(value)}" ${String(value)===String(current)?'selected':''}>${esc(label)}</option>`;
const select=(key,label,values,current)=>`<label>${label}<select data-focus-setting="${key}">${values.map(([value,text])=>option(value,text,current)).join('')}</select></label>`;
function saveSettings(id,patch,preset){const saved=window.WorkoutPreferences.saveDashboardWidgetSettings(id,{...settings(id),...patch},preset);host.render();if(['focus-widget-settings','dashboard-widget-detail'].includes(host.getModal()?.type))host.renderModal();return saved;}
function title(name,options=false,optionsLabel=name+' settings',selectable=false){return `<header class="focus-heading ${options?'has-options':''}"><h2>${selectable?action('choose-lift',`<span>${esc(name)}</span>${liftChevron()}`,`aria-label="${esc(name)} — choose exercise" aria-haspopup="dialog"`,'focus-lift-title'):esc(name)}</h2>${options?action('settings','<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',`aria-label="${esc(optionsLabel)}" aria-haspopup="dialog"`,'icon-button focus-options'):''}</header>`;}
function plans(){return (data().weekly_plans||[]).filter(p=>!p.archived&&!p.deleted).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||a.name.localeCompare(b.name));}
function selectedPlan(opts){if(opts.deferPlan&&!opts.planId)return;const available=plans();return opts.planId?available.find(p=>p.id===opts.planId):available[0];}
function todayPlan(planId,deferPlan=false){const available=plans();return available.find(plan=>plan.id===planId)||(deferPlan?undefined:available[0]);}
function selectedDay(opts){return opts.day===null?null:Number.isInteger(opts.day)&&opts.day>=0&&opts.day<7?opts.day:(new Date().getDay()+6)%7;}
function setTargets(set,measurement){
 const targets=[];
 if(set.weight!=null&&['weight_reps','weighted_bodyweight','assisted_bodyweight'].includes(measurement))targets.push(T().format(set.weight,'weight')+' '+T().unit('weight'));
 const range=set.target_reps;
 if(!['duration','distance_duration'].includes(measurement)){
  let reps=set.reps;
  if(range?.min!=null&&range?.max!=null)reps=range.min===range.max?range.min:range.min+'–'+range.max;
  else if(range?.min!=null)reps=range.min+'+';
  else if(range?.max!=null)reps='up to '+range.max;
  if(reps!=null)targets.push(reps+(reps===1?' rep':' reps'));
 }
 if(measurement==='distance_duration'&&set.distance!=null)targets.push(T().format(set.distance,'distance')+' '+T().unit('distance'));
 if(['duration','distance_duration'].includes(measurement)&&set.duration!=null)targets.push(set.duration+' sec');
 if(set.target_effort?.value!=null)targets.push(set.target_effort.value+' '+set.target_effort.scale.toUpperCase());
 return targets.join(' · ');
}
let exercisePanelId=0;
function exerciseRows(exercises,slotKey,openRows){
 return exercises.map((ex,index)=>{
  const sets=ex.sets||[],key=JSON.stringify([...slotKey,ex.id||index]);
  const open=openRows?.has(key)===true,panel='week-exercise-'+(++exercisePanelId);
  const toggle=action('exercise-details',`<span>${esc(exerciseName(ex))}</span>${liftChevron()}`,
   `aria-expanded="${open}" aria-controls="${panel}" data-week-row="${esc(key)}"`,'week-exercise-toggle');
  const details=sets.map((set,i)=>{
   const type={warmup:' · Warm-up',drop:' · Drop',failure:' · Failure'}[set.type]||'';
   return `<div class="week-set"><dt>Set ${i+1}${type}</dt><dd>${esc(setTargets(set,ex.measurement)||'No target set')}</dd></div>`;
  }).join('');
  return `<li>${toggle}<div class="week-exercise-panel" id="${panel}" ${open?'':'inert'}><div>${sets.length?`<dl>${details}</dl>`:'<p>No sets planned</p>'}</div></div></li>`;
 }).join('');
}
function plannedWorkout(entry,plan,active,hasResumeShortcut,progress,view,openRows){
 const template=entry.template,exercises=template?.exercises||[],attrs=`data-plan="${esc(plan.id)}" data-slot="${esc(entry.id)}"`;
 const recorded=progress?.matched.get(entry.id);
 const heading=`<h4>${esc(template?.name||'Workout unavailable')}</h4>`;
 let start=action('start','Start workout',attrs,'primary');
 if(recorded?.status==='completed'){
  const when=new Date(recorded.started_at).toLocaleDateString(undefined,{weekday:'long'});
  start=`<p class="muted">Done ${esc(when)}</p>`;
 }else if(active){
  if(recorded?.id!==active.id)start='<p class="muted">Finish your active workout to start another.</p>';
  else if(hasResumeShortcut)start='<p class="muted">Workout in progress</p>';
  else start=window.WorkoutUI.button({action:'resume',variant:'primary',html:'Resume workout'});
 }
 if(!exercises.length)return `<article class="focus-planned-workout">${heading}<p class="muted">${template?'No exercises yet.':'Workout details are unavailable.'}</p>${template?action('edit-workout','Edit workout',attrs):''}</article>`;
 const count=exercises.reduce((sum,ex)=>sum+(ex.sets?.length||0),0);
 const summary=exercises.length+' exercise'+(exercises.length===1?'':'s')+' · '+count+' set'+(count===1?'':'s');
 return `<article class="focus-planned-workout">${heading}<p class="week-workout-count">${summary}</p><ul>${exerciseRows(exercises,[view,plan.id,entry.id],openRows)}</ul><footer>${start}</footer></article>`;
}
function progressFor(entries,plan){
 let origins;
 try{origins=JSON.parse(localStorage.getItem('workout.weekly-start'));}catch{}
 return window.WorkoutPlanner.weeklyProgress(entries,plan,data().sessions||[],undefined,origins||{});
}
function suggestsMissed(){const p=prefs();return p.suggestMissedWorkouts??(p.guidance||p.introSetup?.support)==='guided';}
function weekGuidance(entries,plan,progress,opts){
 if(!suggestsMissed())return '';
 const {missed,day,dates,matched}=progress,active=(data().sessions||[]).find(s=>s.status==='active');
 if(active){
  if(!Array.from(matched.values()).some(s=>s.id===active.id))return '';
  return `<div class="week-guidance" data-week-resume><strong>${esc(active.name)}</strong>${window.WorkoutUI.button({action:'resume',variant:'primary',html:'Resume workout'})}</div>`;
 }
 if(!missed.length||opts.restChoice?.date===dates[day]&&opts.restChoice.plan===plan.id)return '';
 const attrs=entry=>`data-plan="${esc(plan.id)}" data-slot="${esc(entry.id)}" data-date="${dates[day]}"`;
 const weekday=e=>new Date(dates[e.weekday]+'T12:00:00').toLocaleDateString(undefined,{weekday:'long'});
 if(missed.length!==1||entries.some(e=>e.weekday===day)){
  return `<details class="week-guidance"><summary>Choose another session</summary>${missed.map(e=>action('catch-up',esc(weekday(e)+' · '+e.template.name),attrs(e),'secondary')).join('')}</details>`;
 }
 const e=missed[0];
 return `<div class="week-guidance"><small>Suggested today</small><strong>${esc(e.template.name)}</strong><p>Planned for ${esc(weekday(e))}. Today is a rest day.</p>${action('catch-up','Start '+esc(e.template.name),attrs(e),'primary')}${action('keep-rest','Keep rest day',attrs(e),'text-button')}</div>`;
}
const libraryDays=new Map();
let todaySelection=null;
function trainingWeek(options={}){
 const opts=settings('training-week'),today=options.today===true,plan=options.plan||(today?todayPlan(opts.planId,opts.deferPlan):selectedPlan(opts)),compact=options.size==='small';
 const date=new Date().toDateString(),activeWeek=today&&data().sessions.find(s=>s.status==='active')?.plan_snapshot?.weekly_plan;
 const openingDay=activeWeek&&activeWeek.id===plan?.id?activeWeek.weekday:selectedDay({});
 const selected=suggestsMissed()&&opts.selectionDate!==date?{}:opts;
 const day=today?(todaySelection?.plan===plan?.id&&todaySelection?.date===date?todaySelection.day:openingDay):options.plan?(libraryDays.get(plan.id)??null):selectedDay(selected);
 const previewId=options.plan?'week-preview-'+esc(plan.id):'focus-training-day-preview';
 const heading=options.plan?options.heading:title('Training week',true,'Choose weekly plan');
 if(!plan&&!today){
  const choose=action('templates','Choose a weekly plan');
  if(compact)return heading+choose;
  return heading+`<div class="empty compact"><h3>${opts.planId?'Choose an available weekly plan':'Your training week starts here'}</h3>${choose}</div>`;
 }
 const entries=plan?window.WorkoutPlanner.weeklyEntries(data(),plan):[],progress=plan?progressFor(entries,plan):null;
 const expanded=day!==null&&(today||options.plan||!compact||selected.expanded!==false);
 const strip=days.map((label,i)=>{
  const count=entries.filter(e=>e.weekday===i).length;
  return action('day',`<span>${label}</span><span class="focus-day-indicator" aria-hidden="true">${count?'●':'–'}</span>`,`data-day="${i}" aria-pressed="${day===i}" aria-expanded="${expanded&&day===i}" aria-controls="${previewId}" data-focus="focus-day-${options.plan?esc(plan.id)+'-':''}${i}" aria-label="${label}: ${count} planned workout${count===1?'':'s'}"`,'focus-day');
 }).join('');
 const guidance=plan&&!options.plan?weekGuidance(entries,plan,progress,opts):'';
 const alternatives=progress&&(progress.missed.length>1||entries.some(e=>e.weekday===progress.day));
 const view=options.plan?'library':options.today?'focused':options.size||'detail';
 // Preserve visible disclosures during a store repaint. A newly opened day starts closed.
 const openRows=new Set(Array.from(document.querySelectorAll('[data-week-row][aria-expanded="true"]'),el=>el.dataset.weekRow));
 const preview=!plan?action('templates','Choose a weekly plan'):expanded?dayWorkouts(entries,plan,day,today,!!options.plan,view,openRows):'';
 return heading+`<div class="focus-week" role="group" aria-label="Training days">${strip}</div>${alternatives?'':guidance}<section id="${previewId}" class="focus-day-preview" ${expanded?'':'hidden'} aria-label="${day===null?'Day':days[day]} workout preview">${preview}</section>${alternatives?guidance:''}`;
}
function dayWorkouts(entries,plan,day,today,library,view,openRows){
 const scheduled=entries.filter(entry=>entry.weekday===day);
 const active=(data().sessions||[]).find(session=>session.status==='active');
 const hasResumeShortcut=!today&&!library&&prefs().dashboard.modules?.some(id=>id==='start-workout'||id==='start-workout-pill');
 const progress=progressFor(entries,plan);
 const workouts=scheduled.map(entry=>plannedWorkout(entry,plan,active,hasResumeShortcut,progress,view,openRows));
 if(workouts.length)return workouts.join('');
 if(today){
  const next=Array.from({length:6},(_,i)=>(day+i+1)%7).find(d=>entries.some(e=>e.weekday===d));
  return '<p class="muted">No workout planned for this day.</p>'+(next===undefined?action('add-workout','Add workout',`data-plan="${esc(plan.id)}" data-day="${day}"`):action('day','Next workout · '+days[next],`data-day="${next}"`));
 }
 return `<p class="muted">No workout planned for this day.</p><div class="focus-day-actions">${active?'':window.WorkoutUI.button({action:'start-empty',variant:'primary',html:'Start workout'})}${action('add-workout','Add workout',`data-plan="${esc(plan.id)}" data-day="${day}"`)}</div>`;
}
// Keep the live day buttons in place while the card reveals the workout below them.
function toggleInlineDay(widget,button,day,expanded){
 const id='training-week',opts=settings(id),libraryId=widget.dataset.libraryWeek;
 const focused=!!widget.closest('[data-focused-training]');
 const plan=libraryId?plans().find(p=>p.id===libraryId):focused?todayPlan(opts.planId,opts.deferPlan):selectedPlan(opts);
 if(!plan){host.render();return;}
 if(focused)todaySelection={plan:plan.id,date:new Date().toDateString(),day:expanded?day:null};
 else if(libraryId)libraryDays.set(libraryId,expanded?day:null);
 else if(!window.WorkoutPreferences.saveDashboardWidgetSettings(id,{...opts,day,expanded,selectionDate:new Date().toDateString()},widget.dataset.presetId))return;
 const card=widget.closest('[data-dashboard-module="training-week"]'),preview=widget.querySelector('.focus-day-preview');
 const from=card.getBoundingClientRect().height;
 const oldOffset=preview.hidden?-12:parseFloat(getComputedStyle(preview).translate.split(' ')[1])||0;
 for(const animation of preview.getAnimations())if(animation.id==='training-day-slide')animation.cancel();
 for(const animation of card.getAnimations())if(animation.id==='training-week-reveal')animation.cancel();
 for(const dayButton of widget.querySelectorAll('.focus-day')){
  dayButton.setAttribute('aria-pressed',String(dayButton===button));
  dayButton.setAttribute('aria-expanded',String(dayButton===button&&expanded));
 }
 if(expanded){
  preview.innerHTML=dayWorkouts(window.WorkoutPlanner.weeklyEntries(data(),plan),plan,day,focused,!!libraryId,libraryId?'library':focused?'focused':widget.dataset.widgetSize);
  preview.setAttribute('aria-label',days[day]+' workout preview');
 }
 preview.hidden=!expanded;
 preview.inert=!expanded;
 button.focus({preventScroll:true});
 const to=card.getBoundingClientRect().height;
 function settle(){
  if(!expanded){preview.hidden=true;preview.replaceChildren();}
 }
 if(from===to||window.WorkoutMotion.reduced()){settle();return;}
 preview.hidden=false;
 const frame=height=>({height:height+'px',maxHeight:height+'px'});
 const timing={duration:240,easing:'cubic-bezier(.22,.68,.2,1)'};
 const slide=offset=>({translate:`0 ${offset}px`,clipPath:`inset(${-offset}px 0 0)`});
 preview.animate([slide(oldOffset),slide(expanded?0:-12)],{...timing,id:'training-day-slide'});
 const motion=card.animate([frame(from),frame(to)],{...timing,id:'training-week-reveal'});
 motion.onfinish=()=>{
  if(button.getAttribute('aria-pressed')==='true'&&button.getAttribute('aria-expanded')===String(expanded))settle();
 };
}
function liftChevron(){return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';}
function openLiftPicker(preset){
 const {exercise}=liftSelection(),parent=host.getModal();
 window.WorkoutExercisePicker.open({singleSelect:true,pickerMeasurement:'weight_reps',pickerHint:'Choose a weight-and-repetitions exercise for this chart.',selected:exercise&&!exercise.archived?[exercise.id]:[],query:'',body:'',category:'',returnTo:['focus-widget-settings','dashboard-widget-detail'].includes(parent?.type)?parent:null,restoreSelector:'[data-focus-action="choose-lift"]',onSelect:chosen=>{
  if(preset!==prefs().dashboard.activePresetId)throw Error('The dashboard preset changed. Close this picker and reopen it.');
  const current=(data().exercises||[]).find(e=>e.id===chosen.id&&!e.archived&&e.measurement==='weight_reps');
  if(!current)throw Error('Choose an available weight-and-repetitions exercise.');
  return current.id===settings('lift-progression').exerciseId||saveSettings('lift-progression',{exerciseId:current.id,setup:null},preset);
 }});
}
function liftSelection(){
 const opts=settings('lift-progression'),exercises=(data().exercises||[]).filter(e=>e.measurement==='weight_reps'&&(!e.archived||e.id===opts.exerciseId)).sort((a,b)=>a.name.localeCompare(b.name));
 return {opts,exercises,exercise:exercises.find(e=>e.id===opts.exerciseId),metric:metrics.some(([id])=>id===opts.metric)?opts.metric:'estimated'};
}
function liftProgression(options={}){
 const {opts,exercise,metric}=liftSelection(),label=exerciseName(exercise);
 const name=label===exercise?.name?label.replace(/\s+\([^()]*\)$/,''):label;
 return title(name||'Choose exercise',true,'Lift progression settings',true)+(exercise?window.WorkoutExerciseAnalytics.render(data().sessions,exercise,{...opts,metric,hideFilters:true,compact:true,...options,active:true,inspect:true}):'<div class="empty compact"><p>Tap the title or open the … settings to choose a lift. This chart uses your existing exercise history.</p></div>');
}
function widgetSettings(id){
 if(id==='bodyweight-trend'){
  const opts=M().weightSettings(settings(id));
  return `<div class="focus-controls"><label>Period${window.WorkoutTimePeriods.select(opts.range,'data-focus-setting="range"')}</label>${select('interval','Log every',intervals,opts.interval)}${select('smooth','Trend',[['off','Recorded weights'],['on','7-day average of logged weights']],settings(id).smooth||'off')}<label>Log at (device time)<input type="time" data-focus-setting="logTime" value="${opts.logTime}" required></label></div><p class="small muted">The next weigh-in is this interval after your latest logged date, at the time you choose. You can log earlier or later.</p>`;
 }
 const {opts,exercises,exercise,metric}=liftSelection();
 return `<div class="focus-controls"><div class="focus-lift-field"><span class="focus-field-label">Lift</span>${action('choose-lift',`<span>${esc(exerciseName(exercise)||'Choose an exercise')}${exercise?.archived?' · archived':''}</span>${liftChevron()}`,'aria-label="Choose lift" aria-haspopup="dialog"','focus-lift-select')}</div>${select('metric','Measure',metrics,metric)}</div>${exercise?window.WorkoutExerciseAnalytics.filters(data().sessions,exercise,{...opts,active:true}):''}`;
}
function weightChart(rows,options={}){
 if(!rows.length)return '<div class="empty compact"><p>No entries in this period. Log a weight or choose another period in ….</p></div>';
 const values=rows.map(r=>T().toDisplay(r.weight_kg,'weight')),low=Math.max(0,Math.floor(Math.min(...values))-1),high=Math.ceil(Math.max(...values))+1,ticks=[low,(low+high)/2,high];
 const number=v=>Number(v).toLocaleString(undefined,{maximumFractionDigits:1}),plotEnd=356-Math.max(...ticks.map(v=>number(v).length))*7-10;
 const height=180,top=16,bottom=height-34;
 const start=Date.parse(rows[0].date+'T12:00:00'),end=Date.parse(rows.at(-1).date+'T12:00:00'),x=r=>start===end?(18+plotEnd)/2:18+(plotEnd-18)*(Date.parse(r.date+'T12:00:00')-start)/(end-start),y=v=>bottom-(bottom-top)*(v-low)/(high-low);
 const label=d=>new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'}).format(new Date(d+'T12:00:00'));
 return `<svg class="focus-weight-chart" viewBox="0 0 360 ${height}" preserveAspectRatio="xMaxYMid meet" role="img" aria-label="Bodyweight trend in ${T().unit('weight')}; exact entries below"><title>Bodyweight trend</title>${ticks.map(v=>`<path class="focus-chart-grid" d="M18 ${y(v)}H${plotEnd}"/><text x="356" text-anchor="end" y="${y(v)+4}">${esc(number(v))}</text>`).join('')}<polyline points="${rows.map((r,i)=>`${x(r)},${y(values[i])}`).join(' ')}"/>${rows.map((r,i)=>`<circle cx="${x(r)}" cy="${y(values[i])}" r="4.5"/>`).join('')}<text x="18" y="${height-7}">${esc(label(rows[0].date))}</text>${start!==end?`<text x="${plotEnd}" y="${height-7}" text-anchor="end">${esc(label(rows.at(-1).date))}</text>`:''}</svg>`;
}
function weighInWindow(){
 const schedule=M().weighInSchedule(data().bodyweights,settings('bodyweight-trend')),duration=schedule.days||schedule.hours?`${schedule.days}d ${schedule.hours}h`:'<1h';
 const countdown=schedule.state==='due'?'Due now':schedule.state==='overdue'?`Overdue · ${duration}`:`In ${duration}`;
 const when=new Intl.DateTimeFormat(undefined,{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(new Date(schedule.due));
 const rule=schedule.interval===1?'Every day':schedule.interval===7?'Every week':`Every ${intervals.find(([n])=>n===schedule.interval)[1]}`;
 return `<span class="focus-weigh-in-label">${schedule.first?'First weigh-in':'Next weigh-in'}</span><strong class="focus-weigh-in-countdown">${esc(countdown)}</strong><time datetime="${new Date(schedule.due).toISOString()}">${esc(when)}</time><span class="focus-weigh-in-rule">${esc(rule)}</span>`;
}
function refreshWeighIn(){
 if(document.hidden)return;
 document.querySelectorAll('.focus-weigh-in').forEach(el=>{const content=weighInWindow();if(el.innerHTML!==content)el.innerHTML=content;});
}
function bodyweight(options={}){
 const rows=M().weights(data().bodyweights),latest=rows.at(-1),{range}=M().weightSettings(settings('bodyweight-trend')),shown=rows.filter(r=>window.WorkoutTimePeriods.includesDate(window.WorkoutTimePeriods.range(range),r.date));
 return title('Bodyweight',true)+`<div class="focus-weight-summary"><div class="focus-weight-current">${action('log-weight','Log weight','','text-button')}<strong>${latest?'<span class="focus-weight-amount">'+esc(T().format(latest.weight_kg,'weight'))+'</span> <small>'+T().unit('weight')+'</small>':'—'}</strong>${latest?'':'<span class="small muted">No entries yet</span>'}</div><aside class="focus-weigh-in" aria-label="Weigh-in schedule">${weighInWindow()}</aside></div>${rows.length?weightChart(window.WorkoutNeeds.weightTrend(rows,{range,smooth:settings('bodyweight-trend').smooth==='on'}).points,options):'<div class="empty compact"><p>Log your first weight to start this trend.</p></div>'}${shown.length?`<p class="small muted">${window.WorkoutNeeds.weightTrend(rows,{range}).days} logged days${settings('bodyweight-trend').smooth==='on'?' · 7-day average of available entries':''}${shown.length>1?' · Change '+T().format(window.WorkoutNeeds.weightTrend(rows,{range,smooth:settings('bodyweight-trend').smooth==='on'}).change,'weight')+' '+T().unit('weight'):''}</p>`:''}${shown.length?`<details class="focus-weight-values"><summary>Entries · ${shown.length}</summary><ul>${[...shown].reverse().map(r=>`<li><span>${esc(r.date)} · ${esc(T().format(r.weight_kg,'weight'))} ${T().unit('weight')}</span>${action('log-weight','Edit',`data-id="${esc(r.id)}" aria-label="Edit weight for ${esc(r.date)}"`,'text-button')}</li>`).join('')}</ul></details>`:''}`;
}
function render(id,options={}){if(!host)return '';if(id==='macros')return window.WorkoutNutritionUI.render();const markup=({'training-week':trainingWeek,'lift-progression':liftProgression,'bodyweight-trend':bodyweight})[id];return markup?`<section class="focus-widget" data-focus-widget="${id}" data-widget-size="${options.size||'detail'}" ${options.plan?`data-library-week="${esc(options.plan.id)}"`:''} ${id==='lift-progression'?'data-widget-inspector-host="lift-progression"':''} data-preset-id="${esc(prefs().dashboard.activePresetId)}">${markup(options)}</section>`:'';}
function modal(m){
 const needs=window.WorkoutNeedsWidgets?.modal(m);if(needs!=null)return needs;
 const nutrition=window.WorkoutNutritionUI.modal(m);if(nutrition!==null)return nutrition;
 if(m.type==='focus-widget-settings'){
  if(!['lift-progression','bodyweight-trend'].includes(m.widgetId))return null;
  const title=({'lift-progression':'Lift progression','bodyweight-trend':'Bodyweight'})[m.widgetId]+' settings',current=m.presetId===prefs().dashboard.activePresetId;
  return host.sheet(title,current?`<div class="focus-widget-settings" data-focus-widget="${m.widgetId}" data-preset-id="${esc(m.presetId)}">${widgetSettings(m.widgetId)}${window.WorkoutUI.button({action:'focus-widget-detail',variant:'secondary',modifiers:['full'],html:'View details and entries',attributes:`data-widget="${m.widgetId}"`})}</div>`:'<p>This dashboard preset has changed. Close this sheet and open the widget settings again.</p>',action('settings-done','Done','','primary'));
 }
 if(m.type==='focus-weight')return host.sheet(m.record?'Edit bodyweight':'Log bodyweight',`<form id="focus-weight-form"><label>Date<input type="date" name="bodyweight_date" max="${M().today()}" value="${esc(m.date)}" required ${m.record?'readonly':''}></label><label>Bodyweight (${T().unit('weight')})<input type="number" name="bodyweight_value" inputmode="decimal" min="0.01" step="any" value="${esc(m.value)}" required></label><p class="small muted">One entry per date. Saving replaces an existing entry for the selected day.</p>${m.error?`<p role="alert">${esc(m.error)}</p>`:''}</form>`,`${m.record?action('remove-weight',m.confirmRemove?'Confirm remove':'Remove entry',m.saving?'disabled':'','text-button'):''}<button type="submit" form="focus-weight-form" class="primary" ${m.saving?'disabled':''}>${m.saving?'Saving…':'Save weight'}</button>`);
 return null;
}
function showWeight(id){const record=id?(data().bodyweights||[]).find(r=>r.id===id&&!r.archived):null;host.openModal({type:'focus-weight',record:record?structuredClone(record):null,date:record?.date||M().today(),value:record?T().input(record.weight_kg,'weight'):'',error:'',confirmRemove:false});}
async function submitWeight(form){
 const m=host.getModal();if(m?.type!=='focus-weight'||m.saving)return;
 m.date=form.elements.bodyweight_date.value;m.value=form.elements.bodyweight_value.value;m.error='';m.confirmRemove=false;
 const weight=T().toStored(m.value,'weight');if(!M().validDate(m.date)||m.date>M().today()||!Number.isFinite(weight)||weight<=0||weight>1000){m.error='Choose today or an earlier date and enter a positive bodyweight.';host.renderModal();return;}
 const existing=m.record||(data().bodyweights||[]).find(r=>r.id==='bodyweight-'+m.date);
 m.saving=true;host.renderModal();try{await host.save('bodyweight',{...existing,id:'bodyweight-'+m.date,name:'Bodyweight',notes:existing?.notes||'',date:m.date,weight_kg:weight,archived:false});host.closeModal();host.render();host.toast('Weight saved on this device');}catch(e){m.saving=false;m.error=e.message;host.renderModal();}
}
async function click(el){
 const name=el.dataset.focusAction,widget=el.closest('[data-focus-widget]'),preset=widget?.dataset.presetId,id=widget?.dataset.focusWidget;
 if(widget&&preset!==prefs().dashboard.activePresetId)return;
 if(id==='training-week'&&['settings','templates'].includes(name)){
  const trigger='[data-focus-widget="training-week"] [data-focus-action="settings"]';
  window.WorkoutLibraryBrowser.open('weekly',plans().length?'created':'browse',host.getModal(),trigger,preset);
 }
 else if(name==='settings'&&['lift-progression','bodyweight-trend'].includes(id)){host.openModal({type:'focus-widget-settings',widgetId:id,presetId:preset,returnTo:host.getModal()?.type==='dashboard-widget-detail'?host.getModal():null,restoreSelector:`[data-focus-widget="${id}"] [data-focus-action="settings"]`});}
 else if(name==='choose-lift'&&id==='lift-progression')openLiftPicker(preset);
 else if(name==='settings-done')host.closeModal();
 else if(name==='exercise-details'){
  const expanded=el.getAttribute('aria-expanded')!=='true';
  el.setAttribute('aria-expanded',String(expanded));
  el.nextElementSibling.inert=!expanded;
 }
 else if(name==='day'){
  const day=Number(el.dataset.day);
  if(!Number.isInteger(day)||day<0||day>6)return;
  const expanded=el.getAttribute('aria-expanded')!=='true';
  if(widget?.closest('[data-focused-training]')){
   const opts=settings('training-week'),plan=todayPlan(opts.planId,opts.deferPlan);
   if(plan)return toggleInlineDay(widget,widget.querySelector('.focus-day[data-day="'+day+'"]'),day,expanded);
   todaySelection={plan:plan?.id,date:new Date().toDateString(),day:expanded?day:null};host.render();
   document.querySelector(`[data-focused-training] .focus-day[data-day="${day}"]`)?.focus({preventScroll:true});return;
  }
  const compact=widget?.dataset.widgetSize==='small';
  if(compact&&widget.closest('[data-dashboard-module="training-week"]'))return toggleInlineDay(widget,el,day,expanded);
  if(saveSettings(id,{day:expanded||compact?day:null,expanded,selectionDate:new Date().toDateString()},preset))
   document.querySelector(`[data-focus-action="day"][data-day="${day}"]`)?.focus({preventScroll:true});
 }
 else if(name==='catch-up'||name==='keep-rest'){
  const plan=plans().find(p=>p.id===el.dataset.plan);
  if(!plan)return;
  const entries=window.WorkoutPlanner.weeklyEntries(data(),plan),progress=progressFor(entries,plan);
  const entry=progress.missed.find(e=>e.id===el.dataset.slot);
  if(!entry||el.dataset.date!==progress.dates[progress.day]){host.render();return;}
  if(name==='keep-rest'){
   if(saveSettings(id,{restChoice:{plan:plan.id,date:el.dataset.date}},preset))document.querySelector('.focus-day[data-day="'+progress.day+'"]')?.focus({preventScroll:true});
  }else{
   el.disabled=true;
   try{await host.startWeekly(plan,entry.id,progress.dates[entry.weekday]);}finally{el.disabled=false;}
  }
 }
 else if(name==='add-workout')await window.WorkoutWeeklyUI.addWorkout(el.dataset.plan,Number(el.dataset.day));
 else if(name==='edit-workout')await window.WorkoutWeeklyUI.editWorkout(el.dataset.plan,el.dataset.slot);
 else if(name==='start'){const plan=plans().find(p=>p.id===el.dataset.plan);if(plan){el.disabled=true;try{await host.startWeekly(plan,el.dataset.slot);}finally{el.disabled=false;}}}
 else if(name==='log-weight')showWeight(el.dataset.id);
 else if(name==='remove-weight'){
  const m=host.getModal();if(m?.type!=='focus-weight'||!m.record||m.saving)return;
  if(!m.confirmRemove){const form=document.getElementById('focus-weight-form');m.value=form.elements.bodyweight_value.value;m.confirmRemove=true;host.renderModal();return;}
  m.saving=true;host.renderModal();try{await host.save('bodyweight',{...m.record,archived:true});host.closeModal();host.render();host.toast('Weight entry removed');}catch(e){m.saving=false;m.error=e.message;host.renderModal();}
 }
}
function init(value){host=value;if(ready)return;ready=true;window.WorkoutNutritionUI.init(value);window.WorkoutNeedsWidgets.init(value);
 window.setInterval(refreshWeighIn,60000);document.addEventListener('visibilitychange',refreshWeighIn);window.addEventListener('focus',refreshWeighIn);
 document.addEventListener('click',event=>{const el=event.target.closest?.('[data-focus-action]');if(!el||el.disabled)return;event.preventDefault();click(el).catch(e=>host.toast(e.message));});
 document.addEventListener('change',event=>{const el=event.target,widget=el.closest?.('[data-focus-widget]');if(!widget)return;const key=el.dataset.focusSetting||el.dataset.exchartFilter;if(!key)return;event.stopImmediatePropagation();if(key==='logTime'&&!el.validity.valid)return;const value=key==='interval'?Number(el.value):el.value,patch={[key]:value};if(key==='exerciseId')patch.setup=null;const selector=el.dataset.focusSetting?`[data-focus-setting="${key}"]`:`[data-exchart-filter="${key}"]`;saveSettings(widget.dataset.focusWidget,patch,widget.dataset.presetId);document.querySelector(`[data-focus-widget="${widget.dataset.focusWidget}"] ${selector}`)?.focus({preventScroll:true});},true);
 document.addEventListener('submit',event=>{if(event.target.id!=='focus-weight-form')return;event.preventDefault();event.stopImmediatePropagation();submitWeight(event.target).catch(e=>host.toast(e.message));},true);
}
window.WorkoutFocusWidgets={init,render,modal,todayPlan};
})();
