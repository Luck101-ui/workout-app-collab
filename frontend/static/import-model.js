/* Source-preserving CSV inspection on device. Server validates every write. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.WorkoutImportModel=api;})(typeof window==='undefined'?null:window,()=>{
'use strict';
const headers=['Date','Workout Name','Duration','Exercise Name','Set Order','Weight','Reps','Distance','Seconds','Notes','Workout Notes','RPE'];
function normalize(value){let text=String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();for(const [a,b] of [['dumbells','dumbbell'],['dumbbells','dumbbell'],['dumbell','dumbbell'],['triceps','tricep'],['biceps','bicep'],['pull down','pulldown'],['push down','pushdown'],['over head','overhead'],['one arm','single arm'],['one leg','single leg'],['skullcrusher','skull crusher'],['pec dec','pec deck'],['dips','dip'],['pullups','pull up'],['pullup','pull up'],['chinups','chin up'],['chinup','chin up'],['pushups','push up'],['pushup','push up'],['situps','sit up'],['situp','sit up'],['hacksquat','hack squat'],['hieght','height']])text=text.replace(new RegExp('\\b'+a+'\\b','g'),b);return text.replace(/\s+/g,' ').trim();}
function reviewState(exercise,d={},library=[]){
 const action=d.action||'defer';
 if(action==='skip')return {kind:'excluded',label:'Excluded'};
 if(action==='defer')return {kind:'identity',label:exercise?.suggested_name?'Movement recognised · confirm match':'Needs movement clarification'};
 const target=action!=='map'?d:library instanceof Map?library.get(d.target_id):library.find(x=>x.id===d.target_id);
 const hasWeight=exercise?.rows?exercise.rows.some(r=>r['Set Order']!=='Rest Timer'&&Number(r.Weight)>0):!!d.load_review;
 if(target?.measurement==='reps'&&hasWeight&&d.weight_mode!=='bodyweight_only')return {kind:'load',label:'Matched · check recorded value'};
 return {kind:'resolved',label:action==='create'?'Separate variant':'Matched to library'};
}

function csv(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>5*1024*1024)throw Error('Choose a UTF-8 Strong CSV smaller than 5 MB.');
 const matrix=[];let row=[],value='',quoted=false,ended=false;text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;ended=true;}}else value+=c;continue;}
 if(c==='"'){if(value||ended)throw Error('Invalid quoting in the CSV.');quoted=true;continue;}
 if(c===','||c==='\n'||c==='\r'){row.push(value);value='';ended=false;if(c!==','){matrix.push(row);row=[];if(c==='\r'&&text[i+1]==='\n')i++;}continue;}
 if(ended)throw Error('Unexpected text after a quoted CSV field.');value+=c;
 }
 if(quoted)throw Error('The CSV has an unfinished quoted field.');if(value||row.length){row.push(value);matrix.push(row);}
 const columns=matrix.shift()||[];if(new Set(columns).size!==columns.length||headers.slice(0,9).some(h=>!columns.includes(h)))throw Error('The file is missing required Strong workout columns.');
 if(matrix.length>50000)throw Error('Choose at most 50,000 CSV rows per import.');
 return matrix.map((values,i)=>{if(values.length===1&&values[0]==='')return null;if(values.length!==columns.length)throw Error('Row '+(i+2)+' has inconsistent columns.');const r=Object.fromEntries(headers.map(h=>[h,'']));columns.forEach((c,j)=>r[c]=values[j]);r._row=i+2;if(!r['Exercise Name']?.trim()||!r['Workout Name']?.trim())throw Error('Row '+r._row+' has no exercise/workout name.');return r;}).filter(Boolean);
}
async function hash(text){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}
function measurement(rows){const sets=rows.filter(r=>r['Set Order']!=='Rest Timer');if(sets.some(r=>Number(r.Reps)>0))return sets.some(r=>Number(r.Weight)>0)?'weight_reps':'reps';return sets.some(r=>Number(r.Distance)>0)?'distance_duration':sets.some(r=>Number(r.Seconds)>0)?'duration':'weight_reps';}
// An older service cannot match a projected catalogue row until it exists on the server.
function importTargets(library){return library.filter(e=>!e.archived&&e.version>0);}
// A shared public term is still ambiguous when some variants are missing locally.
// Existing Strong-specific rules (including distinct custom variants) are separate.
function reviewRequired(catalogue,identity){
 const legacy=new Set((catalogue.strong_ambiguous_historical||[]).map(normalize));
 const rules=new Set((catalogue.strong_matching||[]).flatMap(r=>r.aliases.map(normalize)));
 // Some old direct labels lost equipment detail (e.g. Running (Treadmill)
 // pointed at Running). Require a canonical label or a reviewed source entry.
 if(identity?.catalogue){
  const supplied=new Set(identity.catalogue.exercises.map(e=>identity.key(e.name)));
  for(const alias of Object.keys(catalogue.strong_aliases||{})){
   if(!supplied.has(identity.key(alias))&&!identity.candidates(alias,{source:'strong'}).length)legacy.add(normalize(alias));
  }
 }
 return name=>{
  const term=normalize(name);
  return legacy.has(term)||(!rules.has(term)&&identity?.candidates(name).length>1);
 };
}
function ambiguousSuggestions(preview,catalogue,identity=globalThis.WorkoutExerciseIdentity){
 const check=reviewRequired(catalogue,identity);
 return (preview?.exercises||[]).filter(e=>e.match_method!=='personal'&&check(e.name));
}

// Suggestions are a view of eligible synced destinations. They never populate
// a decision, infer load, or enter the CSV, preview request or saved draft.
function aliasTargets(source,library,identity=globalThis.WorkoutExerciseIdentity){
 if(!identity)return [];
 const strong=identity.candidates(source.name,{source:'strong'});
 const candidates=strong.length?strong:identity.candidates(source.name);
 const timed=m=>m==='duration'||m==='distance_duration';
 return candidates.map(c=>library.get(c.id)).filter(e=>e&&!e.archived&&e.version>0&&
   identity.resolve(e)&&timed(e.measurement)===timed(source.measurement));
}
function reviewRank(source,d,library,query,identity=globalThis.WorkoutExerciseIdentity){
 if(!query)return 0;
 const rank=e=>identity?.searchRank?identity.searchRank(e,query,'',e.id?identity.displayName?.(e):''):
   (e.name.toLowerCase().includes(query.toLowerCase())?0:Infinity);
 const raw=rank({name:source.name});
 if(raw===0||d.action==='skip')return raw;
 if(d.action==='create')return d.name?Math.min(raw,rank({name:d.name})):raw;
 const target=library.get(d.action==='map'?d.target_id:source.suggested_id);
 if(target)return Math.min(raw,rank(target));
 if(d.action==='map'||source.suggested_name)return raw;
 return Math.min(raw,...aliasTargets(source,library,identity).map(rank));
}
// Only new automatic guesses are eligible. Saved batches and explicit choices retain their IDs.
function legacyCorrections(preview,draft,catalogue,identity=globalThis.WorkoutExerciseIdentity){
 const changes=Object.create(null);
 for(const e of ambiguousSuggestions(preview,catalogue,identity)){
  const d=preview.decisions[e.name],prior=draft.decisions[e.name];
  if(d?.action!=='map'||d.match_origin!=='automatic'||(draft.batch_id&&prior?.action==='map'))continue;
  changes[e.name]={action:'defer',keep_unresolved:true};
 }
 return Object.keys(changes).length?{...changes}:null;
}
async function inspect(text,library=[],catalogue={},identity=globalThis.WorkoutExerciseIdentity){
 const rows=csv(text);if(!rows.length)throw Error('This file has no workout rows.');const groups=new Map(),names=new Map();
 for(const r of rows){const id=JSON.stringify([r.Date,r['Workout Name']]);if(!groups.has(id))groups.set(id,{date:r.Date,name:r['Workout Name'],duration:r.Duration,rows:[]});groups.get(id).rows.push(r);if(!names.has(r['Exercise Name']))names.set(r['Exercise Name'],[]);names.get(r['Exercise Name']).push(r);}
 const workouts=await Promise.all([...groups.values()].map(async w=>({...w,key:await hash(JSON.stringify(w.rows.map(r=>headers.map(k=>r[k]))))})));
 const active=library.filter(e=>!e.archived),ambiguous=reviewRequired(catalogue,identity);
 const exercises=[...names].map(([name,rs])=>{
  const key=normalize(name);
  let matches=[],reason='Same name / spelling';
  if(!ambiguous(name)){
   matches=active.filter(e=>normalize(e.name)===key);
   if(!matches.length){
    const alias=Object.entries(catalogue.strong_aliases||{}).find(([name])=>normalize(name)===key)?.[1];
    if(alias)matches=active.filter(e=>identity?identity.matches(e,alias):e.name===alias);
    reason='Reviewed source alias';
   }
  }
  const target=matches.length===1?matches[0]:null;
  const candidate=target&&identity?.has(target.id)&&!identity.resolve(target)?null:target;
  return {name,rows:rs,sets:rs.filter(r=>r['Set Order']!=='Rest Timer').length,workouts:new Set(rs.map(r=>r.Date)).size,measurement:measurement(rs),suggested_id:candidate?.id,suggested_name:candidate?.name,reason:candidate?reason:Object.entries(catalogue.strong_review_hints||{}).find(([key])=>normalize(key)===normalize(name))?.[1]||'Movement, equipment or variant needs clarification',measurement_warning:candidate?.measurement==='reps'&&rs.some(r=>Number(r.Weight)>0)};});
 return {rows,workouts,exercises,counts:{source_rows:rows.length,source_workouts:workouts.length,exercise_names:exercises.length,sets:rows.filter(r=>r['Set Order']!=='Rest Timer').length,rest_rows:rows.filter(r=>r['Set Order']==='Rest Timer').length}};
}
return {csv,hash,inspect,normalize,measurement,reviewState,importTargets,legacyCorrections,ambiguousSuggestions,aliasTargets,reviewRank};
});
