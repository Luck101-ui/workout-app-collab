/* Instructive beta display conventions, not physiological fatigue ratios. */
export const recoveryWeights=Object.freeze({direct:1,indirect:.6,involvement:.3});
export const recoveryLabels=Object.freeze({direct:'Direct',indirect:'Indirect',involvement:'Involvement only'});
export const recoveryPalette=Object.freeze({neutral:0xb9bec1,red:0xcc1717});
export const recoveryWindow=value=>Number.isInteger(Number(value))&&Number(value)>=1&&Number(value)<=336?Number(value):48;
export function recoveryColor(intensity){
 const t=Number.isFinite(intensity)?Math.min(1,Math.max(0,intensity)):0;
 return [16,8,0].reduce((color,shift)=>color|(Math.round(((recoveryPalette.neutral>>shift)&255)*(1-t)+((recoveryPalette.red>>shift)&255)*t)<<shift),0);
}
export function recoveryEstimate(exposures,now,hours=48){
 const window=recoveryWindow(hours);let intensity=0,dominant=null,latest=null;
 for(const [role,weight] of Object.entries(recoveryWeights)){
  const exposure=exposures[role];if(!exposure||!Number.isFinite(exposure.time)||exposure.time>now)continue;
  if(!latest||exposure.time>latest.time)latest=exposure;
  const remaining=Math.max(0,1-(now-exposure.time)/(window*3600000)),value=weight*remaining;
  // Maximum, never sum/average. Later low-credit work cannot reset a direct clock.
  if(value>intensity){intensity=value;dominant={...exposure,role};}
 }
 const last=dominant?.time??latest?.time??null;
 return {intensity,dominant,last,elapsedHours:last===null?null:(now-last)/3600000,recoveryState:last===null?'unknown':intensity>0?'active':'elapsed'};
}

// The latest logged work can differ from the contribution driving the colour.
export function latestWork(exposures={},now=Date.now()){
 return Object.values(exposures).filter(e=>Number.isFinite(e?.time)&&e.time<=now).sort((a,b)=>b.time-a.time||Number(a.estimated)-Number(b.estimated))[0]||null;
}
export function workAgeLabel(time,now=Date.now()){
 if(!Number.isFinite(time)||time>now)return 'No mapped work';
 const minutes=Math.floor((now-time)/60000),hours=Math.floor(minutes/60),days=Math.floor(hours/24);
 if(minutes<1)return 'Just now';
 if(hours<1)return minutes+'m ago';
 if(days<1)return hours+'h'+(minutes%60?' '+minutes%60+'m':'')+' ago';
 return days+'d'+(hours%24?' '+hours%24+'h':'')+' ago';
}

// A group summary combines existing surface clocks, never sums or averages them.
export function recentGroupWork(groups,surfaces,now=Date.now(),hours=48){
 return Object.fromEntries(groups.map(group=>{
  const exposures={};
  for(const name of group.names)for(const [role,entry] of Object.entries(surfaces[name]?.exposures||{})){
   if(!Object.hasOwn(recoveryWeights,role)||!Number.isFinite(entry.time)||entry.time>now)continue;
   const old=exposures[role];
   if(!old||entry.time>old.time||(entry.time===old.time&&old.estimated&&!entry.estimated))exposures[role]={...entry};
  }
  return [group.id,{exposures,...recoveryEstimate(exposures,now,hours)}];
 }));
}
