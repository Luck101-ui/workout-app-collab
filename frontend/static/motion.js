/* Brief navigation motion; editing, timers and background sync never replay it. */
(()=>{
'use strict';
const tracks=new Map();
const motionQuery=window.matchMedia?.('(prefers-reduced-motion: reduce)');
let preference='system';
const activeAnimations=new Set();
const pageDuration=300,pageEasing='cubic-bezier(.22,.7,.2,1)';
let pageChange=null;
// Classify the mounted presentation, including tall bottom sheets. Only the
// two explicitly full-screen panels are page destinations in the modal host.
const fullScreenPanel='.sheet:is(.library-destination,.onboarding-preview)';
function popupSurface(){
 return document.querySelector('#modal-root>:not(:has(>'+fullScreenPanel+')), '+
  '#planner-modal-root>*, #app>.active-workout, .set-pad-dock, dialog[open]');
}
function interruptPageForPopup(){
 if(!pageChange)return;
 const popup=popupSurface();
 if(!popup)return;
 // Back from a full-screen preview can uncover its parent sheet. Only the
 // outgoing preview moves; a different popup arriving mid-slide interrupts it.
 if(pageChange.returningPanel&&pageChange.updating&&popup.parentElement.id==='modal-root'){
  pageChange.underlay=popup;
 }else if(popup!==pageChange.underlay)releasePageSnapshot();
}
function changingPage(){return !!pageChange?.updating&&!pageChange.cancelled&&!popupSurface();}
// Capture the visible viewport on either side of the feature-owned navigation.
// Browser snapshots preserve sticky headers, scroll offsets, canvases and focus
// without putting a second copy of the application's controls in the document.
async function navigatePage(direction,change,identity){
 const root=document.documentElement;
 interruptPageForPopup();
 const fromPopup=popupSurface();
 if(reduced()||pageChange?.updating||(fromPopup&&direction<0))return change();
 if(pageChange)releasePageSnapshot();
 const before=identity();
 const returningPanel=direction<0&&!!document.querySelector('#modal-root '+fullScreenPanel);
 const run={transition:null,animation:null,updating:true,cancelled:false,returningPanel,underlay:null};
 pageChange=run;
 const hasFixedBars=()=>!document.querySelector('.modal-backdrop,.planner-modal-overlay,.screen.editor')&&!!document.querySelector('#app>.bottom-nav');
 root.toggleAttribute('data-page-fixed',hasFixedBars());
 root.dataset.pageSlide=direction<0?'back':'forward';
 if(fromPopup)root.dataset.pageUnderlay='old';else delete root.dataset.pageUnderlay;
 const clear=()=>{if(pageChange===run){pageChange=null;delete root.dataset.pageSlide;delete root.dataset.pageUnderlay;root.removeAttribute('data-page-fixed');}};
 if(!document.startViewTransition){
  try{
   const result=await change();
   run.updating=false;
   const node=document.querySelector('#modal-root '+fullScreenPanel)||document.querySelector('#app>.screen');
   if(!run.cancelled&&!popupSurface()&&node?.animate&&before!==identity()&&!reduced()){
    run.animation=animate(node,[{translate:(direction*100)+'vw 0'},{translate:'0 0'}],{duration:pageDuration,easing:pageEasing});
    run.animation.finished.then(clear,clear);
   }
   return result;
  }finally{if(!run.animation)clear();}
 }
 let result;
 try{
  const transition=document.startViewTransition(async()=>{
   result=await change();
   run.updating=false;
   if(!hasFixedBars())root.removeAttribute('data-page-fixed');
   const popup=popupSurface();
   if(run.cancelled||(popup&&popup!==run.underlay)||before===identity()||reduced())run.transition.skipTransition();
   else if(popup)root.dataset.pageUnderlay='new';
  });
  run.transition=transition;
  // A skipped transition still executes its update callback exactly once.
  transition.ready.catch(()=>{});
  transition.finished.then(clear,clear);
  await transition.updateCallbackDone;
  return result;
 }catch(error){clear();throw error;}
}
function releasePageSnapshot(){
 if(!pageChange)return;
 pageChange.cancelled=true;
 pageChange.transition?.skipTransition();
 pageChange.animation?.cancel();
}
const dismissals=new Map();
const sheetDuration=440;
function sheetFrames(distance){
 // Critically damped spring: a brisk rise with a soft landing, without exposing
 // a gap under bottom-docked surfaces. Sample once for compositor playback.
 return Array.from({length:55},(_,i)=>{const t=i/54,decay=(1+24*t*sheetDuration/1000)*Math.exp(-24*t*sheetDuration/1000);return {transform:`translateY(${i===54?0:distance*decay}px)`,offset:t};});
}
// Use the same spring as the keypad. Translate independently of the card's entry transform.
function moveMenu(card,top,opening){
 const previous=parseFloat(getComputedStyle(card).top)+(parseFloat(getComputedStyle(card).translate.split(' ')[1])||0);
 card.style.top=top+'px';
 if(!Number.isFinite(previous)||Math.abs(previous-top)<.5||reduced()||!card.animate)return;
 for(const a of card.getAnimations())if(a.id==='set-menu-shift')a.cancel();
 const delta=previous-top;
 const frames=opening?sheetFrames(delta).map(f=>({translate:'0 '+f.transform.slice(11,-1),offset:f.offset})):[{translate:`0 ${delta}px`},{translate:'0 0'}];
 animate(card,frames,{id:'set-menu-shift',duration:opening?sheetDuration:240,easing:opening?'linear':'cubic-bezier(.4,0,1,1)'});
}
function cancelDismiss(node){const pending=dismissals.get(node);if(!pending)return;dismissals.delete(node);pending.cancelled=true;for(const animation of pending.animations)animation.cancel();}
function sheetBusy(){return dismissals.size>0;}
const reduced=()=>preference==='reduce'||!!motionQuery?.matches;
function applyPreference(){const root=document.documentElement;if(root)root.dataset.reducedMotion=String(reduced());if(reduced()){releasePageSnapshot();for(const animation of activeAnimations)animation.cancel?.();if(tabTransition)finishTab(tabTransition,!!tabTransition.destination);}if(header)scheduleHeader();}
function configure(value){preference=value==='reduce'?'reduce':'system';applyPreference();}
function animate(node,frames,options){const animation=node.animate(frames,options);activeAnimations.add(animation);animation.finished.then(()=>activeAnimations.delete(animation),()=>activeAnimations.delete(animation));return animation;}
// Reserve the rows' final positions. Delayed choices stay out of hit testing
// and keyboard navigation until their individual entrance begins.
function revealChoices(rows){
 if(reduced()||!rows.length||!rows[0].animate)return;
 const step=Math.min(80,640/Math.max(1,rows.length-1));
 const frames=[{opacity:0,visibility:'hidden',translate:'0 5px'},{opacity:1,visibility:'visible',translate:'0 0'}];
 rows.forEach((row,i)=>animate(row,frames,{duration:190,delay:i*step,fill:'backwards',easing:'ease-out'}));
}
// Guide text is already complete and selectable. Animate only the new reading blocks.
function revealGuide(section){
 if(reduced()||!section?.animate)return;
 const blocks=section.querySelectorAll(':scope > :not(ol,[data-guide-actions]), :scope > ol > li, :scope > [data-guide-actions] > :not([data-guide-choices],[data-guide-results]), :scope > [data-guide-actions] > :is([data-guide-choices],[data-guide-results]) > *');
 const stagger=Math.min(55,220/Math.max(1,blocks.length-1));
 blocks.forEach((block,index)=>animate(block,[
  {opacity:0.15,translate:'0 6px'},{opacity:1,translate:'0 0'}
 ],{id:'axo-guide-reveal',duration:260,delay:index*stagger,fill:'backwards',easing:'cubic-bezier(.2,.7,.2,1)'}));
}
const clock=()=>performance.now();
function enter(node,key,channel='screen'){
 if(!node)return;
 interruptPageForPopup();
 if((changingPage()||pageChange?.updating&&pageChange.underlay?.contains(node)) && (channel==='screen'||channel==='sheet')){settle(node,key,channel);return;}
 if(channel==='screen'&&tabTransition){settle(node,key,channel);return;}
 const old=tracks.get(channel),now=clock(),sheet=channel.endsWith('sheet');
 const titleMenu=channel==='quick-card'&&node.classList.contains('title-view-menu');
 const duration=titleMenu?360:sheet?sheetDuration:220;
 const closing=sheet&&dismissals.has(node),held=closing?new DOMMatrix(getComputedStyle(node).transform).m42:null;
 if(closing){cancelDismiss(node);tracks.delete(channel);}
 if(reduced()||typeof node.animate!=='function'){tracks.set(channel,{key,start:now-duration});return;}
 if(!closing&&old?.key===key&&now-old.start>=duration)return;
 const start=!closing&&old?.key===key?old.start:now,progress=Math.min(1,Math.max(0,(now-start)/duration));
 if(titleMenu){
  // Reveal the rows at their final size, with the top edge fixed to the title.
  const radius=getComputedStyle(node).borderTopLeftRadius;
  const frames=[100,0].map(bottom=>({clipPath:`inset(0px 0px ${bottom}% 0px round ${radius})`}));
  const animation=animate(node,frames,{duration,easing:'cubic-bezier(.30,.08,.35,1)',fill:'backwards'});
  animation.currentTime=now-start;
  tracks.set(channel,{key,start,animation,node});return;
 }
 if(sheet){
  // Start below the viewport, including short or desktop-centred sheets.
  // Replaced markup continues the original easing timeline; it never reopens.
  const distance=closing?held:old?.key===key?old.distance:Math.max(node.offsetHeight,window.innerHeight-node.getBoundingClientRect().top);
  old?.animation?.cancel();
  const animation=animate(node,sheetFrames(distance),{duration,easing:'linear',fill:'backwards'});
  animation.currentTime=now-start;
  tracks.set(channel,{key,start,distance,animation,node});return;
 }
 tracks.set(channel,{key,start});
 const distance=12*(1-progress),opacity=.3+.7*progress;
 animate(node,[{opacity,transform:`translateY(${distance}px)`},{opacity:1,transform:'translateY(0)'}],{duration:duration*(1-progress),easing:'cubic-bezier(.2,.7,.2,1)'});
}
function settle(node,key,channel='screen'){tracks.set(channel,{key,start:clock()-1000});}
// Message pages share one sheet. Only its heading, scroll area and footer move.
// A clipped, inert copy keeps the other page visible without moving the grabber,
// duplicating live controls in the modal root or intercepting the next tap.
let messageSlide=null;
function cancelMessageSlide(){messageSlide?.cancel();}
function slideMessage(panel,snapshot,direction=0){
 cancelMessageSlide();
 const source=snapshot?.content.querySelector('.sheet');
 if(!panel||!source||reduced()||!panel.animate)return;
 const box=panel.getBoundingClientRect(),width=box.width;
 const frame=document.createElement('div'),copy=source.cloneNode(true);
 frame.className='message-slide-copy';frame.inert=true;frame.setAttribute('aria-hidden','true');
 Object.assign(frame.style,{top:box.top+'px',left:box.left+'px',width:width+'px',height:box.height+'px',borderRadius:getComputedStyle(panel).borderRadius});
 for(const node of copy.querySelectorAll('dialog'))node.remove();
 // Keep the help marker so the shared header observer does not add a second icon.
 for(const node of copy.querySelectorAll('[data-action]'))node.removeAttribute('data-action');
 for(const node of copy.querySelectorAll('[id],[data-focus],[autofocus]')){
  for(const name of ['id','data-focus','autofocus'])node.removeAttribute(name);
 }
 frame.append(copy);document.body.append(frame);
 copy.querySelector('.sheet-content').scrollTop=snapshot.sheetScroll;
 const parts=[...panel.querySelectorAll(':scope>.sheet-drag-region>.sheet-heading,:scope>.sheet-content,:scope>.sheet-footer')];
 const animations=[];
 // A drag starts with the live page in place and its parent to the left.
 const gap=direction===-1?width:-width;
 let offset=direction*width;
 function move(distance){
  offset=distance;
  for(const node of parts)node.style.translate=distance+'px 0';
  copy.style.translate=(distance+gap)+'px 0';
 }
 function cancel(){
  if(messageSlide!==slide)return;
  messageSlide=null;
  for(const a of animations)a.cancel();
  for(const node of parts)node.style.removeProperty('translate');
  frame.remove();
 }
 async function finish(destination){
  const duration=pageDuration*Math.min(1,Math.abs(destination-offset)/width);
  if(duration>0&&!reduced()){
   for(const node of [...parts,copy]){
    const end=destination+(node===copy?gap:0);
    animations.push(animate(node,[{translate:node.style.translate},{translate:end+'px 0'}],
     {id:'message-slide',duration,easing:pageEasing,fill:'both'}));
   }
   try{await animations[0].finished;}catch{cancel();return false;}
  }
  if(messageSlide!==slide)return false;
  cancel();return true;
 }
 const slide={move,cancel,finish};messageSlide=slide;
 move(offset);
 if(direction)void finish(0);
 return slide;
}
function insert(node){
 if(!node||reduced()||typeof node.animate!=='function')return;
 const style=getComputedStyle(node),height=node.getBoundingClientRect().height;
 animate(node,[{height:'0px',minHeight:'0px',paddingTop:'0px',paddingBottom:'0px',borderTopWidth:'0px',borderBottomWidth:'0px',opacity:0,overflow:'hidden'},
  {height:height+'px',minHeight:'0px',paddingTop:style.paddingTop,paddingBottom:style.paddingBottom,borderTopWidth:style.borderTopWidth,borderBottomWidth:style.borderBottomWidth,opacity:1,overflow:'hidden'}],
  {delay:140,duration:360,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'});
}
// Reveal the saved destination without a layout-collapse animation or overshoot.
function revealWidget(node){
 if(!node?.isConnected)return;
 if(!node.matches('button,input,select,textarea,a[href]'))node.tabIndex=-1;
 node.focus({preventScroll:true});
 node.scrollIntoView({block:'center',inline:'nearest',behavior:reduced()?'instant':'smooth'});
 node.classList.add('is-new-widget');
 setTimeout(()=>node.classList.remove('is-new-widget'),1400);
}
function reset(channel){const old=tracks.get(channel);old?.animation?.cancel();cancelDismiss(old?.node);tracks.delete(channel);}
// A single compositor rail keeps the two live pages exactly one viewport apart.
// The outgoing DOM is retained, including its scroll position and live canvases.
let tabTransition=null;
function tabBusy(){return !!tabTransition;}
function tabState(){const t=tabTransition;return t?{key:t.key,direction:t.direction,progress:tabProgress(t),boundary:t.boundary,navigation:t.navigation}:null;}
// Finger movement already has a precise progress value; only an interrupted
// compositor animation needs a transform read.
function tabProgress(t){return t.animation?Math.max(0,Math.min(1,-new DOMMatrix(getComputedStyle(t.rail).transform).m41/t.direction/t.width)):t.progress;}
function tabClip(t,progress,incoming){const amount=(incoming?1-progress:progress)*100,left=(incoming?t.direction<0:t.direction>0)?amount:0,right=(incoming?t.direction>0:t.direction<0)?amount:0;return `inset(0px ${right}% 0px ${left}%)`;}
// Lift the action row out of the moving rail. The common Profile control
// survives the handoff; Social section titles remain in their separate page row.
function prepareTabToolbar(t,layers){
 const bars=[t.outgoing,t.incoming].map(page=>page.querySelector(':scope>.page-top:not(.is-editing)'));
 const common=bar=>bar?.querySelector(':scope>.header-leading')&&bar.querySelector(':scope>.header-actions [data-action="profile-open"]');
 if(!common(bars[0])||!t.boundary&&!common(bars[1]))return;
 const box=bars[0].getBoundingClientRect(),bottom=t.navigation==='social'?box.bottom:bars[0].querySelector('.social-title-area')?.getBoundingClientRect().top??box.bottom;
 const host=document.createElement('div');host.className='page-top tab-toolbar';host.style.containerType='inline-size';host.inert=true;host.setAttribute('aria-hidden','true');
 Object.assign(host.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:(bottom-box.top)+'px'});
 if(t.navigation==='social'){const style=getComputedStyle(bars[0]);host.style.paddingLeft=style.paddingLeft;host.style.paddingRight=style.paddingRight;}
 const slots=[],contexts=[];
 for(const [index,bar] of bars.entries()){
  if(!bar||index&&t.boundary)continue;
  // Keep the page's header-dependent spacing while its real controls are
  // temporarily hosted outside the page. Empty placeholders cannot match :has().
  bar.classList.add('tab-toolbar-source');
  const offset=layers[index].getBoundingClientRect().left;
  for(const node of bar.querySelectorAll(':scope>.header-leading,:scope>.header-actions,:scope>.page-title'+(t.navigation==='social'?',:scope>.social-title-area':''))){
   const rect=node.getBoundingClientRect(),style=getComputedStyle(node),titleOpacity=style.opacity,titleShift=style.getPropertyValue('--header-title-shift'),placeholder=node.cloneNode(false);
   placeholder.removeAttribute('id');placeholder.setAttribute('aria-hidden','true');placeholder.inert=true;
   placeholder.style.visibility='hidden';placeholder.style.height=rect.height+'px';
   node.replaceWith(placeholder);
   const actions=node.classList.contains('header-actions'),fixed=actions||t.navigation==='social'&&node.classList.contains('social-title-area'),slot={node,placeholder,actions,incoming:!!index};slots.push(slot);
   // Only one copy of the common actions is painted, with no opacity animation.
   if(index&&fixed)continue;
   const frame=document.createElement('div');frame.className='tab-toolbar-slot';
   Object.assign(frame.style,{left:(rect.left-offset-box.left)+'px',top:(rect.top-box.top)+'px',width:rect.width+'px',height:rect.height+'px'});
   frame.style.setProperty('--header-title-opacity',titleOpacity);frame.style.setProperty('--header-title-shift',titleShift||'0px');
   frame.append(node);host.append(frame);slot.frame=frame;
   if(!fixed)contexts.push(slot);
  }
 }
 t.viewport.append(host);t.toolbar={host,slots,contexts,animations:[]};
}
function toolbarOpacity(t,progress,slot){
 if(t.boundary)return 1;
 const anchor=t.toolbar.anchor;
 if(anchor!==undefined){
  const forward=progress>=anchor,remaining=forward?1-anchor:anchor,amount=remaining?Math.min(1,Math.abs(progress-anchor)/remaining):0,target=Number(slot.incoming===forward);
  return slot.heldOpacity+(target-slot.heldOpacity)*amount;
 }
 return slot.incoming?Math.max(0,2*progress-1):Math.max(0,1-2*progress);
}
function holdTabToolbar(t,progress){
 if(!t.toolbar)return;
 // Capture the visible fade before cancelling its clock. A finger can catch the
 // page after the shorter toolbar fade has already finished, then reverse it.
 t.toolbar.anchor=progress;
 for(const slot of t.toolbar.contexts)slot.heldOpacity=Number(getComputedStyle(slot.frame).opacity);
}
function paintTabToolbar(t){for(const slot of t.toolbar?.contexts||[])slot.frame.style.opacity=toolbarOpacity(t,t.progress,slot);}
function stopTabToolbar(t){for(const animation of t.toolbar?.animations||[])animation.cancel();if(t.toolbar)t.toolbar.animations=[];}
function finishTabToolbar(t,commit){
 const toolbar=t.toolbar;if(!toolbar)return;
 stopTabToolbar(t);
 for(const slot of toolbar.slots)slot.placeholder.replaceWith(slot.node);
 for(const page of [t.outgoing,t.incoming])page.querySelector(':scope>.page-top')?.classList.remove('tab-toolbar-source');
 if(commit){
  const outgoing=toolbar.slots.find(slot=>slot.actions&&!slot.incoming),incoming=toolbar.slots.find(slot=>slot.actions&&slot.incoming);
  if(outgoing&&incoming)incoming.node.replaceWith(outgoing.node);
 }
 toolbar.host.remove();
}
function paintTab(t){
 t.frame=0;t.rail.style.transform=`translate3d(${-t.direction*t.width*t.progress}px,0,0)`;
 for(const item of t.highlights)for(const node of item.nodes)node.style.clipPath=tabClip(t,t.progress,item.incoming);
 paintTabToolbar(t);
}
function stopTabAnimations(t){t.animation?.cancel();t.animation=null;for(const animation of t.colorAnimations)animation.cancel();t.colorAnimations=[];stopTabToolbar(t);}
function holdTab(){
 const t=tabTransition;if(!t)return null;
 const progress=tabProgress(t);holdTabToolbar(t,progress);t.run++;stopTabAnimations(t);cancelAnimationFrame(t.frame);
 t.progress=progress;paintTab(t);
 return {key:t.key,direction:t.direction,progress,boundary:t.boundary};
}
function moveTab(progress){const t=tabTransition;if(!t)return;t.progress=Math.max(0,Math.min(1,progress));if(!t.frame)t.frame=requestAnimationFrame(()=>{if(tabTransition===t)paintTab(t);});}
function clearTabHighlights(t){
 for(const item of t.highlights){item.button.removeAttribute('data-tab-highlight');for(const node of item.nodes)node.style.removeProperty('clip-path');}
 t.nav?.classList.remove('is-paging');
}
function finishTab(t,commit){
 if(tabTransition!==t)return;
 commit=commit&&!t.boundary;tabTransition=null;t.run++;cancelAnimationFrame(t.frame);stopTabAnimations(t);
 finishTabToolbar(t,commit);
 const node=commit?t.incoming:t.outgoing;
 node.inert=false;node.removeAttribute('aria-hidden');
 t.placeholder.replaceWith(node);t.viewport.remove();
 window.scrollTo({top:commit?t.destinationScroll:t.scroll,behavior:'instant'});
 // Keep the destination fully highlighted until its owner commits selection.
 if(commit)t.commit(node,t.outgoing);else bindHeader(node.querySelector(':scope>.page-top'));
 clearTabHighlights(t);t.finished?.();
}
function cancelTab(){if(tabTransition)finishTab(tabTransition,false);}
// An explicit destination takes priority over decorative settling. Finish the
// already-approved handoff synchronously before starting the new tap's slide.
function completeTab(){if(tabTransition)finishTab(tabTransition,!!tabTransition.destination);}
function beginTab({key,node,direction,boundary=false,tabKey=key,navigation='tab',destinationScroll=0,prepare,commit,finished}){
 if(tabTransition?.key===key)return holdTab();
 cancelTab();
 const outgoing=document.querySelector('#app>.screen');if(!outgoing)return null;
 for(const animation of outgoing.getAnimations())animation.cancel();
 const scroll=window.scrollY,placeholder=document.createElement('div');
 placeholder.style.height=outgoing.getBoundingClientRect().height+'px';
 outgoing.replaceWith(placeholder);
 const viewport=document.createElement('div');viewport.className='tab-pager';viewport.dataset.navigation=navigation;viewport.setAttribute('aria-hidden','true');
 const rail=document.createElement('div');rail.className='tab-pager-rail';viewport.append(rail);
 const layers=[outgoing,node].map((page,index)=>{
  const layer=document.createElement('div');layer.className='tab-pager-page';layer.dataset.tabPage=index?'incoming':'outgoing';
  layer.style.left=(index*direction*100)+'%';page.inert=true;layer.append(page);rail.append(layer);return layer;
 });
 document.querySelector('#app').append(viewport);layers[0].scrollTop=scroll;
 const title=node.querySelector('.page-title-large');if(title)title.style.opacity='1';
 const nav=document.querySelector('#app>.bottom-nav'),highlights=[];
 for(const button of navigation==='tab'?(nav?.querySelectorAll('[data-tab]')||[]):[]){const incoming=!boundary&&button.dataset.tab===tabKey;if(incoming||button.getAttribute('aria-current')==='page'){button.dataset.tabHighlight='';highlights.push({button,incoming,nodes:[...button.querySelectorAll('.nav-highlight>*')]});}}
 const t=tabTransition={key,boundary,navigation,destinationScroll,outgoing,incoming:node,placeholder,viewport,rail,nav,highlights,colorAnimations:[],width:innerWidth,scroll,direction,progress:0,run:0,frame:0,commit,finished};
 if(navigation==='tab'||navigation==='social')prepareTabToolbar(t,layers);
 // Paint the rail and highlight together, then keep each input frame write-only.
 paintTab(t);if(navigation==='tab')nav?.classList.add('is-paging');
 headerObserver?.disconnect();cancelAnimationFrame(headerFrame);headerFrame=0;
 try{prepare?.(node);layers[1].scrollTop=destinationScroll;if(navigation==='profile')bindHeader(node.querySelector(':scope>.page-top'),true);}catch(error){cancelTab();throw error;}
 return {key,direction,progress:0,boundary};
}
// Critically damped spring, sampled once for compositor playback. The release
// velocity is in px/ms; position and speed remain continuous at finger lift.
function tabSpring(start,target,velocity,width){
 const omega=28,displacement=start-target;
 let speed=Math.max(-3.2,Math.min(3.2,Number(velocity)||0))*1000/width;
 if((target-start)*speed>0)speed=Math.sign(speed)*Math.min(Math.abs(speed),omega*Math.abs(displacement));
 const frames=[];let seconds=0;
 for(let i=0;i<=72;i++){
  seconds=i/120;const decay=Math.exp(-omega*seconds),b=speed+omega*displacement;
  const progress=target+(displacement+b*seconds)*decay;
  frames.push({progress:Math.max(0,Math.min(1,progress)),time:seconds});
  if(i>0&&Math.abs(progress-target)*width<.2&&Math.abs((speed-omega*b*seconds)*decay)*width<6)break;
 }
 frames[frames.length-1].progress=target;
 return {duration:seconds*1000,frames:frames.map(f=>({progress:f.progress,offset:f.time/seconds}))};
}
async function endTab(commit,velocity=0,{tap=false}={}){
 const t=tabTransition;if(!t)return;
 commit=commit&&!t.boundary;
 // Repeated taps/releases must not restart the clock or remove its momentum.
 if(t.animation&&t.destination===commit){try{await t.animation.finished;}catch{}return;}
 t.destination=commit;const start=tabProgress(t),target=commit?1:0,run=++t.run;holdTabToolbar(t,start);cancelAnimationFrame(t.frame);stopTabAnimations(t);
 t.progress=start;paintTab(t);
 const distance=Math.abs(target-start);
 if(!reduced()&&distance>.001){
  // Taps have a brief response; finger releases retain their velocity spring.
  const push=tap||t.navigation==='profile',spring=push?{duration:(tap?180:pageDuration)*distance,frames:[{progress:start,offset:0},{progress:target,offset:1}]}:tabSpring(start,target,velocity,t.width),options={duration:spring.duration,easing:push?pageEasing:'linear',fill:'both'},startTime=document.timeline.currentTime;
  t.animation=animate(t.rail,spring.frames.map(f=>({transform:`translate3d(${-t.direction*t.width*f.progress}px,0,0)`,offset:f.offset})),options);t.animation.startTime=startTime;
  // A brief fade for contextual controls, independent of the longer page slide.
  for(const slot of t.toolbar?.contexts||[]){
   const from=toolbarOpacity(t,start,slot),to=t.boundary?1:Number(slot.incoming===commit);
   const frames=from&&to? [{opacity:from},{opacity:to}]:from? [{opacity:from},{opacity:0,offset:.5},{opacity:0}]:[{opacity:0},{opacity:0,offset:.5},{opacity:to}];
   const animation=animate(slot.frame,frames,{duration:150,easing:'ease-out',fill:'both'});animation.startTime=startTime;t.toolbar.animations.push(animation);
  }
  for(const item of t.highlights)for(const node of item.nodes){const a=animate(node,spring.frames.map(f=>({clipPath:tabClip(t,f.progress,item.incoming),offset:f.offset})),options);a.startTime=startTime;t.colorAnimations.push(a);}
  try{await t.animation.finished;}catch{return;}
 }
 if(tabTransition===t&&t.run===run)finishTab(t,commit);
}
window.addEventListener('resize',cancelTab,{passive:true});
window.addEventListener('visibilitychange',()=>{if(document.hidden)cancelTab();});
// Animate only the current header. Never clone a screen or blend two titles.
let dashboardTransition=null;
function cancelDashboardEdit(){
 const current=dashboardTransition;dashboardTransition=null;if(!current)return;
 current.forEach(animation=>animation.cancel());
}
function dashboardEdit(change){
 const pill=document.querySelector('#app .training-start-pill'),oldPill=pill?.getBoundingClientRect();
 cancelDashboardEdit();change();
 if(reduced())return;
 const animations=[];dashboardTransition=animations;
 const run=(node,frames,duration=160)=>{if(node&&typeof node.animate==='function')animations.push(animate(node,frames,{duration,easing:'cubic-bezier(.22,.7,.2,1)'}));};
 // Keep the sticky bar and its opaque background out of opacity animations.
 for(const node of document.querySelectorAll('#app .training-toolbar .header-actions,#app .training-title'))run(node,[{opacity:.35},{opacity:1}]);
 const nextPill=document.querySelector('#app .training-start-pill'),rect=nextPill?.getBoundingClientRect();
 if(oldPill&&rect)run(nextPill,[{transform:`translate(${oldPill.left-rect.left}px,${oldPill.top-rect.top}px)`},{transform:'translate(0,0)'}],200);
 // The toolbar background stays opaque, preventing the widget title showing through it.
 for(const node of document.querySelectorAll('#app .dashboard-inline-controls button,#app .training-title-actions [data-operation=remove]'))run(node,[{opacity:.4},{opacity:1}]);
 Promise.allSettled(animations.map(a=>a.finished)).then(()=>{if(dashboardTransition===animations)cancelDashboardEdit();});
}
window.addEventListener('resize',cancelDashboardEdit,{passive:true});
window.addEventListener('scroll',cancelDashboardEdit,{passive:true});
async function dismiss(node,commit){
 const surface=node?.matches?.('.sheet,.planner-modal,.active-workout,.set-pad-dock')?node:node?.querySelector?.('.sheet,.planner-modal');
 if(surface){
  // One owner per surface. An interrupted exit must never close a replacement.
  if(dismissals.has(surface))return;
  if(reduced()||typeof surface.animate!=='function'){commit();return;}
  const from=getComputedStyle(surface).transform,y=new DOMMatrix(from).m42;
  const distance=Math.max(surface.offsetHeight,window.innerHeight-surface.getBoundingClientRect().top+y)+2;
  for(const animation of surface.getAnimations())animation.cancel();
  const pending={animations:[],cancelled:false};dismissals.set(surface,pending);
  pending.animations.push(animate(surface,[{transform:from==='none'?'translateY(0)':from},{transform:`translateY(${distance}px)`}],{duration:240,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'}));
  const shade=surface.classList?.contains('active-workout')?document.querySelector('.workout-scrim'):surface!==node?node:null;
  if(shade)pending.animations.push(animate(shade,[{backgroundColor:getComputedStyle(shade).backgroundColor},{backgroundColor:'transparent'}],{duration:240,easing:'ease-in',fill:'forwards'}));
  try{await pending.animations[0].finished;}catch{}
  const complete=!pending.cancelled&&surface.isConnected;
  if(dismissals.get(surface)===pending)dismissals.delete(surface);
  if(complete)commit();
  for(const animation of pending.animations)animation.cancel();
  return;
 }
 if(!node||reduced()||typeof node.animate!=='function'){commit();return;}
 try{await animate(node,[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(6px)'}],{duration:120,easing:'ease-in',fill:'forwards'}).finished;}catch{}
 commit();
}
// Snap at the heading midpoint, before its text disappears behind the bar.
let header=null,headerFrame=0,headerObserver=null;
const unit=value=>Math.max(0,Math.min(1,value));
function updateHeader(force=false){
 if(tabTransition&&!force)return;
 if(!header?.bar.isConnected||!header.title.isConnected)return;
 const {bar,title}=header,barBox=bar.getBoundingClientRect(),titleBox=title.getBoundingClientRect();
 const progress=unit((barBox.bottom-titleBox.top)/Math.max(1,titleBox.height));
 const compact=progress>=.5?1:0;
 bar.style.setProperty('--header-title-opacity',compact.toFixed(4));
 bar.style.setProperty('--header-title-shift','0px');
 bar.style.setProperty('--header-divider-opacity',String(compact));
 title.style.opacity=String(1-compact);
 bar.dataset.headerState=compact?'pinned':progress<=0?'expanded':'collapsing';
 // Switchable main titles expose one accessible trigger through the handoff.
 const small=bar.querySelector('[data-training-trigger="compact"],[data-exercises-trigger="compact"]'),large=title.querySelector('[data-training-trigger="large"],[data-exercises-trigger="large"]');
 if(small&&large){
  const pinned=compact>=.5,next=pinned?'compact':'large';
  if(bar.dataset.trainingTitle!==next){
   const focused=document.activeElement===small||document.activeElement===large;
   for(const [trigger,on] of [[small,pinned],[large,!pinned]]){trigger.tabIndex=on?0:-1;trigger.parentElement.inert=!on;trigger.parentElement.setAttribute('aria-hidden',String(!on));}
   bar.dataset.trainingTitle=next;if(focused)(pinned?small:large).focus({preventScroll:true});
  }
 }
 window.WorkoutGroupsUI?.syncHeader?.(bar,compact);
}
function scheduleHeader(){if(!headerFrame)headerFrame=requestAnimationFrame(()=>{headerFrame=0;updateHeader();});}
function bindHeader(bar,force=false){
 headerObserver?.disconnect();headerObserver=null;
 const title=bar?.nextElementSibling?.querySelector('.page-title-large');
 header=bar&&title?{bar,title}:null;
 if(!header)return;
 // Set immediately for restored scroll positions, then recheck after navigation/scroll settles.
 updateHeader(force);scheduleHeader();
 if(typeof ResizeObserver!=='undefined'){headerObserver=new ResizeObserver(scheduleHeader);headerObserver.observe(bar);headerObserver.observe(title);}
}
window.addEventListener('scroll',scheduleHeader,{passive:true});
window.addEventListener('resize',scheduleHeader,{passive:true});
window.addEventListener('pageshow',scheduleHeader);
window.visualViewport?.addEventListener('resize',scheduleHeader,{passive:true});
motionQuery?.addEventListener?.('change',applyPreference);
document.fonts?.ready.then(scheduleHeader);
try{configure(JSON.parse(localStorage.getItem('workout.settings')||'{}').motion);}catch{configure('system');}
window.WorkoutMotion=Object.freeze({revealGuide,revealChoices,slideMessage,cancelMessageSlide,changingPage,interruptPageForPopup,navigatePage,releasePageSnapshot,enter,moveMenu,settle,insert,revealWidget,reset,dismiss,cancelDismiss,sheetBusy,bindHeader,configure,reduced,beginTab,moveTab,endTab,holdTab,tabState,tabBusy,cancelTab,completeTab,dashboardEdit,cancelDashboardEdit});
})();
