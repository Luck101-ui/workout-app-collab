import { kinds } from './codec.mjs';
const fail=message=>{throw Error(message);};
const range=(n,min,max,label,integer=false)=>{if(n==null)return;if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))fail('Invalid '+label);};
const collectionId=/^custom-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const invalidText=/[\u0000-\u001f\u007f\uD800-\uDFFF]/u;
function validateCollections(rows){
  if(!Array.isArray(rows))fail('Invalid exercise collections');
  const ids=new Set(),names=new Set();
  for(const row of rows){
    if(!row||typeof row!=='object'||Object.keys(row).length!==4)fail('Invalid exercise collection');
    const {id,name,exercise_ids,version}=row;
    if(typeof id!=='string'||!collectionId.test(id)||ids.has(id))fail('Invalid or duplicate collection ID');
    ids.add(id);
    if(typeof name!=='string'||!name||name!==name.trim()||name.length>80||invalidText.test(name))
      fail('Invalid collection name');
    const key=name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
    if(names.has(key))fail('Duplicate collection name');
    names.add(key);
    if(!Number.isSafeInteger(version)||version<1)fail('Invalid collection version');
    if(!Array.isArray(exercise_ids))fail('Invalid collection members');
    const members=new Set();
    for(const member of exercise_ids){
      if(typeof member!=='string'||!member.trim()||invalidText.test(member)||members.has(member))
        fail('Invalid or duplicate collection member');
      members.add(member);
    }
  }
}
export function validateState(state){
  if(state.exercise_collections!==undefined)validateCollections(state.exercise_collections);
  const labels=state.exercise_display_labels;
  if(labels!==undefined&&(!labels||typeof labels!=='object'||Array.isArray(labels)||
    Object.entries(labels).some(([id,label])=>!id.trim()||typeof label!=='string'||!label.trim()||label!==label.trim())))
    fail('Invalid exercise display labels');
  for(const[kind,list]of Object.entries(kinds)){
    const ids=new Set();for(const e of state[list]||[]){
      if(typeof e.id!=='string'||!e.id||ids.has(e.id))fail('Invalid or duplicate '+kind+' identifier');ids.add(e.id);
      if(typeof e.name!=='string'||!e.name.trim())fail('Enter a '+kind+' name');
      if(e.version!=null)range(e.version,1,Number.MAX_SAFE_INTEGER,'version',true);
      if(kind==='session'){
        if(!['active','completed','discarded'].includes(e.status))fail('Invalid workout status');
        if(!Number.isFinite(Date.parse(e.started_at)))fail('Invalid workout start time');
        if(e.status==='completed'&&!e.ended_at)fail('Completed workouts need an end time');
        if(e.ended_at&&(!Number.isFinite(Date.parse(e.ended_at))||Date.parse(e.ended_at)<Date.parse(e.started_at)))fail('Workout ends before it starts');
      }
      if(kind==='phase'&&e.end_date&&e.start_date>e.end_date)fail('Phase ends before it starts');
      if(e.exercises){
        if(e.exercises.length>100)fail('Too many exercise entries');const instanceIds=new Set(),setIds=new Set();
        for(const x of e.exercises){if(instanceIds.has(x.id))fail('Duplicate exercise entry');instanceIds.add(x.id);
          range(x.rest_seconds,0,86400,'rest time');
          for(const s of x.sets||[]){if(setIds.has(s.id))fail('Duplicate set');setIds.add(s.id);
            if(!['normal','warmup','drop','failure'].includes(s.type))fail('Invalid set type');
            for(const[f,max,integer]of[['weight',10000,false],['reps',100000,true],['duration',604800,false],['distance',10000,false]])range(s[f],0,max,f,integer);
            for(const f of ['effort','target_effort'])if(s[f]){const v=s[f];if(f==='effort'&&v.status==='uncertain'){if(v.value!=null)fail('Uncertain effort cannot contain a measured value');}else{if(!['rir','rpe'].includes(v.scale))fail('Choose RIR or RPE');range(v.value,v.scale==='rpe'?1:0,10,f);if(v.value*2!==Math.round(v.value*2))fail('Effort uses half-point steps');if(v.value==null)fail('Enter an effort value');}}
            if(['template','plan'].includes(kind)&&(s.completed||s.completed_at||s.effort))fail('Routine and plan sets cannot contain logged completion or effort');
            if(!s.completed&&s.completed_at)fail('Unfinished set has a completion time');
            if(s.completed){const required={weight_reps:['weight','reps'],weighted_bodyweight:['weight','reps'],assisted_bodyweight:['weight','reps'],reps:['reps'],duration:['duration'],distance_duration:['distance','duration']}[x.measurement];if(!required)fail('Unknown measurement');for(const f of required){if(['weight','distance'].includes(f)&&s.import_source?.uncertain&&s[f]==null)continue;if(s[f]==null||(f!=='weight'&&s[f]<=0))fail('Completed set needs '+f);}}
          }
        }
      }
    }
  }
}
// Refuse any lossy projection before touching SQLite. This also detects future UI
// fields that have not yet been added to the relational mapping.
export function assertPreserved(expected,actual,path='state'){
  if(path.endsWith('/setup_key')&&typeof expected==='string'&&expected.startsWith('[')&&typeof actual==='string')return assertPreserved(JSON.parse(expected),JSON.parse(actual),path+'/components');
  if(expected===undefined||expected==null&&actual==null)return;
  if(Array.isArray(expected)){if(!Array.isArray(actual)||expected.length!==actual.length)fail('Storage would lose '+path);expected.forEach((v,i)=>assertPreserved(v,actual[i],path+'/'+i));return;}
  if(expected&&typeof expected==='object'){for(const[k,v]of Object.entries(expected))assertPreserved(v,actual?.[k],path+'/'+k);return;}
  if(expected!==actual)fail('Storage would lose '+path);
}
