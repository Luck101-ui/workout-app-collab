/* Shared touch, mouse and keyboard ordering. Persistence belongs to each owner. */
(() => {
'use strict';
const owners=new Map();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let gesture=null,busy=false,frame=0,live=null,suppressedClick=null;
const rows=list=>[...list.querySelectorAll('[data-reorder-key]')].filter(row=>row.closest('[data-reorder-list]')===list);
const keys=list=>rows(list).map(row=>row.dataset.reorderKey);
function arrange(full,visible,ordered){
 if(new Set(full).size!==full.length||new Set(visible).size!==visible.length||visible.length!==ordered.length||new Set(ordered).size!==ordered.length||visible.some(id=>!full.includes(id)||!ordered.includes(id)))throw Error('The list changed. Try again.');
 let i=0;const selected=new Set(visible);return full.map(id=>selected.has(id)?ordered[i++]:id);
}
function handle(label){return `<button type="button" class="reorder-handle" data-reorder-handle data-help-id="attribute.reorderHandle" aria-label="Reorder ${esc(label)}" title="Drag to reorder. Or press Space, then arrow keys; Enter to save, Escape to cancel." aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h.01M17 5h.01M7 12h.01M17 12h.01M7 19h.01M17 19h.01"/></svg></button>`;}
function announce(message){
 if(!live){live=document.createElement('div');live.className='visually-hidden';live.setAttribute('role','status');live.setAttribute('aria-live','polite');live.setAttribute('aria-atomic','true');document.body.append(live);}
 live.textContent=message;
}
function scrollParent(el){for(let p=el.parentElement;p;p=p.parentElement)if(/auto|scroll/.test(getComputedStyle(p).overflowY)&&p.scrollHeight>p.clientHeight+1)return p;return document.scrollingElement;}
function start(handle,pointer=null,hold=false){
 if(gesture||busy)return null;
 const row=handle.closest('[data-reorder-key]'),list=row?.closest('[data-reorder-list]'),owner=owners.get(list?.dataset.reorderList);
 if(!owner||keys(list).length<2)return null;
 const snapshot=owner.read(),visible=keys(list),key=row.dataset.reorderKey;
 if(!snapshot||!visible.every(id=>snapshot.ids.includes(id)))return null;
 const g={handle,row,list,owner,snapshot,visible,key,index:visible.indexOf(key),label:handle.getAttribute('aria-label').replace(/^Reorder /,''),pointer,hold,widget:!!pointer&&row.matches('.widget-editable'),active:!pointer,scroll:scrollParent(list),host:list.closest('#modal-root,#planner-modal-root,#app')?.id};
 gesture=g;g.capture=hold?row:handle;if(!hold)handle.focus({preventScroll:true});
 if(g.active)activate(g);
 return g;
}
function activate(g){
 clearTimeout(g.holdTimer);g.row.classList.remove('widget-hold-pending');g.active=true;g.row.classList.add('reorder-lifted');g.handle.setAttribute('aria-pressed','true');document.body.classList.add('is-reordering');
 if(g.widget)liftWidget(g);
 else{g.badge=document.createElement('div');g.badge.className='reorder-drag-label';g.badge.setAttribute('aria-hidden','true');g.badge.textContent=g.label;document.body.append(g.badge);}
 announce(`${g.label} picked up. Use arrow keys to move, Enter to save or Escape to cancel.`);paint(g);
}
// Keep the original DOM/card and its canvas, controls and scroll state in place.
// Only its positioning changes. A separate empty slot participates in grid layout.
function liftWidget(g){
 const row=g.row,rect=row.getBoundingClientRect(),style=getComputedStyle(row);
 g.lift={rect,style:row.getAttribute('style'),scroll:row.scrollTop,scrollAnchor:g.scroll.style.overflowAnchor};
 g.placeholder=document.createElement('div');g.placeholder.className='widget-drag-placeholder';g.placeholder.setAttribute('aria-hidden','true');
 Object.assign(g.placeholder.style,{height:rect.height+'px',width:rect.width+'px',gridColumn:style.gridColumn,gridRow:style.gridRow});
 row.before(g.placeholder);g.scroll.style.overflowAnchor='none';
 row.classList.add('widget-dragging');Object.assign(row.style,{position:'fixed',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',maxHeight:rect.height+'px',boxSizing:'border-box',transform:'none'});
 row.scrollTop=g.lift.scroll;
 g.capture.setPointerCapture?.(g.pointer.id);
}
function moveWidget(g){
 if(!g.lift)return;
 g.row.style.transform=`translate3d(${g.x-g.pointer.x}px,${g.y-g.pointer.y}px,0)`;
 const rest=rows(g.list).filter(row=>row!==g.row),target=rest[g.index];
 if(target){if(g.placeholder.nextElementSibling!==target)target.before(g.placeholder);}
 else if(g.placeholder!==g.list.lastElementChild)g.list.append(g.placeholder);
}
function settleWidget(row,from){
 if(!row||!from||window.WorkoutMotion?.reduced()||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||!row.animate)return;
 const to=row.getBoundingClientRect(),dx=from.left-to.left,dy=from.top-to.top;if(Math.hypot(dx,dy)<1)return;
 row.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'translate(0,0)'}],{duration:180,easing:'cubic-bezier(.2,.7,.2,1)'});
}
function clearMarks(g){rows(g.list).forEach(row=>row.classList.remove('reorder-before','reorder-after'));}
function paint(g){
 clearMarks(g);const rest=rows(g.list).filter(row=>row!==g.row),target=rest[g.index]||rest.at(-1);
 if(g.widget)moveWidget(g);else if(target)target.classList.add(g.index<rest.length?'reorder-before':'reorder-after');
 if(g.badge){g.badge.textContent=`${g.label} · ${g.index+1} of ${g.visible.length}`;g.badge.style.left=Math.max(8,Math.min(innerWidth-g.badge.offsetWidth-8,(g.x??innerWidth/2)-g.badge.offsetWidth/2))+'px';g.badge.style.top=Math.max(8,Math.min(innerHeight-60,(g.y??innerHeight-80)-60))+'px';}
}
function locate(g){
 const rest=rows(g.list).filter(row=>row!==g.row);let index=rest.findIndex(row=>{const b=row.getBoundingClientRect();return g.y<b.top+b.height/2;});if(index<0)index=rest.length;
 if(index!==g.index){g.index=index;announce(`${g.label}, position ${index+1} of ${g.visible.length}.`);}paint(g);
}
function tick(){
 const g=gesture;if(!g?.pointer||!g.active)return;
 if(!g.list.isConnected||g.widget&&(!g.row.classList.contains('widget-editable')||document.body.classList.contains('modal-open'))){cancel();return;}
 const box=g.scroll===document.scrollingElement?{top:0,bottom:innerHeight}:g.scroll.getBoundingClientRect();
 const top=Math.max(0,box.top),bottom=Math.min(innerHeight,box.bottom),edge=Math.min(64,(bottom-top)/4),delta=g.y<top+edge?-Math.min(16,(top+edge-g.y)/3):g.y>bottom-edge?Math.min(16,(g.y-bottom+edge)/3):0;
 if(delta){g.scroll.scrollTop+=delta;locate(g);}if(g.widget)moveWidget(g);frame=requestAnimationFrame(tick);
}
function cleanup(g){
 gesture=null;clearTimeout(g.holdTimer);g.row.classList.remove('widget-hold-pending');cancelAnimationFrame(frame);clearMarks(g);
 if(g.lift){g.dropRect=g.row.getBoundingClientRect();g.placeholder.remove();g.row.classList.remove('widget-dragging');if(g.lift.style===null)g.row.removeAttribute('style');else g.row.setAttribute('style',g.lift.style);g.row.scrollTop=g.lift.scroll;g.scroll.style.overflowAnchor=g.lift.scrollAnchor;}g.row.classList.remove('reorder-lifted');g.handle.setAttribute('aria-pressed','false');g.badge?.remove();document.body.classList.remove('is-reordering');
 if(g.pointer&&g.capture.hasPointerCapture?.(g.pointer.id))g.capture.releasePointerCapture(g.pointer.id);
}
function suppressClick(g){if(g.pointer&&(!g.hold||g.active))suppressedClick={x:g.x,y:g.y,until:performance.now()+400};}
function cancel(message='Reordering cancelled.'){if(!gesture)return;const g=gesture;suppressClick(g);cleanup(g);if(g.active){settleWidget(g.row,g.dropRect);announce(message);}}
async function finish(){
 const g=gesture;if(!g)return;cleanup(g);
 if(!g.active||g.index===g.visible.indexOf(g.key)){if(g.active){settleWidget(g.row,g.dropRect);announce('Order unchanged.');}return;}
 if(!g.list.isConnected||JSON.stringify(g.owner.read())!==JSON.stringify(g.snapshot)||JSON.stringify(keys(g.list))!==JSON.stringify(g.visible)){announce('The list changed. Try again.');return;}
 const ordered=g.visible.filter(key=>key!==g.key);ordered.splice(g.index,0,g.key);
 const scroll=g.scroll.scrollTop,kind=g.list.dataset.reorderList;
 busy=true;
 try{
  const result=await g.owner.write(arrange(g.snapshot.ids,g.visible,ordered),g.snapshot);
  if(result===false){settleWidget(g.row,g.dropRect);announce('Could not save the order. Try again.');return;}
  const root=document.getElementById(g.host)||document;
  const list=[...root.querySelectorAll('[data-reorder-list]')].find(list=>list.dataset.reorderList===kind&&rows(list).some(row=>row.dataset.reorderKey===g.key));
  if(list){scrollParent(list).scrollTop=scroll;const moved=rows(list).find(row=>row.dataset.reorderKey===g.key);moved?.querySelector('[data-reorder-handle]')?.focus({preventScroll:true});settleWidget(moved,g.dropRect);}
  announce(`${g.label} moved to position ${g.index+1} of ${g.visible.length}.`);
 }catch(error){announce(error.message||'Could not save the order. Try again.');}finally{busy=false;}
}
const holdDelay=450,holdSlop=8;
const interactive='button,a,label,input,textarea,select,summary,[role=button],[role=slider],[role=textbox],[tabindex]:not([tabindex="-1"]),[contenteditable]:not([contenteditable="false"]),canvas,video,audio,[data-reorder-handle],.widget-resize-handle';
function holdCard(target){const row=target.closest?.('.widget-editable[data-reorder-key]');return row&&!target.closest(interactive)?row:null;}
document.addEventListener('pointerdown',event=>{
 if(gesture&&event.isPrimary===false){cancel();return;}
 if(event.button!==0||event.isPrimary===false)return;
 const handle=event.target.closest?.('[data-reorder-handle]'),row=!handle&&holdCard(event.target),grip=handle||row?.querySelector(':scope>.dashboard-inline-controls [data-reorder-handle]');
 if(!grip)return;
 if(handle)event.preventDefault();
 const g=start(grip,{id:event.pointerId,x:event.clientX,y:event.clientY},!!row);if(!g)return;
 g.x=event.clientX;g.y=event.clientY;
 if(row){row.classList.add('widget-hold-pending');g.holdTimer=setTimeout(()=>{if(gesture!==g||!row.isConnected||!row.classList.contains('widget-editable')){if(gesture===g)cancel();return;}activate(g);frame=requestAnimationFrame(tick);},holdDelay);}
 else grip.setPointerCapture(event.pointerId);
});
// A touch remains scrollable until the hold wins. Cancel native panning only after pickup.
// Changing touch-action after pointerdown cannot take ownership of an existing touch.
document.addEventListener('touchmove',event=>{if(gesture?.hold&&gesture.active&&event.cancelable)event.preventDefault();},{passive:false,capture:true});
document.addEventListener('touchstart',event=>{if(event.touches.length>1)cancel();},{passive:true,capture:true});
document.addEventListener('scroll',()=>{if(gesture?.hold&&!gesture.active)cancel();},{passive:true,capture:true});
document.addEventListener('contextmenu',event=>{if(holdCard(event.target)||gesture?.widget){event.preventDefault();} });
document.addEventListener('dragstart',event=>{if(holdCard(event.target))event.preventDefault();});
document.addEventListener('pointermove',event=>{
 const g=gesture;if(!g?.pointer||g.pointer.id!==event.pointerId)return;
 g.x=event.clientX;g.y=event.clientY;
 if(!g.active){const distance=Math.hypot(g.x-g.pointer.x,g.y-g.pointer.y);if(g.hold){if(distance>holdSlop)cancel();return;}if(distance>=6){activate(g);frame=requestAnimationFrame(tick);}}
 if(g.active){event.preventDefault();locate(g);}
},{passive:false});
document.addEventListener('pointerup',event=>{
 const g=gesture;if(!g?.pointer||g.pointer.id!==event.pointerId)return;
 if(g.hold&&!g.active){cleanup(g);return;}
 g.x=event.clientX;g.y=event.clientY;if(g.active)locate(g);event.preventDefault();suppressClick(g);
 const box=g.list.getBoundingClientRect(),clip=g.scroll===document.scrollingElement?{top:0,bottom:innerHeight}:g.scroll.getBoundingClientRect();
 if(event.clientX<box.left||event.clientX>box.right||event.clientY<Math.max(0,clip.top)||event.clientY>Math.min(innerHeight,clip.bottom))cancel();else void finish();
});
for(const type of ['pointercancel','lostpointercapture'])document.addEventListener(type,event=>{if(gesture?.pointer?.id===event.pointerId)cancel();});
document.addEventListener('click',event=>{if(event.target.closest?.('[data-reorder-handle]')||suppressedClick&&event.detail>0&&performance.now()<suppressedClick.until&&Math.hypot(event.clientX-suppressedClick.x,event.clientY-suppressedClick.y)<4){event.preventDefault();event.stopImmediatePropagation();}},true);
window.addEventListener('keydown',event=>{
 const handle=event.target.closest?.('[data-reorder-handle]');
 if(gesture&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();cancel();return;}
 if(!handle)return;
 if(!gesture&&[' ','Enter'].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();start(handle);return;}
 const g=gesture;if(!g||g.pointer)return;
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End',' ','Enter','Tab'].includes(event.key)){
  if(event.key==='Tab'){cancel();return;}
  event.preventDefault();event.stopImmediatePropagation();
  if([' ','Enter'].includes(event.key)){void finish();return;}
  g.index=event.key==='Home'?0:event.key==='End'?g.visible.length-1:Math.max(0,Math.min(g.visible.length-1,g.index+(['ArrowUp','ArrowLeft'].includes(event.key)?-1:1)));
  paint(g);announce(`${g.label}, position ${g.index+1} of ${g.visible.length}.`);
 }
},true);
window.addEventListener('blur',()=>cancel());
window.addEventListener('resize',()=>{if(gesture?.widget)cancel();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
new MutationObserver(()=>{if(gesture&&(!gesture.list.isConnected||gesture.widget&&!gesture.row.classList.contains('widget-editable')))cancel();}).observe(document.documentElement,{childList:true,subtree:true});
window.WorkoutReorder={register:(key,owner)=>owners.set(key,owner),handle,arrange,cancel};
})();
