/* Generated catalogue; edit attribution/disciplines.json and this template. */
(function(root,factory){const api=factory(typeof module==='object'?require('./exercise-identity.js'):root?.WorkoutExerciseIdentity);if(typeof module==='object')module.exports=api;if(root)root.WorkoutDisciplines=api;})(typeof window!=='undefined'?window:null,identity=>{
'use strict';
const catalogue=__DATA__,definitions=catalogue.definitions,byId=new Map(definitions.map(d=>[d.id,d]));
// Storage, older clients and backup exports retain the full vocabulary.
const retired=new Set(['bodybuilding']);
const browseDefinitions=definitions.filter(d=>!retired.has(d.id));
const clone=v=>structuredClone(v),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalize=v=>String(v||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
function defaults(e){
 const id=e?.exercise_id||e?.id,item=Object.hasOwn(catalogue.exercises,id)?catalogue.exercises[id]:null;
 if(item)return (identity?.matches(e,item.name)??item.name===e.name)?clone(item):null;
 const source=e?.import_source;
 if(source?.status==='create')return clone(catalogue.import_variants.find(x=>x.name===e.name&&x.source_names.some(n=>normalize(n)===normalize(source.source_name)))||null);
 return null;
}
function selection(ids,roles={}){
 if(!Array.isArray(ids)||ids.some(id=>!byId.has(id))||new Set(ids).size!==ids.length)throw Error('Choose each known training discipline at most once.');
 if(!roles||Array.isArray(roles)||typeof roles!=='object'||Object.entries(roles).some(([id,role])=>!ids.includes(id)||!byId.get(id).roles.includes(role)))throw Error('Choose a valid role for a selected discipline.');
 return {disciplines:definitions.map(d=>d.id).filter(id=>ids.includes(id)),discipline_roles:Object.fromEntries(definitions.filter(d=>Object.hasOwn(roles,d.id)).map(d=>[d.id,roles[d.id]]))};
}
function resolve(e){
 if(Array.isArray(e?.disciplines))return {...selection(e.disciplines,e.discipline_roles||{}),source:'saved'};
 const d=defaults(e);return {...(d?selection(d.disciplines,d.discipline_roles):{disciplines:[],discipline_roles:{}}),source:d?'catalogue':'unclassified'};
}
function forBrowsing(r){
 return {...r,disciplines:r.disciplines.filter(id=>!retired.has(id))};
}
function summary(e){const r=forBrowsing(resolve(e));return r.disciplines.map(id=>byId.get(id).label+(r.discipline_roles[id]?' · '+catalogue.role_labels[r.discipline_roles[id]]:'')).join('; ')||'Not assigned';}
function roleLabel(e,id){return catalogue.role_labels[resolve(e).discipline_roles[id]]||'';}
function matches(e,id='',role=''){if(!id)return !role;const r=forBrowsing(resolve(e));if(id==='unclassified')return !r.disciplines.length;return r.disciplines.includes(id)&&(!role||r.discipline_roles[id]===role);}
function searchText(e){const r=forBrowsing(resolve(e));return r.disciplines.map(id=>[byId.get(id).label,...byId.get(id).aliases,catalogue.role_labels[r.discipline_roles[id]]||''].join(' ')).join(' ');}
function searchRank(e,query='',extra=''){
 if(!query.trim())return 0;
 return identity.searchRank(e,query,[extra,searchText(e)].join(' '),identity.displayName(e));
}
function matchesQuery(e,query='',extra=''){return Number.isFinite(searchRank(e,query,extra));}
function filter(context,id=''){return `<select class="discipline-filter" aria-label="Filter by training discipline" data-filter="discipline" data-context="${esc(context)}"><option value="">All training disciplines</option><option value="unclassified" ${id==='unclassified'?'selected':''}>Not assigned</option>${browseDefinitions.map(d=>`<option value="${d.id}" ${id===d.id?'selected':''}>${esc(d.label)}</option>`).join('')}</select>`;}
function roleFilter(context,id='',role=''){const d=byId.get(id);return !d?.roles.length?'':`<select aria-label="Filter by discipline role" data-filter="disciplineRole" data-context="${esc(context)}"><option value="">Any ${esc(d.label)} role</option>${d.roles.map(r=>`<option value="${r}" ${role===r?'selected':''}>${esc(catalogue.role_labels[r])}</option>`).join('')}</select>`;}
function form(e){
 const r=forBrowsing(resolve(e)),d=defaults(e),mode=Array.isArray(e.disciplines)||!d?'custom':'catalogue';
 return `<details class="discipline-editor"><summary>Training disciplines<small>${esc(r.disciplines.map(id=>byId.get(id).label).join(', ')||'Not assigned')}</small></summary><p class="sheet-note">An exercise can belong to several disciplines. This controls browsing and search.</p><label class="field">Classification<select name="discipline_mode"><option value="catalogue" ${mode==='catalogue'?'selected':''}>Use catalogue defaults${d?'':' (none available)'}</option><option value="custom" ${mode==='custom'?'selected':''}>Choose disciplines</option></select></label><div data-discipline-choices data-discipline-defaults="${esc(JSON.stringify(d?forBrowsing(selection(d.disciplines,d.discipline_roles)):{disciplines:[],discipline_roles:{}}))}">${browseDefinitions.map(item=>`<div class="discipline-choice"><label><input type="checkbox" name="disciplines" value="${item.id}" ${r.disciplines.includes(item.id)?'checked':''} ${mode==='catalogue'?'disabled':''}>${esc(item.label)}</label>${item.roles.length?`<label class="field discipline-role">Role in ${esc(item.label)}<select data-help-id="attribute.name.disciplines" name="discipline_role:${item.id}" ${mode==='catalogue'||!r.disciplines.includes(item.id)?'disabled':''}><option value="">Not specified</option>${item.roles.map(role=>`<option value="${role}" ${r.discipline_roles[item.id]===role?'selected':''}>${esc(catalogue.role_labels[role])}</option>`).join('')}</select></label>`:''}</div>`).join('')}</div><p class="sheet-note">Use competition movement for the sport’s main lifts and assistance exercise for supporting training.</p></details>`;
}
function refreshForm(form,reset=false){
 const container=form?.querySelector('[data-discipline-choices]');if(!container)return;
 const selected=[];
 const useDefaults=form.elements.discipline_mode.value==='catalogue',d=JSON.parse(container.dataset.disciplineDefaults);
 for(const input of container.querySelectorAll('[name="disciplines"]')){
  if(reset&&useDefaults)input.checked=d.disciplines.includes(input.value);input.disabled=useDefaults;
  if(input.checked)selected.push(byId.get(input.value).label);
  const role=form.elements['discipline_role:'+input.value];if(role){if(reset&&useDefaults)role.value=d.discipline_roles[input.value]||'';role.disabled=useDefaults||!input.checked;}
 }
 form.querySelector('.discipline-editor summary small').textContent=selected.join(', ')||'Not assigned';
}
function read(data,previous){
 if(!data.has('discipline_mode'))return {};
 if(data.get('discipline_mode')==='catalogue')return {disciplines:null,discipline_roles:null};
 if(data.get('discipline_mode')!=='custom')throw Error('Choose a classification mode.');
 const ids=data.getAll('disciplines');
 // Preserve saved legacy choices during edits. Never copy hidden defaults into a new override.
 for(const id of previous?.disciplines||[])if(retired.has(id)&&!ids.includes(id))ids.push(id);
 const roles=Object.fromEntries(ids.flatMap(id=>data.get('discipline_role:'+id)?[[id,data.get('discipline_role:'+id)]]:[]));return selection(ids,roles);
}
function exportExercise(e){const r=resolve(e);return {...clone(e),disciplines:r.disciplines,discipline_roles:r.discipline_roles};}
if(typeof document!=='undefined')document.addEventListener('change',event=>{const input=event.target;if(input.name==='discipline_mode'||input.name==='disciplines')refreshForm(input.closest('form'),input.name==='discipline_mode');});
return {catalogue,definitions,browseDefinitions,defaults,resolve,selection,summary,roleLabel,matches,searchText,searchRank,matchesQuery,filter,roleFilter,form,read,refreshForm,exportExercise};
});
