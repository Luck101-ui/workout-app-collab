/* One scrim for the active modal layer. No ownership of dismissal or drafts. */
(() => {
  'use strict';
  const selector='.modal-backdrop:not(.onboarding-backdrop),.planner-modal-overlay,dialog';
  let dialogs=[];
  function sync(changed=[]) {
    window.WorkoutMotion?.interruptPageForPopup();
    const native=[...document.querySelectorAll('dialog')].filter(d=>d.matches(':modal'));
    dialogs=dialogs.filter(d=>native.includes(d)&&!changed.includes(d));
    for(const d of [...native.filter(d=>!changed.includes(d)),...changed.filter(d=>native.includes(d))])if(!dialogs.includes(d))dialogs.push(d);
    const layers=[...document.querySelectorAll('.modal-backdrop:not(.onboarding-backdrop),.planner-modal-overlay')].filter(e=>!e.closest('.gesture-background'));
    // Native modal dialogs are in the browser top layer; other overlays use z-index.
    const top=dialogs.at(-1)||layers.sort((a,b)=>(parseInt(getComputedStyle(a).zIndex)||0)-(parseInt(getComputedStyle(b).zIndex)||0)).at(-1);
    for(const layer of [...layers,...native])layer.toggleAttribute('data-modal-covered',layer!==top);
  }
  const containsLayer=node=>node.nodeType===1&&(node.matches(selector)||node.querySelector(selector));
  new MutationObserver(records=>{
    const changed=records.filter(r=>r.type==='attributes').map(r=>r.target);
    if(changed.length||records.some(r=>[...r.addedNodes,...r.removedNodes].some(containsLayer)))sync(changed);
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
  sync();
})();
