/* Pure local interpretation. The result describes a question, never a write. */
(() => {
  'use strict';
  const identity=typeof module==='object'?require('./exercise-identity.js'):window.WorkoutExerciseIdentity;
  const clean = value => String(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/['’]/g,'').replace(/[^a-z0-9+]+/g,' ').trim()
    .replace(/\bwork out\b/g,'workout').replace(/\bdb\b/g,'dumbbell').replace(/\bbb\b/g,'barbell')
    .replace(/\br i r\b/g,'rir').replace(/\br p e\b/g,'rpe');
  const terms = {
    rir:'RIR means reps in reserve. If you finish a set with 2 RIR, you think you could have done two more reps.',
    rpe:'RPE means rating of perceived exertion. On the lifting scale, 10 means you could not do another rep. An 8 means about two reps left.',
    pb:'A personal best (PB or PR) is your best recorded result for a particular exercise and measure.',
    warmup:'A warm-up set is a lighter practice set before your working sets. Workout marks it with W.',
    dropset:'In a drop set, you lower the weight and continue the exercise with little rest. Workout marks it with D.'
  };
  // One insertion, deletion, replacement or neighbouring transposition.
  function near(a,b) {
    if (a===b) return true;
    if (Math.min(a.length,b.length)<4 || Math.abs(a.length-b.length)>1) return false;
    if (b.length>a.length) return near(b,a);
    let i=0;
    while (a[i]===b[i]) i++;
    if (a.length!==b.length) return a.slice(i+1)===b.slice(i);
    return a.slice(i+1)===b.slice(i+1) ||
      (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
  }
  function matches(input,exercises,partial=false) {
    const query=clean(identity.searchKey(input)).replace(/^what s /,'whats ').replace(/^(?:can you |please )?(?:explain |how (?:do i |to |can i )|show me |tell me about |what is |whats |what are )?/,'')
      .replace(/^(?:perform |do |the |a |an )+/,'').replace(/ (?:exercise|technique|form)$/,'');
    if(query.length<2)return [];
    const words=query.split(' ');
    const exactIds=new Set(identity.candidates(query).map(e=>e.id));
    return exercises.flatMap(e=>{
      if(e.archived || e.deleted)return [];
      const name=clean(identity.key(e.name));
      const exact=name===query || (exactIds.has(e.id) && !!identity.resolve(e));
      const score=identity.searchRank(e,query,'',identity.displayName(e));
      if(exact)return [{e,score,exact:true,shared:exactIds.size>1}];
      // A short chat reply such as "no" must not select a movement by substring.
      if((!partial && query.length<4)||/^(yes|no|yep|yeah|nope)$/.test(query))return [];
      if(Number.isFinite(score))return [{e,score}];
      // Keep the original one-edit spelling fallback for exercise names only.
      const tokens=name.split(' ');
      if(!words.every(w=>tokens.some(t=>near(w,t))) || words.every(w=>tokens.includes(w)))return [];
      return [{e,score:10+Math.max(0,tokens.length-words.length)}];
    }).sort((a,b)=>Number(!!b.exact)-Number(!!a.exact)||a.score-b.score||a.e.name.localeCompare(b.e.name));
  }
  function interpret(text,context={},exercises=[]) {
    context=context||{};
    const q=clean(text);
    const words=q.split(' ');
    const has=(...keys)=>keys.some(k=>words.some(w=>near(w,k)));
    const routine=context.topic==='routine';
    const namedPlans=[...q.matchAll(/\b(axo|stats|social) pro\b/g)];
    if(namedPlans.length===1)return {topic:'pro',plan:namedPlans[0][1]};
    if(namedPlans.length || /\bpro (plans?|models?|tiers?|subscriptions?)\b|^(compare|explore) pro$/.test(q))return {topic:'pro'};
    if (/^(yes( i have all of that)?|yeah|yep|i do|i have (it|everything|all of that)|no|nope|im missing equipment)$/.test(q) && routine) {
      const yes=!/^(no|im missing)/.test(q);
      if(context.goal && context.days && context.days!=='3'&&!context.tryOne)return yes?{kind:'single'}:{};
      if(context.goal && context.days && !context.equipment)return {kind:'equipment',value:yes?'yes':'other'};
    }
    if(routine && context.goal && context.days && context.days!=='3' && /^(show me |try )?(one|a single) workout$/.test(q))return {kind:'single'};
    if(context.equipment==='yes'&&routine&&/^(why|why this (plan|routine|workout))$/.test(q))return {kind:'why'};
    if((routine&&context.equipment==='yes'||context.topic==='today') && /^(see |show |show me )?(my |the )?(week|set targets)$/.test(q))return {kind:'detail'};
    if(/\b(rir|rpe|pr|pb|reps in reserve|personal (best|record)|warm ?up set|drop ?set)\b/.test(q)){
      const term=/rir|reps in reserve/.test(q)?'rir':/rpe/.test(q)?'rpe':/warm/.test(q)?'warmup':/drop/.test(q)?'dropset':'pb';
      return {topic:'term',term};
    }
    if (/\b(last workout|latest workout|last session|how did i do|workout summary|workout recap)\b/.test(q))return {topic:'recap'};
    if (/\b(current exercise|this exercise|active exercise)\b/.test(q))return {topic:'exercise',active:true};
    if (has('today','todays')||/^(whats next|what should i do|next workout|resume workout|my next workout)$/.test(q))return {topic:'today'};
    const day=q.match(/\b(once|twice|one|two|three|four|five|six|seven|[1-7]\+?)(?: days?\b| times?\b|x\b|\s*(?:a|per) week|$)/);
    const number=day && (parseInt(day[1])||({once:1,twice:2,one:1,two:2,three:3,four:4,five:5,six:6,seven:7})[day[1]]);
    const days=number?String(number>=4?'4+':number):undefined;
    const goal=has('strength','stronger','strong')?'strength':has('muscle','muscles','hypertrophy','mass')?'hypertrophy':
      has('fitness','health','healthy','fitter')?'health':has('habit','consistent','consistency','beginner')?'consistency':undefined;
    if((goal||days)&&!/\b(dont|not|cant|never|avoid|instead of)\b/.test(q))return {topic:'routine',goal,days};
    if(has('routine','program','programme','workout')||words.some(w=>w!=='plank'&&near(w,'plan'))||/get started|new to lifting/.test(q))return {topic:'routine'};
    if (/\b(sets?|reps?|repetitions?)\b/.test(q))return {topic:'sets'};
    if (/^(explain (an |another )?exercise|exercises?|another exercise)$/.test(q))return {topic:'exercise'};
    const found=matches(text,exercises);
    if(found.length){
      // A typed name may be a shared alias, even when it is also a personal title.
      // Never truncate exact alternatives or pick one because another was archived.
      const exact=found.filter(m=>m.exact);
      const choices=exact.length?exact:found.slice(0,6);
      if(choices.length===1&&!choices[0].shared)return {topic:'exercise',exerciseId:choices[0].e.id};
      return {topic:'exercise',candidates:choices.map(m=>m.e.id)};
    }
    return {};
  }
  const prompts=['What should I do today?','Choose a routine for me','Get stronger','Build muscle','Build a habit',
    'Improve general fitness','Explain an exercise','What are sets and reps?','What is RIR?','What is RPE?','What is a drop set?','Which Pro plan fits me?'];
  function complete(text,exercises,extra=[]) {
    const q=clean(text);
    if(!q)return [];
    const options=[...extra,...prompts].filter(s=>clean(s).includes(q)&&clean(s)!==q);
    if(q.length>=2)options.push(...matches(text,exercises,true).slice(0,3).map(m=>identity.displayName(m.e)));
    return [...new Set(options)].slice(0,3);
  }
  const api={interpret,complete,terms};
  if(typeof module!=='undefined')module.exports=api;
  else window.WorkoutAxoLanguage=api;
})();
