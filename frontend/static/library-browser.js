/* Shared content libraries. Downloads, saved records and page placement stay distinct. */
(()=>{
'use strict';
let api;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={template:'Template library',weekly:'Weekly-plan library',basic:'Analytics tools'};
const fieldHelp={query:['Search this library','Filter names, descriptions and available metadata in this library. Saved items are retained.'],sort:['Sort the library','Change the display order. Page order in Added lets you rearrange analytics tools.'],filter:['Filter the library','Show items by download or archive status. Filtering does not remove content.'],kind:['Library type','Switch between reusable workout templates and weekly plans. Manage saved items on the Templates and weekly-plan pages. My templates and My plans contain saved copies. Explore offers the catalogue. Shared with you opens your incoming items.']};
const hint=(title,copy)=>`data-help-topic="${esc(title)}" data-help-copy="${esc(copy)}"`;
const button=(action,label,attrs='',cls='secondary')=>window.WorkoutUI.button({action:'library-browser-'+action,html:label,className:cls,attributes:attrs});
const field=(name)=>`data-library-browser-field="${name}" id="library-browser-${name}" ${hint(...fieldHelp[name])}`;
const key=(prefix,id)=>'library-'+prefix+'-'+encodeURIComponent(id);
const library=()=>window.WorkoutSplitLibrary;
const dataset=()=>api.getData()||{};
const isManager=m=>m?.type==='library-browser';
function remember(m){if(!isManager(m))return;m.scroll=document.querySelector('#modal-root .sheet-content')?.scrollTop||0;m.focusId=document.activeElement?.id||'';}
function canAddTraining(m){
 const p=api.prefs();
 return p.templates||(m.kind==='weekly'&&window.WorkoutSetupApplication.focused(p));
}
function open(kind='template',tab=null,returnTo=null,restoreSelector='',weekPreset=null){
 if(kind==='basic'&&tab!=='archive'){window.WorkoutDashboardBrowser.openAnalytics('basic',returnTo,restoreSelector);return;}
 api.openModal({type:'library-browser',kind:labels[kind]?kind:'template',tab:normalizeTab(kind,tab),query:'',sort:'default',filter:'all',scroll:0,returnTo,restoreSelector,weekPreset});
}
function normalizeTab(kind,tab){
 if(kind==='basic')return ['added','archive'].includes(tab)?tab:'browse';
 return ['created','browse','archive'].includes(tab)?tab:'created';
}
// Imports have stable library IDs. Names, folders and editable notes are not provenance.
function presetSource(x,kind){
 const match=/^split-(.+)-v(\d+)(?:-(single|day)-(\d+))?$/.exec(x.id);
 if(!match||(kind==='weekly'?!!match[3]:!match[3]))return null;
 return {pack:library().packs.find(p=>p.id===match[1]),version:Number(match[2]),index:match[4]===undefined?null:Number(match[4])};
}
// Attachments can use a downloaded pack without installing a copy in Training.
// A saved item takes precedence, including its edits or archive state.
function attachmentItems(kind){
 const L=library(),weekly=kind==='weekly',data=dataset();
 const records=data[weekly?'weekly_plans':'templates']||[],ids=new Set(records.map(x=>x.id));
 const items=records.filter(x=>!x.deleted&&!x.archived&&!x.adaptive).map(x=>({
  id:x.id,name:x.name,count:weekly?x.slots.length:x.exercises.length,
  group:x.id.startsWith('shared-')?'friends':presetSource(x,kind)?'library':'created',
  detail:weekly?'':x.folder,record:x
 }));
 for(const x of weekly?L.packs:L.singles){
  const pack=weekly?x:x.pack,base=L.recordId(pack);
  if(!L.isDownloaded(pack.id))continue;
  if(weekly?ids.has(base):ids.has(base+'-single-'+x.index)||ids.has(base+'-day-'+x.index))continue;
  items.push({id:x.id,name:x.name,group:'downloads',count:weekly?x.days.length:x.exercises.length,detail:weekly?pack.goal:pack.name});
 }
 return items.sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base',numeric:true}));
}
function rows(m,savedOnly=false){
 const L=library(),data=dataset(),p=api.prefs();
 if(m.kind==='basic')return window.WorkoutDashboard.widgets('basic').map(w=>({...w,id:w.id,description:w.description,archived:!!p.analyticsArchive[w.id],status:p.analyticsArchive[w.id]?'Archived':p.analyticsWidgets.basic.includes(w.id)?'Added':'Included',added:p.analyticsWidgets.basic.includes(w.id),origin:'tool',meta:'Included · Basic Analytics',order:p.analyticsWidgets.basic.indexOf(w.id)}));
 const saved=(data[m.kind==='weekly'?'weekly_plans':'templates']||[]).filter(x=>!x.deleted&&(!x.adaptive||m.weekPreset)).map(x=>{const source=presetSource(x,m.kind);return {...x,origin:'saved',created:!source,focus:source?.pack?.goal||x.folder||'',status:x.archived?'Archived':source?'Saved from library':x.id.startsWith('shared-')?(x.notes?.startsWith('Shared by ')?x.notes.split('\n')[0]:'From a friend'):'Created by you',added:true,meta:m.kind==='weekly'?`${x.slots.length} sessions / week`:`${x.exercises.length} exercises${x.folder?' · '+x.folder:''}`};});
 if(savedOnly)return saved;
 if(m.tab==='created')return saved;
 if(m.tab==='archive'||m.tab==='added')return saved;
 const presets=(m.kind==='weekly'?L.packs:L.singles).map(x=>{
  const pack=m.kind==='weekly'?x:x.pack,base=L.recordId(pack);
  const matches=saved.filter(s=>m.kind==='weekly'?s.id===base:[base+'-single-'+x.index,base+'-day-'+x.index].includes(s.id));
  const added=matches.find(s=>!s.archived)||matches[0];
  return {...x,pack,origin:'preset',added,focus:pack.goal,description:pack.description,status:added?(added.archived?'Archived':'Saved from library'):pack.starter?'Included':L.isDownloaded(pack.id)?'Downloaded':'Not downloaded',meta:m.kind==='weekly'?`${pack.days.length} days / week · ${pack.goal}`:`${x.exercises?.length??x.exerciseCount} exercises · ${pack.goal}`};
 });
 return presets;
}
function visibleRows(m){
 let result=rows(m);const q=(m.query||'').trim().toLocaleLowerCase();
 if(m.tab==='archive')result=result.filter(x=>x.archived);
 else result=result.filter(x=>!x.archived&&!x.added?.archived);
 if(m.kind==='basic'&&m.tab==='added')result=result.filter(x=>x.added);
 if(m.tab==='browse'&&m.filter!=='all')result=result.filter(x=>m.filter.startsWith('goal:')?x.pack?.goal===m.filter.slice(5):m.filter.startsWith('days:')?x.pack?.days.length===Number(m.filter.slice(5)):m.filter==='added'?x.added:m.filter==='available'?!x.added:m.filter==='included'?x.pack?.starter:m.filter==='downloaded'?library().isDownloaded(x.pack?.id):m.filter==='not-downloaded'?!library().isReady(x.pack?.id):true);
 if(q)result=result.filter(x=>[x.name,x.description,x.meta,x.folder,x.pack?.name,x.pack?.level,x.pack?.equipment].join(' ').toLocaleLowerCase().includes(q));
 if(m.sort==='name'||m.sort==='name-desc')result.sort((a,b)=>a.name.localeCompare(b.name)*(m.sort==='name-desc'?-1:1));
 else if(m.kind==='basic'&&m.tab==='added')result.sort((a,b)=>a.order-b.order);
 else if(m.tab!=='browse')result.sort((a,b)=>(b.updated_at||'').localeCompare(a.updated_at||'')||a.name.localeCompare(b.name));
 return result;
}
function preview(m,x){
 if(m.kind==='basic'){
  const drawing=x.id==='muscle-volume-bars'?'<svg viewBox="0 0 200 180" aria-hidden="true">'+[['Arms',43],['Back',16],['Chest',12],['Core',8],['Legs',17],['Shoulders',10]].map(([label,n],i)=>`<text x="4" y="${11+i*30}" fill="currentColor" font-size="10">${label}</text><text x="196" y="${11+i*30}" text-anchor="end" fill="currentColor" font-size="10">${n}</text><rect x="4" y="${16+i*30}" width="192" height="12" rx="3" fill="var(--line)"/><rect class="bar" x="4" y="${16+i*30}" width="${n/43*192}" height="12" rx="3"/>`).join('')+'</svg>':x.id==='muscle-distribution'?'<svg viewBox="0 0 120 94"><path class="grid" d="M60 5 104 28 104 69 60 91 16 69 16 28Z M60 5V91 M16 28L104 69 M16 69L104 28"/><path class="shape" d="M60 18 88 37 97 66 60 71 29 63 38 40Z"/></svg>':x.id==='weekly-workouts'?'<svg viewBox="0 0 120 94"><path class="grid" d="M6 22H114 M6 44H114 M6 66H114 M6 88H114"/>'+[35,56,45,70,58,80].map((h,i)=>`<rect class="bar" x="${10+i*18}" y="${88-h}" width="12" height="${h}" rx="2"/>`).join('')+'</svg>':'<div class="library-mini-totals"><span><b>12</b>Workouts</span><span><b>480</b>Minutes</span><span><b>144</b>Sets</span></div>';
  return `<span class="library-preview-title">${esc(x.name)}</span>${drawing}<span class="library-preview-caption">Example preview</span>`;
 }
 if(m.kind==='weekly'){
  const slots=x.origin==='saved'?x.slots:x.pack.days,days=new Set(slots.map(s=>s.weekday));
  return `<span class="library-preview-title">Training week</span><span class="library-mini-week">${['M','T','W','T','F','S','S'].map((d,i)=>`<span class="${days.has(i)?'on':''}">${d}<i></i></span>`).join('')}</span><span class="library-preview-caption">${slots.length} scheduled sessions</span>`;
 }
 const ex=x.exercises||x.previewExercises||[],total=x.exercises?.length??x.exerciseCount??0;
 const lines=ex.slice(0,3).map(e=>{
  const name=e.name||(dataset().exercises||[]).find(v=>v.id===(e.key||e.exercise_id))?.name||'Exercise';
  const count=Array.isArray(e.sets)?e.sets.length:e.sets;
  const target=Array.isArray(e.sets)?e.sets[0]?.target_reps:{min:e.min,max:e.max};
  const uniform=!Array.isArray(e.sets)||e.sets.every(s=>s.target_reps?.min===target?.min&&s.target_reps?.max===target?.max);
  const reps=uniform&&target?.min!=null&&target?.max!=null?` · ${target.min===target.max?target.min:target.min+'–'+target.max} reps`:'';
  return `<span><b>${esc(name)}</b><i>${esc(count??0)} ${count===1?'set':'sets'}${esc(reps)}</i></span>`;
 }).join('');
 return `<span class="library-template-summary"><strong>${total}</strong><span>${total===1?'exercise':'exercises'}</span>${x.focus?`<span class="library-template-focus">${esc(x.focus)}</span>`:''}</span><span class="library-template-exercises"><span class="library-preview-title">Exercises</span><span class="library-mini-exercises">${lines||'<span class="library-preview-caption">Add exercises in the editor</span>'}</span>${total>3?`<span class="library-preview-caption">+${total-3} more</span>`:''}</span>`;
}
function canReorder(m){return m.kind==='basic'&&m.tab==='added'&&m.sort==='default'&&api.prefs().coreAnalytics&&!m.saving;}
function weekChoice(m,id,name,detail,op='choose-week'){
 const current=api.prefs().dashboard.widgetSettings['training-week']?.planId||'';
 const selectable=op==='choose-week',selected=selectable&&id===current;
 const disabled=m.saving||(!selectable&&!canAddTraining(m));
 const label=`<span><strong>${esc(name)}</strong><small>${esc(detail)}</small></span>`;
 const mark=selected?api.icon('check'):selectable?'':api.icon('plus');
 return button(op,label+mark,`data-id="${esc(id)}" ${selectable?'aria-pressed="'+selected+'"':''} ${disabled?'disabled':''}`,'week-plan-choice');
}
function chooseWeek(m,id){
 const dashboard=api.prefs().dashboard;
 if(id&&!(dataset().weekly_plans||[]).some(plan=>plan.id===id&&!plan.archived&&!plan.deleted)){
  m.error='This plan is no longer available.';api.renderModal();return;
 }
 const settings={...dashboard.widgetSettings['training-week'],planId:id};
 if(window.WorkoutPreferences.saveDashboardWidgetSettings('training-week',settings,m.weekPreset)){
  api.render();api.closeModal();
 }
}
function card(m,x){
 if(m.weekPreset){
  const saved=x.origin==='saved'?x:x.added;
  if(saved)return weekChoice(m,saved.id,saved.name,saved.slots.length+(saved.slots.length===1?' session · ':' sessions · ')+(saved.week_start?'Week of '+saved.week_start:'Repeating week'));
  return weekChoice(m,x.id,x.name,x.meta+' · Add and use',library().isReady(x.pack.id)?'add':'download');
 }
 const id=`data-id="${esc(x.id)}"`,disabled=m.saving?'disabled':'',enabled=m.kind==='basic'?api.prefs().coreAnalytics:canAddTraining(m);
 let action='detail',label='Open',extra='';
 if(x.origin==='tool'){action=x.archived?'restore':x.added?'detail':'add';label=x.archived?'Restore':x.added?'Manage':'Add to page';}
 else if(x.origin==='preset'){action=x.added?(x.added.archived?'restore':'open-added'):library().isReady(x.pack.id)?'add':'download';label=x.added?(x.added.archived?'Restore':'Open'):m.kind==='weekly'?'Add plan':'Add template';}
 if(!enabled&&['add','download','restore'].includes(action)&&!(m.kind==='basic'&&action==='restore')){extra='disabled';label='Enable plugin to add';}
 const copy=m.kind==='basic'?`${x.description} Included with the app. Add or remove this tool from Basic Analytics without changing recorded workouts. The miniature uses example data.`:x.origin==='saved'?`Your saved ${m.kind==='weekly'?'weekly plan':'workout template'}. Open it to inspect, edit, archive or delete it. Completed workouts are retained.`:`${x.pack.description} ${x.pack.starter?'Included with the app.':'Download the pack to make its prescriptions available offline.'} Add creates editable copies in your library. Downloading alone does not add workouts.`;
 if(m.kind==='template')return `<article class="library-browser-card library-template-card" data-library-item="${esc(x.id)}" ${hint(x.name,copy)}><div class="library-template-heading">${button('detail',`<strong>${esc(x.name)}</strong>`,`${id} id="${key('title',x.id)}"`,'library-card-title')}${x.origin==='saved'?button('menu',api.icon('more'),`${id} aria-label="Options for ${esc(x.name)}" aria-expanded="${m.menu===x.id}"`,'icon-button'):''}</div>${button('detail',preview(m,x),`${id} aria-label="Preview ${esc(x.name)}" tabindex="-1"`,'library-card-preview library-template-preview')}<div class="library-template-footer"><span class="library-card-status ${x.added?'is-added':''}">${esc(x.status)}</span>${button(action,esc(label),`${id} id="${key('action',x.id)}" ${disabled} ${extra}`,'library-card-action')}</div>${m.menu===x.id?`<div class="library-card-menu" role="group" aria-label="Item actions">${lifecycleActions(m,x)}</div>`:''}</article>`;
 return `<article class="library-browser-card" data-library-item="${esc(x.id)}" ${canReorder(m)?`data-reorder-key="${esc(x.id)}"`:""} ${hint(x.name,copy)}><div class="library-card-info">${button('detail',`<strong>${esc(x.name)}</strong>`,`${id} id="${key('title',x.id)}"`,'library-card-title')}<span class="library-card-meta">${esc(x.meta)}</span><span class="library-card-status ${x.added?'is-added':''}">${esc(x.status)}</span>${button(action,esc(label),`${id} id="${key('action',x.id)}" ${disabled} ${extra}`,'library-card-action')}</div>${button('detail',preview(m,x),`${id} aria-label="Preview ${esc(x.name)}" tabindex="-1"`,'library-card-preview')}${x.origin!=='preset'?`<div class="library-card-options">${button('menu',api.icon('more'),`${id} aria-label="Options for ${esc(x.name)}" aria-expanded="${m.menu===x.id}"`,'icon-button')}${m.menu===x.id?`<div class="library-card-menu" role="group" aria-label="Item actions">${lifecycleActions(m,x)}</div>`:''}</div>`:''}${m.kind==='basic'&&m.tab==='added'&&m.sort==='default'?`<div class="library-card-order">${canReorder(m)?window.WorkoutReorder.handle(x.name):""}<span>Position ${x.order+1}</span>${button('move','↑',`${id} data-direction="-1" aria-label="Move ${esc(x.name)} up" ${x.order===0?'disabled':''}`,'icon-button')}${button('move','↓',`${id} data-direction="1" aria-label="Move ${esc(x.name)} down" ${x.order===api.prefs().analyticsWidgets.basic.length-1?'disabled':''}`,'icon-button')}</div>`:''}</article>`;
}
function lifecycleActions(m,x){const attrs=`data-id="${esc(x.id)}" ${m.kind!=='basic'&&!api.prefs().templates?'disabled':''}`;return button(x.archived?'restore':'archive',x.archived?'Restore':'Archive',attrs,'secondary')+button('delete','Delete',attrs,'danger-soft');}
function list(m){const items=visibleRows(m);return items.length?items.map(x=>card(m,x)).join(''):`<div class="library-browser-empty"><strong>${m.query?'No matching items':m.tab==='archive'?'Archive is empty':m.tab==='created'?'Create your first '+(m.kind==='weekly'?'weekly plan':'template'):m.tab==='added'?'Nothing here yet':'No items in this view'}</strong><p>${m.query?'Try another name or clear the filters.':m.tab==='archive'?'Archived items are kept here until you restore or delete them.':m.tab==='created'?'Create your own or find one in Explore.':m.tab==='added'?'Browse the library to add something.':'Choose another filter to see more.'}</p></div>`;}
function tabs(m){
 const choices=m.kind==='basic'?[['browse','Browse','Preview available tools and choose what to add.'],['added','Added','Manage tools on your analytics page.'],['archive','Archive','Restore or delete archived tools.']]:[['created',m.kind==='weekly'?'My plans':'My templates','Your active saved copies.'],['browse','Explore','Explore ready-made workouts.'],['shared','Shared'+(m.unseen?' ('+m.unseen+')':''),'Review items sent by your friends.']];
 return `<div class="segmented library-browser-tabs" role="group" aria-label="Library view">${choices.map(([tab,label,copy])=>button('tab',label,`data-tab="${tab}" ${tab==='shared'?'aria-label="Shared with you"':''} aria-pressed="${m.tab===tab}" ${hint(label,copy)}`,m.tab===tab?'selected':'')).join('')}</div>`;
}
function toolbar(m){
 const goals=m.kind==='basic'?[]:[...new Set(library().packs.map(p=>p.goal))];
 const days=m.kind==='weekly'?[...new Set(library().packs.map(p=>p.days.length))].sort():[];
 const filters=m.kind==='basic'?[['all','All tools'],['available','Not added'],['added','Added']]:[['all','All items'],['included','Included'],['downloaded','Downloaded'],['not-downloaded','Not downloaded'],['added','Added'],...goals.map(g=>['goal:'+g,g]),...days.map(n=>['days:'+n,n+' sessions/week'])];
 return `<div class="library-browser-toolbar"><label class="settings-search">${api.icon('search')}<input type="search" ${field('query')} aria-label="Search ${m.kind==='basic'?'analytics tools':m.kind==='weekly'?'weekly plans':'templates'}" placeholder="Search…" autocomplete="off" value="${esc(m.query)}"></label><label class="library-browser-sort">${api.icon('sort')}<select ${field('sort')} aria-label="Sort library">${[['default',m.kind==='basic'&&m.tab==='added'?'Page order':'Default order'],['name','Name A–Z'],['name-desc','Name Z–A']].map(([v,t])=>`<option value="${v}" ${m.sort===v?'selected':''}>${t}</option>`).join('')}</select></label></div><div class="library-browser-filters">${m.kind!=='basic'&&!m.weekPreset?`<label><span>Library</span><select ${field('kind')} aria-label="Library type"><option value="template" ${m.kind==='template'?'selected':''}>Templates</option><option value="weekly" ${m.kind==='weekly'?'selected':''}>Weekly plans</option></select></label>`:''}${m.tab!=='browse'?'':`<label><span>Show</span><select ${field('filter')} aria-label="Library status">${filters.map(([v,t])=>`<option value="${esc(v)}" ${m.filter===v?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`}</div>`;
}
function detail(m){
 const x=rows({...m,tab:'browse'},m.detail.origin==='saved').find(x=>x.id===m.detail.id);if(!x)return `<p role="status">This item is no longer available.</p>`;
 const id=`data-id="${esc(x.id)}"`;let body='';
 if(m.kind==='basic'){
  const copy={ 'muscle-volume-bars':'Compare Arms, Back, Chest, Core, Legs and Shoulders in their standard order using compact horizontal bars and exact estimated set-equivalent totals. Open … → All regions for the full bar chart, or select a region or number for details. Shares the Basic Analytics date range and mapping choices; the separate spider chart remains available.','muscle-distribution':'Compare volume as set equivalents across muscle regions and groups, with an optional effort overlay on its own 0–10 scale. Drill into regions and pin detail charts.','weekly-workouts':'Count completed workouts across 12 Monday–Sunday weeks in Perth time. Each segment represents one workout; the current week is incomplete.','core-overview':'See completed workouts, training minutes and eligible working sets for the selected period. Training minutes include rest. These totals describe your recorded activity.'};
  body=`<p>${esc(copy[x.id])}</p><div class="library-detail-preview">${preview(m,x)}</div><p class="library-detail-note">Included with the app · Version 1.0</p><div class="library-detail-actions">${x.archived?'':button(x.added?'remove':'add',x.added?'Remove from Basic Analytics':'Add to Basic Analytics',`${id} ${!api.prefs().coreAnalytics?'disabled':''}`,'primary full')}${lifecycleActions(m,x)}${button('configure','Configure tool',`${id} ${!api.prefs().coreAnalytics?'disabled':''}`,'secondary full')}${button('dashboard',api.prefs().dashboard.modules.includes(x.id)?'On Dashboard':'Add to Dashboard',`${id} ${x.archived||!api.prefs().coreDashboard||api.prefs().dashboard.modules.includes(x.id)?'disabled':''}`,'secondary full')}</div><p class="library-detail-note">Page placement is separate from Dashboard. Removing a tool keeps your workouts, chart settings and pinned details.</p>`;
 }else{
  const rowsMarkup=m.kind==='weekly'?window.WorkoutPlanner.weeklyEntries(dataset(),x).map(slot=>{const t=slot.template;return `<li><strong>${['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][slot.weekday]}</strong><span>${esc(t?.name||'Unavailable template')}${t?.archived?' · Archived':''}</span></li>`;}).join(''):x.exercises.map(e=>`<li><strong>${esc(e.name)}</strong><span>${e.sets.length} sets</span></li>`).join('');
  body=`<p class="library-detail-note">${esc(x.meta)} · ${esc(x.status)}</p><ul class="library-detail-items">${rowsMarkup||'<li>No exercises or sessions yet.</li>'}</ul>${x.notes?`<details><summary>Notes</summary><p class="view-note">${esc(x.notes)}</p></details>`:''}<div class="library-detail-actions">${x.archived||x.origin!=='saved'?'':window.WorkoutSharing.sendButton(m.kind,x.id)}${button('edit',m.kind==='weekly'?'Open weekly plan':'Edit template',`${id} ${x.archived||!api.prefs().templates?'disabled':''}`,'primary full')}${!x.archived?window.WorkoutSharing.sendButton(m.kind,x.id):''}${lifecycleActions(m,x)}</div>`;
 }
 return `<h3 class="library-detail-title">${esc(x.name)}</h3>${body}`;
}
function markup(m){
 const enabled=m.kind==='basic'?api.prefs().coreAnalytics:canAddTraining(m);
 const back=m.detail?button('back','‹ Back to library','data-library-browser-back','text-button'):'';
 const notice=m.error?`<p class="notice" role="alert">${esc(m.error)}</p>`:m.notice?`<p class="library-browser-notice" role="status">${esc(m.notice)}</p>`:'';
 if(m.weekPreset){
  if(m.weekPreset!==api.prefs().dashboard.activePresetId)return api.sheet('Weekly plan library','<p>This dashboard preset has changed. Reopen the library to choose a plan.</p>');
  const enable=m.tab==='browse'&&!enabled?button('enable','Enable Templates to add plans','','text-button'):'';
  const automatic=m.tab==='created'?weekChoice(m,'','Automatic','Use the first pinned or available plan'):'';
  return api.sheet('Weekly plan library',`<section class="library-browser">${tabs(m)}${toolbar(m)}${enable}${notice}${automatic}<div class="library-browser-list">${list(m)}</div></section>`,'',true);
 }
 const body=m.detail?`${back}${notice}${detail(m)}`:`${tabs(m)}${toolbar(m)}${!enabled?`<p class="notice">${m.kind==='basic'?'Basic Analytics is off. Dashboard widgets and Archive remain available. Enable Basic Analytics to change its page.':'Templates is off. You can browse here and enable it to add content.'}</p>${button('enable','Open plugin settings','','text-button')}`:''}${m.kind!=='basic'?`<div class="library-browser-create">${m.kind==='template'&&enabled&&api.prefs().adaptiveTemplates?'<button type="button" class="secondary" data-action="adaptive-home">Adaptive Templates</button>':''}${m.tab!=='archive'?button('tab','Archive','data-tab="archive"','text-button')+button('create',api.icon('plus')+' Create your own',`${!enabled?'disabled':''} ${hint('Create your own',m.kind==='weekly'?'Create an empty weekly plan and assign your own templates.':'Create a reusable workout from your own exercises and sets.')}`,'secondary'):button('bulk','Select items',`${!enabled?'disabled':''} `+hint('Select items','Select saved templates or weekly plans to archive, restore or delete.'),'text-button')}</div>`:''}${notice}<p class="library-browser-count" role="status" aria-live="polite">${visibleRows(m).length} ${m.kind==='basic'?'tools':'items'}${m.kind==='basic'&&m.tab==='added'&&m.sort!=='default'?' · Choose Page order to rearrange':''}</p><div class="library-browser-list" ${canReorder(m)?'data-reorder-list="analytics-basic"':''}>${list(m)}</div>`;
 if(m.detail && m.kind!=='basic'){
  const record=rows(m,true).find(x=>x.id===m.detail.id);
  if(record)return api.sheet(record.name,
   '<section class="library-browser" data-library-view="detail">'+window.WorkoutDestinationPreview.training(m.kind,record)+
   (record.notes?'<details><summary>Notes</summary><p class="view-note">'+esc(record.notes)+'</p></details>':'')+
   '<div class="library-detail-actions">'+button('edit',m.kind==='weekly'?'Open weekly plan':'Edit template',`data-id="${esc(record.id)}" ${record.archived||!enabled?'disabled':''}`)+
   (!record.archived?window.WorkoutSharing.sendButton(m.kind,record.id):'')+lifecycleActions(m,record)+'</div></section>',
   back,true,'','library-destination');
 }
 return api.sheet(labels[m.kind],`<section class="library-browser" data-library-kind="${m.kind}" data-library-view="${m.detail?'detail':m.tab}">${body}</section>`,'',true);
}
function refresh(m,renderPage=false){if(api.getModal()!==m)return;remember(m);if(renderPage)api.render();api.renderModal();}
function afterRender(m){if(!isManager(m))return;const scroller=document.querySelector('#modal-root .sheet-content');if(scroller)scroller.scrollTop=m.scroll||0;if(m.focusId)document.getElementById(m.focusId)?.focus({preventScroll:true});}
function updateResults(m){const listNode=document.querySelector('.library-browser-list'),count=document.querySelector('.library-browser-count');if(listNode)listNode.innerHTML=list(m);if(count)count.textContent=`${visibleRows(m).length} ${m.kind==='basic'?'tools':'items'}`;}
async function handleAction(action,el){
 if(!action.startsWith('library-browser-'))return false;
 let m=api.getModal();const op=action.slice(16),d=el.dataset;
 if(op==='back'&&m?.returnTo?.type==='library-browser'){api.closeModal();return true;}
 if(m?.type==='share-inbox' && m.returnTo?.type==='library-browser' && op==='tab'){
  if(d.tab==='shared')return true;
  m.returnTo.tab=normalizeTab(m.kind,d.tab);m.returnTo.query='';m.returnTo.scroll=0;
  api.closeModal();return true;
 }
 if(!isManager(m))return true;
 if(m.saving)return true;
 remember(m);m.error='';m.notice='';
 const x=d.id?rows(m,m.detail?.origin==='saved').find(x=>x.id===d.id):null;
 if(m.weekPreset&&m.weekPreset!==api.prefs().dashboard.activePresetId){api.renderModal();return true;}
 if(op==='choose-week'&&m.weekPreset){chooseWeek(m,d.id);return true;}
 if(op==='tab'&&d.tab==='shared'){await window.WorkoutSharing.handle('share-inbox',{kind:m.kind});return true;}
 if(op==='tab'){m.tab=normalizeTab(m.kind,d.tab);m.menu=null;m.query='';m.filter='all';m.sort='default';m.detail=null;m.scroll=0;m.focusId='';api.renderModal();return true;}
 if(op==='back'&&m.receiptCopy){api.closeModal();return true;}
 if(op==='back'){m.detail=null;m.scroll=m.listScroll||0;m.focusId=m.listFocus||'';api.renderModal();return true;}
 if(op==='menu'&&x){m.menu=m.menu===x.id?null:x.id;api.renderModal();return true;}
 if(op==='detail'&&x){if(x.origin==='preset'){api.preset(m,x.id,x.added?.id);return true;}m.listScroll=m.scroll;m.listFocus=m.focusId;m.detail={id:x.id,origin:x.origin};m.scroll=0;m.focusId='';api.renderModal();return true;}
 if(op==='create'){api.create(m);return true;}
 if(op==='bulk'){api.bulk(m);return true;}
 if(op==='enable'){api.enable(m);return true;}
 if(op==='edit'&&x){api.edit(m,x);return true;}
 if(m.kind!=='basic'&&['archive','restore'].includes(op)&&x){const record=x.origin==='preset'?x.added:x;if(record)api.archive(m,[record.id],op==='archive');return true;}
 if(op==='delete'&&x&&m.kind!=='basic'){api.delete(m,[x.id]);return true;}
 if(op==='open-added'&&x?.added){m.listScroll=m.scroll;m.listFocus=m.focusId;m.filter='all';m.detail={id:x.added.id,origin:'saved'};m.scroll=0;m.focusId='';api.renderModal();return true;}
 if(m.kind==='basic'&&x){
  const p=api.prefs(),list=p.analyticsWidgets.basic;
  if(['archive','restore','delete'].includes(op)){
   const apply=()=>{
    const current=api.prefs(),layout=current.analyticsWidgets.basic,modules=current.dashboard.modules;
    if(op==='archive'){
     if(current.analyticsArchive[x.id])return;
     current.analyticsArchive[x.id]={page:layout.indexOf(x.id),dashboard:modules.indexOf(x.id),dashboards:Object.fromEntries(current.dashboard.presets.map(p=>[p.id,p.modules.indexOf(x.id)]))};
    }
    if(op==='restore'){
     const saved=current.analyticsArchive[x.id];if(!saved)return;
     if(saved.page>=0&&!layout.includes(x.id))layout.splice(Math.min(saved.page,layout.length),0,x.id);
     if(saved.dashboards){for(const preset of current.dashboard.presets){const index=saved.dashboards[preset.id];if(index>=0&&!preset.modules.includes(x.id))preset.modules.splice(Math.min(index,preset.modules.length),0,x.id);}current.dashboard.modules=[...current.dashboard.presets.find(p=>p.id===current.dashboard.activePresetId).modules];}else if(saved.dashboard>=0&&!modules.includes(x.id))modules.splice(Math.min(saved.dashboard,modules.length),0,x.id);
     delete current.analyticsArchive[x.id];
    }else{
     current.analyticsWidgets.basic=layout.filter(id=>id!==x.id);current.dashboard.modules=modules.filter(id=>id!==x.id);for(const preset of current.dashboard.presets)preset.modules=preset.modules.filter(id=>id!==x.id);
     if(op==='delete')delete current.analyticsArchive[x.id];
    }
    api.savePrefs(current);m.detail=null;m.menu=null;m.notice=op==='archive'?'Archived. Restore it from Archive anytime.':op==='restore'?'Restored.':'Deleted from your saved tools. You can add this built-in tool again from Browse.';api.openModal(m);api.render();
   };
   if(op==='delete')api.confirm(m,'Delete '+x.name+'?','Remove this tool from your analytics page, Dashboard and Archive? The built-in tool stays available in Browse. Recorded workouts and chart settings are kept.',apply);else apply();
   return true;
  }
  if(['add','remove','move'].includes(op)&&!p.coreAnalytics)return true;
  if(op==='add'&&!list.includes(x.id))list.push(x.id);
  if(op==='remove')p.analyticsWidgets.basic=list.filter(id=>id!==x.id);
  if(op==='move'){const i=list.indexOf(x.id),j=i+Number(d.direction);if(i<0||j<0||j>=list.length)return true;[list[i],list[j]]=[list[j],list[i]];}
  if(op==='dashboard'){if(!p.coreDashboard||x.archived)return true;await api.addDashboardWidget(x.id);return true;}
  if(op==='configure'){if(!p.coreAnalytics)return true;await api.configure(m,x.id);return true;}
  if(['add','remove','move','dashboard'].includes(op)){api.savePrefs(p);m.notice=op==='remove'?'Removed from Basic Analytics. Workout data is kept.':op==='dashboard'?'Added to Dashboard.':op==='move'?'Page order updated.':'Added to Basic Analytics.';refresh(m,true);}return true;
 }
 if(x&&['add','download'].includes(op)){
  if(op==='add'&&!canAddTraining(m))return true;
  m.saving=true;refresh(m);
  try{if(!canAddTraining(m))return true;
   if(op==='download')await library().download(x.pack.id);
   if(api.getModal()!==m||!canAddTraining(m))return true;
   if(m.weekPreset&&m.weekPreset!==api.prefs().dashboard.activePresetId)return true;
   await api.addPreset(m.kind,x.id);
   if(m.weekPreset&&api.getModal()===m){chooseWeek(m,library().recordId(x.pack));return true;}
   m.notice=m.kind==='weekly'?'Weekly plan added.':'Template added to My templates.';}

  catch(error){m.error=error.message||'This action could not finish. Try again.';}
  finally{m.saving=false;refresh(m,true);}
 }
 return true;
}
function init(host){api=host;for(const type of ['input','change'])document.addEventListener(type,e=>{const m=api.getModal(),name=e.target.dataset.libraryBrowserField;if(!isManager(m)||!name||m.saving)return;if(name==='query'){if(type==='input'){m.query=e.target.value;updateResults(m);}return;}if(type!=='change')return;if(name==='kind'){delete m.unseen;m.kind=e.target.value==='weekly'?'weekly':'template';m.query='';m.sort='default';m.filter='all';}else if(name==='sort')m.sort=['name','name-desc'].includes(e.target.value)?e.target.value:'default';else if(name==='filter')m.filter=e.target.value;m.scroll=0;m.focusId=e.target.id;api.renderModal();});}
window.WorkoutLibraryBrowser= {init,open,attachmentItems,tabs,markup,handleAction,afterRender,remember};
})();
