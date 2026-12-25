/* Shared widget library presentation; Dashboard placement keeps its own handlers. */
(()=>{
'use strict';
let api;
const D=()=>window.WorkoutDashboard;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const help=(title,copy)=>`data-help-topic="${esc(title)}" data-help-copy="${esc(copy)}"`;
const button=(action,label,attrs='',cls='library-card-action')=>window.WorkoutUI.button({action:'dashboard-browser-'+action,html:label,className:cls,attributes:attrs});
const isBrowser=m=>m?.type==='dashboard-widgets';
const displayName=w=>w.libraryName||w.name;
const categories=Object.freeze([{id:'all',name:'All categories'},{id:'training',name:'Training'},{id:'nutrition',name:'Nutrition'},{id:'progress',name:'Progress'},{id:'recovery',name:'Recovery'}].map(Object.freeze));
const libraryViews=new Map();
const collection=id=>D().libraryGroups.find(g=>g.id===id)||D().libraryGroups[0];
const categoryName=id=>categories.find(c=>c.id===id)?.name||'Progress';
function remember(m){m.scroll=document.querySelector('#modal-root .sheet-content')?.scrollTop||0;m.focusId=document.activeElement?.id||'';}
function open(returnTo=null){api.openModal({type:'dashboard-widgets',group:'all',detail:'all',query:'',addedOnly:false,expanded:[],scroll:0,returnTo,restoreSelector:'[data-action="dashboard-add-widget"]'});}
function openAnalytics(source='basic',returnTo=null,restoreSelector=''){
 api.openModal({type:'dashboard-widgets',destination:source,group:'all',detail:'all',query:'',addedOnly:false,expanded:[],scroll:0,returnTo,restoreSelector});
}
// Miniatures mirror the widget's layout with fixed, non-personal sample data.
// Keep every offered ID explicit: an unknown widget must never masquerade as a chart.
const previewBase=typeof document!=='undefined'?(document.currentScript?.src.replace(/[^/]+$/,'')||'/'):'/';
const miniTitle=(name,control='…')=>`<div class="widget-sample-heading"><strong>${esc(name)}</strong>${control?`<span>${esc(control)}</span>`:''}</div>`;
const miniButton=(label,primary=false)=>`<span class="widget-sample-button ${primary?'is-primary':''}">${esc(label)}</span>`;
const miniRow=(title,detail,trailing='›')=>`<div class="widget-sample-row"><span><strong>${esc(title)}</strong><small>${esc(detail)}</small></span><span>${esc(trailing)}</span></div>`;
const miniProgress=(title,detail,percent)=>`<div class="widget-sample-goal"><strong>${esc(title)}</strong><span class="widget-sample-progress"><i style="width:${percent}%"></i></span><small>${esc(detail)}</small></div>`;
function miniCalendar(kind){
 const active=[1,3,5,8,10,12,15,17,19,22,24,26],cardio=[3,7,10,14,17,21,24,28];
 return `<div class="widget-sample-calendar ${kind==='health'?'is-health':''}">${['M','T','W','T','F','S','S'].map(d=>`<small>${d}</small>`).join('')}<span class="is-blank"></span>${Array.from({length:31},(_,i)=>{const day=i+1,on=active.includes(day),run=kind==='health'&&cardio.includes(day);return `<span class="${on&&run?'is-both':on?'is-active':run?'is-cardio':''}">${day}${kind==='health'?`<i>${on&&run?'R/C':on?'R':run?'C':''}</i>`:''}</span>`;}).join('')}</div>`;
}
function miniLine(points,ticks){
 return `<svg class="widget-sample-chart" viewBox="0 0 260 105" aria-hidden="true"><path class="grid" d="M8 14h214M8 44h214M8 74h214"/>${ticks.map((v,i)=>`<text x="257" y="${18+i*30}" text-anchor="end">${esc(v)}</text>`).join('')}<polyline points="${points}"/><text x="8" y="101">1 Dec</text><text x="222" y="101" text-anchor="end">15 Dec</text></svg>`;
}
// Shared with the placed widget; sample records are passed explicitly, never read from storage.
function templatesMarkup(templates,size,icon){
 const slots=size==='medium'?2:4,visible=templates.slice(0,slots),control=(action,html,className,attributes='')=>window.WorkoutUI.button({action,html,className,attributes});
 const saved=visible.map(t=>control('template-preview',`<strong>${esc(t.name)}</strong><small>${t.exercises.length} exercise${t.exercises.length===1?'':'s'}</small>${icon('chevron')}`,'dashboard-template-option',`data-id="${esc(t.id)}"`)).join('');
 const empty=Array.from({length:slots-visible.length},()=>control('new-template',`${icon('plus')}<span>Create template</span>`,'dashboard-template-option dashboard-template-empty')).join('');
 return `<section class="dashboard-template-chooser" aria-label="Choose a Template"><header><h3>Choose a Template</h3>${templates.length>slots?control('quick-templates','All','text-button','aria-label="All templates"'):''}</header><div class="dashboard-template-options">${saved}${empty}</div></section>`;
}
function preview(w,scope,size=D().widgetSize(w.id)){
 const template=w.id==='template-chooser'?templatesMarkup(['A','B','C'].map((letter,i)=>({id:'sample-template-'+i,name:'Foundation '+letter,exercises:Array(4).fill(null)})),size,api.icon):'',rendered=template||api?.previewFocusChart?.(w.id,size)||window.WorkoutBasicAnalyticsUI?.previewWidget(w.id,scope!=='analytics',size)||window.WorkoutNeedsWidgets?.previewWidget(w.id,size);
 if(rendered){
  // Preserve real controls visually; inert samples cannot edit data or take focus.
  const content=w.needsWidget||w.focusWidget||template?`<div class="dashboard-module-body">${rendered}</div>`:rendered;
  return `<div class="library-card-preview dashboard-widget-preview widget-rendered-preview" data-widget-preview="${esc(w.id)}" role="img" aria-label="${esc(w.name+': '+w.summary+' Illustrative sample.')}"><div class="${scope==='analytics'?'analytics-widgets':'workout-dashboard'}" inert aria-hidden="true"><div class="dashboard-modules"><article class="dashboard-module ${scope==='analytics'?'analytics-widget-unit':''} dashboard-size-${esc(size)}" ${scope==='analytics'?'data-analytics-widget-id':'data-dashboard-module'}="${esc(w.id)}">${content}</article></div></div></div>`;
 }
 let graphic,description;
 if(w.id==='weekly-target'){graphic=miniProgress('This week','2 of 3 completed workouts',67);description="Track completed workouts against your chosen weekly commitment.";
 }else if(w.id==='muscle-targets'){graphic=miniProgress('Chest','8 of 10 chosen direct sets',80)+miniProgress('Quads','6 of 10 chosen direct sets',60);description="Compare direct working sets with your own muscle targets.";
 }else if(w.id==='macros'){
  graphic='<strong class="widget-sample-value">1,640 kcal</strong><small>Today · Manual</small><div class="dashboard-preview-totals"><span>Protein<b>110 g</b></span><span>Carbs<b>165 g</b></span><span>Fats<b>60 g</b></span></div>';
  description='Small macros widget: energy in kcal or kJ first, followed by Protein, Carbs and Fats labels with gram values below.';
 }else if(w.id==='training-week'){
  graphic=miniTitle('Training week')+`<div class="widget-sample-days">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d,i)=>`<span>${d}<i>${[0,2,4].includes(i)?'●':'–'}</i></span>`).join('')}</div>`;
  description='Compact seven-day plan. Tap a day in the app to open its workout.';
 }else if(w.id==='start-workout'){
  graphic=`<div class="widget-sample-actions">${miniButton('Start Workout',true)}${miniButton('Choose a Template')}</div>`;
  description='Start Workout button with Choose a Template underneath.';
 }else if(w.id==='start-workout-pill'){
  graphic='<div class="dashboard-preview-start-pill"><strong>Training</strong><span>Start</span></div>';
  description='Start pill beside the Training heading.';
 }else if(w.id==='template-chooser'){
  graphic=miniTitle('Choose a Template','')+'<div class="widget-sample-templates">'+miniRow('Foundation A','4 exercises')+miniRow('Foundation B','4 exercises')+miniRow('Foundation C','4 exercises')+'<div class="widget-sample-row widget-sample-create">＋ Create template</div></div>';
  description='Saved workout rows with exercise counts and arrows to preview a template.';
 }else if(w.id==='goal-progress'){
  graphic=miniTitle('Goals','⚙')+'<small>Personal goal</small>'+miniProgress('Bench press 100 kg','60 kg / 100 kg',60);
  description='Personal bench press goal with a progress bar showing 60 out of 100 kilograms.';
 }else if(w.id==='profile-goals'){
  graphic=miniProgress('Bench press 100 kg','In progress',60)+miniProgress('Train 12 times','In progress',75);
  description='Two current goals with individual progress bars.';
 }else if(w.id==='recent-history'){
  graphic=miniRow('Upper body','14 Dec · 4 exercises')+miniRow('Lower body','12 Dec · 5 exercises')+miniRow('Full body','10 Dec · 5 exercises');
  description='Three completed workouts with dates, exercise counts and detail arrows.';
 }else if(w.id==='profile-template'){
  graphic=miniTitle('Upper body','')+miniRow('Bench press','3 sets','')+miniRow('Seated row','3 sets','')+miniRow('Shoulder press','2 sets','');
  description='A featured Upper body template with exercises and set counts.';
 }else if(w.id==='profile-week'){
  graphic=miniTitle('My training week','')+`<div class="widget-sample-plan">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d,i)=>`<span><strong>${d}</strong><small>${({0:'Upper',2:'Lower',4:'Full body'})[i]||'Rest'}</small></span>`).join('')}</div>`;
  description='Featured seven-day plan with named workouts and rest days.';
 }else if(['muscle-visualiser','muscle-estimated-sets','muscle-recent-work'].includes(w.id)){
  const mode=w.anatomyMode,asset={explore:'explore',volume:'sets',recent:'recent'}[mode];
  const picker=(text)=>`<span class="widget-model-select">${text}<span>⌄</span></span>`;
  const steps='<span class="widget-model-steps">‹　›</span>';
  const controls=mode==='explore'?`<div class="widget-model-controls">${picker('Visible muscles')}${picker('Rectus femoris')}${steps}</div>`
   :mode==='volume'?`<div class="widget-model-controls is-volume">${picker('Last 7 days')}${picker('Total')}</div><div class="widget-model-scale is-volume"><span>0</span><span class="widget-model-gradient"></span><span>6 sets</span></div>`
   :`<div class="widget-model-controls is-recent">${picker('Quadriceps')}<span class="widget-model-age"><small>Last logged work</small><span>1 day ago</span></span>${steps}</div><div class="widget-model-scale is-recent"><span>Primary</span><span>Secondary</span><span>Involved</span><span>Elapsed</span></div>`;
  graphic=`<div class="widget-sample-model"><div class="widget-model-stage"><img src="${previewBase}widget-previews/${asset}.png" width="240" height="300" alt="" loading="lazy" decoding="async"><span class="widget-model-menu">•••</span><span class="widget-model-height"><i></i></span><div class="widget-model-camera"><span>Interactive <small>Off</small></span><span>Reset</span></div></div>${controls}</div>`;
  description=mode==='explore'?'Muscle model with camera-height control, Interactive and Reset, plus region and muscle selectors.':mode==='volume'?'Muscle model with estimated-set shading, date range, set type and colour scale.':'Muscle model with recent-work shading, muscle group, time since work and colour scale.';

 }else{
  graphic='<p class="widget-sample-unavailable">Preview unavailable</p>';description='A visual example is not available for this widget.';
 }
 return `<div class="library-card-preview dashboard-widget-preview" data-widget-preview="${esc(w.id)}" role="img" aria-label="${esc(w.name+': '+description+' Illustrative sample.')}">${graphic}</div>`;
}
// Search metadata lives beside each stable widget definition, independent of placement.
const countLabel=count=>count+' widget'+(count===1?'':'s');
const normalized=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function nearWord(a,b){
 if(a.length<4||Math.abs(a.length-b.length)>1)return false;
 let i=0,j=0,edits=0;
 while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++edits>1)return false;if(a.length>=b.length)i++;if(b.length>=a.length)j++;}
 return edits+(i<a.length||j<b.length?1:0)<=1;
}
function matching(widgets,query){
 const q=normalized(query);if(!q)return [...widgets];const terms=q.split(' ');
 return widgets.map((w,index)=>{
  const name=normalized(displayName(w)),aliases=normalized(w.name+' '+(w.aliases||'')),description=normalized((w.summary||'')+' '+w.description+' '+categoryName(w.category)+' '+collection(D().libraryGroup(w.id)).name),words=(name+' '+aliases+' '+description).split(' ');
  let score=name===q?100:name.startsWith(q)?90:name.includes(q)?80:terms.every(t=>(name+' '+aliases).includes(t))?60:terms.every(t=>(name+' '+aliases+' '+description).includes(t))?40:terms.every(t=>words.some(word=>word.startsWith(t)||nearWord(t,word)))?10:0;
  return {w,index,score};
 }).filter(r=>r.score).sort((a,b)=>b.score-a.score||a.index-b.index).map(r=>r.w);
}
function filtered(items,m,isAdded){const searching=!!normalized(m.query);return matching(items,m.query).filter(w=>(searching||!m.group||m.group==='all'||D().libraryGroup(w.id)===m.group)&&(searching||!D().hasDetail(m.group)||!m.detail||m.detail==='all'||D().widgetDetail(w.id)===m.detail)&&(!m.addedOnly||isAdded(w)));}
function thumbnail(w,icon){
 if(w.anatomyMode){const asset={explore:'explore',volume:'sets',recent:'recent'}[w.anatomyMode];return `<img src="${previewBase}widget-previews/${asset}.png" alt="" loading="lazy" decoding="async">`;}
 if(['macros','muscle-volume-bars','weekly-workouts','core-overview'].includes(w.id))return '<svg viewBox="0 0 44 44" aria-hidden="true"><path d="M9 33V23m9 10V11m9 22V18m9 15V7" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>';
 if(['lift-progression','bodyweight-trend'].includes(w.id))return '<svg viewBox="0 0 44 44" aria-hidden="true"><path d="m5 33 8-9 8 4 8-15 10-6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
 return icon(w.icon||(['profile-template'].includes(w.id)?'folder':['profile-week'].includes(w.id)?'calendar':'trophy'));
}
// Shared collection, results and detail views. Destinations retain their own storage and eligibility.
const sizeLabel=size=>size[0].toUpperCase()+size.slice(1);
function selectedSize(w,options){return options.size?options.size(w):D().widgetSize(w.id,null,options.items);}
function galleryWidgets(options){const ids=options.state.galleryIds||[];return ids.map(id=>options.items.find(w=>w.id===id)).filter(Boolean);}
function selectedWidget(options){const widgets=galleryWidgets(options);return widgets.find(w=>w.id===options.state.previewWidget)||widgets[0];}
function libraryCards(options){
 const {scope,widgets,card,icon,empty,state={}}=options;
 return widgets.map(w=>{const status=card(w),attribute=scope==='profile'?'data-profile-widget-choice':scope==='analytics'?'data-analytics-choice':'data-dashboard-choice',name=displayName(w);
  return `<article class="library-browser-card widget-library-card" ${attribute}="${w.id}" data-widget-choice="${w.id}"><button type="button" class="widget-library-summary" id="${scope}-preview-toggle-${w.id}" data-widget-preview-open="${w.id}" aria-label="Preview ${esc(name)}"><span class="widget-library-thumbnail" aria-hidden="true">${thumbnail(w,icon)}</span><span class="widget-library-copy"><strong class="widget-library-name">${esc(name)}</strong><span class="library-card-meta">${esc(w.summary||w.description)}</span><span class="widget-library-meta">${status.added?'<span class="library-card-status is-added">Added</span> · ':''}${esc(collection(D().libraryGroup(w.id)).name)}</span></span><span class="widget-library-chevron" aria-hidden="true">›</span></button></article>`;
 }).join('')||`<div class="library-browser-empty"><p>${esc(empty)}</p><button type="button" class="text-button" data-widget-clear="${scope}">Clear search and filters</button></div>`;
}
function home(options){return !options.state.query?.trim()&&!options.state.addedOnly&&(!options.state.group||options.state.group==='all')&&!options.state.browseAll;}
function countText(options){return countLabel(options.widgets.length)+(options.state.addedOnly?' · Added':'');}
function browsing(options){
 const {scope,state,icon,items}=options;
 if(home(options))return `<h3 class="widget-collection-heading" id="${scope}-library-heading" tabindex="-1">Collections</h3><div class="widget-collection-list">${D().libraryGroups.filter(g=>g.id!=='all'&&items.some(w=>D().libraryGroup(w.id)===g.id)).map(g=>`<button type="button" class="widget-collection" id="${scope}-collection-${g.id}" data-widget-group="${g.id}"><span class="widget-collection-icon collection-${g.id}" aria-hidden="true">${icon(g.icon)}</span><span class="widget-library-copy"><strong>${esc(g.name)}</strong><span>${esc(g.summary)}</span><small>${countLabel(items.filter(w=>D().libraryGroup(w.id)===g.id).length)}</small></span><span class="widget-library-chevron" aria-hidden="true">›</span></button>`).join('')}</div><button type="button" class="text-button widget-browse-all" data-widget-browse-all>Browse all widgets</button>`;
 const searching=!!state.query?.trim(),title=searching?'Search results':collection(state.group).name;
 return `<div class="widget-collection-navigation"><button type="button" class="text-button" data-widget-library-back="collections">‹ Collections</button><h3 id="${scope}-library-heading" tabindex="-1">${esc(title)}</h3></div>${!searching&&D().hasDetail(state.group)?`<label class="widget-detail-filter"><span>Detail level</span><select id="${scope}-widget-detail" data-widget-detail="${scope}" aria-label="Widget detail level">${D().detailLevels.map(level=>`<option value="${level.id}" ${level.id===(state.detail||'all')?'selected':''}>${level.name}</option>`).join('')}</select></label>`:''}<p class="library-browser-count" role="status">${countText(options)}</p><div class="library-browser-list">${libraryCards(options)}</div>`;
}
function collectionBack(target,label,icon){return window.WorkoutUI.button({action:target,namespace:'widget-library-back',variant:'secondary',className:'secondary widget-library-back',html:icon('back')+'<span>'+label+'</span>',attributes:'aria-label="Back to '+label.toLowerCase()+'"'});}
function detail(options,w){
 const {scope,state,icon}=options,widgets=galleryWidgets(options),group=collection(state.group),title=state.query?.trim()?'Search results':group.name;
 const navigation=options.flat?'':`<div class="widget-gallery-context">${collectionBack(state.galleryReturn==='results'?'widgets':'collections',state.galleryReturn==='results'?'Results':'Collections',icon)}<span class="widget-gallery-provider">${group.icon?icon(group.icon):''}${esc(title)}</span></div>`;
 return `${navigation}<div class="widget-gallery-track" data-widget-gallery-track role="region" aria-roledescription="carousel" aria-label="${esc(options.flat?'Profile widgets':title+' widgets')}" tabindex="0">${widgets.map((item,i)=>{
  const size=state.previewSizes?.[item.id]||selectedSize(item,options),header=item.placement==='header',name=displayName(item);
  return `<article class="widget-gallery-slide" data-gallery-widget="${item.id}" role="group" aria-roledescription="slide" aria-label="${esc(name)}, ${i+1} of ${widgets.length}" aria-hidden="${item.id!==w.id}"><div class="widget-gallery-caption"><h3>${esc(name)}</h3><p>${esc(item.summary||item.description)}</p></div><div class="widget-gallery-preview-space"><div class="widget-preview-stage ${header?'is-header':''}" data-widget-preview-stage data-preview-size="${header?'header':size}" style="--widget-preview-height:${header?72:D().sizeHeights[size]}px"><div class="widget-preview-canvas">${options.preview?options.preview(item,size):preview({...item,name},scope,size)}</div>${window.WorkoutWidgetEditor.resizeButton({...item,name,size},'preview',item.id===w.id)}</div></div></article>`;
 }).join('')}</div>`;
}
function footer(options){
 const w=selectedWidget(options);if(!w)return '';const status=options.card(w),widgets=galleryWidgets(options),index=widgets.indexOf(w);
 return `<div class="widget-library-detail-footer" data-widget-library="${options.scope}"><div class="widget-gallery-pagination"><button type="button" class="icon-button" data-widget-gallery-step="previous" aria-label="Previous widget" ${index===0?'disabled':''}>‹</button><div class="widget-gallery-dots">${widgets.length<=9?widgets.map((item,i)=>`<button type="button" data-widget-gallery-dot="${item.id}" aria-label="Show ${esc(displayName(item))}, ${i+1} of ${widgets.length}" ${item.id===w.id?'aria-current="true"':''}><span></span></button>`).join(''):`<span>${index+1} / ${widgets.length}</span>`}</div><button type="button" class="icon-button" data-widget-gallery-step="next" aria-label="Next widget" ${index===widgets.length-1?'disabled':''}>›</button></div><span class="widget-gallery-status" role="status" aria-live="polite">${esc(displayName(w))}, ${index+1} of ${widgets.length}</span><div class="widget-library-feedback" role="status" aria-live="polite">${options.feedback||''}</div>${status.action}</div>`;
}
function libraryContent(options){
 libraryViews.set(options.scope,options);const {scope,query,icon,notice='',state}=options,w=selectedWidget(options);if(w)state.previewWidget=w.id;else if(state.galleryIds){delete state.galleryIds;delete state.previewWidget;state.group='all';}
 return `<section class="library-browser widget-library-browser ${scope}-widget-browser ${w?'is-detail':''}" data-widget-library="${scope}">${w?detail(options,w):`<div class="widget-library-tools"><label class="settings-search">${icon('search')}<input type="search" id="${scope}-widget-search" ${scope==='profile'?'data-profile-widget-search':'data-dashboard-search'} aria-label="Search widgets" placeholder="Search all widgets" value="${esc(query)}"></label><div class="widget-library-filters">${options.merge||''}<label><input id="${scope}-widget-added" type="checkbox" data-widget-added="${scope}" ${state.addedOnly?'checked':''}> Added only</label></div></div><div class="widget-library-feedback" role="status" aria-live="polite">${options.feedback||''}</div><div class="widget-library-results">${browsing(options)}</div>`}${notice}</section>`;
}
function updateLibrary(options){libraryViews.set(options.scope,options);const root=document.querySelector('.'+options.scope+'-widget-browser');if(!root)return;const results=root.querySelector('.widget-library-results');if(results)results.innerHTML=browsing(options);const feedback=root.querySelector('.widget-library-feedback');if(feedback)feedback.innerHTML=options.feedback||'';}
const galleryRequests=new WeakMap();
function galleryTrack(){return document.querySelector('#modal-root [data-widget-gallery-track]');}
function galleryTarget(track,slide){return slide.offsetLeft-(track.clientWidth-slide.offsetWidth)/2;}
function galleryCurrent(track){return [...track.children].reduce((best,slide)=>Math.abs(galleryTarget(track,slide)-track.scrollLeft)<Math.abs(galleryTarget(track,best)-track.scrollLeft)?slide:best,track.firstElementChild);}
function syncGallery(track){
 if(!track.isConnected)return;const scope=track.closest('[data-widget-library]').dataset.widgetLibrary,options=libraryViews.get(scope),slide=galleryCurrent(track);if(!slide||!options||api?.getModal()!==options.state)return;
 const id=slide.dataset.galleryWidget;if(options.state.previewWidget===id)return;options.state.previewWidget=id;
 for(const item of track.children){item.setAttribute('aria-hidden',String(item!==slide));const grip=item.querySelector('.widget-resize-handle');if(grip)grip.tabIndex=item===slide?0:-1;}
 closeSizeChoices(track);
 const target=document.querySelector('#modal-root .sheet-footer');if(target)target.innerHTML=footer(options);
}
function moveGallery(track,id,instant=false){
 const slide=[...track.children].find(e=>e.dataset.galleryWidget===id);if(!slide)return;
 const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches||api.prefs()?.reduceMotion;
 // Cancel an earlier animation before accepting a new destination (including its current offset).
 galleryRequests.set(track,id);
 track.scrollTo({left:track.scrollLeft,behavior:'instant'});
 track.scrollTo({left:galleryTarget(track,slide),behavior:instant||reduce?'instant':'smooth'});if(instant||reduce){galleryRequests.delete(track);syncGallery(track);}
}
function fitPreview(){
 const track=galleryTrack();if(!track)return;const scope=track.closest('[data-widget-library]').dataset.widgetLibrary,slides=[...track.children],content=track.closest('.sheet-content'),root=track.closest('.widget-library-browser');
 const selector=scope==='profile'?'#app .profile-widget-grid':scope==='analytics'?'#app .analytics-widgets .dashboard-modules':'#app .workout-dashboard .dashboard-modules';
 const grid=[...document.querySelectorAll(selector)].find(e=>e.clientWidth>0),gridStyle=grid&&getComputedStyle(grid),card=grid?.querySelector(':scope > article,:scope > .dashboard-module'),columns=gridStyle?.gridTemplateColumns.split(' ').filter(v=>v.endsWith('px')).map(parseFloat),nativeWidth=card?parseFloat(getComputedStyle(card).width):columns?.[0]||grid?.clientWidth||Math.min(720,window.innerWidth-32);
 // Measure the page's real named units, never the gallery's available space.
 track.style.removeProperty('--widget-gallery-caption-height');
 track.style.removeProperty('--widget-gallery-title-height');
 let largestHeight=72;
 for(const slide of slides){const stage=slide.querySelector('.widget-preview-stage'),size=stage.dataset.previewSize,height=size==='header'?72:parseFloat(gridStyle?.getPropertyValue('--dashboard-'+size+'-height'))||D().sizeHeights[size];stage.style.setProperty('--widget-preview-width',nativeWidth+'px');stage.style.setProperty('--widget-preview-height',height+'px');if(size!=='header')stage.style.setProperty('--dashboard-'+size+'-height',(height-2)+'px');stage.style.setProperty('--widget-preview-scale','1');largestHeight=Math.max(largestHeight,height);}
 // Reserve the tallest title, description and native card once for the collection.
 // Selection must never change these measurements during or after a swipe.
 const title=Math.ceil(Math.max(...slides.map(s=>s.querySelector('.widget-gallery-caption h3').getBoundingClientRect().height)));
 track.style.setProperty('--widget-gallery-title-height',title+'px');
 const caption=Math.ceil(Math.max(...slides.map(s=>s.querySelector('.widget-gallery-caption').getBoundingClientRect().height))),offset=track.getBoundingClientRect().top-content.getBoundingClientRect().top+content.scrollTop,padding=parseFloat(getComputedStyle(content).paddingBottom)||0,available=Math.max(100,content.clientHeight-offset-caption-padding),scale=Math.min(1,(track.clientWidth-26)/nativeWidth,Math.max(.8,(available-16)/largestHeight)),scene=Math.max(available,largestHeight*scale+16);
 // Fit the entire sample above the actions where readable; short screens scroll at >=80% height scale.
 // Keep one scale and scene for the collection so swiping never changes its geometry.
 for(const slide of slides){
  const stage=slide.querySelector('.widget-preview-stage');
  stage.style.setProperty('--widget-preview-scale',String(scale));
  for(const name of D().sizeNames){
   const height=parseFloat(gridStyle?.getPropertyValue('--dashboard-'+name+'-height'))||D().sizeHeights[name];
   stage.style.setProperty('--resize-'+name+'-height',((height-2)*scale+2)+'px');
  }
 }
 track.style.setProperty('--widget-gallery-caption-height',caption+'px');track.style.setProperty('--widget-gallery-preview-height',scene+'px');track.style.setProperty('--widget-gallery-native-width',nativeWidth+'px');
 root.classList.toggle('gallery-oversized',scene>available);
 window.WorkoutCoreAnalytics?.layoutWeeklyCharts(track);
}
function closeSizeChoices(track){
 const choices=track.querySelector('[data-preview-size-choices]');
 if(choices){choices.parentElement.querySelector('.widget-resize-handle').setAttribute('aria-expanded','false');choices.remove();}
}
function previewSnapshot(id){
 const track=galleryTrack(),options=track&&libraryViews.get(track.closest('[data-widget-library]').dataset.widgetLibrary);
 const item=options?.items.find(w=>w.id===id);
 if(!item||api.getModal()!==options.state||options.state.previewWidget!==id)return null;
 return {options,item,size:options.state.previewSizes?.[id]||selectedSize(item,options),sizes:D().allowedSizes(id,options.items)};
}
function setPreviewSize(snapshot,size){
 const {options,item,sizes}=snapshot;
 if(!sizes.includes(size)||api.getModal()!==options.state)return;
 options.state.previewSizes={...options.state.previewSizes,[item.id]:size};
 const stage=galleryTrack().querySelector(`[data-gallery-widget="${item.id}"] .widget-preview-stage`);
 stage.dataset.previewSize=size;
 stage.querySelector('.widget-preview-canvas').innerHTML=options.preview?options.preview(item,size):preview(item,options.scope,size);
 const handle=stage.querySelector('.widget-resize-handle');
 handle.querySelector('.widget-resize-preview').textContent=sizeLabel(size);
 handle.setAttribute('aria-label','Resize '+displayName(item)+' preview, '+size);
 closeSizeChoices(galleryTrack());fitPreview();handle.focus({preventScroll:true});
}
function bindGallery(track){
 if(track.dataset.bound)return;track.dataset.bound='true';let frame,drag,idle,touching=false;
 // Native scrolling owns the gesture. Only repair a residual offset once scrolling
 // and contact have both ended; never resize the gallery to perform this correction.
 track.addEventListener('click',event=>{
  const handle=event.target.closest('[data-action="preview-resize"]'),choice=event.target.closest('[data-action="preview-size"]');
  if(!handle&&!choice){closeSizeChoices(track);return;}
  event.stopPropagation();
  const snapshot=previewSnapshot((handle||choice).closest('[data-gallery-widget]').dataset.galleryWidget);
  if(!snapshot)return;
  if(choice){setPreviewSize(snapshot,choice.dataset.size);return;}
  const wasOpen=handle.getAttribute('aria-expanded')==='true';
  closeSizeChoices(track);
  if(wasOpen)return;
  const choices=snapshot.sizes.map(size=>window.WorkoutUI.button({action:'preview-size',variant:'secondary',html:sizeLabel(size),attributes:`data-size="${size}" aria-pressed="${size===snapshot.size}"`})).join('');
  handle.insertAdjacentHTML('afterend',`<div class="widget-size-options" data-preview-size-choices role="group" aria-label="Preview size">${choices}</div>`);
  handle.setAttribute('aria-expanded','true');handle.nextElementSibling.querySelector('[aria-pressed=true]').focus({preventScroll:true});
 });
 track.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&track.querySelector('[data-preview-size-choices]')){
   event.preventDefault();event.stopPropagation();const handle=track.querySelector('[aria-expanded=true].widget-resize-handle');closeSizeChoices(track);handle?.focus();
  }
 });
 const settle=()=>{clearTimeout(idle);if(!track.isConnected||touching||drag)return;const requested=galleryRequests.get(track),slide=[...track.children].find(s=>s.dataset.galleryWidget===requested)||galleryCurrent(track);if(!slide)return;galleryRequests.delete(track);const left=galleryTarget(track,slide);if(Math.abs(track.scrollLeft-left)>1)track.scrollTo({left,behavior:'instant'});syncGallery(track);};
 const schedule=()=>{clearTimeout(idle);idle=setTimeout(settle,180);};
 track.addEventListener('scroll',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>syncGallery(track));schedule();},{passive:true});
 track.addEventListener('scrollend',settle,{passive:true});
 track.addEventListener('wheel',()=>galleryRequests.delete(track),{passive:true});
 track.addEventListener('touchstart',()=>{touching=true;clearTimeout(idle);galleryRequests.delete(track);},{passive:true});
 const touchEnd=e=>{touching=e.touches.length>0;if(!touching)schedule();};
 track.addEventListener('touchend',touchEnd,{passive:true});track.addEventListener('touchcancel',touchEnd,{passive:true});
 track.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const items=[...track.children],i=items.indexOf(galleryCurrent(track)),next=e.key==='Home'?0:e.key==='End'?items.length-1:Math.max(0,Math.min(items.length-1,i+(e.key==='ArrowRight'?1:-1)));moveGallery(track,items[next].dataset.galleryWidget);});
 // Touch and trackpads use native scrolling; mouse dragging follows the pointer before snapping.
 track.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.button!==0||e.target.closest('button'))return;galleryRequests.delete(track);drag={id:e.pointerId,x:e.clientX,start:track.scrollLeft,index:[...track.children].indexOf(galleryCurrent(track)),active:false};});
 track.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId||!(e.buttons&1))return;const dx=e.clientX-drag.x;if(!drag.active&&Math.abs(dx)>4){drag.active=true;track.setPointerCapture(e.pointerId);track.classList.add('is-dragging');}if(drag.active){e.preventDefault();track.scrollLeft=drag.start-dx;}});
 const end=(e,cancel=false)=>{if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;track.classList.remove('is-dragging');if(track.hasPointerCapture(e.pointerId))track.releasePointerCapture(e.pointerId);if(!d.active){schedule();return;}const items=[...track.children],dx=e.clientX-d.x,index=cancel?d.index:Math.abs(dx)>50?Math.max(0,Math.min(items.length-1,d.index+(dx<0?1:-1))):items.indexOf(galleryCurrent(track));moveGallery(track,items[index].dataset.galleryWidget,cancel);schedule();};
 track.addEventListener('pointerup',e=>end(e));track.addEventListener('pointercancel',e=>end(e,true));track.addEventListener('dragstart',e=>e.preventDefault());
}
if(typeof window.addEventListener==='function')window.addEventListener('resize',()=>{const track=galleryTrack();if(!track)return;const scope=track.closest('[data-widget-library]').dataset.widgetLibrary,id=libraryViews.get(scope)?.state.previewWidget;fitPreview();moveGallery(track,id,true);},{passive:true});
function restore(m){fitPreview();const track=galleryTrack();if(track){moveGallery(track,m.previewWidget,true);bindGallery(track);}const scroller=document.querySelector('#modal-root .sheet-content');if(scroller)scroller.scrollTop=m.scroll||0;if(m.focusId){const el=document.getElementById(m.focusId)||document.querySelector(m.focusId==='widget-gallery'?'[data-widget-gallery-track]':'#modal-root .widget-collection-heading');el?.focus({preventScroll:true});}}
function filter(event,m,getOptions){
 const target=event.target,scope=getOptions().scope;
 if(target.dataset.widgetDetail===scope)m.detail=D().detailLevels.some(l=>l.id===target.value)?target.value:'all';
 else if(target.dataset.widgetAdded===scope)m.addedOnly=target.checked;
 else return false;
 m.scroll=0;updateLibrary(getOptions());const scroller=target.closest('.sheet-content');if(scroller)scroller.scrollTop=0;return true;
}
if(typeof document!=='undefined')document.addEventListener('click',event=>{
 const root=event.target.closest?.('[data-widget-library]'),m=api?.getModal();if(!root||!m||!['dashboard-widgets','profile-widget-library'].includes(m.type))return;
 const scope=root.dataset.widgetLibrary,options=libraryViews.get(scope);if(!options)return;
 const open=event.target.closest('[data-widget-preview-open]'),back=event.target.closest('[data-widget-library-back]'),group=event.target.closest('[data-widget-group]'),all=event.target.closest('[data-widget-browse-all]'),clear=event.target.closest('[data-widget-clear]'),step=event.target.closest('[data-widget-gallery-step]'),dot=event.target.closest('[data-widget-gallery-dot]');
 if(step||dot){const track=galleryTrack(),items=galleryWidgets(options),i=items.indexOf(selectedWidget(options)),target=dot?.dataset.widgetGalleryDot||items[Math.max(0,Math.min(items.length-1,i+(step.dataset.widgetGalleryStep==='next'?1:-1)))]?.id;if(track&&target){moveGallery(track,target);track.focus({preventScroll:true});}return;}
 if(open){remember(m);m.browseScroll=m.scroll;m.galleryIds=options.widgets.map(w=>w.id);m.previewWidget=open.dataset.widgetPreviewOpen;m.galleryReturn='results';m.scroll=0;m.focusId='widget-gallery';}
 else if(back?.dataset.widgetLibraryBack==='widgets'){m.focusId=scope+'-preview-toggle-'+m.previewWidget;delete m.previewWidget;delete m.galleryIds;m.scroll=m.browseScroll||0;}
 else if(back||clear){const previous=m.group;delete m.previewWidget;delete m.galleryIds;m.group='all';m.detail='all';m.query='';m.addedOnly=false;m.browseAll=false;m.scroll=m.collectionScroll||0;m.focusId=clear?scope+'-widget-search':scope+'-collection-'+previous;}
 else if(group||all){remember(m);m.collectionScroll=m.scroll;m.group=group?.dataset.widgetGroup||'all';m.detail='all';m.query='';m.addedOnly=false;m.galleryIds=options.items.filter(w=>m.group==='all'||D().libraryGroup(w.id)===m.group).map(w=>w.id);m.previewWidget=m.galleryIds[0];m.galleryReturn='collections';m.scroll=0;m.focusId='widget-gallery';}
 else return;
 api.renderModal();
});
window.WorkoutWidgetLibrary=Object.freeze({templatesMarkup,preview,content:libraryContent,footer,update:updateLibrary,matching,filtered,filter,displayName,remember,restore,categories,selectedSize,galleryWidgets});
function libraryOptions(m){
 const p=api.prefs(),source=m.destination,analytics=['basic','advanced'].includes(source),items=analytics?D().widgets(source):D().libraryCatalogue('all',p),ids=analytics?p.analyticsWidgets[source]:p.dashboard.modules,widgets=filtered(items,m,w=>ids.includes(w.id)),feature=analytics?(source==='basic'?'coreAnalytics':'analytics'):'coreDashboard',enabled=analytics?(source==='basic'?p.coreAnalytics:p.advancedAnalytics):p.coreDashboard,title=analytics?(source==='basic'?'Basic Analytics':'Advanced Analytics'):'Dashboard';
 const settings=!enabled?button('settings','Enable '+title,`data-feature="${feature}"`,'text-button'):'';
 return {scope:analytics?'analytics':'dashboard',state:m,items,query:m.query,widgets,icon:api.icon,merge:!analytics&&enabled?window.WorkoutDashboardMerge.libraryButton():'',
  notice:settings?`<div class="dashboard-source-notice"><span>${title} is off</span>${settings}</div>`:'',
  feedback:m.notice?`<span>${esc(m.notice)}</span>${m.undo?button('undo','Undo','','text-button'):''}`:'',
  empty:items.length?'No widgets match your search or filters.':'No widgets available yet.',
  card:w=>{const added=ids.includes(w.id),archived=!!p.analyticsArchive[w.id],attrs=`data-widget="${w.id}" id="${analytics?'analytics':'dashboard'}-add-${w.id}"`,name=displayName(w);
   return {added,help:w.description+` Preview uses sample data. Add places this widget on ${title}. Manage opens its editor.`,
    action:archived?button('archive','Open archive',attrs):added?button('manage','Manage',`${attrs} aria-label="Manage ${esc(name)}"`):!enabled?button('settings','Enable',`data-feature="${feature}" aria-label="Enable ${title} to add ${esc(name)}"`):button('add',api.icon('plus')+' Add Widget',`${attrs} aria-label="Add ${esc(name)}"`)};}
 };
}
function markup(m){const options=libraryOptions(m);return api.sheet(m.destination?'Analytics widget library':'Widget library',libraryContent(options),footer(options),true);}
function afterRender(m){if(isBrowser(m))restore(m);}
function handleAction(action,el){
 if(!action.startsWith('dashboard-browser-'))return false;
 const m=api.getModal();if(!isBrowser(m)||m.saving)return true;
 const d=el.dataset;remember(m);
 if(action==='dashboard-browser-settings')api.openSettings(m,d.feature);
 else if(action==='dashboard-browser-archive')api.openArchive(m);
 else if(action==='dashboard-browser-manage')m.destination?api.manageAnalyticsWidget(m.destination,d.widget):api.manageWidget(d.widget);
 else if(action==='dashboard-browser-undo'){
  const p=api.prefs(),undo=m.undo;if(!undo)return true;
  if(m.destination){const current={ids:p.analyticsWidgets[m.destination],sizes:p.analyticsWidgetSizes?.[m.destination]||{}};if(JSON.stringify(current)!==undo.after){m.undo=null;m.notice='This layout changed. Manage the widget to adjust it.';api.renderModal();return true;}const restored=JSON.parse(undo.before);p.analyticsWidgets[m.destination]=restored.ids;p.analyticsWidgetSizes={...p.analyticsWidgetSizes,[m.destination]:restored.sizes};if(api.savePrefs(p,false)){m.undo=null;m.notice='Addition undone.';api.render();api.renderModal();}return true;}
  if(JSON.stringify(p.dashboard)!==undo.after){m.undo=null;m.notice='Dashboard changed. Manage the widget to adjust it.';api.renderModal();return true;}
  p.dashboard=JSON.parse(undo.before);if(api.savePrefs(p,false)){m.undo=null;m.notice='Addition undone.';api.render();api.renderModal();}
 }else if(action==='dashboard-browser-add'){
  const p=api.prefs();
  if(m.destination){const source=m.destination,w=D().widgets(source).find(w=>w.id===d.widget),ids=p.analyticsWidgets[source];if(!w||p.analyticsArchive[w.id]||ids.includes(w.id)||!(source==='basic'?p.coreAnalytics:p.advancedAnalytics))return true;const before=JSON.stringify({ids,sizes:p.analyticsWidgetSizes?.[source]||{}});p.analyticsWidgets[source]=[w.id,...ids];p.analyticsWidgetSizes={...p.analyticsWidgetSizes,[source]:D().widgetSizes({...p.analyticsWidgetSizes?.[source],[w.id]:selectedSize(w,libraryOptions(m))})};if(api.savePrefs(p,false)){void api.completeWidgetAddition(`[data-analytics-widget-id="${w.id}"]`,displayName(w)+' added.');}return true;}
  const w=D().libraryCatalogue('all',p).find(w=>w.id===d.widget);
  if(!w||!p.coreDashboard||p.analyticsArchive[w.id]||p.dashboard.modules.includes(w.id))return true;
  void api.addWidget(w.id,{library:m,size:selectedSize(w,libraryOptions(m))});
 }
 return true;
}
function init(host){api=host;
 window.WorkoutWidgetEditor.registerResize('preview',{read:previewSnapshot,write:setPreviewSize,announce:()=>{}});
 const refresh=()=>{const m=api.getModal();if(!isBrowser(m))return;remember(m);api.renderModal();};
 document.addEventListener('workout-preferences-changed',refresh);
 window.addEventListener('storage',event=>{if(event.key===null||event.key==='workout.settings'||event.key?.endsWith(':workout.settings'))refresh();});
 document.addEventListener('input',e=>{const m=api.getModal();if(!isBrowser(m)||!e.target.matches('[data-dashboard-search]')||e.isComposing)return;m.query=e.target.value;updateLibrary(libraryOptions(m));});
 document.addEventListener('compositionend',e=>{if(e.target.matches('[data-dashboard-search]'))e.target.dispatchEvent(new Event('input',{bubbles:true}));});
 document.addEventListener('change',e=>{const m=api.getModal();if(isBrowser(m))filter(e,m,()=>libraryOptions(m));});
}
window.WorkoutDashboardBrowser={init,open,openAnalytics,markup,handleAction,afterRender};
})();
