/* A content-only contract. The same routes serve typing, browsing and screen Help. */
(() => {
  'use strict';
  const branches = {tour:'Show me around', how:'How do I do something?', meaning:'What does something mean?', missing:'I can’t find something'};
  const facets = {meaning:'What does it mean?', where:'Where do I find it?', how:'How do I use it?', missing:'Why is it missing?'};
  const normalize = value => value.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const list = (value,max=500) => Array.isArray(value) && value.length<=max;
  const nonempty = value => typeof value==='string' && !!value.trim() && value.length<=8000;
  function validate(bank) {
    const fail = message => { throw Error('Invalid Axo help: '+message); };
    if(bank?.contract!==2 || !Number.isSafeInteger(bank.edition) || bank.edition<1 ||
        !list(bank.topics) || !bank.topics.length || !list(bank.featured,8) || !list(bank.tours,40)) fail('edition');
    if(!/^[a-f0-9]{64}$/.test(bank.searchFingerprint)||!list(bank.startQuestions,50)||!bank.startQuestions.every(nonempty)||!list(bank.clarifications,50))fail('guide routes');
    const examples=new Set();
    const ids=new Set(), contexts=new Set(), questions=new Set(), terms=new Map(), tours=new Set();
    if(!bank.ambiguous || typeof bank.ambiguous!=='object')fail('ambiguity rules');
    for(const t of bank.topics){
      if(!t || !['id','title','group','entry','where','how','missing','answer'].every(k=>nonempty(t[k])) ||
         !/^[a-z][a-z0-9-]*$/.test(t.id) || ids.has(t.id) || questions.has(normalize(t.question||t.title)) ||
         ![t.terms,t.contexts,t.related].every(a=>list(a,80)&&a.every(nonempty)) || !t.terms.length) fail('topic '+t?.id);
      for(const facet of Object.keys(facets)){
        const values=t.examples?.[facet];
        if(!list(values,40)||!values.length||!values.every(nonempty))fail('examples '+t.id);
        for(const value of values){
          const phrase=normalize(value);
          if(examples.has(phrase))fail('duplicate example '+phrase);
          examples.add(phrase);
        }
      }
      if(t.requires!==undefined&&!nonempty(t.requires))fail('prerequisite '+t.id);
      ids.add(t.id); questions.add(normalize(t.question||t.title));
      for(const phrase of new Set(t.terms.map(normalize))){
        if(!terms.has(phrase))terms.set(phrase,[]);
        terms.get(phrase).push(t.id);
      }
      for(const key of [t.entry,...t.contexts]){
        if(contexts.has(key)) fail('overlapping context '+key);
        contexts.add(key);
      }
    }
    for(const [phrase,matches] of terms){
      if(matches.length>1 && JSON.stringify(matches)!==JSON.stringify(bank.ambiguous[phrase]))fail('overlapping phrase '+phrase);
    }
    const links=[...bank.featured,...bank.topics.flatMap(t=>t.related)];
    for(const t of bank.topics){
      if(t.signals!==undefined && (!list(t.signals,6) || t.signals.length<2 ||
          !t.signals.every(group=>list(group,30)&&group.length&&group.every(cue=>nonempty(cue)&&normalize(cue)))))
        fail('topic signals '+t.id);
      if(t.followups===undefined)continue;
      if(!list(t.followups,12))fail('follow-ups '+t.id);
      for(const rule of t.followups){
        if(!rule || !Object.hasOwn(facets,rule.facet) || !list(rule.cues,20) || !rule.cues.length ||
            !rule.cues.every(cue=>nonempty(cue)&&normalize(cue)))fail('follow-up '+t.id);
        links.push(rule.id);
      }
    }
    for(const tour of bank.tours){
      if(!nonempty(tour?.id)||tours.has(tour.id)||!nonempty(tour.title)||!list(tour.steps,30)||!tour.steps.length) fail('walkthrough');
      tours.add(tour.id);links.push(...tour.steps);
    }
    for(const pair of bank.clarifications){
      if(!list(pair.ids,2)||pair.ids.length!==2||new Set(pair.ids).size!==2||!nonempty(pair.prompt))fail('clarification');
      links.push(...pair.ids);
    }
    if(!links.every(id=>ids.has(id))) fail('broken topic link');
    return bank;
  }
  if(typeof module!=='undefined'){module.exports={validate};return;}
  const cacheKey='workout.axoHelp.v2', channel='/axo-help/v2/';
  let bank=validate(window.WorkoutAxoBank), pending;
  function adopt(candidate){
    validate(candidate);
    if(candidate.edition>bank.edition) bank=candidate;
  }
  try{const saved=localStorage.getItem(cacheKey);if(saved)adopt(JSON.parse(saved));}catch{/* Start with the bundled edition. */}
  async function check(){
    const options={cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)};
    const response=await fetch(channel+'latest.json',options);
    if(!response.ok)return;
    const meta=await response.json();
    if(meta.contract!==2 || !Number.isSafeInteger(meta.edition) || meta.edition<=bank.edition || !/^[0-9a-f]{64}$/.test(meta.sha256))return;
    const payload=await fetch(channel+'edition-'+meta.edition+'.json',options);
    if(!payload.ok)return;
    const bytes=await payload.arrayBuffer();
    if(bytes.byteLength>2_000_000)return;
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    if(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')!==meta.sha256)return;
    const next=validate(JSON.parse(new TextDecoder().decode(bytes)));
    if(next.edition!==meta.edition)return;
    // Another window may already have a newer edition.
    const saved=localStorage.getItem(cacheKey);
    if(saved){try{adopt(JSON.parse(saved));}catch{/* Replace an unreadable copy. */}}
    if(next.edition<=bank.edition)return;
    localStorage.setItem(cacheKey,JSON.stringify(next));
    adopt(next);
  }
  function refresh(){
    if(!pending)pending=check().catch(()=>{}).finally(()=>{pending=null;});
    return pending;
  }
  window.addEventListener('storage',event=>{
    if(event.key===cacheKey && event.newValue){try{adopt(JSON.parse(event.newValue));}catch{/* Keep last good edition. */}}
  });
  const topic=id=>bank.topics.find(t=>t.id===id);
  const read=(id,facet='meaning')=>({page:'answer',id,facet});
  const root=()=>({page:'home'});
  const fromEntry=entry=>{const t=bank.topics.find(t=>t.entry===entry||t.contexts.includes(entry));return t&&read(t.id);};
  const button=(label,node)=>({label,node});
  // A named task selected while browsing is more specific than the opening category.
  const isTask=t=>/^(Add|Arrange|Back up|Change|Choose|Correct|Create|Dictate|Export|Find|Finish|Fix|Get|Import|Keep|Log|Look up|Make|Move|Open|Recover|Restore|Return|Reuse|Send|Set up|Silence|Skip|Start|Substitute|Update)\b/.test(t.title);
  const browseFacet=(t,branch)=>isTask(t)&&branch==='missing'?'how':branch;
  const destinations={
    'add-widget':['Open Training dashboard','dashboard'],
    navigation:['Open Navigation & layout','layout'],
    'text-size':['Open Accessibility','accessibility'],
    'measurement-units':['Open Workout settings','tracking'],
    'past-session':['Open History','history'],
    'edit-history':['Open History','history'],
    'appearance':['Open Visual style','style']
  };
  const missingLabels={
    'add-widget':'My widget isn’t listed',navigation:'One of my tabs is missing',
    'add-movement':'My movement isn’t in the picker','resume-session':'I don’t see Resume workout',
    'receive-template':'I can’t find the shared plan','past-session':'A workout is missing',
    'import-strong':'The import won’t save','weekly-schedule':'My plan stops after one week'
  };
  const examples={
    'set-types':'The first preparation set can show W, followed by numbered working sets.',
    rom:'Choose Mixed ROM for a set that combines full and partial repetitions.',
    predicted:'A set of 6 meets a 5+ reps target. A set of 4 falls short.',
    'record-book':'Choose a squat record to see its result and date on the widget.',
    'profile-sets':'One working set involving three muscles still adds one set to the Profile count.',
    review:'If you open Weekly review midweek, look at the dates to see which two complete weeks it compares.',
    distribution:'One direct set plus one indirect set gives that muscle 1.5 set equivalents.',
    'visual-sets':'A grey region has zero counted sets for the selected dates and filter.',
    recovery:'A region trained yesterday fades as that logged session gets older.',
    'planned-volume':'For a phase minimum of eight direct sets, six completed direct sets leave two to go.',
    'effort-range':'If the target range is 2–3 RIR, a logged 2 RIR falls inside it.',
    spacing:'Monday at 6 pm to Wednesday at 6 pm leaves a 48-hour gap.',
    bodyweight:'Saving a corrected weight for Tuesday updates Tuesday’s entry.',
    conditioning:'Two eligible 10-minute timed sets add 20 minutes.',
    macros:'A food entry with 20 g of protein adds 20 g to the protein total.',
    energy:'With no manual energy value, 10 g of protein alone contributes 40 kcal.',
    checkin:'Leaving sleep quality blank records no rating for that day.',
    comparable:'Two workouts with qualifying heaviest-set points give two comparable workouts.',
    'history-totals':'Two completed working sets of 10 reps at 25 kg add 500 kg to logged volume.',
    'social-record':'A first logged squat provides a baseline. A later heavier squat in the same setup can show an improvement.',
    warmup:'Label a lighter preparation set W before logging your working sets.',
    drop:'After a heavier set, a lighter continuation can be marked D.',
    failure:'Mark a set F when you want to record that you reached failure.',

    'estimated':'A set of 60 kg for 5 reps gives an estimated 70 kg using the displayed formula.',
    'running-pr':'If your best estimate was 70 kg and the next workout gives 65 kg, your running record stays at 70 kg.',
    'max-reps':'Sets of 6, 9 and 8 reps give that workout a maximum of 9.',
    'record-weight':'A 60 kg set ranks above a 55 kg set, even if the lighter set had more reps.',
    'record-reps':'Of two eligible sets of 8 and 12 reps, 12 is the rep record.',
    assistance:'Moving from 30 kg of assistance to 25 kg sets a lower assistance record.',
    added:'A pull-up with 10 kg attached is recorded as 10 kg added.',
    'distance-record':'An 800 m set ranks above a 600 m set for distance.',
    'duration-record':'A 60-second hold ranks above a 45-second hold for duration.',
    rest:'A 90-second rest starts when you check off the set.',
    distance:'For a 400 m effort, enter 400 when the field shows metres.',
    'basic-sets':'Three completed working sets add three to the count.',
    time:'Two logged workouts of 30 minutes each contribute one hour.',
    'profile-volume':'One eligible set at 50 kg for 8 reps adds 400 kg.',
    effort:'A set rated 2 RIR contributes 8 on the effort chart’s 0–10 scale.',
    'effort-profile':'Rating six of eight working sets gives 75% coverage.',
    circumference:'Log waist measurements under Waist to follow that measurement over time.',
    'strength-change':'A previous estimate of 70 kg and a new estimate of 75 kg give a change of +5 kg.',
    mapped:'If eight of ten eligible sets have reviewed mappings, reviewed coverage is 80%.',
    'broad-roles':'A set can count as direct work for one muscle and assisting work for another.',
    'goal-progress':'With a goal of three workouts, two completed sessions give progress of two out of three.',
    rir:'If you could have done two more reps, log 2 RIR.',
    rpe:'If a set felt like an 8 out of 10, log 8 RPE.',
    'target-effort':'A target of 3 RIR and a logged 1 RIR means the set felt harder than planned.',
    reps:'Eight completed repetitions go in the Reps cell as 8.',
    load:'For a 20 kg barbell set, enter 20 when the displayed unit is kg.',
    seconds:'A 45-second hold contributes 45 seconds.',
    'workout-volume':'Two working sets of 10 reps at 20 kg contribute 400 kg of volume.',
    'record-volume':'A single set of 8 at 50 kg has a set volume of 400 kg.',
    heaviest:'Sets at 40, 45 and 50 kg give that workout a heaviest set of 50 kg.',
    'muscle-volume':'Two direct sets and two indirect sets contribute three set equivalents.',
    tempo:'A 3–1–1–0 tempo means three seconds down, a one-second pause, one second up and no pause at the top.',
    'fixed-load':'At 40 kg, sets of 6 and 8 reps give a best set of 8.',
    'fixed-reps':'At a target of 8 reps, a heavier set of 5 does not replace the best 8-rep set.'
  };
  function instructionLines(t){
    if(t.id==='add-widget')return ['Open Training. Tap the sliders to edit the dashboard.','Tap the plus, choose a widget and add it.','Tap Done.'];
    if(t.id==='navigation')return ['Open Settings → Navigation & layout.','Drag a six-dot handle or use the arrows to put the tabs in order.'];
    // Keep conditions, cautions and explanations attached to the action they qualify.
    return t.how.split(/(?<=[.!?]) (?=(?:Tap|Open|Choose|Enter|Select|Use|Save|Review|Check|Drag|In the plan,)\b)/);
  }
  function view(node=root()){
    const {page,branch,group,id,facet}=node;
    const options=[], lines=[];
    let title='What would you like help with?';
    if(page==='start'){
      title='Would you like to start a workout or take a quick tour?';
      options.push(button('Start a workout',read('start-workout','how')),button('Take a quick tour',{page:'tour',tour:'first-workout',step:0}));
      return {title,lines,options};
    }
    if(page==='home'){
      for(const [key,label] of Object.entries(branches)) options.push(button(label,{page:'branch',branch:key}));
      return {title,lines,options};
    }
    if(page==='branch' && Object.hasOwn(branches,branch)){
      title={tour:'Which walkthrough would you like?',how:'Which part of the app are you using?',meaning:'Where did you see the term?',missing:'What are you trying to find or change?'}[branch];
      if(branch==='tour') bank.tours.forEach(tour=>options.push(button(tour.title,{page:'tour',tour:tour.id,step:0})));
      else for(const group of new Set(bank.topics.map(t=>t.group)))options.push(button(group==='Making the app yours'?'Dashboard widgets and app settings':group,{page:'group',branch,group}));
    }else if(page==='tour' && bank.tours.find(t=>t.id===node.tour)?.steps[node.step]){
      const tour=bank.tours.find(t=>t.id===node.tour), current=topic(tour.steps[node.step]);
      title=current.title;lines.push(current.answer,current.how);
      if(node.step+1<tour.steps.length)options.push(button('Next · '+topic(tour.steps[node.step+1]).title,{...node,step:node.step+1}));
      else options.push(button('Finish walkthrough',root()));
      options.push(button('More about '+current.title,read(current.id)));
    }else if(page==='widget-check'){
      title='What is missing on your dashboard?';
      options.push(button('The plus button',{...read('add-widget','missing'),control:'plus'}),
        button('A widget in the library',read('add-widget','missing')));
    }else if(page==='group'){
      title=branch==='how'?'What would you like to use?':branch==='missing'?'What are you trying to find?':'What would you like explained?';
      for(const t of bank.topics.filter(t=>t.group===group))options.push(button(t.title,read(t.id,browseFacet(t,branch))));
    }else if(page==='answer'&&topic(id)){
      const t=topic(id);
      title=t.title;
      let steps=false;
      if(facet==='how'){
        lines.push(...instructionLines(t));
        steps=lines.length>1;
      }else if(facet==='where'){
        lines.push(t.where);
      }else if(facet==='missing'){
        lines.push(id==='add-widget'&&node.control==='plus'?'Open the Training dashboard and tap the sliders at the top left. The plus appears while you are editing the dashboard.':t.missing);
      }else{
        lines.push(t.answer);
        if(examples[id])lines.push('Example: '+examples[id]);
      }
      const next={how:'missing',missing:'where',where:'how',meaning:'where'}[facet]||'where';
      const label=next==='missing'?(missingLabels[id]||facets[next]):facets[next];
      options.push(button(label,read(id,next)));
      return {title,lines,steps,prerequisite:facet==='how'?t.requires:null,options,entry:t.entry,
        destination:['how','where'].includes(facet)?destinations[id]:null};
    }else if(page==='suggestions'||page==='search'){
      // Older saved searches can contain no topic IDs.
      if(!node.ids?.some(topic))return view(suggestions(''));
      title=page==='suggestions'?'These guide topics may help':'Which one do you mean?';
      if(page==='search' && node.ids.length===2){
        const pair=bank.clarifications.find(item=>item.ids.every(id=>node.ids.includes(id)));
        if(pair)title=pair.prompt;
      }
      for(const key of node.ids){const t=topic(key);if(t)options.push(button(t.title,read(key,node.answers?.[key]||facet)));}
      return {title,lines,options,manualSearch:page==='suggestions'};
    }else return view(root());
    return {title,lines,options};
  }
  function intent(q){
    if(q.includes('empty') && !q.includes('empty workout'))return 'missing';
    if(/\b(missing|blank|hidden|zero|unavailable|cant|cannot|doesnt|isnt|not showing|no data|wont|disappeared|not appearing|no longer|nothing shows|no points|stopped working)\b/.test(q))return 'missing';
    if(/^where do i enter it$/.test(q))return 'how';
    if(/^(where|which screen)\b/.test(q))return 'where';
    if(/^(what (?:does|is)|whats|explain)\b/.test(q))return 'meaning';
    if(/^(add|arrange|create|edit|change|move|correct|save|send|import|export|start|finish|reorder|update)\b/.test(q))return 'how';
    if(/\b(enter|log|turn on|enable)\b/.test(q))return 'how';
    if(/\b(where|find|located|location)\b/.test(q))return 'where';
    if(/\b(how (do|can|to)|i want to|can i|enter|log|use|turn on|enable|record it|show me how)\b/.test(q))return 'how';
    return 'meaning';
  }
  function gettingStarted(q){
    // Keep named destinations and workouts available to their own guide entries.
    const question=q.replace(/^(?:(?:ive|i have) just opened (?:this|the app)|im new here) /,'')
      .replace(/^(?:(?:im |i am )?(?:not sure|unsure)|i (?:dont know|have no idea)) /,'')
      .replace(/ (?:here|(?:in|with) (?:this|the) app|with axo)$/,'');
    if(bank.startQuestions.some(example=>normalize(example)===question))return true;
    return /^(?:where|how) (?:to|(?:should|can|do) (?:i|we)) (?:start|begin|get started)$/.test(question)
      || /^(?:what (?:should|do|can) i do first|whats (?:my |the )?first step)$/.test(question);
  }
  function resolve(text,current,inside=false){
    const q=normalize(text);
    if(!q)return null;
    if(['help me use the app','axo help','app help','all help topics'].includes(q))return root();
    for(const [branch,label] of Object.entries(branches))if(normalize(label)===q)return {page:'branch',branch};
    if(gettingStarted(q))return {page:'start'};
    if((current?.id==='add-widget'||/\bwidget\b/.test(q)) &&
        /\b(plus|add (?:widget )?button)\b/.test(q) && intent(q)==='missing')
      return {...read('add-widget','missing'),control:'plus'};
    if(/^(?:(?:i )?(?:cant|cannot) find|where is|wheres) (?:a|my|the) (?:dashboard )?widget$/.test(q))
      return {page:'widget-check',id:'add-widget'};
    for(const t of bank.topics){
      for(const [facet,questions] of Object.entries(t.examples)){
        if(questions.some(example=>normalize(example)===q))return read(t.id,facet);
      }
    }
    const namedTask=bank.topics.find(t=>isTask(t)&&normalize(t.title)===q);
    if(namedTask)return read(namedTask.id,'how');
    const phrase=' '+q+' ';
    const hasCue=cue=>phrase.includes(' '+normalize(cue)+' ');
    // A short follow-up can change the subject within a task, e.g. sender to recipient.
    const previous=current?.id?[current.id]:current?.ids||[];
    const followups=previous.flatMap(id=>topic(id)?.followups||[])
      .filter(rule=>rule.cues.some(hasCue));
    if(followups.length===1)return read(followups[0].id,followups[0].facet);
    // Require evidence for each part of the task before overriding a broad field name.
    const tasks=bank.topics.filter(t=>t.signals?.every(group=>group.some(hasCue)));
    const facet=intent(q);
    if(tasks.length===1)return read(tasks[0].id,facet);
    if(tasks.length>1)return {page:'search',ids:tasks.map(t=>t.id),facet};
    let best=0, ids=[];
    for(const t of bank.topics){
      const score=Math.max(0,...[t.question||t.title,t.title,...t.terms].map(s=>{
        const name=normalize(s);
        return q===name?1000+name.length:phrase.includes(' '+name+' ')?name.length:0;
      }));
      if(score>best){best=score;ids=[t.id];}
      else if(score && score===best)ids.push(t.id);
    }
    if(!best && inside && current?.id && topic(current.id) &&
       /^(?:(?:where|how|why|what|can|do|does|is)\b.*\b(?:it|this|that|they)(?: (?:mean|work|count|go|missing|hidden|calculated|available|again|here|there|show up))?|which sets (?:count|are included)|what counts|how calculated|why|where|how so|why missing)$/.test(q))return read(current.id,facet);
    if(!inside && best<1000 && !/\b(what|whats|why|where|mean|explain|enter|log|how|show|missing|which|can i|cant|cannot)\b/.test(q))return null;
    // A request to switch units can mention the same unit name as the logged-load field.
    if(ids.length===1 && ids[0]==='load' && /\b(pounds|kilograms|kilos|lbs?|kgs?)\b/.test(q) && /\b(switch|convert|instead)\b/.test(q))
      return {page:'search',ids:[],facet};
    if(!best && !inside)return null;
    return ids.length===1?read(ids[0],facet):{page:'search',ids,facet};
  }
  const commonWords=new Set('a about again also am an and any app are as at back be been before can cant could did do does dont for from get has have how i if im in into is it its just like me my of on one or should show so some still than that the them there these they this to too up want what whats when where wheres which why will with would you your'.split(' '));
  function searchWords(text){
    return new Set(normalize(text).replace(/\bget back (?:to|into)\b/g,'return')
      .replace(/\bbetween (?:my )?sets\b/g,'rest timer')
      .replace(/\bgetting (?:better|stronger)\b/g,'strength progression')
      .replace(/\b(wi fi|wifi|internet|no signal|offline|reconnect|connection)\b/g,'sync')
      .split(' ').filter(word=>word.length>1 && !commonWords.has(word)));
  }
  // The bundled text also works before the optional model has been cached.
  let wordIndex;
  function wordMatches(text){
    if(wordIndex?.bank!==bank){
      const documents=bank.topics.map(t=>({id:t.id,labels:searchWords([t.title,...t.terms].join(' ')),words:searchWords([
        t.title,...t.terms,...Object.values(t.examples).flat(),t.answer,t.where,t.how,t.missing
      ].join(' '))}));
      const frequency=new Map();
      for(const {words} of documents)for(const word of words)frequency.set(word,(frequency.get(word)||0)+1);
      wordIndex={bank,documents,frequency};
    }
    const query=[...searchWords(text)].filter(word=>wordIndex.frequency.has(word));
    const weighted=query.map(word=>[word,Math.log(1+bank.topics.length/wordIndex.frequency.get(word))]);
    const total=weighted.reduce((sum,[,weight])=>sum+weight,0);
    if(!total)return [];
    return wordIndex.documents.map(({id,labels,words})=>{
      let score=0;
      for(const [word,weight] of weighted){
        if(labels.has(word))score+=weight;
        else if(words.has(word))score+=weight*0.4;
      }
      return {id,score:score/total};
    }).filter(row=>row.score>0).sort((a,b)=>b.score-a.score).slice(0,3);
  }
  function suggestions(text,current,ranked=[]){
    const q=normalize(text), facet=intent(q);
    const scores=new Map(), answers={};
    function add(id,score,answer){
      if(!topic(id))return;
      scores.set(id,(scores.get(id)||0)+score);
      answers[id]??=answer;
    }
    ranked.forEach((hit,i)=>add(hit.id,1/(i+1),facet==='meaning'?hit.facet:facet));
    wordMatches(text).forEach((hit,i)=>add(hit.id,1.5*hit.score/(i+1),facet));
    if(current && /\b(it|that|they|those|them|this)\b/.test(q)){
      if(current.id)add(current.id,2,facet);
      // A follow-up can refer back to a choice the user has not selected yet.
      for(const id of current.ids||[]){
        if(scores.has(id))add(id,0.3,facet);
      }
    }
    if(!scores.size){
      for(const id of ['start-workout','past-session',...bank.featured,bank.topics[0].id]){
        add(id,1,'how');
        if(scores.size===3)break;
      }
    }
    const ids=[...scores.keys()].sort((a,b)=>scores.get(b)-scores.get(a)).slice(0,3);
    return {page:'suggestions',ids,answers:Object.fromEntries(ids.map(id=>[id,answers[id]]))};
  }
  // Load the optional pack only for a question the authored matcher could not resolve.
  let worker, idleTimer;
  function releaseWorker(){
    worker?.terminate();
    worker=null;
  }
  async function semantic(text,current,choicesOnly=false){
    clearTimeout(idleTimer);
    const active=worker ||= new Worker('/axo-search/engine-v1/search.js',{type:'module'});
    const edition=bank.edition, fingerprint=bank.searchFingerprint;
    const request=crypto.randomUUID();
    try {
      const matches=await new Promise((resolve,reject)=>{
        const finish=(value,failed)=>{
          clearTimeout(timer);
          active.removeEventListener('message',message);
          active.removeEventListener('error',error);
          if(failed)reject(Error('Guide search unavailable'));else resolve(value);
        };
        const message=event=>{
          if(event.data.request===request)finish(event.data.matches,event.data.error);
        };
        const error=()=>finish(null,true);
        const timer=setTimeout(error,90000);
        active.addEventListener('message',message);
        active.addEventListener('error',error);
        active.postMessage({request,question:text,edition,fingerprint});
      });
      if(bank.edition!==edition)return null;
      const ranked=matches.filter(hit=>topic(hit.id)&&Object.hasOwn(facets,hit.facet));
      if(choicesOnly||!ranked.length||ranked[0].score<0.54)return suggestions(text,current,ranked);
      const hint=intent(normalize(text));
      const choices=ranked.filter(hit=>hit.score>=0.54 && ranked[0].score-hit.score<0.075).slice(0,2);
      const answers=Object.fromEntries(choices.map(hit=>[hit.id,hint==='meaning'?hit.facet:hint]));
      return choices.length===1?read(choices[0].id,answers[choices[0].id]):{page:'search',ids:choices.map(hit=>hit.id),answers};
    } catch(error){
      releaseWorker();
      throw error;
    } finally {
      idleTimer=setTimeout(releaseWorker,120000);
    }
  }
  const manualURL=new URL('manual.html',document.currentScript.src).href;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function choice(node,value){
    if(value==='home')return button('All help topics',root());
    const page=view(node);
    return page.options.find(item=>JSON.stringify(item.node)===value);
  }
  const reply=(node,prompt)=>{
    const {title,lines,steps,prerequisite}=view(node);
    return {prompt,title,lines,steps,prerequisite};
  };
  function turns(state){
    if(state.guideLog?.length)return state.guideLog;
    // Older conversations saved their current route and the path leading to it.
    if(state.guideTrail?.length)return state.guideTrail.map(step=>reply(step.node,step.prompt||'Help me use the app'));
    return [reply(root(),state.prompt||'Help me use the app')];
  }
  function record(state,node,prompt,action){
    if(!state.guideLog)state.guideLog=action==='start'?[]:turns(state);
    const trail=state.guideTrail||=[];
    if(action==='back')trail.pop();
    else if(node.page==='home')trail.splice(0,trail.length,{node,prompt});
    else {
      if(!trail.length)trail.push({node:root()});
      trail.push({node,prompt});
    }
    state.guideLog.push(reply(node,prompt));
  }
  function turnMarkup(turn,page,back,chat=false){
    const control=(label,value)=>window.WorkoutUI.button({action:'ask-axo',html:esc(label),variant:'secondary',
      attributes:'data-kind="guide" data-value="'+esc(value)+'"'});
    const choices=items=>'<div data-guide-choices>'+items.map(item=>control(item.label,JSON.stringify(item.node))).join('')+'</div>';
    let actions='';
    if(page){
      if(chat && page.destination){
        const [label,destination]=page.destination,prefs=window.WorkoutPreferences.get();
        if((destination!=='dashboard'||prefs.coreDashboard)&&(destination!=='history'||prefs.historyEnabled))
          actions=window.WorkoutUI.button({action:'ask-axo',variant:'primary',html:esc(label),attributes:'data-kind="guide-open" data-value="'+esc(destination)+'"'});
      }
      actions+=choices(page.options);
      if(page.manualSearch||page.options.length===0){
        const suggestions=page.options.map(option=>topic(option.node.id)?.entry);
        const entries=[...new Set(suggestions)].filter(id=>id&&window.WorkoutManual?.entries.some(entry=>entry.id===id&&entry.listed!==false)).slice(0,3);
        const link=manualURL+'#search='+encodeURIComponent(turn.prompt)+entries.map(id=>'&entry='+encodeURIComponent(id)).join('');
        actions+='<a href="'+esc(link)+'" target="_blank" rel="noopener">Search the app manual</a>';
      }
      if(page.entry && window.WorkoutManual?.entries.some(e=>e.id===page.entry))
        actions+='<a href="'+esc(manualURL)+'#'+encodeURIComponent(page.entry)+'" target="_blank" rel="noopener">Read the manual entry</a>';
      if(back)actions+='<nav aria-label="Help navigation">'+control('Back','back')+control('All help topics','home')+'</nav>';
    }
    return '<div class="ask-answer"><span>'+esc(turn.prompt)+'</span></div>'+
      '<section '+(page?'data-axo-guide':'data-guide-history')+'><p data-guide-prompt>'+esc(turn.title)+'</p>'+
      (turn.prerequisite?'<p>'+esc(turn.prerequisite)+'</p>':'')+
      (turn.steps?'<ol>'+turn.lines.map(line=>'<li>'+esc(line)+'</li>').join('')+'</ol>':turn.lines.map(line=>'<p>'+esc(line)+'</p>').join(''))+(page?'<div data-guide-actions>'+actions+'</div>':'')+'</section>';
  }
  function suggestedTurn(prompt){
    const node=suggestions(prompt);
    return turnMarkup(reply(node,prompt),view(node),false);
  }
  function currentNode(state){
    const trail=state.guideTrail, step=trail?.at(-1);
    if(step?.node?.page==='search'&&!step.node.ids?.length)
      return suggestions(step.prompt||state.prompt||'',trail.at(-2)?.node);
    return step?.node||root();
  }
  function latestMarkup(state){
    const node=currentNode(state), page=view(node), turn=turns(state).at(-1);
    return turnMarkup(node.page==='suggestions'?{...turn,title:page.title,lines:page.lines}:turn,page,node.page!=='home',state.topic==='guide');
  }
  function transcript(state){
    return '<div data-guide-log>'+turns(state).slice(0,-1).map(t=>turnMarkup(t)).join('')+latestMarkup(state)+'</div>';
  }
  function append(log,state){
    window.WorkoutAxoReplies.finish(log);
    const previous=log.querySelector('[data-axo-guide]');
    if(previous){
      previous.querySelector('[data-guide-actions]')?.remove();
      previous.removeAttribute('data-axo-guide');
      previous.setAttribute('data-guide-history','');
    }
    log.insertAdjacentHTML('beforeend',latestMarkup(state));
  }
  function play(log){
    const active=log.querySelector('[data-axo-guide]');
    const actions=active.querySelector('[data-guide-actions]');
    if(!document.activeElement?.matches('textarea,input')){active.tabIndex=-1;active.focus({preventScroll:true});}
    window.WorkoutAxoReplies.write(log,[...active.querySelectorAll(':scope > p,:scope > ol')],[actions],actions.querySelectorAll('button, a'));
  }
  window.WorkoutAxoGuide={record,turns,transcript,append,play,choice,view,resolve,semantic,suggestions,suggestedTurn,currentNode,fromEntry,refresh,root,edition:()=>bank.edition};
})();
