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
  function subscription(text) {
    const q=clean(text);
    const namedPlans=[...q.matchAll(/\b(axo|stats|social) pro\b/g)];
    if(namedPlans.length===1)return {topic:'pro',plan:namedPlans[0][1]};
    if(namedPlans.length || /\bpro (plans?|models?|tiers?|subscriptions?)\b|^(compare|explore) pro$/.test(q))return {topic:'pro'};
  }
  function exercise(text,exercises=[]) {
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
  const prompts=['Where do I start?','How do I log a set?','How do I add a widget?','What are sets and reps?','What is RPE?','What is a drop set?'];
  function complete(text,exercises,extra=[]) {
    const q=clean(text);
    if(!q)return [];
    const options=[...extra,...prompts].filter(s=>clean(s).includes(q)&&clean(s)!==q);
    if(q.length>=2)options.push(...matches(text,exercises,true).slice(0,3).map(m=>identity.displayName(m.e)));
    return [...new Set(options)].slice(0,3);
  }
  // Classify the request before searching for similar words. Never return a command.
  function boundary(q){
    const referral=(reason,help)=>({page:'referral',reason,help});
    const instruction=/\b(how (?:can i|do i|to|would i)|where|which (?:button|menu|screen)|show me how|steps to)\b/.test(q);
    const controls=/\b(button|menu|screen|field|tap|click|press|open|setting|select)\b/.test(q);
    const scheduling=/\b(busy|cant make|cannot make|cant train|unavailable|reschedule|schedule|move|skip|missed|conflict|clash|instead|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(q);
    const planning=/\b(plan|program(?:me)?|routine|split|workouts?|session|train(?:ing)?)\b/.test(q);
    const personal=/\b(what (?:should|do|would|can) i do|what would you|what to do|do you think i|should i|should my|which .* for me|is it ok|advice|advise|recommend|suggest|best for me|help me decide|what do you think)\b/.test(q);
    const prescription=/\b(what to train|workout for (?:me|today)|train (?:my|for)|how many (?:reps|sets) (?:for|to)|what weight (?:for|to)|how much (?:to|should i) lift|plan for me)\b/.test(q);
    const optimization=/\b(best|ideal|optimal|better|enough|too much|too many)\b/.test(q) &&
      /\b(reps?|sets?|rir|rpe|workouts?|exercises?|hypertrophy|training|protein|diet|routine)\b/.test(q);
    const command=/^(?:(?:can|could|would|will) you |please |axo )*(?:make|write|build|plan|design|create|change|choose|pick|update|adjust|swap|move|reschedule|edit|copy|duplicate|join|leave|archive|unarchive|block|unblock|invite|mute|upload|discard|reset|export|import|rearrange|reorder|rename|unpin|pin|vote|clear|undo|extend|stop|delete|remove|cancel|save|start|log|send|add)\b/.test(q);
    const act=command && (/\b(you|for me|my|me)\b/.test(q) || /^(please|axo) /.test(q));
    const advice=!controls && (personal || !instruction && (prescription || optimization));
    const unavailable=/\b(barcode|watch face|garmin|translate|translation|pdf|email me|face id|biometric|gym pass|day pass|playlist|train ticket|plane ticket|opera ticket)\b/.test(q) ||
      /\bcamera\b/.test(q) && /\b(reps|count|watching|detect)\b/.test(q);
    if(unavailable||/\b(pay for|payment|buy a ticket|purchase a pass)\b/.test(q)||
       /\b(account|accounts)\b/.test(q)&&/\b(delete|deactivate|remove|close|erase)\b/.test(q))return referral('unknown');
    if(!controls && /\b(technique|proper form|my form|exercise science|muscle gain|lose weight|build muscle|get stronger|gain strength|improve my|stalled|plateau|injury|pain|sore|hurt|how to perform)\b/.test(q) &&
       !/\b(record|log|chart|track)\b/.test(q))return referral('technique');
    const conflict=!instruction && /\b(im busy|i am busy|busy on|cant make|cant train|conflict|clash|unavailable on)\b/.test(q);
    if(scheduling && (advice||act||conflict) && !/\b(widget|tab|dashboard|screen|equipment|machine)\b/.test(q))
      return referral('schedule','move-planned-day');
    const review=/\b(recap|summari[sz]e|analy[sz]e|review my|how did i do|how am i doing|what did i|what was my|how much did i|(?:what is|whats) my (?:best|max|weight|rir|rpe|last|weekly|total))\b/.test(q);
    if(!instruction && (review||/^(?:my )?(?:last|latest|previous) (workout|session)$/.test(q)))
      return referral('review','past-session');
    if(act){
      const help=/\b(start|begin)\b/.test(q)&&planning?'start-workout':
        /\b(log|record)\b/.test(q)&&/\b(sets?|reps?)\b/.test(q)?'log-set':undefined;
      if(help||!planning||/\b(rename|pin|delete|archive|copy|export|remove|duplicate)\b/.test(q))return referral('action',help);
    }
    const routine=planning && (act || /^(?:get|give|find|show|make|design|build|write|create) (?:me |a |an )|^i (?:want|need) (?:a |an )/.test(q));
    const shortcut=/^(?:whats |what is )?(?:my )?(?:next workout|todays workout|whats next|.*days (?:a|per) week|build a habit|improve general fitness|explain an exercise)$/.test(q);
    if(advice||routine||shortcut)return referral('training',planning?'weekly-schedule':undefined);
    return null;
  }
  const api={subscription,exercise,complete,terms,boundary};
  if(typeof module!=='undefined')module.exports=api;
  else window.WorkoutAxoLanguage=api;
})();
