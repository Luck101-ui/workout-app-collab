/* Record-book selection drafts share the exercise explorer and Records model. */
(()=>{'use strict';let host;
const exerciseName=e=>window.WorkoutExerciseIdentity?.displayName(e)||e?.name||'';
const B=()=>window.WorkoutRecordBook,D=()=>host.data(),prefs=()=>host.prefs(),saved=()=>prefs().dashboard.widgetSettings['exercise-watchlist']||{};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(action,label,attrs='',cls='secondary')=>window.WorkoutUI.button({action,html:label,className:cls,attributes:`data-help-id="needs.${action}" ${attrs}`,namespace:'needs-action'});
const date=(day,compact=false)=>new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',...(compact&&day.slice(0,4)===new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'Australia/Perth'}).format(new Date())?{}:{year:'numeric'}),timeZone:'Australia/Perth'}).format(new Date(day+'T12:00:00+08:00'));
const time=value=>{const n=Math.floor(value);return n>=3600?`${Math.floor(n/3600)}:${String(Math.floor(n/60)%60).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`:`${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;};
function resultParts(row,measurement){
 if(!row)return [{text:'No eligible record'}];const s=row.set,T=window.WorkoutTracking;
 if(['weight_reps','weighted_bodyweight','assisted_bodyweight'].includes(measurement))return [{text:(measurement==='weighted_bodyweight'?'+':'')+T.format(s.weight,'weight')},{text:' '+T.unit('weight'),kind:'unit'},...(measurement==='assisted_bodyweight'?[{text:' assistance',kind:'unit'}]:[]),{text:' × ',kind:'separator'},{text:String(s.reps)}];
 if(measurement==='reps')return [{text:String(s.reps)},{text:' reps',kind:'unit'}];
 return measurement==='distance_duration'?[{text:T.format(s.distance,'distance')},{text:' '+T.unit('distance'),kind:'unit'},{text:' · ',kind:'separator'},{text:time(s.duration)}]:[{text:time(s.duration)}];
}
const result=(row,measurement)=>resultParts(row,measurement).map(part=>part.text).join('');
const resultMarkup=(row,measurement)=>resultParts(row,measurement).map(part=>part.kind?`<span class="record-book-${part.kind}">${esc(part.text)}</span>`:esc(part.text)).join('');
function recordSlots(settings){
 const rows=B().entries(settings),ids=settings.recordSlotIds;
 if(Array.isArray(ids)&&ids.length===B().limit&&JSON.stringify(ids.filter(Boolean))===JSON.stringify(rows.map(row=>row.id)))
  return ids.map(id=>rows.find(row=>row.id===id)||null);
 return Array.from({length:B().limit},(_,i)=>rows[i]||null);
}
const visibleSlots=options=>options.merged||options.size==='medium'?2:B().limit;
function render(o,options={}){
 const slots=recordSlots(o),shown=slots.slice(0,visibleSlots(options));
 const cells=shown.map((entry,index)=>{
  if(!entry)return `<li>${button('record-add-direct','<span aria-hidden="true">＋</span> Add record',`data-record-slot="${index}" aria-label="Add record to slot ${index+1}"`,'record-book-row record-book-add')}</li>`;
  const r=B().resolve(options.data||D(),entry),name=(options.data?r.exercise?.name:exerciseName(r.exercise))||'Exercise unavailable',value=r.unavailable?r.label:result(r.row,entry.measurement);return `<li>${button('record-board',`<span class="record-book-name">${esc(name)}</span><span class="record-book-result-line"><strong class="record-book-result${r.row?'':' is-unavailable'}">${r.unavailable?esc(value):resultMarkup(r.row,entry.measurement)}</strong>${r.row?`<time datetime="${r.row.date}" aria-label="${esc(date(r.row.date))}">${esc(date(r.row.date,true))}</time>`:'<span class="record-book-date">—</span>'}</span>`,`data-entry="${esc(entry.id)}" aria-label="${esc([name,r.label,value,r.row?date(r.row.date):'', 'Open Records'].filter(Boolean).join(' · '))}" ${r.exercise?'':'disabled'}`,'record-book-row')}</li>`;
 }).join('');
 const count=slots.filter(Boolean).length;
 return `<ol class="record-book ${options.merged?'is-compact':''}">${cells}</ol>${options.merged&&slots.slice(shown.length).some(Boolean)?`<p class="small muted record-book-more">${count} records · expand for all</p>`:''}`;
}
function renderCurrent(options,sample){
 if(!sample)return render(saved(),options);
 const records=sample.exercises.slice(0,2).map(exercise=>B().defaultRecord(exercise,exercise.id));
 return render({records,recordSlotIds:[records[0]?.id||null,null,records[1]?.id||null]},{...options,data:sample});
}
function settingsButton(){
 return button('settings','Settings','data-widget="exercise-watchlist" aria-label="Record book settings" aria-haspopup="dialog"','text-button');
}
function settings(o){
 const rows=B().entries(o),retained=B().previousEntries(o),previous=!Array.isArray(o.records)?[...new Set(o.exerciseIds||[])]:[];
 return `<p class="sheet-note">${rows.length} of ${B().limit} records. Choose exercises together, then edit any record to change its type or setups. New bests update automatically.</p><ol class="record-book-settings">${rows.map((entry,index)=>{const r=B().resolve(D(),entry),name=exerciseName(r.exercise)||'Exercise unavailable';return `<li><div class="record-book-setting-main">${button('record-edit',`<strong>${esc(name)}</strong><span>${esc(r.label)} · ${entry.setups===null?'All setups':entry.setups.length+' selected setup'+(entry.setups.length===1?'':'s')}</span><span>${esc(result(r.row,entry.measurement))}</span>`,`data-entry="${esc(entry.id)}" aria-label="Edit record ${index+1}: ${esc(name)}"`,'record-book-setting-choice')}</div><div class="record-book-setting-tools">${button('record-up','↑',`data-entry="${esc(entry.id)}" aria-label="Move record ${index+1} up" ${index?'':'disabled'}`,'icon-button')}${button('record-down','↓',`data-entry="${esc(entry.id)}" aria-label="Move record ${index+1} down" ${index<rows.length-1?'':'disabled'}`,'icon-button')}${button('record-remove','Remove',`data-entry="${esc(entry.id)}" aria-label="Remove record ${index+1}: ${esc(name)}"`,'text-button')}</div></li>`;}).join('')}</ol>${rows.length<B().limit?button('record-add','Add record','','secondary full'):''}${retained.length?`<details class="record-book-previous record-book-retained"><summary>Previous records</summary><p class="sheet-note">Record book now displays up to three records. Your other choices are kept here. Remove an entry above to make room.</p><div class="library-group">${retained.map(entry=>{const r=B().resolve(D(),entry);return `<div class="row">${button('record-restore',`<span class="grow"><strong>${esc(exerciseName(r.exercise)||'Exercise unavailable')}</strong><span class="exercise-meta">${esc(r.label)}</span></span>`,`data-entry="${esc(entry.id)}" ${rows.length<B().limit?'':'disabled'}`,'exercise-row')}</div>`;}).join('')}</div></details>`:''}${previous.length?`<details class="record-book-previous"><summary>Previous exercise choices</summary><p class="sheet-note">Your earlier exercise list is kept. Choose the specific records to display.</p><div class="library-group">${previous.map(id=>{const e=D().exercises.find(e=>e.id===id);return `<div class="row">${button('record-add',esc(exerciseName(e)||'Exercise unavailable'),`data-exercise="${esc(id)}" ${e&&rows.length<B().limit?'':'disabled'}`,'exercise-row')}</div>`;}).join('')}</div></details>`:''}`;
}
function check(settings){
 if(settings.presetId!==prefs().dashboard.activePresetId)throw Error('The dashboard preset changed. Close settings and reopen Record book.');
 if(settings.recordBookBaseline!==undefined&&settings.recordBookBaseline!==JSON.stringify(saved()))throw Error('Record book changed elsewhere. Close settings and reopen it.');
}
function settingsValue(m){check(m);const value=B().normalizeSettings(m.values);return {...value,records:B().validate(value.records)};}
function openBatchPicker(settings,slot=null){
 const commit=slot!==null;
 check(settings);settings.values=B().normalizeSettings(settings.values);const rows=B().entries(settings.values),remaining=B().limit-rows.length;
 if(!remaining)throw Error('Choose up to three records.');
 const included=new Set(rows.map(e=>e.exerciseId)),pickerIds=D().exercises.filter(e=>!e.archived&&!included.has(e.id)&&B().measurements.includes(e.measurement)).map(e=>e.id);
 window.WorkoutExercisePicker.open({selected:[],maxSelected:commit?1:remaining,pickerIds,pickerHint:commit?'Choose an exercise for this record slot.':`Choose up to ${remaining} exercise${remaining===1?'':'s'}. Each starts with its main record; change the record type or setups in settings.`,returnTo:host.getModal(),restoreSelector:commit?`[data-record-slot="${slot}"]`:'[data-needs-action="record-add"]',onSelectMany:ids=>{
  check(settings);
  const records=B().validate([...rows,...ids.map(id=>B().defaultRecord(D().exercises.find(e=>e.id===id),crypto.randomUUID()))]),values={...settings.values,records,recordBookVersion:2};
  if(commit){
   const slots=recordSlots(settings.values);
   if(!Number.isInteger(slot)||slot<0||slot>=slots.length||slots[slot]||ids.length!==1)throw Error('Reopen the empty record slot and choose one exercise.');
   slots[slot]=records.at(-1);
   values.records=slots.filter(Boolean);
   values.recordSlotIds=slots.map(row=>row?.id||null);
   if(!window.WorkoutPreferences.saveDashboardWidgetSettings('exercise-watchlist',values,settings.presetId))throw Error('Could not save records. Your selection is kept; try again.');host.closeModal();host.render();}
  else{settings.values=values;delete settings.error;host.openModal(settings);}
 }});
}
function openPicker(settings,entry=null){
 check(settings);
 const parent=host.getModal(),selected=entry?.exerciseId&&D().exercises.some(e=>e.id===entry.exerciseId&&!e.archived)?[entry.exerciseId]:[];
 let picker;picker=window.WorkoutExercisePicker.open({singleSelect:true,pickerHint:'Choose the exercise for this record.',selected,query:'',body:'',category:'',returnTo:parent,restoreSelector:entry?`[data-needs-action="record-edit"][data-entry="${entry.id}"]`:'[data-needs-action="record-add"]',onSelect:exercise=>{
  check(settings);host.openModal({type:'record-book-choice',settings,entryId:entry?.id||null,exerciseId:exercise.id,key:entry?.exerciseId===exercise.id?entry.key:null,setups:entry?.exerciseId===exercise.id?entry.setups:null,returnTo:picker,restoreSelector:'[data-action="add-picked"]'});
 }});
}
function openChoice(settings,entry){check(settings);host.openModal({type:'record-book-choice',settings,entryId:entry.id,exerciseId:entry.exerciseId,key:entry.key,setups:entry.setups,returnTo:settings,restoreSelector:`[data-needs-action="record-edit"][data-entry="${entry.id}"]`});}
function choiceModal(m){
 const exercise=D().exercises.find(e=>e.id===m.exerciseId);if(!exercise)return host.sheet('Choose record','<p>This exercise is no longer available. Close and choose another exercise.</p>');
 const choices=B().choices(D(),m.exerciseId,m.setups,Date.now(),m.key||''),selected=choices.find(c=>c.key===m.key),setups=window.WorkoutExerciseDetails.choices(D(),m.exerciseId);
 const setupPicker=window.WorkoutSetupApplication.exerciseSetupsEnabled()&&(setups.some(s=>s.setup)||m.setups!==null)?`<details class="record-book-setups" ${m.setupsOpen?'open':''}><summary>${m.setups===null?'All setups':m.setups.length+' selected setups'}</summary><fieldset><legend>Recorded setups</legend><label><input type="checkbox" data-record-book-all ${m.setups===null?'checked':''}>All setups, including future ones</label>${setups.map((s,index)=>`<label><input type="checkbox" data-record-book-setup="${esc(s.key)}" data-focus="record-book-setup-${index}" ${m.setups===null||m.setups.includes(s.key)?'checked':''}><span>${esc(s.setup?window.WorkoutSetup.summary(s.setup):'Setup not recorded')}</span></label>`).join('')}</fieldset></details>`:'';
 const list=(items,title)=>items.length?`<section class="library-section record-book-records"><h3>${title}</h3><div class="library-group">${items.map(c=>`<div class="row">${button('record-choose',`<span class="select-circle" aria-hidden="true">${c.key===m.key?'✓':''}</span><span class="grow"><strong>${esc(c.label)}</strong><span class="exercise-meta">${esc(result(c.row,exercise.measurement))}</span></span>${c.row?`<time datetime="${c.row.date}">${esc(date(c.row.date))}</time>`:''}`,`data-key="${esc(c.key)}" aria-pressed="${c.key===m.key}" ${c.row?'':'disabled'}`,'exercise-row record-book-record-choice')}</div>`).join('')}</div></section>`:'';
 return host.sheet('Choose record',`<div class="record-book-choice-heading"><h3>${esc(exerciseName(exercise))}</h3>${button('record-change-exercise','Change exercise','','text-button')}</div>${setupPicker}${choices.some(c=>c.row)?'':'<p class="sheet-note" role="status">No eligible records yet. Complete a working set in a finished workout, then return to choose it.</p>'}${list(choices.filter(c=>c.key.startsWith('metric:')),'Personal records')}${list(choices.filter(c=>c.key.startsWith('performance:')),'Best performance by reps')}<p class="sheet-note">Best at N+ reps uses the heaviest logged set completed for at least N repetitions, just like Records. Only eligible finished workouts count.</p>${m.error?`<p role="alert">${esc(m.error)}</p>`:''}`,button('record-confirm','Use record',selected?.row?'':'disabled','primary full'),true).replace('class="sheet ','class="sheet record-book-choice-sheet ');
}
function modal(m){return m.type==='record-book-choice'?choiceModal(m):null;}
async function click(el){
 const action=el.dataset.needsAction;if(!action?.startsWith('record-'))return false;
 const m=host.getModal();try{
  if(action==='record-board'){const entry=B().entries(saved()).find(e=>e.id===el.dataset.entry);if(entry)host.openModal({type:'detail',id:entry.exerciseId,tab:'records',setupSelection:entry.setups,preserveRecordScope:true,returnTo:m,restoreSelector:`[data-needs-action="record-board"][data-entry="${entry.id}"]`});return true;}
  if(action==='record-add-direct'){openBatchPicker({type:'needs-settings',widgetId:'exercise-watchlist',presetId:prefs().dashboard.activePresetId,values:structuredClone(saved()),recordBookBaseline:JSON.stringify(saved())},Number(el.dataset.recordSlot));return true;}
  const settings=m?.type==='needs-settings'?m:m?.settings;if(settings?.type!=='needs-settings'||settings.widgetId!=='exercise-watchlist')return true;check(settings);settings.values=B().normalizeSettings(settings.values);
  const rows=B().entries(settings.values),entry=rows.find(e=>e.id===el.dataset.entry);
  if(action==='record-add'){if(rows.length>=B().limit)throw Error('Choose up to three records.');if(el.dataset.exercise)host.openModal({type:'record-book-choice',settings,entryId:null,exerciseId:el.dataset.exercise,key:null,setups:null,returnTo:settings,restoreSelector:'[data-needs-action="record-add"]'});else openBatchPicker(settings);}
  else if(action==='record-restore'){
   const previous=B().previousEntries(settings.values),retained=previous.find(e=>e.id===el.dataset.entry);if(!retained)throw Error('This previous record is no longer available.');
   settings.values={...settings.values,records:B().validate([...rows,retained]),previousRecords:previous.filter(e=>e.id!==retained.id)};delete settings.error;host.renderModal();
  }
  else if(action==='record-edit'&&entry)openChoice(settings,entry);
  else if(action==='record-change-exercise')openPicker(settings,{id:m.entryId,exerciseId:m.exerciseId,key:m.key,setups:m.setups});
  else if(['record-remove','record-up','record-down'].includes(action)&&entry){const index=rows.indexOf(entry);if(action==='record-remove')rows.splice(index,1);else{const to=index+(action==='record-up'?-1:1);if(to<0||to>=rows.length)return true;[rows[index],rows[to]]=[rows[to],rows[index]];}settings.values={...settings.values,records:rows};delete settings.error;host.renderModal();}
  else if(action==='record-choose'&&m.type==='record-book-choice'){const candidate=B().choices(D(),m.exerciseId,m.setups,Date.now(),m.key||'').find(c=>c.key===el.dataset.key);if(!candidate?.row)return true;m.key=candidate.key;delete m.error;const scroll=document.querySelector('#modal-root .sheet-content')?.scrollTop||0;host.renderModal();document.querySelector('#modal-root .sheet-content').scrollTop=scroll;document.querySelector(`[data-needs-action="record-choose"][data-key="${CSS.escape(m.key)}"]`)?.focus({preventScroll:true});}
  else if(action==='record-confirm'&&m.type==='record-book-choice'){
   const exercise=D().exercises.find(e=>e.id===m.exerciseId),choice=B().choices(D(),m.exerciseId,m.setups,Date.now(),m.key||'').find(c=>c.key===m.key);if(!exercise||!choice?.row)throw Error('This record is no longer available. Choose another.');
   const next={id:m.entryId||crypto.randomUUID(),exerciseId:exercise.id,measurement:exercise.measurement,key:m.key,setups:m.setups===null?null:[...m.setups]};
   if(m.entryId){const index=rows.findIndex(e=>e.id===m.entryId);if(index<0)throw Error('This entry changed. Reopen Record book settings.');rows[index]=next;}else rows.push(next);
   settings.values={...settings.values,records:B().validate(rows)};delete settings.error;host.openModal(settings);document.querySelector(`[data-needs-action="record-edit"][data-entry="${next.id}"]`)?.focus({preventScroll:true});
  }
 }catch(e){if(m&&['needs-settings','record-book-choice'].includes(m.type)){m.error=e.message;host.renderModal();}else host.toast(e.message);}
 return true;
}
function init(value){host=value;document.addEventListener('change',event=>{
 const el=event.target,m=host.getModal();if(m?.type!=='record-book-choice'||!el.matches('[data-record-book-all],[data-record-book-setup]'))return;
 event.stopImmediatePropagation();m.setupsOpen=true;
 if(el.hasAttribute('data-record-book-all'))m.setups=el.checked?null:[];
 else{const ids=new Set(m.setups??window.WorkoutExerciseDetails.choices(D(),m.exerciseId).map(s=>s.key));if(el.checked)ids.add(el.dataset.recordBookSetup);else ids.delete(el.dataset.recordBookSetup);m.setups=[...ids];}
 delete m.error;host.renderModal();
 },true);}
window.WorkoutRecordBookUI={init,render,renderCurrent,settingsButton,settings,settingsValue,modal,click};
})();
