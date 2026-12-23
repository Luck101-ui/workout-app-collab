/* Adaptive Templates preview: deterministic rotation and conservative target reuse. */
(function(root,factory){const api=factory(typeof module==='object'?require('./setup-context.js'):root.WorkoutSetupContext);if(typeof module==='object')module.exports=api;if(root)root.WorkoutAdaptive=api;})(typeof window==='undefined'?null:window,S=>{
'use strict';
const clone=x=>JSON.parse(JSON.stringify(x)),algorithm='rotation-v1';
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
function dateKey(value){const d=new Date(value);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function addDay(key,n){const d=new Date(key+'T12:00:00');d.setDate(d.getDate()+n);return dateKey(d);}
function weekday(key){return (new Date(key+'T12:00:00').getDay()+6)%7;}
function sources(data){return (data.templates||[]).filter(t=>!t.adaptive&&!t.archived&&!t.deleted&&t.exercises?.length);}
function completed(data,id,now){return (data.sessions||[]).filter(s=>s.status==='completed'&&s.adaptive_snapshot?.template_id===id&&Date.parse(s.ended_at)<=now).sort((a,b)=>Date.parse(a.ended_at)-Date.parse(b.ended_at)||a.id.localeCompare(b.id));}
function generate(data,template,time=Date.now()){
 const now=+new Date(time),today=dateKey(now),config=template?.adaptive;
 if(!config||template.archived||template.deleted)throw Error('Choose an active adaptive template.');
 const pool=config.source_template_ids.map(id=>sources(data).find(t=>t.id===id));
 if(!pool.length||pool.some(t=>!t))throw Error('A source template is missing, archived or empty. Edit the rotation to choose available templates.');
 const done=completed(data,template.id,now),last=done.at(-1),lastIndex=last?config.source_template_ids.indexOf(last.adaptive_snapshot.source_template_id):-1,index=(lastIndex+1)%pool.length,source=pool[index];
 let planned=today;
 const trainedToday=done.some(s=>dateKey(s.ended_at)===today);
 for(let n=0;n<8;n++){const d=addDay(today,n);if(config.weekdays.includes(weekday(d))&&(!trainedToday||n>0)){planned=d;break;}}
 const exercises=clone(source.exercises),reasons=[last?`Next after ${last.adaptive_snapshot.source_name}. Only completed adaptive workouts advance this rotation.`:'First session in your chosen rotation. Missed days do not skip sessions.',`Suggested ${planned}, using your selected training days. You can choose to train today.`],decisions=[];
 const history=(data.sessions||[]).filter(s=>s.status==='completed'&&Date.parse(s.ended_at)<=now&&(!s.import_source||s.import_source.date_confirmed)).sort((a,b)=>Date.parse(b.ended_at)-Date.parse(a.ended_at)||a.id.localeCompare(b.id));
 for(const ex of exercises){let reused=0;const origins=new Set();
  for(const [i,set] of ex.sets.entries()){
   if(config.targets!=='recent'||set.type==='warmup')continue;
   const setup=set.setup||ex.setup;if(!setup)continue;
   // Reuse the corresponding set only; never fill extra sets by repeating a best set.
   outer:for(const session of history){for(const prior of session.exercises||[]){
    if(prior.exercise_id!==ex.exercise_id||prior.measurement!==ex.measurement||prior.import_source&&!prior.import_source.comparison)continue;
    const p=prior.sets?.[i],pSetup=p?.setup||prior.setup;
    if(!p?.completed||p.type!==set.type||p.import_source?.uncertain||JSON.stringify(p.tempo??null)!==JSON.stringify(set.tempo??null)||JSON.stringify(p.execution_focus??null)!==JSON.stringify(set.execution_focus??null)||!pSetup?.confirmed||S.key(pSetup)!==S.key(setup))continue;
    for(const field of ['weight','reps','duration','distance'])set[field]=p[field]??null;
    reused++;origins.add(session.id);break outer;
   }}
  }
  decisions.push({exercise_id:ex.exercise_id,text:reused?`${ex.name}: reused ${reused} completed set${reused===1?'':'s'} from matching confirmed setups. Other targets stay as saved.`:`${ex.name}: saved template targets${config.targets==='recent'?' (no eligible comparable sets)':''}.`,session_ids:[...origins]});
  for(const set of ex.sets){set.completed=false;set.completed_at=null;set.effort=null;}
 }
 reasons.push('Preview rules only: no automatic load increases, exercise substitutions, or recovery/pain decisions. Review the targets before training.');
 const week=[];let cursor=index;
 for(let n=0;n<7;n++){const date=addDay(planned,n);if(config.weekdays.includes(weekday(date))){week.push({date,name:pool[cursor%pool.length].name});cursor++;}}
 const result={template_id:template.id,template_name:template.name,source_template_id:source.id,source_name:source.name,generated_at:new Date(now).toISOString(),planned_date:planned,config:clone(config),algorithm,reasons,decisions,exercises,week};
 result.signature=JSON.stringify([template.version,source.version,planned,exercises,done.map(s=>[s.id,s.version]),config]);return result;
}
function snapshot(preview,exercises){return {algorithm,template_id:preview.template_id,template_name:preview.template_name,source_template_id:preview.source_template_id,source_name:preview.source_name,generated_at:preview.generated_at,planned_date:preview.planned_date,config:clone(preview.config),reasons:[...preview.reasons,...preview.decisions.map(d=>d.text)],history_session_ids:[...new Set(preview.decisions.flatMap(d=>d.session_ids))],exercises:clone(exercises)};}
return {algorithm,days,dateKey,sources,generate,snapshot};
});
