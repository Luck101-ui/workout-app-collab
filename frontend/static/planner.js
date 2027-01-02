/* Muscle-based planning calculations. No storage, network or UI side effects. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.WorkoutPlanner = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const copy = value => JSON.parse(JSON.stringify(value));
  const canonical = value => Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
  const muscles = Object.freeze([
    ['chest','Chest'],['lats','Lats'],['upper_back','Upper back'],['front_delts','Front delts'],
    ['side_delts','Side delts'],['rear_delts','Rear delts'],['biceps','Biceps'],['triceps','Triceps'],
    ['forearms','Forearms'],['quads','Quads'],['hamstrings','Hamstrings'],['glutes','Glutes'],
    ['calves','Calves'],['core','Core']
  ].map(([id,name])=>Object.freeze({id,name})));
  const muscleIds = new Set(muscles.map(m=>m.id));
  const catalogue=typeof module==='object'&&module.exports?require('./classification.js'):typeof window!=='undefined'?window.WorkoutClassification:null;
  const mapping=typeof module==='object'&&module.exports?require('./mapping.js'):typeof window!=='undefined'?window.WorkoutMapping:null;
  const programmingMuscles=[...(mapping?.groupOptions||[]),...(mapping?.options||catalogue?.options||[])].map(t=>({id:t.entity_id,name:t.label,group:(typeof module==='object'&&module.exports?require('./taxonomy.js'):window.WorkoutTaxonomy).path(t.entity_id)}));
  const programmingIds=new Set(programmingMuscles.map(m=>m.id));
  function detailedRolesInfo(exercise,library=null){
    const current=library?.find(e=>e.id===(exercise.exercise_id||exercise.id));
    const a=current?mapping.resolve(current,exercise.setup):exercise.muscle_attribution;
    if(!a||a.catalogue_id!=='workout.hypertrophy.luck101'||!['1.0.0','1.1.0','1.2.0','1.3.0'].includes(a.catalogue_version))return {source:'unmapped',roles:[]};
    const result=new Map();for(const r of mapping.analysisRows(a)){if(!programmingIds.has(r.target_id)||(a.catalogue_version!=='1.0.0'&&!['direct','indirect'].includes(r.volume)))continue;const role=a.catalogue_version!=='1.0.0'?(r.volume==='direct'?'direct':'assisting'):r.role,group=mapping.groupCatalogue.groups.find(g=>g.id===r.target_id||g.targets.includes(r.target_id));for(const id of [r.target_id,...(group&&a.mapping_version!==2?[group.id]:[])])if(!result.has(id)||role==='direct')result.set(id,role);}return {source:'explicit',roles:[...result].map(([muscle,role])=>({muscle,role}))};
  }
  const DAY = 86400000;
  const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value+'T12:00:00Z')) && new Date(value+'T12:00:00Z').toISOString().slice(0,10) === value;
  function dateKey(value = new Date()) {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      if (!validDate(value)) throw new RangeError('Choose a valid date');
      return value;
    }
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) throw new RangeError('Choose a valid date');
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  }
  function addDays(date, amount) {
    if (!validDate(date) || !Number.isInteger(amount)) throw new RangeError('Choose a valid date and day count');
    return new Date(Date.parse(date+'T12:00:00Z') + amount*DAY).toISOString().slice(0,10);
  }
  function weekStart(date = dateKey()) {
    date = dateKey(date);
    return addDays(date, -((new Date(date+'T12:00:00Z').getUTCDay()+6)%7));
  }
  const weekDates = date => Array.from({length:7},(_,index)=>addDays(weekStart(date),index));
  function phaseForDate(store, date) {
    if (!validDate(date)) return null;
    return (store?.phases||[]).filter(p=>!p.archived && p.start_date<=date && p.end_date>=date).sort((a,b)=>b.start_date.localeCompare(a.start_date)||a.id.localeCompare(b.id))[0]||null;
  }
  function defaultRule() {
    return {volume_enabled:false,volume_min:0,volume_max:20,frequency_enabled:false,frequency:2,
      spacing_enabled:false,spacing_hours:48,effort_enabled:false,effort_scale:'rir',effort_min:2,effort_max:3};
  }
  function rulesFor(phase, muscle) { return {...defaultRule(),...(phase?.rules?.[muscle]||{})}; }
  function cleanRoles(value) {
    const seen = new Set();
    return value.filter(r=>r && muscleIds.has(r.muscle) && ['direct','assisting'].includes(r.role) && !seen.has(r.muscle) && seen.add(r.muscle)).map(r=>({muscle:r.muscle,role:r.role}));
  }
  // Editable starting points, not measured stimulus or equivalent-set weights.
  // Only explicit built-in IDs are mapped; custom exercises stay unmapped.
  const suggestions = {};
  function suggest(ids,direct,assisting=[]) {
    ids.split(' ').forEach(id=>{suggestions['ex-'+id]=[...direct.map(muscle=>({muscle,role:'direct'})),...assisting.map(muscle=>({muscle,role:'assisting'}))];});
  }
  suggest('ab-wheel abdominal-crunch cable-crunch hanging-knee-raise plank',['core']);
  suggest('bench-press-barbell bench-press-dumbbell chest-press-machine incline-bench-press-barbell incline-bench-press-dumbbell push-up',['chest'],['triceps','front_delts']);
  suggest('cable-fly around-the-world',['chest']);
  suggest('bicep-curl-barbell bicep-curl-dumbbell hammer-curl',['biceps'],['forearms']);
  suggest('tricep-extension-dumbbell tricep-pushdown',['triceps']);
  suggest('chin-up chin-up-assisted lat-pulldown pull-up pull-up-assisted pull-up-weighted',['lats'],['biceps','upper_back']);
  suggest('row-barbell row-dumbbell seated-cable-row',['upper_back'],['lats','biceps','rear_delts']);
  suggest('arnold-press-dumbbell overhead-press-barbell shoulder-press-dumbbell',['front_delts'],['side_delts','triceps']);
  suggest('lateral-raise',['side_delts']);
  suggest('face-pull',['rear_delts'],['upper_back']);
  suggest('leg-extension',['quads']);
  suggest('leg-curl',['hamstrings']);
  suggest('calf-raise-machine',['calves']);
  suggest('hip-thrust-barbell hip-abduction-machine',['glutes']);
  suggest('front-squat goblet-squat squat-barbell squat-bodyweight leg-press bulgarian-split-squat lunge-dumbbell',['quads'],['glutes']);
  suggest('romanian-deadlift',['hamstrings','glutes']);
  // Dip, deadlift and back-extension roles depend heavily on intent/technique;
  // leave them unmapped rather than silently imposing a direct target.
  function libraryRow(exercise, library) {
    const id = exercise?.exercise_id || exercise?.id;
    if (Array.isArray(library)) return library.find(e=>e.id===id);
    if (library && typeof library === 'object') return library[id] || library.exercises?.find(e=>e.id===id);
    return null;
  }
  function rolesInfo(exercise, library) {
    if (Array.isArray(exercise?.muscle_roles)) {
      const roles=cleanRoles(exercise.muscle_roles);
      return {roles,source:roles.length?'saved':'none'};
    }
    const saved=libraryRow(exercise,library);
    if (saved !== exercise && Array.isArray(saved?.muscle_roles)) {
      const roles=cleanRoles(saved.muscle_roles);
      return {roles,source:roles.length?'saved':'none'};
    }
    const fallback=suggestions[exercise?.exercise_id||exercise?.id];
    return fallback?{roles:copy(fallback),source:'suggested'}:{roles:[],source:'unmapped'};
  }
  const rolesFor = (exercise,library)=>rolesInfo(exercise,library).roles;
  function planTimestamp(plan) {
    if (!validDate(plan?.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(plan?.time||'') || !Number.isInteger(plan.utc_offset_minutes) || Math.abs(plan.utc_offset_minutes)>840) return null;
    return Date.parse(`${plan.date}T${plan.time}:00Z`)-plan.utc_offset_minutes*60000;
  }
  function sessionDate(session) {
    const instant = new Date(session.started_at);
    return Number.isNaN(instant.getTime())?null:dateKey(instant);
  }
  function snapshotExercise(session, exercise) {
    const candidates=session.plan_snapshot?.plan?.exercises||[];
    return candidates.find(e=>e.id===exercise.id&&e.exercise_id===exercise.exercise_id)||null;
  }
  function records(store,view,detailed=false) {
    if (view==='completed') {
      return (store?.sessions||[]).filter(s=>s.status==='completed'&&sessionDate(s)).flatMap(session=>{
        const date=sessionDate(session), timestamp=Date.parse(session.started_at);
        const phase=session.plan_snapshot?.phase||null;
        return (session.exercises||[]).flatMap((exercise,index)=>{
          if(detailed)return (exercise.sets||[]).filter(s=>s.completed&&s.type!=='warmup').map(set=>{const info=detailedRolesInfo({...exercise,muscle_attribution:Object.hasOwn(set,'muscle_attribution')?set.muscle_attribution:exercise.muscle_attribution});return {date,timestamp,phase,exercise,roles:info.roles,roleSource:info.source,sets:[set],sessionId:session.id};});
          const preserved=snapshotExercise(session,exercise);
          // Completed role attribution never changes when the current library changes.
          const info=detailed?detailedRolesInfo(exercise):rolesInfo(Array.isArray(exercise.muscle_roles)?exercise:preserved||exercise,null);
          return {date,timestamp,phase,exercise,roles:info.roles,roleSource:info.source,
            sets:(exercise.sets||[]).filter(s=>s.completed&&s.type!=='warmup'),sessionId:session.id};
        });
      });
    }
    return (store?.plans||[]).filter(p=>!p.archived&&validDate(p.date)).flatMap(plan=>{
      const phase=phaseForDate(store,plan.date),timestamp=planTimestamp(plan);
      return (plan.exercises||[]).flatMap(exercise=>{
        if(detailed)return (exercise.sets||[]).filter(s=>s.type!=='warmup').map(set=>{const info=detailedRolesInfo({...exercise,setup:set.setup||exercise.setup},store?.exercises);return {date:plan.date,timestamp,phase,exercise,roles:info.roles,roleSource:info.source,sets:[set],planId:plan.id};});
        const info=detailed?detailedRolesInfo(exercise,store?.exercises):rolesInfo(exercise,store?.exercises);
        return {date:plan.date,timestamp,phase,exercise,roles:info.roles,roleSource:info.source,
          sets:(exercise.sets||[]).filter(s=>s.type!=='warmup'),planId:plan.id};
      });
    });
  }
  function phaseSegments(store, dates) {
    const segments=[];
    dates.forEach(date=>{
      const phase=phaseForDate(store,date),last=segments.at(-1);
      if (last && last.phase?.id===phase?.id) last.end=date;
      else segments.push({phase,start:date,end:date});
    });
    return segments;
  }
  function recordedPhaseSegments(records) {
    const groups=new Map();
    records.forEach(record=>{
      // Include the saved rule body as well as identity: two revisions of one
      // phase are different historical guidance, even if its ID is unchanged.
      const phase=record.phase||null;
      const {version,updated_at,...content}=phase||{};
      const key=phase?JSON.stringify(canonical(content)):'null';
      const existing=groups.get(key);
      if(existing){existing.start=existing.start<record.date?existing.start:record.date;existing.end=existing.end>record.date?existing.end:record.date;}
      else groups.set(key,{phase,start:record.date,end:record.date});
    });
    return [...groups.values()].sort((a,b)=>a.start.localeCompare(b.start));
  }
  function summary(store, week, muscle, view='planned') {
    if (!muscleIds.has(muscle)&&!programmingIds.has(muscle)) throw new RangeError('Choose a known muscle');
    view=view==='completed'?'completed':'planned';
    const start=weekStart(week),end=addDays(start,6), dates=weekDates(start);
    const all=records(store,view,programmingIds.has(muscle)),within=all.filter(r=>r.date>=start&&r.date<=end),roleOf=r=>r.roles.find(v=>v.muscle===muscle)?.role;
    const direct=within.filter(r=>roleOf(r)==='direct'&&r.sets.length),assisting=within.filter(r=>roleOf(r)==='assisting'&&r.sets.length);
    const directDays=[...new Set(direct.map(r=>r.date))].sort(),assistingDays=[...new Set(assisting.map(r=>r.date))].sort();
    const directSets=direct.reduce((n,r)=>n+r.sets.length,0),assistingSets=assisting.reduce((n,r)=>n+r.sets.length,0);
    const phases=view==='completed'?recordedPhaseSegments(direct):phaseSegments(store,dates),mixedPhases=phases.length>1,phase=mixedPhases?null:phases[0]?.phase||null,rule=rulesFor(phase,muscle);
    // Merge each date into one exposure; the latest preceding exposure and earliest
    // following exposure determine spacing even when several sessions share a day.
    const exposureMap=new Map();
    all.filter(r=>r.date<=end&&roleOf(r)==='direct'&&r.sets.length).forEach(r=>{
      let item=exposureMap.get(r.date);
      if(!item){item={date:r.date,first:null,last:null,unknown:false,phase:r.phase};exposureMap.set(r.date,item);}
      if(r.timestamp===null||!Number.isFinite(r.timestamp))item.unknown=true;
      else{if(item.first===null||r.timestamp<item.first)item.phase=r.phase;item.first=item.first===null?r.timestamp:Math.min(item.first,r.timestamp);item.last=item.last===null?r.timestamp:Math.max(item.last,r.timestamp);}
    });
    const exposures=[...exposureMap.values()].sort((a,b)=>a.date.localeCompare(b.date)),gaps=[];
    for(let i=1;i<exposures.length;i++){
      const from=exposures[i-1],to=exposures[i];if(to.date<start||to.date>end)continue;
      const applicable=rulesFor(view==='completed'?to.phase:phaseForDate(store,to.date),muscle);
      const hours=from.unknown||to.unknown||from.last===null||to.first===null?null:(to.first-from.last)/3600000;
      gaps.push({from:from.date,to:to.date,hours,requiredHours:applicable.spacing_hours,enabled:applicable.spacing_enabled,
        met:!applicable.spacing_enabled?null:hours===null?null:hours>=applicable.spacing_hours,phaseId:to.phase?.id||null});
    }
    const missingTime=exposures.some(e=>e.date>=start&&(e.unknown||e.first===null))||gaps.some(g=>g.hours===null);
    const knownGaps=gaps.filter(g=>g.hours!==null),enabledGaps=gaps.filter(g=>g.enabled);
    const spacingEnabled=view==='completed'?direct.some(r=>rulesFor(r.phase,muscle).spacing_enabled):phases.some(p=>rulesFor(p.phase,muscle).spacing_enabled);
    const spacing={status:!spacingEnabled?'off':enabledGaps.some(g=>g.met===false)?'warning':enabledGaps.some(g=>g.met===null)?'unknown':enabledGaps.length?'met':'unknown',
      checked:enabledGaps.filter(g=>g.met!==null).length,violations:enabledGaps.filter(g=>g.met===false).length,unknown:enabledGaps.filter(g=>g.met===null).length};
    const effort={status:'off',total:0,checked:0,missing:0,mismatchedScale:0,outOfRange:0};
    direct.forEach(record=>{
      const applicable=rulesFor(record.phase,muscle);if(!applicable.effort_enabled)return;
      effort.total+=record.sets.length;
      record.sets.forEach(set=>{
        const value=view==='completed'?set.effort:set.target_effort;
        if(value===null||value===undefined||value.value===null||value.value===undefined){effort.missing++;return;}
        if(value.scale!==applicable.effort_scale){effort.mismatchedScale++;return;}
        effort.checked++;
        if(value.value<applicable.effort_min||value.value>applicable.effort_max)effort.outOfRange++;
      });
    });
    const effortEnabled=view==='completed'?direct.some(r=>rulesFor(r.phase,muscle).effort_enabled):phases.some(p=>rulesFor(p.phase,muscle).effort_enabled);
    if(effortEnabled)effort.status=effort.outOfRange?'warning':effort.missing||effort.mismatchedScale||!effort.total?'unknown':'met';
    const weeklyStatus=(enabled,below,above)=>view==='completed'?'recorded':mixedPhases?'mixed':!enabled?'off':below?'below':above?'above':'met';
    return {weekStart:start,weekEnd:end,view,muscle,directSets,assistingSets,directDays,assistingDays,gaps,missingTime,
      shortestHours:knownGaps.length?Math.min(...knownGaps.map(g=>g.hours)):null,phase,phases,mixedPhases,rule,
      ruleStatus:{
        volume:{status:weeklyStatus(rule.volume_enabled,directSets<rule.volume_min,directSets>rule.volume_max),value:directSets,min:rule.volume_min,max:rule.volume_max},
        frequency:{status:weeklyStatus(rule.frequency_enabled,directDays.length<rule.frequency,false),value:directDays.length,target:rule.frequency},spacing,effort},
      unmappedExercises:[...new Set(within.filter(r=>r.roleSource==='unmapped'&&r.sets.length).map(r=>r.exercise.name))],
      suggestedExercises:[...new Set(within.filter(r=>r.roleSource==='suggested'&&r.sets.length&&roleOf(r)).map(r=>r.exercise.name))]};
  }
  function buildSession(plan,phase,options={}) {
    const makeId=typeof options.id==='function'?options.id:()=>globalThis.crypto.randomUUID();
    const now=options.now||new Date().toISOString();
    if (!validDate(plan?.date) || plan.archived || !Array.isArray(plan.exercises) || !plan.exercises.some(e=>e.sets?.length)) throw new Error('Add exercises and sets before starting this day');
    if (Number.isNaN(Date.parse(now))) throw new Error('Choose a valid workout start time');
    const frozenPlan=copy(plan);
    frozenPlan.exercises.forEach(exercise=>{const info=rolesInfo(exercise,options.library);exercise.muscle_roles=info.source==='unmapped'?null:info.roles;});
    const exercises=frozenPlan.exercises.map(exercise=>{
      const rawSetup=exercise.setup||(options.library||[]).find(e=>e.id===exercise.exercise_id)?.default_setup;
      const setup=options.includeSetups!==false&&rawSetup?{...copy(rawSetup),confirmed:false}:null;
      return {...copy(exercise),setup,
        sets:exercise.sets.map(set=>({...copy(set),weight:null,reps:null,duration:null,distance:null,
          setup:options.includeSetups!==false&&set.setup?{...copy(set.setup),confirmed:false}:copy(setup),completed:false,completed_at:null,effort:null,target_effort:set.target_effort?copy(set.target_effort):null,
          target_reps:set.target_reps?copy(set.target_reps):set.reps?{min:set.reps,max:set.reps}:null}))};
    });
    return {id:makeId(),name:plan.name,notes:plan.notes||'',template_id:null,source_plan_id:plan.id,
      plan_snapshot:{plan:frozenPlan,phase:phase?copy(phase):null},started_at:new Date(now).toISOString(),ended_at:null,status:'active',exercises,version:0};
  }
  // A placement owns its prescription; the library ID is provenance only.
  function weeklyTemplateCopy(template) {
    const result=copy(template);
    delete result.version; delete result.updated_at; delete result.import_source;
    delete result.adaptive; delete result.deleted;
    return {...result,folder:'',archived:false,pinned:false};
  }
  function weeklyEntries(store, week) {
    const templates=new Map((store.templates||[]).filter(t=>!t.adaptive&&!t.deleted).map(t=>[t.id,t]));
    return (week.slots||[]).map(slot=>{
      const source=templates.get(slot.template_id);
      const template=slot.id.startsWith('linked-')
        ? (source&&!source.archived?source:null)
        : slot.template||(source?weeklyTemplateCopy(source):null);
      return {...slot,template};
    }).sort((a,b)=>a.weekday-b.weekday);
  }
  function detachWeeklyTemplates(store) {
    for(const week of store.weekly_plans||[])for(const entry of weeklyEntries(store,week)){
      const slot=week.slots.find(s=>s.id===entry.id);
      if(!slot.template&&entry.template)slot.template=weeklyTemplateCopy(entry.template);
    }
    return store;
  }
  function weeklySummary(store, week) {
    const entries=weeklyEntries(store,week), totals=muscles.map(m=>({...m,directSets:0,assistingSets:0,days:[],assistingDays:[]}));
    const unmapped=new Set(),suggested=new Set();
    for(const slot of entries){
      if(!slot.template||slot.template.archived)continue;
      for(const ex of slot.template.exercises){
        const sets=ex.sets.filter(s=>s.type!=='warmup').length,info=rolesInfo(ex,store.exercises);
        if(sets&&info.source==='unmapped')unmapped.add(ex.name);
        if(sets&&info.source==='suggested')suggested.add(ex.name);
        for(const role of info.roles){const row=totals.find(m=>m.id===role.muscle);if(!row||!sets)continue;
          const direct=role.role==='direct',count=direct?'directSets':'assistingSets',days=direct?'days':'assistingDays';
          row[count]+=sets;if(!row[days].includes(slot.weekday))row[days].push(slot.weekday);
        }
      }
    }
    return {muscles:totals,unmapped:[...unmapped],suggested:[...suggested]};
  }
  // Match each recorded weekly session to at most one placement in this calendar week.
  function weeklyProgress(entries,week,sessions,date=dateKey(),origins={}) {
    const dates=weekDates(date),day=dates.indexOf(date),matched=new Map();
    const currentWeek=!week.week_start||week.week_start===dates[0];
    const saved=sessions.filter(session=>{
      const source=session.plan_snapshot?.weekly_plan,recorded=session.plan_snapshot?.plan?.date;
      return source?.id===week.id&&(session.status==='active'||
        session.status==='completed'&&currentWeek&&dates.includes(recorded));
    });
    const slotFor=session=>origins.placements?.[session.id]||(origins.session===session.id?origins.slot:null);
    // Resolve known placements first. Older recordings have the weekday and template.
    saved.sort((a,b)=>Number(!!slotFor(b))-Number(!!slotFor(a))||a.started_at.localeCompare(b.started_at));
    for(const session of saved){
      const source=session.plan_snapshot.weekly_plan,slot=slotFor(session);
      const entry=entries.find(e=>!matched.has(e.id)&&e.weekday===source.weekday&&e.template_id===source.template_id&&(!slot||e.id===slot));
      if(entry)matched.set(entry.id,session);
    }
    const missed=currentWeek?entries.filter(e=>e.weekday<day&&!matched.has(e.id)&&e.template&&!e.template.archived&&e.template.exercises.some(ex=>ex.sets?.length)):[];
    return {matched,missed,day,dates};
  }
  function buildWeeklySession(store,week,slotId,options={}) {
    const slot=weeklyEntries(store,week).find(s=>s.id===slotId),template=slot?.template;
    if(week.archived||!template||template.archived)throw new Error('Choose an available template for this day.');
    const current=options.now||new Date().toISOString(),date=options.date||dateKey(new Date(current));
    const plan={id:'plan-'+date,name:template.name,notes:template.notes||'',date,time:null,
      utc_offset_minutes:-new Date(current).getTimezoneOffset(),archived:false,exercises:copy(template.exercises)};
    const phase=(store.phases||[]).find(p=>p.id===week.phase_id&&!p.archived)||null;
    const session=buildSession(plan,phase,{...options,now:current,library:store.exercises});
    session.template_id=null;
    session.plan_snapshot.weekly_plan={id:week.id,name:week.name,weekday:slot.weekday,template_id:template.id};
    return session;
  }
  return Object.freeze({weeklyProgress,weeklyTemplateCopy,detachWeeklyTemplates,weeklyEntries,weeklySummary,buildWeeklySession,programmingMuscles,detailedRolesInfo,muscles,validDate,dateKey,addDays,weekStart,weekDates,phaseForDate,defaultRule,rulesFor,rolesInfo,rolesFor,planTimestamp,sessionDate,summary,buildSession});
});
