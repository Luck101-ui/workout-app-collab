/* Read-only muscle-group inspection. Shares the viewer's history and fading rules. */
import {historyMetrics} from './history.js';
import {recoveryWeights,recoveryLabels} from './recovery.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const percent=v=>Math.round(v*100)+'%',number=v=>Number(v.toFixed(2)).toLocaleString();
export function inspectionGroups(groups,targets){
 const byId=new Map(targets.map(t=>[t.entity_id,t]));
 return groups.map(g=>{
  const members=g.targets.map(id=>byId.get(id)).filter(t=>t?.names.length),seen=new Set(),parts=[];
  // Prefer specific, non-overlapping model areas over an overlapping collection.
  for(const t of [...members].sort((a,b)=>a.names.length-b.names.length||a.entity_id.localeCompare(b.entity_id))){const names=t.names.filter(n=>!seen.has(n));if(names.length){parts.push({id:t.entity_id,label:t.label,names});names.forEach(n=>seen.add(n));}}
  return {...g,names:[...seen],parts:parts.sort((a,b)=>a.label.localeCompare(b.label))};
 }).filter(g=>g.names.length);
}
function matchingRows(contributions,names,now,hours,groupId=null){
 const selected=new Set(names);
 return contributions.flatMap(c=>{
  const exact=c.surfaces.filter(r=>selected.has(r.name)),broad=(c.groups||[]).filter(r=>r.id===groupId),rows=[...exact,...broad];if(!rows.length)return [];
  const strongest=[...rows].sort((a,b)=>recoveryWeights[b.role]-recoveryWeights[a.role]||Number(a.estimated)-Number(b.estimated))[0];
  return [{...c,role:strongest.role,groupOnly:!exact.length&&!!broad.length,estimated:rows.some(r=>r.estimated),intensity:recoveryWeights[strongest.role]*Math.max(0,1-(now-c.time)/(hours*3600000)),credit:strongest.role==='direct'?1:strongest.role==='indirect'?.5:0}];
 });
}
export function inspectionExercises(rows,kind='fatigue'){
 const byExercise=new Map();
 for(const row of rows){const key=JSON.stringify([row.exerciseId,row.exerciseName]);if(!byExercise.has(key))byExercise.set(key,{key,name:row.exerciseName,sets:[]});byExercise.get(key).sets.push(row);}
 return [...byExercise.values()].map(e=>{e.sets.sort((a,b)=>b.intensity-a.intensity||b.time-a.time);const current=kind==='volume'?e.sets:e.sets.filter(s=>s.intensity>0);return {...e,current,intensity:e.sets.reduce((v,s)=>Math.max(v,s.intensity),0),total:e.sets.reduce((v,s)=>v+s.credit,0),latest:e.sets.reduce((v,s)=>Math.max(v,s.time),0)};}).sort((a,b)=>b.intensity-a.intensity||b.latest-a.latest||a.name.localeCompare(b.name));
}
export function scopedExercises(result,names){
 return names?inspectionExercises(matchingRows(result.exercises.flatMap(e=>e.sets),names,result.now,result.hours),result.kind):result.exercises;
}
export function inspectGroup(group,targets,data,options={}){
 const now=options.now??Date.now(),kind=options.kind||'fatigue',result=historyMetrics(data.sessions,targets,{...options,now,kind,exercises:data.exercises,collectContributions:true});
 const rows=matchingRows(result.contributions,group.names,now,result.recoveryHours,kind==='volume'?group.id:null),exercises=inspectionExercises(rows,kind);
 const parts=group.parts.map(part=>{const work=matchingRows(result.contributions,part.names,now,result.recoveryHours);return {...part,intensity:Math.max(0,...part.names.map(n=>result.surfaces[n]?.intensity||0)),total:work.reduce((v,s)=>v+s.credit,0),known:work.length>0,estimated:work.some(s=>s.estimated)};});
 return {group,kind,now,hours:result.recoveryHours,range:result.range,intensity:Math.max(0,...group.names.map(n=>result.surfaces[n]?.intensity||0)),total:rows.reduce((v,s)=>v+s.credit,0),unspecifiedTotal:rows.filter(s=>s.groupOnly).reduce((v,s)=>v+s.credit,0),known:rows.length>0,parts,exercises,estimated:rows.some(s=>s.estimated),unknown:result.unknown};
}
export function createGroupInspector({groups,read,onSelect,signal,anchor,stage}){
 const dialog=document.createElement('section');dialog.className='anatomy-group-dialog';dialog.hidden=true;dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','false');dialog.setAttribute('aria-label','Muscle group details');document.body.append(dialog);
 let group=null,tab='areas',area=null,opener=null,expandedView=false,point=null,lastAnchor=null;
 function close(focus=true){const wasOpen=!dialog.hidden;dialog.hidden=true;onSelect(null);group=null;if(wasOpen&&focus&&opener?.isConnected)opener.focus({preventScroll:true});}
 function position(){
  if(dialog.hidden)return;
  const vv=window.visualViewport,left=(vv?.offsetLeft||0)+12,right=(vv?.offsetLeft||0)+(vv?.width||innerWidth)-12;
  const header=document.querySelector('.screen>.page-top')?.getBoundingClientRect(),nav=document.querySelector('.bottom-nav')?.getBoundingClientRect();
  const top=Math.max((vv?.offsetTop||0)+12,header&&header.bottom>0?header.bottom+8:0),bottom=Math.min((vv?.offsetTop||0)+(vv?.height||innerHeight)-12,nav&&nav.top>top?nav.top-10:Infinity);
  dialog.style.maxHeight=Math.max(100,Math.min((vv?.height||innerHeight)*(expandedView?.5:.38),bottom-top))+'px';
  const bounds=stage?.getBoundingClientRect()||anchor.getBoundingClientRect(),x=bounds.left+bounds.width*(point?.x??.5),y=bounds.top+bounds.height*(point?.y??.35),box=dialog.getBoundingClientRect();
  let px=x-box.width/2,py=y+18;
  if(bounds.right+12+box.width<=right){px=bounds.right+12;py=y-box.height/2;}
  else if(bounds.left-12-box.width>=left){px=bounds.left-12-box.width;py=y-box.height/2;}
  else if(py+box.height>bottom&&y-box.height-18>=top)py=y-box.height-18;
  lastAnchor={left:bounds.left,top:bounds.top};
  dialog.style.left=Math.max(left,Math.min(px,right-box.width))+'px';dialog.style.top=Math.max(top,Math.min(py,bottom-box.height))+'px';
 }
 function render(){
  if(!group)return;const scroll=dialog.querySelector('.anatomy-inspection-body')?.scrollTop||0,expanded=new Set([...dialog.querySelectorAll('details[open]')].map(d=>d.dataset.inspectionExercise)),focused=document.activeElement?.dataset.inspectionFocus;
  const result=read(group),volume=result.kind==='volume',chosen=area?group.parts.find(p=>p.id===area):null;
  const exercises=scopedExercises(result,chosen?.names),active=exercises.filter(e=>volume||e.current.length),old=exercises.filter(e=>!volume&&!e.current.length),pct=result.known?percent(result.intensity):'—';
  const exerciseMarkup=entries=>entries.map(e=>{
   const rows=(volume?e.sets:e.current.length?e.current:e.sets);if(!rows.length)return '';
   return `<details class="anatomy-inspection-exercise" data-inspection-exercise="${esc(e.key)}" ${expanded.has(e.key)?'open':''}><summary data-inspection-focus="${esc(e.key)}"><span><strong>${esc(e.name)}</strong><small>${rows.length} logged set${rows.length===1?'':'s'}${rows.some(s=>s.estimated)?' · estimated mapping':''}</small></span><b>${volume?number(rows.reduce((v,s)=>v+s.credit,0))+' sets':percent(Math.max(...rows.map(s=>s.intensity)))}</b></summary><ul>${rows.map(s=>`<li><strong>${esc(recoveryLabels[s.role])}</strong> · ${volume?number(s.credit)+' set credit':percent(s.intensity)+' remaining'}${s.estimated?' · estimated mapping':''}${s.groupOnly?' · whole group; area split unspecified':''}<span>${esc(new Date(s.time).toLocaleString())} · ${esc(s.sessionName)}</span></li>`).join('')}</ul></details>`;
  }).join('');
  const details=`<div class="anatomy-inspection-preview"><strong data-inspection-score>${volume?number(result.total):pct}</strong><span>${volume?'Mapped sets':result.known?(result.intensity>0?'Recent work':'Window elapsed'):'No mapped work'}<small>${volume?'Direct + ½ indirect':result.hours+'h display window'}${result.estimated?' · estimated mapping':''}</small></span></div><div class="anatomy-inspection-tabs" role="tablist" aria-label="Group detail view">${[['areas','Muscle areas'],['exercises','Exercises ('+active.length+')']].map(([id,label])=>`<button type="button" role="tab" data-inspection-tab="${id}" data-inspection-focus="${id}" aria-selected="${tab===id}" tabindex="${tab===id?0:-1}">${label}</button>`).join('')}</div><section role="tabpanel" aria-label="${tab==='areas'?'Muscle areas':'Contributing exercises'}">${tab==='areas'?`${volume&&result.unspecifiedTotal?`<p class="anatomy-inspection-note">${number(result.unspecifiedTotal)} set equivalents mapped to the whole group. Individual muscle allocation is unspecified; these sets appear under Exercises.</p>`:''}<div class="anatomy-inspection-areas">${result.parts.map(part=>`<button type="button" data-inspection-area="${part.id}" data-inspection-focus="${part.id}" aria-label="Exercises for ${esc(part.label)}"><span>${esc(part.label)}</span><b>${volume?part.known?number(part.total)+' sets':result.unspecifiedTotal?'Unspecified':'0 sets':part.known?percent(part.intensity):'—'}</b><span class="anatomy-inspection-meter" aria-hidden="true"><i style="width:${volume?(result.total?part.total/result.total*100:0):part.intensity*100}%"></i></span></button>`).join('')}</div>`:`${chosen?`<div class="anatomy-inspection-scope"><span>${esc(chosen.label)}</span><button type="button" data-inspection-all>All ${esc(group.label)}</button></div>`:''}${exerciseMarkup(active)||'<p class="anatomy-inspection-empty">No contributing exercises in this view.</p>'}${old.length?`<details class="anatomy-inspection-earlier" data-inspection-exercise="earlier" ${expanded.has('earlier')?'open':''}><summary data-inspection-focus="earlier">Earlier logged work · window elapsed</summary>${exerciseMarkup(old)}</details>`:''}`}</section><details class="anatomy-inspection-method" data-inspection-exercise="method" ${expanded.has('method')?'open':''}><summary data-inspection-focus="method">How this is calculated</summary><p class="anatomy-inspection-note">${volume?esc(result.range.description):`Based on logged involvement and elapsed time, not measured fatigue or recovery. Each contribution fades over ${result.hours} hours; the highest remaining value sets the colour.`}${result.estimated?' Includes estimated mappings.':''}</p><p class="anatomy-inspection-note">${volume?'Each set counts once across the group: direct + ½ indirect. Whole-group shading locates mapped work without assigning it to each muscle. Individual area counts include only specific mappings; they overlap and must not be added together.':'100% direct · 60% indirect · 30% involvement are starting display weights. Percentages are not added together. Both sides are included.'}${result.unknown?' Some logged sets have no usable mapping and are excluded.':''}</p></details>`;
  dialog.dataset.expanded=String(expandedView);
  dialog.innerHTML=`<div class="anatomy-inspection-heading">${expandedView?`<button type="button" class="anatomy-inspection-back" data-inspection-expand data-inspection-focus="expand" aria-label="Back to summary">‹</button><label class="anatomy-inspection-title-picker"><span class="sr-only">Inspect group</span><select data-inspection-group data-inspection-focus="group">${groups.map(g=>`<option value="${g.id}" ${g.id===group.id?'selected':''}>${esc(g.label)}</option>`).join('')}</select></label>`:`<h2>${esc(group.label)}</h2>`}<button type="button" data-inspection-close data-inspection-focus="close" aria-label="Close muscle group details">×</button></div><div class="anatomy-inspection-body">${expandedView?details:`<div class="anatomy-inspection-preview"><strong data-inspection-score>${volume?number(result.total):pct}</strong><span>${volume?'Mapped sets':result.known?(result.intensity>0?'Recent work':'Window elapsed'):'No mapped work'}<small>${volume?result.unspecifiedTotal?'Whole-group estimate':'Direct + ½ indirect':'Logged-work estimate'}</small></span></div><button type="button" class="anatomy-inspection-expand" data-inspection-expand data-inspection-focus="expand">View details <span>${active.length} exercise${active.length===1?'':'s'} ›</span></button>`}</div>`;
  dialog.querySelector('.anatomy-inspection-body').scrollTop=scroll;
  if(focused)dialog.querySelector(`[data-inspection-focus="${CSS.escape(focused)}"]`)?.focus({preventScroll:true});position();
 }
 function open(id,from=anchor,at=null){const next=groups.find(g=>g.id===id);if(!next)return;document.dispatchEvent(new CustomEvent('anatomy-inspector-open',{detail:dialog}));const bounds=stage?.getBoundingClientRect();point=at&&bounds?{x:(at.x-bounds.left)/bounds.width,y:(at.y-bounds.top)/bounds.height}:null;group=next;tab='areas';area=null;expandedView=false;opener=from;onSelect(next);dialog.hidden=false;render();dialog.querySelector('[data-inspection-close]').focus({preventScroll:true});}
 dialog.addEventListener('click',e=>{if(e.target.closest('[data-inspection-close]'))return close();if(e.target.closest('[data-inspection-expand]')){expandedView=!expandedView;render();dialog.querySelector('[data-inspection-expand]').focus({preventScroll:true});return;}const t=e.target.closest('[data-inspection-tab]'),a=e.target.closest('[data-inspection-area]');if(t){tab=t.dataset.inspectionTab;area=null;render();dialog.querySelector(`[data-inspection-tab="${tab}"]`).focus();}if(a){tab='exercises';area=a.dataset.inspectionArea;render();dialog.querySelector('[data-inspection-tab="exercises"]').focus();}if(e.target.closest('[data-inspection-all]')){area=null;render();dialog.querySelector('[data-inspection-tab="exercises"]').focus();}},{signal});
 dialog.addEventListener('change',e=>{if(e.target.matches('[data-inspection-group]')){group=groups.find(g=>g.id===e.target.value);area=null;onSelect(group);render();dialog.querySelector('[data-inspection-group]').focus({preventScroll:true})}},{signal});

 dialog.addEventListener('keydown',e=>{if(e.key==='Tab')e.stopPropagation();if(e.target.matches('[data-inspection-tab]')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();tab=e.key==='Home'?'areas':e.key==='End'?'exercises':tab==='areas'?'exercises':'areas';area=null;render();dialog.querySelector(`[data-inspection-tab="${tab}"]`).focus();}},{signal});
 document.addEventListener('anatomy-inspector-open',e=>{if(e.detail!==dialog&&!dialog.hidden)close(false)},{signal});
 document.addEventListener('pointerdown',e=>{if(!dialog.hidden&&!dialog.contains(e.target))close(false)},{capture:true,passive:true,signal});
 window.addEventListener('keyup',e=>{if(e.key==='Tab'&&!dialog.hidden&&!dialog.contains(document.activeElement))close(false)},{signal});
 window.addEventListener('scroll',e=>{if(dialog.hidden||dialog.contains(e.target)||!lastAnchor)return;const bounds=stage?.getBoundingClientRect()||anchor.getBoundingClientRect();if(Math.abs(bounds.top-lastAnchor.top)>1||Math.abs(bounds.left-lastAnchor.left)>1)close(false)},{capture:true,passive:true,signal});
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.hidden){e.preventDefault();e.stopPropagation();close()}},{capture:true,signal});
 window.addEventListener('resize',position,{signal});window.visualViewport?.addEventListener('resize',position,{signal});
 signal.addEventListener('abort' ,()=>{close(false);dialog.remove()},{once:true});
 return {open,close,refresh:()=>{if(!dialog.hidden)render()},isOpen:()=>!dialog.hidden};
}
