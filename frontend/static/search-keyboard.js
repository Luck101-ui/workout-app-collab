/* Keep the real search field in charge of selection, paste and result filtering. */
(() => {
  'use strict';
  const phones = matchMedia('(pointer: coarse) and (max-width: 699px) and (min-height: 480px)');
  const selector = 'input[data-search="library"],input[data-search="picker"]';
  const pad = document.createElement('div');
  pad.className = 'search-keyboard';
  pad.setAttribute('role', 'group');
  pad.setAttribute('aria-label', 'Exercise search keyboard');
  const paths = {
    shift: '<path d="M3 12 12 3l9 9h-5v9H8v-9Z"/>',
    delete: '<path d="M9 5h12v14H9l-7-7Z M12 9l6 6m0-6-6 6"/>',
    globe: '<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/>',
    mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3"/>'
  };
  function key(value, label = value) {
    const html = paths[value] ? `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${paths[value]}</svg>` : label;
    return WorkoutUI.button({action:'search-key', html, attributes:`data-letter="${value}" aria-label="${label}"`});
  }
  const letters = row => Array.from(row, letter => key(letter)).join('');
  pad.innerHTML = `<div>${letters('qwertyuiop')}</div>
    <div>${letters('asdfghjkl')}</div>
    <div>${key('shift','Shift')}${letters('zxcvbnm')}${key('delete','Backspace')}</div>
    <div>${key('globe','System keyboard')}${key('mic','Dictate')}${key('space','space')}${key('done','Done')}</div>`;
  const shift = pad.querySelector('[data-letter="shift"]');
  const mic = pad.querySelector('[data-letter="mic"]');
  let field, speech, repeat, repeated;
  function setShift(active) {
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
  function close() {
    if (!field) return;
    stopRepeat();
    stopSpeech();
    observer.disconnect();
    pad.remove();
    document.body.style.removeProperty('--search-keyboard-height');
    field.removeAttribute('inputmode');
    field = null;
  }
  const observer = new MutationObserver(() => {
    if (!field?.isConnected || field.closest('[inert]')) close();
  });
  function systemKeyboard() {
    const input = field;
    const {selectionStart, selectionEnd} = input;
    close();
    input.blur();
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
    if (value === 'done') {
      field.blur();
      close();
    } else if (value === 'shift') {
      setShift(shift.getAttribute('aria-pressed') !== 'true');
    } else if (value === 'delete') {
      if (!repeated) edit('');
    } else {
      edit(value === 'space' ? ' ' : event.target.textContent);
    }
  });
  document.addEventListener('pointerdown', event => {
    if (pad.contains(event.target) || event.target === field) return;
    const input = event.target;
    if (!input.matches(selector) || !phones.matches || document.documentElement.dataset.appearanceTheme !== 'graphite') return;
    input.inputMode = 'none';
  }, true);
  // Resize the picker only after the tap lands, so its filters cannot move under the finger.
  document.addEventListener('click', event => {
    const input = event.target;
    if (field && !pad.contains(input) && input !== field) close();
    if (!input.matches(selector) || input.inputMode !== 'none' || input === field) return;
    close();
    field = input;
    input.focus({preventScroll:true});
    setShift(!field.value);
    delete mic.dataset.fallback;
    mic.setAttribute('aria-label','Dictate');
    pad.querySelector('[data-letter="space"]').textContent = 'space';
    document.body.append(pad);
    document.body.style.setProperty('--search-keyboard-height', pad.offsetHeight+'px');
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['inert']});
    requestAnimationFrame(() => {
      if (field && field.getBoundingClientRect().bottom > pad.getBoundingClientRect().top)
        field.scrollIntoView({block:'center'});
    });
  }, true);
  document.addEventListener('focusout', event => {
    if (event.target.matches(selector) && event.target !== field) event.target.removeAttribute('inputmode');
    if ((event.target === field || pad.contains(event.target)) && event.relatedTarget !== field && !pad.contains(event.relatedTarget)) close();
  });
  document.addEventListener('keydown', event => {
    if (field && ['Escape','Enter'].includes(event.key) && event.target === field) {
      event.preventDefault();
      event.stopPropagation();
      field.blur();
    }
  }, true);
  phones.addEventListener('change', close);
  window.addEventListener('blur', close);
})();
