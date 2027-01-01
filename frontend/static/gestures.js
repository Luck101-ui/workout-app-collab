/* Interactive layers and row actions. Owners retain validation and persistence. */
(()=>{
'use strict';
const width=72,slop=10;
let gesture=null,opened=null,suppressed=null,actions=null,settling=null;
const reduced=()=>window.WorkoutMotion?.reduced?.();

// Keep the actual previous view, including canvases, forms and nested scroll positions.
// The page stays detached except while revealed. Active-workout viewport controls
// remain attached to their original root: reparenting fixed nodes can shift them
// for a frame in iOS standalone mode. Inert prevents background interaction.
function capture(root,page=false,retainFixed=false){
 const content=document.createElement('div');content.className='gesture-background-content';
 const placeholder=retainFixed?document.createElement('div'):null;
 if(placeholder){placeholder.className='gesture-page-placeholder';placeholder.style.height=root.getBoundingClientRect().height+'px';placeholder.inert=true;placeholder.setAttribute('aria-hidden','true');}
 const scrolls=[...root.querySelectorAll('*')].filter(e=>e.scrollTop||e.scrollLeft).map(node=>({node,top:node.scrollTop,left:node.scrollLeft}));
 const fixed=page?[...root.children].filter(node=>getComputedStyle(node).position==='fixed').map(node=>({node})):[];
 const snapshot={content,page,fixed,retainFixed,placeholder,scroll:page?window.scrollY:0,scrolls,sheetScroll:root.querySelector('.sheet-content')?.scrollTop||0};
 content.append(...[...root.childNodes].filter(node=>!retainFixed||!fixed.some(item=>item.node===node)));
 if(placeholder)root.prepend(placeholder);
 return snapshot;
}
function hide(snapshot){
 if(!snapshot?.layer)return;
 for(const item of snapshot.fixed){
  if(snapshot.retainFixed){
   item.node.classList.remove('gesture-background-fixed');item.node.inert=item.inert;
   if(item.ariaHidden==null)item.node.removeAttribute('aria-hidden');else item.node.setAttribute('aria-hidden',item.ariaHidden);
  }
  item.anchor?.replaceWith(item.node);delete item.anchor;
 }
 snapshot.scrim?.remove();snapshot.scrim=null;
 snapshot.floating?.remove();snapshot.floating=null;snapshot.content.remove();snapshot.layer.remove();snapshot.layer=null;
}
function restore(snapshot,root){
 hide(snapshot);
 if(snapshot.retainFixed){
  for(const node of [...root.childNodes])if(!snapshot.fixed.some(item=>item.node===node))node.remove();
  root.prepend(...snapshot.content.childNodes);
 }else root.replaceChildren(...snapshot.content.childNodes);
 for(const s of snapshot.scrolls){s.node.scrollTop=s.top;s.node.scrollLeft=s.left;}
}
function show(snapshot,kind){
 if(!snapshot||snapshot.layer)return;
 const layer=document.createElement('div');layer.className='gesture-background';layer.dataset.gestureBackground=kind;layer.inert=true;layer.setAttribute('aria-hidden','true');
 layer.append(snapshot.content);document.body.append(layer);snapshot.layer=layer;
 // Fixed navigation belongs to the viewport, outside the saved page's scrollbox.
 if(snapshot.retainFixed){for(const item of snapshot.fixed){item.inert=item.node.inert;item.ariaHidden=item.node.getAttribute('aria-hidden');item.node.inert=true;item.node.setAttribute('aria-hidden','true');item.node.classList.add('gesture-background-fixed');}}
 else if(snapshot.fixed.length){const floating=document.createElement('div');floating.className='gesture-background-floating';floating.inert=true;floating.setAttribute('aria-hidden','true');for(const item of snapshot.fixed){item.anchor=document.createComment('fixed control');item.node.replaceWith(item.anchor);floating.append(item.node);}document.body.append(floating);snapshot.floating=floating;}
 if(kind==='workout'){
  // The retained header and scrolling page share a single viewport-wide shade.
  snapshot.scrim=document.createElement('div');snapshot.scrim.className='workout-scrim';
  document.body.append(snapshot.scrim);
 }
 layer.scrollTop=snapshot.scroll;for(const s of snapshot.scrolls){s.node.scrollTop=s.top;s.node.scrollLeft=s.left;}
}
function prepareLayer(g){
 // The keypad floats above the editor. Only move the keypad, never the workout
 // or its saved background, when a drag starts on a number or the grip.
 if(g.keypad){g.surface=g.node;return;}
 g.background=g.node.classList.contains('active-workout')?null:actions?.background?.(g.handle)||null;
 show(g.background,g.handle.matches('.workout-collapse')?'workout':'sheet');
 g.surface=g.node;
 if(g.handle.matches('.workout-collapse')&&!g.node.classList.contains('active-workout')){
  // Translate a viewport, not the tall document: a scrolled workout must reveal
  // the previous page immediately underneath its pinned toolbar too.
  g.pageScroll=window.scrollY;g.placeholder=document.createElement('div');g.placeholder.style.height=g.node.getBoundingClientRect().height+'px';
  g.node.replaceWith(g.placeholder);
  const viewport=document.createElement('div');viewport.className='gesture-workout-viewport';viewport.append(g.node);g.placeholder.after(viewport);viewport.scrollTop=g.pageScroll;g.surface=viewport;
 }else{g.backdrop=g.node.matches('.active-workout')?document.querySelector('.workout-scrim'):g.node.closest('.modal-backdrop,.planner-modal-overlay');g.scrimOpacity=g.backdrop?Number.parseFloat(getComputedStyle(g.backdrop).backgroundColor.split(/[,/]/).at(-1))||0:0;g.surface.classList.add('gesture-sheet-layer');}
}
function clearLayer(g){
 hide(g.background);
 g.backdrop?.style.removeProperty('background-color');
 if(g.placeholder){g.placeholder.replaceWith(g.node);g.surface.remove();window.scrollTo({top:g.pageScroll,behavior:'instant'});}
 else{g.node.style.removeProperty('transform');g.node.classList.remove('gesture-sheet-layer');}
}
function moveLayer(g,distance){
 g.distance=Math.max(0,distance);g.surface.style.transform=`translateY(${g.distance}px)`;
 if(g.backdrop)g.backdrop.style.backgroundColor=`rgba(0,0,0,${g.scrimOpacity*(1-Math.min(1,g.distance/Math.max(1,g.surface.getBoundingClientRect().height)))})`;
}
function reveal(row,offset,settled=false){
 if(!row)return;
 row.style.setProperty('--set-swipe-offset',`${offset}px`);
 row.style.setProperty('--set-action-width',`${Math.max(width,-offset)}px`);
 row.classList.toggle('swipe-revealed',offset<0);
 row.classList.toggle('swipe-armed',-offset>=deleteThreshold(row));
 const action=row.querySelector('.set-swipe-delete');
 action.tabIndex=settled&&offset<0?0:-1;action.setAttribute('aria-hidden',String(!(settled&&offset<0)));
}
const deleteThreshold=row=>Math.max(width*2,row.clientWidth*.7);
function closeRow(){if(opened){reveal(opened,0);opened=null;}}
function release(g){gesture=null;g.node.classList.remove('gesture-tracking');if(g.capture?.hasPointerCapture?.(g.id))g.capture.releasePointerCapture(g.id);}
function suppress(g){suppressed={until:performance.now()+600,x:g.x,y:g.y};}
function settleShade(g,closing){
 if(!g.backdrop)return;
 g.fade=g.backdrop.animate([{backgroundColor:getComputedStyle(g.backdrop).backgroundColor},{backgroundColor:closing?'transparent':`rgba(0,0,0,${g.scrimOpacity})`}],{duration:180,easing:closing?'ease-in':'ease-out',fill:'forwards'});
}
async function snapBack(g){
 if(g.kind==='message'){if(g.slide)await g.slide.finish(0);return;}
 if(g.kind==='row'){reveal(g.node,g.startOffset,true);if(g.startOffset<0)opened=g.node;return;}
 if(!g.surface)return;
 settling=g;
 if(!reduced()&&g.active&&g.surface.isConnected){
  settleShade(g,false);
  g.animation=g.surface.animate([{transform:g.surface.style.transform},{transform:'translateY(0)'}],{duration:180,easing:'ease-out',fill:'forwards'});
  try{await g.animation.finished;}catch{}
 }
 if(g.cancelled)return;
 if(settling===g)settling=null;g.animation?.cancel();g.fade?.cancel();clearLayer(g);
}
function cancel(){const g=gesture;if(!g)return;release(g);if(g.active)suppress(g);void snapBack(g);}
function reset(){
 window.WorkoutMotion?.cancelMessageSlide?.();
 resetTab();
 const g=gesture;if(g){release(g);if(g.active)suppress(g);if(g.kind==='sheet'&&g.surface)clearLayer(g);else if(g.kind==='row')reveal(g.node,0);}
 closeRow();
 if(settling){const g=settling;settling=null;g.cancelled=true;g.animation?.cancel();g.fade?.cancel();if(g.kind==='sheet'&&g.surface)clearLayer(g);else if(g.kind==='row')reveal(g.node,0);}
}
async function commit(g){
 settling=g;
 try{
  const control=g.kind==='row'?g.node.querySelector('.set-swipe-delete'):g.handle;
  await actions.run(control,async()=>{
   if(g.cancelled||!g.node.isConnected)return false;
   if(g.kind==='message')return !g.slide||await g.slide.finish(g.node.offsetWidth);
   if(!reduced()){
    if(g.kind==='row'){
     const row=g.node.querySelector('.set-row'),from=getComputedStyle(row).transform;
     g.node.classList.add('swipe-committing');
     g.animation=row.animate([{transform:from},{transform:`translateX(${-g.node.clientWidth}px)`}],{duration:160,easing:'ease-out',fill:'forwards'});
    }else{settleShade(g,true);g.animation=g.surface.animate([{transform:g.surface.style.transform},{transform:`translateY(${g.keypad?g.surface.offsetHeight:innerHeight}px)`}],{duration:180,easing:'ease-in',fill:'forwards'});}
    try{await g.animation.finished;}catch{return false;}
   }
   return !g.cancelled;
  });
 }finally{
  if(settling===g)settling=null;g.animation?.cancel();g.fade?.cancel();
  if(g.keypad&&!g.node.isConnected)clearLayer(g);
  else if(g.node.isConnected&&!g.cancelled){g.node.classList.remove('swipe-committing');await snapBack(g);}
 }
}
let tabGesture=null;
function resetTab(){
 const g=tabGesture;tabGesture=null;
 if(g?.active)suppress(g);
 if(g?.node.hasPointerCapture?.(g.id))g.node.releasePointerCapture(g.id);
 window.WorkoutMotion?.cancelTab();
}
// Native horizontal controls own their gestures even at their scroll boundaries.
function ownsHorizontalGesture(target,node){
 if(target.closest('.editor,.sheet,.planner-modal,[role=dialog],[data-swipe-set],input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]),textarea,select,[contenteditable]:not([contenteditable="false"]),[role=slider],canvas,.anatomy-stage,.widget-editable,[data-reorder-handle],[data-page-swipe="ignore"]'))return true;
 // Fixed navigation has no horizontal scroller. Preserve deliberate bar swipes
 // without measuring the SVG, button, bar and app on every ordinary tap.
 if(target.closest('.bottom-nav,.active-bar'))return false;
 for(let el=target;el&&el!==node;el=el.parentElement){
  if(el.scrollWidth>el.clientWidth+1&&/auto|scroll/.test(getComputedStyle(el).overflowX))return true;
 }
 return false;
}
function beginTab(event){
 if(event.pointerType==='touch')return;
 const nav=actions?.navigation?.(),node=event.target.closest?.('#app');
 if(!nav||!node||document.querySelector('dialog[open],.modal-open')||ownsHorizontalGesture(event.target,node))return;
 const index=nav.tabs.indexOf(nav.current);if(index<0)return;
 // Profile goes back only from the left edge; ordinary content remains scrollable.
 if(window.WorkoutMotion?.tabState()?.navigation==='profile'||nav.backOnly&&(event.clientX>28||event.target.closest('.bottom-nav,.active-bar')))return;
 // Reserve the legacy side gutter early for Safari history arbitration. Ordinary
 // content waits for horizontal intent, preserving native vertical scrolling/taps.
 const tapControl=event.target.closest('button,a,input,summary,[role=button]'),edge=Math.min(56,innerWidth*.15),reserved=(event.clientX<=edge||event.clientX>=innerWidth-edge)&&!tapControl;
 if(reserved)event.preventDefault();
 const held=tapControl?null:window.WorkoutMotion?.holdTab();
 if(held)event.preventDefault();
 tabGesture={node,axoEdge:nav.current==='axo'&&event.clientX<=28&&!held&&!!event.target.closest('.ask-screen')&&!event.target.closest('.ask-footer'),backOnly:!!nav.backOnly,id:event.pointerId,touch:!!event.fromTouch,reserved,pendingHold:!!tapControl,tabs:nav.tabs,index,side:held?.direction||0,next:held?.boundary?null:held?.key,boundary:!!held?.boundary,startX:event.clientX,startY:event.clientY,originX:event.clientX+(held?.progress||0)*(held?.direction||0)*innerWidth,x:event.clientX,y:event.clientY,active:!!held,progress:held?.progress||0,scroll:window.scrollY,samples:[{x:event.clientX,time:performance.now()}]};
}
function moveTab(event){
 const g=tabGesture;if(!g||g.id!==event.pointerId)return;
 g.x=event.clientX;g.y=event.clientY;
 const dx=g.x-g.startX,dy=g.y-g.startY,now=performance.now();
 g.samples.push({x:g.x,time:now});
 while(g.samples.length>2&&now-g.samples[1].time>100)g.samples.shift();
 if(g.drawer){event.preventDefault();return;}
 if(g.vertical){event.preventDefault();window.scrollTo({top:g.scroll-dy,behavior:'instant'});return;}
 if(!g.active){
  if(Math.max(Math.abs(dx),Math.abs(dy))<slop)return;
  if(Math.abs(dx)<Math.abs(dy)*1.3){
   if(g.reserved){g.vertical=true;event.preventDefault();window.scrollTo({top:g.scroll-dy,behavior:'instant'});}else tabGesture=null;
   return;
  }
  if(g.axoEdge&&dx>0&&!g.active){g.drawer=true;event.preventDefault();return;}
  if(g.pendingHold){
   g.pendingHold=false;const held=window.WorkoutMotion?.holdTab();
   if(held){g.active=true;g.side=held.direction;g.next=held.boundary?null:held.key;g.boundary=held.boundary;g.originX=g.startX+held.progress*held.direction*innerWidth;}
  }
 }
 const travel=(g.originX-g.x)/innerWidth,side=g.backOnly?-1:Math.sign(travel)||g.side;
 if(g.backOnly&&travel>=0&&!g.active){tabGesture=null;return;}
 if(!g.active||side!==g.side&&Math.abs(travel)*innerWidth>slop){
  const next=g.tabs[g.index+side],prepared=actions.prepare(next,side);if(!prepared){tabGesture=null;return;}
  g.active=true;g.side=side;g.next=next;g.boundary=!!prepared.boundary;
  if(!g.touch)g.node.setPointerCapture?.(g.id);
 }
 event.preventDefault();
 const distance=Math.max(0,travel*g.side);
 // At either end of the tab list, resist the pull instead of exposing a blank page.
 g.progress=g.boundary?72*(1-Math.exp(-distance*innerWidth/180))/innerWidth:Math.min(1,distance);
 window.WorkoutMotion.moveTab(g.progress);
}
function releaseTabCapture(g){if(g.node.hasPointerCapture?.(g.id))g.node.releasePointerCapture(g.id);}
function reboundTab(){const g=tabGesture;tabGesture=null;if(g){releaseTabCapture(g);if(g.active){suppress(g);void window.WorkoutMotion.endTab(false);}}}
function endTab(event){
 const g=tabGesture;if(!g||g.id!==event.pointerId)return;
 tabGesture=null;releaseTabCapture(g);
 if(g.drawer){
  event.preventDefault();suppress(g);
  if(event.clientX-g.startX>=Math.min(innerWidth*.2,68))window.WorkoutAskAxo.conversations();
  return;
 }
 if(!g.active)return;
 event.preventDefault();suppress(g);
 const now=performance.now(),last=g.samples.at(-1),recent=g.samples.filter(s=>last.time-s.time<=100),first=recent.length>1?recent[0]:g.samples[0];
 // Retain a pair at low event rates; a stationary release contributes elapsed
 // time, and a deliberate hold removes momentum altogether.
 const velocity=now-last.time<100&&now>first.time?(event.clientX-first.x)/(now-first.time)*-g.side:0;
 const projected=g.progress*innerWidth+velocity*180;
 const commit=!g.boundary&&g.progress*innerWidth>slop&&projected>=innerWidth*.5;
 if(commit)void actions.navigate(g.next,true,velocity);else void window.WorkoutMotion.endTab(false,velocity);
}
function touchPoint(event,touch){return{target:event.target,pointerId:touch.identifier,clientX:touch.clientX,clientY:touch.clientY,fromTouch:true,preventDefault:()=>{if(event.cancelable)event.preventDefault();}};}
// The keypad can move out from under a finger. Keep following its original
// touch identifier even when WebKit cancels the corresponding pointer stream.
document.addEventListener('touchstart',event=>{
 if(event.touches.length!==1){if(gesture?.touch)cancel();if(tabGesture)reboundTab();return;}
 const point=touchPoint(event,event.touches[0]);
 if(event.target.closest?.('.set-pad-dock,[data-message-page]')){
  beginGesture({...point,button:0});return;
 }
 if(!gesture&&!settling)beginTab(point);
},{passive:false,capture:true});
document.addEventListener('touchmove',event=>{
 const g=gesture?.touch?gesture:tabGesture;if(!g?.touch)return;
 const touch=[...event.touches].find(t=>t.identifier===g.id);
 if(!touch)return;
 if(g===gesture)moveGesture(touchPoint(event,touch));else moveTab(touchPoint(event,touch));
},{passive:false});
document.addEventListener('touchend',event=>{
 if(!gesture?.touch)return;
 const touch=[...event.changedTouches].find(t=>t.identifier===gesture.id);
 if(!touch)return;
 const point=touchPoint(event,touch);
 // A quick flick can reach its final position between two move events.
 moveGesture(point);endGesture(point);
},{passive:false,capture:true});
document.addEventListener('touchend',event=>{if(!tabGesture?.touch)return;const touch=[...event.changedTouches].find(t=>t.identifier===tabGesture.id);if(touch)endTab(touchPoint(event,touch));},{passive:false});
document.addEventListener('touchcancel',()=>{if(gesture?.touch)cancel();if(tabGesture?.touch)reboundTab();});
document.addEventListener('pointerdown',event=>{
 if(event.pointerType==='touch'&&event.target.closest?.('.set-pad-dock,[data-message-page]'))return;
 beginGesture(event);
},true);
function beginGesture(event){
 if(event.isPrimary===false){reset();return;}
 // A new tap during the keypad's return or exit takes priority over the animation.
 if(settling?.keypad&&event.target.closest?.('.set-pad-dock,input[data-set-field]'))reset();
 if(event.button!==0||gesture||settling)return;
 // A fresh press is intentional, even where the previous drag ended.
 suppressed=null;
 const target=event.target,region=target.closest?.('[data-sheet-drag-region]'),direct=target.closest?.('.workout-collapse,.sheet-grabber');
 const control=target.closest?.('button,a,input,textarea,select,summary,[role=button],[contenteditable=true]');
 const keypad=target.closest?.('.set-pad-dock');
 if(keypad&&target.closest('.execution-pad-list'))return; // The list owns vertical scroll and swipe-back.
 const handle=keypad?.querySelector('.set-pad-grip')||direct||(!control?region?.querySelector('.workout-collapse,.sheet-grabber'):null),row=target.closest?.('[data-swipe-set]');
 if(target.closest?.('.gesture-background,.gesture-background-floating'))return;
 if(opened&&opened!==row)closeRow();
 const message=target.closest?.('#modal-root [data-message-page]');
 if(message&&!direct&&!(message.matches('.settings-page')&&target.closest('[data-sheet-drag-region],[data-reorder-handle]'))&&!target.closest('dialog,input,textarea,select,a,[contenteditable=true],[data-page-swipe="ignore"]')){
  const back=message.querySelector(message.matches('.settings-page')?'[data-action="settings-back"]':'.sheet-grabber');
  if(back){
   gesture={kind:'message',node:message,handle:back,touch:!!event.fromTouch,id:event.pointerId,startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,active:false};
   return;
  }
 }
 if(!handle&&!row){beginTab(event);return;}if(target.matches('input:focus,textarea:focus'))return;
 if(!handle&&document.body.classList.contains('modal-open'))return;
 const node=keypad||handle?.closest('.editor,.sheet,.planner-modal')||row;
 gesture={kind:handle?'sheet':'row',node,handle,keypad,horizontalStrip:!!target.closest?.('.set-pad-effort-strip'),touch:!!event.fromTouch,id:event.pointerId,startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,startOffset:opened===row?-width:0,active:false};
}
document.addEventListener('pointermove',event=>{
 if(!gesture?.touch)moveGesture(event);
},{passive:false});
function moveGesture(event){
 if(tabGesture){if(!tabGesture.touch)moveTab(event);return;}
 const g=gesture;if(!g||g.id!==event.pointerId)return;
 if(!g.node.isConnected){reset();return;}
 g.x=event.clientX;g.y=event.clientY;const dx=g.x-g.startX,dy=g.y-g.startY;
 if(!g.active){
  if(Math.max(Math.abs(dx),Math.abs(dy))<slop)return;
  if(g.kind==='message'){
   if(dx<=Math.abs(dy)*1.3){release(g);return;}
   g.slide=window.WorkoutMotion.slideMessage(g.node,actions.background(g.handle));
  }else if(g.keypad){
   if(g.horizontalStrip&&Math.abs(dx)>Math.abs(dy)){release(g);return;}
   // Allow a thumb to drift sideways before it starts pulling down.
   if(dy<slop||dy<Math.abs(dx)*.7)return;
  }else{
   const intended=g.kind==='row'?Math.abs(dx)>Math.abs(dy)*1.3:dy>Math.abs(dx)*1.3;
   if(!intended||g.kind==='row'&&dx>0&&!g.startOffset){cancel();return;}
  }
  g.active=true;g.node.classList.add('gesture-tracking');
  if(g.kind==='sheet'){window.WorkoutMotion?.cancelDismiss(g.node);for(const a of g.node.getAnimations())a.cancel();prepareLayer(g);}
  if(!g.touch){g.capture=g.kind==='message'?g.node:g.keypad||g.handle||g.node;g.capture.setPointerCapture?.(g.id);}
  if(g.node.contains(document.activeElement))document.activeElement.blur();
 }
 event.preventDefault();
 if(g.kind==='message')g.slide?.move(Math.max(0,Math.min(g.node.offsetWidth,dx)));
 else if(g.kind==='row')reveal(g.node,Math.max(-g.node.clientWidth,Math.min(0,g.startOffset+dx)));
 else moveLayer(g,dy);
}
document.addEventListener('pointerup',event=>{
 if(!gesture?.touch)endGesture(event);
});
function endGesture(event){
 if(tabGesture){if(!tabGesture.touch)endTab(event);return;}
 const g=gesture;if(!g||g.id!==event.pointerId)return;release(g);if(!g.active)return;
 event.preventDefault();suppress(g);
 if(g.kind==='message'){
  if(g.x-g.startX>=Math.min(128,g.node.offsetWidth*.28))void commit(g);else void snapBack(g);
 }else if(g.kind==='row'){
  const offset=Math.max(-g.node.clientWidth,Math.min(0,g.startOffset+g.x-g.startX));
  if(-offset>=deleteThreshold(g.node)&&actions){opened=null;void commit(g);}
  else{const open=offset<=-width/2;reveal(g.node,open?-width:0,true);opened=open?g.node:null;}
 }else{
  const threshold=g.keypad?48:Math.min(120,Math.max(64,g.surface.getBoundingClientRect().height*.18));
  if(g.y-g.startY>=threshold&&actions)void commit(g);else void snapBack(g);
 }
}
document.addEventListener('pointercancel',event=>{if(tabGesture&&!tabGesture.touch&&tabGesture.id===event.pointerId)reboundTab();if(!gesture?.touch&&gesture?.id===event.pointerId)cancel();});
// Ignore loss of the child's implicit touch capture when it transfers to the row.
document.addEventListener('lostpointercapture',event=>{if(tabGesture&&!tabGesture.touch&&tabGesture.id===event.pointerId&&event.target===tabGesture.node)reboundTab();if(gesture?.id===event.pointerId&&event.target===gesture.capture)cancel();});
document.addEventListener('click',event=>{
 if(event.target.closest?.('.gesture-background,.gesture-background-floating')){event.preventDefault();event.stopImmediatePropagation();return;}
 if(event.detail>0&&suppressed&&performance.now()<suppressed.until&&Math.hypot(event.clientX-suppressed.x,event.clientY-suppressed.y)<25){event.preventDefault();event.stopImmediatePropagation();return;}
 if(opened?.contains(event.target)&&!event.target.closest('.set-swipe-delete')){closeRow();event.preventDefault();event.stopImmediatePropagation();}
},true);
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&(gesture||opened||settling||tabGesture||window.WorkoutMotion?.tabBusy())){reset();event.preventDefault();event.stopImmediatePropagation();}},true);
document.addEventListener('scroll',event=>{if(event.target.closest?.('.gesture-background,.gesture-workout-viewport,.tab-pager-page'))return;if(gesture&&!gesture.keypad&&!(gesture.kind==='sheet'&&!gesture.handle.matches('.workout-collapse')&&gesture.node.contains(event.target)))cancel();if(tabGesture&&!tabGesture.vertical&&!window.WorkoutMotion?.tabBusy())reboundTab();closeRow();},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
window.addEventListener('blur',reset);window.addEventListener('resize',reset);
window.WorkoutGestures={busy:()=>!!(gesture||settling||tabGesture),reset,capture,restore,show,configure:value=>{actions=value;}};
})();
