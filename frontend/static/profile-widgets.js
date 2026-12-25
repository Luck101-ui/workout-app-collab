/* Compact profile widgets. Layouts are account-scoped, device-local presentation only. */
(()=>{'use strict';
const KEY='workout.profileWidgets',P=window.WorkoutProfile;
let api,context=null,editing=false;
const activityView={month:P.monthKey(Date.now()),day:null};
const views=new Map(),esc=v=>api.esc(v),b=(...args)=>api.button(...args);
const extra=[
 {id:'recent-history',category:"progress",summary:"Review your latest completed workouts.",aliases:"recent history completed session sessions exercises",name:'Recent workouts',source:'Core widgets',icon:'history',feature:null,description:'A compact preview of your three most recent completed workouts.'},
 {id:'profile-template',category:"training",summary:"Feature a saved workout.",aliases:"saved template routine program programme exercises",name:'Template',source:'Templates',feature:'templates',description:'Feature one saved template, with up to four exercises.'},
 {id:'profile-week',category:"training",summary:"Show your weekly workout plan.",aliases:"weekly plan calendar schedule routine program programme",name:'Weekly plan',source:'Templates',feature:'templates',description:'Feature one saved plan, with a compact seven-day preview.'},
 {id:'profile-goals',category:"progress",summary:"Show your current goals.",aliases:"goals target targets milestones progress",name:'Goals',source:'Social',feature:'groups',description:'Up to three current goals.'}
];
const pickerIds=['activity-calendar','exercise-watchlist','profile-goals','recent-history','core-overview','profile-week'];
function catalogue(shared=false){const rows=[...window.WorkoutDashboard.modules.filter(w=>!w.legacy&&(!w.dashboardOnly||w.id==='exercise-watchlist')&&w.feature!=='anatomy'&&!['start-workout','start-workout-pill','template-chooser','goal-progress'].includes(w.id)),...extra];return shared?rows.filter(w=>['activity-calendar','recent-history','core-overview','weekly-workouts','profile-goals'].includes(w.id)):rows;}
const D=()=>window.WorkoutDashboard;
const composition=()=>({idsKey:'widgets',definitions:catalogue(),allowed:catalogue().map(w=>w.id)});
function normalize(value,shared=false){const available=new Set(catalogue(shared).map(w=>w.id)),widgets=Array.isArray(value?.widgets)?[...new Set(value.widgets.filter(id=>available.has(id)))]:['activity-calendar'];return {version:1,widgets,...(Object.keys(D().widgetSizes(value?.widgetSizes,catalogue(shared))).length?{widgetSizes:D().widgetSizes(value?.widgetSizes,catalogue(shared))}:{}),mergedWidgets:shared?[]:D().mergedWidgets(value?.mergedWidgets,widgets,[...available]),template:typeof value?.template==='string'?value.template:'',week:typeof value?.week==='string'?value.week:''};}
function units(layout,shared=false){return D().sizedUnits(D().widgetUnits(layout.widgets,layout.mergedWidgets,catalogue(shared),catalogue(shared).map(w=>w.id)),layout.widgetSizes,catalogue(shared));}
function read(key='self'){let saved;try{saved=JSON.parse(localStorage.getItem(KEY)||'{}');}catch{}return normalize(saved?.[key],key!=='self');}
function save(key,value){let saved;try{saved=JSON.parse(localStorage.getItem(KEY)||'{}');}catch{}if(!saved||typeof saved!=='object'||Array.isArray(saved))saved={};saved[key]=normalize(value,key!=='self');try{localStorage.setItem(KEY,JSON.stringify(saved));return true;}catch{api.toast('Could not save these widgets. Free some device storage and try again.');return false;}}
function resizeSnapshot(id){const layout=read('self'),unit=units(layout).find(w=>w.id===id);if(!unit||unit.merged||D().allowedSizes(id,catalogue()).length<2)return null;return {sizes:D().allowedSizes(id,catalogue()),widget:id,name:unit.name,size:unit.size,original:JSON.stringify(layout),restoreSelector:`[data-action=profile-widget-resize][data-widget="${id}"]`};}
function saveSize(m,size){const layout=read('self');if(context?.shared||!D().allowedSizes(m.widget,catalogue()).includes(size))throw Error('Choose a widget size.');if(JSON.stringify(layout)!==m.original)throw Error('This profile changed. Try resizing again.');if(!save('self',{...layout,widgetSizes:{...layout.widgetSizes,[m.widget]:size}}))throw Error('Could not save the size. Try again.');}
function init(host){api=host;window.WorkoutWidgetEditor.registerResize('profile',{read:id=>editing&&context?.key==='self'&&!api.getModal()?resizeSnapshot(id):null,write:(snapshot,size)=>{saveSize(snapshot,size);api.render();},announce:message=>api.toast(message)});window.WorkoutReorder.register('profile',{read:()=>context&&!context.shared&&editing?{ids:units(read(context.key)).map(w=>w.id),scope:context.key}:null,write:ids=>{if(context?.shared||!editing)return false;const layout=D().reorderLayout(read(context.key),ids,composition());if(!save(context.key,layout))return false;api.render();return true;}});
 document.addEventListener('change',e=>{const field=e.target.dataset.mergeField,m=api.getModal();if(m?.type!=='profile-widget-merge'||m.groupId||!['first','second'].includes(field))return;const i=field==='first'?0:1;m.widgets[i]=e.target.value;if(m.widgets[1-i]===m.widgets[i])m.widgets[1-i]='';m.focusField=field;delete m.error;api.renderModal();});
 window.addEventListener('resize',layoutControls,{passive:true});
}
const iconButton=(action,icon,label,attrs='')=>b(action,api.icon(icon),'icon-button',`aria-label="${esc(label)}" ${attrs}`);
function history(rows,{shared=false,day=null}={}){const completed=P.completed(rows).filter(w=>!day||P.dayKey(w.started_at)===day);return `<div class="profile-recent-list">${completed.slice(0,3).map(w=>b(shared?'groups-person-workout':'open-session',`<span><strong>${esc(w.name||'Workout')}</strong><small>${esc(new Date(w.started_at).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}))} · ${(w.exercises||[]).length} exercises</small><small class="profile-recent-exercises">${esc((w.exercises||[]).slice(0,2).map(e=>e.name).join(' · '))}</small></span>${api.icon('chevron')}`,'profile-recent-row',`data-id="${esc(shared?w.postId:w.id)}"`)).join('')||'<p class="sheet-note">No '+(shared?'shared ':'')+'workouts'+(day?' on this day':' yet')+'.</p>'}</div>${completed.length>3?'<p class="profile-widget-caption">Showing the latest 3 workouts.</p>':''}`;}
function activity(sessions,view=activityView,prefix='activity-widget',shared=false){return window.WorkoutProfileUI.calendarMarkup(sessions,view,{prefix,shared,label:shared?'Shared active days':'Workout days active'});}
function analyticsPreview(id,data,shared){
 if(shared&&id==='core-overview'){const s=P.totals(data.sessions,'30');return `<div class="core-metrics">${[['workouts','Workouts'],['days','Active days'],['sets','Working sets']].map(([key,label])=>`<article><strong>${s[key]}</strong><span>${label}</span></article>`).join('')}</div><p class="profile-widget-caption">Last 30 days · shared workouts only</p>`;}
 if(shared&&id==='weekly-workouts')return window.WorkoutCoreAnalytics.weeklyMarkup(data.sessions,7);
 const basic=window.WorkoutDashboard.widgetSource(id)==='basic',root=document.createElement('div');
 root.innerHTML=basic?window.WorkoutBasicAnalyticsUI.renderWidget(id,data.sessions,data.exercises):window.WorkoutAnalyticsUI.renderWidget(id,data);
 const filter=root.querySelector('[data-analytics-filter="chartExercise"],[data-analytics-filter="exercise"]');
 const label=filter?.selectedOptions[0]?.textContent;
 // Embed only the chart/summary. Evidence, controls and pinned charts stay in the detail window.
 const visual=root.querySelector('.basic-radar,.basic-weekly svg,.core-metrics,.analytics-chart');
 const period=id==='weekly-workouts'?'Last 12 weeks':basic?window.WorkoutTimePeriods.label(window.WorkoutBasicAnalyticsUI.period()):'All recorded history';
 if(visual){const copy=visual.cloneNode(true);copy.querySelectorAll('button,input,select,details').forEach(el=>el.remove());[copy,...copy.querySelectorAll('*')].forEach(el=>{for(const a of [...el.attributes])if(a.name.startsWith('data-')||['tabindex','role'].includes(a.name)&&['button','0'].includes(a.value))el.removeAttribute(a.name);});return `<p class="profile-widget-caption">${esc([label,period,root.querySelector('.analytics-chart-unit')?.textContent].filter(Boolean).join(' · '))}</p>${copy.outerHTML}`;}
 if(id==='muscle-volume'){const rows=[...root.querySelectorAll('.mapping-muscle-group summary')];return `<p class="profile-widget-caption">Last 7 days · recorded mappings</p>${rows.slice(0,4).map(row=>`<div class="profile-goal-preview">${esc(row.textContent)}</div>`).join('')||'<p class="sheet-note">No reviewed training volume in this period.</p>'}${rows.length>4?`<p class="profile-widget-caption">+${rows.length-4} more groups in Details</p>`:''}`;}
 return `<p class="sheet-note">${esc(root.querySelector('.empty')?.textContent||'Open details to choose an exercise or view available analysis.')}</p>`;
}
function ownGoals(){const s=window.WorkoutGroupsStore.get();return (s?.goals||[]).filter(g=>!g.archived).flatMap(g=>{const part=s.participations.find(p=>p.goalId===g.id&&p.userId===s.actorId);return part?[{...g,value:part.value||0,met:!!part.met}]:[];});}
function goals(rows){return rows.slice(0,3).map(g=>`<div class="profile-goal-preview"><strong>${esc(g.title)}</strong><span>${g.kind==='direction'?'Ongoing direction':g.met?'Achieved':'In progress'}</span>${g.kind==='direction'?'':`<progress aria-label="${esc(g.title)}" value="${Math.max(0,Math.min(g.target,g.value))}" max="${g.target>0?g.target:1}"></progress>`}</div>`).join('')||'<p class="sheet-note">No current goals.</p>';}
function featured(id,layout,data){const week=id==='profile-week',items=(data[week?'weekly_plans':'templates']||[]).filter(p=>!p.archived),item=items.find(p=>p.id===layout[week?'week':'template']);if(!item)return '<p class="sheet-note">Choose a saved '+(week?'weekly plan':'template')+' to feature.</p>'+b('profile-widget-source','Choose '+(week?'weekly plan':'template'),'secondary',`data-widget="${id}"`);
 if(!week)return `<h3 class="profile-feature-name">${esc(item.name)}</h3><ul class="profile-template-preview">${(item.exercises||[]).slice(0,4).map(e=>`<li><span>${esc(e.name)}</span><small>${(e.sets||[]).length} sets</small></li>`).join('')}</ul>${item.exercises?.length>4?`<p class="profile-widget-caption">+${item.exercises.length-4} more exercises</p>`:''}`;
 return `<h3 class="profile-feature-name">${esc(item.name)}</h3><div class="profile-week-preview">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day,i)=>{const slots=window.WorkoutPlanner.weeklyEntries(data,item).filter(s=>s.weekday===i),names=slots.map(s=>s.template?.name||'Workout unavailable');return `<div><strong>${day}</strong><span>${esc(names[0]||'Rest')}${names.length>1?` <small>+${names.length-1}</small>`:''}</span></div>`;}).join('')}</div>`;
}
function widgetMarkup(id,layout,data,{shared=false,preview=false,sample=false,size}={}){
 const w=catalogue(shared).find(w=>w.id===id);if(!w)return '';
 const view=(sample?null:views.get(context?.key))||{month:P.monthKey(Date.now()),day:null},analytics=!!D().widgetSource(id)&&id!=='activity-calendar';
 const body=id==='exercise-watchlist'?window.WorkoutRecordBookUI.renderCurrent({size,merged:preview&&!sample},sample?data:null)
  :id==='activity-calendar'?activity(data.sessions,view,sample?'profile-sample-calendar':'profile-widget',shared):id==='recent-history'?history(data.sessions,{shared}):id==='profile-goals'?goals(sample?data.goals:shared?context.sharedGoals:ownGoals()):id.startsWith('profile-')?featured(id,layout,data):analyticsPreview(id,data,shared),attrs=`data-widget="${id}"`;
 return `<header class="profile-widget-heading"><h3>${esc(id==='activity-calendar'?'Workout calendar':w.name)}</h3>${id==='exercise-watchlist'?window.WorkoutRecordBookUI.settingsButton():!shared&&analytics?b('profile-widget-details','Details','text-button',attrs):!shared&&['profile-template','profile-week'].includes(id)?b('profile-widget-source','Choose','text-button',attrs):!shared&&id==='profile-goals'?b('groups-my-goals','View all','text-button'):''}</header><div class="profile-widget-body" ${preview?'':'tabindex="0"'} aria-label="${esc(w.name)} preview">${body}</div>`;
}
const mergeCommand=(op,text,attrs='',cls='text-button')=>b('profile-widget-merge',text,cls,`data-merge-operation="${op}" ${attrs}`);
function groupControls(group){return `<div class="dashboard-merge-actions">${mergeCommand('edit',api.icon('edit'),`data-merge-id="${group.id}" aria-label="Edit merge: ${esc(group.name)}" title="Edit merge"`,'icon-button')}${mergeCommand('unmerge',api.icon('unmerge'),`data-merge-id="${group.id}" aria-label="Unmerge ${esc(group.name)}" title="Unmerge"`,'icon-button')}</div>`;}
function arrangementControls(unit,rows){return window.WorkoutWidgetEditor.controls(unit,rows,{resize:w=>window.WorkoutWidgetEditor.resizeButton(w,'profile'),handle:w=>window.WorkoutReorder.handle(w.name),move:(w,direction,disabled)=>iconButton('profile-widget-move',direction<0?'up':'down','Move '+w.name+(direction<0?' up':' down'),`data-widget="${w.id}" data-direction="${direction}" ${disabled?'disabled':''}`),remove:w=>iconButton('profile-widget-remove','trash','Remove '+w.name,`data-widget="${w.id}"`),group:groupControls});}
function parts(group,{preview=false}={}){const layout=read('self'),data=api.getData();return `<div class="profile-merge-parts" ${preview?'inert aria-hidden="true"':''}>${group.widgets.map(id=>`<section class="profile-merge-part" ${preview?'':`data-profile-widget="${id}"`} aria-label="${esc(catalogue().find(w=>w.id===id)?.name)}">${widgetMarkup(id,layout,data,{preview,size:'medium'})}</section>`).join('')}</div>`;}
function render(options={}){
 const shared=!!options.shared,key=shared?'person:'+options.shared.person.id:'self';if(shared||context?.key!==key)editing=false;context={key,shared,sharedRows:shared?options.shared.workouts:[],sharedGoals:options.shared?.goals||[]};
 const layout=read(key),data=shared?{sessions:options.shared.workouts,exercises:[]}:api.getData(),view=views.get(key)||{month:P.monthKey(Date.now()),day:null};views.set(key,view);const rows=units(layout,shared);
 return `<section class="profile-widgets ${editing?'is-editing':''}" aria-label="Profile widgets"><div class="profile-widget-grid" ${editing?'data-reorder-list="profile"':''}>${rows.map(w=>`<article class="profile-widget dashboard-size-${w.size} ${w.merged?'profile-merged':''}" data-profile-unit="${w.id}" ${w.merged?'':`data-profile-widget="${w.id}"`} aria-label="${esc(w.name)}" ${editing?`data-reorder-key="${w.id}"`:''}>${editing?arrangementControls(w,rows):''}${w.merged?parts(w):widgetMarkup(w.id,layout,data,{shared,size:w.size})}</article>`).join('')||(shared?'':'<p class="empty compact">Add widgets to make this profile your own.</p>')}</div></section>`;
}
function layoutControls(root=document){if(!root.querySelectorAll)root=document;for(const card of root.querySelectorAll('.profile-widget-grid>.profile-widget'))window.WorkoutWidgetEditor.pin(card,'.profile-widget-heading');}

function toggleEditing(){
 const root=document.querySelector('#app .profile-widgets'),grid=root?.querySelector('.profile-widget-grid');if(!grid||context.shared)return;
 if(!window.WorkoutProfileUI.prepareEditing(!editing))return false;
 window.WorkoutReorder.cancel();editing=!editing;
 window.WorkoutWidgetEditor.arrange({root,grid,editing,owner:'profile',units:units(read('self')),cardSelector:':scope>.profile-widget',idAttribute:'data-profile-unit',markup:arrangementControls,headings:'.profile-widget-heading'});
 window.WorkoutProfileUI.editingChanged();
 document.querySelector('#app [data-action=profile-edit]')?.focus({preventScroll:true});return true;
}
function openMerge(id){
 if(context.shared)return;
 const layout=read('self'),group=layout.mergedWidgets.find(g=>g.id===id);if(id&&!group)return;
 api.openModal({type:'profile-widget-merge',groupId:group?.id||'',widgets:group?[...group.widgets]:['',''],query:'',original:JSON.stringify(layout),returnTo:api.getModal(),restoreSelector:group?`[data-merge-id="${group.id}"][data-merge-operation=edit]`:'#profile-library-merge'});
}
function mergeCandidates(layout,groupId){
 const group=layout.mergedWidgets.find(g=>g.id===groupId),used=layout.mergedWidgets.filter(g=>g!==group).flatMap(g=>g.widgets);
 return catalogue().filter(w=>groupId?group?.widgets.includes(w.id):!used.includes(w.id)&&(pickerIds.includes(w.id)||layout.widgets.includes(w.id)));
}
function mergeMarkup(m){
 const layout=read('self'),items=mergeCandidates(layout,m.groupId),stale=context?.shared||m.original!==JSON.stringify(layout),valid=!stale&&m.widgets.every(id=>items.some(w=>w.id===id))&&m.widgets[0]!==m.widgets[1];
 const body=window.WorkoutWidgetEditor.mergeForm(m,{items,stale,valid,label:id=>catalogue().find(w=>w.id===id)?.name||'Widget',command:mergeCommand,parts,ids:layout.widgets,allowed:composition().allowed,icon:api.icon,owner:'profile'});
 return api.sheet(m.groupId?'Edit merged widgets':'Merge widgets',body,`<div class="dashboard-merge-footer">${mergeCommand('cancel','Cancel','','secondary')}${mergeCommand('save',m.groupId?'Save merge':'Merge',valid?'':'disabled','primary')}</div>`,true);
}
function focusUnit(id){const root=[...document.querySelectorAll('#app [data-profile-unit]')].find(e=>e.dataset.profileUnit===id);(root?.querySelector('button:not(:disabled)')||document.querySelector('[data-action=profile-widget-add]'))?.focus({preventScroll:true});}
function handleMerge(d){const m=api.getModal(),op=d.mergeOperation;if(context?.shared)return;if(op==='open'||op==='edit'){openMerge(d.mergeId);return;}if(op==='unmerge'){try{const layout=D().unmergeLayout(read('self'),d.mergeId,composition()),group=read('self').mergedWidgets.find(g=>g.id===d.mergeId);if(save('self',layout)){api.render();focusUnit(group.widgets[0]);api.toast('Widgets unmerged');}}catch(e){api.toast(e.message);}return;}if(m?.type!=='profile-widget-merge')return;if(op==='cancel'){api.closeModal();return;}if(op==='swap'){m.widgets.reverse();m.focusOperation='swap';api.renderModal();return;}if(op==='save')try{if(m.original!==JSON.stringify(read('self')))throw Error('This profile changed. Close this sheet and try again.');const id=m.groupId||'merge-'+crypto.randomUUID(),layout=D().mergeLayout(read('self'),m.widgets,id,{...composition(),fromLibrary:!m.groupId});if(!save('self',layout))throw Error('Could not save the merge on this device. Try again.');api.closeModal(true);api.render();focusUnit(id);api.toast(m.groupId?'Merge updated':'Widgets merged');}catch(e){m.error=e.message;api.renderModal();}}
function pickerItems(){
 const definitions=catalogue();
 return pickerIds.map(id=>definitions.find(w=>w.id===id)).map(w=>({...w,
  ...(w.id==='activity-calendar'?{libraryName:'Workout calendar'}:{}),
  ...(['profile-goals','profile-week'].includes(w.id)?{size:'medium'}:{})
 }));
}
function sampleData(){
 const exercises=['Bench press','Squat','Deadlift'].map((name,i)=>({id:'sample-exercise-'+i,name,measurement:'weight_reps'}));
 const sessions=[1,3,5,7,9,11].map((days,i)=>{
  const date=new Date();date.setDate(date.getDate()-days);date.setHours(9,0,0,0);
  const exercise=exercises[i%3];
  return {id:'sample-session-'+i,name:['Upper body','Lower body','Full body'][i%3],status:'completed',
   started_at:date.toISOString(),ended_at:new Date(+date+45*60000).toISOString(),
   exercises:[{...exercise,id:'sample-entry-'+i,exercise_id:exercise.id,sets:[{completed:true,weight:[70,100,120][i%3],reps:5}]}]};
 });
 return {exercises,sessions,goals:[
  {title:'Train 12 times',target:12,value:8},{title:'Bench press 80 kg',target:80,value:70}
 ],weekly_plans:[{id:'sample-week',name:'My training week',slots:[0,2,4].map((weekday,i)=>({weekday,template:{name:['Upper body','Lower body','Full body'][i]}}))}]};
}
function libraryOptions(m){
 const items=pickerItems(),layout=read(context.key),L=window.WorkoutWidgetLibrary,data=sampleData();
 return {scope:'profile',state:m,items,flat:true,size:w=>D().widgetSize(w.id,layout.widgetSizes,items),
  preview:(w,size)=>`<article class="profile-widget dashboard-size-${esc(size)}" inert aria-hidden="true">${widgetMarkup(w.id,{week:'sample-week'},data,{preview:true,sample:true,size})}</article>`,
  feedback:m.notice?`<span>${esc(m.notice)}</span>${m.undo?b('profile-widget-undo','Undo','text-button'):''}`:'',
  card:w=>{
   const added=layout.widgets.includes(w.id),name=L.displayName(w);
   return {added,action:b(added?'profile-widget-manage':'profile-widget-insert',added?'Added · Manage':api.icon('plus')+' Add Widget','library-card-action',`data-widget="${w.id}" id="profile-add-${w.id}" aria-label="${added?'Manage':'Add'} ${esc(name)}"`)};
  }
 };
}
function openLibrary(){api.openModal({type:'profile-widget-library',galleryIds:pickerIds,previewWidget:pickerIds[0],scroll:0,restoreSelector:'[data-action=profile-widget-add]'});}
function picker(m){
 const options=libraryOptions(m),L=window.WorkoutWidgetLibrary;
 const actions=`<div class="dashboard-editor-actions profile-library-actions" aria-label="Profile arrangement">${mergeCommand('open',api.icon('merge')+'<span>Merge</span>','id="profile-library-merge" aria-label="Merge widgets" aria-haspopup="dialog"','secondary widget-library-merge')}</div>`;
 return api.sheet('Profile widget library',actions+L.content(options),L.footer(options),true);
}
function afterRender(m){if(m?.type==='profile-widget-library')window.WorkoutWidgetLibrary.restore(m);if(m?.type==='profile-widget-merge'){window.WorkoutWidgetEditor.bindMergeSearch(m,mergeCandidates(read('self'),m.groupId));const selector=m.focusField?`[data-merge-field="${m.focusField}"]`:m.focusOperation?`[data-merge-operation="${m.focusOperation}"]`:null;if(selector)document.querySelector('#modal-root '+selector)?.focus({preventScroll:true});delete m.focusField;delete m.focusOperation;}}
function modalMarkup(m){if(m.type==='profile-widget-resize')return api.sheet('Resize widget',window.WorkoutWidgetEditor.sizePicker(m,true),'',true);if(m.type==='profile-widget-merge')return mergeMarkup(m);if(m.type==='profile-widget-library')return picker(m);if(m.type==='profile-widget-source'){const week=m.widget==='profile-week',layout=read('self'),items=(api.getData()[week?'weekly_plans':'templates']||[]).filter(p=>!p.archived);return api.sheet('Choose '+(week?'weekly plan':'template'),`<div class="profile-source-list">${items.map(p=>b('profile-widget-feature',esc(p.name),'profile-recent-row',`data-widget="${m.widget}" data-id="${esc(p.id)}" aria-pressed="${layout[week?'week':'template']===p.id}"`)).join('')||'<p class="sheet-note">Save a '+(week?'weekly plan':'template')+' in Templates first.</p>'}</div>`,'',true);}
 if(m.type==='profile-widget-day')return api.sheet(m.day,history(m.rows,{shared:m.shared,day:m.day}));
 if(m.type==='profile-widget-details'){const w=catalogue().find(w=>w.id===m.widget),data=api.getData(),basic=window.WorkoutDashboard.widgetSource(w.id)==='basic';return api.sheet(w.name,`<div class="basic-distribution">${basic?window.WorkoutBasicAnalyticsUI.renderWidget(w.id,data.sessions,data.exercises)+window.WorkoutBasicAnalyticsUI.renderDialog(data.sessions,data.exercises):window.WorkoutAnalyticsUI.renderWidget(w.id,data)}</div>`,'',true);}return null;}
function handleAction(action,d={}){
 if(action.startsWith('activity-widget-')){calendarAction(action.replace('activity-widget-',''),d,activityView,api.getData().sessions,false,false);return true;}
 if(!action.startsWith('profile-widget-'))return false;
 if(!context)return true;const layout=read(context.key),id=d.widget,m=api.getModal();if(m?.type==='profile-widget-library')window.WorkoutWidgetLibrary.remember(m);
 if(context.shared&&['profile-widget-options','profile-widget-add','profile-widget-insert','profile-widget-edit','profile-widget-remove','profile-widget-move','profile-widget-merge','profile-widget-manage','profile-widget-undo'].includes(action))return true;
 if(action==='profile-widget-resize'&&!context.shared){const model=resizeSnapshot(id);if(model)api.openModal({type:'profile-widget-resize',...model});}
 else if(action==='profile-widget-resize-set'&&!context.shared&&m?.type==='profile-widget-resize'){try{saveSize(m,d.size);api.closeModal(true);api.render();document.querySelector(m.restoreSelector)?.focus({preventScroll:true});api.toast('Widget resized');}catch(e){m.error=e.message;api.renderModal();}}
 else if(action==='profile-widget-options'||action==='profile-widget-add')openLibrary();
 else if(action==='profile-widget-edit'){if(m?.type==='profile-widget-library')api.closeModal(true);toggleEditing();}
 else if(action==='profile-widget-merge')handleMerge(d);
 else if(action==='profile-widget-manage'){api.closeModal();if(!editing)toggleEditing();const unit=units(layout).find(w=>w.id===id||w.widgets?.includes(id));focusUnit(unit?.id||id);}
 else if(action==='profile-widget-undo'&&m?.type==='profile-widget-library'&&m.undo){if(JSON.stringify(layout)!==m.undo.after){m.undo=null;m.notice='Profile changed. Manage the widget to adjust it.';api.renderModal();}else if(save(context.key,JSON.parse(m.undo.before))){m.undo=null;m.notice='Addition undone.';api.render();api.renderModal();}}
 else if(action==='profile-widget-insert'){
  if(m?.saving)return true;
  if(pickerIds.includes(id)&&!layout.widgets.includes(id)){
   layout.widgets.push(id);
   if(m?.type==='profile-widget-library'){const w=pickerItems().find(w=>w.id===id);layout.widgetSizes={...layout.widgetSizes,[id]:window.WorkoutWidgetLibrary.selectedSize(w,libraryOptions(m))};}
   if(save(context.key,layout))void api.completeWidgetAddition(`[data-profile-unit="${id}"]`,window.WorkoutWidgetLibrary.displayName(catalogue().find(w=>w.id===id))+' added').catch(error=>api.toast(error.message));
  }
 }
 else if((action==='profile-widget-remove'||action==='profile-widget-move')&&!context.shared){const rows=units(layout),i=rows.findIndex(w=>w.id===id);if(i<0)return true;let next=layout;if(action==='profile-widget-remove'){if(rows[i].merged)return true;next=normalize({...layout,widgets:layout.widgets.filter(w=>w!==id)});}else{const j=i+Number(d.direction);if(j<0||j>=rows.length)return true;[rows[i],rows[j]]=[rows[j],rows[i]];next=D().reorderLayout(layout,rows.map(w=>w.id),composition());}if(save('self',next)){api.render();focusUnit(action==='profile-widget-remove'?units(next)[Math.min(i,units(next).length-1)]?.id:id);}}
 else if(action==='profile-widget-source'&&!context.shared)api.openModal({type:'profile-widget-source',widget:id});
 else if(action==='profile-widget-feature'&&!context.shared){const week=id==='profile-week',items=api.getData()[week?'weekly_plans':'templates']||[];if(items.some(p=>p.id===d.id&&!p.archived)){layout[week?'week':'template']=d.id;if(save('self',layout)){api.closeModal();api.render();}}}
 else if(action==='profile-widget-details'&&!context.shared){if(catalogue().some(w=>w.id===id))api.openModal({type:'profile-widget-details',widget:id});}
 else calendarAction(action.replace('profile-widget-',''),d,views.get(context.key),context.shared?context.sharedRows:api.getData().sessions,context.shared,true);
 return true;
}
function calendarAction(action,d,view,rows,shared){if(!view)return;rows=rows||[];if(action==='month-prev')view.month=P.shiftMonth(view.month,-1);else if(action==='month-next'&&view.month<P.monthKey(Date.now()))view.month=P.shiftMonth(view.month,1);else if(action==='month-current')view.month=P.monthKey(Date.now());else if(action==='day'){if(P.calendar(rows,view.month).days.some(v=>v.key===d.day&&!v.future))api.openModal({type:'profile-widget-day',day:d.day,rows,shared});return;}else return;if(shared)api.renderModal();else api.render();}
window.WorkoutProfileWidgets={sampleData,isEditing:()=>editing,toggleEditing,init,normalize,read,catalogue,units,render,history,activity,modalMarkup,handleAction,afterRender,layoutControls};
})();
