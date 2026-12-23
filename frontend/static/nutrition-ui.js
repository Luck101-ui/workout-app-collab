/* Daily macro display and manual logging. Records stay in the account's device store. */
(()=>{
'use strict';
let host,selectedDate=null;
const N=()=>window.WorkoutNutrition,S=()=>window.WorkoutStore;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={calories:'Energy',protein:'Protein',carbs:'Carbs',fat:'Fats'},fmt=n=>Number(n).toLocaleString(undefined,{maximumFractionDigits:2});
const data=()=>host.data().nutrition||N().empty(),date=()=>selectedDate||N().today();
const settings=()=>host.prefs().dashboard.widgetSettings.macros||{},source=()=>settings().source||'manual',unit=()=>N().energyUnit(settings().energyUnit);
const energy=(value,u=unit())=>N().displayEnergy(value,u);
const button=(name,label,attrs='',style='secondary')=>window.WorkoutUI.button({action:'nutrition-'+name,html:label,className:style,attributes:`data-help-id="action.nutrition-${name}" ${attrs}`});
function metric(key,value,target,hasData,detailed=false){const u=key==='calories'?unit():'g',amount=key==='calories'?energy(value):value,goal=key==='calories'?energy(target):target;return `<div class="nutrition-metric nutrition-${key}"><span ${key==='calories'&&!detailed?'class="visually-hidden"':''}>${labels[key]}</span><strong>${hasData?fmt(amount):'—'} <small>${u}</small></strong>${detailed&&goal?`<progress max="${goal}" value="${Math.min(amount,goal)}" aria-label="${labels[key]}: ${fmt(amount)} of ${fmt(goal)} ${u}"></progress><small>${fmt(goal)} ${u} target${amount>goal?` · ${fmt(amount-goal)} over`:''}</small>`:''}</div>`;}
function weekMarkup(){const s=N().summary(data(),date(),source()),w=window.WorkoutNeeds.nutritionWeek(data(),N().summary,date(),source());return `<section class="nutrition-week"><strong>Last 7 days</strong><p class="small muted">${w.logged}/7 days with entries · averages use logged days only</p><div class="nutrition-macros">${N().fields.map(k=>metric(k,w.averages[k],null,w.logged>0)).join('')}</div><details><summary>Daily totals and chosen targets</summary><ul class="needs-list">${w.days.map(d=>`<li><span>${esc(d.date)}</span><strong>${d.hasData?fmt(energy(d.totals.calories))+' '+unit():'Not logged'}</strong></li>`).join('')}</ul><p class="small muted">${N().fields.filter(k=>data().targets[k]).map(k=>labels[k]+': '+fmt(k==='calories'?energy(data().targets[k]):data().targets[k])+' '+(k==='calories'?unit():'g')+' daily target').join(' · ')||'No daily targets set.'}</p></details>${button('entries','Open food log','','text-button')}${button('settings','Macros settings','','text-button')}</section>`;}
function render(){
 if(settings().view==='week')return weekMarkup();
 const state=data(),s=N().summary(state,date(),source()),manual=source()==='manual',day=date()===N().today()?'Today':date(),caption=`${day} · ${manual?'Manual':s.source}`;
 return `<section class="focus-widget nutrition-widget" data-focus-widget="macros" aria-label="Macros"><div class="nutrition-top"><div class="nutrition-energy">${metric('calories',s.totals.calories,null,s.hasData)}${button('entries',esc(caption),'aria-label="View macro log" title="'+esc(caption)+'"','text-button nutrition-context')}</div><div class="nutrition-actions">${manual?button('log','<span aria-hidden="true">+</span>','aria-label="Log food" title="Log food"','icon-button'):''}${button('settings','<span aria-hidden="true">···</span>','aria-label="Macros settings" title="Macros settings" aria-haspopup="dialog"','icon-button')}</div></div><div class="nutrition-macros">${N().fields.slice(1).map(k=>metric(k,s.totals[k],null,s.hasData)).join('')}</div></section>`;
}
function input(key,value,optional=false,u=unit()) {return `<label>${labels[key]} (${key==='calories'?u:'g'})<input name="${key}" type="number" inputmode="decimal" min="0" max="${key==='calories'?N().displayEnergy(100000,u):10000}" step="any" value="${esc(value??'')}" ${optional?'':'required'}></label>`;}
function formValues(form){return Object.fromEntries(new FormData(form).entries());}
const canonicalValues=(values,u)=>({...values,calories:N().readEnergy(values.calories,u)});
function openEntry(id){const record=data().entries.find(e=>e.id===id);host.openModal({type:'nutrition-entry',record:record?structuredClone(record):null,energyUnit:unit(),values:record?{...record,calories:record.calories_estimated?'':energy(record.calories)}:{date:date(),name:'',calories:'',protein:'',carbs:'',fat:''},returnTo:host.getModal(),error:''});}
function modal(m){
 if(m.type==='nutrition-entry')return host.sheet(m.record?'Edit food':'Log food',`<form id="nutrition-entry-form"><fieldset ${m.saving?'disabled':''}><label>Date<input type="date" name="date" value="${esc(m.values.date)}" max="${N().today()}" required></label><label>Food or meal<input name="name" maxlength="120" value="${esc(m.values.name)}" placeholder="e.g. Lunch" required></label><div class="nutrition-form-grid">${N().fields.map(k=>input(k,m.values[k],k==='calories',m.energyUnit)).join('')}</div><p class="small muted">Energy is optional. Leave it blank to estimate from protein, carbs and fats. Enter 0 for any absent macro. Saved on this device only.</p>${m.error?`<p role="alert">${esc(m.error)}</p>`:''}</fieldset></form>`,`${m.record?button('delete',m.confirmDelete?'Confirm delete':'Delete entry',m.saving?'disabled':'','text-button'):''}<button type="submit" form="nutrition-entry-form" class="primary" ${m.saving?'disabled':''}>${m.saving?'Saving…':'Save entry'}</button>`);
 if(m.type==='nutrition-entries'){
  const state=data(),s=N().summary(state,date(),source()),manual=source()==='manual';
  return host.sheet('Macro log',`<div class="nutrition-details"><div class="nutrition-day"><label>Day<input type="date" data-nutrition-date value="${date()}" max="${N().today()}" aria-label="Macro log date"></label>${date()!==N().today()?button('today','Today','','text-button'):''}</div><p class="small muted nutrition-source">${esc(s.source)}</p>${metric('calories',s.totals.calories,state.targets.calories,s.hasData,true)}<div class="nutrition-macros">${N().fields.slice(1).map(k=>metric(k,s.totals[k],state.targets[k],s.hasData,true)).join('')}</div>${s.estimated?'<p class="small muted">Includes energy estimated from macros (4 kcal/g protein, 4 kcal/g carbs, 9 kcal/g fats).</p>':''}${s.captured_at?`<p class="small muted">Last received ${esc(new Date(s.captured_at).toLocaleString())}. Saved snapshot; not a live connection.</p>`:''}${!manual?'<p class="small muted">Tracker totals are read-only. Manual entries remain separate.</p>':''}<div class="nutrition-entries">${s.entries.map(e=>`<article><div><strong>${esc(e.name)}</strong><p class="small muted">${fmt(energy(e.calories))} ${unit()}${e.calories_estimated?' (estimated)':''} · P ${fmt(e.protein)} / C ${fmt(e.carbs)} / F ${fmt(e.fat)} g</p></div>${button('edit','Edit',`data-id="${esc(e.id)}" aria-label="Edit ${esc(e.name)}"`,'text-button')}</article>`).join('')||(!s.hasData?`<p>${manual?'No entries for this day. Log a meal or a daily total to begin.':'No tracker data for this day.'}</p>`:'')}</div></div>`,`${manual?button('log','Log food','','primary'):''}${button('done','Done')}`);
 }
 if(m.type==='nutrition-settings'){
  const providers=[...new Map(data().snapshots.map(s=>[s.provider_id,s.provider_name])).entries()];
  return host.sheet('Macros settings',`<form id="nutrition-settings-form"><fieldset ${m.saving?'disabled':''}><label>Energy unit<select name="energyUnit"><option value="kcal" ${m.energyUnit==='kcal'?'selected':''}>Calories (kcal)</option><option value="kJ" ${m.energyUnit==='kJ'?'selected':''}>Kilojoules (kJ)</option></select></label><label>Display source<select name="source"><option value="manual" ${m.source==='manual'?'selected':''}>Manual · This device</option>${providers.map(([id,name])=>`<option value="${esc(id)}" ${m.source===id?'selected':''}>${esc(name)}</option>`).join('')}<option disabled>Another tracker · Not connected</option></select></label><p class="small muted">Manual logs work offline on this device. Tracker connections will be added later. Each source is shown separately.</p><label class="field">Dashboard view<select name="view"><option value="day" ${m.view!=='week'?'selected':''}>Today</option><option value="week" ${m.view==='week'?'selected':''}>Last 7 days</option></select></label><h3>Daily targets</h3><p class="small muted">Optional targets you choose, shared across your dashboards on this device. Leave blank to show totals only. View progress in the macro log.</p><div class="nutrition-form-grid">${N().fields.map(k=>input(k,m.values[k],true,m.energyUnit)).join('')}</div>${m.error?`<p role="alert">${esc(m.error)}</p>`:''}</fieldset></form>`,`<button type="submit" form="nutrition-settings-form" class="primary" ${m.saving?'disabled':''}>Save settings</button>`);
 }
 return null;
}
async function submit(form){const m=host.getModal();if(m.saving)return;m.values=formValues(form);m.error='';m.confirmDelete=false;
 try{
  const values=canonicalValues(m.values,m.energyUnit);
  if(m.type==='nutrition-entry'){N().entry(values);m.saving=true;host.renderModal();await S().saveNutritionEntry({...m.record,...values});selectedDate=m.values.date;host.closeModal();host.render();host.toast('Entry saved on this device');}
  else {m.source=m.values.source;N().targets(values);if(m.presetId!==host.prefs().dashboard.activePresetId)throw Error('The dashboard changed. Reopen Macros settings.');m.saving=true;host.renderModal();await S().setNutritionTargets(values);if(!window.WorkoutPreferences.saveDashboardWidgetSettings('macros',{...settings(),source:m.source,energyUnit:m.energyUnit,view:m.values.view==='week'?'week':'day'},m.presetId))throw Error('Targets saved. Display settings could not be saved; try again.');host.closeModal();host.render();host.toast('Macro settings saved');}
 }catch(e){m.saving=false;m.error=e.message;host.renderModal();}
}
function refreshDate(){host.render();if(host.getModal()?.type==='nutrition-entries')host.renderModal();}
async function click(el){const name=el.dataset.action.slice(10),m=host.getModal();
 if(name==='log')openEntry();
 if(name==='edit')openEntry(el.dataset.id);
 if(name==='entries')host.openModal({type:'nutrition-entries',restoreSelector:'[data-action="nutrition-entries"]'});
 if(name==='today'){selectedDate=null;refreshDate();}
 if(name==='done')host.closeModal();
 if(name==='settings')host.openModal({type:'nutrition-settings',view:settings().view||'day',source:source(),energyUnit:unit(),presetId:host.prefs().dashboard.activePresetId,values:{...data().targets,calories:data().targets.calories==null?'':energy(data().targets.calories)},restoreSelector:'[data-action="nutrition-settings"]',error:''});
 if(name==='delete'&&m?.record&&!m.saving){
  m.values=formValues(document.getElementById('nutrition-entry-form'));
  if(!m.confirmDelete){m.confirmDelete=true;host.renderModal();return;}
  m.saving=true;host.renderModal();try{await S().removeNutritionEntry(m.record.id,m.record.version);host.closeModal();host.render();host.toast('Entry deleted');}catch(e){m.saving=false;m.error=e.message;host.renderModal();}
 }
}
function changeUnit(select){
 const m=host.getModal();if(m?.type!=='nutrition-settings'||m.saving)return;
 const form=select.form,input=form.elements.calories,next=N().energyUnit(select.value);
 if(input.validity.badInput||!input.validity.valid){select.value=m.energyUnit;input.reportValidity();return;}
 m.values=formValues(form);m.source=m.values.source;m.view=m.values.view;
 try{m.values.calories=m.values.calories===''?'':N().displayEnergy(N().readEnergy(m.values.calories,m.energyUnit),next);m.energyUnit=next;m.error='';host.renderModal();document.querySelector('#nutrition-settings-form [name="energyUnit"]')?.focus();}catch(e){select.value=m.energyUnit;m.error=e.message;host.toast(e.message);}
}
function init(value){host=value;
 document.addEventListener('click',e=>{const el=e.target.closest?.('[data-action^="nutrition-"]');if(!el||el.disabled)return;e.preventDefault();e.stopImmediatePropagation();click(el).catch(err=>host.toast(err.message));},true);
 document.addEventListener('change',e=>{if(e.target.matches('#nutrition-settings-form [name="energyUnit"]')){changeUnit(e.target);return;}if(!e.target.matches('[data-nutrition-date]'))return;if(N().validDate(e.target.value)&&e.target.value<=N().today()){selectedDate=e.target.value;refreshDate();}else e.target.value=date();},true);
 document.addEventListener('submit',e=>{if(!['nutrition-entry-form','nutrition-settings-form'].includes(e.target.id))return;e.preventDefault();e.stopImmediatePropagation();submit(e.target);},true);
}
window.WorkoutNutritionUI={init,render,modal};
})();
