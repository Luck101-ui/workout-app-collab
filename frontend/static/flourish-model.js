/* Pure, bounded presentation model. No workout data or settings access. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.WorkoutFlourishModel=api;})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const MAX_ITEMS=12,MAX_FILE=5*1024*1024,MAX_ASSETS=64;
const clamp=(v,min,max,fallback)=>Number.isFinite(Number(v))?Math.min(max,Math.max(min,Number(v))):fallback;
const validId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const validPage=v=>typeof v==='string'&&/^[a-zA-Z0-9:_-]{1,150}$/.test(v);
function placement(p){if(!p||!validId(p.id)||!validId(p.asset))return null;return {id:p.id,asset:p.asset,x:clamp(p.x,0,1,.78),y:clamp(p.y,0,10000,16),size:clamp(p.size,40,240,100),opacity:clamp(p.opacity,.15,1,.8),flip:p.flip===true,hidden:p.hidden===true};}
function layout(value){const seen=new Set();return (Array.isArray(value)?value:[]).map(placement).filter(p=>p&&!seen.has(p.id)&&seen.add(p.id)).slice(0,MAX_ITEMS);}
function settings(value){const v=value&&typeof value==='object'?value:{};return {id:'settings',enabled:v.enabled===true,layouts:Object.fromEntries(Object.entries(v.layouts||{}).filter(([k])=>validPage(k)).slice(0,100).map(([k,v])=>[k,layout(v)]))};}
function frame(p,width,height,ratio=1){const w=Math.min(p.size,Math.max(1,width)),h=w/Math.max(.1,ratio);return {left:p.x*Math.max(0,width-w),top:Math.min(p.y,Math.max(0,height-h)),width:w,height:h};}
function moved(p,left,top,width,height,ratio=1){const f=frame(p,width,height,ratio);return {...p,x:width>f.width?clamp(left/(width-f.width),0,1,0):0,y:clamp(top,0,Math.max(0,height-f.height),0)};}
function safeImage(value){return typeof value==='string'&&value.length<MAX_FILE*1.5&&/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value);}
return Object.freeze({MAX_ITEMS,MAX_FILE,MAX_ASSETS,clamp,validId,validPage,placement,layout,settings,frame,moved,safeImage});
});
