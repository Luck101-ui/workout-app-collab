/* Drafts, local replies and references stay with this profile. Resolve the
   actual saved workout again at display time and before every action. */
(() => {
  'use strict';
  const axoFace=`<svg class="icon axo-help-icon" viewBox="0 0 36 36" aria-hidden="true" focusable="false"><g fill="#aa87ad" stroke="none"><path d="M7 11C4.6 10.8 3.5 9.2 2.9 8.1C2.2 6.7 .8 7.5 1.3 9.1C2.1 11.9 4.2 13.6 6.7 14ZM6.5 16C4.6 16.4 3.3 16 2 15.2C.6 14.3 .1 15.8 1.2 17C2.6 18.5 4.5 19.2 6.5 18.9ZM7 21C4.8 22.2 3.5 22.5 2 22.2C.5 21.9 .5 23.5 2 24.1C4.2 25 6.3 24 8 23Z"/><g transform="translate(36 0) scale(-1 1)"><path d="M7 11C4.6 10.8 3.5 9.2 2.9 8.1C2.2 6.7 .8 7.5 1.3 9.1C2.1 11.9 4.2 13.6 6.7 14ZM6.5 16C4.6 16.4 3.3 16 2 15.2C.6 14.3 .1 15.8 1.2 17C2.6 18.5 4.5 19.2 6.5 18.9ZM7 21C4.8 22.2 3.5 22.5 2 22.2C.5 21.9 .5 23.5 2 24.1C4.2 25 6.3 24 8 23Z"/></g></g><ellipse class="axo-face-fill" cx="18" cy="18" rx="12.4" ry="11.6" fill="#ddcce2" stroke="none"/><g fill="#332d36" stroke="none"><circle cx="13.6" cy="19" r="1.05"/><circle cx="22.4" cy="19" r="1.05"/><rect x="16.4" y="24" width="3.2" height="1.25" rx=".625"/></g><g class="axo-help-question" transform="translate(-1.15 6.8)"><circle cx="30.2" cy="6.2" r="5.6" fill="#79567f"/><path fill="#fff" d="M27.6 4.2c.2-1.5 1.2-2.3 2.7-2.3 1.6 0 2.7.9 2.7 2.3 0 1.1-.6 1.7-1.3 2.2-.6.4-.9.7-.9 1.4h-1.5c0-1.2.4-1.7 1.1-2.2.6-.4 1-.7 1-1.3 0-.5-.4-.9-1.1-.9-.6 0-1 .4-1.1 1Z"/><circle cx="30.05" cy="9.6" r=".85" fill="#fff"/></g></svg>`;
  const key = 'workout.askAxo.v1';
  const titles = {
    guide: 'Help me use the app',
    routine: 'Choose a routine for me',
    today: 'What should I do today?',
    exercise: 'Explain an exercise',
    sets: 'What are sets and reps?',
    pro:'Which Pro plan fits me?',draft:'Draft',term:'Training terms',recap:'Last workout',clarify:'Training question'
  };
  const goals = {
    consistency: 'Build a habit',
    strength: 'Get stronger',
    hypertrophy: 'Build muscle',
    health: 'Improve general fitness'
  };
  const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const planner = window.WorkoutPlanner;
  const library = window.WorkoutSplitLibrary;
  const language=window.WorkoutAxoLanguage;
  const {displayName}=window.WorkoutExerciseIdentity;
  const guide=window.WorkoutAxoGuide;
  let host, current, history = [], more = false, blankDraft='', draftTimer;
  let lastSaved, searchTurn=0;
  const draft=()=>current?.draft||(!current?blankDraft:'');
  function init(adapter) {
    host = adapter;
    let saved;
    try{
      lastSaved=localStorage.getItem(key);
      saved=JSON.parse(lastSaved);
    }catch{saved=null;}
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
      const value=JSON.stringify({threads,open,draft:blankDraft});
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
  function fresh(topic,exerciseId){
    const t={topic,id:crypto.randomUUID(),time:Date.now()};
    if(topic==='exercise')t.exerciseId=exerciseId;
    if(topic==='routine'){
      const config=host.prefs().introSetup?.configuration;
      const selected=Array.isArray(config?.selectedGoals)?config.selectedGoals:[config?.primary];
      if(selected.length===1&&Object.hasOwn(goals,selected[0]))t.goal=selected[0];
    }
    return t;
  }
  function begin(topic,exerciseId) {
    more=false;
    current=fresh(topic,exerciseId);
    remember();
  }
  function latest(){
    return host.data().sessions.filter(s=>s.status==='completed'&&!s.deleted)
      .sort((a,b)=>Date.parse(b.ended_at||b.started_at)-Date.parse(a.ended_at||a.started_at))[0];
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

  function option(kind, label, value, symbol = 'chevron') {
    return control(kind, `${host.icon(symbol)}<span>${host.esc(label)}</span>${host.icon('chevron')}`, value, 'secondary');
  }

  function choices(html) {
    return `<div class="ask-options">${html}</div>`;
  }

  function user(label, field) {
    const edit = field ? control('edit', host.icon('edit'), field, 'icon', `aria-label="Change ${field}"`) : '';
    return `<div class="ask-answer">${edit}<span>${host.esc(label)}</span></div>`;
  }

  function plans() {
    return host.data().weekly_plans.filter(p => !p.deleted && !p.archived)
      .sort((a,b) => Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name));
  }

  function entries(plan) {
    return planner.weeklyEntries(host.data(), plan).filter(s =>
      s.template && !s.template.archived && s.template.exercises.some(e => e.sets.length));
  }

  // A dated week runs once. Repeating weeks roll forward after the last slot.
  // A completed snapshot counts against one matching slot, including duplicate assignments.
  function nextSession(plan, slots) {
    const today = planner.dateKey();
    const first = plan.week_start || planner.weekStart(today);
    const completed = host.data().sessions.filter(s => s.status === 'completed'
      && s.plan_snapshot?.weekly_plan?.id === plan.id
      && planner.sessionDate(s) && planner.weekStart(planner.sessionDate(s)) === first)
      .map(s => s.plan_snapshot.weekly_plan);
    let doneToday = false;
    for (const slot of slots) {
      const date = planner.addDays(first, slot.weekday);
      const match = completed.findIndex(s => s.weekday === slot.weekday && s.template_id === slot.template.id);
      if (match >= 0) {
        completed.splice(match, 1);
        if (date === today) doneToday = true;
      } else if (date >= today) return {slot, date, doneToday};
    }
    if (!plan.week_start && slots.length) {
      return {slot: slots[0], date: planner.addDays(first, 7 + slots[0].weekday), doneToday};
    }
    return null;
  }

  function recommendation() {
    const id = current.goal === 'hypertrophy' ? 'ppl-basic' : 'functional-strength';
    const pack = library.packs.find(p => p.id === id);
    const saved = library.installed(pack, host.data());
    return {pack, saved};
  }

  function targetLabel(exercise) {
    const sets = exercise.sets;
    const target = sets[0]?.target_reps;
    if (!target || !sets.every(s => s.target_reps?.min === target.min && s.target_reps?.max === target.max)) {
      return sets.length === 1 ? '1 set' : sets.length + ' sets';
    }
    const reps = target.min === target.max ? target.min : target.min + '–' + target.max;
    return `${sets.length} × ${reps}`;
  }

  function card(plan, slots, defaultSlot, canSave = false, single = false) {
    const useSelection = current.topic !== 'today' || current.previewDate === planner.dateKey();
    const selected = (useSelection && slots.find(s => s.id === current.slot)) || defaultSlot;
    if (!selected) return '<p>There are no workouts with sets in this plan. Add one in Training first.</p>';
    const week = current.detail && !single
      ? `<div class="ask-week" role="group" aria-label="Workouts in this plan">${slots.map(s =>
        control('slot', `<strong>${days[s.weekday]}</strong><span>${host.esc(s.template.name)}</span>`, s.id, 'text',
          `aria-label="${days[s.weekday]} · ${host.esc(s.template.name)}" aria-pressed="${s.id === selected.id}"`)
      ).join('')}</div>` : '';
    const exercises = selected.template.exercises;
    const count = exercises.reduce((n,e) => n + e.sets.length, 0);
    const summary = [
      single ? '' : days[selected.weekday],
      exercises.length === 1 ? '1 exercise' : exercises.length+' exercises',
      count === 1 ? '1 set' : count+' sets'
    ].filter(Boolean).join(' · ');
    const useDetail = host.prefs().introSetup?.experience === 'experienced';
    const rows = exercises.map((e,index) => {
      const target = targetLabel(e);
      const label = current.detail || useDetail ? target : e.sets.length === 1 ? '1 set' : e.sets.length+' sets';
      const content = `<span>${host.esc(displayName(e))}</span><span>${host.esc(label)}</span>`;
      const available = host.data().exercises.some(item => item.id === e.exercise_id && !item.archived);
      if (!available) return `<li><div class="ask-move">${content}</div></li>`;
      const expanded = current.exerciseId === e.exercise_id && (current.row == null || current.row === index);
      const trigger = control('explain', content + host.icon('chevron'), e.exercise_id, 'text',
        `data-row="${index}" aria-expanded="${expanded}"`);
      const info = expanded ? `<div class="ask-info">${explanation(e.exercise_id, target === label ? '' : target)}</div>` : '';
      return `<li>${trigger}${info}</li>`;
    }).join('');
    const active = host.active();
    const start = active ? '' : control('start', host.icon('play')+'Start workout', selected.id,
      'primary', `data-id="${host.esc(plan.id)}"`);
    let save = '';
    if (!single && !canSave) {
      save = `<span class="ask-saved" role="img" aria-label="Plan saved">${host.icon('bookmark')}</span>`;
    } else if (canSave && host.prefs().templates) {
      save = control('save', host.icon('bookmark'), plan.id, 'icon', 'aria-label="Save plan" title="Save plan to Training"');
    }
    return `${week}<article class="ask-card">
      <div class="ask-card-title">
        <div><h2>${host.esc(selected.template.name)}</h2><div class="ask-meta">${summary}</div></div>${save}
      </div>
      <ul>${rows}</ul>
      ${active ? `<p>Resume ${host.esc(active.name)} before starting a new workout.</p>` : ''}
      ${start ? `<div class="ask-actions">${start}</div>` : ''}
    </article>`;
  }

  function presetPlan(pack) {
    // Stable slot identifiers let a day selection survive a redraw. Generate
    // fresh IDs for the actual save or session, never persist the preview.
    let n = 0;
    return library.preview(pack.id, host.data(), () => 'preview-' + n++);
  }

  function planReply(replies) {
    const {pack, saved} = recommendation();
    const single = current.days !== '3';
    if (current.equipment === 'other') {
      return `<p>I don’t have a beginner routine that matches that equipment. You can review the equipment list or browse other plans.</p>${alternatives()}`;
    }
    if (single && !current.tryOne) {
      return `<p>The beginner plans run three days a week. I can show you one workout to try on its own.</p>${choices(option('single','Show me one workout','','dumbbell'))}${alternatives()}`;
    }
    if (saved && (saved.archived || saved.deleted)) {
      return `<p>Your copy of this plan is archived. Restore it in the weekly plan library to use your saved workouts.</p>${alternatives()}`;
    }
    if (!saved && !library.isReady(pack.id)) {
      return `<p>${host.esc(pack.name)} fits your muscle-building goal. Download the workout details once to use them offline.</p>${choices(option('download','Download workouts',pack.id,'cloud'))}`;
    }
    if (!saved && library.available(pack, host.data()).length) {
      return `<p>Some exercises in this routine are unavailable. Check archived exercises in your library.</p>${alternatives()}`;
    }
    const plan = saved || presetPlan(pack);
    const slots = entries(plan);
    if (slots.length) {
      if (!saved && !current.why && !single) replies.push(control('why','Why this plan?'));
      const toggle = single ? ['Show set targets','Hide set targets'] : ['See my week','Hide week'];
      replies.push(control('detail', toggle[current.detail ? 1 : 0], '', 'text', `aria-expanded="${!!current.detail}"`));
      if (saved) replies.push(control('topic','What’s next?','today'));
    }
    const intro = saved ? `Here’s your saved plan, <strong>${host.esc(plan.name)}</strong>.`
      : single ? 'Try one session from <strong>'+host.esc(pack.name)+'</strong>.'
      : pack.id === 'functional-strength' ? 'I’d start with a full-body workout.'
      : `I’d start with <strong>${host.esc(pack.name)}</strong>.`;
    const why = {
      strength:'You’ll practise squats, presses and rows more than once a week.',
      consistency:'The same four-exercise sessions repeat each week, so there’s less to plan.',
      health:'You’ll practise everyday movements like stepping up, pushing and pulling.',
      hypertrophy:'You’ll alternate pushing, pulling and leg exercises across three sessions.'
    };
    const reason = current.why && !saved ? user('Why this plan?') + `<p><strong>${host.esc(pack.name)}</strong> · ${why[current.goal]} This starter uses ${host.esc(pack.equipment.toLowerCase())}.</p>` : '';
    return `<p>${intro}</p>${reason}${card(plan, single ? slots.slice(0,1) : slots, slots[0], !saved && !single, single)}`;
  }

  function alternatives() {
    return choices(option('edit','Change my answers','goal','edit')+
      (host.prefs().templates ? option('library','Browse weekly plans','','folder') : ''));
  }

  function routine(replies) {
    let text = user(current.prompt||titles.routine);
    if (!Object.hasOwn(goals,current.goal)) {
      return text + '<p>What’s your main goal?</p>' + choices(Object.entries(goals)
        .map(([id,label])=>option('goal',label,id,'trophy')).join(''));
    }
    const initial=current.prompt&&language.interpret(current.prompt);
    if(initial?.goal===current.goal)text=user(current.prompt,'goal');
    else text+='<p>What’s your main goal?</p>'+user(current.goalReply||goals[current.goal], 'goal');
    if(!current.days||initial?.days!==current.days)text+='<p>How many days a week can you train?</p>';
    if (!current.days) {
      return text + choices(['1','2','3','4+'].map(n=>option('days',n+(n==='1'?' day':' days'),n,'calendar')).join(''));
    }
    const frequency = host.esc(current.days) + (current.days==='1'?' day a week':' days a week');
    if(initial?.days===current.days)text+='<p>Here’s the schedule I’ll use.</p>';
    text+=user(current.daysReply||frequency,'days');
    if (current.days !== '3' && !current.tryOne) return text + planReply(replies);
    const pack = recommendation().pack;
    const equipment = current.tryOne && pack.id==='functional-strength'
      ? 'Dumbbells, a bench and a stable step' : pack.equipment;
    if (!current.equipment) {
      return text + `<p>Do you have access to this equipment?</p><p><strong>${host.esc(equipment)}</strong></p>` +
        choices(option('equipment','Yes, I have all of that','yes','check')+
          option('equipment','I’m missing equipment','other','close'));
    }
    text += `<p>Can you use this equipment? ${host.esc(equipment)}</p>`;
    text += user(current.equipment === 'yes' ? 'I have the equipment' : 'I’m missing equipment','equipment');
    if (current.equipment === 'yes') {
      // Keep the original questions and edit controls available behind one reply.
      text = `<details class="ask-review"><summary class="ask-answer" title="Review answers"><span>${goals[current.goal]} · ${frequency}${host.icon('chevron')}</span></summary>${text}</details>`;
    }
    return text + planReply(replies);
  }

  function today(replies) {
    const start = user(current.prompt||titles.today);
    const live = host.active();
    if (live) {
      return start + `<p>You’re partway through <strong>${host.esc(live.name)}</strong>. Resume your workout to continue.</p>` +
        choices(option('topic','Explain an exercise','exercise','dumbbell'));
    }
    const available = plans();
    if (!available.length) {
      return start + '<p>You haven’t saved a weekly plan yet. I can help you choose one.</p>' +
        choices(option('topic', titles.routine,'routine','calendar'));
    }
    const dashboardPlan = host.prefs().dashboard.widgetSettings['training-week']?.planId;
    const suggested = current.planId || dashboardPlan || history.find(t=>t.planId && available.some(p=>p.id===t.planId))?.planId;
    const plan = available.find(p => p.id === suggested) || (available.length === 1 ? available[0] : null);
    const pick = choices(available.map(p=>option('plan',p.name,p.id,'calendar')).join(''));
    if (!plan || current.picking) return start + '<p>Which plan are you following?</p>' + pick;
    const slots = entries(plan);
    const next = nextSession(plan, slots);
    const change = available.length > 1 ? control('plans','Choose another plan') : '';
    const title = `<p><strong>${host.esc(plan.name)}</strong></p>`;
    if (!next) return start + title + '<p>There are no upcoming sessions in this plan.</p>' + change + alternatives();
    replies.push(control('detail', current.detail ? 'Hide week' : 'See my week', '', 'text', `aria-expanded="${!!current.detail}"`));
    const date = new Date(next.date+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'short'});
    const note = next.date === planner.dateKey() ? 'Today’s workout is' :
      (next.doneToday ? 'You’ve finished today’s planned workout.' : 'Today is a rest day on this plan.') + ' Up next on '+date+' is';
    return start + title + `<p>${note} <strong>${host.esc(next.slot.template.name)}</strong>.</p>` +
      card(plan,slots,next.slot) + change;
  }

  function explanation(id, target) {
    const exercise = host.data().exercises.find(e => e.id === id && !e.archived);
    if (!exercise) return '<p>This exercise is unavailable. Choose another exercise.</p>';
    const description = window.WorkoutExerciseDetails.description(exercise);
    const detail = window.WorkoutUI.button({action:'exercise-detail',variant:'text',
      html: 'Exercise details '+host.icon('chevron'), attributes: `data-id="${host.esc(id)}"`});
    const lead = target === undefined ? user(displayName(exercise)) : target ? `<strong>${host.esc(target)}</strong>` : '';
    return lead + `<p>${host.esc(description)}</p>${detail}`;
  }

  function exercisePicker() {
    const prompt = user(current.prompt||titles.exercise);
    if (current.exerciseId) return current.prompt
      ? prompt + `<p><strong>${host.esc(displayName(host.data().exercises.find(e=>e.id===current.exerciseId))||titles.exercise)}</strong></p>`+explanation(current.exerciseId,'')
      : prompt + explanation(current.exerciseId);
    const ids = current.candidates || host.active()?.exercises.map(e=>e.exercise_id) ||
      window.WorkoutPresetCatalogue.starter.days.flatMap(d=>d.exercises.map(e=>e.key));
    const available = new Map(host.data().exercises.filter(e=>!e.archived && !e.deleted).map(e=>[e.id,e]));
    const items = [...new Set(ids)].map(id=>available.get(id)).filter(Boolean);
    if (!items.length && !host.prefs().exercisesEnabled) return prompt + '<p>Open Exercises in Navigation & layout to look up a movement, or choose an exercise from a suggested workout.</p>';
    const list = items.map(e=>option('explain',displayName(e),e.id,'dumbbell')).join('');
    return prompt + '<p>Which exercise would you like to learn about?</p>' +
      choices(list+(host.prefs().exercisesEnabled ? option('exercises','Open exercise library','','search') : ''));
  }

  function suggestions(all){
    const items=[];
    const active=host.active();
    if(active && all)items.push(['exercise','Explain a movement'],['today','Resume my workout']);
    if(!active){
      if(plans().length)items.push(['today','What should I do today?']);
      if(latest())items.push(['recap','Review my last workout']);
      items.push(['routine','Choose a routine for me'],['exercise','Explain an exercise']);
    }
    return items;
  }
  function questionList(all=false) {
    const items=suggestions(all);
    if(all){
      for(const topic of ['routine','today','exercise','sets','recap','pro']){
        if(!items.some(([key])=>key===topic)&&(topic!=='recap'||latest()))items.push([topic,titles[topic]]);
      }
    }
    const shown=all?items:items.slice(0,3);
    shown.push(['guide',titles.guide]);
    return `<div class="ask-prompts" role="group" aria-label="Suggestions">${shown
      .map(([topic,label])=>control('topic',label,topic)).join('')}</div>`;
  }
  function recap(){
    const session=host.data().sessions.find(s=>s.id===current.sessionId&&!s.deleted&&s.status==='completed');
    if(!session)return '<p>No completed workout is available for this question.</p>';
    const rows=session.exercises.map(e=>[e.name,e.sets.filter(s=>s.completed).length]).filter(([,count])=>count);
    const total=rows.reduce((n,[,count])=>n+count,0);
    return `<p><strong>${host.esc(session.name)}</strong> · ${host.esc(planner.sessionDate(session))}</p>
      <p>You logged ${total} completed ${total===1?'set':'sets'} across ${rows.length} ${rows.length===1?'exercise':'exercises'}.</p>
      <ul class="ask-summary">${rows.map(([name,count])=>`<li>${host.esc(name)} · ${count} ${count===1?'set':'sets'}</li>`).join('')}</ul>`;
  }
  function conversation(replies) {
    if(!current||current.topic==='draft')return `<div class="ask-welcome">${axoFace}<h2>Axo Quick Help</h2><p>Rule-based answers to training questions and using the app.</p>${more?'':questionList()}</div>`;
    const past=(current.past||[]).map(item=>user(item.question)+(item.answer?`<p>${host.esc(item.answer)}</p>`:'')).join('');
    let body='';
    if(current.topic==='guide')body=guide.transcript(current);
    if(current.topic==='pro')body=user(current.prompt||titles.pro)+window.WorkoutSubscriptions.planGuide(current.proPlan);
    if(current.topic==='routine')body=routine(replies);
    if(current.topic==='today')body=today(replies);
    if(current.topic==='exercise')body=exercisePicker();
    if(current.topic==='term')body=user(current.prompt)+`<p>${host.esc(language.terms[current.term])}</p>`;
    if(current.topic==='recap')body=user(current.prompt||titles.recap)+recap();
    if(current.topic==='clarify')body=guide.suggestedTurn(current.prompt||'Help me use the app');
    if(current.topic==='sets'||current.sets){
      body+=user(current.topic==='sets'&&current.prompt||titles.sets)+'<p>One rep is one complete movement. A set is a group of reps you do before resting.</p><p><strong>3 × 8–12</strong> means three sets of 8 to 12 reps. Log what you did and tap the check mark after each set.</p>';
    }
    if(current.unclear)body+=guide.suggestedTurn(current.unclear);
    return past+`<div class="ask-turn">${body}</div>`;
  }
  function completions(value) {
    const extra=latest()?['Review my last workout']:[];
    if(current?.topic==='routine'){
      extra.push('3 days a week','2 days a week');
      if(current.equipment==='yes'&&!current.why)extra.push('Why this plan?');
    }
    return language.complete(value,host.data().exercises,extra).map(s=>control('complete',host.esc(s),s)).join('');
  }
  function footer(options) {
    if(current?.topic==='exercise'&&current.exerciseId)options.push(control('another','Another exercise'));
    if(current&&current.topic!=='draft'&&!['sets','pro','guide'].includes(current.topic)&&!current.sets&&options.length<2)options.push(control('sets','What’s a set?'));
    const toggle=control('more',host.icon(more?'close':'plus'),'','icon',`aria-label="More questions" aria-expanded="${more}"`);
    const microphone=control('voice','<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6"/></svg>','','icon','aria-label="Dictate a question" title="Dictate a question" aria-pressed="false"');
    const send=control('send',host.icon('up'),'','icon',`aria-label="Send message" ${draft().trim()?'':'disabled'}`);
    return `<div class="ask-footer">
      ${more?questionList(true):''}
      <div class="ask-replies" ${more||draft()?'hidden':''}>${options.join('')}</div>
      <div class="ask-completions" aria-live="polite">${draft()&&!more?completions(draft()):''}</div>
      ${!current||current.topic==='draft'?window.WorkoutSubscriptions.feature('axo'):''}
      <small role="status" data-voice-status></small>
      <small role="status" data-guide-status></small>
      <div class="ask-composer">${toggle}<textarea rows="1" maxlength="600" enterkeyhint="send" aria-label="Ask Axo" data-focus="axo-input" placeholder="Ask Axo Quick Help…">${host.esc(draft())}</textarea>${microphone}${send}</div>
    </div>`;
  }
  function render() {
    const replies=[];
    const text=conversation(replies);
    const left=control('history',host.icon('menu'),'','icon','aria-label="Conversations" aria-haspopup="dialog"');
    return `<header class="page-top training-header" data-header-state="fixed">
      <div class="header-leading">${left}</div><h1 class="visually-hidden">Axo</h1>
      <div class="header-actions">${host.mainHeaderActions()}</div></header>
      <section class="ask-thread" aria-label="Conversation" aria-live="polite">${text}</section>
      ${footer(replies)}`;
  }
  const live=()=>document.querySelector('#app > .ask-screen');
  function resize(el){
    el.style.height='auto';
    el.style.height=el.scrollHeight+'px';
  }
  let resumeObserver;
  function mounted(){
    window.WorkoutAxoDictation.mounted();
    resumeObserver?.disconnect();
    resumeObserver=null;
    const screen=live();
    if(!screen)return;
    if(current?.topic==='guide' && !screen.dataset.guideChecked){screen.dataset.guideChecked='1';guide.refresh();}
    resize(screen.querySelector('textarea'));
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
    el.closest('.ask-footer').querySelector('[data-guide-status]').textContent='';
    const footer=el.closest('.ask-footer');
    if(current)current.draft=el.value;else blankDraft=el.value;
    clearTimeout(draftTimer);
    draftTimer=setTimeout(persist,250);
    resize(el);
    footer.querySelector('[data-kind=send]').disabled=!el.value.trim();
    footer.querySelector('.ask-completions').innerHTML=more?'':completions(el.value);
    footer.querySelector('.ask-replies').hidden=more||!!el.value;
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
  function redraw(kind,value,row) {
    const old=live(), before=window.scrollY;
    const atBottom=before+innerHeight>=document.documentElement.scrollHeight-60;
    const switching=['new','open','topic'].includes(kind);
    if(!old)return;
    // Replace only the thread and replies. Keep the live keyboard, header and tab bar mounted.
    const replies=[], section=old.querySelector('.ask-thread');
    window.WorkoutAxoReplies.finish(section);
    const log=section.querySelector('[data-guide-log]');
    if(kind==='guideNext' && log)guide.append(log,current);
    else section.innerHTML=conversation(replies);
    const previous=old.querySelector('.ask-footer');
    const box=previous.querySelector('.ask-composer');
    const area=box.querySelector('textarea');
    const next=document.createElement('template');
    next.innerHTML=footer(replies);
    const replacement=next.content.firstElementChild;
    box.firstElementChild.replaceWith(replacement.querySelector('[data-kind=more]'));
    box.lastElementChild.replaceWith(replacement.querySelector('[data-kind=send]'));
    previous.querySelectorAll(':scope > :not(.ask-composer)').forEach(el=>el.remove());
    box.before(...[...replacement.children].slice(0,-1));
    area.value=draft();
    resize(area);
    const selected=[...old.querySelectorAll('[data-kind]')].find(el=>el.dataset.kind===kind&&el.dataset.value===value&&el.dataset.row===row);
    if(kind==='more'){
      if(more)transition(previous.querySelector('.ask-prompts'));
      box.firstElementChild.focus({preventScroll:true});
      return;
    }
    if(current?.topic==='guide' && ['guideNext','guideNew','topic'].includes(kind)){
      guide.play(section.querySelector('[data-guide-log]'));
      return;
    }
    // Only new conversational prose is typed. Editing a previous choice and
    // opening a card or a saved chat retain their existing interaction model.
    if(['send','topic','goal','days','single','equipment','sets','why','plan','explain'].includes(kind)){
      const turn=section.querySelector('.ask-turn');
      if(turn){
        const children=[...turn.children];
        const lastBubble=children.findLastIndex(el=>el.matches('.ask-answer,.ask-review'));
        const latest=children.slice(lastBubble+1);
        const blocks=kind==='explain' && turn.querySelector('.ask-card')
          ? [...turn.querySelectorAll('.ask-info p')]
          : latest.filter(el=>el.matches('p'));
        if(!blocks.length && current.topic==='pro'){
          const question=turn.querySelector('.axo-plan-guide > p');
          if(question)blocks.push(question);
        }
        if(blocks.length){
          const after=latest.filter(el=>!blocks.includes(el)&&!el.contains(blocks[0]));
          window.WorkoutAxoReplies.write(section,blocks,after);
          return;
        }
      }
    }
    const inline=['slot','explain','detail','why'].includes(kind);
    if(inline&&selected)selected.focus({preventScroll:true});
    const part=kind==='slot'?'.ask-card':kind==='explain'?'.ask-info':kind==='detail'?'.ask-week':kind==='why'?'.ask-turn > .ask-answer:last-of-type':null;
    const reveal=part&&section.querySelector(part);
    if(reveal){
      transition(reveal);
      (kind==='explain'?reveal.parentElement:reveal).scrollIntoView({block:'nearest'});
    } else if(switching){
      transition(section,true);
      window.scrollTo(0,kind==='open'&&current?.past?.length?document.documentElement.scrollHeight:0);
    } else if(inline&&selected)window.scrollTo(0,before);
    else {
      const turn=section.querySelector('.ask-turn');
      transition(turn?.lastElementChild);
      if(atBottom||kind==='send'||kind==='complete')window.scrollTo(0,document.documentElement.scrollHeight);
      else if(turn&&!turn.querySelector('[data-kind=edit]:focus'))turn.lastElementChild?.scrollIntoView({block:'nearest'});
    }
  }


  async function workoutAction(kind, value, id) {
    if (host.active() && kind === 'start') return host.resume();
    let plan, slotId = value;
    if (current.topic === 'today') {
      plan = plans().find(p => p.id === id);
    } else if (current.topic === 'routine' && current.equipment === 'yes') {
      const {pack,saved} = recommendation();
      if (kind === 'download') {
        if (pack.id !== value) return;
        await library.download(pack.id);
        return;
      }
      if (kind === 'save') {
        if (saved || !host.prefs().templates || current.tryOne || library.recordId(pack) !== value) return;
        const day = entries(presetPlan(pack)).findIndex(s=>s.id===current.slot);
        await host.addPreset('weekly', pack.id);
        const installed = library.installed(pack,host.data());
        if (installed) {
          current.slot = entries(installed)[Math.max(day,0)]?.id;
          current.planId = installed.id;
        }
        host.toast('Weekly plan saved in Training');
        return;
      }
      plan = saved;
      if (!plan) {
        const index = entries(presetPlan(pack)).findIndex(s=>s.id===value);
        plan = library.preview(pack.id, host.data());
        slotId = entries(plan)[index]?.id;
      }
    }
    if (kind !== 'start' || !plan || plan.id !== id || plan.archived || plan.deleted ||
        !entries(plan).some(s=>s.id===slotId)) throw Error('This workout changed. Choose it again.');
    await host.startWeekly(plan, slotId);
    if (current.topic === 'today') {
      delete current.slot;
      delete current.exerciseId;
      remember();
    }
  }

  // Save plain text in reading order. Only the live turn can carry actions.
  function previousTurns(){
    if(current.topic==='draft')return [];
    if(current.topic==='guide')return guide.turns(current)
      .map(turn=>({question:turn.prompt,answer:[turn.title,turn.prerequisite,...turn.lines].filter(Boolean).join(' ')}));
    window.WorkoutAxoReplies.finish(live()?.querySelector('.ask-thread'));
    const turns=[];
    const nodes=live()?.querySelectorAll('.ask-turn > :is(p,.ask-answer,.ask-summary,.ask-card),.ask-review summary');
    for(const node of nodes||[]){
      if(node.matches('.ask-answer')){
        turns.push({question:node.querySelector('span').innerText,answer:''});
      }else if(turns.length){
        const text=node.matches('.ask-card')?node.querySelector('h2')?.innerText:node.innerText;
        if(text)turns.at(-1).answer+=(turns.at(-1).answer?' ':'')+text;
      }
    }
    return turns;
  }
  function ask(intent,prompt){
    const topic=intent.topic||'clarify';
    const next=fresh(topic,intent.exerciseId);
    if(current){
      next.id=current.id;
      next.name=current.name;
      next.pinned=current.pinned;
      next.past=[...(current.past||[]),...previousTurns()];
    }
    next.prompt=prompt;
    if(topic==='routine'){
      if(intent.goal)next.goal=intent.goal;
      if(intent.days)next.days=intent.days;
    }
    if(topic==='exercise'&&intent.candidates)next.candidates=intent.candidates;
    if(topic==='recap')next.sessionId=latest()?.id;
    if(topic==='pro')next.proPlan=intent.plan;
    if(topic==='term')next.term=intent.term;
    if(topic==='today')next.workout=host.active()?.name||plans()[0]?.name;
    current=next;
  }
  async function submit(text){
    const intent=language.interpret(text,current,host.data().exercises);
    const inside=current?.topic==='guide';
    const activeNode=inside && guide.currentNode(current);
    let node=guide.resolve(text,activeNode,inside);
    const questionLike=/^(?:how|where|why|can|could|is there|i want|i need)\b/i.test(text)||text.includes('?');
    const guideMiss=!node || (node.page==='search' && !node.ids.length);
    const knownPrompt=Object.values(titles).some(title=>title.toLowerCase().replace(/[?!]$/,'')===text.toLowerCase().replace(/[?!]$/,''));
    const setMention=intent.topic==='sets' && !/^(?:(?:what (?:are|is)|explain) (?:an? |the )?)?(?:sets?|reps?|repetitions?)(?: and (?:sets?|reps?))?[?.!]*$/i.test(text);
    // A mention of a workout, day or strength app can occur in a help request.
    // Keep explicit coaching choices and exercise lookups on their usual paths.
    const appTask=/\b(import(?:er|ing)?|export(?:ing)?|spreadsheet|backup|offline|wi[ -]?fi|no (?:signal|reception)|share|send|friend|schedule|repeat each week|reschedule|calendar|overnight|forgot to|wrong|typo|swap|screen|phone|beep)\b/i.test(text);
    const guideTask=appTask && !intent.kind && ['routine','today','recap','sets'].includes(intent.topic);
    const needsSuggestions=(!intent.kind&&!intent.topic)||setMention||guideTask;
    const generalQuestion=needsSuggestions || (questionLike && ['routine','today'].includes(intent.topic) && !intent.goal && !intent.days);
    const tryGuide=inside && !intent.kind && intent.topic!=='exercise' || generalQuestion;
    if(!knownPrompt && guideMiss && tryGuide && text.trim().split(/\s+/).length>=3){
      const turn=searchTurn, thread=current, area=live()?.querySelector('.ask-composer textarea');
      const status=live()?.querySelector('[data-guide-status]');
      if(status)status.textContent='Searching the guide on this device…';
      try {
        node=await guide.semantic(text,activeNode,setMention && !guideTask);
      } catch {
        node=null;
      } finally {
        if(turn===searchTurn && status)status.textContent='';
      }
      if(turn!==searchTurn||thread!==current||!area?.isConnected)return;
    }
    const uncertain=!node || node.page==='suggestions' || (node.page==='search' && !node.ids.length);
    if(uncertain){
      if(!needsSuggestions)node=null;
      else if(node?.page!=='suggestions')node=guide.suggestions(text,activeNode);
    }
    if(node && !(intent.topic==='sets' && /sets and reps/i.test(text))){
      if(current)current.draft='';else blankDraft='';
      if(!inside){ask({topic:'guide'},text);guide.refresh();}
      moveGuide(node,text,inside?'next':'start');
      return;
    }
    if(current)current.draft='';else blankDraft='';
    more=false;
    if(current?.topic==='routine'&&intent.topic==='routine'&&(intent.days||intent.goal)){
      if(intent.goal){current.goal=intent.goal;current.goalReply=text;}
      if(intent.days){current.days=intent.days;current.daysReply=text;}
      for(const key of ['equipment','tryOne','why','detail','slot','row','exerciseId','unclear'])delete current[key];
      if(intent.goal&&intent.days){current.prompt=text;delete current.goalReply;delete current.daysReply;}
    }else if(intent.kind){
      if(intent.kind==='single')current.tryOne=true;
      if(intent.kind==='equipment')current.equipment=intent.value;
      if(intent.kind==='why')current.why=true;
      if(intent.kind==='detail')current.detail=true;
      delete current.unclear;
    }else{
      ask(intent,text);
    }
    remember();
    redraw('send');
  }


  function moveGuide(node,prompt,action='next'){
    guide.record(current,node,prompt,action);
    more=false;
    remember();
    redraw(action==='start'?'guideNew':'guideNext');
  }
  async function handle({kind,value,id,row}) {
    if(kind==='guide-open')return host.openGuideDestination(value);
    if(kind==='voice')return window.WorkoutAxoDictation.tap();
    window.WorkoutAxoDictation.cancel();
    searchTurn++;
    const status=live()?.querySelector('[data-guide-status]');
    if(status)status.textContent='';
    // Reopened pre-suggestions chats may still carry a legacy unresolved turn.
    if(kind==='guide' && current?.topic!=='guide'){
      const prompt=current?.unclear||current?.prompt;
      const target=prompt && guide.choice(guide.suggestions(prompt),value);
      if(target){ask({topic:'guide'},target.label);guide.refresh();moveGuide(target.node,target.label,'start');}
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
      if(text)await submit(text);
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
      if(current?.topic==='guide')guide.refresh();
    }else if(kind==='topic'&&Object.hasOwn(titles,value)){
      if(current)ask({topic:value});
      else begin(value);
      if(value==='recap')current.sessionId=latest()?.id;
      if(value==='today')current.workout=host.active()?.name||plans()[0]?.name;
      if(value==='guide'){
        guide.record(current,guide.root(),titles.guide,'start');
        guide.refresh();
      }
    }else if(!current)return;
    else if(kind==='save'){
      const thread=current;
      return host.confirmSave(async()=>{
        if(thread!==current)return;
        await workoutAction(kind,value,id);
        remember();
        redraw(kind,value,row);
      });
    }
    else if (kind === 'edit') {
      if (value === 'goal') {delete current.goal;delete current.goalReply;}
      if(value!=='equipment')delete current.daysReply;
      delete current.prompt;
      if (value !== 'equipment') delete current.days;
      for (const name of ['equipment','tryOne','why','detail','slot','exerciseId','row','sets']) delete current[name];
      if (value==='equipment' && current.days!=='3') current.tryOne = true;
    } else if (kind === 'goal' || kind === 'days' || kind === 'equipment' || kind === 'slot') {
      current[kind] = value;
      if (kind === 'slot' && current.topic === 'today') current.previewDate = planner.dateKey();
      delete current.exerciseId;
    } else if (kind === 'single') current.tryOne = true;
    else if (kind === 'detail') current.detail = !current.detail;
    else if (kind === 'sets' || kind === 'why') current[kind] = true;
    else if (kind === 'explain' || kind === 'another') {
      const collapse = row !== undefined && current.exerciseId === value && (current.row == null || current.row === Number(row));
      current.exerciseId = collapse ? undefined : value;
      current.row = collapse || row === undefined ? undefined : Number(row);
    } else if (kind === 'plans') current.picking = true;
    else if (kind === 'plan') {
      current.planId = value;
      current.picking = false;
      delete current.slot;
      delete current.exerciseId;
    } else if (kind === 'library') return host.library();
    else if (kind === 'exercises') return host.switchTab('exercises');
    else if (['start','download'].includes(kind)) {
      await workoutAction(kind,value,id);
      if (kind === 'start') return;
    }
    more=false;
    if(current&&kind!=='open')delete current.unclear;
    remember();
    if (document.querySelector('#app > .ask-screen')) redraw(kind,value,row);
  }
  window.WorkoutAskAxo = {init,begin,render,handle,mounted,conversations};
})();
