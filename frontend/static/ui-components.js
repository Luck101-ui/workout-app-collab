/* Shared presentation only. Callers retain events, drafts, focus and persistence.
 * html/body/footer/attributes accept trusted application markup; escape user text.
 * className is the migration adapter. New controls use variant and modifiers. */
(() => {
  'use strict';
  const contracts = window.WorkoutUIContracts;
  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function button({action, html, variant='text', modifiers=[], className, attributes='', namespace='action'}) {
    if (!contracts.button.namespaces.includes(namespace)) throw new Error('Unknown button action namespace: '+namespace);
    if (!Object.hasOwn(contracts.button.variants, variant)) throw new Error('Unknown button variant: '+variant);
    if (!Array.isArray(modifiers) || modifiers.some(v => !contracts.button.modifiers.includes(v))) throw new Error('Unknown button modifier');
    const classes = className === undefined ? [contracts.button.variants[variant], ...modifiers].join(' ') : className;
    return `<button type="button" class="${escape(classes)}" data-${namespace}="${escape(action)}" ${attributes}>${html}</button>`;
  }
  function sheet({title, body, footer='', large=false, headerRight='', headerLeft='', variant='app', className='', headingHidden=false, nativeDialog=false, closeAction}) {
    if (!Object.hasOwn(contracts.sheet.variants, variant)) throw new Error('Unknown sheet variant: '+variant);
    const c = contracts.sheet.variants[variant];
    if (c.compact) {
      const panel=c.panel+(className?' '+escape(className):'');
      const content=`<${c.headingTag} class="${headingHidden?'sr-only':c.heading}"><h2>${escape(title)}</h2></${c.headingTag}><div class="${c.body}">${body}</div>`;
      if (nativeDialog) return `<dialog class="${panel}" aria-label="${escape(title)}">${content}</dialog>`;
      return `<div class="modal-backdrop ${c.overlay}" data-${c.namespace}="${c.backdropAction}"><section class="sheet ${panel}" role="dialog" aria-modal="true" aria-label="${escape(title)}" tabindex="-1">${content}</section></div>`;
    }
    const heading = headingHidden ? '' : `<${c.headingTag} class="${c.heading} sheet-heading"><span class="sheet-heading-side">${headerLeft}</span><h2>${escape(title)}</h2><span class="sheet-heading-side">${headerRight}</span></${c.headingTag}>`;
    return `<div class="${c.overlay}" data-${c.namespace}="${c.backdropAction}"><section class="${c.panel} ${large?'large':''}${className?' '+escape(className):''}" role="dialog" aria-modal="true" aria-label="${escape(title)}"><div class="sheet-drag-region" data-sheet-drag-region><button type="button" class="sheet-grabber" data-${c.namespace}="${escape(closeAction ?? c.closeAction)}" aria-label="${variant==='settings'?'Close Settings sheet':'Close sheet'}" title="Drag down to close"><span class="${c.handle}"></span></button>${heading}</div><div class="${c.body}">${body}</div>${footer?`<${c.footerTag} class="${c.footer}">${footer}</${c.footerTag}>`:''}</section></div>`;
  }
function sizeControl(value,setup=false){
 const {sizeRange,textSize,sizePosition}=window.WorkoutAppearance;
 const size=textSize(value),id=setup?'setup-size':'accessibility-size';
 return `<div class="size-control"><label for="${id}">Text and icon size</label><output for="${id}">${size}%</output><input type="range" id="${id}" ${setup?'data-setup-field="textSize"':'data-setting="textSize"'} min="${sizePosition(sizeRange.min)}" max="${sizeRange.max}" step="1" value="${sizePosition(size)}" aria-valuemin="${sizeRange.min}" aria-valuemax="${sizeRange.max}" aria-valuenow="${size}" aria-valuetext="${size}%"><div aria-hidden="true"><span>Small</span><span>Large</span></div></div>`;
}
  window.WorkoutUI = Object.freeze({button, sheet, sizeControl});
})();
