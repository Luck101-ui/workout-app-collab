/* Reversible dashboard composition. Widgets retain their own identity, data and settings. */
(()=>{
'use strict';
let api;
const D=()=>window.WorkoutDashboard;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const definition=id=>D().modules.find(w=>w.id===id);
const label=id=>definition(id)?.name||'Widget';
const command=(op,text,attrs='',cls='text-button')=>window.WorkoutUI.button({action:'dashboard-merge',html:text,className:cls,attributes:`data-merge-operation="${op}" ${attrs}`});
function candidates(p,groupId){
 const d=p.dashboard,used=d.mergedWidgets.filter(g=>g.id!==groupId).flatMap(g=>g.widgets);
 const items=groupId?d.mergedWidgets.find(g=>g.id===groupId)?.widgets.map(definition)||[]:D().libraryCatalogue('all',p).filter(w=>!p.analyticsArchive[w.id]);
 return items.filter(w=>D().compactWidgets.includes(w.id)&&!used.includes(w.id));
}
const fingerprint=d=>JSON.stringify([d.activePresetId,d.modules,d.mergedWidgets]);
function libraryButton(){return command('open',api.icon('merge')+'<span>Merge</span>','id="dashboard-library-merge" aria-label="Merge widgets" aria-haspopup="dialog"','secondary widget-library-merge');}
function groupControls(group,{compact=false}={}){return `<div class="dashboard-merge-actions">${command('edit',compact?api.icon('edit'):'Edit merge',`data-merge-id="${esc(group.id)}" aria-label="Edit merge: ${esc(group.name)}" title="Edit merge"`,compact?'icon-button':'text-button')}${command('unmerge',compact?api.icon('unmerge'):'Unmerge',`data-merge-id="${esc(group.id)}" aria-label="Unmerge ${esc(group.name)}" title="Unmerge"`,compact?'icon-button':'text-button')}</div>`;}
const expandIcon='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>';
function parts(group,{preview=false,widget=api.widget}={}){
 const musclePair=group.widgets.includes('muscle-volume-bars');
 const contents=group.widgets.map(id=>{
  const expand=command('expand',expandIcon,`data-merge-widget="${id}" aria-label="Expand ${esc(label(id))}"`,'icon-button dashboard-merge-expand');
  let html=widget(id,{merged:true,musclePair});
  // The existing heading stays the single control row. No extra group heading in normal use.
  html=html.replace(/(<\/h[23]>)/,`$1${expand}`);
  if(preview)html=html.replace(/\s(?:id|for)="[^"]*"/g,'');
  return `<section class="dashboard-merge-part" ${preview?'':`data-dashboard-module="${id}"`} aria-label="${esc(label(id))}">${html}</section>`;
 }).join('');
 return `<div class="dashboard-merge-parts${musclePair?' dashboard-merge-muscle':''}" ${preview?'inert aria-hidden="true"':''}>${contents}</div>`;
}
function open(groupId){
 const d=api.prefs().dashboard,group=d.mergedWidgets.find(g=>g.id===groupId),returnTo=api.getModal();
 if(groupId&&!group)return;
 if(returnTo?.type==='dashboard-widgets')window.WorkoutWidgetLibrary.remember(returnTo);
 api.openModal({type:'dashboard-merge',original:fingerprint(d),groupId:group?.id||'',widgets:group?[...group.widgets]:['',''],query:'',returnTo,restoreSelector:group?`[data-merge-id="${group.id}"][data-merge-operation=edit]`:'#dashboard-library-merge'});
}
function markup(m){
 const p=api.prefs(),d=p.dashboard;
 if(m.type==='dashboard-widget-detail'){
  const body=m.presetId===d.activePresetId&&d.modules.includes(m.widgetId)?`<div class="dashboard-full-widget basic-distribution">${api.widget(m.widgetId)}</div>`:'<p>This dashboard has changed. Close this view and reopen the widget.</p>';
  return api.sheet(label(m.widgetId),body,'',true,'',m.widgetId==='training-week'?'training-week-detail':'');
 }
 if(m.type!=='dashboard-merge')return null;
 const items=candidates(p,m.groupId),stale=m.original!==fingerprint(d),valid=!stale&&m.widgets.every(id=>items.some(w=>w.id===id))&&m.widgets[0]!==m.widgets[1];
 const body=window.WorkoutWidgetEditor.mergeForm(m,{items,stale,valid,label,command,parts,ids:d.modules,allowed:D().compactWidgets,icon:api.icon});
 return api.sheet(m.groupId?'Edit merged widgets':'Merge widgets',body,`<div class="dashboard-merge-footer">${command('cancel','Cancel','','secondary')}${command('save',m.groupId?'Save merge':'Merge',valid?'':'disabled','primary')}</div>`,true);
}
function focusUnit(id){const root=document.querySelector(`[data-dashboard-editor-module="${id}"]`)||document.querySelector(`[data-dashboard-module="${id}"]`);root?.querySelector('button:not(:disabled)')?.focus({preventScroll:true});}
function handleAction(action,el){
 if(action!=='dashboard-merge')return false;
 const op=el.dataset.mergeOperation,m=api.getModal(),d=api.prefs().dashboard;
 if(op==='open'||op==='edit'){open(el.dataset.mergeId);return true;}
 if(op==='expand'){const id=el.dataset.mergeWidget;if(d.modules.includes(id)&&D().compactWidgets.includes(id))api.openModal({type:'dashboard-widget-detail',widgetId:id,presetId:d.activePresetId,restoreSelector:`#app [data-merge-widget="${id}"]`});return true;}
 if(op==='unmerge'){
  try{const group=d.mergedWidgets.find(g=>g.id===el.dataset.mergeId);if(!group)throw Error('This merged card is no longer available.');const p=api.prefs();p.dashboard=D().unmergeDashboard(d,group.id);if(!api.savePrefs(p))return true;api.render();api.renderModal();focusUnit(group.widgets[0]);api.toast('Widgets unmerged');}catch(e){api.toast(e.message);}return true;
 }
 if(m?.type!=='dashboard-merge')return true;
 if(op==='cancel'){api.closeModal();return true;}
 if(op==='swap'){m.widgets.reverse();m.focusOperation='swap';api.renderModal();return true;}
 if(op==='save')try{
  if(m.original!==fingerprint(d))throw Error('This dashboard changed. Close this sheet and try again.');
  const id=m.groupId||'merge-'+crypto.randomUUID(),p=api.prefs();
  const items=candidates(p,m.groupId);
  if(!m.widgets.every(widget=>items.some(w=>w.id===widget)))throw Error('Choose two available widgets.');
  p.dashboard=D().mergeDashboard(d,m.widgets,id,{fromLibrary:!m.groupId});
  if(!api.savePrefs(p))throw Error('Could not save the merge on this device. Try again.');
  if(m.returnTo?.type==='dashboard-widgets'){m.returnTo=m.returnTo.returnTo;m.restoreSelector='[data-action=dashboard-add-widget]';}
  api.closeModal();api.render();api.renderModal();focusUnit(id);api.toast(m.groupId?'Merge updated':'Widgets merged');
 }catch(error){m.error=error.message;api.renderModal();}
 return true;
}
// Reflow plot coordinates into the allocated rectangle, keeping labels and points undistorted.
// Keep the original geometry so repeated resize/layout passes never accumulate rounding error.
const trendGeometry=new WeakMap();let trendObserver;
function fitTrendChart(svg){
 if(!svg.isConnected||!svg.clientWidth||!svg.clientHeight)return;
 let original=trendGeometry.get(svg);
 if(!original){
  const ticks=[...svg.querySelectorAll('.exchart-grid,.focus-chart-grid')].map(el=>({el,y:Number(el.getAttribute('d').match(/M[\d.]+ ([\d.-]+)/)?.[1]),end:Number(el.getAttribute('d').split('H')[1])}));
  if(!ticks.length)return;
  original={top:Math.min(...ticks.map(t=>t.y)),bottom:Math.max(...ticks.map(t=>t.y)),height:svg.viewBox.baseVal.height,end:ticks[0].end,ticks,
   labels:[...svg.querySelectorAll('text')].map(el=>({el,x:Number(el.getAttribute('x')),y:Number(el.getAttribute('y'))})),
   points:[...svg.querySelectorAll('polyline')].map(el=>({el,values:[...el.points].map(p=>({x:p.x,y:p.y}))})),
   circles:[...svg.querySelectorAll('circle')].map(el=>({el,x:Number(el.getAttribute('cx')),y:Number(el.getAttribute('cy'))}))};
  trendGeometry.set(svg,original);
 }
 const width=svg.clientWidth,height=svg.clientHeight,labelStyle=getComputedStyle(svg.querySelector('text')),labelSize=labelStyle.display==='none'?0:parseFloat(labelStyle.fontSize)||12;
 const tickLabels=original.labels.filter(p=>p.x>original.end),axisWidth=labelSize?Math.max(...tickLabels.map(p=>p.el.getComputedTextLength()),20):0;
 const left=5,right=Math.max(left+20,width-axisWidth-9),top=Math.max(4,labelSize*.7),bottom=Math.max(top+20,height-labelSize-(labelSize?10:4));
 const x=value=>left+(value-18)/(original.end-18)*(right-left),y=value=>top+(value-original.top)/(original.bottom-original.top||1)*(bottom-top);
 svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
 for(const tick of original.ticks)tick.el.setAttribute('d',`M${left} ${y(tick.y)}H${right}`);
 for(const line of original.points)line.el.setAttribute('points',line.values.map(p=>`${x(p.x)},${y(p.y)}`).join(' '));
 for(const point of original.circles){point.el.setAttribute('cx',x(point.x));point.el.setAttribute('cy',y(point.y));}
 for(const point of original.labels){
  const axis=point.x>original.end;
  point.el.setAttribute('x',axis?width-1:x(point.x));
  point.el.setAttribute('y',axis?y(point.y-4)+labelSize*.35:height-3);
 }
}
function layoutCharts(root){
 const charts=[...root?.querySelectorAll('.focus-widget:is(.is-merged,[data-widget-size=small],[data-widget-size=medium]) :is(.exercise-specific-chart,.focus-weight-chart)')||[]];
 for(const chart of charts)fitTrendChart(chart);
 return charts;
}
function syncCharts(){
 trendObserver?.disconnect();
 const charts=[...layoutCharts(document.querySelector('#app')),...layoutCharts(document.querySelector('#modal-root'))];
 if(!trendObserver&&typeof ResizeObserver!=='undefined')trendObserver=new ResizeObserver(entries=>{for(const entry of entries)fitTrendChart(entry.target);});
 for(const chart of charts)trendObserver?.observe(chart);
}
function afterRender(m){syncCharts();if(m?.type!=='dashboard-merge')return;window.WorkoutWidgetEditor.bindMergeSearch(m,candidates(api.prefs(),m.groupId));const selector=m.focusField?`[data-merge-field="${m.focusField}"]`:m.focusOperation?`[data-merge-operation="${m.focusOperation}"]`:null;if(selector)document.querySelector('#modal-root '+selector)?.focus({preventScroll:true});delete m.focusField;delete m.focusOperation;}
function init(host){api=host;document.addEventListener('change',event=>{const field=event.target.dataset.mergeField,m=api.getModal();if(!['first','second'].includes(field)||m?.type!=='dashboard-merge'||m.groupId)return;if(!m.groupId){const index=field==='first'?0:1;m.widgets[index]=event.target.value;if(m.widgets[1-index]===m.widgets[index])m.widgets[1-index]='';}delete m.error;m.focusField=field;api.renderModal();});}
window.WorkoutDashboardMerge={init,libraryButton,groupControls,parts,markup,handleAction,afterRender,syncCharts,layoutCharts};
})();
