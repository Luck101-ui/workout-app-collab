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
    if(bank?.contract!==1 || !Number.isSafeInteger(bank.edition) || bank.edition<1 ||
        !list(bank.topics) || !bank.topics.length || !list(bank.featured,8) || !list(bank.tours,40)) fail('edition');
    const ids=new Set(), contexts=new Set(), questions=new Set(), terms=new Map(), tours=new Set();
    if(!bank.ambiguous || typeof bank.ambiguous!=='object')fail('ambiguity rules');
    for(const t of bank.topics){
      if(!t || !['id','title','group','entry','where','how','missing','answer'].every(k=>nonempty(t[k])) ||
         !/^[a-z][a-z0-9-]*$/.test(t.id) || ids.has(t.id) || questions.has(normalize(t.question||t.title)) ||
         ![t.terms,t.contexts,t.related].every(a=>list(a,80)&&a.every(nonempty)) || !t.terms.length) fail('topic '+t?.id);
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
    for(const tour of bank.tours){
      if(!nonempty(tour?.id)||tours.has(tour.id)||!nonempty(tour.title)||!list(tour.steps,30)||!tour.steps.length) fail('walkthrough');
      tours.add(tour.id);links.push(...tour.steps);
    }
    if(!links.every(id=>ids.has(id))) fail('broken topic link');
    return bank;
  }
  if(typeof module!=='undefined'){module.exports={validate};return;}
  const cacheKey='workout.axoHelp.v1', channel='/axo-help/v1/';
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
    if(meta.contract!==1 || !Number.isSafeInteger(meta.edition) || meta.edition<=bank.edition || !/^[0-9a-f]{64}$/.test(meta.sha256))return;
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
  function view(node=root()){
    const {page,branch,group,id,facet}=node;
    const options=[], lines=[];
    let title='What would you like help with?';
    if(page==='home'){
      for(const [key,label] of Object.entries(branches)) options.push(button(label,{page:'branch',branch:key}));
      return {title,lines,options,common:bank.featured.map(id=>button(topic(id).question||topic(id).title,read(id)))};
    }
    if(page==='branch' && Object.hasOwn(branches,branch)){
      title=branches[branch];
      if(branch==='tour') bank.tours.forEach(tour=>options.push(button(tour.title,{page:'tour',tour:tour.id,step:0})));
      else for(const group of new Set(bank.topics.map(t=>t.group)))options.push(button(group,{page:'group',branch,group}));
    }else if(page==='tour' && bank.tours.find(t=>t.id===node.tour)?.steps[node.step]){
      const tour=bank.tours.find(t=>t.id===node.tour), current=topic(tour.steps[node.step]);
      title=current.title;lines.push(current.answer,current.how);
      if(node.step+1<tour.steps.length)options.push(button('Next · '+topic(tour.steps[node.step+1]).title,{...node,step:node.step+1}));
      else options.push(button('Finish walkthrough',root()));
      options.push(button('More about '+current.title,read(current.id)));
    }else if(page==='group'){
      title=group;
      for(const t of bank.topics.filter(t=>t.group===group))options.push(button(t.title,read(t.id,branch)));
    }else if(page==='answer'&&topic(id)){
      const t=topic(id);
      title=t.title;
      lines.push(({meaning:t.answer,where:t.where,how:t.how,missing:t.missing})[facet]||t.answer);
      for(const [key,label] of Object.entries(facets))if(key!==facet)options.push(button(label,read(id,key)));
      for(const link of t.related) options.push(button(topic(link).title,read(link)));
    }else if(page==='search'){
      title=node.ids?.length?'Which metric do you mean?':'I couldn’t find that metric.';
      if(!node.ids?.length)lines.push('Try its label, or search the app manual.');
      for(const key of node.ids||[]){const t=topic(key);if(t)options.push(button(t.title,read(key,facet)));}
    }else return view(root());
    return {title,lines,options};
  }
  function intent(q){
    if(/\b(missing|blank|empty|hidden|zero|unavailable|cant|cannot|doesnt|isnt|not showing|no data)\b/.test(q))return 'missing';
    if(/\b(enter|log|turn on|enable)\b/.test(q))return 'how';
    if(/\b(where|find|located|location)\b/.test(q))return 'where';
    if(/\b(how (do|can|to)|enter|log|use|turn on|enable|record it|show me how)\b/.test(q))return 'how';
    return 'meaning';
  }
  function resolve(text,current,inside=false){
    const q=normalize(text);
    if(!q)return null;
    if(['help me use the app','axo help','app help','all help topics'].includes(q))return root();
    for(const [branch,label] of Object.entries(branches))if(normalize(label)===q)return {page:'branch',branch};
    const phrase=' '+q+' ';
    let best=0, ids=[];
    for(const t of bank.topics){
      const score=Math.max(0,...[t.question||t.title,t.title,...t.terms].map(s=>{
        const name=normalize(s);
        return q===name?1000+name.length:phrase.includes(' '+name+' ')?name.length:0;
      }));
      if(score>best){best=score;ids=[t.id];}
      else if(score && score===best)ids.push(t.id);
    }
    const facet=intent(q);
    if(!best && inside && current?.id && topic(current.id) &&
       /\b(it|this|that|they)\b|^(which sets (count|are included)|what counts|how calculated|why|where|how so|how is it calculated|why missing)$/.test(q))return read(current.id,facet);
    if(!inside && best<1000 && !/\b(what|whats|why|where|mean|explain|enter|log|how|show|missing|which)\b/.test(q))return null;
    if(!best && !inside)return null;
    return ids.length===1?read(ids[0],facet):{page:'search',ids,facet};
  }
  const manualURL=new URL('manual.html',document.currentScript.src).href;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function choice(node,value){
    if(value==='home')return button('All help topics',root());
    const page=view(node);
    return [...page.options,...(page.common||[])].find(item=>JSON.stringify(item.node)===value);
  }
  function markup(node,back){
    const page=view(node);
    const control=(label,value)=>window.WorkoutUI.button({action:'ask-axo',html:esc(label),variant:'secondary',
      attributes:'data-kind="guide" data-value="'+esc(value)+'"'});
    const choices=items=>'<div data-guide-choices>'+items.map(item=>control(item.label,JSON.stringify(item.node))).join('')+'</div>';
    const manual=node?.page==='search' && !node.ids?.length?'<a href="'+esc(manualURL)+'" target="_blank" rel="noopener">Search the app manual</a>':'';
    return '<section data-axo-guide><h3 data-guide-heading tabindex="-1">'+esc(page.title)+'</h3>'+
      page.lines.map(line=>'<p>'+esc(line)+'</p>').join('')+choices(page.options)+manual+
      (page.common?'<h4>Common questions</h4>'+choices(page.common):'')+
      (node?.page && node.page!=='home'?'<nav aria-label="Help navigation">'+(back?control('Back','back'):'')+control('All help topics','home')+'</nav>':'')+'</section>';
  }
  window.WorkoutAxoGuide={markup,choice,view,resolve,fromEntry,refresh,root,edition:()=>bank.edition};
})();
