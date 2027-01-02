/* Quick Help reads the guide and writes only the current profile’s conversation history. */
(() => {
  'use strict';
  const axoFace=`<svg class="icon axo-help-icon" viewBox="0 0 36 36" aria-hidden="true" focusable="false"><g fill="#aa87ad" stroke="none"><path d="M7 11C4.6 10.8 3.5 9.2 2.9 8.1C2.2 6.7 .8 7.5 1.3 9.1C2.1 11.9 4.2 13.6 6.7 14ZM6.5 16C4.6 16.4 3.3 16 2 15.2C.6 14.3 .1 15.8 1.2 17C2.6 18.5 4.5 19.2 6.5 18.9ZM7 21C4.8 22.2 3.5 22.5 2 22.2C.5 21.9 .5 23.5 2 24.1C4.2 25 6.3 24 8 23Z"/><g transform="translate(36 0) scale(-1 1)"><path d="M7 11C4.6 10.8 3.5 9.2 2.9 8.1C2.2 6.7 .8 7.5 1.3 9.1C2.1 11.9 4.2 13.6 6.7 14ZM6.5 16C4.6 16.4 3.3 16 2 15.2C.6 14.3 .1 15.8 1.2 17C2.6 18.5 4.5 19.2 6.5 18.9ZM7 21C4.8 22.2 3.5 22.5 2 22.2C.5 21.9 .5 23.5 2 24.1C4.2 25 6.3 24 8 23Z"/></g></g><ellipse class="axo-face-fill" cx="18" cy="18" rx="12.4" ry="11.6" fill="#ddcce2" stroke="none"/><g fill="#332d36" stroke="none"><circle cx="13.6" cy="19" r="1.05"/><circle cx="22.4" cy="19" r="1.05"/><rect x="16.4" y="24" width="3.2" height="1.25" rx=".625"/></g><g class="axo-help-question" transform="translate(-1.15 6.8)"><circle cx="30.2" cy="6.2" r="5.6" fill="#79567f"/><path fill="#fff" d="M27.6 4.2c.2-1.5 1.2-2.3 2.7-2.3 1.6 0 2.7.9 2.7 2.3 0 1.1-.6 1.7-1.3 2.2-.6.4-.9.7-.9 1.4h-1.5c0-1.2.4-1.7 1.1-2.2.6-.4 1-.7 1-1.3 0-.5-.4-.9-1.1-.9-.6 0-1 .4-1.1 1Z"/><circle cx="30.05" cy="9.6" r=".85" fill="#fff"/></g></svg>`;
  const key = 'workout.askAxo.v1';
  const titles = {
    guide: 'Browse help topics',
    routine: 'Choose a routine for me',
    today: 'What should I do today?',
    exercise: 'Explain an exercise',
    sets: 'What are sets and reps?',
    chat:'Axo Pro chat',pro:'Which Pro plan fits me?',draft:'Draft',term:'Training terms',recap:'Last workout',clarify:'Training question'
  };
  const goals = {
    consistency: 'Build a habit',
    strength: 'Get stronger',
    hypertrophy: 'Build muscle',
    health: 'Improve general fitness'
  };
  const language=window.WorkoutAxoLanguage;
  const {displayName}=window.WorkoutExerciseIdentity;
  const guide=window.WorkoutAxoGuide;
  let host, current, history = [], more = false, blankDraft='', draftTimer;
  let lastSaved, searchTurn=0;
  const modes={simple:'Help Search',pro:'Axo Pro'};
  const models={'gpt-6.1-terra':'GPT-6.1 Terra','gpt-6.3-astra':'GPT-6.3 Astra'};
  const modelDetails={'gpt-6.1-terra':'Everyday questions and quick explanations.','gpt-6.3-astra':'Detailed reasoning for more complex questions.'};
  let model='gpt-6.1-terra';
  const permissions={ask:'Ask each time',never:'Never share',allow:'Allow relevant data'};
  let mode='simple', permission='ask';
  const preview=()=>mode!=='simple';
  let pendingChat=null,localActivity=null;
  const chatEnabled=()=>mode==='pro'&&!window.WorkoutNative&&window.WorkoutAccounts?.context?.account?.kind==='owner';
  const planFollowUp=()=>{
    const last=current?.messages?.at(-1);
    return last?.local&&(['today','schedule','week-view'].includes(last.card?.kind)||last.askDate===true);
  };
  const calendarAnswer=text=>window.WorkoutAxoCalendar.query(text);
  function trainingRequest(text){
    const training=window.WorkoutAxoTraining;
    const last=current?.topic==='chat'?current.messages?.at(-1)?.card:null;
    const timer=host?.training.timer();
    const tool=window.WorkoutAxoIntents.direct(text,last,timer?.running||timer?.paused);
    if(tool)return {kind:'assistant-action',tool};
    if(window.WorkoutAxoActions.namedItem(text,host.training))return {kind:'assistant-action',tool:'find'};
    if(!current||current.topic==='chat'||current.topic==='draft'){
      const followUp=training.weekFollowUp(text,current?.messages);
      if(followUp)return followUp;
    }
    const guided=window.WorkoutAxoDrafts,kind=training.intent(text,planFollowUp())||guided.creation(text);
    if(kind)return {kind};
    if(guided.reply(text,last)){
      const switchTo=guided.creation('make '+text);
      return {kind:switchTo||last.draft.kind,continueDraft:true};
    }
    return {kind:calendarAnswer(text)?'calendar':null};
  }
  let prediction=null,previewTimer,interpreting=null;
  function predict(text){
    if(prediction?.text===text)return prediction.promise;
    const entry={text,tool:null};
    entry.promise=window.WorkoutAxoIntents.semantic(text).then(tool=>{entry.tool=tool;return tool;});
    prediction=entry;return entry.promise;
  }
  function refreshSend(){
    const footer=live()?.querySelector('.ask-footer');
    if(!footer)return;
    const note=footer.querySelector('[data-pro-preview]');
    if(note)note.textContent=previewNote();
    footer.querySelector('[data-kind=send]').disabled=sendBlocked()||!draft().trim();
  }
  function syncLocalActivity(){
    const section=live()?.querySelector('.ask-thread');
    if(!section)return;
    const job=localActivity;
    let line=section.querySelector('[data-local-activity]');
    if(!job||job.thread!==current||job.mode!==mode||job.turn!==searchTurn){
      line?.remove();return;
    }
    rememberPosition();
    if(!line){
      line=document.createElement('p');
      line.dataset.localActivity='';line.dataset.axoActivity='';
      line.setAttribute('role','status');line.setAttribute('aria-atomic','true');
      section.append(line);
    }
    if(line.textContent!==job.label)line.textContent=job.label;
    if(followLatest)positionTranscript();
  }
  async function withActivity(label,run){
    const job={thread:current,mode,turn:searchTurn,label};
    localActivity=job;syncLocalActivity();
    try{return await run(next=>{
      if(localActivity===job){job.label=next;syncLocalActivity();}
    });}
    finally{if(localActivity===job){localActivity=null;syncLocalActivity();}}
  }
  function providerActivity(chat){
    return chat.webSearching?'Searching the web…':chat.received?'':'Thinking…';
  }
  function updateProviderActivity(chat){
    if(current!==chat.thread||pendingChat!==chat)return;
    const line=live()?.querySelector('[data-provider-activity]');
    if(!line)return;
    const label=providerActivity(chat);
    if(line.textContent===label&&line.hidden===!label)return;
    rememberPosition();
    line.textContent=label;
    line.hidden=!label;
    if(followLatest)positionTranscript();
  }
  function previewIntent(){
    clearTimeout(previewTimer);
    const text=draft().trim();
    if(!preview()||chatEnabled()||trainingRequest(text).kind||!window.WorkoutAxoIntents.candidate(text))return;
    previewTimer=setTimeout(()=>predict(text).then(()=>{if(draft().trim()===text)refreshSend();}),350);
  }
  const localLookup=text=>['assistant-action','today','schedule','week-view','confirm-week','which-date','calendar','week','template','workout'].includes(trainingRequest(text).kind)||(prediction?.text===text.trim()&&!!prediction.tool);
  const sendBlocked=()=>!!pendingChat||(interpreting&&interpreting.thread===current)||preview()&&!chatEnabled()&&!localLookup(draft());
  const previewNote=()=>localLookup(draft())?'Answered on this device':'Pro preview · Sending is unavailable';
  const modeLabel=()=>modes[mode];
  const placeholder=()=>chatEnabled()?'Message Axo…':preview()?'Draft for '+modes[mode]+'…':'Search the app guide…';
  const sendingHere=()=>pendingChat && pendingChat.thread===current;
  // Keep the submitted draft recoverable on reload until the user starts another.
  const draft=()=>sendingHere()&&!pendingChat.edited?'':current?.draft||(!current?blankDraft:'');
  function init(adapter) {
    host = adapter;
    document.addEventListener('change',event=>{
      const field=event.target;
      if(!field.dataset.axoField||!field.closest('.ask-thread'))return;
      cardAction(field.dataset.axoField,field.dataset.card,{input:field.value}).catch(error=>host.toast(error.message));
    });
    let saved;
    try{
      lastSaved=localStorage.getItem(key);
      saved=JSON.parse(lastSaved);
    }catch{saved=null;}
    if(Object.hasOwn(modes,saved?.composer?.mode))mode=saved.composer.mode;
    if(['assistant','coach'].includes(saved?.composer?.mode))mode='pro';
    if(Object.hasOwn(models,saved?.composer?.model))model=saved.composer.model;
    if(Object.hasOwn(permissions,saved?.composer?.permission))permission=saved.composer.permission;
    blankDraft=typeof saved?.draft==='string'?saved.draft:'';
    if (Array.isArray(saved?.threads)) {
      history = saved.threads.filter(t => t && Object.hasOwn(titles, t.topic)
        && typeof t.id === 'string' && Number.isFinite(t.time));
      current = history.find(t => t.id === saved.open);
    }
    window.addEventListener('pagehide',flushDraft);
    document.addEventListener('visibilitychange',flushDraft);
    document.addEventListener('input',input);
    document.addEventListener('keydown',keyboard);
  }
  function writeHistory(threads,open) {
    try {
      if(localStorage.getItem(key)!==lastSaved){
        host.toast('Conversations changed in another tab. Reload to see the latest chats.');
        return false;
      }
      const value=JSON.stringify({threads,open,draft:blankDraft,composer:{mode,permission,model}});
      localStorage.setItem(key,value);
      lastSaved=value;
      clearTimeout(draftTimer);
      draftTimer=null;
      return true;
    } catch {
      host.toast('Conversation changes could not be saved. Check device storage and try again.');
      return false;
    }
  }
  function persist(){return writeHistory(history,current?.id);}
  function flushDraft(){if(draftTimer)persist();}
  function remember() {
    if(current){
      current.time=Date.now();
      history=[current,...history.filter(t=>t.id!==current.id)];
    }
    persist();
  }
  const fresh=topic=>({topic,id:crypto.randomUUID(),time:Date.now()});
  function begin(exerciseId) {
    searchTurn++;
    more=false;
    mode='simple';
    current=fresh('guide');
    const exercise=exerciseId && host.data().exercises.find(e=>e.id===exerciseId);
    current.prompt=exercise?'Help with '+displayName(exercise):titles.guide;
    guide.record(current,exercise?{page:'exercise'}:guide.root(),current.prompt,'start');
    guide.refresh();
    remember();
  }
  function title(t) {
    if(t.name)return t.name;
    if(t.topic==='draft')return 'Draft · '+t.draft;
    if(t.topic==='exercise')return displayName(host.data().exercises.find(e=>e.id===t.exerciseId))||t.prompt||titles.exercise;
    if(t.topic==='routine'&&t.goal)return [t.days && t.days+(t.days==='1'?' day':' days'),goals[t.goal]].filter(Boolean).join(' · ');
    if(t.topic==='today')return t.workout||'Today’s workout';
    if(t.topic==='recap')return 'Recap · '+(host.data().sessions.find(s=>s.id===t.sessionId)?.name||'Last workout');
    if(t.topic==='term')return t.term==='warmup'?'Warm-up sets':t.term==='dropset'?'Drop sets':t.term.toUpperCase();
    if(t.topic==='sets')return 'Sets and reps';
    return t.prompt||titles[t.topic];
  }
  function conversations(){
    if(more){more=false;redraw('more');}
    document.activeElement?.blur();
    window.WorkoutAxoDrawer.open({
      getThreads:()=>history,current,title,control,esc:host.esc,icon:host.icon,
      select:id=>handle(id?{kind:'open',value:id}:{kind:'new'}),
      save:persist,
      remove:ids=>{
        const deleted=new Set(ids);
        const remaining=history.filter(t=>!deleted.has(t.id));
        const clearCurrent=deleted.has(current?.id);
        if(!writeHistory(remaining,clearCurrent?undefined:current?.id))return false;
        history=remaining;
        if(clearCurrent){current=null;redraw('new');}
        return true;
      }
    });
  }


  function control(kind, html, value = '', variant = 'text', attrs = '') {
    return window.WorkoutUI.button({
      action: 'ask-axo', html, variant,
      attributes: `data-kind="${kind}" data-value="${host.esc(value)}" ${attrs}`
    });
  }

  const user=label=>`<div class="ask-answer"><span>${host.esc(label)}</span></div>`;
  const prompts={
    guide:titles.guide,
    start:'How do I start a workout?',
    history:'How do I edit a finished workout?',
    weekly:'How do I set up a weekly plan?',
    movement:'How do I add an exercise?',
    metric:'What is RIR?',
    pro:titles.pro
  };
  const trainingChoices={today:'Show today’s workout',template:'Draft a template',week:'Draft a weekly plan',workout:'Draft a workout'};
  function trainingTools(){
    return Object.entries(trainingChoices).map(([key,label])=>control('training-tool',label,key)).join('');
  }
  function questionList(all=false) {
    if(preview()){
      const examples=['Plan my training week','Explain a feature','Find a setting'];
      return '<div class="ask-prompts" role="group" aria-label="Suggested drafts">'+examples.map(text=>control('suggest-draft',text,text)).join('')+(all?trainingTools():'')+'</div>';
    }
    const shown=all?Object.entries(prompts):Object.entries(prompts).slice(0,3);
    return `<div class="ask-prompts" role="group" aria-label="Suggestions">${shown
      .map(([key,label])=>control('topic',host.esc(label),key)).join('')}${all?trainingTools():''}</div>`;
  }
  // Older coaching threads stored selections, not a transcript of the generated plan.
  // Keep those choices readable without recalculating a recommendation or recreating controls.
  function archived(t){
    const details=[goals[t.goal],t.days && t.days+' days',t.equipment==='yes'?'Equipment available':t.equipment==='other'?'Other equipment':'',
      t.workout,t.exerciseId && displayName(host.data().exercises.find(e=>e.id===t.exerciseId)),t.term && language.terms[t.term]];
    return user(t.prompt||titles[t.topic])+details.filter(Boolean).map(value=>`<p>${host.esc(value)}</p>`).join('')+
      '<p>This is an earlier conversation. Help Search finds instructions in the app guide. Personal training guidance belongs to Axo Pro.</p>';
  }
  function localRecheck(messages,index){
    const reply=messages[index],question=messages[index-1];
    if(reply?.role!=='assistant'||reply.local||reply.card||question?.role!=='user'||question.local)return null;
    if(window.WorkoutAxoIntents.recordQuery(question.content))return {kind:'assistant-action',tool:'records',label:'Check exercise records'};
    if(window.WorkoutAxoTraining.isWeekQuery(question.content))return {kind:'week-view',label:'Check current plan'};
    return null;
  }
  function conversation() {
    if(current?.topic==='chat'){
      const pending=sendingHere()?pendingChat:null;
      const messages=pending?.confirmed?current.messages.slice(0,-2):current.messages;
      const rechecks=new Set(messages.filter(m=>Number.isInteger(m.rechecked)).map(m=>m.rechecked));
      const check=index=>{
        const lookup=!rechecks.has(index)&&localRecheck(messages,index);
        return lookup?control('recheck-local',lookup.label,String(index)):'';
      };
      const transcript=messages.map((message,index)=>message.role==='user'?user(message.content):
        (message.content?'<p>'+host.esc(message.content).replace(/\n/g,'<br>')+'</p>':'')+(message.card?.kind==='draft-question'?window.WorkoutAxoDrafts.render(message.card,host.esc,index===messages.length-1):message.card?(message.card.kind==='assistant-action'?window.WorkoutAxoActions:window.WorkoutAxoTraining).render(message.card,host.training,host.esc):'')+check(index)).join('');
      if(!pending)return transcript;
      const label=providerActivity(pending);
      return transcript+user(pending.text)+'<p data-live-reply aria-live="off">'+host.esc(pending.visible)+'</p>'+
        '<p data-axo-activity data-provider-activity role="status" aria-atomic="true" '+(label?'':'hidden')+'>'+label+'</p>';
    }
    if(preview()&&(!current||current.topic==='draft'))return `<div class="ask-welcome">${axoFace}<h2>Axo Pro</h2><p>Ask about training or using the app.</p></div>`;
    if(!current||current.topic==='draft')return `<div class="ask-welcome">${axoFace}<h2>Help Search</h2><p>Find instructions and explanations in the app guide.</p>${more?'':questionList()}</div>`;
    const past=(current.past||[]).map(item=>user(item.question)+(item.answer?`<p>${host.esc(item.answer)}</p>`:'')).join('');
    let body;
    if(current.topic==='guide')body=guide.transcript(current);
    else if(current.topic==='pro')body=user(current.prompt||titles.pro)+window.WorkoutSubscriptions.planGuide(current.proPlan);
    else if(current.topic==='clarify')body=guide.suggestedTurn(current.prompt||titles.guide);
    else body=archived(current);
    if(current.unclear)body+=guide.suggestedTurn(current.unclear);
    return past+`<div class="ask-turn">${body}</div>`;
  }
  function completions(value) {
    return language.complete(value,[],Object.values(prompts)).map(s=>control('complete',host.esc(s),s)).join('');
  }
  const hasProMessages=()=>current?.topic==='chat'&&current.messages.some(m=>!m.local);
  const chatView=()=>current?.topic==='chat';
  function footer() {
    const toggle=control('more',host.icon(more?'close':'plus'),'','icon',`aria-label="More questions" aria-expanded="${more}"`);
    const microphone=control('voice','<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6"/></svg>','','icon','aria-label="Dictate a question" title="Dictate a question" aria-pressed="false"');
    const picker=control('mode','<span>'+modeLabel()+'</span>'+host.icon('chevron'),'','text',
      `aria-label="Choose Axo mode, current mode ${modeLabel()}" aria-haspopup="dialog" aria-expanded="false"`);
    const info=chatView()&&(preview()||hasProMessages())?'':control('model',host.icon('info'),'','icon',
      `aria-label="Axo Pro model information, ${models[model]}" aria-haspopup="dialog" aria-expanded="false"`);
    const shield='<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 2.8 20 6v5.3c0 4.5-2.9 7.8-8 10-5.1-2.2-8-5.5-8-10V6Z"/><path d="m8.8 11.7 2.1 2.1 4.3-4.4"/></svg>';
    const privacy=control('privacy',shield,'','icon',`aria-label="Axo data permissions, ${permissions[permission]}" aria-haspopup="dialog" aria-expanded="false"`);
    const send=control('send',host.icon(preview()?'up':'search'),'','icon',`aria-label="${preview()?'Send message':'Search guide'}" ${draft().trim()&&!sendBlocked()?'':'disabled'}`);
    return `<div class="ask-footer">
      ${more?questionList(true):''}
      <div class="ask-completions" aria-live="polite">${draft()&&!more&&!preview()?completions(draft()):''}</div>
      <small role="status" data-voice-status></small>
      ${!current||current.topic==='draft'?window.WorkoutSubscriptions.feature('axo'):''}
      <div class="ask-composer">
        <textarea rows="1" maxlength="600" enterkeyhint="${preview()?'send':'search'}" aria-label="${preview()?'Ask Axo':'Search the app guide'}" data-focus="axo-input" placeholder="${placeholder()}">${host.esc(draft())}</textarea>
        ${preview()&&!chatEnabled()?`<small data-pro-preview role="status">${previewNote()}</small>`:''}
        <div class="ask-composer-tools">${toggle}${picker}${info}${privacy}${microphone}${send}</div>
      </div>
    </div>`;
  }
  function render() {
    const text=conversation();
    const left=control('history',host.icon('menu'),'','icon',`aria-label="${host.esc(window.WorkoutManual.navigation.labels.conversations)}" aria-haspopup="dialog"`);
    return `<header class="page-top training-header" data-header-state="fixed">
      <div class="header-leading">${left}</div><h1 class="visually-hidden">Axo</h1>
      <div class="header-actions">${host.mainHeaderActions()}</div></header>
      <section class="ask-thread" ${chatView()?'data-pro-chat':''} aria-label="Conversation" aria-live="polite">${text}</section>
      ${footer()}`;
  }
  const live=()=>document.querySelector('#app > .ask-screen');
  function resize(el){
    el.style.height='auto';
    el.style.height=el.scrollHeight+'px';
  }
  // Remember the reader's position across keyboard resizes and screen remounts.
  let transcript, transcriptObserver, transcriptThread, followLatest=true, readingTop=0;
  function positionTranscript(){
    if(!transcript)return;
    transcript.scrollTop=followLatest?transcript.scrollHeight:readingTop;
    readingTop=transcript.scrollTop;
  }
  function trackTranscript(section, jump=false){
    const next=section?.matches('[data-pro-chat]')?section:null;
    if(jump || transcriptThread!==current){
      followLatest=true;
      readingTop=0;
    }
    transcriptThread=current;
    if(next!==transcript){
      transcriptObserver?.disconnect();
      transcript?.removeEventListener('scroll',rememberPosition);
      transcript=next;
      if(next){
        next.addEventListener('scroll',rememberPosition,{passive:true});
        transcriptObserver=new ResizeObserver(()=>{
          rememberPosition();
          positionTranscript();
        });
        transcriptObserver.observe(next);
      }
    }
    positionTranscript();
  }
  function rememberPosition(){
    // A scroll event can arrive after a token or a keyboard layout change.
    if(!transcript || transcript.scrollTop===readingTop)return;
    readingTop=transcript.scrollTop;
    followLatest=transcript.scrollHeight-transcript.clientHeight-readingTop<24;
  }
  let resumeObserver;
  function mounted(){
    window.WorkoutAxoDictation.mounted();
    resumeObserver?.disconnect();
    resumeObserver=null;
    const screen=live();
    trackTranscript(screen?.querySelector('.ask-thread'));
    if(!screen)return;
    syncLocalActivity();
    if(current?.topic==='guide' && !screen.dataset.guideChecked){screen.dataset.guideChecked='1';guide.refresh();}
    resize(screen.querySelector('textarea'));
    previewIntent();
    const resume=document.querySelector('#app > .active-bar');
    if(!resume)return;
    const measure=()=>screen.style.setProperty('--ask-resume-height',resume.offsetHeight+'px');
    measure();
    resumeObserver=new ResizeObserver(measure);
    resumeObserver.observe(resume);
  }
  function input(event){
    const el=event.target;
    if(!el.matches?.('.ask-composer textarea'))return;
    searchTurn++;
    syncLocalActivity();
    const footer=el.closest('.ask-footer');
    if(sendingHere())pendingChat.edited=true;
    if(current)current.draft=el.value;else blankDraft=el.value;
    clearTimeout(draftTimer);
    draftTimer=setTimeout(persist,250);
    resize(el);
    previewIntent();
    const notice=footer.querySelector('[data-pro-preview]');if(notice)notice.textContent=previewNote();
    footer.querySelector('[data-kind=send]').disabled=sendBlocked()||!el.value.trim();
    footer.querySelector('.ask-completions').innerHTML=more||preview()?'':completions(el.value);
  }
  function keyboard(event){
    if(!event.target.matches?.('.ask-composer textarea')||event.isComposing)return;
    if(event.key==='Escape'){event.target.blur();return;}
    if(event.key==='Enter'&&!event.shiftKey){
      event.preventDefault();
      event.target.closest('.ask-footer').querySelector('[data-kind=send]').click();
    }
  }
  function transition(node,fade=false){
    if(!node||window.WorkoutMotion.reduced())return;
    node.animate([{opacity:0,transform:fade?'none':'translateY(7px)'},{opacity:1,transform:'none'}],
      {duration:fade?170:210,easing:'ease-out'});
  }
  function redraw(kind) {
    const old=live();
    const switching=['new','open','topic'].includes(kind);
    if(!old)return;
    // Replace only the thread and replies. Keep the live keyboard, header and tab bar mounted.
    const section=old.querySelector('.ask-thread');
    rememberPosition();
    section.toggleAttribute('data-pro-chat',chatView());
    const controlsOnly=['mode','privacy'].includes(kind);
    if(!controlsOnly)window.WorkoutAxoReplies.finish(section);
    const log=section.querySelector('[data-guide-log]');
    if(kind==='guideNext' && log)guide.append(log,current);
    else if(!controlsOnly||!current||current.topic==='draft')section.innerHTML=conversation();
    syncLocalActivity();
    const previous=old.querySelector('.ask-footer');
    const box=previous.querySelector('.ask-composer');
    const area=box.querySelector('textarea');
    const next=document.createElement('template');
    next.innerHTML=footer();
    const replacement=next.content.firstElementChild;
    for(const name of ['more','mode','privacy','send']){
      box.querySelector(`[data-kind="${name}"]`).replaceWith(replacement.querySelector(`[data-kind="${name}"]`));
    }
    box.querySelector('[data-kind=model]')?.remove();
    const modelButton=replacement.querySelector('[data-kind=model]');
    if(modelButton)box.querySelector('[data-kind=mode]').after(modelButton);
    box.querySelector('[data-pro-preview]')?.remove();
    const note=replacement.querySelector('[data-pro-preview]');
    if(note)area.after(note);
    previous.querySelectorAll(':scope > :not(.ask-composer)').forEach(el=>el.remove());
    box.before(...[...replacement.children].slice(0,-1));
    area.placeholder=placeholder();
    area.setAttribute('aria-label',replacement.querySelector('textarea').getAttribute('aria-label'));
    if(area.value!==draft())area.value=draft();
    area.enterKeyHint=preview()?'send':'search';
    resize(area);
    trackTranscript(section,kind==='open'||kind==='send');
    if(controlsOnly)return;
    if(kind==='more'){
      if(more)transition(previous.querySelector('.ask-prompts'));
      box.querySelector('[data-kind=more]').focus({preventScroll:true});
      return;
    }
    if(current?.topic==='guide' && ['guideNext','guideNew','topic'].includes(kind)){
      guide.play(section.querySelector('[data-guide-log]'));
      return;
    }
    if(switching){
      transition(section,true);
      window.scrollTo(0,kind==='open'&&current?.past?.length?document.documentElement.scrollHeight:0);
    }
  }

  function previousTurns(){
    if(current.topic==='draft')return [];
    if(current.topic==='guide')return guide.turns(current)
      .map(turn=>({question:turn.prompt,answer:[turn.title,turn.prerequisite,...turn.lines].filter(Boolean).join(' ')}));
    window.WorkoutAxoReplies.finish(live()?.querySelector('.ask-thread'));
    const turns=[];
    const nodes=live()?.querySelectorAll('.ask-turn > :is(p,.ask-answer,.axo-plan-guide,[data-axo-guide])');
    for(const node of nodes||[]){
      if(node.matches('.ask-answer')){
        turns.push({question:node.querySelector('span').innerText,answer:''});
      }else if(turns.length){
        const text=node.querySelector(':scope > p')?.innerText||node.innerText;
        if(text)turns.at(-1).answer+=(turns.at(-1).answer?' ':'')+text;
      }
    }
    return turns;
  }
  function ask(intent,prompt){
    const next=fresh(intent.topic);
    if(current){
      next.id=current.id;
      next.name=current.name;
      next.pinned=current.pinned;
      next.past=[...(current.past||[]),...previousTurns()];
    }
    next.prompt=prompt;
    if(intent.topic==='pro')next.proPlan=intent.plan;
    current=next;
  }
  // Read the network independently of the type-on effect so a burst of
  // tokens never holds up receipt or storage of the confirmed answer.
  function revealReply(chat, text){
    chat.received=text;
    updateProviderActivity(chat);
    if(chat.reveal)return chat.reveal;
    chat.reveal=Promise.resolve().then(async()=>{
      while(pendingChat===chat && chat.visible!==chat.received){
        const output=current===chat.thread && live()?.querySelector('[data-live-reply]');
        if(!output || document.hidden){chat.visible=chat.received;break;}
        rememberPosition();
        const rest=Array.from(chat.received.slice(chat.visible.length));
        chat.visible=window.WorkoutMotion.reduced() || !chat.received.startsWith(chat.visible)
          ?chat.received:chat.visible+rest.slice(0,Math.ceil(rest.length/8)).join('');
        output.textContent=chat.visible;
        if(followLatest)positionTranscript();
        if(chat.visible!==chat.received)await new Promise(resolve=>setTimeout(resolve,22));
      }
      chat.reveal=null;
    });
    return chat.reveal;
  }
  async function readChat(response, chat){
    if(!response.headers.get('Content-Type')?.startsWith('text/event-stream')){
      const result=await response.json();
      if(!response.ok||typeof result.reply!=='string')throw Error(result.message||'No answer received.');
      return result.reply;
    }
    const reader=response.body.getReader();
    const decoder=new TextDecoder();
    let buffer='';
    try{
      while(true){
        const {value,done}=await reader.read();
        if(done)throw Error('The reply was interrupted. Your draft is saved.');
        buffer+=decoder.decode(value,{stream:true});
        let boundary;
        while((boundary=buffer.indexOf('\n'))>=0){
          const line=buffer.slice(0,boundary);
          buffer=buffer.slice(boundary+1);
          if(!line.startsWith('data:'))continue;
          const event=JSON.parse(line.slice(5));
          if(event.error)throw Error(event.error);
          if(event.activity==='web_search'&&['started','finished'].includes(event.state)){
            chat.webSearching=event.state==='started';updateProviderActivity(chat);
          }
          if(typeof event.reply==='string')return event.reply;
          if(event.delta && typeof event.delta==='string')revealReply(chat,chat.received+event.delta);
        }
      }
    }finally{
      await reader.cancel().catch(()=>{});
      reader.releaseLock();
    }
  }
  async function sendChat(text){
    if(pendingChat)return;
    if(current?.topic!=='chat'){
      if(current?.topic==='draft'){
        current.topic='chat';
      }else{
        current=fresh('chat');
      }
      current.prompt=text;
      current.messages=[];
      blankDraft='';
    }
    const thread=current;
    const question={role:'user',content:text};
    thread.draft=text;
    const chat={thread,text,received:'',visible:'',edited:false,confirmed:false,reveal:null};
    pendingChat=chat;
    remember();
    redraw('send');
    try{
      const response=await fetch('/api/axo/chat',{method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json','X-Workout-Client':'workout-web','Accept':'text/event-stream'},
        body:JSON.stringify({model,messages:[...thread.messages.filter(m=>!m.local&&!m.card).slice(-14).map(({role,content})=>({role,content})),question]}),
        signal:AbortSignal.timeout(95000)});
      const answer=await readChat(response,chat);
      if(history.includes(thread)){
        thread.messages.push(question,{role:'assistant',content:answer});
        if(!chat.edited)thread.draft='';
        chat.confirmed=true;chat.webSearching=false;
        persist();
        await revealReply(chat,answer);
      }
    }catch(error){host.toast(error.message||'Could not reach Axo. Your draft is saved.');}
    finally{pendingChat=null;redraw('settled');}
  }
  async function trainingTurn(kind,text,request={}){
    if(pendingChat||(interpreting&&interpreting.thread===current))return;
    if(current?.topic!=='chat'){
      current=fresh('chat');current.prompt=text;current.messages=[];
    }
    const last=current.messages.at(-1)?.card;
    const week=last?.kind==='week-view'?last:last?.weekViewId?current.messages.find(m=>m.card?.id===last.weekViewId)?.card:null;
    let card=null;
    if(request.settingArgs){
      const thread=current,turn=searchTurn,initial=draft(),selectedMode=mode;
      const stillCurrent=()=>current===thread&&turn===searchTurn&&mode===selectedMode&&draft()===initial&&!!live();
      card=await withActivity(request.tool==='get_setting'?'Checking your setting…':'Updating your setting…',
        ()=>window.WorkoutAxoActions.setting(request.tool,request.settingArgs,host.training,stillCurrent));
      if(!card||!stillCurrent())return;
    }else if(kind==='assistant-action'){
      const labels={active:'Checking your active workout…',adherence:'Comparing your plan and workout log…',
        records:'Checking your exercise records…',history:'Looking up your exercise history…','history-before':'Looking up your earlier session…',
        goals:'Checking your goal progress…',find:'Looking through your library…',timer:'Checking your rest timer…'};
      card=await withActivity(labels[request.tool]||'Checking your request…',()=>request.exercise
        ?window.WorkoutAxoActions.exerciseLookup(request.lookup,host.training,last||{},request.prior,request.tool,request.comparison)
        :window.WorkoutAxoActions.create(request.tool,request.lookup??text,host.training,last));
    }
    else if(['week-view','schedule','today'].includes(kind)&&!request.snapshot){
      const label=kind==='week-view'?'Reading your weekly plan…':'Checking your training schedule…';
      card=await withActivity(label,()=>window.WorkoutAxoTraining.create(kind,request.lookup||text,host.training,week));
    }
    else if(request.snapshot)card={...request.snapshot,id:crypto.randomUUID()};
    else if(!['calendar','which-date','confirm-week','lookup-question'].includes(kind))card=window.WorkoutAxoTraining.create(kind,request.lookup||text,host.training,week);
    let draftMessage;
    if(['week','template','workout'].includes(kind)&&!request.manual&&
      (request.continueDraft||!(card.exercises?.length||card.slots?.length))&&!/\b(blank|empty|manually|from scratch myself)\b/i.test(text)){
      const ticket={thread:current,mode,turn:searchTurn},original=draft();
      interpreting=ticket;refreshSend();
      let generated;
      try{generated=await withActivity('Preparing your draft…',report=>window.WorkoutAxoDrafts.generate(kind,text,request.continueDraft?last:null,host.training,report));}
      finally{if(interpreting===ticket)interpreting=null;refreshSend();}
      if(current!==ticket.thread||mode!==ticket.mode||searchTurn!==ticket.turn||draft()!==original||!live())return;
      if(!generated.manual){card=generated.card||null;draftMessage=generated.message||'';}
    }
    const content=draftMessage!==undefined?draftMessage:kind==='lookup-question'?request.message:kind==='assistant-action'?'':kind==='calendar'?window.WorkoutAxoCalendar.describe(calendarAnswer(text)):
      kind==='confirm-week'?'Do you mean your weekly training plan?':
      kind==='which-date'?(request.message||window.WorkoutAxoCalendar.parseDate(text).message):
      kind==='week-view'?(card.hasPlan?'Here’s your weekly plan.':'Here’s what’s scheduled for the week.'):
      kind==='schedule'?'Here’s what I found in your plan.':
      kind==='today'?'Here’s your training schedule for today.':
      kind==='week'?'Choose a day to review or assign its template.':
      'Review the exercises in your draft. You can add more from your library.';
    current.messages.push({role:'user',content:text,local:true},{role:'assistant',content,card,local:true,...(kind==='which-date'?{askDate:true}:{}),...(kind==='confirm-week'?{askWeek:true}:{})});
    if(Number.isInteger(request.rechecked))current.messages.at(-1).rechecked=request.rechecked;
    else{current.draft='';blankDraft='';}
    more=false;
    remember();redraw('send');
    if(card?.tool==='find'&&card.choices.length===1&&/^(?:(?:hey|please) |(?:can|could|would) you )*(?:open|take me to)\b/i.test(text)){
      return window.WorkoutAxoActions.action(card,'choose',{index:'0'},host.training);
    }
  }
  async function cardAction(op,id,data){
    const card=current?.messages?.find(message=>message.card?.id===id)?.card;
    if(!card||!writeHistory(history,current.id))return;
    if(op==='draft-answer'){
      if(current.messages.at(-1)?.card!==card||card.kind!=='draft-question')return;
      const answer=card.choices?.[Number(data.index)];
      if(answer)return trainingTurn(card.draft.kind,answer,{continueDraft:true});
      return;
    }
    await (card.kind==='assistant-action'?window.WorkoutAxoActions:window.WorkoutAxoTraining).action(card,op,data,host.training);
    persist();
    if(op==='name'){
      const el=live()?.querySelector('[data-axo-field="name"][data-card="'+CSS.escape(id)+'"]');
      const heading=el?.closest('.axo-training-card')?.querySelector('header h2');
      if(heading)heading.textContent=card.name;
    }else if(live())redraw('card');
  }
  // Only the submitted question and model choice leave the device for selection.
  // The app owns local reads, settings changes and Undo.
  function selectedLookup(selection,text){
    const {tool,arguments:args}=selection;
    const last=current?.topic==='chat'?current.messages.at(-1)?.card:null;
    const action=(tool,lookup)=>({kind:'assistant-action',tool,lookup});
    const clarify=message=>({kind:'lookup-question',message});
    switch(tool){
      case 'get_setting':
      case 'set_setting':return {kind:'assistant-action',tool,settingArgs:args};
      case 'exercise_performance':{
        if(args.measure==='previous'){
          if(last?.tool==='history'&&last.sessionId&&(!args.exercise||
             window.WorkoutExerciseIdentity.matches(host.data().exercises.find(e=>e.id===last.exerciseId),args.exercise)))
            return action('history-before',text);
          return clarify('Which exercise’s last workout should I look up first?');
        }
        const history=args.measure==='latest';
        const comparison=['over','at_least'].includes(args.measure)?args:null;
        const prior=!args.exercise&&['history','records'].includes(last?.tool)?last.exerciseId:null;
        return {...action(history?'history':'records',args.exercise),exercise:true,prior,comparison};
      }
      case 'training_week':return {kind:'week-view',lookup:args.period==='selected'?'my weekly plan':args.period+' week'};
      case 'scheduled_day':
      case 'workout_completion':{
        const calendar=window.WorkoutAxoCalendar,fromQuestion=calendar.parseDate(text);
        const parsed=fromQuestion.kind==='none'?calendar.parseDate(args.day):fromQuestion;
        if(tool==='workout_completion')return action('adherence',parsed.kind==='date'?parsed.date:text);
        if(parsed.kind!=='date')return {kind:'which-date',message:parsed.message||'Which day should I look up?'};
        // Retain the user's tense and week qualifier. Day-only continuations can
        // still select a day inside a previously displayed weekly card.
        const lookup=calendar.dateOnly(text)?text:parsed.date;
        return {kind:args.day.toLowerCase()==='today'&&parsed.date===window.WorkoutPlanner.dateKey()?'today':'schedule',lookup};
      }
      case 'active_workout':return action('active','');
      case 'goal_progress':return action('goals',args.subject);
      case 'saved_item':return action('find',args.collection+' '+args.subject);
      case 'rest_remaining':return action('timer','rest timer status');
      case 'follow_up':{
        if(last?.awaiting&&last.tool!=='timer')return action('answer',args.subject||text);
        if(last?.tool==='history'&&last.sessionId&&window.WorkoutAxoIntents.direct(text,last)==='history-before')return action('history-before',text);
        const follow=trainingRequest(text);
        if(follow.kind)return follow;
        if(last?.kind==='week-view'&&args.subject&&window.WorkoutAxoCalendar.dateOnly(args.subject))
          return {kind:'schedule',lookup:args.subject};
        return clarify('Which workout, lift or plan should I check?');
      }
      case 'app_flow':return null;
      case 'general_chat':return {kind:'general'};
      case 'clarify':return clarify(args.question||'Which training detail should I check?');
      default:throw Error('Axo could not select a supported lookup. Try again.');
    }
  }
  async function modelLookup(text){
    const ticket={thread:current,mode,turn:searchTurn};
    interpreting=ticket;refreshSend();
    let request,error;
    try{
      request=await withActivity('Choosing a training tool…',async()=>{
        const response=await fetch('/api/axo/route',{method:'POST',cache:'no-store',
          headers:{'Content-Type':'application/json','X-Workout-Client':'workout-web','X-Workout-Settings-Tools':'1'},
          body:JSON.stringify({model,question:text}),signal:AbortSignal.timeout(65000)});
        if(!response.ok)throw Error('Axo Pro could not choose a tool. Your draft is saved.');
        return selectedLookup(await response.json(),text);
      });
    }catch(e){error=e;}
    finally{if(interpreting===ticket)interpreting=null;refreshSend();}
    if(current!==ticket.thread||mode!==ticket.mode||searchTurn!==ticket.turn||draft().trim()!==text||!live())return {cancelled:true};
    return {request,error};
  }
  async function submit(text,suggestion=false){
    if(interpreting||pendingChat)return;
    let routingError;
    if(chatEnabled()&&navigator.onLine&&!suggestion){
      const route=await modelLookup(text);
      if(route.cancelled)return;
      if(route.request?.kind==='general')return sendChat(text);
      if(route.request)return trainingTurn(route.request.kind,text,route.request);
      routingError=route.error;
    }
    const request=trainingRequest(text);
    if(request.kind)return trainingTurn(request.kind,text,request);
    const inside=!preview()&&current?.topic==='guide';
    const activeNode=inside?guide.resultContext(current):null;
    let node=preview()?null:guide.resolve(text,activeNode,inside);
    const guideMatch=inside?!guide.unresolved(node):['start','tour','home','branch'].includes(node?.page);
    if(!suggestion&&!guideMatch&&window.WorkoutAxoIntents.candidate(text)){
      if(interpreting&&interpreting.thread===current)return;
      const ticket={thread:current,mode,turn:searchTurn};
      interpreting=ticket;refreshSend();
      let tool;
      try{tool=await withActivity('Matching your request to a training action…',()=>predict(text));}
      finally{if(interpreting===ticket)interpreting=null;refreshSend();}
      if(current!==ticket.thread||mode!==ticket.mode||searchTurn!==ticket.turn||draft().trim()!==text||!live())return;
      if(tool)return tool==='week-view'?trainingTurn(tool,text):trainingTurn('assistant-action',text,{tool});
    }
    if(routingError){host.toast(routingError.message);return;}
    if(chatEnabled())return sendChat(text);
    if(preview())return;
    if(current?.topic==='chat'){blankDraft=text;current=null;}
    const plan=language.subscription(text);
    if(plan){
      if(current)current.draft='';else blankDraft='';
      more=false;
      ask(plan,text);
      remember();
      redraw('send');
      return;
    }
    if(guide.unresolved(node)){
      // A named lift is a technique question unless an app task matched above.
      if(language.exercise(text,host.data().exercises).topic)node={page:'referral',reason:'technique'};
    }
    if(!['referral','home','branch','start','tour'].includes(node?.page)){
      const turn=searchTurn, thread=current, area=live()?.querySelector('.ask-composer textarea');
      node=await withActivity('Searching the app guide…',()=>guide.search(text,activeNode,node));
      if(turn!==searchTurn||thread!==current||!area?.isConnected)return;
    }
    if(current)current.draft='';else blankDraft='';
    if(!inside){ask({topic:'guide'},text);guide.refresh();}
    moveGuide(node,text,inside?'next':'start');
  }

  function moveGuide(node,prompt,action='next'){
    guide.record(current,node,prompt,action);
    more=false;
    remember();
    redraw(action==='start'?'guideNew':'guideNext');
  }
  function openPicker(kind){
    const screen=live(),trigger=screen?.querySelector(`.ask-composer [data-kind="${kind}"]`);
    if(!trigger||screen.querySelector('.ask-composer-picker[open]'))return;
    let page=kind;
    const labels={mode:'Axo mode',model:'Axo Pro model',privacy:'Data permissions'};
    const choices={mode:modes,model:models,privacy:permissions};
    function selection(){return page==='model'?model:page==='mode'?mode:permission;}
    function content(){
      const details=page==='model'?modelDetails:page==='mode'
        ?{simple:'Search the app guide on this device',pro:'Chat about training and app guidance'}
        :{ask:'Choose what to share for each request',never:'Exclude saved workout data from Pro requests',allow:'Share relevant workout data without asking'};
      const rows=Object.entries(choices[page]).map(([value,label])=>{
        const checked=value===selection();
        const html=`<span><strong>${label}</strong><small>${details[value]}</small></span>${checked?host.icon('check'):''}`;
        return control('pick',html,value,'text',`aria-pressed="${checked}"`);
      }).join('');
      if(page==='mode')return rows+control('model-details',host.icon('info')+' Model information','','text');
      if(page==='model')return '<p class="ask-picker-note">Selected: '+models[model]+'. Your choice applies to the next Pro message.</p>'+rows+
        control('model-back','Back to modes','','text');
      return '<p class="ask-picker-note">Saved workout data preferences for this device.</p>'+rows;
    }
    screen.insertAdjacentHTML('beforeend',window.WorkoutUI.sheet({variant:'quick',nativeDialog:true,
      className:'ask-composer-picker',title:labels[page],body:content()}));
    const menu=screen.lastElementChild,viewport=window.visualViewport,events=new AbortController();
    const restore=()=>live()?.querySelector(`.ask-composer [data-kind="${kind}"]`);
    function position(){
      if(!menu.isConnected){clean();return;}
      const rect=trigger.getBoundingClientRect(),left=(viewport?.offsetLeft||0)+8,top=(viewport?.offsetTop||0)+8;
      const width=(viewport?.width||innerWidth)-16,height=(viewport?.height||innerHeight)-16;
      const above=rect.top-top-8,below=top+height-rect.bottom-8;
      const opensAbove=above>=below;
      menu.style.maxWidth=width+'px';
      menu.style.maxHeight=Math.max(44,opensAbove?above:below)+'px';
      menu.style.left=Math.max(left,Math.min(rect.left,left+width-menu.offsetWidth))+'px';
      menu.style.top=Math.max(top,opensAbove?rect.top-menu.offsetHeight-8:rect.bottom+8)+'px';
    }
    const observer=new ResizeObserver(position);
    function clean(){
      events.abort();observer.disconnect();menu.remove();trigger.setAttribute('aria-expanded','false');
    }
    menu.addEventListener('close',()=>{clean();restore()?.focus({preventScroll:true});},{once:true});
    function showPage(next){
      page=next;
      menu.setAttribute('aria-label',labels[page]);
      menu.querySelector('h2').textContent=labels[page];
      menu.querySelector('.sheet-content').innerHTML=content();
      if(!window.WorkoutMotion.reduced())menu.animate([{opacity:0},{opacity:1}],{duration:160});
      position();
      menu.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    }
    menu.onclick=event=>{
      event.stopPropagation();
      if(event.target.closest('[data-kind=model-details]'))return showPage('model');
      if(event.target.closest('[data-kind=model-back]'))return showPage('mode');
      const option=event.target.closest('[data-kind=pick]');
      if(option){
        const value=option.dataset.value;
        const selected=selection();
        if(Object.hasOwn(choices[page],value)&&value!==selected){
          if(page==='mode'){mode=value;more=false;}else if(page==='model')model=value;else permission=value;
          if(!persist()){
            if(page==='mode')mode=selected;else if(page==='model')model=selected;else permission=selected;
          }
          redraw(page==='model'?'mode':page);
        }
        menu.close();
      }else if(event.target===menu){
        const r=menu.getBoundingClientRect();
        if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)menu.close();
      }
    };
    trigger.focus({preventScroll:true});trigger.setAttribute('aria-expanded','true');
    menu.showModal();position();
    if(kind==='model'&&!window.WorkoutMotion.reduced())menu.animate([{opacity:0},{opacity:1}],{duration:160});
    menu.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    observer.observe(trigger);observer.observe(menu);
    window.addEventListener('resize',position,{signal:events.signal});
    window.addEventListener('scroll',position,{signal:events.signal});
    viewport?.addEventListener('resize',position,{signal:events.signal});
    viewport?.addEventListener('scroll',position,{signal:events.signal});
  }
  async function handle(data) {
    const {kind,value}=data;
    if(kind==='recheck-local'&&current?.topic==='chat'){
      const index=Number(value),lookup=localRecheck(current.messages,index);
      if(lookup&&!current.messages.some(m=>m.rechecked===index))return trainingTurn(lookup.kind,current.messages[index-1].content,{...lookup,rechecked:index});
      return;
    }
    if(kind==='training-tool'&&trainingChoices[value])return trainingTurn(value,trainingChoices[value]);
    if(kind.startsWith('card-'))return cardAction(kind.slice(5),value,data);
    if(kind==='guide-open')return host.openGuideDestination(value);
    if(kind==='voice')return window.WorkoutAxoDictation.tap();
    window.WorkoutAxoDictation.cancel();
    searchTurn++;
    syncLocalActivity();
    if(kind==='mode'||kind==='model'||kind==='privacy')return openPicker(kind);
    if(kind==='suggest-draft'&&preview()){
      const area=live().querySelector('.ask-composer textarea');
      area.setRangeText(value,area.selectionStart,area.selectionEnd,'end');
      area.value=area.value.slice(0,area.maxLength);
      more=false;
      area.dispatchEvent(new Event('input',{bubbles:true}));redraw('more');area.focus();return;
    }
    // Reopened pre-suggestions chats may still carry a legacy unresolved turn.
    if(kind==='guide' && current?.topic!=='guide'){
      const prompt=current?.unclear||current?.prompt;
      const target=prompt && guide.choice(guide.suggestions(prompt),value);
      if(target){ask({topic:'guide'},target.label);guide.refresh();moveGuide(target.node,target.label,'start');}
      return;
    }
    if(kind==='result' && current?.topic==='guide'){
      const selected=guide.currentNode(current).pick;
      if(!guide.selectResult(current,value))return;
      const screen=live(), log=screen.querySelector('[data-guide-log]');
      const active=log.querySelector('[data-axo-guide]');
      const top=active.getBoundingClientRect().top;
      remember();
      guide.replaceResult(log,current);
      const target=log.querySelector('[data-axo-guide]').querySelector(value==='list'?`[data-kind="result"][data-value="${selected}"]`:'[data-kind="result"]');
      if(target){
        target.focus({preventScroll:true});
        const start=target.closest('[data-axo-guide]').getBoundingClientRect().top;
        const end=screen.querySelector('.ask-footer').getBoundingClientRect().top;
        const offset=Math.min(Math.max(top,85),Math.max(85,end-180));
        let distance=start-offset;
        if(value==='list')distance=Math.max(distance,target.getBoundingClientRect().bottom-end+8);
        window.WorkoutMotion.revealGuide(target.closest('[data-axo-guide]'));
        window.scrollBy({top:distance,behavior:window.WorkoutMotion.reduced()?'instant':'smooth'});
      }
      return;
    }
    if(kind==='guide' && current?.topic==='guide'){
      if(value==='back'){
        const prior=current.guideTrail?.at(-2);
        if(prior)moveGuide(prior.node,'Back','back');
      }else{
        const target=guide.choice(guide.currentNode(current),value);
        if(target)moveGuide(target.node,target.label);
      }
      return;
    }
    if(kind==='history')return conversations();
    if(kind==='send'||kind==='complete'){
      const text=(kind==='complete'?value:draft()).trim();
      if(text)await submit(text,kind==='complete');
      return;
    }
    if(kind==='more'){
      more=!more;
      redraw(kind);
      return;
    }
    if(kind==='new'){
      if(blankDraft.trim()){
        history.unshift({...fresh('draft'),draft:blankDraft});
        blankDraft='';
      }
      current=null;
    }else if(kind==='open'){
      current=history.find(t=>t.id===value);
      if(hasProMessages())mode='pro';
      if(current?.topic==='guide')guide.refresh();
    }else if(kind==='topic'&&Object.hasOwn(prompts,value)){
      return submit(prompts[value]);
    }else return;
    more=false;
    remember();
    if(live())redraw(kind);
  }
  window.WorkoutAskAxo = {init,begin,render,handle,mounted,conversations};
})();
