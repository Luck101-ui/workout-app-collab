// Drafts use the same exercise prescriptions as the app's program library.
(() => {
 'use strict';
 const words=window.WorkoutAxoIntents.words;
 const library=()=>window.WorkoutSplitLibrary;
 const focusOptions=['Overall strength','Bench press strength','Build muscle','General fitness'];
 const frequencies=['zero','one','two','three','four','five','six','seven'];
 function creation(text){
  const q=words(text);
  if(/\b(how (do|can) i|how to|dont|do not|already|meal|nutrition|diet|travel|study|work meeting)\b/.test(q))return null;
  const requested=/\b(make|create|draft|build|generate|design|write|arrange|organize|schedule|put together|come up with|give me|set me up with|map out|sketch out|can i (?:get|have)|i (?:need|want|would like)|id like|plan me)\b/.test(q);
  if(!requested||/\b(show|view|open|summarize) my\b|\b(my|the) (?:existing|saved|current)\b/.test(q))return null;
  if(/\b(templates?|reusable (?:routine|workout|session))\b/.test(q))return 'template';
  if(/\b(weekly|week|split|program|programme)\b/.test(q))return 'week';
  if(/\bplan\b/.test(q)&&/\b(today|tonight|right now|this morning|this evening)\b/.test(q))return 'workout';
  if(/\b(session|workout|routine)\b/.test(q)&&(!/\bplan\b/.test(q)||/\b(today|now|single|one session)\b/.test(q)))return 'workout';
  return /\bplan\b/.test(q)?'week':null;
 }
 function focus(text){
  const q=words(text);
  if(/\b(bench|benching)\b/.test(q))return 'bench-strength';
  if(/\b(squats?|deadlifts?)\b/.test(q))return 'general-strength';
  if(/\b(push|pull|legs|upper body|lower body|arms)\b/.test(q))return 'ppl-basic';
  if(/\b(muscle|hypertrophy|bulk|size)\b/.test(q))return 'ppl-basic';
  if(/\b(general fitness|beginner|everyday|functional|consisten\w*|fitness|first time|stay active|get moving)\b/.test(q))return 'functional-strength';
  if(/\b(overall|general|full body|whole body|all (?:round|around))\b/.test(q))return 'general-strength';
  return null;
 }
 function parameters(text,prior={}){
  const q=words(text),days=[...new Set(window.WorkoutAxoCalendar.weekdayTokens(text))];
  const count=q.match(/\b([1-7]|one|two|three|four|five|six|seven) (?:days?|times|sessions?|workouts?)\b/);
  const n=count?Number(count[1])||frequencies.indexOf(count[1]):prior.count;
  const equipment=/\b(bodyweight|no equipment|without equipment)\b/.test(q)?'bodyweight':
   /\b(?:only|just) (?:a pair of )?dumbbells?\b|\bdumbbells? only\b/.test(q)?'dumbbell':prior.equipment;
  const part=q.match(/\b(squats?|deadlifts?|push|pull|legs|upper body|lower body|arms)\b/)?.[1];
  const emphasis=({squats:'squat',deadlifts:'deadlift','upper body':'push','lower body':'legs',arms:'pull'})[part]||part;
  return {...prior,focus:focus(text)||prior.focus,emphasis:emphasis||prior.emphasis,days:days.length?days:prior.days,count:n,equipment};
 }
 function reply(text,last){
  if(last?.kind!=='draft-question')return false;
  const q=words(text);
  return !!(focus(text)||window.WorkoutAxoCalendar.dateOnly(text)||/^(?:cancel|never mind|nevermind|retry|try again|choose exercises myself|edit manually|keep the suggested days|strength|stronger|general strength|yes please)$/.test(q)
    ||/\b(?:\d|one|two|three|four|five|six) (?:days?|times|sessions?)\b/.test(q)
    ||(!text.includes('?')&&!/\b(what|which|how|show|find|open|timer|last|today s workout|start|pause|delete|stop)\b/.test(q)&&q.length>0&&q.length<160));
 }
 const question=(draft,prompt,choices)=>({id:crypto.randomUUID(),kind:'draft-question',draft,prompt,choices});
 function render(card,esc,active){
  const answers=active?card.choices.map((label,i)=>window.WorkoutUI.button({action:'ask-axo',variant:'secondary',html:esc(label),
   attributes:'data-kind="card-draft-answer" data-value="'+esc(card.id)+'" data-index="'+i+'"'})).join(''):'';
  return '<section class="dashboard-module axo-training-card"><h2>'+esc(card.prompt)+'</h2>'+answers+'</section>';
 }
 function blueprint(kind,text,last){
  const prior=last?.draft||{};
  const draft=parameters(text,prior);
  draft.kind=kind;
  if(!last)draft.title=text.match(/(?:named|called)\s+["“]([^"”]{1,100})["”]/i)?.[1];
  const q=words(text);
  if(/^(cancel|never mind|nevermind)$/.test(q))return {message:'Draft cancelled.'};
  if(/^(choose exercises myself|edit manually)$/.test(q))return {manual:true};
  const mixed=/\b(strength|stronger)\b/.test(q)&&/\b(muscle|lose weight|weight loss)\b/.test(q);
  if(!draft.focus||mixed){
   const prompt=mixed?'Which goal should this draft prioritize?':/\b(stronger|strength)\b/.test(q)?'What would you like to get stronger at?':'What would you like this '+({week:'weekly plan',template:'template',workout:'session'}[kind])+' to focus on?';
   return {card:question(draft,prompt,last?[...focusOptions,'Edit manually']:focusOptions)};
  }
  let packId=draft.focus;
  const count=draft.days?.length||draft.count;
  if(packId==='ppl-basic'&&kind==='week'&&[5,6].includes(count))packId=count===5?'upper-lower-arms':'ppl-six';
  const pack=library().packs.find(p=>p.id===packId);
  if(kind==='week'&&count>pack.days.length&&q!=='keep the suggested days'){
   return {card:question({...draft,days:undefined,count:undefined},'This program has '+pack.days.length+' different sessions. Which days would you like to use?', ['Keep the suggested days','Edit manually'])};
  }
  return {draft,pack};
 }
 async function generate(kind,text,last,host,report=()=>{}){
  const request=blueprint(kind,text,last);
  if(!request.pack)return request;
  const {draft,pack}=request;
  try{
   if(!library().isReady(pack.id)){
    report('Loading the '+pack.name+' program…');
    await library().download(pack.id);
   }
   report('Preparing your '+({week:'weekly plan',template:'template',workout:'session'}[kind])+'…');
   const plan=library().preview(pack.id,host.data());
   const rawDays=draft.days||[],count=kind==='week'?rawDays.length||draft.count||plan.slots.length:1;
   const matching=draft.emphasis?plan.slots.filter(s=>(s.template.name+' '+s.template.exercises.map(e=>e.name).join(' ')).toLowerCase().includes(draft.emphasis)): [];
   let sources=kind!=='week'&&matching.length?matching:plan.slots;
   if(kind==='week'&&count<plan.slots.length&&pack.id==='bench-strength'){
    const bench=s=>s.template.name.toLowerCase().includes('bench');
    sources=[...plan.slots.filter(bench),...plan.slots.filter(s=>!bench(s))];
   }
   const slots=sources.slice(0,count).map((s,i)=>{
    const t=s.template;
    if(draft.equipment)t.exercises=t.exercises.filter(e=>draft.equipment==='bodyweight'?
     /bodyweight/i.test(e.name):/dumbbell|bodyweight/i.test(e.name));
    return {...s,weekday:rawDays[i]??(draft.count&&!rawDays.length?Math.floor(i*7/count):s.weekday)};
   });
   if(slots.some(s=>!s.template.exercises.length))return {card:question(draft,'This program has no matching exercises for that equipment on one or more days. Would you like to choose the exercises?', ['Edit manually'])};
   const date=window.WorkoutPlanner.dateKey(),id=crypto.randomUUID();
   const card=kind==='week'?{kind,date,id:'axo-week-'+id,name:draft.title||pack.name,day:slots[0].weekday,slots}:
    {kind,date,id,name:draft.title||slots[0].template.name,exercises:slots[0].template.exercises};
   const detail=kind==='week'&&slots.length<plan.slots.length?' · '+slots.length+' of '+plan.slots.length+' program sessions':'';
   return {card,message:'Here’s a draft from '+pack.name+detail+'. Review it below.'};
  }catch(error){
   return {card:question(draft,error.message||'The program could not be loaded.', ['Try again','Edit manually'])};
  }
 }
 window.WorkoutAxoDrafts={creation,reply,render,generate};
})();
