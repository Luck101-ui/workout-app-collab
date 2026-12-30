/* Search the public manual only. Results identify an article and a section.
   No records, workout actions or executable content cross this boundary. */
(()=>{
  'use strict';
  const normalize=s=>s.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const ignored=new Set(('a about am an and any are as at be been but by can cant could did do does doesnt for from get give got had has have help here how i if im in into is it its ive just like me my of on or our please really show so some that the their them there these they this to use want was we were what when where which while who why will with would you your').split(' '));
  const groups=[
    'start begin starting', 'text writing letters',
    'remove delete deletion deleting removing erase discard scrap trash',
    'add insert extra another additional append', 'create make making creating',
    'change modify edit fix correct changing adjust', 'duplicate clone copy copying',
    'search find locate lookup', 'send message share sending', 'link url website webpage hyperlink',
    'chat thread conversation', 'reorder sort order arrange rearrange ordering',
    'resize bigger larger wider taller shorter smaller size height width', 'exercise lift movement',
    'preview inspect', 'session workout', 'machine equipment apparatus', 'minimize minimise collapse', 'rep repetition', 'friend buddy contact', 'template routine',
    'photo picture avatar image', 'join participate', 'leave leaving quit',
    'restore import recover', 'font typeface lettering', 'motion animation', 'enable activate',
    'disable deactivate','archive archiving','unarchive unarchiving', 'past previous earlier prior old', 'switch toggle',
    'performed done', 'colour color','display see view look'
  ];
  const aliases=new Map(groups.flatMap(group=>group.split(' ').map(w=>[w,group.split(' ')[0]])));
  const singular=w=>w.length>4&&w.endsWith('ies')?w.slice(0,-3)+'y':
    w.length>3&&/[^sui]s$/.test(w)?w.slice(0,-1):w;
  const words=s=>new Set(normalize(s).replace(/\bturn off\b/g,'disable').replace(/\bturn on\b/g,'enable')
    .replace(/\bback up\b/g,'backup').split(' ').filter(w=>w.length>1&&!ignored.has(w)).map(singular).map(w=>aliases.get(w)||w));
  const overlap=(a,b)=>[...a].some(w=>b.has(w));
  function passages(manual){
    const items=[];
    for(const entry of manual.entries){
      if(entry.listed===false)continue;
      for(const [heading,body] of entry.sections?.length?entry.sections:[['',entry.body]]){
        const title=heading&&heading!=='Overview'?heading:entry.title;
        const topic=title===entry.title?title:entry.title+' · '+title;
        items.push({entry:entry.id,heading,title,topic,body,location:entry.location||'',category:entry.category});
      }
    }
    return items;
  }
  // The worker caches by the exact public text embedded, never by a mutable row number.
  const input=p=>[p.topic,p.category,p.location,p.body.replace(/\*\*/g,'').split(/\s+/).slice(0,65).join(' ')].filter(Boolean).join('. ');
  const node=p=>({page:'manual',entry:p.entry,...(p.heading?{heading:p.heading}:{}),...(p.body?{passage:true}:{})});
  const actions=new Set('remove add create change duplicate send reorder resize preview join leave restore export reset enable disable rename pin unpin start stop finish archive unarchive block mute cancel hide undo'.split(' '));
  const conflictPairs=[
    ['remove','add create start duplicate'],['restore','export'],['preview','switch'],
    ['archive','unarchive'],['pin','unpin'],['enable','disable'],['join','leave'],['finish','start'],
    ['resize','add remove'],['duplicate','rename remove'],['reorder','add remove']
  ].map(([x,y])=>[x,new Set(y.split(' '))]);
  // A shared noun (or a large cosine score) alone cannot authorize an
  // unrelated instruction. Require evidence for the operation and object.
  const distinct=new Set('account calendar collection dashboard exercise friend goal group gym icon keyboard link mapping notification photo poll post profile sound template timer unit voice widget'.split(' '));
  const sensitive=new Set('remove cancel reset restore export archive unarchive duplicate join leave rename preview'.split(' '));
  const intersection=(a,b)=>new Set([...a].filter(k=>b.has(k)));
  function evidence(q){
    const query=words(q);
    const wanted=wantedActions(query);
    const objects=intersection(query,distinct);
    // A general workout context can coexist with the named lift in a request to start logging.
    if(query.has('session') && (query.has('start')||query.has('rename')))objects.add('session');
    const specific=intersection(wanted,sensitive);
    return (label,content=label)=>{
      if(conflictsWanted(wanted,label))return false;
      if(objects.size&&!overlap(objects,content))return false;
      if(specific.size&&!overlap(specific,label))return false;
      if((query.has('mute')||query.has('block'))&&!overlap(wanted,content))return false;
      if(query.has('notification')&&!content.has('notification'))return false;
      if(query.has('keyboard')&&!content.has('keyboard'))return false;
      if(query.has('set')&&(specific.has('remove')||query.has('undo'))&&!label.has('set'))return false;
      if(!wanted.has('remove')&&label.has('remove')&&!wanted.has('restore'))return false;
      if(label.has('reset')&&!wanted.has('reset'))return false;
      return true;
    };
  }
  function compatible(q,t){
    const title=words(t.title);
    const labels=words([t.title,...t.terms].join(' '));
    const query=words(q);
    if(query.has('resize')&&!labels.has('resize'))return false;
    if(query.has('session')&&query.has('rename')&&!labels.has('session'))return false;
    if(query.has('active')&&query.has('sharing')&&labels.has('post'))return false;
    return evidence(q)(title,labels);
  }
  const wantedActions=q=>new Set([...q].filter(w=>actions.has(w)));
  // Reviewed combinations of object and action link to the manual rather than
  // a second copy of the answer. Multiple distinct hits need a user choice.
  function selected(manual,q){
    const phrase=' '+q+' ', contains=s=>phrase.includes(' '+s+' ');
    const matches=(manual.quickHelp||[]).filter(r=>!r.exclude?.some(contains)&&r.signals.every(set=>set.some(contains)));
    if(matches.length===1)return node(matches[0]);
    if(matches.length)return {page:'clarify',question:'Which task do you mean?',targets:matches.slice(0,3).map(node)};
    return null;
  }
  function compile(manual){
    const rows=passages(manual), frequency=new Map(), labels=new Map();
    for(const p of rows){
      p.label=words(p.topic);
      p.tokens=words([p.topic,p.category,p.location,p.body].join(' '));
      for(const w of p.tokens)frequency.set(w,(frequency.get(w)||0)+1);
      for(const label of new Set([p.entry,p.title])){
        const key=normalize(label);
        if(!labels.has(key))labels.set(key,[]);
        labels.get(key).push(p);
      }
    }
    const weight=w=>Math.log(1+(rows.length+1)/((frequency.get(w)||0)+1));
    const safe=p=>p.title.length>2&&!/^(overview|how to use it|availability|example|troubleshooting|settings)$/i.test(p.title);
    function exact(q){
      const label=normalize(q).replace(/^(?:where is|where can i find|whats|what is|explain|how (?:do i|can i|to)) (?:a |the )?/,'');
      const hits=labels.get(label);
      if(!hits?.length||!safe(hits[0]))return null;
      const p=hits[0];
      if(hits.length>1 && !hits.every(t=>t.entry===p.entry))return null;
      if(words(label).size<2 && !label.includes(' ') && !/^(?:what is|whats|explain) /.test(normalize(q)))return null;
      return node(p);
    }
    function rank(text,semantic=[]){
      const q=words(text);
      const keys=[...q].filter(w=>frequency.has(w));
      if(!keys.length)return [];
      const total=keys.reduce((s,w)=>s+weight(w),0);
      const requested=wantedActions(q),accepts=evidence(text),objectsInQuery=intersection(q,distinct);
      const scores=new Map(semantic.map(hit=>[hit.row,hit.score]));
      const ranked=[];
      for(const [i,p] of rows.entries()){
        let lexical=0,matched=0,label=0;
        for(const w of keys){
          if(p.label.has(w)){lexical+=weight(w);label++;}
          else if(p.tokens.has(w))lexical+=weight(w)*0.45;
          else continue;
          matched++;
        }
        const similarity=scores.get(i)||0;
        if(!matched&&similarity<0.66)continue;
        if(!accepts(p.label,p.tokens))continue;
        const coverage=lexical/total;
        const score=similarity?0.55*similarity+0.45*coverage:coverage*0.76;
        const object=keys.some(w=>!actions.has(w)&&!['back','up','again','now','all'].includes(w)&&p.label.has(w));
        const anchored=!requested.size||overlap(requested,p.label)||
          requested.size===1&&requested.has('change')&&overlap(objectsInQuery,p.label)&&!overlap(actions,p.label);
        const risky=overlap(sensitive,p.label)||/\b(replace|clear|uninstall)\b/.test(normalize(p.topic));
        const strong=object&&anchored&&!risky&&matched>=2&&matched>=q.size*0.5&&
          (label>=2&&coverage>=0.79||similarity>=0.69&&coverage>=0.54);
        // A distinctive term in the body can be the exact UI label a person
        // remembers, even if the article title uses different terminology.
        const rare=keys.some(w=>frequency.get(w)<=10&&!actions.has(w)&&p.tokens.has(w));
        if((object && (coverage>=0.42||similarity>=0.48))||similarity>=0.65||similarity>=0.51&&matched>=2||
            rare&&matched>=2&&coverage>=0.32)
          ranked.push({p,score,similarity,coverage,strong});
      }
      return ranked.sort((a,b)=>b.score-a.score);
    }
    function choose(text,semantic=[]){
      const ranked=rank(text,semantic);
      if(!ranked.length)return null;
      const first=ranked[0];
      if(first.strong && first.score-(ranked[1]?.score||0)>=0.09)return node(first.p);
      const targets=[],titles=new Set();
      for(const {p,score} of ranked){
        if(targets.length===3||score<first.score-0.18)break;
        if(!safe(p)||titles.has(p.title))continue;
        titles.add(p.title);targets.push(node(p));
      }
      if(!targets.length)return null;
      return {page:'clarify',question:targets.length>1?'Which manual topic do you mean?':'Is this the topic you meant?',targets,manualSearch:true};
    }
    return {exact,rank,choose,inputs:()=>rows.map(input)};
  }
  function conflictsWanted(wanted,candidate){
    return conflictPairs.some(([a,b])=>
      wanted.has(a)&&overlap(candidate,b)&&!candidate.has(a)||
      overlap(wanted,b)&&candidate.has(a)&&!overlap(candidate,wanted));
  }
  const api={compile,passages,input,compatible,selected};
  if(typeof module!=='undefined')module.exports=api;
  else window.WorkoutAxoManual=api;
})();
