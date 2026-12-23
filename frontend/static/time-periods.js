/* Shared read-only rolling/calendar windows and native grouped menu options. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;if(root)root.WorkoutTimePeriods=api;})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const DAY=86400000,groups=[{label:'Rolling',options:[['7','7 days'],['30','30 days'],['90','90 days'],['365','1 year'],['all','All time']]},{label:'Calendar',options:[['last-week','Last week'],['last-month','Last month'],['last-year','Last year'],['calendar-all','All time']]}];
const choices=groups.flatMap(g=>g.options),aliases={last7:'7',last14:'14',last30:'30',last90:'90','rolling-year':'365'},legacy=[['14','14 days'],['last-3-months','Last three months']];
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateKey=value=>{const d=new Date(value);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
function normalize(value,fallback='30'){const key=aliases[value]||String(value??'');return [...choices,...legacy].some(([id])=>id===key)?key:String(fallback);}
function label(value){return [...choices,...legacy].find(([id])=>id===normalize(value))?.[1]||'30 days';}
function options(value){const current=normalize(value);return groups.map(g=>`<optgroup label="${g.label}">${g.options.map(([key,title])=>`<option value="${key}" ${current===key?'selected':''}>${title}</option>`).join('')}</optgroup>`).join('');}
function select(value,attrs=''){return `<select class="widget-period-select" ${attrs}>${options(value)}</select>`;}
function range(value,now=Date.now()){
 const key=normalize(value),end=new Date(now),start=new Date(now),all=key==='all'||key==='calendar-all';let exclusiveEnd=false;
 if(all)return {key,start:-Infinity,end:now,exclusiveEnd:false,dateStart:'0000-01-01',dateEnd:dateKey(now),label:'All time',description:'All recorded history through now'};
 if(['7','14','30','90'].includes(key))start.setTime(now-Number(key)*DAY);
 else if(key==='365'){const month=start.getMonth();start.setFullYear(start.getFullYear()-1);if(start.getMonth()!==month)start.setDate(0);}
 else{
  exclusiveEnd=true;end.setHours(0,0,0,0);
  if(key==='last-week'){end.setDate(end.getDate()-(end.getDay()+6)%7);start.setTime(+end);start.setDate(start.getDate()-7);}
  else if(key==='last-month'||key==='last-3-months'){end.setDate(1);start.setTime(+end);start.setMonth(start.getMonth()-(key==='last-month'?1:3));}
  else{end.setMonth(0,1);start.setTime(+end);start.setFullYear(start.getFullYear()-1);}
 }
 // Date-only journals have no timestamp: use whole local dates, including today.
 const firstDate=new Date(start);if(!exclusiveEnd)firstDate.setDate(firstDate.getDate()+1);
 const dateStart=dateKey(firstDate),dateEnd=dateKey(exclusiveEnd?+end-1:+end),format=t=>new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',year:'numeric'}).format(t);
 return {key,start:+start,end:+end,exclusiveEnd,dateStart,dateEnd,label:label(key),description:exclusiveEnd?`${format(start)} – ${format(+end-1)} · previous complete calendar period · device local time`:`${format(start)} – now · rolling ${label(key).toLowerCase()}`};
}
const contains=(period,value)=>{const time=typeof value==='number'?value:Date.parse(value);return Number.isFinite(time)&&time>=period.start&&(period.exclusiveEnd?time<period.end:time<=period.end);};
const includesDate=(period,value)=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&value>=period.dateStart&&value<=period.dateEnd;
return {groups,choices,normalize,label,options,select,range,contains,includesDate,dateKey};
});
