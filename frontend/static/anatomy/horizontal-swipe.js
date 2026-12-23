/* Single-finger yaw without taking ownership of vertical page scrolling. */
export function bindHorizontalSwipe(canvas,{enabled,rotate,claim,signal}){
 const pointers=new Set();let gesture=null;
 const cancel=()=>{const previous=gesture;gesture=null;if(previous&&canvas.hasPointerCapture(previous.id))canvas.releasePointerCapture(previous.id);};
 const clear=()=>{cancel();pointers.clear();};
 window.addEventListener('pointerdown',event=>{
  if(event.pointerType!=='touch')return;
  pointers.add(event.pointerId);
  if(pointers.size!==1){cancel();return;}
  if(!enabled()||event.target!==canvas||event.isPrimary===false)return;
  gesture={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,scrollX:window.scrollX,scrollY:window.scrollY,claimed:false};
 },{capture:true,passive:true,signal});
 window.addEventListener('pointermove',event=>{
  const current=gesture;if(!current||current.id!==event.pointerId)return;
  if(!enabled()||pointers.size!==1||!canvas.isConnected||Math.abs(window.scrollY-current.scrollY)>2||Math.abs(window.scrollX-current.scrollX)>2){cancel();return;}
  if(!current.claimed){
   const dx=event.clientX-current.x,dy=event.clientY-current.y;
   if(Math.hypot(dx,dy)<12)return;
   // Ambiguous/vertical intent is left to the browser for the entire gesture.
   if(Math.abs(dx)<Math.abs(dy)*1.5){cancel();return;}
   current.claimed=true;claim();canvas.setPointerCapture(event.pointerId);
  }
  if(event.cancelable)event.preventDefault();
  const delta=event.clientX-current.lastX;current.lastX=event.clientX;
  if(delta)rotate(delta);
 },{capture:true,passive:false,signal});
 const end=event=>{pointers.delete(event.pointerId);if(gesture?.id===event.pointerId)cancel();};
 window.addEventListener('pointerup',end,{capture:true,passive:true,signal});
 window.addEventListener('pointercancel',end,{capture:true,passive:true,signal});
 canvas.addEventListener('lostpointercapture',event=>{if(gesture?.id===event.pointerId)gesture=null;},{signal});
 window.addEventListener('scroll',cancel,{capture:true,passive:true,signal});
 window.addEventListener('blur',clear,{signal});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();},{signal});
 signal.addEventListener('abort',clear,{once:true});
 return {cancel};
}
