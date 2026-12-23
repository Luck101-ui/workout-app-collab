/* Temporary, read-only date selection for the working-set viewer. */
import {periodGroups,dateKey,dateRange,historyRange} from './history.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function createRangePicker(stage,{signal,onChange,getPhases,onOpen,container=stage,compact=false}){
 const rail=document.createElement('div');rail.className='anatomy-range-rail';rail.hidden=true;
 rail.innerHTML='<button type="button" data-range-open="presets" aria-label="Working set time range" aria-haspopup="dialog" aria-expanded="false">7 days</button><button type="button" data-range-open="phases" aria-label="Choose periodization" aria-haspopup="dialog" aria-expanded="false">Training phase</button>';
 container.append(rail);const trigger=rail.firstElementChild,phaseTrigger=rail.lastElementChild;phaseTrigger.hidden=compact;
 const popup=document.createElement('section');popup.className='anatomy-range-popover';popup.hidden=true;popup.setAttribute('role','dialog');popup.setAttribute('aria-label','Working set time range');
 (stage.closest('.sheet')||document.body).append(popup);
 let current=historyRange(),mode='',anchor=trigger;
 const phases=()=>getPhases().filter(p=>{try{dateRange(p.start_date,p.end_date);return true;}catch{return false;}}).sort((a,b)=>b.start_date.localeCompare(a.start_date)||String(a.name).localeCompare(String(b.name)));
 function layout(){
  if(popup.hidden)return;const v=window.visualViewport,viewTop=v?.offsetTop||0,viewHeight=v?.height||innerHeight,viewWidth=v?.width||innerWidth,b=stage.getBoundingClientRect(),a=anchor.getBoundingClientRect(),space=b.bottom-a.bottom-10,safe=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top'))||0,compact=space<220;
  const top=compact?viewTop+Math.max(safe,8):a.bottom+4,width=Math.min(300,viewWidth-16);
  popup.style.width=width+'px';popup.style.left=Math.max(8,Math.min(a.left,viewWidth-width-8))+'px';popup.style.top=top+'px';popup.style.maxHeight=Math.max(100,Math.min(compact?viewHeight-(top-viewTop)-8:space,viewTop+viewHeight-top-8))+'px';
 }
 function close(focus=false){popup.hidden=true;mode='';trigger.setAttribute('aria-expanded','false');phaseTrigger.setAttribute('aria-expanded','false');if(focus&&!rail.hidden)anchor.focus({preventScroll:true});}
 function open(next,from=trigger){
  onOpen();mode=next;anchor=from;popup.hidden=false;trigger.setAttribute('aria-expanded',String(from===trigger));phaseTrigger.setAttribute('aria-expanded',String(from===phaseTrigger));
  const title=next==='custom'?'Custom range':next==='phases'?'Periodization':'Time range';
  popup.setAttribute('aria-label',title);
  const header=`<header>${next==='custom'?'<button type="button" data-range-back aria-label="Back to time ranges">‹</button>':''}<h3>${title}</h3><button type="button" data-range-close aria-label="Close time range">×</button></header>`;
  if(next==='custom'){
   const base=current.unavailable||!Number.isFinite(current.start)?historyRange():current,start=dateKey(base.start),end=dateKey(base.exclusiveEnd?base.end-1:base.end);
   popup.innerHTML=header+`<form class="anatomy-custom-range"><div class="anatomy-range-scroll"><div class="anatomy-date-fields"><label>From<input type="date" name="start" aria-label="Start date" value="${start}" required></label><label>Through<input type="date" name="end" aria-label="End date" value="${end}" required></label></div><p>Both dates are included. Counts use logged working sets.</p><p data-range-error role="alert" hidden></p></div><footer><button type="submit" class="primary">Apply range</button></footer></form>`;
  }else{
   const list=next==='phases'?phases().map(p=>`<button type="button" data-range-phase="${esc(p.id)}" aria-pressed="${current.key==='phase'&&current.phaseId===p.id}"><span>${esc(p.name||'Untitled phase')}${p.archived?' · archived':''}</span><small>${esc(p.start_date)} – ${esc(p.end_date)}</small></button>`).join('')||'<p>No dated phases yet. Create one in Training → Programming to select it here.</p>':periodGroups.map(group=>`<h4>${group.label}</h4>${group.options.map(([key,label])=>`<button type="button" data-range-preset="${key}" aria-pressed="${current.key===key}">${label}</button>`).join('')}`).join('');
   popup.innerHTML=header+`<div class="anatomy-range-scroll">${next==='phases'?'<p>View logged sets within a saved phase’s dates.</p>':''}${list}</div><footer>${compact&&next==='presets'?'<button type="button" data-range-open="phases">Training phase…</button>':''}<button type="button" data-range-custom>Custom range…</button></footer>`;
  }
  layout();
  // Help decorates/reparents the header after a render; focus once it has settled.
  requestAnimationFrame(()=>{if(popup.isConnected&&!popup.hidden&&mode===next)(popup.querySelector('[aria-pressed=true]')||popup.querySelector('input')||popup.querySelector('[data-range-preset],[data-range-phase]')||popup.querySelector('[data-range-close]'))?.focus({preventScroll:true});});
 }
 rail.addEventListener('click',e=>{const b=e.target.closest('[data-range-open]');if(b){if(!popup.hidden&&anchor===b)close();else open(b.dataset.rangeOpen,b);}},{signal});
 popup.addEventListener('click',e=>{
  if(e.target.closest('[data-range-close]'))return close(true);
  if(e.target.closest('[data-range-back]'))return open('presets',trigger);
  if(e.target.closest('[data-range-open=phases]'))return open('phases',trigger);
  if(e.target.closest('[data-range-custom]'))return open('custom',trigger);
  const preset=e.target.closest('[data-range-preset]'),phase=e.target.closest('[data-range-phase]');
  if(preset||phase){const value=preset?{key:preset.dataset.rangePreset}:{key:'phase',phaseId:phase.dataset.rangePhase};close(true);onChange(value);}
 },{signal});
 popup.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();const data=new FormData(e.target),start=data.get('start'),end=data.get('end');try{dateRange(start,end);close(true);onChange({key:'custom',start,end});}catch(error){const message=popup.querySelector('[data-range-error]');message.textContent=error.message;message.hidden=false;}},{signal});
 popup.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}if(e.key==='Tab'){const items=[...popup.querySelectorAll('button:not(:disabled),input')],first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}},{signal});
 document.addEventListener('pointerdown',e=>{if(!popup.hidden&&!popup.contains(e.target)&&!rail.contains(e.target))close();},{signal});
 document.addEventListener('scroll',e=>{if(!popup.contains(e.target))layout();},{capture:true,passive:true,signal});
 window.addEventListener('resize',layout,{signal});window.visualViewport?.addEventListener('resize',layout,{signal});
 signal.addEventListener('abort',()=>popup.remove(),{once:true});
 function update(active,range){rail.hidden=!active;if(!active){close();return;}current=range;
  const labels={'last-3-months':'Last 3 months',custom:'Custom range',phase:'Phase dates'};trigger.textContent=labels[range.key]||range.label;trigger.title=range.description;trigger.setAttribute('aria-label','Working set time range: '+range.label);phaseTrigger.title=range.key==='phase'?range.label+' · '+range.description:'Choose a saved programming phase';phaseTrigger.setAttribute('aria-pressed',String(range.key==='phase'));
  if(mode==='presets')popup.querySelectorAll('[data-range-preset]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.rangePreset===range.key)));layout();
 }
 return {update,close,layout};
}
