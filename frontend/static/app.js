/* Workout — a private, offline-capable training log. No external dependencies. */
(() => {
'use strict';
/* Biceps-flexed icon: Lucide (https://lucide.dev/icons/biceps-flexed).
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
*/
const APP_RELEASE='20261231-device-sessions-4';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clone = x => structuredClone(x);
function sameEntityContent(a,b){const clean=x=>{const {version,updated_at,...rest}=x;return rest;};const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;return JSON.stringify(stable(clean(a)))===JSON.stringify(stable(clean(b)));}
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const num = n => Number(n || 0);
const fmt = n => Number(n || 0).toLocaleString(undefined, {maximumFractionDigits:2});
const chatOutline='<path d="M21 11.5c0 4.4-4 7.5-9 7.5-1.3 0-2.6-.2-3.7-.6L4 20l.9-4C3.7 14.8 3 13.2 3 11.5 3 7.2 7 4 12 4s9 3.2 9 7.5Z"/>';
const icons = {
 heart:'<path d="M20.4 5.8a5.2 5.2 0 0 0-7.4 0l-1 1-1-1a5.2 5.2 0 1 0-7.4 7.3L12 21l8.4-7.9a5.2 5.2 0 0 0 0-7.3Z"/>',
 sliders:'<path d="M2 5h3m4 0h13M2 12h8m4 0h8M2 19h13m4 0h3"/><circle cx="7" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="17" cy="19" r="2"/>',
 filter:'<path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
 envelope:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
 friendChat:chatOutline,
 newMessage:chatOutline+'<path d="M9 11.5h6m-3-3v6"/>',
 menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
 axo:'<path d="M5 12.5C5 8.7 8 6 12 6s7 2.7 7 6.5S16 18 12 18s-7-1.7-7-5.5Z"/><path d="m5.6 10-3-2.4M5 13l-3 1m16.4-4 3-2.4M19 13l3 1"/><g stroke="none" fill="currentColor"><circle cx="9.5" cy="12" r="1"/><circle cx="14.5" cy="12" r="1"/></g>', chat:'<path d="M4 4h16v12H9l-5 4Z"/>',
 privacy:'<path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6Z"/><rect x="9" y="10" width="6" height="5" rx="1"/><path d="M10 10V8a2 2 0 0 1 4 0v2"/>',
 accessibility:'<circle cx="12" cy="4" r="2"/><path d="m4 9 8 2 8-2M12 11v5m0 0-5 6m5-6 5 6"/>',
 groups:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 4v3"/>',
 profile:'<circle cx="12" cy="7" r="3.5"/><path d="M4 20.5v-1a8 5 0 0 1 16 0v1"/>',
 dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 settings:'<path d="M18.652 9.245L19.043 10.503L21.136 10.553L21.136 13.447L19.043 13.497L18.652 14.755L18.038 15.921L19.483 17.437L17.437 19.483L15.921 18.038L14.755 18.652L13.497 19.043L13.447 21.136L10.553 21.136L10.503 19.043L9.245 18.652L8.079 18.038L6.563 19.483L4.517 17.437L5.962 15.921L5.348 14.755L4.957 13.497L2.864 13.447L2.864 10.553L4.957 10.503L5.348 9.245L5.962 8.079L4.517 6.563L6.563 4.517L8.079 5.962L9.245 5.348L10.503 4.957L10.553 2.864L13.447 2.864L13.497 4.957L14.755 5.348L15.921 5.962L17.437 4.517L19.483 6.563L18.038 8.079Z"/><circle cx="12" cy="12" r="3.2"/>',
 bars:'<path d="M4 20V11h4v9M10 20V4h4v16M16 20V8h4v12"/>', trend:'<path d="M3 3v18h18M6 15l5-5 4 3 6-8M17 5h4v4"/>', anatomy:'<path d="M12.409 13.017A5 5 0 0 1 22 15c0 3.866-4 7-9 7-4.077 0-8.153-.82-10.371-2.462-.426-.316-.631-.832-.62-1.362C2.118 12.723 2.627 2 10 2a3 3 0 0 1 3 3 2 2 0 0 1-2 2c-1.105 0-1.64-.444-2-1" /><path d="M15 14a5 5 0 0 0-7.584 2" /><path d="M9.964 6.825C8.019 7.977 9.5 13 8 15" />',
 bookmark:'<path d="M5.5 5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v16L12 16.7 5.5 21Z"/>', pin:'<path d="m9 3 6 0-1 6 4 4v2H6v-2l4-4ZM12 15v6"/>',
 plus:'<path d="M12 5v14M5 12h14"/>', close:'<path d="m6 6 12 12M18 6 6 18"/>', check:'<path d="m5 12 4 4L19 6"/>',
 history:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>', dumbbell:'<path d="M6 5v14M3 8v8M18 5v14M21 8v8M6 12h12"/>',
 more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>', chevron:'<path d="m6 9 6 6 6-6"/>', back:'<path d="m15 5-7 7 7 7"/>',
 timer:'<circle cx="12" cy="13" r="8"/><path d="M9 2h6M12 8v5l3 2M18 5l2-2"/>', folder:'<path d="M3 6h7l2 2h9v12H3Z"/>',
 cloud:'<path d="M7 18H6a4 4 0 0 1-.5-8A6.5 6.5 0 0 1 18 8a5 5 0 0 1 0 10h-1M12 10v10m-3-3 3 3 3-3"/>',
 offline:'<path d="m3 3 18 18M8 8a6 6 0 0 1 10 1 5 5 0 0 1 3 7M5 10a4 4 0 0 0 1 8h10"/>',
 sort:'<path d="M7 4v16m-3-3 3 3 3-3M17 20V4m-3 3 3-3 3 3"/>', edit:'<path d="m16 3 5 5-12 12-6 1 1-6ZM14 5l5 5"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>', copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V3H3v13h5"/>',
 note:'<path d="M5 3h14v18H5ZM8 7h8M8 11h8M8 15h5"/>', up:'<path d="M12 20V4m-6 6 6-6 6 6"/>', down:'<path d="M12 4v16m-6-6 6 6 6-6"/>',
 link:'<path d="m9 15 6-6M8 16l-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 8l2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" transform="translate(1 0) scale(.9)"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>', export:'<path d="M12 3v12m-4-4 4 4 4-4M4 15v6h16v-6"/>', play:'<path d="m8 4 12 8-12 8Z"/>', trophy:'<path d="M7 3h10v5c0 4-2 6-5 6S7 12 7 8ZM7 5H3v3c0 3 2 4 5 4M17 5h4v3c0 3-2 4-5 4M12 14v6M8 21h8"/>',
 refresh:'<path d="M20 7v5h-5M4 17v-5h5M19 10a8 8 0 0 0-14-5M5 14a8 8 0 0 0 14 5"/>', calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 11h18"/>'
};
const icon = (n, cls='') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${icons[n] || icons.info}</svg>`;
const button = (action, text, cls='text-button', attrs='') => window.WorkoutUI.button({action,html:text,className:cls,attributes:attrs});
const iconButton = (action, name, label, attrs='') => button(action, icon(name), 'icon-button', `aria-label="${esc(label)}" title="${esc(label)}" ${attrs}`);
const C=()=>window.WorkoutClassification;
const T=window.WorkoutTracking;
const state = {tab:'start', editor:null, modal:null, query:'', body:'', category:'', exerciseView:'library', collectionId:null, collectionQuery:'', collectionRole:'', collectionFilters:{}, collectionsScroll:0, descending:false, busy:false, store:null};
async function addPreset(kind,id) {
 const library=window.WorkoutSplitLibrary;
 const entries=kind==='template'?library.prepareSingle(id,store.getState()):library.prepare(id,store.getState());
 await store.saveBatch(entries);
 state.templatesExpanded=true;
 window.WorkoutWeeklyUI.setExpanded(true);
}
window.WorkoutLibraryBrowser.init({
 getModal:()=>state.modal,getData:()=>state.store,prefs,savePrefs,sheet,icon,openModal,closeModal,render,renderModal,addDashboardWidget,
 preset:async(m,id,savedId)=>{
  const lib=window.WorkoutSplitLibrary;
  const pack=m.kind==='weekly'?lib.packs.find(p=>p.id===id):lib.singles.find(t=>t.id===id)?.pack;
  const detail={type:'split-library',kind:m.kind,id,savedId,collection:'all',returnTo:m,browserReturn:true};
  openModal(detail);
  if(pack&&!lib.isReady(pack.id)){
   detail.downloading=true;renderModal();
   try{await lib.download(pack.id);}catch(error){detail.error=error.message;}
   detail.downloading=false;if(state.modal===detail)renderModal();
  }
 },
 create:m=>{if(m.kind==='weekly'){closeModal(true);window.WorkoutWeeklyUI.createPlan(m);}else openModal({type:'new-template',returnTo:m});},
 bulk:m=>openModal({type:'library-manage',kind:m.kind==='weekly'?'weekly_plan':'template',filter:m.tab==='archive'?'archived':'active',selected:[],returnTo:m}),
 archive:(m,ids,archived)=>libraryChangePrompt(m.kind==='weekly'?'weekly_plan':'template',ids,archived,m),
 delete:(m,ids)=>libraryDeletePrompt(m.kind==='weekly'?'weekly_plan':'template',ids,m),
 confirm:(m,title,message,run)=>{confirmAction(title,message,run,'Delete',true);state.modal.returnTo=m;},
 enable:m=>openModal({type:'settings',section:m.kind==='basic'?'feature-coreAnalytics':'feature-templates',returnTo:m,libraryBrowserEntry:true}),
 edit:(m,item)=>{if(m.kind==='weekly'){closeModal(true);state.tab='start';window.WorkoutWeeklyUI.openPlan(item.id,m);}else{return openEditor('template',entityById('template',item.id),false,{libraryReturn:m});}},
 addPreset,
 configure:async(m,id)=>{closeModal(true);state.tab='start';await window.WorkoutPlanningUI.setView('core-analytics');if(['weekly-workouts','core-overview'].includes(id)){document.querySelector(`[data-analytics-widget-id="${id}"]`)?.scrollIntoView({block:'center'});return;}window.WorkoutBasicAnalyticsUI.openSettings({'muscle-distribution':'main','muscle-volume-bars':'volume-bars','weekly-workouts':'weekly','core-overview':'overview'}[id],()=>openModal(m));}
});
window.WorkoutDashboardPresets.init({dashboardDestination,getModal:()=>state.modal,prefs,savePrefs,sheet,icon,openModal,closeModal,render,renderModal});
window.WorkoutDashboardBrowser.init({previewFocusChart,getModal:()=>state.modal,prefs,savePrefs,sheet,icon,openModal,render,renderModal,completeWidgetAddition,addWidget:addDashboardWidget,
 manageAnalyticsWidget:(source,id)=>{closeModal(true);state.analyticsEditing=source;render();document.querySelector(`[data-analytics-widget-id="${id}"]`)?.scrollIntoView({block:'center',behavior:'instant'});},
 manageWidget:widgetId=>{closeModal(true);state.dashboardEditing=true;render();const unit=window.WorkoutDashboard.dashboardUnits(prefs().dashboard).find(w=>w.id===widgetId||w.widgets?.includes(widgetId));const node=$(`[data-dashboard-module="${unit?.id||widgetId}"]`);if(node){node.scrollIntoView({block:'center',behavior:'instant'});(node.querySelector('button')||node).focus({preventScroll:true});}},
 openSettings:(m,feature)=>openModal({type:'settings',section:'feature-'+feature,returnTo:m,libraryBrowserEntry:true}),
 openArchive:m=>window.WorkoutLibraryBrowser.open('basic','archive',m,'[data-action="dashboard-browser-archive"]')
});
window.WorkoutAccounts.init({render:renderModal,preferences:prefs,applyPreferences:d=>{if(d.setupVersion===2){window.WorkoutSetupApplication.apply(d.application,prefs());document.dispatchEvent(new Event('workout-preferences-changed'));applyDisplaySettings();render();return;}if(!savePrefs({...prefs(),...d.appearance,unitSystem:d.units==='imperial'?'imperial':'metric'}))throw Error('Could not save setup settings.');}});
let setupTourSnapshot=null;
window.WorkoutOnboarding.init({getModal:()=>state.modal,open:openModal,close:closeModal,render:renderModal,icon,getAppearance:prefs,
 applySetup:async d=>{if(window.WorkoutAccounts.context?.account?.kind&&window.WorkoutAccounts.context.account.kind!=='owner')await window.WorkoutAccounts.finishSetup(d);else window.WorkoutSetupApplication.apply(d.application,prefs());document.dispatchEvent(new Event('workout-preferences-changed'));applyDisplaySettings();},
 setupApplied:(application,askAxo)=>{if(window.WorkoutNativeProfile?.demo)localStorage.removeItem('workout.demo.restart-setup');closeModal(true);if(!state.editor){state.tab='start';window.WorkoutPlanningUI.setView('dashboard');}render();toast('Your setup has been applied');
  if(window.WorkoutSetupApplication.focused(prefs()))return;
  if(askAxo && prefs().axoEnabled && !state.editor){
   window.WorkoutAskAxo.begin();
   switchTab('axo');
   return;
  }
  const c=application?.configuration,pack=window.WorkoutPresetCatalogue?.packs.find(p=>p.id===c?.starterId&&/^Beginner/i.test(p.level));if(c?.starterRoute==='beginner'&&pack&&['template','weekly'].includes(c.structure))openModal({type:'split-library',kind:c.structure==='template'?'template':'weekly',id:c.structure==='template'?pack.id+':0':pack.id,collection:'all'});},
 dismissGuide:()=>{const p=prefs();if(savePrefs({...p,guideDismissed:true}))render();},
 tourBegin:()=>{setupTourSnapshot={tab:state.tab,editor:state.editor,templatesVisit:state.templatesVisit,templatesExpanded:state.templatesExpanded,scroll:scrollY};state.editor=null;state.modal=null;},
 tourShow:key=>{state.tab=key==='progress'?(prefs().historyEnabled?'history':'profile'):'start';state.modal=key==='settings'?{type:'settings',section:'main'}:null;render();renderModal();window.scrollTo(0,0);},
 tourTarget:key=>key==='settings'?document.querySelector('#modal-root [data-section="tracking"]'):key==='progress'?document.querySelector('#app .page-top,#app .profile-back-row'):document.querySelector('#app .page-top .header-leading'),
 tourEnd:modal=>{if(setupTourSnapshot){const {scroll,...saved}=setupTourSnapshot;Object.assign(state,saved);setupTourSnapshot=null;state.modal=modal;render();renderModal();window.scrollTo(0,scroll);document.querySelector('#modal-root [data-action="onboarding-v2-configure"]')?.focus({preventScroll:true});}}
});
const measurements = {weight_reps:'Weight & reps',reps:'Reps only',weighted_bodyweight:'Bodyweight + added weight',assisted_bodyweight:'Assisted bodyweight',duration:'Duration',distance_duration:'Distance & duration'};
const bodies = ['Arms','Back','Cardio','Chest','Core','Full Body','Legs','Shoulders','Other'];
const categories = ['Barbell','Dumbbell','Machine','Cable','Bodyweight','Kettlebell','Resistance Band','Cardio','Varies by setup','Other'];
let store, timer = readLocal('workout.rest', null), toastTimeout, audioContext;
function readLocal(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function writeLocal(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
const settingDefaults={syncEnabled:false,dashboardLibrary:window.WorkoutDashboard.libraryPreferences(),appIcon:'original',...window.WorkoutFlourishes.defaults,analyticsWidgets:window.WorkoutDashboard.widgetLayouts(),...T.defaults,...window.WorkoutAppearance.defaults,...window.WorkoutAnatomySettings.defaults,anatomyLighting:1.25,anatomySensitivity:1,navigationVersion:2,coreDashboard:true,coreGoals:true,hiddenWorkspaces:[],workspaceStart:'dashboard',dashboard:window.WorkoutDashboard.defaults(),coreAnalytics:false,adaptiveTemplates:false,templates:true,programming:true,anatomy:true,muscleMapping:false,workspaceOrder:['dashboard','templates','programming','core-analytics','advanced-analytics','anatomy','muscleMapping','setups'],order:['weekly','templates'],visible:{empty:true,weekly:true,templates:true},weeklyExpanded:true,templatesExpanded:true,motion:'system',density:'comfortable',resumeLayout:'pill',previews:true,setupSummary:true,startTab:'start',bottomTabOrder:null,axoEnabled:true,historyEnabled:true,exercisesEnabled:true};
const homeLabels={weekly:'Weekly plans',templates:'My Templates'};
const navigationTabs=[['history','history','History'],['exercises','dumbbell','Exercises'],['start','plus','Training'],['axo','axo','Axo'],['groups','groups','Social']];
// Path height and centre, excluding the shared non-scaling stroke.
const navMetrics={history:[18,12],dumbbell:[14,12],plus:[14,12],axo:[12,12],groups:[16,13]};
function navIcon(name){
 const [height,cy]=navMetrics[name];
 return `<svg class="icon" viewBox="-6 0 36 24" aria-hidden="true"><g style="--path-height:${height};--path-offset:${12-cy}px">${icons[name]}</g></svg>`;
}
function normaliseBottomOrder(value){
 if(!Array.isArray(value))return null;
 const known=navigationTabs.map(([key])=>key);
 const order=[...new Set(value)].filter(key=>known.includes(key));
 if(!order.length)return null;
 // Existing customised bars retain their relative order when Axo is introduced.
 const full=[...order,...known.filter(key=>!order.includes(key)&&key!=='axo')];
 if(!order.includes('axo'))full.splice(full.indexOf('start')+1,0,'axo');
 return full;
}
function bottomTabs(){
 const p=prefs(),visible=navigationTabs.filter(([key])=>(key!=='axo'||p.axoEnabled)&&(key!=='history'||p.historyEnabled)&&(key!=='exercises'||p.exercisesEnabled)&&(key!=='groups'||window.WorkoutGroupsUI?.enabled()));
 if(window.WorkoutSetupApplication.focused(p)){
  const order=p.bottomTabOrder||['start','history','exercises','axo','groups'];
  return visible.map(([key,im,label])=>[key,im,key==='start'?'Today':label])
   .sort((a,b)=>order.indexOf(a[0])-order.indexOf(b[0]));
 }
 if(p.bottomTabOrder)return [...visible].sort((a,b)=>p.bottomTabOrder.indexOf(a[0])-p.bottomTabOrder.indexOf(b[0]));
 // The default follows the visible tab definitions above.
 // Saved orders still take priority, including those created before Axo.
 return visible;
}
// Resolve the same opening workspace as the planner, before awaiting local data.
function prepareOpeningAnatomy(){
 const p=prefs(),tab=location.hash?state.tab:launchTab();
 if(tab!=='start'||(location.hash==='#programming'&&p.programming!==false))return;
 const available=workspaceFeatures().filter(item=>item.enabled),view=available.find(item=>item.key===p.workspaceStart)?.key||available[0]?.key;
 const modelCard=p.anatomy&&view==='dashboard'&&window.WorkoutDashboard.modules.some(module=>module.anatomyMode&&p.dashboard.modules.includes(module.id));
 if(view==='anatomy'||modelCard)window.WorkoutAnatomy?.preload();
}
function launchTab(){const selected=prefs().startTab;return bottomTabs().some(([key])=>key===selected)?selected:'start';}
function prefs(){const saved=readLocal('workout.settings',{}),p={...settingDefaults,...saved,visible:{...settingDefaults.visible,...saved?.visible}};p.order=[...new Set([...(Array.isArray(p.order)?p.order:[]),...settingDefaults.order])].filter(k=>k in homeLabels);p.workspaceOrder=[...new Set([...(Array.isArray(p.workspaceOrder)?p.workspaceOrder:[]),...settingDefaults.workspaceOrder])].filter(k=>settingDefaults.workspaceOrder.includes(k));p.bottomTabOrder=normaliseBottomOrder(p.bottomTabOrder);Object.assign(p,window.WorkoutDashboard.navigation(saved));p.hiddenWorkspaces=p.hiddenWorkspaces.filter(k=>settingDefaults.workspaceOrder.includes(k));const legacyDashboard=!Array.isArray(p.dashboard?.presets);p.dashboard=window.WorkoutDashboard.presets(p.dashboard);if(legacyDashboard)p.dashboard.widgetSettings.basic=readLocal('workout.basicAnalytics',{});p.dashboardLibrary=window.WorkoutDashboard.libraryPreferences(p.dashboardLibrary);p.analyticsWidgets=window.WorkoutDashboard.widgetLayouts(p.analyticsWidgets);p.analyticsArchive=Object.fromEntries(Object.entries(p.analyticsArchive||{}).filter(([id,value])=>window.WorkoutDashboard.widgets('basic').some(w=>w.id===id)&&value&&typeof value==='object'));p.analyticsWidgets.basic=p.analyticsWidgets.basic.filter(id=>!p.analyticsArchive[id]);p.dashboard.modules=p.dashboard.modules.filter(id=>!p.analyticsArchive[id]);for(const preset of p.dashboard.presets)preset.modules=preset.modules.filter(id=>!p.analyticsArchive[id]);p.syncEnabled=p.syncEnabled===true;p.motion=p.motion==='reduce'?'reduce':'system';p.axoEnabled=p.axoEnabled!==false;p.historyEnabled=p.historyEnabled!==false;p.exercisesEnabled=p.exercisesEnabled!==false;if(!navigationTabs.some(([key])=>key===p.startTab))p.startTab='start';return {...p,flourishLevel:window.WorkoutFlourishes.normalize(p.flourishLevel),...T.preferences(),...window.WorkoutAppearance.normalize(p),...window.WorkoutAnatomySettings.normalize(p),advancedAnalytics:readLocal('workout.analyticsBeta',false)};}
function savePrefs(p,notify=true){try{p.dashboard=window.WorkoutDashboard.presets(p.dashboard);localStorage.setItem('workout.settings',JSON.stringify(p));if(notify)document.dispatchEvent(new Event('workout-preferences-changed'));return true;}catch{toast('Could not save settings on this device');return false;}}
// Preserve the existing preference migrations; notify only flourish presentation subscribers.
function setFlourishLevel(level){if(!window.WorkoutFlourishes.levels.includes(level))return false;if(!savePrefs({...prefs(),flourishLevel:level},false))return false;window.WorkoutFlourishes.refresh();return true;}
window.WorkoutFlourishes.init(()=>prefs().flourishLevel);
window.WorkoutFlourishStudio.init({toast,getContext:()=>{
 const m=state.modal,host=m?document.querySelector('#modal-root .sheet-content'):document.querySelector('#app .screen');
 if(!host)return null;
 const clean=v=>String(v||'').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,60);
 if(m){const section=m.section||m.tab||'';return {key:'sheet:'+clean(m.type)+':'+clean(section),label:(m.type==='settings'?'Settings':clean(m.type).replace(/-/g,' '))+(section?' · '+clean(section).replace(/-/g,' '):''),host,sheet:true};}
 const view=state.editor?'editor:'+clean(state.editor.kind)+(state.editor.readonly?':detail':':edit'):state.tab==='start'?'training:'+clean(window.WorkoutPlanningUI?.getView()||'home'):'tab:'+clean(state.tab);
 return {key:view,label:state.editor?'Workout / template':state.tab==='start'?'Training · '+(window.WorkoutPlanningUI?.getView()||'home'):state.tab.charAt(0).toUpperCase()+state.tab.slice(1),host,sheet:false};
}});
window.WorkoutFlourishes.subscribe(({level})=>{document.querySelectorAll('[data-setting="flourishLevel"]').forEach(el=>{el.value=prefs().flourishLevel;el.disabled=document.documentElement.dataset.appearanceTheme!=='axo';});});
window.WorkoutPreferences={get:prefs,saveDashboardWidgetSettings:(key,value,expectedPreset)=>{const p=prefs();if(expectedPreset&&p.dashboard.activePresetId!==expectedPreset){toast('The dashboard preset changed in another tab. Reopen its settings.');return false;}p.dashboard.widgetSettings[key]=clone(value);return savePrefs(p,false);},setFlourishLevel,workspaces:workspaceFeatures,capacity:workspaceCapacity,icon};
document.addEventListener('workout-anatomy-loading',()=>{const el=document.querySelector('[data-anatomy-loading-status]');if(el)el.textContent=window.WorkoutAnatomy.loadingStatus();});
function applyDisplaySettings(){const p=prefs();window.WorkoutAppearance.apply(p);window.WorkoutAppIcons.apply(p.appIcon);window.WorkoutMotion?.configure(p.motion);document.body.dataset.resumeLayout=p.resumeLayout==='bar'?'bar':'pill';document.body.classList.toggle('display-compact',p.density==='compact');document.body.classList.toggle('hide-template-previews',!p.previews);document.body.classList.toggle('hide-setup-summary',!p.setupSummary);}
function coreSwitch(key,label,checked,disabled=false){return `<span class="core-switch"><input id="core-switch-${key}" type="checkbox" role="switch" aria-label="${esc(label)}" data-setting="${key}" ${checked?'checked':''} ${disabled?'disabled':''}><span class="core-switch-track" aria-hidden="true"></span></span>`;}
function featureIndexRow(id,title,im,description){const on=id==='analytics'?readLocal('workout.analyticsBeta',false):prefs()[id];return `<div class="settings-feature-row" data-settings-search="${esc(title+' '+description+' '+(developmentFeatures.has(id)?'in development experimental alpha':'features')+' enable disable widget library show hide')}">${button('settings-section',`${icon(im)}<span>${settingTitle(title)}</span>${icon('chevron')}`,'settings-link',`data-section="feature-${id}"`)}${coreSwitch(id,title,on)}</div>`;}
function settingToggle(key,label,checked,description='',disabled=false){return `<label class="setting-toggle"><span><strong>${esc(label)}</strong>${description?`<small>${description}</small>`:''}</span>${coreSwitch(key,label,checked,disabled)}</label>`;}
function pluginLibraryMarkup(id,p){const D=window.WorkoutDashboard,hasWidgets=D.modules.some(m=>D.libraryOwner(m)===id);return `<div class="settings-group">${settingToggle('dashboardLibrary.'+id,'Show in widget library',p.dashboardLibrary[id],'Offer this plugin’s widgets when adding to Dashboard. Your existing widgets and this plugin’s screen stay unchanged.')}</div>${hasWidgets?'':'<p class="sheet-note">No dashboard widgets are available from this plugin yet.</p>'}`;}
const pluginVersions={templates:'1.0',coreAnalytics:'1.0',anatomy:'1.0'};
const developmentFeatures=new Set(['adaptiveTemplates','coreGoals','analytics','programming']);
const settingsFeatures=[['adaptiveTemplates','Adaptive Templates Alpha','refresh','Build a flexible rotation from saved templates, preview the next session and freeze it when starting. Requires Templates.'],['coreDashboard','Dashboard','dashboard','Choose and arrange modules for your Training page.'],['coreGoals','Goals Alpha','trophy','Goal progress and tools for Dashboard. Manage your targets in Goal Manager.'],['templates','Templates Beta','folder','Create reusable workouts and organize them into weekly plans. Turning this off hides both; saved records are retained.'],['coreAnalytics','Basic Analytics Beta','bars','Muscle distribution, volume and effort overlays, pinned details and completed-workout totals.'],['analytics','Advanced Analytics Alpha','trend','Available for future analytics tools. No widgets available yet.'],['programming','Programming Alpha','calendar','Plan phases and muscle rules.'],['muscleMapping','Muscle Mapping','anatomy','Review exercise and setup mappings in Training. Pro preview.'],['anatomy','Muscle Visualizer Beta','anatomy','Explore anatomy and saved muscle mappings.']];
function workspaceFeatures(){const p=prefs(),ids={'dashboard':'coreDashboard','templates':'templates','programming':'programming','core-analytics':'coreAnalytics','advanced-analytics':'analytics','anatomy':'anatomy',muscleMapping:'muscleMapping'};return p.workspaceOrder.map(key=>{
 if(key==='setups'){
  const coreEnabled=exerciseSetupsEnabled();
  return {key,label:'Setups',icon:'dumbbell',coreEnabled,enabled:coreEnabled&&!p.hiddenWorkspaces.includes(key)};
 }
 const [id,label,im]=settingsFeatures.find(f=>f[0]===ids[key]);const coreEnabled=id==='analytics'?p.advancedAnalytics:p[id];return {key,label,icon:im,coreEnabled,enabled:coreEnabled&&!p.hiddenWorkspaces.includes(key)};});}
function workspaceCapacity(){return 8;}
function workspaceCapacityMarkup(){return '';}
function reorderHandle(label){return window.WorkoutReorder.handle(label);}
function registerOrdering(){
 const R=window.WorkoutReorder;
 const preference=(kind,get,set,scope=()=>null)=>R.register(kind,{read:()=>{const p=prefs();return {ids:get(p),scope:scope(p)};},write:ids=>{const p=prefs();set(p,ids);if(!savePrefs(p))return false;render();renderModal();return true;}});
 preference('workspace',p=>p.workspaceOrder,(p,ids)=>p.workspaceOrder=ids);
 preference('bottom',p=>p.bottomTabOrder||[...bottomTabs().map(([key])=>key),...navigationTabs.map(([key])=>key).filter(key=>!bottomTabs().some(([id])=>id===key))],(p,ids)=>p.bottomTabOrder=ids);
 preference('sections',p=>p.order,(p,ids)=>p.order=ids);
 preference('anatomy',p=>p.anatomyViewOrder,(p,ids)=>p.anatomyViewOrder=ids);
 preference('dashboard',p=>window.WorkoutDashboard.dashboardUnits(p.dashboard).map(u=>u.id),(p,ids)=>p.dashboard=window.WorkoutDashboard.reorderDashboard(p.dashboard,ids),p=>p.dashboard.activePresetId);
 for(const source of ['basic','advanced'])preference('analytics-'+source,p=>p.analyticsWidgets[source],(p,ids)=>p.analyticsWidgets[source]=ids);
 R.register('exercises',{read:()=>state.editor&&!state.editor.readonly?{ids:state.editor.entity.exercises.map(ex=>ex.id),scope:state.editor.kind+':'+state.editor.entity.id}:null,write:async ids=>{const ed=state.editor;ed.entity.exercises=ids.map(id=>ed.entity.exercises.find(ex=>ex.id===id));await persistEditor();render();return !ed.persistError;}});
}
registerOrdering();
function workspaceOrderMarkup(){const p=prefs(),features=workspaceFeatures().filter(f=>f.coreEnabled),selected=features.filter(f=>f.enabled);return `<h3 class="appearance-heading">Training views</h3>${workspaceCapacityMarkup()}<p class="sheet-note">Choose which enabled tools appear in the Training title switcher. One selected view needs no switcher.</p><div class="settings-group workspace-order" data-reorder-list="workspace">${features.map((f,i)=>`<div class="workspace-order-row" data-workspace-key="${f.key}" data-reorder-key="${f.key}"><label class="workspace-order-name"><span class="core-switch"><input type="checkbox" role="switch" data-workspace-visible="${f.key}" aria-label="Show ${esc(f.label)} in Training" ${f.enabled?'checked':''}><span class="core-switch-track" aria-hidden="true"></span></span>${icon(f.icon)}<span>${esc(f.label)}</span></label><div class="row reorder-controls">${reorderHandle(f.label)}${iconButton('settings-workspace-move','up','Move '+f.label+' up',`data-key="${f.key}" data-direction="-1" ${i===0?'disabled':''}`)}${iconButton('settings-workspace-move','down','Move '+f.label+' down',`data-key="${f.key}" data-direction="1" ${i===features.length-1?'disabled':''}`)}</div></div>`).join('')}</div><label class="field">Opening Training screen<select data-setting="workspaceStart"><option value="first" ${p.workspaceStart==='first'?'selected':''}>First selected view</option>${selected.map(f=>`<option value="${f.key}" ${p.workspaceStart===f.key?'selected':''}>${esc(f.label)}</option>`).join('')}</select></label><p class="small muted">The opening screen applies next time you open the app. Plugin settings remain available even when their view is hidden.</p>`;}
function bottomOrderMarkup(){const p=prefs(),tabs=bottomTabs();return `<h3 class="appearance-heading" id="bottom-tabs-heading">Bottom tabs</h3><p class="sheet-note">The list below matches the bar from left to right. Drag a handle or use the arrows to change the order.</p><div class="settings-group bottom-tab-order" data-reorder-list="bottom" role="group" aria-labelledby="bottom-tabs-heading">${tabs.map(([key,im,label],i)=>`<div class="bottom-order-row" data-bottom-tab-key="${key}" data-reorder-key="${key}"><span class="workspace-order-name">${icon(im)}<span>${label}</span></span><div class="row reorder-controls">${reorderHandle(label)}${iconButton('settings-bottom-move','up','Move '+label+' up',`data-key="${key}" data-direction="-1" ${i===0?'disabled':''}`)}${iconButton('settings-bottom-move','down','Move '+label+' down',`data-key="${key}" data-direction="1" ${i===tabs.length-1?'disabled':''}`)}</div></div>`).join('')}</div><p class="small muted" data-bottom-order-status>${p.bottomTabOrder?'Custom order. Hiding a tab keeps its saved position.':'Default order keeps Training in the middle, or just left of centre with an even number of tabs.'} Saved on this device.</p>${button('settings-bottom-reset','Use default order','text-button',p.bottomTabOrder?'':'disabled')}`;}

async function completeWidgetAddition(selector,message){
 const modal=state.modal,layer=$('#modal-root .modal-backdrop');
 if(modal)modal.saving=true;
 const commit=()=>{if(state.modal!==modal)return;closeModal(true);render();
  requestAnimationFrame(()=>{const node=$(selector);if(node)window.WorkoutMotion.revealWidget(node);toast(message);});
 };
 if(layer)await window.WorkoutMotion.dismiss(layer,commit);else commit();
}
let dashboardAdding=false;
async function addDashboardWidget(widgetId,options={}){
 if(dashboardAdding)return false;dashboardAdding=true;const requestedPreset=prefs().dashboard.activePresetId;
 try{
  if(!await window.WorkoutPlanningUI.beforeLeave())return false;
  if(state.editor){if(!checkEditorFields())return false;await flushEditor();}
  const p=prefs(),D=window.WorkoutDashboard,w=D.modules.find(w=>w.id===widgetId);
  if(!w||!p.coreDashboard||!D.available(w)||p.analyticsArchive[w.id]||p.dashboard.modules.includes(w.id))return false;
  if(options.library&&(state.modal!==options.library||p.dashboard.activePresetId!==requestedPreset))return false;
  p.dashboard.modules=D.withWidget(p.dashboard.modules,w.id);if(w.placement!=='header'&&D.sizeNames.includes(options.size))p.dashboard=D.resizeDashboard(p.dashboard,w.id,options.size);if(!savePrefs(p))return false;
  state.editor=null;state.tab='start';state.dashboardEditing=true;state.dashboardFeature=false;
  await window.WorkoutPlanningUI.setView('dashboard');
  await completeWidgetAddition(`[data-dashboard-module="${w.id}"]`,(w.libraryName||w.name)+' added');return true;
 }catch(error){toast(error.message||'Could not add this widget. Try again.');return false;}
 finally{dashboardAdding=false;}
}
function dashboardEditorMarkup(p){
 const D=window.WorkoutDashboard,chosen=D.dashboardUnits(p.dashboard),cards=chosen.filter(w=>w.placement!=='header'),available=D.modules.filter(m=>!m.legacy&&D.offered(m,p)&&!p.analyticsArchive[m.id]&&!p.dashboard.modules.includes(m.id));
 const row=(m,selected)=>{const i=cards.findIndex(w=>w.id===m.id);return `<article class="dashboard-editor-module" data-dashboard-editor-module="${m.id}" ${selected&&m.placement!=='header'?`data-reorder-key="${m.id}"`:''}><div class="dashboard-module-title">${icon(m.icon||'dashboard')}<div><h3>${esc(m.name)}</h3><p>${esc(m.source)}</p></div></div><p class="small muted">${esc(m.description)}</p><div class="dashboard-module-controls">${selected?`${m.placement==='header'?'':`${reorderHandle(m.name)}${iconButton('dashboard-module','up','Move '+m.name+' up',`data-module="${m.id}" data-operation="move" data-direction="-1" ${i===0?'disabled':''}`)}${iconButton('dashboard-module','down','Move '+m.name+' down',`data-module="${m.id}" data-operation="move" data-direction="1" ${i===cards.length-1?'disabled':''}`)}`}${button('dashboard-module','Remove','text-button',`data-module="${m.id}" data-operation="remove" aria-label="Remove ${esc(m.name)}"`)}`:button('dashboard-module','Add','secondary',`data-module="${m.id}" data-operation="add" aria-label="Add ${esc(m.name)}"`)}</div></article>`;};
 return `${window.WorkoutDashboardPresets.toolbar()}<p class="sheet-note">Add and arrange widgets. Changes save automatically.</p><h3 class="appearance-heading">On your dashboard</h3><div data-reorder-list="dashboard">${chosen.length?chosen.map(m=>row(m,true)).join(''):'<p class="sheet-note">No widgets selected.</p>'}</div><h3 class="appearance-heading">Available widgets</h3>${available.length?available.map(m=>row(m,false)).join(''):'<p class="sheet-note">All available widgets have been added.</p>'}`;
}
function quickWorkoutMarkup(){
 const current=active();
 return `<div class="quick-workout-actions">${button(current?'resume':'quick-start',current?'Resume Workout':'Start Workout','primary full')}${prefs().templates?button('quick-templates','Choose a Template','secondary full'):''}</div>`;
}
function dashboardTemplatesMarkup(options={}){
 return window.WorkoutWidgetLibrary.templatesMarkup(all('templates').filter(t=>!t.archived).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||a.name.localeCompare(b.name)),options.size,icon);
}
function templateCardsMarkup(chooser=false){
 const templates=all('templates').filter(t=>!t.archived),groups=window.WorkoutWeeklyUI?.templateGroups(templates)||[];
 return `${templates.length?groups.map(g=>`${g.folder||g.weekId||g.name==='Pinned'?`<div class="folder-heading"><span>${esc(g.name)}</span>${g.weekId&&!chooser?`<button type="button" class="text-button" data-weekly-action="open" data-id="${esc(g.weekId)}">Open plan</button>`:g.folder?iconButton('folder-options','more','Folder options',`data-folder="${esc(g.folder)}"`):''}</div>`:''}<div class="template-grid">${g.templates.map(t=>`<article class="template-card" data-template-card="${esc(t.id)}"><div class="card-header"><button class="template-open" data-action="template-preview" data-id="${esc(t.id)}"><h3>${t.pinned?icon('pin'):''}${esc(t.name)}</h3></button>${iconButton('template-options','more','Template options',`data-id="${esc(t.id)}"`)}</div><button class="template-open" data-action="template-preview" data-id="${esc(t.id)}"><p class="template-preview">${t.exercises.slice(0,4).map(e=>esc(exerciseName(e))).join('<br>')||'Add exercises'}${t.exercises.length>4?`<br>+ ${t.exercises.length-4} more`:''}</p></button>${button('start-template','Start Workout','secondary full',`data-id="${esc(t.id)}"`)}</article>`).join('')}</div>`).join(''):`<div class="empty">${icon('dumbbell')}<h2>No templates yet</h2><p>Save a routine for your next workout.</p><div class="template-empty-actions">${button('template-add','Add a Template')}</div></div>`}`;
}
function myTemplatesMarkup(chooser=false){
 const expanded=chooser?state.modal.templatesExpanded!==false:state.templatesExpanded??prefs().templatesExpanded;
 return `${prefs().adaptiveTemplates?button('adaptive-home','Adaptive Templates','secondary full'):''}<details class="home-template-section" ${expanded?'open':''}><summary><span>My Templates ${icon('chevron')}</span><span class="row">${iconButton('new-folder','folder','New folder')}${iconButton('template-add','plus','Add template')}</span></summary>${templateCardsMarkup(chooser)}</details>`;
}
function quickTemplatesMarkup(){
 return sheet('Choose a Template',`<div class="template-chooser">${myTemplatesMarkup(true)}</div>`,'',true);
}
function anatomyWidgetRootId(module){return module.id==='muscle-visualiser'?'anatomy-dashboard-root':`anatomy-dashboard-${module.id}`;}
function anatomyWidgetMarkup(module){return `<div id="${anatomyWidgetRootId(module)}" class="dashboard-anatomy-root" data-anatomy-initial-mode="${module.anatomyMode}" role="region" aria-label="${esc(module.name)}">${window.WorkoutAnatomy.placeholder({dashboard:true,initialMode:module.anatomyMode})}</div>`;}
function dashboardWidgetMarkup(id,options={}){
 const D=window.WorkoutDashboard,m=D.modules.find(w=>w.id===id);if(!m)return '';
 if(D.widgetSource(id)==='basic')return id==='muscle-volume-bars'&&['small','medium'].includes(options.size)?window.WorkoutBasicAnalyticsUI.renderCompact(id,all('sessions'),all('exercises'),options):window.WorkoutBasicAnalyticsUI.renderWidget(id,all('sessions'),all('exercises'),true);
 return `<div class="dashboard-module-body">${m.needsWidget?window.WorkoutNeedsWidgets.render(id,options):m.focusWidget?window.WorkoutFocusWidgets.render(id,options):m.anatomyMode?anatomyWidgetMarkup(m):id==='goal-progress'?window.WorkoutGroupsUI.goalsDashboard():id==='start-workout'?quickWorkoutMarkup():id==='template-chooser'?dashboardTemplatesMarkup(options):window.WorkoutAnalyticsUI.renderWidget(id,state.store,true)}${D.widgets('advanced').some(w=>w.id===id)?`<div class="dashboard-module-actions">${analyticsWidgetSettingsButton(id,m.name)}</div>`:''}</div>`;
}
function dashboardArrangementControls(m,modules){return window.WorkoutWidgetEditor.controls(m,modules,{resize:w=>window.WorkoutWidgetEditor.resizeButton(w,'dashboard'),handle:m=>reorderHandle(m.name),move:(m,direction,disabled)=>iconButton('dashboard-module',direction<0?'up':'down','Move '+m.name+(direction<0?' up':' down'),`data-module="${m.id}" data-operation="move" data-direction="${direction}" ${disabled?'disabled':''}`),remove:m=>iconButton('dashboard-module','trash','Remove '+m.name,`data-module="${m.id}" data-operation="remove"`)});}
let dashboardSample=null;
function previewFocusChart(id,size){
 if(!['lift-progression','bodyweight-trend'].includes(id))return '';
 const data=window.WorkoutProfileWidgets.sampleData();
 data.bodyweights=data.sessions.map((session,i)=>({date:session.started_at.slice(0,10),weight_kg:78.4+i*.2}));
 const previous=dashboardSample;
 dashboardSample={data,prefs:{dashboard:{activePresetId:'sample',widgetSettings:{'lift-progression':{exerciseId:data.exercises[0].id}}}}};
 try{return window.WorkoutFocusWidgets.render(id,{size});}
 finally{dashboardSample=previous;}
}
function dashboardDestination(layout){
 const data={...window.WorkoutProfileWidgets.sampleData(),templates:[],bodyweights:[],plans:[],phases:[]};
 const sampleExerciseIds=['ex-bench-press-barbell','ex-squat-barbell','ex-deadlift-barbell'];
 data.exercises.forEach((exercise,i)=>{
  const oldId=exercise.id;exercise.id=sampleExerciseIds[i];
  for(const session of data.sessions)for(const entry of session.exercises){
   if(entry.exercise_id===oldId)entry.exercise_id=exercise.id;
  }
 });
 for(const slot of data.weekly_plans[0].slots){
  slot.template={...slot.template,id:'example-'+slot.weekday,exercises:[]};
  data.templates.push(slot.template);
 }
 const preferences=prefs();
 dashboardSample={data,prefs:{...preferences,dashboard:layout}};
 function example(id,options){
  const w=window.WorkoutDashboard.modules.find(x=>x.id===id);
  let body=window.WorkoutBasicAnalyticsUI.previewWidget(id,true);
  if(!body && w.needsWidget)body=window.WorkoutNeedsWidgets.render(id,{...options,data});
  if(!body && w.focusWidget)body=window.WorkoutFocusWidgets.render(id,options);
  if(!body && id==='template-chooser')body=window.WorkoutWidgetLibrary.templatesMarkup(data.templates,options.size,icon);
  if(!body && id==='start-workout')body=button('quick-start','Start Workout','primary full')+button('quick-templates','Choose a Template','secondary full');
  if(!body && w.anatomyMode)body=window.WorkoutAnatomy.placeholder({dashboard:true,initialMode:w.anatomyMode});
  if(!body && id==='goal-progress')body='<h2>Goals</h2><p>Train 12 times · 8 / 12</p>';
  if(!body)body=window.WorkoutAnalyticsUI.renderWidget(id,data,false);
  return `<div class="dashboard-module-body" data-widget-preview="${esc(id)}">${body}</div>`;
 }
 try{
  const units=window.WorkoutDashboard.dashboardUnits(layout);
  const cards=units.map(unit=>{
   if(unit.placement==='header')return `<div class="page-top training-toolbar" data-widget-preview="${esc(unit.id)}"><h2>Training</h2>${button('quick-start','Start','training-start-pill')}</div>`;
   const body=example(unit.id,{size:unit.size});
   return `<article class="dashboard-module dashboard-size-${esc(unit.size)}">${body}</article>`;
  }).join('');
  const surface=document.createElement('div');
  surface.innerHTML=`<section class="workout-dashboard"><div class="dashboard-modules basic-distribution">${cards}</div></section>`;
  for(const el of surface.querySelectorAll('[id]'))el.removeAttribute('id');
  // Preserve real widget geometry while preventing input in the illustrative layout.
  for(const control of surface.querySelectorAll('button,input,select,textarea'))control.disabled=true;
  for(const el of surface.querySelectorAll('*')){
   for(const attribute of [...el.attributes]){
    if(attribute.name.startsWith('data-')&&attribute.name.endsWith('action'))el.removeAttribute(attribute.name);
   }
  }
  for(const part of surface.querySelectorAll('[inert]')){part.inert=false;part.removeAttribute('aria-hidden');}
  return surface.innerHTML;
 }finally{dashboardSample=null;}
}
function dashboardCard(m,editing,modules,options={}){
 return `<article class="dashboard-module dashboard-size-${m.size}" data-dashboard-module="${m.id}" aria-label="${esc(m.name)}" ${editing?`data-reorder-key="${m.id}"`:''}>${editing?dashboardArrangementControls(m,modules):''}${dashboardWidgetMarkup(m.id,{size:m.size,...options})}</article>`;
}
function dashboardMarkup(){
 const p=prefs(),D=window.WorkoutDashboard,G=window.WorkoutGroupsUI,editing=!!state.dashboardEditing,focus=G.dashboardFocus(),chosen=D.dashboardUnits(p.layoutEdition===1?{...p.dashboard,modules:p.dashboard.modules.filter(id=>{
  const feature=D.modules.find(widget=>widget.id===id)?.feature;
  return !feature||p[feature]!==false;
 })}:p.dashboard),modules=chosen.filter(m=>m.placement!=='header');

 return `${trainingHeader()}<section class="workout-dashboard ${editing?'is-editing':''}" aria-label="Training dashboard" ${focus?`data-goal-focus="${esc(focus.goal.id)}"`:''}>${focus?G.goalBar():''}${G.goalFocusPanel(focus)}${G.goalExercisePanel(focus)}<div class="dashboard-modules basic-distribution" ${editing?'data-reorder-list="dashboard"':''}>${modules.map(m=>dashboardCard(m,editing,modules)).join('')||(chosen.some(m=>m.placement==='header')?'':`<div class="empty compact"><p>No widgets added.</p>${button('training-customise','Customise dashboard')}</div>`)}${window.WorkoutBasicAnalyticsUI.renderDialog(all('sessions'),all('exercises'),true)}</div>${!focus?`<div class="dashboard-review-footer">${button('weekly-review','Weekly review','text-button')}</div>`:''}${!focus?window.WorkoutSetupPreview.guidanceCard(p,all('weekly_plans').some(w=>!w.archived)):''}</section>`;
}

// Keep an expanded dashboard chart current without replacing its sheet or controls.
function refreshLiveDashboardDetail(){
 const m=state.modal,root=$('#modal-root .dashboard-full-widget');
 if(!root||m?.type!=='dashboard-widget-detail'||!['muscle-volume-bars','muscle-distribution','lift-progression'].includes(m.widgetId)||m.presetId!==prefs().dashboard.activePresetId)return;
 const scroll=$('#modal-root .sheet-content')?.scrollTop||0,snap=focusSnapshot();
 const selector=el=>el.dataset.exchartEvidence?`[data-exchart-evidence="${el.dataset.exchartEvidence}"]`:el.classList.contains('exchart-values')?'.exchart-values':el.classList.contains('exchart-method')?'.exchart-method':null;
 const opened=[...root.querySelectorAll('details[open]')].map(el=>({selector:selector(el),revealed:el.hasAttribute('data-exchart-revealed'),point:el.exchartSource?.dataset.exchartPoint}));
 root.innerHTML=dashboardWidgetMarkup(m.widgetId);
 for(const item of opened){const el=item.selector&&root.querySelector(item.selector);if(el){el.open=true;if(item.revealed)el.dataset.exchartRevealed='';if(item.point)el.exchartSource=root.querySelector(`[data-exchart-point="${item.point}"]`);}}
 restoreFocus(snap);const content=$('#modal-root .sheet-content');if(content)content.scrollTop=scroll;
}

function toggleDashboardEditing(){
 const dashboard=$('#app .workout-dashboard'),grid=dashboard?.querySelector('.dashboard-modules');if(!grid)return;
 window.WorkoutReorder.cancel();
 window.WorkoutMotion.dashboardEdit(()=>{
  state.dashboardEditing=!state.dashboardEditing;const editing=state.dashboardEditing;
  const modules=window.WorkoutDashboard.dashboardUnits(prefs().dashboard).filter(m=>m.placement!=='header');
  window.WorkoutWidgetEditor.arrange({root:dashboard,grid,editing,owner:'dashboard',units:modules,cardSelector:':scope>.dashboard-module',idAttribute:'data-dashboard-module',markup:dashboardArrangementControls});
  const template=document.createElement('template');template.innerHTML=trainingHeader();
  const bar=$('#app .training-toolbar'),nextBar=template.content.querySelector('.training-toolbar'),area=$('#app .training-title-area'),nextArea=template.content.querySelector('.training-title-area');
  // Retain the sticky header, title container, toggle and Start/Resume DOM nodes.
  bar.className=nextBar.className;bar.setAttribute('aria-label',nextBar.getAttribute('aria-label'));
  const toggle=bar.querySelector('[data-action=dashboard-edit]'),nextToggle=nextBar.querySelector('[data-action=dashboard-edit]');
  syncEditToggle(toggle,nextToggle);
  bar.querySelector('.header-actions').replaceWith(nextBar.querySelector('.header-actions'));
  bar.querySelector('.training-compact-title')?.remove();bar.querySelector(':scope>#dashboard-preset-controls[hidden]')?.remove();
  const compact=nextBar.querySelector('.training-compact-title');if(compact)bar.querySelector('.header-actions').before(compact);
  const hidden=nextBar.querySelector(':scope>#dashboard-preset-controls');if(hidden)bar.append(hidden);
  area.className=nextArea.className;area.querySelector('.training-title').innerHTML=nextArea.querySelector('.training-title').innerHTML;
  const oldPill=area.querySelector('.training-start-pill'),nextActions=nextArea.querySelector('.training-title-actions');
  if(oldPill&&nextActions)nextActions.querySelector('.training-start-pill').replaceWith(oldPill);
  area.querySelector('.training-title-actions')?.remove();if(nextActions)area.append(nextActions);
  window.WorkoutMotion.bindHeader($('#app .training-toolbar'));
  $('#app .training-toolbar [data-action=dashboard-edit]')?.focus({preventScroll:true});
 });
}

const navLabels=window.WorkoutManual.navigation.labels;
function settingTitle(title){
 const stage=title.match(/ (Beta|Alpha)$/)?.[1];
 return stage?esc(title.slice(0,-stage.length-1))+` <small class="stage-badge">${stage}</small>`:esc(title);
}
function row(section,title,im,keywords='',action='settings-section'){
 return button(action,`${icon(im)}<span>${settingTitle(title)}</span>${icon('chevron')}`,'settings-link',`data-section="${section}" data-settings-search="${esc(title+' '+keywords)}"`);
}
function featureList(){return `<section class="settings-index-group" id="settings-core-plugins"><h3>Features</h3>${workspaceCapacityMarkup()}<div class="settings-group">${row('groups','Social Beta','groups','friends training partner activity inbox sharing location map check-in reports block mute')}${settingsFeatures.filter(([id])=>!developmentFeatures.has(id)).map(([id,title,im,description])=>featureIndexRow(id,title,im,description)).join('')}</div></section><section class="settings-index-group" id="settings-development"><h3>In development</h3><div class="settings-group">${settingsFeatures.filter(([id])=>developmentFeatures.has(id)).map(([id,title,im,description])=>featureIndexRow(id,title,im,description)).join('')}</div></section>`;}
function settingsIndex(){
 return `<label class="settings-search">${icon('search')}<input type="search" id="settings-search" aria-label="Search settings" placeholder="Search settings…" autocomplete="off" value="${esc(state.modal.query||'')}"></label>
 <div id="settings-index"><section class="settings-index-group"><h3>Preferences</h3><div class="settings-group">
 ${row('subscriptions','Plans & subscriptions','profile','stats pro social pro axo pro intelligent axo billing membership')}
 ${row('defaults','General','settings','app detail complexity focused complete full control guidance simple basic advanced custom preset')}
 ${row('layout',navLabels.layout,'dashboard','core features interface starting bottom tab app launch startup training opening screen history completed workouts exercises social resume workout control floating pill slim bottom bar timer density spacing compact comfortable previews equipment setup summaries dashboard order hide visible templates')}
 ${row('tracking',navLabels.tracking,'dumbbell','set options units metric imperial kg kilograms lb pounds km miles RPE RIR effort tempo execution range partials pulses control warm-up drop failure supersets rest timer sound countdown')}
 ${row('display',navLabels.display,'edit','visual style')}
 ${row('accessibility',navLabels.accessibility,'profile','text size readability vision contrast reduce motion animation movement legibility')}
 </div></section>
 ${featureList()}
 <section class="settings-index-group"><h3>System</h3><div class="settings-group">
 ${row('data',navLabels.data,'refresh','app & data sync center integrity protection pro across devices backup export retry update','settings-data')}
 ${deviceAccess()||deviceEnded()?row('devices','Devices & sessions','cloud','devices sessions signed in active browser phone access logout revoke'):''}
 ${canViewServer()?row('server-admin','Server admin','cloud','postgresql storage users accounts backups reports monitor'):''}
 ${row('about','About & support','info','update version repair recovery installation add home screen')}
 </div></section>
 <section class="settings-index-group" data-search-only><h3>Matching pages</h3><div class="settings-group">
 ${row('style',navLabels.style,'edit','themes scheme colour color accent light dark system visual flourishes axo personality')}
 ${row('type','Typography','edit','font rounded')}
 ${row('app-icon','App icon','dumbbell','home screen')}
 ${row('privacy','Privacy','privacy','data storage profile visibility')}
 ${row('import-export',navLabels['import-export'],'sort','source transfer migrate migration history csv '+window.WorkoutImportSources.searchTerms())}
 </div></section><section class="settings-index-group"><h3>Developer</h3><div class="settings-group">${row('setup-launcher','Setup Launcher','play','developer onboarding welcome first launch signup account setup preview walkthrough tour guides exercise quiz')}${row('developer','Flourish appearance','edit','developer tools illustration placement editor flourish axo upload png resize position library')}${window.WorkoutNativeProfiles?row('demo-profiles','Demo profiles','profile','local sandbox profiles switch reset startup setup'):window.WorkoutAccounts.context?.admin?row('alpha-testers','Alpha testers','groups','developer real accounts access people testers management')+row('demo-profiles','Demo profiles','profile','developer fake illustrative test accounts sandbox setup import export'):''}</div></section><p class="settings-no-results sheet-note" role="status" hidden>No matching settings.</p></div>`;
}
function filterSettings(){const q=(state.modal?.query||'').trim().toLocaleLowerCase();document.querySelectorAll('[data-settings-search]').forEach(el=>{el.hidden=!el.dataset.settingsSearch.toLocaleLowerCase().includes(q);});document.querySelectorAll('.settings-index-group').forEach(el=>{el.hidden=(!q&&el.hasAttribute('data-search-only'))||![...el.querySelectorAll('[data-settings-search]')].some(row=>!row.hidden);});const empty=document.querySelector('.settings-no-results');if(empty)empty.hidden=[...document.querySelectorAll('.settings-index-group')].some(el=>!el.hidden);}
document.addEventListener('input',event=>{if(event.target.id==='settings-search'&&state.modal?.type==='settings'){state.modal.query=event.target.value;filterSettings();}});
function appearanceMarkup(p,typography=false){const A=window.WorkoutAppearance,shown=A.resolve(p),locks=A.themes[p.theme].locks||{};if(typography)return `<div class="settings-group appearance-group"><div class="appearance-row"><label for="appearance-font">Font style</label>${p.theme==='typewriter'?'<p>Typewriter uses its own font. This choice applies to other themes.</p>':'<p>Choose the lettering style. Adjust its size in Accessibility.</p>'}<select id="appearance-font" data-setting="font"><option value="system" ${p.font==='system'?'selected':''}>System</option><option value="rounded" ${p.font==='rounded'?'selected':''}>Rounded system</option></select></div></div>`;return `<p class="sheet-note settings-purpose">Choose the app’s visual style: theme, colours, font and optional visual flourishes.</p>${A.themes[p.theme].lockNote?`<p id="appearance-lock-note" class="sheet-note appearance-lock-note" data-settings-note>${esc(A.themes[p.theme].lockNote)}</p>`:''}<div class="settings-group appearance-group"><div class="appearance-row"><label for="appearance-scheme">${esc(navLabels['scheme'])}</label><p>Choose a light, dark or device-matched appearance.</p><select id="appearance-scheme" data-setting="scheme" ${locks.scheme?'disabled aria-describedby="appearance-lock-note"':''}>${[['dark','Dark'],['light','Light'],['system','Follow system']].map(([key,label])=>`<option value="${key}" ${shown.scheme===key?'selected':''}>${label}</option>`).join('')}</select></div><div class="appearance-row appearance-accent"><div><label for="appearance-accent">Accent colour</label><p>Your primary colour for actions and selections, kept across themes. Text shades adapt for contrast.</p></div><div class="row">${iconButton('appearance-accent-reset','refresh','Reset accent colour',locks.accent?'disabled aria-describedby="appearance-lock-note"':'')}<input id="appearance-accent" aria-label="Accent colour" type="color" data-setting="accent" value="${esc(shown.accent)}" ${locks.accent?'disabled aria-describedby="appearance-lock-note"':''}></div></div><div class="appearance-row"><label for="appearance-theme">${esc(navLabels['themes'])}</label><p>Choose a style. Your accessibility settings stay in effect.</p><div class="appearance-theme-controls"><select id="appearance-theme" data-setting="theme">${A.groups.map(group=>`<optgroup label="${group.name}">${group.keys.map(key=>`<option value="${key}" ${p.theme===key?'selected':''}>${A.themes[key].name}</option>`).join('')}</optgroup>`).join('')}</select>${button('settings-section','Manage','secondary', 'data-section="themes"')}</div><p class="appearance-current-description">${esc(A.themes[p.theme].description)}</p></div></div><h3 class="appearance-heading">Visual flourishes</h3><div class="settings-group appearance-group"><div class="appearance-row"><label for="appearance-flourishes">Flourish level</label><select id="appearance-flourishes" data-setting="flourishLevel" ${p.theme==='axo'?'':'disabled'}>${window.WorkoutFlourishes.levels.map(level=>`<option value="${level}" ${p.flourishLevel===level?'selected':''}>${{none:'None',minimal:'Minimal',high:'High'}[level]}</option>`).join('')}</select></div></div>`;}
function accessibilityMarkup(p){return `<p class="sheet-note settings-purpose">Adjust readability and reduce movement to suit your access needs. These settings stay in effect when you change themes or rearrange the interface.</p><h3 class="appearance-heading">Readability</h3><div class="settings-group appearance-group"><div class="appearance-row"><label for="accessibility-size">${esc(navLabels['text-size'])}</label><p>Scale text across the app.</p><select id="accessibility-size" data-setting="textSize">${[90,100,110,120].map(v=>`<option value="${v}" ${p.textSize===v?'selected':''}>${v}%</option>`).join('')}</select></div>${settingToggle('increaseContrast','Increase contrast',p.increaseContrast,'Strengthen text, secondary labels and control boundaries while keeping your theme.')}</div><h3 class="appearance-heading">Motion</h3><div class="settings-group appearance-group"><div class="appearance-row"><label for="accessibility-motion">Animation</label><select id="accessibility-motion" data-setting="motion"><option value="system" ${p.motion==='system'?'selected':''}>Follow device</option><option value="reduce" ${p.motion==='reduce'?'selected':''}>Reduce motion</option></select><p>Reduce screen, sheet and interface animations. Follow device respects your device’s reduced-motion preference. Manual model rotation stays available.</p></div></div><p class="sheet-note">The muscle viewer’s colour scales include text labels and numeric values. Use Visual style for theme colours, or Interface for spacing and visible content.</p>`;}
function interfaceDisplayMarkup(p){return `<p class="sheet-note settings-purpose">Arrange navigation, layout and the amount of content shown.</p><h3 class="appearance-heading">Content display</h3><div class="settings-group appearance-group"><div class="appearance-row"><label for="interface-density">Spacing</label><p>Choose how tightly content is arranged.</p><select id="interface-density" data-setting="density"><option value="comfortable" ${p.density==='comfortable'?'selected':''}>Comfortable</option><option value="compact" ${p.density==='compact'?'selected':''}>Compact</option></select></div>${settingToggle('previews','Template exercise previews',p.previews)}${exerciseSetupsEnabled()?settingToggle('setupSummary','Equipment setup summaries',p.setupSummary,'Setup editing remains available when summaries are hidden.'):''}</div>`;}
function importExportMarkup(){return window.WorkoutImportUI.home();}
function privacyMarkup(){return `<p class="sheet-note settings-purpose">Understand where your information is kept and how it is shared.</p><div class="settings-privacy-copy"><details><summary>Your profile</summary><p>Your profile name, avatar or photo, optional name and metric choices are stored on this device. There is no public profile or profile-visibility switch in this private beta. Edit personal details from your Profile.</p></details>${window.WorkoutAccounts.context?.account?'<details><summary>Private alpha accounts</summary><p>Your access code opens only your assigned data space. Luis can read your synced profile, settings and workout data for support. After the setup consent, the app also reports feature use, import/export results, application errors, app version and sync status. Offline activity is sent after reconnection. Suspended access does not erase offline device copies. Ask Luis to suspend access or discuss removal of your data.</p></details>':''}<details><summary>Your training records</summary><p>Workouts, templates and plans save on this device first and sync to your private workout server when it is reachable. Unsynced changes exist only on this device. Completed-workout information can also flow to your connected time-accounting and calendar services.</p></details><details><summary>Social &amp; goals</summary><p>Personal goals and groups created in local mode stay on this device. Connected groups, member roles, posts, attachments, reactions, votes, replies and challenge progress are stored on the private PostgreSQL server. Members can see group activity. Friends posts go to mutual connections. Syncing your history does not post it. The private server stores connections, display names, shared plans, read and save receipts, reports and sharing preferences. You can choose to show the number of connected friends without sharing their names. Connected friends can exchange plan copies online and share a gym during an active workout. Sharing a gym is optional. Opening its map sends the venue area and your network address to OpenStreetMap. The owner can review reported items. Saved copies stay with recipients. Demo members and their activity are fictional. Putting a workout in a local group does not publish it to other users.</p></details><details><summary>Downloads &amp; external resources</summary><p>Optional packs are requested from the app server when you choose Download pack. Downloading does not add them to your training library. Research links open external websites, whose privacy practices apply there.</p></details><details><summary>Keep a copy</summary><p>Settings → Data &amp; sync provides a workout backup and a separate Groups &amp; goals backup. Export the appropriate backups before clearing browser storage or moving devices. Sync and downloaded packs are not substitutes for these backups.</p><p>This explains the current private beta. Group invitations and public discovery will need their own sharing controls and explanations when introduced.</p></details></div><div class="settings-group">${button('privacy-data',`${icon('export')}<span>Open Data & sync</span>${icon('chevron')}`,'settings-link')}</div><p class="sheet-note">Manage workout backups, sync and the separate Groups & goals backup there.</p>`;}
function themeBrowserItems(p){
 const A=window.WorkoutAppearance,q=(state.modal.themeQuery||'').trim().toLocaleLowerCase(),sort=state.modal.themeSort||'default';
 const keys=Object.keys(A.catalogue).filter(key=>(A.catalogue[key].name+' '+A.catalogue[key].description).toLocaleLowerCase().includes(q));
 if(sort!=='default')keys.sort((a,b)=>A.catalogue[a].name.localeCompare(A.catalogue[b].name)*(sort==='name-desc'?-1:1));
 return {keys,total:Object.keys(A.catalogue).length};
}
function themePreviewPalette(key,p){return window.WorkoutAppearance.palette({...p,theme:key,scheme:key===p.theme?p.scheme:state.modal?.themePreviewSchemes?.[key]||p.scheme},window.matchMedia('(prefers-color-scheme: dark)').matches);}
function themeBrowserCard(key,p){
 const A=window.WorkoutAppearance,t=A.catalogue[key];
 if(t.status==='planned')return `<button type="button" class="theme-browser-card theme-browser-planned" data-theme-card="${key}" data-theme="${key}" data-theme-status="planned" disabled aria-label="${esc(t.name)}, coming soon"><span class="theme-browser-info"><span class="theme-browser-title">${esc(t.name)}</span><span class="theme-browser-source">Coming soon</span><span class="theme-browser-modes">Planned theme</span></span><span class="theme-browser-placeholder" aria-hidden="true"><span class="theme-placeholder-lines"><i></i><i></i><i></i></span><span>Preview coming soon</span></span></button>`;
 const v=themePreviewPalette(key,p),active=p.theme===key,d=A.design({...p,theme:key});
 const vars={'preview-bg':v.colors[0],'preview-raised':v.colors[1],'preview-line':v.colors[4],'preview-text':v.colors[5],'preview-muted':v.colors[6],'preview-accent':v.ink,'preview-soft':v.soft,'preview-radius':d.radius+'px','preview-card-radius':d.cardRadius+'px','preview-body-font':d.bodyFont,'preview-heading-font':d.headingFont,'preview-heading-weight':d.headingWeight,'preview-heading-tracking':d.headingTracking};
 const mode=t.locks?.scheme?'<span class="theme-browser-modes">Light only · Black accent</span>':`<span class="theme-browser-preview-mode"><span ${v.mode==='light'?'class="is-selected"':''}>Light</span><button type="button" class="theme-preview-switch" role="switch" aria-checked="${v.mode==='dark'}" aria-label="${active?'Dark mode for ':'Dark preview for '}${esc(t.name)}" data-action="theme-preview-scheme" data-theme="${key}" data-focus="theme-preview-${key}"><span class="theme-preview-track" aria-hidden="true"><span></span></span></button><span ${v.mode==='dark'?'class="is-selected"':''}>Dark</span></span>`;
 return `<article class="theme-browser-card" data-theme-card="${key}" data-theme="${key}" data-theme-status="available" data-theme-equipped="${active}">${button('appearance-theme','','theme-browser-select',`data-theme="${key}" aria-pressed="${active}" aria-label="${esc(active?t.name+' active':'Equip '+t.name+' · '+v.mode)}" aria-description="${esc(t.description)}"`)}<span class="theme-browser-info"><span class="theme-browser-title"><span>${esc(t.name)}</span>${active?'<span class="theme-browser-badge">Active</span>':''}</span><span class="theme-browser-source">Built-in</span>${mode}</span><span class="appearance-theme-preview" data-preview-theme="${key}" data-preview-scheme="${v.mode}" style="${esc(Object.entries(vars).map(([k,v])=>'--'+k+':'+v).join(';'))}" aria-hidden="true"><span class="appearance-preview-label">WORKOUT</span><strong class="appearance-preview-title">Upper body</strong><span class="appearance-preview-meta">45 min · 12 working sets</span><span class="appearance-preview-exercise"><span>Bench press</span><strong>3 × 8</strong></span><span class="appearance-preview-action">Start workout ${icon('play')}</span></span></article>`;
}
function themeBrowserResults(p){const {keys}=themeBrowserItems(p);return keys.length?keys.map(key=>themeBrowserCard(key,p)).join(''):'<div class="theme-browser-empty"><strong>No themes found</strong><p>Try another name or a word like “warm” or “blue”.</p></div>';}
function themeBrowserCount(p){const {keys,total}=themeBrowserItems(p);return `Showing ${keys.length===total?total:keys.length+' of '+total} theme${total===1?'':'s'}`;}
function appearanceThemes(p){
 const sort=state.modal.themeSort||'default';
 return `<section class="theme-browser" aria-label="Built-in themes"><div class="theme-browser-toolbar"><label class="settings-search theme-browser-search">${icon('search')}<input type="search" id="theme-browser-search" aria-label="Filter themes" placeholder="Filter…" autocomplete="off" value="${esc(state.modal.themeQuery||'')}"></label><label class="theme-browser-sort" title="Sort themes">${icon('sort')}<select id="theme-browser-sort" aria-label="Sort themes">${[['default','Default order'],['name','Name A–Z'],['name-desc','Name Z–A']].map(([key,label])=>`<option value="${key}" ${sort===key?'selected':''}>${label}</option>`).join('')}</select></label></div><p class="sheet-note">The active theme’s Light/Dark switch changes the app immediately. Other switches preview their theme; tap the card to apply it. Follow system remains available in Appearance.</p><p class="theme-browser-note">${Object.keys(window.WorkoutAppearance.themes).length} included · ${Object.keys(window.WorkoutAppearance.plannedThemes).length} coming soon</p><p class="theme-browser-count" role="status" aria-live="polite">${themeBrowserCount(p)}</p><div class="theme-browser-list">${themeBrowserResults(p)}</div></section>`;
}
function refreshThemeBrowser(){const p=prefs(),list=$('.theme-browser-list'),count=$('.theme-browser-count');if(list)list.innerHTML=themeBrowserResults(p);if(count)count.textContent=themeBrowserCount(p);}
document.addEventListener('input',event=>{if(event.target.id==='theme-browser-search'&&state.modal?.section==='themes'){state.modal.themeQuery=event.target.value;refreshThemeBrowser();}});
document.addEventListener('change',event=>{if(event.target.id==='theme-browser-sort'&&state.modal?.section==='themes'){state.modal.themeSort=event.target.value;refreshThemeBrowser();}});

function coreFeatureSettingsMarkup(section,p){
 if(section==='history'||section==='exercises'){const history=section==='history',key=history?'historyEnabled':'exercisesEnabled',title=history?'History':'Exercises',description=history?'Show or hide the History tab. Completed workouts stay saved and remain available from Profile.':'Show or hide the Exercises tab. Your exercise library remains available when adding exercises to workouts and templates.';return `<div class="settings-group">${settingToggle(key,'Show '+title+' in bottom navigation',p[key],description)}</div>`;}
 return window.WorkoutGroupsUI.settingsContent(section);
}
function interfaceMarkup(p){return `${interfaceDisplayMarkup(p)}${bottomOrderMarkup()}${workspaceOrderMarkup()}<details class="interface-sections"><summary>Template page sections</summary><p class="sheet-note">Choose what appears on the Training page. Drag a handle or use the arrows to change its order.</p>${!p.templates?'<p class="notice">Templates is off. Weekly plans and My Templates stay hidden until you enable Templates in Features. New remains available in the header.</p>':''}<div class="settings-order" data-reorder-list="sections">${p.order.map((key,i)=>`<article class="settings-card" data-reorder-key="${key}">${settingToggle('visible.'+key,homeLabels[key],p.visible[key])}<div class="row settings-reorder">${reorderHandle(homeLabels[key])}${iconButton('settings-move','up','Move '+homeLabels[key]+' up',`data-key="${key}" data-direction="-1" ${i===0?'disabled':''}`)}${iconButton('settings-move','down','Move '+homeLabels[key]+' down',`data-key="${key}" data-direction="1" ${i===p.order.length-1?'disabled':''}`)}</div></article>`).join('')}</div>${settingToggle('weeklyExpanded','Weekly plans start expanded',p.weeklyExpanded)}${settingToggle('templatesExpanded','My Templates start expanded',p.templatesExpanded)}<p class="small muted">The active workout bar stays available. Hidden sections can always be restored here.</p></details>`;}
function normalizeSettingsDestination(m){
 if(m?.type!=='settings')return;
 m.section=({'core-features':'layout',history:'layout',exercises:'layout'})[m.section]||m.section||'main';
}
function focusSettingsGroup(id){const heading=document.getElementById('settings-group-'+id);if(heading){heading.scrollIntoView({block:'start',behavior:'instant'});heading.focus({preventScroll:true});}}

function nativeProfilesMarkup(){
 const P=window.WorkoutNativeProfiles,current=P.current,m=state.modal;
 return `<p class="alpha-intro">Try different setups in separate local demos. Your personal profile stays separate, and demos stay offline.</p>${m.profileError||P.warning?`<p role="alert">${esc(m.profileError||P.warning)}</p>`:''}<div class="alpha-manager">${P.list().map(p=>`<article class="settings-card"><div class="alpha-profile-copy"><strong>${esc(p.name)}${p.id===current.id?' · Current':''}</strong><span>${p.demo?'Demo · Separate workouts, settings and setup':'Your existing personal profile'}</span></div>${p.id!==current.id?button('native-profile-switch',p.demo?'Open demo':'Return to my profile','secondary full',`data-id="${p.id}" ${m.saving?'disabled':''}`):''}${p.demo&&p.id===current.id?button('native-profile-setup','Run setup again','secondary full',m.saving?'disabled':''):''}${p.demo?button('native-profile-reset','Reset demo to a fresh start','text-button',`data-id="${p.id}" ${m.saving?'disabled':''}`):''}</article>`).join('')}</div><label class="field">New demo name<input id="native-demo-name" maxlength="60" placeholder="For example, Light tracking" value="${esc(m.demoName||'')}" ${m.saving?'disabled':''}></label>${button('native-profile-create','Create demo','primary full',m.saving?'disabled':'')}<p class="sheet-note">A new demo starts with the exercise catalogue and no personal workouts. Open it to try the first-run setup.</p>`;
}
let nativeProfileBusy=false;
async function nativeProfileAction(action,el){
 const P=window.WorkoutNativeProfiles;if(!P||nativeProfileBusy||state.modal?.saving)return;
 if(action==='native-profile-manager'){openModal({type:'settings',section:'demo-profiles'});return;}
 if(action==='native-profile-create'){const name=$('#native-demo-name')?.value||'';try{P.create(name);delete state.modal.profileError;state.modal.demoName='';}catch(error){state.modal.profileError=error.message;state.modal.demoName=name;}renderModal();return;}
 if(action==='native-profile-reset'&&!window.confirm('Reset this demo and open a fresh setup? Its current workouts and preferences will be left in the previous demo version. Your personal profile is unaffected.'))return;
 nativeProfileBusy=true;const modal=state.modal;
 try{
  if(await window.WorkoutPlanningUI?.beforeLeave?.()===false)return;
  if(state.busy)throw Error('Wait for the current action to finish.');
  if(state.editor&&!checkEditorFields())throw Error('Correct the highlighted workout value before switching.');
  await flushEditor();await store.flushLocal();if(modal)modal.saving=true;
  if(action==='native-profile-setup')P.restartSetup();
  else if(action==='native-profile-reset')await P.reset(el.dataset.id);
  else await P.switch(el.dataset.id||'owner');
 }catch(error){if(state.modal){state.modal.profileError=error.message;renderModal();}toast(error.message);}
 finally{if(modal)modal.saving=false;nativeProfileBusy=false;if(state.modal===modal&&modal?.profileError)renderModal();}
}
function exerciseSetupsEnabled(){return window.WorkoutSetupApplication.exerciseSetupsEnabled();}
function complexityMarkup(p,modal){
 const setup=window.WorkoutSetupApplication,choices=Object.entries(setup.levels);
 const current=p.layoutEdition===1?setup.savedLevel(p):null;
 const pending=modal.pendingComplexity,selected=pending||current;
 const buttons=choices.map(([level,label])=>button('complexity-select',label,level===selected?'selected':'',
  `data-level="${level}" aria-pressed="${level===selected}"`)).join('');
 const changed=current&&setup.levelChanges(current,p).length>0;
 const summary=selected?setup.levelSummary(selected,pending?setup.levelDefaults(selected):p):'<p>Choose a layout to preview its tools.</p>';
 const support=p.guidance||p.introSetup?.support||'minimal';
 const description=setup.guidance.find(([id])=>id===support)?.[2]||'';
 return `<h3 class="appearance-heading">App detail</h3><div class="settings-card">
  <div class="segmented" role="group" aria-label="App detail">${buttons}</div>
  <div aria-live="polite" data-settings-note>${summary}
   ${!pending&&changed?'<small>Individual settings have been customised.</small>':''}
   ${pending?`<div class="row">${button('complexity-apply','Apply','primary')}${button('complexity-cancel','Cancel','secondary')}</div>`:''}</div></div>
  <h3 class="appearance-heading">Guidance</h3><div class="settings-group"><label class="field">Starting guide
  <select data-guide-choice>${setup.guidance.map(([id,label])=>`<option value="${id}" ${support===id?'selected':''}>${label}</option>`).join('')}</select></label>
  <p class="sheet-note" data-settings-note>${description}</p></div>`;

}
function compactSettingsBody(html){
 const template=document.createElement('template');
 template.innerHTML=html;
 const descriptions='.sheet-note,.small.muted,.setting-toggle small,.appearance-row>p,.appearance-row>div>p,.dashboard-module-title p';
 for(const note of template.content.querySelectorAll(descriptions)){
  if(note.closest('.settings-privacy-copy,.anatomy-reference,.notice,[role=alert]'))continue;
  if(note.matches('[role=status],[data-settings-note],[data-workspace-capacity],[data-anatomy-loading-status],.settings-no-results'))continue;
  if(!/^(No widgets selected|All available widgets|App \d)/.test(note.textContent.trim()))note.remove();
 }
 return template.innerHTML;
}
function settingsMarkup(){const p=prefs(),section=state.modal.section||'main';let content='';const headings={devices:'Devices & sessions','server-admin':'Server admin',subscriptions:'Plans & subscriptions','alpha-testers':window.WorkoutAccounts.title('real'),'demo-profiles':window.WorkoutNativeProfiles?'Local demo profiles':window.WorkoutAccounts.title('demo'),developer:'Flourish appearance','setup-launcher':'Setup Launcher',main:'Settings','core-features':'Core Features',privacy:'Privacy',accessibility:navLabels.accessibility,history:'History',exercises:'Exercises',groups:'Social Beta',goals:'Goals Alpha',features:'Features',style:navLabels.style,type:'Typography','app-icon':'App icon',about:'About & support',layout:navLabels.layout,display:navLabels.display,themes:'Themes',defaults:'General',tracking:navLabels.tracking,dashboard:'Edit dashboard',data:navLabels.data,'import-export':navLabels['import-export'],'import-source':window.WorkoutImportSources.get(state.modal.importSource)?.name||'Import source',install:'Add to Home Screen',...Object.fromEntries(settingsFeatures.map(f=>['feature-'+f[0],f[1]]))};
 if(section==='devices')content=devicesMarkup(state.modal);
 else if(state.modal.devicePanel){state.modal.devicePanel.controller?.abort();delete state.modal.devicePanel;}
 if(section==='server-admin')content=serverAdminMarkup(state.modal);
 else if(state.modal.serverPanel){state.modal.serverPanel.controller?.abort();delete state.modal.serverPanel;}
 if(section==='main')content=settingsIndex();
 if(section==='subscriptions')content=window.WorkoutSubscriptions.catalogue();
 if(section==='developer')content=window.WorkoutFlourishStudio.settingsMarkup();
 if(section==='alpha-testers'||section==='demo-profiles')content=section==='demo-profiles'&&window.WorkoutNativeProfiles?nativeProfilesMarkup():window.WorkoutAccounts.markup(section==='demo-profiles'?'demo':'real');
 if(section==='privacy')content=privacyMarkup();
 if(section==='setup-launcher')content=window.WorkoutOnboarding.launcherMarkup(state.modal);
 if(section==='data')content=appDataMarkup();
 else state.modal.syncProbe=null;
 if(section==='import-export')content=importExportMarkup();
 if(section==='import-source')content=window.WorkoutImportUI.sourceMarkup(state.modal.importSource);
 if(section==='install')content=installMarkup();
 const feature=settingsFeatures.find(([key])=>section==='feature-'+key);
 let openFeature='';
 if(feature){
  const [id,title,,description]=feature,label=title.replace(/ (Alpha|Beta)$/,''),on=id==='analytics'?readLocal('workout.analyticsBeta',false):p[id];
  content=`<div class="settings-group">${settingToggle(id,'Enable '+label,on,description)}</div>${on?'':'<p class="sheet-note" data-settings-note>Saved items and preferences are kept while this feature is off.</p>'}`;
  if(id!=='muscleMapping')content+='<h3 class="appearance-heading">Availability</h3>'+pluginLibraryMarkup(id,p);
  openFeature=button('settings-configure','Open '+label,'text-button full',`data-feature="${id}" ${on?'':'disabled'}`);
 }
 if(section==='feature-coreAnalytics')content+=button('analytics-manage','Manage analytics tools','secondary full');
 if(section==='feature-analytics')content+=`<h3 class="appearance-heading">Widgets</h3>${analyticsWidgetManager('advanced')}`;
 if(section==='feature-coreGoals')content+='<p class="sheet-note">Goals save on this device. Use Data &amp; sync → Groups &amp; goals backup to export or restore them. Add Goal progress from the Dashboard widget library for a summary.</p>';
 if(section==='feature-templates')content+=`<h3 class="appearance-heading">Display sections</h3><div class="settings-group">${settingToggle('visible.weekly','Show weekly plans',p.visible.weekly)}${settingToggle('visible.templates','Show My Templates',p.visible.templates)}</div><p class="sheet-note">Show either section, both, or hide both. Saved content is kept.</p><h3 class="appearance-heading">On opening Templates</h3><div class="settings-group">${settingToggle('weeklyExpanded','Expand weekly plans',p.weeklyExpanded)}${settingToggle('templatesExpanded','Expand My Templates',p.templatesExpanded)}</div><p class="sheet-note">On: expanded. Off: collapsed. These defaults apply when you enter Templates. You can still open or close either section while browsing.</p>${button('library-manage','Template & weekly-plan library','secondary full')}`;
 if(section==='features')content=featureList();
 if(section==='feature-anatomy')content+=`<h3 class="appearance-heading">Display and loading</h3><div class="settings-group anatomy-rule-settings"><label class="field">Display mode<select data-setting="anatomyRenderMode" aria-label="Anatomy display mode">${window.WorkoutAnatomySettings.renderModes.map(m=>`<option value="${m.id}" ${p.anatomyRenderMode===m.id?'selected':''} ${m.available?'':'disabled'}>${m.label}</option>`).join('')}</select></label><p class="sheet-note">Live model supports rotation, zoom and muscle selection. Snapshot views are planned for a future update.</p>${settingToggle('anatomyBackgroundLoad','Background loading',p.anatomyBackgroundLoad,'Prepare the live model after startup, even when its tab is closed. Pauses during interaction. Rendering starts when you open the viewer.',!p.anatomy||p.anatomyRenderMode!=='live')}<p class="sheet-note" data-anatomy-loading-status role="status">${esc(window.WorkoutAnatomy.loadingStatus())}</p></div>`;
 if(section==='feature-anatomy')content+=`<h3 class="appearance-heading">Muscle Explorer</h3><div class="settings-group">${settingToggle('anatomyAutoReveal','Auto-reveal selected muscle',p.anatomyAutoReveal)}<p class="sheet-note">When you select a muscle, find a clearer angle and fade obstructing surfaces. Visible muscles includes superficial muscles below the head and above the feet, including the neck. It uses straight front or back views and keeps surrounding anatomy opaque, showing only exposed muscle surfaces. Manual camera movement stays available.</p></div><h3 class="appearance-heading">Recent muscle work rules</h3><div class="settings-group anatomy-rule-settings"><label class="field">Display window (hours)<input type="number" min="1" max="336" step="1" inputmode="numeric" value="${p.anatomyRecoveryHours}" data-setting="anatomyRecoveryHours" aria-label="Recovery window in hours"></label><p class="sheet-note">Instructive beta: direct, indirect and involvement-only contributions start at 100%, 60% and 30% red intensity, then fade linearly to grey over this window. Each contribution keeps its own clock; the strongest remaining colour wins. These are display weights, not measured fatigue or proof of recovery.</p></div><h3 class="appearance-heading">Viewer mode order</h3><div class="settings-group" data-reorder-list="anatomy">${p.anatomyViewOrder.map((key,i)=>{const label=window.WorkoutAnatomySettings.views.find(v=>v[0]===key)[1];return `<div class="workspace-order-row" data-anatomy-order="${key}" data-reorder-key="${key}"><span>${label}</span><div class="row reorder-controls">${reorderHandle(label)}${iconButton('anatomy-tab-move','up','Move '+label+' up',`data-key="${key}" data-direction="-1" ${i===0?'disabled':''}`)}${iconButton('anatomy-tab-move','down','Move '+label+' down',`data-key="${key}" data-direction="1" ${i===p.anatomyViewOrder.length-1?'disabled':''}`)}</div></div>`;}).join('')}</div><p class="sheet-note">The first mode opens when you next open the viewer. Preferences save on this device.</p>`;
 if(section==='feature-anatomy')content+=window.WorkoutAnatomy.referenceMarkup();
 if(section==='feature-anatomy')content+=`<div class="settings-group"><h3>Model rendering</h3><label class="field">Lighting<input type="range" min="0.5" max="2" step="0.05" value="${p.anatomyLighting}" data-setting="anatomyLighting" aria-label="Model lighting"></label><label class="field">Rotation sensitivity<input type="range" min="0.3" max="2" step="0.1" value="${p.anatomySensitivity}" data-setting="anatomySensitivity" aria-label="Rotation sensitivity"></label><p class="sheet-note">Saved on this device. Touch rotation, pinch zoom and two-finger movement stay available.</p></div>`;

 if(section==='dashboard')content=dashboardEditorMarkup(p);
 if(section==='feature-coreDashboard')content+=dashboardEditorMarkup(p);
 if(section==='display')content=`<div class="settings-group">${row('style',navLabels.style,'edit')}${row('type','Typography','edit')}${row('app-icon','App icon','dumbbell')}${row('accessibility',navLabels.accessibility,'profile')}</div>`;
 if(section==='style'||section==='type')content=appearanceMarkup(p,section==='type');
 if(section==='app-icon')content=window.WorkoutAppIcons.markup(p.appIcon);
 if(section==='accessibility')content=accessibilityMarkup(p);
 if(['groups','goals'].includes(section))content=window.WorkoutGroupsUI.settingsContent(section);
 if(section==='about')content=appDataMarkup(true);
 if(section==='themes')content=appearanceThemes(p);
 if(section==='tracking')content=`<h3 class="appearance-heading">Measurement units</h3><div class="settings-group tracking-settings"><label class="field">${esc(navLabels.units)}<select data-setting="unitSystem"><option value="metric" ${p.unitSystem==='metric'?'selected':''}>Metric · kg / km</option><option value="imperial" ${p.unitSystem==='imperial'?'selected':''}>Imperial · lb / miles</option></select></label><p class="sheet-note">Applies to workout entry, history, plans and charts. Equipment markings keep their recorded units.</p></div><h3 class="appearance-heading">Set features</h3><div class="settings-group">${[['rpeEnabled','RPE'],['rirEnabled','RIR'],['warmupEnabled','Warm-up sets'],['dropEnabled','Drop sets'],['failureEnabled','Failure sets'],['advancedSetMeasures','Advanced set measures'],['supersetsEnabled','Supersets']].map(([key,label])=>settingToggle(key,label,p[key],key==='advancedSetMeasures'?'Tempo and execution focus':'')).join('')}</div><p class="sheet-note">Hide controls without deleting saved set details. Normal sets are always available.</p><h3 class="appearance-heading">Effort tracking</h3><div class="settings-group tracking-settings"><label class="field">Workout effort entry<select data-setting="effortEntry"><option value="logged" ${p.effortEntry==='logged'?'selected':''}>Logged effort</option><option value="target" ${p.effortEntry==='target'?'selected':''}>Target effort</option></select></label><p class="sheet-note">Workouts record how a set felt by default. Choose Target effort to plan new ratings instead. Templates always use targets. Existing ratings and targets keep their meaning.</p><label class="field">Default effort scale<select data-setting="effortScale" ${T.scales().length?'':'disabled'}>${T.scales().length?T.scales().map(scale=>`<option value="${scale}" ${T.scale(p.effortScale)===scale?'selected':''}>${scale.toUpperCase()} · ${scale==='rpe'?'Rating of perceived exertion':'Reps in reserve'}</option>`).join(''):'<option value="">Effort tracking off</option>'}</select></label><p class="sheet-note">Used for new ratings and targets. Existing ratings keep their recorded scale. Only enabled scales appear when editing a set.</p></div><h3 class="appearance-heading">Rest between sets</h3><div class="settings-group">${settingToggle('restTimer',navLabels['timer-enabled'],p.restTimer,'Start a countdown after a completed set. Manual timers are also available.')}${settingToggle('restSound',navLabels.sound,p.restSound,'Play a sound when the countdown finishes.',!p.restTimer)}</div><p class="sheet-note">Turning the timer off stops the current countdown. Each exercise keeps its saved rest duration.</p>`;
 if(section==='defaults')content=complexityMarkup(p,state.modal);
 if(section==='layout')content=`<h3 class="appearance-heading">App launch</h3><div class="settings-group"><label class="field">Starting tab<select data-setting="startTab">${navigationTabs.map(([key,,label])=>{const available=bottomTabs().some(([id])=>id===key);return `<option value="${key}" ${p.startTab===key?'selected':''} ${available?'':'disabled'}>${key==='start'&&window.WorkoutSetupApplication.focused(p)?'Today':label}${available?'':' (disabled)'}</option>`;}).join('')}</select></label></div><p class="sheet-note">Choose which bottom tab opens on a fresh app launch. Returning to an already open app keeps your current screen. Saved on this device.</p>${['history','exercises','axo'].includes(p.startTab)&&!p[p.startTab+'Enabled']?`<p class="small muted" role="status" data-settings-note>${p.startTab==='history'?'History':p.startTab==='axo'?'Axo':'Exercises'} is hidden. Training will open until you show that tab again or choose another starting tab.</p>`:''}${p.startTab==='groups'&&!window.WorkoutGroupsUI.enabled()?'<p class="sheet-note">Social is off. Training will open until you enable Social again or choose another starting tab.</p>':''}<h3 class="appearance-heading">Visible tabs</h3><div class="settings-group">
 ${settingToggle('historyEnabled','History',p.historyEnabled,'Completed workouts stay saved and available from Profile.')}
 ${settingToggle('axoEnabled',navLabels['show-axo'],p.axoEnabled,'Get help with app controls and workout metrics.')}
 ${settingToggle('exercisesEnabled','Exercises',p.exercisesEnabled,'Your exercise library stays available when logging.')}
 ${window.WorkoutGroupsUI.tabToggle()}</div>
 <h3 class="appearance-heading">Active workout</h3><div class="settings-group"><div class="field"><label for="resume-layout">Resume workout control</label><select id="resume-layout" data-setting="resumeLayout"><option value="pill" ${p.resumeLayout!=='bar'?'selected':''}>Floating pill</option><option value="bar" ${p.resumeLayout==='bar'?'selected':''}>Slim bottom bar</option></select></div></div>${interfaceMarkup(p)}<div class="settings-group">${row('dashboard','Dashboard layout','dashboard')}</div>`;
 content+=openFeature;
 const reset={style:'visual style',type:'typography',accessibility:'accessibility','app-icon':'app icon',tracking:'workout settings',layout:'navigation and layout'}[section];
 if(reset)content+=button('settings-reset','Reset '+reset+' to defaults','text-button settings-reset');
 const from=state.modal.sectionTrail?.at(-1);
 const back=section==='main'?'':button('settings-back',icon('back'),'icon-button settings-back',`aria-label="${['alpha-testers','demo-profiles'].includes(section)&&window.WorkoutAccounts.hasSelection()?'Back to '+(section==='alpha-testers'?'Alpha testers':'Demo profiles'):from?.to===section?'Back to '+esc(headings[from.from]||'Settings'):section==='import-source'?'Back to Import data':state.modal.libraryBrowserEntry?'Back to library':state.modal.privacyDataEntry?'Back to Privacy':section==='privacy'&&state.modal.privacyEntry?(state.modal.privacyOrigin==='profile'?'Back to Profile':'Back'):state.modal.dashboardEditor?'Back to Edit dashboard':section==='dashboard'?(state.modal.dashboardReturn==='home'?'Back to dashboard':'Back to Appearance'):section==='themes'?'Back to Appearance':section==='install'?'Back to Data & sync':'Back to Settings'}"`);
 return window.WorkoutUI.sheet({title:headings[section]||'Settings',body:compactSettingsBody(content),headerLeft:back,variant:'settings',className:'settings-page'+(['alpha-testers','demo-profiles'].includes(section)?' alpha-settings-page':'')});
}
function resetSettings(section){const p=prefs(),defaults=clone(settingDefaults);if(section==='app-icon')p.appIcon='original';if(section==='history')p.historyEnabled=true;if(section==='exercises')p.exercisesEnabled=true;if(section==='features'){p.dashboardLibrary=window.WorkoutDashboard.libraryPreferences();p.coreGoals=true;p.adaptiveTemplates=false;p.coreAnalytics=false;p.templates=true;p.programming=true;p.anatomy=true;p.muscleMapping=false;writeLocal('workout.analyticsBeta',false);if(state.tab==='analytics')state.tab='start';}if(section==='type')p.font=defaults.font;if(section==='style')for(const k of ['scheme','theme','accent','flourishLevel'])p[k]=defaults[k];if(section==='layout'){p.startTab=defaults.startTab;p.historyEnabled=p.exercisesEnabled=p.axoEnabled=true;localStorage.setItem('workout.groups.enabled','true');state.dashboardFeature=false;for(const k of ['density','resumeLayout','previews','setupSummary','bottomTabOrder','hiddenWorkspaces','workspaceStart','workspaceOrder','order','visible','weeklyExpanded','templatesExpanded'])p[k]=defaults[k];state.templatesExpanded=p.templatesExpanded;window.WorkoutWeeklyUI?.setExpanded(p.weeklyExpanded);}if(section==='display')for(const k of ['scheme','theme','accent','font','flourishLevel'])p[k]=defaults[k];if(section==='accessibility')for(const k of ['textSize','increaseContrast','motion'])p[k]=defaults[k];if(section==='defaults')p.startTab='start';if(section==='tracking'){Object.assign(p,T.defaults);writeLocal('workout.sound',true);writeLocal('workout.effortScale','rpe');}savePrefs(p);}
document.addEventListener('basic-analytics-change',()=>{render();if(['profile-widget-details','dashboard-widget-detail'].includes(state.modal?.type))renderModal();});
document.addEventListener('change',event=>{const el=event.target;if(el.hasAttribute('data-guide-choice')){
 const p=prefs();if(window.WorkoutSetupApplication.guidance.some(([id])=>id===el.value)&&savePrefs({...p,guidance:el.value,guideDismissed:false})){render();renderModal();$('[data-guide-choice]')?.focus({preventScroll:true});}return;
 }if(el.dataset.widgetVisible){const p=prefs(),source=el.dataset.widgetSource,id=el.dataset.widgetVisible,list=p.analyticsWidgets[source];if(!list||!window.WorkoutDashboard.widgets(source).some(w=>w.id===id))return;p.analyticsWidgets[source]=el.checked?[...new Set([...list,id])]:list.filter(v=>v!==id);savePrefs(p);refreshWidgetControls();return;}const key=el.dataset.setting;if(!key)return;if(key==='flourishLevel'){if(!setFlourishLevel(el.value))el.value=prefs().flourishLevel;return;}if(Object.hasOwn(window.WorkoutAppearance.themes[prefs().theme].locks||{},key))return;if(key==='accent'){saveAccent(el.value);return;}if(key==='anatomyRecoveryHours'&&!el.reportValidity())return;const p=prefs(),value=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;if(key==='anatomyRecoveryHours'&&value===p.anatomyRecoveryHours)return;if(key==='analytics'){writeLocal('workout.analyticsBeta',value);if(!value&&state.tab==='analytics')state.tab='start';}else if(key==='sound'){p.restSound=value;writeLocal('workout.sound',value);}else if(key.startsWith('dashboardLibrary.')&&Object.hasOwn(window.WorkoutDashboard.libraryDefaults,key.slice(17)))p.dashboardLibrary[key.slice(17)]=value;else if(key.startsWith('visible.'))p.visible[key.slice(8)]=value;else if(key in settingDefaults)p[key]=value;else return;if(!savePrefs(p)){if(key==='resumeLayout')el.value=prefs().resumeLayout==='bar'?'bar':'pill';if(key==='syncEnabled')el.checked=prefs().syncEnabled;return;}if(key==='restTimer'&&!value){timer=null;writeLocal('workout.rest',null);}if(key==='syncEnabled'){const panel=$('[data-sync-center]');if(panel){state.modal.syncProbe=null;panel.innerHTML=syncCenterMarkup();$('[data-action="sync-check"]').disabled=!!state.store.syncing;}updateSync();updateEditorSaveState();const area=$('[data-sync-settings-status]');if(area)area.textContent=syncDescription();const syncRow=$('.settings-page [data-action="sync-now"]');if(syncRow)syncRow.hidden=!value;const connectRow=$('[data-action="sync-connect"]');if(connectRow)connectRow.hidden=!value;if(window.WorkoutNative?.syncConfigured?.()){if(value)store.sync();window.dispatchEvent(new Event('workout-linked'));}const previewNote=$('[data-sync-preview-note]');if(previewNote)previewNote.hidden=!value;const errorRow=$('[data-sync-settings-error]');if(errorRow)errorRow.hidden=!(state.store?.saveError||(value&&state.store?.error));return;}if((key==='restSound'||key==='sound')&&value)prepareAudio();if(key==='weeklyExpanded')window.WorkoutWeeklyUI?.setExpanded(value);if(key==='templatesExpanded')state.templatesExpanded=value;render();const scroll=$('.settings-page .sheet-content')?.scrollTop||0;renderModal();if($('.settings-page .sheet-content'))$('.settings-page .sheet-content').scrollTop=scroll;});
document.addEventListener('change',event=>{const key=event.target.dataset.workspaceVisible;if(!key)return;const p=prefs(),selected=workspaceFeatures().filter(f=>f.enabled);if(event.target.checked&&selected.length>=workspaceCapacity()){event.target.checked=false;toast(`Choose up to ${workspaceCapacity()} tabs on this screen.`);return;}if(!event.target.checked&&selected.length===1){event.target.checked=true;toast('Keep at least one Training screen selected.');return;}p.hiddenWorkspaces=event.target.checked?p.hiddenWorkspaces.filter(k=>k!==key):[...new Set([...p.hiddenWorkspaces,key])];if(p.hiddenWorkspaces.includes(p.workspaceStart))p.workspaceStart='first';savePrefs(p);render();renderModal();});
window.addEventListener('resize',()=>{if(state.modal?.type==='settings')$$('[data-workspace-capacity]').forEach(el=>{el.outerHTML=workspaceCapacityMarkup();});});
function saveAccent(value){if(!/^#[a-f\d]{6}$/i.test(value))return;const p=prefs();if(window.WorkoutAppearance.themes[p.theme].locks?.accent)return;p.accent=value;savePrefs(p);applyDisplaySettings();}
document.addEventListener('input',event=>{if(event.target.dataset.setting==='accent')saveAccent(event.target.value);});
// Store the choice in the click turn, before a sync-driven rerender can replace
// the details node and discard its asynchronously delivered toggle event.
document.addEventListener('click',event=>{const summary=event.target.closest('.home-template-section>summary');if(!summary||event.target.closest('button'))return;event.preventDefault();const details=summary.parentElement;details.open=!details.open;if(state.modal?.type==='quick-templates')state.modal.templatesExpanded=details.open;else state.templatesExpanded=details.open;});
document.addEventListener('toggle',event=>{if(event.target.isConnected&&event.target.matches?.('.home-template-section')){if(event.target.closest('.template-chooser')&&state.modal?.type==='quick-templates')state.modal.templatesExpanded=event.target.open;else state.templatesExpanded=event.target.open;}if(event.target.isConnected&&event.target.matches?.('.exrecords-setups')&&state.modal?.type==='detail')state.modal.recordsSetupsOpen=event.target.open;},true);

const all = kind => (state.store?.[kind] || []).filter(e=>kind!=='templates'||!e.adaptive);
const active = () => all('sessions').find(s => s.status === 'active');
window.WorkoutAskAxo.init({
 openGuideDestination:async value=>{
   if(value==='dashboard')return openGoalDashboard();
   if(value==='history'&&prefs().historyEnabled)return switchTab('history');
   if(['layout','tracking','style','accessibility'].includes(value))
     openModal({type:'settings',section:value,restoreSelector:'[data-kind=guide-open]'});
 },
 data:()=>state.store, icon, esc, toast, mainHeaderActions
});
const entityById = (kind, entityId) => all(kind === 'exercise' ? 'exercises' : kind === 'template' ? 'templates' : 'sessions').find(e => e.id === entityId);
const exercises = () => all('exercises').filter(e => !e.archived);
const exerciseName = e => window.WorkoutExerciseIdentity?.displayName(e) || e?.name || '';
const sessions = () => all('sessions').filter(s => s.status === 'completed').sort((a,b) => b.started_at.localeCompare(a.started_at));
function duration(seconds) { const s = Math.max(0, Math.floor(seconds || 0)); return s >= 3600 ? `${Math.floor(s/3600)}:${String(Math.floor(s/60)%60).padStart(2,'0')}:${String(s%60).padStart(2,'0')}` : `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`; }
function elapsed(s) { return Math.max(0, (new Date(s.ended_at || Date.now()) - new Date(s.started_at))/1000); }
function dateLabel(d, long=false) { return new Date(d).toLocaleDateString(undefined, long ? {weekday:'long',month:'long',day:'numeric',year:'numeric'} : {weekday:'short',month:'short',day:'numeric'}); }
function sessionStats(s) { const sets = s.exercises.flatMap(e => e.sets).filter(v => v.completed && v.type !== 'warmup'); return {sets:sets.length, volume:sets.reduce((n,v) => n + num(v.weight)*num(v.reps),0), uncertainVolume:s.exercises.some(e=>e.import_source&&(!e.import_source.comparison||e.sets.some(v=>v.import_source?.uncertain))), exercises:s.exercises.filter(e=>e.sets.some(v=>v.completed)).length}; }
function toast(msg) { const el=$('#toast'); el.textContent=msg; el.classList.add('visible'); clearTimeout(toastTimeout); toastTimeout=setTimeout(()=>el.classList.remove('visible'),3500); }
function focusSnapshot() { const el=document.activeElement; if (!el || !el.matches('input,textarea,select')) return null; return {key:el.dataset.focus || el.id, start:el.selectionStart,end:el.selectionEnd}; }
function restoreFocus(snap) { if (!snap?.key) return; const el=$$('[data-focus], [id]').find(e => e.dataset.focus===snap.key || e.id===snap.key); if (!el) return; el.focus({preventScroll:true}); try { el.setSelectionRange(snap.start,snap.end); } catch {} }
window.addEventListener('workout-linked',()=>{if(state.modal)state.modal.syncProbe=null;updateSync();if(state.modal)renderModal();});
function syncUiEnabled() { return !window.WorkoutNative || prefs().syncEnabled; }
function protectionWarning(){
 const s=state.store;
 if(!syncUiEnabled()||!s||window.WorkoutNative&&!window.WorkoutNative.syncConfigured?.())return '';
 return s.divergent?.length?'Review workout differences':s.protectionAlert||'';
}
function syncDescription() {
 const s=state.store;if(!s)return 'Opening…';
 if(s.saveError)return 'Not saved · '+s.saveError;
 if(s.conflict)return 'A change needs your review';
 if(!syncUiEnabled())return 'Saved on this phone';
 if(s.error&&s.pending)return `Saved on phone · ${s.pending} waiting to sync`;
 if(s.syncing)return s.pending?'Saved on phone · Syncing…':'Checking for updates…';
 if(s.pending)return `Saved on phone · ${s.pending} waiting to sync`;
 if(window.WorkoutNative&&!window.WorkoutNative.syncConfigured?.())return 'Saved on this phone';
 if(!s.online)return 'Offline · Saved on this phone';
 if(s.error)return 'Server unavailable · Using saved data';return protectionWarning()||'Synced';
}
function syncNeedsAttention() { const s=state.store;return !!(protectionWarning()||s?.saveError||s?.conflict||(syncUiEnabled()&&(s?.pending||s?.error||(!s?.online&&(!window.WorkoutNative||window.WorkoutNative.syncConfigured?.()))))); }
function syncMarkup() { return button('sync-options',`${icon(state.store?.online?'cloud':'offline')}<span>${esc(syncDescription())}</span>`,'sync-line'+(state.store?.conflict||protectionWarning()?' problem':''),`data-sync-line ${syncNeedsAttention()?'':'hidden'}`); }
function profileIndicator() { return iconButton('profile-open','profile','Profile'); }
function mainHeaderActions() {
 if(window.WorkoutSetupApplication.focused(prefs())){
  if(['history','axo'].includes(state.tab))return '';
  if(state.tab==='start')return iconButton('settings','settings','Settings');
 }
 return `${profileIndicator()}${iconButton('settings','settings','Settings')}`; }
function updateSync() {
 const summary=$('[data-sync-settings-status]');
 if(summary)summary.textContent=syncCenterStatus();
 const warning=$('[data-sync-settings-error]');
 if(warning){
  warning.textContent=state.store?.error||'';
  warning.hidden=!!state.store?.saveError||!syncUiEnabled()||!state.store?.error;
 }
 $$('[data-sync-line]').forEach(el=>{el.innerHTML=`${icon(state.store?.online?'cloud':'offline')}<span>${esc(syncDescription())}</span>`;el.hidden=!syncNeedsAttention();el.classList.toggle('problem',!!(state.store?.conflict||protectionWarning()));});
 $$('[data-sync-icon]').forEach(el=>{el.innerHTML=icon(state.store?.online?'cloud':'offline');el.setAttribute('aria-label',syncDescription());el.setAttribute('title',syncDescription());el.classList.toggle('attention',syncNeedsAttention());});
}
let editorOrigin=null;
const modalOrigins=new Map();
function discardModalOrigins(){for(const origin of modalOrigins.values())for(const viewer of origin.content.querySelectorAll('#anatomy-root,.anatomy-root'))window.WorkoutAnatomy?.close(viewer);modalOrigins.clear();}
function mainMarkup(){return `<main ${bottomTabs().some(([key])=>key===state.tab)?'data-tab-swipe':''} class="screen ${state.tab==='start'?'training-screen':state.tab==='history'?'history-screen':state.tab==='axo'?'ask-screen':''} ${active()?'has-active':''} ${state.tab==='start'&&window.WorkoutPlanningUI?.getView()==='home'?'workout-landing':''}">${state.tab==='start'?renderStart():state.tab==='history'?renderHistory():state.tab==='axo'?window.WorkoutAskAxo.render():state.tab==='groups'?`${window.WorkoutGroupsUI.header()||topBar('Social Beta','groups-new')}${window.WorkoutGroupsUI.render()}`:state.tab==='goals'?goalManagerMarkup():state.tab==='profile'?`${window.WorkoutProfileUI.toolbar()}${syncMarkup()}${window.WorkoutProfileUI.render()}`:state.tab==='analytics'?`${topBar('Advanced Analytics Alpha')}${syncMarkup()}${advancedAnalytics()}`:renderExercises()}</main>`;}
let tabRenderPending=false;
let storeRenderTimer=null;
function refreshStoreScreen(){
 clearTimeout(storeRenderTimer);storeRenderTimer=null;
 // Sync may finish while a pointer owns a sheet or page. Do not reset that
 // gesture or its save/dismiss callback just to repaint background content.
 if(window.WorkoutGestures?.busy()||window.WorkoutMotion?.sheetBusy()){storeRenderTimer=setTimeout(refreshStoreScreen,80);return;}
 if(state.editor||document.activeElement?.matches('input,textarea,select')){updateSync();return;}
 render();refreshLiveDashboardDetail();
}

function render(prepared=null) {
 if(window.WorkoutMotion?.tabBusy()){tabRenderPending=true;return;}
 window.WorkoutMotion?.cancelDashboardEdit();
 window.WorkoutGestures?.reset();
 setKeypad?.close({immediate:true});const workoutScroll=$('.active-workout')?.scrollTop||0;
 const returning=!state.editor&&editorOrigin;
 if(returning){window.WorkoutGestures.restore(returning,$('#app'));editorOrigin=null;}
 if(state.tab!=='history')state.profileHistory=false;
 if(state.tab==='history'&&!prefs().historyEnabled&&!state.profileHistory||state.tab==='exercises'&&!prefs().exercisesEnabled)state.tab='start';
 if(state.tab==='discover'||(state.tab==='axo'&&!prefs().axoEnabled))state.tab='start';
 // Dashboard editing lasts only for this visit, including across both navigation bars.
 if(state.tab!=='start'||state.editor||window.WorkoutPlanningUI?.getView()!=='dashboard')state.dashboardEditing=false;
 if(state.tab!=='start'||state.editor||analyticsSource()!==state.analyticsEditing)state.analyticsEditing='';
 if(state.tab!=='groups'||state.editor)window.WorkoutGroupsUI?.resetDescription();
 // A new visit reapplies opening preferences; same-screen refreshes and child
 // editors/details preserve the user's temporary expansion choices.
 const inTemplates=state.tab==='start'&&['templates','weekly'].includes(window.WorkoutPlanningUI?.getView());
 if(inTemplates&&!state.templatesVisit){const p=prefs();state.templatesExpanded=p.templatesExpanded;window.WorkoutWeeklyUI?.setExpanded(p.weeklyExpanded);}
 state.templatesVisit=inTemplates;
 const retainedFixed=editorOrigin?.retainFixed?editorOrigin.fixed.map(item=>item.node):[];
 const retainedResume=$('#app>.active-bar');
 const retainedNav=$('#app>.bottom-nav'),retainedHeaderActions=$('#app>.screen>.page-top>.header-actions');
 applyDisplaySettings();const snap=focusSnapshot(),viewerIds=['anatomy-workspace-root',...window.WorkoutDashboard.modules.filter(m=>m.anatomyMode).map(anatomyWidgetRootId)],previousViewers=new Map(viewerIds.map(id=>[id,prepared?null:document.getElementById(id)]));
 // Build before detaching the current screen: chart dialogs consult its context.
 const main=state.editor||prepared?'':mainMarkup();
 const next=document.createElement('template');next.innerHTML=state.editor?renderEditor():renderBottom();
 const nextNav=next.content.querySelector('.bottom-nav');
 let nav=retainedNav;
 if(nav&&nextNav&&[...nav.querySelectorAll('[data-tab]')].map(e=>e.dataset.tab).join() === [...nextNav.querySelectorAll('[data-tab]')].map(e=>e.dataset.tab).join()){
  for(const item of nav.querySelectorAll('[data-tab]')){const selected=item.dataset.tab===state.tab;item.classList.toggle('selected',selected);item.setAttribute('aria-current',selected?'page':'false');}
  nextNav.remove();
 }else if(!retainedFixed.includes(nav))nav=null;
 const nextResume=next.content.querySelector('.active-bar');
 const reuseResume=retainedResume&&nextResume&&retainedResume.className===nextResume.className&&retainedResume.querySelector('[data-elapsed]')?.dataset.elapsed===nextResume.querySelector('[data-elapsed]')?.dataset.elapsed;
 if(reuseResume){retainedResume.setAttribute('aria-label',nextResume.getAttribute('aria-label'));nextResume.remove();}
 const keepResume=reuseResume||retainedFixed.includes(retainedResume);
 // Keep the actual fixed bar attached: removing/reinserting it can drop its
 // compositor layer for a frame on a mobile browser.
 for(const child of [...$('#app').childNodes])if(child!==nav&&child!==prepared&&child!==editorOrigin?.placeholder&&!(keepResume&&child===retainedResume)&&!retainedFixed.includes(child))child.remove();
 if(!state.editor){if(prepared){if(prepared.parentNode!==$('#app'))$('#app').prepend(prepared);}else $('#app').insertAdjacentHTML('afterbegin',main);}
 if(nav)nav.before(next.content);else $('#app').append(next.content);
 // Keep the common controls through both tab commits and background refreshes.
 const headerActions=$('#app>.screen>.page-top>.header-actions'),commonActions=node=>node?.children.length===2&&node.children[0].dataset.action==='profile-open'&&node.children[1].dataset.action==='settings';
 if(headerActions!==retainedHeaderActions&&commonActions(headerActions)&&commonActions(retainedHeaderActions))headerActions.replaceWith(retainedHeaderActions);
 window.WorkoutGroupsUI?.syncSocialUnderline();

 // Preserve live canvases across refreshes; dispose viewers whose placement disappeared.
 for(const id of viewerIds){const previous=previousViewers.get(id),placeholder=document.getElementById(id);if(previous&&placeholder){placeholder.replaceWith(previous);if(returning&&previous.dataset.state!=='ready')mountAnatomy(previous);}else if(previous)window.WorkoutAnatomy?.close(previous);else if(placeholder)mountAnatomy(placeholder);}
 const activeSheet=state.editor?.kind==='session'&&state.editor.entity.status==='active';
 document.body.classList.toggle('workout-sheet-open',!!activeSheet);
 if(activeSheet){window.WorkoutGestures.show(editorOrigin,'workout');$('.active-workout').scrollTop=workoutScroll;window.WorkoutMotion.enter($('.active-workout'),state.editor.entity.id,'workout-sheet');}
 else window.WorkoutMotion.reset('workout-sheet');
 window.WorkoutPlanningUI?.layoutNav();restoreFocus(snap); updateTimers();window.WorkoutMotion?.[returning||prepared?'settle':'enter']($('#app .screen:not(.active-workout)'),state.editor?`editor:${state.editor.kind}:${state.editor.entity.id}:${state.editor.readonly}`:`tab:${state.tab}:${state.tab==='start'?window.WorkoutPlanningUI?.getMotionKey?.()||'templates':''}`);window.WorkoutMotion?.bindHeader($('#app .screen>.page-top'));arrangeAnalytics();bindDashboardCharts();window.WorkoutProfileWidgets.layoutControls();window.WorkoutWidgetEditor.syncCharts();window.WorkoutFlourishStudio.sync();window.WorkoutFriendPresence?.changed();if(returning)window.scrollTo({top:returning.scroll,behavior:'instant'});
 window.WorkoutGroupsUI?.syncSocialContent();
 window.WorkoutActivityFeed?.bind();window.WorkoutAskAxo.mounted();
}
let tabRequest=0,tabFrame=0,pendingTab=null;
function cancelPendingTab(){
 if(tabFrame)cancelAnimationFrame(tabFrame);tabFrame=0;
 const pending=pendingTab;pendingTab=null;pending?.resolve();
}
function scheduleTab(tab,request,from){
 cancelPendingTab();
 return new Promise((resolve,reject)=>{
  pendingTab={resolve};
  tabFrame=requestAnimationFrame(()=>{
   tabFrame=0;pendingTab=null;
   try{
    if(request!==tabRequest||state.tab!==from||state.editor||state.modal||document.body.classList.contains('modal-open'))return resolve();
    window.WorkoutMotion.cancelTab();window.WorkoutGroupsUI?.cancelSocialContent();
    const incoming=tabScreen(tab),outgoing=$('#app>.screen');
    commitTab(tab,incoming,outgoing);window.scrollTo({top:0,behavior:'instant'});resolve();
   }catch(error){reject(error);}
  });
 });
}
function tabScreen(tab,boundary=false){
 const previous={tab:state.tab,dashboardEditing:state.dashboardEditing,dashboardFeature:state.dashboardFeature};
 let node;
 try{
  if(boundary){node=document.createElement('main');node.className='screen tab-boundary';}else{
   state.tab=tab;state.dashboardEditing=false;if(tab==='start')state.dashboardFeature=false;
   const template=document.createElement('template');template.innerHTML=mainMarkup();node=template.content.firstElementChild;
  }
 }finally{Object.assign(state,previous);}
 return node;
}
function commitTab(tab,incoming,outgoing){
 for(const viewer of outgoing.querySelectorAll('#anatomy-root,.anatomy-root,.dashboard-anatomy-root,#anatomy-workspace-root'))window.WorkoutAnatomy?.close(viewer);
 state.tab=tab;if(tab==='start')state.dashboardFeature=false;
 render(incoming);
}
function prepareTab(tab,edgeDirection=0){
 const tabs=bottomTabs().map(([key])=>key),from=tabs.indexOf(state.tab),to=tabs.indexOf(tab),boundary=tab==null&&from>=0&&[-1,1].includes(edgeDirection)&&!tabs[from+edgeDirection],key=boundary?'boundary:'+edgeDirection:tab;
 if((to<0&&!boundary)||from===to||state.editor||state.modal||document.body.classList.contains('modal-open'))return null;
 window.WorkoutGroupsUI?.cancelSocialContent();
 const existing=window.WorkoutMotion.tabState();if(existing?.key===key)return window.WorkoutMotion.holdTab();
 window.WorkoutMotion.cancelTab();
 return window.WorkoutMotion.beginTab({key,node:tabScreen(tab,boundary),boundary,direction:boundary?edgeDirection:from<0?1:Math.sign(to-from),prepare:prepareTabLayout,commit:(incoming,outgoing)=>commitTab(tab,incoming,outgoing),finished:()=>{if(tabRenderPending){tabRenderPending=false;render();refreshLiveDashboardDetail();}}});
}
async function switchTab(tab,interactive=false,velocity=0){
 const request=++tabRequest;cancelPendingTab();
 const tabs=bottomTabs().map(([key])=>key);
 if(!tabs.includes(tab)||state.editor||state.modal||document.body.classList.contains('modal-open'))return;
 if(state.tab===tab){if(interactive)await window.WorkoutMotion.endTab(false);else window.WorkoutMotion.cancelTab();return;}
 let allowed;try{allowed=await window.WorkoutPlanningUI?.beforeLeave?.();}catch(error){if(request===tabRequest){await window.WorkoutMotion.endTab(false);toast(error.message||'Could not save. Your local data has been kept.');}return;}
 if(allowed===false||request!==tabRequest){if(request===tabRequest)await window.WorkoutMotion.endTab(false);return;}
 if(state.editor||state.modal||document.body.classList.contains('modal-open'))return;
 if(interactive&&window.WorkoutMotion.tabState()?.key!==tab)return;
 if(!interactive){
  // Coalesce input arriving before the next paint; never build superseded pages.
  await scheduleTab(tab,request,state.tab);return;
 }
 await window.WorkoutMotion.endTab(true,velocity);
}
// Main-tab swipes preserve the selected Social section; its title tabs use taps.
function swipeNavigation(){
 if(state.editor||state.modal||document.body.classList.contains('modal-open'))return null;
 if(state.tab==='profile')return {tabs:['profile-back','profile'],current:'profile',backOnly:true};
 return {tabs:bottomTabs().map(([key])=>key),current:state.tab};
}
async function navigateSwipe(key,interactive,velocity){
 return key==='profile-back'?navigateProfile(true,interactive):switchTab(key,interactive,velocity);
}
function prepareSwipe(key,direction){
 ++tabRequest;cancelPendingTab();
 if(state.tab==='profile')return key==='profile-back'?prepareProfile(true):null;
 return prepareTab(key,direction);
}
// Profile is a child of the current main section, with its own push/back route.
function prepareProfile(back=false){
 if(state.editor||state.modal||document.body.classList.contains('modal-open')||back!==(state.tab==='profile'))return null;
 const previous={tab:state.tab,profileHistory:state.profileHistory},origin=state.profileReturn;
 const tab=back?(origin?.tab||'start'):'profile',key=back?'profile-back':'profile-open';
 let node;
 try{
  state.tab=tab;if(back)state.profileHistory=!!origin?.history;
  const template=document.createElement('template');template.innerHTML=mainMarkup();node=template.content.firstElementChild;
 }finally{Object.assign(state,previous);}
 const returnTo={tab:state.tab,scroll:window.scrollY,history:!!state.profileHistory};
 return window.WorkoutMotion.beginTab({key,node,navigation:'profile',direction:back?-1:1,destinationScroll:back?(origin?.scroll||0):0,prepare:prepareTabLayout,commit:(incoming,outgoing)=>{
  for(const viewer of outgoing.querySelectorAll('#anatomy-root,.anatomy-root,.dashboard-anatomy-root,#anatomy-workspace-root'))window.WorkoutAnatomy?.close(viewer);
  if(back)state.profileHistory=!!origin?.history;
  else{state.profileReturn=returnTo;window.WorkoutGroupsUI.resetProfileGoals();}
  state.tab=tab;render(incoming);
  $('#app [data-action="'+(back?'profile-open':'profile-back')+'"]')?.focus({preventScroll:true});
 },finished:()=>{if(tabRenderPending){tabRenderPending=false;render();refreshLiveDashboardDetail();}}});
}
async function navigateProfile(back=false,interactive=false){
 if(state.editor||state.modal||document.body.classList.contains('modal-open'))return;
 if(interactive){
  if(window.WorkoutMotion.tabState()?.key!=='profile-back')return;
  // Use the same save/failure guard as the Back button before leaving a draft.
  if(window.WorkoutProfileUI.handleAction('profile-back',{})){await window.WorkoutMotion.endTab(false);return;}
 }else{
  if(window.WorkoutMotion.tabBusy())return;
  if(!back&&await window.WorkoutPlanningUI?.beforeLeave?.()===false)return;
  if(!prepareProfile(back))return;
 }
 await window.WorkoutMotion.endTab(true);
}
function renderBottom() {
 const a=active();
 const elapsedMarkup=a?`<span id="active-workout-elapsed"><span class="sr-only">Elapsed time </span><span class="elapsed" data-elapsed="${esc(a.id)}">${duration(elapsed(a))}</span></span>`:'';
 const docked=document.body.dataset.resumeLayout==='bar';
 const content=docked?`<strong>Resume workout</strong>${elapsedMarkup}${icon('chevron')}`:`<strong>Resume</strong>${elapsedMarkup}`;
 const resume=a?button('resume',content,docked?'active-bar resume-dock':'active-bar',`aria-label="Resume workout: ${esc(window.WorkoutTogether.title(a))}" aria-describedby="active-workout-elapsed"`):'';
 return `${resume}<nav class="bottom-nav" aria-label="Main navigation">${bottomTabs().map(([key,im,label])=>button('tab',`<span class="nav-icon" aria-hidden="true">${navIcon(im)}<span class="nav-highlight">${navIcon(im)}</span></span><span class="nav-label">${label}</span>`,'nav-item'+(state.tab===key?' selected':''),`data-tab="${key}" aria-current="${state.tab===key?'page':'false'}"`)).join('')}</nav>`;
}
// Replace corner content controls without changing header or widget geometry.
const clearDashboardCorner=card=>window.WorkoutWidgetEditor.clear(card);
const pinDashboardControls=card=>window.WorkoutWidgetEditor.pin(card);
document.addEventListener('scroll',event=>{if(event.target.matches?.('#app .dashboard-modules>.dashboard-module'))pinDashboardControls(event.target.closest('.dashboard-modules>.dashboard-module'));},{capture:true,passive:true});
// Reflow charts within fixed, user-selected widget sizes.
let dashboardChartObserver=null,dashboardChartFrame=0,dashboardChartRefs=null;
function updateDashboardCharts(){
 const refs=dashboardChartRefs;if(!refs?.grid.isConnected)return;
 if(document.activeElement?.matches('input,textarea,select')||window.visualViewport?.scale>1)return;
 layoutDashboardCharts(refs);
}
function fitWidgetGrid(grid,nav){
 const screen=grid.closest('.screen');if(!screen)return;
 const portrait=window.matchMedia('(max-width:760px) and (orientation:portrait)').matches;
 const style=getComputedStyle(grid),singleColumn=style.gridTemplateColumns.trim().split(/\s+/).length===1;
 let heights=window.WorkoutDashboard.sizeHeights;
 if(portrait&&singleColumn){
  // Subtract the screen origin to cancel document/layer scrolling and entry motion.
  // The fixed navigation's rendered top includes the real device safe area.
  const top=grid.getBoundingClientRect().top-screen.getBoundingClientRect().top;
  const available=nav.getBoundingClientRect().top-top;
  heights=window.WorkoutDashboard.fitHeights(available,parseFloat(style.rowGap));
 }
 for(const [size,height] of Object.entries(heights)){
  const name='--dashboard-'+size+'-height',value=height.toFixed(6)+'px';
  if(grid.style.getPropertyValue(name)!==value)grid.style.setProperty(name,value);
 }

}
function layoutDashboardCharts({grid,nav}){
 fitWidgetGrid(grid,nav);
 if(grid.matches('.profile-widget-grid'))window.WorkoutProfileWidgets.layoutControls(grid);
 for(const card of grid.querySelectorAll(':scope>.dashboard-module'))pinDashboardControls(card);
 window.WorkoutCoreAnalytics.layoutWeeklyCharts(grid);
 // Radar labels stay readable within the assigned large card, wherever it is placed.
 for(const module of grid.querySelectorAll(':scope>[data-dashboard-module="muscle-distribution"],:scope>[data-analytics-widget-id="muscle-distribution"]')){
  const card=module.querySelector(':scope>.basic-main'),chart=card?.querySelector('.basic-radar');if(!chart)continue;
  const style=getComputedStyle(module),inset=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom);
  const height=Math.floor(Math.max(180,Math.min(360,module.clientHeight-inset-(card.getBoundingClientRect().height-chart.getBoundingClientRect().height))));
  if(chart.style.maxHeight!==height+'px')chart.style.maxHeight=height+'px';
  chart.style.setProperty('--dashboard-radar-label-size',Math.max(15,14/Math.min(chart.clientWidth/400,height/380))+'px');
 }
 for(const chart of grid.querySelectorAll('.exercise-specific-chart,.focus-weight-chart')){
  if(chart.closest('.focus-widget[data-widget-size=small],.focus-widget[data-widget-size=medium]'))continue;
  const box=chart.getBoundingClientRect(),view=chart.viewBox?.baseVal;if(!view?.width||!box.height)continue;
  const scale=Math.min(box.width/view.width,box.height/view.height),size=Math.max(16,12/scale)+'px';
  if(chart.style.getPropertyValue('--tile-chart-label-size')!==size)chart.style.setProperty('--tile-chart-label-size',size);
 }
}
// The same geometry pass serves the settled screen and its incoming tab page.
// Keep observer ownership with the current screen until navigation commits.
function prepareTabLayout(screen){
 const grid=screen.querySelector(':is(.workout-dashboard,.analytics-widgets) .dashboard-modules,.profile-widget-grid'),nav=$('#app>.bottom-nav');
 if(grid&&nav)layoutDashboardCharts({grid,nav});
 window.WorkoutWidgetEditor.layoutCharts(screen);
 window.WorkoutProfileWidgets.layoutControls(screen);
}
function scheduleDashboardCharts(){if(dashboardChartRefs&&!dashboardChartFrame)dashboardChartFrame=requestAnimationFrame(()=>{dashboardChartFrame=0;updateDashboardCharts();});}
function bindDashboardCharts(){
 dashboardChartObserver?.disconnect();dashboardChartObserver=null;dashboardChartRefs=null;
 const grid=$('#app>.screen :is(.workout-dashboard,.analytics-widgets) .dashboard-modules,#app>.screen .profile-widget-grid'),nav=$('#app>.bottom-nav');if(!grid||!nav)return;
 dashboardChartRefs={grid,nav};updateDashboardCharts();scheduleDashboardCharts();
 if(typeof ResizeObserver!=='undefined'){
  dashboardChartObserver=new ResizeObserver(scheduleDashboardCharts);
  for(const node of [grid.closest('.screen'),grid,nav,$('#app>.screen>.page-top'),$('#app>.screen>.page-title-area')])if(node)dashboardChartObserver.observe(node);
 }
}
window.addEventListener('resize',scheduleDashboardCharts,{passive:true});
window.addEventListener('pageshow',scheduleDashboardCharts);
window.visualViewport?.addEventListener('resize',scheduleDashboardCharts,{passive:true});
document.addEventListener('focusout',scheduleDashboardCharts);
document.fonts?.ready.then(scheduleDashboardCharts);
function trainingViews(){return workspaceFeatures().filter(f=>f.enabled);}
function trainingTitle(view){return ({home:'Training',dashboard:'Training',goals:'Goals',templates:'Templates',weekly:'Weekly plan','core-analytics':'Basic Analytics','advanced-analytics':'Advanced Analytics',programming:'Programming',anatomy:'Muscle Visualizer',muscleMapping:'Muscle Mapping',setups:'Setups'})[view]||'Training';}
function trainingStartPill(){const current=active();return button(current?'resume':'quick-start',current?'Resume':'Start','training-start-pill','data-dashboard-module="start-workout-pill" aria-label="'+(current?'Resume Workout':'Start Workout')+'"');}
function syncEditToggle(toggle,next){
 // Preserve the focused button while switching between the sliders and Done.
 toggle.className=next.className;
 toggle.replaceChildren(...next.childNodes);
 for(const name of ['aria-label','aria-expanded'])toggle.setAttribute(name,next.getAttribute(name));
}
function trainingHeader() {
 const view=window.WorkoutPlanningUI?.getView()||'home',views=trainingViews(),dashboard=view==='dashboard',source=analyticsSource(),analyticsEditing=!!source&&state.analyticsEditing===source,editing=dashboard&&!!state.dashboardEditing,title=trainingTitle(view),switchable=views.length>1||views.length===1&&views[0].key!==(view==='weekly'?'templates':view);
 const trigger=(compact=false)=>switchable?button('training-views',`<span>${esc(title)}</span>${icon('chevron')}`,'training-view-trigger',`data-training-trigger="${compact?'compact':'large'}" tabindex="${compact?-1:0}" aria-label="${esc(title)} — switch Training view" aria-haspopup="dialog" aria-expanded="${state.modal?.type==='training-views'}"`):esc(title);
 const p=prefs(),pill=dashboard&&p.coreDashboard&&p.dashboard.modules.includes('start-workout-pill'),preset=p.dashboard.presets.find(item=>item.id===p.dashboard.activePresetId);
 const arranging=editing||analyticsEditing;
 const left=dashboard||source?window.WorkoutUI.button({
  action:dashboard?'dashboard-edit':'analytics-edit',variant:arranging?'text':'icon',
  html:arranging?'Done':icon('sliders'),
  attributes:`aria-label="${arranging?'Finish editing':'Customise'} ${dashboard?'dashboard':esc(title)}" aria-expanded="${arranging}"${dashboard?' aria-controls="dashboard-preset-controls"':''}`
 }):view==='templates'?button('template-add','New','text-button','aria-label="Add template"'):'';
 const heading=editing?button('dashboard-preset-manage',esc(preset?.name||'My dashboard'),'text-button dashboard-preset-title','aria-label="Manage dashboard presets" aria-haspopup="dialog"'):trigger();
 const starter=pill?`<div class="training-title-actions">${trainingStartPill()}${editing?iconButton('dashboard-module','trash','Remove Start pill','data-module="start-workout-pill" data-operation="remove"'):''}</div>`:'';
 return `<header class="page-top training-toolbar${editing||analyticsEditing?' is-editing':''}" aria-label="${editing?'Dashboard editing controls':analyticsEditing?title+' editing controls':'Training navigation'}"><div class="header-leading">${left}</div>${editing||analyticsEditing?'':`<div class="page-title training-compact-title" ${switchable?'role="heading" aria-level="1" inert':''} aria-hidden="true">${trigger(true)}</div>`}<div class="header-actions" ${editing?'id="dashboard-preset-controls"':''}>${editing?button('dashboard-preset-manage','Presets','text-button','aria-haspopup="dialog"')+iconButton('dashboard-add-widget','plus','Add widgets','aria-haspopup="dialog"'):analyticsEditing?button('analytics-widgets','Add widgets','text-button',`data-source="${source}" aria-label="Add ${title} widgets"`):mainHeaderActions()}</div>${dashboard&&!editing?'<div id="dashboard-preset-controls" hidden></div>':''}</header><div class="page-title-area training-title-area${view==='muscleMapping'?' mapping-title':''}${dashboard?' dashboard-title-area':''}${pill?' has-start-pill':''}${editing?' is-editing':''}"><h1 class="page-title-large training-title">${heading}</h1>${view==='muscleMapping'?'<span class="mapping-pro">PRO</span>'+button('mapping-review','Review','text-button','aria-label="Review mappings" aria-haspopup="dialog"'):''}${starter}</div>${syncMarkup()}`;
}
function titleViewsMenu(title,action,views,selected){
 const rows=views.map(({key,label,icon:symbol})=>{
  const chosen=key===selected;
  return button(action,icon(symbol)+'<span>'+esc(label)+'</span>'+(chosen?icon('check'):''),'training-view-option',`data-view="${key}" aria-current="${chosen?'page':'false'}"`);
 });
 const body=`<nav class="training-view-list" aria-label="${title}">${rows.join('')}</nav>`;
 return window.WorkoutUI.sheet({title,body,variant:'quick',className:'title-view-menu',headingHidden:true});
}
function trainingViewsMarkup(){
 const current=window.WorkoutPlanningUI?.getView();
 const views=trainingViews().map(view=>({...view,label:view.key==='dashboard'?'Dashboard':view.key==='muscleMapping'?view.label:view.label.replace(/ Beta$/,'')}));
 return titleViewsMenu('Training views','training-view',views,current==='weekly'?'templates':current);
}

function topBar(title,leftAction=null,fixedTitle=false) {
 const label=leftAction==='new-exercise'?'New exercise':leftAction==='groups-new'?'New in Groups':'New Workout';
 return `<header class="page-top${fixedTitle?' training-header':''}"${fixedTitle?' data-header-state="fixed"':''}><div class="header-leading">${leftAction?button(leftAction,'New','text-button',`aria-label="${label}"`):''}</div>${fixedTitle?`<h1 class="page-title">${esc(title)}</h1>`:`<div class="page-title" aria-hidden="true">${esc(title)}</div>`}<div class="header-actions">${mainHeaderActions()}</div></header>${fixedTitle?'':`<div class="page-title-area"><h1 class="page-title-large">${esc(title)}</h1></div>`}`;
}
function workoutWelcome(){return `<section class="workout-dashboard" aria-label="Training"><article class="dashboard-module">${quickWorkoutMarkup()}</article><div class="welcome-customisation">${button('training-features','Manage features','text-button welcome-customise')}<p>Add tools for workout planning, tracking and analytics.</p></div></section>`;}

function widgetResizeSnapshot(owner,id){
 const p=prefs(),D=window.WorkoutDashboard;if(!['dashboard','basic','advanced'].includes(owner))return null;
 const unit=owner==='dashboard'?D.dashboardUnits(p.dashboard).find(w=>w.id===id):p.analyticsWidgets[owner].includes(id)&&D.modules.find(w=>w.id===id);
 if(!unit||unit.placement==='header'||D.allowedSizes(id).length<2)return null;
 return {owner,sizes:D.allowedSizes(id),widget:unit.id,name:unit.name,size:owner==='dashboard'?unit.size:D.widgetSize(unit.id,p.analyticsWidgetSizes?.[owner]),original:JSON.stringify(owner==='dashboard'?p.dashboard:{ids:p.analyticsWidgets[owner],sizes:p.analyticsWidgetSizes?.[owner]||{}}),restoreSelector:`[data-action=widget-resize][data-size-owner="${owner}"][data-widget="${unit.id}"]`};
}
function saveWidgetSize(m,size){
 const p=prefs(),D=window.WorkoutDashboard;if(!D.allowedSizes(m.widget).includes(size))throw Error('Choose an available widget size.');
 const current=m.owner==='dashboard'?p.dashboard:{ids:p.analyticsWidgets[m.owner],sizes:p.analyticsWidgetSizes?.[m.owner]||{}};
 if(JSON.stringify(current)!==m.original)throw Error('This layout changed. Try resizing again.');
 if(m.owner==='dashboard')p.dashboard=D.resizeDashboard(p.dashboard,m.widget,size);else p.analyticsWidgetSizes={...p.analyticsWidgetSizes,[m.owner]:D.widgetSizes({...p.analyticsWidgetSizes?.[m.owner],[m.widget]:size})};
 if(!savePrefs(p,false))throw Error('Could not save the size. Try again.');
}
for(const owner of ['dashboard','basic','advanced'])window.WorkoutWidgetEditor.registerResize(owner,{
 read:id=>!state.modal&&(owner==='dashboard'?state.dashboardEditing:state.analyticsEditing===owner)?widgetResizeSnapshot(owner,id):null,
 write:(snapshot,size)=>{saveWidgetSize(snapshot,size);render();},announce:toast
});
function analyticsSource(){return ({'core-analytics':'basic','advanced-analytics':'advanced'})[window.WorkoutPlanningUI?.getView()]||'';}
function analyticsArrangementControls(unit,units){const source=analyticsSource();return window.WorkoutWidgetEditor.controls(unit,units,{resize:w=>window.WorkoutWidgetEditor.resizeButton(w,source),handle:w=>reorderHandle(w.name),move:(w,direction,disabled)=>iconButton('analytics-widget-move',direction<0?'up':'down','Move '+w.name+(direction<0?' up':' down'),`data-widget="${w.id}" data-source="${source}" data-direction="${direction}" ${disabled?'disabled':''}`),remove:w=>iconButton('analytics-widget-remove','trash','Remove '+w.name,`data-widget="${w.id}" data-source="${source}"`)});}
function arrangeAnalytics(){const root=$('#app .analytics-widgets'),grid=root?.querySelector('.dashboard-modules'),source=analyticsSource();if(!grid||!source)return;const p=prefs(),D=window.WorkoutDashboard,units=D.sizedUnits(p.analyticsWidgets[source].map(id=>D.modules.find(w=>w.id===id)),p.analyticsWidgetSizes?.[source]);window.WorkoutWidgetEditor.arrange({root,grid,editing:state.analyticsEditing===source,owner:'analytics-'+source,units,cardSelector:':scope>.analytics-widget-unit',idAttribute:'data-analytics-widget-id',markup:analyticsArrangementControls});}
function toggleAnalyticsEditing(){
 const source=analyticsSource();if(!source)return;
 window.WorkoutReorder.cancel();window.WorkoutMotion.dashboardEdit(()=>{
  state.analyticsEditing=state.analyticsEditing===source?'':source;arrangeAnalytics();
  const template=document.createElement('template');template.innerHTML=trainingHeader();
  const bar=$('#app .training-toolbar'),next=template.content.querySelector('.training-toolbar');
  bar.className=next.className;bar.setAttribute('aria-label',next.getAttribute('aria-label'));
  const toggle=bar.querySelector('[data-action=analytics-edit]'),nextToggle=next.querySelector('[data-action=analytics-edit]');
  syncEditToggle(toggle,nextToggle);
  bar.querySelector('.header-actions').replaceWith(next.querySelector('.header-actions'));bar.querySelector('.training-compact-title')?.remove();
  const compact=next.querySelector('.training-compact-title');if(compact)bar.querySelector('.header-actions').before(compact);
  window.WorkoutMotion.bindHeader(bar);toggle.focus({preventScroll:true});
 });
}
function refreshWidgetControls(){const snap=focusSnapshot(),scroll=$('.sheet-content')?.scrollTop||0;render();renderModal();restoreFocus(snap);if($('.sheet-content'))$('.sheet-content').scrollTop=scroll;}
function analyticsWidgetManager(source){const D=window.WorkoutDashboard,p=prefs(),selected=p.analyticsWidgets[source],widgets=D.widgets(source),ordered=[...selected.map(id=>widgets.find(w=>w.id===id)),...widgets.filter(w=>!selected.includes(w.id))];if(!widgets.length)return '<p class="sheet-note">No widgets available yet.</p>';return `<p class="sheet-note">Choose widgets for ${source==='basic'?'Basic':'Advanced'} Analytics. Dashboard placement is independent. Drag a handle or use the arrows to reorder.</p><div class="settings-group" data-reorder-list="analytics-${source}">${ordered.map(w=>{const i=selected.indexOf(w.id),on=i>=0;return `<article class="analytics-widget-choice" data-widget-choice="${w.id}" ${on?`data-reorder-key="${w.id}"`:""}><label class="setting-toggle"><span><strong>${w.name}</strong><small>${w.description}</small></span><span class="core-switch"><input type="checkbox" role="switch" aria-label="Show ${w.name}" data-focus="widget-${source}-${w.id}" data-widget-visible="${w.id}" data-widget-source="${source}" ${on?'checked':''}><span class="core-switch-track" aria-hidden="true"></span></span></label><div class="row">${on?reorderHandle(w.name)+iconButton('analytics-widget-move','up','Move '+w.name+' up',`data-widget="${w.id}" data-source="${source}" data-direction="-1" ${i===0?'disabled':''}`)+iconButton('analytics-widget-move','down','Move '+w.name+' down',`data-widget="${w.id}" data-source="${source}" data-direction="1" ${i===selected.length-1?'disabled':''}`):''}${button('widget-to-dashboard',p.dashboard.modules.includes(w.id)?'On Dashboard':'Add to Dashboard','text-button',`data-widget="${w.id}" ${p.dashboard.modules.includes(w.id)||p.analyticsArchive[w.id]||!p.coreDashboard||!D.available(w,p)?'disabled':''}`)}</div></article>`;}).join('')}</div><p class="sheet-note">Enable Dashboard to add widgets. Source plugins can stay off. Choices save on this device.</p>`;}
function coreAnalytics(){const ids=prefs().analyticsWidgets.basic;return `<section class="core-analytics analytics-widgets" aria-label="Basic Analytics">${!ids.length?'<p class="empty compact">No widgets added. Tap the sliders, then Add widgets.</p>':''}${window.WorkoutBasicAnalyticsUI.render(all('sessions'),all('exercises'),ids)}${window.WorkoutSubscriptions.feature('stats')}</section>`;}
function analyticsWidgetSettingsButton(id,name){return button('analytics-widget-settings','<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/></svg>','basic-icon analytics-widget-settings',`data-widget="${id}" aria-label="Settings for ${esc(name)}"`);}
function advancedAnalytics(){const D=window.WorkoutDashboard,ids=prefs().analyticsWidgets.advanced;return `<section class="core-analytics analytics-widgets" aria-label="Advanced Analytics"><div class="dashboard-modules">${!D.widgets('advanced').length?'<p class="empty compact">No widgets available yet.</p>':ids.length?ids.map(id=>{const w=D.modules.find(w=>w.id===id);return `<article class="dashboard-module analytics-widget-unit dashboard-size-${D.widgetSize(id,prefs().analyticsWidgetSizes?.advanced)}" data-analytics-widget-id="${id}"><header><h3>${w.name}</h3>${analyticsWidgetSettingsButton(id,w.name)}</header>${window.WorkoutAnalyticsUI.renderWidget(id,state.store)}</article>`;}).join(''):'<p class="empty compact">No widgets added. Tap the sliders, then Add widgets.</p>'}</div>${window.WorkoutSubscriptions.feature('stats')}</section>`;}


async function openGoalManager({id=null}={}){
 if(await window.WorkoutPlanningUI?.beforeLeave?.()===false)return false;
 if(state.editor){if(!checkEditorFields())return false;await flushEditor();state.editor=null;}
 if(state.tab!=='goals'){
  const trigger=document.activeElement?.closest('[data-action]');
  state.goalManagerReturn={tab:state.tab,scroll:window.scrollY,action:trigger?.dataset.action,id:trigger?.dataset.id};state.goalManagerScroll=0;
 }else if(!state.goalManagerId&&id)state.goalManagerScroll=window.scrollY;
 const direction=state.tab==='goals'&&state.goalManagerId&&!id?-1:1;
 await navigatePage(direction,()=>{
  closeModal(true);state.goalManagerId=id;state.tab='goals';render();
  window.scrollTo(0,id?0:state.goalManagerScroll||0);$('#goal-manager-title')?.focus({preventScroll:true});
 });
 return true;
}
async function openGoalDashboard(){
 if(!prefs().coreDashboard){toast('Enable Dashboard to use goal tools.');return false;}
 if(await window.WorkoutPlanningUI?.beforeLeave?.()===false)return false;
 closeModal(true);state.tab='start';await window.WorkoutPlanningUI.setView('dashboard');render();window.scrollTo(0,0);return true;
}
function goalManagerMarkup(){
 const detail=!!state.goalManagerId,origin=state.goalManagerReturn?.tab||'profile',label=detail?'All goals':origin==='profile'?'Back to Profile':origin==='start'?'Back to Training':'Back';
 return `<header class="page-top goal-manager-header"><div class="header-leading">${button('goal-manager-back',`${icon('back')}<span>${detail?'All goals':'Back'}</span>`,'text-button',`aria-label="${label}"`)}</div><div class="page-title" aria-hidden="true"></div><div class="header-actions"></div></header><div class="page-title-area"><h1 class="page-title-large" id="goal-manager-title" tabindex="-1">Goal Manager</h1></div>${syncMarkup()}${detail?window.WorkoutGroupsUI.goalDetails(state.goalManagerId,true):window.WorkoutGroupsUI.goalsWorkspace()}`;
}
function backFromGoalManager(){
 if(state.goalManagerId)return openGoalManager();
 const origin=state.goalManagerReturn||{tab:'profile',scroll:0};state.tab=origin.tab;render();window.scrollTo(0,origin.scroll||0);
 const selector=origin.action?`[data-action="${CSS.escape(origin.action)}"]${origin.id?`[data-id="${CSS.escape(origin.id)}"]`:''}`:'[data-action=groups-goal-workspace]';$(selector)?.focus({preventScroll:true});
}
function renderStart() {
 const p=prefs();
 if(window.WorkoutSetupApplication.focused(p)){
  const last=sessions()[0];
  const week=window.WorkoutDashboard.modules.find(m=>m.id==='training-week');
  return topBar('Today')+syncMarkup()+'<section class="workout-dashboard" aria-label="Today"><div class="dashboard-modules basic-distribution">'+
   dashboardCard(week,false,[week],{today:true})+'</div>'+
   (last?'<h2 class="history-month">Last workout</h2>'+historyCard(last):'')+'</section>';
 }
 const planner=window.WorkoutPlanningUI,view=planner?.getView();if(view==='dashboard')return dashboardMarkup();
 if(view==='setups'&&exerciseSetupsEnabled())return trainingHeader()+window.WorkoutSetup.workspace();
 if(view==='muscleMapping')return trainingHeader()+window.WorkoutMappingUI.workspace();
 if(view==='anatomy')return `${trainingHeader()}<section class="anatomy-workspace" aria-label="Muscle Visualizer"><div id="anatomy-workspace-root"><p class="sheet-note">Opening anatomy…</p></div></section>`;

 if(view==='home')return `${trainingHeader()}${workoutWelcome()}`;
 if(view==='core-analytics'||view==='advanced-analytics')return `${trainingHeader()}${view==='core-analytics'?coreAnalytics():`${advancedAnalytics()}`}`;
 if(planner && ['programming','weekly'].includes(planner.getView()))return `${trainingHeader()}${planner.render()}`;
 const sections={weekly:planner?.folders()||'',templates:myTemplatesMarkup()};
 return `${trainingHeader()}${!prefs().visible.weekly&&!prefs().visible.templates?`<p class="sheet-note">Both sections are hidden. Show them in Settings → Features → Templates.</p>`:''}<div class="home-sections">${prefs().order.filter(key=>prefs().templates&&prefs().visible[key]).map(key=>`<section data-home-section="${key}">${sections[key]}</section>`).join('')}</div>`;

}
function deletedWorkoutsSheet(){
 const rows=store.deletedWorkouts(state.store);
 if(!rows.length)return sheet('Deleted workouts','<p class="sheet-note">No deleted workouts in this profile.</p>');
 const items=rows.map(row=>{
  const sets=row.exercises.reduce((count,ex)=>count+ex.sets.filter(set=>set.completed).length,0);
  const label=`<span>${esc(row.name)}<small>${esc(new Date(row.started_at).toLocaleString())} · ${sets} completed set${sets===1?'':'s'}</small></span>`;
  return button('history-recovery-preview',label+icon('chevron'),'settings-link',`data-id="${esc(row.id)}"`);
 });
 return sheet('Deleted workouts',`<p class="sheet-note">This includes canceled sessions. Select a workout to review it before restoring.</p><div class="settings-group">${items.join('')}</div>`);
}
function renderHistory() {
 const removed=store.deletedWorkouts(state.store).length;
 const recovery=removed?button('history-recovery',icon('trash')+`<span>Deleted workouts (${removed})</span>`,'text-button'):'';
 const rows=sessions(),dates={month:new Intl.DateTimeFormat(undefined,{month:'long',year:'numeric'}),day:new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric'}),time:new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'})};let month='';
 return `${topBar('History')}${syncMarkup()}${recovery}${window.WorkoutImportUI.banner()}${rows.length?`<p class="statistics-line">${rows.length} workout${rows.length===1?'':'s'} completed</p>`+rows.map(s=>{const m=dates.month.format(new Date(s.started_at));const h=m!==month?`<h2 class="history-month">${esc(m)}</h2>`:'';month=m;return h+historyCard(s,false,dates);}).join(''):`<div class="empty">${icon('history')}<h2>No workouts yet</h2><p>Your completed workouts appear here.</p>${button('go-start','Start a Workout')}</div>`}`;
}
function historyCard(s, detail=false, dates=null) {
 const stats=sessionStats(s),completed=s.exercises.filter(e=>e.sets.some(v=>v.completed)),preview=detail?completed:completed.slice(0,3),remaining=completed.length-preview.length;
 return `<article class="history-card history-menu-card"><button class="history-card-open" data-action="open-session" data-id="${esc(s.id)}" aria-label="View ${esc(s.name)}"><div class="history-date">${esc(dates?dates.day.format(new Date(s.started_at)):dateLabel(s.started_at))} · ${dates?dates.time.format(new Date(s.started_at)):new Date(s.started_at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}${s.import_source&&!s.import_source.date_confirmed?' · Timezone unconfirmed':''}</div><h3>${esc(s.name)}</h3><div class="history-metrics"><span>${icon('timer')}${s.import_source&&!s.import_source.duration_confirmed?'Duration unconfirmed':Math.round(elapsed(s)/60)+' min'}</span><span>${stats.sets} working set${stats.sets===1?'':'s'}</span>${detail?`<span>${icon('dumbbell')}${stats.uncertainVolume?'Volume needs review':T.format(stats.volume,'weight')+' '+T.unit('weight')+'·reps'}</span>`:''}</div>${preview.map(e=>`<div class="history-exercise"><span class="set-count">${e.sets.filter(v=>v.completed).length} ×</span><span class="history-exercise-name" title="${esc(e.name)}">${esc(e.name)}</span></div>`).join('')}${remaining?`<p class="history-more">+${remaining} more exercise${remaining===1?'':'s'}</p>`:''}</button>${iconButton('history-options','more',`Options for ${s.name}`,`data-id="${esc(s.id)}" aria-haspopup="dialog"`)}</article>`;
}
// Completed workouts use structured results so technique never interrupts the numbers.
function historyResultColumns(measurement){
 if(measurement==='duration')return [['duration','Time']];
 if(measurement==='distance_duration')return [['distance','Distance'],['duration','Time']];
 if(measurement==='reps')return [['reps','Reps']];
 return [['weight',measurement==='assisted_bodyweight'?'Assistance':measurement==='weighted_bodyweight'?'Added weight':'Weight'],['reps','Reps']];
}
function historyResultValue(set,field){
 const imported=set.import_source;
 if((field==='weight'||field==='distance')&&imported?.[field+'_unit']==='unknown')return `${imported[field+'_raw']||'—'} (unit unknown)`;
 if(set[field]==null)return '—';
 if(field==='duration')return duration(set.duration);
 if(field==='reps')return fmt(set.reps);
 return `${T.format(set[field],field)} ${T.unit(field)}`;
}
function historyResultMarkup(set,field){
 const value=historyResultValue(set,field);
 if(!['weight','distance'].includes(field)||set[field]==null||set.import_source?.[field+'_unit']==='unknown')return esc(value);
 return `${esc(T.format(set[field],field))}<span class="history-result-unit"> ${esc(T.unit(field))}</span>`;
}
function historySummarySetup(ex){
 const setup=exerciseSetupsEnabled()&&ex.setup?window.WorkoutSetup?.summary(ex.setup):'';
 if(!setup)return '';
 const label=[ex.setup.equipment_name,window.WorkoutSetupContext?.label(ex.setup)].filter(Boolean).join(' · ')||'Recorded setup';
 return `<details class="history-setup"><summary aria-label="Recorded setup for ${esc(ex.name)}"><span>${esc(label)}</span>${icon('chevron')}</summary><p>${esc(setup)}</p></details>`;
}
function historySetMarker(set,i){
 const kind={warmup:['W','Warm-up'],drop:['D','Drop set'],failure:['F','Failure set']}[set.type];
 return `<span class="history-set-marker ${kind?set.type:''}"${kind?` aria-label="${kind[1]}" title="${kind[1]}"`:''}>${kind?kind[0]:i+1}</span>`;
}

function historySummaryExercise(ex,records=[]){
 const completed=ex.sets.filter(set=>set.completed),columns=historyResultColumns(ex.measurement),hasEffort=completed.some(set=>set.effort),columnCount=1+columns.length+Number(hasEffort);
 const rows=completed.map((set,i)=>{
  const effort=set.effort,effortText=effort?`${effort.status==='uncertain'?'Unsure':fmt(effort.value)} ${effort.scale.toUpperCase()}`:'—';
  const notes=[set.execution_focus?T.executionLabel(set.execution_focus,true):'',set.tempo?`Tempo ${set.tempo}`:''];
  if(ex.measurement==='reps'&&Number(set.import_source?.weight_raw)>0)notes.push(`Source weight ${set.import_source.weight_raw} ${set.import_source.weight_unit==='unknown'?'(unit unknown)':set.import_source.weight_unit}`);
  if(records.some(r=>r.setIndex===i))notes.push('Load PR');
  const annotation=notes.filter(Boolean).join(' · ');
  return `<tbody class="history-summary-set"><tr><th scope="row">${historySetMarker(set,i)}</th>${columns.map(([field])=>`<td>${historyResultMarkup(set,field)}</td>`).join('')}${hasEffort?`<td class="history-set-effort">${esc(effortText)}</td>`:''}</tr>${annotation?`<tr class="history-set-annotation"><td></td><td colspan="${columnCount-1}"><span class="history-note-label">Set details</span> ${esc(annotation)}</td></tr>`:''}</tbody>`;
 }).join('');
 return `<section class="history-summary-exercise library-group"><div class="history-exercise-heading"><h3>${esc(ex.name)}</h3>${historySummarySetup(ex)}</div><table class="history-results" aria-label="${esc(ex.name)} completed sets"><thead><tr><th scope="col">Set</th>${columns.map(([,label])=>`<th scope="col">${label}</th>`).join('')}${hasEffort?'<th scope="col">Effort</th>':''}</tr></thead>${rows}</table>${ex.notes?`<p class="view-note history-exercise-note"><span class="history-note-label">Exercise note</span> ${esc(ex.notes)}</p>`:''}</section>`;
}
function historySummary(s,recover=false){
 const started=new Date(s.started_at);
 const stats=sessionStats(s),unconfirmedDuration=s.import_source&&!s.import_source.duration_confirmed;
 const metric=(value,label)=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
 const content=`${s.import_source&&!recover?`<div class="import-notice"><strong>Imported from ${esc(window.WorkoutImportSources.label(s.import_source.source))}</strong><span>${esc(s.import_source.issues.join(' · ')||'Source decisions reviewed')}</span><button class="secondary" data-import-action="open-batch" data-id="${esc(s.import_source.batch_id)}" data-source="${esc(s.import_source.source)}">Review source and decisions</button></div>`:''}<time class="history-summary-date" datetime="${esc(s.started_at)}">${esc(started.toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'}))} · ${esc(started.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))}</time><dl class="history-summary-stats">${metric(unconfirmedDuration?'Unconfirmed':duration(elapsed(s)),'Duration')}${metric(stats.uncertainVolume?'Needs review':T.format(stats.volume,'weight'),`Volume · ${T.unit('weight')}·reps`)}${metric(stats.sets,'Working sets')}</dl>${s.notes?`<p class="view-note history-workout-note"><span class="history-note-label">Workout note</span> ${esc(s.notes)}</p>`:''}${s.exercises.filter(ex=>ex.sets.some(set=>set.completed)).map(ex=>historySummaryExercise(ex)).join('')||'<p class="sheet-note">No completed sets recorded.</p>'}`;
 if(recover){
  const info='<p class="sheet-note">Restore as a completed workout on its original date. This can update your records and any challenges you joined. Your active workout stays open.</p>';
  const restore=button('history-restore','Restore to History','primary full');
  return sheet(s.name,content+info+restore,'',false,'','history-summary-sheet');
 }
 return sheet(s.name,content,'',false,iconButton('history-options','more','Workout actions',`data-id="${esc(s.id)}" aria-haspopup="dialog"`),'history-summary-sheet');
}
function historyShareText(s){return [s.name,dateLabel(s.started_at,true),`${Math.round(elapsed(s)/60)} minutes`,...s.exercises.filter(e=>e.sets.some(v=>v.completed)).flatMap(e=>['',e.name,...e.sets.filter(v=>v.completed).map(v=>(v.type==='warmup'?'Warm-up: ':'')+formatSet(v,e.measurement))])].join('\n');}
// Count workouts, not sets, so long sessions do not inflate frequency.
function completedExerciseUsage(list, timestamp=Date.now(), days=Infinity) {
 const cutoff=timestamp-days*24*60*60*1000, usage=new Map();
 for(const session of list){
  const date=Date.parse(session.started_at);
  if(session.status!=='completed'||!Number.isFinite(date)||date<cutoff||date>timestamp)continue;
  const seen=new Set();
  for(const exercise of session.exercises||[]){
   if(seen.has(exercise.exercise_id)||!exercise.sets?.some(set=>set.completed))continue;
   seen.add(exercise.exercise_id);
   const entry=usage.get(exercise.exercise_id)||{count:0,last:0};
   entry.count++;entry.last=Math.max(entry.last,date);usage.set(exercise.exercise_id,entry);
  }
 }
 return usage;
}
function recentExerciseUsage(list, timestamp=Date.now()){return completedExerciseUsage(list,timestamp,30);}
function exerciseUsage(activity){return activity==='recent'?recentExerciseUsage(all('sessions')):activity==='performed'?completedExerciseUsage(all('sessions')):null;}
function pickerAccepts(exercise,source){return !!exercise&&(!exercise.archived||source.pickerIncludeArchived)&&(!source.pickerMeasurement||exercise.measurement===source.pickerMeasurement)&&(!source.pickerMeasurements||source.pickerMeasurements.includes(exercise.measurement))&&(!source.pickerIds||source.pickerIds.includes(exercise.id));}
function openExercisePicker(options={}){const picker={selected:[],query:'',body:'',category:'',returnTo:state.modal,...options,type:'picker'};openModal(picker);return picker;}
window.WorkoutExercisePicker={open:openExercisePicker,parent:()=>state.modal,close:closeModal,refresh:()=>{render();if(state.modal)renderModal();}};
function exerciseRowsFor(source){return filteredExerciseRows(source.query||'',source.body||'',source.category||'',source.descending,source.activity,source.movement,source.muscle,source.group,source.discipline,source.disciplineRole,source.pickerIncludeArchived?all('exercises'):exercises()).filter(e=>pickerAccepts(e,source));}
function exerciseFilterSource(context){return context==='picker'?state.modal:context==='collection'?state.collectionFilters:state;}
function bodyRegionOptions(body,emptyLabel='Any Body Region'){
 const parts=[...new Set([...bodies,...exercises().map(e=>e.body_part)])].sort();
 return `<option value="">${esc(emptyLabel)}</option>${parts.map(v=>`<option ${v===body?'selected':''}>${esc(v)}</option>`).join('')}`;
}
function libraryQuickFilters(context='library'){
 const source=exerciseFilterSource(context);
 return `<div class="filters exercise-library-quick-filters" role="group" aria-label="Quick exercise filters"><select aria-label="Filter by body region" data-filter="body" data-context="${context}" data-focus="${context}-quick-body" class="${source.body?'is-active':''}">${bodyRegionOptions(source.body,'All regions')}</select>${button('library-toggle-performed','Previously performed','library-performed-toggle',`data-context="${context}" aria-pressed="${source.activity==='performed'}"`)}</div>`;
}
function filterMarkup(prefix, body, category, allFilters=false) {
 const personal=prefix==='collection'&&currentCollection()?.personal;
 const source=exerciseFilterSource(prefix),collection=prefix==='collection';
 const cats=[...new Set([...categories,...exercises().map(e=>e.category)])].sort();
 const expanded=allFilters||!!source?.advancedSearch,active=[category,source?.discipline,source?.movement,source?.muscle,source?.group,source?.disciplineRole,personal?source?.descending!=null:source?.descending].filter(Boolean).length;
 const classificationFilters=C()?.filters(prefix,source?.movement,source?.muscle,body,source?.group)||'',detailFilters=collection?classificationFilters.replace(/data-filter="([^"]+)"/g,`$& data-focus="${prefix}-$1"`):classificationFilters;
 return `<div class="exercise-search-filters"><div class="filters basic-filters"><select aria-label="Filter by body region" data-filter="body" data-context="${prefix}" data-focus="${prefix}-body">${bodyRegionOptions(body)}</select><select class="activity-filter" aria-label="Filter by exercise activity" data-filter="activity" data-context="${prefix}" data-focus="${prefix}-activity"><option value="">All exercises</option><option value="performed" ${source?.activity==='performed'?'selected':''}>Previously performed</option><option value="recent" ${source?.activity==='recent'?'selected':''}>Recently completed · 30 days</option></select></div>${allFilters?'':button('toggle-advanced-search',`<span>Advanced search${active?` <span class="advanced-active">· ${active} active</span>`:''}</span>${icon('chevron')}`,'advanced-search-toggle',`data-context="${prefix}" aria-expanded="${expanded}" aria-controls="${prefix}-advanced-search"`)}<div id="${prefix}-advanced-search" class="filters advanced-filters" ${expanded?'':'hidden'}>${collection?'':window.WorkoutDisciplines.filter(prefix,source?.discipline)}<select aria-label="Filter by equipment" data-filter="category" data-context="${prefix}" data-focus="${prefix}-category"><option value="">Any Equipment</option>${cats.map(v=>`<option ${v===category?'selected':''}>${esc(v)}</option>`).join('')}</select>${detailFilters}${collection?'':window.WorkoutDisciplines.roleFilter(prefix,source?.discipline,source?.disciplineRole)}${button('sort-exercises',`${icon('sort')}<span>${personal&&source?.descending==null?'Saved order':'Alphabetical: '+(source?.descending?'Z–A':'A–Z')}</span>`,'advanced-sort',`data-context="${prefix}"`)}</div></div>`;
}
function filteredExerciseRows(query,body,category,descending=false,activity='',movement='',muscle='',group='',discipline='',disciplineRole='',candidates=exercises()) {
 const usage=exerciseUsage(activity),D=window.WorkoutDisciplines,T=window.WorkoutTaxonomy;
 const region=T.normalizeGroup(body,group),rows=[];
 for(const e of candidates){
  if(usage&&!usage.has(e.id)||body&&e.body_part!==body||category&&e.category!==category)continue;
  if((discipline||disciplineRole)&&!D.matches(e,discipline,disciplineRole))continue;
  if(!T.matches(e,body,region,muscle)||muscle&&!C()?.matches(e,muscle))continue;
  if(movement&&(movement==='unclassified'?C()?.movement(e).id:C()?.movement(e).id!==movement))continue;
  const rank=query.trim()?D.searchRank(e,query,C()?.searchText(e)||''):0;
  if(Number.isFinite(rank))rows.push({e,rank,name:exerciseName(e)});
 }
 rows.sort((a,b)=>a.rank-b.rank||
  (usage?(a.e.body_part||'Other').localeCompare(b.e.body_part||'Other'):0)||
  (descending?-1:1)*a.name.localeCompare(b.name));
 return rows.map(r=>r.e);
}
function previousInstance(exerciseId,excludeId,comparable=false) { for(const s of sessions()){if(s.id===excludeId||comparable&&s.import_source&&!s.import_source.date_confirmed)continue;for(const e of s.exercises){if(e.exercise_id!==exerciseId||comparable&&e.import_source&&!e.import_source.comparison)continue;const sets=e.sets.filter(v=>v.completed&&(!comparable||!v.import_source?.uncertain));if(sets.length)return comparable?{...e,sets}:e;}}return null; }
function effortLabel(effort){return effort?`${effort.scale.toUpperCase()} ${effort.status==='uncertain'?'?':fmt(effort.value)}`:'';}
function formatSet(v,measurement,details=true) { if(!v)return '—';const imported=v.import_source;if(imported?.weight_unit==='unknown'&&['weight_reps','weighted_bodyweight','assisted_bodyweight'].includes(measurement))return `${imported.weight_raw||'—'} (unit unknown) × ${v.reps??'—'}`;if(imported?.distance_unit==='unknown'&&measurement==='distance_duration')return `${imported.distance_raw||'—'} (distance unit unknown) · ${duration(v.duration)}`;if(imported&&measurement==='reps'&&Number(imported.weight_raw)>0)return `${v.reps??'—'} reps · source weight ${imported.weight_raw} ${imported.weight_unit==='unknown'?'(unit unknown)':imported.weight_unit}`;let value;if(measurement==='duration')value=duration(v.duration);else if(measurement==='distance_duration')value=`${T.format(v.distance,'distance')} ${T.unit('distance')} · ${duration(v.duration)}`;else if(measurement==='reps')value=`${fmt(v.reps)} reps`;else if(v.weight==null&&v.reps==null)value='—';else value=`${T.format(v.weight,'weight')} ${T.unit('weight')} × ${v.reps==null?'—':fmt(v.reps)}`;return value+(details?((v.execution_focus?` · ${T.executionLabel(v.execution_focus,true)}`:'')+(v.tempo?` · Tempo ${v.tempo}`:'')+(v.effort?` @ ${v.effort.status==='uncertain'?'Unsure':fmt(v.effort.value)} ${v.effort.scale.toUpperCase()}`:'')):''); }
function previousSetMarkup(previous,ex,set,index){
 if(!previous)return '<span class="previous">—</span>';
 return button('previous-set',`<span class="previous-set-value">${esc(formatSet(previous,ex.measurement,false))}</span>`,'previous previous-set',`data-ex-id="${esc(ex.id)}" data-set-id="${esc(set.id)}" aria-haspopup="dialog" aria-label="Previous set ${index+1}: ${esc(formatSet(previous,ex.measurement))}. View details"`);
}
function previousSetSheet(m){
 const set=m.previous,details=[['Execution',T.executionLabel(set.execution_focus,true)],['Tempo',set.tempo],['Effort',effortLabel(set.effort)],['Target effort',effortLabel(set.target_effort)]].filter(([,value])=>value);
 return sheet('Previous set',`<p class="previous-set-exercise">${esc(m.exerciseName)}</p><p class="previous-set-result">${esc(formatSet(set,m.measurement,false))}</p>${details.length?`<dl class="previous-set-details">${details.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`:''}`);
}
function defaultEffortField(isTemplate=false){return isTemplate||T.preferences().effortEntry==='target'?'target_effort':'effort';}
function hasRirColumn(ed,ex){
 return ed.kind==='session'&&ed.entity.status==='active'&&T.preferences().rirEnabled&&['weight_reps','reps','weighted_bodyweight','assisted_bodyweight'].includes(ex.measurement);
}
function setEffortMarkup(ex,set,index,readonly,isTemplate,inColumn=false){
 if(!T.scales().length)return '<div class="set-effort empty-effort"></div>';
 const fields=[...(!isTemplate&&set.effort?['effort']:[]),...(set.target_effort?['target_effort']:[])],attrs=`data-ex-id="${esc(ex.id)}" data-set-id="${esc(set.id)}"`;
 const field=defaultEffortField(isTemplate||!!window.WorkoutTogether.draft(ex.id));
 const entry=inColumn&&!readonly&&!set[field]?button('set-effort','—','effort-add',`${attrs} data-effort-field="${field}" data-effort-scale="rir" aria-label="Set ${index+1}: add ${field==='target_effort'?'target ':''}RIR"`):'';
 return `<div class="set-effort ${fields.length?'has-effort':'empty-effort'} ${readonly?'readonly-effort':''}">${entry}${fields.map(field=>{
  const rating=set[field],target=field==='target_effort',label=(target?'Target ':'')+effortLabel(rating),visible=target||inColumn&&rating.scale!=='rir'?label:rating.status==='uncertain'?'?':fmt(rating.value),classes='effort-tag '+(target?'effort-target':'effort-rating');
  const description=`Set ${index+1} ${target?'target':'logged effort'}: ${label}${rating.status==='uncertain'?' · Unsure':''}`,accessible=`aria-label="${esc(description)}" title="${esc(description)}"`;
  return readonly||!T.scales().includes(rating.scale)?`<span class="${classes}" role="img" ${accessible}>${esc(visible)}</span>`:button('set-effort',esc(visible),classes,`${attrs} data-effort-field="${field}" data-effort-scale="${rating.scale}" ${accessible}`);
 }).join('')}</div>`;
}
function libraryExerciseName(e) {
 const name=exerciseName(e),match=name.match(/^(.*?)(\s+\(([^()]+)\))$/);
 const equipment=match && window.WorkoutExerciseIdentity?.equipmentLabel(e);
 return match && [e.category,equipment].some(label=>label?.toLocaleLowerCase()===match[3].toLocaleLowerCase())?`${esc(match[1])}<span class="exercise-equipment">${esc(match[2])}</span>`:esc(name);
}
function createExerciseButton(){
 return window.WorkoutUI.button({action:'new-exercise',html:icon('plus')+'Create exercise',attributes:'aria-haspopup="dialog"'});
}
function libraryList(rows, picker=false,activity=(picker?state.modal:state)?.activity,grouped=false,query='',savedOrder=false) {
 // One pass over completed history supplies every row's last recorded set.
 const previous=new Map();for(const session of sessions())for(const exercise of session.exercises){if(!previous.has(exercise.exercise_id)&&exercise.sets.some(set=>set.completed))previous.set(exercise.exercise_id,exercise);}
 const usage=exerciseUsage(activity);let section='',opened=false;
 const markup=rows.map(e=>{
  const name=exerciseName(e);
  const group=savedOrder?'':query.trim()?'Search results':usage?(e.body_part||'Other'):(name[0]?.toUpperCase()||'#');let head='';
  if(group!==section){head=grouped?`${opened?'</div></section>':''}<section class="library-section" aria-label="${esc(group)}"><h2 class="letter-heading">${esc(group)}</h2><div class="library-group">`:`<div class="letter-heading" role="heading" aria-level="2">${esc(group)}</div>`;section=group;opened=true;}
  const p=previous.get(e.id),v=p?.sets.filter(v=>v.completed).at(-1),selected=picker&&state.modal.selected.includes(e.id);
  const meta=[e.body_part,name!==e.name?e.name:'',usage?`${usage.get(e.id)?.count||0} workout${usage.get(e.id)?.count===1?'':'s'}`:''].filter(Boolean);
  const contents=`${picker?`<span class="select-circle">${selected?icon('check'):''}</span>`:''}<span class="grow"><strong>${libraryExerciseName(e)}</strong><span class="exercise-meta">${esc(meta.join(' · '))}</span></span>${v?`<span class="last-value">${esc(formatSet(v,e.measurement,false))}</span>`:''}`;
  const attrs=`data-id="${esc(e.id)}"`;
  const row=button(picker?'pick-exercise':'exercise-detail',contents,selected?'exercise-row picked':'exercise-row',attrs+(picker?` aria-pressed="${selected}"`:''));
  return `${head}<div class="row" style="gap:3px">${row}${picker?iconButton('picker-detail','info',`About ${name}`,attrs):''}</div>`;
 }).join('');
 return markup+(grouped&&opened?'</div></section>':'');
}
const libraryFilterKeys=['body','activity','category','discipline','movement','group','muscle','disciplineRole','descending'];
function libraryFilterEntries(source=state){
 const autoGroup=source.body&&window.WorkoutTaxonomy.groupsFor(source.body).length===1;
 const labels={body:['body region',source.body],activity:['activity',{performed:'Previously performed',recent:'Recently completed · 30 days'}[source.activity]],category:['equipment',source.category],discipline:['discipline',source.discipline==='unclassified'?'Not assigned':window.WorkoutDisciplines.browseDefinitions.find(d=>d.id===source.discipline)?.label],movement:['movement',source.movement==='unclassified'?'Unclassified':C()?.families.find(f=>f.id===source.movement)?.label],group:['muscle group',window.WorkoutTaxonomy.groups.find(g=>g.id===source.group)?.label],muscle:['muscle',source.muscle==='unmapped'?'Not yet mapped':C()?.roleLabel(source.muscle)],disciplineRole:['discipline role',window.WorkoutDisciplines.catalogue.role_labels[source.disciplineRole]],descending:['sort order','Z–A']};
 return libraryFilterKeys.filter(key=>source[key]&&!(key==='group'&&autoGroup)).map(key=>({key,label:labels[key][0],value:labels[key][1]||source[key]}));
}
function libraryInlineFilters(context='library'){
 const source=exerciseFilterSource(context),id=`${context}-inline-filters`;
 if(!source.filtersExpanded)return `<div id="${id}" hidden></div>`;
 const controls=filterMarkup(context,source.body,source.category,true).replace(/<select([^>]*)>([\s\S]*?)<\/select>/g,(markup,attrs,options)=>{
  const key=attrs.match(/data-filter="([^"]+)"/)?.[1];
  if(key==='body')return '';
  return `<select${attrs}${attrs.includes('data-focus=')?'':` data-focus="${context}-${key}"`}>${options}</select>`;
 });
 return `<div id="${id}" class="library-inline-filters" role="group" aria-label="More exercise filters">${controls}${button('library-clear-filters','Clear filters','text-button',`data-context="${context}" ${libraryFilterEntries(source).length?'':'disabled'}`)}</div>`;
}

function exerciseResults(rows,picker=false){
 const activity=(picker?state.modal:state)?.activity;
 if(rows.length)return libraryList(rows,picker,activity,true,(picker?state.modal:state)?.query);
 const loaded=exercises().length;
 const create=!picker&&loaded&&state.query.trim()?createExerciseButton():'';
 if(['recent','performed'].includes(activity)){
  return `<div class="empty compact"><p>${activity==='recent'?'No completed exercises match in the last 30 days.':'No previously performed exercises match.'}</p><p>Try All exercises or clear your other filters.</p>${create}</div>`;
 }
 if(picker)return '<div class="empty compact"><p>No exercises match your search.</p></div>';
 return `<div class="empty compact"><h2>${loaded?'No matching exercises':'Your library is loading'}</h2><p>${create?'Try another name or create your own exercise.':loaded?'Try clearing your filters.':'Connect to your private server once to save the exercise library on this phone.'}</p>${create}</div>`;
}

function exercisePickerSheet(m){
 const count=libraryFilterEntries(m).length,rows=exerciseRowsFor(m),multi=typeof m.onSelectMany==='function';
 const selected=!m.singleSelect?`<div class="picker-selection"><p class="small muted" role="status">${m.selected.length}${m.maxSelected?' of '+m.maxSelected:''} selected</p>${m.selected.length?`<div class="picker-selected-chips" aria-label="Selected exercises">${m.selected.map(id=>{const e=entityById('exercise',id),name=exerciseName(e)||'Unavailable exercise';return button('pick-exercise',`<span>${esc(name)}${e?.archived?' · archived':''}</span>${icon('close')}`,'library-filter-chip',`data-id="${esc(id)}" aria-label="Remove ${esc(name)} from selection"`);}).join('')}</div>`:''}</div>`:'';
 const label=m.singleSelect?'Use exercise':multi?`Use exercises (${m.selected.length})`:`Add${m.selected.length?' ('+m.selected.length+')':''}`;
 return sheet(m.singleSelect?'Choose exercise':'Choose exercises',`${m.pickerHint?`<p class="sheet-note">${esc(m.pickerHint)}</p>`:''}<div class="exercise-library-search"><div class="search">${icon('search')}<input type="search" placeholder="Search exercises" aria-label="Search exercises" data-search="picker" data-focus="picker-search" value="${esc(m.query||'')}" autocomplete="off"></div>${button('library-filters',`${icon('filter')}${count?`<span class="library-filter-count" aria-hidden="true">${count}</span>`:''}`,'icon-button library-filter-button',`data-context="picker" aria-label="Filter exercises${count?`, ${count} active`:''}" aria-expanded="${!!m.filtersExpanded}" aria-controls="picker-inline-filters"`)}</div>${libraryQuickFilters('picker')}${libraryInlineFilters('picker')}${m.emptyChoice?`<div class="library-group picker-empty-choice">${button('pick-no-exercise',`<span class="select-circle" aria-hidden="true">${m.selected.length?'':'✓'}</span><strong>${esc(m.emptyChoice)}</strong>`,'exercise-row',`aria-pressed="${!m.selected.length}"`)}</div>`:''}${selected}<div data-search-results="picker">${exerciseResults(rows,true)}</div>`,`<div class="picker-footer-actions">${m.pickerIds?'':button('new-exercise','New Exercise','secondary')}${button('add-picked',label,'primary',!m.saving&&(m.selected.length||m.allowEmpty||m.emptyChoice)?'':'disabled')}</div>${!m.singleSelect&&!multi&&T.preferences().supersetsEnabled&&m.selected.length>1?`<label class="row small" style="margin-top:12px"><input type="checkbox" data-picker-superset ${m.superset?'checked':''}>Add as a superset</label>`:''}`,true).replace('class="sheet ','class="sheet exercise-picker-sheet ');
}

function exercisesHeader(title,back=false){
 const trigger=compact=>button('exercises-views',`<span>${esc(title)}</span>${icon('chevron')}`,'training-view-trigger',`data-exercises-trigger="${compact?'compact':'large'}" tabindex="${compact?-1:0}" aria-label="${esc(title)} — switch Exercises view" aria-haspopup="dialog" aria-expanded="${state.modal?.type==='exercises-views'}"`);
 const left=back?button('exercise-collections-back',`${icon('back')}<span>Back</span>`,'text-button collection-back','aria-label="Back to Exercise Collections"'):
  state.exerciseView==='collections'?iconButton('collection-new','plus','New collection'):'';
 return `<header class="page-top exercises-toolbar" aria-label="Exercises navigation"><div class="header-leading">${left}</div><div class="page-title training-compact-title" role="heading" aria-level="1" aria-hidden="true" inert>${trigger(true)}</div><div class="header-actions">${mainHeaderActions()}</div></header><div class="page-title-area"><h1 class="page-title-large">${trigger(false)}</h1></div>`;
}
function focusExercisesHeader(){
 window.WorkoutMotion?.bindHeader($('#app .page-top'));
 $('#app [data-exercises-trigger][tabindex="0"]')?.focus({preventScroll:true});
}
function exercisesViewsMarkup(){
 return titleViewsMenu('Exercises views','exercises-view',[
  {key:'library',label:'Exercise Library',icon:'dumbbell'},
  {key:'collections',label:'Exercise Collections',icon:'folder'}
 ],state.exerciseView);
}
document.addEventListener('change',event=>{
 const el=event.target;
 if(el.id!=='collection-file')return;
 const file=el.files[0];
 el.value='';
 previewCollectionRestore(file).catch(error=>toast(error.message));
});
function currentCollection(key=state.collectionId){
 return window.WorkoutExerciseCollections.get(key,all('exercise_collections'));
}
function showCollection(key){
 if(!currentCollection(key))return;
 if(!state.collectionId)state.collectionsScroll=window.scrollY;
 state.collectionId=key;
 state.collectionQuery='';state.collectionRole='';state.collectionFilters={};
 render();window.scrollTo(0,0);focusExercisesHeader();
}
function collectionExerciseResults(){
 const C=window.WorkoutExerciseCollections,d=currentCollection();if(!d)return '';
 const f=state.collectionFilters,library=exercises(),personal=all('exercise_collections');
 const available=C.rows(library,d.id,'','',personal),total=available.length;
 const members=state.collectionRole?C.rows(library,d.id,'',state.collectionRole):available;
 const positions=new Map(members.map((e,i)=>[e.id,i]));
 const rows=exerciseRowsFor({...f,query:state.collectionQuery}).filter(e=>positions.has(e.id));
 const savedOrder=d.personal&&f.descending==null&&!state.collectionQuery.trim();
 if(savedOrder)rows.sort((a,b)=>positions.get(a.id)-positions.get(b.id));
 const filtered=!!(state.collectionQuery||state.collectionRole||['body','activity','category','movement','group','muscle'].some(key=>f[key])||(d.personal?f.descending!=null:f.descending));
 const count=rows.length===total?`${total} exercise${total===1?'':'s'}`:`${rows.length} of ${total} exercises`;
 const hidden=d.personal?d.ids.length-total:0;
 const status=hidden?` · ${hidden} archived or unavailable`:'';
 const empty=total?'No exercises match these filters.':d.personal?(hidden?'Open Edit to review unavailable exercises.':'Open Edit to add exercises.'):'No exercises from this collection are available in your library yet.';
 return `<div class="collection-results-heading"><p class="collection-count" role="status">${count}${status}</p>${filtered?button('collection-clear','Clear collection filters','text-button'): ''}</div>${rows.length?libraryList(rows,false,f.activity,false,state.collectionQuery,savedOrder):`<div class="empty compact"><p>${empty}</p></div>`}`;
}
function collectionCard(item,library){
 const rows=window.WorkoutExerciseCollections.rows(library,item.id,'','',all('exercise_collections'));
 const count=rows.length,summary=`${count} exercise${count===1?'':'s'}`;
 const names=item.personal?rows.slice(0,2).map(exerciseName):[];
 const description=item.personal?(names.length?names.join(' · '):item.ids.length?'Archived or unavailable':'No exercises yet'):item.tagline;
 return button('exercise-collection',`<span class="collection-card-icon">${icon(item.icon)}</span><span class="collection-card-copy"><strong>${esc(item.label)}</strong><span>${esc(description)}</span><small>${summary}</small></span>${icon('back','collection-forward')}`,'exercise-collection-card',`data-id="${esc(item.id)}" aria-label="${esc(item.label)}, ${summary}"`);
}
function collectionList(){
 const C=window.WorkoutExerciseCollections,library=exercises(),personal=all('exercise_collections');
 const grid=items=>`<div class="exercise-collection-grid">${items.map(d=>collectionCard(d,library)).join('')}</div>`;
 const groups=personal.length?`<h2 class="collection-list-title">My collections</h2>${grid(personal.map(row=>C.get(row.id,personal)))}<h2 class="collection-list-title">Built-in collections</h2>`:'';
 return `${exercisesHeader('Collections')}${syncMarkup()}<section class="exercise-collections" aria-label="Exercise Collections">${groups}${grid(C.definitions)}
   <div class="collection-transfer">${button('collection-restore','Restore collections from backup')}<input type="file" id="collection-file" accept=".json,application/json" hidden></div></section>`;
}
function renderExerciseCollections(){
 const d=currentCollection();
 if(!d){state.collectionId=null;return collectionList();}
 const intro=d.personal?`<div class="collection-list-bar"><h2>Exercises</h2>${button('collection-edit','Edit','text-button','aria-label="Edit collection"')}</div>`:
  `<div class="collection-overview"><p class="collection-eyebrow">${esc(d.tagline)}</p><p>${esc(d.intro)}</p><details class="collection-direction"><summary>Where this collection could go</summary><h2>${esc(d.direction)} <span>Preview</span></h2><p>${esc(d.idea)}</p></details></div><h2 class="collection-list-title">Exercises in this collection</h2>`;
 const roles=window.WorkoutDisciplines.browseDefinitions.find(x=>x.id===d.discipline)?.roles||[];
 return `${exercisesHeader(d.label,true)}${syncMarkup()}<section class="exercise-collection-detail" aria-label="${esc(d.label)} collection">${intro}<div class="search">${icon('search')}<input type="search" placeholder="Search this collection" aria-label="Search this collection" data-search="collection" data-focus="collection-search" value="${esc(state.collectionQuery)}" autocomplete="off"></div>${roles.length?`<div class="collection-role-filter"><label for="collection-role">Exercise role</label><select id="collection-role" data-collection-role data-focus="collection-role"><option value="">All exercises</option>${roles.map(role=>`<option value="${role}" ${state.collectionRole===role?'selected':''}>${esc(window.WorkoutDisciplines.catalogue.role_labels[role])}</option>`).join('')}</select></div>`:''}${filterMarkup('collection',state.collectionFilters.body||'',state.collectionFilters.category||'')}<div data-search-results="collection">${collectionExerciseResults()}</div></section>`;
}
function openCollectionEditor(existing){
 const draft=existing?clone(existing):{id:'custom-'+id(),name:'',exercise_ids:[],version:0};
 openModal({type:'collection-form',draft,original:JSON.stringify(draft),restoreSelector:existing?'[data-action="collection-edit"]':'[data-action="collection-new"]'});
}
function collectionEditor(m){
 const draft=m.draft,ids=draft.exercise_ids,library=new Map(all('exercises').map(e=>[e.id,e]));
 const row=(key,index)=>{
  const e=library.get(key),name=exerciseName(e)||'Unavailable exercise';
  const attrs=`data-id="${esc(key)}"`;
  const extra=e?.archived?'Archived':e?.deleted?'Unavailable':'';
  return `<li class="collection-member">
   <span>${esc(name)}${extra?`<small>${extra}</small>`:''}</span>
   <div>${iconButton('collection-up','up',`Move ${name} up`,attrs+(index?'':' disabled'))}${iconButton('collection-down','down',`Move ${name} down`,attrs+(index===ids.length-1?' disabled':''))}${iconButton('collection-remove','close',`Remove ${name} from collection`,attrs)}</div>
  </li>`;
 };
 const list=ids.length?`<ol class="collection-members">${ids.map(row).join('')}</ol>`:
  `<div class="collection-empty">${icon('dumbbell')}<strong>No exercises yet</strong><span>Tap + to choose from your library.</span></div>`;
 const body=`<form id="collection-form">
  <label class="field">Name<input name="name" autocomplete="off" maxlength="80" required value="${esc(draft.name)}" placeholder="Collection name" data-focus="collection-name"></label>
  <div class="collection-list-bar"><h3>Exercises${ids.length?` <span>${ids.length}</span>`:''}</h3>${iconButton('collection-add','plus','Add exercises')}</div>${list}
  </form>`;
 const footer=`<p class="collection-save-note" role="status">Saves to this profile on this device.</p>${button('collection-save','Save Collection','primary full',draft.name.trim()&&!m.saving?'':'disabled')}`;
 return window.WorkoutUI.sheet({title:draft.version?'Edit Collection':'New Collection',large:true,body,footer,
  headerLeft:iconButton('collection-back','back','Back'),
  headerRight:draft.version?iconButton('collection-delete','trash','Delete collection'):''});
}
function addCollectionMembers(m){
 const ids=m.draft.exercise_ids,added=new Set(ids);
 const available=exercises().filter(e=>!added.has(e.id)&&!e.deleted).map(e=>e.id);
 if(!available.length){toast('All available exercises are already in this collection.');return;}
 openExercisePicker({pickerIds:available,restoreSelector:'[data-action="collection-add"]',
  onSelectMany:selection=>{ids.push(...selection);}});
}
function changeCollectionMember(m,key,action){
 const ids=m.draft.exercise_ids,index=ids.indexOf(key);
 if(index<0)return;
 const removing=action==='collection-remove',next=removing?index:index+(action==='collection-up'?-1:1);
 if(removing)ids.splice(index,1);
 else if(next>=0&&next<ids.length)[ids[index],ids[next]]=[ids[next],ids[index]];
 const scroll=$('#modal-root .sheet-content').scrollTop;
 renderModal();
 $('#modal-root .sheet-content').scrollTop=scroll;
 const target=$$('.collection-member')[Math.min(next,ids.length-1)];
 const focus=target?.querySelector(`[data-action="${action}"]:enabled`)||target?.querySelector('button:enabled')||$('[data-action="collection-add"]');
 focus?.focus({preventScroll:true});
 target?.scrollIntoView({block:'nearest'});
}
function confirmCollectionClose(m,remove=false){
 openModal({type:'confirm',returnTo:m,danger:true,
  title:remove?'Delete collection?':'Discard changes?',
  message:remove?`Delete “${JSON.parse(m.original).name}” from this device? Your exercises and workout history will stay in place.`:'Your changes to this collection will be lost.',
  confirmLabel:remove?'Delete collection':'Discard changes',
  fn:async()=>{
   if(remove){
    const prompt=state.modal;
    prompt.saving=true;
    try{await store.deleteExerciseCollection(m.draft.id,m.draft.version);}
    finally{prompt.saving=false;}
    state.collectionId=null;
   }
   closeModal(true);render();
   if(remove)window.scrollTo(0,state.collectionsScroll);
   $(remove?'[data-action="collection-new"]':m.restoreSelector)?.focus({preventScroll:true});
  }});
}
async function saveCollection(m,form){
 if(m.saving)return;
 m.draft.name=form.elements.namedItem('name').value;
 m.saving=true;
 const save=$('[data-action="collection-save"]');
 save.disabled=true;
 try{
  const saved=await store.saveExerciseCollection(m.draft);
  closeModal(true);showCollection(saved.id);
 }catch(error){
  const note=$('#modal-root .collection-save-note');
  if(note){note.textContent=error.message;note.classList.add('red');}
  else throw error;
 }finally{m.saving=false;save.disabled=false;}
}
async function previewCollectionRestore(file){
 if(!file)return;
 if(file.size>100*1024*1024)throw Error('Backup is too large.');
 let backup;
 try{backup=JSON.parse(await file.text());}
 catch{throw Error('Choose a Workout device backup in JSON format.');}
 // Retain only the section being restored while the confirmation is open.
 backup={format:backup?.format,exercise_collections:backup?.exercise_collections};
 const preview=store.collectionRestorePreview(backup);
 if(!preview.add){toast('No new collections to restore.');return;}
 if(state.modal||state.tab!=='exercises'||state.exerciseView!=='collections'||state.collectionId)return;
 const count=`${preview.add} collection${preview.add===1?'':'s'}`;
 openModal({type:'confirm',title:'Restore collections?',confirmLabel:'Restore collections',cancelLabel:'Cancel',
  message:`Copy ${count} to this profile? ${preview.skip?`${preview.skip} already present will be skipped. `:''}Your existing collections, exercises and workouts will stay unchanged.`,
  fn:async()=>{
   const prompt=state.modal;
   prompt.saving=true;
   try{await store.restoreExerciseCollections(backup,preview);}
   finally{prompt.saving=false;}
   closeModal(true);render();window.scrollTo(0,0);focusExercisesHeader();toast('Collections restored');
  }});
}

function renderExercises() {
 if(state.exerciseView==='collections')return renderExerciseCollections();
 const rows=exerciseRowsFor(state),count=libraryFilterEntries().length;
 return `${exercisesHeader('Exercises')}${syncMarkup()}${window.WorkoutImportUI.banner()}<div class="exercise-library-search"><div class="search">${icon('search')}<input type="search" placeholder="Search exercises" aria-label="Search exercises" data-search="library" data-focus="library-search" value="${esc(state.query)}" autocomplete="off"></div>${button('library-filters',`${icon('filter')}${count?`<span class="library-filter-count" aria-hidden="true">${count}</span>`:''}`,'icon-button library-filter-button',`aria-label="Filter exercises${count?`, ${count} active`:''}" aria-expanded="${!!state.filtersExpanded}" aria-controls="library-inline-filters"`)}</div>${libraryQuickFilters()}${libraryInlineFilters()}<div data-search-results="library">${exerciseResults(rows)}</div>`;
}
function newSet(source={}) { return {id:id(),type:source.type||'normal',tempo:source.tempo??null,execution_focus:source.execution_focus?clone(source.execution_focus):null,weight:source.weight??null,reps:source.reps??null,duration:source.duration??null,distance:source.distance??null,effort:null,target_effort:source.target_effort?clone(source.target_effort):null,target_reps:source.target_reps?clone(source.target_reps):null,setup:null,completed:false,completed_at:null}; }
function instanceFromExercise(e) {const instance=buildExerciseInstance(e);instance.sets.forEach(s=>s.setup=instance.setup?clone(instance.setup):null);return window.WorkoutMapping.refreshInstance(instance,e);}
function attributionDefault(e){const library=entityById('exercise',e.exercise_id||e.id);return library?window.WorkoutMapping.refreshInstance(e,library):e;}
function buildExerciseInstance(e) { const roleInfo=window.WorkoutPlanner?.rolesInfo(e);const previous=previousInstance(e.id,null,true),sets=previous?.sets.filter(v=>v.completed);return {id:id(),exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,muscle_attribution:e.muscle_attribution?clone(e.muscle_attribution):null,muscle_roles:roleInfo?(roleInfo.source==='unmapped'?null:roleInfo.roles):(e.muscle_roles??null),setup:exerciseSetupsEnabled()?(window.WorkoutSetup?.defaultSetup(e.id)||window.WorkoutSetup?.lastSetup(e.id)||window.WorkoutSetup?.suggestion(previous?.setup)||null):null,notes:'',rest_seconds:90,superset_id:null,sets:sets?.length?sets.map(newSet):[newSet()]}; }
function freshInstances(list) { const groupIds=new Map();return list.map(e=>{if(e.superset_id&&!groupIds.has(e.superset_id))groupIds.set(e.superset_id,id());const withSetups=exerciseSetupsEnabled();const setup=withSetups?(window.WorkoutSetup?.suggestion(e.setup)||window.WorkoutSetup?.defaultSetup(e.exercise_id)||null):null;const source=clone(attributionDefault(withSetups?e:{...e,setup:null,sets:e.sets.map(s=>({...s,setup:null}))}));delete source.import_source;return {...source,setup,id:id(),superset_id:e.superset_id?groupIds.get(e.superset_id):null,sets:e.sets.map(s=>({...newSet(e.import_source&&(!e.import_source.comparison||s.import_source?.uncertain)?{...s,weight:null,distance:null}:s),setup:withSetups?(window.WorkoutSetup?.suggestion(s.setup)||clone(setup)):null}))};}); }
function workoutName(){ const h=new Date().getHours();return `${h<12?'Morning':h<17?'Afternoon':'Evening'} Workout`; }
async function beginWorkout(template=null) { if(template?.adaptive){window.WorkoutAdaptiveUI.open();return;} if(active()){openModal({type:'existing-active',templateId:template?.id||null});return;} const session={id:id(),name:template?.name||workoutName(),template_id:template?.id||null,started_at:now(),ended_at:null,status:'active',notes:template?.notes||'',exercises:freshInstances(template?.exercises||[]),version:0}; const saved=await store.save('session',session);openEditor('session',saved); }
// Add only selected exercises a partner session needs. Existing logged sets stay personal.
async function joinPartnerWorkout(rows,expected,selected){
 await flushEditor();
 const existing=active();
 if((existing?.id||null)!==expected)throw Error('Your active workout changed. Reopen Join to review it.');
 const session=existing?clone(existing):{id:id(),name:workoutName(),template_id:null,started_at:now(),ended_at:null,status:'active',notes:'',exercises:[],version:0};
 const pairs={},away=[],used=new Set();
 for(const row of rows){
  let exercise=session.exercises.find(e=>e.exercise_id===row.exercise_id&&e.measurement===row.measurement&&!used.has(e.id));
  if(!exercise&&!selected.has(row.slot))continue;
  if(!exercise){
   const library=entityById('exercise',row.exercise_id);
   if(!library||library.archived||library.measurement!==row.measurement)throw Error('An exercise is unavailable in your library.');
   exercise=instanceFromExercise(library);
   const personal=exercise.sets;
   exercise.sets=(row.sets.length?row.sets:[{}]).map((target,i)=>{
    const prior=personal[i]||personal.at(-1);
    return {...newSet({...prior,type:target.type,reps:prior?.reps??target.reps,duration:prior?.duration??target.duration}),setup:exercise.setup?clone(exercise.setup):null};
   });
   session.exercises.push(exercise);
  }
  if(!selected.has(row.slot))away.push(exercise.id);
  used.add(exercise.id);pairs[exercise.id]=row.slot;
 }
 if(session.exercises.length>100)throw Error('A workout can hold 100 exercises. Select fewer shared exercises.');
 // Keep unrelated personal slots in place and arrange the shared subsequence
 // in the same occurrence order the participant reviewed in the invitation.
 const ordered=Array.from(used).map(id=>session.exercises.find(ex=>ex.id===id));
 let index=0;
 session.exercises=session.exercises.map(ex=>used.has(ex.id)?ordered[index++]:ex);
 const changed=!existing||existing.exercises.length!==session.exercises.length||
  existing.exercises.some((ex,i)=>ex.id!==session.exercises[i].id);
 const saved=changed?await store.save('session',session):session;
 openEditor('session',saved);
 return {session:saved.id,pairs,away};
}
async function beginAdaptiveWorkout(preview){
 return exclusive(async()=>{if(active()){openEditor('session',active());toast('Finish or cancel your active workout before starting another.');return;}
 const exercises=freshInstances(preview.exercises),session={id:id(),name:preview.source_name,template_id:null,started_at:now(),ended_at:null,status:'active',notes:'',exercises,adaptive_snapshot:window.WorkoutAdaptive.snapshot(preview,exercises),version:0};
 const saved=await store.save('session',session);openEditor('session',saved);
 });
}
async function beginPlannedWorkout(plan){
 if(!plan||plan.archived||!plan.exercises?.length)throw new Error('Add exercises to this day first.');
 const current=active();
 if(current){openEditor('session',current);if(current.source_plan_id!==plan.id)toast('Finish or cancel your active workout before starting this day.');return;}
 const done=all('sessions').find(s=>s.status==='completed'&&s.source_plan_id===plan.id);
 if(done){openEditor('session',done,true);return;}
 const session=window.WorkoutPlanner.buildSession(plan,window.WorkoutPlanner.phaseForDate(store.getState(),plan.date),{id,now:now(),library:all('exercises'),includeSetups:exerciseSetupsEnabled()});
 session.exercises=session.exercises.map(attributionDefault);
 const saved=await store.save('session',session);openEditor('session',saved);
}
async function beginWeeklyWorkout(week,slotId){
 const current=active();if(current){openEditor('session',current);toast('Finish or cancel your active workout before starting another.');return;}
 const session=window.WorkoutPlanner.buildWeeklySession(store.getState(),week,slotId,{id,now:now(),includeSetups:exerciseSetupsEnabled()});
 session.exercises=session.exercises.map(attributionDefault);
 const saved=await store.save('session',session);
 try{localStorage.setItem('workout.weekly-start',JSON.stringify({session:saved.id,slot:slotId}));}catch{}
 openEditor('session',saved);
}
function plannedTargetMarkup(ex,set,index){
 const snapshot=state.editor?.entity?.adaptive_snapshot||state.editor?.entity?.plan_snapshot?.plan;
 if(!snapshot)return '';
 const original=snapshot.exercises.find(e=>e.id===ex.id);
 const target=original?.sets.find(s=>s.id===set.id);
 if(!target)return '';
 const parts=[];
 if(target.weight!=null)parts.push(`${T.format(target.weight,'weight')} ${T.unit('weight')}`);
 if(target.target_reps)parts.push(`${target.target_reps.min}${target.target_reps.max!==target.target_reps.min?'–'+target.target_reps.max:''} reps`);
 else if(target.reps!=null)parts.push(`${fmt(target.reps)} reps`);
 if(target.duration!=null)parts.push(`${fmt(target.duration)} sec`);
 if(target.distance!=null)parts.push(`${T.format(target.distance,'distance')} ${T.unit('distance')}`);
 if(target.target_effort)parts.push(effortLabel(target.target_effort));
 return parts.length?`<div class="planned-set-target" aria-label="Original planned target for set ${index+1}">Planned: ${esc(parts.join(' · '))}</div>`:'';
}
function openEditor(kind,entity,readonly=false,options={}) {
 const show=()=>showEditor(kind,entity,readonly,options);
 return kind==='session'&&entity.status==='active'?show():navigatePage(1,show);
}
function showEditor(kind,entity,readonly,options) { if(kind==='template'&&entity?.adaptive){window.WorkoutAdaptiveUI.open();return;} const chooser=kind==='template'?templateChooserContext():null;rememberTemplateChooser();closeModal(true);if(!state.editor)editorOrigin=window.WorkoutGestures.capture($('#app'),true,kind==='session'&&entity.status==='active');state.editor={kind,entity:clone(entity),readonly,dirty:false,persisting:false,persistError:null,chain:Promise.resolve(),revision:0,notesOpen:false,exerciseNotesOpen:new Set(),...(chooser?{libraryReturn:chooser}:{}),...options};render();window.scrollTo(0,0); }
async function persistEditor() { const editor=state.editor;if(!editor||editor.readonly)return; if(editor.kind==='session'&&editor.entity.status==='active')editor.entity.exercises=editor.entity.exercises.map(ex=>{const library=entityById('exercise',ex.exercise_id);return library?window.WorkoutMapping.refreshInstance(ex,library):ex;}); const snapshot=clone(editor.entity), revision=++editor.revision;editor.dirty=true;editor.persisting=true;editor.persistError=null;
 const pending=editor.chain.catch(()=>{}).then(async()=>{ snapshot.version=editor.entity.version; let saved;if(editor.weeklyContext){const context=editor.weeklyContext,plan=clone(context.plan);if(plan.archived||!plan.slots.some(s=>s.id===context.slotId))throw Error('Reopen this weekly plan before editing.');plan.slots=plan.slots.map(s=>s.id===context.slotId?{...s,template:window.WorkoutPlanner.weeklyTemplateCopy(snapshot)}:s);context.plan=await store.save('weekly_plan',plan);saved={...snapshot,version:context.plan.version,updated_at:context.plan.updated_at};}else saved=await store.save(editor.kind,snapshot);editor.entity.version=saved.version;editor.entity.updated_at=saved.updated_at;if(editor.revision===revision){editor.dirty=false;editor.persisting=false;}updateEditorSaveState();return saved;});editor.chain=pending;pending.catch(e=>{editor.persisting=false;editor.persistError=e.message;updateEditorSaveState();toast('Could not save on this phone. Keep this screen open.');});updateEditorSaveState();return pending;
}
function updateEditorSaveState(){const el=$('[data-editor-save]'),ed=state.editor;if(el&&ed){el.textContent=ed.persistError?'Not saved · '+ed.persistError:ed.persisting?'Saving on this phone…':syncDescription();el.classList.toggle('red',!!ed.persistError);el.hidden=!(ed.persistError||ed.persisting||syncNeedsAttention());}}
function checkEditorFields(){const invalid=$$('.editor input').find(input=>!input.checkValidity());if(invalid){invalid.reportValidity();toast('Correct the highlighted value before continuing');return false;}return true;}
async function flushEditor(){if(state.editor)await state.editor.chain; if(state.editor?.persistError)throw new Error(state.editor.persistError);}
function exerciseInEditor(exId){
 return state.editor?.entity.exercises.find(e=>e.id===exId)||window.WorkoutTogether.draft(exId);
}
async function saveExerciseEdit(exId){
 if(!window.WorkoutTogether.draft(exId))return persistEditor();
 try{window.WorkoutTogether.capture(exId);}
 catch(error){toast('Could not save this draft on your phone. Keep the workout open.');throw error;}
}
async function keepPartnerExercises(session,exercises,order=[]){
 const editor=state.editor;
 if(editor?.entity.id!==session||editor.kind!=='session'||editor.entity.status!=='active')throw Error('Reopen your active workout.');
 const list=editor.entity.exercises;
 const added=exercises.filter(ex=>!list.some(item=>item.id===ex.id));
 if(list.length+added.length>100)throw Error('A workout can hold 100 exercises.');
 // Shared row IDs belong to the plan. Log entries have their own local IDs.
 for(const ex of added){
  const position=order.indexOf(ex.id);
  const next=position<0?null:order.slice(position+1).find(id=>list.some(row=>row.id===id));
  list.splice(next?list.findIndex(row=>row.id===next):list.length,0,{...ex,sets:ex.sets.map(set=>({...set,id:id()}))});
 }
 await persistEditor();
 if(state.editor===editor)render();
}
function renderEditor(){
 const ed=state.editor,e=ed.entity,isTemplate=ed.kind==='template',isActive=!isTemplate&&e.status==='active',readonly=ed.readonly;
 const toolbar=isActive?`${T.preferences().restTimer?button('timer-open',icon('timer'),'icon-button timer-button','aria-label="Rest timer"'):''}${button('minimize-editor',`<span class="handle"></span><span data-editor-elapsed>${duration(elapsed(e))}</span>`,'workout-collapse','aria-label="Minimize workout" title="Tap or drag down to minimize"')}${button('finish-prompt','Finish','finish-button')}`:`${iconButton('minimize-editor','back','Back')}<span class="center-title">${ed.weeklyContext?'Weekly workout':isTemplate?'Edit Template':readonly?'Workout':'Edit Workout'}</span>${readonly?button('edit-history','Edit'):button('save-editor','Save')}`;
 const notes=ed.notesOpen&&!readonly?`<div class="workout-note-editor"><textarea class="note-input" aria-label="Workout notes" placeholder="Workout notes…" rows="2" maxlength="10000" data-editor-field="notes" data-focus="editor-notes">${esc(e.notes)}</textarea>${button('close-workout-note','Done','text-button note-done')}</div>`:'';
 const notePreview=e.notes?button('workout-note',`${icon('note')}<span>${esc(e.notes)}</span>`,'workout-note-preview',`aria-label="${readonly?'Read':'Edit'} workout notes" title="${esc(e.notes)}" aria-expanded="${!!ed.notesOpen}"`):'';
 const started=!isTemplate?new Date(e.started_at):null;
 const shortDate=started?.toLocaleDateString(undefined,{day:'numeric',month:'short',...(started.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})});
 const date=ed.weeklyContext?`<p class="editor-date">${esc(ed.weeklyContext.plan.name)}</p>`:isTemplate?`<input class="folder-input" aria-label="Template folder" placeholder="My Templates · add a folder" data-editor-field="folder" data-focus="editor-folder" maxlength="100" value="${esc(e.folder||'')}">`:`<p class="editor-date" title="${esc(dateLabel(e.started_at,true))}">${icon('calendar')}<span>${esc(shortDate)}</span>${!isActive?`<span class="history-duration">${icon('history')}${duration(elapsed(e))}</span>`:''}</p>`;
 return `<main class="screen editor ${isActive?'active-workout':''} ${readonly?'editor-readonly':''}" ${isActive?'role="dialog" aria-modal="true" aria-label="Active workout"':''}>${isActive?'<div class="workout-controls">':''}<div class="editor-toolbar" ${isActive?'data-sheet-drag-region':''}>${toolbar}</div>${isActive?renderRestBanner()+'</div>':''}<div class="editor-header"><div class="row"><div class="grow">${readonly?`<h1>${esc(e.name)}</h1>`:`<input class="editor-name-input" aria-label="${isTemplate?'Template':'Workout'} name" data-editor-field="name" data-focus="editor-name" maxlength="160" value="${esc(e.name)}">`}</div>${button(ed.reordering?'reorder-exercises':'editor-options',ed.reordering?'Done':'Edit','text-button workout-edit',`aria-label="${ed.reordering?'Done reordering exercises':'Workout options'}"`)}</div><div class="editor-meta">${date}${notePreview}</div>${isActive?'<div data-together-header></div><div data-workout-jam></div><div data-gym-control></div>':''}${e.adaptive_snapshot?`<details class="adaptive-origin"><summary>Adaptive · ${esc(e.adaptive_snapshot.template_name)}</summary><p class="sheet-note">Frozen at start from ${esc(e.adaptive_snapshot.source_name)}. Editing this workout does not change the rotation or its source templates.</p>${e.adaptive_snapshot.reasons.map(r=>`<p class="small muted">${esc(r)}</p>`).join('')}</details>`:''}${readonly&&ed.notesOpen?`<p class="view-note workout-note-full">${esc(e.notes)}</p>`:notes}</div>${ed.reordering?'<p class="exercise-reorder-hint" role="status">Drag the handles to reorder exercises.</p>':''}<div ${!readonly&&ed.reordering?'data-reorder-list="exercises"':isActive?'data-together-list':''}>${e.exercises.map((ex,i)=>renderExerciseCard(ex,i)).join('')}</div><div class="editor-actions ${e.exercises.length?'':'is-empty'}">${!readonly?button('add-exercises','Add Exercises','secondary full'):button('repeat-workout','Perform Again','secondary full',`data-id="${esc(e.id)}"`)}${isActive?button('cancel-workout-prompt','Cancel Workout','danger-soft full'):''}</div><div class="save-state" data-editor-save ${syncNeedsAttention()||ed.persistError?'':'hidden'}>${esc(syncDescription())}</div></main>`;
}
function workoutSetHeader(measurement,rirColumn,isTemplate=false){
 const one=['reps','duration'].includes(measurement);
 const unit1=measurement==='reps'?'Reps':measurement==='duration'?'Seconds':measurement==='distance_duration'?T.unit('distance'):(measurement==='assisted_bodyweight'?'−':measurement==='weighted_bodyweight'?'+':'')+T.unit('weight'),unit2=measurement==='distance_duration'?'Seconds':'Reps';
 return `<div class="set-row header ${one?'one-value':''}"><span>Set</span><span class="previous">Previous</span><span>${unit1}</span>${!one?`<span>${unit2}</span>`:''}${rirColumn?'<span>RIR</span>':''}<span>${isTemplate?'':icon('check')}</span></div>`;
}
function renderExerciseCard(ex,index,ed=state.editor){
 const draft=window.WorkoutTogether.draft(ex.id)===ex;
 const name=ed.kind==='session'&&ed.entity.status==='completed'?ex.name:exerciseName(ex);
 const readonly=ed.readonly,isTemplate=ed.kind==='template',one=['reps','duration'].includes(ex.measurement),prev=ed.preview?null:previousInstance(ex.exercise_id,ed.entity.id,true),completedPrev=prev?.sets.filter(s=>s.completed)||[];
 const rirColumn=hasRirColumn(ed,ex);

 const notes=readonly?(ex.notes?`<p class="view-note">${esc(ex.notes)}</p>`:''):(ex.notes||ed.exerciseNotesOpen?.has(ex.id))?`<textarea class="note-input" aria-label="${esc(name)} notes" placeholder="Add notes…" rows="1" maxlength="5000" data-exercise-field="notes" data-ex-id="${esc(ex.id)}" data-focus="ex-note-${esc(ex.id)}">${esc(ex.notes)}</textarea>`:'';
 const rest=ex.rest_seconds?duration(ex.rest_seconds):'Off';
 return `<section class="exercise-card ${ex.superset_id&&(readonly||T.preferences().supersetsEnabled)?'superset':''}" data-exercise-card="${esc(ex.id)}" ${readonly?'':`data-reorder-key="${esc(ex.id)}"`}><div class="exercise-heading">${button('exercise-detail',esc(name),'exercise-title grow',`data-id="${esc(ex.exercise_id)}"`)}${!readonly?`<div class="exercise-tools">${ed.reordering?reorderHandle(name):''}${iconButton('exercise-options','more','Exercise options',`data-ex-id="${esc(ex.id)}"`)}</div>`:''}</div>${ex.superset_id&&(readonly||T.preferences().supersetsEnabled)?`<span class="superset-marker">Superset ${String.fromCharCode(65+[...new Set(ed.entity.exercises.map(e=>e.superset_id).filter(Boolean))].indexOf(ex.superset_id))}</span>`:''}${ed.kind==='session'&&ed.entity.status==='active'&&!readonly?`<div data-together-slot="${esc(ex.id)}"></div>`:''}${notes}${exerciseSetupsEnabled()?window.WorkoutSetup.card(ex,readonly,isTemplate):''}<div class="set-table${rirColumn?' with-rir-column':''}">${workoutSetHeader(ex.measurement,rirColumn,isTemplate)}${ex.sets.map((set,i)=>{const p=completedPrev[i]||completedPrev.at(-1);return `<div class="set-entry" data-set-entry="${esc(set.id)}">${!readonly?`<div class="set-swipe" data-swipe-set>${button('delete-set',icon('trash'),'set-swipe-delete',`data-ex-id="${esc(ex.id)}" data-set-id="${esc(set.id)}" aria-label="Delete set ${i+1}" tabindex="-1" aria-hidden="true"`)}`:''}<div class="set-row ${one?'one-value':''} ${set.completed?'complete':''}">${button('set-options',set.type==='warmup'?'W':set.type==='drop'?'D':set.type==='failure'?'F':i+1,'set-number '+set.type,`data-ex-id="${esc(ex.id)}" data-set-id="${esc(set.id)}" ${readonly?'disabled':'aria-keyshortcuts="Delete"'} aria-label="Set ${i+1}, ${esc(set.type)} options"`)}${previousSetMarkup(p,ex,set,i)}${setInput(ex,set,one?(ex.measurement==='reps'?'reps':'duration'):(ex.measurement==='distance_duration'?'distance':'weight'),readonly,isTemplate,rirColumn)}${one?'':setInput(ex,set,ex.measurement==='distance_duration'?'duration':'reps',readonly,isTemplate,rirColumn)}${rirColumn?setEffortMarkup(ex,set,i,readonly,isTemplate,true):''}${isTemplate?'<span class="template-check"></span>':button('toggle-set',icon('check'),'set-check',`data-ex-id="${esc(ex.id)}" data-set-id="${esc(set.id)}" aria-label="${set.completed?'Uncomplete':'Complete'} set ${i+1}" aria-pressed="${set.completed}" ${readonly||draft?'disabled':''}`)}</div>${!readonly?'</div>':''}${set.tempo?`<p class="sheet-note set-tempo-summary">Tempo · ${esc(set.tempo)}</p>`:''}${readonly&&set.execution_focus?`<p class="sheet-note set-execution-summary">Execution · ${esc(T.executionLabel(set.execution_focus,true))}</p>`:''}${window.WorkoutSetup?.setMarkup(set)||''}${ed.preview && set.target_reps ? '<p class="sheet-note">Target: '+esc(set.target_reps.min)+'–'+esc(set.target_reps.max)+' reps</p>' : ed.preview?'':plannedTargetMarkup(ex,set,i)}</div>`;}).join('')}</div>${!readonly?`${T.preferences().restTimer?button('rest-options',`<span>${rest}</span>`,'rest-divider',`data-ex-id="${esc(ex.id)}" aria-label="Rest timer for ${esc(name)}, ${rest}"`):''}${button('add-set',`+ Add Set${T.preferences().restTimer&&ex.rest_seconds?' ('+rest+')':''}`,'add-set',`data-ex-id="${esc(ex.id)}"`)}`:''}</section>`;
}
function setInput(ex,s,field,readonly,isTemplate,rirColumn){const converted=field==='weight'||field==='distance';const control=`<input type="number" inputmode="${setKeypad&&!readonly?'none':field==='reps'||field==='duration'?'numeric':'decimal'}" min="0" max="${field==='reps'?100000:field==='duration'?604800:T.toDisplay(10000,field)}" step="${field==='reps'||field==='duration'?'1':'any'}" aria-label="${esc(ex.name)} set ${ex.sets.indexOf(s)+1} ${field}" placeholder="" value="${converted?T.input(s[field],field):s[field]??''}" data-unit-system="${T.preferences().unitSystem}" data-set-field="${field}" data-ex-id="${esc(ex.id)}" data-set-id="${esc(s.id)}" data-focus="set-${esc(s.id)}-${field}" ${readonly?'disabled':''}>`;
 const input=setKeypad&&!readonly?`<span class="set-pad-cell" tabindex="-1">${control}</span>`:control;
 return !rirColumn&&['reps','duration'].includes(field)?`<div class="set-value-cell">${setEffortMarkup(ex,s,ex.sets.indexOf(s),readonly,isTemplate)}${input}</div>`:input;
}
function renderRestBanner(){if(!T.preferences().restTimer||!timer||timer.until<Date.now()-10000)return '';return `<div class="rest-banner" data-rest-banner>${icon('timer')}<strong data-rest-count>${duration((timer.until-Date.now())/1000)}</strong><span class="grow small">Rest</span>${button('timer-minus','−15s','text-button')}${button('timer-plus','+15s','text-button')}${iconButton('timer-stop','close','Stop rest timer')}</div>`;}
function templateChooserContext(modal=state.modal){const seen=new Set();while(modal&&!seen.has(modal)){if(modal.type==='quick-templates')return modal;seen.add(modal);modal=modal.returnTo;}return null;}
function rememberTemplateChooser(){if(state.modal?.type!=='quick-templates')return;const root=$('#modal-root');state.modal.scroll=root.querySelector('.sheet-content')?.scrollTop||0;const el=document.activeElement;if(root.contains(el)&&el?.dataset.action)state.modal.focus={action:el.dataset.action,id:el.dataset.id,folder:el.dataset.folder};}
function openModal(modal){const parent=state.modal;
 if(parent?.type==='groups-shared-profile'&&modal!==parent&&!modal.returnTo)modal.returnTo=parent;
 if(parent?.type==='settings'&&parent.section==='import-export'&&modal?.section==='import-source'){
  parent.importSource=modal.importSource;return navigateSettings(parent,'import-source');
 }
 if(parent?.type==='set-options')setKeypad?.close({immediate:true});if(modal!==parent&&templateChooserContext(parent)&&!templateChooserContext(modal)){rememberTemplateChooser();modal.returnTo=parent;}if(parent&&modal!==parent&&modal.returnTo===parent&&!modalOrigins.has(parent))modalOrigins.set(parent,window.WorkoutGestures.capture($('#modal-root')));
 state.modal=modal;renderModal();
 if(modal.messagePage)window.WorkoutMotion.slideMessage($('#modal-root .sheet'),modalOrigins.get(parent),1);
}
function openQuickMenu(modal,trigger){
 const action=trigger.dataset.action,ex=trigger.dataset.exId,set=trigger.dataset.setId;
 const selector=`[data-action="${CSS.escape(action)}"]${ex?`[data-ex-id="${CSS.escape(ex)}"]`:''}${set?`[data-set-id="${CSS.escape(set)}"]`:''}`;
 openModal({...modal,quick:true,anchorSelector:selector,restoreSelector:selector});
}
function quickCard(title,body,extra=''){
 return window.WorkoutUI.sheet({title,body,variant:'quick',className:extra,headingHidden:extra==='set-options-sheet'});
}
// Paint only the title glyphs above the scrim. The real button keeps focus
// and the backdrop still receives taps across the whole header.
function paintMenuTitle(layer,trigger){
 let caption=layer.querySelector('.title-menu-caption');
 if(!caption){
  caption=document.createElement('span');
  caption.className='title-menu-caption';
  caption.setAttribute('aria-hidden','true');
  caption.inert=true;
  caption.append(document.createElement('span'),trigger.querySelector('.icon').cloneNode(true));
  layer.prepend(caption);
 }
 const frame=layer.getBoundingClientRect();
 for(const [index,source] of Array.from(trigger.children).entries()){
  const copy=caption.children[index],box=source.getBoundingClientRect(),style=getComputedStyle(source);
  Object.assign(copy.style,{left:(box.left-frame.left)+'px',top:(box.top-frame.top)+'px',width:box.width+'px',height:box.height+'px',color:style.color});
  if(index===0){
   copy.textContent=source.textContent;
   Object.assign(copy.style,{fontFamily:style.fontFamily,fontSize:style.fontSize,fontWeight:style.fontWeight,lineHeight:style.lineHeight,letterSpacing:style.letterSpacing,whiteSpace:style.whiteSpace,overflow:style.overflow,textOverflow:style.textOverflow,overflowWrap:style.overflowWrap,textAlign:style.textAlign});
  }
 }
}
let quickCardObserver=null;
function positionQuickCard(){
 const m=state.modal,card=$('#modal-root .quick-card');if(!m?.quick||!card)return;
 const viewport=window.visualViewport,left=viewport?.offsetLeft||0,top=viewport?.offsetTop||0,width=viewport?.width||innerWidth,height=viewport?.height||innerHeight;
 const safe=Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top'))||0,edge=12,minY=top+Math.max(edge,safe),maxY=top+height-edge;
 const pad=$('#modal-root .set-pad-dock:not([inert])');
 const limit=maxY-(pad?.offsetHeight||0);
 if(card.classList.contains('title-view-menu')){
  const trigger=$(m.anchorSelector);
  if(!trigger)return;
  const anchor=trigger.getBoundingClientRect();
  paintMenuTitle(card.parentElement,trigger);
  const menuWidth=Math.min(268,width-2*edge);
  const y=Math.max(minY,Math.min(anchor.bottom+4,maxY-44));
  card.style.width=menuWidth+'px';
  const x=Math.max(left+edge,Math.min(anchor.left,left+width-edge-menuWidth));
  card.style.left=x+'px';
  card.style.top=y+'px';
  card.style.maxHeight=(maxY-y)+'px';
  return;
 }
 card.style.width=Math.min(m.type==='set-options'?202:340,width-2*edge)+'px';card.style.maxHeight=Math.max(44,limit-minY)+'px';
 const anchor=$(m.anchorSelector),rect=anchor?.getBoundingClientRect(),w=card.offsetWidth,h=card.offsetHeight;
 if(pad){
  // Short viewports scroll the choices, with the invoking row kept in reach.
  const list=card.querySelector('.sheet-content'),source=card.querySelector('[aria-expanded=true]');
  if(source){
   const box=source.getBoundingClientRect(),frame=list.getBoundingClientRect();
   list.scrollTop+=Math.max(0,box.bottom-frame.bottom)+Math.min(0,box.top-frame.top);
  }
 }
 const x=rect?(m.type==='set-options'?rect.left:rect.right-w):left+(width-w)/2;
 let y=rect?rect.bottom+8:minY+(maxY-minY-h)/2;
 if(rect&&y+h>maxY&&rect.top-h-8>=minY)y=rect.top-h-8;
 card.style.left=Math.max(left+edge,Math.min(x,left+width-w-edge))+'px';
 // Keep the natural anchor and move only as far as the keypad requires.
 const next=Math.max(minY,Math.min(y,limit-h));
 if(card.style.top&&m.type==='set-options'&&window.WorkoutMotion){
  if(Math.abs(parseFloat(card.style.top)-next)>.5)window.WorkoutMotion.moveMenu(card,next,!!pad);
 }else card.style.top=next+'px';
}
window.addEventListener('resize',positionQuickCard);
window.visualViewport?.addEventListener('resize',positionQuickCard);
window.visualViewport?.addEventListener('scroll',positionQuickCard);
function closeTemplateModal(){const chooser=templateChooserContext();state.modal=chooser;renderModal();}

function closeModal(all=false,swiped=false){
 const outgoing=!all&&!swiped&&state.modal?.messagePage&&!window.WorkoutMotion.reduced()?window.WorkoutGestures.capture($('#modal-root')):null;
 const restoreSelector=state.modal?.restoreSelector;const restoreLauncher=state.modal?.type==='onboarding';state.modal=all?null:state.modal?.returnTo||null;if(state.modal?.workspace)state.modal=null;renderModal();
 if(outgoing)window.WorkoutMotion.slideMessage($('#modal-root .sheet'),outgoing,-1);
 if(restoreLauncher)$('#modal-root [data-action="onboarding-v2-configure"]')?.focus({preventScroll:true});if(restoreSelector)(state.modal?$('#modal-root'):$('#app'))?.querySelector(restoreSelector)?.focus({preventScroll:true});}
async function dismissModal(beforeDismiss){
 if(state.modal?.type==='collection-form'){
  const m=state.modal;
  if(m.saving)return;
  if(JSON.stringify(m.draft)!==m.original){confirmCollectionClose(m);return;}
 }
 if(state.modal?.type==='exercise-form'&&state.modal.entity&&exerciseValues()!==state.modal.originalValues){
  $('#exercise-discard').showModal();
  return;
 }
 if(state.modal?.saving||(state.modal?.type==='onboarding'&&state.modal.live))return;const modal=state.modal,layer=$('#modal-root .modal-backdrop');const commit=()=>{if(state.modal===modal&&$('#modal-root .modal-backdrop')===layer)closeModal(false,!!beforeDismiss);};if(modal?.messagePage&&!beforeDismiss){commit();}else if(beforeDismiss){if(await beforeDismiss())commit();}else if(window.WorkoutMotion?.changingPage()){commit();}else if(modal?.quick){window.WorkoutMotion?.reset('quick-card');commit();}else if(window.WorkoutMotion){window.WorkoutGestures.show(modalOrigins.get(modal?.returnTo),'sheet');await window.WorkoutMotion.dismiss(layer,commit);}else commit();}
function sheet(title,body,footer='',large=false,headerRight='',className=''){return window.WorkoutUI.sheet({title,body,footer,large,headerRight,className});}
function mountAnatomy(element,exerciseId=null){if(element)window.WorkoutAnatomy?.open(element,{getData:()=>store.getState(),subscribe:cb=>store.subscribe(cb),exerciseId,initialMode:element.dataset.anatomyInitialMode,dashboard:element.classList.contains('dashboard-anatomy-root')})?.then(()=>pinDashboardControls(element.closest('.dashboard-modules>.dashboard-module')));}
const largeTasks=new Set(['settings','collection-form','picker','dashboard-widgets','profile-widget-library']);
function largeTaskOwner(modal){
 if(!modal)return null;
 if(largeTasks.has(modal.type))return modal;
 return largeTaskOwner(modal.returnTo);
}
function prepareTaskSheet(m){
 const owner=largeTaskOwner(m),panel=$('#modal-root .sheet');
 if(panel?.classList.contains('library-destination')||!owner||!panel?.matches('.large,.settings-page'))return null;
 panel.classList.add('large-task-sheet');
 const slot=panel.querySelector('.sheet-heading-side');
 const hasBack=panel.querySelector('[data-action="settings-back"],[data-widget-library-back]');
 if(slot&&!slot.childElementCount&&!hasBack&&(m.returnTo||m.type==='picker'&&state.editor)){
  slot.innerHTML=button('task-back',icon('back'),'icon-button', 'aria-label="Back"');
 }
 return owner;
}
function navigateSettings(m,section){
 if(section===m.section)return;
 (m.sectionTrail??=[]).push({from:m.section,to:section,scroll:$('.settings-page .sheet-content')?.scrollTop||0});

 m.section=section;normalizeSettingsDestination(m);
 m.sectionTrail.at(-1).to=m.section;
 renderModal();
 const box=$('.settings-page .sheet-content'),q=m.query?.trim().toLowerCase();
 if(!box)return;
 box.scrollTop=0;
 const match=q&&[...box.querySelectorAll('label,button,h3,.appearance-row')].find(el=>el.textContent.toLowerCase().includes(q));
 if(match){match.classList.add('settings-match');match.scrollIntoView({block:'center'});}

}
function renderModal(){quickCardObserver?.disconnect();quickCardObserver=null;if(state.modal||$('#modal-root .set-pad-dock'))setKeypad?.close({immediate:true});window.WorkoutGroupsUI?.cancelSocialContent();window.WorkoutMotion?.cancelTab();window.WorkoutGestures?.reset();const snap=focusSnapshot(),m=state.modal;const profileScroll=m?.type==='groups-shared-profile'?$('#modal-root .shared-profile-window .sheet-content')?.scrollTop:undefined;normalizeSettingsDestination(m);const returning=m&&modalOrigins.get(m);if(returning){const viewer=$('#modal-root #anatomy-root');if(viewer)window.WorkoutAnatomy?.close(viewer);window.WorkoutGestures.restore(returning,$('#modal-root'));modalOrigins.delete(m);}if(!m)discardModalOrigins();if(m?.type==='anatomy'&&$('#anatomy-root')){if(returning&&$('#anatomy-root').dataset.state!=='ready')mountAnatomy($('#anatomy-root'),m.exerciseId);return;}const previousViewer=$('#modal-root #anatomy-root');if(previousViewer)window.WorkoutAnatomy?.close(previousViewer);document.body.classList.toggle('modal-open',!!m);$('#modal-root').innerHTML=m?modalMarkup(m):'';
 document.querySelectorAll('[data-training-trigger],[data-exercises-trigger]').forEach(trigger=>trigger.setAttribute('aria-expanded',String(m?.type===trigger.dataset.action)));
 const task=prepareTaskSheet(m);
 if(m?.type==='exercise-form'&&m.entity)m.originalValues??=exerciseValues();
 if(m?.type==='share-live-workout')window.WorkoutSharing.update();
 if(m?.messagePage)$('#modal-root .sheet')?.setAttribute('data-message-page','');
 if(m?.type==='settings'&&m.section==='main')filterSettings();restoreFocus(snap);if(m?.quick){positionQuickCard();quickCardObserver=new ResizeObserver(positionQuickCard);quickCardObserver.observe($('#modal-root .quick-card'));quickCardObserver.observe($('#modal-root .quick-card .sheet-content'));window.WorkoutMotion?.[returning?'settle':'enter']($('#modal-root .quick-card'),m.type,'quick-card');}else{window.WorkoutMotion?.reset('quick-card');if(m)window.WorkoutMotion?.[returning||m.messagePage?'settle':'enter']($('#modal-root .sheet'),task?.type||m.type,'sheet');else window.WorkoutMotion?.reset('sheet');}if(m&&(!snap||m.quick)){const el=$('#modal-root .title-view-menu [aria-current="page"]')||$('#modal-root .library-destination .sheet-footer button:not(:disabled)')||$('#modal-root button')||$('#modal-root .quick-card');el?.focus({preventScroll:true});}if(m?.type==='anatomy')mountAnatomy($('#anatomy-root'),m.exerciseId);if(m?.type==='quick-templates'){const root=$('#modal-root');root.querySelector('.sheet-content').scrollTop=m.scroll||0;if(m.focus)[...root.querySelectorAll('[data-action]')].find(el=>el.dataset.action===m.focus.action&&el.dataset.id===m.focus.id&&el.dataset.folder===m.focus.folder)?.focus({preventScroll:true});}if(m?.settingsAnchor){focusSettingsGroup(m.settingsAnchor);delete m.settingsAnchor;}window.WorkoutLibraryBrowser.afterRender(m);window.WorkoutDashboardBrowser.afterRender(m);window.WorkoutProfileWidgets.afterRender(m);window.WorkoutDashboardPresets.afterRender(m);window.WorkoutWidgetEditor.syncCharts();window.WorkoutFlourishStudio.sync();const scroll=returning?.sheetScroll??profileScroll;if(scroll!=null&&$('#modal-root .sheet-content'))$('#modal-root .sheet-content').scrollTop=scroll;}
function actionRow(action,label,im='more',attrs='',danger=false){return button(action,icon(im)+`<span>${esc(label)}</span>`,danger?'red':'',attrs);}
function previewTemplate(entity){
 const ed={entity,readonly:true,kind:'template',preview:true};
 return `<section class="editor editor-readonly"><div class="editor-header"><h1>${esc(entity.name)}</h1></div>${entity.exercises.map((ex,i)=>renderExerciseCard(ex,i,ed)).join('')}</section>`;
}
function trainingPreview(kind,entity){
 const wrapper=document.createElement('div');
 wrapper.innerHTML=kind==='template'?previewTemplate(entity):window.WorkoutWeeklyUI.render(entity);
 if(kind==='weekly'){
  wrapper.querySelector('.wk-back-row')?.remove();
  for(const control of wrapper.querySelectorAll('[data-weekly-action]')){
   const slot=entity.slots.find(s=>s.id===control.dataset.slot);
   if(control.dataset.weeklyAction==='edit-template' && slot?.template){
    const details=document.createElement('details');
    details.innerHTML='<summary>'+esc(slot.template.name)+'</summary>'+previewTemplate(slot.template);
    control.replaceWith(details);
   }else control.remove();
  }
 }
 for(const el of wrapper.querySelectorAll('button,input,select,textarea')){
  el.disabled=true;
  el.removeAttribute('data-action');
 }
 for(const el of wrapper.querySelectorAll('[data-weekly-section]'))el.removeAttribute('data-weekly-section');
 return wrapper.innerHTML;
}
window.WorkoutDestinationPreview={training:trainingPreview};
function splitLibraryMarkup(m){
 const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
 const lib=window.WorkoutSplitLibrary,single=m.kind==='template',items=single?lib.singles:lib.packs,item=items.find(x=>x.id===m.id),p=single?item?.pack:item,title=single?'Pre-made templates':'Pre-made weekly plans',goal=m.goal||'All',collection=m.collection||'starter';
 const back=button(m.browserReturn?'library-browser-back':'split-browse',m.browserReturn?'‹ Back to library':'‹ '+title,'text-button',`data-kind="${single?'template':'weekly'}" data-goal="${esc(goal)}" data-collection="${esc(collection)}"`);
 if(!item){const rows=items.filter(x=>{const pack=single?x.pack:x;return (goal==='All'||pack.goal===goal)&&(collection==='all'||(collection==='starter'?pack.starter:collection==='optional'?!pack.starter:lib.isDownloaded(pack.id)));});return sheet(title,`<div class="segmented preset-collections" role="group" aria-label="Pack collection">${[['starter','Starter'],['all','All packs'],['downloaded','Downloaded']].map(([key,label])=>button('pack-collection',label,collection===key?'selected':'',`data-collection="${key}" aria-pressed="${collection===key}"`)).join('')}</div><p class="sheet-note">${collection==='starter'?'A small collection included with the app. Add only the workouts you want.':collection==='downloaded'?'Downloaded packs are available offline on this device. Adding workouts to your library is a separate step.':'Preview a pack, download it, then choose what to add to your library.'}</p><label class="preset-goal-filter">Goal<select data-pack-goal aria-label="Training goal">${['All','Strength','Hypertrophy','Functional strength'].map(g=>`<option ${g===goal?'selected':''}>${esc(g)}</option>`).join('')}</select></label><div class="preset-grid">${rows.map(x=>{const pack=single?x.pack:x,added=single?lib.singleInstalled(x,state.store):lib.installed(pack,state.store);return button('split-preview',`${icon(single?'dumbbell':'calendar')}<strong>${esc(x.name)}</strong><span class="preset-meta">${single?(x.exercises?.length??x.exerciseCount)+' exercises':x.days.length+' days / week'}</span><span class="preset-status">${added?(added.archived?'Archived · View':'Added · View'):pack.starter?'Included · Preview':lib.isDownloaded(pack.id)?'Downloaded · Preview':'Download pack →'}</span>`,'preset-card split-card',`data-id="${esc(x.id)}" aria-label="Preview ${esc(x.name)}${single?' from '+esc(pack.name):''}"`);}).join('')}</div>${rows.length?'':'<p class="sheet-note">No packs in this view. Choose another collection to browse available packs.</p>'}`,'',true);}
 const ready=lib.isReady(p.id),added=(m.savedId?all(single?'templates':'weekly_plans').find(x=>x.id===m.savedId):null)||(single?lib.singleInstalled(item,state.store):lib.installed(p,state.store)),selectedDays=single?[item]:p.days,missing=ready?lib.available({days:selectedDays},state.store):[];
 const previewSheet=(name,body,footer)=>sheet(name,body,back+footer,true,'','library-destination');
 const summary=`<p class="small muted">${esc(p.goal)} · ${single?'From '+esc(p.name):p.days.length+' days/week'}</p><p>${esc(p.description)}</p><p><strong>Experience:</strong> ${esc(p.level)}</p><p><strong>Equipment:</strong> ${esc(p.equipment)}</p>`;
 const error=m.error?`<p role="alert" class="notice">${esc(m.error)}</p>`:'';
 const savedNote=added?`<p role="status">Already added${added.archived?' and archived':''}. Your saved edits are kept. ${m.browserReturn?'Find your saved copy in Added.':'Manage saved items in Settings → Features → Templates → Manage templates & weekly plans.'}</p>`:'';
 if(!ready)return previewSheet(item.name,`${summary}<h3>In this pack</h3>${p.days.map(d=>`<div class="record-row"><span>${esc(d.name)}</span><strong>${d.exerciseCount} exercises</strong></div>`).join('')}<p class="sheet-note">Download <strong>${esc(p.name)}</strong> (${p.days.length} workouts) to view the prescriptions and use them offline. ${single?'You can then choose individual templates.':'Downloading adds the plan and its day templates to your library.'}</p>${savedNote}${error}`,button('pack-download',m.downloading?'Downloading…':'Download pack','primary full',`data-pack="${esc(p.id)}" ${m.downloading?'disabled':''}`),true);
 const prescriptions=selectedDays.map(d=>`<details class="split-day" ${single?'open':''}><summary>${single?'Exercises':days[d.weekday]+' · '+esc(d.name)} <span class="small muted">${d.exercises.reduce((n,e)=>n+e.sets,0)} sets</span></summary><ul>${d.exercises.map(e=>`<li><strong>${esc(state.store.exercises.find(x=>x.id===e.key)?.name||e.key)}</strong><br>${e.sets} × ${e.min}–${e.max} reps · ${e.rir} RIR · ${e.rest}s rest</li>`).join('')}</ul></details>`).join('');
 let destination='';
 if(!missing.length){
  const previewData={...state.store,templates:[],weekly_plans:[]};
  const entity=single?lib.prepareSingle(item.id,previewData)[0].entity:lib.preview(item.id,previewData);
  destination=trainingPreview(m.kind,entity);
 }
 return previewSheet(item.name,`${destination}<details class="split-day"><summary>About this ${single?'template':'plan'}</summary>${summary}<p class="sheet-note">${p.starter?'Included Starter collection':'Downloaded on this device'} · Available offline</p>${p.guidance?`<p class="sheet-note">${esc(p.guidance)}</p>`:''}${prescriptions}<h3>Progression & recovery</h3><p>${esc(p.progression)}</p><p class="sheet-note">Working sets are prescribed; warm up as needed. Loads and completed reps start blank. Added copies are editable.</p><details class="split-day"><summary>Evidence & programming choices</summary><p>${esc(lib.principles)}</p>${p.sources.map(s=>`<p><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a></p>`).join('')}</details></details>${!single&&!added?`<label class="field">Link periodization period (optional)<select id="split-phase"><option value="">Not linked</option>${all('phases').filter(x=>!x.archived).map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label>`:''}${missing.length&&!added?'<p role="status">Required exercises are unavailable. Sync your exercise library or restore its archived exercises.</p>':''}${savedNote}${!p.starter?button('pack-remove','Remove download','text-button',`data-pack="${esc(p.id)}"`):''}${error}`,!prefs().templates&&!(m.browserReturn&&!single&&window.WorkoutSetupApplication.focused(prefs()))?button('open-template-settings','Enable Templates to add','secondary full'):button('split-download',added?'Already added':single?'Add to My templates':'Add to My plans','primary full',`data-id="${esc(item.id)}" ${added||missing.length?'disabled':''}`),true);
}
document.addEventListener('change',event=>{if(event.target.hasAttribute('data-pack-goal')&&state.modal?.type==='split-library'){state.modal.goal=event.target.value;renderModal();}});
document.addEventListener('workout-library-archive',e=>{if(prefs().templates)libraryChangePrompt(e.detail.kind,[e.detail.id],true);});
document.addEventListener('workout-library-delete',e=>{if(prefs().templates)libraryDeletePrompt(e.detail.kind,[e.detail.id]);});
const libraryCollection=kind=>kind==='weekly_plan'?'weekly_plans':'templates';
function libraryRows(m){return all(libraryCollection(m.kind)).filter(x=>m.filter==='all'||(m.filter==='archived'?x.archived:!x.archived)).sort((a,b)=>a.name.localeCompare(b.name));}
function libraryManageMarkup(m){
 const rows=libraryRows(m),selected=m.selected||[],kind=m.kind;
 return sheet('Manage library',`<div class="segmented" role="group" aria-label="Library type">${[['template','Templates'],['weekly_plan','Weekly plans']].map(([key,label])=>button('library-kind',label,key===kind?'selected':'',`data-kind="${key}" aria-pressed="${key===kind}"`)).join('')}</div><div class="split-filters" role="group" aria-label="Archive filter">${[['active','Active'],['archived','Archived'],['all','All']].map(([key,label])=>button('library-filter',label,'secondary',`data-filter="${key}" aria-pressed="${key===m.filter}"`)).join('')}</div><div class="library-selection">${button('library-select-all',rows.length&&rows.every(x=>selected.includes(x.id))?'Clear selection':'Select all','text-button',rows.length?'':'disabled')}<span role="status">${selected.length} selected</span></div><div class="library-rows">${rows.map(x=>`<article class="library-row"><label><input type="checkbox" data-library-select="${esc(x.id)}" aria-label="Select ${esc(x.name)}" ${selected.includes(x.id)?'checked':''}><span><strong>${esc(x.name)}</strong><small>${x.archived?'Archived':'Active'} · ${kind==='template'?x.exercises.length+' exercises':x.slots.length+' sessions'}</small></span></label>${button('library-change',x.archived?'Restore':'Archive','text-button',`data-id="${esc(x.id)}" data-archived="${!x.archived}"`)}${button('library-delete','Delete','text-button danger',`data-id="${esc(x.id)}"`)}</article>`).join('')||'<p class="sheet-note">No items in this view.</p>'}</div>`,`${button('library-change','Archive selected','secondary',`data-archived="true" ${selected.some(id=>rows.some(x=>x.id===id&&!x.archived))?'':'disabled'}`)}${button('library-change','Restore selected','secondary',`data-archived="false" ${selected.some(id=>rows.some(x=>x.id===id&&x.archived))?'':'disabled'}`)}${button('library-delete','Delete selected','danger-soft',selected.length?'':'disabled')}`,true);
}
function libraryChangePrompt(kind,ids,archived,returnTo=null){
 const records=all(libraryCollection(kind)).filter(x=>ids.includes(x.id)&&!!x.archived!==archived);if(!records.length)return;
 const affected=kind==='template'&&archived?all('weekly_plans').filter(p=>!p.archived&&p.slots.some(s=>s.id.startsWith('linked-')&&ids.includes(s.template_id))):[];
 openModal({type:'library-confirm',kind,ids:records.map(x=>x.id),archived,returnTo,affected:affected.map(p=>p.name)});
}
function libraryDeletePrompt(kind,ids,returnTo=null){
 const records=all(libraryCollection(kind)).filter(x=>ids.includes(x.id));if(!records.length)return;
 const affected=kind==='template'?all('weekly_plans').filter(p=>p.slots.some(s=>ids.includes(s.template_id))):[];
 openModal({type:'library-delete-confirm',kind,records:clone(records),returnTo,affected:affected.map(p=>p.name),plans:clone(affected)});
}
function libraryDeleteMarkup(m){return sheet('Delete '+(m.kind==='template'?'template':'weekly plan')+(m.records.length>1?'s':'')+'?',`<p>Delete ${m.records.map(x=>esc(x.name)).join(', ')} from your library and Archive? This cannot be undone. Recorded workouts are kept.</p>${m.kind==='weekly_plan'?'<p class="sheet-note">Separate library templates are kept.</p>':''}${m.affected.length?`<p class="notice">Deleting this selection also removes its workouts from ${m.affected.map(esc).join(', ')}.</p>`:''}<div class="stack">${button('library-delete-apply','Delete','danger-soft full')}${button('close-modal','Cancel','secondary full')}</div>`);}
async function applyLibraryDelete(m){
 // Use the versions shown by the confirmation; a changed item requires review again.
 const ids=new Set(m.records.map(x=>x.id));
 const affected=m.kind==='template'?all('weekly_plans').filter(p=>p.slots.some(s=>ids.has(s.template_id))):[];
 if(affected.length!==m.plans.length||affected.some(p=>!m.plans.some(old=>old.id===p.id&&old.version===p.version))){
  libraryDeletePrompt(m.kind,[...ids],m.returnTo);toast('The linked plans changed. Review the updated list.');return;
 }
 await store.saveBatch([...affected.map(p=>({kind:'weekly_plan',entity:{...p,slots:p.slots.filter(s=>!ids.has(s.template_id))}})),
  ...m.records.map(x=>({kind:m.kind,entity:{...x,deleted:true,archived:true}}))]);
 if(state.editor?.kind==='template'&&m.records.some(x=>x.id===state.editor.entity.id))state.editor=null;
 if(m.kind==='weekly_plan')await window.WorkoutPlanningUI.setView('templates');
 const target=templateChooserContext(m)||(['library-browser','library-manage'].includes(m.returnTo?.type)?{...m.returnTo,detail:null,menu:null,selected:[],notice:'Deleted. Recorded workouts are kept.'}:{type:'library-browser',kind:m.kind==='weekly_plan'?'weekly':'template',tab:'created',query:'',filter:'all',sort:'default'});
 openModal(target);render();toast('Deleted · recorded workouts kept');
}
function libraryConfirmMarkup(m){return sheet(m.archived?'Archive selected items?':'Restore selected items?',`<p>${m.ids.length} ${m.kind==='template'?'template(s)':'weekly plan(s)'} will be ${m.archived?'hidden from normal views':'shown again'}. Completed workouts are kept.</p>${m.affected.length?`<p class="notice">Used by these active weekly plans: ${m.affected.map(esc).join(', ')}. Their linked days will be unavailable until you restore the template.</p>`:''}`,button('library-apply',m.archived?'Archive':'Restore','primary full'));}
async function applyLibraryChange(m,includeChildren){
 const records=all(libraryCollection(m.kind)).filter(x=>m.ids.includes(x.id)),entries=records.map(x=>({kind:m.kind,entity:{...clone(x),archived:m.archived}}));

 await store.saveBatch(entries);if(state.editor?.kind==='template'&&entries.some(e=>e.kind==='template'&&e.entity.id===state.editor.entity.id&&e.entity.archived))state.editor=null;
 if(m.kind==='weekly_plan'&&m.archived)await window.WorkoutPlanningUI.setView('templates');
 openModal(templateChooserContext(m)||(m.returnTo?{...m.returnTo,selected:[]}: {type:'library-manage',kind:m.kind,filter:m.archived?'archived':'active',selected:[]}));render();toast(m.archived?'Archived · restore anytime in Manage library':'Restored');
}
document.addEventListener('change',event=>{const key=event.target.dataset.librarySelect,m=state.modal;if(!key||m?.type!=='library-manage')return;m.selected=event.target.checked?[...new Set([...m.selected,key])]:m.selected.filter(x=>x!==key);const scroll=$('#modal-root .sheet-content')?.scrollTop||0;renderModal();$('#modal-root .sheet-content').scrollTop=scroll;});
function setDetails(s,target){
 const rating=s[target?'target_effort':'effort'],enabled=rating&&T.scales().includes(rating.scale);
 const details=[];
 if(T.scales().length&&(!rating||enabled))details.push(['set-effort',T.scale(rating?.scale).toUpperCase(),(target?'Target · ':'')+(enabled?effortLabel(rating):'Not set'),enabled]);
 if(T.preferences().tempoEnabled)details.push(['set-tempo','Tempo',s.tempo||'Not set',s.tempo]);
 if(T.preferences().executionEnabled)details.push(['set-execution','Execution',T.executionLabel(s.execution_focus)||'Not set',s.execution_focus]);
 return details;
}
function modalMarkup(m){if(m.type==='widget-resize')return sheet('Resize widget',window.WorkoutWidgetEditor.sizePicker(m),'',true);const focusWidget=window.WorkoutFocusWidgets?.modal(m);if(focusWidget!=null)return focusWidget;const adaptive=window.WorkoutAdaptiveUI?.markup(m);if(adaptive!=null)return adaptive;const imported=window.WorkoutImportUI?.markup(m);if(imported!=null)return imported;
 if(m.type==='dashboard-widget-detail'){
  const d=prefs().dashboard,w=window.WorkoutDashboard.modules.find(w=>w.id===m.widgetId);
  const current=w&&m.presetId===d.activePresetId&&d.modules.includes(w.id);
  return sheet(w?.name||'Widget',current?`<div class="dashboard-full-widget basic-distribution">${dashboardWidgetMarkup(w.id)}</div>`:'<p>This dashboard has changed. Close this view and reopen the widget.</p>','',true);
 }
 if(m.type==='dashboard-presets')return window.WorkoutDashboardPresets.markup(m);
 if(m.type==='dashboard-widgets')return window.WorkoutDashboardBrowser.markup(m);
 if(m.type==='library-browser')return window.WorkoutLibraryBrowser.markup(m);
 if(m.type==='onboarding')return window.WorkoutOnboarding.markup(m);
 const groupsMarkup=window.WorkoutGroupsUI?.modalMarkup(m);if(groupsMarkup!=null)return groupsMarkup;
 const profileMarkup=window.WorkoutProfileUI?.modalMarkup(m);if(profileMarkup!==null&&profileMarkup!==undefined)return profileMarkup;
 const mappingMarkup=window.WorkoutMappingUI?.markup(m);if(mappingMarkup!==null&&mappingMarkup!==undefined)return mappingMarkup;
 if(m.type==='library-delete-confirm')return libraryDeleteMarkup(m);
 if(m.type==='library-manage')return libraryManageMarkup(m);
 if(m.type==='library-confirm')return libraryConfirmMarkup(m);
 if(m.type==='template-add')return sheet('Add template',`<div class="action-list">${actionRow('new-template','Create template','plus')}${actionRow('preset-templates','Browse pre-made templates','folder')}</div>`);
 if(m.type==='weekly-add')return sheet('Add weekly plan',`<div class="action-list">${actionRow('weekly-create','Create weekly plan','plus')}${actionRow('split-browse','Browse pre-made weekly plans','folder')}</div>`);
 if(m.type==='split-library')return splitLibraryMarkup(m);
 if(m.type==='subscription-detail'){
  const {plans,card,planGuide}=window.WorkoutSubscriptions;
  const compare=m.plan==='axo'?`<details class="axo-plan-guide"><summary>Which Pro plan fits me?</summary>${planGuide()}</details>`:'';
  return sheet(plans[m.plan].name,card(m.plan,true)+compare);
 }
 if(m.type==='settings')return settingsMarkup();
 if(m.type==='anatomy')return sheet('Muscle Visualizer',`${prefs().muscleMapping?button('review-attributions','Review muscle mappings','text-button anatomy-review'):''}<div id="anatomy-root"><p class="sheet-note">Opening anatomy…</p></div>`,'',true);
 if(m.type==='attribution-review')return attributionReview(m);
 if(m.type==='workout-review')return reviewSheet(m);
 if(m.type==='history-recovery')return deletedWorkoutsSheet();
 if(m.type==='history-recovery-preview'){
  const row=store.deletedWorkouts(state.store).find(s=>s.id===m.id);
  return row&&row.version===m.version?historySummary(row,true):sheet('Workout changed','<p class="sheet-note">Reopen Deleted workouts to review the latest version.</p>');
 }
 if(m.type==='history-detail'){const s=entityById('session',m.id);return s?historySummary(s):sheet('Workout','<p>Workout no longer available.</p>');}
 if(m.type==='exercises-views')return exercisesViewsMarkup();
 if(m.type==='training-views')return trainingViewsMarkup();
 if(m.type==='quick-templates')return quickTemplatesMarkup();
 if(m.type==='weekly-review')return sheet('Weekly review',window.WorkoutWeeklyReview.render(all('sessions')));
 if(m.type==='history-options'){const s=entityById('session',m.id);if(!s)return '';const attrs=`data-id="${esc(s.id)}"`;return sheet(s.name,`<div class="action-list">${actionRow('history-edit',s.import_source?'Review imported workout':'Edit Workout','edit',attrs)}${actionRow('history-duration','Edit Duration','timer',attrs)}${prefs().templates?actionRow('history-template','Save as Template','plus',attrs):''}${actionRow('repeat-workout','Perform Again','play',attrs)}${window.WorkoutGroupsUI?.enabled()?actionRow('groups-share','Workout post & audience','groups',attrs):''}${actionRow('history-share','Share','export',attrs)}${actionRow('history-delete','Delete','trash',attrs,true)}</div>`);}
 if(m.type==='history-share'){const s=entityById('session',m.id);return sheet('Share Workout',`<textarea class="note-input history-share-text" rows="12" readonly aria-label="Workout summary">${esc(historyShareText(s))}</textarea>`,button('history-copy','Copy Summary','primary full',`data-id="${esc(s.id)}"`));}

 if(m.type==='equipment-setup')return window.WorkoutSetup.markup();
 if(m.type==='workout-duration')return sheet('Edit Duration',`<form id="duration-form">${durationFields(state.editor.entity)}<p class="sheet-note">Keeps the start time and corrects the finish time. Updates workout history and time accounting after sync.</p><button class="primary full" type="submit">Save Duration</button></form>`);

 if(m.type==='new-template')return sheet('New Template',`<form id="template-form"><label class="field">Name<input name="name" placeholder="e.g. Upper Body" maxlength="160" required autofocus></label><label class="field">Folder<input name="folder" placeholder="My Templates" maxlength="100" value="${esc(m.folder||'')}"></label><button class="primary full" type="submit">Create Template</button></form>`);
 if(m.type==='new-folder')return sheet('New Folder',`<form id="folder-form"><label class="field">Folder name<input name="name" maxlength="100" placeholder="e.g. Strength" required></label><p class="sheet-note">Your first template will be saved in this folder.</p><button class="primary full" type="submit">Add a Template</button></form>`);
 if(m.type==='folder-options')return sheet(m.folder,`<div class="action-list">${actionRow('folder-new-template','Add Template','plus',`data-folder="${esc(m.folder)}"`)}${actionRow('rename-folder','Rename Folder','edit',`data-folder="${esc(m.folder)}"`)}${actionRow('ungroup-folder','Move Templates to My Templates','folder',`data-folder="${esc(m.folder)}"`)}</div>`);
 if(m.type==='rename-folder')return sheet('Rename Folder',`<form id="rename-folder-form"><label class="field">Folder name<input name="name" value="${esc(m.folder)}" maxlength="100" required></label><button class="primary full" type="submit">Save</button></form>`);
 if(m.type==='template-options'){const t=entityById('template',m.id);return sheet(t?.name||'Template',`<div class="action-list">${actionRow('edit-template','Edit Template','edit',`data-id="${esc(m.id)}"`)}${actionRow('template-add-week','Add to Weekly Plan','folder',`data-id="${esc(m.id)}"`)}${actionRow('pin-template',t?.pinned?'Unpin Template':'Pin Template','pin',`data-id="${esc(m.id)}"`)}${actionRow('duplicate-template','Duplicate Template','copy',`data-id="${esc(m.id)}"`)}${actionRow('archive-template-prompt','Archive Template','folder',`data-id="${esc(m.id)}"`)}${actionRow('delete-template-prompt','Delete Template','trash',`data-id="${esc(m.id)}"`,true)}</div>`);}
 if(m.type==='template-preview'){const t=entityById('template',m.id);if(!t)return '';return sheet(t.name,`<p class="sheet-note">${t.exercises.length} exercises · ${t.exercises.reduce((n,e)=>n+e.sets.length,0)} sets</p>${t.exercises.map(e=>`<div class="record-row"><span>${esc(e.name)}</span><strong>${e.sets.length} sets</strong></div>`).join('')}`,button('start-template','Start Workout','primary full',`data-id="${esc(t.id)}"`),false,button('edit-template','Edit','text-button',`data-id="${esc(t.id)}"`));}
 if(m.type==='analytics-widget-settings'){const w=window.WorkoutDashboard.widgets('advanced').find(w=>w.id===m.widget);return sheet((w?.name||'Widget')+' · Settings',window.WorkoutAnalyticsUI.renderWidgetSettings(m.widget,state.store,m.dashboard));}
 if(m.type==='widget-manager')return sheet(m.source==='basic'?'Basic Analytics widgets':'Advanced Analytics widgets',analyticsWidgetManager(m.source));
 if(m.type==='existing-active')return sheet('Workout in Progress',`<p class="sheet-note">${esc(active()?.name||'Your workout')} is still running. Resume it before starting another workout.</p><div class="stack">${button('resume','Resume Workout','primary full')}${button('cancel-existing-prompt','Discard Current Workout','danger-soft full')}</div>`);
 if(m.type==='confirm')return sheet(m.title,`<p class="sheet-note">${esc(m.message)}</p><div class="stack">${button('confirm-action',esc(m.confirmLabel||'Confirm'),m.danger?'danger-soft full':'primary full')}${button('close-modal',esc(m.cancelLabel||'Keep Editing'),'secondary full')}</div>`);
 if(m.type==='collection-form')return collectionEditor(m);
 if(m.type==='picker')return exercisePickerSheet(m);
 if(m.type==='exercise-form')return exerciseForm(m);
 if(m.type==='detail')return exerciseDetail(m);
 if(m.type==='exercise-options'){const ex=exerciseInEditor(m.exId);
  if(window.WorkoutTogether.draft(m.exId))return quickCard(exerciseName(ex),window.WorkoutTogether.draftMenu(ex));
  return quickCard(exerciseName(ex)||'Exercise',`<div class="action-list">${window.WorkoutTogether.menu(ex)}${actionRow('exercise-note',ex?.notes?'Edit Note':'Add Note','note',`data-ex-id="${esc(m.exId)}"`)}${T.preferences().restTimer?actionRow('rest-options','Rest Timer','timer',`data-ex-id="${esc(m.exId)}"`):''}${T.preferences().supersetsEnabled?actionRow('superset-options','Create or Edit Superset','link',`data-ex-id="${esc(m.exId)}"`):''}${actionRow('move-exercise-up','Move Up','up',`data-ex-id="${esc(m.exId)}"`)}${actionRow('move-exercise-down','Move Down','down',`data-ex-id="${esc(m.exId)}"`)}${actionRow('replace-exercise','Replace Exercise','refresh',`data-ex-id="${esc(m.exId)}"`)}${actionRow('remove-exercise-prompt','Remove Exercise','trash',`data-ex-id="${esc(m.exId)}"`,true)}</div>`);}
 if(m.type==='rest'){const ex=exerciseInEditor(m.exId);return sheet('Rest Timer',`<p class="sheet-note">${esc(exerciseName(ex)||'Set a rest timer')}</p><form id="rest-form"><label class="field">Seconds<input name="seconds" type="number" inputmode="numeric" min="0" max="3600" step="1" value="${ex?.rest_seconds??90}" required></label><div class="pill-options">${[0,30,60,90,120,180,300].map(n=>button('rest-preset',n?duration(n):'Off','',`data-seconds="${n}"`)).join('')}</div><button type="submit" class="primary full">Save Timer</button></form><p class="sheet-note" style="margin-top:16px">Starts when you complete a set. Alerts play while the app is open.</p>`);}
 if(m.type==='timer')return sheet('Rest Timer',`<div class="summary-grid" style="display:block"><strong style="font-size:3rem" data-rest-count>${timer?duration((timer.until-Date.now())/1000):'0:00'}</strong><span>${timer?'Rest remaining':'Ready for your next set'}</span></div><div class="pill-options">${[30,60,90,120,180].map(n=>button('manual-timer',duration(n),'',`data-seconds="${n}"`)).join('')}</div>${timer?button('timer-stop','Stop Timer','danger-soft full'):''}`);
 if(m.type==='superset'){const ex=exerciseInEditor(m.exId);return sheet('Superset',`<p class="sheet-note">Choose exercises to alternate with ${esc(exerciseName(ex))}.</p><div class="check-list">${state.editor.entity.exercises.filter(e=>e.id!==m.exId).map(e=>`<label><input type="checkbox" data-superset-ex="${esc(e.id)}" ${m.selected.includes(e.id)?'checked':''}><span>${esc(exerciseName(e))}</span></label>`).join('')||'<p class="sheet-note">Add another exercise first.</p>'}</div>`,button('save-superset','Save Superset','primary full'));}
 if(m.type==='execution'){
  const s=exerciseInEditor(m.exId)?.sets.find(v=>v.id===m.setId);if(!s)return sheet('Execution focus','<p>This set is no longer available.</p>');const v=s.execution_focus||{};
  return sheet('Execution focus',`<form id="execution-form"><label class="field">Range of motion<select name="execution_range"><option value="">Not specified</option>${Object.entries(T.executionRanges).map(([key,label])=>`<option value="${key}" ${v.range===key?'selected':''}>${esc(label)}</option>`).join('')}</select></label><label class="field">Repetition pattern<select name="execution_pattern"><option value="">Not specified</option><option value="pulses" ${v.pulses?'selected':''}>Pulses</option></select></label><label class="field">Primary focus<select name="execution_control"><option value="">Not specified</option>${Object.entries(T.executionControls).map(([key,label])=>`<option value="${key}" ${v.control===key?'selected':''}>${label}</option>`).join('')}</select></label><label class="field">Details (optional)<textarea name="execution_note" maxlength="240" rows="2" placeholder="Muscle or range">${esc(v.note||'')}</textarea></label></form>`,`<div class="execution-actions">${button('execution-clear','Clear','text-button')}<button type="submit" form="execution-form" class="primary">Save focus</button></div>`);
 }
 if(m.type==='tempo'){const s=exerciseInEditor(m.exId)?.sets.find(v=>v.id===m.setId);return sheet('Set tempo',`<form id="tempo-form"><label class="field">Tempo<input name="tempo" value="${esc(s?.tempo||'')}" placeholder="3-1-X-0" maxlength="11" pattern="(?:[0-9]{1,2}|[xX])(?:-(?:[0-9]{1,2}|[xX])){3}"></label><p class="sheet-note">Eccentric (lowering) · pause · concentric (lifting) · pause, in seconds. X records explosive intent, not measured speed. Leave blank to clear.</p><button type="submit" class="primary full">Save Tempo</button></form>`);}
 if(m.type==='setup-overview'){const ex=exerciseInEditor(m.exId);if(!ex)return sheet('Setup','<p>This exercise is no longer available.</p>');const readonly=state.editor.readonly,isTemplate=state.editor.kind==='template',common=window.WorkoutSetup.commonSetup(ex),setup=common||ex.setup,mixed=!common&&ex.sets.some(s=>s.setup);return sheet('Exercise setup',`<p class="sheet-note">${esc(ex.name)}</p><p class="setup-full-summary">${esc(window.WorkoutSetup.summary(setup))}</p>${setup&&!setup.confirmed?'<p class="sheet-note">Suggested setup · not confirmed for this workout.</p>':''}${mixed?`<details class="set-advanced"><summary>Set setups vary</summary>${ex.sets.map((s,i)=>`<p class="sheet-note"><strong>Set ${i+1}</strong> · ${esc(window.WorkoutSetup.summary(s.setup))}</p>`).join('')}</details>`:''}${!readonly?`<div class="action-list">${actionRow('equipment-setup',setup?'Edit setup':'Add setup','edit',`data-ex-id="${esc(ex.id)}"`)}</div>`:''}${window.WorkoutMappingUI?.inline(ex,readonly,isTemplate)||''}`,!readonly&&setup&&!setup.confirmed&&!isTemplate?button('setup-use-confirm','Use setup','primary full',`data-ex-id="${esc(ex.id)}"`):'');}
 if(m.type==='previous-set')return previousSetSheet(m);
 if(m.type==='set-options'){
  const ex=exerciseInEditor(m.exId),s=ex?.sets.find(v=>v.id===m.setId);
  if(!s)return sheet('Set options','<p>This set is no longer available.</p>');
  const number=ex.sets.indexOf(s)+1,target=defaultEffortField(state.editor.kind==='template'||!!window.WorkoutTogether.draft(m.exId))==='target_effort';
  const attrs=`data-ex-id="${esc(m.exId)}" data-set-id="${esc(m.setId)}"`;
  const details=setDetails(s,target).map(([action,label,value,active])=>button(action,esc(label),'set-detail-control'+(active?' set-detail-active':''),`${attrs} aria-expanded="false" aria-label="${esc(label+': '+value+', set '+number)}" title="${esc(value)}"`)).join('');
  const types=[['warmup','Warm-up'],['drop','Drop set'],['failure','Failure']].filter(([v])=>T.setTypes().includes(v)||s.type===v&&!window.WorkoutSetupApplication.focused(prefs()));
  const marks={warmup:'W',drop:'D',failure:'F'};
  const rows=types.map(([v,label])=>button('set-type',
   `<b aria-hidden="true">${marks[v]}</b><span>${label}</span>${s.type===v?icon('check'):''}`,
   'set-type-choice'+(s.type===v?' selected':''),`data-type="${v}" aria-pressed="${s.type===v}"`)).join('');
  return quickCard('Set '+number+' options',`<div class="set-options-clean">
   <div class="set-type-grid" role="group" aria-label="Set type">${rows}</div>
   <div class="set-detail-options" role="group" aria-label="Set details">
    ${details}
   </div>
   ${!rows&&!details&&!exerciseSetupsEnabled()?'<p class="sheet-note">Enable set options in Settings to use this menu.</p>':''}
   ${exerciseSetupsEnabled()?button('equipment-setup','Setup override','text-button full',attrs):''}
  </div>`,'set-options-sheet');
 }
 if(m.type==='editor-options'){const ed=state.editor,isTemplate=ed.kind==='template';return quickCard(window.WorkoutTogether.title(ed.entity),`<div class="action-list">${window.WorkoutTogether.joinedRoom(ed.entity.id)?actionRow('share-together-rename','Rename workout','edit')+actionRow('share-together-jam-edit','Spotify Jam invite','link')+actionRow('share-together-end','Leave partner session','close'):''}${!ed.readonly&&ed.entity.exercises.length>1?actionRow('reorder-exercises','Reorder exercises','up'):''}${!ed.readonly?actionRow('workout-note',ed.entity.notes?'Edit Workout Note':'Add Workout Note','note'):''}${(!isTemplate||ed.weeklyContext)&&prefs().templates?actionRow('save-as-template','Save as Template','copy'):''}${!isTemplate&&ed.readonly?actionRow('repeat-workout','Perform Again','play',`data-id="${esc(ed.entity.id)}"`):''}${!isTemplate&&ed.entity.status==='completed'?actionRow('edit-workout-duration','Edit Duration','timer'):''}${!isTemplate?actionRow('edit-workout-date','Edit Date & Duration','calendar'):''}${isTemplate&&!ed.weeklyContext?actionRow('template-add-week','Add to Weekly Plan','folder',`data-id="${esc(ed.entity.id)}"`):''}${isTemplate&&!ed.weeklyContext?actionRow('pin-template',ed.entity.pinned?'Unpin Template':'Pin Template','pin',`data-id="${esc(ed.entity.id)}"`):''}${isTemplate&&!ed.weeklyContext?actionRow('archive-template-prompt','Archive Template','trash',`data-id="${esc(ed.entity.id)}"`,true):ed.entity.status==='completed'?actionRow('discard-history-prompt','Remove from History','trash','',true):''}</div>`);}
 if(m.type==='workout-date'){const e=state.editor.entity;return sheet('Date & Duration',`<form id="date-form"><label class="field">Started<input type="datetime-local" name="started" value="${localDateValue(e.started_at)}" required></label>${e.status==='completed'?`<label class="field">Finished<input type="datetime-local" name="ended" value="${localDateValue(e.ended_at)}" required></label>`:''}<button class="primary full" type="submit">Save</button></form>`);}
 if(m.type==='finish'||m.type==='finished'){
  const done=m.type==='finished',e=done?entityById('session',m.id):state.editor.entity;
  const stats=e?sessionStats(e):{sets:0,volume:0},template=e?.template_id&&entityById('template',e.template_id);
  const summary=`<div class="summary-grid">
   <div><strong>${e?Math.round(elapsed(e)/60):0}</strong><span>minutes</span></div>
   <div><strong>${stats.sets}</strong><span>sets</span></div>
   <div><strong>${T.format(stats.volume,'weight')}</strong><span>${T.unit('weight')}·reps</span></div>
  </div>`;
  const body=done?`<div class="workout-result">
   <h3>${esc(e?.name||'Workout saved')}</h3>${summary}
   <div class="workout-success">${icon('check')}${syncUiEnabled()&&state.store?.pending?'<small>Ready to sync</small>':''}</div>
   ${button('show-history','Done','primary full')}
  </div>`:`<form id="finish-form">
   <input aria-label="Workout name" name="name" value="${esc(window.WorkoutTogether.title(e))}" maxlength="160" required>
   ${summary}
   ${!stats.sets?'<p class="notice">No checked sets. Save an empty workout?</p>':''}
   ${durationFields(e,true)}
   ${!prefs().templates?'':template?`<label class="field">${esc(template.name)} template<select name="template_action"><option value="keep">Keep Original Template</option><option value="values">Update Values Only</option><option value="all">Update Template and Values</option></select></label>`:`<label class="row small"><input name="save_template" type="checkbox">Save as a new template</label>`}
   ${window.WorkoutTogether.finishForm(e.id)||window.WorkoutGroupsUI?.finishAudience(e)||''}
   <button class="primary full" type="submit">Finish Workout</button>
  </form>`;
  return window.WorkoutUI.sheet({variant:'workout',title:done?'Workout Complete':'Finish Workout',body});
 }
 return '';
}
function durationFields(e,finishing=false){return `<label class="field">Duration (minutes)<input name="duration_minutes" type="number" inputmode="decimal" min="0.0166666667" step="any" placeholder="${Math.round(elapsed(e)/60)}" value="${finishing?'':Number((elapsed(e)/60).toFixed(4))}" ${finishing?'':'required'}></label>`;}
function localDateValue(value){const d=new Date(value);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;}
let appUpdateMessage='',appUpdateBusy=false;
const reviewTitles={conflict:'Edit conflict',difference:'Different sets',transfer:'Possible duplicate',duplicate:'Possible duplicate',history:'Decision history'};
const decisionNames={local:'Kept device',server:'Kept server',merge:'Merged',both:'Kept both','archive-a':'Archived first','archive-b':'Archived second',undone:'Undone',restored:'Restored',earlier:'Earlier decision'};
function reviewButton(command,label,cls='secondary full',extra=''){
 return button('workout-review',label,cls,`data-review="${command}" ${extra}`);
}
function reviewSummary(w){
 const n=w.exercises.reduce((sum,x)=>sum+x.sets.filter(s=>s.completed).length,0);
 return `<strong>${esc(w.name)}</strong><small>${esc(syncTime(Date.parse(w.started_at)))}</small><small>${n} completed sets · v${w.version||1}</small>`;
}
function reviewSet(set,x){
 if(!set)return 'Absent';
 return esc(formatSet(set,x.measurement))+
  `<small>${esc(set.type)} · ${set.completed?'Done':'Unfinished'}</small>`;
}
function reviewWorkout(w){
 return `<div class="review-copy">${reviewSummary(w)}
  <small>${esc(w.status)} · ${w.ended_at?'Ends '+esc(syncTime(Date.parse(w.ended_at))):'No end time'}</small>
  ${w.notes?`<p>${esc(w.notes)}</p>`:''}
  ${w.exercises.map(x=>`<strong>${esc(x.name)}</strong>${x.notes?`<p>${esc(x.notes)}</p>`:''}
    ${x.sets.map((set,i)=>`<div>${i+1}. ${reviewSet(set,x)}</div>`).join('')}`).join('')}
 </div>`;
}
function reviewList(m){
 const item=(pair,i,history)=>{
  const title=history?decisionNames[pair.choice]:reviewTitles[pair.mode];
  const extra=history?syncTime(Date.parse(pair.stamp)):pair.a.id!==pair.b.id?'Also found · '+pair.b.name:'Compare versions';
  return reviewButton(history?'past':'inspect',`<span><small>${esc(title)}</small>${reviewSummary(pair.a)}<small>${esc(extra)}</small></span>${icon('chevron')}`,'settings-link',`data-index="${i}"`);
 };
 const {pending,history,more}=m.items;
 return `<div class="review-list"><h3>Needs review · ${pending.length}${more?'+':''}</h3>
  <p>Check edits and possible duplicates. Similar times can belong to separate workouts.</p>
  ${pending.length?`<div class="settings-group">${pending.map((p,i)=>item(p,i,false)).join('')}</div>`:'<p>No matching issues on this device. Sync pending edits to check the server.</p>'}
  <h3>Decision history</h3><p>Workout decisions from your last 20 recovery records on this device.</p>
  ${history.length?`<div class="settings-group">${history.map((p,i)=>item(p,i,true)).join('')}</div>`:'<p>No decisions saved yet.</p>'}</div>`;
}
function reviewDiff(row,side,label){
 const value=side==='a'?row.left:row.right;
 let html;
 if(row.kind==='set'){
  html=reviewSet(value,row.exercise);
  if(value&&row.left&&row.right){
   // Surface differences that the unit formatter rounds or omits.
   const fields=Object.keys({...row.left,...row.right}).filter(k=>
    JSON.stringify(row.left[k]??null)!==JSON.stringify(row.right[k]??null));
   const extras=fields.filter(k=>!['reps','type','completed'].includes(k));
   if(extras.length)html+=extras.map(k=>{
    const label=({weight:'kg',distance:'km',duration:'seconds'})[k]||k.replaceAll('_',' ');
    const describe=v=>v==null?'—':typeof v!=='object'?String(v):
     Object.entries(v).map(([key,item])=>key.replaceAll('_',' ')+' '+describe(item)).join(' · ');
    return `<small>${esc(label)} · ${esc(describe(value[k]))}</small>`;
   }).join('');
  }
 }
 else if(row.kind==='exercise')html=value?`Include ${value.sets.length} sets`:'Exclude exercise';
 else if(row.kind==='time')html=value.map(t=>esc(syncTime(Date.parse(t)))).join(' – ');
 else html=esc(value||'Empty');
 const chosen=row.selected===side;
 return reviewButton('pick',`<small>${chosen?'✓ ':''}${label}</small>${html}`,'review-option',
   `aria-pressed="${chosen}" data-index="${row.key}" data-side="${side}"`);
}
function reviewSheet(m){
 const view=(title,body,footer='')=>sheet(title,body,footer,true,'','workout-review');
 const warning=m.warning?`<p class="notice" role="alert">${esc(m.warning)}</p>`:'';
 if(!m.pair)return view('Workout review',warning+reviewList(m),button('close-modal','Done','secondary full'));
 const p=m.pair,{a,b,mode}=p;
 const different=a.id!==b.id,history=mode==='history';
 const [first,second]=different&&mode!=='transfer'?['Workout A','Workout B']:['Device','Server'];
 const plan=store.reviewPlan(p,m.picks);
 if(m.preview){
  const choice=m.preview,archive=choice.startsWith('archive-');
  const result=choice==='merge'?plan.merged:['server','archive-b','undo-b'].includes(choice)?b:a;
  const both=choice==='both'||history&&p.choice==='both';
  const message=history?(both?'Show this pair again for review.':'Restore the saved version as a new edit. Later edits are protected.'):
   archive?'Move this workout to Deleted workouts. Only the other one will count in History.':
   both?'Keep both workouts with their own identifiers. Both completed workouts count in History.':
   choice==='merge'?'Save the selected sets as one workout.':'Use this version for the whole workout.';
  const content=both?`<div class="review-columns">${reviewWorkout(a)}${reviewWorkout(b)}</div>`:reviewWorkout(result);
  return view('Preview',warning+`<p>${message}</p>${content}<p>Both originals stay in local decision history. Pending changes sync when connected.</p>`,
   reviewButton('confirm',m.saving?'Saving…':'Confirm','primary full',m.saving?'disabled':''));
 }
 const top=`<div class="review-columns"><div><b>${first}</b>${reviewSummary(a)}</div><div><b>${second}</b>${reviewSummary(b)}</div></div>`;
 const copies=`<details ${different||history||plan.blocked?'open':''}><summary>Full workouts</summary>
  <div class="review-columns">${reviewWorkout(a)}${reviewWorkout(b)}</div></details>`;
 const preview=(action,text,disabled=false)=>reviewButton('preview',text,'secondary full',`data-choice="${action}" ${disabled?'disabled':''}`);
 if(history){
  const alternatives={local:['b'],server:['a'],merge:['a','b'],'archive-a':['a'],'archive-b':['b'],both:['a']};
  const options=alternatives[p.choice]||[];
  const choices=options.filter(side=>p.choice==='both'||p[side].status==='completed').map(side=>
    preview('undo-'+side,options.length>1?'Restore '+(side==='a'?'device':'server')+' version':'Undo decision')).join('');
  return view('Decision history',warning+`<p>${decisionNames[p.choice]} · ${esc(syncTime(Date.parse(p.stamp)))}</p>`+top+
   (choices?`<p>Undo before making further edits. For linked profiles, finish syncing first.</p>${choices}`:'<p>Saved for reference.</p>')+copies);
 }
 if(different){
  const allowed=a.status==='completed'&&b.status==='completed';
  return view('Possible duplicate',warning+`<p>These workouts have different IDs. Compare both before deciding.</p>`+top+
   preview('both','Keep both')+(allowed?preview('archive-a',mode==='duplicate'?'Archive workout A':'Archive device copy')+
   (mode==='duplicate'?preview('archive-b','Archive workout B'):''):'')+copies);
 }
 const rows=plan.rows.filter(r=>r.different);
 const differences=rows.map(r=>{
   const detail=r.kind==='set'&&r.left&&r.right?Object.keys({...r.left,...r.right})
     .filter(k=>JSON.stringify(r.left[k]??null)!==JSON.stringify(r.right[k]??null))
     .map(k=>k.replaceAll('_',' ')).join(', '):'';
   return `<div class="review-change"><strong>${esc(r.label)}</strong>${detail?`<small>${esc(detail)}</small>`:''}
     <div class="review-columns">${reviewDiff(r,'a',first)}${reviewDiff(r,'b',second)}</div></div>`;
 }).join('');
 const merge=plan.blocked?`<p>${esc(plan.blocked)}</p>`:rows.length?
  `<h3>Build one workout</h3><p>Choose a side for each difference. Matching sets stay. One-sided entries are included unless you exclude them.</p>
   ${differences}<p role="status">${plan.unresolved?plan.unresolved+' choices left':'Ready to preview'}</p>`:'<p>No set differences to resolve.</p>';
 return view(reviewTitles[mode],warning+top+merge+copies+`<h3>Use a whole version</h3><div class="review-columns">
   ${preview('local','Keep device')}${preview('server','Keep server')}</div>`,
   (!plan.blocked&&rows.length?reviewButton('preview','Preview merge','primary full',`data-choice="merge" ${plan.merged?'':'disabled'}`):''));
}
async function handleWorkoutReview(m,d){
 if(d.review==='open'){
  const items=store.reviewItems();
  const pair=items.pending.find(p=>p.mode==='conflict'||p.mode==='transfer');
  openModal({type:'workout-review',returnTo:m,items,pair,picks:{}});
  return;
 }
 if(m?.type!=='workout-review'||m.saving)return;
 const scroll=$('.workout-review .sheet-content')?.scrollTop||0;
 m.warning='';
 if(d.review==='inspect'||d.review==='past'){
  m.pair=m.items[d.review==='past'?'history':'pending'][d.index];m.picks={};
 }else if(d.review==='pick')m.picks[d.index]=d.side;
 else if(d.review==='preview')m.preview=d.choice;
 else if(d.review==='back'){
  if(m.preview)delete m.preview;
  else{delete m.pair;m.items=store.reviewItems();}
 }else if(d.review==='confirm'&&m.preview){
  if(state.editor){m.warning='Close the workout editor before applying a decision.';renderModal();return;}
  m.saving=true;renderModal();
  try{
   await store.applyReview(m.pair,m.preview,m.picks);
   delete m.preview;delete m.pair;m.items=store.reviewItems();
   toast(state.store.conflict?'Another change needs review':state.store.pending?'Saved on device · sync pending':'Decision saved');
  }catch(e){m.warning=e.message||'Could not save. Reopen the review.';}
  finally{m.saving=false;}
 }
 if(state.modal!==m)return;
 renderModal();
 const content=$('.workout-review .sheet-content');
 if(content)content.scrollTop=d.review==='pick'?scroll:0;
 if(d.review==='pick')$(`.workout-review [data-review="pick"][data-index="${d.index}"][data-side="${d.side}"]`)?.focus({preventScroll:true});
}

function workoutConflict(s){
 const conflict=s.conflict;
 if(conflict?.kind!=='session')return '';
 const describe=entry=>{
  if(!entry)return 'Unavailable';
  const sets=(entry.exercises||[]).flatMap(x=>x.sets||[]).filter(x=>x.completed);
  return [entry.name,new Date(entry.started_at).toLocaleString(),entry.status,sets.length+' completed sets','v'+entry.version].join(' · ');
 };
 return '<p>Phone · '+esc(describe(s.sessions.find(x=>x.id===conflict.id)))+'</p><p>Server · '+esc(describe(conflict.current))+'</p>';
}
function deviceAccess(){
 const native=window.WorkoutNative;
 if(native)return !window.WorkoutNativeProfile?.demo&&native.deviceSession?.()&&native.syncEnabled?.();
 return window.WorkoutAccounts?.deviceSession?.()&&!window.WorkoutAccounts.sessionEnded;
}
function deviceEnded(){
 return (window.WorkoutNative||window.WorkoutAccounts)?.sessionEnded===true;
}
function deviceButton(command,text,cls='text-button',id=''){
 return button('device-session',text,cls,`data-device-command="${command}" data-id="${esc(id)}"`);
}
function hideDevices(message){
 const m=state.modal;
 if(m?.section!=='devices'||!m.devicePanel)return;
 m.devicePanel.controller?.abort();
 m.devicePanel={error:message};renderModal();
}
window.addEventListener('offline',()=>hideDevices('Offline. Reconnect to check devices.'));
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='hidden')hideDevices('Refresh to view private device details.');
});
window.addEventListener('workout-session-ended',()=>{
 hideDevices('Session ended.');
 hideServerPanel('Session ended.');
 if(state.modal?.section==='data')renderModal();
});
function loadDevices(m,payload=null){
 m.devicePanel?.controller?.abort();
 const controller=new AbortController();
 const panel=m.devicePanel={controller,loading:true};
 const current=()=>state.modal===m&&m.section==='devices'&&m.devicePanel===panel;
 queueMicrotask(async()=>{
  const timer=setTimeout(()=>controller.abort(),15000);
  try{
   if(!current()||!deviceAccess())return;
   const response=await fetch('/api/accounts/devices',{cache:'no-store',signal:controller.signal,
    method:payload?'POST':'GET',headers:payload?{'Content-Type':'application/json','X-Workout-Client':'workout-web'}:{},
    body:payload?JSON.stringify(payload):undefined});
   const data=await response.json();
   if(!response.ok){
    panel.error=response.status===401?'Session ended. Reconnect your account.':
     response.status===404?'Refresh to check whether this session still exists.':'Could not update devices. Check your connection and access.';
   }else if(payload?.action==='logout'&&data.ok){
    await (window.WorkoutNative||window.WorkoutAccounts).endSession();
    if(!window.WorkoutNative)location.reload();
    return;
   }else{
    if(!Array.isArray(data.devices)||data.devices.filter(d=>d.is_current).length!==1)throw Error();
    panel.devices=data.devices;
    panel.checked=data.checked_at;
    if(payload)panel.status=payload.action==='rename'?'Name saved.':'Session ended. Other devices stay connected.';
   }
  }catch{
   panel.error=payload?'Could not confirm the change. Refresh to check before retrying.':'Cannot reach the server. Check your connection.';
  }finally{
   clearTimeout(timer);panel.loading=false;delete panel.controller;
   if(current())renderModal();
  }
 });
 return panel;
}
function devicesMarkup(m){
 if(deviceEnded())return '<p role="alert">Session ended. Your local workouts are still on this device.</p>'+
  (window.WorkoutNative?'<p>Open Data & sync and reconnect to the same account.</p>':deviceButton('login','Sign in again','primary full'));
 if(!deviceAccess())return '<p>Enable sync and connect your personal profile to see devices.</p>';
 const panel=m.devicePanel||loadDevices(m);
 if(panel.loading)return '<p role="status">Checking sessions…</p>';
 const refresh=deviceButton('refresh',icon('refresh')+' Refresh');
 if(panel.error)return `<p role="alert">${esc(panel.error)}</p>${refresh}`;
 const list=panel.devices,here=list.find(d=>d.is_current),others=list.filter(d=>!d.is_current);
 const selected=list.find(d=>d.id===panel.target);
 if(selected){
  const name=esc(selected.label);
  const cancel=deviceButton('cancel','Cancel','secondary full');
  if(panel.edit)return `<div class="device-panel"><h3>Rename device</h3>
    <label class="field">Device name<input id="session-name" maxlength="60" autocomplete="off" value="${name}"></label>
    <p>Choose a name you recognise, such as “Home Mac”.</p>
    <div class="device-actions">${cancel}${deviceButton('save','Save name','primary full')}</div></div>`;
  const own=selected.is_current;
  const blocked=own&&(state.store.syncing||state.store.pending||state.store.saveError||state.store.conflict||state.editor);
  return `<div class="device-panel"><h3>${own?'Sign out of':'End session on'} ${name}?</h3>
   <p>This stops future server access for this session. Local workouts and pending edits stay on the device. Reconnect to the same account to resume syncing.</p>
   <p>Other devices stay signed in. Anyone with the original private code can sign in again.</p>
   ${blocked?'<p class="notice" role="alert">Close the editor and wait for sync to finish before signing out.</p>':''}
   <div class="device-actions">${cancel}${blocked?'':deviceButton('confirm',own?'Sign out':'End session','primary full')}</div></div>`;
 }
 const stamp=value=>value?syncTime(Date.parse(value)):'Not reported';
 const card=d=>`<section class="device-card">
  <div class="device-top"><strong>${esc(d.label)}</strong><small class="${d.recent?'device-recent':''}">${d.recent?'Recent':'Inactive'}</small></div>
  <small>${d.client==='ios'?'iOS app':'Web browser'} · ${esc(d.id.slice(0,8))}</small>
  ${serverFacts([['Last contact',stamp(d.seen_at)],['Last sync',stamp(d.synced_at)],['Signed in',stamp(d.signed_in_at)]])}
  <div class="device-actions">${deviceButton('rename','Rename','text-button',d.id)}
  ${deviceButton('end',d.is_current?'Sign out':'End session','text-button',d.id)}</div></section>`;
 return `<div class="device-panel">
  <div class="device-top"><strong>${list.length} signed in</strong>${refresh}</div>
  <p>Recent means the server heard from this session in the last two minutes. Last sync shows the last successful sync reported by this device.</p>
  ${panel.status?`<p role="status">${esc(panel.status)}</p>`:''}
  <h3>This device</h3>${card(here)}
  <h3>Other devices · ${others.length}</h3>
  ${others.map(card).join('')||'<p>No other registered sessions.</p>'}
  <p>Updated ${esc(stamp(panel.checked))}. One device can have several browser or app sessions. Older clients appear after updating and connecting.</p></div>`;
}
function deviceAction(m,d){
 if(m?.section!=='devices')return;
 const cmd=d.deviceCommand,panel=m.devicePanel;
 if(cmd==='login'&&!window.WorkoutNative){
  if(state.editor||state.store.saveError){toast('Finish saving your workout before signing in.');return;}
  location.reload();return;
 }
 if(!deviceAccess()||panel?.loading)return;
 if(cmd==='refresh')loadDevices(m);
 else if(cmd==='cancel'){delete panel.target;delete panel.edit;}
 else if(cmd==='rename'||cmd==='end'){
  panel.target=d.id;panel.edit=cmd==='rename';
 }else{
  const target=panel.devices?.find(x=>x.id===panel.target);
  if(!target)return;
  if(cmd==='save'&&panel.edit){
   const input=$('#session-name'),name=input.value.trim();
   if(!name||name.length>60||/[\u0000-\u001f\u007f]/.test(name)){
    input.focus();toast('Enter a device name with 1 to 60 characters.');return;
   }
   loadDevices(m,{action:'rename',id:target.id,name});
  }else if(cmd==='confirm'&&!panel.edit){
   if(target.is_current&&(state.store.syncing||state.store.pending||state.store.saveError||state.store.conflict||state.editor)){
    renderModal();return;
   }
   loadDevices(m,{action:target.is_current?'logout':'revoke',id:target.id});
  }
 }
 renderModal();
 const box=$('.settings-page .sheet-content');if(box)box.scrollTop=0;
 if(cmd==='rename')$('#session-name')?.select();
}

// The local native account always looks like an owner. Only a bound server
// sync can grant the menu entry. The endpoint checks access on every request.
function canViewServer(){
 if(window.WorkoutNative)return !window.WorkoutNativeProfile?.demo&&!!window.WorkoutNative.syncEnabled?.()&&!!store.canManageServer?.();
 return window.WorkoutAccounts?.context?.server_admin===true;
}
function serverSize(bytes){
 if(!Number.isFinite(bytes)||bytes<0)return 'Unknown';
 const units=['B','KiB','MiB','GiB','TiB'];
 let index=0;
 while(bytes>=1024&&index<units.length-1){bytes/=1024;index++;}
 return bytes.toLocaleString(undefined,{maximumFractionDigits:index?1:0})+' '+units[index];
}
function serverStamp(value){
 return value?syncTime(Date.parse(value)):'Not reported';
}
function trackedBytes(account){
 return account.training_bytes+account.sync_bytes+account.social_bytes+account.profile_bytes;
}
function serverFacts(rows){
 return `<dl>${rows.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(String(value))}</dd></div>`).join('')}</dl>`;
}
function serverAccounts(panel){
 const {data,query,filter,sort}=panel;
 const needle=query.trim().toLocaleLowerCase();
 const accounts=data.accounts.filter(a=>{
  if(filter==='enabled'&&!a.active||filter==='suspended'&&a.active||filter==='pending'&&!(a.pending>0))return false;
  return a.name.toLocaleLowerCase().includes(needle);
 });
 accounts.sort((a,b)=>(sort==='storage'?trackedBytes(b)-trackedBytes(a):sort==='workouts'?b.workouts-a.workouts:0)||a.name.localeCompare(b.name));
 const roles={owner:'Owner',developer:'Developer',real:'Member',demo:'Demo'};
 const peak=data.accounts.reduce((value,a)=>Math.max(value,trackedBytes(a)),1);
 return `<div class="server-result" role="status">${accounts.length} of ${data.accounts.length} accounts</div>`+
  accounts.map(a=>{
   const bytes=trackedBytes(a);
   return `<details class="server-person"><summary>
    <span><strong>${esc(a.name)}</strong><small>${esc(roles[a.kind])} · ${a.active?'Enabled':'Suspended'}${a.pending>0?' · '+esc(String(a.pending))+' pending':''}</small></span>
    <span><strong>${serverSize(bytes)}</strong><small>${esc(String(a.workouts))} workout${a.workouts===1?'':'s'}</small></span>
    ${icon('chevron')}<i aria-hidden="true"><i style="width:${100*bytes/peak}%"></i></i>
   </summary>${serverFacts([
    ['Training & imports',serverSize(a.training_bytes)],['Sync & activity',serverSize(a.sync_bytes)],
    ['Social',serverSize(a.social_bytes)],['Profile',serverSize(a.profile_bytes)],
    ['Last saved change',serverStamp(a.last_change)],['Last device report',serverStamp(a.last_seen)],
    ['Reported pending',a.pending??'Not reported']
   ])}</details>`;
  }).join('')+(accounts.length?'':'<p>No accounts match these filters.</p>');
}
function filterServerAccounts(event){
 const m=state.modal,field=event.target.dataset?.serverField;
 if(m?.section!=='server-admin'||!m.serverPanel?.data||!['query','filter','sort'].includes(field))return;
 m.serverPanel[field]=event.target.value;
 const results=$('[data-server-results]');
 if(results)results.innerHTML=serverAccounts(m.serverPanel);
}
document.addEventListener('input',filterServerAccounts);
document.addEventListener('change',filterServerAccounts);
function hideServerPanel(message){
 const m=state.modal;
 if(m?.section!=='server-admin'||!m.serverPanel||m.serverPanel.error)return;
 m.serverPanel.controller?.abort();
 m.serverPanel={error:message};
 renderModal();
}
window.addEventListener('offline',()=>hideServerPanel('Offline. Reconnect and refresh to check the server.'));
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='hidden')hideServerPanel('Panel hidden for privacy. Refresh to view server data.');
});
function loadServerPanel(m,previous){
 // Keep results only in the open settings sheet. Drop old rows on refresh,
 // including on access errors, and ignore replies from an earlier opening.
 const panel={query:previous?.query||'',filter:previous?.filter||'all',sort:previous?.sort||'storage',loading:true};
 const current=()=>state.modal===m&&m.section==='server-admin'&&m.serverPanel===panel;
 queueMicrotask(async()=>{
  if(!current()||!canViewServer())return;
  const controller=panel.controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
   const response=await fetch('/api/server-admin',{cache:'no-store',signal:controller.signal});
   if(!response.ok){
    panel.error=[401,403,409].includes(response.status)?'Access denied. Open your own administrator profile.':
     response.status===404?'Update the server to use this panel.':'Server unavailable. Check the database and try again.';
   }else{
    const data=await response.json();
    if(!Array.isArray(data?.accounts)||!['owner','managed'].includes(data.scope)||
       !data.accounts.every(a=>typeof a?.name==='string'&&Number.isSafeInteger(trackedBytes(a))))throw Error();
    panel.data=data;
   }
  }catch{panel.error='Could not load server data. Check the connection and try again.';}
  finally{clearTimeout(timer);delete panel.controller;panel.loading=false;}
  if(current())renderModal();
 });
 return panel;
}
function serverAdminMarkup(m){
 if(!canViewServer()){
  delete m.serverPanel;
  return '<p role="alert">Open your connected administrator profile.</p>';
 }
 const panel=m.serverPanel??=loadServerPanel(m);
 if(panel.loading)return '<p role="status">Checking the server…</p>';
 const refresh=button('server-refresh',icon('refresh')+' Refresh','text-button');
 if(panel.error)return `<p role="alert">${esc(panel.error)}</p>${refresh}`;
 const {data}=panel,accounts=data.accounts,owner=data.scope==='owner';
 const bytes=accounts.reduce((total,a)=>total+trackedBytes(a),0);
 const enabled=accounts.filter(a=>a.active).length;
 const count=accounts.reduce((total,a)=>total+a.workouts,0);
 const copy=(report,encrypted=false)=>{
  if(report?.state==='verified'&&report.saved>0)return (encrypted?'Copied':'Verified')+' · '+syncTime(report.saved*1000);
  return ({failed:'Failed',overdue:'Overdue',off:'Not set up'})[report?.state]||'Unknown';
 };
 const options=(values,current)=>values.map(([id,title])=>`<option value="${id}" ${id===current?'selected':''}>${title}</option>`).join('');
 const warning=[data.backup,data.external].some(r=>['failed','overdue','unknown'].includes(r?.state));
 return `<section class="server-panel">
  <div class="server-bar"><div><strong>PostgreSQL · Online</strong><small>${esc(serverStamp(data.checked_at))}</small></div>${refresh}</div>
  ${owner?'':'<p>Showing the member and demo accounts you manage.</p>'}
  <div class="server-metrics">
   <div><small>Accounts</small><strong>${accounts.length}</strong></div>
   <div><small>Workouts</small><strong>${count}</strong></div>
   <div><small>Tracked data</small><strong>${serverSize(bytes)}</strong></div>
   ${owner?`<div><small>Database size</small><strong>${serverSize(data.database_bytes)}</strong></div>`:''}
  </div>
  ${serverFacts([['Access',`${enabled} enabled · ${accounts.length-enabled} suspended`],['Server backup',copy(data.backup)],['Encrypted copy',copy(data.external,true)]])}
  ${warning?'<p class="notice" role="alert">Check the backup service and external drive on the Mac.</p>':''}
  <details class="server-info"><summary>Server & storage details</summary>
   ${serverFacts([['Server release',data.release],['Database schema',data.schema]])}
   <p>Tracked data estimates the stored profile, training, sync and social data, including seeded exercises and earlier demo versions. Database size also includes indexes, shared tables and free space. Both exclude backup files.</p>
   <p>Workout totals include completed workouts in current profiles. Pending changes reflect the last device report, which may be out of date.</p>
  </details>
  <h3>Account storage</h3>
  <input type="search" aria-label="Find account" data-server-field="query" placeholder="Find account" autocomplete="off" value="${esc(panel.query)}">
  <div class="server-filters">
   <select aria-label="Account filter" data-server-field="filter">${options([['all','All accounts'],['enabled','Enabled'],['suspended','Suspended'],['pending','Pending edits']],panel.filter)}</select>
   <select aria-label="Sort accounts" data-server-field="sort">${options([['storage','Most data'],['workouts','Most workouts'],['name','Name A–Z']],panel.sort)}</select>
  </div>
  <div data-server-results>${serverAccounts(panel)}</div>
  ${window.WorkoutNative?'<p>Use the server web app to manage account access.</p>':`<h3>Manage access</h3><div class="settings-group">${row('alpha-testers','Alpha testers','groups')+row('demo-profiles','Demo profiles','profile')}</div>`}
 </section>`;
}
function syncTime(ms){
 const date=new Date(ms);
 return ms>0&&Number.isFinite(date.getTime())?date.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Not recorded';
}
function syncCenterStatus(){
 const summary=syncDescription(),r=state.modal?.syncProbe?.result;
 if(summary!=='Synced'||!r)return summary;
 if(r.sqlite==='failed'||r.unique===false)return 'Check device';
 if(r.server!=='connected')return 'Check server';
 const count=state.store.sessions.filter(row=>row.status==='completed').length;
 return r.match===false||r.count!==count?'Review history':r.warning||summary;
}
function syncCenterContent(probe){
 const s=state.store,r=probe.result||{},local=s.sessions.filter(row=>row.status==='completed').length;
 const deviceOnly=!!window.WorkoutNative&&!window.WorkoutNative.syncEnabled?.();
 const server=deviceOnly?(window.WorkoutNativeProfile?.demo?'Local demo':syncUiEnabled()?'Not connected':'Sync off'):
   ({connected:'Connected',unreachable:'Unreachable',account:'Check account',legacy:'Update server',storage:'Connected',error:'Unavailable'})[r.server]||
   (s.syncing?'Syncing…':probe.busy?'Checking…':'Unknown');
 const storage=r.storage==='postgresql'?'PostgreSQL · Online':r.storage==='sqlite'?'SQLite · Online':r.server==='storage'?'Unavailable':'Unknown';
 const backup=r.backup||{},saved=Number.isSafeInteger(backup.saved)&&backup.saved>0?syncTime(backup.saved*1000):null;
 let copy='Unknown';
 if(backup.state==='verified'&&saved)copy=`Verified · ${saved}`;
 if(backup.state==='failed')copy='Backup failed';
 if(backup.state==='overdue')copy=saved?`Overdue · ${saved}`:'Overdue';
 const external=r.external||{};
 const externalTime=Number.isSafeInteger(external.saved)&&external.saved>0?syncTime(external.saved*1000):null;
 const encrypted=external.state==='verified'&&externalTime?`Copied · ${externalTime}`:
   ({off:'Not set up',failed:'Copy failed',overdue:'Overdue'})[external.state]||'Unknown';
 const messages=[];
 if(s.conflict)messages.push('Review the conflict before syncing again.');
 else if(s.pending)messages.push('Pending changes are only on this device.');
 if(probe.verify&&probe.busy)messages.push('Checking workout history…');
 if(r.sqlite==='failed')messages.push('SQLite integrity check failed. Keep this installation and export a backup.');
 if(r.sqlite==='unknown')messages.push('Could not check SQLite.');
 if(r.sqlite==='ok')messages.push('SQLite integrity and links passed.');
 if(r.unique===false)messages.push('A workout ID is missing or duplicated.');
 if(!s.pending&&!s.conflict&&!s.saveError&&r.unique&&r.sqlite!=='failed'){
  if(r.match===true)messages.push(r.setsMatch?
    'Completed workout IDs and versions match. Sets, weights, reps, time and distance match.':
    'Completed workout IDs and versions match. Update the server to compare sets.');
  else if(r.match==null)messages.push('Local workout IDs are unique. Server comparison unavailable.');
 }
 const differences=r.differences||(deviceOnly?[]:s.divergent)||[];
 if(differences.length){
  const ids=new Set(differences);
  const examples=s.sessions.filter(row=>ids.has(row.id)).slice(0,2).map(row=>`${row.name} (${String(row.started_at).slice(0,10)})`);
  messages.push(`Set details differ in ${differences.length} workout${differences.length===1?'':'s'}. ${examples.join(', ')}. Export a backup before editing. Open Review workouts after syncing to compare copies on this device.`);
 }
 else if(!s.pending&&!s.conflict&&!s.saveError&&(r.match===false||r.count!=null&&local!==r.count))
  messages.push('Histories differ. Export a backup before syncing or resolving a conflict.');
 if(backup.state==='failed'||backup.state==='overdue'||r.storage==='postgresql'&&backup.state==='unknown')
  messages.push('Export a separate copy and check the backup service.');
 if(['failed','unknown','overdue'].includes(external.state))
  messages.push('Check the external drive and the encrypted copy job on the Mac.');
 if(['unreachable','storage','error'].includes(r.server))
  messages.push('Check the connection and server. Keep your local copy.');
 const detail=(label,value,warn=false)=>`<div><dt>${label}</dt><dd${warn?' class="red"':''}>${esc(String(value))}</dd></div>`;
 return `<div class="sync-totals">
  <div><strong>${local}</strong>On this device</div><div><strong>${r.count??'—'}</strong>On server</div>
 </div><dl>
 ${detail('Pending changes',s.pending||0)}${detail('Open conflict',s.conflict?'Yes':'None',!!s.conflict)}
 ${detail('Last successful sync',syncTime(s.lastSyncAt))}
 ${detail('Server',server)}${detail('Database',storage,r.server==='storage')}
 ${detail('Server backup',copy,['failed','overdue'].includes(backup.state))}
 ${r.storage==='postgresql'?detail('Encrypted copy',encrypted,['failed','overdue'].includes(external.state)):''}
 </dl>${messages.length?`<p>${esc(messages.join(' '))}</p>`:''}`;
}
// Each result belongs to one opening of the sheet. Ignore late responses
// after a sync, account change, toggle, navigation or a newer check.
function syncCenterMarkup(verify=false){
 const m=state.modal,s=state.store;
 const remote=!window.WorkoutNative||!!window.WorkoutNative.syncEnabled?.();
 if(s.syncing)m.syncProbe=null;
 if(!s.syncing&&(verify||!m.syncProbe||m.syncProbe.remote!==remote)){
  const probe=m.syncProbe={remote,verify,busy:remote||verify};
  if(probe.busy)queueMicrotask(async()=>{
   const current=()=>state.modal===m&&m.section==='data'&&m.syncProbe===probe;
   if(!current())return;
   try{probe.result=await store.inspectSync(verify);}
   catch{probe.result={server:'error'};}
   probe.busy=false;
   if(!current())return;
   const panel=$('[data-sync-center]');
   if(panel)panel.innerHTML=syncCenterContent(probe);
   const summary=$('[data-sync-settings-status]');
   if(summary)summary.textContent=syncCenterStatus();
   const check=$('[data-action="sync-check"]');
   if(check)check.disabled=false;
  });
 }
 return syncCenterContent(m.syncProbe||{});
}
function appDataMarkup(about=false){
 const s=state.store,native=!!window.WorkoutNative,enabled=syncUiEnabled(),configured=!native||!!window.WorkoutNative.syncConfigured?.();
 const row=(action,label,im,attributes='')=>button(action,`${icon(im)}<span ${action==='check-app-update'?'data-app-update-label':''}>${esc(label)}</span>${icon('chevron')}`,'settings-link',attributes);
 const updateRow=row('check-app-update',appUpdateBusy?'Updating…':'Update App','refresh',appUpdateBusy?'disabled':'');
 const updateStatus=`<p class="sheet-note" data-app-update-status role="status" ${appUpdateMessage?'':'hidden'}>${esc(appUpdateMessage)}</p>`;
 if(about)return `<div class="settings-group">${row('install-help','Add to Home Screen','plus')}${updateRow}${row('repair-app','Repair App','refresh')}${button('privacy-open',`${icon('info')}<span>Privacy & your data</span>${icon('chevron')}`,'settings-link','data-privacy-origin="data"')}</div>${updateStatus}<h3 class="appearance-heading">Versions</h3><div class="settings-group"><p>Workout · ${esc(APP_RELEASE)}</p>${settingsFeatures.filter(([id])=>pluginVersions[id]).map(([id,title])=>`<p>${settingTitle(title)} · ${esc(pluginVersions[id])}</p>`).join('')}</div>`;
 const warning=!s.saveError&&enabled&&s.online?s.error:'',center=syncCenterMarkup();
 const conflict=s.conflict?.kind==='session'&&s.conflict.current?.id&&s.sessions.some(x=>x.id===s.conflict.id);
 const review=reviewButton('open',icon('history')+' Review workouts'+icon('chevron'),'settings-link');
 return `${conflict?`<div class="notice"><strong>${s.conflict.id===s.conflict.current.id?'Workout changed on another device':'Possible duplicate workout'}</strong><p>Compare both copies to resume syncing.</p></div>`:s.conflict?`<div class="notice"><strong>This record changed on another device.</strong>${workoutConflict(s)}<p style="margin:8px 0">Choose which version to keep. Export a backup first if you want to retain both.</p><div class="stack">${button('conflict-local','Keep This Phone’s Version','secondary full')}${button('conflict-server','Use Server Version','secondary full')}</div></div>`:''}${native?`<div class="settings-group">${settingToggle('syncEnabled','Sync · Pro',enabled,'Sync workouts with your private server.')}</div>`:''}<div class="sync-heading"><h3>Sync center</h3><span data-sync-settings-status role="status">${esc(syncCenterStatus())}</span></div><section class="sync-center" aria-label="Sync center"><h4>Completed workouts</h4><div data-sync-center aria-live="polite">${center}</div><div class="settings-group">${review}${deviceAccess()||deviceEnded()?button('settings-section',icon('cloud')+' Devices & sessions'+icon('chevron'),'settings-link','data-section="devices"'):''}</div></section>${native?`<p class="sheet-note" data-sync-preview-note data-settings-note ${enabled?'':'hidden'}>Connect your personal profile to sync existing workouts and future edits.</p>`:''}<p class="small muted" data-sync-settings-error data-settings-note role="alert" ${warning?'':'hidden'}>${esc(warning||s.error||'')}</p><div class="settings-group">${row('sync-check','Check integrity','check',s.syncing||state.modal.syncProbe?.verify&&state.modal.syncProbe.busy?'disabled':'')}${row('sync-now','Sync Now','refresh',`${enabled?'':'hidden'} ${configured?'':'disabled aria-disabled="true" title="Sync is not connected yet"'}`)}${native&&!window.WorkoutNativeProfile?.demo?row('sync-connect',configured?'Reconnect account':'Connect account','cloud',enabled?'':'hidden'):''}${native&&window.WorkoutNative.hasRecovery?.()?row('sync-recovery','Export pre-sync backup','export'):''}${updateRow}</div>${updateStatus}<h3 class="appearance-heading">Backup & transfer</h3><div class="settings-group">${row('export-data','Export Backup','export')}${row('history-recovery','Deleted workouts','trash')}${row('groups-settings','Groups & goals backup','groups')}${row('settings-section','Import data','sort','data-section="import-export"')}</div><p class="sheet-note" style="margin:20px 0 0">${native?'Workouts save on this phone. Export a backup to keep a separate copy.':'Workouts save on this phone first. Open the app when your private server is reachable to sync. Unsynced entries are only on this device.'}</p>`;
}
function installMarkup(){return `<p class="sheet-note">Open this private address in Safari on your iPhone.</p><ol class="install-steps"><li>Tap Safari’s Share button.</li><li>Choose <strong>Add to Home Screen</strong>.</li><li>Keep <strong>Open as Web App</strong> enabled, then tap Add.</li><li>Open Workout while connected once so it can save the app and exercise library.</li></ol><p class="sheet-note">After that, logging works offline. Reopen the app when your Mac and Tailscale are reachable to sync.</p>`;}
function exerciseChoices(name,label,options,selected){
 const values=[...new Set([...options,selected])].filter(Boolean).sort();
 return `<label class="field">${label}<select name="${name}">${values.map(value=>
  `<option ${value===selected?'selected':''} value="${esc(value)}">${esc(value)}</option>`
 ).join('')}</select></label>`;
}
function exerciseAliases(exercise,value){
 const labels=window.WorkoutExerciseIdentity.displayLabels(exercise);
 if(!labels.length)return '';
 return `<span class="exercise-aliases">${icon('chevron')}
  <select aria-label="Choose exercise alias">
   <option value="${esc(exercise.name)}">Default · ${esc(exercise.name)}</option>
   <optgroup label="On this device">${labels.map(label=>`<option value="${esc(label)}" ${value===label?'selected':''}>${esc(label)}</option>`).join('')}</optgroup>
  </select>
 </span>`;
}
document.addEventListener('change',event=>{
 const selector=event.target;
 if(!selector.matches('.exercise-aliases select'))return;
 const field=selector.form.elements.namedItem('name');
 field.value=selector.value;
 field.dispatchEvent(new Event('input',{bubbles:true}));
});
document.addEventListener('input',event=>{
 const field=event.target;
 if(!field.matches('#exercise-form [name="name"]'))return;
 const selector=field.form.querySelector('.exercise-aliases select');
 if(selector)selector.value=field.value.trim();
});

// Keep presentation separate from the name used to resolve guidance and sync.
function readExerciseName(editor,data){
 const value=String(data.get('name')).trim(),e=editor.entity;
 if(!e)return {name:value};
 const labels=window.WorkoutExerciseIdentity.displayLabels(e);
 if(!labels.length)return {name:value};
 const choice=labels.find(t=>t.toLocaleLowerCase()===value.toLocaleLowerCase());
 const name=choice?e.name:value;
 const preferredLabel=choice||null;
 const old=editor.initialName===e.name?null:editor.initialName;
 return {name,preferredLabel:preferredLabel===old?undefined:preferredLabel};
}
function rememberExerciseDraft(editor,data){
 const e=editor.draft||editor.entity;
 editor.draftName=String(data.get('name'));
 editor.draft={...e,...Object.fromEntries(data),name:readExerciseName(editor,data).name,
  ...C().read(data,e),...window.WorkoutDisciplines.read(data,e)};
}
async function saveExerciseForm(m,data){
 const previous=m.entity;
 const {name,preferredLabel}=readExerciseName(m,data);
 if(!name)throw new Error('Enter an exercise name');
 // A preference alone must not turn suggestions into saved overrides, bump
 // the exercise revision, or enqueue an edit on any profile.
 const before=previous&&JSON.parse(m.originalValues);
 const fields=Array.from(data);
 const changed=pattern=>!before||JSON.stringify(before.filter(([k])=>pattern.test(k)))!==JSON.stringify(fields.filter(([k])=>pattern.test(k)));
 if(previous&&name===previous.name&&!changed(/^(?!name$)/)){
  if(preferredLabel!==undefined)await store.setPreferredLabel(previous.id,preferredLabel);
  return previous;
 }
 const e={...(previous||{id:id(),archived:false,version:0}),name,body_part:String(data.get('body_part')),
  category:String(data.get('category')),measurement:String(data.get('measurement')),notes:String(data.get('notes')||'')};
 const mapping=C().read(data,previous);
 if(changed(/^movement_family$/))e.movement_family=mapping.movement_family;
 if(changed(/^attribution[:_]/))e.muscle_attribution=mapping.muscle_attribution;
 if(changed(/^discipline/))Object.assign(e,window.WorkoutDisciplines.read(data,previous));
 if(data.has('muscle_parent_id')&&changed(/^muscle_parent_id$/))e.muscle_parent_id=String(data.get('muscle_parent_id')||'')||null;
 if(preferredLabel&&!window.WorkoutExerciseIdentity.displayLabels(e).includes(preferredLabel)){
  throw new Error('Choose the default name or type a new one for this equipment and tracking combination.');
 }
 return store.save('exercise',e,{preferredLabel});
}
function attributionRows(m){
 const usage=recentExerciseUsage(all('sessions'));
 return exercises().filter(e=>!e.muscle_attribution).map(e=>({e,p:C().proposal(e),usage:usage.get(e.id),rank:window.WorkoutDisciplines.searchRank(e,m.query||'')})).filter(({e,p,usage,rank})=>(m.scope==='recent'?!!usage:m.scope==='ready'?!!p?.roles:m.scope==='manual'?!p?.roles:true)&&Number.isFinite(rank)).sort((a,b)=>a.rank-b.rank||(b.usage?.count||0)-(a.usage?.count||0)||(b.usage?.last||0)-(a.usage?.last||0)||exerciseName(a.e).localeCompare(exerciseName(b.e)));
}
function attributionReview(m){
 const rows=attributionRows(m),unmapped=exercises().filter(e=>!e.muscle_attribution),ready=unmapped.filter(e=>C().proposal(e)?.roles).length;
 return sheet('Muscle mappings',`<p class="sheet-note">${ready} proposals · ${unmapped.length-ready} need manual review. Saved mappings stay out of this list.</p><p class="small">Review the execution assumptions before selecting a proposal. Direct and assisting describe training roles, not measured percentages. Unassigned muscles are not necessarily untrained.</p><p class="sheet-note">These save to your exercise library and are copied into new workouts for the 3D view. Existing planner and Analytics Beta still use the legacy mapping.</p><label class="field">Review list<select data-attribution-scope data-focus="attribution-scope">${[['recent','Recently completed · 30 days'],['ready','Available proposals'],['manual','Needs manual review'],['all','All unmapped exercises']].map(([v,l])=>`<option value="${v}" ${m.scope===v?'selected':''}>${l}</option>`).join('')}</select></label><label class="field">Find an exercise<input type="search" value="${esc(m.query||'')}" data-attribution-query data-focus="attribution-query" autocomplete="off"></label><div class="attribution-cards">${rows.map(({e,p,usage})=>`<article class="attribution-card" data-attribution-card="${esc(e.id)}"><h3>${esc(exerciseName(e))}</h3>${usage?`<p class="small muted">${usage.count} completed workout${usage.count===1?'':'s'} in 30 days</p>`:''}${p?.roles?`${['direct','assisting'].map(role=>{const rs=p.roles.filter(r=>r.role===role);return rs.length?`<p class="attribution-role-copy"><strong>${role==='direct'?'Direct':'Assisting'}</strong><span>${rs.map(r=>esc(C().roleLabel(r.target_id))).join(' · ')}</span></p>`:'';}).join('')}<p class="small"><strong>Assumes:</strong> ${esc(p.assumptions)}</p><details class="attribution-evidence"><summary>Basis and limits</summary><p class="small">${esc(p.basis)}</p><p class="small">${esc(p.limits)}</p><ul>${p.sources.map(source=>`<li><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.label)}</a></li>`).join('')}</ul></details><label class="attribution-select"><input type="checkbox" data-attribution-select="${esc(e.id)}" ${m.selected.has(e.id)?'checked':''} ${m.saving?'disabled':''}><span>Use this mapping</span></label>`:`<p class="sheet-note">${esc(p?.needs_detail||'No proposal yet. Choose muscle roles manually for your execution.')}</p>`}${button('attribution-edit','Edit manually','text-button',`data-id="${esc(e.id)}" ${m.saving?'disabled':''}`)}</article>`).join('')||'<p class="empty compact">No unmapped exercises in this view.</p>'}</div>`, `<p class="small muted" data-attribution-selection>${m.selected.size} selected across review lists</p>${button('apply-attributions',m.saving?'Saving…':`Apply selected (${m.selected.size})`,'primary full',!m.selected.size||m.saving?'disabled':'')}${state.attributionUndo?.length?button('undo-attributions','Undo last batch','text-button full',m.saving?'disabled':''):''}<p class="small muted">Undo is available here until you reload or apply another batch. You can always edit a mapping later.</p>`,true);
}
async function applyAttributions(m){
 if(state.store.conflict)throw Error('Resolve the sync conflict before applying mappings.');
 const selected=[...m.selected.values()],changes=C().proposalBatch(selected,exercises());
 m.saving=true;renderModal();
 try{
  const saved=await store.saveBatch(changes);
  state.attributionUndo=saved.map((after,i)=>({before:selected[i],after}));
  m.selected.clear();toast(`${saved.length} muscle mapping${saved.length===1?'':'s'} saved`);
 }finally{m.saving=false;if(state.modal===m)renderModal();}
}
async function undoAttributions(m){
 if(state.store.conflict)throw Error('Resolve the sync conflict before undoing mappings.');
 if(!state.attributionUndo?.length)return;
 const changes=C().undoProposalBatch(state.attributionUndo,exercises());
 m.saving=true;renderModal();
 try{await store.saveBatch(changes);state.attributionUndo=null;m.selected.clear();toast('Last mapping batch undone');}
 finally{m.saving=false;if(state.modal===m)renderModal();}
}
function muscleParentForm(e){
 const G=window.WorkoutGroupProposals;if(G.currentProposals.exercises[e.id]||G.supplement.exercises[e.id]&&!Object.hasOwn(e,'muscle_parent_id'))return '';
 return `<div class="exercise-choice-field"><span>Muscle guidance from</span>${button('choose-parent-exercise',`<span>${esc(G.parentOptions.find(p=>p.id===e.muscle_parent_id)?.name||'No parent exercise')}</span><span aria-hidden="true">⌄</span>`,'focus-lift-select','aria-label="Choose parent exercise" aria-haspopup="dialog"')}<input type="hidden" name="muscle_parent_id" value="${esc(e.muscle_parent_id||'')}"></div><p class="sheet-note">Use a similar exercise’s muscle contributions as an estimate. Your own reviewed mapping takes priority. Names, equipment, loads and records stay separate.</p>`;
}
function exerciseForm(m){
 const e=m.draft||m.entity||{name:m.initialName||'',body_part:'Other',category:'Other',measurement:'weight_reps',notes:''};
 const back=m.entity?button('close-modal',icon('back'),'icon-button','aria-label="Back"'):'';
 if(m.entity)m.initialName??=exerciseName(m.entity);
 const name=m.draftName??m.initialName??e.name;
 const body=`<form id="exercise-form">
 <div class="exercise-fields">
  <div class="exercise-name">
   <label class="field">Name<input name="name" value="${esc(name)}" maxlength="160" required></label>
   ${m.entity?exerciseAliases(m.entity,name):''}
  </div>
  <div class="exercise-pair">
   ${exerciseChoices('body_part','Body Region',bodies,e.body_part)}
   ${C().movementField(e)}
  </div>
  <div class="exercise-pair">
   <label class="field">Track<select name="measurement">${Object.entries(measurements).map(([v,label])=>`<option value="${v}" ${v===e.measurement?'selected':''}>${label}</option>`).join('')}</select></label>
   ${exerciseChoices('category','Equipment',categories,e.category)}
  </div>
  ${window.WorkoutDisciplines.form(e)}
  ${C().form(e,false)}
  ${muscleParentForm(e)}
  <label class="field">Notes<textarea name="notes" maxlength="10000" placeholder="Your setup, technique cues or instructions…">${esc(e.notes)}</textarea></label>
 </div>
  <button class="primary full" type="submit">Save Exercise</button>
 </form>
 <dialog id="exercise-discard" aria-labelledby="exercise-discard-title">
  <h3 id="exercise-discard-title">Discard changes?</h3>
  ${button('exercise-keep','Keep editing','secondary full')}
  ${button('exercise-discard','Discard changes','danger-soft full')}
 </dialog>`;
 return window.WorkoutUI.sheet({title:m.entity?'Edit Exercise':'New Exercise',body,large:true,headerLeft:back});
}
function exerciseValues(){
 return JSON.stringify([...new FormData($('#exercise-form'))]);
}

function detailSetupChoices(m){return window.WorkoutExerciseDetails.choices(state.store,m.id);}
function detailSetupPicker(m){if(!exerciseSetupsEnabled())return '';const options=detailSetupChoices(m);if(!options.some(o=>o.setup))return '';const selected=m.setupSelection??options.map(o=>o.key),allSelected=options.every(o=>selected.includes(o.key));return `<fieldset class="detail-setups"><legend>Your setups</legend><label class="detail-setup-choice"><input type="checkbox" data-detail-all data-focus="detail-all" ${allSelected?'checked':''}><strong>Select all setups</strong></label>${options.map((o,i)=>`<label class="detail-setup-choice"><input type="checkbox" data-detail-setup="${esc(o.key)}" data-focus="detail-setup-${i}" ${selected.includes(o.key)?'checked':''}><span>${esc(o.setup?window.WorkoutSetup.summary(o.setup):'Setup not recorded')}<small>${o.count} completed working set${o.count===1?'':'s'}</small></span></label>`).join('')}</fieldset><p class="sheet-note">Your selection filters Records. History shows all setups.</p>`;}
function exerciseAbout(m,e){
 const mapping=window.WorkoutMapping, library=entityById('exercise',m.id);
 const withSetups=exerciseSetupsEnabled(),setups=withSetups&&library?window.WorkoutMappingUI.knownSetups(library):[];
 const setup=withSetups?(m.aboutSetup===undefined?(e.default_setup||null):m.aboutSetup):null;
 const description=window.WorkoutExerciseDetails.description(e,C()?.movement(e).id);
 const resolved=library&&mapping.resolve(e,setup);
 const confirmed=mapping.reviewed(resolved);
 const roles=confirmed?window.WorkoutGroupProposals.toGroups(resolved.roles):library?mapping.draft(e,setup).roles:[];
 const status=confirmed?'Reviewed':library&&mapping.scope(e,setup).mapping_review?'Deferred draft':'Proposed';
 const section=(title,body)=>`<section class="settings-card"><h3>${title}</h3>${body}</section>`;
 const chips=[e.category,C()?.movementLabel(e),measurements[e.measurement]].filter(Boolean).map(esc).join(' · ');
 const summary=roles.map(r=>`<div class="record-row"><strong>${esc(mapping.groupFor(r.target_id)?.label||mapping.portionLabel(r.target_id))}</strong><span>${esc(mapping.roles[r.role]||'')}</span></div>`).join('');
 const embedded=prefs().muscleMapping&&library;
 const viewer=prefs().anatomy&&library?button('anatomy-open','View exercise in 3D','text-button',`data-id="${esc(m.id)}"`):'';
 const selector=setups.length?`<label class="field">Setup<select data-about-setup><option value="">Exercise default</option>${setups.map((s,i)=>`<option value="${i}" ${setup&&mapping.setupKey(setup)===mapping.setupKey(s)?'selected':''}>${esc(window.WorkoutSetup.summary(s))}</option>`).join('')}</select></label>`:'';
 const variants=library?exercises().filter(v=>v.id!==m.id&&!v.archived&&(v.muscle_parent_id===m.id||e.muscle_parent_id&&(v.id===e.muscle_parent_id||v.muscle_parent_id===e.muscle_parent_id))):[];
 const proposal=library&&mapping.proposal(e);
 const guidance=proposal?.assumptions?`<details class="detail-extra"><summary>Execution assumed for this mapping</summary><p>${esc(proposal.assumptions)}</p></details>`:'';
 const benchName='Bench Press (Dumbbell)';
 const bench=m.id==='ex-bench-press-dumbbell'&&(window.WorkoutExerciseIdentity?.matches(e,benchName)??e.name===benchName);
 const parent=mapping.parent(e);
 const origin=!confirmed&&parent?`<p class="small muted">Guidance from ${esc(parent.name)}</p>`:'';

 return `<div data-exercise-about><div data-movement-preview aria-hidden="true"></div>
 ${section('The movement',`<p>${esc(description)}</p><p class="small muted">${chips}</p>${bench?'<ol><li>Set your feet and support your upper back on a flat bench.</li><li>Press the dumbbells upwards with your wrists over your forearms.</li><li>Lower smoothly through a comfortable range.</li></ol>':''}${prefs().muscleMapping?guidance:''}`)}
 ${section('Muscles worked',selector+(embedded?window.WorkoutMappingUI.aboutReview(m,library,setup):origin+(roles.length?`<p class="small muted">${status}</p>${summary}`:`<p class="muted">${confirmed?'Reviewed with no muscle groups assigned.':'No muscle groups available yet.'}</p>`))+viewer)}
 ${section(withSetups?'Your setup & notes':'Your notes',(withSetups?`<p>${esc(setup?window.WorkoutSetup.summary(setup):'Exercise default')}</p>`:'')+`<p class="detail-copy">${esc(e.notes||'No personal notes yet.')}</p>`+(library?button('edit-exercise','Edit exercise notes','text-button',`data-id="${esc(m.id)}"`):''))}
 ${variants.length?section('Related variations',variants.map(v=>button('picker-detail',esc(v.name),'text-button',`data-id="${esc(v.id)}"`)).join('')):''}
 </div>`;
}
function exerciseDetail(m){const focused=window.WorkoutSetupApplication.focused(prefs()),tabs=focused?['about','history']:['about','history','records','analytics'];if(!tabs.includes(m.tab))m.tab='about';if(!m.preserveRecordScope&&(!exerciseSetupsEnabled()||!detailSetupChoices(m).some(o=>o.setup)))m.setupSelection=null;const e=entityById('exercise',m.id)||state.editor?.entity.exercises.find(v=>v.exercise_id===m.id);if(!e)return sheet('Exercise','<p>This exercise is not available on this device.</p>');const matching=sessions().filter(s=>s.exercises.some(v=>v.exercise_id===m.id&&v.sets.some(x=>x.completed)));let content='';
if(m.tab==='analytics'){content=window.WorkoutExerciseAnalytics.render(all('sessions'),{...e,id:m.id},m.analytics??={});}else if(m.tab==='history'){content=matching.length?matching.map(s=>{const entries=s.exercises.filter(v=>v.exercise_id===m.id);return `<div class="history-card"><div class="history-date">${esc(dateLabel(s.started_at))}</div><h3>${esc(s.name)}</h3>${entries.flatMap(ex=>ex.sets.filter(v=>v.completed).map(v=>({v,ex}))).map(({v,ex},i)=>`<div class="record-row">${historySetMarker(v,i)}<strong>${esc(formatSet(v,ex.measurement))}</strong></div>`).join('')}</div>`;}).join(''):'<div class="empty compact"><p>No completed sets yet.</p></div>';}else if(m.tab==='records'){const picker=detailSetupPicker(m);content=(picker?`<details class="exrecords-setups" ${m.recordsSetupsOpen?'open':''}><summary>${m.setupSelection===null||m.setupSelection===undefined?'All setups':m.setupSelection.length+' selected setup'+(m.setupSelection.length===1?'':'s')}</summary>${picker}</details>`:'')+(m.setupSelection?.length===0?'<p class="empty compact">Select at least one setup to view records.</p>':window.WorkoutExerciseRecords.render(matching,m.id,e.measurement,!!m.recordsHistory,m.setupSelection??null));}else{
 content=exerciseAbout(m,e);
 if(!state.editor&&prefs().axoEnabled&&state.tab==='exercises')content+=window.WorkoutUI.button({
  action:'ask-axo',html:'Search the app guide',variant:'secondary',modifiers:['full'],
  attributes:`data-kind="launch" data-id="${esc(m.id)}"`
 });
}return sheet(exerciseName(e),`<div class="segmented exercise-detail-tabs" role="tablist" aria-label="Exercise details">${tabs.map(t=>button('detail-tab',t[0].toUpperCase()+t.slice(1),' '+(m.tab===t?'selected':''),`data-tab="${t}" role="tab" aria-selected="${m.tab===t}"`)).join('')}</div><div data-exercise-panel>${content}</div>`,'',true,entityById('exercise',m.id)?button('edit-exercise','Edit','text-button',`data-id="${esc(m.id)}"`):'');}
function confirmAction(title,message,fn,confirmLabel='Confirm',danger=false){openModal({type:'confirm',title,message,fn,confirmLabel,danger});}

async function moveExercise(exId,step){const list=state.editor.entity.exercises,at=list.findIndex(e=>e.id===exId),to=at+step;if(to<0||to>=list.length){toast(step<0?'Already first':'Already last');return;}[list[at],list[to]]=[list[to],list[at]];await persistEditor();closeModal();render();}
function normalizeSupersets(list){const groups={};for(const e of list)if(e.superset_id)groups[e.superset_id]=(groups[e.superset_id]||0)+1;for(const e of list)if(e.superset_id&&groups[e.superset_id]<2)e.superset_id=null;}
function validateSet(ex,s){const fields=ex.measurement==='reps'?['reps']:ex.measurement==='duration'?['duration']:ex.measurement==='distance_duration'?['distance','duration']:['weight','reps'];return fields.every(f=>s[f]!==null&&s[f]!==undefined&&Number.isFinite(Number(s[f]))&&(f==='weight'?num(s[f])>=0:num(s[f])>0))&&(!fields.includes('reps')||Number.isInteger(num(s.reps)))&&(!fields.includes('duration')||Number.isInteger(num(s.duration)));}
function startTimer(seconds,exId=null){if(!T.preferences().restTimer||!seconds)return;timer={until:Date.now()+seconds*1000,exId,alerted:false};writeLocal('workout.rest',timer);prepareAudio();if(state.editor)render();else updateTimers();}
function prepareAudio(){if(!T.preferences().restTimer||!T.preferences().restSound)return;try{audioContext ||= new (window.AudioContext||window.webkitAudioContext)();if(audioContext.state==='suspended')audioContext.resume();}catch{}}
function soundAlert(){if(!T.preferences().restTimer||!T.preferences().restSound)return;try{if(!audioContext)return;const oscillator=audioContext.createOscillator(),gain=audioContext.createGain();oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.frequency.value=660;gain.gain.setValueAtTime(.12,audioContext.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+.5);oscillator.start();oscillator.stop(audioContext.currentTime+.5);}catch{}}
function updateTimers(){window.WorkoutFriendPresence?.update();if(timer&&!T.preferences().restTimer){timer=null;writeLocal('workout.rest',null);$('[data-rest-banner]')?.remove();}const a=active();$$('[data-elapsed]').forEach(el=>{const s=all('sessions').find(v=>v.id===el.dataset.elapsed);if(s)el.textContent=duration(elapsed(s));});if(state.editor&&$('[data-editor-elapsed]'))$('[data-editor-elapsed]').textContent=duration(elapsed(state.editor.entity));$$('[data-rest-count]').forEach(el=>el.textContent=timer?duration((timer.until-Date.now())/1000):'0:00');if(timer&&timer.until<=Date.now()&&!timer.alerted){timer.alerted=true;writeLocal('workout.rest',timer);soundAlert();toast('Rest complete');}if(timer&&timer.until<Date.now()-10000){timer=null;writeLocal('workout.rest',null);$('[data-rest-banner]')?.remove();}}
// Page identity deliberately omits drafts, filters, timers and store revisions.
function navigationIdentity(){
 const m=state.modal;
 const main=[state.tab,state.editor?.kind,state.editor?.entity.id,
  state.tab==='groups'&&window.WorkoutGroupsUI.pageKey(),
  state.tab==='start'&&window.WorkoutPlanningUI?.getMotionKey(),
  state.tab==='exercises'&&[state.exerciseView,state.collectionId],
  state.tab==='goals'&&state.goalManagerId];
 const panel=m&&[m.type,m.section,m.id,m.peer,m.mode,m.detail?.id,m.step,m.quickStart,
  $('#modal-root .sheet-header h2')?.textContent];
 return JSON.stringify([main,panel]);
}
const pageForwards=new Set([
 'groups-person-group','groups-open',
 'profile-friends','profile-groups','profile-sessions','show-history','training-view','exercises-view','exercise-collection',
 'training-customise','settings-configure','library-browser-edit',
 'library-browser-detail','library-browser-open-added','split-preview','share-open-copy',
 'dashboard-preset-preview',
 'onboarding-launch','onboarding-continue','onboarding-jump','onboarding-guest','onboarding-v2-configure',
 'onboarding-v2-quick-next','onboarding-v2-next','onboarding-v2-jump','onboarding-v2-detailed',
 'onboarding-v2-experience-skip','onboarding-v2-goals-skip'
]);
const pageBacks=new Set(['groups-back','goal-manager-back','exercise-collections-back',
 'dashboard-home','library-browser-back','onboarding-exit','onboarding-v2-back','onboarding-v2-exit','onboarding-v2-finish']);
function pageActionDirection(action,el){
 if(pageBacks.has(action))return -1;
 if(pageForwards.has(action))return 1;
 if(action==='groups-archived')return window.WorkoutGroupsUI.showingArchived()?-1:1;
 if(action==='onboarding-move')return Number(el.dataset.direction);
 if(action==='minimize-editor'||action==='save-editor')return state.editor&&!$('.active-workout')?-1:0;
 if(['close-modal','backdrop','task-back','split-browse','dashboard-preset-cancel'].includes(action)){
  return $('#modal-root .library-destination,#modal-root .onboarding-preview')?-1:0;
 }
 return 0;
}
function navigatePage(direction,change){return window.WorkoutMotion.navigatePage(direction,change,navigationIdentity);}
function activateAction(action,el){
 const direction=pageActionDirection(action,el);
 const change=()=>action==='backdrop'?dismissModal():doAction(action,el);
 return direction?navigatePage(direction,change):change();
}
async function doAction(action,el,beforeDismiss){
 if(state.modal?.type==='set-options'&&el?.matches?.('.set-detail-control')){
  const row=$(state.modal.anchorSelector)?.closest('.set-row');
  setKeypad.openDetail(row?.querySelector('input[data-set-field]:enabled'),el);
  return;
 }
 if(action.startsWith('native-profile-')&&window.WorkoutNativeProfiles){await nativeProfileAction(action,el);return;}
 const navigation=window.WorkoutMotion?.tabState();
 if(navigation?.navigation==='profile'){
  const allowed=navigation.key!=='profile-back'||!window.WorkoutProfileUI.handleAction('profile-back',{});
  if(action==='tab'&&allowed)window.WorkoutMotion.completeTab();else await window.WorkoutMotion.endTab(allowed);if(!allowed)return;
 }
 // Bottom navigation has its own save/modal guards. Avoid routing each tap
 // through every feature before registering the latest navigation request.
 if(action==='tab')return switchTab(el.dataset.tab);
 if(action==='ask-axo' && prefs().axoEnabled) {
  if(el.dataset.kind==='launch') {
   if(state.editor)return;
   const exercise=el.dataset.id;
   if(state.modal)closeModal(true);
   window.WorkoutAskAxo.begin(exercise);
   if(state.tab==='axo'){render();window.scrollTo(0,0);}
   else await switchTab('axo');
   return;
  }
  if(state.tab==='axo'&&!state.editor&&!state.modal)return exclusive(()=>window.WorkoutAskAxo.handle(el.dataset));
  return;
 }
 if(await window.WorkoutAdaptiveUI?.action(action,el))return;
 if(window.WorkoutDashboardPresets.handleAction(action,el))return;
 if(window.WorkoutDashboardBrowser.handleAction(action,el))return;
 if(await window.WorkoutLibraryBrowser.handleAction(action,el))return;
 if(window.WorkoutOnboarding.handleAction(action,el))return;
 const focusedPlanSave=action==='split-download'&&state.modal?.browserReturn&&state.modal.kind==='weekly'&&window.WorkoutSetupApplication.focused(prefs());
 if(!focusedPlanSave&&!prefs().templates&&['template-add','preset-templates','pack-collection','pack-download','pack-remove','library-kind','library-filter','library-select-all','library-change','library-apply','library-delete','library-delete-apply','delete-template-prompt','weekly-add','weekly-create','split-browse','split-filter','split-preview','split-download','new-template','new-folder','folder-options','folder-new-template','rename-folder','ungroup-folder','template-add-week','pin-template','template-options','template-preview','edit-template','duplicate-template','archive-template-prompt','start-template','history-template','save-as-template'].includes(action)&&!(state.modal?.type==='split-library'&&state.modal.browserReturn&&['pack-collection','pack-download','pack-remove','split-browse','split-filter','split-preview'].includes(action)))return;
 if(await window.WorkoutGroupsUI?.handleAction(action,el.dataset,el))return;
 if(window.WorkoutProfileUI?.handleAction(action,el.dataset))return;
 if(action==='mapping-open'&&state.modal?.type==='exercise-form'){
  const editor=state.modal,data=new FormData($('#exercise-form'));
  rememberExerciseDraft(editor,data);
 }
 if(await window.WorkoutMappingUI?.handleAction(action,el.dataset))return;
 if(await window.WorkoutSetup?.handleAction(action,el.dataset))return;
 const d=el.dataset,m=state.modal,ed=state.editor;
 switch(action){
 case 'privacy-open':openModal({type:'settings',section:'privacy',privacyEntry:true,privacyOrigin:d.privacyOrigin||'profile',returnTo:m||null,restoreSelector:'[data-action="privacy-open"]'});break;
 case 'privacy-data':openModal({type:'settings',section:'data',privacyDataEntry:true,returnTo:m,restoreSelector:'[data-action="privacy-data"]'});break;
 case 'open-template-settings':openModal({type:'settings',section:'feature-templates',returnTo:m});break;
 case 'exercises-view':if(['library','collections'].includes(d.view)){closeModal(true);state.exerciseView=d.view;state.collectionId=null;render();window.scrollTo(0,0);focusExercisesHeader();}break;
 case 'exercise-collection':showCollection(d.id);break;
 case 'collection-new':openCollectionEditor();break;
 case 'collection-edit':{
  const record=all('exercise_collections').find(row=>row.id===state.collectionId);
  if(record)openCollectionEditor(record);else render();
  break;
 }
 case 'collection-back':await dismissModal(beforeDismiss);break;
 case 'collection-add':if(!m.saving)addCollectionMembers(m);break;
 case 'collection-up':case 'collection-down':case 'collection-remove':
  if(!m.saving)changeCollectionMember(m,d.id,action);
  break;
 case 'collection-delete':if(!m.saving)confirmCollectionClose(m,true);break;
 case 'collection-save':$('#collection-form')?.requestSubmit();break;
 case 'collection-restore':$('#collection-file')?.click();break;
 case 'exercise-collections-back':{const previous=state.collectionId;state.collectionId=null;render();window.scrollTo(0,state.collectionsScroll);$(`[data-action="exercise-collection"][data-id="${previous}"]`)?.focus({preventScroll:true});break;}
 case 'collection-clear':state.collectionQuery='';state.collectionRole='';state.collectionFilters={advancedSearch:state.collectionFilters.advancedSearch};render();$('[data-search="collection"]')?.focus({preventScroll:true});break;
 case 'exercises-views':case 'training-views':{
  const anchorSelector=`[data-action="${action}"][tabindex="0"]`;
  openModal({type:action,quick:true,anchorSelector,restoreSelector:anchorSelector});break;
 }
 case 'training-view':closeModal(true);await window.WorkoutPlanningUI.setView(d.view);window.scrollTo(0,0);$('#app [data-training-trigger][tabindex="0"]')?.focus({preventScroll:true});break;
 case 'training-customise':if(await window.WorkoutPlanningUI?.beforeLeave?.()===false)break;closeModal(true);await window.WorkoutPlanningUI.setView('dashboard');state.dashboardEditing=true;render();window.scrollTo(0,0);$('#app [data-action=dashboard-edit]')?.focus({preventScroll:true});break;
 case 'training-features':if(await window.WorkoutPlanningUI?.beforeLeave?.()===false)break;openModal({type:'settings',section:'main',restoreSelector:'[data-action=settings]'});$('#settings-core-plugins')?.scrollIntoView({block:'start'});break;
 case 'profile-open':await navigateProfile();break;
 case 'goal-manager-back':await backFromGoalManager();break;
 case 'profile-back':await navigateProfile(true);break;
 case 'profile-friends':case 'profile-groups':if(window.WorkoutGroupsUI.enabled()){window.WorkoutGroupsUI.setSocialView(action==='profile-friends'?'friends':'groups',{resetSearch:true});state.tab='groups';render();window.scrollTo(0,0);$('.social-section[aria-current=page]')?.focus({preventScroll:true});}else openModal({type:'settings',section:'groups',restoreSelector:`[data-action="${action}"]`});break;
 case 'profile-sessions':state.profileHistory=true;state.tab='history';render();window.scrollTo(0,0);$('#app .page-title-large')?.setAttribute('tabindex','-1');$('#app .page-title-large')?.focus({preventScroll:true});break;
 case 'profile-day':window.WorkoutProfileUI.selectDay(d.day);break;
 case 'go-start':state.tab='start';render();break;
 case 'settings':if(await window.WorkoutPlanningUI?.beforeLeave?.()===false)break;openModal({type:'settings',section:'main',restoreSelector:'[data-action=settings]'});if(d.settingsFocus==='features'){const content=$('.settings-page .sheet-content'),group=$('#settings-core-plugins');if(content&&group)content.scrollTop+=group.getBoundingClientRect().top-content.getBoundingClientRect().top;}break;
 case 'appearance-accent-reset':{const p=prefs();if(window.WorkoutAppearance.themes[p.theme].locks?.accent)break;p.accent=window.WorkoutAppearance.defaults.accent;savePrefs(p);applyDisplaySettings();renderModal();break;}
 case 'theme-preview-scheme':{if(m?.type!=='settings'||m.section!=='themes'||!Object.hasOwn(window.WorkoutAppearance.themes,d.theme)||window.WorkoutAppearance.themes[d.theme].locks?.scheme)break;const p=prefs(),next=themePreviewPalette(d.theme,p).mode==='dark'?'light':'dark';if(p.theme===d.theme){p.scheme=next;if(!savePrefs(p))break;if(m.themePreviewSchemes)delete m.themePreviewSchemes[d.theme];applyDisplaySettings();}else{m.themePreviewSchemes??={};m.themePreviewSchemes[d.theme]=next;}refreshThemeBrowser();$(`[data-action="theme-preview-scheme"][data-theme="${d.theme}"]`)?.focus({preventScroll:true});break;}
 case 'appearance-theme':{const p=prefs();if(Object.hasOwn(window.WorkoutAppearance.themes,d.theme)){const scroll=$('.settings-page .sheet-content')?.scrollTop||0;p.theme=d.theme;const preview=m?.themePreviewSchemes?.[d.theme];if(['light','dark'].includes(preview)&&!window.WorkoutAppearance.themes[d.theme].locks?.scheme)p.scheme=preview;if(!savePrefs(p))break;if(m?.themePreviewSchemes)delete m.themePreviewSchemes[d.theme];render();renderModal();if($('.settings-page .sheet-content'))$('.settings-page .sheet-content').scrollTop=scroll;$(`[data-action="appearance-theme"][data-theme="${d.theme}"]`)?.focus({preventScroll:true});}break;}
 case 'app-icon-select':{if(!window.WorkoutAppIcons.valid(d.key))break;const p=prefs();p.appIcon=d.key;if(!savePrefs(p))break;applyDisplaySettings();const scroll=$('.settings-page .sheet-content')?.scrollTop||0;renderModal();if($('.settings-page .sheet-content'))$('.settings-page .sheet-content').scrollTop=scroll;$(`[data-action="app-icon-select"][data-key="${d.key}"]`)?.focus({preventScroll:true});toast('Icon selected. Use Home Screen setup to apply it.');break;}
 case 'app-icon-copy':{try{await navigator.clipboard.writeText(window.WorkoutAppIcons.setupURL(prefs().appIcon));toast('Setup link copied. Paste it into Safari.');}catch{const input=$('#app-icon-setup-link');input?.focus();input?.select();toast('Select and copy the setup link.');}break;}
 case 'settings-close':await dismissModal(beforeDismiss);break;
 case 'flourish-studio-open':closeModal(true);await window.WorkoutFlourishStudio.openLibrary();break;
 case 'complexity-select':if(m?.type==='settings'&&m.section==='defaults'&&Object.hasOwn(window.WorkoutSetupApplication.levels,d.level)){
  m.pendingComplexity=d.level;renderModal();$('.settings-page [data-action="complexity-apply"]')?.focus({preventScroll:true});
 }break;
 case 'complexity-cancel':case 'complexity-apply':{
  if(m?.type!=='settings'||m.section!=='defaults'||!m.pendingComplexity)break;
  const level=m.pendingComplexity;
  if(action==='complexity-apply'){
   window.WorkoutSetupApplication.applyLevel(level);
   document.dispatchEvent(new Event('workout-preferences-changed'));render();
  }
  delete m.pendingComplexity;renderModal();$(`[data-action="complexity-select"][data-level="${level}"]`)?.focus({preventScroll:true});break;
 }
 case 'open-intelligent-axo':
  if(window.WorkoutSubscriptions.planState('axo').active)await window.WorkoutProFeatures?.openAxo();
  break;
 case 'subscription-account':{
  const subscriptions=window.WorkoutSubscriptions;
  if(!m||m.saving||!Object.hasOwn(subscriptions.plans,d.plan))break;
  m.saving=true;
  el.disabled=true;
  try{
   const activated=await subscriptions.accountAction(d.plan);
   if(state.modal===m&&activated&&m.type==='subscription-detail')closeModal();
   if(activated)toast(subscriptions.plans[d.plan].name+' is active');
  }catch{
   toast('Subscription status could not be confirmed. Check your account and try again.');
  }finally{
   delete m.saving;
   render();
   renderModal();
  }
  break;
 }
 case 'view-subscription':{
  const {plans}=window.WorkoutSubscriptions;
  if(Object.hasOwn(plans,d.plan))openModal({
   type:'subscription-detail',plan:d.plan,restoreSelector:`[data-action="view-subscription"][data-plan="${d.plan}"]`
  });
  break;
 }
 case 'device-session':deviceAction(m,d);break;
 case 'server-refresh':
  if(m?.section==='server-admin'&&canViewServer()){
   m.serverPanel=loadServerPanel(m,m.serverPanel);
   renderModal();
  }
  break;
 case 'settings-section':window.WorkoutAccounts.back();await navigateSettings(m,d.section);break;
 case 'settings-back':delete m.pendingComplexity;if(['alpha-testers','demo-profiles'].includes(m.section)&&window.WorkoutAccounts.back()){renderModal();break;}if(m.sectionTrail?.at(-1)?.to===m.section){const previous=m.sectionTrail.pop();m.section=previous.from;renderModal();const box=$('.settings-page .sheet-content');if(box){box.scrollTop=previous.scroll;box.querySelector(`[data-section="${CSS.escape(previous.to)}"]`)?.focus({preventScroll:true});}break;}if(m.section==='import-source'){m.section='import-export';delete m.importSource;renderModal();break;}if(m.libraryBrowserEntry){closeModal();break;}if(m.privacyDataEntry||m.section==='privacy'&&m.privacyEntry){closeModal();break;}if(m.dashboardEditor&&m.section.startsWith('feature-')){m.section=m.dashboardEditorReturn||'feature-coreDashboard';m.dashboardEditor=false;renderModal();break;}if(m.section==='dashboard'&&m.dashboardReturn==='home'){closeModal(true);break;}if(m.section==='main')closeModal();else{m.section=m.section==='dashboard'?'layout':m.section==='themes'?'display':m.section==='install'?'data':'main';renderModal();}break;
 case 'analytics-widget-settings':if(window.WorkoutDashboard.widgets('advanced').some(w=>w.id===d.widget))openModal({type:'analytics-widget-settings',widget:d.widget,dashboard:!!el.closest('.workout-dashboard')});break;
 case 'analytics-edit':toggleAnalyticsEditing();break;
 case 'analytics-widgets':if(['basic','advanced'].includes(d.source))window.WorkoutDashboardBrowser.openAnalytics(d.source,m,`[data-action=analytics-widgets][data-source=${d.source}]`);break;
 case 'analytics-manage':window.WorkoutLibraryBrowser.open('basic','added',m,'[data-action=analytics-manage]');break;
 case 'analytics-widget-remove':case 'analytics-widget-move':{const p=prefs(),list=p.analyticsWidgets[d.source];if(!list)break;const i=list.indexOf(d.widget);if(i<0)break;if(action==='analytics-widget-remove')list.splice(i,1);else{const j=i+Number(d.direction);if(j<0||j>=list.length)break;[list[i],list[j]]=[list[j],list[i]];}if(!savePrefs(p))break;refreshWidgetControls();const next=action==='analytics-widget-move'?d.widget:list[Math.min(i,list.length-1)];($(`[data-analytics-widget-id="${next}"] .dashboard-inline-controls button:not(:disabled)`)||$('#app [data-action=analytics-edit]'))?.focus({preventScroll:true});break;}
 case 'widget-to-dashboard':await addDashboardWidget(d.widget);break;
 case 'dashboard-add-widget':window.WorkoutDashboardBrowser.open(m);break;
 case 'widget-resize':{const model=widgetResizeSnapshot(d.sizeOwner,d.widget);if(model)openModal({type:'widget-resize',...model});break;}
 case 'widget-resize-set':{if(m?.type!=='widget-resize')break;try{saveWidgetSize(m,d.size);closeModal(true);render();document.querySelector(m.restoreSelector)?.focus({preventScroll:true});toast('Widget resized');}catch(e){m.error=e.message;renderModal();}break;}
 case 'dashboard-edit':toggleDashboardEditing();break;
 case 'dashboard-home':if(await window.WorkoutPlanningUI?.beforeLeave?.()===false)break;state.dashboardFeature=false;state.tab='start';render();window.scrollTo(0,0);break;
 case 'focus-widget-detail':if(prefs().dashboard.modules.includes(d.widget))openModal({type:'dashboard-widget-detail',widgetId:d.widget,presetId:prefs().dashboard.activePresetId,returnTo:m,restoreSelector:'[data-action=focus-widget-detail]'});break;
 case 'dashboard-module':{const D=window.WorkoutDashboard;if(d.operation==='add'){const w=D.modules.find(w=>w.id===d.module);if(w&&D.offered(w,prefs()))await addDashboardWidget(d.module);break;}const p=prefs(),units=D.dashboardUnits(p.dashboard),unit=units.find(w=>w.id===d.module);if(!unit)break;const i=units.indexOf(unit);if(d.operation==='remove')p.dashboard.modules=p.dashboard.modules.filter(id=>id!==unit.id);else if(d.operation==='move'&&unit.placement!=='header'){const cards=units.filter(w=>w.placement!=='header'),from=cards.indexOf(unit),other=cards[from+Number(d.direction)],j=units.indexOf(other);if(j<0)break;[units[i],units[j]]=[units[j],units[i]];p.dashboard=D.reorderDashboard(p.dashboard,units.map(w=>w.id));}else break;if(!savePrefs(p))break;const scroll=$('.settings-page .sheet-content')?.scrollTop||0;render();renderModal();if($('.settings-page .sheet-content'))$('.settings-page .sheet-content').scrollTop=scroll;const updated=D.dashboardUnits(p.dashboard),focusId=d.operation==='remove'?updated[Math.min(i,updated.length-1)]?.id:unit.id;const row=$(`[data-dashboard-editor-module="${focusId}"]`)||$(`[data-dashboard-module="${focusId}"] .dashboard-inline-controls`);(row?.querySelector(`button[data-direction="${d.direction}"]:not(:disabled)`)||row?.querySelector('button:not(:disabled)')||$('#app [data-action=dashboard-edit]'))?.focus({preventScroll:!!m});break;}
 case 'dashboard-feature-settings':m.dashboardEditorReturn=m.section;m.section='feature-'+d.feature;m.dashboardEditor=true;renderModal();break;
 case 'dashboard-period':{const p=prefs();p.dashboard.days=Number(d.days)===30?30:7;savePrefs(p);render();break;}
 case 'anatomy-tab-move':{const p=prefs(),i=p.anatomyViewOrder.indexOf(d.key),j=i+Number(d.direction);if(i>=0&&Math.abs(Number(d.direction))===1&&j>=0&&j<p.anatomyViewOrder.length){[p.anatomyViewOrder[i],p.anatomyViewOrder[j]]=[p.anatomyViewOrder[j],p.anatomyViewOrder[i]];const scroll=$('.settings-page .sheet-content')?.scrollTop||0;savePrefs(p);renderModal();$('.settings-page .sheet-content').scrollTop=scroll;const row=$(`[data-anatomy-order="${d.key}"]`);(row?.querySelector(`[data-direction="${d.direction}"]:not(:disabled)`)||row?.querySelector('button:not(:disabled)'))?.focus({preventScroll:true});}break;}
 case 'settings-bottom-move':{
  const p=prefs(),visible=bottomTabs().map(([key])=>key),position=visible.indexOf(d.key),direction=Number(d.direction),next=position+direction;
  if(position<0||Math.abs(direction)!==1||next<0||next>=visible.length)break;
  const order=p.bottomTabOrder||[...visible,...navigationTabs.map(([key])=>key).filter(key=>!visible.includes(key))],i=order.indexOf(d.key),j=order.indexOf(visible[next]);
  [order[i],order[j]]=[order[j],order[i]];p.bottomTabOrder=order;savePrefs(p);
  const scroll=$('.settings-page .sheet-content')?.scrollTop||0;render();renderModal();const content=$('.settings-page .sheet-content');if(content)content.scrollTop=scroll;
  const row=$(`[data-bottom-tab-key="${d.key}"]`);(row?.querySelector(`[data-direction="${d.direction}"]:not(:disabled)`)||row?.querySelector('button:not(:disabled)'))?.focus({preventScroll:true});break;
 }
 case 'settings-bottom-reset':{const p=prefs();p.bottomTabOrder=null;savePrefs(p);const scroll=$('.settings-page .sheet-content')?.scrollTop||0;render();renderModal();const content=$('.settings-page .sheet-content');if(content)content.scrollTop=scroll;$('.bottom-tab-order button:not(:disabled)')?.focus({preventScroll:true});break;}
 case 'settings-workspace-move':{const p=prefs(),enabled=workspaceFeatures().filter(f=>f.coreEnabled).map(f=>f.key),position=enabled.indexOf(d.key),direction=Number(d.direction),next=position+direction,i=p.workspaceOrder.indexOf(d.key),j=p.workspaceOrder.indexOf(enabled[next]);if(position>=0&&Math.abs(direction)===1&&next>=0&&next<enabled.length&&i>=0&&j>=0){[p.workspaceOrder[i],p.workspaceOrder[j]]=[p.workspaceOrder[j],p.workspaceOrder[i]];savePrefs(p);const scroll=$('.settings-page .sheet-content')?.scrollTop||0;render();renderModal();const content=$('.settings-page .sheet-content');if(content)content.scrollTop=scroll;const row=$(`[data-workspace-key="${d.key}"]`);(row?.querySelector(`[data-direction="${d.direction}"]:not(:disabled)`)||row?.querySelector('button:not(:disabled)'))?.focus({preventScroll:true});}break;}
 case 'settings-move':{const p=prefs(),i=p.order.indexOf(d.key),j=i+Number(d.direction);if(i>=0&&j>=0&&j<p.order.length){[p.order[i],p.order[j]]=[p.order[j],p.order[i]];savePrefs(p);render();renderModal();}break;}

 case 'settings-reset':{const section=d.resetSection||m.section;resetSettings(section);render();renderModal();if(d.resetSection)focusSettingsGroup(section);toast('Section defaults restored');break;}
 case 'settings-configure':if(d.feature==='coreGoals'){await openGoalManager();break;}if(d.feature==='adaptiveTemplates'){window.WorkoutAdaptiveUI.open();break;}closeModal(true);state.tab='start';await window.WorkoutPlanningUI.setView(d.feature==='coreDashboard'?'dashboard':d.feature==='analytics'?'advanced-analytics':d.feature==='coreAnalytics'?'core-analytics':d.feature);break;
 case 'core-period':state.coreDays=Number(d.days)===30?30:7;render();break;
 case 'settings-data':await navigateSettings(m,'data');break;
 case 'sync-options':openModal({type:'settings',section:'data'});break;
 case 'task-back':if(m?.type==='workout-review'&&m.pair){await handleWorkoutReview(m,{review:'back'});break;}if(!m?.saving){if(m?.returnTo)closeModal();else await dismissModal();}break;
 case 'exercise-keep':$('#exercise-discard').close();break;
 case 'exercise-discard':$('#exercise-discard').close();closeModal();break;
 case 'close-modal':await dismissModal(beforeDismiss);break;
 case 'backdrop':if(el===eventTargetBackdrop)await dismissModal();break;
 case 'workout-review':await handleWorkoutReview(m,d);break;
 case 'sync-check':{
  const panel=$('[data-sync-center]');
  if(panel&&!state.store.syncing){
   $('[data-action="sync-check"]').disabled=true;
   panel.innerHTML=syncCenterMarkup(true);
  }
  break;
 }
 case 'sync-now':await store.sync();renderModal();toast(state.store?.pending?'Changes are saved on this phone':syncDescription());break;
 case 'export-data':await store.exportData();toast('Backup exported');break;
 case 'apply-app-update':

 case 'check-app-update':await window.WorkoutUpdates.refresh();break;
 case 'repair-app':if(await prepareForAppUpdate()!==false)location.assign('/api/app-update?space='+encodeURIComponent(window.WorkoutAccounts?.path||'/')+(location.hash||''));break;
 case 'install-help':await navigateSettings(m,'install');break;
 case 'conflict-local':{await store.resolveConflict('local');if(state.editor){const current=entityById(state.editor.kind,state.editor.entity.id);if(current)state.editor.entity=clone(current);}closeModal();render();break;}
 case 'conflict-server':confirmAction('Use Server Version?','Pending edits to this record on this phone will be replaced. Export a backup first if you want to keep a copy.',async()=>{await store.resolveConflict('server');state.editor=null;closeModal(true);render();},'Use Server Version');break;
 case 'planner-roles':closeModal(true);window.WorkoutPlanningUI?.editRoles(d.id);break;
 case 'weekly-add':window.WorkoutLibraryBrowser.open('weekly','created',m,'[data-action=weekly-add]');break;
 case 'weekly-create':closeModal(true);window.WorkoutWeeklyUI.createPlan();break;
 case 'template-add':window.WorkoutLibraryBrowser.open('template','created',m,'[data-action=template-add]');break;
 case 'preset-templates':openModal({type:'split-library',kind:'template'});break;
 case 'split-browse':openModal({type:'split-library',kind:d.kind||'weekly',goal:d.goal||'All',collection:d.collection||'starter'});break;
 case 'pack-collection':openModal({...m,id:null,collection:d.collection});break;
 case 'pack-download':await exclusive(async()=>{m.downloading=true;m.error='';renderModal();try{await window.WorkoutSplitLibrary.download(d.pack);if(m.kind!=='template'&&!window.WorkoutSplitLibrary.installed(window.WorkoutSplitLibrary.packs.find(p=>p.id===d.pack),store.getState()))await addPreset('weekly',d.pack);}catch(error){m.error=error.message;}finally{m.downloading=false;if(state.modal===m)renderModal();}});break;
 case 'pack-remove':confirmAction('Remove downloaded pack?','The download will be removed from this device. Templates and plans you added or edited, and workout history, will be kept.',async()=>{await window.WorkoutSplitLibrary.removeDownload(d.pack);openModal({...m,id:m.collection==='downloaded'?null:m.id});},'Remove download');if(m.browserReturn)state.modal.returnTo=m;break;
 case 'split-filter':openModal({...m,id:null,goal:d.goal});break;
 case 'split-preview':openModal({...m,id:d.id});break;
 case 'split-download':await exclusive(async()=>{const single=m.kind==='template',phaseId=$('#split-phase')?.value||null,lib=window.WorkoutSplitLibrary;const entries=single?lib.prepareSingle(d.id,store.getState()):lib.prepare(d.id,store.getState(),phaseId);await store.saveBatch(entries);state.templatesExpanded=true;window.WorkoutWeeklyUI.setExpanded(true);if(m.browserReturn){m.returnTo.notice=single?'Template added to My Templates.':'Weekly plan added.';closeModal();}else closeModal(true);render();toast(single?'Template added to My Templates':'Weekly plan added');});break;
 case 'library-manage':window.WorkoutLibraryBrowser.open(d.kind==='weekly_plan'?'weekly':'template','created',m,'[data-action=library-manage]');break;
 case 'library-kind':openModal({...m,kind:d.kind,selected:[]});break;
 case 'library-filter':openModal({...m,filter:d.filter,selected:[]});break;
 case 'library-select-all':{const rows=libraryRows(m);m.selected=rows.every(x=>m.selected.includes(x.id))?[]:rows.map(x=>x.id);renderModal();break;}
 case 'library-change':libraryChangePrompt(m.kind,d.id?[d.id]:m.selected,d.archived==='true',m);break;
 case 'library-delete':libraryDeletePrompt(m.kind,d.id?[d.id]:m.selected,m);break;
 case 'library-delete-apply':await exclusive(()=>applyLibraryDelete(m));break;
 case 'library-apply':await exclusive(()=>applyLibraryChange(m,!!$('#library-archive-children')?.checked));break;

 case 'new-template':openModal({type:'new-template'});break;
 case 'new-folder':openModal({type:'new-folder'});break;
 case 'folder-options':openModal({type:'folder-options',folder:d.folder});break;
 case 'folder-new-template':openModal({type:'new-template',folder:d.folder});break;
 case 'rename-folder':openModal({type:'rename-folder',folder:d.folder});break;
 case 'ungroup-folder':{for(const t of all('templates').filter(t=>t.folder===d.folder&&!t.archived))await store.save('template',{...clone(t),folder:''});closeModal();render();break;}
 case 'template-add-week':await flushEditor();if(!templateChooserContext())closeModal(true);window.WorkoutWeeklyUI.addTemplate(d.id);break;
 case 'pin-template':{await flushEditor();const t=entityById('template',d.id);if(t){const saved=await store.save('template',{...clone(t),pinned:!t.pinned});if(state.editor?.kind==='template'&&state.editor.entity.id===t.id)state.editor.entity=clone(saved);closeTemplateModal();render();}break;}
 case 'template-options':openModal({type:'template-options',id:d.id});break;
 case 'template-preview':openModal({type:'template-preview',id:d.id});break;
 case 'edit-template':{const t=entityById('template',d.id);if(t)await openEditor('template',t);break;}
 case 'duplicate-template':{const t=entityById('template',d.id);if(!t)break;const copied=await store.save('template',{...clone(t),id:id(),name:`${t.name} Copy`,exercises:freshInstances(t.exercises),version:0});await openEditor('template',copied);toast('Template duplicated');break;}
 case 'delete-template-prompt':await flushEditor();libraryDeletePrompt('template',[d.id],m);break;
 case 'archive-template-prompt':await flushEditor();libraryChangePrompt('template',[d.id],true);break;
 case 'weekly-review':openModal({type:'weekly-review'});break;
 case 'quick-templates':openModal({type:'quick-templates',restoreSelector:'[data-action=quick-templates]'});break;
 case 'quick-import':openModal({type:'settings',section:'import-export'});break;
 case 'quick-start':
 case 'start-empty':await exclusive(()=>beginWorkout());break;
 case 'start-template':await exclusive(()=>beginWorkout(entityById('template',d.id)));break;
 case 'resume':if(active())openEditor('session',active());break;
 case 'cancel-existing-prompt':confirmAction('Discard Current Workout?','This unfinished workout will be removed from your active view. It remains in your data export.',async()=>{const s=active();if(s)await store.save('session',{...clone(s),status:'discarded',ended_at:now()});timer=null;writeLocal('workout.rest',null);closeModal(true);render();},'Discard Workout',true);break;
 case 'minimize-editor':{if(!checkEditorFields())break;await flushEditor();if(state.editor!==ed||state.modal)break;const commit=()=>{if(state.editor!==ed||state.modal)return;state.editor=null;render();if(ed.libraryReturn)openModal(ed.libraryReturn);};if(beforeDismiss){if(await beforeDismiss())commit();}else{setKeypad?.close({immediate:true});const sheet=$('.active-workout');if(sheet&&window.WorkoutMotion)await window.WorkoutMotion.dismiss(sheet,commit);else commit();}break;}
 case 'save-editor':if(!checkEditorFields())break;await persistEditor();await flushEditor();state.editor=null;render();if(ed.libraryReturn)openModal(ed.libraryReturn);toast('Saved');break;
 case 'open-session':{const s=entityById('session',d.id);if(s)openModal({type:'history-detail',id:s.id,...(m?.type==='weekly-review'?{returnTo:m}:{})});break;}
 case 'history-recovery':openModal({type:'history-recovery',returnTo:m||null,restoreSelector:'[data-action="history-recovery"]'});break;
 case 'history-recovery-preview':{
  const row=store.deletedWorkouts(state.store).find(s=>s.id===d.id);
  if(row)openModal({type:'history-recovery-preview',id:row.id,version:row.version,returnTo:m});
  else renderModal();
  break;
 }
 case 'history-restore':{
  if(m?.type!=='history-recovery-preview')break;
  await exclusive(async()=>{
   await store.restoreWorkout(m.id,m.version);
   closeModal(true);render();toast('Workout restored to History.');
  });break;
 }
 case 'history-options':openModal({type:'history-options',id:d.id,returnTo:m?.type==='history-detail'?m:null});break;
 case 'history-edit':{const s=entityById('session',d.id);if(s?.import_source){await window.WorkoutImportUI.openBatch(s.import_source.batch_id,s.import_source.source);break;}if(s)await openEditor('session',s,false);break;}
 case 'history-duration':{const s=entityById('session',d.id);if(s?.import_source){await window.WorkoutImportUI.openBatch(s.import_source.batch_id,s.import_source.source);break;}if(s){await openEditor('session',s,true);openModal({type:'workout-duration'});}break;}
 case 'history-template':{const s=entityById('session',d.id);if(s?.import_source&&s.exercises.some(e=>e.import_source?.status==='defer')){await window.WorkoutImportUI.openBatch(s.import_source.batch_id,s.import_source.source);toast('Match or create the unresolved exercises before using this workout again.');break;}if(s){await exclusive(()=>store.save('template',{id:id(),name:s.name,folder:'',notes:s.notes||'',archived:false,exercises:freshInstances(s.exercises),version:0}));closeModal(true);render();toast('Saved as template');}break;}
 case 'history-delete':{const s=entityById('session',d.id);if(s)confirmAction('Delete Workout?','Remove this workout from History and time accounting? You can restore it from Deleted workouts.',async()=>{await store.save('session',{...clone(s),status:'discarded'});closeModal(true);render();},'Delete Workout',true);break;}
 case 'history-share':{const s=entityById('session',d.id);if(!s)break;if(navigator.share){try{await navigator.share({title:s.name,text:historyShareText(s)});}catch(error){if(error.name!=='AbortError')openModal({type:'history-share',id:s.id,returnTo:m});}}else openModal({type:'history-share',id:s.id,returnTo:m});break;}
 case 'history-copy':{const s=entityById('session',d.id);if(s){try{await navigator.clipboard.writeText(historyShareText(s));toast('Workout summary copied');}catch{toast('Select and copy the summary text above');}}break;}
 case 'edit-history':ed.readonly=false;render();break;
 case 'repeat-workout':{const s=entityById('session',d.id);if(s?.import_source&&s.exercises.some(e=>e.import_source?.status==='defer')){await window.WorkoutImportUI.openBatch(s.import_source.batch_id,s.import_source.source);toast('Match or create the unresolved exercises before using this workout again.');break;}if(s){if(ed)await flushEditor();await exclusive(()=>beginWorkout({...s,id:null,exercises:s.exercises.map(e=>({...e,sets:e.sets.filter(set=>set.completed)})).filter(e=>e.sets.length)}));}break;}
 case 'editor-options':openQuickMenu({type:'editor-options'},el);break;
 case 'reorder-exercises':if(ed&&!ed.readonly){window.WorkoutReorder.cancel();ed.reordering=!ed.reordering;closeModal(true);render();$('.workout-edit')?.focus({preventScroll:true});}break;
 case 'workout-note':ed.notesOpen=!ed.notesOpen;closeModal(true);render();if(ed.notesOpen&&!ed.readonly)$('[data-editor-field="notes"]')?.focus();break;
 case 'close-workout-note':await flushEditor();ed.notesOpen=false;render();break;
 case 'exercise-note':ed.exerciseNotesOpen ||= new Set();ed.exerciseNotesOpen.add(d.exId);closeModal(true);render();$$('[data-exercise-field="notes"]').find(el=>el.dataset.exId===d.exId)?.focus();break;
 case 'edit-workout-duration':openModal({type:'workout-duration'});break;
 case 'edit-workout-date':openModal({type:'workout-date'});break;
 case 'save-as-template':{await flushEditor();const t=await store.save('template',{id:id(),name:ed.entity.name,folder:'',notes:ed.entity.notes||'',archived:false,exercises:ed.weeklyContext?clone(ed.entity.exercises):freshInstances(ed.entity.exercises),version:0});closeModal(true);toast(`Saved ${t.name} as a template`);break;}
 case 'discard-history-prompt':confirmAction('Remove from History?','This workout will be hidden from History and records. You can restore it from Deleted workouts.',async()=>{await flushEditor();await store.save('session',{...clone(ed.entity),status:'discarded'});state.editor=null;closeModal(true);render();},'Remove Workout',true);break;
 case 'add-exercises':openExercisePicker({superset:false});break;
 case 'pick-no-exercise':if(m?.type==='picker'&&m.emptyChoice){m.selected=[];renderModal();}break;
 case 'pick-exercise':{
  if(m?.type!=='picker')break;
  const index=m.selected.indexOf(d.id),chosen=entityById('exercise',d.id);
  if(index<0&&!pickerAccepts(chosen,m))throw Error('Choose an available exercise.');
  if(m.singleSelect)m.selected=[d.id];else if(index>=0)m.selected.splice(index,1);else{if(m.maxSelected&&m.selected.length>=m.maxSelected)throw Error(`Choose up to ${m.maxSelected} exercises. Remove one to choose another.`);m.selected.push(d.id);}
  const scroll=$('#modal-root .sheet-content')?.scrollTop||0;renderModal();$('#modal-root .sheet-content').scrollTop=scroll;
  ($(`#modal-root .exercise-row[data-id="${CSS.escape(d.id)}"]`)||$('#modal-root [data-search="picker"]'))?.focus({preventScroll:true});break;
 }
 case 'add-picked':{if(m?.onSelectMany){if(m.selected.some(id=>!pickerAccepts(entityById('exercise',id),m)))throw Error('Choose available exercises.');if(m.maxSelected&&m.selected.length>m.maxSelected)throw Error(`Choose up to ${m.maxSelected} exercises.`);if(m.saving)break;m.saving=true;renderModal();try{if(await m.onSelectMany([...m.selected])!==false&&state.modal===m)closeModal();}finally{m.saving=false;if(state.modal===m)renderModal();}break;}if(m?.singleSelect){const chosen=entityById('exercise',m.selected[0]);if(!(m.emptyChoice&&!m.selected.length)&&(m.selected.length!==1||!pickerAccepts(chosen,m)))throw Error('Choose an available exercise.');if(await m.onSelect(chosen)!==false&&state.modal===m)closeModal();break;}if(!ed||!m.selected.length)break;if(ed.entity.exercises.length-(m.replaceId?1:0)+m.selected.length>100){toast('A workout can contain up to 100 exercises');break;}const add=m.selected.map(v=>entityById('exercise',v)).filter(Boolean).map(instanceFromExercise);if(!m.replaceId&&ed.kind==='session'&&ed.entity.status==='active'&&window.WorkoutTogether.planning(ed.entity.id)){
   if(m.saving)break;
   m.saving=true;
   try{await window.WorkoutTogether.addPlans(add,m);if(state.modal===m)closeModal(true);}
   finally{m.saving=false;}
   break;
  }
  if(T.preferences().supersetsEnabled&&m.superset&&add.length>1){const group=id();add.forEach(v=>v.superset_id=group);}if(m.replaceId){const at=ed.entity.exercises.findIndex(e=>e.id===m.replaceId);if(at>=0)ed.entity.exercises.splice(at,1,...add);}else ed.entity.exercises.push(...add);normalizeSupersets(ed.entity.exercises);await persistEditor();closeModal(true);render();break;}
 case 'library-toggle-performed':{const context=d.context||'library',source=exerciseFilterSource(context);source.activity=source.activity==='performed'?'':'performed';if(context==='picker')renderModal();else render();$(context==='picker'?'#modal-root [data-action=library-toggle-performed]':'#app [data-action=library-toggle-performed]')?.focus({preventScroll:true});break;}
 case 'library-filters':{const context=d.context||'library',source=exerciseFilterSource(context);source.filtersExpanded=!source.filtersExpanded;if(context==='picker')renderModal();else render();$(context==='picker'?'#modal-root [data-action=library-filters]':'#app [data-action=library-filters]')?.focus({preventScroll:true});break;}
 case 'library-clear-filters':{const context=d.context||'library',source=exerciseFilterSource(context);for(const key of libraryFilterKeys)source[key]=key==='descending'?false:'';if(context==='picker')renderModal();else render();$(context==='picker'?'#modal-root [data-action=library-filters]':'#app [data-action=library-filters]')?.focus({preventScroll:true});break;}
 case 'toggle-advanced-search':{const source=exerciseFilterSource(d.context);source.advancedSearch=!source.advancedSearch;if(d.context==='picker')renderModal();else render();const toggle=document.querySelector(`[data-action="toggle-advanced-search"][data-context="${d.context}"]`);toggle?.focus({preventScroll:true});break;}
 case 'sort-exercises':{const source=exerciseFilterSource(d.context);
 if(d.context==='collection'&&currentCollection()?.personal){
  if(source.descending)delete source.descending;
  else source.descending=source.descending===false;
 }else source.descending=!source.descending;if(d.context==='picker')renderModal();else render();$(`[data-action=sort-exercises][data-context="${d.context}"]`)?.focus({preventScroll:true});break;}
 case 'anatomy-open':openModal({type:'anatomy',exerciseId:d.id||null,returnTo:m});break;
 case 'review-attributions':{const recent=recentExerciseUsage(all('sessions'));openModal({type:'attribution-review',scope:exercises().some(e=>!e.muscle_attribution&&recent.has(e.id))?'recent':'ready',query:'',selected:new Map(),returnTo:m?.type==='anatomy'?m:null});break;}
 case 'attribution-edit':m.selected.delete(d.id);openModal({type:'exercise-form',entity:clone(entityById('exercise',d.id)),returnTo:m});break;
 case 'apply-attributions':await exclusive(()=>applyAttributions(m));break;
 case 'undo-attributions':await exclusive(()=>undoAttributions(m));break;
 case 'choose-parent-exercise':{if(m?.type!=='exercise-form')break;const form=$('#exercise-form'),data=new FormData(form),e=m.draft||m.entity;rememberExerciseDraft(m,data);openExercisePicker({singleSelect:true,pickerIds:window.WorkoutGroupProposals.eligibleParents(e).map(p=>p.id),selected:m.draft.muscle_parent_id?[m.draft.muscle_parent_id]:[],emptyChoice:'No parent exercise',returnTo:m,restoreSelector:'[data-action="choose-parent-exercise"]',onSelect:exercise=>{m.draft.muscle_parent_id=exercise?.id||'';openModal(m);}});break;}
 case 'new-exercise':openModal({type:'exercise-form',initialName:el.closest('[data-search-results="library"] .empty')?state.query.trim().slice(0,160):'',returnTo:m?.type==='picker'?m:null});break;
 case 'edit-exercise':openModal({type:'exercise-form',entity:clone(entityById('exercise',d.id)),returnTo:m});break;
 case 'exercise-detail':openModal({type:'detail',id:d.id,tab:'about',restoreSelector:state.tab==='exercises'?`[data-action="exercise-detail"][data-id="${CSS.escape(d.id)}"]`:undefined});break;
 case 'picker-detail':openModal({type:'detail',id:d.id,tab:'about',returnTo:m});break;
 case 'detail-tab':m.tab=d.tab;m.recordsHistory=false;renderModal();break;
 case 'detail-records-history':if(m?.type==='detail'){m.recordsScroll=$('.sheet-content')?.scrollTop||0;m.recordsHistory=true;renderModal();$('.exrecords-history-title')?.focus({preventScroll:true});}break;
 case 'detail-records-back':if(m?.type==='detail'){m.recordsHistory=false;renderModal();$('.exrecords-history-button')?.focus({preventScroll:true});if($('.sheet-content'))$('.sheet-content').scrollTop=m.recordsScroll||0;}break;
 case 'detail-chart-expand':if(m?.type==='detail'){m.analytics??={};m.analytics.expanded=d.chart;renderModal();document.querySelector(d.chart?'[data-action="detail-chart-expand"]':'.exercise-detail-tabs [data-tab="analytics"]')?.focus();}break;
 case 'setup-use-confirm':await window.WorkoutSetup.handleAction('equipment-confirm',d);closeModal();render();break;
 case 'setup-overview':openModal({type:'setup-overview',exId:d.exId});break;
 case 'exercise-options':openQuickMenu({type:'exercise-options',exId:d.exId},el);break;
 case 'rest-options':openModal({type:'rest',exId:d.exId});break;
 case 'rest-preset':$('#rest-form input[name="seconds"]').value=d.seconds;break;
 case 'superset-options':{if(!T.preferences().supersetsEnabled)break;const ex=exerciseInEditor(d.exId);openModal({type:'superset',exId:d.exId,selected:ed.entity.exercises.filter(e=>e.id!==d.exId&&ex?.superset_id&&e.superset_id===ex.superset_id).map(e=>e.id)});break;}
 case 'save-superset':{if(!T.preferences().supersetsEnabled)break;const ex=exerciseInEditor(m.exId),chosen=[m.exId,...m.selected],old=ex.superset_id,group=m.selected.length?id():null;ed.entity.exercises.forEach(e=>{if(chosen.includes(e.id))e.superset_id=group;else if(old&&e.superset_id===old)e.superset_id=null;});normalizeSupersets(ed.entity.exercises);await persistEditor();closeModal(true);render();break;}
 case 'move-exercise-up':await moveExercise(d.exId,-1);break;
 case 'move-exercise-down':await moveExercise(d.exId,1);break;
 case 'replace-exercise':openExercisePicker({superset:false,replaceId:d.exId});break;
 case 'remove-exercise-prompt':confirmAction('Remove Exercise?','Remove this exercise and its sets from this workout?',async()=>{ed.entity.exercises=ed.entity.exercises.filter(e=>e.id!==d.exId);normalizeSupersets(ed.entity.exercises);await persistEditor();closeModal(true);render();},'Remove Exercise',true);break;
 case 'add-set':{const ex=exerciseInEditor(d.exId);if(ex.sets.length>=100){toast('An exercise can contain up to 100 sets');break;}ex.sets.push({...newSet(ex.sets.at(-1)),...window.WorkoutTogether.nextLoad(ex),setup:exerciseSetupsEnabled()?(ex.setup?clone(ex.setup):window.WorkoutSetup?.commonSetup(ex)||window.WorkoutSetup?.defaultSetup(ex.exercise_id)||null):null});await saveExerciseEdit(ex.id);render();break;}
 case 'set-effort':setKeypad.openRating(el.closest('.set-row')?.querySelector('input[data-set-field]:enabled'),el);break;
 case 'set-execution':if(ed&&!ed.readonly&&T.preferences().executionEnabled)openModal({type:'execution',exId:d.exId,setId:d.setId,returnTo:m?.type==='set-options'?m:null});break;
 case 'execution-clear':if(m?.type==='execution'&&!ed?.readonly){const form=$('#execution-form');if(form){form.elements.execution_range.value='';form.elements.execution_pattern.value='';form.elements.execution_control.value='';form.elements.execution_note.value='';}}break;
 case 'set-tempo':if(T.preferences().tempoEnabled)openModal({type:'tempo',exId:d.exId,setId:d.setId,returnTo:m?.type==='set-options'?m:null});break;
 case 'previous-set':{const ex=exerciseInEditor(d.exId),index=ex?.sets.findIndex(s=>s.id===d.setId);if(!ex||index<0)break;const sets=previousInstance(ex.exercise_id,ed.entity.id,true)?.sets.filter(s=>s.completed)||[],previous=sets[index]||sets.at(-1);if(previous)openModal({type:'previous-set',previous:clone(previous),exerciseName:exerciseName(ex),measurement:ex.measurement,returnTo:m||null,restoreSelector:`[data-action="previous-set"][data-ex-id="${CSS.escape(ex.id)}"][data-set-id="${CSS.escape(d.setId)}"]`});break;}
 case 'set-options':if(ed&&!ed.readonly)openQuickMenu({type:'set-options',exId:d.exId,setId:d.setId},el);break;
 case 'set-type':{const s=exerciseInEditor(m.exId)?.sets.find(v=>v.id===m.setId);if(s)s.type=s.type===d.type?'normal':d.type;await saveExerciseEdit(m.exId);closeModal();render();$(m.restoreSelector)?.focus({preventScroll:true});break;}
 case 'delete-set':{
  if(!ed||ed.readonly||ed.deleting)break;
  const exId=d.exId||m?.exId,setId=d.setId||m?.setId,ex=exerciseInEditor(exId),index=ex?.sets.findIndex(v=>v.id===setId);
  if(index==null||index<0)break;
  const removed=ex.sets[index],editorNode=$('.editor');ed.deleting=true;if(editorNode)editorNode.inert=true;
  try{ex.sets.splice(index,1);await saveExerciseEdit(ex.id);if(beforeDismiss)await beforeDismiss();if(!d.setId)closeModal();render();}
  catch(error){const current=exerciseInEditor(exId);if(state.editor===ed&&current&&!current.sets.some(v=>v.id===setId))current.sets.splice(Math.min(index,current.sets.length),0,removed);render();throw error;}
  finally{ed.deleting=false;if(editorNode)editorNode.inert=false;}
  break;
 }
 case 'toggle-set':{if(window.WorkoutTogether.draft(d.exId)||window.WorkoutTogether.away(d.exId))break;const ex=exerciseInEditor(d.exId),s=ex.sets.find(v=>v.id===d.setId);const invalid=$$('input',el.closest('.set-row')).find(input=>!input.checkValidity());if(invalid){invalid.reportValidity();toast('Check the set’s values before saving');break;}if(!s.completed&&!validateSet(ex,s)){toast('Enter the set’s values before checking it off');break;}if(!s.completed&&!s.setup&&exerciseSetupsEnabled())s.setup=ex.setup?clone(ex.setup):null;if(!s.completed){const library=entityById('exercise',ex.exercise_id);s.muscle_attribution=library?window.WorkoutMapping.snapshotSet(ex,s,library):clone(ex.muscle_attribution||null);}s.completed=!s.completed;s.completed_at=s.completed?now():null;await persistEditor();if(s.completed&&T.preferences().restTimer&&ex.rest_seconds&&ed.entity.status==='active')startTimer(ex.rest_seconds,ex.id);else render();break;}
 case 'manual-timer':startTimer(Number(d.seconds));closeModal();break;
 case 'timer-plus':if(timer){timer.until+=15000;timer.alerted=false;writeLocal('workout.rest',timer);updateTimers();}break;
 case 'timer-minus':if(timer){timer.until=Math.max(Date.now(),timer.until-15000);writeLocal('workout.rest',timer);updateTimers();}break;
 case 'timer-stop':timer=null;writeLocal('workout.rest',null);if(ed)render();if(m?.type==='timer')renderModal();break;
 case 'timer-open':if(!T.preferences().restTimer)break;openModal({type:'timer'});break;
 case 'cancel-workout-prompt':confirmAction('Cancel Workout?','This workout will leave your active view without being added to History. Your templates stay unchanged.',async()=>{await flushEditor();await store.save('session',{...clone(ed.entity),status:'discarded',ended_at:now()});state.editor=null;timer=null;writeLocal('workout.rest',null);closeModal(true);render();},'Cancel Workout',true);break;
 case 'finish-prompt':if(!checkEditorFields())break;await flushEditor();openModal({type:'finish'});break;
 case 'confirm-action':{const fn=m.fn;await exclusive(fn);break;}
 case 'show-history':state.tab='history';closeModal(true);render();break;
 default:break;
 }
}
async function exclusive(fn){if(state.busy)return;state.busy=true;try{return await fn();}finally{state.busy=false;}}
window.WorkoutGestures?.configure({navigation:swipeNavigation,navigate:navigateSwipe,prepare:prepareSwipe,background:el=>el.dataset.planAction?null:el.matches('.workout-collapse')?editorOrigin:modalOrigins.get(state.modal?.returnTo),run:async(el,beforeDismiss)=>{try{if(el.matches('.set-pad-grip')){if(await beforeDismiss())setKeypad?.close({immediate:true});return;}if(el.dataset.planAction)await window.WorkoutPlanningUI.dismissModal(beforeDismiss);else await doAction(el.dataset.action,el,beforeDismiss);}catch(err){toast(err.message||'Could not save. Your local data has been kept.');}}});
let eventTargetBackdrop=null;
document.addEventListener('click',event=>{const el=event.target.closest('[data-action]');if(!el)return;if(el.disabled)return;if(el.dataset.action==='backdrop'&&event.target!==el)return;eventTargetBackdrop=event.target;event.preventDefault();Promise.resolve(activateAction(el.dataset.action,el)).catch(err=>{console.error(err);toast(err.message||'Something went wrong. Your local data has been kept.');});});
document.addEventListener('input',event=>{
 const el=event.target,d=el.dataset,ed=state.editor;
 if(el.matches('#collection-form [name=name]')){
  state.modal.draft.name=el.value;
  const note=$('#modal-root .collection-save-note.red');
  if(note){note.classList.remove('red');note.textContent='Saves to this profile on this device.';}
  $('[data-action="collection-save"]').disabled=!el.value.trim()||state.modal.saving;
  return;
 }
 if(d.search==='collection'){state.collectionQuery=el.value;const results=$('[data-search-results="collection"]');if(results)results.innerHTML=collectionExerciseResults();return;}
 if(d.search){const picker=d.search==='picker',source=picker?state.modal:state;source.query=el.value;const results=$(`[data-search-results="${d.search}"]`);if(results)results.innerHTML=exerciseResults(exerciseRowsFor(source),picker);return;}
 if(!ed||ed.readonly)return;
 if(d.editorField){if(d.editorField==='name'&&!el.value.trim())return;ed.entity[d.editorField]=el.value;persistEditor().catch(()=>{});}
 if(d.exerciseField){const ex=exerciseInEditor(d.exId);if(ex){ex[d.exerciseField]=el.value;saveExerciseEdit(ex.id).catch(()=>{});}}
 if(d.setField){const ex=exerciseInEditor(d.exId),s=ex?.sets.find(v=>v.id===d.setId);if(!s)return;const value=el.value===''?null:Number(el.value);if(value!==null&&(!Number.isFinite(value)||value<0||value>Number(el.max)))return;if((d.setField==='reps'||d.setField==='duration')&&value!==null&&!Number.isInteger(value))return;if(d.setField==='weight')window.WorkoutTogether.typedWeight(ex);s[d.setField]=['weight','distance'].includes(d.setField)?T.entered(value,d.setField,s[d.setField],d.unitSystem):value;if(s.completed&&!validateSet(ex,s)){s.completed=false;s.completed_at=null;const row=el.closest('.set-row');row?.classList.remove('complete');row?.querySelector('.set-check')?.setAttribute('aria-pressed','false');}saveExerciseEdit(ex.id).catch(()=>{});}
});
document.addEventListener('change',event=>{const el=event.target,d=el.dataset;if(el.hasAttribute('data-about-setup')&&state.modal?.type==='detail'){const m=state.modal;m.aboutSetup=el.value===''?null:window.WorkoutMappingUI.knownSetups(entityById('exercise',m.id))[Number(el.value)];renderModal();document.querySelector('[data-about-setup]')?.focus();return;}if(el.hasAttribute('data-collection-role')){state.collectionRole=el.value;render();return;}if(d.exchartFilter&&state.modal?.type==='detail'){const m=state.modal;m.analytics??={};m.analytics[d.exchartFilter]=el.value;renderModal();document.querySelector('[data-exchart-filter="'+d.exchartFilter+'"]')?.focus();return;}if(state.modal?.type==='detail'&&(el.hasAttribute('data-detail-all')||el.hasAttribute('data-detail-setup'))){const m=state.modal,keys=detailSetupChoices(m).map(o=>o.key);m.recordsSetupsOpen=!!el.closest('.exrecords-setups')?.open;if(el.hasAttribute('data-detail-all'))m.setupSelection=el.checked?null:[];else{const chosen=new Set(m.setupSelection??keys);if(el.checked)chosen.add(el.dataset.detailSetup);else chosen.delete(el.dataset.detailSetup);m.setupSelection=keys.every(k=>chosen.has(k))?null:[...chosen];}const scroll=$('.sheet-content')?.scrollTop||0;renderModal();if($('.sheet-content'))$('.sheet-content').scrollTop=scroll;return;}if(el.name==='attribution_status'){const roles=el.closest('.classification-editor')?.querySelector('.classification-roles');if(roles)roles.hidden=el.value!=='mapped';}if(d.filter){const filters=exerciseFilterSource(d.context);filters[d.filter]=el.value;if(d.filter==='discipline')filters.disciplineRole='';if(['body','group'].includes(d.filter))Object.assign(filters,window.WorkoutTaxonomy.normalize(filters.body,filters.group,filters.muscle));if(d.context==='picker')renderModal();else render();}if(el.hasAttribute('data-picker-superset'))state.modal.superset=el.checked;if(d.supersetEx){const list=state.modal.selected,index=list.indexOf(d.supersetEx);if(el.checked&&index<0)list.push(d.supersetEx);if(!el.checked&&index>=0)list.splice(index,1);}if(el.hasAttribute('data-analytics-toggle')){writeLocal('workout.analyticsBeta',el.checked);if(!el.checked&&state.tab==='analytics')state.tab='start';render();}if(el.hasAttribute('data-sound-toggle')){const p=prefs();p.restSound=el.checked;savePrefs(p);writeLocal('workout.sound',el.checked);if(el.checked)prepareAudio();}});
document.addEventListener('change',event=>{
 const el=event.target,m=state.modal;if(m?.type!=='attribution-review')return;
 if(el.hasAttribute('data-attribution-scope')){m.scope=el.value;renderModal();}
 if(el.hasAttribute('data-attribution-select')){
  const id=el.dataset.attributionSelect;
  if(el.checked){if(m.selected.size>=100){el.checked=false;toast('Apply up to 100 proposals at a time');return;}const e=entityById('exercise',id);if(e)m.selected.set(id,clone(e));}
  else m.selected.delete(id);
  const apply=$('[data-action="apply-attributions"]');apply.disabled=!m.selected.size||m.saving;apply.textContent=`Apply selected (${m.selected.size})`;
  $('[data-attribution-selection]').textContent=`${m.selected.size} selected across review lists`;
 }
});
document.addEventListener('input',event=>{if(event.target.hasAttribute('data-attribution-query')&&state.modal?.type==='attribution-review'){state.modal.query=event.target.value;renderModal();}});
document.addEventListener('focusout',event=>{const el=event.target;if(el.dataset.setField&&!el.checkValidity())toast('That value has not been saved. Enter a valid, non-negative value.');if(el.dataset.editorField==='name'&&!el.value.trim()){el.value=state.editor?.entity.name||'Workout';toast('A workout name is required');}});
document.addEventListener('submit',event=>{if(event.target.id.startsWith('weekly-'))return;event.preventDefault();const form=event.target;if(!form.reportValidity())return;exclusive(()=>submitForm(form)).catch(err=>{console.error(err);toast(err.message||'Could not save. Please try again.');});});
async function submitForm(form){
 if(await window.WorkoutAdaptiveUI?.submit(form))return;
 if(await window.WorkoutGroupsUI?.submit(form))return;
 if(window.WorkoutProfileUI?.submit(form))return;
 const data=new FormData(form),m=state.modal,ed=state.editor;
 if(form.id==='collection-form'){await saveCollection(m,form);return;}
 if(form.id==='equipment-setup-form'){await window.WorkoutSetup.save();return;}
 if(form.id==='duration-form'){const ended=window.WorkoutSetup.durationEnd(ed.entity.started_at,data.get('duration_minutes'));await flushEditor();const saved=await store.save('session',{...clone(ed.entity),ended_at:ended});ed.entity=clone(saved);closeModal(true);render();return;}
 if(form.id==='execution-form'){
  if(m?.type!=='execution'||!state.editor||state.editor.readonly)return;const set=exerciseInEditor(m.exId)?.sets.find(v=>v.id===m.setId);if(!set)return;
  set.execution_focus=T.execution({range:data.get('execution_range')||null,pulses:data.get('execution_pattern')==='pulses',control:data.get('execution_control')||null,note:data.get('execution_note')||''});await saveExerciseEdit(m.exId);closeModal();render();return;
 }
 if(form.id==='tempo-form'){const set=exerciseInEditor(m.exId)?.sets.find(v=>v.id===m.setId);if(!set)return;set.tempo=T.tempo(data.get('tempo'));await saveExerciseEdit(m.exId);closeModal(true);render();return;}
 if(form.id==='template-form'){const name=String(data.get('name')).trim();if(!name)throw new Error('Enter a template name');const t=await store.save('template',{id:id(),name,folder:String(data.get('folder')||'').trim(),notes:'',archived:false,exercises:[],version:0});await openEditor('template',t,false,m.returnTo?.type==='library-browser'?{libraryReturn:{...m.returnTo,tab:'created',query:'',filter:'all',scroll:0}}:{});return;}
 if(form.id==='folder-form'){const folder=String(data.get('name')).trim();if(!folder)throw new Error('Enter a folder name');openModal({type:'new-template',folder});return;}
 if(form.id==='rename-folder-form'){const name=String(data.get('name')).trim();if(!name)throw new Error('Enter a folder name');for(const t of all('templates').filter(t=>!t.archived&&t.folder===m.folder))await store.save('template',{...clone(t),folder:name});closeTemplateModal();render();return;}
 if(form.id==='exercise-form'){const saved=await saveExerciseForm(m,data);if(m.returnTo?.type==='attribution-review'){state.modal=m.returnTo;renderModal();}else if(m.returnTo?.type==='picker'){if(m.returnTo.singleSelect)m.returnTo.selected=pickerAccepts(saved,m.returnTo)?[saved.id]:[];else if(!m.returnTo.maxSelected||m.returnTo.selected.length<m.returnTo.maxSelected)m.returnTo.selected.push(saved.id);state.modal=m.returnTo;renderModal();}else{state.modal={type:'detail',id:saved.id,tab:'about',returnTo:m.returnTo?.returnTo||null};renderModal();}if(!ed)render();toast('Exercise saved');return;}
 if(form.id==='rest-form'){const seconds=Number(data.get('seconds'));if(!Number.isInteger(seconds)||seconds<0||seconds>3600)throw new Error('Choose between 0 and 3,600 seconds');const ex=exerciseInEditor(m.exId);ex.rest_seconds=seconds;await saveExerciseEdit(ex.id);closeModal(true);render();return;}
 if(form.id==='date-form'){const started=new Date(data.get('started')),ended=data.get('ended')?new Date(data.get('ended')):null;if(!Number.isFinite(started.valueOf())||(ended&&!Number.isFinite(ended.valueOf())))throw new Error('Enter a valid date');if(started>Date.now())throw new Error('Start time cannot be in the future');if(ended&&ended>Date.now())throw new Error('Finish time cannot be in the future');if(ended&&ended<started)throw new Error('Finish time must be after the start');ed.entity.started_at=started.toISOString();if(ended)ed.entity.ended_at=ended.toISOString();const readonly=ed.readonly;ed.readonly=false;await persistEditor();ed.readonly=readonly;closeModal(true);render();return;}
 if(form.id==='finish-form'){
  await flushEditor();const finished=clone(ed.entity);finished.name=String(data.get('name')).trim();if(!finished.name)throw new Error('Enter a workout name');finished.status='completed';finished.ended_at=data.get('duration_minutes')?window.WorkoutSetup.durationEnd(finished.started_at,data.get('duration_minutes')):now();const template=finished.template_id&&entityById('template',finished.template_id),choice=data.get('template_action');
  const joint=window.WorkoutTogether.finishContext(finished.id);
  await window.WorkoutGroupsUI?.prepareFinish(finished,joint?'private':data.get('social_audience'));
  window.WorkoutTogether.rememberFinish(joint,finished,data.has('joint_share'));
  // Save the workout first: a template update must never lose the workout itself.
  const saved=await store.save('session',finished);window.WorkoutTogether.syncFinishes().catch(()=>{});state.editor=null;timer=null;writeLocal('workout.rest',null);
  try{
   if(prefs().templates&&template&&choice&&choice!=='keep'){const t=clone(template);if(choice==='all'){t.exercises=freshInstances(finished.exercises);t.notes=finished.notes;}else if(choice==='values'){const used=new Set();t.exercises.forEach(te=>{const idx=finished.exercises.findIndex((fe,i)=>!used.has(i)&&fe.exercise_id===te.exercise_id);if(idx<0)return;used.add(idx);const fe=finished.exercises[idx];te.sets=te.sets.map((ts,i)=>{const fs=fe.sets[i];return fs?{...ts,weight:fs.weight,reps:fs.reps,duration:fs.duration,distance:fs.distance,tempo:fs.tempo??null,execution_focus:fs.execution_focus?clone(fs.execution_focus):null,effort:null,target_effort:fs.target_effort?clone(fs.target_effort):null,completed:false,completed_at:null}:ts;});});}await store.save('template',t);}
   else if(prefs().templates&&!template&&data.get('save_template'))await store.save('template',{id:id(),name:finished.name,folder:'',notes:finished.notes,archived:false,exercises:freshInstances(finished.exercises),version:0});
  }catch(err){toast('Workout saved. Template update failed: '+err.message);}
  await window.WorkoutGroupsUI?.reconcile();state.tab='history';render();openModal({type:'finished',id:saved.id});return;
 }
}
// Keep keyboard deletion available without putting it back in the compact menu.
document.addEventListener('keydown',event=>{
 const control=event.target.closest?.('.set-number[data-action="set-options"]');
 if(event.key!=='Delete'||event.repeat||event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||state.modal||!control||control.disabled||state.editor?.readonly)return;
 event.preventDefault();const exId=control.dataset.exId,index=exerciseInEditor(exId)?.sets.findIndex(s=>s.id===control.dataset.setId)||0;
 doAction('delete-set',control).then(()=>{const rows=$$(`[data-exercise-card="${CSS.escape(exId)}"] .set-number`);rows[Math.min(index,rows.length-1)]?.focus({preventScroll:true});}).catch(err=>toast(err.message));
});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.defaultPrevented&&state.modal&&!document.querySelector('dialog:modal')){
 const back=$('#modal-root .large-task-sheet')?.querySelector('[data-action="settings-back"],[data-widget-library-back],[data-action="task-back"]');
 event.preventDefault();if(back)back.click();else dismissModal().catch(err=>toast(err.message));
}if(event.key==='Tab'&&state.modal&&!document.querySelector('dialog:modal')){const focusable=$$('#modal-root button:not(:disabled), #modal-root input:not(:disabled), #modal-root select:not(:disabled), #modal-root textarea:not(:disabled), #modal-root a[href], #modal-root summary, #modal-root [tabindex="0"]').filter(el=>{const closed=el.closest('details:not([open])');return el.offsetParent!==null&&(!closed||el===closed.querySelector('summary'));});if(!focusable.length)return;const first=focusable[0],last=focusable.at(-1);if(!$('#modal-root').contains(document.activeElement)){event.preventDefault();(event.shiftKey?last:first).focus();}else if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}});
window.addEventListener('beforeunload',event=>{if(state.editor?.persisting||state.editor?.persistError){event.preventDefault();event.returnValue='';}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){updateTimers();store?.sync().catch(()=>{});}});
function updateAppStatus(kind,message){
 const notice=$('#app-update'),label=notice?.querySelector?.('span');
 const busy=kind==='checking'||kind==='opening';
 appUpdateBusy=busy;
 appUpdateMessage=message||'';
 const status=$('[data-app-update-status]');
 if(status){status.textContent=appUpdateMessage;status.hidden=!appUpdateMessage;}
 $$('[data-action="apply-app-update"], [data-action="check-app-update"]').forEach(el=>{
  el.disabled=busy;
  const target=el.querySelector('[data-app-update-label]')||el;target.textContent=busy?(kind==='checking'?'Checking…':'Opening…'):(el.dataset.action==='apply-app-update'?'Update now':'Update App');
 });
 if(kind==='current'){if(notice)notice.hidden=true;toast(message);}
 else if(kind==='offline'||kind==='blocked'){
  if(notice)notice.hidden=false;
  if(label)label.textContent=message;
  const retry=$('[data-action="apply-app-update"]');if(retry)retry.textContent='Try again';
  toast(message);
 }else if(label&&kind==='ready')label.textContent='App update ready';
}
async function prepareForAppUpdate(){
 if(await window.WorkoutPlanningUI?.beforeLeave?.()===false)return false;
 if(state.modal&&$('#modal-root form'))throw new Error('Save or close the open form before updating.');
 if(state.busy)throw new Error('Wait for the current action to finish, then update.');
 if(state.editor&&!checkEditorFields())throw new Error('Correct the highlighted value before updating.');
 await flushEditor();
}
// Use the live set each time. Saving an active session can replace its exercise objects.
function keypadContext(input,trigger,field){
 const ed=state.editor,m=state.modal;
 if(trigger?(!trigger.isConnected||m?.type!=='set-options'||m.setId!==input.dataset.setId||m.exId!==input.dataset.exId):m)return null;
 if(!ed||ed.readonly||!input.isConnected)return null;
 const ex=exerciseInEditor(input.dataset.exId),set=ex?.sets.find(s=>s.id===input.dataset.setId);
 if(!set)return null;
 const template=ed.kind==='template',effortField=template||window.WorkoutTogether.draft(ex.id)?'target_effort':field||defaultEffortField();
 return {set,effortField,save(key,value){
  if(key!==effortField&&key!=='tempo'&&key!=='execution_focus')return;
  set[key]=value;
  const entry=input.closest('.set-entry');
  if(key===effortField){
   const badge=entry.querySelector('.set-effort');
   if(badge)badge.outerHTML=setEffortMarkup(ex,set,ex.sets.indexOf(set),false,template,hasRirColumn(ed,ex));
  }else if(key==='tempo'){
   entry.querySelector('.set-tempo-summary')?.remove();
   if(value){
    const note=document.createElement('p');
    note.className='sheet-note set-tempo-summary';note.textContent='Tempo · '+value;
    entry.querySelector('.set-swipe').after(note);
   }
  }
  if(trigger)for(const [action,label,summary,active] of setDetails(set,effortField==='target_effort')){
   const control=$('#modal-root .set-detail-control[data-action="'+action+'"]');
   if(!control)continue;
   control.classList.toggle('set-detail-active',!!active);
   control.title=summary;
   control.setAttribute('aria-label',label+': '+summary+', set '+(ex.sets.indexOf(set)+1));
  }
  saveExerciseEdit(ex.id).catch(()=>{}); // The shared save chain displays errors and blocks dismissal.
 }};
}
const setKeypad=window.WorkoutKeypad?.init({context:keypadContext,toast,positionMenu:positionQuickCard});
async function boot(){
 if(!window.WorkoutStartup){const launch=$('#app-launch');if(launch){launch.setAttribute('role','alert');launch.innerHTML='<div class="startup-error"><h1>Axo</h1><p>Part of the app could not load.</p><a href="/api/open-workout">Open latest app</a></div>';}return;}
 try{await window.WorkoutStartup.stylesReady;}catch{return;}
 try{if(document.querySelector('meta[name="workout-release"]')?.content!==APP_RELEASE||!window.WorkoutPlanner||!window.WorkoutPlanningUI||!window.WorkoutWeeklyUI||!window.WorkoutSplitLibrary||!window.WorkoutAskAxo||!window.WorkoutSubscriptions||!window.WorkoutUpdates||!window.WorkoutMapping||!window.WorkoutMappingUI||!T||!window.WorkoutFlourishes||!window.WorkoutAvatars||!window.WorkoutContactPhotos||!window.WorkoutFriendProfile||!window.WorkoutSocialDemo||!window.WorkoutProfile||!window.WorkoutProfileUI||!window.WorkoutGroupsUI||!window.WorkoutGroupsStore||!window.WorkoutGroups)throw new Error('Part of this app is out of date. Open the latest app to restore the planner.');if(!window.WorkoutStore)throw new Error('The local data store could not load. Reopen the app while connected.');window.WorkoutAnalyticsUI?.init({refresh:()=>['analytics-widget-settings','profile-widget-details'].includes(state.modal?.type)?refreshWidgetControls():render()});applyDisplaySettings();await window.WorkoutAccounts.ready();window.WorkoutSetupApplication.recover();const launchIcon=window.WorkoutAppIcons.launchChoice();if(launchIcon&&savePrefs({...prefs(),appIcon:launchIcon},false))window.WorkoutAppIcons.finishLaunchChoice();const initialPreferences=prefs();if(!Array.isArray(readLocal('workout.settings',{}).dashboard?.presets)||initialPreferences.dashboard.starterPresetsVersion!==1||initialPreferences.dashboard.focusPresetsVersion!==1){initialPreferences.dashboard=window.WorkoutDashboard.withStarterPresets(initialPreferences.dashboard,initialPreferences.analyticsArchive);savePrefs(initialPreferences,false);}prepareOpeningAnatomy();store=window.WorkoutStore;await store.init();window.WorkoutFocusWidgets.init({data:()=>dashboardSample?.data||store.getState(),prefs:()=>dashboardSample?.prefs||prefs(),save:(kind,value)=>store.save(kind,value),render,renderModal,toast,sheet,openModal,closeModal,getModal:()=>state.modal,startWeekly:(week,slot)=>exclusive(()=>beginWeeklyWorkout(week,slot)),openSession:session=>openEditor('session',session,true)});window.WorkoutAdaptiveUI.init({prefs,data:()=>store.getState(),modal:()=>state.modal,esc,button,sheet,formatSet,openModal,toast,render,save:(kind,value)=>store.save(kind,value),start:beginAdaptiveWorkout});await window.WorkoutSplitLibrary.init();if(!location.hash)state.tab=launchTab();state.store=store.getState();await window.WorkoutGroupsUI.init({exerciseTimer:()=>timer,joinPartnerWorkout,keepPartnerExercises,instanceFromExercise,renderExerciseCard,flushEditor,editorSession:()=>state.editor?.kind==='session'&&!state.editor.readonly&&state.editor.entity.status==='active'?state.editor.entity:null,resumePartner:()=>{if(active())openEditor('session',active());},workoutSetHeader,formatSet,historySummaryExercise,duration,navigatePage,activeSession:()=>active()?.id,getTraining:()=>state.editor?.kind==='session'&&!state.editor.readonly&&state.editor.entity.status==='active'?state.editor.entity.id:null,getTab:()=>state.tab,setTab:tab=>{state.tab=tab;},showGoals:openGoalManager,showGoalDashboard:openGoalDashboard,getData:()=>store.getState(),getModal:()=>state.modal,esc,button,icon,sheet,dismissModal,openModal,closeModal,renderModal,render,toast,leaveGroups:()=>{if(state.tab==='groups')state.tab='start';}});window.WorkoutProfileUI.init({completeWidgetAddition,getData:()=>store.getState(),getModal:()=>state.modal,esc,button,icon,sheet,historyCard,openModal,closeModal,renderModal,render,toast});window.WorkoutMappingUI.init({enabled:()=>prefs().muscleMapping,closePageOverlay:()=>closeModal(true),openWorkspace:async()=>{if(!prefs().muscleMapping){toast('Enable Muscle Mapping in Features.');return;}closeModal(true);state.tab='start';await window.WorkoutPlanningUI.setView('muscleMapping');window.scrollTo(0,0);},getData:()=>store.getState(),getModal:()=>state.modal,getEditor:()=>state.editor,esc,button,icon,sheet,libraryExerciseName,openModal,renderModal,close:()=>closeModal(),render,toast,flush:flushEditor,saveBatch:entries=>store.saveBatch(entries),resetMappings:expected=>store.resetMappings(expected),replaceEditor:entity=>{if(state.editor?.entity.id===entity.id){state.editor.entity=clone(entity);state.editor.dirty=false;}}});window.WorkoutImportUI.init({data:()=>state.store,sync:()=>store.sync(),open:openModal,renderModal,esc,sheet,toast});window.WorkoutSetup?.init({icon,getData:()=>store.getState(),editor:()=>state.editor,exercise:exerciseInEditor,esc,button,sheet,openModal,renderModal,close:()=>closeModal(true),render,persist:persistEditor,save:(kind,e)=>store.save(kind,e)});window.WorkoutPlanningUI.init({navigatePage,weekCard:(plan,heading)=>dashboardCard({...window.WorkoutDashboard.modules.find(m=>m.id==='training-week'),name:plan.name},false,[],{plan,heading}),openLibrary:openModal,initialView:location.hash.slice(1),openGoals:openGoalManager,getData:()=>store.getState(),save:(kind,entity)=>store.save(kind,entity),saveBatch:entries=>store.saveBatch(entries),refresh:render,toast,startPlan:plan=>exclusive(()=>beginPlannedWorkout(plan)),startWeekly:(week,slotId)=>exclusive(()=>beginWeeklyWorkout(week,slotId)),showWorkspace:()=>{state.editor=null;state.tab='start';},editTemplate:(template,weeklyContext)=>{return openEditor('template',template,false,weeklyContext?{weeklyContext:clone(weeklyContext),libraryReturn:null}:{});},openSession:session=>openEditor('session',session,session.status==='completed')});if(['goals','goal-manager'].includes(location.hash.slice(1)))await openGoalManager();state.store=store.getState();store.subscribe(()=>{state.store=store.getState();window.WorkoutGroupsUI?.reconcile();if(state.editor){const latest=entityById(state.editor.kind,state.editor.entity.id);if(!state.editor.weeklyContext&&latest&&sameEntityContent(latest,state.editor.entity)){state.editor.entity.version=latest.version;state.editor.entity.updated_at=latest.updated_at;}updateSync();updateEditorSaveState();}else if(!document.activeElement?.matches('input,textarea,select'))refreshStoreScreen();else updateSync();if(state.modal?.section==='server-admin'&&(!canViewServer()||state.store.error||!state.store.online&&!state.store.syncing))hideServerPanel('Connection interrupted. Refresh to check access.');if(state.modal?.type==='settings'&&state.modal.section==='data'){const scroll=$('.settings-page .sheet-content')?.scrollTop||0;renderModal();if($('.settings-page .sheet-content'))$('.settings-page .sheet-content').scrollTop=scroll;}});render();window.WorkoutAnatomy?.boot();await window.WorkoutStartup?.ready();if(window.WorkoutUpdates)window.WorkoutUpdates.init({beforeReload:prepareForAppUpdate,onStatus:updateAppStatus,onReady:version=>{const notice=$('#app-update');if(notice)notice.hidden=!version;}}).catch(()=>toast('Offline setup is not ready. Reopen while connected.'));window.WorkoutAccounts.mounted();window.WorkoutAppIcons.apply(prefs().appIcon);setInterval(updateTimers,1000);}catch(err){window.WorkoutStartup?.dismiss();$('#app').innerHTML=`<main class="loading"><span class="loading-mark">W</span><h1>Workout</h1><p>${esc(err.message)}</p><p class="small">Your saved data has not been removed.</p><a class="primary" href="/api/open-workout#plan">Open latest app</a><button class="text-button" id="retry-boot">Try Again</button></main>`;$('#retry-boot')?.addEventListener('click',()=>location.reload());}
}
boot();
})();
