/* The manual is static publication-safe content; this page never reads app records. */
(()=>{
'use strict';
const data=window.WorkoutManual, index=document.getElementById('manual-index'), article=document.getElementById('entry'), search=document.getElementById('manual-search'), category=document.getElementById('manual-category'), count=document.getElementById('manual-count');
const make=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
if(!data||!Array.isArray(data.entries)){article.replaceChildren(make('h2','Manual unavailable'),make('p','Reload this page to try again. In the app, check for an app update when you have a connection.'));return;}
// Preserve the signed-in app route when opening a bundled manual.
if(location.pathname.includes('/releases/')){
 const home=document.querySelector('.home-link');
 try{const previous=new URL(document.referrer);if(previous.origin===location.origin&&!previous.pathname.endsWith('manual.html')){home.href=previous.href;home.textContent='Back to app';home.addEventListener('click',event=>{if(history.length>1&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey){event.preventDefault();history.back();}});}}catch{}
}
const entries=data.entries.filter(entry=>entry.listed!==false).sort((a,b)=>String(a.title).localeCompare(String(b.title))||a.id.localeCompare(b.id));
const byId=new Map(data.entries.map(entry=>[entry.id,entry]));
const groupOf=entry=>entry.category||'General';
const categories=[...new Set(entries.map(groupOf))].sort((a,b)=>a.localeCompare(b));
for(const name of categories){const option=make('option',name);option.value=name;category.append(option);}
document.getElementById('manual-version').textContent='Edition '+data.version;
document.getElementById('manual-search-form').addEventListener('submit',event=>event.preventDefault());
let selected='';
let guideQuery='',guideEntries=[];
const filler=new Set("a all am an and any are as at be been but by can cant could did do does doesnt dont for from get got had has have here how i id if im in into is isnt it its ive just know like me mine my need no of on or our please should so some than that the their them then there these they this those to too use want was we were what whats when where which while who why will with without would you your".split(' '));
const genericActions=new Set(['add','change','do','find','get','open','show']);
function normalize(text){
 return text.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
}
function terms(text){
 const words=normalize(text).split(' ').filter(word=>word.length>1&&!filler.has(word));
 return [...new Set(words.map(word=>{
  if(/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?$/.test(word))return 'weekday';
  if(word.length>4&&word.endsWith('ed'))return word.slice(0,-2);
  return word.length>3&&/[^sui]s$/.test(word)?word.slice(0,-1):word;
 }))];
}
// Build once from this edition's public entries. A title or guide phrase is a
// stronger signal than a word mentioned in a paragraph about something else.
const frequency=new Map();
const documents=entries.map(entry=>{
 const phrases=[entry.title,...(data.guideSearch?.[entry.id]||[])].map(normalize);
 const labels=new Set(terms(phrases.join(' ')));
 const content=new Set([...labels,...terms([entry.id,groupOf(entry),entry.location,entry.body].join(' '))]);
 for(const word of content)frequency.set(word,(frequency.get(word)||0)+1);
 return {entry,phrases,labels,content};
});
function rankedEntries(input){
 const query=normalize(input),words=terms(input),matches=[];
 const sentence=' '+query+' ';
 const needsSubject=words.length===1&&genericActions.has(words[0])&&query.includes(' ');
 const minimum=words.length<=1?1:Math.max(2,Math.ceil(words.length*0.45));
 for(const {entry,phrases,labels,content} of documents){
  if(category.value&&groupOf(entry)!==category.value)continue;
  const exactId=input.trim().toLowerCase()===entry.id.toLowerCase();
  const exactTitle=query&&phrases[0]===query;
  const suggestion=guideQuery===search.value?guideEntries.indexOf(entry.id):-1;
  let score=0,matched=0,labelMatches=0;
  for(const word of words){
   if(!content.has(word))continue;
   matched++;
   const weight=Math.log(1+documents.length/frequency.get(word));
   if(labels.has(word))labelMatches++;
   score+=weight*(labels.has(word)?4:1);
  }
  const exactPhrase=query&&phrases.includes(query);
  const namedPhrase=phrases.some(phrase=>phrase.includes(' ')&&sentence.includes(' '+phrase+' '));
  if(!exactId&&!exactTitle&&suggestion<0&&!exactPhrase&&(needsSubject||(!namedPhrase&&matched<minimum)))continue;
  // Exact names and codes remain at the top even when a title appears in other entries.
  const priority=exactId?5:exactTitle?4:suggestion>=0?3:exactPhrase?2:namedPhrase?1:0;
  matches.push({entry,priority,score:priority===3?-suggestion:score*(1+labelMatches)});
 }
 return matches.sort((a,b)=>b.priority-a.priority||b.score-a.score).map(row=>row.entry);
}
function appendList(title,members){
 const section=make('section'),heading=make('h2',title),list=make('ul');
 for(const entry of members){const item=make('li'),link=make('a',entry.title);link.href='#'+encodeURIComponent(entry.id);link.dataset.entryId=entry.id;if(selected===entry.id)link.setAttribute('aria-current','page');item.append(link);list.append(item);}
 section.append(heading,list);index.append(section);
}
function renderIndex(){
 const query=search.value.trim();
 const visible=query?rankedEntries(query):entries.filter(entry=>!category.value||groupOf(entry)===category.value);
 index.replaceChildren();count.textContent=visible.length+' '+(visible.length===1?'function':'functions');
 if(!visible.length){index.append(make('p','No matching functions. Try a shorter search or choose All sections.','empty'));return;}
 if(query){appendList(category.value||'Search results',visible);return;}
 for(const group of categories){
  const members=visible.filter(entry=>groupOf(entry)===group);if(!members.length)continue;
  appendList(group,members);
 }
}
function renderEntry(moveFocus=false){
 let id='';try{id=decodeURIComponent(location.hash.slice(1));}catch{}
 if(id==='entry'){if(moveFocus)article.focus();return;}
 const searching=location.hash.startsWith('#search=');
 if(searching){
   // Split before decoding so punctuation in the original question stays literal.
   const [question,...candidates]=location.hash.slice('#search='.length).split('&entry=');
   try{guideQuery=decodeURIComponent(question);}catch{guideQuery='';}
   guideEntries=[...new Set(candidates)].filter(id=>byId.has(id)&&byId.get(id).listed!==false).slice(0,3);
   search.value=guideQuery;
   id='';
   renderIndex();
 }
 selected=id;
 const entry=byId.get(id);article.replaceChildren();delete article.dataset.entryId;
 if(!id){article.append(make('h2','Choose a function'),make('p','Browse the index or search for a name or action. Each explanation has its own link, so you can bookmark it for later.'));document.title='Workout manual';}
 else if(!entry){article.append(make('h2','Function not found'),make('p','This link does not match an entry in this manual version. Search the index to find the current instructions.'));document.title='Function not found — Workout manual';}
 else{
  article.dataset.entryId=id;article.append(make('p',groupOf(entry),'eyebrow'),make('h2',entry.title));
  if(entry.location)article.append(make('p','Find it: '+entry.location,'location'));
  if(Array.isArray(entry.sections)&&entry.sections.length){for(const [title,body] of entry.sections){if(title)article.append(make('h3',title));for(const paragraph of String(body||'').split(/\n\s*\n/).filter(Boolean))article.append(make('p',paragraph));}}
  else for(const paragraph of String(entry.body||'').split(/\n\s*\n/).filter(Boolean))article.append(make('p',paragraph));
  const permanent=make('a','Link to this function','permalink');permanent.href='#'+encodeURIComponent(id);article.append(permanent);
  document.title=entry.title+' — Workout manual';
 }
 index.querySelectorAll('a[data-entry-id]').forEach(link=>{if(link.dataset.entryId===id)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});
 if(moveFocus&&!searching){article.focus({preventScroll:true});article.scrollIntoView({block:'start',behavior:'instant'});}
}
search.addEventListener('input',()=>{guideQuery='';guideEntries=[];renderIndex();});
category.addEventListener('change',renderIndex);
index.addEventListener('click',event=>{const link=event.target.closest('a[data-entry-id]');if(link&&link.dataset.entryId===selected){event.preventDefault();renderEntry(true);}});
window.addEventListener('hashchange',()=>renderEntry(true));
renderEntry(false);renderIndex();
if(location.hash&&selected)requestAnimationFrame(()=>article.scrollIntoView({block:'start',behavior:'instant'}));
})();
