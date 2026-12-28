/* Dashboard-only focus widgets. Settings belong to their preset; records use the store. */
(()=>{
'use strict';
let host,ready=false;
const M=()=>window.WorkoutFocusModel,T=()=>window.WorkoutTracking;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const intervals=[[1,'Day'],[3,'3 days'],[7,'Week'],[14,'2 weeks'],[30,'30 days']];
const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],metrics=[['estimated','Estimated 1RM'],['weight','Heaviest set'],['pr','PR progression'],['volume','Volume load'],['reps','Maximum reps']];
const prefs=()=>host.prefs(),data=()=>host.data(),settings=id=>prefs().dashboard.widgetSettings[id]||{};
const action=(name,label,attrs='',style='secondary')=>window.WorkoutUI.button({namespace:"focus-action",action:name,html:label,className:style,attributes:`data-help-id="focus.${name}" ${attrs}`});
const option=(value,label,current)=>`<option value="${esc(value)}" ${String(value)===String(current)?'selected':''}>${esc(label)}</option>`;
const select=(key,label,values,current)=>`<label>${label}<select data-focus-setting="${key}" data-help-id="attribute.focusSetting.${key}">${values.map(([value,text])=>option(value,text,current)).join('')}</select></label>`;
function saveSettings(id,patch,preset){const saved=window.WorkoutPreferences.saveDashboardWidgetSettings(id,{...settings(id),...patch},preset);host.render();if(['focus-widget-settings','dashboard-widget-detail'].includes(host.getModal()?.type))host.renderModal();return saved;}
function title(name,options=false,settingsName=name,selectable=false){return `<header class="focus-heading ${options?'has-options':''}"><h2>${selectable?action('choose-lift',`<span>${esc(name)}</span>${liftChevron()}`,`aria-label="${esc(name)} — choose exercise" aria-haspopup="dialog"`,'focus-lift-title'):esc(name)}</h2>${options?action('settings','<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',`aria-label="${esc(settingsName)} settings" aria-haspopup="dialog"`,'icon-button focus-options'):''}</header>`;}
function plans(){return (data().weekly_plans||[]).filter(p=>!p.archived&&!p.deleted).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||a.name.localeCompare(b.name));}
function selectedPlan(opts){const available=plans();return opts.planId?available.find(p=>p.id===opts.planId):available[0];}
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
function exerciseRows(exercises){
 return exercises.map(ex=>{
  const groups=[];
  for(const set of ex.sets||[]){
   const targets=setTargets(set,ex.measurement),warmup=set.type==='warmup',last=groups.at(-1);
   if(last&&last.targets===targets&&last.warmup===warmup)last.count++;
   else groups.push({targets,warmup,count:1});
  }
  const details=groups.map(({count,warmup,targets})=>{
   const label=count+(warmup?' warm-up set':' set')+(count===1?'':'s');
   return '<span>'+esc(targets?label+' · '+targets:label)+'</span>';
  }).join('');
  return `<li><strong>${esc(ex.name)}</strong>${details||'<span>No sets planned</span>'}</li>`;
 }).join('');
}
function plannedWorkout(entry,plan,today=false){
 const template=entry.template,exercises=template?.exercises||[],attrs=`data-plan="${esc(plan.id)}" data-slot="${esc(entry.id)}"`;
 const heading=`<h4>${esc(template?.name||'Workout unavailable')}</h4>`;
 let start=action('start','Start workout',attrs,'primary');
 if(today){
  const active=data().sessions.find(s=>s.status==='active'),source=active?.plan_snapshot?.weekly_plan;
  let origin;
  try{origin=JSON.parse(localStorage.getItem('workout.weekly-start'));}catch{}
  if(active){
   const matches=source?.id===plan.id&&source.weekday===entry.weekday&&
    (origin?.session===active.id?origin.slot===entry.id:source.template_id===template?.id);
   start=matches?window.WorkoutUI.button({action:'resume',variant:'primary',html:'Resume workout'}):'<p class="muted">Finish your active workout to start another.</p>';
  }
 }
 if(!exercises.length)return `<article class="focus-planned-workout">${heading}<p class="muted">${template?'No exercises yet.':'Workout details are unavailable.'}</p>${template?action('edit-workout','Edit workout',attrs):''}</article>`;
 return `<article class="focus-planned-workout">${heading}<ul>${exerciseRows(exercises)}</ul><footer>${start}</footer></article>`;
}
const libraryDays=new Map();
let todaySelection=null;
function trainingWeek(options={}){
 const opts=settings('training-week'),today=options.today===true,plan=options.plan||selectedPlan(opts)||(today?plans()[0]:null),compact=options.size==='small';
 const date=new Date().toDateString(),activeWeek=today&&data().sessions.find(s=>s.status==='active')?.plan_snapshot?.weekly_plan;
 const openingDay=activeWeek&&activeWeek.id===plan?.id?activeWeek.weekday:selectedDay({});
 const day=today?(todaySelection?.plan===plan?.id&&todaySelection?.date===date?todaySelection.day:openingDay):options.plan?(libraryDays.has(plan.id)?libraryDays.get(plan.id):[...plan.slots].sort((a,b)=>a.weekday-b.weekday)[0]?.weekday??selectedDay({})):selectedDay(opts);
 const previewId=options.plan?'week-preview-'+esc(plan.id):'focus-training-day-preview';
 const heading=options.plan?'':title('Training week',true);
 if(!plan&&!today){
  if(compact)return heading+action(prefs().templates?'templates':'settings',prefs().templates?'Choose or create a weekly plan':'Choose a weekly plan');
  return heading+`<div class="empty compact"><h3>${opts.planId?'Choose an available weekly plan':'Your training week starts here'}</h3><p>${opts.planId?'The selected plan is no longer available. Open the … settings to choose another.':'Create a weekly plan in Templates, then choose it in the … settings to preview each day.'}</p>${prefs().templates?action('templates','Open Templates'):''}</div>`;
 }
 const entries=plan?window.WorkoutPlanner.weeklyEntries(data(),plan):[],expanded=day!==null&&(today||options.plan||!compact||opts.expanded===true);
 const strip=days.map((label,i)=>{
  const count=entries.filter(e=>e.weekday===i).length;
  return action('day',`<span>${label}</span><span class="focus-day-indicator" aria-hidden="true">${count?'●':'–'}</span>`,`data-day="${i}" aria-pressed="${day===i}" aria-expanded="${expanded&&day===i}" aria-controls="${previewId}" data-focus="focus-day-${i}" aria-label="${label}: ${count} planned workout${count===1?'':'s'}"`,'focus-day');
 }).join('');
 const preview=!plan?action('templates','Choose a weekly plan'):expanded?dayWorkouts(entries,plan,day,today):'';
 return heading+`<div class="focus-week" role="group" aria-label="Training days">${strip}</div><section id="${previewId}" class="focus-day-preview" ${expanded?'':'hidden'} aria-label="${day===null?'Day':days[day]} workout preview">${preview}</section>`;
}
function libraryWeek(plan){
 return `<section class="focus-widget" data-widget-size="small" data-library-week="${esc(plan.id)}">${trainingWeek({plan,size:'small'})}</section>`;
}
function dayWorkouts(entries,plan,day,today=false){
 const workouts=entries.filter(entry=>entry.weekday===day).map(entry=>plannedWorkout(entry,plan,today));
 if(workouts.length)return workouts.join('');
 if(today){
  const next=Array.from({length:6},(_,i)=>(day+i+1)%7).find(d=>entries.some(e=>e.weekday===d));
  return '<p class="muted">No workout planned for this day.</p>'+(next===undefined?action('add-workout','Add workout',`data-plan="${esc(plan.id)}" data-day="${day}"`):action('day','Next workout · '+days[next],`data-day="${next}"`));
 }
 return `<p class="muted">No workout planned for this day.</p><div class="focus-day-actions">${window.WorkoutUI.button({action:'start-empty',variant:'primary',html:'Start workout'})}${action('add-workout','Add workout',`data-plan="${esc(plan.id)}" data-day="${day}"`)}</div>`;
}
// Keep the live day buttons in place while the card reveals the workout below them.
function toggleInlineDay(widget,button,day,expanded){
 const id='training-week',opts=settings(id),plan=selectedPlan(opts);
 if(!plan){host.render();return;}
 if(!window.WorkoutPreferences.saveDashboardWidgetSettings(id,{...opts,day,expanded},widget.dataset.presetId))return;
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
  preview.innerHTML=dayWorkouts(window.WorkoutPlanner.weeklyEntries(data(),plan),plan,day);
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
 const {opts,exercise,metric}=liftSelection(),parts=exercise?.name.match(/^(.*?)\s+\(([^()]*)\)$/),name=parts?.[1]||exercise?.name;
 return title(name||'Choose exercise',true,'Lift progression',true)+(exercise?window.WorkoutExerciseAnalytics.render(data().sessions,exercise,{...opts,metric,hideFilters:true,compact:true,...options,active:true,inspect:true}):'<div class="empty compact"><p>Tap the title or open the … settings to choose a lift. This chart uses your existing exercise history.</p></div>');
}
function widgetSettings(id){
 if(id==='training-week'){
  const opts=settings(id),plan=selectedPlan(opts);
  return `<div class="focus-controls">${select('planId','Weekly plan',[['','Use first pinned or available plan'],...plans().map(p=>[p.id,p.name])],opts.planId||'')}</div>${plan?`<p class="small muted">${esc(plan.name)} · ${plan.week_start?'Week of '+esc(plan.week_start):'Repeating week'}</p>`:'<p class="small muted">Choose an available weekly plan to preview its days.</p>'}`;
 }
 if(id==='bodyweight-trend'){
  const opts=M().weightSettings(settings(id));
  return `<div class="focus-controls"><label>Period${window.WorkoutTimePeriods.select(opts.range,'data-focus-setting="range" data-help-id="attribute.focusSetting.range"')}</label>${select('interval','Log every',intervals,opts.interval)}${select('smooth','Trend',[['off','Recorded weights'],['on','7-day average of logged weights']],settings(id).smooth||'off')}<label>Log at (device time)<input type="time" data-focus-setting="logTime" data-help-id="attribute.focusSetting.logTime" value="${opts.logTime}" required></label></div><p class="small muted">The next weigh-in is this interval after your latest logged date, at the time you choose. You can log earlier or later.</p>`;
 }
 const {opts,exercises,exercise,metric}=liftSelection();
 return `<div class="focus-controls"><div class="focus-lift-field"><span class="focus-field-label">Lift</span>${action('choose-lift',`<span>${esc(exercise?.name||'Choose an exercise')}${exercise?.archived?' · archived':''}</span>${liftChevron()}`,'aria-label="Choose lift" aria-haspopup="dialog"','focus-lift-select')}</div>${select('metric','Measure',metrics,metric)}</div>${exercise?window.WorkoutExerciseAnalytics.filters(data().sessions,exercise,{...opts,active:true}):''}`;
}
function weightChart(rows,options={}){
 if(!rows.length)return '<div class="empty compact"><p>No entries in this period. Log a weight or choose another period in ….</p></div>';
 const values=rows.map(r=>T().toDisplay(r.weight_kg,'weight')),low=Math.max(0,Math.floor(Math.min(...values))-1),high=Math.ceil(Math.max(...values))+1,ticks=[low,(low+high)/2,high];
 const number=v=>Number(v).toLocaleString(undefined,{maximumFractionDigits:1}),plotEnd=356-Math.max(...ticks.map(v=>number(v).length))*(options.merged?9:7)-10;
 const height=options.merged?132:180,top=options.merged?12:16,bottom=height-(options.merged?30:34);
 const start=Date.parse(rows[0].date+'T12:00:00'),end=Date.parse(rows.at(-1).date+'T12:00:00'),x=r=>start===end?(18+plotEnd)/2:18+(plotEnd-18)*(Date.parse(r.date+'T12:00:00')-start)/(end-start),y=v=>bottom-(bottom-top)*(v-low)/(high-low);
 const label=d=>new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'}).format(new Date(d+'T12:00:00'));
 return `<svg class="focus-weight-chart" viewBox="0 0 360 ${height}" preserveAspectRatio="xMaxYMid meet" role="img" aria-label="Bodyweight trend in ${T().unit('weight')}; exact entries ${options.merged?'in Expand Bodyweight':'below'}"><title>Bodyweight trend</title>${ticks.map(v=>`<path class="focus-chart-grid" d="M18 ${y(v)}H${plotEnd}"/><text x="356" text-anchor="end" y="${y(v)+4}">${esc(number(v))}</text>`).join('')}<polyline points="${rows.map((r,i)=>`${x(r)},${y(values[i])}`).join(' ')}"/>${rows.map((r,i)=>`<circle cx="${x(r)}" cy="${y(values[i])}" r="4.5"/>`).join('')}<text x="${options.merged&&start===end?(18+plotEnd)/2:18}" ${options.merged&&start===end?'text-anchor="middle"':''} y="${height-7}">${esc(label(rows[0].date))}</text>${start!==end?`<text x="${plotEnd}" y="${height-7}" text-anchor="end">${esc(label(rows.at(-1).date))}</text>`:''}</svg>`;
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
 return (options.merged?title('Bodyweight',true).replace('</h2>',`</h2>${action('log-weight','Log weight','','text-button focus-merge-log')}`):title('Bodyweight',true))+`<div class="focus-weight-summary"><div class="focus-weight-current">${options.merged?'':action('log-weight','Log weight','','text-button')}<strong>${latest?'<span class="focus-weight-amount">'+esc(T().format(latest.weight_kg,'weight'))+'</span> <small>'+T().unit('weight')+'</small>':'—'}</strong>${latest?'':'<span class="small muted">No entries yet</span>'}</div><aside class="focus-weigh-in" aria-label="Weigh-in schedule">${weighInWindow()}</aside></div>${rows.length?weightChart(window.WorkoutNeeds.weightTrend(rows,{range,smooth:settings('bodyweight-trend').smooth==='on'}).points,options):'<div class="empty compact"><p>Log your first weight to start this trend.</p></div>'}${shown.length?`<p class="small muted">${window.WorkoutNeeds.weightTrend(rows,{range}).days} logged days${settings('bodyweight-trend').smooth==='on'?' · 7-day average of available entries':''}${shown.length>1?' · Change '+T().format(window.WorkoutNeeds.weightTrend(rows,{range,smooth:settings('bodyweight-trend').smooth==='on'}).change,'weight')+' '+T().unit('weight'):''}</p>`:''}${shown.length&&!options.merged?`<details class="focus-weight-values"><summary>Entries · ${shown.length}</summary><ul>${[...shown].reverse().map(r=>`<li><span>${esc(r.date)} · ${esc(T().format(r.weight_kg,'weight'))} ${T().unit('weight')}</span>${action('log-weight','Edit',`data-id="${esc(r.id)}" aria-label="Edit weight for ${esc(r.date)}"`,'text-button')}</li>`).join('')}</ul></details>`:''}`;
}
function render(id,options={}){if(!host)return '';if(id==='macros')return window.WorkoutNutritionUI.render();const markup=({'training-week':trainingWeek,'lift-progression':liftProgression,'bodyweight-trend':bodyweight})[id];return markup?`<section class="focus-widget ${options.merged?'is-merged':''}" data-focus-widget="${id}" data-widget-size="${options.size||'detail'}" ${id==='lift-progression'?'data-widget-inspector-host="lift-progression"':''} data-preset-id="${esc(prefs().dashboard.activePresetId)}">${markup(options)}</section>`:'';}
function modal(m){
 const needs=window.WorkoutNeedsWidgets?.modal(m);if(needs!=null)return needs;
 const nutrition=window.WorkoutNutritionUI.modal(m);if(nutrition!==null)return nutrition;
 if(m.type==='focus-widget-settings'){
  if(!['training-week','lift-progression','bodyweight-trend'].includes(m.widgetId))return null;
  const title=({'training-week':'Training week','lift-progression':'Lift progression','bodyweight-trend':'Bodyweight'})[m.widgetId]+' settings',current=m.presetId===prefs().dashboard.activePresetId;
  return host.sheet(title,current?`<div class="focus-widget-settings" data-focus-widget="${m.widgetId}" data-preset-id="${esc(m.presetId)}">${widgetSettings(m.widgetId)}${['lift-progression','bodyweight-trend'].includes(m.widgetId)?`<button type="button" class="secondary full" data-action="dashboard-merge" data-merge-operation="expand" data-merge-widget="${m.widgetId}">View details and entries</button>`:''}</div>`:'<p>This dashboard preset has changed. Close this sheet and open the widget settings again.</p>',action('settings-done','Done','','primary'));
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
 if(name==='settings'&&['training-week','lift-progression','bodyweight-trend'].includes(id)){host.openModal({type:'focus-widget-settings',widgetId:id,presetId:preset,returnTo:host.getModal()?.type==='dashboard-widget-detail'?host.getModal():null,restoreSelector:`[data-focus-widget="${id}"] [data-focus-action="settings"]`});}
 else if(name==='choose-lift'&&id==='lift-progression')openLiftPicker(preset);
 else if(name==='settings-done')host.closeModal();
 else if(name==='day'){
  const day=Number(el.dataset.day);
  if(!Number.isInteger(day)||day<0||day>6)return;
  const expanded=el.getAttribute('aria-expanded')!=='true';
  const library=el.closest('[data-library-week]');
  if(library){
   const plan=plans().find(p=>p.id===library.dataset.libraryWeek);if(!plan)return;
   libraryDays.set(plan.id,expanded?day:null);
   library.innerHTML=trainingWeek({plan,size:'small'});
   library.querySelector(`[data-day="${day}"]`).focus({preventScroll:true});return;
  }
  if(widget?.closest('.workout-dashboard[aria-label="Today"]')){
   const plan=selectedPlan(settings('training-week'))||plans()[0];
   todaySelection={plan:plan?.id,date:new Date().toDateString(),day};host.render();
   document.querySelector(`[aria-label="Today"] .focus-day[data-day="${day}"]`)?.focus({preventScroll:true});return;
  }
  const compact=widget?.dataset.widgetSize==='small';
  if(compact&&widget.closest('[data-dashboard-module="training-week"]'))return toggleInlineDay(widget,el,day,expanded);
  if(saveSettings(id,{day:expanded||compact?day:null,expanded},preset))
   document.querySelector(`[data-focus-action="day"][data-day="${day}"]`)?.focus({preventScroll:true});
 }
 else if(name==='add-workout')await window.WorkoutWeeklyUI.addWorkout(el.dataset.plan,Number(el.dataset.day));
 else if(name==='edit-workout')await window.WorkoutWeeklyUI.editWorkout(el.dataset.plan,el.dataset.slot);
 else if(name==='templates'&&widget?.closest('.workout-dashboard[aria-label="Today"]'))window.WorkoutLibraryBrowser.open('weekly','browse');
 else if(name==='templates')await window.WorkoutPlanningUI.setView('templates');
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
window.WorkoutFocusWidgets={init,render,modal,libraryWeek};
})();
