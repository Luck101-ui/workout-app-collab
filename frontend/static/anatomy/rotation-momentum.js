/* Release-only angular momentum. Dragging stays under the existing direct controls. */
export function createAngularMomentum(){
 // About one 60 Hz movement interval: earlier acceleration/braking must not
 // override the speed or direction at the end of the gesture.
 const windowMs=32,terminalMs=16,idleMs=80,releaseGraceMs=32,drag=4.8;
 let samples=[],lastMotion=-Infinity,velocity=[0,0];
 const cancel=()=>{samples=[];lastMotion=-Infinity;velocity=[0,0];};
 const begin=time=>{cancel();samples=[{time,x:0,y:0}];};
 function sample(x,y,time){
  if(!samples.length||!Number.isFinite(x+y+time))return;
  const previous=samples.at(-1);if(time<previous.time)return;
  if(Math.hypot(x,y)>1e-6)lastMotion=time;
  samples.push({time,x:previous.x+x,y:previous.y+y});
  while(samples.length>2&&samples[1].time<time-windowMs)samples.shift();
 }
 function release(time,minSpeed=1){
  if(!Number.isFinite(time)||!samples.length||time<samples.at(-1).time||time-lastMotion>=idleMs){cancel();return false;}
  const last=samples.at(-1);let first=last;
  for(let i=samples.length-2;i>=0;i--){
   const candidate=samples[i];
   // Do not average across a last-moment reversal.
   if(first!==last&&(first.x-candidate.x)*(last.x-first.x)+(first.y-candidate.y)*(last.y-first.y)<0)break;
   first=candidate;if(last.time-first.time>=terminalMs)break;
  }
  // A normal pointer-up delay is not evidence of braking. A longer pause is.
  const freshness=Math.min(1,Math.max(0,(idleMs-(time-lastMotion))/(idleMs-releaseGraceMs)));
  const seconds=Math.max(.004,(last.time-first.time)/1000);
  velocity=[(last.x-first.x)/seconds*freshness,(last.y-first.y)/seconds*freshness];samples=[];
  if(Math.hypot(...velocity)<minSpeed){cancel();return false;}
  return true;
 }
 function step(seconds){
  if(!Number.isFinite(seconds)||seconds<=0)return [0,0];
  const speed=Math.hypot(...velocity);if(!speed)return [0,0];
  // dv/dt = -drag * sqrt(v): fast flicks coast longer and farther, while
  // retaining their measured launch speed. Exact integration avoids FPS bias.
  const next=Math.max(0,Math.sqrt(speed)-drag*seconds/2)**2;
  const distance=2*(speed**1.5-next**1.5)/(3*drag),delta=velocity.map(v=>v/speed*distance);
  velocity=velocity.map(v=>v/speed*next);return delta;
 }
 return {begin,sample,release,step,cancel,get speed(){return Math.hypot(...velocity);},get active(){return velocity.some(Boolean);}};
}

export function unwrapAngularDelta(previous,next,expected){
 const turn=Math.PI*2,delta=next-previous;
 return delta+Math.round((expected-delta)/turn)*turn;
}

export function bindRotationMomentum(canvas,{root,mode,read,rotate,yawDelta,allowed,signal}){
 const motion=createAngularMomentum(),touches=new Set();let gesture=null,frame=0,lastFrame=0,coastMode=null;
 const cancel=()=>{gesture=null;motion.cancel();cancelAnimationFrame(frame);frame=0;root.dataset.rotationMomentum='idle';};
 const canCoast=()=>!signal.aborted&&root.isConnected&&!document.hidden&&allowed();
 function tick(time){
  frame=0;if(!canCoast()){cancel();return;}
  const [x,y]=motion.step(Math.max(0,(time-lastFrame)/1000));lastFrame=time;
  rotate(x,y,coastMode);
  if(motion.active)frame=requestAnimationFrame(tick);else root.dataset.rotationMomentum='idle';
 }
 const modified=e=>e.ctrlKey||e.metaKey||e.shiftKey||e.altKey;
 window.addEventListener('pointerdown',event=>{
  if(event.pointerType==='touch')touches.add(event.pointerId);
  if(touches.size>1){cancel();return;}
  if(event.target!==canvas)return;
  cancel();const kind=mode();
  if(event.button!==0||modified(event)||!kind||(kind==='yaw'&&event.pointerType!=='touch'))return;
  gesture={id:event.pointerId,kind,x:event.clientX,rotation:read(kind),rotated:false};motion.begin(event.timeStamp);
 },{capture:true,passive:true,signal});
 // Window bubbling runs after both the horizontal-swipe handler and OrbitControls.
 // Sampling the actual camera motion also respects their limits and sensitivity.
 window.addEventListener('pointermove',event=>{
  if(!gesture||gesture.id!==event.pointerId)return;
  if(modified(event)||mode()!==gesture.kind){cancel();return;}
  const next=read(gesture.kind),previous=gesture.rotation;
  // Dashboard yaw is accumulated directly, including exact full turns. Orbit
  // angles wrap at +/- PI, so recover their winding from the direct input.
  const yaw=gesture.kind==='yaw'?next[0]-previous[0]:unwrapAngularDelta(previous[0],next[0],yawDelta(event.clientX-gesture.x,gesture.kind));
  const pitch=next[1]-previous[1];if(Math.hypot(yaw,pitch)>1e-8)gesture.rotated=true;
  // Off-mode waits for horizontal intent, then applies the accumulated drag.
  // Measure input along the way so that crossing that threshold gently cannot
  // masquerade as one fast jump. A gesture must actually rotate before coasting.
  motion.sample(gesture.kind==='yaw'?yawDelta(event.clientX-gesture.x,gesture.kind):yaw,pitch,event.timeStamp);
  gesture.x=event.clientX;
  gesture.rotation=next;
 },{passive:true,signal});
 window.addEventListener('pointerup',event=>{
  touches.delete(event.pointerId);if(!gesture||gesture.id!==event.pointerId)return;
  coastMode=gesture.kind;const rotated=gesture.rotated;gesture=null;
  // Gentle movement below 70 CSS pixels/second stops on release. Converting
  // through the active control preserves this feel across sizes/sensitivity.
  if(!rotated||!canCoast()||!motion.release(event.timeStamp,Math.abs(yawDelta(70,coastMode)))){cancel();return;}
  lastFrame=performance.now();root.dataset.rotationMomentum='coasting';frame=requestAnimationFrame(tick);
 },{capture:true,passive:true,signal});
 window.addEventListener('pointercancel',event=>{touches.delete(event.pointerId);cancel();},{capture:true,passive:true,signal});
 canvas.addEventListener('lostpointercapture',event=>{if(gesture?.id===event.pointerId)cancel();},{signal});
 root.addEventListener('pointerdown',event=>{if(event.target!==canvas)cancel();},{capture:true,passive:true,signal});
 for(const type of ['wheel','keydown','input','change'])root.addEventListener(type,cancel,{capture:true,passive:true,signal});
 root.addEventListener('click',event=>{if(event.target!==canvas)cancel();},{capture:true,signal});
 window.addEventListener('scroll',cancel,{capture:true,passive:true,signal});
 const clear=()=>{cancel();touches.clear();};
 window.addEventListener('blur',clear,{signal});document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();},{signal});
 signal.addEventListener('abort',clear,{once:true});
 return {cancel};
}
