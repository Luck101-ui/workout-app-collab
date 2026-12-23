/* Own two-finger model zoom while leaving single-finger page scrolling native. */
export function bindPinchZoom(canvas,{enabled,zoom,claim,signal}){
 let gesture=null,blocked=false,touchCount=0;
 const cancel=()=>{gesture=null;blocked=touchCount>0;};
 const distance=touches=>Math.hypot(touches[0].clientX-touches[1].clientX,touches[0].clientY-touches[1].clientY);
 const eligible=touches=>touches.length===2&&Array.from(touches).every(t=>t.target===canvas);
 window.addEventListener('touchstart',event=>{
  touchCount=event.touches.length;
  if(event.touches.length===1){gesture=null;blocked=false;return;}
  if(!enabled()||blocked||!canvas.isConnected||!eligible(event.touches)){cancel();return;}
  const span=distance(event.touches);if(span<1){cancel();return;}
  // Prevent native page zoom/scroll before it claims this two-finger gesture.
  if(event.cancelable)event.preventDefault();
  claim();gesture={ids:Array.from(event.touches,t=>t.identifier),span};
 },{passive:false,signal});
 window.addEventListener('touchmove',event=>{
  if(!gesture)return;
  if(!enabled()||!canvas.isConnected||!eligible(event.touches)||!Array.from(event.touches).every(t=>gesture.ids.includes(t.identifier))){cancel();return;}
  if(event.cancelable)event.preventDefault();
  const span=distance(event.touches);if(span<1)return;
  zoom(gesture.span/span);gesture.span=span;
 },{passive:false,signal});
 const end=event=>{touchCount=event.touches.length;gesture=null;blocked=touchCount>0;};
 window.addEventListener('touchend',end,{passive:true,signal});
 window.addEventListener('touchcancel',end,{passive:true,signal});
 // Trackpad pinch is delivered as a control-wheel gesture in Chromium.
 canvas.addEventListener('wheel',event=>{
  if(!enabled()||!event.ctrlKey)return;
  event.preventDefault();claim();zoom(Math.exp(Math.max(-1,Math.min(1,event.deltaY*.01))));
 },{passive:false,signal});
 window.addEventListener('scroll',cancel,{capture:true,passive:true,signal});
 window.addEventListener('blur',cancel,{signal});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();},{signal});
 signal.addEventListener('abort',cancel,{once:true});
 return {cancel};
}
