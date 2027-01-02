/* Profile-local training requests. Cards hold drafts or references, never commands. */
(() => {
 'use strict';
 const planner=()=>window.WorkoutPlanner, widgets=()=>window.WorkoutFocusWidgets;
 const uid=()=>crypto.randomUUID();
 const calendar=window.WorkoutAxoCalendar,days=calendar.weekdays;
 const available=x=>x&&!x.archived&&!x.deleted;
 const norm=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const mentioned=(text,name)=>!!name&&(' '+norm(text)+' ').includes(' '+norm(name)+' ');
 const weekScope=/\b(?:(?:the )?(this|current|next|coming|last|previous)|(my|the)) (?:training |workout )?week\b/;
 const planTitle=/^(?:(?:my|the|a) )?(?:(?:weekly|current|active|selected|saved|training|workout|exercise) )*(?:plan|schedule|split|routine|program|programme|training week)$/;
 const requestWords=text=>norm(calendar.normalizeWeekPossessive(text)).replace(/\b(what|how)s\b/g,'$1 s')
  .replace(/^(?:(?:hey|axo|please) |(?:can|could|would) you )+/,'').replace(/ please$/,'');
 const weekPronoun=/^(?:(?:what|how) (?:does|did|s|is|was|will) (?:it|that|this) (?:be )?(?:(?:look|looking)(?: like)?|like|shaping up)|show (?:me )?(?:it|that)|walk me through (?:it|that))$/;
 function weeklyPlanQuery(request){
  if(/^(?:what(?: is| s)|show(?: me)?) (?:a|an) /.test(request))return null;
  const subject=request.replace(/^(?:(?:what|how) (?:s|is|was|are|were|does|did|will)(?: on)?|do i have|can i see|give me an overview of|give me|show(?: me)?|view|open|display|summarize|summarise|read(?: me)?|tell me(?: about)?|walk me through) /,'')
   .replace(/ (?:for me|training wise|workout wise)$/,'')
   .replace(/ (?:going to |be )?(?:(?:look|looking)(?: like)?|shaping up|like)$/,'');
  const scope=subject.match(weekScope);
  if(!scope)return planTitle.test(subject)?{period:null}:null;
  // "This week's training plan" and "my training plan for this week" have
  // the same two parts. Keep the entire remaining subject to avoid capturing
  // a meal plan, a request to create a plan or a question about a specific day.
  const before=subject.slice(0,scope.index).trim(),after=subject.slice(scope.index+scope[0].length).trim();
  if(before&&after)return null;
  const topic=before.replace(/\b(?:for|in|of|on)$/,'').trim()||after;
  const scheduleTopic=/^(?:(?:(?:my|the) )?(?:planned |scheduled )?(?:workouts?|training(?: sessions?)?|schedule|sessions?|exercises)|(?:what )?(?:do i have|am i (?:doing|training)|did i have|i have|have i got)(?: planned| scheduled)?|(?:which|what) (?:workouts|sessions)(?: do i have| are scheduled)?|(?:what|which) days do i train|planned|scheduled)$/;
  if(topic&&!planTitle.test(topic)&&!scheduleTopic.test(topic))return null;
  const period=scope[1]||(/^(?:my|the) week$/.test(scope[0])?'this':null);
  return {period};
 }
 // Only follow an uninterrupted exchange about the week. Older chats may contain
 // a provider reply where the current router would have opened a local card.
 function weekFollowUp(text,messages=[]){
  const request=requestWords(text);
  if(messages.at(-1)?.askWeek&&/^(?:yes|yeah|yep|sure|correct|that s right)(?: please)?$/.test(request))return {kind:'week-view'};
  if(!weekPronoun.test(request))return null;
  for(let i=messages.length-1;i>=1;i-=2){
   const reply=messages[i],question=messages[i-1];
   if(reply?.role!=='assistant'||question?.role!=='user')return null;
   if(reply.local&&reply.card?.kind==='week-view'&&validCard(reply.card))return {kind:'week-view',snapshot:reply.card};
   if(reply.askWeek)return {kind:'confirm-week'};
   if(reply.local)return null;
   const previous=requestWords(question.content);
   if(weeklyPlanQuery(previous))return {kind:'week-view',lookup:question.content};
   if(!weekPronoun.test(previous))return null;
  }
  return {kind:'confirm-week'};
 }
 function intent(text,followUp=false){
  const request=requestWords(text);
  if(weeklyPlanQuery(request))return 'week-view';
  if(/^(create|make|build|draft|plan|generate|arrange|schedule|organize)\b/.test(request)){
   if(/\b(week|weekly)\b/.test(request))return 'week';
   if(/\btemplate\b/.test(request))return 'template';
   if(/\b(workout|session)\b/.test(request))return 'workout';
  }
  const day=calendar.parseDate(text);
  if(day.kind==='none')return null;
  if(day.kind==='date'&&day.date===planner().dateKey()&&/\btoday\b/.test(request)&&/^(show|what|do i have|am i scheduled|today s (workout|plan|schedule))\b/.test(request)
    &&/\b(workout|scheduled|planned|training|plan|train|schedule|should i do)\b/.test(request))return 'today';
  const read=/^(?:show (?:me )?|tell me (?:what |which )?|what (?:s |is |was |were |are |do i have |did i have |am i |was i |workouts? |sessions? |exercises? )|which (?:workouts?|sessions?|exercises?) |(?:do|did) i have |(?:am|was) i scheduled |is there )/.test(request)
    &&/\b(plan|planned|schedule|scheduled|supposed to|workouts?|sessions?|training|rest day)\b/.test(request)
    &&!/\b(did i (?:actually |really )?(do|train|lift|finish|complete|log)|i (?:did|logged|completed)|should i (?:change|move|skip))\b/.test(request);
  const scheduleShorthand=/^(?:what(?: s| is| was) on |what (?:do|did) i have (?:on |for )?|what (?:am|was) i (?:doing|training) (?:on )?)/.test(request)
    ||/^(?:mon|tue|wed|thu|fri|sat|sun)\w* s (?:workout|session|plan|training)\b/.test(request);
  if(!read&&!scheduleShorthand&&!(followUp&&calendar.dateOnly(text)))return null;
  return day.kind==='date'?'schedule':'which-date';
 }
 const templates=store=>store.templates.filter(t=>available(t)&&!t.adaptive&&t.exercises.length);
 const library=store=>store.exercises.filter(available);
 const named=e=>window.WorkoutExerciseIdentity.displayName(e)||e.name;
 function validExercises(store,exercises){
  const ids=new Set(library(store).map(e=>e.id));
  return !!exercises?.length&&exercises.every(e=>ids.has(e.exercise_id)&&Array.isArray(e.sets)&&e.sets.length>0);
 }
 function todayItems(store){
  const date=planner().dateKey(),week=widgets().chatPlan(),items=[];
  if(week&&(!week.week_start||week.week_start===planner().weekStart(date))){
   const slots=planner().weeklyEntries(store,week),progress=widgets().progressFor(slots,week);
   for(const slot of slots.filter(s=>s.weekday===progress.day&&s.template)){
    items.push({kind:'slot',plan:week.id,id:slot.id});
   }
  }
  for(const p of store.plans||[])if(available(p)&&p.date===date&&p.exercises.length)items.push({kind:'plan',id:p.id});
  const active=store.sessions.find(s=>s.status==='active');
  if(active)items.unshift({kind:'session',id:active.id});
  return items;
 }
 // The conversation keeps only the fields the card displays. Later edits cannot rewrite its answer.
 function prescriptionView(entity){
  return {name:entity.name,exercises:entity.exercises.map(ex=>({
   name:named(ex),measurement:ex.measurement,
   sets:ex.sets.map(({reps,target_reps,duration,distance})=>({reps,target_reps,duration,distance}))
  }))};
 }
 function scheduleForDate(store,date,today,week=widgets().chatPlan()){
  const calendar=planner(),weekDates=calendar.weekDates(date),day=weekDates.indexOf(date);
  const plans=[],recordedDayPlans=new Set();
  for(const session of store.sessions){
   const snapshot=session.plan_snapshot,plan=snapshot?.plan,origin=snapshot?.weekly_plan;
   if(!available(session)||!plan?.exercises?.length||!calendar.validDate(plan.date))continue;
   // A catch-up workout retains the original weekday even when it was performed on a rest day.
   const scheduled=origin?calendar.weekDates(plan.date)[origin.weekday]:plan.date;
   if(scheduled!==date)continue;
   if(!origin)recordedDayPlans.add(plan.id);
   plans.push(prescriptionView(plan));
  }
  for(const plan of store.plans||[]){
   if(available(plan)&&plan.date===date&&plan.exercises?.length&&!recordedDayPlans.has(plan.id))plans.push(prescriptionView(plan));
  }
  const applies=week&&(!week.week_start||week.week_start===weekDates[0]);
  const recurring=applies&&!week.week_start;
  if(plans.length&&date<today&&recurring)return {source:'dated',plans};
  if(applies){
   const slots=calendar.weeklyEntries(store,week),progress=widgets().progressFor(slots,week,date);
   for(const slot of slots){
    if(slot.weekday!==day||!available(slot.template)||!slot.template.exercises.length)continue;
    const recorded=progress.matched.get(slot.id)?.plan_snapshot?.plan;
    if(recorded&&calendar.weekStart(recorded.date)===weekDates[0])continue;
    plans.push(prescriptionView(slot.template));
   }
  }
  const source=recurring&&date<today?'recurring':plans.length||applies?'dated':'missing';
  return {source,plans};
 }
 function weekOverview(card,text,store){
  const selected=widgets().chatPlan(),period=weeklyPlanQuery(requestWords(text))?.period??requestWords(text).match(weekScope)?.[1];
  const offset=['next','coming'].includes(period)?7:['last','previous'].includes(period)?-7:0;
  const date=selected?.week_start&&!period?selected.week_start:planner().weekStart(planner().addDays(card.date,offset));
  const starts=planner().weekDates(date),active=selected&&(!selected.week_start||selected.week_start===date);
  let schedule;
  if(active&&!period){
   schedule=days.map(()=>({source:'dated',plans:[]}));
   for(const slot of planner().weeklyEntries(store,selected)){
    schedule[slot.weekday].plans.push(available(slot.template)?prescriptionView(slot.template):{name:'Unavailable workout',exercises:[]});
   }
  }else schedule=starts.map(day=>scheduleForDate(store,day,card.date,selected));
  const today=starts.indexOf(card.date),next=schedule.findIndex((d,i)=>i>=today&&d.plans.length);
  const first=schedule.findIndex(d=>d.plans.length);
  return {...card,date,name:active?selected.name:'Training week',hasPlan:!!active,calendarWeek:!!period,schedule,day:next>=0?next:first>=0?first:Math.max(today,0)};
 }
 function resolve(item,date,store){
  if(item.kind==='session'){
   const session=store.sessions.find(s=>s.id===item.id);
   return {entity:session,session};
  }
  if(item.kind==='plan'){
   const entity=store.plans.find(p=>p.id===item.id&&available(p)&&p.date===date);
   const session=store.sessions.find(s=>s.source_plan_id===item.id&&!s.plan_snapshot?.weekly_plan);
   return {entity:session||entity,session};
  }
  const week=store.weekly_plans.find(p=>p.id===item.plan&&available(p));
  if(!week)return {};
  const entries=planner().weeklyEntries(store,week),slot=entries.find(e=>e.id===item.id);
  if(!slot||!slot.template||planner().weekDates(date)[slot.weekday]!==date)return {};
  const progress=widgets().progressFor(entries,week,date);
  const match=progress.matched.get(slot.id);
  const session=match?.plan_snapshot?.plan?.date===date?match:null;
  return {entity:session||slot.template,week,session};
 }
 function place(card,day,template){
  card.slots=card.slots.filter(s=>s.weekday!==day);
  if(template)card.slots.push({id:uid(),weekday:day,template_id:template.id,template:planner().weeklyTemplateCopy(template)});
 }
 function addExercise(card,e,host,prescription){
  if(!e||card.exercises.length>=20||card.exercises.some(x=>x.exercise_id===e.id))return;
  const row=host.makeExercise(e);
  if(prescription&&['weight_reps','bodyweight_reps','weighted_bodyweight','assisted_bodyweight','reps'].includes(e.measurement)){
   row.sets=Array.from({length:prescription.sets},()=>({...row.sets[0],id:uid(),reps:prescription.reps}));
  }
  card.exercises.push(row);
 }
 function create(kind,text,host,weekContext=null){
  const store=host.data(),card={kind,id:(kind==='week'?'axo-week-':'')+uid(),date:planner().dateKey()};
  if(kind==='week-view')return weekOverview(card,text,store);
  if(kind==='schedule'){
   const weekday=calendar.weekdayTokens(text);
   if(weekContext&&validCard(weekContext)&&weekday.length===1&&calendar.dateOnly(text)&&!/(?:\b(?:last|next|this|previous|coming|week)\b|\d)/i.test(text)){
    const index=weekday[0];
    return {...card,date:planner().addDays(weekContext.date,index),...weekContext.schedule[index],weekViewId:weekContext.id};
   }
   const {date}=calendar.parseDate(text,card.date);
   return {...card,date,...scheduleForDate(store,date,card.date)};
  }
  if(kind==='today')return {...card,items:todayItems(store)};
  card.name=kind==='week'?'Training week':kind==='template'?'Training template':'Workout';
  const title=text.match(/(?:named|called)\s+["“]([^"”]{1,100})["”]/i);
  if(title)card.name=title[1];
  if(kind==='week'){
   card.slots=[];card.day=0;
   // Only unambiguous placements are prefilled. The other days remain editable.
   let previousTemplate;
   for(const clause of text.replace(/,(?=\s*\d{4}\b)/g,' ').split(/[,;\n]|\band\b/i)){
    const found=templates(store).filter(t=>mentioned(clause,t.name));
    const day=calendar.parseDate(clause,card.date);
    const weekdays=day.kind==='date'?[calendar.weekdayOf(day.date)]:(day.weekdays||[]);
    const dayOnly=day.kind==='date'&&calendar.dateOnly(clause);
    const template=found.length===1?found[0]:dayOnly?previousTemplate:null;
    if(template)for(const weekday of weekdays)place(card,weekday,template);
    previousTemplate=template;
   }
   card.day=card.slots[0]?.weekday??0;
  }else{
   card.exercises=[];
   const rx=/\b(\d+)\s*(?:sets?\s+of|[x×])\s*(\d+)\b/ig;
   const parse=match=>match&&+match[1]>=1&&+match[1]<=10&&+match[2]>=1&&+match[2]<=100?{sets:+match[1],reps:+match[2]}:null;
   const matches=[...text.matchAll(rx)];
   const source=library(store);
   const clauses=text.split(/[,;\n]|\band\b/i);
   const mentions=clauses.map(clause=>source.filter(e=>mentioned(clause,named(e))||mentioned(clause,e.name)));
   const count=new Set(mentions.flat().map(e=>e.id)).size;
   const common=matches.length===1&&(count===1||/\beach\b/i.test(text))?parse(matches[0]):null;
   clauses.forEach((clause,i)=>{
    const targets=[...clause.matchAll(rx)];
    const prescription=targets.length===1&&mentions[i].length===1?parse(targets[0]):common;
    for(const e of mentions[i])addExercise(card,e,host,prescription);
   });
  }
  return card;
 }
 function saved(card,store){
  return (card.kind==='week'?store.weekly_plans:card.kind==='workout'?store.sessions:store.templates).find(r=>r.id===card.id);
 }
 function record(card){
  const base={id:card.id,version:0,name:card.name,notes:'',archived:false,pinned:false};
  return card.kind==='week'?{...base,slots:card.slots}:{...base,folder:'',exercises:card.exercises};
 }
 function validCard(card){
  if(!card||typeof card.id!=='string'||typeof card.date!=='string')return false;
  if(card.kind==='today')return Array.isArray(card.items)&&card.items.every(i=>i&&['plan','slot','session'].includes(i.kind)&&typeof i.id==='string');
  const safeDay=day=>day&&['dated','missing','recurring'].includes(day.source)&&Array.isArray(day.plans)&&day.plans.every(plan=>plan&&typeof plan.name==='string'&&Array.isArray(plan.exercises)&&plan.exercises.every(ex=>ex&&Array.isArray(ex.sets)&&ex.sets.every(set=>set&&typeof set==='object')));
  if(card.kind==='schedule')return planner().validDate(card.date)&&safeDay(card);
  if(card.kind==='week-view')return planner().validDate(card.date)&&typeof card.name==='string'&&Number.isInteger(card.day)&&card.day>=0&&card.day<7&&Array.isArray(card.schedule)&&card.schedule.length===7&&card.schedule.every(safeDay);
  if(typeof card.name!=='string')return false;
  const hasRows=rows=>Array.isArray(rows)&&rows.every(r=>r&&typeof r.exercise_id==='string'&&Array.isArray(r.sets)&&r.sets.every(s=>s&&typeof s==='object'));
  if(card.kind==='week')return Number.isInteger(card.day)&&card.day>=0&&card.day<7&&Array.isArray(card.slots)&&card.slots.every(s=>s&&s.template&&hasRows(s.template.exercises));
  return ['template','workout'].includes(card.kind)&&hasRows(card.exercises);
 }
 function render(card,host,esc){
  if(!validCard(card))return '<p class="muted">This training card is unavailable.</p>';
  const store=host.data(),cardButton=(op,html,variant='secondary',extra='')=>window.WorkoutUI.button({action:'ask-axo',variant,html,attributes:`data-kind="card-${op}" data-value="${esc(card.id)}" ${extra}`});
  const group=(heading,action,body)=>`<section class="dashboard-module focus-widget axo-training-card" aria-label="${esc(heading)}"><header class="focus-heading has-options"><h2>${esc(heading)}</h2>${action}</header>${body}</section>`;
  const stripFor=(slots,day,preview)=>widgets().dayStrip(slots,day,true,preview,(_i,html,attrs)=>window.WorkoutUI.button({action:'ask-axo',className:'focus-day',html,attributes:`data-kind="card-day" data-value="${esc(card.id)}" ${attrs}`}));
  function dayBody(day){
   const fallback=day.source==='recurring'?'<p class="muted">From your current repeating plan. There’s no saved prescription for this date.</p>':'';
   const empty=day.source==='missing'?'There’s no saved schedule for this date.':'No workout is scheduled for this day.';
   return fallback+(day.plans.map(plan=>widgets().workoutPreview(plan.name,plan.exercises)).join('')||'<p>'+empty+'</p>');
  }
  if(card.kind==='schedule'){
   const date=new Date(card.date+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric',year:'numeric'});
   return group(date,'',dayBody(card));
  }
  if(card.kind==='week-view'){
   const weekOf=new Date(card.date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
   const slots=card.schedule.flatMap((day,weekday)=>day.plans.map(()=>({weekday})));
   if(!card.hasPlan&&!slots.length)return group('Week of '+weekOf,'',card.calendarWeek?'<p>No workouts are scheduled for this week.</p>':'<p>No weekly plan is selected in Training.</p>');
   const preview='axo-day-'+esc(card.id),strip=stripFor(slots,card.day,preview);
   return group(card.name,'',`<p class="muted">Week of ${esc(weekOf)} · ${slots.length} ${slots.length===1?'session':'sessions'}</p><div class="focus-week" role="group" aria-label="Training days">${strip}</div><section id="${preview}" class="focus-day-preview" aria-label="${days[card.day]}">${dayBody(card.schedule[card.day])}</section>`);
  }
  if(card.kind==='today'){
   const active=store.sessions.find(s=>s.status==='active');
   const shown=new Set();
   const rows=card.items.map((item,i)=>{
    const {entity,session}=resolve(item,card.date,store);
    if(!entity)return '<p class="muted">This session is no longer available.</p>';
    if(session&&shown.has(session.id))return '';
    if(session)shown.add(session.id);
    const label=session?(session.status==='active'?'Resume workout':'View workout'):'Start workout';
    const onPlan=item.kind!=='slot'||widgets().chatPlan()?.id===item.plan;
    const canStart=onPlan&&!active&&card.date===planner().dateKey()&&validExercises(store,entity.exercises);
    const footer=session||canStart?cardButton('open',label,'primary',`data-index="${i}"`):'<p class="muted">This session is unavailable to start.</p>';
    return widgets().workoutPreview(entity.name,entity.exercises,footer);
   }).join('');
   const heading=card.date===planner().dateKey()?'Today’s workout':new Date(card.date+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
   return group(heading,'',rows||'<p>No workout is scheduled for this day.</p>');
  }
  const existing=saved(card,store),locked=!!existing||!!card.accepted;
  const source=existing||card,week=card.kind==='week',workout=card.kind==='workout';
  const ready=week?source.slots?.length&&source.slots.every(s=>validExercises(store,s.template?.exercises)):validExercises(store,source.exercises);
  const startable=!workout||!store.sessions.some(s=>s.status==='active');
  const label=existing?(workout?(existing.status==='active'?'Resume workout':'View workout'):week?'View plan':'View template'):workout?'Start workout':'Save';
  const enabled=existing?available(existing):!locked&&ready&&startable;
  let act=cardButton('accept',label,'secondary',enabled?'':'disabled');
  if(card.kind==='template'){
   const run=store.sessions.find(s=>s.id==='axo-run-'+card.id&&!s.deleted);
   const canRun=run?['active','completed'].includes(run.status):ready&&(!locked||available(existing))&&!store.sessions.some(s=>s.status==='active');
   act+=cardButton('run-template',run?(run.status==='active'?'Resume workout':'View workout'):'Start workout','secondary',canRun?'':'disabled');
  }
  const field=(key,options,label)=>`<label>${label}<select data-axo-field="${key}" data-card="${esc(card.id)}">${options}</select></label>`;
  const name=locked?'':`<label>Name<input maxlength="100" data-axo-field="name" data-card="${esc(card.id)}" value="${esc(card.name)}"></label>`;
  if(week){
   const slots=source.slots||[],day=card.day,slot=slots.find(s=>s.weekday===day);
   const preview='axo-day-'+esc(card.id);
   const strip=stripFor(slots,day,preview);
   const dayChoices=templates(store);
   if(slot?.template&&!dayChoices.some(t=>t.id===slot.template_id))dayChoices.push(slot.template);
   const choices='<option value="">Rest day</option>'+dayChoices.map(t=>`<option value="${esc(t.id)}" ${slot?.template_id===t.id?'selected':''}>${esc(t.name)}</option>`).join('');
   const edit=locked?'':field('template',choices,'Workout for '+days[day]);
   const activate=existing&&available(existing)&&widgets().chatPlan()?.id!==existing.id?cardButton('activate','Use this plan'):'';
   return group(source.name,act,name+`<div class="focus-week" aria-label="Training days">${strip}</div><section id="${preview}" class="focus-day-preview">${edit}${slot?widgets().workoutPreview(slot.template.name,slot.template.exercises):'<p class="muted">Rest day</p>'}</section>`+activate+(!locked&&!slots.length&&!templates(store).length?'<p>Save a template first to add it to this week.</p>':''));
  }
  const choices='<option value="">Choose an exercise</option>'+library(store).filter(e=>!card.exercises.some(row=>row.exercise_id===e.id)).map(e=>`<option value="${esc(e.id)}">${esc(named(e))}</option>`).join('');
  const controls=locked?'':name+field('exercise',choices,'Add exercise')+(card.exercises.length?cardButton('undo','Remove last exercise','text'):'');
  const body=!source.exercises?.length?'':workout?widgets().workoutPreview(source.name,source.exercises):host.templatePreview(source);
  return group(source.name,act,controls+body+(workout&&!locked&&!startable?'<p>Finish your active workout before starting this one.</p>':''));
 }
 async function action(card,op,d,host){
  if(!validCard(card)||card.kind==='schedule')return;
  const store=host.data();
  if(op==='day'){if(['week','week-view'].includes(card.kind)&&/^[0-6]$/.test(d.day))card.day=Number(d.day);return;}
  if(card.kind==='week-view')return;
  if(op==='open'){
   const item=card.items[Number(d.index)];if(!item)return;
   const {entity,session,week}=resolve(item,card.date,store);
   if(session)return host.openSession(session);
   if(!entity||week&&widgets().chatPlan()?.id!==week.id||card.date!==planner().dateKey()||store.sessions.some(s=>s.status==='active')||!validExercises(store,entity.exercises))throw Error('Ask for today’s workout again.');
   return week?host.startWeekly(week,item.id,card.date):host.startPlanned(entity);
  }
  const existing=saved(card,store);
  if(op==='run-template'&&card.kind==='template'){
   const runId='axo-run-'+card.id,run=store.sessions.find(s=>s.id===runId&&!s.deleted);
   if(run&&['active','completed'].includes(run.status))return host.openSession(run);
   if(run||existing&&!available(existing)||!existing&&card.accepted||store.sessions.some(s=>s.status==='active'))return;
   const source=existing||record(card);
   if(!validExercises(store,source.exercises))throw Error('Choose available library exercises before starting.');
   return host.startDraft(source,runId,!!existing);
  }
  if(existing){
   if(!available(existing))return;
   if(op==='activate'&&card.kind==='week')return host.activateWeek(existing);
   if(op!=='accept')return;
   return card.kind==='week'?host.openWeek(existing):card.kind==='template'?host.openTemplate(existing):host.openSession(existing);
  }
  if(card.accepted)return;
  if(op==='name'){card.name=d.input.trim().slice(0,100)||card.name;return;}
  if(op==='exercise'){addExercise(card,library(store).find(e=>e.id===d.input),host);return;}
  if(op==='undo'){card.exercises.pop();return;}
  if(op==='template'){place(card,card.day,templates(store).find(t=>t.id===d.input));return;}
  if(op!=='accept')return;
  const entity=record(card),week=card.kind==='week';
  const workouts=week?entity.slots.map(s=>s.template):[entity];
  if(!workouts.length||!workouts.every(t=>validExercises(store,t.exercises)))throw Error('Choose available library exercises before continuing.');
  if(card.kind==='workout'){
   if(store.sessions.some(s=>s.status==='active'))throw Error('Finish your active workout first.');
   await host.startDraft(entity,card.id);
  }else await host.save(week?'weekly_plan':'template',entity);
  card.accepted=true;
 }
 window.WorkoutAxoTraining={intent,weekFollowUp,isWeekQuery:text=>!!weeklyPlanQuery(requestWords(text)),create,render,action};
})();
