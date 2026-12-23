/* A nonmodal detail card confined to its widget. Templates own the read-only content. */
(()=>{
'use strict';
let active=null,queued=false;
const find=(host,selector,key,field)=>[...host.querySelectorAll(selector)].find(el=>el.dataset[field]===key);
const template=(host,key)=>find(host,'template[data-widget-inspector-template]',key,'widgetInspectorTemplate');
const trigger=(host,key)=>find(host,'[data-widget-inspect]',key,'widgetInspect');
function release(record){
 record.overlay?.remove();record.host.classList.remove('has-widget-inspector');
 for(const [el,inert] of record.siblings||[])el.inert=inert;
 const point=trigger(record.host,record.key);point?.setAttribute('aria-expanded','false');
}
function close(restore=true){if(!active)return;const old=active;active=null;release(old);if(restore&&old.host.isConnected)trigger(old.host,old.key)?.focus({preventScroll:true});}
function mount(record,host,content,focus){
 const scroll=record.overlay?.querySelector('.widget-inspector-body')?.scrollTop||0;
 if(record.overlay)release(record);
 record.host=host;record.html=content.innerHTML;record.siblings=[...host.children].map(el=>[el,el.inert]);
 record.siblings.forEach(([el])=>el.inert=true);host.classList.add('has-widget-inspector');
 const overlay=document.createElement('div');overlay.className='widget-inspector-overlay';
 const panel=document.createElement('section');panel.className='widget-inspector-card';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','false');panel.setAttribute('aria-label',content.dataset.inspectorTitle||'Chart point details');
 panel.innerHTML=record.html;overlay.append(panel);host.append(overlay);record.overlay=overlay;
 trigger(host,record.key)?.setAttribute('aria-expanded','true');
 const body=panel.querySelector('.widget-inspector-body');if(body)body.scrollTop=scroll;
 if(focus)panel.querySelector('[data-widget-inspector-close]')?.focus({preventScroll:true});
}
function open(point){
 const host=point.closest('[data-widget-inspector-host]'),key=point.dataset.widgetInspect,content=host&&template(host,key);
 if(!content||host.closest('[inert]'))return false;
 close(false);
 active={host,key,hostId:host.dataset.widgetInspectorHost,preset:host.dataset.presetId||'',scope:host.closest('#modal-root')?'#modal-root':'#app',ownsFocus:true};
 mount(active,host,content,true);return true;
}
// Stable point keys keep an open card attached to the same workout across live renders.
function reconcile(){
 queued=false;if(!active)return;
 let host=active.host;
 if(!host.isConnected)host=[...document.querySelectorAll(active.scope+' [data-widget-inspector-host]')].find(el=>el.dataset.widgetInspectorHost===active.hostId&&(el.dataset.presetId||'')===active.preset);
 const content=host&&template(host,active.key);
 if(!content){close(false);return;}
 if(host!==active.host||content.innerHTML!==active.html||!active.overlay?.isConnected)mount(active,host,content,active.ownsFocus);
}
document.addEventListener('click',event=>{
 const point=event.target.closest?.('[data-widget-inspect]');
 if(point){if(open(point))event.preventDefault();return;}
 if(!active)return;
 if(event.target.closest?.('[data-widget-inspector-close]')||event.target===active.overlay){event.preventDefault();close();}
 else if(!active.host.contains(event.target))close(false);
});
document.addEventListener('keydown',event=>{
 if(active&&event.key==='Escape'&&active.host.contains(event.target)){event.preventDefault();event.stopImmediatePropagation();close();return;}
 if(['Enter',' '].includes(event.key)&&event.target.matches?.('[data-widget-inspect]')){event.preventDefault();event.stopImmediatePropagation();open(event.target);}
},true);
document.addEventListener('focusin',event=>{if(active)active.ownsFocus=active.overlay.contains(event.target)||event.target===trigger(active.host,active.key);});
new MutationObserver(()=>{if(active&&!queued){queued=true;queueMicrotask(reconcile);}}).observe(document.documentElement,{subtree:true,childList:true});
window.WorkoutWidgetInspector=Object.freeze({open,close,reconcile});
})();
