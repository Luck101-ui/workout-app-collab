/* Fixed-rep load / fixed-load rep trends. No inferred max or RPE conversion. */
(function(root,factory){const api=factory(root?root.WorkoutAnalytics:require('./shared.js'));if(typeof module==='object')module.exports=api;if(root)root.WorkoutProgression=api;})(typeof window==='undefined'?null:window,A=>{
'use strict';
function eligible(rows){return rows.filter(r=>r.measurement==='weight_reps'&&A.numeric(r.set.weight)&&r.set.weight>0&&Number.isInteger(r.set.reps)&&r.set.reps>0);}
function series(rows,{exerciseId,setup,mode,value,effort='all'}){
 const matching=eligible(rows).filter(r=>r.exerciseId===exerciseId&&r.setup===setup&&(mode==='strength'?r.set.reps===value:r.set.weight===value)&&(effort==='all'||(effort==='unknown'?!r.effort:r.effort&&`${r.effort.scale}:${r.effort.value}`===effort)));
 const groups=new Map();for(const r of matching){const y=mode==='strength'?r.set.weight:r.set.reps;const group=groups.get(r.sessionId)||{sessionId:r.sessionId,date:r.date,time:r.time,value:y,rows:[]};group.value=Math.max(group.value,y);group.rows.push(r);groups.set(r.sessionId,group);}
 return [...groups.values()].sort((a,b)=>a.time-b.time);
}
// Epley estimate, restricted to 1–10 reps; a logged single remains its actual load.
function estimate(set){return A.numeric(set.weight)&&set.weight>0&&Number.isInteger(set.reps)&&set.reps>=1&&set.reps<=10?set.weight*(set.reps===1?1:1+set.reps/30):null;}
function charts(rows,{exerciseId,setup}){
 const groups=new Map();for(const row of eligible(rows).filter(r=>r.exerciseId===exerciseId&&r.setup===setup)){
  const g=groups.get(row.sessionId)||{sessionId:row.sessionId,date:row.date,time:row.time,rows:[]};g.rows.push(row);groups.set(row.sessionId,g);
 }
 const result={estimated:[],weight:[],volume:[],pr:[],reps:[]};let best=0,bestRows=[];
 for(const g of [...groups.values()].sort((a,b)=>a.time-b.time||a.sessionId.localeCompare(b.sessionId))){
  const add=(key,value,rows=g.rows)=>result[key].push({...g,value,rows});
  add('weight',Math.max(...g.rows.map(r=>r.set.weight)));
  add('volume',g.rows.reduce((sum,r)=>sum+r.set.weight*r.set.reps,0));
  add('reps',Math.max(...g.rows.map(r=>r.set.reps)));
  const candidates=g.rows.filter(r=>r.set.reps<=10);
  if(candidates.length){const value=Math.max(...candidates.map(r=>estimate(r.set)));add('estimated',value,candidates);if(value>best){best=value;bestRows=candidates;}add('pr',best,bestRows);}
 }
 return result;
}
return {eligible,series,charts,estimate};
});
