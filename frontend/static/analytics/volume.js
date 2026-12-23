/* Saved muscle roles only. Direct and assisting sets are never added together. */
(function(root,factory){const api=factory(root?root.WorkoutAnalytics:require('./shared.js'));if(typeof module==='object')module.exports=api;if(root)root.WorkoutVolume=api;})(typeof window==='undefined'?null:window,A=>{
'use strict';
function weekly(rows,muscle,now=Date.now(),weeks=A.settings.weeks){
 const current=A.monday(now),end=Date.parse(current+'T12:00:00Z');
 const bins=Array.from({length:weeks},(_,i)=>({date:new Date(end-(weeks-1-i)*7*A.day).toISOString().slice(0,10),direct:0,assisting:0,unmapped:0,rows:[]}));const byWeek=new Map(bins.map(b=>[b.date,b]));
 for(const r of rows){const bin=byWeek.get(A.monday(r.time));if(!bin)continue;const roles=r.roles.filter(v=>v?.muscle&&['direct','assisting'].includes(v.role));if(!roles.length)bin.unmapped++;
 const role=roles.find(v=>v.muscle===muscle&&v.role==='direct')||roles.find(v=>v.muscle===muscle&&v.role==='assisting');if(role){bin[role.role]++;bin.rows.push({...r,role:role.role});}}
 return bins;
}
return {weekly};
});
