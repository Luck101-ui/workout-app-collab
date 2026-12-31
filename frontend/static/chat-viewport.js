/* System keyboards can both shrink and pan the visual viewport. Keep
   the app bar at the layout viewport's bottom, behind the keyboard. */
(() => {
  'use strict';
  const viewport = window.visualViewport;
  const fields = '.ask-composer textarea, #friend-message-draft';
  const liveField = () => document.activeElement?.matches(fields) ? document.activeElement : null;
  let active, frame, release, swipe, initial;
  let restingChat;
  function forgetRestingChat(){
    restingChat?.host.style.removeProperty('--chat-rest-height');
    restingChat=null;
  }
  function measure(field) {
    const sheet = field.closest('.message-sheet');
    const host=field.closest('.ask-screen');
    if(host?.querySelector(':scope > [data-pro-chat]') && matchMedia('(pointer: coarse)').matches && viewport?.scale===1){
      // Capture the actual resting screen before WebKit reserves space for
      // its keyboard accessory bar. A second focus may still report less.
      restingChat={host,width:innerWidth,height:host.getBoundingClientRect().height};
      host.style.setProperty('--chat-rest-height',restingChat.height+'px');
    }
    initial = {width:innerWidth, height:innerHeight, top:sheet?.getBoundingClientRect().top};
  }

  function reset() {
    clearTimeout(release);
    if (!active) return;
    const {host, observer} = active;
    observer.disconnect();
    host.removeAttribute('data-chat-typing');
    host.style.removeProperty('--chat-pan');
    host.style.removeProperty('--chat-inset');
    active = null;
    if (host.querySelector(':scope > [data-pro-chat]') && host.isConnected && window.scrollY) {
      window.scrollTo({top:0,behavior:'instant'});
    }
  }

  function begin(field) {
    const sheet = field.closest('.message-sheet');
    const host = sheet ? sheet.closest('.modal-backdrop') : field.closest('.ask-screen');
    if (!host || active?.field === field) return;
    reset();
    const scroll = sheet ? sheet.querySelector('.sheet-content') : document.scrollingElement;
    const height = () => sheet ? scroll.clientHeight : scroll.scrollHeight;
    let previous = height();
    // Follow the newest message only if the reader was already at the end.
    const observer = new ResizeObserver(() => {
      // Pro chats follow their own scrolling transcript as the keyboard resizes it.
      if (host.querySelector(':scope > [data-pro-chat]')) return;
      const oldEnd = sheet ? scroll.scrollHeight - previous : previous - scroll.clientHeight;
      if (scroll.scrollTop >= oldEnd - 24 && !host.querySelector('.ask-welcome')) {
        scroll.scrollTop = scroll.scrollHeight;
      }
      previous = height();
    });
    observer.observe(sheet ? scroll : host);
    active = {host, sheet, field, observer};
  }

  function update() {
    frame = 0;
    const field = liveField();
    if (!viewport || Math.abs(viewport.scale - 1) > .02) return reset();
    if (active && !active.field.isConnected) reset();
    const lost = innerHeight - viewport.height;
    // Exclude a hardware keyboard and minor changes to the browser chrome.
    // Some embedded browsers resize the layout viewport itself. Compare
    // against focus time only while the phone remains in the same orientation.
    const resized = initial?.width===innerWidth && initial.height-innerHeight>=90 &&
      matchMedia('(pointer: coarse)').matches;
    if (lost < 90 && !resized) return reset();
    if (field) begin(field);
    if (!active) return;
    const {host, sheet} = active;
    const pan = Math.max(0, viewport.offsetTop);
    // Messages is a sheet. Its bottom can already be above the screen edge.
    const rect = sheet?.getBoundingClientRect();
    const top = host.getBoundingClientRect().top;
    const shift = resized && sheet && initial.top!=null ? initial.top - (rect.top-top) : 0;
    const inset = sheet ? rect.bottom - top + shift - viewport.height : lost - pan;
    host.style.setProperty('--chat-pan',(pan+shift)+'px');
    host.style.setProperty('--chat-inset',Math.max(0,inset)+'px');
    host.setAttribute('data-chat-typing','');
  }
  function schedule() {
    if (!frame && (active || liveField())) frame = requestAnimationFrame(update);
  }
  viewport?.addEventListener('resize',schedule);
  viewport?.addEventListener('scroll',schedule);
  window.addEventListener('resize',()=>{
    if(restingChat && (!restingChat.host.isConnected || restingChat.width!==innerWidth ||
      innerHeight>restingChat.height+1 || (!active && !liveField() && restingChat.height-innerHeight>=90))){
      forgetRestingChat();
    }
    schedule();
  });
  window.addEventListener('pagehide',()=>{reset();forgetRestingChat();});
  window.addEventListener('pageshow',schedule);
  document.addEventListener('focusin',event=>{
    if (!event.target.matches?.(fields)) return;
    clearTimeout(release);
    if (!active) measure(event.target);
    schedule();
  });
  document.addEventListener('focusout',event=>{
    if (!event.target.matches?.(fields)) return;
    // Let iOS finish closing before returning the tab bar. Some browsers
    // skip the final resize when the focused field was replaced.
    clearTimeout(release);
    release = setTimeout(()=>{if (!liveField()) reset();},400);
    schedule();
  });

  // A send tap should keep the insertion point. Leave all other controls
  // and native text selection alone.
  document.addEventListener('mousedown',event=>{
    if (liveField() && event.target.closest('.message-compose .primary, .ask-composer [data-kind=send]')) event.preventDefault();
  });
  document.addEventListener('click',event=>{
    const field = liveField();
    if (field && !event.target.closest('input,textarea,button,a,select,summary,label,[contenteditable]')) field.blur();
  });
  document.addEventListener('keydown',event=>{
    if (event.target.id==='friend-message-draft' && !event.isComposing && ['Escape','Enter'].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      event.target.blur();
    }
  },true);
  document.addEventListener('touchstart',event=>{
    swipe = null;
    const field = liveField();
    if (!field || event.touches.length!==1 || event.target.closest('input,textarea,button,a,select,summary')) return;
    if (!event.target.closest('.ask-thread,.ask-footer,.message-sheet .sheet-content,.message-sheet .sheet-footer')) return;
    const {clientX:x,clientY:y} = event.touches[0];
    swipe = {field,x,y};
  },{passive:true});
  document.addEventListener('touchmove',event=>{
    if (!swipe) return;
    const {field,x,y} = swipe;
    const point = event.touches[0];
    if (event.touches.length!==1 || Math.abs(point.clientX-x)>32 || point.clientY<y-10) swipe=null;
    else if (point.clientY-y>48) {
      swipe=null;
      if (liveField()===field) field.blur();
    }
  },{passive:true});
})();
