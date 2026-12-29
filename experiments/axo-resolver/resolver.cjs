// Offline and side-effect free. Destinations are manual anchors, never mutation handlers.
const normalize = s => s.toLowerCase().normalize('NFKD').replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const stop = new Set('a an am are as at be been but by can could did do does for from had has have how i id im in into is it its me my of on or our so some that the their them then there these this to want was were what when where which while who will with would you your'.split(' '));
const synonyms = new Map();
for (const group of [
  ['timer','countdown'],['rest','break'],['weight','load'],['exercise','movement','lift'],
  ['workout','session'],['repetition','rep'],['pound','lb','lbs'],['kilogram','kg','kilo'],
  ['increase','extend','lengthen'],['decrease','shorten','subtract'],['finish','end','stop'],
  ['order','arrange','reorder'],['combine','merge'],['size','sizing'],['sound','beep']
]) for (const word of group) synonyms.set(word,group[0]);

function terms(text) {
  return normalize(text).split(' ').filter(w=>w && !stop.has(w)).map(w=>{
    if (w.length>4 && w.endsWith('ies')) w=w.slice(0,-3)+'y';
    else if (w.length>3 && w.endsWith('s') && !w.endsWith('ss')) w=w.slice(0,-1);
    return synonyms.get(w)||w;
  });
}

function frequencies(words) {
  const counts=new Map();
  for (const word of words) counts.set(word,(counts.get(word)||0)+1);
  return counts;
}

function requestedFacet(q) {
  if (/\b(missing|disappeared|unavailable|blank|cant|cannot|doesnt|wont|isnt)\b/.test(q)) return 'missing';
  if (/\b(where|which screen|whereabouts)\b/.test(q)) return 'where';
  if (/^(what (does|is)|explain|define)\b|\bmean$/.test(q)) return 'meaning';
  return 'how';
}

// Reviewed counterexample family: current countdown vs saved time vs alert sound.
function timerIntent(q, previous) {
  const inQuestion=/\b(timer|countdown|rest (?:time|period|duration|between)|(?:my|workout|set) (?:rest|break))\b/.test(q);
  const followsTimer=/timer|rest-options/.test(previous||'') && /\b(it|that|each set|every time|future sets)\b/.test(q);
  if (!inQuestion && !followsTimer) return null;
  if (/\b(sound|beep|chime|silent|silence)\b/.test(q)) return 'setting.restSound';
  if (/\b(every time|each set|future sets|default|between sets)\b/.test(q)) return 'action.rest-options';
  if (/\b(longer|extend|lengthen|more time|extra time|add time)\b/.test(q)) return 'action.timer-plus';
  if (/\b(less time|shorter|shorten|subtract|take time off)\b/.test(q)) return 'action.timer-minus';
  if (/\b(end|stop|cancel|skip|dismiss)\b/.test(q)) return 'action.timer-stop';
  return null;
}

function cosine(a,b) {
  if (!a||!b) return 0;
  let dot=0;
  for(let i=0;i<a.length;i++) dot+=a[i]*b[i];
  return dot;
}

function buildKeywordIndex(passages) {
  const df=new Map();
  let length=0;
  const rows=passages.map(p=>{
    const title=terms(p.title+' '+p.heading);
    const alias=terms(p.aliases.join(' '));
    const body=terms(p.text+' '+(p.location||''));
    // Deduplicate alias words so a long authored example list cannot inflate TF.
    const words=[...body,...title,...title,...title,...new Set(alias)];
    const counts=frequencies(words);
    for(const w of counts.keys()) df.set(w,(df.get(w)||0)+1);
    length+=words.length;
    return {counts:[...counts],length:words.length,title:[...new Set(title)],labels:[p.title,p.id,...p.aliases].map(normalize)};
  });
  return {rows,df:[...df],average:length/rows.length};
}

function compile(passages,index=buildKeywordIndex(passages)) {
  const {average}=index,df=new Map(index.df);
  const rows=index.rows.map(r=>({...r,counts:new Map(r.counts),title:new Set(r.title)}));
  return function search(query,{vector,vectors,screen='',previous='',choice=''}={}) {
    if(typeof query!=='string'||!query.trim()) throw Error('A question is required');
    const q=normalize(query),words=[...new Set(terms(query))],facet=requestedFacet(q);
    const timer=timerIntent(q,previous);
    const ranked=rows.map((row,i)=>{
      const p=passages[i];
      let bm25=0,covered=0;
      for(const w of words) {
        const tf=row.counts.get(w);
        if(!tf) continue;
        const idf=Math.log(1+(rows.length-df.get(w)+0.5)/(df.get(w)+0.5));
        bm25+=idf*tf*2.2/(tf+1.2*(0.25+0.75*row.length/average));
        if(row.title.has(w)) bm25+=idf;
        covered++;
      }
      const exact=row.labels.includes(q);
      return {p,index:i,bm25,dense:cosine(vector,vectors?.[i]),exact,
        coverage:covered/Math.max(1,words.length)};
    });
    function order(field) {return [...ranked].sort((a,b)=>b[field]-a[field]||a.index-b.index);}
    const keyword=order('bm25'),semantic=order('dense');
    // Weighted reciprocal rank fusion. A closed vocabulary route may win without embeddings.
    for (const row of ranked) row.score=0;
    keyword.slice(0,100).forEach((row,i)=>{if(row.bm25>0)row.score+=1.1*16/(16+i);});
    if(vector) semantic.slice(0,100).forEach((row,i)=>{if(row.dense>0.25)row.score+=16/(16+i);});
    const referential=/\b(it|that|this|there|those)\b/.test(q);
    for(const row of ranked) {
      const {p}=row;
      if(row.exact) row.score+=3;
      if(p.exactQuestions?.some(phrase=>normalize(phrase)===q)) row.score+=2;
      if(timer===p.id || choice===p.id) row.score+=4;
      if(row.score===0) continue;
      if(p.facet===facet) row.score+=0.22;
      if(screen && normalize(p.category)===normalize(screen)) row.score+=0.12;
      if(referential && p.id===previous) row.score+=0.32;
    }
    function articles(ordered) {
      const found=new Set();
      return ordered.filter(row=>!found.has(row.p.id)&&found.add(row.p.id));
    }
    const combined=articles(order('score')),first=combined[0],second=combined[1];
    const summary=row=>({entry:row.p.id,passage:row.p.key,title:row.p.title,
      bm25:+row.bm25.toFixed(3),semantic:+row.dense.toFixed(3),combined:+row.score.toFixed(3)});
    const selected=choice && ranked.some(row=>row.p.id===choice);
    const certain=first.exact || first.p.id===timer || selected&&first.p.id===choice;
    const supported=first.coverage>=0.45 && first.bm25>=3 && (!vector||first.dense>=0.30);
    let response;
    if(!choice&&!timer&&/\b(rest time|rest timer|countdown)\b/.test(q)&&/\b(change|adjust)\b/.test(q)) {
      const choices=['action.timer-open','action.rest-options'].map(id=>ranked.find(row=>row.p.id===id)).filter(Boolean);
      response={kind:'clarification',text:'Do you mean the running countdown or the saved rest duration for this exercise?',choices:choices.map(summary)};
    } else if((certain||supported)&&first.score-second.score>0.16) {
      // Choose the answer passage *after* selecting the article. Its best search
      // match may be a definition even when the user is asking for directions.
      const passage=ranked.find(row=>row.p.id===first.p.id&&row.p.facet===facet)?.p || first.p;
      const parts=[passage.text];
      if(facet==='how' && passage.facet==='how' && passage.location && !passage.text.includes(passage.location))
        parts.unshift(passage.location);
      response={kind:'answer',text:parts.join('\n'),source:passage.key,entry:passage.id,manualAnchor:'#'+encodeURIComponent(passage.id)};
    } else if((certain||supported)&&second.score>0 && first.p.title!==second.p.title) {
      response={kind:'clarification',text:'Which do you mean?',choices:combined.slice(0,2).map(summary)};
    } else {
      response={kind:'suggestions',text:'Possible manual entries',choices:combined.filter(r=>r.bm25>0 && r.score>0.45).slice(0,3).map(summary)};
    }
    return {response,keyword:articles(keyword).filter(r=>r.bm25>0),semantic:vector?articles(semantic):[],combined,summary};
  };
}
module.exports={compile,cosine,buildKeywordIndex};
