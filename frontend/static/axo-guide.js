/* A content-only contract. The same routes serve typing and browsing guide topics. */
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
  const unresolved=node=>!node || (node.page==='search' && !node.ids.length);
  const root=()=>({page:'home'});
  const button=(label,node)=>({label,node});
  // A named task selected while browsing is more specific than the opening category.
  const isTask=t=>/^(Add|Arrange|Back up|Change|Check|Choose|Clear|Correct|Create|Dictate|Enter|Export|Extend|Find|Finish|Fix|Get|Import|Keep|Log|Look up|Make|Move|Open|Pin|Recover|Remove|Rename|Reorder|Restore|Return|Reuse|Save|Search|Send|Set up|Shorten|Silence|Skip|Start|Stop|Substitute|Switch|Undo|Update|Vote)\b/.test(t.title);
  const browseFacet=(t,branch)=>isTask(t)&&branch==='missing'?'how':branch;
  const {destinations,sections}=window.WorkoutManual.navigation;
  const reference=window.WorkoutAxoManual;
  let index;
  const manualIndex=()=>index ||= reference.compile(window.WorkoutManual);
  const compatible=reference.compatible;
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
    if(t.how.includes('\n'))return t.how.split('\n');
    // Keep conditions, cautions and explanations attached to the action they qualify.
    return t.how.split(/(?<=[.!?]) (?=(?:Tap|Open|Choose|Enter|Select|Use|Save|Review|Check|Drag|In the plan,)\b)/);
  }
  function view(node=root()){
    const {page,branch,group,id,facet}=node;
    const options=[], lines=[];
    let title='Browse help topics';
    if(page==='results')return resultView(node);
    if(page==='referral'){
      if(node.reason==='unknown')return {...view(root()),manualSearch:true};
      const reasons={
        schedule:'Deciding how to fit training around your schedule belongs to Axo Pro. The guide includes steps for moving a workout.',
        training:'Personal training recommendations belong to Axo Pro. Help Search covers app features and controls.',
        technique:'Exercise technique and personal training advice belong to Axo Pro. Help Search covers app features and controls.',
        review:'Personal workout reviews belong to Axo Pro. The guide shows where to find recorded sets.',
        action:'Requests to make changes for you belong to Axo Pro. The guide provides steps you can follow.'
      };
      if(!Object.hasOwn(reasons,node.reason))return {...view(root()),manualSearch:true};
      title='Axo Pro';
      lines.push(reasons[node.reason]);
      if(node.reason==='training'&&node.help==='weekly-schedule')lines.push('The guide includes steps for setting up a weekly plan.');
      if(node.reason==='action'&&topic(node.help))lines.push('You can learn how to '+topic(node.help).title.toLowerCase()+'.');
      if(topic(node.help))options.push(button('Show me how',read(node.help,'how')));
      return {title,lines,options,pro:true};
    }
    if(page==='exercise'){
      title='What would you like to do with this exercise?';
      for(const key of ['add-movement','exercise-name','exercise-collection','previous-lift'])
        if(topic(key))options.push(button(topic(key).title,read(key,'how')));
      return {title,lines,options};
    }
    if(page==='manual'){
      const entry=window.WorkoutManual?.entries.find(e=>e.id===node.entry && e.listed!==false);
      const body=node.heading?entry?.sections?.find(([heading])=>heading===node.heading)?.[1]:entry?.body;
      if(!body)return view({page:'referral',reason:'unknown'});
      if(!node.heading && entry.location)lines.push(entry.location);
      const paragraphs=body.split(/\n\s*\n/).map(p=>p.replaceAll('**',''));
      if(node.passage){
        if(entry.location&&!lines.length)lines.push(entry.location);
        for(const paragraph of paragraphs){
          if(lines.length>1&&lines.join(' ').length+paragraph.length>1400){
            lines.push('Open the manual entry for the complete instructions.');
            break;
          }
          if(paragraph.length>1400){
            const preview=paragraph.slice(0,1400).match(/^.*[.!?](?=\s)/);
            if(preview)lines.push(preview[0]);
            lines.push('Open the manual entry for the complete instructions.');
            break;
          }
          lines.push(paragraph);
        }
      }else lines.push(...paragraphs.slice(0,node.heading?undefined:1));
      // Preserve the article title when the lead section is a generic Overview.
      const title=node.heading&&node.heading!=='Overview'?node.heading:entry.title;
      return {title,lines,options,entry:entry.id};
    }
    if(page==='clarify'){
      title=node.question;
      for(const target of node.targets)options.push(button(view(target).title,target));
      return {title,lines,options,manualSearch:!!node.manualSearch};
    }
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
        if(['rest','exercise-name','distribution','workout-audience'].includes(id))lines.push(t.where);
        lines.push(...instructionLines(t));
        steps=lines.length>1;
      }else if(facet==='where'){
        lines.push(t.where);
      }else if(facet==='missing'){
        lines.push(id==='add-widget'&&node.control==='plus'?instructionLines(t)[0]+' The plus appears while you are editing the dashboard.':t.missing);
      }else{
        lines.push(t.answer);
        if(id==='recovery')lines.push(t.missing);
        if(examples[id])lines.push('Example: '+examples[id]);
      }
      if(id==='equipment-booking')lines.push('For personal training advice, explore Axo Pro.');
      const next={how:'missing',missing:'where',where:'how',meaning:'where'}[facet]||'where';
      const label=next==='missing'?(missingLabels[id]||facets[next]):facets[next];
      options.push(button(label,read(id,next)));
      return {title,lines,steps,prerequisite:facet==='how'?t.requires:null,options,entry:t.entry,pro:id==='equipment-booking',
        destination:['how','where'].includes(facet)?destinations[id]:null};
    }else if(page==='suggestions'||page==='search'){
      // Older saved searches can contain no topic IDs.
      if(!node.ids?.some(topic))return view(suggestions(''));
      title=page==='suggestions'?'Related help topics':'Which one do you mean?';
      if(page==='search' && node.ids.length===2){
        const pair=bank.clarifications.find(item=>item.ids.every(id=>node.ids.includes(id)));
        if(pair)title=pair.prompt;
      }
      for(const key of node.ids){const t=topic(key);if(t)options.push(button(t.title,read(key,node.answers?.[key]||facet)));}
      if(page==='suggestions')lines.push('Search the full manual for more topics.');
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
  // A small set of additional tasks can use the manual verbatim. Store stable
  // entry IDs and section headings so a wording change reaches both surfaces.
  const manual=(entry,heading)=>({page:'manual',entry,heading});
  function appTask(q,current,matches){
    const how=id=>read(id,'how');
    const chat=key=>manual('screen.axo',sections[key]);
    const clarify=(question,...targets)=>({page:'clarify',question,targets});
    const previous=current?.id;
    const remove=/\b(remove|delete|erase|discard|scrap|trash)\b/.test(q);
    if(/\b(equipment|machine|apparatus)\b/.test(q)&&/\bset\b/.test(q)&&/\b(override|different|change|adjust|switch)\b/.test(q))
      return manual('action.equipment-setup');
    if(/\bkeyboard\b/.test(q)&&/\b(axo|chat|conversation)\b/.test(q))return manual('screen.axo','Overview');
    // Never infer a destructive instruction from an explicitly negated action.
    if(remove&&/\b(?:without|dont|do not|not|avoid|instead of)(?: \w+){0,3} (?:remove|delete|erase|discard|scrap|trash)\b/.test(q))
      return {page:'referral',reason:'unknown'};
    if(remove&&/\bfolders?\b/.test(q)&&/\b(rename|change the name)\b/.test(q))
      return clarify('Which folder action do you mean?',how('folder-rename'),how('ungroup'));
    if(remove&&/\bset(?: row)?\b/.test(q)&&/\b(add|insert)\b/.test(q))
      return clarify('Do you want to add a set or remove one?',how('add-set'),manual('action.delete-set','Remove one set'));
    if(/\bcollections?\b/.test(q)&&/\b(export|back up)\b/.test(q)&&/\b(restore|import)\b/.test(q))
      return clarify('Are you saving a copy or restoring it?',manual('action.export-data','Keep a copy of exercise collections'),how('collection-restore'));
    const matched=id=>matches.some(t=>t.id===id);
    if(/^(?:show me how|how do i do (?:it|that))$/.test(q)&&topic(current?.help))return how(current.help);
    if(/^(?:what (?:are|is)|explain|whats)? ?(?:a |the )?(?:sets?|reps?|repetitions?)(?: and (?:sets?|reps?|repetitions?))?$/.test(q))
      return manual('attribute.setField','Sets and reps');
    // A short continuation can refer to the prior field or shared goal.
    if(previous==='rir'&&/\b(switch|turn it on|bring it back|enable it)\b/.test(q)&&
       !/\b(timer|theme|layout|preset|sound|profile|setting for|rpe|exercise)\b/.test(q))return read('rir','missing');
    if(current?.entry==='action.groups-goal-join'&&/\b(leav\w*|quit)\b/.test(q)&&
       /\b(it|that|this|goal)\b/.test(q)&&!/\b(group|workout early)\b/.test(q))return manual('action.groups-goal-leave','Leave a shared goal');
    if(/\b(picture|photo|avatar|image)\b/.test(q)&&/\bmy (?:own |profile )?(?:picture|photo|avatar|image)\b/.test(q)&&
       /\b(friend|friends|contact|their)\b/.test(q))
      return clarify('Whose photo do you want to change?',manual('action.profile-avatar-open','Change your profile picture'),how('save-contact'));
    if(/^(?:can i |how (?:do|can) i )?(?:reorder|rearrange|sort) (?:it|things|them|items)$/.test(q))
      return clarify('What do you want to reorder?',how('reorder'),how('navigation'),how('exercise-collection'));
    if(/^(?:can you help me |how (?:do|can) i |can i )?(?:change|edit|adjust|fix) (?:the |my )?time$/.test(q))
      return clarify('Which time do you want to change?',how('rest'),how('correct-duration'),how('move-planned-day'));
    if(/^(?:(?:how (?:can|do) i|can i|where (?:can|do) i) )?(create|make|start|add) (?:a |another )?(?:new |fresh )?one$/.test(q)&&!current?.id&&!current?.entry)
      return clarify('What do you want to create?',how('start-workout'),how('new-folder'),how('create-exercise'),chat('new-chat'));
    if(/\b(grey|gray|colour|color)\b/.test(q)&&/\bmuscles?\b/.test(q)&&!/\b(recovery|distribution|effort|set)\b/.test(q))
      return clarify('Which muscle view are you using?',read('recovery','meaning'),read('visual-sets','missing'));
    if(/\b(chart|graph)\b/.test(q)&&intent(q)==='missing'&&!/\b(max|muscle|volume|recovery|weight|effort|rir|reps|strength|workout|1rm)\b/.test(q))
      return clarify('Which chart is missing data?',read('estimated','missing'),read('effort','missing'),read('muscle-volume','missing'));
    if(/\b(distance|weight|workout) units?\b/.test(q)&&/\b(change|set|switch)\b/.test(q))return how('measurement-units');
    if(/\b(training days|days active|active days)\b/.test(q)&&/\b(count|twice|same day|one day|distinct)\b/.test(q))
      return read('days','meaning');
    if(remove&&/\bset(?: row)? (?:from|under|on) (?:the |an? |this |my )?(?:exercise|template)\b/.test(q))
      return manual('action.delete-set','Remove one set');
    if(/\b(sets?|set row)\b/.test(q)&&/\b(another|extra|additional|one more|add a set|new row)\b/.test(q)&&
       !/\b(remove|delete|discard|wrong|correct|erase|drop|warmup|rest|timer|weight|reps|failure)\b/.test(q))return how('add-set');
    const task=reference.selected(window.WorkoutManual,q);
    if(task)return task;
    // Ask which object the person means before giving instructions that change it.
    const picture=/\b(photo|picture|image|avatar)\b/.test(q);
    if(picture&&/\b(remove|delete|clear|take .* off|get rid)\b/.test(q)){
      if(/\b(posts?|workout)\b/.test(q))return manual('action.groups-photo-remove');
      if(/\b(friend|contact|their)\b/.test(q)||previous==='save-contact'&&!/\bmy (?:own )?profile\b/.test(q))
        return manual('action.groups-person-photo-remove');
      if(/\b(profile|avatar|my own)\b/.test(q)||previous==='profile-name')return how('avatar-remove');
      return clarify('Which picture do you want to remove?',how('avatar-remove'),manual('action.groups-photo-remove'),manual('action.groups-person-photo-remove'));
    }
    if(/\b(filters?|filtered)\b/.test(q)&&/\b(clear|undo|reset|remove|default|all|everything)\b/.test(q)){
      if(/\bcollections?\b/.test(q))return how('clear-collection');
      if(/\b(exercises?|library|picker|movements?)\b/.test(q))return how('clear-library');
      if(!/\b(history|dashboard|posts?|feed|group|templates?|presets?)\b/.test(q))
        return clarify('Which exercise filters do you want to clear?',how('clear-library'),how('clear-collection'));
    }
    if(/\b(timers?|countdown|rests?|breaks?)\b/.test(q)&&!/\b(rest of|break down|workout timer)\b/.test(q)){
      if(matched('rest-audio')||/\b(alarm|chime|alert sound)\b/.test(q))return how('rest-audio');
      const recurring=/\b(every set|each set|between (?:my )?sets|future sets|default|permanently|always|all sets)\b/.test(q);
      if(/\b(this|one|a single|a specific|just one) (exercise|lift|movement)\b/.test(q)&&!/\b(current|running|right now)\b/.test(q))
        return how('rest');
      if(/\b(turn off|disable|switch off)\b/.test(q)||recurring&&matched('timer-end'))
        return manual('setting.restTimer');
      if(recurring||matched('rest'))return how('rest');
      if(matched('timer-end'))return how('timer-end');
      if(matched('timer-less'))return how('timer-less');
      if(matched('timer-more'))return how('timer-more');
      if(/\b(adjust|change|longer|shorter|increase|reduce)\b/.test(q))
        return clarify('Which rest time do you want to change?',how('timer-more'),how('timer-less'),how('timer-end'),how('rest'));
    }
    if(matched('profile-name')&&/\b(see|visible|shown|displayed|appears|public)\b/.test(q))return read('profile-name','meaning');
    if(/\bpoll\b/.test(q)){
      if(/\b(choices|options|answers|possible responses|one per line)\b/.test(q))return how('poll-options');
      if(/\b(start|create|make|post a|set up|new)\b/.test(q))return how('poll');
      if(/\b(vote|voting|respond|answer|pick)\b/.test(q))return how('vote');
    }
    if(/\b(folder|folders)\b/.test(q)&&!/\b(collection|files?|backup)\b/.test(q)){
      // Removing a whole folder affects every template. Identify the object first.
      if(/\b(exercise|movement|lift)\b/.test(q)&&/\b(remove|delete|out of)\b/.test(q))
        return clarify('What do you want to remove?',how('remove-workout-exercise'),how('move-template'),how('ungroup'));
      if(/\b(template|routine|saved workout)\b/.test(q)&&/\b(from|out of|into|to|between|in) (?:a |my |one |its |this |that |the |another |different |new )*folders?\b/.test(q)){
        if(/\bdelete\b/.test(q))return clarify('Do you want to keep this template?',how('move-template'),manual('action.delete-template-prompt'));
        if(/\b(move|remove|take|put|file|transfer)\b/.test(q))return how('move-template');
      }
      if(matched('ungroup'))return how('ungroup');
      if(matched('folder-rename'))return how('folder-rename');
      if(matched('new-folder'))return how('new-folder');
      if(/\b(organise|organize|manage|templates?|routines?)\b/.test(q))
        return clarify('What do you want to do with the folder?',how('new-folder'),how('folder-rename'),how('ungroup'));
    }
    if(matched('preset-undo'))return how('preset-undo');
    const details=/\b(sets?|reps?|weights?|lifts?|specific|individual|last session)\b/.test(q);
    if(details&&/\b(find|look up|see|where|view|open|review|check)\b/.test(q)&&
       /\b(yesterdays?|last (?:week|time|session|workout)|past week|previous week|days ago)\b/.test(q)&&
       !/\b(edit|wrong|correct|fix|change|add|mistake|typo)\b/.test(q))
      return read('past-session',intent(q)==='where'?'where':'how');
    if(matched('collection-file'))return how('collection-file');
    if(!/\b(add|connect|invite|new|live|now|code)\b/.test(q)){
      if(/\b(look up|find|search for) (?:a friend|friends|someone)\b/.test(q)&&!/\b(saved|my|list|already|contacts|by name|by their name)\b/.test(q))
        return clarify('Is this person already in your friends list?',how('friend-search'),manual('action.groups-find-friends'));
      if(matched('friend-search'))return read('friend-search',intent(q)==='where'?'where':'how');
    }
    if(/\b(axo|chats?|conversations?)\b/.test(q) || current?.entry==='screen.axo' && /\b(it|one|them)\b/.test(q)){
      if(/\b(bottom bar|hide|unhide|turn off|tabs?)\b/.test(q))return chat('show-axo');
      if(/\b(talk|speak|voice|microphone|dictat\w*)\b/.test(q))return read('dictate',intent(q)==='where'?'where':'how');
      if(/\b(rename|change .*name|change .*title)\b/.test(q))return chat('rename-save');
      if(/\b(pin|unpin|above|at the top|pinned)\b/.test(q))return chat('pin');
      if(/\b(delete|remove|clear|erase)\b/.test(q))return chat('delete-chats');
      if(/\b(new|another|fresh|clean|start|open a chat|speech bubble)\b/.test(q))return chat('new-chat');
      if(/\b(find|search|locate|forgot|previous|old|reopen)\b/.test(q))return chat('search-chat');
    }
    if(previous==='dictate' && /\b(edit|change|fix|correct|heard|draft)\b/.test(q))return manual('screen.axo','Edit a dictated question');
    if(/\b(walk me through|show me around|quick tour|tour of)\b/.test(q))return {page:'start'};
    const workout=/\b(workouts?|sessions?|training)\b/.test(q);
    const schedule=/\b(day|week|today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|planned|scheduled|schedule|later|earlier)\b/.test(q);
    if((workout||schedule) && (/\b(reschedule|postpone|switch days|change (?:the |my )?(?:workout |training )?day)\b/.test(q)
        || /\b(move|shift)\b/.test(q) && (schedule||/\bmove (?:my |a |the )?(?:workout|session)$/.test(q))) &&
        !/\b(machine|movement|exercise|tab|widget|bar|set|history|device|phone)\b/.test(q))return how('move-planned-day');
    if(/\b(start|create|add|begin) (?:a |an |my )?(?:new |first )?(workout|session)$/.test(q))return read('start-workout',intent(q)==='where'?'where':'how');
    if(/\b(find|see|where|open|view|review)\b/.test(q)&&/\b(last|old|past|previous|completed|finished) (workouts?|sessions?)\b/.test(q))return how('past-session');
    if(/\bplan (?:my |the )?(?:workouts|week|sessions)\b/.test(q))return how('weekly-schedule');
    if(/\b(wrong|correct|fix|edit|mistake|typo|change|add reps)\b/.test(q)&&
       /\b(yesterdays?|last|finished|saved|completed|past|history|old)\b/.test(q)&&
       /\b(session|workout|weight|reps?|set)\b/.test(q)){
      if(/\bplan\b/.test(q))return clarify('Which would you like to edit?',how('move-planned-day'),how('edit-history'));
      if(!/\b(duration|time|overnight)\b/.test(q))return how('edit-history');
    }
    if(/\b(weeks?|weekly)\b/.test(q)&&/\b(same days|every week|set up a weekly plan)\b/.test(q))return how('weekly-schedule');
    if(/\b(log|record|enter)\b/.test(q)&&/\bsets?\b/.test(q)&&!/\b(offlin\w*|reception|signal|internet|warm|failure|drop|rir|rpe|wrong|fix|change|effort)\b/.test(q))return how('log-set');
    if(/\b(log|check|mark|complete|record)\b/.test(q)&&/\bset\b/.test(q)&&/\b(done|completed|check off)\b/.test(q))return how('log-set');
    if(/\b(mark|flag|label|tag|change .* to)\b/.test(q)){
      if(/\bdrop\b/.test(q))return how('drop');
      if(/\bwarm ?up\b/.test(q))return how('warmup');
      if(/\bfailure\b/.test(q))return how('failure');
    }
    if(/\b(workout|session)\b/.test(q)&&/\bnotes?\b/.test(q))return manual('action.workout-note');
    if(/\b(empty|blank|no plan)\b/.test(q)&&/\b(workout|session)\b/.test(q)&&/\b(start|begin)\b/.test(q))return how('start-workout');
    if(/\b(finish|done|end)\b/.test(q)&&/\bsave\b/.test(q)&&/\bworkout\b/.test(q)&&!/\b(template|repeat)\b/.test(q))return how('finish-workout');
    if(/\btrained\b/.test(q)&&/\b(used|logged|weights?)\b/.test(q))return how('past-session');
    if(/\b(template|routine)\b/.test(q)&&/\b(reusable|turn .* into)\b/.test(q))return how('save-template');
    if(/\b(from|using) (?:a |my )?(?:saved )?template\b/.test(q)&&/\b(train|start)\b/.test(q))return how('choose-template');
    if(previous==='rest' && /\b(break|every set)\b/.test(q))return how('rest');
    if(/\b(kg|lbs?|kilograms?|pounds?)\b/.test(q)&&/\b(stop entering|switch|instead|change units)\b/.test(q))return read('measurement-units',intent(q)==='where'?'where':'how');
    if(/\b(exercise|movement|lift)\b/.test(q)&&/\b(rename|change .*called|change .*name)\b/.test(q))return how('exercise-name');
    if(/\b(exercise|movement|lift)\b/.test(q)&&/\b(my own|custom|not listed|not in the list)\b/.test(q)&&/\b(make|create|add|missing)\b/.test(q))return how('create-exercise');
    if(/\b(mid workout|halfway through|during a workout|while training)\b/.test(q)&&/\b(add|throw in|include)\b/.test(q)&&!/\bsets?\b/.test(q))return how('add-movement');
    if(/\b(load|restore|recover)\b/.test(q)&&/\bcollections?\b/.test(q)&&/\b(backup|device|saved|file)\b/.test(q))return how('collection-restore');
    if((previous==='exercise-collection'||/\bcollection\b/.test(q))&&/\b(order|arrange|move|reorder)\b/.test(q))return manual('screen.exercises','Reorder a collection');
    if(/\b(named list|list of .*exercises|collection)\b/.test(q)&&/\b(make|create|organise)\b/.test(q))return how('exercise-collection');
    if(/\b(exercise|library|list)\b/.test(q)&&/\b(narrow|filters?|filtering)\b/.test(q))return manual('action.library-filters');
    if(/\b(search\w*|look up)\b/.test(q)&&/\b(alias|rdl|abbreviation|deadlifts?)\b/.test(q))return manual('attribute.search.library');
    if(/\b(review|inspect|check)\b/.test(q)&&/\bmuscles?\b/.test(q)&&/\b(lift|exercise|mapping)\b/.test(q))return manual('action.mapping-review');
    if(/\b(undo|reverse)\b/.test(q)&&(/\bimport\b/.test(q)||previous==='import-strong'))return manual('import.undo');
    if(/\bwidgets?\b/.test(q)){
      if(/\b(remove|hide|take .* off)\b/.test(q))return manual('section.dashboard','Remove a widget');
    }
    if(/\b(dashboard|preset)\b/.test(q)&&/\b(save|copy|duplicate)\b/.test(q))return manual('section.dashboard','Save a dashboard');
    if(/\b(dark|light) (?:mode|theme|background|scheme)\b/.test(q))return manual('setting.scheme');
    if(/\b(simpler layout|fewer features|focused layout|app detail)\b/.test(q))return manual('action.complexity-apply');
    if(/\b(estimated|estimate|1rm|one rep max)\b/.test(q)&&/\b(dont get|dont i get|no estimate|doesnt show)\b/.test(q))return read('estimated','missing');
    if(/\beffort\b/.test(q)&&/\b(no logged|no data|no effort|missing|nothing)\b/.test(q))return read('effort','missing');
    if(/\bmuscle\b/.test(q)&&/\bchart\b/.test(q)&&/\b(sets|count|tapping)\b/.test(q))return manual('attribute.basicSetRole');
    if(/\b(direct|indirect)\b/.test(q)&&/\b(sets?|mixed|count)\b/.test(q)&&!/\b(targets?|programming|weekly)\b/.test(q))return manual('attribute.basicSetRole');
    if(/\b(add|connect|find)\b/.test(q)&&/\b(friends?|someone as a friend)\b/.test(q))return manual('action.groups-find-friends');
    if(/\b(new|create|start|set up|make) (?:a |my |our |first |training )*group\b/.test(q))return manual('action.groups-create');
    if(/\b(choose|set|select|change|remove|stop|cancel|end)\b/.test(q)&&/\btraining partner\b/.test(q))return manual('action.share-partner');
    if(/\bfriends?\b/.test(q)&&/\b(training|working out|active)\b/.test(q)&&/\b(now|currently|live)\b/.test(q))return manual('action.share-live-workout');
    if(/\b(who|audience|visible|visibility)\b/.test(q)&&/\b(post|posting|workout)\b/.test(q))return how('workout-audience');
    if(/\b(message|send|share)\b/.test(q)&&/\b(templates?|routines?|splits?)\b/.test(q)&&/\b(friend|partner)\b/.test(q))return how('send-template');
    if(previous==='send-template' && /\b(they|friend|recipient)\b/.test(q))return how('receive-template');
    if(/\b(rename|change the name of) (?:it|something|this)\b/.test(q))
      return clarify('What do you want to rename?',chat('rename-save'),how('exercise-name'),how('folder-rename'),how('preset-rename'));
    if(/\b(remove|delete|get rid of) (?:it|something|this)$/.test(q))
      return clarify('What would you like to remove?',manual('section.dashboard','Remove a widget'),how('remove-workout-exercise'),chat('delete-chats'));
    if(/\bshare (?:it|something|this)\b/.test(q))return clarify('What would you like to share?',how('send-template'),how('workout-audience'));
    if(/^(?:how (?:can|do) i |can i )?(?:change|edit|adjust|correct) (?:the |my )?(?:weight|load) (?:for|on|of) (?:an? |this |my |the )?(?:exercise|lift|set)$/.test(q))
      return clarify('Which weight do you mean?',how('load'),how('correct-active-set'),how('measurement-units'),how('edit-history'),manual('attribute.plSetField.weight'));
    if(/^(?:can i |how do i )?change (?:the |my )?weight$/.test(q))
      return clarify('Which weight do you mean?',how('load'),how('measurement-units'),how('bodyweight'));
    if(/\brestore\b/.test(q)&&/\bbackup\b/.test(q)&&!/\b(group|groups|collection|collections)\b/.test(q))
      return clarify('Which backup do you have?',how('groups-backup'),how('collection-restore'));
    return null;
  }
  function resolve(text,current,inside=false){
    const q=normalize(text).replace(/\br i r\b/g,'rir').replace(/\br p e\b/g,'rpe');
    if(!q)return null;
    if(['help','i need help','help me','help me use the app','axo help','app help','all help topics','browse help topics'].includes(q))return root();
    for(const [branch,label] of Object.entries(branches))if(normalize(label)===q)return {page:'branch',branch};
    if(gettingStarted(q))return {page:'start'};
    if((current?.id==='add-widget'||/\bwidget\b/.test(q)) &&
        /\b(plus|add (?:widget )?button)\b/.test(q) && intent(q)==='missing')
      return {...read('add-widget','missing'),control:'plus'};
    if(/^(?:(?:i )?(?:cant|cannot) find|where is|wheres) (?:a|my|the) (?:dashboard )?widget$/.test(q))
      return {page:'widget-check',id:'add-widget'};
    // Authored examples are complete app questions. Never treat a partial
    // keyword or semantic similarity as permission to cross the guide boundary.
    for(const t of bank.topics){
      for(const [facet,questions] of Object.entries(t.examples)){
        if(questions.some(example=>normalize(example)===q))return read(t.id,facet);
      }
    }
    const named=bank.topics.find(t=>normalize(t.title)===q);
    if(named)return read(named.id,isTask(named)?'how':'meaning');
    const boundary=window.WorkoutAxoLanguage.boundary(q);
    if(boundary)return boundary;
    const phrase=' '+q+' ';
    const hasCue=cue=>phrase.includes(' '+normalize(cue)+' ');
    const tasks=bank.topics.filter(t=>t.signals?.every(group=>group.some(hasCue)));
    // A short follow-up can change the subject within a task, e.g. sender to recipient.
    const previous=current?.id?[current.id]:current?.ids||[];
    const followups=previous.flatMap(id=>topic(id)?.followups||[])
      .filter(rule=>rule.cues.some(hasCue));
    const follow=followups.length===1&&followups[0];
    // A named new subject takes priority over a cue inherited from another task.
    const specific=/\b(templates?|folders?|presets?|workouts?|exercises?|poll|group|chat|profile|timer|collection|settings|widget|dashboard)\b/.test(q);
    const sameFolder=follow?.id==='ungroup'&&/\bkeep (?:the |my )?templates\b/.test(q);
    if(follow&&!tasks.length&&(!specific||sameFolder))return read(follow.id,follow.facet);
    const route=appTask(q,current,tasks);
    if(route)return route;
    const facet=intent(q);
    if(tasks.length===1){
      const t=tasks[0];
      return read(t.id,facet==='meaning'&&isTask(t)&&!/^what\b/.test(q)?'how':facet);
    }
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
    if(best<1000){
      const precise=manualIndex().exact(text);
      if(precise && !ids.some(id=>topic(id).entry===precise.entry))return precise;
      ids=ids.filter(id=>compatible(q,topic(id)));
      if(!ids.length)best=0;
    }
    if(!inside && best<1000 && !/\b(what|whats|why|where|mean|explain|enter|log|how|show|missing|which|can i|cant|cannot)\b/.test(q))return null;
    // A request to switch units can mention the same unit name as the logged-load field.
    if(ids.length===1 && ids[0]==='load' && /\b(pounds|kilograms|kilos|lbs?|kgs?)\b/.test(q) && /\b(switch|convert|instead)\b/.test(q))
      return {page:'search',ids:[],facet};
    if(!best && !inside)return null;
    return ids.length===1?read(ids[0],facet):{page:'search',ids,facet};
  }
  const commonWords=new Set('a about again also am an and any app are as at back be been before can cant could did do does dont for from get has have how i if im in into is it its just like me my of on one or should show so some still than that the them there these they this to too train unknown up want what whats when where wheres which why will with would you your'.split(' '));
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
    // A single incidental word in a paragraph should not pass as a subject.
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
    const strong=wordMatches(text).filter(hit=>hit.score>=0.5&&compatible(q,topic(hit.id)));
    ranked.filter(hit=>hit.score>=0.46).forEach((hit,i)=>add(hit.id,1/(i+1),facet==='meaning'?hit.facet:facet));
    strong.forEach((hit,i)=>add(hit.id,1.5*hit.score/(i+1),facet));
    if(scores.size && current && /\b(it|that|they|those|them|this)\b/.test(q)){
      if(current.id)add(current.id,2,facet);
      // A follow-up can refer back to a choice the user has not selected yet.
      for(const id of current.ids||[]){
        if(scores.has(id))add(id,0.3,facet);
      }
    }
    if(!scores.size)return {page:'referral',reason:'unknown'};
    const ids=[...scores.keys()].sort((a,b)=>scores.get(b)-scores.get(a)).slice(0,3);
    return {page:'suggestions',ids,answers:Object.fromEntries(ids.map(id=>[id,answers[id]]))};
  }
  // Load the optional pack only for a question the authored matcher could not resolve.
  function fallback(text,current,ranked=[],passages=[]){
    const q=normalize(text);
    const options=ranked.filter(hit=>compatible(q,topic(hit.id)));
    const guided=suggestions(text,current,options);
    if(current?.ids?.some(id=>guided.ids?.includes(id)))return guided;
    if(guided.page==='suggestions' && wordMatches(text).some(hit=>hit.score>=0.7&&guided.ids.includes(hit.id)))return guided;
    const entry=manualIndex().choose(text,passages);
    if(entry?.page==='manual')return entry;
    if(guided.page==='referral'||!options.length||options[0].score<0.5)return entry||guided;
    return guided;
  }
  let worker, idleTimer;
  function releaseWorker(){
    worker?.terminate();
    worker=null;
  }
  async function retrieve(text){
    clearTimeout(idleTimer);
    const initialize=!worker;
    const active=worker ||= new Worker('/axo-search/engine-v2/search.js',{type:'module'});
    const edition=bank.edition, fingerprint=bank.searchFingerprint;
    const request=crypto.randomUUID();
    try {
      const {matches,passages}=await new Promise((resolve,reject)=>{
        const finish=(value,failed)=>{
          clearTimeout(timer);
          active.removeEventListener('message',message);
          active.removeEventListener('error',error);
          if(failed)reject(Error('Guide search unavailable'));else resolve(value);
        };
        const message=event=>{
          if(event.data.request===request)finish(event.data,event.data.error);
        };
        const error=()=>finish(null,true);
        const timer=setTimeout(error,90000);
        active.addEventListener('message',message);
        active.addEventListener('error',error);
        active.postMessage({request,question:text,edition,fingerprint,inputs:initialize?manualIndex().inputs():undefined});
      });
      return {matches:bank.edition===edition?matches:[],passages};
    } catch(error){
      releaseWorker();
      throw error;
    } finally {
      idleTimer=setTimeout(releaseWorker,120000);
    }
  }
  async function semantic(text,current,choicesOnly=false){
    const {matches,passages}=await retrieve(text);
    const ranked=matches.filter(hit=>topic(hit.id)&&Object.hasOwn(facets,hit.facet)&&compatible(text,topic(hit.id)));
    // Filtering a conflicting top result must not promote a weak runner-up.
    if(matches[0]!==ranked[0])return fallback(text,current,ranked,passages);
    if(choicesOnly)return suggestions(text,current,ranked);
    if(!ranked.length||ranked[0].score<0.54)return fallback(text,current,ranked,passages);
    const candidate=manualIndex().choose(text,passages);
    if(candidate?.page==='manual' && ranked[0].score<0.68 && topic(ranked[0].id).entry!==candidate.entry)return candidate;
    const hint=intent(normalize(text));
    const choices=ranked.filter(hit=>hit.score>=0.54 && ranked[0].score-hit.score<0.075).slice(0,2);
    const answers=Object.fromEntries(choices.map(hit=>[hit.id,hint==='meaning'?hit.facet:hint]));
    return choices.length===1?read(choices[0].id,answers[choices[0].id]):{page:'search',ids:choices.map(hit=>hit.id),answers};
  }
  // Save article references, not embeddings or a second copy of the manual.
  // Opening a result replaces only the current answer. The question and order
  // survive a reload, and browsing does not add synthetic messages.
  function resultView(node){
    const options=node.items.map(({label,category},i)=>({label,category,index:i}));
    if(node.pick==null){
      const oldHeading=['Is this what you’re looking for?','Which of these are you looking for?'].includes(node.title);
      return {title:oldHeading?'Related help topics':node.title,lines:[],options,results:true};
    }
    const item=node.items[node.pick];
    const page=item&&view(item.target);
    if(!page?.entry)return {title:'This result is no longer available',lines:[],options:[],detail:true};
    const info=item.target.page==='answer'?topic(item.target.id):null;
    // A procedure alone can omit the consequence or scope of an operation.
    // Show the short explanation with the steps, without duplicating prose.
    if(info&&item.target.facet==='how'&&info.answer.length<=340&&
       !page.lines.join(' ').includes(info.answer)&&!info.answer.includes(page.lines.join(' '))){
      page.summary=info.answer;
    }
    return {...page,title:item.label,options:[],detail:true};
  }
  function resultContext(state){
    const node=currentNode(state);
    if(node.page!=='results')return node;
    return node.items[node.pick??(node.items.length===1?0:-1)]?.target;
  }
  function selectResult(state,value){
    const node=currentNode(state);
    if(node.page!=='results'||!state.guideLog?.length)return false;
    if(value==='list'&&node.pick!=null)delete node.pick;
    else if(/^[0-4]$/.test(value)&&node.items[Number(value)])node.pick=Number(value);
    else return false;
    const last=state.guideLog.at(-1);
    state.guideLog[state.guideLog.length-1]=reply(node,last.prompt);
    return true;
  }
  const literalTopic=(t,q)=>t&&[t.title,...t.terms,...Object.values(t.examples).flat()].some(s=>normalize(s)===q);
  const genericHeading=/^(?:overview|how to use it|how to find it|example|availability|troubleshooting|settings)$/i;
  function results(text,current,hint,{matches=[],passages=[]}={}){
    const q=normalize(text), index=manualIndex(), ranked=index.rank(text,passages);
    const items=[],sources=new Set(),names=new Set();
    const articles=window.WorkoutManual.entries;
    function add(target,variant){
      if(!target||items.length>=5)return;
      const t=target.page==='answer'&&topic(target.id);
      const entry=articles.find(e=>e.id===(t?.entry||target.entry)&&e.listed!==false);
      if(!entry)return;
      const heading=target.heading&&!genericHeading.test(target.heading)?target.heading:'';
      const label=variant||t?.title||heading||entry.title;
      // A shared screen article can contain several independent procedures.
      const shared=entry.sections?.filter(([h])=>!genericHeading.test(h)).length>1;
      const key=entry.id+'#'+(variant||(shared?heading:''));
      const body=entry.body.slice(0,145);
      if(!variant&&body.length>90&&(!shared||!heading)&&sources.has(body))return;
      if(sources.has(key)||names.has(normalize(label)))return;
      sources.add(key);
      if(!variant&&body.length>90&&(!shared||!heading))sources.add(body);
      names.add(normalize(label));
      items.push({label,category:entry.category,target});
    }
    function addArticle(p){
      // Include the procedure as well as the overview for single-task articles.
      const heading=p.heading&&!genericHeading.test(p.heading)?p.heading:'';
      add({page:'manual',entry:p.entry,heading,passage:true});
    }
    const direct=hint?.page==='answer'||hint?.page==='manual';
    const choices=['clarify','search','widget-check'].includes(hint?.page)&&!unresolved(hint)?view(hint):null;
    const exact=index.exact(text);
    const known=hint?.id&&topic(hint.id);
    const literal=literalTopic(known,q);
    const selected=hint?.page==='manual'&&!!hint.heading&&!hint.passage;
    const continuation=current&&/\b(it|there|they|them|that|this|those|instead|again)\b/.test(q);
    // Keep a strong authored route, but never let it consume all the places
    // or prevent the independent passage search from contributing.
    if(direct&&(literal||selected||continuation||!passages.length||known?.entry===ranked[0]?.p.entry))add(hint);
    const focused=choices&&hint.page==='clarify'&&choices.options.length===5;
    if(choices&&(hint.page!=='clarify'||focused))for(const option of choices.options.slice(0,focused?5:3))
      add(option.node,hint.page==='widget-check'?option.label:undefined);
    if(exact)add(exact);
    const candidates=ranked.filter(hit=>hit.score>=0.30&&hit.score>=ranked[0].score-0.24);
    const keywords=wordMatches(text).filter(hit=>hit.score>=0.58&&compatible(q,topic(hit.id)));
    const strongGuide=keywords[0];
    if(!direct&&!choices&&!passages.length&&strongGuide)add(read(strongGuide.id,intent(q)));
    if(candidates.length){
      const pick=choices?.options.find(({node})=>topic(node.id)?.entry===candidates[0].p.entry);
      if(pick)add(pick.node);
      else addArticle(candidates[0].p);
    }
    if(direct)add(hint);
    if(choices&&hint.page==='clarify'&&!focused)for(const option of choices.options)add(option.node);
    const facet=intent(q);
    const related=matches.filter(hit=>hit.score>=0.54&&topic(hit.id)&&compatible(q,topic(hit.id)));
    if(!direct&&!choices&&related.length){
      const hit=related[0];
      add(read(hit.id,facet==='meaning'?hit.facet:facet));
    }
    if(!direct&&!choices&&strongGuide&&passages.length)add(read(strongGuide.id,facet));
    for(const {p} of candidates)addArticle(p);
    if(choices&&hint.page==='search')for(const option of choices.options.slice(3))add(option.node);
    if(!items.length||(!direct&&!choices&&!related.length&&!passages.length)){
      // Guide keywords can cover absent vocabulary on a first offline launch.
      for(const hit of keywords)add(read(hit.id,facet));
    }
    if(!items.length){
      const extra=suggestions(text,current,related);
      for(const id of extra.ids||[])add(read(id,extra.answers[id]));
    }
    if(!items.length&&current&&/\b(it|them|they|those|that|there)\b/.test(q)){
      const entry=current.entry||topic(current.id)?.entry;
      if(entry)add({page:'manual',entry,passage:true});
    }
    if(!items.length)return {page:'referral',reason:'unknown'};
    const title=choices?.title||'Related help topics';
    return {page:'results',title,items};
  }
  async function search(text,current,hint){
    // Exact lookups stay local even on a fresh installation. Every supported
    // question runs through the manual ranker, including authored matches.
    const q=normalize(text);
    const known=hint?.id&&topic(hint.id);
    const exact=manualIndex().exact(text)||literalTopic(known,q);
    let hits;
    const namedMetric=known&&hint.facet==='missing'&&known.terms.some(term=>normalize(term).length>=3&&(' '+q+' ').includes(' '+normalize(term)+' '));
    if(worker||(!exact&&!namedMetric)){
      // A slow first download must not stall a text search. Only the single
      // completed list is committed, even if the worker finishes later.
      let timer;
      try{
        hits=await Promise.race([retrieve(text),new Promise(done=>{timer=setTimeout(done,3500);})]);
      }catch{/* The bundled text works without the optional pack. */}
      finally{clearTimeout(timer);}
    }
    return results(text,current,hint,hits);
  }
  const manualPage=new URL('manual.html',document.currentScript.src).href;
  const manualURL=()=>window.WorkoutAppearance?.manualURL?.(manualPage) || manualPage;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function choice(node,value){
    if(value==='home')return button('All help topics',root());
    const page=view(node);
    return page.options.find(item=>JSON.stringify(item.node)===value);
  }
  const reply=(node,prompt)=>{
    const {title,lines,steps,prerequisite,summary,entry}=view(node);
    const article=entry && window.WorkoutManual?.entries.find(item=>item.id===entry)?.title;
    return {prompt,title,lines,steps,prerequisite,summary,...(article&&article!==title?{article}:{})};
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
      if(page.results){
        actions+='<div data-guide-results role="group" aria-label="Search results">'+page.options.map(({label,category,index})=>
          window.WorkoutUI.button({action:'ask-axo',variant:'secondary',
            attributes:`data-kind="result" data-value="${index}" aria-label="${esc(label)}"`,
            html:`<span>${esc(label)}<small>${esc(category)}</small></span><span aria-hidden="true">›</span>`})).join('')+'</div>';
      }else if(!page.detail)actions+=choices(page.options);
      if(chat && page.pro){
        const subscriptions=window.WorkoutSubscriptions;
        actions+=subscriptions.axoLink();
        if(subscriptions.planState('axo').label==='Coming soon')actions+='<small>Axo Pro · Coming soon</small>';
      }
      if(page.manualSearch||(!page.pro&&!page.entry&&page.options.length===0)){
        const suggestions=page.options.map(option=>topic(option.node.id)?.entry);
        const entries=[...new Set(suggestions)].filter(id=>id&&window.WorkoutManual?.entries.some(entry=>entry.id===id&&entry.listed!==false)).slice(0,3);
        const link=manualURL()+'#search='+encodeURIComponent(turn.prompt)+entries.map(id=>'&entry='+encodeURIComponent(id)).join('');
        actions+='<a href="'+esc(link)+'">Search the app manual</a>';
      }
      if(page.entry && window.WorkoutManual?.entries.some(e=>e.id===page.entry))
        actions+='<a href="'+esc(manualURL())+'#'+encodeURIComponent(page.entry)+'">Read the manual entry</a>';
      if(back&&!page.detail)actions+='<nav aria-label="Help navigation">'+control('Back','back')+control('All help topics','home')+'</nav>';
    }
    const backToResults=page?.detail?window.WorkoutUI.button({action:'ask-axo',variant:'text',
      attributes:'data-kind="result" data-value="list"',html:'<span aria-hidden="true">‹</span> Back to results'}):'';
    return '<div class="ask-answer"><span>'+esc(turn.prompt)+'</span></div>'+
      '<section '+(page?'data-axo-guide':'data-guide-history')+'>'+backToResults+(turn.article?'<small data-guide-source>'+esc(turn.article)+'</small>':'')+'<p data-guide-prompt>'+esc(turn.title)+'</p>'+
      (turn.summary?'<p>'+esc(turn.summary)+'</p>':'')+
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
    const browse=node.page==='home'||node.page==='suggestions'||(node.page==='referral'&&node.reason==='unknown')||page.results;
    return turnMarkup(browse?{...turn,title:page.title,lines:page.lines}:turn,page,node.page!=='home',state.topic==='guide');
  }
  function transcript(state){
    return '<div data-guide-log>'+turns(state).slice(0,-1).map(t=>turnMarkup(t)).join('')+latestMarkup(state)+'</div>';
  }
  function replaceResult(log,state){
    window.WorkoutAxoReplies.finish(log);
    const active=log.querySelector('[data-axo-guide]');
    const template=document.createElement('template');
    template.innerHTML=latestMarkup(state);
    active.replaceWith(template.content.lastElementChild);
  }
  function append(log,state){
    window.WorkoutAxoReplies.finish(log);
    const previous=log.querySelector('[data-axo-guide]');
    if(previous){
      previous.querySelector('[data-guide-actions]')?.remove();
      previous.querySelector('[data-kind="result"]')?.remove();
      previous.removeAttribute('data-axo-guide');
      previous.setAttribute('data-guide-history','');
    }
    log.insertAdjacentHTML('beforeend',latestMarkup(state));
  }
  function play(log){
    const active=log.querySelector('[data-axo-guide]');
    if(!document.activeElement?.matches('textarea,input')){active.tabIndex=-1;active.focus({preventScroll:true});}
    window.WorkoutMotion.revealGuide(active);
    const start=active.previousElementSibling.getBoundingClientRect().top;
    const bottom=active.getBoundingClientRect().bottom;
    const limit=active.closest('.ask-screen').querySelector('.ask-footer').getBoundingClientRect().top;
    if(bottom>limit||start<0)window.scrollBy({top:Math.min(start-80,bottom-limit+12),behavior:window.WorkoutMotion.reduced()?'instant':'smooth'});
  }
  window.WorkoutAxoGuide={record,turns,transcript,append,play,choice,view,search,results,resultContext,selectResult,replaceResult,resolve,unresolved,semantic,suggestions,fallback,suggestedTurn,currentNode,refresh,root,edition:()=>bank.edition};
})();
