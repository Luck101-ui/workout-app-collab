/* Equipment profiles and immutable per-set setup snapshots. No notes parsing. */
(() => {
'use strict';
const clone=x=>structuredClone(x),uid=()=>crypto.randomUUID();
let api,draft;
const S=window.WorkoutSetupContext;
const units={position:'Numbered position',degrees:'Degrees (°)',cm:'Distance (cm)',letter:'Letter / marking'};
const suggestion=value=>value?{...clone(value),confirmed:false}:null;
function fieldsFor(ex){
 const n=ex.name.toLowerCase();let labels;
 if(/back extension|hyperextension|roman chair/.test(n))labels=[['Bench angle','degrees'],['Pad position','position']];
 else if(/leg extension|leg curl/.test(n))labels=[['Seat position','position'],['Shin pad position','position'],['Starting position','position']];
 else if(/cable/.test(n+' '+ex.category.toLowerCase()))labels=[['Pulley height','position'],['Attachment','letter']];
 else if(/bench|incline|seated/.test(n))labels=[['Backrest angle','degrees'],['Seat position','position']];
 else labels=[];
 return labels.map(([label,unit])=>({id:uid(),label,unit}));
}
function summary(setup){if(!setup)return 'Not recorded';return [...setup.adjustments.map(f=>`${f.label} ${f.value??'—'}${f.unit==='degrees'?'°':f.unit==='cm'?' cm':''}`),setup.equipment_name,S.label(setup)].filter(Boolean).join(' · ');}
// Compare recorded equipment and adjustments, independent of object/key order.
function commonSetup(ex){
 const sets=ex.sets||[];if(!sets.length||sets.some(s=>!s.setup))return null;
 const key=s=>JSON.stringify([S.key(s),S.policy(s),s.equipment_name,s.adjustments.map(f=>[f.id,f.label,f.unit,f.value??null]).sort((a,b)=>a[0].localeCompare(b[0]))]);
 const first=sets[0].setup;if(!sets.every(s=>key(s.setup)===key(first)))return null;
 return {...clone(first),confirmed:sets.every(s=>s.setup.confirmed)};
}
const nameKey=value=>String(value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase();
function matchingEquipment(name,exceptId){return (api.getData().equipment||[]).filter(e=>!e.archived&&e.id!==exceptId&&nameKey(e.name)===nameKey(name));}
function recordedDefault(exerciseId){return api?.getData().exercises?.find(e=>e.id===exerciseId)?.default_setup||null;}
function compatibleValue(fields,field){const exact=fields?.find(f=>f.id===field.id&&f.unit===field.unit);if(exact)return exact.value??null;const matches=(fields||[]).filter(f=>nameKey(f.label)===nameKey(field.label)&&f.unit===field.unit);return matches.length===1?matches[0].value??null:null;}
function defaultSetup(exerciseId){const saved=recordedDefault(exerciseId);if(!saved)return null;const current=profile(saved.equipment_id)||uniqueReplacement(saved);if(!current)return suggestion(saved);const result={...suggestion(saved),equipment_id:current.id,equipment_name:current.name,adjustments:current.adjustments.map(f=>({...clone(f),value:compatibleValue(saved.adjustments,f)}))};if(S.key(saved)!==S.key(result))result.mapping_policy='review';return result;}
function uniqueReplacement(saved){const matches=matchingEquipment(saved?.equipment_name);return matches.length===1?matches[0]:null;}
function duplicateChoices(){if(!draft.editProfile)return '';const matches=matchingEquipment(draft.profile.name,draft.newProfile?null:draft.profile.id);return matches.length?`<p class="sheet-note">This equipment already exists. Reuse its saved adjustment fields:</p>${matches.map(p=>api.button('equipment-reuse','Use '+api.esc(p.name),'secondary full',`data-equipment-id="${api.esc(p.id)}"`)).join('')}`:'';}
function lastSetup(exerciseId,equipmentId){
 for(const s of api.getData().sessions.filter(s=>s.status==='completed'&&s.id!==api.editor()?.entity.id).sort((a,b)=>b.started_at.localeCompare(a.started_at))){
  for(const ex of s.exercises.filter(e=>e.exercise_id===exerciseId)){
   const match=[...ex.sets].reverse().find(s=>s.completed&&s.setup?.confirmed&&(!equipmentId||s.setup.equipment_id===equipmentId));
   if(match)return suggestion(match.setup);
  }
 }return null;
}
function profile(id){if(id==='execution-only')return {id,name:'Technique only',notes:'',archived:false,version:0,adjustments:[]};return api.getData().equipment?.find(e=>e.id===id&&!e.archived);}
function chooseProfile(id){
 const ex=api.exercise(draft.exId),p=profile(id);
 if(p&&draft.mode==='settings'&&!draft.newProfile&&draft.profile?.id===id){draft.query=p.name;draft.searchOpen=false;draft.error='';return;}
 const prior=draft.original,saved=defaultSetup(ex.exercise_id);const previous=prior&&(prior.equipment_id===id||(!profile(prior.equipment_id)&&uniqueReplacement(prior)?.id===id))?prior:saved?.equipment_id===id?saved:lastSetup(ex.exercise_id,id);
 draft.profile=p?clone(p):{id:uid(),name:'',notes:'',archived:false,version:0,adjustments:fieldsFor(ex)};
 draft.values=Object.fromEntries(draft.profile.adjustments.map(f=>[f.id,compatibleValue(previous?.adjustments,f)]));
 draft.execution=clone(previous?.execution||(id==='execution-only'?draft.original?.execution:null)||{style:'unspecified'});draft.mappingPolicy=previous?.mapping_policy||(id==='execution-only'?'default':'review');if(previous&&S.key(previous)!==S.key({equipment_id:draft.profile.id,adjustments:draft.profile.adjustments.map(f=>({...f,value:draft.values[f.id]??null})),execution:draft.execution}))draft.mappingPolicy='review';
 draft.newProfile=!p;draft.editProfile=false;draft.mode=p?'settings':'picker';draft.query=p?p.name:'';draft.searchOpen=!p;draft.error='';
}
function open(exId,setId){
 const ed=api.editor(),ex=api.exercise(exId);if(!ed||ed.readonly||!ex)return;
 const source=(setId?ex.sets.find(s=>s.id===setId)?.setup:commonSetup(ex)||ex.setup)||recordedDefault(ex.exercise_id)||lastSetup(ex.exercise_id);
 draft={exId,setId,original:clone(source),saveDefault:false,mode:'picker',query:'',searchOpen:true,scope:setId?'set':ex.sets.some(s=>s.completed)?'remaining':'all'};
 chooseProfile(profile(source?.equipment_id)?.id||uniqueReplacement(source)?.id||source?.equipment_id);
 // A historical setup is independent of today's profile definition.
 if(source&&ed.entity.status==='completed'){const old=api.getData().equipment?.find(e=>e.id===source.equipment_id);draft.profile={...(old?clone(old):{id:source.equipment_id,name:source.equipment_name,notes:'',archived:true,version:0}),adjustments:source.adjustments.map(({value,...field})=>field)};draft.values=Object.fromEntries(source.adjustments.map(f=>[f.id,f.value]));draft.newProfile=false;draft.editProfile=false;draft.mode='settings';draft.query=draft.profile.name;draft.searchOpen=false;}
 api.openModal({type:'equipment-setup'});
}
function gyms(){return (api.getData().gyms||[]).filter(g=>!g.archived);}
function gymName(p){return gyms().find(g=>g.id===p.gym_id)?.name||'Unassigned gym';}
function equipmentLabel(p){return p.label||p.name;}
function equipmentRows(query,archived=false){
 const q=nameKey(query);
 return (api.getData().equipment||[]).filter(p=>!!p.archived===archived&&(!q||nameKey(p.name+' '+gymName(p)+' '+p.adjustments.map(f=>f.label).join(' ')).includes(q))).sort((a,b)=>gymName(a).localeCompare(gymName(b))||equipmentLabel(a).localeCompare(equipmentLabel(b)));
}
function pickerRows(){
 let last='';
 return equipmentRows(draft.query).map((p,i)=>{const gym=gymName(p),heading=gym!==last?`<div class="equipment-group">${api.esc(gym)}</div>`:'';last=gym;
  return heading+api.button('equipment-reuse',`<strong>${api.esc(equipmentLabel(p))}</strong><span>${api.esc(p.adjustments.map(f=>f.label).join(' · ')||'No adjustable components')}</span>`,'equipment-option',`id="equipment-option-${i}" role="option" aria-selected="${!draft.newProfile&&draft.profile.id===p.id}" data-equipment-id="${api.esc(p.id)}"`);
 }).join('')||'<p class="sheet-note equipment-empty">No matching equipment.</p>';
}
// A library edit changes the equipment definition, never a saved setup snapshot.
let libraryQuery='',showArchived=false;
function libraryRows(){
 const {esc,button}=api;
 let last='';
 const rows=equipmentRows(libraryQuery,showArchived);
 if(!rows.length)return '<p class="sheet-note">'+(libraryQuery?'No matching equipment.':showArchived?'No archived equipment.':'Add a machine or bench to save its adjustable components.')+'</p>';
 return rows.map(p=>{
  const gym=gymName(p),heading=gym===last?'':'<h3 class="equipment-group">'+esc(gym)+'</h3>';last=gym;
  const fields=p.adjustments.map(f=>f.label).join(' · ')||'No adjustable components';
  const label=esc(equipmentLabel(p));
  return heading+button(showArchived?'equipment-restore':'equipment-manage',
   `<strong>${label}</strong><span>${esc(fields)}</span>`,'equipment-option',
   `data-equipment-id="${esc(p.id)}" aria-label="${showArchived?'Restore':'Edit'} ${label}, ${esc(gym)}"`);
 }).join('');
}
function workspace(){
 const {esc,button}=api;
 return `<section class="setups-workspace" aria-label="Setups">
  <div class="row"><h2 class="grow">Equipment</h2>${button('equipment-manage','Add equipment','text-button')}</div>
  <p class="sheet-note">Save the adjustable parts of each machine here. Record your positions during a workout.</p>
  <div class="search">${api.icon('search')}<input type="search" data-library-equipment aria-label="Search equipment" placeholder="Search equipment, gyms or parts" value="${esc(libraryQuery)}"></div>
  <div class="segmented">${[['active','Active'],['archived','Archived']].map(([key,label])=>button('equipment-list',label,showArchived===(key==='archived')?'selected':'',`data-list="${key}" aria-pressed="${showArchived===(key==='archived')}"`)).join('')}</div>
  ${showArchived?'<p class="sheet-note">Tap a machine to restore it to the workout picker.</p>':''}
  <div class="equipment-results" aria-live="polite">${libraryRows()}</div>
 </section>`;
}
function manageProfile(id){
 const current=id&&profile(id);
 if(id&&!current)return;
 draft={library:true,mode:'profile',editProfile:true,newProfile:!current,values:{},error:'',
  profile:current?{...clone(current),label:equipmentLabel(current)}:{id:uid(),name:'',label:'',gym_id:null,notes:'',archived:false,version:0,adjustments:[]},
  gymText:current?gyms().find(g=>g.id===current.gym_id)?.name||'':gyms().length===1?gyms()[0].name:''};
 api.openModal({type:'equipment-setup'});
}
async function archiveProfile(id,archived){
 const item=api.getData().equipment?.find(p=>p.id===id);
 if(!item||!!item.archived===archived)return;
 if(!archived&&matchingEquipment(item.name,id).length)throw Error('A machine with this name is already active at this gym.');
 await api.save('equipment',{...clone(item),archived});
 if(archived)api.close();
 api.render();
}
function pickerMarkup(){return `<div class="field equipment-picker"><label class="sr-only" for="equipment-search">Equipment</label><input id="equipment-search" type="search" role="combobox" aria-label="Search equipment" aria-autocomplete="list" aria-controls="equipment-results" aria-expanded="${draft.searchOpen}" autocomplete="off" placeholder="Search by gym or equipment…" value="${api.esc(draft.query)}" data-equipment-search><div class="equipment-picker-results" ${draft.searchOpen?'':'hidden'}><div id="equipment-results" class="equipment-results" role="listbox" aria-label="Saved equipment">${pickerRows()}</div><div class="equipment-picker-actions">${api.button('equipment-reuse','Variation without equipment settings','text-button full','data-equipment-id="execution-only"')}${api.button('equipment-new','Add new equipment','secondary full')}</div></div></div>`;}
function showPicker(){
 document.querySelector('.equipment-picker-results').hidden=false;
 document.querySelector('.equipment-settings').hidden=true;
 document.querySelector('#equipment-results').innerHTML=pickerRows();
 document.querySelector('.equipment-setup-sheet .sheet-content').scrollTop=0;
}

function beginProfile(isNew){draft.settingsBackup={profile:clone(draft.profile),values:clone(draft.values),newProfile:draft.newProfile,mode:draft.mode};draft.error='';draft.mode='profile';draft.editProfile=true;
 if(isNew){const ex=api.exercise(draft.exId);draft.profile={id:uid(),name:'',label:draft.query.trim(),gym_id:null,notes:'',archived:false,version:0,adjustments:fieldsFor(ex)};draft.values={};draft.newProfile=true;const queryGym=gyms().find(g=>nameKey(draft.query).startsWith(nameKey(g.name)+' • ')||nameKey(draft.query).startsWith(nameKey(g.name)+' · '));draft.gymText=queryGym?.name||(gyms().length===1?gyms()[0].name:'');if(queryGym)draft.profile.label=draft.query.split(/[•·]/).slice(1).join(' · ').trim();}
 else{const current=profile(draft.profile.id);if(current)draft.profile=clone(current);draft.profile.label=equipmentLabel(draft.profile);draft.gymText=gyms().find(g=>g.id===draft.profile.gym_id)?.name||'';}
 api.renderModal();}
function profileMarkup(){const {esc,button,sheet}=api,p=draft.profile;return sheet(draft.newProfile?'Add equipment':'Edit equipment',`<form id="equipment-profile-form">${draft.error?`<p class="notice" role="alert">${esc(draft.error)}</p>`:''}<label class="field">Gym<input data-equipment-gym value="${esc(draft.gymText)}" maxlength="160" required placeholder="e.g. Revo Innaloo" autocomplete="off"></label><div class="equipment-gym-options">${gyms().map(g=>button('equipment-gym',esc(g.name),'text-button',`data-gym-id="${esc(g.id)}"`)).join('')}</div><label class="field">Equipment name<input data-equipment-label value="${esc(p.label||'')}" maxlength="160" required placeholder="e.g. Adjustable Bench · Station 2"></label><p class="sheet-note">Use a distinct name for different machines at the same gym.</p><h3>Adjustable components</h3><p class="sheet-note">These fields are saved with the equipment and reused for every exercise. Enter positions during a workout.</p>${p.adjustments.map((f,i)=>`<div class="setup-adjustment"><label class="field">Component name<input data-setup-label="${i}" value="${esc(f.label)}" maxlength="80" required placeholder="e.g. Backrest position"></label><label class="field">Input type<select data-setup-unit="${i}">${Object.entries(units).map(([k,v])=>`<option value="${k}" ${k===f.unit?'selected':''}>${v}</option>`).join('')}</select></label><button type="button" class="text-button" data-setup-remove="${i}">Remove component</button></div>`).join('')}${button('equipment-add-component','Add adjustable component','secondary full')}<div class="equipment-profile-actions">${button('equipment-profile-cancel','Cancel','text-button')}<button class="primary" type="submit" ${draft.saving?'disabled':''}>${draft.saving?'Saving…':'Save equipment'}</button></div></form>${draft.library&&!draft.newProfile?button('equipment-archive','Archive equipment','text-button red full'):''}`,'',true);}
async function saveProfile(){if(draft.saving)return;const p=clone(draft.profile),gymText=draft.gymText.trim(),label=(p.label||'').trim();if(!gymText||!label)throw Error('Enter a gym and equipment name.');
 const existingGym=gyms().find(g=>nameKey(g.name)===nameKey(gymText));const name=(existingGym?.name||gymText)+' • '+label;
 const duplicate=(api.getData().equipment||[]).find(e=>!e.archived&&e.id!==p.id&&(nameKey(e.name)===nameKey(name)||(existingGym&&e.gym_id===existingGym.id&&nameKey(e.label||e.name)===nameKey(label))));if(duplicate)throw Error('This equipment already exists. Cancel and select it in Search equipment.');
 const seen=new Set();for(const f of p.adjustments){f.label=f.label.trim();if(!f.label||nameKey(f.label)==='adjustment')throw Error('Give each component a specific name, such as Backrest position.');if(seen.has(nameKey(f.label)))throw Error('Each component needs a distinct name.');seen.add(nameKey(f.label));}
 draft.saving=true;try{const gym=existingGym||await api.save('gym',{id:uid(),name:gymText,notes:'',archived:false,version:0});p.gym_id=gym.id;p.label=label;p.name=name;const saved=await api.save('equipment',p);
 if(draft.library){libraryQuery='';showArchived=false;api.close();api.render();return;}
 draft.profile=clone(saved);draft.newProfile=false;draft.editProfile=false;draft.mode='settings';draft.query=saved.name;draft.searchOpen=false;draft.error='';draft.values=Object.fromEntries(saved.adjustments.map(f=>[f.id,draft.values[f.id]??null]));draft.settingsBackup=null;resetPolicy();api.renderModal();}finally{draft.saving=false;}}
// Reuse explicit snapshots across exercises, scoped to stable equipment/component IDs.
function previousValues(equipmentId,field,exerciseId){
 if(!exerciseId)return [];
 const data=api.getData(),values=new Map();
 const add=setup=>{if(setup?.equipment_id!==equipmentId)return;for(const f of setup.adjustments||[]){if(f.id!==field.id||f.unit!==field.unit||f.value==null)continue;const value=typeof f.value==='string'?f.value.trim():f.value;if(value==='')continue;const key=nameKey(value);if(!values.has(key))values.set(key,value);}};
 for(const ex of data.exercises||[])if(ex.id===exerciseId)add(ex.default_setup);
 for(const entity of [...(data.sessions||[]).filter(s=>s.status!=='discarded'),...(data.templates||[]).filter(t=>!t.archived),api.editor()?.entity].filter(Boolean))for(const ex of entity.exercises||[]){if(ex.exercise_id!==exerciseId)continue;add(ex.setup);for(const set of ex.sets||[])add(set.setup);}
 return [...values.values()].sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true,sensitivity:'base'}));
}
function previousMarkup(field,index){const values=previousValues(draft.profile.id,field,api.exercise(draft.exId).exercise_id);return values.length?`<label class="field setup-previous">Previously used for this exercise · ${api.esc(field.label)}<select data-setup-previous="${index}"><option value="">Choose a previous value…</option>${values.map((value,i)=>`<option value="${i}">${api.esc(value)}</option>`).join('')}</select></label>`:'';}
function resetPolicy(){draft.mappingPolicy='review';const el=document.querySelector('[data-setup-mapping-policy]');if(el)el.value='review';}
function executionMarkup(){
 const ex=api.exercise(draft.exId),back=/back extension|hyperextension|roman chair/i.test(ex.name),style=draft.execution.style;
 const styles={unspecified:'Not specified',...((back||['hip_hinge','spinal_extension'].includes(style))?{hip_hinge:'Hip hinge',spinal_extension:'Spinal extension'}:{}),...(/\bdip\b/i.test(ex.name)?{chest_emphasis:'Chest emphasis',triceps_emphasis:'Triceps emphasis'}:{}),custom:'Describe execution'};
 const selectedStyle=styles.chest_emphasis&&style==='custom'&&draft.execution.label==='Chest emphasis'?'chest_emphasis':styles.triceps_emphasis&&style==='custom'&&draft.execution.label==='Triceps emphasis'?'triceps_emphasis':style;
 return `<label class="field">Variation · optional<select data-setup-execution>${Object.entries(styles).map(([key,label])=>`<option value="${key}" ${key===selectedStyle?'selected':''}>${label}</option>`).join('')}</select></label>${selectedStyle==='custom'?`<label class="field">Execution description<input data-setup-execution-label value="${api.esc(draft.execution.label||'')}" maxlength="160" required placeholder="e.g. Elbows tucked, pull toward hips"></label>`:''}<details class="setup-mapping-advanced"><summary>Advanced · muscle mapping</summary>${api.button('setup-reuse-muscles','Use the exercise’s usual muscle mapping','text-button full')}<label class="field">Muscle mapping<select data-setup-mapping-policy><option value="review" ${draft.mappingPolicy==='review'?'selected':''}>Review both levels for this setup</option><option value="anatomy" ${draft.mappingPolicy==='anatomy'?'selected':''}>Keep default groups; review anatomy</option><option value="default" ${draft.mappingPolicy==='default'?'selected':''}>Use exercise default for both levels</option></select></label><p class="sheet-note">A reviewed mapping for this exact setup takes priority. Use the default only when its assumptions still apply. Emphasis labels preserve your technique; they do not multiply muscle credit.</p></details>`;
}
function markup(){
 if(!draft)return '';if(draft.mode==='profile')return profileMarkup();const {esc,button,sheet}=api,ed=api.editor(),p=draft.profile;
 const selected=!draft.newProfile&&draft.mode==='settings';return sheet(p?.id==='execution-only'?'Exercise variation':'Equipment setup',`<form id="equipment-setup-form">${draft.error?`<p class="notice" role="alert">${esc(draft.error)}</p>`:''}${pickerMarkup()}<div class="equipment-settings" ${draft.searchOpen?'hidden':''}>${selected?`<div class="equipment-selected">${p.id==='execution-only'?'':`<strong>${esc(p.name)}</strong>`}${p.id==='execution-only'?'':button('equipment-customize','Edit equipment','text-button')}</div>${p.id==='execution-only'?'':'<p class="sheet-note">Saved components · enter settings for this exercise</p>'}${draft.original&&draft.original.adjustments.some(f=>!p.adjustments.some(x=>x.id===f.id&&x.unit===f.unit))?`<p class="notice">Previously recorded: ${esc(summary(draft.original))}. Unmatched values have not been assigned to the current fields.</p>`:''}${p.adjustments.map((f,i)=>`<label class="field">${esc(f.label)}${f.unit==='degrees'?' (°)':f.unit==='cm'?' (cm)':''}<input data-setup-value="${i}" type="${f.unit==='letter'?'text':'number'}" ${f.unit==='letter'?'maxlength="40"':`min="0" max="${f.unit==='degrees'?360:10000}" step="${f.unit==='position'?1:'any'}" inputmode="decimal"`} value="${esc(draft.values[f.id]??'')}" placeholder="Unknown / optional"></label>${previousMarkup(f,i)}`).join('')||(p.id==='execution-only'?'':'<p class="sheet-note">This equipment has no adjustable components.</p>')}${executionMarkup()}${draft.setId?'<p class="sheet-note">Applies to this set only.</p>':`<label class="field">Apply to<select data-setup-scope><option value="remaining" ${draft.scope==='remaining'?'selected':''}>Uncompleted and future sets</option><option value="all" ${draft.scope==='all'?'selected':''}>All existing and future sets</option></select></label>`}<label class="setup-default-choice"><input type="checkbox" data-setup-default ${draft.saveDefault?'checked':''}> Save as default for this exercise</label>${recordedDefault(api.exercise(draft.exId).exercise_id)?button('equipment-clear-default','Remove saved default','text-button'):''}<button type="submit" class="primary full">${ed.kind==='template'?'Save suggested setup':'Use this setup'}</button>${p.id==='execution-only'?'':'<p class="sheet-note">Blank settings stay unknown. Equipment is shared. Positions and saved defaults belong to this exercise only.</p>'}`:''}</div></form>`,'',true,'','equipment-setup-sheet');
}
function card(ex,readonly,isTemplate){const {esc,button}=api,common=commonSetup(ex),setup=common||ex.setup,mixed=!common&&(ex.sets||[]).some(s=>s.setup);
 const label=mixed?'Set setups vary':setup?[(setup.context_only?'':setup.equipment_name),S.label(setup),...setup.adjustments.map(f=>`${f.label} ${f.value??'—'}${f.unit==='degrees'?'°':f.unit==='cm'?' cm':''}`)].filter(Boolean).join(' · '):'Not recorded';
 const library=api.getData?.().exercises?.find(e=>e.id===ex.exercise_id),status=library&&window.WorkoutMapping?.setupStatus(library,setup),estimated=library&&window.WorkoutMuscleAccounting?.resolve(ex,{setup},new Map([[library.id,library]]),window.WorkoutMapping,{defaults:window.WorkoutBasicAnalyticsUI?.libraryDefaults()!==false}).estimated,review=!estimated&&!readonly&&!isTemplate&&status&&(status.includes('needs review')||status==='Map muscles');
 return `<div class="equipment-setup-summary setup-compact">${button('setup-overview',`<span class="setup-row-label">Setup<span class="setup-summary-line"> · ${esc(label)}</span></span>${setup&&!setup.confirmed?'<span class="setup-status">Suggested</span>':''}${review?'<span class="setup-review-dot" role="img" aria-label="Muscle mapping needs review" title="Muscle mapping needs review"></span>':''}<span aria-hidden="true">›</span>`,'setup-overview-row',`data-ex-id="${esc(ex.id)}" aria-label="View setup: ${esc(label)}${review?'. Muscle mapping needs review':''}"`)}${!readonly&&setup&&!setup.confirmed&&!isTemplate?button('equipment-confirm','Use setup','setup-confirm-compact',`data-ex-id="${esc(ex.id)}"`):''}</div>`;
}
function setMarkup(){return '';}
async function save(){
 if(!window.WorkoutSetupApplication.exerciseSetupsEnabled())return;
 if(draft.newProfile||draft.mode!=='settings')throw Error('Select or save equipment first.');
 const ed=api.editor(),ex=api.exercise(draft.exId),p=clone(draft.profile);
 if(!p.name.trim())throw new Error('Give this equipment a name');
 if(draft.editProfile&&matchingEquipment(p.name,draft.newProfile?null:p.id).length)throw new Error('This equipment already exists. Choose Use existing equipment above instead of creating another profile.');
 for(const f of p.adjustments){f.label=f.label.trim();if(!f.label)throw new Error('Give each adjustment a name');if(typeof draft.values[f.id]==='string'){draft.values[f.id]=draft.values[f.id].trim()||null;}}
 const execution=clone(draft.execution);if(execution.style==='custom'){execution.label=(execution.label||'').trim();if(!execution.label)throw Error('Describe this execution.');}else delete execution.label;
 const setup={equipment_id:p.id,equipment_name:p.name.trim(),confirmed:ed.kind!=='template',adjustments:p.adjustments.map(f=>({...f,value:draft.values[f.id]??null})),execution,mapping_policy:draft.mappingPolicy,...(p.id==='execution-only'?{context_only:true}:{})};
 // Save a shared profile only when explicitly creating/customizing it. Historical
 // values and fields otherwise never overwrite the current equipment definition.
 if(draft.editProfile){p.name=p.name.trim();await api.save('equipment',p);draft.profile=clone(api.getData().equipment.find(e=>e.id===p.id));draft.newProfile=false;draft.editProfile=false;}
 if(draft.saveDefault){const library=api.getData().exercises.find(e=>e.id===ex.exercise_id);if(library)await api.save('exercise',{...clone(library),default_setup:suggestion(setup)});}
 if(draft.setId){ex.sets.find(s=>s.id===draft.setId).setup=clone(setup);}
 else{ex.setup=clone(setup);for(const set of ex.sets)if(draft.scope==='all'||!set.completed)set.setup=clone(setup);}
 await api.persist();api.close();api.render();draft=null;
}
function init(context){api=context;}
async function handleAction(action,d){
 if((action.startsWith('equipment-')||['setup-overview','setup-use-confirm','setup-reuse-muscles'].includes(action))&&!window.WorkoutSetupApplication.exerciseSetupsEnabled())return true;
 if(action==='equipment-manage'){manageProfile(d.equipmentId);return true;}
 if(action==='equipment-list'){showArchived=d.list==='archived';api.render();return true;}
 if(action==='equipment-archive'&&draft?.library&&!draft.saving){await archiveProfile(draft.profile.id,true);return true;}
 if(action==='equipment-restore'){await archiveProfile(d.equipmentId,false);return true;}
 if(action==='equipment-profile-cancel'&&draft?.library){api.close();return true;}
 if(action==='setup-reuse-muscles'){draft.mappingPolicy='default';api.renderModal();return true;}if(action==='equipment-reuse'){chooseProfile(d.equipmentId);draft.selecting=true;try{api.renderModal();}finally{draft.selecting=false;}document.querySelector('.equipment-settings input,.equipment-settings select')?.focus({preventScroll:true});return true;}if(action==='equipment-new'){beginProfile(true);return true;}if(action==='equipment-gym'){draft.gymText=gyms().find(g=>g.id===d.gymId)?.name||'';api.renderModal();return true;}if(action==='equipment-profile-cancel'){Object.assign(draft,draft.settingsBackup||{});draft.editProfile=false;draft.query=draft.newProfile?'':draft.profile.name;draft.searchOpen=draft.newProfile;draft.error='';api.renderModal();return true;}if(action==='equipment-add-component'){if(draft.profile.adjustments.length<20)draft.profile.adjustments.push({id:uid(),label:'',unit:'position'});api.renderModal();return true;}if(action==='equipment-clear-default'){const ex=api.exercise(draft.exId),library=api.getData().exercises.find(e=>e.id===ex.exercise_id);if(library)await api.save('exercise',{...clone(library),default_setup:null});draft.saveDefault=false;api.renderModal();return true;}if(action==='equipment-confirm'){const ex=api.exercise(d.exId);if(!ex||api.editor().readonly)return true;ex.setup={...clone(commonSetup(ex)||ex.setup),confirmed:true};for(const set of ex.sets)if(!set.completed)set.setup=clone(ex.setup);await api.persist();api.render();return true;}if(action==='equipment-setup'){open(d.exId,d.setId);return true;}if(action==='equipment-customize'){beginProfile(false);return true;}return false;}
function durationEnd(started,minutes,now=Date.now()){
 const amount=Number(minutes),start=Date.parse(started);if(String(minutes).trim()===''||!Number.isFinite(amount)||amount<=0||!Number.isFinite(start))throw new Error('Enter a duration greater than zero');
 const end=start+Math.round(amount*60)*1000;if(end>now)throw new Error('Duration cannot put the finish time in the future');return new Date(end).toISOString();
}
document.addEventListener('input',event=>{const el=event.target;
 if(el.hasAttribute('data-library-equipment')){
  libraryQuery=el.value;el.closest('.setups-workspace').querySelector('.equipment-results').innerHTML=libraryRows();return;
 }
 if(!draft)return;
 if(el.hasAttribute('data-equipment-search')){draft.query=el.value;draft.searchOpen=true;draft.activeOption=-1;el.setAttribute('aria-expanded','true');el.removeAttribute('aria-activedescendant');showPicker();}
 if(el.hasAttribute('data-equipment-gym'))draft.gymText=el.value;
 if(el.hasAttribute('data-equipment-label'))draft.profile.label=el.value;
 if(el.hasAttribute('data-setup-name')){draft.profile.name=el.value;const choices=document.querySelector('#equipment-duplicate-choices');if(choices)choices.innerHTML=duplicateChoices();}
 if(el.hasAttribute('data-setup-label'))draft.profile.adjustments[Number(el.dataset.setupLabel)].label=el.value;
 if(el.hasAttribute('data-setup-execution-label')){draft.execution.label=el.value;resetPolicy();}
 if(el.hasAttribute('data-setup-value')){resetPolicy();const f=draft.profile.adjustments[Number(el.dataset.setupValue)];draft.values[f.id]=el.value===''?null:f.unit==='letter'?el.value:Number(el.value);}
});
document.addEventListener('change',event=>{const el=event.target;if(!draft)return;
 if(el.hasAttribute('data-setup-previous')&&el.value!==''){const index=Number(el.dataset.setupPrevious),field=draft.profile.adjustments[index],value=previousValues(draft.profile.id,field,api.exercise(draft.exId).exercise_id)[Number(el.value)];if(value!==undefined){resetPolicy();draft.values[field.id]=value;document.querySelector(`[data-setup-value="${index}"]`).value=String(value);}el.value='';}
 if(el.hasAttribute('data-setup-execution')){const label={chest_emphasis:'Chest emphasis',triceps_emphasis:'Triceps emphasis'}[el.value];draft.execution=label?{style:'custom',label}:{style:el.value};resetPolicy();if(label)draft.mappingPolicy='default';api.renderModal();}
 if(el.hasAttribute('data-setup-mapping-policy'))draft.mappingPolicy=el.value;
 if(el.hasAttribute('data-setup-default'))draft.saveDefault=el.checked;
 if(el.hasAttribute('data-setup-equipment')){chooseProfile(el.value);api.renderModal();}
 if(el.hasAttribute('data-setup-unit')){const f=draft.profile.adjustments[Number(el.dataset.setupUnit)];delete draft.values[f.id];f.id=uid();f.unit=el.value;api.renderModal();}
 if(el.hasAttribute('data-setup-scope'))draft.scope=el.value;
});
document.addEventListener('click',event=>{const el=event.target.closest('[data-setup-add],[data-setup-remove]');if(!el||!draft)return;event.preventDefault();
 if(el.hasAttribute('data-setup-add')){if(draft.profile.adjustments.length>=20)return;draft.profile.adjustments.push({id:uid(),label:'Adjustment',unit:'position'});}
 else draft.profile.adjustments.splice(Number(el.dataset.setupRemove),1);api.renderModal();
});
document.addEventListener('focusin',event=>{if(!draft||draft.selecting||!event.target.matches?.('[data-equipment-search]'))return;if(!draft.searchOpen){draft.searchOpen=true;draft.query='';event.target.value='';event.target.setAttribute('aria-expanded','true');showPicker();}});
document.addEventListener('keydown',event=>{if(!event.target.matches?.('[data-equipment-search]'))return;const rows=[...document.querySelectorAll('#equipment-results [role="option"]')];if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();if(!rows.length)return;draft.activeOption=Math.max(0,Math.min(rows.length-1,(draft.activeOption??-1)+(event.key==='ArrowDown'?1:-1)));const row=rows[draft.activeOption];event.target.setAttribute('aria-activedescendant',row.id);rows.forEach(r=>r.classList.toggle('keyboard-active',r===row));row.scrollIntoView({block:'nearest'});}else if(event.key==='Enter'){event.preventDefault();event.stopImmediatePropagation();(rows[draft.activeOption??-1]||rows[0])?.click();}},true);
document.addEventListener('submit',event=>{if(event.target.id!=='equipment-profile-form')return;event.preventDefault();event.stopImmediatePropagation();saveProfile().catch(error=>{draft.saving=false;draft.error=error.message;api.renderModal();});},true);
window.WorkoutSetup={init,workspace,markup,card,setMarkup,save,handleAction,suggestion,summary,commonSetup,defaultSetup,lastSetup,fieldsFor,durationEnd,previousValues};
})();
