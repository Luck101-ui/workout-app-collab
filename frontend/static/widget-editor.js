/* Shared Dashboard/Profile/Analytics arrangement UI. Owners supply layout, storage and content. */
(()=>{'use strict';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const headingSelector='.analytics-widget-unit>header,.focus-heading,.basic-card>header,.basic-card>h3,.profile-month,.dashboard-template-chooser>header,.needs-heading,.goals-dashboard>.groups-heading,.anatomy-menu';
const headingTitle=head=>head.matches('h2,h3')?head:head.querySelector(':scope>h2,:scope>h3,:scope>.text-button');
function controls(unit,units,actions){const i=units.indexOf(unit);return `<div class="dashboard-inline-controls" role="group" aria-label="Arrange ${esc(unit.name)}, ${i+1} of ${units.length}">${actions.handle(unit)}${actions.move(unit,-1,i===0)}${actions.move(unit,1,i===units.length-1)}${actions.remove(unit)}</div>${actions.resize?.(unit)||''}`;}
function clear(card){
 for(const node of card.querySelectorAll('[data-dashboard-corner-hidden]')){node.inert=node.dataset.dashboardCornerHidden==='true';delete node.dataset.dashboardCornerHidden;}
 for(const node of card.querySelectorAll('.dashboard-arrange-heading,.dashboard-arrange-title')){node.classList.remove('dashboard-arrange-heading','dashboard-arrange-title');node.style.removeProperty('--dashboard-heading-height');node.style.removeProperty('--dashboard-title-width');}
}
function pin(card,selector=headingSelector){
 pinResize(card);card?.classList.remove('widget-editable');
 const controls=card?.querySelector(':scope>.dashboard-inline-controls');if(!controls){if(card){clear(card);wiggleObserver?.unobserve(card);card.classList.remove('widget-wiggle-visible');}return;}
 clear(card);
 const headings=[...card.querySelectorAll(selector)],topRow=Math.min(...headings.map(head=>head.getBoundingClientRect().top));
 const heading=headings.filter(head=>head.getBoundingClientRect().top<topRow+32).sort((a,b)=>b.getBoundingClientRect().right-a.getBoundingClientRect().right)[0];
 for(const head of headings){const actions=head.matches('.anatomy-menu')?[head]:head.matches('h2,h3')?[]:[...head.children].filter(node=>node!==headingTitle(head));for(const node of actions)if(!node.hasAttribute('data-dashboard-corner-hidden')){node.dataset.dashboardCornerHidden=String(node.inert);node.inert=true;}}
 const box=card.getBoundingClientRect(),rect=heading?.getBoundingClientRect();
 controls.style.top=Math.max(card.scrollTop+8,rect?rect.top-box.top+card.scrollTop+(rect.height-44)/2-card.clientTop:8)+'px';
 if(heading&&!heading.matches('.anatomy-menu')){heading.style.setProperty('--dashboard-heading-height',rect.height+'px');heading.classList.add('dashboard-arrange-heading');const title=headingTitle(heading);if(title){title.style.setProperty('--dashboard-title-width',Math.max(0,controls.getBoundingClientRect().left-title.getBoundingClientRect().left-4)+'px');title.classList.add('dashboard-arrange-title');}}
 card.classList.add('widget-editable');if(wiggleObserver)wiggleObserver.observe(card);else card.classList.add('widget-wiggle-visible');
}
// Intersection callbacks stop offscreen cards without a per-frame JavaScript loop.
const wiggleObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries){if(!target.isConnected){wiggleObserver.unobserve(target);continue;}target.classList.toggle('widget-wiggle-visible',isIntersecting);}
}):null;
document.addEventListener('visibilitychange',()=>{document.documentElement.dataset.widgetMotionHidden=String(document.hidden);});
function arrange({root,grid,editing,owner,units,cardSelector,idAttribute,markup,headings}){
 root.classList.toggle('is-editing',editing);if(editing)grid.dataset.reorderList=owner;else delete grid.dataset.reorderList;
 for(const card of grid.querySelectorAll(cardSelector)){
  wiggleObserver?.unobserve(card);card.classList.remove('widget-editable','widget-wiggle-visible');
  card.querySelector(':scope>.dashboard-inline-controls')?.remove();card.querySelector(':scope>.widget-resize-handle')?.remove();
  if(editing){const id=card.getAttribute(idAttribute),unit=units.find(u=>u.id===id);card.dataset.reorderKey=id;if(unit)card.insertAdjacentHTML('afterbegin',markup(unit,units));pin(card,headings);}
  else{delete card.dataset.reorderKey;clear(card);}
 }
}
function resizeButton(unit,owner,active=true){
 if(window.WorkoutDashboard.allowedSizes(unit.id).length<2||unit.placement==='header')return '';
 const preview=owner==='preview',action=preview?'preview-resize':owner==='profile'?'profile-widget-resize':'widget-resize';
 return window.WorkoutUI.button({action,className:'widget-resize-handle',
  html:`<svg viewBox="0 0 44 44" width="44" height="44" fill="none" aria-hidden="true"><path d="M35 15a20 20 0 0 1-20 20"/></svg><span class="widget-resize-preview" aria-hidden="true">${preview?esc(unit.size[0].toUpperCase()+unit.size.slice(1)):''}</span>`,
  attributes:`data-size-owner="${owner}" data-widget="${esc(unit.id)}" data-page-swipe="ignore" aria-label="Resize ${esc(unit.name)}${preview?' preview, '+unit.size:''}" ${preview?`aria-expanded="false" tabindex="${active?0:-1}"`: ''} aria-description="Drag the corner up or down. Or activate to choose an available size." title="Drag to resize; tap for sizes"`});
}
// Owners keep persistence transactional. The gesture only changes temporary geometry.
const resizeOwners=new Map();let resizeGesture=null,resizeFrame=0,suppressedResize=null;
const resizeCards=new Set(),cornerObserver=new ResizeObserver(entries=>{for(const {target} of entries)pinResize(target);});
function pinResize(card){if(card?.hasAttribute('data-widget-preview-stage'))return;const handle=card?.querySelector(':scope>.widget-resize-handle');if(handle){if(!resizeCards.has(card)){resizeCards.add(card);cornerObserver.observe(card);}handle.style.top=(card.scrollTop+card.clientHeight-44)+'px';}else if(resizeCards.delete(card))cornerObserver.unobserve(card);}
function scrollParent(card){for(let p=card.parentElement;p;p=p.parentElement)if(/auto|scroll/.test(getComputedStyle(p).overflowY)&&p.scrollHeight>p.clientHeight+1)return p;return document.scrollingElement;}
// The outline is a proximity hint only; the finger controls the height until release.
const resizeProximity=12;
function resizeHeights(card){const D=window.WorkoutDashboard,style=getComputedStyle(card);return Object.fromEntries(D.sizeNames.map(size=>[size,parseFloat(style.getPropertyValue('--resize-'+size+'-height'))||parseFloat(style.getPropertyValue('--dashboard-'+size+'-height'))||D.sizeHeights[size]]));}
function resizeTarget(height,heights,sizes){return sizes.reduce((best,size)=>Math.abs(heights[size]-height)<Math.abs(heights[best]-height)?size:best,sizes[0]);}
const snapDuration=200,settlements=new Map();
const reducedResize=()=>window.WorkoutMotion?.reduced()??!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function snapAnimation(card,from,to){
 if(reducedResize()||Math.abs(to-from)<1||typeof card.animate!=='function')return null;
 const over=to+Math.sign(to-from)*Math.min(5,Math.abs(to-from)*.035),frame=height=>({height:height+'px',maxHeight:height+'px'});
 const animation=card.animate([frame(from),{...frame(over),offset:.72},frame(to)],{duration:snapDuration,easing:'cubic-bezier(.2,.7,.2,1)'});animation.finished.catch(()=>{});return animation;
}
function clearSettlement(card){const s=settlements.get(card);if(!s)return;settlements.delete(card);cancelAnimationFrame(s.frame);s.animation?.cancel();card.classList.remove('is-resize-settling');card.removeAttribute('data-resize-landing');card.style.overflowAnchor=s.anchor;pinResize(card);}
function settleResize(handle,size,from,dragged=false){
 const card=handle?.parentElement;if(!card?.isConnected)return;clearSettlement(card);
 const s={anchor:card.style.overflowAnchor,animation:snapAnimation(card,from,resizeHeights(card)[size]),until:performance.now()+420,frame:0};settlements.set(card,s);card.style.overflowAnchor='none';card.classList.add('is-resize-settling');handle.querySelector('.widget-resize-preview').textContent=size[0].toUpperCase()+size.slice(1);
 const tick=()=>{
  if(!handle.isConnected||performance.now()>=s.until){clearSettlement(card);return;}
  if(reducedResize())s.animation?.cancel();
  card.toggleAttribute('data-resize-landing',dragged&&s.animation?.playState==='running');
  pinResize(card);s.frame=requestAnimationFrame(tick);
 };
 tick();
}
function cleanupResize(){
 const g=resizeGesture;if(!g)return null;resizeGesture=null;cancelAnimationFrame(resizeFrame);
 g.card.style.height=g.styles.height;g.card.style.maxHeight=g.styles.maxHeight;g.card.style.overflowAnchor=g.styles.overflowAnchor;g.scroll.style.overflowAnchor=g.scrollAnchor;
 g.card.classList.remove('is-resizing','is-resize-near');g.card.scrollTop=g.cardScroll;pinResize(g.card);
 if(g.handle.hasPointerCapture(g.id))g.handle.releasePointerCapture(g.id);
 return g;
}
function cancelResize(){const g=cleanupResize();if(g?.active)suppressedResize={until:performance.now()+600,x:g.x,y:g.y};}
function paintResize(g){
 const heights=g.heights,height=Math.max(heights[g.sizes[0]],Math.min(heights[g.sizes.at(-1)],g.height+g.y-g.startY+g.scroll.scrollTop-g.startScroll));
 g.size=resizeTarget(height,heights,g.sizes);g.previewHeight=height;g.card.style.height=height+'px';g.card.style.maxHeight=height+'px';
 const label=g.size[0].toUpperCase()+g.size.slice(1),preview=g.handle.querySelector('.widget-resize-preview');if(preview.textContent!==label)preview.textContent=label;
 g.card.classList.add('is-resizing');g.card.classList.toggle('is-resize-near',Math.abs(height-heights[g.size])<=resizeProximity);pinResize(g.card);
}
function resizeTick(){
 const g=resizeGesture;if(!g?.active)return;
 if(!g.handle.isConnected){cancelResize();return;}
 const clip=g.scroll===document.scrollingElement?{top:0,bottom:innerHeight-(document.querySelector('.bottom-nav')?.getBoundingClientRect().height||0)}:g.scroll.getBoundingClientRect();
 const direction=g.y<clip.top+48?-1:g.y>clip.bottom-48?1:0;
 const heights=g.heights;if(direction&&((direction>0&&g.previewHeight<heights[g.sizes.at(-1)])||(direction<0&&g.previewHeight>heights[g.sizes[0]])))g.scroll.scrollTop+=direction*8;
 paintResize(g);resizeFrame=requestAnimationFrame(resizeTick);
}
function saveResize(g,size,from=g.handle.parentElement.getBoundingClientRect().height){try{g.owner.write(g.snapshot,size);const handle=document.querySelector(`.widget-resize-handle[data-size-owner="${g.handle.dataset.sizeOwner}"][data-widget="${g.handle.dataset.widget}"]`);settleResize(handle,size,from,g.active);handle?.focus({preventScroll:true});g.owner.announce('Widget resized');}catch(error){g.owner.announce(error.message||'Could not save the size. Try again.');}}
document.addEventListener('pointerdown',event=>{
 const handle=event.target.closest?.('.widget-resize-handle');if(!handle||event.button!==0||event.isPrimary===false||resizeGesture)return;
 const owner=resizeOwners.get(handle.dataset.sizeOwner),snapshot=owner?.read(handle.dataset.widget);if(!snapshot)return;
 event.stopPropagation();suppressedResize=null;for(const card of settlements.keys())clearSettlement(card);window.WorkoutReorder?.cancel();
 const card=handle.parentElement,scroll=scrollParent(card);resizeGesture={handle,card,scroll,owner,snapshot,heights:resizeHeights(card),sizes:snapshot.sizes||window.WorkoutDashboard.allowedSizes(handle.dataset.widget),id:event.pointerId,startY:event.clientY,x:event.clientX,y:event.clientY,height:card.getBoundingClientRect().height,size:snapshot.size,active:false,startScroll:scroll.scrollTop,cardScroll:card.scrollTop,scrollAnchor:scroll.style.overflowAnchor,styles:{height:card.style.height,maxHeight:card.style.maxHeight,overflowAnchor:card.style.overflowAnchor}};
 card.style.overflowAnchor='none';scroll.style.overflowAnchor='none';handle.focus({preventScroll:true});handle.setPointerCapture(event.pointerId);
});
document.addEventListener('pointermove',event=>{
 const g=resizeGesture;if(!g||g.id!==event.pointerId)return;g.x=event.clientX;g.y=event.clientY;
 if(!g.active&&Math.abs(g.y-g.startY)>=6){g.active=true;resizeFrame=requestAnimationFrame(resizeTick);}
 if(g.active){event.preventDefault();paintResize(g);}
},{passive:false});
document.addEventListener('pointerup',event=>{
 const g=resizeGesture;if(!g||g.id!==event.pointerId)return;
 g.x=event.clientX;g.y=event.clientY;if(g.active){event.preventDefault();paintResize(g);suppressedResize={until:performance.now()+600,x:g.x,y:g.y};}
 const from=g.card.getBoundingClientRect().height;cleanupResize();if(g.active&&g.handle.isConnected){if(g.size!==g.snapshot.size)saveResize(g,g.size,from);else settleResize(g.handle,g.size,from,true);}
});
for(const type of ['pointercancel','lostpointercapture'])document.addEventListener(type,event=>{if(resizeGesture?.id===event.pointerId)cancelResize();});
document.addEventListener('click',event=>{if(suppressedResize&&event.detail>0&&performance.now()<suppressedResize.until&&Math.hypot(event.clientX-suppressedResize.x,event.clientY-suppressedResize.y)<8){event.preventDefault();event.stopImmediatePropagation();suppressedResize=null;}},true);
window.addEventListener('keydown',event=>{
 if(resizeGesture&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();cancelResize();return;}
 const handle=event.target.closest?.('.widget-resize-handle');if(!handle||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
 event.preventDefault();event.stopImmediatePropagation();for(const card of settlements.keys())clearSettlement(card);const owner=resizeOwners.get(handle.dataset.sizeOwner),snapshot=owner?.read(handle.dataset.widget);if(!snapshot)return;
 const sizes=snapshot.sizes||window.WorkoutDashboard.allowedSizes(handle.dataset.widget),index=sizes.indexOf(snapshot.size),size=sizes[event.key==='Home'?0:event.key==='End'?sizes.length-1:Math.max(0,Math.min(sizes.length-1,index+(event.key==='ArrowDown'?1:-1)))];
 if(size!==snapshot.size)saveResize({owner,snapshot,handle},size);
},true);
window.addEventListener('resize',()=>{cancelResize();for(const card of settlements.keys())clearSettlement(card);});
window.addEventListener('blur',cancelResize);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelResize();});
document.addEventListener('scroll',event=>{if(event.target.querySelector?.(':scope>.widget-resize-handle'))pinResize(event.target);},{capture:true,passive:true});
new MutationObserver(()=>{for(const card of resizeCards)if(!card.isConnected){cornerObserver.unobserve(card);resizeCards.delete(card);}if(resizeGesture&&!resizeGesture.handle.isConnected)cancelResize();for(const card of settlements.keys())if(!card.isConnected||!card.querySelector(':scope>.widget-resize-handle'))clearSettlement(card);}).observe(document.documentElement,{childList:true,subtree:true});
function sizePicker(m,profile=false){return `<p class="sheet-note">${esc(m.name)}</p><div class="widget-size-options" role="group" aria-label="Widget size">${(m.sizes||window.WorkoutDashboard.allowedSizes(m.widget)).map(size=>`<button type="button" class="secondary" data-action="${profile?'profile-widget-resize-set':'widget-resize-set'}" data-size="${size}" aria-pressed="${m.size===size}">${size[0].toUpperCase()+size.slice(1)}</button>`).join('')}</div>${m.error?`<p role="alert">${esc(m.error)}</p>`:''}`;}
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
 const charts=[...root?.querySelectorAll('.focus-widget:is([data-widget-size=small],[data-widget-size=medium]) :is(.exercise-specific-chart,.focus-weight-chart)')||[]];
 for(const chart of charts)fitTrendChart(chart);
 return charts;
}
function syncCharts(){
 trendObserver?.disconnect();
 const charts=[...layoutCharts(document.querySelector('#app')),...layoutCharts(document.querySelector('#modal-root'))];
 if(!trendObserver&&typeof ResizeObserver!=='undefined')trendObserver=new ResizeObserver(entries=>{for(const entry of entries)fitTrendChart(entry.target);});
 for(const chart of charts)trendObserver?.observe(chart);
}
window.WorkoutWidgetEditor={syncCharts,layoutCharts,controls,clear,pin,arrange,resizeButton,sizePicker,registerResize:(key,owner)=>resizeOwners.set(key,owner),cancelResize};
})();
