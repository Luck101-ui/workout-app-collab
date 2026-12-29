/* Transparent import review. Drafts/cache live in a separate on-device database. */
(() => {
'use strict';
let api,draft=null,model=null,catalogue=null,db=null,dbOpening=null,preview=null,busy=false,error='',view='summary',selected='',query='',page=0,onlyIssues=true,exerciseIssuesOnly=true,saveTimer;
const Sources=window.WorkoutImportSources,M=window.WorkoutImportModel,clone=x=>JSON.parse(JSON.stringify(x)),esc=x=>api.esc(x);
const labels={weight_reps:'Weight & reps',reps:'Reps only',weighted_bodyweight:'Bodyweight + added weight',assisted_bodyweight:'Assisted bodyweight',duration:'Time',distance_duration:'Distance & time'};
const attr=(name,value)=>`data-import-field="${name}"${value===undefined?'':` data-key="${esc(value)}"`}`;
const btn=(action,text,cls='secondary',extra='')=>window.WorkoutUI.button({action,html:text,className:cls,attributes:`${extra} ${busy?'disabled':''}`,namespace:'import-action'});
function options(values,value){return values.map(([k,v])=>`<option value="${esc(k)}" ${k===(value??'')?'selected':''}>${esc(v)}</option>`).join('');}
function select(field,label,values,value,extra=''){return `<label class="field">${label}<select ${attr(field)} ${extra}>${options(values,value)}</select></label>`;}
const units=[['unknown','Unknown / mixed'],['kg','Kilograms'],['lb','Pounds']],distances=[['unknown','Unknown'],['km','Kilometres'],['mi','Miles']];
const libraryIndex=()=>new Map(api.data().exercises.map(e=>[e.id,e]));
function review(e,d=decision(e.name,e),library=libraryIndex()){return M.reviewState(e,d,library);}
function reviewCounts(){const library=libraryIndex(),kinds=model.exercises.map(e=>review(e,decision(e.name,e),library).kind);return {identity:kinds.filter(k=>k==='identity').length,load:kinds.filter(k=>k==='load').length};}
const storageError=()=>Error('Review storage is unavailable. Close other Workout tabs and try again; do not clear website data.');
async function storage(){
 if(db)return db;if(dbOpening)return dbOpening;
 dbOpening=new Promise((ok,no)=>{
  const req=indexedDB.open('workout-import-review-v1',1);let settled=false;
  const fail=()=>{if(settled)return;settled=true;clearTimeout(timer);no(storageError());},timer=setTimeout(fail,4000);
  req.onupgradeneeded=()=>{if(settled){req.transaction.abort();return;}req.result.createObjectStore('items');};
  req.onblocked=fail;req.onerror=fail;
  req.onsuccess=()=>{const connection=req.result;if(settled){connection.close();return;}settled=true;clearTimeout(timer);db=connection;connection.onversionchange=()=>{connection.close();if(db===connection)db=null;};ok(connection);};
 });
 try{return await dbOpening;}finally{dbOpening=null;}
}
async function cache(key,value){
 if(key==='draft'&&value!==undefined)clearTimeout(saveTimer);const connection=await storage();
 return new Promise((ok,no)=>{
  const tx=connection.transaction('items',value===undefined?'readonly':'readwrite'),s=tx.objectStore('items'),r=value===undefined?s.get(key):value===null?s.delete(key):s.put(value,key);
  const fail=()=>{clearTimeout(timer);connection.close();if(db===connection)db=null;no(storageError());};
  const timer=setTimeout(()=>{try{tx.abort();}catch{}fail();},4000);
  tx.oncomplete=()=>{clearTimeout(timer);ok(value===undefined?r.result:value);};tx.onerror=fail;tx.onabort=fail;
 });
}
function remember(){clearTimeout(saveTimer);const snapshot=clone(draft);saveTimer=setTimeout(()=>cache('draft',snapshot).catch(e=>{error='Could not save the review on this device: '+e.message;refresh()}),250);}
async function loadCatalogue(){if(catalogue)return catalogue;const url=document.querySelector('link[data-import-catalogue]')?.href,controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);try{const r=await fetch(url,{signal:controller.signal});if(!r.ok)throw Error('The exercise alias catalogue is unavailable. Update the app while connected.');catalogue=await r.json();return catalogue;}catch(e){if(e.name==='AbortError')throw Error('Loading the exercise catalogue took too long. Connect to your Mac and try again.');throw e;}finally{clearTimeout(timer);}}
async function inspect(){if(draft.source&&draft.source!=='strong')throw Error('This saved draft belongs to another import source. Open its source from Import data.');model=await M.inspect(draft.text,M.importTargets(api.data().exercises),await loadCatalogue());}
function dirty(){preview=null;draft.preview=null;remember();}
function refresh(){
 const root=document.querySelector('.history-import-ui'),scroller=root?.closest('.sheet-content'),scroll=scroller?.scrollTop||0,active=document.activeElement;
 const selectors=['data-import-field','data-import-row','data-row-field','data-import-search','data-import-target-search'];
 const focus=root?.contains(active)?selectors.filter(k=>active.hasAttribute(k)).map(k=>'['+k+'="'+CSS.escape(active.getAttribute(k))+'"]').join(''):'';
 const priorView=root?.dataset.importView;
 const position=active?.selectionStart,expanded=[...(root?.querySelectorAll('details[open]')||[])].map(d=>d.dataset.importPanel||d.querySelector('summary')?.textContent);
 api.renderModal();
 const nextRoot=document.querySelector('.history-import-ui');for(const d of nextRoot?.querySelectorAll('details')||[])if(priorView===view&&expanded.includes(d.dataset.importPanel||d.querySelector('summary')?.textContent))d.open=true;
 if(focus){const next=nextRoot?.querySelector(focus);next?.focus({preventScroll:true});if(position!=null&&['text','search'].includes(next?.type))next.setSelectionRange(position,position);}
 const nextScroll=nextRoot?.closest('.sheet-content');if(nextScroll)nextScroll.scrollTop=priorView===view?scroll:0;
}
async function run(fn){if(busy)return;busy=true;error='';try{refresh();await fn()}catch(e){error=e.message||'The import could not be completed. Your draft is retained.'}finally{busy=false;refresh();}}
async function request(payload){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),payload.action==='detail'?15000:60000);try{const r=await fetch('/api/history-import',{method:'POST',headers:{'Content-Type':'application/json','X-Workout-Client':'workout-web'},body:JSON.stringify(payload),signal:controller.signal});const data=await r.json();if(!r.ok)throw Error(data.message||'Import request failed.');return data;}catch(e){if(e.name==='AbortError')throw Error(payload.action==='detail'?'Opening the import took too long. Check your connection to your Mac and try again.':'The request took too long. Check Import data before retrying; repeated imports are protected against duplicates.');if(e instanceof TypeError)throw Error('Connect to your Mac to check or save this import. The source file and draft remain on this device.');throw e;}finally{clearTimeout(timer);}}
function payload(action){return {action,auto_match:draft.auto_match!==false,...(draft.batch_id?{batch_id:draft.batch_id,version:draft.version}:{text:draft.text,name:draft.name,request_id:draft.request_id}),options:draft.options,decisions:draft.decisions,overrides:draft.overrides};}
async function openDraft(){const saved=await cache('draft');if(!saved)throw Error('Choose a Strong CSV first.');draft=saved;preview=draft.preview||null;await inspect();const changes=M.legacyCorrections(preview,draft,catalogue);
 if(changes){draft.decisions={...draft.decisions,...changes};dirty();}
 view='summary';query='';page=0;api.open({type:'history-import'});}
async function openStrongBatch(id){await run(async()=>{
 model=null;preview=null;view='summary';query='';page=0;api.open({type:'history-import'});
 let data;
 try{data=await request({action:'detail',batch_id:id});}
 catch(e){let saved;try{saved=await cache('batch:'+id);}catch{}if(!saved)throw e;data={batch:saved};error='Showing the last saved review. Connect to your Mac before saving changes.';}
 const b=data.batch;if(b.source&&b.source!=='strong')throw Error('This batch belongs to another import source. Return to Import data.');if(b.status==='undone')throw Error('This import was undone. Its original file remains available in the server backup.');
 draft={source:'strong',name:b.name,text:b.source_text,batch_id:b.id,version:b.version,options:b.options,decisions:b.decisions,overrides:b.overrides,request_id:crypto.randomUUID()};
 await inspect();
 // A failed optional offline cache must not discard a successful server response.
 try{await cache('batch:'+id,b);}catch(e){error='The import is open, but an offline copy could not be saved. '+e.message;}
 remember();
 });}
function banner(){const batches=(api?.data().history_imports||[]).filter(b=>b.status==='imported'&&(b.counts.unresolved_exercises||b.counts.load_review_exercises||b.counts.workouts_with_issues));if(!batches.length)return '';return `<div class="import-notice"><strong>Imported history has details to review</strong><span>${batches.reduce((n,b)=>n+b.counts.unresolved_exercises,0)} exercise names unresolved${batches.some(b=>b.counts.load_review_exercises)?' · '+batches.reduce((n,b)=>n+(b.counts.load_review_exercises||0),0)+' recorded values to check':''} · units and dates may also need review</span>${btn('home','Review imports','text-button')}</div>`;}
async function checkMatches(){
 const input=payload('preview');
 let checked=await request(input);
 // Ask legacy services to recompute counts with unresolved equipment. A failed
 // second request must never leave a partially checked preview ready to save.
 const changes=M.legacyCorrections(checked,draft,catalogue);
 if(changes)checked=await request({...input,decisions:{...input.decisions,...changes}});
 for(const e of M.ambiguousSuggestions(checked,catalogue)){
  Object.assign(e,{suggested_name:null,suggested_id:null,auto_decision:null,confidence:'review'});
 }
 preview=checked;draft.preview=preview;draft.decisions=preview.decisions;draft.options=preview.options;
 for(const e of model.exercises){const server=preview.exercises.find(x=>x.name===e.name);if(server)Object.assign(e,server);}
 await cache('draft',draft);
}
function sourceIdForBatch(id){const data=api.data();return Sources.sourceId(data.history_imports?.find(b=>b.id===id)||{id},data.sessions);}
async function openBatch(id,sourceId){return Sources.require(sourceId||sourceIdForBatch(id)).openBatch(id,api);}
function sourceMarkup(id){const source=Sources.get(id);return source?source.render(api):'<p class="notice" role="alert">This import source is unavailable. Return to Import data to choose a supported source.</p>';}
function openSource(id){Sources.require(id);error='';api.open({type:'settings',section:'import-source',importSource:id});}
function batchMarkup(b){const source=sourceIdForBatch(b.id);return `<article class="import-batch"><strong>${esc(b.name)}</strong><span>${esc(Sources.label(source))} · ${b.counts.workouts} workouts · ${b.status==='undone'?'Undone':b.counts.unresolved_exercises+' names to match'+(b.counts.load_review_exercises?' · '+b.counts.load_review_exercises+' value checks':'')}</span>${b.status==='imported'?btn('open-batch','Review import','secondary',`data-id="${esc(b.id)}" data-source="${esc(source||'')}" ${Sources.get(source)?'':'disabled'}`):''}</article>`;}
function home(){
 const batches=api.data().history_imports||[];
 return `<p class="sheet-note">Choose a data source to import your workout history.</p><h3 class="appearance-heading">Available sources</h3><div class="settings-group import-source-list">${Sources.list().map(source=>`<button type="button" class="settings-link import-source-link" data-import-action="source" data-source="${esc(source.id)}" aria-label="Import from ${esc(source.name)}"><span class="import-source-info"><strong>${esc(source.name)}</strong><small>${esc(source.format)} · ${esc(source.description)}</small></span><span aria-hidden="true">›</span></button>`).join('')||'<p class="sheet-note">No import sources are available in this app version.</p>'}</div>${batches.length?`<h3 class="appearance-heading">Import history</h3>${batches.map(batchMarkup).join('')}`:'<p class="sheet-note">Your imports and saved reviews will appear here.</p>'}<p class="sheet-note">App backups are available in App & data → Export Backup.</p>${error?`<p class="notice" role="alert">${esc(error)}</p>`:''}`;
}
function strongHome(){return `<article class="settings-card"><h3>CSV export</h3><p class="small muted">Choose Strong’s CSV export. Source names, notes and values are preserved. Uncertain details can be resolved after importing.</p><input type="file" accept=".csv,text/csv" data-import-file data-source="strong" hidden>${btn('choose','Choose Strong CSV','primary full')}${btn('resume','Resume saved review','text-button full')}<p class="small muted">Inspection and draft edits work on this device. Checking, importing and saving reviewed decisions use your private Workout server. No third-party AI service receives the file.</p></article>${error?`<p class="notice" role="alert">${esc(error)}</p>`:''}`;}

function decision(name,source){return (Object.hasOwn(draft.decisions,name)?draft.decisions[name]:null)||{action:'defer',name,measurement:(source||model.exercises.find(e=>e.name===name))?.measurement||'weight_reps',body_part:'Other',category:'Other',weight_mode:'unknown',weight_unit:'',comparison:false,laterality:'unspecified',reps_convention:'unspecified',variant_note:'',note:''};}
const number=value=>Number(value||0).toLocaleString();
function advanced(key,hint,content){return `<details class="import-advanced" data-import-panel="${key}"><summary><span><strong>Advanced</strong><small>${hint}</small></span></summary><div class="import-advanced-body">${content}</div></details>`;}
function summary(){
 const c=preview?.counts||model.counts,checks=reviewCounts(),unresolved=checks.identity;
 const saved=api.data().history_imports?.find(b=>b.id===draft.batch_id)?.counts,checked=preview?.counts||saved;
 const measurementUnknown=checked?checked.unknown_unit_sets>0:draft.options.weight_unit==='unknown'||draft.options.distance_unit==='unknown';
 const dateUnknown=checked?checked.unknown_dates>0:!draft.options.timezone||draft.options.timezone==='unknown';
 const unconfirmed=[measurementUnknown?'measurements':'',dateUnknown?'dates':''].filter(Boolean).join(' and ');
 return `<p class="import-overline">${draft.batch_id?'Imported workout history':'Ready to review · Not imported yet'}</p>
 <div class="import-totals import-totals-simple"><div><strong>${number(preview?c.workouts:c.source_workouts)}</strong><span>workouts${preview&&c.skipped_workouts?' included':''}</span></div><div><strong>${number(c.sets)}</strong><span>${preview?'included ':''}sets</span></div></div>
 <div class="import-review-links">${btn('exercises',`<span class="import-link-copy"><strong>Review exercises</strong><small>${unresolved||checks.load?[unresolved?number(unresolved)+' names to match':'',checks.load?number(checks.load)+' value checks':''].filter(Boolean).join(' · '):'All names reviewed'} · ${number(model.exercises.length)} total</small></span><span class="import-chevron" aria-hidden="true">›</span>`,'import-review-link import-review-primary')}</div>
 
 ${unconfirmed?`<p class="import-attention">Some ${unconfirmed} are unconfirmed. Review these in Advanced; they stay flagged until confirmed.</p>`:''}
 <div class="import-primary-actions">${preview?`<div class="import-check"><strong>Checked · Ready to save</strong><span>${number(c.workouts)} workouts included${c.skipped_workouts?' · '+number(c.skipped_workouts)+' skipped':''}. Unresolved details can be reviewed later.</span></div>${btn('save',draft.batch_id?'Save changes':`Import ${number(c.workouts)} workouts`,'primary full',c.workouts?'':'disabled')}${btn('check','Check again','text-button full')}`:`${btn('check',draft.batch_id?'Check changes':'Check import','primary full')}<p class="import-action-note">Checking won’t save any changes.</p>`}</div>
 ${advanced('summary','Units, matching & source data',`
 <section class="import-advanced-section"><h3>Automatic matching</h3>${preview?.matching?`<p class="import-match-summary">${number(preview.matching.automatic)} names matched automatically · ${number(preview.matching.remaining)} need a movement match${preview.matching.load_review?' · '+number(preview.matching.load_review)+' recorded values to check':''}</p>`:''}<label class="import-checkbox" data-help-id="import.automatch"><input type="checkbox" data-import-auto ${draft.auto_match!==false?'checked':''}>Automatically match clear exercise names</label><p class="sheet-note">Clear matches and distinct custom variants are suggested on your Mac. Manual choices are kept.</p></section>
 <section class="import-advanced-section"><h3>Units & dates</h3>${select('weight_unit','Exported weight units',units,draft.options.weight_unit)}${select('distance_unit','Exported distance units',distances,draft.options.distance_unit)}<label class="field">Source timezone<input ${attr('timezone')} value="${esc(draft.options.timezone)}" placeholder="unknown, Australia/Perth or +08:00" autocomplete="off"></label><p class="sheet-note">Unsure? Leave it unknown. Dates use ${esc(draft.options.display_timezone)} for provisional display. Individual workouts can override these settings.</p>${select('duration_policy','Workout durations',[['review','Use plausible durations; flag exceptions'],['ignore','Leave all durations unconfirmed']],draft.options.duration_policy)}</section>
 <section class="import-advanced-section"><h3>Detailed review</h3>${btn('workouts',`Review workouts and source rows <span>${preview?number(c.workouts_with_issues)+' included workouts have review notes':'Individual units, dates, duration and original values'}</span>`,'import-review-link')}${preview?`<p class="sheet-note">${number(c.unresolved_exercises)} unresolved names<br>${number(c.unknown_unit_sets)} sets with unconfirmed measurements<br>${number(c.unknown_dates)} unconfirmed workout dates</p>`:''}<details class="import-rules"><summary>How exercise definitions and comparisons work</summary><ul>${(catalogue?.rules||[]).map(r=>`<li>${esc(r)}</li>`).join('')}</ul><p>Matching an exercise does not enable performance comparisons. Unconfirmed measurements and dates stay flagged. Warm-up, drop and failure markers are retained. Missing equipment, anatomy and execution details are not inferred.</p></details></section>
 <section class="import-advanced-section"><h3>Source file</h3><p class="sheet-note">${esc(draft.name)}<br>${number(c.source_workouts)} source workouts · ${number(c.rest_rows)} rest-timer rows preserved, not imported as sets.</p>${draft.batch_id?`<details class="import-rules"><summary>Original file and recovery</summary>${btn('download','Download original CSV','secondary full')}${btn('undo-prompt','Undo this import','danger-soft full')}<p class="small muted">Undo removes this batch’s workouts from completed history. It preserves the source archive and custom exercises. Workouts edited outside this review are protected.</p></details>`:btn('clear','Discard this draft','text-button full')}</section>`)}
 `;
}
function navigation(list,total){return `<div class="import-pagination">${btn('previous','Previous','secondary',page===0?'disabled':'')}<span>${total?Math.min(page*30+1,total):0}–${Math.min((page+1)*30,total)} of ${total}</span>${btn('next','Next','secondary',(page+1)*30>=total?'disabled':'')}</div>`;}
function exerciseList(){
 const checks=reviewCounts();
 const grouped=Object.create(null);for(const e of model.exercises){const d=decision(e.name,e);if(['map','create'].includes(d.action)){const key=d.target_id||d.identity_key||e.name;(grouped[key]??=[]).push(e.name);}}
 const groups=Object.values(grouped).filter(names=>names.length>1);
 return `<p class="sheet-note">${checks.identity?number(checks.identity)+' names need a movement match.':'All movements are matched.'}${checks.load?' '+number(checks.load)+' recognised movements need their recorded values checked.':''} Tap a name to review its details.</p><label class="field">Find imported exercise<input type="search" data-import-search value="${esc(query)}" placeholder="Source name, exercise or alias"></label><label class="import-checkbox" data-help-id="import.pending-only"><input type="checkbox" data-import-pending ${exerciseIssuesOnly?'checked':''}>Show only names needing review</label>
 ${advanced('exercises','Matching tools & shared names',`${btn('suggested','Match remaining exercises','secondary full')}<p class="sheet-note">Manual choices are kept. Automatic matches leave performance comparisons off.</p>${groups.length?`<details class="import-rules"><summary>${groups.length} shared exercise identities</summary>${groups.map(names=>`<p>${names.map(esc).join(' ↔ ')}</p>`).join('')}</details>`:'<p class="sheet-note">No source names currently share an exercise identity.</p>'}`)}
 <div data-import-results>${exerciseResults()}</div>`;
}

function destinationLabel(target){
 if(!target)return '';
 const preferred=window.WorkoutExerciseIdentity?.displayName?.(target);
 return preferred&&preferred!==target.name?preferred+' · '+target.name:target.name;
}
function exerciseResults(){
 const library=libraryIndex(),rows=[];
 for(const e of model.exercises){
  const d=decision(e.name,e),status=review(e,d,library);
  if(exerciseIssuesOnly&&!['identity','load'].includes(status.kind))continue;
  const rank=M.reviewRank(e,d,library,query);
  if(Number.isFinite(rank))rows.push({e,d,status,rank});
 }
 if(query)rows.sort((a,b)=>a.rank-b.rank);
 const results=rows.slice(page*30,(page+1)*30).map(({e,d,status})=>{
  const destination=d.action==='map'?destinationLabel(library.get(d.target_id)):d.action==='create'?d.name:'';
  const detail=destination&&destination!==e.name?'<br>'+esc(destination):'';
  const hint=status.kind==='identity'&&!e.suggested_name&&catalogue.strong_review_hints?.[e.name.trim()]?'<br>'+esc(e.reason):'';
  return btn('exercise',`<strong>${esc(e.name)}</strong><span>${esc(status.label)} · ${number(e.sets)} sets${detail}${hint}</span>`,'import-item',`data-name="${esc(e.name)}"`);
 });
 return `<div class="import-items">${results.join('')||'<p class="empty compact">No exercises match this filter.</p>'}</div>${navigation(rows,rows.length)}`;
}

function aliasChoices(e,d,library){
 if(d.action!=='defer'||e.suggested_name)return '';
 const targets=M.aliasTargets(e,library);
 if(!targets.length)return '';
 const choices=targets.map(t=>btn('alias-target',esc(destinationLabel(t)),'secondary full',`data-id="${esc(t.id)}"`)).join('');
 const body=`<div class="import-notice"><span>Choose only if the movement and equipment match. Comparisons stay off.</span>${choices}</div>`;
 return targets.length>1?`<details class="import-rules"><summary>${targets.length} possible matches</summary>${body}</details>`:body;
}

function exerciseEditor(){const e=model.exercises.find(e=>e.name===selected),d=decision(selected,e),library=libraryIndex(),target=library.get(d.target_id);return `<h3>${esc(e.name)}</h3><p class="sheet-note">${number(e.sets)} sets across ${number(e.workouts)} workouts</p>${d.variation?`<p class="sheet-note">Variation: ${esc(d.variation)} · kept separately from the movement match.</p>`:''}${review(e,d,library).kind==='load'?'<p class="import-attention"><strong>Movement recognised.</strong> Check what the recorded number means in Advanced. Original values are retained; they are not treated as a confirmed load.</p>':d.action==='defer'&&e.measurement_warning?'<p class="import-attention">The movement has a suggested match, but the source measurements need interpretation before comparisons.</p>':''}${e.suggested_name?`<div class="import-notice"><strong>${d.action==='map'&&d.target_id===e.suggested_id?'Matched':'Suggested'}: ${esc(destinationLabel(library.get(e.suggested_id))||e.suggested_name)}</strong><span>${esc(e.reason)}</span>${e.suggested_id&&!(d.action==='map'&&d.target_id===e.suggested_id)?btn('accept','Use this match','secondary'):''}</div>`:''}${aliasChoices(e,d,library)}${select('decision-action','What should happen to this source exercise?',[['defer','Keep unresolved for later'],['map','Match an existing exercise'],['create','Create a new exercise'],['skip','Exclude its sets from history']],d.action)}${d.action==='map'?`${btn('choose-exercise',`<span>${esc(destinationLabel(target)||'Choose an exercise')}</span><span aria-hidden="true">⌄</span>`,'focus-lift-select full')}<p class="sheet-note">${target?'Tracks: '+esc(labels[target.measurement]):'Choose the matching movement and equipment variation.'}</p>`:''}${d.action==='create'?`${d.muscle_parent_id?`<p class="sheet-note">Muscle guidance from ${esc(window.WorkoutGroupProposals.parentOptions.find(p=>p.id===d.muscle_parent_id)?.name||d.muscle_parent_id)}. Used as an estimate; records remain separate.</p>`:''}<label class="field">New exercise name<input ${attr('new-name')} value="${esc(d.name)}" maxlength="200"></label>${select('measurement','Track',Object.entries(labels),d.measurement)}${select('body_part','Body region',['Other','Arms','Back','Chest','Core','Legs','Shoulders','Neck','Cardio','Full Body'].map(x=>[x,x]),d.body_part)}${select('category','Equipment category',['Other','Barbell','Dumbbell','Cable','Machine','Bodyweight','Kettlebell','Resistance Band','Varies by setup'].map(x=>[x,x]),d.category)}`:''}${advanced('exercise','Measurements, comparisons & notes',`${['map','create'].includes(d.action)?`<label class="field">Recorded variation<input ${attr('variation')} value="${esc(d.variation||'')}" maxlength="160" placeholder="Optional technique or emphasis"></label>${select('exercise-unit','Weight units for this source exercise',[['','Use workout / file choice'],...units],d.weight_unit)}${select('weight_mode','What does the recorded number mean?',[['unknown','Not yet established'],['logged_load','External load as logged'],['per_implement','Load per dumbbell / implement'],['total_load','Total external load'],['bodyweight_only','Bodyweight only; track reps'],['added_load','Added weight, excluding bodyweight'],['assistance','Assistance weight']],d.weight_mode)}${review(e,d,library).kind==='load'?'<p class="sheet-note">If this is added weight or assistance, select a compatible weighted or assisted exercise above. For height or angle records, keep the original value in the source until a suitable tracking definition is available.</p>':''}${select('laterality','Execution mode',[['unspecified','Not specified'],['unilateral','One arm / leg'],['bilateral','Both sides simultaneously'],['alternating','Alternating sides']],d.laterality)}${select('reps_convention','Repetition convention',[['unspecified','Not specified'],['per_side','Repetitions per side'],['total','Total repetitions']],d.reps_convention)}<label class="field">Recorded variation or setup details<textarea ${attr('variant_note')} maxlength="1000" placeholder="Preserve details such as attachment, machine model or grip. Do not guess.">${esc(d.variant_note)}</textarea></label><label class="import-checkbox"><input type="checkbox" ${attr('comparison')} ${d.comparison?'checked':''}><span>Include in performance comparisons after confirming compatible execution and load conventions</span></label><p class="sheet-note">Unknown units and dates remain excluded even with this selected. Historical equipment stays unrecorded; your current default setup is never copied into imported sets.</p>`:''}<p class="sheet-note">${esc(d.match_reason||e.reason||'No confident automatic match.')}</p><label class="field">Reason / review notes<textarea ${attr('note')} maxlength="1000">${esc(d.note)}</textarea></label><details class="import-rules"><summary>Original examples</summary>${e.rows.filter(r=>r['Set Order']!=='Rest Timer').slice(0,5).map(r=>`<p><strong>${esc(r.Date)}</strong><br>${esc(r.Weight)} weight × ${esc(r.Reps)} reps · marker ${esc(r['Set Order'])}${r.Notes?'<br>'+esc(r.Notes):''}</p>`).join('')}</details>`)}${btn('exercises','Done with this exercise','primary full')}`;}
function workoutList(){return `<label class="field">Find workout<input type="search" data-import-search value="${esc(query)}" placeholder="Date or workout name"></label><label class="import-checkbox"><input type="checkbox" data-import-issues ${onlyIssues?'checked':''}>Show only workouts with review notes</label><div data-import-results>${workoutResults()}</div>`;}
function workoutResults(){const reports=new Map((preview?.workouts||[]).map(w=>[w.key,w])),rows=model.workouts.filter(w=>(w.date+' '+w.name).toLowerCase().includes(query.toLowerCase())&&(!onlyIssues||!preview||reports.get(w.key)?.issues.length));return `<div class="import-items">${rows.slice(page*30,(page+1)*30).map(w=>{const r=reports.get(w.key);return `<button class="import-item" data-import-action="workout" data-key="${w.key}"><strong>${esc(w.date)}</strong><span>${esc(w.name)} · source duration ${esc(w.duration)}${r?'<br>'+esc(r.skipped?'Skipped':r.issues.length?r.issues.join(' · '):'No outstanding data notes'):''}</span></button>`}).join('')||'<p class="empty compact">No workouts in this view.</p>'}</div>${navigation(rows,rows.length)}`;}
function workoutEditor(){const w=model.workouts.find(w=>w.key===selected),d=draft.overrides[selected]||{},report=preview?.workouts.find(x=>x.key===selected);return `<h3>${esc(w.name)}</h3><p class="sheet-note">Source date: ${esc(w.date)}<br>Source duration: ${esc(w.duration)}</p>${report?.issues.length?`<ul class="import-issues">${report.issues.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}<label class="import-checkbox"><input type="checkbox" ${attr('workout-exclude')} ${d.exclude?'checked':''}>Exclude this workout; retain its source</label>${select('workout-unit','Weight units for this workout',[['','Use exercise / file choice'],...units],d.weight_unit)}${select('workout-distance','Distance units for this workout',[['','Use file choice'],...distances],d.distance_unit)}<label class="field">Timezone for this workout<input ${attr('workout-timezone')} value="${esc(d.timezone||'')}" placeholder="Use file choice, or enter +08:00"></label><label class="field">Corrected date and time<input ${attr('workout-date')} value="${esc(d.date||'')}" placeholder="YYYY-MM-DD HH:MM:SS"></label><label class="field">Corrected duration in seconds<input type="number" min="0" step="1" ${attr('workout-duration')} value="${esc(d.duration_seconds??'')}" placeholder="Use source duration"></label><label class="import-checkbox"><input type="checkbox" ${attr('confirm_duration')} ${d.confirm_duration?'checked':''}>I have checked this workout’s duration</label><label class="import-checkbox"><input type="checkbox" ${attr('allow_overlap')} ${d.allow_overlap?'checked':''}>Keep this as a separate workout if its time overlaps existing history</label><p class="sheet-note">Exact previously imported workouts are always skipped. An unconfirmed timezone still keeps this workout out of time accounting.</p><h3>Original rows and corrections</h3><p class="sheet-note">Original values remain in the CSV. Corrections below change only the imported interpretation. Empty correction fields use the source value.</p>${w.rows.map(r=>{const rd=d.rows?.[r._row]||{};return `<details class="import-source-row"><summary>Row ${r._row} · ${esc(r['Exercise Name'])} · ${esc(r['Set Order'])}</summary><p>${esc(r.Weight)} weight · ${esc(r.Reps)} reps · ${esc(r.Distance)} distance · ${esc(r.Seconds)} seconds${r.Notes?'<br>'+esc(r.Notes):''}</p>${r['Set Order']==='Rest Timer'?'<p class="sheet-note">Retained as source information; never imported as a set.</p>':`<label class="import-checkbox"><input type="checkbox" data-import-row="${r._row}" data-row-field="exclude" ${rd.exclude?'checked':''}>Exclude this set</label>${select('row-unit','Weight unit',[['','Use workout / exercise / file choice'],...units],rd.weight_unit,`data-import-row="${r._row}" data-row-field="weight_unit"`)}${select('row-distance','Distance unit',[['','Use workout / file choice'],...distances],rd.distance_unit,`data-import-row="${r._row}" data-row-field="distance_unit"`)}${[['weight','Weight',r.Weight],['reps','Repetitions',r.Reps],['seconds','Seconds',r.Seconds],['distance','Distance',r.Distance],['rpe','RPE',r.RPE]].map(([k,l,original])=>`<label class="field">${l} correction<input type="number" min="0" step="${['reps','seconds'].includes(k)?'1':'any'}" data-import-row="${r._row}" data-row-field="${k}" value="${esc(rd[k]??'')}" placeholder="Source: ${esc(original||'blank')}"></label>`).join('')}`}</details>`}).join('')}${btn('workouts','Done with this workout','primary full')}`;}
function markup(m){if(m?.type!=='history-import')return null;const titles={summary:'Strong import',exercises:'Exercise review',exercise:'Review exercise',workouts:'Workout review',workout:'Review workout',undo:'Undo import'};const content=!draft||!model?(busy?'<p role="status" data-help-keep>Opening import…</p>':btn('home','Back to Import data','secondary full')):view==='summary'?summary():view==='exercises'?exerciseList():view==='exercise'?exerciseEditor():view==='workouts'?workoutList():view==='workout'?workoutEditor():`<p>Remove ${preview?.counts.workouts||model.counts.source_workouts} imported workouts from completed history? The source archive and your other workouts remain.</p>${btn('undo','Undo this import','danger-soft full')}${btn('summary','Keep import','secondary full')}`;return api.sheet(titles[view]||'Strong import',`<div class="history-import-ui" data-import-view="${view}">${view!=='summary'?btn('back','← Back','text-button import-back'):''}${error?`<p class="notice" role="alert">${esc(error)}</p>`:''}${busy&&model?'<p role="status" class="sheet-note" data-help-keep>Working…</p>':''}${content}</div>`,'',true);}
async function act(action,el){
 if(action==='source'){openSource(el.dataset.source);return;}
 if(action==='choose'){document.querySelector('[data-import-file]')?.click();return;}
 if(action==='home'){api.open({type:'settings',section:'import-export'});return;}
 if(action==='resume'){await run(openDraft);return;}
 if(action==='open-batch'){await openBatch(el.dataset.id,el.dataset.source);return;}
 if(!draft||!model)return;
 if(action==='back'){view=view==='exercise'?'exercises':view==='workout'?'workouts':'summary';query='';page=0;refresh();return;}
 if(['summary','exercises','workouts'].includes(action)){view=action;query='';page=0;refresh();return;}
 if(action==='exercise'||action==='workout'){selected=action==='exercise'?el.dataset.name:el.dataset.key;view=action;query='';refresh();return;}
 if(action==='previous'||action==='next'){page=Math.max(0,page+(action==='next'?1:-1));refresh();return;}
 if(action==='choose-exercise'){const sourceName=selected,parent=window.WorkoutExercisePicker.parent();window.WorkoutExercisePicker.open({singleSelect:true,pickerIds:M.importTargets(api.data().exercises).map(e=>e.id),selected:decision(selected).target_id?[decision(selected).target_id]:[],returnTo:parent,restoreSelector:'[data-import-action="choose-exercise"]',onSelect:exercise=>{if(selected!==sourceName||!draft)throw Error('The import review changed. Reopen this exercise.');update({dataset:{importField:'target_id'},value:exercise.id,type:'select-one'});api.open(parent);}});return;}
 if(action==='accept'||action==='alias-target'){
  const e=model.exercises.find(e=>e.name===selected),d=decision(selected,e);
  let targetId=e.suggested_id;
  if(action==='alias-target'){
   targetId=el.dataset.id;
   if(d.action!=='defer'||!M.aliasTargets(e,libraryIndex()).some(t=>t.id===targetId))throw Error('This match is no longer available. Review the exercise again.');
  }
  draft.decisions={...draft.decisions,[selected]:{...d,action:'map',target_id:targetId,comparison:false,match_origin:'manual',match_reason:'Chosen in exercise review',keep_unresolved:false}};
  dirty();refresh();return;
 }
 if(action==='suggested'){draft.auto_match=true;await run(async()=>{await checkMatches();view='exercises';page=0;});return;}
 if(action==='check'){await run(async()=>{await checkMatches();view='summary';});return;}
 if(action==='save'){await run(async()=>{if(!preview)throw Error('Check the import before saving.');await api.sync();const state=api.data();if(state.pending||state.conflict||!state.online)throw Error('Connect and finish syncing existing changes before importing.');const result=await request(payload(draft.batch_id?'review':'commit'));await api.sync();draft.batch_id=result.batch.id;draft.version=result.batch.version;if(result.replayed){const saved=(await request({action:'detail',batch_id:result.batch.id})).batch;draft.options=saved.options;draft.decisions=saved.decisions;draft.overrides=saved.overrides;}draft.preview=null;preview=null;await cache('draft',draft);view='summary';api.toast(result.replayed?'This file was already imported. Its saved decisions are open for review.':'History saved. Review remaining uncertainties whenever you are ready.');});return;}
 if(action==='clear'){draft=null;model=null;preview=null;clearTimeout(saveTimer);await cache('draft',null);api.open({type:'settings',section:'import-export'});return;}
 if(action==='download'){const url=URL.createObjectURL(new Blob([draft.text],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download=draft.name||'strong-original.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;}
 if(action==='undo-prompt'){view='undo';refresh();return;}
 if(action==='undo'){await run(async()=>{await api.sync();if(api.data().pending||api.data().conflict||!api.data().online)throw Error('Finish syncing before undoing an import.');await request({action:'undo',batch_id:draft.batch_id,version:draft.version});await api.sync();clearTimeout(saveTimer);await cache('draft',null);draft=null;model=null;preview=null;api.open({type:'settings',section:'import-export'});api.toast('Import undone. Original source retained.');});}
}
document.addEventListener('click',event=>{const el=event.target.closest('[data-import-action]');if(!el||el.disabled)return;event.preventDefault();act(el.dataset.importAction,el).catch(e=>{error=e.message;refresh()});});
document.addEventListener('change',event=>{const el=event.target;if(el.matches('[data-import-file][data-source=strong]')){const file=el.files?.[0];if(file)run(async()=>{if(file.size>5*1024*1024)throw Error('Choose a Strong CSV smaller than 5 MB.');const text=await file.text();draft={source:'strong',name:file.name,text,request_id:crypto.randomUUID(),options:{weight_unit:'unknown',distance_unit:'unknown',timezone:'unknown',display_timezone:'Australia/Perth',duration_policy:'review'},decisions:{},overrides:{}};await inspect();preview=null;await cache('draft',draft);view='summary';api.open({type:'history-import'});if(navigator.onLine)await checkMatches();});return;}if(!draft||busy)return;if(el.matches('[data-import-pending]')){exerciseIssuesOnly=el.checked;page=0;refresh();return;}if(el.matches('[data-import-auto]')){draft.auto_match=el.checked;dirty();refresh();return;}if(el.matches('[data-import-issues]')){onlyIssues=el.checked;page=0;refresh();return;}if(!el.matches('[data-import-field],[data-import-row]'))return;update(el);if(el.matches('select,input[type=checkbox]'))refresh();else{document.querySelector('.import-check')?.remove();document.querySelector('[data-import-action=save]')?.remove();}});
function update(el){const field=el.dataset.importField,value=el.type==='checkbox'?el.checked:el.value;if(el.dataset.importRow){const w=draft.overrides[selected]??={},rows=w.rows??={},r=rows[el.dataset.importRow]??={};if(value==='')delete r[el.dataset.rowField];else r[el.dataset.rowField]=value;}else if(view==='exercise'){const d=decision(selected);draft.decisions={...draft.decisions,[selected]:d};const key=({'decision-action':'action','new-name':'name','exercise-unit':'weight_unit'})[field]||field;d[key]=value;if(['action','name','measurement','category','body_part'].includes(key))d.identity_key='';d.match_origin='manual';d.match_reason='Chosen in exercise review';if(key==='action')d.keep_unresolved=value==='defer';if(['action','target_id','measurement','weight_mode'].includes(key))d.comparison=false;}else if(view==='workout'){const d=draft.overrides[selected]??={},key=({'workout-exclude':'exclude','workout-unit':'weight_unit','workout-distance':'distance_unit','workout-timezone':'timezone','workout-date':'date','workout-duration':'duration_seconds'})[field]||field;if(value==='')delete d[key];else d[key]=key==='duration_seconds'?Number(value):value;}else draft.options[field]=value;dirty();}
// Keep the search input mounted: replacing it on each key interrupts the iOS keyboard.
// Only matching options/rows change; editing decisions still uses the normal refresh path.
function search(el){
 if(!draft||!model)return;query=el.value;page=0;
 const root=el.closest('.history-import-ui');
 {const results=root?.querySelector('[data-import-results]');if(results)results.innerHTML=view==='exercises'?exerciseResults():workoutResults();}
}
document.addEventListener('input',event=>{const el=event.target;if(el.matches('[data-import-search]')){if(!event.isComposing)search(el);}else if(draft&&!busy&&el.matches('input[data-import-field],textarea[data-import-field],input[data-import-row]'))update(el);});
document.addEventListener('compositionend',event=>{if(event.target.matches('[data-import-search]'))search(event.target);});
Sources.register({id:'strong',name:'Strong',format:'CSV',description:'Workout history',keywords:['strength','training','workouts','history'],matchesLegacyBatch:b=>/^strong-[a-f0-9]{32}-[a-f0-9]{8}$/.test(b.id),render:strongHome,openBatch:openStrongBatch});
window.WorkoutImportUI={init(config){api=config},home,sourceMarkup,markup,banner,openBatch};
})();
