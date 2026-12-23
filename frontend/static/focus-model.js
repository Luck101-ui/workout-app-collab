/* Shared models for the four example focus dashboards. No writes. */
(function(root,factory){const api=factory(root?root.WorkoutProfile:require('./profile.js'),root?root.WorkoutDisciplines:require('./disciplines.js'));if(typeof module==='object')module.exports=api;if(root)root.WorkoutFocusModel=api;})(typeof window==='undefined'?null:window,(P,D)=>{
'use strict';
const Periods=typeof module==='object'?require('./time-periods.js'):globalThis.WorkoutTimePeriods;
const date=value=>P.dayKey(value),today=()=>date(Date.now());
function validDate(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&date(new Date(value+'T12:00:00'))===value;}
function addDays(value,days){if(!validDate(value))return '';const d=new Date(value+'T12:00:00');d.setDate(d.getDate()+days);return date(d);}
function weights(rows,now=today()){return (rows||[]).filter(r=>!r.archived&&validDate(r.date)&&r.date<=now&&Number.isFinite(r.weight_kg)&&r.weight_kg>0).sort((a,b)=>a.date.localeCompare(b.date));}
function nextLog(rows,interval=7,now=today()){const last=weights(rows,now).at(-1);return last?addDays(last.date,[1,3,7,14,30].includes(interval)?interval:7):now;}
function weightSettings(opts={}){return {interval:[1,3,7,14,30].includes(opts.interval)?opts.interval:7,logTime:/^([01]\d|2[0-3]):[0-5]\d$/.test(opts.logTime)?opts.logTime:'08:00',range:Periods.normalize(opts.range,'90')};}
function weighInSchedule(rows,opts={},now=Date.now()){
 const {interval,logTime}=weightSettings(opts),current=date(now),history=weights(rows,current),day=nextLog(history,interval,current);
 // Calendar days preserve the chosen local hour across daylight-saving changes.
 const due=new Date(day+'T'+logTime+':00').getTime(),remaining=due-now,hours=Math.floor(Math.abs(remaining)/3600000);
 return {day,due,interval,logTime,first:!history.length,state:remaining>0?'upcoming':remaining<0?'overdue':'due',days:Math.floor(hours/24),hours:hours%24};
}
function healthCalendar(sessions,exercises,month=P.monthKey(Date.now()),now=Date.now()){
 const library=new Map((exercises||[]).map(e=>[e.id,e])),days=new Map(),cal=P.calendar(sessions,month,now);
 for(const s of P.completed(sessions,now)){
  const key=date(s.started_at);if(!key.startsWith(month))continue;
  const day=days.get(key)||{resistance:false,cardio:false,other:false,sessions:[]};day.sessions.push(s);
  let classified=false;
  for(const ex of s.exercises||[]){
   if(!(ex.sets||[]).some(set=>set.completed&&set.type!=='warmup'))continue;
   const source=library.get(ex.exercise_id)||ex,disciplines=D.resolve(source).disciplines;
   if(disciplines.includes('cardio')){day.cardio=true;classified=true;}
   else if(['weight_reps','weighted_bodyweight','assisted_bodyweight','reps'].includes(ex.measurement)){day.resistance=true;classified=true;}
   else day.other=true;
  }
  if(!classified)day.other=true;days.set(key,day);
 }
 return {...cal,days:cal.days.map(d=>{const activity=days.get(d.key)||{resistance:false,cardio:false,other:false,sessions:[]};return {...d,...activity,kind:activity.resistance&&activity.cardio?'both':activity.resistance?'resistance':activity.cardio?'cardio':activity.sessions.length?'other':'rest'};})};
}
return {validDate,addDays,weights,nextLog,weightSettings,weighInSchedule,healthCalendar,today};
});
