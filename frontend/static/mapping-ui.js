/* One review workflow, shared by Settings, workouts and the 3D viewer. */
(() => {
'use strict';
const M=window.WorkoutMapping,clone=x=>structuredClone(x);
let api,undo=null;
const esc=x=>api.esc(x),b=(...args)=>api.button(...args),getExercise=id=>api.getData().exercises.find(e=>e.id===id);
function init(context){api=context;}
function prefs(){try{return JSON.parse(localStorage.getItem('workout.mappingView'))||{};}catch{return {};}}
const page={type:'mapping-home',workspace:true,tab:'all',reviewLayer:'groups',query:'',mine:true};
// Keep draft edits with the open exercise detail and its selected equipment setup.
const aboutReviews=new WeakMap();
const withSetups=()=>window.WorkoutSetupApplication.exerciseSetupsEnabled();
function selectedAboutSetup(detail,e){
 if(!withSetups())return null;
 return detail.aboutSetup===undefined?e.default_setup||null:detail.aboutSetup;
}
function current(){
 const modal=api.getModal();
 if(modal?.type==='detail'&&modal.tab==='about'&&api.enabled()){
  const drafts=aboutReviews.get(modal),exercise=getExercise(modal.id);
  if(drafts&&exercise)return drafts.get(M.setupKey(selectedAboutSetup(modal,exercise)))||modal;
 }
 return modal||(document.querySelector('[data-mapping-page]')?page:null);
}
function redrawReview(){
 const active=document.activeElement,widget=active?.closest('[data-inline-mapping]');
 const scroll=widget?.closest('.sheet-content')?.scrollTop;
 const focusKeys=widget?Object.entries(active.dataset):[];
 api.renderModal();
 if(scroll===undefined)return;
 const next=document.querySelector('[data-inline-mapping]');
 const content=next?.closest('.sheet-content');
 if(content)content.scrollTop=scroll;
 if(focusKeys.length){
  const selector=focusKeys.map(([key,value])=>'[data-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+'="'+CSS.escape(value)+'"]').join('');
  next?.querySelector(selector)?.focus({preventScroll:true});
 }
}
function refreshHome(m){if(m.workspace)api.render();else redrawReview();}
function workspace(){return landing(page);}
function showHome(modal){
 if(modal?.workspace){Object.assign(page,modal);api.closePageOverlay();api.render();}
 else api.openModal(modal);
}
function knownSetups(e){
 if(!withSetups())return [];
 const found=new Map(),add=s=>{if(s)found.set(M.setupKey(s),clone(s));};add(e.default_setup);for(const s of e.setup_mappings||[])add(s.setup);
 for(const list of ['sessions','templates','plans'])for(const record of api.getData()[list]||[])for(const ex of record.exercises||[])if(ex.exercise_id===e.id){add(ex.setup);for(const set of ex.sets||[])add(set.setup);}
 for(const row of M.rows([e],api.getData().sessions,'all'))add(row.setup);
 const ed=api.getEditor();for(const ex of ed?.entity.exercises||[])if(ex.exercise_id===e.id){add(ex.setup);for(const set of ex.sets||[])add(set.setup);}return [...found.values()];
}
const setupLabel=s=>s?window.WorkoutSetup.summary(s):'Exercise default';
function openHome(returnTo=api.getModal(),onlyIds=null){if(!api.enabled()){api.toast('Enable Muscle Mapping in Features.');return;}api.openModal({type:'mapping-home',tab:'pending',mine:false,query:'',reviewLayer:'groups',returnTo,onlyIds});}
function reviewState(record,layer){if(layer!=='anatomy')return M.status(record);const a=record.muscle_attribution;if(a?.anatomy_review)return 'deferred';if(a?.mapping_version===2)return a.anatomy?.status==='reviewed'?'mapped':'pending';return M.reviewed(a)?'mapped':'pending';}
function reviewAccepted(record,layer){return layer==='anatomy'?(record.muscle_attribution?.mapping_version===2?record.muscle_attribution.anatomy?.status==='reviewed':M.reviewed(record.muscle_attribution)):M.reviewed(record.muscle_attribution);}
function homeRows(m,data=api.getData()){
 const source=m.mine?M.myRows:M.rows;
 const includeSetups=withSetups();
 return source(data.exercises,data.sessions,'all',m.query,m.onlyIds).filter(r=>includeSetups||!r.setup)
  .map(r=>({...r,status:reviewState(r.record,m.reviewLayer)}))
  .filter(r=>m.tab==='all'||r.status===m.tab);
}
function scopePicker(m){
 return `<select data-mapping-library aria-label="Exercise library"><option value="mine" ${m.mine?'selected':''}>My exercises</option><option value="all" ${m.mine?'':'selected'}>Full library</option></select>`;
}
function search(m){
 return `<label class="search mapping-find">${api.icon('search')}<input type="search" data-mapping-search aria-label="Search exercises" value="${esc(m.query)}" placeholder="Search exercises" autocomplete="off" data-focus="mapping-query"></label>`;
}
function personalRows(m,data){
 const source=m.mine?M.myRows:M.rows;
 return source(data.exercises,data.sessions,'all').filter(r=>!r.setup||withSetups())
  .map(r=>({...r,...M.personalisation(r.e,r.record.muscle_attribution)}));
}
function visibleRows(m,rows){
 const query=m.query.trim().toLocaleLowerCase();
 return rows.filter(r=>(m.tab==='all'||(m.tab==='custom'?r.custom:r.available&&!r.custom))&&r.e.name.toLocaleLowerCase().includes(query));
}
function listRow(r,detail,tag=''){
 const setup=withSetups()&&r.setup?`<span class="exercise-meta">${esc(setupLabel(r.setup))}</span>`:'';
 const name=api.libraryExerciseName(r.e);
 const content=`<span class="grow"><strong>${name}</strong>${setup}<span class="exercise-meta">${esc(detail)}</span></span>${tag}${api.icon('chevron')}`;
 const attrs=`data-id="${esc(r.e.id)}" data-setup-key="${esc(M.setupKey(r.setup))}"`;
 return `<div class="row">${b('mapping-open',content,'exercise-row mapping-list-row',attrs)}</div>`;
}
function contributionLabel(r){
 const groups=r.contributions.filter(x=>x.volume!=='none').sort((a,b)=>Number(a.volume==='indirect')-Number(b.volume==='indirect'));
 const labels=groups.slice(0,3).map(x=>(M.groupFor(x.target_id)?.label||M.portionLabel(x.target_id))+(x.volume==='indirect'?' (indirect)':''));
 if(groups.length>3)labels.push('+'+(groups.length-3));
 const detail=labels.join(' · ')||(r.available?'No direct or indirect groups':'No library mapping');
 return detail;
}
function personalRow(r,tab){
 const tag=r.custom?'<small class="mapping-custom">Custom</small>':r.available&&tab!=='default'?'<small>Default</small>':'';
 return listRow(r,contributionLabel(r),tag);
}
function landing(m){
 const all=personalRows(m,api.getData()),rows=visibleRows(m,all),count=all.filter(r=>r.custom).length;
 const heading=count?count+' custom mapping'+(count===1?'':'s'):'Muscle mappings';
 const hint=count?'Your edits take priority over library defaults.':'Tap an exercise to personalise its mapping.';
 const stamp='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 5a10 10 0 0 1 14 0M2 12a10 10 0 0 1 1-4m18 0a10 10 0 0 1 1 5M4 17c2-2 1-5 2-7a6.5 6.5 0 0 1 12.5 2c0 3 1 5 2 6M7 20c2-3 2-5 2-8a3 3 0 0 1 6 0q0 6 3 9m-6-9q0 6-2 10m3-4 1.5 4"/></svg>';
 const tabs=[['all','All'],['custom','Custom'],['default','Default']].map(([key,label])=>b('mapping-tab',label,m.tab===key?'selected':'',`data-tab="${key}" aria-pressed="${m.tab===key}"`)).join('');
 const empty=m.mine&&!all.length?'Exercises appear here after you finish a workout with completed sets.':m.query?'No matching exercises.':m.tab==='custom'?'No custom mappings in this view.':'No exercises in this view.';
 return `<section data-mapping-page>
  <div class="filters exercise-library-quick-filters mapping-home-actions">${scopePicker(m)}${b('mapping-volume',api.icon('bars')+' Training volume','text-button')}</div>
  <div class="mapping-summary">${stamp}<div><strong>${heading}</strong><small>${hint}</small></div></div>
  ${search(m)}<div class="segmented" role="group" aria-label="Mapping type">${tabs}</div>
  <div class="mapping-list library-group">${rows.map(r=>personalRow(r,m.tab)).join('')||`<p class="empty compact">${empty}</p>${m.mine?b('mapping-library','Browse full library','text-button full'):''}`}</div>
 </section>`;
}
function menu(){
 const body=`<div class="action-list">${b('mapping-review',api.icon('check')+'<span>Review mappings</span>','')}${b('mapping-rules',api.icon('settings')+'<span>Mapping rules</span>','')}</div>`;
 return window.WorkoutUI.sheet({title:'Mapping options',body,variant:'quick',className:'mapping-options',headingHidden:true});
}
// Resume only a matching queue in this profile. Never persist unsaved edits here.
function remember(m,row){
 if(!m?.queue)return;
 const review={mine:m.mine,tab:m.tab,reviewLayer:m.reviewLayer};
 if(row)review.cursor={id:row.id,setupKey:M.setupKey(row.setup),query:m.query};
 try{localStorage.setItem('workout.mappingView',JSON.stringify({...prefs(),review}));}catch{}
}
function openQueue(){
 const saved=prefs()?.review||{};
 api.openModal({type:'mapping-home',queue:true,returnTo:page,query:typeof saved.cursor?.query==='string'?saved.cursor.query:'',mine:saved.mine!==false,
  reviewLayer:saved.reviewLayer==='anatomy'?'anatomy':'groups',
  tab:['pending','deferred','mapped'].includes(saved.tab)?saved.tab:'pending',
  restoreSelector:'[data-action="mapping-menu"]'});
}
function resumeIndex(m,rows){
 const saved=prefs()?.review;
 if(!m.queue||!saved?.cursor||saved.mine!==m.mine||saved.tab!==m.tab||saved.reviewLayer!==m.reviewLayer)return -1;
 return rows.findIndex(r=>r.e.id===saved.cursor.id&&M.setupKey(r.setup)===saved.cursor.setupKey);
}
function home(m){
 const data=api.getData(),all=homeRows({...m,tab:'all',query:''},data);
 const rows=all.filter(r=>r.status===m.tab&&r.e.name.toLocaleLowerCase().includes(m.query.trim().toLocaleLowerCase()));
 const counts=Object.fromEntries(['pending','deferred','mapped'].map(key=>[key,all.filter(r=>r.status===key).length]));
 const tabs=[['pending','To review'],['deferred','Deferred'],['mapped','Reviewed']].map(([key,label])=>b('mapping-tab',`${label}<span>${counts[key]}</span>`,key===m.tab?'selected':'',`data-tab="${key}" aria-pressed="${m.tab===key}"`)).join('');
 const next=resumeIndex(m,rows)>=0?'Resume review':m.tab==='deferred'?'Review deferred':m.tab==='mapped'?'Revisit reviewed':'Review next';
 const body=`<div class="filters exercise-library-quick-filters mapping-home-actions">${scopePicker(m)}<select data-mapping-level aria-label="Review level"><option value="groups" ${m.reviewLayer!=='anatomy'?'selected':''}>Muscle groups</option><option value="anatomy" ${m.reviewLayer==='anatomy'?'selected':''}>Anatomical detail</option></select></div>
  ${m.mine?'<p class="sheet-note">Exercises with completed sets in finished workouts.</p>':''}
  ${m.onlyIds?b('mapping-all','Show all exercises','text-button'):''}
  <div class="mapping-tabs" role="group" aria-label="Mapping review lists">${tabs}</div>
  ${all.length?`<div class="mapping-progress">${counts.mapped} of ${all.length} reviewed<progress max="${all.length}" value="${counts.mapped}" aria-label="Reviewed mappings"></progress></div>`:''}
  ${search(m)}
  ${rows.length?b('mapping-next',next,'primary full'):''}
  <div class="mapping-list library-group">${rows.map(r=>listRow(r,r.status==='deferred'?(reviewAccepted(r.record,m.reviewLayer)?'Accepted · deferred edits':'Deferred'):M.proposal(r.e)?.attention&&r.status==='pending'?'Check details':contributionLabel(M.personalisation(r.e,r.record.muscle_attribution)))).join('')||'<p class="empty compact">No exercises in this list.</p>'}</div>`;
 const footer=undo&&(withSetups()||undo.setupKey===M.setupKey(null))?b('mapping-undo','Undo last review','text-button full'):'';
 return api.sheet('Review mappings',body,footer,true,'','large-task-sheet');
}
function makeNavigation(id,setup,parent,continuous){
 const data=api.getData(),home=parent?.type==='mapping-home'?parent:null;
 const entries=(home?.workspace?visibleRows(home,personalRows(home,data)):home?homeRows(home,data):homeRows({tab:'all'},data)).map(r=>({id:r.e.id,setup:clone(r.setup)}));
 let index=entries.findIndex(r=>r.id===id&&M.setupKey(r.setup)===M.setupKey(setup));
 if(index<0){entries.unshift({id,setup:clone(setup)});index=0;}
 if(continuous&&index>0){entries.push(...entries.splice(0,index));index=0;}
 return {entries,index,drafts:{}};
}
function createReview(e,setup,layer='groups'){
 const draft=M.draft(e,setup),record=M.scope(e,setup);
 return {type:'mapping-card',id:e.id,setup:clone(setup),base:clone(e),draft,detailDraft:M.detailDraft(draft),
  proposal:M.proposal(e),layer,editing:false,portionGroups:[],scopeDrafts:{},
  emptyConfirmed:!!record.muscle_attribution&&!record.muscle_attribution.roles.length};
}
function aboutReview(detail,e,setup){
 let drafts=aboutReviews.get(detail);
 if(!drafts){drafts=new Map();aboutReviews.set(detail,drafts);}
 const key=M.setupKey(setup);
 const previous=drafts.get(key);
 // Refresh an untouched scope after a decision on another setup. Edited drafts retain the stale-save guard.
 let refresh=!previous;
 if(previous&&!previous.saving&&!M.unchanged(previous.base,e)){
  const original=createReview(previous.base,setup);
  refresh=M.unchanged(previous.draft,original.draft)&&M.unchanged(previous.detailDraft,original.detailDraft)
   &&previous.emptyConfirmed===original.emptyConfirmed;
 }
 if(refresh){
  const review=createReview(e,setup,previous?.layer);
  review.inlineAbout=true;
  drafts.set(key,review);
 }
 return card(drafts.get(key));
}
async function openCard(id,setup=null,options={}){
 if(!withSetups())setup=null;
 await api.flush();const e=getExercise(id);if(!e)throw Error('This exercise is no longer available.');
 const parent=options.returnTo===undefined?current():options.returnTo,setups=knownSetups(e);if(setup&&!setups.some(s=>M.setupKey(s)===M.setupKey(setup)))setups.push(clone(setup));
 const navigation=options.navigation||makeNavigation(id,setup,parent,options.continuous),saved=navigation.drafts[navigation.index];
 const m={...createReview(e,setup,parent?.reviewLayer),setups,returnTo:parent,exId:options.exId||null,
  contextSetup:withSetups()?clone(options.contextSetup||null):null,continuous:!!options.continuous,navigation};
 if(saved&&M.unchanged(saved.base,e))Object.assign(m,clone(saved));else if(saved){delete navigation.drafts[navigation.index];api.toast('Exercise changed; the latest mapping is shown.');}
 if(m.continuous)remember(parent,navigation.entries[navigation.index]);
 api.openModal(m);
 if(saved&&M.unchanged(saved.base,e)){const content=document.querySelector('.sheet-content');if(content)content.scrollTop=saved.scroll||0;}
}
async function moveCard(delta,remember=true){
 const m=current(),nav=m.navigation,previous=nav.index,next=previous+delta;if(m.navigating||next<0||next>=nav.entries.length)return;
 if(remember){const saved={};for(const key of ['setup','setups','base','draft','editing','emptyConfirmed','scopeDrafts','portionGroups','contextSetup','layer','detailDraft'])saved[key]=clone(m[key]);saved.scroll=document.querySelector('.sheet-content')?.scrollTop||0;nav.drafts[nav.index]=saved;}
 const row=nav.entries[next];if(!getExercise(row.id))throw Error('This exercise is no longer available. Reopen the review list.');m.navigating=true;redrawReview();nav.index=next;
 try{await openCard(row.id,row.setup,{returnTo:m.returnTo,navigation:nav,continuous:m.continuous});}catch(error){nav.index=previous;throw error;}finally{m.navigating=false;if(current()===m)redrawReview();}
}
function cardHeading(m,label,name){const nav=m.navigation;return `<div class="mapping-card-heading">${b('mapping-previous',api.icon('back'),'icon-button mapping-card-arrow','aria-label="Previous mapping card" title="Previous mapping card" '+(m.saving||m.navigating||nav.index===0?'disabled':''))}<div><span class="mapping-status">${label}</span><h3>${esc(name)}</h3></div>${b('mapping-forward',api.icon('back'),'icon-button mapping-card-arrow mapping-card-forward','aria-label="Next mapping card" title="Next mapping card" '+(m.saving||m.navigating||nav.index===nav.entries.length-1?'disabled':''))}</div>`;}
function resetWarning(m){return api.sheet('Reset all mappings?',`<p>This will clear accepted mappings and deferred drafts for <strong>${m.records.length} exercise${m.records.length===1?'':'s'}</strong> across your entire library, including setup-specific mappings and archived exercises.</p><p>They will return to the review queue with researched proposals where available. Your existing workouts, completed sets, templates and plans keep their recorded mappings.</p><p class="sheet-note">There is no bulk Undo for this reset. Recent mappings remain in revision history, limited to the latest 50 decisions per exercise.</p>`,`<div class="row">${b('mapping-reset-cancel','Cancel','secondary',m.saving?'disabled':'')}${b('mapping-reset-confirm',m.saving?'Resetting…':'Reset all mappings','danger-soft',m.saving?'disabled':'')}</div>`);}
async function resetAll(){
 const m=current();if(m.type!=='mapping-reset-confirm'||m.saving)return;m.saving=true;redrawReview();
 try{await api.flush();await api.resetMappings(m.records);undo=null;const home=m.returnTo?.returnTo||page;remember({queue:true,mine:true,tab:'pending',reviewLayer:'groups'});showHome({...home,tab:home.workspace?'all':'pending',query:'',onlyIds:null});api.render();api.toast('Exercise mappings reset. Ready to review again.');}
 finally{m.saving=false;if(current()===m)redrawReview();}
}
function roleControls(r,id,label){return `<div class="mapping-group-inputs"><label><span>Anatomical role</span><select data-mapping-role="${esc(id)}" aria-label="Anatomical role for ${esc(label)}"><option value="">Not assigned</option>${Object.entries(M.roles).map(([k,l])=>`<option value="${k}" ${r?.role===k?'selected':''}>${l}</option>`).join('')}</select></label><label><span>Volume contribution</span><select data-mapping-volume="${esc(id)}" aria-label="Volume for ${esc(label)}" ${r?'':'disabled'}>${Object.entries(M.volumes).map(([k,l])=>`<option value="${k}" ${r?.volume===k?'selected':''}>${l}</option>`).join('')}</select></label></div>`;}
function reasonMarkup(evidence,r){const why=evidence?.justifications?.[r.target_id],original=evidence?.roles?.find(x=>x.target_id===r.target_id),edited=original&&(original.role!==r.role||original.volume!==r.volume);return `<details class="mapping-group-reason"><summary>${r.target_id.startsWith('muscle-group.')?'Why this group?':'Why this portion?'}${api.icon('chevron')}</summary><p>${esc(why||'This is your saved or edited selection. The attached references, if any, do not establish this exact portion-level contribution.')}</p>${evidence?.assessments?.[r.target_id]?`<p class="small muted">Anatomy confidence: ${esc(evidence.assessments[r.target_id].anatomy)} · Set-credit confidence: ${esc(evidence.assessments[r.target_id].accounting)}. Editorial judgments, not measured probabilities.</p><p class="small muted">${esc(evidence.assessments[r.target_id].basis)}</p>${(evidence.sources||[]).filter(s=>evidence.assessments[r.target_id].evidence_ids.includes(s.id)).map(s=>`<p class="small"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}</a> · ${esc(s.kind)}</p>`).join('')}`:why?'<p class="small muted">Biomechanical interpretation; see study findings and limits below.</p>':''}${edited?'<p class="small muted">You changed the proposed role or volume. This rationale describes the original proposal.</p>':''}</details>`;}
function portionsMarkup(m){
 const evidence=M.evidence(m.draft,getExercise(m.id));
 return M.groupOptions.filter(t=>!m.onlyGroup||t.entity_id===m.onlyGroup).map(t=>{const assigned=M.groupRows(m.draft,t.entity_id),parent=assigned.find(r=>r.target_id===t.entity_id),specific=assigned.filter(r=>r.target_id!==t.entity_id),expanded=(m.portionGroups||[]).includes(t.entity_id);if(!m.editing&&!assigned.length&&!expanded)return '';
 const kinds=[...new Set(assigned.map(r=>M.volumes[r.volume]))];
 const rows=specific.map(r=>`<div class="mapping-portion-row" data-mapping-target="${esc(r.target_id)}"><div class="mapping-group-title"><strong>${esc(M.portionLabel(r.target_id))}</strong>${!m.editing&&!expanded?`<span class="mapping-volume-kind">${esc(M.volumes[r.volume])}</span>`:''}</div>${m.editing||expanded?roleControls(r,r.target_id,M.portionLabel(r.target_id)):`<small>${esc(M.roles[r.role])}</small>`}${reasonMarkup(evidence,r)}${m.editing?emphasisEditor(m,r):emphasisSummary(m,r)}</div>`).join('');
 return `<section class="mapping-group-row" data-mapping-group="${esc(t.entity_id)}"><div class="mapping-group-title" ${m.onlyGroup?'hidden':''}><strong>${esc(t.label)}</strong>${!m.editing?`<span class="mapping-volume-kind">${esc(M.volumes[M.groupRows({roles:window.WorkoutGroupProposals.toGroups(assigned)},t.entity_id)[0]?.volume]||'')}</span>`:''}</div>${!specific.length?`<div ${parent?`data-mapping-target="${esc(t.entity_id)}"`:''}><small class="mapping-portion-status">Portion unspecified${!assigned.length?' · not assigned':''}</small>${m.editing?roleControls(parent,t.entity_id,t.label):parent?`<small>${esc(M.roles[parent.role])}</small>`:''}${parent&&!m.onlyGroup?reasonMarkup(evidence,parent):''}</div>`:rows}<div class="mapping-portion-tools">${b('mapping-portions',expanded?'Done with portions':specific.length?'Edit portions':'Specify portion','text-button',`data-group="${esc(t.entity_id)}" aria-expanded="${expanded}" ${m.saving?'disabled':''}`)}</div>${expanded?`<div class="mapping-portion-picker" role="group" aria-label="Portions of ${esc(t.label)}"><p class="small muted">Choose portions from your taxonomy. Each has its own role and volume. Unselected portions remain unspecified, not proven inactive.</p>${M.portionOptions(t.entity_id).map(o=>`<label class="mapping-portion-choice"><input type="checkbox" data-mapping-portion="${esc(o.entity_id)}" ${specific.some(r=>r.target_id===o.entity_id)?'checked':''}><span>${esc(M.portionLabel(o.entity_id))}</span></label>`).join('')}${specific.length?b('mapping-unspecified','Use group unspecified','text-button',`data-group="${esc(t.entity_id)}"`):''}<p class="small muted">Choose a whole muscle or collection, or its members. Selecting one replaces overlapping choices.${specific.length?' Using group unspecified replaces these portions with one group contribution.':''}</p></div>`:''}</section>`;
 }).join('');
}
const emphasisLabels={unspecified:'Not specified',preferential:'Preferential emphasis',less_emphasized:'Less emphasized'};
function emphasisValue(m,id){return m.detailDraft.emphasis.find(r=>r.target_id===id)||{target_id:id,level:'unspecified',relative_to:[],note:'',confidence:'unspecified',evidence_ids:[]};}
function emphasisSummary(m,r){const x=emphasisValue(m,r.target_id);return x.level==='unspecified'?'':`<p class="small"><strong>${esc(emphasisLabels[x.level])}</strong> relative to ${esc(x.relative_to.map(M.portionLabel).join(', '))}. ${esc(x.note)} <span class="muted">Confidence: ${esc(x.confidence)}.</span></p>`;}
function emphasisEditor(m,r){if(r.target_id.startsWith('muscle-group.'))return '';const x=emphasisValue(m,r.target_id),choices=M.portionOptions(M.groupFor(r.target_id).id).filter(t=>t.entity_id!==r.target_id);return `<details class="mapping-emphasis"><summary>Emphasis · ${esc(emphasisLabels[x.level])}${api.icon('chevron')}</summary><label class="field">Emphasis<select data-emphasis="level" data-target="${esc(r.target_id)}">${Object.entries(emphasisLabels).map(([id,label])=>`<option value="${id}" ${id===x.level?'selected':''}>${label}</option>`).join('')}</select></label><label class="field">Compared with<select data-emphasis="relative_to" data-target="${esc(r.target_id)}"><option value="">Choose a target in this group</option>${choices.map(t=>`<option value="${esc(t.entity_id)}" ${x.relative_to.includes(t.entity_id)?'selected':''}>${esc(M.portionLabel(t.entity_id))}</option>`).join('')}</select></label><label class="field">Reason / execution context<textarea data-emphasis="note" data-target="${esc(r.target_id)}" maxlength="3000">${esc(x.note)}</textarea></label><label class="field">Confidence<select data-emphasis="confidence" data-target="${esc(r.target_id)}">${['unspecified','low','moderate','high'].map(v=>`<option ${v===x.confidence?'selected':''}>${v}</option>`).join('')}</select></label><p class="small muted">Qualitative emphasis does not multiply sets or imply a measured percentage. Editing replaces the original emphasis evidence with your own judgment.</p></details>`;}
// The group credit and the selected portions have independent review states.
function partsMarkup(m,g,status){
 const rows=M.groupRows(m.detailDraft,g.entity_id).filter(x=>x.target_id!==g.entity_id);
 const portions=rows.map(x=>`<li><span>${esc(M.portionLabel(x.target_id))}</span><span>${esc(M.volumes[x.volume])}</span></li>`).join('');
 return `  <div class="mapping-parts"><small>${status}</small>
   ${portions?`<ul>${portions}</ul>`:'<p>No specific muscles selected for this group.</p>'}
  </div>
`;
}
function groupBreakdown(m,g,r,status){
 return `<details class="mapping-breakdown">
  <summary><strong>${esc(g.label)}</strong><span class="mapping-volume-kind">${esc(M.volumes[r.volume])}</span>${api.icon('chevron')}</summary>
  ${partsMarkup(m,g,status)}
 </details>`;
}
// In exercise About only the selected assignment expands. The review queue keeps
// its complete comparison editor. Both paths operate on the same scoped draft.
function inlineRows(m){
 const anatomy=m.layer==='anatomy', draft=anatomy?m.detailDraft:m.draft;
 const evidence=M.evidence(m.draft,getExercise(m.id));
 const groups=M.groupOptions.filter(g=>M.groupRows(draft,g.entity_id).length);
 const missing=M.groupOptions.filter(g=>!groups.includes(g));
 const one=(g)=>{
  const id=g.entity_id,rows=M.groupRows(draft,id),r=rows[0],focused=m.editing&&m.editGroup===id;
  const volume=anatomy?[...new Set(rows.map(x=>M.volumes[x.volume]))].join(' / '):M.volumes[r?.volume];
  const info=b('mapping-why',api.icon('info'),'icon-button',`data-group="${esc(id)}" aria-label="Why ${esc(g.label)}?" aria-expanded="${m.reason===id}"`);
  const toggle=b('mapping-row',`<span>${esc(volume||'Assign')}</span>${api.icon('chevron')}`,'text-button',`data-group="${esc(id)}" aria-label="${m.editing?'Edit':'Inspect'} ${esc(g.label)}, ${esc(volume||'unassigned')}" aria-expanded="${!!(focused||!m.editing&&m.inspect===id)}"`);
  const why=m.reason===id?`<div class="mapping-group-reason"><p>${esc(evidence?.justifications?.[id]||'A group contribution does not give every member the same credit.')}</p>${anatomy?rows.map(x=>reasonMarkup(evidence,x)).join(''):b('mapping-layer','View anatomical detail','text-button','data-layer="anatomy"')}</div>`:'';
  let body='';
  if(focused){
   body=anatomy?portionsMarkup({...m,draft:{...m.draft,roles:draft.roles},onlyGroup:id}):roleControls(r,id,g.label);
   if(r)body+=b('mapping-remove','Remove from mapping','text-button',`data-group="${esc(id)}"`);
  }else if(!m.editing&&m.inspect===id){
   const status=M.stable(m.detailDraft)!==M.stable(M.detailDraft(m.draft))?'Unsaved anatomical edits':m.draft.anatomy_review?'Deferred anatomical draft':M.anatomyStatus(m.draft)+' anatomical detail';
   body=anatomy?rows.map(x=>`<p>${esc(x.target_id===id?'Portion unspecified':M.portionLabel(x.target_id))} · ${esc(M.roles[x.role])} · ${esc(M.volumes[x.volume])}</p>${emphasisSummary(m,x)}`).join(''):partsMarkup(m,g,status);
  }
  return `<section class="mapping-group-row" data-mapping-group="${esc(id)}"><div class="mapping-line"><strong>${esc(g.label)}</strong>${info}${toggle}</div>${why}${body}</section>`;
 };
 const pending=m.editing&&missing.find(g=>g.entity_id===m.editGroup);
 const tools=m.editing&&m.adding?`<div class="mapping-options">
 ${missing.length?`<label class="field">Add muscle group<input type="search" data-mapping-find placeholder="Search muscle groups"></label><div class="mapping-choices">${missing.map(g=>b('mapping-row',esc(g.label),'text-button',`data-group="${esc(g.entity_id)}"`)).join('')}</div>`:''}
 ${M.proposal(getExercise(m.id))?.roles.length?b('mapping-default','Use library default','text-button'):''}
 ${anatomy?`<label class="field">Execution assumptions<textarea data-anatomy-assumptions maxlength="6000">${esc(draft.assumptions)}</textarea></label>`:`<label class="mapping-empty"><input type="checkbox" data-mapping-empty ${m.emptyConfirmed?'checked':''}> Explicitly no muscle attribution</label>`}
 </div>`:'';
 return tools+groups.map(one).join('')+(pending?one(pending):'');
}
function groupMarkup(m){
 if(m.layer==='anatomy')return `<p class="sheet-note">${M.anatomyStatus(m.draft)} anatomical detail. Confirm mapping reviews this detail separately; group totals stay unchanged.</p>${portionsMarkup({...m,draft:{...m.draft,roles:m.detailDraft.roles,basis_proposal:m.detailDraft.basis_proposal}})}${m.editing?`<label class="field">Execution assumptions<textarea data-anatomy-assumptions maxlength="6000">${esc(m.detailDraft.assumptions)}</textarea></label>`:''}`;
 const p=M.evidence(m.draft,getExercise(m.id));
 const edited=M.stable(m.detailDraft)!==M.stable(M.detailDraft(m.draft));
 const status=edited?'Unsaved anatomical edits':m.draft.anatomy_review?'Deferred anatomical draft':M.anatomyStatus(m.draft)+' anatomical detail';
 return M.groupOptions.map(g=>{
  const r=m.draft.roles.find(x=>x.target_id===g.entity_id);
  if(!r&&!m.editing)return '';
  const title=m.editing?`<div class="mapping-group-title"><strong>${esc(g.label)}</strong></div>${roleControls(r,g.entity_id,g.label)}`:groupBreakdown(m,g,r,status);
  const reason=r?`<details class="mapping-group-reason"><summary>Why this group?${api.icon('chevron')}</summary>
   <p>${esc(p?.justifications?.[g.entity_id]||'Group accounting summarizes contributions within this muscle group. It does not assign equal credit to every member.')}</p>
   ${b('mapping-layer','View anatomical detail','text-button','data-layer="anatomy"')}</details>`:'';
  return `<section class="mapping-group-row" data-mapping-group="${esc(g.entity_id)}">${title}${reason}</section>`;
 }).join('');
}
function proposalPreview(m){
 const card=m.returnTo,e=getExercise(card.id),p=M.proposal(e),next=M.proposalDraft(e),changes=M.proposalChanges(card.draft,next);
 const detailChanges=M.proposalChanges(card.detailDraft,next.anatomy),detailGroups=[...new Set(detailChanges.map(c=>M.groupFor(c.target_id).id))],changedGroups=[...new Set(changes.map(c=>M.groupFor(c.target_id).id))],describe=(a,group)=>M.groupRows(a,group).map(r=>`${r.target_id===group?'Portion unspecified':M.portionLabel(r.target_id)} — ${M.roles[r.role]} · ${M.volumes[r.volume]}`).join('; ')||'Not assigned';
 return api.sheet('Updated proposal',`<h3>${esc(e.name)}</h3><p class="sheet-note">Compare the current card with the new exercise proposal. Using it changes this draft only; Accept or Later still saves your decision.</p>${card.setup?'<p class="mapping-attention">This is an exercise-default proposal. Check it against the selected equipment setup before accepting.</p>':''}<h4>Group accounting</h4><div class="mapping-proposal-diff">${changedGroups.map(group=>`<div class="mapping-list-row"><span><strong>${esc(M.groupFor(group).label)}</strong><small>Current: ${esc(describe(card.draft,group))}</small><small>Proposed: ${esc(describe(next,group))}</small></span></div>`).join('')||'<p>Group contributions are unchanged.</p>'}</div><details class="mapping-evidence"><summary>Anatomical detail · ${detailChanges.length} changes</summary>${detailGroups.map(group=>`<div class="mapping-list-row"><span><strong>${esc(M.groupFor(group).label)}</strong><small>Current: ${esc(describe(card.detailDraft,group))}</small><small>Proposed: ${esc(describe(next.anatomy,group))}</small></span></div>`).join('')||'<p>Anatomical contributions are unchanged.</p>'}<p>Existing reviewed anatomy stays in place. New detail is an editable draft until separately accepted.</p></details><p>${esc(p.exercise_note||p.basis)}</p>${p.attention?`<p class="mapping-attention">${esc(p.attention)}</p>`:''}<p class="small muted">${esc(p.limits)}</p>`,`<div class="row">${b('close-modal','Keep current','secondary')}${b('mapping-use-update','Use proposal in card','primary')}</div>`,true);
}
function card(m){
 const e=getExercise(m.id),record=M.scope(m.base,m.setup),status=M.status(record),p=M.evidence(m.draft,e),has=(m.layer==='anatomy'?m.detailDraft.roles:m.draft.roles).length>0,saved=record.mapping_review?.draft||record.muscle_attribution||M.resolve(m.base,m.setup),chosen=saved&&m.draft.basis_proposal&&m.draft.basis_proposal.version===M.proposal(e)?.reference.version&&(saved.basis_proposal||saved.proposal)?.version!==m.draft.basis_proposal.version,label=chosen?'Proposed update':status==='mapped'?'Accepted':status==='deferred'?'Deferred':'Proposed';
 const history=(e.mapping_history||[]).filter(h=>M.setupKey(h.setup)===M.setupKey(m.setup)).slice().reverse();
 const body=`<div class="segmented mapping-level-tabs" role="group" aria-label="Mapping review level">${[['groups','Muscle groups'],['anatomy','Anatomical detail']].map(([key,name])=>b('mapping-layer',name,m.layer===key?'selected':'',`data-layer="${key}" aria-pressed="${m.layer===key}"`)).join('')}</div><article class="mapping-review-card${m.inlineAbout?'':' library-group'}">${m.inlineAbout?`<div class="mapping-card-tools"><span class="mapping-status">${m.layer==='anatomy'?M.anatomyStatus(m.draft):label}</span>${m.editing?b('mapping-row',api.icon('plus'),'icon-button',`data-add="1" aria-label="Add or reset" title="Add or reset" aria-expanded="${!!m.adding}"`):''}${b('mapping-edit',m.editing?'Done':'Edit mapping','text-button',m.saving?'disabled':'')}</div>`:cardHeading(m,m.layer==='anatomy'?M.anatomyStatus(m.draft):label,e.name)}${M.parent(e)?`<p class="sheet-note">Muscle guidance from ${esc(M.parent(e).name)}. This proposal uses the parent’s supplied guidance; your reviewed choices take priority in analytics. Accepting saves a separate mapping for this variant.</p>`:''}${m.inlineAbout||!withSetups()||!m.setups.length?'':`<label class="field">Mapping applies to<select data-mapping-scope ${m.saving?'disabled':''}><option value="default" ${!m.setup?'selected':''}>Exercise default</option>${m.setups.map((s,i)=>`<option value="${i}" ${M.setupKey(s)===M.setupKey(m.setup)?'selected':''}>${esc(setupLabel(s))}</option>`).join('')}</select></label>`}${m.setup?`<p class="small muted">${esc(M.setupStatus(m.base,m.setup))}. Applies only to this setup.</p>`:''}${m.contextSetup&&!m.setup?`<p class="small muted">Current workout setup: ${esc(setupLabel(m.contextSetup))}</p>`:''}${withSetups()&&!m.setup&&e.default_setup?`<p class="small muted">Saved setup: ${esc(setupLabel(e.default_setup))}</p>`:''}${['1.0.0','1.1.0'].includes((record.mapping_review?.draft||record.muscle_attribution)?.catalogue_version)&&(record.mapping_review?.draft||record.muscle_attribution)?'<p class="sheet-note">Your saved specific targets are retained within their groups. Accepting preserves this detail; the previous decision remains in revision history.</p>':''}${!m.inlineAbout&&M.proposalUpdate(m.base,m.setup,m.draft)?b('mapping-preview-update','Preview updated proposal','text-button',m.saving?'disabled':''):''}${m.layer==='anatomy'&&p?.attention?`<p class="mapping-attention">${esc(p.attention)}</p>`:''}${m.inlineAbout?'':`<div class="mapping-card-tools">${m.editing&&M.proposal(e)?.roles.length?b('mapping-default','Use library default','text-button',m.saving?'disabled':''):''}${b('mapping-edit',m.editing?'Done editing':'Edit mapping','text-button',m.saving?'disabled':'')}</div>`}${!has&&!m.editing?'<p class="sheet-note">No supported group assignment is ready. Read the explanation below, edit the mapping, or choose Later.</p>':''}${m.inlineAbout?inlineRows(m):groupMarkup(m)}${!m.inlineAbout&&m.editing&&m.layer!=='anatomy'?`<label class="mapping-empty"><input type="checkbox" data-mapping-empty ${m.emptyConfirmed?'checked':''}> Explicitly no muscle attribution</label><p class="small muted">Confirm mapping reviews group accounting only. Anatomical detail is reviewed independently; involvement only adds no working-set credit.</p>`:''}<details class="mapping-evidence"><summary>Scientific justification & sources${api.icon('chevron')}</summary>${p?`<p>${esc(p.exercise_note||p.basis||p.needs_detail||'')}</p><p><strong>Execution assumed:</strong> ${esc(p.assumptions||'')}</p>${p.note?`<p>${esc(p.note)}</p>`:''}<p>${esc(p.limits||'')}</p>${(p.sources||[]).map(s=>`<p><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}</a>${s.kind?`<br><small>${esc(s.kind)}</small>`:''}${s.summary?`<br>${esc(s.summary)}`:''}</p>`).join('')}`:'<p>This is a manual mapping. No exercise-specific research proposal is attached.</p>'}<p>References support the movement family; this exact variation may not have been studied. They describe the original proposal. Your edits may go beyond that evidence.</p><p>Direct and indirect are volume accounting choices. Anatomical participation does not establish an exact growth stimulus. Setup uses your existing equipment records.</p><p>Confirm mapping saves the selected review level for future use and uncompleted sets in the active workout. Completed sets keep their recorded mappings.</p></details>${!m.inlineAbout&&history.length?`<details class="mapping-evidence"><summary>Revision history (${history.length})${api.icon('chevron')}</summary><p class="small muted">The latest 50 decisions per exercise are retained.</p>${history.map(h=>`<div class="mapping-history-row"><span>${esc(new Date(h.at).toLocaleString())} · ${esc(h.action)}</span>${b('mapping-restore','Restore previous','text-button',`data-revision="${esc(h.id)}"`)}</div>`).join('')}</details>`:''}</article>`;
 const canUndo=undo&&(withSetups()||undo.setupKey===M.setupKey(null))&&(!m.inlineAbout||(undo.after.id===m.id&&undo.setupKey===M.setupKey(m.setup)));
 const decisions=`<div class="mapping-decision-row" role="group" aria-label="Mapping review actions">${b('mapping-accept',`${api.icon('check')}<span>Confirm mapping</span>`,'mapping-accept',m.saving?'disabled':'')}${b('mapping-undo','Undo','mapping-undo text-button',`aria-label="Undo last review" ${!canUndo||m.saving?'disabled':''}`)}${b('mapping-defer','Later','mapping-defer',m.saving?'disabled':'')}</div>`;
 if(m.inlineAbout)return `<div data-inline-mapping>${body}${decisions}</div>`;
 return api.sheet(m.layer==='anatomy'?'Review anatomical detail':'Review muscle groups',body,decisions,true,'','large-task-sheet');
}
function rules(){const p=prefs(),data=api.getData();return api.sheet('Muscle groups & volume rules',`<p class="sheet-note">Muscle groups controls basic accounting. Anatomical detail has its own proposed, deferred or reviewed state and qualitative emphasis. Reviewing a group does not approve its anatomical detail. Unspecified group credit never spreads to individual members. Each underlying set counts once per group even when several portions are selected.</p><label class="setting-toggle"><span><strong>Show estimated equivalent sets</strong><small>Direct + 0.5 × indirect. Direct and indirect counts remain visible.</small></span><input type="checkbox" data-mapping-fractional ${p.fractional?'checked':''}></label><p class="small muted">This optional estimate is an accounting convention, not a measured percentage of muscle stimulus. <a href="https://link.springer.com/article/10.1007/s40279-025-02344-w" target="_blank" rel="noopener noreferrer">Research and limits</a></p><div class="mapping-rule-copy"><p>Completed working sets count; warm-ups are excluded. Involvement-only entries remain separate. Unreviewed volume is unknown.</p><p>Each group counts an underlying set once: direct takes precedence over indirect, then involvement only. Different groups may share a set. Never add overlapping group totals together.</p></div>${window.WorkoutTaxonomy.groups.map(g=>`<details class="mapping-muscle-group"><summary>${esc(g.body_region)} → ${esc(g.label)}</summary><ul>${g.targets.map(id=>`<li>${esc(M.options.find(t=>t.entity_id===id)?.label||id)}</li>`).join('')}</ul></details>`).join('')}${withSetups()||!data.exercises.some(e=>e.setup_mappings?.length)?b('mapping-reset','Reset all mappings','text-button full mapping-reset',data.exercises.some(M.hasMapping)?'':'disabled'):''}`,'',true);}
function volumeContent(m,data=api.getData()){const v=M.volume(data.sessions,Date.now(),m.days||7),fractional=prefs().fractional;return `<div class="segmented" role="group" aria-label="Mapping volume period">${[7,30].map(d=>b('mapping-period',`${d} days`,m.days===d?'selected':'',`data-days="${d}"`)).join('')}</div><p class="sheet-note">${v.eligible-v.unknown} of ${v.eligible} working sets have reviewed volume mappings. ${v.unknown} remain unknown.</p>${window.WorkoutTaxonomy.groups.map(g=>{const r=v.groups[g.id];if(!r.direct&&!r.indirect&&!r.none)return '';return `<details class="mapping-muscle-group"><summary><strong>${esc(g.body_region)} → ${esc(g.label)}</strong><span>${r.direct} direct · ${r.indirect} indirect</span></summary>${fractional?`<p>${r.direct+r.indirect*.5} estimated equivalent sets</p>`:''}${r.none?`<p>${r.none} involvement-only sets</p>`:''}${v.targets[g.id]&&(v.targets[g.id].direct||v.targets[g.id].indirect||v.targets[g.id].none)?`<p>Group accounting: ${v.targets[g.id].direct} direct · ${v.targets[g.id].indirect} indirect · ${v.targets[g.id].none} involvement only. See separately reviewed anatomical detail below; group credit is never distributed to members.</p>`:''}<ul>${g.targets.filter(id=>{const t=v.targets[id];return t&&(t.direct||t.indirect||t.none);}).map(id=>{const t=v.targets[id];return `<li>${esc(M.options.find(t=>t.entity_id===id)?.label)}: ${t.direct} direct · ${t.indirect} indirect${t.none?` · ${t.none} involvement only`:''}</li>`;}).join('')}</ul></details>`;}).join('')||'<p class="empty compact">No reviewed training volume in this period.</p>'}<p class="small muted">Group totals count sets involving any member, without distributing collection-level credit to individual muscles. Older role-only records remain unknown until separately reviewed; current library edits do not rewrite history.</p>${api.enabled()?b('mapping-review-volume','Review exercises','secondary full'):''}`;}
function volumeView(m){return api.sheet('Training volume',volumeContent(m),'',true);}
function volumePanel(data){return `<h2>Reviewed muscle volume</h2>${volumeContent({days:7},data)}<button type="button" class="text-button" data-analytics-mode="legacy-volume">Previous broad-role charts</button>`;}
function markup(m){return m.type==='mapping-menu'?menu():m.type==='mapping-proposal-preview'?proposalPreview(m):m.type==='mapping-reset-confirm'?resetWarning(m):m.type==='mapping-home'?home(m):m.type==='mapping-card'?card(m):m.type==='mapping-rules'?rules():m.type==='mapping-volume'?volumeView(m):null;}
function inline(ex,readonly,isTemplate){if(!api.enabled()||readonly||isTemplate)return '';const e=getExercise(ex.exercise_id);if(!e)return '';const setup=window.WorkoutSetup.commonSetup(ex)||ex.setup;const estimated=window.WorkoutMuscleAccounting?.resolve(ex,{setup},new Map([[e.id,e]]),M,{defaults:window.WorkoutBasicAnalyticsUI?.libraryDefaults()!==false}).estimated;return `<div class="mapping-inline">${b('mapping-workout',estimated?'Muscles · Library estimate':M.setupStatus(e,setup),'text-button',`data-id="${esc(e.id)}" data-ex-id="${esc(ex.id)}"`)}</div>`;}
function remaining(session){return [...new Set((session?.exercises||[]).filter(ex=>{const e=getExercise(ex.exercise_id);return e&&!M.reviewed(M.resolve(e,ex.setup));}).map(e=>e.exercise_id))];}
function finished(session){if(!api.enabled())return '';const ids=remaining(session);return ids.length?`<div class="mapping-finish-note">${b('mapping-session',`${ids.length} exercise${ids.length===1?'':'s'} available for mapping review`,'text-button',`data-session="${esc(session.id)}"`)}</div>`:'';}
async function saveDecision(defer){
 const m=current();if(m.saving)return;if(m.layer!=='anatomy'&&!defer&&!m.draft.roles.length&&!m.emptyConfirmed)throw Error('Choose muscle groups with Edit mapping, or explicitly choose no attribution. A taxonomy gap is a reason to defer, not evidence of no involvement.');
 if(api.getData().conflict)throw Error('Resolve the sync conflict before reviewing mappings.');
 const e=getExercise(m.id);if(!M.unchanged(e,m.base))throw Error('This exercise changed while you were reviewing. Close and reopen the card.');
 const before=clone(e),next=m.layer==='anatomy'?M.changeAnatomy(e,m.setup,m.detailDraft,defer):M.change(e,m.setup,m.draft,defer);m.saving=true;redrawReview();
 try{await api.flush();const ed=api.getEditor(),changes=[{kind:'exercise',entity:next}],previousSession=ed&&!ed.readonly&&ed.kind==='session'&&ed.entity.status==='active'?clone(ed.entity):null;
  if(previousSession&&!defer){const session=clone(previousSession);session.exercises=session.exercises.map(ex=>ex.exercise_id===e.id?M.refreshInstance(ex,next):ex);changes.push({kind:'session',entity:session});}
  const saved=await api.saveBatch(changes);if(saved[1])api.replaceEditor(saved[1]);undo={setupKey:M.setupKey(m.setup),before,after:saved[0],sessionBefore:previousSession&&saved[1]?previousSession:null,sessionAfter:saved[1]||null};api.render();
  if(m.inlineAbout){
   Object.assign(m,createReview(saved[0],m.setup,m.layer));
   redrawReview();
   api.toast(defer?'Mapping saved for later':'Mapping confirmed');
   return;
  }
  for(const [index,row] of m.navigation.entries.entries())if(row.id===m.id)delete m.navigation.drafts[index];
  const parent=m.returnTo;if(m.continuous&&parent?.type==='mapping-home'&&m.navigation.index<m.navigation.entries.length-1){await moveCard(1,false);return;}
  if(m.continuous)remember(parent,null);
  api.close();api.toast(m.layer==='anatomy'?(defer?'Anatomical detail saved for later':'Anatomical detail accepted; group review is separate'):(defer?'Group mapping saved for later':'Muscle groups accepted; anatomical review is separate'));
 }finally{m.saving=false;if(current()===m)redrawReview();}
}
async function undoLast(){if(!undo||!withSetups()&&undo.setupKey!==M.setupKey(null))return;if(api.getData().conflict)throw Error('Resolve the sync conflict first.');const review=current(),u=undo,e=getExercise(u.after.id);if(review?.inlineAbout&&(review.id!==e.id||M.setupKey(review.setup)!==u.setupKey))return;if(!M.unchanged(e,u.after))throw Error('This exercise has changed. Use its revision history instead.');await api.flush();const changes=[{kind:'exercise',entity:{muscle_attribution:null,mapping_review:null,setup_mappings:[],mapping_history:[],...clone(u.before),version:e.version}}];if(u.sessionAfter){const s=api.getData().sessions.find(s=>s.id===u.sessionAfter.id);if(!s||!M.unchanged(s,u.sessionAfter))throw Error('The workout has changed since this review. Use revision history to change future mappings.');changes.push({kind:'session',entity:{...clone(u.sessionBefore),version:s.version}});}const saved=await api.saveBatch(changes);if(saved[1])api.replaceEditor(saved[1]);undo=null;if(review?.inlineAbout)Object.assign(review,createReview(saved[0],review.setup,review.layer));api.render();if(review?.inlineAbout)redrawReview();else if(current()?.type==='mapping-card')api.close();else redrawReview();api.toast('Last review undone');}
async function handleAction(action,d){
 if(!action.startsWith('mapping-')&&action!=='review-attributions')return false;const m=current();if(m?.saving||m?.navigating)return true;
 if(action==='review-attributions'||action==='mapping-home'){await api.openWorkspace();if(action==='review-attributions'&&api.enabled())openQueue();return true;}
 if(action==='mapping-workout'){const ex=api.getEditor()?.entity.exercises.find(e=>e.id===d.exId),set=d.setId&&ex?.sets.find(s=>s.id===d.setId),setup=set?(set.setup||ex.setup):(window.WorkoutSetup.commonSetup(ex)||ex?.setup);await openCard(d.id||ex.exercise_id,setup||null,{returnTo:null,exId:d.exId,contextSetup:setup||null});return true;}
 if(action==='mapping-menu'){api.openQuickMenu({type:'mapping-menu'},document.querySelector('[data-action="mapping-menu"]'));return true;}
 if(action==='mapping-review'){openQueue();return true;}
 if(action==='mapping-library'){m.mine=false;m.tab='all';refreshHome(m);return true;}
 if(action==='mapping-session'){const s=api.getData().sessions.find(s=>s.id===d.session);openHome(m,remaining(s));return true;}
 if(action==='mapping-all'){m.onlyIds=null;redrawReview();return true;}
 if(action==='mapping-tab'){m.tab=d.tab;refreshHome(m);return true;}
 if(action==='mapping-next'||action==='mapping-open'){
  const next=action==='mapping-next',rows=next?homeRows(m):M.rows([getExercise(d.id)].filter(Boolean),api.getData().sessions,'all');
  const row=next?rows[Math.max(0,resumeIndex(m,rows))]:rows.find(r=>M.setupKey(r.setup)===d.setupKey);
  await openCard(row?.e.id||d.id,row?.setup||null,{continuous:next});return true;
 }
 if(action==='mapping-previous'||action==='mapping-forward'){await moveCard(action==='mapping-previous'?-1:1);return true;}
 if(action==='mapping-reset'){if(m.type!=='mapping-rules')return true;await api.flush();if(api.getData().conflict)throw Error('Resolve the sync conflict before resetting mappings.');const records=api.getData().exercises.filter(M.hasMapping);if(!records.length){api.toast('There are no saved mappings to reset.');return true;}api.openModal({type:'mapping-reset-confirm',records,returnTo:m});return true;}
 if(action==='mapping-reset-cancel'){api.close();return true;}
 if(action==='mapping-reset-confirm'){await resetAll();return true;}
 if(action==='mapping-why'){m.reason=m.reason===d.group?null:d.group;redrawReview();return true;}
 if(action==='mapping-row'){
  if(d.add){m.adding=!m.adding;m.editGroup=null;redrawReview();return true;}
  m.adding=false;m.portionGroups=[];
  const key=m.editing?'editGroup':'inspect';m[key]=m[key]===d.group?null:d.group;redrawReview();
  if(m.editing&&m[key])document.querySelector('[data-inline-mapping] [data-mapping-role]')?.focus();
  return true;
 }
 if(action==='mapping-remove'){
  const draft=m.layer==='anatomy'?m.detailDraft:m.draft,removed=M.groupRows(draft,d.group).map(x=>x.target_id);
  draft.roles=draft.roles.filter(x=>!removed.includes(x.target_id));
  if(m.layer==='anatomy')draft.emphasis=draft.emphasis.filter(x=>!removed.includes(x.target_id));
  m.editGroup=null;redrawReview();return true;
 }
 if(action==='mapping-layer'){m.reason=m.inspect=m.editGroup=null;m.layer=d.layer==='anatomy'?'anatomy':'groups';m.editing=false;m.portionGroups=[];redrawReview();return true;}
 if(action==='mapping-portions'){const open=m.portionGroups||[];m.portionGroups=open.includes(d.group)?open.filter(g=>g!==d.group):[...open,d.group];redrawReview();return true;}
 if(action==='mapping-unspecified'){const a=M.useUnspecified({roles:m.detailDraft.roles},d.group);m.detailDraft.roles=a.roles;m.detailDraft.emphasis=m.detailDraft.emphasis.filter(x=>a.roles.some(r=>r.target_id===x.target_id));m.emptyConfirmed=false;m.portionGroups=(m.portionGroups||[]).filter(g=>g!==d.group);redrawReview();return true;}
 if(action==='mapping-preview-update'){if(m.type==='mapping-card'&&M.proposalUpdate(m.base,m.setup,m.draft))api.openModal({type:'mapping-proposal-preview',returnTo:m});return true;}
 if(action==='mapping-use-update'){if(m.type!=='mapping-proposal-preview')return true;const card=m.returnTo,e=getExercise(card.id);if(!M.unchanged(e,card.base))throw Error('This exercise changed. Reopen the card before reviewing the new proposal.');const updated=M.proposalDraft(e);if(card.draft.anatomy?.status==='reviewed'){updated.anatomy_review={draft:updated.anatomy,updated_at:new Date().toISOString()};updated.anatomy=clone(card.draft.anatomy);}card.draft=updated;card.detailDraft=M.detailDraft(updated);card.emptyConfirmed=false;card.portionGroups=[];card.editing=false;api.close();return true;}
 if(action==='mapping-default'){
  const base=M.proposalDraft(getExercise(m.id));
  if(m.layer==='anatomy'){m.detailDraft=base.anatomy;m.portionGroups=[];}
  else{m.draft.roles=base.roles;m.draft.basis_proposal=base.basis_proposal;m.emptyConfirmed=false;}
  m.editing=false;redrawReview();api.toast('Library default loaded. Confirm to save this level.');return true;
 }
 if(action==='mapping-edit'){m.inspect=m.editGroup=null;m.adding=false;m.editing=!m.editing;redrawReview();return true;}
 if(action==='mapping-accept'||action==='mapping-defer'){await saveDecision(action==='mapping-defer');return true;}
 if(action==='mapping-undo'){await undoLast();return true;}
 if(action==='mapping-rules'){api.openModal({type:'mapping-rules',returnTo:m?.type==='mapping-menu'?page:m,restoreSelector:'[data-action="mapping-menu"]'});return true;}
 if(action==='mapping-volume'){api.openModal({type:'mapping-volume',days:7,returnTo:m});return true;}
 if(action==='mapping-period'){if(m?.type==='mapping-volume'){m.days=Number(d.days);redrawReview();}else api.openModal({type:'mapping-volume',days:Number(d.days),returnTo:m});return true;}
 if(action==='mapping-review-volume'){await api.openWorkspace();if(api.enabled())openQueue();return true;}
 if(action==='mapping-restore'){const e=getExercise(m.id),entry=e.mapping_history.find(h=>h.id===d.revision);if(!M.unchanged(e,m.base))throw Error('Reopen this card to load the latest mapping.');if(api.getData().conflict)throw Error('Resolve the sync conflict first.');m.saving=true;try{await api.saveBatch([{kind:'exercise',entity:M.restore(e,entry)}]);undo=null;await openCard(e.id,m.setup,{returnTo:m.returnTo});api.toast('Previous mapping restored for future use');}finally{m.saving=false;}return true;}
 return false;
}
document.addEventListener('input',event=>{if(!api)return;const m=current(),el=event.target;if(el.matches('[data-mapping-find]')){for(const item of document.querySelectorAll('.mapping-choices button'))item.hidden=!item.textContent.toLowerCase().includes(el.value.trim().toLowerCase());}if(m?.type==='mapping-home'&&el.matches('[data-mapping-search]')){m.query=el.value;refreshHome(m);}});
document.addEventListener('change',event=>{if(!api)return;const m=current(),el=event.target;if(el.matches('[data-mapping-fractional]')){try{localStorage.setItem('workout.mappingView',JSON.stringify({...prefs(),fractional:el.checked}));}catch{api.toast('Could not save this preference');}return;}if(m?.type==='mapping-home'&&el.matches('[data-mapping-library]')){m.mine=el.value==='mine';refreshHome(m);return;}if(m?.type==='mapping-home'&&el.matches('[data-mapping-level]')){m.reviewLayer=el.value;m.tab='pending';refreshHome(m);return;}if(m?.type!=='mapping-card'||m.saving)return;
 if(el.matches('[data-mapping-scope]')){m.scopeDrafts[M.setupKey(m.setup)]={draft:clone(m.draft),detailDraft:clone(m.detailDraft),emptyConfirmed:m.emptyConfirmed,portionGroups:[...(m.portionGroups||[])]};m.setup=el.value==='default'?null:clone(m.setups[Number(el.value)]);const saved=m.scopeDrafts[M.setupKey(m.setup)];m.draft=saved?.draft||M.draft(m.base,m.setup);m.detailDraft=saved?.detailDraft||M.detailDraft(m.draft);m.portionGroups=saved?.portionGroups||[];m.emptyConfirmed=saved?saved.emptyConfirmed:!!M.scope(m.base,m.setup).muscle_attribution&&!m.draft.roles.length;redrawReview();return;}
 if(el.matches('[data-mapping-portion]')){m.detailDraft.roles=M.setPortion({roles:m.detailDraft.roles},el.dataset.mappingPortion,el.checked).roles;m.detailDraft.emphasis=m.detailDraft.emphasis.filter(x=>m.detailDraft.roles.some(r=>r.target_id===x.target_id));m.emptyConfirmed=false;const scroll=document.querySelector('.sheet-content')?.scrollTop||0;redrawReview();const content=document.querySelector('.sheet-content');if(content)content.scrollTop=scroll;document.querySelector(`[data-mapping-portion="${CSS.escape(el.dataset.mappingPortion)}"]`)?.focus({preventScroll:true});return;}
 if(el.matches('[data-anatomy-assumptions]')){m.detailDraft.assumptions=el.value;return;}
 if(el.matches('[data-emphasis]')){const id=el.dataset.target,key=el.dataset.emphasis;let x=m.detailDraft.emphasis.find(r=>r.target_id===id);if(!x){x=emphasisValue(m,id);m.detailDraft.emphasis.push(x);}x[key]=key==='relative_to'?(el.value?[el.value]:[]):el.value;x.evidence_ids=[];if(key==='level'&&x.level==='unspecified'){x.relative_to=[];x.note='';x.confidence='unspecified';}return;}
 const working=m.layer==='anatomy'?m.detailDraft:m.draft;const id=el.dataset.mappingRole||el.dataset.mappingVolume;if(id){let r=working.roles.find(r=>r.target_id===id);if(el.dataset.mappingRole){if(!el.value){working.roles=working.roles.filter(r=>r.target_id!==id);if(id===m.editGroup)m.editGroup=null;}else if(r)r.role=el.value;else working.roles.push({target_id:id,role:el.value,volume:'none'});}else if(r)r.volume=el.value;if(m.layer==='anatomy')m.detailDraft.emphasis=m.detailDraft.emphasis.filter(x=>working.roles.some(r=>r.target_id===x.target_id));m.emptyConfirmed=false;const scroll=document.querySelector('.sheet-content')?.scrollTop||0,open=[...document.querySelectorAll('.mapping-muscle-group[open]')].map(e=>e.querySelector('summary strong')?.textContent);redrawReview();document.querySelectorAll('.mapping-muscle-group').forEach(e=>{e.open=open.includes(e.querySelector('summary strong')?.textContent);});const content=document.querySelector('.sheet-content');if(content)content.scrollTop=scroll;}
 if(el.matches('[data-mapping-empty]')){m.emptyConfirmed=el.checked;if(el.checked)m.draft.roles=[];redrawReview();}
});
window.WorkoutMappingUI={init,markup,workspace,aboutReview,knownSetups,handleAction,inline,finished,openHome,volumePanel};
})();
