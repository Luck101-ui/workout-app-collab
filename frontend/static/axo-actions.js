// Local reads produce snapshots. Opening a record always resolves its ID again.
(() => {
 'use strict';
 const words=window.WorkoutAxoIntents.words;
 const planner=window.WorkoutPlanner,calendar=window.WorkoutAxoCalendar;
 const identity=window.WorkoutExerciseIdentity;
 const visible=r=>r&&!r.deleted&&!r.archived;
 const title=e=>identity.displayName(e)||e.name;
 const dates=d=>new Date(d.length===10?d+'T12:00:00':d).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'});
 const completed=store=>window.WorkoutGroups.completed(store.sessions.filter(visible)).reverse();
 const active=store=>store.sessions.find(s=>!s.deleted&&s.status==='active');
 const clean=text=>words(text).replace(/\bdb\b/g,'dumbbell').replace(/\bbb\b/g,'barbell').replace(/\bbenched\b/g,'bench').replace(/\bsquatted\b/g,'squat').replace(/\b(?:rdls?|rdl)\b/g,'romanian deadlift').replace(/\b(squat|curl|row|deadlift|dumbbell|barbell|rep)s\b/g,'$1');
 const noise=new Set('a an and are as at be before bring by can called could did do does doing far find for from get give go got had have how i in into is it last like load locate look many me most much my named numbers of on one open or our out personal please previous pull recent record reps rep retrieve saved search see session set sets show take target template templates than that the this time to toward training up use used was weight were what whats which with workout workouts would you goals goal weekly plan plans routine routines schedule progress close am library off'.split(' '));
 const tokens=text=>[...new Set(clean(text).split(' ').filter(x=>x&&!noise.has(x)))];
 function options(text,rows){
  const query=' '+clean(text)+' ';
  const named=rows.filter(r=>query.includes(' '+clean(r.name)+' '));
  if(named.length){
   const longest=Math.max(...named.map(r=>clean(r.name).length));
   return named.filter(r=>clean(r.name).length===longest);
  }
  const q=tokens(text);
  if(!q.length)return rows;
  const scored=rows.map(row=>{
   const names=clean(row.name).split(' ');
   const exact=q.every(t=>names.includes(t));
   return {row,score:exact?1+q.length/names.length:0};
  }).filter(x=>x.score).sort((a,b)=>b.score-a.score);
  return scored.map(x=>x.row);
 }
 function result(tool,summary,lines=[],choices=[],context={}){
  return {kind:'assistant-action',id:crypto.randomUUID(),tool,summary,lines,choices,...context};
 }
 const choice=(op,id,label)=>({op,id,label});
 const entry=(kind,r)=>({kind,id:r.id,name:r.name||r.title});
 const recordFiller=new Set('best all ever max maximum maxed heaviest heavy ive lifted lift logged highest hit done estimate estimated rm 1rm e1rm 1 pr pb top peak really strongest recorded tell only so biggest number gotten moved previously achieved repetition'.split(' '));
 // Only correct a mistyped letter when the exercise vocabulary gives one answer.
 function recordWords(text,vocabulary){
  const query=clean(text).replace(/\bpull ups?\b/g,'pullup').replace(/\bone rep(?:etition)? maximum\b/g,'');
  const terms=tokens(query).filter(t=>!recordFiller.has(t)).flatMap(t=>t==='pullup'?['pull','up']:[t]);
  return terms.map(word=>{
   if(word.length<4||vocabulary.has(word))return word;
   const near=[...vocabulary].filter(name=>name.length===word.length&&[...name].filter((c,i)=>c!==word[i]).length===1);
   return near.length===1?near[0]:word;
  });
 }
 function exerciseRecords(exercise,logs,host,comparison){
  if(!exercise)return result('records','That exercise is no longer available.');
  const {id,name,measurement}=exercise;
  const records=window.WorkoutExerciseRecords.model(logs.filter(s=>s.exercises.some(e=>e.exercise_id===id)),id,measurement);
  if(!records.sets)return result('records',name,['No qualifying working sets in your completed workouts.'],[],{exerciseId:id});
  const lines=[],sources=new Map();
  for(const metric of records.metrics.filter(m=>m.id!=='volume'&&m.id!=='estimated')){
   if(!metric.record)continue;
   const row=metric.record.row;
   lines.push((metric.id==='weight'&&measurement==='weight_reps'?'Heaviest logged set':metric.label)+' · '+host.formatSet(row.set,measurement)+' · '+dates(row.date));
   sources.set(row.sessionId,row.date);
  }
  if(comparison){
   const weight=records.metrics.find(m=>m.id==='weight')?.record;
   if(!weight||!['weight_reps','weighted_bodyweight'].includes(measurement)){
    lines.unshift('A lifted-weight comparison is unavailable for this exercise.');
   }else{
    const unit=comparison.unit==='profile'?host.weightUnit():comparison.unit;
    const threshold=window.WorkoutTracking.toStored(comparison.load,'weight',unit==='lb'?'imperial':'metric');
    const met=comparison.measure==='over'?weight.value>threshold:weight.value>=threshold;
    const relation=comparison.measure==='over'?'over ':'at least ';
    lines.unshift((met?'Yes':'No')+' · '+(met?'You logged a set':'No logged set was')+' '+relation+comparison.load+' '+unit+'.');
   }
  }
  if(records.estimate){
   const {value,row}=records.estimate;
   lines.push('Estimated 1RM · '+host.weight(value)+' '+host.weightUnit()+' from '+host.formatSet(row.set,measurement)+' · '+dates(row.date));
   sources.set(row.sessionId,row.date);
  }else if(measurement==='weight_reps')lines.push('An estimated 1RM needs a logged set of 1–10 reps with a positive load.');
  const choices=[...sources].map(([session,date])=>choice('session',session,sources.size===1?'Open workout':'Open workout · '+dates(date)));
  return result('records',name,lines,choices,{exerciseId:id});
 }
 function exerciseLookup(text,host,last={},pick=null,tool='history',comparison=null){
  const records=tool==='records',earlier=tool==='history-before';
  const store=host.data(),logs=completed(store),current=active(store);
  const byId=new Map();
  for(const s of [...logs,...(current?[current]:[])])for(const e of s.exercises||[])if(e.exercise_id)byId.set(e.exercise_id,{id:e.exercise_id,name:title(e),measurement:e.measurement});
  for(const e of store.exercises.filter(visible))byId.set(e.id,{id:e.id,name:title(e),measurement:e.measurement});
  const rows=[...byId.values()],used=new Set(logs.flatMap(s=>s.exercises.filter(e=>e.sets.some(v=>v.completed)).map(e=>e.exercise_id)));
  let id=pick||(earlier?last.exerciseId:null);
  if(!id){
   const vocabulary=new Set(rows.flatMap(r=>clean(r.name).split(' ')));
   const raw=records?recordWords(text,vocabulary):tokens(text);
   const terms=records?raw:raw.filter(word=>vocabulary.has(word)),query=terms.join(' ');
   const aliases=new Set([...identity.candidates(raw.join(' ')),...identity.candidates(query)].map(e=>e.id));
   const matches=terms.length?(records?rows.filter(r=>terms.every(t=>clean(r.name).split(' ').includes(t))):options(query,rows)):[];
   const all=rows.filter(r=>aliases.has(r.id)||matches.includes(r));
   const exact=all.filter(r=>clean(r.name)===query);
   const currentIds=new Set(current?.exercises.map(e=>e.exercise_id));
   const inWorkout=all.filter(r=>currentIds.has(r.id)),recorded=all.filter(r=>used.has(r.id));
   const found=exact.length?exact:records&&recorded.length?recorded:inWorkout.length?inWorkout:recorded.length?recorded:all;
   if(found.length!==1)return result(records?'records':'history',found.length?'Which exercise did you mean?':'Which exercise should I look up?',[],
    found.slice(0,8).map(r=>choice(records?'records':'history',r.id,r.name)),{awaiting:'exercise',...(comparison?{comparison}:{})});
   id=found[0].id;
  }
  if(records)return exerciseRecords(byId.get(id),logs,host,comparison);
  const name=byId.get(id)?.name||'Exercise';
  const matching=logs.filter(s=>s.exercises.some(e=>e.exercise_id===id&&e.sets.some(v=>v.completed)));
  let index=0;
  if(earlier){
   index=matching.findIndex(s=>s.id===last.sessionId);
   if(index<0)return result('history','I couldn’t locate that earlier workout in History.');
   index++;
  }
  const s=matching[index];
  if(!s)return result('history',earlier?'That’s the earliest logged workout I found for '+name+'.':'I couldn’t find any logged sets for '+name+'.',[],[],{exerciseId:id,sessionId:last.sessionId});
  const sets=s.exercises.filter(e=>e.exercise_id===id).flatMap(e=>e.sets.filter(v=>v.completed).map(v=>({type:v.type,value:host.formatSet(v,e.measurement)})));
  return result('history',name+' · '+dates(s.started_at),sets.map((v,i)=>(v.type==='warmup'?'Warm-up':'Set '+(i+1))+' · '+v.value),
   [choice('session',s.id,'Open workout')],{exerciseId:id,sessionId:s.id});
 }
 function status(host){
  const s=active(host.data());
  if(!s)return result('active','You have no workout in progress.');
  const remaining=[],logged=[];
  for(const e of s.exercises){
   const outstanding=e.sets.filter(v=>!v.completed).length;
   if(outstanding&&!host.skippedExercise(e.id))remaining.push(title(e)+' · '+outstanding+(outstanding===1?' set left':' sets left'));
   e.sets.forEach((v,i)=>{if(v.completed)logged.push({at:Date.parse(v.completed_at),label:title(e)+' · set '+(i+1)+' · '+host.formatSet(v,e.measurement)});});
  }
  const dated=logged.filter(x=>Number.isFinite(x.at)).sort((a,b)=>b.at-a.at);
  const last=dated.length?'Last logged: '+dated[0].label:logged.length?logged.length+' sets logged.':'No sets logged yet.';
  return result('active',s.name,[last,...(remaining.length?remaining:['All listed sets are complete.'])],[choice('resume',s.id,'Resume workout')]);
 }
 function adherence(text,host){
  const parsed=calendar.parseDate(text);
  if(parsed.kind!=='date')return result('adherence',parsed.message||'Which day should I check against your workout log?',[],[],{awaiting:'date'});
  const date=parsed.date,store=host.data(),rows=[],seen=new Set(),dayPlans=new Set();
  function add(name,session){
   if(session&&seen.has(session.id))return;
   if(session)seen.add(session.id);
   rows.push(name+' · '+(!session?'No matching workout logged':session.status==='active'?'In progress':'Completed '+dates(session.started_at)));
  }
  const sessions=store.sessions.filter(s=>!s.deleted&&['completed','active'].includes(s.status));
  for(const s of sessions){
   const plan=s.plan_snapshot?.plan,week=s.plan_snapshot?.weekly_plan;
   if(!plan||!planner.validDate(plan.date))continue;
   const scheduled=week?planner.weekDates(plan.date)[week.weekday]:plan.date;
   if(scheduled===date){add(plan.name||s.name,s);if(!week)dayPlans.add(plan.id);}
  }
  for(const p of (store.plans||[]).filter(p=>visible(p)&&p.date===date&&!dayPlans.has(p.id))){
   add(p.name,sessions.find(s=>s.source_plan_id===p.id&&!s.plan_snapshot?.weekly_plan));
  }
  const week=window.WorkoutFocusWidgets.chatPlan();
  if(week&&(!week.week_start||week.week_start===planner.weekStart(date))){
   const slots=planner.weeklyEntries(store,week),progress=window.WorkoutFocusWidgets.progressFor(slots,week,date);
   for(const slot of slots.filter(s=>s.weekday===calendar.weekdayOf(date)&&visible(s.template))){
    const logged=progress.matched.get(slot.id),planDate=logged?.plan_snapshot?.plan?.date;
    add(slot.template.name,planDate&&planner.weekStart(planDate)===planner.weekStart(date)?logged:null);
   }
  }
  return result('adherence','Plan and log · '+dates(date),rows.length?rows:['No saved prescription or linked workout for this day.']);
 }
 function namedItem(text,host){
  const q=' '+clean(text)+' ';
  if(!/^(?:please )?(?:(?:can|could|would) you )?(?:open|find|retrieve|pull up|bring up|take me to) /.test(q.trim()))return false;
  const store=host.data();
  return [...store.templates,...(store.weekly_plans||[])].some(r=>visible(r)&&!r.adaptive&&r.name&&q.includes(' '+clean(r.name)+' '));
 }
 function savedItems(text,host){
  const store=host.data(),q=words(text);
  if(/\bgoals?\b/.test(q)){
   const subject=tokens(text).filter(t=>!['page','screen','list'].includes(t));
   if(!subject.length)return result('find','Your goals',[],[choice('goals','','Open Goals')]);
   const personal=host.goals().filter(e=>!e.goal.groupId&&!e.goal.archived);
   const found=subject.join(' ')==='primary'?window.WorkoutGroups.activePersonal(personal).slice(0,1).map(e=>entry('goals',e.goal)):
    options(text,personal.map(e=>entry('goals',e.goal)));
   return result('find',found.length===1?found[0].name:found.length?'Which goal would you like to open?':'I couldn’t find a goal with that name.',[],
    found.length?found.map(r=>choice('goals',r.id,r.name)):[],{awaiting:found.length>1?'named-goal':null});
  }
  const week=/\b(week|weekly|plan|plans)\b/.test(q),template=/\b(template|routine|split)s?\b/.test(q);
  const rows=[...(!week||template?store.templates.filter(r=>visible(r)&&!r.adaptive).map(r=>entry('template',r)):[]),
   ...(!template||week?(store.weekly_plans||[]).filter(visible).map(r=>entry('week',r)):[])];
  const found=options(text,rows);
  return result('find',found.length===1?found[0].name:found.length?'Which saved item would you like to open?':'I couldn’t find a saved item with that name.',
   [],found.slice(0,10).map(r=>choice(r.kind,r.id,(r.kind==='week'?'Weekly plan · ':'Template · ')+r.name)),{awaiting:found.length===1?null:'item'});
 }
 function goals(text,host,pick){
  if(!pick&&/\b(week|weekly)\b/.test(words(text))&&/\b(workouts?|sessions?|consistency|frequency)\b/.test(words(text))){
   const w=host.weeklyProgress(),unit=w.mode==='planned'?'planned sessions completed':'workouts completed';
   return result('goals','Weekly workout target · '+dates(w.start),[w.value+(w.target!=null?' / '+w.target:'')+' '+unit,
    w.target==null?'No weekly target is set.':w.value>=w.target?'Weekly target reached.':(w.target-w.value)+' to go this week.']);
  }
  const all=host.goals().filter(e=>!e.goal.groupId&&!e.goal.archived);
  if(!all.length)return result('goals','You have no personal goals to track yet.',[],[choice('goals','','Open Goals')]);
  const rows=all.map(e=>({...entry('goal',e.goal),name:e.goal.title+' '+(e.goal.exerciseId?host.data().exercises.find(x=>x.id===e.goal.exerciseId)?.name||'':'')}));
  const query=tokens(text).filter(t=>!['away','making','headway','milestone','milestones','getting','achieving','reaching','consistency','towards','doing','made','against'].includes(t));
  let found=pick?all.filter(e=>e.goal.id===pick):options(query.join(' '),rows).map(r=>all.find(e=>e.goal.id===r.id));
  if(!pick&&/\bprimary\b/i.test(text))found=window.WorkoutGroups.activePersonal(all).slice(0,1);
  if(!pick&&!found.length&&/\b(consistency|frequency|sessions?|workouts?)\b/i.test(text))found=all.filter(e=>e.goal.kind==='workouts');
  if(found.length!==1){
   const choices=(found.length?found:all).slice(0,10).map(e=>choice('goal-progress',e.goal.id,e.goal.title));
   return result('goals','Which goal should I check?',[],choices,{awaiting:'goal'});
  }
  const {goal:g,value,met}=found[0],lines=[];
  if(g.startDay||g.createdAt)lines.push('Tracking since '+dates(g.startDay||g.createdAt));
  if(g.kind==='direction')lines.push(g.note||'This is a direction without a numeric target.');
  else{
   const unit=g.kind==='weight'?host.weightUnit():g.kind==='workouts'?'workouts':g.unit||'steps';
   const number=n=>g.kind==='weight'?host.weight(n):n;
   lines.push(number(value)+' / '+number(g.target)+' '+unit+(g.kind==='weight'?' · at least '+g.minReps+' reps':''));
   lines.push(met?'Target reached.':number(Math.max(0,g.target-value))+' '+unit+' to go.');
   if(g.kind==='weight'){
    const measured=completed(host.data()).filter(s=>planner.dateKey(new Date(s.started_at))>=g.startDay);
    const best=measured.find(s=>s.exercises.some(e=>e.exercise_id===g.exerciseId&&['weight_reps','weighted_bodyweight'].includes(e.measurement)&&
     e.sets.some(v=>v.completed&&v.type!=='warmup'&&v.weight===value&&v.reps>=g.minReps&&v.reps>0)));
    lines.push(best?'Best qualifying set · '+dates(best.started_at):'No qualifying set logged in this period.');
   }
   if(g.kind==='workouts'){
    const week=host.weeklyProgress();
    lines.push('This week · '+week.value+(week.target!=null?' / '+week.target:'')+(week.mode==='planned'?' planned workouts completed':' completed workouts'));
   }
  }
  return result('goals',g.title,lines,[choice('goals',g.id,'Open goal')]);
 }
 function timerCommand(text,last){
  const q=words(text);
  if(/\b(if|unless|when|later|yesterday|tomorrow|instead|after (?:my|the|i)|should|recommend|remind)\b/.test(q))return {op:'status'};
  const imperative=/^(?:(?:hey|axo|please) |(?:can|could|would|will) you |lets |i (?:need|want) )*(?:start|set|give|count|time|take|run|pause|hold|freeze|resume|continue|unpause|stop|cancel|end|clear|add|extend|another|timer for)\b/.test(q);
  if(!imperative&&last?.awaiting!=='duration')return {op:'status'};
  const op=/\b(cancel|stop|end|clear)\b/.test(q)?'stop':/\b(pause|hold|freeze)\b/.test(q)?'pause':/\b(resume|continue|unpause)\b/.test(q)?'resume':/\b(add|extend|extra|another|more|longer)\b/.test(q)&&!/\bhow (?:much )?longer\b/.test(q)?'add':/\b(start|set|give|count down|take|run|time me|timer for)\b/.test(q)?'start':last?.awaiting==='duration'?last.timerOp:'status';
  if(!['start','add'].includes(op))return {op};
  if(/(?:^|\s)[−-]\s*\d|\b(?:minus|negative|or)\b/i.test(text))return {op};
  const small=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
  const tens=['twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
  const durationText=String(text).toLowerCase().replace(/[-‐]/g,' ').replace(/\b(?:a|one) minute and a half\b/g,'90 seconds').replace(/\bhalf a minute\b/g,'30 seconds')
   .replace(/\b[a-z]+(?: [a-z]+)?(?= (?:seconds?|minutes?|hours?)\b)/g,phrase=>{
    const parts=phrase.split(' '),second=parts.at(-1);
    if(tens.includes(parts[0])&&small.includes(second))return String((2+tens.indexOf(parts[0]))*10+small.indexOf(second));
    const n=tens.includes(second)?(2+tens.indexOf(second))*10:small.indexOf(second);
    return n<0?phrase:[...parts.slice(0,-1),n].join(' ');
   }).replace(/\b(?:a|an) (?=minute|second|hour)/g,'1 ');
  const chunks=[...durationText.matchAll(/\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/g)];
  if(!chunks.length||chunks.some((m,i)=>i&&!/^(?:\s|,|and)*$/.test(durationText.slice(chunks[i-1].index+chunks[i-1][0].length,m.index)))||/\bor\b/.test(q))return {op};
  const seconds=calendar.parseDuration(chunks.map(m=>m[0]).join(' '));
  return {op,seconds};
 }
 function timerTurn(text,host,last){
  const {op,seconds}=timerCommand(text,last),state=host.timer();
  if(!state.enabled)return result('timer','Rest timer is off in Workout settings.');
  if(['start','add'].includes(op)&&!(seconds>0&&seconds<=86400))return result('timer','How long? Give me a rest duration up to 24 hours.',[],[],{awaiting:'duration',timerOp:op});
  if(op!=='status'&&!(op==='add'&&(state.running||state.paused))&&!/\b(rest|timer|countdown|break)\b/.test(words(text))&&last?.tool!=='timer')return result('timer','Do you mean the rest timer? Give the timer command with a duration, or ask for its status.');
  const message=host.changeTimer(op,seconds);
  return result('timer',message||'Rest timer',[],[],{liveTimer:true});
 }
 function create(tool,text,host,last){
  if(tool==='answer'){
   if(last?.awaiting==='date')return adherence(text,host);
   if(last?.awaiting==='duration')return timerTurn(text,host,last);
   if(last?.awaiting==='exercise'){
    const choices=options(text,(last.choices||[]).map(c=>({id:c.id,name:c.label})));
    return exerciseLookup(text,host,last,choices.length===1?choices[0].id:null,last.tool,last.comparison);
   }
   if(last?.awaiting==='goal')return goals(text,host);
   if(last?.awaiting==='named-goal')return savedItems('goal '+text,host);
   if(last?.awaiting==='item')return savedItems(text,host);
  }
  if(['history','history-before','records'].includes(tool))return exerciseLookup(text,host,last,null,tool);
  if(tool==='active')return status(host);
  if(tool==='adherence')return adherence(text,host);
  if(tool==='goals')return goals(text,host);
  if(tool==='find')return savedItems(text,host);
  if(tool==='timer')return timerTurn(text,host,last);
  return result('find','Which saved workout or goal should I look up?');
 }
 const onOff=value=>value?'on':'off';
 async function setting(tool,args,host,current){
  const id=args.setting;
  const state=tool==='get_setting'?host.settings.read(id):await host.settings.change(id,args.enabled,{remember:true,current});
  if(state.cancelled)return null;
  if(state.error)return result(tool,state.error);
  const lines=state.note?[state.note]:state.reason?[state.reason]:[];
  const undo=state.token?{setting:id,previous:state.previous,token:state.token}:null;
  return result(tool,state.label+' is '+(state.unchanged?'already ':'')+onOff(state.value)+'.',lines,[],undo?{settingUndo:undo}:{});
 }
 function render(card,host,esc){
  if(typeof card.summary!=='string'||!Array.isArray(card.lines)||!Array.isArray(card.choices))return '<p>This action is unavailable.</p>';
  const cardButton=(op,label,attrs='')=>window.WorkoutUI.button({action:'ask-axo',variant:'secondary',html:esc(label),attributes:'data-kind="card-'+op+'" data-value="'+esc(card.id)+'" '+attrs});
  let controls=(card.choices||[]).map((c,i)=>cardButton('choose',c.label,'data-index="'+i+'"')).join(''),live='';
  if(card.settingUndo)controls+=cardButton('undo-setting','Undo');
  if(card.liveTimer){
   const t=host.timer();
   live=t.enabled?'<p role="timer" aria-label="Rest remaining" data-rest-count>'+esc(t.display)+'</p>':'<p>Rest timer is off.</p>';
   if(t.running||t.paused){
    const attr='data-timer-id="'+esc(t.id)+'"';
    controls+='<span data-axo-timer-controls="'+esc(t.id)+'">'+cardButton(t.paused?'resume-timer':'pause-timer',t.paused?'Resume timer':'Pause',attr)+cardButton('extend-timer','+15 seconds',attr)+cardButton('stop-timer','Cancel timer',attr)+'</span>';
   }
  }
  return '<section class="dashboard-module axo-training-card" aria-label="'+esc(card.summary)+'"><h2>'+esc(card.summary)+'</h2>'+
   (card.lines||[]).map(line=>'<p>'+esc(line)+'</p>').join('')+live+controls+'</section>';
 }
 async function action(card,op,d,host){
  if(op==='undo-setting'&&card.tool==='set_setting'&&card.settingUndo){
   const {setting,previous,token}=card.settingUndo;
   if(typeof token!=='string'||!token||typeof previous!=='boolean')return;
   const state=await host.settings.change(setting,previous,{undo:token});
   if(state.error){card.lines=[state.error];return;}
   delete card.settingUndo;
   card.summary=state.stale?'That change can no longer be undone.':state.label+' is '+onOff(state.value)+' again.';
   card.lines=state.stale?[state.label+' is currently '+onOff(state.value)+'.']:state.note?[state.note]:[];
   return;
  }
  if(card.liveTimer&&['pause-timer','resume-timer','extend-timer','stop-timer'].includes(op)){
   if(!d.timerId||d.timerId!==host.timer().id)return;
   host.changeTimer({'pause-timer':'pause','resume-timer':'resume','extend-timer':'add','stop-timer':'stop'}[op],15);
   return;
  }
  const c=op==='choose'&&/^\d+$/.test(d.index)&&card.choices?.[Number(d.index)];if(!c)return;
  const store=host.data();
  if(['history','records','goal-progress'].includes(c.op)){
   const replacement=c.op==='goal-progress'?goals('',host,c.id):exerciseLookup('',host,{},c.id,c.op,card.comparison);
   Object.assign(card,replacement,{id:card.id,awaiting:replacement.awaiting});return;
  }
  if(c.op==='goals'){await host.openGoals(c.id);return;}
  if(c.op==='session'||c.op==='resume'){
   const s=store.sessions.find(s=>s.id===c.id&&!s.deleted&&(c.op==='resume'?s.status==='active':s.status==='completed'));
   if(!s)throw Error('That workout is no longer available.');
   await host.openSession(s);return;
  }
  if(c.op==='template'||c.op==='week'){
   const r=(c.op==='week'?store.weekly_plans:store.templates).find(r=>r.id===c.id&&visible(r));
   if(!r)throw Error('That saved item is no longer available.');
   if(c.op==='week')await host.openWeek(r);else await host.openTemplate(r);
  }
 }
 window.WorkoutAxoActions={create,render,action,namedItem,exerciseLookup,setting};
})();
