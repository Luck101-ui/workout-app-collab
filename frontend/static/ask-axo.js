/* Guided questions keep only choices and references in this profile. Resolve the
   actual saved workout again at display time and before every action. */
(() => {
  'use strict';
  const key = 'workout.askAxo.v1';
  const titles = {
    routine: 'Choose a routine for me',
    today: 'What should I do today?',
    exercise: 'Explain an exercise',
    sets: 'What are sets and reps?'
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
  let host, current, history = [], showHistory = false, more = false;

  function init(adapter) {
    host = adapter;
    const saved = host.readLocal(key, {});
    if (Array.isArray(saved.threads)) {
      history = saved.threads.filter(t => t && Object.hasOwn(titles, t.topic)
        && typeof t.id === 'string' && Number.isFinite(t.time) && Number.isFinite(new Date(t.time).getTime())).slice(0, 12);
      current = history.find(t => t.id === saved.open);
    }
  }

  function remember() {
    if (current) history = [current, ...history.filter(t => t.id !== current.id)].slice(0, 12);
    try {
      localStorage.setItem(key, JSON.stringify({threads: history, open: current?.id}));
    } catch {
      host.toast('Axo could not save this conversation on this device.');
    }
  }

  function begin(topic, exerciseId) {
    showHistory = more = false;
    current = {topic, id: crypto.randomUUID(), time: Date.now()};
    if (topic === 'exercise') current.exerciseId = exerciseId;
    if (topic === 'routine') {
      const config = host.prefs().introSetup?.configuration;
      const selected = Array.isArray(config?.selectedGoals) ? config.selectedGoals : [config?.primary];
      if (selected.length === 1 && Object.hasOwn(goals, selected[0])) current.goal = selected[0];
    }
    remember();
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

  function questionList() {
    const symbols = {routine:'calendar', today:'play', exercise:'dumbbell', sets:'info'};
    const topics = host.active() || plans().length
      ? ['today','routine','exercise','sets'] : ['routine','today','exercise','sets'];
    return choices(topics.map(topic => option('topic', titles[topic], topic, symbols[topic])).join(''));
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
      const content = `<span>${host.esc(e.name)}</span><span>${host.esc(label)}</span>`;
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
    return library.prepare(pack.id, host.data(), null, () => 'preview-' + n++)[0].entity;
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
    let text = user(titles.routine);
    if (!Object.hasOwn(goals,current.goal)) {
      return text + '<p>What’s your main goal?</p>' + choices(Object.entries(goals)
        .map(([id,label])=>option('goal',label,id,'trophy')).join(''));
    }
    text += '<p>What’s your main goal?</p>' + user(goals[current.goal], 'goal') + '<p>How many days a week can you train?</p>';
    if (!current.days) {
      return text + choices(['1','2','3','4+'].map(n=>option('days',n+(n==='1'?' day':' days'),n,'calendar')).join(''));
    }
    const frequency = host.esc(current.days) + (current.days==='1'?' day a week':' days a week');
    text += user(frequency,'days');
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
    const start = user(titles.today);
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
    const lead = target === undefined ? user(exercise.name) : target ? `<strong>${host.esc(target)}</strong>` : '';
    return lead + `<p>${host.esc(description)}</p>${detail}`;
  }

  function exercisePicker() {
    const prompt = user(titles.exercise);
    if (current.exerciseId) return prompt + explanation(current.exerciseId);
    const ids = host.active()?.exercises.map(e=>e.exercise_id) ||
      window.WorkoutPresetCatalogue.starter.days.flatMap(d=>d.exercises.map(e=>e.key));
    const items = host.data().exercises.filter(e=>!e.archived && ids.includes(e.id));
    if (!items.length && !host.prefs().exercisesEnabled) return prompt + '<p>Open Exercises in Navigation & layout to look up a movement, or choose an exercise from a suggested workout.</p>';
    const list = items.map(e=>option('explain',e.name,e.id,'dumbbell')).join('');
    return prompt + '<p>Which exercise would you like to learn about?</p>' +
      choices(list+(host.prefs().exercisesEnabled ? option('exercises','Open exercise library','','search') : ''));
  }

  function conversation(replies) {
    if (showHistory) {
      const rows = history.map(t=>{
        const detail = t.topic === 'routine' && Object.hasOwn(goals,t.goal) ? goals[t.goal] : titles[t.topic];
        const date = new Date(t.time).toLocaleString(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
        return option('open',detail+' · '+date,t.id,'chat');
      }).join('');
      return '<h2>Recent questions</h2><p class="muted">Your last 12 conversations on this device. Plans and workouts reflect your latest changes.</p>'+
        (rows ? choices(rows) : '<p>Choose a question to start.</p>') + control('new','New question');
    }
    if (!current) {
      return `<div class="ask-welcome">${window.WorkoutElementHelp.axoFace}<h2>What can I help with?</h2>${questionList()}</div>`;
    }
    let body = '';
    if (current.topic === 'routine') body = routine(replies);
    if (current.topic === 'today') body = today(replies);
    if (current.topic === 'exercise') body = exercisePicker();
    if (current.topic === 'sets' || current.sets) {
      body += user(titles.sets) + '<p>One rep is one complete movement. A set is a group of reps you do before resting.</p><p><strong>3 × 8–12</strong> means three sets of 8 to 12 reps. Log what you did and tap the check mark after each set.</p>';
    }
    return body;
  }

  function footer(options) {
    if (!current || showHistory) return '';
    if (current.topic === 'exercise' && current.exerciseId) options.push(control('another','Another exercise'));
    if (current.topic !== 'sets' && !current.sets && options.length < 2) options.push(control('sets','What’s a set?'));
    if (options.length < 2) options.push(control('new','New question'));
    const toggle = control('more',host.icon(more?'close':'plus'),'','icon',
      `aria-label="More questions" aria-expanded="${more}"`);
    return `<div class="ask-footer">${more?questionList():''}<div class="ask-replies">${toggle}${options.join('')}</div></div>`;
  }

  function render() {
    const replies = [];
    const text = conversation(replies);
    const left = showHistory ? control('back',host.icon('back'),'','icon','aria-label="Back to Ask Axo"')
      : control('history',host.icon('history'),'','icon','aria-label="Recent questions"');
    const compose = control('new',host.icon('newMessage'),'','icon','aria-label="Start a new question"');
    return `<header class="page-top training-header" data-header-state="fixed">
      <div class="header-leading">${left}${compose}</div><h1 class="page-title">Ask Axo</h1>
      <div class="header-actions">${host.mainHeaderActions()}</div></header>
      <section class="ask-thread" aria-label="Conversation" aria-live="polite">${text}</section>
      ${footer(replies)}`;
  }

  function redraw(kind, value, row) {
    host.render();
    const root = document.querySelector('#app > .ask-screen');
    if (!root) return;
    const target = root.querySelector('.ask-thread');
    const selected = [...root.querySelectorAll('[data-kind]')].find(el => el.dataset.kind === kind && el.dataset.value === value && el.dataset.row === row);
    const next = target.querySelector('.ask-options button, .ask-actions button, button[data-kind="new"]');
    (selected || next || root.querySelector('.ask-replies button'))?.focus({preventScroll:true});
    if (kind === 'explain' && selected?.closest('.ask-card')) {
      selected.parentElement.scrollIntoView({block:'nearest'});
      return;
    }
    if (kind === 'why' || kind === 'detail') {
      const answer = root.querySelector(kind === 'why' ? '.ask-thread > .ask-answer' : '.ask-week');
      if (answer) {
        answer.scrollIntoView({block:'center'});
        return;
      }
    }
    if (kind === 'slot') {
      target.querySelector('.ask-card')?.scrollIntoView({block:'nearest'});
    } else {
      const top = !current || showHistory || kind==='topic' || kind==='open' || kind==='back';
      window.scrollTo(0, top ? 0 : document.documentElement.scrollHeight);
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
        plan = library.prepare(pack.id, host.data())[0].entity;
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

  async function handle({kind, value, id, row}) {
    if (kind === 'new') {
      current = null;
      showHistory = false;
    } else if (kind === 'history' || kind === 'back') {
      showHistory = kind === 'history';
    } else if (kind === 'open') {
      current = history.find(t => t.id === value);
      showHistory = false;
    } else if (kind === 'topic' && Object.hasOwn(titles,value)) {
      begin(value);
    } else if (!current) return;
    else if (kind === 'more') more = !more;
    else if (kind === 'edit') {
      if (value === 'goal') delete current.goal;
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
    else if (['start','save','download'].includes(kind)) {
      await workoutAction(kind,value,id);
      if (kind === 'start') return;
    }
    if (kind !== 'more') more = false;
    if (kind !== 'more' && kind !== 'topic') remember();
    if (document.querySelector('#app > .ask-screen')) redraw(kind,value,row);
  }
  window.WorkoutAskAxo = {init,begin,render,handle};
})();
