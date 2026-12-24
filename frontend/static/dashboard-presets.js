/* Named dashboard layouts. Writes use the same account-scoped preferences. */
(()=>{
'use strict';
let api;
const D=()=>window.WorkoutDashboard;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(action,label,extra='',cls='secondary')=>window.WorkoutUI.button({action:'dashboard-preset-'+action,html:label,className:cls,attributes:extra});
const current=()=>{const d=api.prefs().dashboard;return {d,preset:d.presets.find(p=>p.id===d.activePresetId)};};
const fingerprint=d=>JSON.stringify(D().presets(d));
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
const widget=id=>D().modules.find(w=>w.id===id);
const widgetName=id=>widget(id)?.libraryName||widget(id)?.name||id;
function toolbar(){
 const {preset}=current();
 const add=window.WorkoutUI.button({action:'dashboard-add-widget',html:api.icon('plus'),variant:'icon',attributes:'aria-label="Add widgets" title="Add widgets" aria-haspopup="dialog"'});
 return `<div class="dashboard-presets"><h2 class="dashboard-preset-title">${esc(preset.name)}</h2><div class="dashboard-editor-actions">${add}${button('manage','Presets','aria-label="Manage dashboard presets"','text-button')}</div></div>`;
}
function open(mode='manage',returnTo=null){const {d,preset}=current();api.openModal({type:'dashboard-presets',mode,category:D().presetCategory(preset),query:'',showSearch:d.presets.length>6,presetId:preset.id,name:'',start:'copy',returnTo,restoreSelector:'[data-action="dashboard-preset-manage"]'});}
function starterPreview(key){const starter=D().starters.find(s=>s.id===key);if(!starter)return '';const archive=api.prefs().analyticsArchive,selected=starter.modules.filter(id=>!archive[id]);return `<section class="dashboard-starter-preview" aria-label="Starter dashboard preview"><p>${esc(starter.description)}</p><p class="small muted">Widgets: ${selected.map(id=>esc(widgetName(id))).join(' · ')}.</p>${selected.length<starter.modules.length?'<p class="small muted">Your archived widgets stay excluded.</p>':''}</section>`;}
function summary(p){const ids=p.modules.filter(id=>widget(id)?.placement!=='header');return ids.length?(ids.length>2?[ids[0],ids.at(-1)]:ids).map(widgetName).join(' · ')+(ids.length>2?` · +${ids.length-2}`:''):p.modules.length?'Header shortcut only':'Empty dashboard';}
function thumbnail(p){const units=D().dashboardUnits(p),shown=units.slice(0,5);return `<span class="preset-thumbnail" aria-hidden="true">${shown.map(u=>`<span class="preset-thumb-unit ${u.placement==='header'?'is-header':''} ${u.merged?'is-merged':''}">${u.widgets.map(()=>'<i></i>').join('')}</span>`).join('')}${units.length>5?'<span class="preset-thumb-overflow">…</span>':''}${!units.length?'<span class="preset-thumb-empty">+</span>':''}</span>`;}
function row(p,d,m){if(m.selecting){const checked=selection(m,d).includes(p.id),current=p.id===d.activePresetId;return `<li class="preset-row is-selecting ${checked?'is-selected':''} ${current?'is-current':''}" data-preset-row="${esc(p.id)}"><button type="button" class="preset-select" data-action="dashboard-preset-bulk-toggle" data-preset-id="${esc(p.id)}" aria-label="${checked?'Deselect':'Select'} ${esc(p.name)}" aria-pressed="${checked}"><span class="preset-selection-check" aria-hidden="true">${checked?api.icon('check'):''}</span>${thumbnail(p)}<span class="preset-summary"><span class="preset-name">${esc(p.name)}</span><span class="preset-description">${esc(summary(p))}</span><span class="preset-meta">${p.modules.length} widgets${current?'<span class="preset-current">Current</span>':''}</span></span></button></li>`;}const selected=p.id===d.activePresetId,attrs=`data-preset-id="${esc(p.id)}"`,count=p.modules.length,expanded=m.optionsId===p.id;
 return `<li class="preset-row ${selected?'is-current':''}" data-preset-row="${esc(p.id)}"><button type="button" class="preset-select" data-action="dashboard-preset-select" ${attrs} aria-label="Use ${esc(p.name)}" aria-pressed="${selected}">${thumbnail(p)}<span class="preset-summary"><span class="preset-name">${esc(p.name)}</span><span class="preset-description">${esc(summary(p))}</span><span class="preset-meta">${count} ${count===1?'widget':'widgets'}${selected?`<span class="preset-current">${api.icon('check')} Current</span>`:''}</span></span></button>${button('options',api.icon('more'),`${attrs} aria-label="Options for ${esc(p.name)}" aria-expanded="${expanded}" aria-controls="preset-options-${esc(p.id)}"`,'icon-button preset-options')}${expanded?`<div id="preset-options-${esc(p.id)}" class="preset-row-actions" role="group" aria-label="Manage ${esc(p.name)}">${button('preview','Preview layout',`${attrs} aria-label="Preview ${esc(p.name)}"`,'text-button')}${button('rename','Rename',`${attrs} aria-label="Rename ${esc(p.name)}"`,'text-button')}${button('duplicate','Duplicate',`${attrs} aria-label="Duplicate ${esc(p.name)}"`,'text-button')}${button('delete',`${api.icon('trash')} Delete`,`${attrs} aria-label="Delete ${esc(p.name)}" ${d.presets.length===1?'disabled title="Keep at least one preset"':''}`,'text-button preset-delete')}</div>`:''}</li>`;
}
function visiblePresets(d,m){const terms=fold(m.query).trim().split(/\s+/).filter(Boolean);return d.presets.filter(p=>{
 if(m.category!=='all'&&D().presetCategory(p)!==m.category)return false;
 const words=fold([p.name,D().presetCategory(p),p.starterId,p.starterId==='strength-weight-loss'?'fat loss weight loss':'',...p.modules.map(id=>{const w=widget(id);return [w?.name,w?.libraryName,w?.aliases].join(' ');})].join(' '));return terms.every(t=>words.includes(t));
 });}
function controls(m,d){const counts=new Map(D().presetCategories.map(c=>[c.id,d.presets.filter(p=>D().presetCategory(p)===c.id).length]));
 return `<div class="preset-library-controls">${m.showSearch||d.presets.length>6||m.query?`<label class="preset-search">${api.icon('search')}<span class="sr-only">Search presets</span><input type="search" data-preset-search value="${esc(m.query||'')}" placeholder="Search presets or widgets…" autocomplete="off" spellcheck="false" aria-controls="preset-results"></label>`:''}<div class="preset-library-toolbar"><label class="preset-category"><span class="sr-only">Preset category</span><select data-preset-filter aria-controls="preset-results"><option value="all" ${m.category==='all'?'selected':''}>All categories (${d.presets.length})</option>${D().presetCategories.filter(c=>counts.get(c.id)||c.id===m.category).map(c=>`<option value="${c.id}" ${m.category===c.id?'selected':''}>${esc(c.name)} (${counts.get(c.id)})</option>`).join('')}</select></label>${m.selecting?button('selection-done','Done selecting','','text-button'):button('create',`${api.icon('plus')}<span>New preset</span>`,'','preset-new text-button')}</div></div>`;
}
function results(m,d){const visible=visiblePresets(d,m);return `${m.selecting?'':`<div class="preset-review-entry">${d.reviewPresetsVersion===1?'<p class="small muted">Widget review set up · Removed widgets stay removed.</p>':button('review-setup','Set up widget review','','text-button')}</div>`}<div class="preset-list-heading"><p role="status">${visible.length} ${m.query?'matching ':''}${visible.length===1?'preset':'presets'}</p>${m.selecting?button('select-visible',visible.length&&visible.every(p=>selection(m,d).includes(p.id))?'Deselect visible':'Select visible',visible.length?'':'disabled','text-button'):button('selection-start','Select','','text-button')}</div>${m.error?`<p role="alert" class="preset-error">${esc(m.error)}</p>`:''}${visible.length?`<ul class="preset-list" aria-label="Saved presets">${visible.map(p=>row(p,d,m)).join('')}</ul>`:`<div class="preset-empty"><p>No matching presets.</p>${button('clear-filters','Show all presets','','text-button')}</div>`}`;}
function preview(p){
 if(!p)return '<p class="preset-error" role="alert">This preset is no longer available.</p>';
 const units=D().dashboardUnits(p),cards=units.filter(u=>u.placement!=='header').length,header=units.some(u=>u.placement==='header');
 return `<p class="preset-preview-name">${esc(p.name)}</p><p class="small muted">${p.modules.length} widgets · ${cards} ${cards===1?'card':'cards'}${header?' · Header shortcut':''}</p><p class="sheet-note preset-sample-note">Sample data · Your settings apply when used.</p>${api.dashboardDestination(p)}`;
}
function selection(m,d=current().d){m.selected=(m.selected||[]).filter(id=>d.presets.some(p=>p.id===id));return m.selected;}
function bulkFooter(m){const {d}=current(),ids=selection(m,d),shown=new Set(visiblePresets(d,m).map(p=>p.id)),hidden=ids.filter(id=>!shown.has(id)).length;return `<div class="preset-bulk-bar"><p role="status" aria-live="polite">${ids.length} selected${hidden?` · ${hidden} outside this filter`:''}</p><div class="dashboard-preset-actions">${button('bulk-edit','Modify widgets',ids.length?'':'disabled','secondary')}${button('bulk-delete','Delete',ids.length&&ids.length<d.presets.length?'':'disabled','danger-soft')}</div>${ids.length===d.presets.length?'<p class="small muted">Keep at least one preset.</p>':''}</div>`;}
function refreshBulkFooter(m){const bar=document.querySelector('.preset-bulk-bar');if(bar)bar.outerHTML=bulkFooter(m);}
function selectRows(m,ids,focusId){rememberScroll(m);Object.assign(m,{mode:'manage',selecting:true,selected:ids,optionsId:null,status:'',focusId,focusAction:'bulk-toggle'});delete m.error;api.renderModal();}
function endSelection(m){const first=selection(m)[0];rememberScroll(m);Object.assign(m,{selecting:false,selected:[],optionsId:null,focusId:first,focusAction:'select'});delete m.error;api.renderModal();}
function bulkNames(b){return `<ul class="preset-bulk-names">${b.before.presets.filter(p=>b.ids.includes(p.id)).map(p=>`<li>${esc(p.name)}</li>`).join('')}</ul>`;}
function bulkBack(m){if(m.mode==='bulk-review'){m.mode='bulk-edit';delete m.error;api.renderModal();return;}m.mode='manage';delete m.bulk;delete m.error;m.focusId=selection(m)[0];m.focusAction='bulk-toggle';api.renderModal();}
function bulkView(m){const b=m.bulk,stale=fingerprint(current().d)!==b.original,error=m.error?`<p role="alert" class="preset-error">${esc(m.error)}</p>`:stale?'<p role="alert" class="preset-error">Your presets changed. Return to selection and review again.</p>':'';let title,body,footer;
 if(m.mode==='bulk-delete'){
  title=`Delete ${b.ids.length} ${b.ids.length===1?'preset':'presets'}?`;const remaining=b.before.presets.filter(p=>!b.ids.includes(p.id));
  body=`<p class="sheet-note">These layouts and widget settings will be removed. Your workouts are kept.</p>${bulkNames(b)}${b.ids.includes(b.before.activePresetId)?`<label class="field">Switch to<select name="presetBulkReplacement">${remaining.map(p=>`<option value="${esc(p.id)}" ${p.id===b.replacement?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>`:''}${error}`;
  footer=`<div class="dashboard-preset-actions">${button('bulk-back','Cancel')}${button('bulk-apply',`Delete ${b.ids.length} ${b.ids.length===1?'preset':'presets'}`,stale?'disabled':'','danger-soft')}</div>`;
 }else if(m.mode==='bulk-edit'){
  title='Modify widgets';const prefs=api.prefs(),selected=b.before.presets.filter(p=>b.ids.includes(p.id)),items=b.operation==='add'?D().libraryCatalogue('all',prefs).filter(w=>!prefs.analyticsArchive[w.id]):D().modules.filter(w=>selected.some(p=>p.modules.includes(w.id)));
  body=`<form id="preset-bulk-form"><details><summary>${b.ids.length} selected presets</summary>${bulkNames(b)}</details><label class="field">Action<select name="presetBulkOperation"><option value="add" ${b.operation==='add'?'selected':''}>Add widgets</option><option value="remove" ${b.operation==='remove'?'selected':''}>Remove widgets</option></select></label><div class="preset-bulk-widgets">${items.map(w=>`<label><input type="checkbox" name="presetBulkWidget" value="${esc(w.id)}" ${b.widgets.includes(w.id)?'checked':''}><span><strong>${esc(widgetName(w.id))}</strong><small>${esc(w.summary||w.description)}</small></span></label>`).join('')||'<p class="sheet-note">No widgets available for this action.</p>'}</div>${error}</form>`;
  footer=`<div class="dashboard-preset-actions">${button('bulk-back','Cancel')}<button type="submit" class="primary" form="preset-bulk-form" ${!b.widgets.length||stale?'disabled':''}>Review changes</button></div>`;
 }else{
  title='Review widget changes';body=`<p class="sheet-note">${b.plan.affected} of ${b.ids.length} presets will change.</p><div class="preset-bulk-review">${b.plan.changes.map(c=>`<article><strong>${esc(c.name)}</strong>${c.added.length?`<p>Add: ${c.added.map(id=>esc(widgetName(id))).join(', ')}</p>`:''}${c.removed.length?`<p>Remove: ${c.removed.map(id=>esc(widgetName(id))).join(', ')}</p>`:''}${c.unmerged?`<p>${c.unmerged} merged ${c.unmerged===1?'card is':'cards are'} split; remaining widgets are kept.</p>`:''}${!c.added.length&&!c.removed.length?'<p>No changes.</p>':''}</article>`).join('')}</div>${error}`;
  footer=`<div class="dashboard-preset-actions">${button('bulk-back','Back')}${button('bulk-apply','Apply changes',stale||!b.plan.affected?'disabled':'','primary')}</div>`;
 }return {title,body,footer};
}
function bulkAction(op,m,el){
 if(op==='selection-start'){selectRows(m,[],null);document.querySelector('[data-action="dashboard-preset-select-visible"]')?.focus({preventScroll:true});return true;}
 if(op==='selection-done'){endSelection(m);return true;}
 if(op==='bulk-toggle'){const ids=selection(m),id=el.dataset.presetId;selectRows(m,ids.includes(id)?ids.filter(x=>x!==id):[...ids,id],id);return true;}
 if(op==='select-visible'){const ids=selection(m),visible=visiblePresets(current().d,m).map(p=>p.id),all=visible.every(id=>ids.includes(id));selectRows(m,all?ids.filter(id=>!visible.includes(id)):[...new Set([...ids,...visible])],null);document.querySelector('[data-action="dashboard-preset-select-visible"]')?.focus({preventScroll:true});return true;}
 if(op==='bulk-back'){bulkBack(m);return true;}
 if(op==='bulk-edit'||op==='bulk-delete'){try{const before=D().presets(current().d),ids=[...selection(m,before)];if(!ids.length)throw Error('Select presets first.');if(op==='bulk-delete'&&ids.length===before.presets.length)throw Error('Keep at least one preset.');rememberScroll(m);m.bulk={before,original:fingerprint(before),ids,operation:'add',widgets:[],replacement:before.presets.find(p=>!ids.includes(p.id))?.id};m.mode=op;delete m.error;api.renderModal();}catch(e){m.error=e.message;api.renderModal();}return true;}
 if(op==='bulk-apply'){try{
  const b=m.bulk;if(!b||!['bulk-delete','bulk-review'].includes(m.mode))return true;
  if(fingerprint(current().d)!==b.original)throw Error('Your presets changed. Return to selection and review again.');
  const result=m.mode==='bulk-delete'?D().bulkPresets(current().d,b.ids,'delete',{replacement:b.replacement}):D().bulkPresets(current().d,b.ids,b.operation,{widgets:b.widgets,archive:api.prefs().analyticsArchive});
  if(!result.affected)throw Error('No widgets would change.');if(!save(result.dashboard))throw Error('Could not save these changes. Try again.');
  const message=m.mode==='bulk-delete'?`${result.affected} presets deleted.`:`${result.affected} presets updated.`;
  m.undo={before:b.before,after:fingerprint(result.dashboard),message,label:'Undo preset changes',restoreMessage:'Preset changes undone.'};m.selecting=false;m.selected=[];delete m.bulk;api.render();showList(m,message,result.dashboard.activePresetId,'select',true);
 }catch(e){m.error=e.message;api.renderModal();}return true;}
 return false;
}
function initPresetHold(){let pending=null,blockedUntil=0;
 const cancel=()=>{if(pending)clearTimeout(pending.timer);pending=null;};
 document.addEventListener('pointerdown',event=>{
  if(event.isPrimary===false){cancel();return;}blockedUntil=0;cancel();
  const m=api.getModal(),row=event.target.closest?.('.preset-row .preset-select');if(!row||m?.type!=='dashboard-presets'||m.mode!=='manage'||event.button!==0)return;
  const hold={id:event.pointerId,x:event.clientX,y:event.clientY,row,modal:m,presetId:row.dataset.presetId,fired:false};pending=hold;
  hold.timer=setTimeout(()=>{if(pending!==hold||!row.isConnected||api.getModal()!==m||m.mode!=='manage')return;hold.fired=true;blockedUntil=performance.now()+1800;window.getSelection()?.removeAllRanges();const ids=selection(m);selectRows(m,ids.includes(hold.presetId)?ids:[...ids,hold.presetId],hold.presetId);},500);
 },true);
 document.addEventListener('pointermove',event=>{if(pending?.id===event.pointerId&&!pending.fired&&Math.hypot(event.clientX-pending.x,event.clientY-pending.y)>10)cancel();},{passive:true});
 document.addEventListener('pointerup',event=>{if(pending?.id!==event.pointerId)return;if(pending.fired)blockedUntil=performance.now()+700;cancel();},true);
 document.addEventListener('pointercancel',cancel,true);document.addEventListener('scroll',()=>{if(pending&&!pending.fired)cancel();},true);window.addEventListener('blur',cancel);document.addEventListener('visibilitychange',cancel);
 document.addEventListener('contextmenu',event=>{if(event.target.closest?.('.preset-row .preset-select'))event.preventDefault();});
 document.addEventListener('click',event=>{if(performance.now()<blockedUntil&&event.target.closest?.('.preset-manager')){event.preventDefault();event.stopImmediatePropagation();}},true);
}
function reviewView(m){
 const r=m.review,stale=r&&(fingerprint(current().d)!==r.original||JSON.stringify(api.prefs().analyticsArchive)!==r.archive);
 const error=m.error||(stale?'Your presets or archive changed. Go back and review setup again.':'');
 return {title:'Set up widget review',body:`<p class="sheet-note">Seven layouts cover all ${D().modules.length} Dashboard widget choices and six merged pairs. Existing review presets will be completed; your other presets are kept.</p><div class="preset-bulk-review">${(r?.plan.changes||[]).map(p=>`<article><strong>${esc(p.name)}</strong><p>${p.created?'Create':'Complete existing preset'} · ${p.modules.length} widgets${p.mergedWidgets.length?` · ${p.mergedWidgets.length} merged pairs`:''}</p><p>${p.modules.map(id=>esc(widgetName(id))).join(' · ')}</p>${p.mergedWidgets.length?`<ul>${p.mergedWidgets.map(g=>`<li>${g.widgets.map(id=>esc(widgetName(id))).join(' + ')}</li>`).join('')}</ul>`:''}${p.removed.length?`<p>Replace ${p.removed.map(id=>esc(widgetName(id))).join(', ')} with the other Start control.</p>`:''}</article>`).join('')}</div><p class="sheet-note">Setup opens Planning &amp; starting. Remove widgets from a review preset as you approve them; setup will not add them back. Check Profile-only widgets separately. Existing feature settings still apply.</p>${error?`<p role="alert" class="preset-error">${esc(error)}</p>`:''}`,footer:`<div class="dashboard-preset-actions">${button('cancel','Cancel')}${button('review-apply','Set up reviews',!r||stale?'disabled':'','primary')}</div>`};
}
function reviewAction(op,m){
 if(op==='review-setup'){
  rememberScroll(m);Object.assign(m,{mode:'review-setup',originAction:'review-setup',review:null});delete m.error;
  try{const p=api.prefs();m.review={original:fingerprint(p.dashboard),archive:JSON.stringify(p.analyticsArchive),plan:D().reviewPresetPlan(p.dashboard,{archive:p.analyticsArchive})};}catch(e){m.error=e.message;}
  api.renderModal();document.querySelector('[aria-label="Back to presets"]')?.focus({preventScroll:true});return true;
 }
 if(op==='review-apply'){
  if(m.mode!=='review-setup'||!m.review)return true;
  try{const p=api.prefs(),r=m.review;
   if(fingerprint(p.dashboard)!==r.original||JSON.stringify(p.analyticsArchive)!==r.archive)throw Error('Your presets or archive changed. Go back and review setup again.');
   const plan=D().reviewPresetPlan(p.dashboard,{archive:p.analyticsArchive});
   if(!save(plan.dashboard))throw Error('Could not save review presets on this device. Nothing was set up. Try again.');
   api.closeModal();api.render();
  }catch(e){m.error=e.message;api.renderModal();}
  return true;
 }
 return false;
}
function markup(m){const {d,preset}=current(),target=d.presets.find(p=>p.id===m.presetId);let body,title='Dashboard presets',footer='';
 if(m.mode==='review-setup'){({title,body,footer}=reviewView(m));}
 else if(m.mode.startsWith('bulk-')){({title,body,footer}=bulkView(m));}
 else if(m.mode==='create'||m.mode==='rename'){
  title=m.mode==='create'?'New preset':'Rename preset';
  body=`<form id="dashboard-preset-form" autocomplete="off"><label class="field">Preset name<input id="dashboard-preset-name" name="layoutTitle" type="text" maxlength="60" required autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="e.g. Strength days" ${m.error?'aria-invalid="true" aria-describedby="preset-error"':''} value="${esc(m.name)}"></label>${m.mode==='create'?`<label class="field">Start with<select name="presetStart"><option value="copy" ${m.start==='copy'?'selected':''}>Copy ${esc(target?.name||preset.name)}</option><option value="empty" ${m.start==='empty'?'selected':''}>Empty dashboard</option><optgroup label="Starter dashboards">${D().starters.map(s=>`<option value="${s.id}" ${m.start===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</optgroup></select></label>${starterPreview(m.start)}<p class="small muted">Your new preset becomes the current dashboard.</p>`:`<p class="small muted">Only the name changes. Its widgets and settings stay the same.</p>`}${m.error?`<p id="preset-error" role="alert" class="preset-error">${esc(m.error)}</p>`:''}</form>`;
  footer=`<div class="dashboard-preset-actions">${button('cancel','Cancel','','secondary')}<button type="submit" form="dashboard-preset-form" class="primary">${m.mode==='create'?'Create preset':'Save name'}</button></div>`;
 }else if(m.mode==='delete'){
  title='Delete preset?';const next=d.presets.filter(p=>p.id!==m.presetId)[Math.min(d.presets.findIndex(p=>p.id===m.presetId),d.presets.length-2)];
  body=`<p class="preset-delete-name">${esc(target?.name||'Unavailable preset')}</p><p class="sheet-note">This removes its layout and widget settings. Your workouts are kept.</p>${target?.id===d.activePresetId&&next?`<p class="small muted">Your dashboard will switch to <strong>${esc(next.name)}</strong>.</p>`:''}${m.error?`<p role="alert" class="preset-error">${esc(m.error)}</p>`:''}`;
  footer=`<div class="dashboard-preset-actions">${button('cancel','Cancel')}${button('confirm-delete','Delete preset','','danger-soft')}</div>`;
 }else if(m.mode==='preview'){
  title='Layout preview';body=(m.error?`<p role="alert" class="preset-error">${esc(m.error)}</p>`:'')+preview(target);footer=`<div class="dashboard-preset-actions">${button('cancel','Back to presets')}${target?button('select',target.id===d.activePresetId?'Current preset':'Use preset',`data-preset-id="${esc(target.id)}" ${target.id===d.activePresetId?'disabled':''}`,'primary'):''}</div>`;
 }else{
  m.showSearch=m.showSearch||d.presets.length>6;
  if(m.category!=='all'&&!D().presetCategories.some(c=>c.id===m.category))m.category='all';
  body=`<section id="preset-results" aria-label="Preset results">${results(m,d)}</section>`;
  const status=m.status||m.undo?.message;if(m.selecting)footer=bulkFooter(m);else if(status)footer=`<div class="preset-feedback"><p class="preset-status small" role="status">${esc(status)}</p>${m.undo?button('undo','Undo',`aria-label="${m.undo.label||'Undo preset switch'}"`,'text-button'):''}</div>`;
 }
 let html=api.sheet(title,body,footer,true).replace('class="modal-backdrop"','class="modal-backdrop preset-backdrop"').replace('class="sheet large"','class="sheet large preset-manager"');
 if(m.mode==='preview')html=html.replace('large preset-manager','large preset-manager library-destination');
 if(m.mode==='manage')html=html.replace('<div class="sheet-content">',controls(m,d)+'<div class="sheet-content">');
 else html=html.replace('<span class="sheet-heading-side"></span>',()=>'<span class="sheet-heading-side">'+button('cancel',api.icon('back'),'aria-label="Back to presets"','icon-button')+'</span>');
 return html;
}
function save(d){const p=api.prefs();p.dashboard=d;return api.savePrefs(p);}
function rememberScroll(m){m.listScroll=document.querySelector('.preset-manager .sheet-content')?.scrollTop||0;}
function showList(m,status='',focusId=m.presetId,focusAction='options',reveal=false){const {d}=current(),target=d.presets.find(p=>p.id===focusId);if(reveal&&target){m.category=D().presetCategory(target);m.query='';}Object.assign(m,{mode:'manage',status,focusId,focusAction,optionsId:null});if(!focusId)m.focusCategory=true;delete m.error;api.renderModal();}
function afterRender(m){if(m?.type!=='dashboard-presets')return;syncViewport();if(m.mode!=='manage')return;const content=document.querySelector('.preset-manager .sheet-content');if(content)content.scrollTop=m.listScroll||0;
 let target;if(m.focusCategory||m.focusNew){target=document.querySelector(m.focusNew?'[data-action="dashboard-preset-create"]':'[data-preset-filter]');delete m.focusCategory;delete m.focusNew;}else if(m.focusId){target=document.querySelector(`[data-action="dashboard-preset-${m.focusAction||'select'}"][data-preset-id="${m.focusId}"]`)||document.querySelector('[data-preset-filter]');delete m.focusId;delete m.focusAction;}
 if(target){target.focus({preventScroll:true});target.closest('.preset-row')?.scrollIntoView({block:'nearest'});}
}
function syncViewport(){const backdrop=document.querySelector('.preset-backdrop'),v=window.visualViewport;if(!backdrop||!v)return;backdrop.style.top=`${v.offsetTop}px`;backdrop.style.height=`${v.height}px`;}
function copyName(d,name){let n=1,label;do{const suffix=n===1?' copy':` copy ${n}`;label=name.slice(0,60-suffix.length)+suffix;n++;}while(d.presets.some(p=>p.name.toLocaleLowerCase()===label.toLocaleLowerCase()));return label;}
function handleAction(action,el){if(!action.startsWith('dashboard-preset-'))return false;const op=action.slice('dashboard-preset-'.length),m=api.getModal();if(op==='manage'){open('manage',m);return true;}if(m?.type!=='dashboard-presets')return true;
 if(op==='done'){api.closeModal();return true;}
 if(reviewAction(op,m))return true;
 if(bulkAction(op,m,el))return true;
 if(op==='clear-filters'){Object.assign(m,{category:'all',query:'',optionsId:null,listScroll:0,focusCategory:true});delete m.error;api.renderModal();return true;}
 if(op==='category'){if(m.mode==='manage'&&D().presetCategories.some(c=>c.id===el?.dataset.presetCategory)){Object.assign(m,{category:el.dataset.presetCategory,optionsId:null,listScroll:0,focusCategory:true});delete m.error;api.renderModal();}return true;}
 if(op==='options'){rememberScroll(m);m.optionsId=m.optionsId===el.dataset.presetId?null:el.dataset.presetId;m.focusId=el.dataset.presetId;m.focusAction='options';api.renderModal();return true;}
 if(['create','rename','duplicate','delete','preview'].includes(op)){const {d,preset}=current(),target=op==='create'?preset:d.presets.find(p=>p.id===el?.dataset.presetId);if(!target){m.error='This preset is no longer available.';api.renderModal();return true;}rememberScroll(m);Object.assign(m,{mode:op==='duplicate'?'create':op,presetId:target.id,name:op==='rename'?target.name:op==='duplicate'?copyName(d,target.name):'',start:'copy',status:'',originAction:op,optionsId:null});delete m.error;api.renderModal();document.querySelector('[aria-label="Back to presets"]')?.focus({preventScroll:true});}
 else if(op==='cancel'){if(m.mode==='review-setup'){showList(m);document.querySelector('[data-action=dashboard-preset-review-setup]')?.focus({preventScroll:true});return true;}if(m.mode.startsWith('bulk-')){bulkBack(m);return true;}if(m.originAction==='create'){Object.assign(m,{mode:'manage',status:'',focusNew:true});delete m.error;api.renderModal();}else showList(m);}
 else if(op==='select'){try{const id=el.dataset.presetId,before=D().presets(current().d);if(before.activePresetId===id)return true;if(m.mode==='manage')rememberScroll(m);const next=D().selectPreset(before,id);if(!save(next))throw Error('Could not switch presets. Try again.');m.undo={before,after:fingerprint(next),message:`${next.presets.find(p=>p.id===id).name} is now current.`};api.render();showList(m,`${next.presets.find(p=>p.id===id).name} is now current.`,id,'select');}catch(e){m.error=e.message;api.renderModal();}}
 else if(op==='undo'){try{const undo=m.undo;if(!undo)return true;if(fingerprint(current().d)!==undo.after){delete m.undo;throw Error('Your layouts changed after this action. Review the current presets instead.');}if(!save(undo.before))throw Error(undo.label?'Could not undo these changes. Try again.':'Could not undo the switch. Try again.');delete m.undo;api.render();showList(m,undo.restoreMessage||'Previous preset restored.',undo.before.activePresetId,'select');}catch(e){m.error=e.message;api.renderModal();}}
 else if(op==='confirm-delete'){try{const {d}=current(),name=d.presets.find(p=>p.id===m.presetId)?.name,next=D().deletePreset(d,m.presetId);if(!save(next))throw Error('Could not save presets on this device. Try again.');delete m.undo;api.render();showList(m,`${name} deleted.`,d.activePresetId===m.presetId?next.activePresetId:next.presets.find(p=>m.category==='all'||D().presetCategory(p)===m.category)?.id,'select',d.activePresetId===m.presetId);}catch(e){m.error=e.message;api.renderModal();}}
 return true;
}
function init(host){api=host;initPresetHold();
 document.addEventListener('change',e=>{const m=api.getModal();if(m?.type!=='dashboard-presets'||!m.bulk)return;const b=m.bulk;
  if(e.target.name==='presetBulkReplacement')b.replacement=e.target.value;
  if(e.target.name==='presetBulkOperation'){b.operation=e.target.value;b.widgets=[];api.renderModal();document.querySelector('[name=presetBulkOperation]')?.focus({preventScroll:true});}
  if(e.target.name==='presetBulkWidget'){b.widgets=[...document.querySelectorAll('[name=presetBulkWidget]:checked')].map(el=>el.value);const submit=document.querySelector('[form=preset-bulk-form]');if(submit)submit.disabled=!b.widgets.length||fingerprint(current().d)!==b.original;}
 });
 document.addEventListener('submit',e=>{if(e.target.id!=='preset-bulk-form')return;e.preventDefault();const m=api.getModal();if(m?.type!=='dashboard-presets'||m.mode!=='bulk-edit')return;try{const b=m.bulk;if(fingerprint(current().d)!==b.original)throw Error('Your presets changed. Return to selection and review again.');b.plan=D().bulkPresets(b.before,b.ids,b.operation,{widgets:b.widgets,archive:api.prefs().analyticsArchive});m.mode='bulk-review';delete m.error;api.renderModal();document.querySelector('.sheet-header [data-action="dashboard-preset-cancel"]')?.focus({preventScroll:true});}catch(error){m.error=error.message;api.renderModal();}});
 document.addEventListener('keydown',e=>{const m=api.getModal();if(e.key!=='Escape'||m?.type!=='dashboard-presets')return;if(m.mode.startsWith('bulk-')){e.preventDefault();e.stopImmediatePropagation();bulkBack(m);}else if(m.mode==='manage'&&m.selecting){e.preventDefault();e.stopImmediatePropagation();endSelection(m);}},true);
 window.visualViewport?.addEventListener('resize',syncViewport,{passive:true});window.visualViewport?.addEventListener('scroll',syncViewport,{passive:true});
 document.addEventListener('keydown',e=>{const m=api.getModal();if(e.key==='Escape'&&m?.type==='dashboard-presets'&&m.mode==='manage'&&m.optionsId){e.preventDefault();e.stopImmediatePropagation();const id=m.optionsId;rememberScroll(m);m.optionsId=null;m.focusId=id;m.focusAction='options';api.renderModal();}},true);
 document.addEventListener('input',e=>{const m=api.getModal();if(m?.type!=='dashboard-presets')return;if(e.target.matches('[data-preset-search]')){m.query=e.target.value;m.showSearch=true;m.optionsId=null;m.listScroll=0;delete m.error;const root=document.getElementById('preset-results');if(root)root.innerHTML=results(m,current().d);if(m.selecting)refreshBulkFooter(m);const content=root?.closest('.sheet-content');if(content)content.scrollTop=0;return;}if(e.target.closest('form')?.id==='dashboard-preset-form'&&e.target.name==='layoutTitle')m.name=e.target.value;});
 document.addEventListener('change',e=>{if(api.getModal()?.type!=='dashboard-presets')return;const m=api.getModal();if(e.target.matches('[data-preset-filter]')){Object.assign(m,{category:e.target.value,optionsId:null,listScroll:0,focusCategory:true});delete m.error;api.renderModal();return;}if(e.target.name!=='presetStart')return;const previous=D().starters.find(s=>s.id===m.start);m.start=e.target.value;const next=D().starters.find(s=>s.id===m.start);if(next&&(!m.name.trim()||previous&&m.name===D().starterName(current().d,previous.id)))m.name=D().starterName(current().d,next.id);api.renderModal();document.querySelector('[name=presetStart]')?.focus({preventScroll:true});});
 document.addEventListener('submit',e=>{if(e.target.id!=='dashboard-preset-form')return;e.preventDefault();const m=api.getModal();if(m?.type!=='dashboard-presets')return;m.name=e.target.elements.layoutTitle.value;m.start=e.target.elements.presetStart?.value||'copy';try{const {d}=current();const next=m.mode==='rename'?D().renamePreset(d,m.presetId,m.name):D().starters.some(s=>s.id===m.start)?D().createStarterPreset(d,m.start,crypto.randomUUID(),m.name,api.prefs().analyticsArchive):D().createPreset(m.start==='empty'?d:D().selectPreset(d,m.presetId),m.name,crypto.randomUUID(),m.start!=='empty');if(!save(next))throw Error('Could not save presets on this device. Try again.');const renamed=m.mode==='rename';delete m.undo;api.render();showList(m,renamed?'Preset renamed.':'Preset created.',renamed?m.presetId:next.activePresetId,renamed?'options':'select',true);}catch(error){m.error=error.message;api.renderModal();document.getElementById('dashboard-preset-name')?.focus({preventScroll:true});}});
}
window.WorkoutDashboardPresets={init,toolbar,markup,handleAction,afterRender};
})();
