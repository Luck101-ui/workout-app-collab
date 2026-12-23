/* Shared analytics contract. Pure functions; never writes workout records. */
(function(root,factory){const api=factory(typeof module==='object'?require('../setup-context.js'):root.WorkoutSetupContext);if(typeof module==='object')module.exports=api;if(root)root.WorkoutAnalytics=api;})(typeof window==='undefined'?null:window,(S)=>{
'use strict';
const settings=Object.freeze({version:'beta-1',timezone:'Australia/Perth',weeks:12});
const day=86400000;
const numeric=v=>typeof v==='number'&&Number.isFinite(v);
const dateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:settings.timezone,year:'numeric',month:'2-digit',day:'2-digit'});
function dateKey(time){return dateFormatter.format(new Date(time));}
function monday(time){const date=dateKey(time),d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);}
function effort(set){const e=set.effort;return e&&e.status!=='uncertain'&&['rpe','rir'].includes(e.scale)&&numeric(e.value)&&e.value>=(e.scale==='rpe'?1:0)&&e.value<=10?e:null;}
function setupKey(set){const s=set.setup;if(!s)return 'unknown';const parts=JSON.parse(S.key({...s,equipment_id:s.equipment_id||null}));parts.splice(1,0,s.confirmed===true);return JSON.stringify(parts);}
function records(sessions,now=Date.now(),{active=false}={}){
 const result=[];
 for(const s of sessions||[]){const time=Date.parse(s.started_at);if(!(s.status==='completed'||active&&s.status==='active')||!Number.isFinite(time)||time>now||s.import_source&&!s.import_source.date_confirmed)continue;const date=dateKey(time);
  for(const ex of s.exercises||[]){if(ex.import_source&&!ex.import_source.comparison)continue;const saved=s.plan_snapshot?.plan?.exercises?.find(e=>e.id===ex.id&&e.exercise_id===ex.exercise_id);const roles=Array.isArray(ex.muscle_roles)?ex.muscle_roles:saved?.muscle_roles;
   for(const [index,set] of (ex.sets||[]).entries()){if(!set.completed||set.type==='warmup'||set.import_source?.uncertain||s.status==='active'&&set.completed_at&&(!Number.isFinite(Date.parse(set.completed_at))||Date.parse(set.completed_at)>now))continue;result.push({sessionId:s.id,sessionName:s.name,active:s.status==='active',time,date,exerciseId:ex.exercise_id,name:ex.name,measurement:ex.measurement,roles:Array.isArray(roles)?roles:[],set,index:index+1,effort:effort(set),setup:setupKey(set)});}
  }
 }
 return result.sort((a,b)=>a.time-b.time);
}
return {settings,numeric,day,dateKey,monday,effort,setupKey,records};
});
