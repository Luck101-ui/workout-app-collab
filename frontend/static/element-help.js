/* Local, read-only explanations. Capture input before any feature handler runs. */
(()=>{
'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const manual=window.WorkoutManual;
if(!manual?.byId)throw Error('The app manual is missing from this release.');
const {settings,sections,actions,attributes}=manual;
const manualURL=new URL('manual.html',document.currentScript.src).href;
let active=false,dialog=null,statusBar=null,returnFocus=null,api={},scheduled=false,gesture=null,pendingClick=false;
// Apply before the first app render; account-scoped preferences default to visible.
function helpButtonVisible(){try{return JSON.parse(localStorage.getItem('workout.settings')||'{}')?.helpButtonVisible!==false;}catch{return true;}}
let previousButtonVisibility=helpButtonVisible();
function syncButtonVisibility(){
 const visible=helpButtonVisible(),changed=visible!==previousButtonVisibility;previousButtonVisibility=visible;
 document.documentElement.dataset.helpButtonVisible=String(visible);
 if(changed&&!visible&&active)toggle(false);
}
function focusHelpControl(){const el=[...(scope()?.querySelectorAll('[data-action=screen-help],[data-action=settings]')||[])].find(el=>el.getClientRects().length);el?.focus({preventScroll:true});}
syncButtonVisibility();
document.addEventListener('workout-preferences-changed',syncButtonVisibility);
window.addEventListener('storage',event=>{if(event.key===null||event.key==='workout.settings'||event.key?.endsWith(':workout.settings'))syncButtonVisibility();});
const targetSelector='button,a[href],input:not([type="hidden"]),select,textarea,summary,[role="button"],canvas,.anatomy-fatigue-scale,.anatomy-volume-scale,.profile-metric-grid>article,.basic-radar,.basic-bars,.core-weekly-chart,.analytics-chart,.exercise-specific-chart,.core-metrics>article,.template-card,.wk-session,.basic-volume-key,[data-goal-metric],.exrecords-table,[data-help-topic]';
const skip='[data-help-ui],.bottom-nav,[data-action="screen-help"],[data-action="settings-close"],[data-action="settings-back"],[data-action="close-modal"],[data-basic-dismiss],[data-basic-back],[data-range-close],[data-range-back],[data-plan-action=modal-close],[data-library-browser-back],[data-action=library-browser-back]';
const seen=new Map(),groupedTabStops=new Map();
const templateCards='.template-card,.wk-session,.library-browser-card';
const sharedLists='[data-search-results=library],[data-search-results=picker],.axo-deck';
const selfExplanatory='.wk-section-toggle,.home-template-section>summary,[data-basic-period],.exchart-method>summary,.exchart-values>summary,.exchart-evidence>summary,[data-exchart-point]';
const clean=x=>String(x||'').replace(/\s+/g,' ').trim();
function titleOf(el){
 const label=el.labels?.[0];
 return clean(el.getAttribute('aria-label')||el.getAttribute('title')||label?.querySelector('strong')?.textContent||label?.childNodes[0]?.textContent||el.closest('.appearance-row')?.querySelector('label')?.textContent||el.textContent||el.getAttribute('placeholder')||el.name||'Control');
}
const dialogOrder=new Map();let dialogSequence=0;
function rememberDialogs(records=[]){
 for(const el of dialogOrder.keys())if(!el.isConnected||!el.open)dialogOrder.delete(el);
 for(const r of records)if(r.type==='attributes'&&r.attributeName==='open'&&r.target.matches('dialog')&&r.target.open)dialogOrder.set(r.target,++dialogSequence);
 for(const el of document.querySelectorAll('dialog[open]'))if(!dialogOrder.has(el))dialogOrder.set(el,++dialogSequence);
}
function scope(includeExplanation=false){
 rememberDialogs();
 const native=[...dialogOrder.keys()].filter(el=>(includeExplanation||el!==dialog)&&el.getClientRects().length).sort((a,b)=>dialogOrder.get(a)-dialogOrder.get(b)).at(-1);
 return native||document.querySelector('.anatomy-range-popover:not([hidden])')||document.querySelector('#planner-modal-root .planner-modal')||document.querySelector('#modal-root .sheet')||document.getElementById('app');
}
function syncForegroundHelp(){
 const minimal=helpVariant()==='axo-face',front=scope(true);
 for(const button of document.querySelectorAll('[data-action=screen-help]')){
  const background=minimal&&!!front&&!front.contains(button);
  button.toggleAttribute('data-help-background',background);
 }
}
function helpRoots(){
 const root=scope(),native=root?.matches('dialog[open]');
 return [root,...(native?[]:[...document.querySelectorAll('.axo-toolbar,.axo-launcher:not([hidden])')].filter(el=>el.getClientRects().length))].filter(Boolean);
}
function belongsToScope(el){return helpRoots().some(root=>root===el||root.contains(el));}
function helpControls(root){return [...(root.matches(targetSelector)?[root]:[]),...root.querySelectorAll(targetSelector)];}
function controlFor(el){return el.matches('label')?el.querySelector('input,select,textarea')||el:el;}
function isAllowed(el){
 if(el?.closest?.(skip))return true;
 // Match the nearest control, so heading exemptions don't swallow their add/folder buttons.
 const control=el?.closest?.(targetSelector);
 return !!control&&(control.matches(selfExplanatory)||manual.byId[resolveEntry(control)]?.help===false&&control.matches('a[href],summary,[role=tab],[aria-expanded][aria-controls]'));
}
function candidate(node){
 if(!(node instanceof Element)||isAllowed(node))return null;
 const el=node.closest('[data-help-target]');
 return el&&belongsToScope(el)?el:null;
}
function blockedControl(node){const el=node?.closest?.(targetSelector);return !!el&&active&&!isAllowed(el)&&belongsToScope(el);}
function sectionGuide(el){const key=el.dataset.section||'';if(sections[key])return sections[key];if(key.startsWith('feature-')){const s=settings[key.slice(8)];if(s)return [s[0]+' settings',s[1]+' Open this section to configure the plugin.'];}return null;}
function viewerHelp(el){return el?.closest('#anatomy-root,#anatomy-workspace-root')?.anatomyInfo?.help||[];}
function entryInfo(id,type='Information',extra=[]){
 const entry=manual.byId[id];if(!entry)return null;
 return {id,title:entry.title,type,sections:[...(entry.sections||[['What it does',entry.body]]).map(pair=>[...pair]),...extra]};
}
function metricId(el){
 const id=el.dataset.profileMetric;if(id)return 'topic.profile-'+id;
 if(el.matches('.core-metrics>article')){const label=clean(el.querySelector('span')?.textContent).toLowerCase();return 'topic.basic-'+(label.includes('minute')?'minutes':label.includes('set')?'sets':'workouts');}
 return null;
}
function analytic(el){
 const metric=metricId(el);if(metric)return entryInfo(metric,'Analytics',[['Current value',clean(el.querySelector('strong')?.textContent)]]);
 if(el.matches('.basic-volume-key'))return entryInfo('topic.volume','Analytics');
 if(el.matches('[data-basic-layer=effort]'))return entryInfo('topic.effort','Analytics');
 if(el.matches('[data-exchart-point]')){const key=el.closest('[data-exchart-card]')?.dataset.exchartCard||el.dataset.exchartPoint.split('-')[0];return entryInfo('topic.exercise-chart.'+key,'Analytics');}
 if(el.matches('.exercise-specific-chart'))return entryInfo(manual.byId['topic.exercise-chart.'+el.closest('[data-exchart-card]')?.dataset.exchartCard]?'topic.exercise-chart.'+el.closest('[data-exchart-card]').dataset.exchartCard:'topic.exercise-chart','Analytics',[['Current chart',clean(el.closest('[data-exchart-card]')?.querySelector('h3')?.textContent)]]);
 if(el.matches('.anatomy-fatigue-scale,.anatomy-volume-scale'))return entryInfo(el.matches('.anatomy-fatigue-scale')?'topic.recovery-scale':'topic.working-set-scale','Legend',[['Current scale',clean(el.textContent)],...viewerHelp(el)]);
 if(el.matches('canvas'))return entryInfo('topic.muscle-visualizer','Visualisation',viewerHelp(el));
 if(el.matches('.basic-radar,.basic-bars'))return entryInfo(el.closest('.basic-volume-bars')?'topic.widget-muscle-volume-bars':'topic.muscle-distribution','Analytics');
 // A widget's settings, filters and other controls keep their own explanations.
 if(el.matches('.core-weekly-chart,.weekly-workout-chart svg'))return entryInfo('topic.weekly-workouts','Analytics');
 if(el.matches('.analytics-chart')){const widget=el.closest('[data-analytics-widget-id]')?.dataset.analyticsWidgetId||el.closest('[data-analytics-widget]')?.dataset.analyticsWidget||el.closest('[data-dashboard-module]')?.dataset.dashboardModule;
 return entryInfo(widget==='exercise-weight'?'topic.exercise-chart.weight':widget==='exercise-pr'?'topic.exercise-chart.pr':widget==='exercise-estimated'?'topic.estimated-strength':widget==='strength-progress'?'topic.metric-fixed-reps':widget==='rep-progress'?'topic.metric-fixed-load':widget==='exercise-volume'?'topic.load-volume-chart':widget==='exercise-reps'?'topic.reps-chart':'topic.exercise-performance','Analytics');}
 return null;
}
function resolveEntry(target){
 const el=controlFor(target),d=el.dataset;
 if(d.helpId&&manual.byId[d.helpId])return d.helpId;
 if(el.matches('.axo-launcher'))return 'action.flourish-placement-editor';
 if(el.matches('.exrecords-table'))return 'topic.exercise-records-table';
 if(d.alpha&&manual.byId['alpha.'+d.alpha])return 'alpha.'+d.alpha;
 if(el.name&&manual.byId['attribute.name.'+el.name])return 'attribute.name.'+el.name;
 const topic=(target.dataset.helpTopic||el.closest('[data-help-topic]')?.dataset.helpTopic||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 if(topic&&manual.byId['topic.inline-'+topic])return 'topic.inline-'+topic;
 if(el.matches('.axo-deck'))return 'topic.illustration-poses';
 if(el.matches('[data-search-results=library]'))return 'topic.exercise-list';
 if(el.matches('[data-search-results=picker]'))return 'topic.exercise-picker-list';
 if(el.matches('.wk-session'))return 'topic.scheduled-template';
 if(el.matches('.widget-library-card'))return manual.byId['topic.widget-'+d.widgetChoice]?'topic.widget-'+d.widgetChoice:'topic.widget-card';
 if(el.matches('.library-browser-card'))return 'topic.library-'+(el.closest('[data-library-kind]')?.dataset.libraryKind||'template')+'-card';
 if(el.matches('.template-card'))return 'topic.template-card';
 if(d.setting)return 'setting.'+d.setting;
 if(d.action==='settings-section'){const key=d.section||'';return manual.byId['section.'+key]?'section.'+key:key.startsWith('feature-')?'setting.'+key.slice(8):'section.'+key;}
 if(d.action==='settings-configure')return 'setting.'+d.feature;
 if(el.id==='settings-search')return 'topic.settings-search';
 if(el.id==='theme-browser-search')return 'topic.theme-search';
 if(el.id==='theme-browser-sort')return 'topic.theme-sort';
 // Resolve values before shared attribute families (e.g. body-region vs activity filters).
 for(const key of Object.keys(d))if(manual.byId['attribute.'+key+'.'+d[key]])return 'attribute.'+key+'.'+d[key];
 if(d.action==='dashboard-module'&&manual.byId['action.dashboard-module.'+d.operation])return 'action.dashboard-module.'+d.operation;
 for(const [attribute,family] of [['action','action'],['weeklyAction','weekly'],['planAction','plan'],['importAction','import']])if(d[attribute]&&manual.byId[family+'.'+d[attribute]])return family+'.'+d[attribute];
 for(const key of Object.keys(attributes))if(Object.hasOwn(d,key))return 'attribute.'+key;
 if(el.matches('input[type=search]'))return 'topic.search';
 if(el.matches('input[type=checkbox]'))return 'topic.checkbox';
 if(el.matches('input,select,textarea'))return 'topic.input';
 if(el.matches('a[href]'))return el.hasAttribute('download')?'topic.download':'topic.link';
 if(el.matches('summary'))return 'topic.summary';
 if(d.view||el.getAttribute('role')==='tab')return 'topic.navigation';
 return null;
}
function describe(target){
 const el=controlFor(target),d=el.dataset,chart=analytic(el);if(chart)return chart;
 const id=resolveEntry(target),entry=manual.byId[id];
 const title=titleOf(el),info=entryInfo(id,d.setting?'Setting':d.filter||d.search?'Filter':'Control');
 if(!info)return {id:null,title,type:'Control',sections:[['Help','Choose Done to use this control. Its specific guide has not been written yet.']]};
 // Shared conventions name the actual field, rather than inventing a generic action.
 info.sections=info.sections.map(([heading,body])=>[heading,body.replaceAll('{label}',title)]);
 if(id.startsWith('topic.')&&['input','checkbox','search','link','download','navigation','summary'].includes(id.slice(6)))info.title=title;
 let value='';if(el.matches('select'))value=el.selectedOptions[0]?.textContent||'';else if(el.matches('input[type=checkbox]'))value=el.checked?'On':'Off';else if(d.setting&&el.matches('input:not([type=file]):not([type=password])'))value=el.value;else if(el.hasAttribute('aria-pressed'))value=el.getAttribute('aria-pressed')==='true'?'Selected / on':'Not selected / off';
 if(value)info.sections.push(['Current value',value]);
 if(d.direction)info.sections.push(['Direction',d.direction==='-1'?'Move earlier':'Move later']);
 if(el.disabled||el.getAttribute('aria-disabled')==='true'){
  let notes=[];try{notes=JSON.parse(el.dataset.helpContext||'[]');}catch{}
  info.sections.push(['Availability',notes.find(s=>/require|enable|planned|not available|future|off/i.test(s))||'Currently unavailable. Check the required choices or enable the related feature.']);
 }
 return info;
}
// Read-only diagnostics: expose identities and coverage, never input values.
function audit(root=scope()){
 return [...(root?helpControls(root):[])].filter(el=>el.getClientRects().length&&!el.closest('[data-help-ui],template,[hidden]')).map(el=>{
  const shared=el.closest(sharedLists+','+templateCards),target=shared||el,info=analytic(target),id=info?.id||resolveEntry(target),entry=manual.byId[id];
  return {tag:el.tagName.toLowerCase(),label:el.type==='password'?'Private input':titleOf(el),id:id||null,status:isAllowed(el)?'navigation':!entry||(['topic.input','topic.checkbox','topic.search'].includes(id)&&(Object.keys(el.dataset).some(k=>!['focus','helpTarget'].includes(k))||el.id||el.name))?'unreviewed':entry.help===false?'conventional':shared?'shared':'specific',identity:el.dataset.helpId||el.dataset.action||el.dataset.setting||el.dataset.planAction||el.dataset.weeklyAction||el.dataset.importAction||el.id||el.name||null};
 });
}
function compact(html,section,title){
 const host=document.createElement('div');host.innerHTML=html;
 // Privacy and licence material remain available without turning help on.
 const privacy=host.querySelector('.settings-privacy-copy');
 if(privacy){for(const h of [...privacy.querySelectorAll('h3')]){const block=document.createElement('details');block.className='help-privacy-topic';const summary=document.createElement('summary');summary.textContent=h.textContent;block.append(summary);h.before(block);let next=h.nextSibling;h.remove();while(next&&!(next.nodeType===1&&next.matches('h3'))){const following=next.nextSibling;block.append(next);next=following;}}}
 const descriptionSelector='.sheet-note,.small.muted,.setting-toggle small,.appearance-row>p,.appearance-row>div>p,.dashboard-module-title p';
 const removable=[...host.querySelectorAll(descriptionSelector)].filter(e=>!e.closest('.settings-privacy-copy,.anatomy-reference,.notice,[role=alert],.help-privacy-topic')&&!e.matches('[role=status],[data-help-keep],[data-workspace-capacity],[data-anatomy-loading-status],.settings-no-results')&&!/^(No widgets selected|All available widgets|App \d)/.test(clean(e.textContent)));
 const notes=removable.map(e=>clean(e.textContent)).filter(Boolean);
 for(const el of host.querySelectorAll('button,input,select,textarea,summary')){
  const block=el.closest('.execution-control,.setting-toggle,.appearance-row,.settings-card,.dashboard-editor-module,.analytics-widget-choice,.field,.settings-group');
  const nearby=removable.filter(n=>block?.contains(n)||n===block?.nextElementSibling||n===el.closest('.settings-group')?.nextElementSibling);
  if(nearby.length)el.dataset.helpContext=JSON.stringify([...new Set(nearby.map(e=>clean(e.textContent)).filter(Boolean))]);
 }
 removable.forEach(e=>e.remove());
 const template=document.createElement('template');template.dataset.helpPage=section;template.dataset.helpTitle=title;template.innerHTML=esc(JSON.stringify(notes));host.append(template);
 return host.innerHTML;
}
function clearTargets(){for(const [el,tab] of groupedTabStops){if(tab===null)el.removeAttribute('tabindex');else el.setAttribute('tabindex',tab);}groupedTabStops.clear();for(const [el,old] of seen){el.removeAttribute('data-help-target');el.classList.remove('element-help-target');if(old.tab===null)el.removeAttribute('tabindex');else el.setAttribute('tabindex',old.tab);if(old.label===null)el.removeAttribute('aria-label');else el.setAttribute('aria-label',old.label);if(old.desc===null)el.removeAttribute('aria-description');else el.setAttribute('aria-description',old.desc);}seen.clear();}
function decorate(){
 clearTargets();
 if(!active)return;
 const root=scope();if(!root)return;
 const targets=new Set();
 for(const control of new Set(helpRoots().flatMap(helpControls))){
  if(isAllowed(control)||control.closest('[hidden],template')||!control.getClientRects().length)continue;
  const list=control.closest(sharedLists);if(list&&(list.matches('.axo-deck')||list.querySelector('.exercise-row'))){targets.add(list);continue;}
  const card=control.closest(templateCards);if(card){targets.add(card);continue;}
  let el=control;
  if(manual.byId[resolveEntry(control)]?.help===false&&!control.disabled&&control.getAttribute('aria-disabled')!=='true'&&!analytic(control))continue;
  if(control.matches('input,select,textarea')){const label=control.closest('label');if(label&&label.querySelectorAll('input,select,textarea').length===1)el=label;}
  targets.add(el);
 }
 for(const card of targets){if(card.matches(templateCards+','+sharedLists))for(const el of card.querySelectorAll('button,a[href],input,select,textarea,[tabindex]')){groupedTabStops.set(el,el.getAttribute('tabindex'));el.tabIndex=-1;}}
 for(const el of targets){seen.set(el,{tab:el.getAttribute('tabindex'),desc:el.getAttribute('aria-description'),label:el.getAttribute('aria-label')});el.setAttribute('data-help-target','');if(el.matches(sharedLists))el.setAttribute('aria-label',manual.byId[resolveEntry(el)]?.title||'Exercise list');el.classList.add('element-help-target');el.setAttribute('aria-description','Help mode: activate to read an explanation. This will not run the control.');if(!el.matches('button,a,input,select,textarea,summary,[tabindex]'))el.tabIndex=0;}
}
const bulb='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 .8-1 1.8-1 2H9c0-.2 0-1.2-1-2Z"/></svg>';
// The small face is subtly oval, centred, flat and shadowless.
const axoFace=`<svg class="icon axo-help-icon" data-help-icon="axo-face" viewBox="0 0 36 36" aria-hidden="true" focusable="false"><g fill="#aa87ad" stroke="none"><path d="M7 11C4.6 10.8 3.5 9.2 2.9 8.1C2.2 6.7 .8 7.5 1.3 9.1C2.1 11.9 4.2 13.6 6.7 14ZM6.5 16C4.6 16.4 3.3 16 2 15.2C.6 14.3 .1 15.8 1.2 17C2.6 18.5 4.5 19.2 6.5 18.9ZM7 21C4.8 22.2 3.5 22.5 2 22.2C.5 21.9 .5 23.5 2 24.1C4.2 25 6.3 24 8 23Z"/><g transform="translate(36 0) scale(-1 1)"><path d="M7 11C4.6 10.8 3.5 9.2 2.9 8.1C2.2 6.7 .8 7.5 1.3 9.1C2.1 11.9 4.2 13.6 6.7 14ZM6.5 16C4.6 16.4 3.3 16 2 15.2C.6 14.3 .1 15.8 1.2 17C2.6 18.5 4.5 19.2 6.5 18.9ZM7 21C4.8 22.2 3.5 22.5 2 22.2C.5 21.9 .5 23.5 2 24.1C4.2 25 6.3 24 8 23Z"/></g></g><ellipse class="axo-face-fill" cx="18" cy="18" rx="12.4" ry="11.6" fill="#ddcce2" stroke="none"/><g fill="#332d36" stroke="none"><circle cx="13.6" cy="19" r="1.05"/><circle cx="22.4" cy="19" r="1.05"/><rect x="16.4" y="24" width="3.2" height="1.25" rx=".625"/></g><g class="axo-help-question" transform="translate(-1.15 6.8)"><circle cx="30.2" cy="6.2" r="5.6" fill="#79567f"/><path fill="#fff" d="M27.6 4.2c.2-1.5 1.2-2.3 2.7-2.3 1.6 0 2.7.9 2.7 2.3 0 1.1-.6 1.7-1.3 2.2-.6.4-.9.7-.9 1.4h-1.5c0-1.2.4-1.7 1.1-2.2.6-.4 1-.7 1-1.3 0-.5-.4-.9-1.1-.9-.6 0-1 .4-1.1 1Z"/><circle cx="30.05" cy="9.6" r=".85" fill="#fff"/></g></svg>`;
const GUIDE={"url":"/axo-guide/releases/20261210-guide-1/reader.png","bytes":957118,"sha256":"e229c3af7d0bd4855f39abd7c14f700686fb581cd4d6f4bf41542bd1094695d7"};
const GUIDE_CACHE='workout-axo-guide-20261210-1';
let guideSource='',guidePromise=null;
const helpVariant=()=>window.WorkoutFlourishes.variant('screenHelp')==='axo-face'?'axo-face':'bulb';
const guideEnabled=()=>window.WorkoutFlourishes.variant('helpDialog')==='axo-guide';
function iconMarkup(){return helpVariant()==='axo-face'?axoFace:bulb;}
function syncHelpIcons(){const variant=helpVariant();document.querySelectorAll('[data-action=screen-help]').forEach(button=>{const svg=button.querySelector(':scope > svg.icon');if(svg&&(svg.dataset.helpIcon||'bulb')!==variant)svg.outerHTML=iconMarkup();button.dataset.flourish='screenHelp';button.dataset.flourishVariant=variant;});syncDialogue();syncForegroundHelp();}
async function guideData(response){if(!response?.ok)throw Error('Guide illustration unavailable');const bytes=await response.arrayBuffer();if(bytes.byteLength!==GUIDE.bytes)throw Error('Incomplete guide illustration');const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');if(sha!==GUIDE.sha256)throw Error('Guide illustration does not match');return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Could not open guide illustration'));reader.readAsDataURL(new Blob([bytes],{type:'image/png'}));});}
async function loadGuide(){if(guideSource)return guideSource;if(guidePromise)return guidePromise;guidePromise=(async()=>{let cache;try{cache=await caches.open(GUIDE_CACHE);const saved=await cache.match(GUIDE.url);if(saved){try{return guideSource=await guideData(saved);}catch{await cache.delete(GUIDE.url);}}}catch{}const response=await fetch(GUIDE.url,{cache:'no-store'}),src=await guideData(response.clone());try{await cache?.put(GUIDE.url,response);}catch{}guideSource=src;return src;})();try{return await guidePromise;}finally{guidePromise=null;}}
function syncDialogue(){if(!dialog)return;const enabled=guideEnabled(),portrait=dialog.querySelector('.axo-guide-stage');dialog.classList.toggle('axo-dialogue',enabled);dialog.querySelectorAll('[data-axo-dialogue]').forEach(el=>el.hidden=!enabled);dialog.querySelectorAll('[data-plain-help]').forEach(el=>el.hidden=enabled);if(!enabled||!dialog.open||!portrait||portrait.querySelector('img'))return;portrait.innerHTML=axoFace;loadGuide().then(src=>{if(!dialog.open||!guideEnabled()||!portrait.isConnected)return;const img=new Image();img.alt='';img.draggable=false;img.onload=()=>{if(portrait.isConnected&&guideEnabled()){portrait.replaceChildren(img);portrait.dataset.state='ready';}};img.onerror=()=>{portrait.dataset.state='unavailable';};img.src=src;}).catch(()=>{if(portrait.isConnected)portrait.dataset.state='unavailable';});}
function buttonMarkup(){return '<button type="button" class="icon-button" data-action="screen-help" aria-label="Explain this screen" title="Explain this screen" aria-pressed="false">'+iconMarkup()+'</button>';}
function syncHelpSpace(){if(statusBar&&!statusBar.hidden){const px=Math.ceil(statusBar.getBoundingClientRect().height)+16;document.documentElement.style.setProperty('--help-dock-space',px+'px');}}
function refresh(){
 scheduled=false;
 for(const title of document.querySelectorAll('dialog:not([data-help-ui]) > h2')){
  const header=document.createElement('header');header.className='element-help-window-header';title.before(header);header.append(title);
 }
 for(const header of document.querySelectorAll('.sheet-header,.pl-modal-heading,.axo-bar-heading,dialog:not([data-help-ui])>header,#basic-chart-dialog header,.anatomy-range-popover>header,.editor-toolbar,.profile-back-row,.page-top')){
  if(header.closest('[data-help-ui]')||header.matches('.page-top')||header.querySelector('[data-action=screen-help]'))continue;
  if(header.matches('.editor-toolbar,.profile-back-row')){header.insertAdjacentHTML('beforeend',buttonMarkup());continue;}
  if(header.classList.contains('sheet-heading')){header.querySelector('.sheet-heading-side:last-child').insertAdjacentHTML('afterbegin',buttonMarkup());continue;}
  const slot=header.lastElementChild;
  if(header.matches('.sheet-header,.pl-modal-heading')&&slot?.tagName==='SPAN'&&!clean(slot.textContent)){slot.outerHTML=buttonMarkup();}
  else{const group=document.createElement('div');group.className='element-help-header-actions';if(slot&&slot.tagName!=='H2'&&slot.tagName!=='H1'&&slot.tagName!=='H3'){slot.replaceWith(group);group.innerHTML=buttonMarkup();group.append(slot);}else header.insertAdjacentHTML('beforeend',buttonMarkup());}
 }
 document.querySelectorAll('[data-action=screen-help]').forEach(b=>{b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',active?'Exit help mode':'Explain this screen');b.title=active?'Exit help mode':'Explain this screen';});
 syncHelpIcons();
 for(const header of document.querySelectorAll('.sheet-heading')){const sides=[...header.querySelectorAll(':scope>.sheet-heading-side')];header.style.setProperty('--sheet-side-width',Math.ceil(Math.max(44,...sides.map(s=>s.getBoundingClientRect().width)))+'px');}
 document.body.classList.toggle('element-help-active',active);
 const toolbar=statusBar;if(toolbar){toolbar.hidden=!active;const root=scope();if(root&&root!==document.getElementById('app')&&!root.contains(toolbar))root.append(toolbar);else if(root===document.getElementById('app')&&toolbar.parentElement!==document.body)document.body.append(toolbar);}
 document.body.classList.toggle('element-help-viewer-scroll',active&&scope()===document.getElementById('app')&&!!document.querySelector('.training-screen>.anatomy-workspace'));
 syncHelpSpace();decorate();
}
function schedule(){if(!scheduled){scheduled=true;queueMicrotask(refresh);}}
function toggle(force){if(dialog?.open)closeExplanation();active=typeof force==='boolean'?force:!active;refresh();if(!active)focusHelpControl();}
let guideChat=null,guideStart=null,guideRequest=0;
function showMetricGuide(node,prompt,action){
 const guide=window.WorkoutAxoGuide;
 guideRequest++;
 const content=dialog.querySelector('.element-help-copy');
 const submit=content.querySelector('[data-guide-submit]');
 if(submit)submit.textContent='Ask';
 guide.record(guideChat,node,prompt,action);
 let log=content.querySelector('[data-guide-log]');
 if(log)guide.append(log,guideChat);
 else{
   content.innerHTML=guide.transcript(guideChat)+
     '<label>Ask Axo a question<input data-guide-query maxlength="600" enterkeyhint="send"></label>'+
     window.WorkoutUI.button({action:'ask-axo',html:'Ask',variant:'secondary',attributes:'data-guide-submit'});
   log=content.querySelector('[data-guide-log]');
   log.setAttribute('aria-live','polite');
   dialog.querySelector('#element-help-title').textContent='Axo Help';
 }
 guide.play(log);
}
async function submitGuide(){
 const field=dialog.querySelector('[data-guide-query]');
 const prompt=field?.value.trim();
 if(!prompt)return;
 const guide=window.WorkoutAxoGuide;
 const request=++guideRequest;
 const current=guide.currentNode(guideChat);
 let node=guide.resolve(prompt,current,true);
 if(node.page==='search' && !node.ids.length && prompt.split(/\s+/).length>=3){
   const button=dialog.querySelector('[data-guide-submit]');
   button.textContent='Searching…';
   try{node=await guide.semantic(prompt,current);}catch{node=null;}
   if(button.isConnected && request===guideRequest)button.textContent='Ask';
   if(request!==guideRequest||!dialog.open||!field.isConnected||field.value.trim()!==prompt)return;
 }
 if(!node || (node.page==='search' && !node.ids.length))node=guide.suggestions(prompt,current);
 field.value='';
 showMetricGuide(node,prompt);
}
function openExplanation(info,source){
 returnFocus=source||document.activeElement;
 dialog.innerHTML=`<div class="axo-guide-stage" data-axo-dialogue aria-hidden="true" hidden></div><div class="element-help-surface"><header><div><p class="element-help-kind" data-plain-help>${esc(info.type)}</p><p class="axo-guide-label" data-axo-dialogue hidden>Axo · Guide</p><h2 id="element-help-title">${esc(info.title)}</h2><p class="axo-guide-context" data-axo-dialogue hidden>${esc(info.type==='Screen guide'?'Screen guide':'About this '+String(info.type||'control').toLowerCase())}</p></div><button type="button" class="icon-button" data-help-close aria-label="Close explanation">×</button></header><div class="element-help-copy" role="region" aria-label="Explanation" tabindex="0">${info.sections.map(([title,body])=>`<section><h3>${esc(title)}</h3><p>${esc(body)}</p></section>`).join('')}</div><footer><a data-help-manual href="${esc(manualURL+(info.id?'#'+encodeURIComponent(info.id):''))}" target="_blank" rel="noopener">Read in Manual</a><span>Help mode stays on</span><button type="button" class="secondary" data-help-close>Back to screen</button></footer></div>`;
 guideStart=window.WorkoutAxoGuide?.fromEntry(info.id);
 guideChat={};
 if(guideStart){
   const open=window.WorkoutUI.button({action:'ask-axo',html:'Ask Axo about this',variant:'secondary',attributes:'data-guide-start'});
   dialog.querySelector('.element-help-copy').insertAdjacentHTML('beforeend',open);
 }
 syncDialogue();dialog.showModal();rememberDialogs();syncForegroundHelp();syncDialogue();dialog.querySelector('[data-help-close]').focus({preventScroll:true});
}
function closeExplanation(){if(!dialog?.open)return;dialog.close();syncForegroundHelp();const el=returnFocus;if(el?.isConnected)el.focus({preventScroll:true});else focusHelpControl();returnFocus=null;}
function overview(source){
 const root=scope(),page=root?.querySelector('template[data-help-page]');
 if(page){const key=page.dataset.helpPage,id=manual.byId['section.'+key]?'section.'+key:key.startsWith('feature-')?'setting.'+key.slice(8):'section.'+key;const info=entryInfo(id,'Screen guide')||entryInfo('topic.help','Screen guide');info.sections.push(...(root?.querySelector('#anatomy-root,#anatomy-workspace-root')?.anatomyInfo?.help||[]));openExplanation(info,source);}
 else{const guide=api.overview?.();openExplanation(guide?{id:guide.manualId||guide.id,title:guide.title,type:'Screen guide',sections:[...(root?.querySelector('#anatomy-root,#anatomy-workspace-root')?.anatomyInfo?.help||[]),...guide.items]}:entryInfo('topic.help','Screen guide'),source);}
}
function viewerScroll(){return document.body.classList.contains('element-help-viewer-scroll')&&scope()===document.getElementById('app');}
function stop(e,prevent=true){if(prevent)e.preventDefault();e.stopImmediatePropagation();}
function activate(target,fromPointer=false){pendingClick=fromPointer;openExplanation(describe(target),target);}
// These window capture listeners precede document listeners in every feature.
window.addEventListener('click',e=>{
 const el=e.target instanceof Element?e.target:null;if(!el)return;
 if(pendingClick){pendingClick=false;stop(e);return;}
 if(dialog?.open && dialog.contains(el)){
   if(el.closest('[data-guide-start]')){stop(e);window.WorkoutAxoGuide.refresh();showMetricGuide(guideStart,'Ask Axo about this','start');return;}
   if(el.closest('[data-guide-submit]')){stop(e);submitGuide();return;}
   const choice=el.closest('[data-kind=guide]');
   if(choice){
     stop(e);
     const trail=guideChat.guideTrail;
     if(choice.dataset.value==='back'){
       const prior=trail.at(-2);
       if(prior)showMetricGuide(prior.node,'Back','back');
     }else{
       const next=window.WorkoutAxoGuide.choice(window.WorkoutAxoGuide.currentNode(guideChat),choice.dataset.value);
       if(next)showMetricGuide(next.node,next.label);
     }
     return;
   }
 }
 if(dialog?.open){if(el.closest('[data-help-close]')){stop(e);closeExplanation();return;}if(!dialog.contains(el)||el===dialog){stop(e);const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeExplanation();return;}e.stopImmediatePropagation();return;}
 if(el.closest('[data-action=screen-help],[data-help-done]')){stop(e);toggle();return;}
 if(el.closest('[data-help-overview]')){stop(e);overview(el);return;}
 if(!active)return;
 const target=candidate(el);if(target){stop(e);activate(target);return;}
 if(blockedControl(el))stop(e);

},true);
window.addEventListener('pointerdown',e=>{pendingClick=false;if(dialog?.open){e.stopImmediatePropagation();return;}if(e.target.closest?.('[data-action=screen-help]')){e.stopImmediatePropagation();return;}if(!active||dialog?.open)return;const target=candidate(e.target);if(!target){if(blockedControl(e.target))stop(e);return;}gesture={target,x:e.clientX,y:e.clientY,id:e.pointerId};stop(e);},true);
window.addEventListener('pointerup',e=>{if(dialog?.open){e.stopImmediatePropagation();return;}if(!gesture)return;const g=gesture;gesture=null;stop(e);if(g.id===e.pointerId&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<9)activate(g.target,true);else pendingClick=true;},true);
window.addEventListener('pointercancel',()=>{gesture=null;},true);
for(const type of ['mousedown','mouseup','touchstart','touchmove','touchend','pointermove','dblclick','contextmenu','dragstart'])window.addEventListener(type,e=>{if(dialog?.open){e.stopImmediatePropagation();return;}if(active&&(candidate(e.target)||blockedControl(e.target)))stop(e,!type.startsWith('touch')&&type!=='pointermove');},{capture:true,passive:false});
window.addEventListener('wheel',e=>{const target=candidate(e.target);if(active&&!dialog?.open&&(target||blockedControl(e.target))){const control=controlFor(target||e.target.closest(targetSelector));if(viewerScroll()&&control.matches('canvas'))stop(e,false);else if(control.matches('canvas,input[type=range],input[type=number]'))stop(e);else e.stopImmediatePropagation();}},{capture:true,passive:false});
window.addEventListener('keydown',e=>{
 if(dialog?.open && e.key==='Enter' && !e.isComposing && e.target.matches('[data-guide-query]')){stop(e);submitGuide();return;}
 if(dialog?.open){e.stopImmediatePropagation();if(e.key==='Escape'){e.preventDefault();closeExplanation();}return;}
 if(!active)return;
 if(e.key==='Escape'){stop(e);toggle(false);return;}
 // Scroll the viewer in Help without applying native slider/number key defaults.
 if(viewerScroll()&&['ArrowDown','ArrowUp','PageDown','PageUp','Home','End'].includes(e.key)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){stop(e);const delta=e.key.startsWith('Page')?innerHeight*.75:48;const top=e.key==='Home'?0:e.key==='End'?document.documentElement.scrollHeight:scrollY+(e.key.endsWith('Down')?delta:-delta);window.scrollTo({top,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return;}

 const target=candidate(e.target);if(['Tab','Shift','Control','Alt','Meta'].includes(e.key)||e.metaKey||e.ctrlKey)return;if(!target){if(blockedControl(e.target))stop(e);return;}
 stop(e);activate(target);
},true);
for(const type of ['beforeinput','input','change','submit'])window.addEventListener(type,e=>{if(active&&!dialog?.open&&!isAllowed(e.target)&&belongsToScope(e.target)){stop(e);}},true);
function init(options={}){
 api=options;dialog=document.createElement('dialog');dialog.id='element-help-dialog';dialog.dataset.helpUi='';dialog.setAttribute('aria-labelledby','element-help-title');dialog.addEventListener('cancel',e=>{e.preventDefault();e.stopImmediatePropagation();closeExplanation();});document.body.append(dialog);
 const toolbar=statusBar=document.createElement('div');toolbar.id='element-help-status';toolbar.dataset.helpUi='';toolbar.hidden=true;toolbar.innerHTML='<span role="status">Tap red areas.<br>Done exits help.</span><div><a data-help-manual href="'+esc(manualURL)+'" target="_blank" rel="noopener">Manual</a><button type="button" data-help-overview>Screen guide</button><button type="button" data-help-done aria-label="Done — enable controls" title="Exit help and enable controls">Done</button></div>';document.body.append(toolbar);new ResizeObserver(syncHelpSpace).observe(toolbar);
 new MutationObserver(records=>{rememberDialogs(records);if(records.some(r=>!r.target.closest?.('[data-help-ui]')&&(r.type==='attributes'||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&!n.matches?.('[data-help-ui],.element-help-header-actions,[data-action=screen-help]')))))schedule();}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','open','disabled']});
 window.WorkoutFlourishes.subscribe(syncHelpIcons);
 window.addEventListener('resize',schedule);document.addEventListener('toggle',()=>{syncForegroundHelp();schedule();},true);document.addEventListener('close',()=>{syncForegroundHelp();schedule();},true);refresh();
}
window.WorkoutElementHelp={axoFace,init,toggle,compact,describe,resolveEntry,audit,buttonMarkup,iconMarkup,isActive:()=>active};
})();
