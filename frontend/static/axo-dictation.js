// Recording stays in memory. Only the editable transcript enters the chat draft.
window.WorkoutAxoDictation = (() => {
  let worker, session, idleTimer, ready = false, offered = false;
  const scope = () => document.querySelector('#app > .ask-screen');
  function display(message, label, recording = false) {
    const screen = scope();
    const button = screen?.querySelector('[data-kind=voice]');
    if (!button) return;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(recording));
    screen.querySelector('[data-voice-status]').textContent = message;
  }
  function releaseWorker() {
    clearTimeout(idleTimer);
    worker?.terminate();
    worker = null;
    ready = false;
  }
  function clean(job) {
    clearTimeout(job.limit);
    clearTimeout(job.timeout);
    if (job.recorder?.state === 'recording') job.recorder.stop();
    job.stream?.getTracks().forEach(track => track.stop());
    if (job.audio && job.audio.state !== 'closed') job.audio.close().catch(()=>{});
    job.chunks = [];
  }
  function finish(job, message) {
    if (job !== session) return;
    session = null;
    clean(job);
    if (ready) idleTimer = setTimeout(releaseWorker,120000);
    display(message, 'Dictate a question');
  }
  function cancel() {
    offered = false;
    if (!session) return;
    releaseWorker();
    finish(session,'');
  }
  function failed(job, message) {
    if (job !== session) return;
    releaseWorker();
    finish(job,message);
  }
  function guard(job, delay) {
    clearTimeout(job.timeout);
    job.timeout = setTimeout(()=>failed(job,'Voice timed out. Tap the microphone to retry.'),delay);
  }
  function prepare(job) {
    const downloaded = new Map();
    worker = new Worker('/axo-voice/whisper-v1/transcribe.js',{type:'module'});
    worker.onerror = () => failed(session || job,'Voice could not load. Check your connection and try again.');
    worker.onmessage = ({data}) => {
      const active = session;
      if (!active) return;
      if (data.error) return failed(active,'Voice could not finish. Tap the microphone to retry.');
      if (data.file) {
        downloaded.set(data.file,data.loaded);
        const mb = Math.floor([...downloaded.values()].reduce((a,b)=>a+b,0)/1e6);
        display('Preparing English voice · '+mb+' MB loaded','Cancel voice setup');
        guard(active,120000);
      } else if (data.ready) {
        ready = true;
        finish(active,'Voice ready. Tap the microphone to speak.');
      } else if (typeof data.text === 'string') {
        if (!active.area.isConnected) return cancel();
        const area = active.area;
        const prefix = area.value && !/\s$/.test(area.value) ? ' ' : '';
        const addition = (prefix+data.text).slice(0,area.maxLength-area.value.length);
        if (data.text && addition.trim()) {
          area.value += addition;
          area.dispatchEvent(new Event('input',{bubbles:true}));
        }
        finish(active,!data.text?'No speech detected. Try again.':addition.length < prefix.length+data.text.length?'Draft limit reached. Review before sending.':'Review your words, then tap Send.');
      }
    };
    display('Preparing English voice…','Cancel voice setup');
    guard(job,120000);
    worker.postMessage({});
  }
  async function transcribe(job) {
    job.stream.getTracks().forEach(track=>track.stop());
    if (job !== session) return;
    clearTimeout(job.limit);
    job.phase = 'transcribing';
    display('Transcribing on this device…','Cancel transcription');
    guard(job,120000);
    try {
      const blob = new Blob(job.chunks,{type:job.recorder.mimeType});
      job.chunks = [];
      const decoded = await job.audio.decodeAudioData(await blob.arrayBuffer());
      const offline = new OfflineAudioContext(1,Math.max(1,Math.ceil(decoded.duration*16000)),16000);
      const source = offline.createBufferSource();
      source.buffer = decoded;
      source.connect(offline.destination);
      source.start();
      const samples = (await offline.startRendering()).getChannelData(0);
      if (job !== session) return;
      if (!samples.some(value=>Math.abs(value)>0.003)) return finish(job,'No speech detected. Try again.');
      worker.postMessage({samples},[samples.buffer]);
    } catch { failed(job,'Could not read that recording. Try speaking again.'); }
  }
  async function tap() {
    if (session) {
      if (session.recorder?.state === 'recording') session.recorder.stop();
      else cancel();
      return;
    }
    const area = scope()?.querySelector('.ask-composer textarea');
    if (!area) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder || !window.Worker) {
      display('Voice recording is unavailable in this browser. You can type your question.','Dictate a question');
      return;
    }
    if (!ready && !offered && !window.WorkoutNative) {
      offered = true;
      display('Enable English dictation? Tap the microphone again to load the voice pack (41 MB plus runtime).','Load English voice');
      return;
    }
    clearTimeout(idleTimer);
    const job = session = {area,chunks:[]};
    try {
      if (!ready) return prepare(job);
      display('Waiting for microphone permission…','Cancel dictation');
      job.audio = new AudioContext();
      const stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (session !== job) {stream.getTracks().forEach(track=>track.stop());return;}
      job.stream = stream;
      job.recorder = new MediaRecorder(stream);
      job.recorder.ondataavailable = e=>{if (session===job && e.data.size) job.chunks.push(e.data);};
      job.recorder.onerror = ()=>failed(job,'The microphone stopped. Try again.');
      job.recorder.onstop = ()=>transcribe(job);
      job.recorder.start();
      display('Listening · tap to stop (up to 30 seconds).','Stop dictation',true);
      job.limit=setTimeout(()=>{if(job.recorder.state==='recording')job.recorder.stop();},30000);
    } catch(error) {
      finish(job,error.name==='NotAllowedError'?'Microphone permission is off. Allow it in site settings or type your question.':'Voice is unavailable. Check the microphone and try again.');
    }
  }
  window.addEventListener('pagehide',cancel);
  document.addEventListener('visibilitychange',()=>{if (document.hidden) cancel();});
  return {tap,cancel,mounted(){if(session && !session.area.isConnected)cancel();}};
})();
