/* Keep the real text field in charge of selection, paste and draft updates. */
(() => {
  'use strict';
  const phones = matchMedia('(pointer: coarse) and (max-width: 699px) and (min-height: 480px)');
  const chatSelector = '#friend-message-draft';
  const searchSelector = 'input[data-search="library"],input[data-search="picker"]';
  const selector = searchSelector + ',' + chatSelector;
  window.WorkoutTextKeyboard = Object.freeze({useForChat: () => phones.matches});
  const pad = document.createElement('div');
  pad.className = 'search-keyboard';
  pad.setAttribute('role', 'group');
  const paths = {
    shift: '<path d="M3 12 12 3l9 9h-5v9H8v-9Z"/>',
    delete: '<path d="M9 5h12v14H9l-7-7Z M12 9l6 6m0-6-6 6"/>',
    globe: '<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/>',
    mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3"/>'
  };
  const escape = text => text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  function key(value, label = value) {
    const html = paths[value] ? `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${paths[value]}</svg>` : escape(label);
    return WorkoutUI.button({action:'search-key', html, attributes:`data-letter="${escape(value)}" aria-label="${escape(label)}"`});
  }
  const letters = row => Array.from(row, letter => key(letter)).join('');
  let field, speech, repeat, repeated, shift, mic, symbols;
  let dock, dockMotion, layoutObserver, systemField, tappedInput;
  function layout(useSymbols = false) {
    symbols = useSymbols;
    const chat = field.matches(chatSelector);
    const rows = symbols ? ['1234567890','@#$%&-+()',`!?.,:;'"/`] : ['qwertyuiop','asdfghjkl','zxcvbnm'];
    const grip = WorkoutUI.button({action:'search-key',className:'keyboard-grip',html:'<span aria-hidden="true"></span>',attributes:'data-letter="dismiss" aria-label="Collapse keyboard" title="Drag down to collapse"'});
    pad.innerHTML = `${grip}<div>${letters(rows[0])}</div><div>${letters(rows[1])}</div>
      <div>${symbols ? '' : key('shift','Shift')}${letters(rows[2])}${key('delete','Backspace')}</div>
      <div>${chat ? key('layout', symbols ? 'ABC' : '123') : ''}${key('globe','System keyboard')}${key('mic','Dictate')}${key('space','space')}${key('done','Done')}</div>`;
    shift = pad.querySelector('[data-letter="shift"]');
    mic = pad.querySelector('[data-letter="mic"]');
    setShift(!field.value);
  }
  function setShift(active) {
    if (!shift) return;
    shift.setAttribute('aria-pressed', String(active));
    for (const button of pad.querySelectorAll('[data-letter]')) {
      const letter = button.dataset.letter;
      if (letter.length === 1) button.textContent = active ? letter.toUpperCase() : letter;
    }
  }
  function stopRepeat() {
    clearTimeout(repeat);
  }
  function stopSpeech() {
    const previous = speech;
    speech = null;
    mic.setAttribute('aria-pressed','false');
    previous?.abort();
  }
  function removeDock() {
    dockMotion?.cancel();
    dockMotion = null;
    layoutObserver?.disconnect();
    dock?.remove();
    document.body.style.removeProperty('--search-keyboard-height');
    dock = null;
  }
  function sizeDock(height, finished) {
    const from = dock.getBoundingClientRect().height;
    dockMotion?.cancel();
    dock.style.height = height + 'px';
    if (window.WorkoutMotion.reduced() || from === height) {
      finished?.();
      return;
    }
    dockMotion = dock.animate([{height: from + 'px'}, {height: height + 'px'}],
      {duration: 240, easing: 'cubic-bezier(.2,.7,.2,1)'});
    dockMotion.onfinish = finished || null;
  }
  function dockInChat(input) {
    const sheet = input.closest('.message-sheet');
    const scroller = sheet.querySelector('.sheet-content');
    const insets = getComputedStyle(sheet);
    let previousHeight = scroller.clientHeight;
    dock = document.createElement('div');
    dock.dataset.chatKeyboard = '';
    dock.dataset.pageSwipe = 'ignore';
    dock.style.marginInline = '-' + insets.paddingLeft + ' -' + insets.paddingRight;
    input.closest('.sheet-footer').append(dock);
    dock.append(pad);
    const targetHeight = () => Math.max(0, pad.offsetHeight + 6 - parseFloat(insets.paddingBottom));
    sizeDock(targetHeight());
    layoutObserver = new ResizeObserver(() => {
      if (!dock || !sheet.isConnected) return;
      if (field === input && parseFloat(dock.style.height) !== targetHeight()) sizeDock(targetHeight());
      if (scroller.scrollHeight - previousHeight - scroller.scrollTop <= 2) scroller.scrollTop = scroller.scrollHeight;
      previousHeight = scroller.clientHeight;
    });
    layoutObserver.observe(scroller);
    layoutObserver.observe(pad);
  }
  function dockInSearch(input) {
    dock = document.createElement('div');
    dock.dataset.searchKeyboardDock = '';
    dock.dataset.pageSwipe = 'ignore';
    document.body.append(dock);
    dock.append(pad);
    const updateInset = () => document.body.style.setProperty('--search-keyboard-height',dock.offsetHeight+'px');
    sizeDock(pad.offsetHeight);
    updateInset();
    layoutObserver = new ResizeObserver(() => {
      if (!dock?.hasAttribute('data-search-keyboard-dock')) return;
      if (field === input && parseFloat(dock.style.height) !== pad.offsetHeight) sizeDock(pad.offsetHeight);
      updateInset();
    });
    layoutObserver.observe(dock);
    layoutObserver.observe(pad);
  }
  function close(animate = false) {
    if (!field) return;
    stopRepeat();
    stopSpeech();
    observer.disconnect();
    if (dock && animate === true && dock.isConnected) {
      dock.inert = true;
      sizeDock(0, removeDock);
    } else {
      removeDock();
      pad.remove();
    }
    field.removeAttribute('inputmode');
    field = null;
  }
  const observer = new MutationObserver(() => {
    if (field && (!field.isConnected || field.closest('[inert]'))) close();
  });
  function systemKeyboard() {
    const input = field;
    const {selectionStart, selectionEnd} = input;
    close();
    input.blur();
    systemField = input;
    input.addEventListener('blur', () => { if (systemField === input) systemField = null; }, {once:true});
    input.focus({preventScroll:true});
    input.setSelectionRange(selectionStart, selectionEnd);
  }
  function edit(text) {
    let start = field.selectionStart;
    const end = field.selectionEnd;
    if (!text && start === end) {
      if (!start) return;
      const prefix = field.value.slice(0,start);
      start = Intl.Segmenter ? new Intl.Segmenter().segment(prefix).containing(start - 1).index
        : start - Array.from(prefix).pop().length;
    }
    if (field.maxLength >= 0 && field.value.length - (end - start) + text.length > field.maxLength) return;
    field.setRangeText(text, start, end, 'end');
    field.dispatchEvent(new InputEvent('input', {bubbles:true, data:text || null,
      inputType:text ? 'insertText' : 'deleteContentBackward'}));
    setShift(!field.value);
  }
  function dictate() {
    if (speech) return stopSpeech();
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return systemKeyboard();
    try {
      const session = speech = new Recognition();
      session.lang = navigator.language;
      session.onresult = event => {
        if (speech === session) edit(event.results[0][0].transcript);
      };
      session.onerror = () => {
        if (speech !== session) return;
        stopSpeech();
        mic.setAttribute('aria-label','Use system dictation');
        mic.dataset.fallback = 'true';
        pad.querySelector('[data-letter="space"]').textContent = 'Use globe for dictation';
      };
      session.onend = () => {
        if (speech === session) {
          speech = null;
          mic.setAttribute('aria-pressed','false');
        }
      };
      session.start();
      mic.setAttribute('aria-pressed','true');
    } catch {
      systemKeyboard();
    }
  }
  // Keep the result under the finger until click. Blur would expand the sheet on mousedown.
  document.addEventListener('mousedown', event => {
    if (field && (pad.contains(event.target) || event.target.closest('.sheet button, [data-search-results] button')))
      event.preventDefault();
  }, true);
  let gripPress;
  pad.addEventListener('pointerdown', event => {
    const grip = event.target.closest('.keyboard-grip');
    if (!grip || !event.isPrimary || event.button !== 0) return;
    gripPress = {id:event.pointerId,y:event.clientY};
    grip.setPointerCapture(event.pointerId);
  });
  pad.addEventListener('pointerup', event => {
    if (gripPress?.id !== event.pointerId) return;
    const down = event.clientY - gripPress.y;
    gripPress = null;
    if (down >= 24 && field) {field.blur();close(true);}
  });
  pad.addEventListener('pointercancel', () => {gripPress = null;});
  pad.addEventListener('pointerdown', event => {
    repeated = false;
    if (event.target.closest('[data-letter="delete"]')) {
      stopRepeat();
      repeat = setTimeout(function erase() {
        repeated = true;
        stopSpeech();
        edit('');
        if (field.selectionStart) repeat = setTimeout(erase, 90);
      }, 420);
    }
  });
  for (const type of ['pointerup','pointercancel','pointerleave']) pad.addEventListener(type, stopRepeat);
  pad.addEventListener('click', event => {
    event.stopPropagation();
    const value = event.target.closest('[data-letter]')?.dataset.letter;
    if (!field || !value) return;
    if (value === 'globe' || (value === 'mic' && mic.dataset.fallback)) return systemKeyboard();
    if (value === 'mic') return dictate();
    stopSpeech();
    if (value === 'layout') {
      layout(!symbols);
    } else if (value === 'done' || value === 'dismiss') {
      field.blur();
      close(true);
    } else if (value === 'shift') {
      setShift(shift.getAttribute('aria-pressed') !== 'true');
    } else if (value === 'delete') {
      if (!repeated) edit('');
    } else {
      edit(value === 'space' ? ' ' : event.target.textContent);
    }
  });
  document.addEventListener('pointerdown', event => {
    tappedInput = null;
    if (pad.contains(event.target) || event.target === field) return;
    const input = event.target;
    if (!phones.matches || input === systemField || !input.matches(selector)) return;
    if (input.matches(chatSelector) || document.documentElement.dataset.appearanceTheme === 'graphite') {
      tappedInput = input;
      input.inputMode = 'none';
    }
  }, true);
  function open(input) {
    if (input === field) return;
    close();
    removeDock();
    field = input;
    const chat = input.matches(chatSelector);
    input.inputMode = 'none';
    input.focus({preventScroll:true});
    layout();
    pad.setAttribute('aria-label', chat ? 'Message keyboard' : 'Exercise search keyboard');
    if (chat) dockInChat(input);
    else dockInSearch(input);
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['inert']});
    if (chat) return;
    requestAnimationFrame(() => {
      if (field === input && field.getBoundingClientRect().bottom > innerHeight - pad.offsetHeight)
        field.scrollIntoView({block:'center'});
    });
  }
  document.addEventListener('focusin', event => {
    const input = event.target;
    if (phones.matches && input.matches(chatSelector) && input !== systemField && input !== tappedInput) open(input);
  });
  document.addEventListener('pointercancel', () => { tappedInput = null; }, true);
  // Wait for the tap to land before moving the composer or resizing search results.
  document.addEventListener('click', event => {
    const input = event.target;
    tappedInput = null;
    if (pad.contains(input) || input === field) return;
    if (field && input.closest('.message-compose .primary')) return;
    if (field) close(true);
    if (input.matches(selector) && input.inputMode === 'none' && phones.matches) open(input);
  }, true);
  document.addEventListener('focusout', event => {
    if (event.target.matches(selector) && event.target !== field) event.target.removeAttribute('inputmode');
    if ((event.target === field || pad.contains(event.target)) && event.relatedTarget !== field && !pad.contains(event.relatedTarget)) close(true);
  });
  document.addEventListener('keydown', event => {
    if (field && ['Escape','Enter'].includes(event.key) && event.target === field) {
      event.preventDefault();
      event.stopPropagation();
      field.blur();
    }
  }, true);
  phones.addEventListener('change', () => {
    close();
    for (const input of document.querySelectorAll(chatSelector)) {
      if (phones.matches) input.inputMode = 'none';
      else input.removeAttribute('inputmode');
    }
  });
  window.addEventListener('blur', close);
})();
