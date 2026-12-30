/* The manual is static publication-safe content; this page never reads app records. */
(()=>{
'use strict';
const data=window.WorkoutManual, index=document.getElementById('manual-index'), article=document.getElementById('entry'), search=document.getElementById('manual-search'), category=document.getElementById('manual-category'), count=document.getElementById('manual-count');
const make=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
const directory=document.getElementById('directory'),heading=document.getElementById('directory-title'),back=document.getElementById('manual-back'),home=document.querySelector('.home-link');
if(!data||!Array.isArray(data.entries)){
 directory.hidden=true;article.hidden=false;
 article.append(make('h1','Manual unavailable'),make('p','Reload the manual when you have a connection.'));
 return;
}
let appPath=history.state?.manualAppPath;
try{
 const previous=new URL(document.referrer);
 if(!appPath&&previous.origin===location.origin&&!previous.pathname.endsWith('manual.html')){
  appPath=previous.pathname+previous.search+(location.pathname.includes('/releases/')?'#axo':'');
 }
}catch{}
if(appPath)home.href=appPath;
history.replaceState({...history.state,manualAppPath:appPath},'');
if('scrollRestoration' in history)history.scrollRestoration='manual';
const entries=data.entries.filter(entry=>entry.listed!==false).sort((a,b)=>String(a.title).localeCompare(String(b.title))||a.id.localeCompare(b.id));
const byId=new Map(data.entries.map(entry=>[entry.id,entry]));
const groupOf=entry=>entry.category||'General';
const categories=[...new Set(entries.map(groupOf))].sort((a,b)=>a.localeCompare(b));
for(const name of categories){const option=make('option',name);option.value=name;category.append(option);}
document.getElementById('manual-search-form').addEventListener('submit',event=>{
 event.preventDefault();
 search.blur();
});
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
const sectionLink=name=>'#section='+encodeURIComponent(name);
const firstSections=['Getting started','Workout logging','Templates and plans','Exercises'];
const orderedSections=[...new Set([...firstSections.filter(name=>categories.includes(name)),...categories])];
const members=new Map(categories.map(name=>[name,entries.filter(entry=>groupOf(entry)===name)]));

function renderList(rows){
 const list=make('ul');
 for(const row of rows){
  const item=make('li'),link=make('a'),label=make('span',row.title);
  link.href=row.href;
  if(row.id)link.dataset.entryId=row.id;
  if(row.category)label.append(make('small',row.category));
  link.append(label);
  if(row.count)link.append(make('small',String(row.count)));
  item.append(link);list.append(item);
 }
 index.replaceChildren(list);
}
function renderIndex(){
 const query=search.value.trim(),section=category.value;
 heading.textContent=section&&!query?section:'Workout manual';
 category.hidden=!query;
 if(!query&&!section){
  count.textContent='Browse by section';
  renderList(orderedSections.map(name=>({title:name,href:sectionLink(name),count:members.get(name).length})));
  return;
 }
 const matches=query?rankedEntries(query):members.get(section);
 count.textContent=matches.length+' '+(query?(matches.length===1?'result':'results'):(matches.length===1?'article':'articles'));
 if(!matches.length){
  index.replaceChildren(make('p',section?'Try another term or choose All sections.':'Try a screen, setting or exercise name.'));
  const browse=make('a','Browse all sections');browse.href='#';index.append(browse);return;
 }
 renderList(matches.map(entry=>({id:entry.id,title:entry.title,href:'#'+encodeURIComponent(entry.id),category:query&&!section?groupOf(entry):''})));
}
function renderArticle(entry){
 article.replaceChildren();
 if(!entry){
  delete article.dataset.entryId;
  article.append(make('h1','Article not found'),make('p','Browse the manual to find the current instructions.'));
  document.title='Article not found — Workout manual';
  return;
 }
 article.dataset.entryId=entry.id;
 const eyebrow=make('a',groupOf(entry),'eyebrow');
 eyebrow.href=sectionLink(groupOf(entry));
 article.append(eyebrow,make('h1',entry.title));
 if(entry.location){
  const route=make('p',undefined,'location');
  route.append(make('strong','Where to find it'),document.createTextNode(entry.location));
  article.append(route);
 }
 const headings=[];
 for(const [name,body] of entry.sections?.length?entry.sections:[['',entry.body]]){
  if(name && !(headings.length===0&&name==='Overview')){
   const title=make('h2',name);
   title.tabIndex=-1;article.append(title);headings.push(title);
  }
  for(const paragraph of String(body||'').split(/\n\s*\n/).filter(Boolean))article.append(make('p',paragraph));
 }
 if(headings.length>=3){
  const select=make('select');
  select.setAttribute('aria-label','Jump to article section');
  select.append(make('option','On this page'));
  for(const title of headings)select.append(make('option',title.textContent));
  select.addEventListener('change',()=>{
   const target=headings[select.selectedIndex-1];
   if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'start'});}
   select.selectedIndex=0;
  });
  (article.querySelector('.location')||article.querySelector('h1')).after(select);
 }
 document.title=entry.title+' — Workout manual';
}
function setBack(label,hash){
 back.hidden=!label;
 back.textContent=label;
 back.setAttribute('href',hash||'#');
}
function render(moveFocus=false){
 const hash=location.hash.slice(1);
 const searching=hash.startsWith('search='),browsing=hash.startsWith('section=');
 const reading=!!hash&&!searching&&!browsing;
 directory.hidden=reading;article.hidden=!reading;
 if(reading){
  let id='';try{id=decodeURIComponent(hash);}catch{}
  const parent=history.state?.manualParent||'';
  const parentSection=new URLSearchParams(parent.slice(1)).get('section');
  setBack(parent.startsWith('#search=')?'Search results':parentSection||'Manual',parent);
  renderArticle(byId.get(id));
 }else{
  const params=new URLSearchParams(hash);
  guideQuery=searching?params.get('search')||'':'';
  guideEntries=[...new Set(params.getAll('entry'))].filter(id=>byId.has(id)&&byId.get(id).listed!==false).slice(0,3);
  const section=params.get(searching?'category':'section');
  category.value=members.has(section)?section:'';
  if(search.value!==guideQuery)search.value=guideQuery;
  renderIndex();
  setBack(browsing||searching?'Manual':'','#');
  document.title=category.value?category.value+' — Workout manual':'Workout manual';
 }
 if(moveFocus){
  let target=reading?article:heading;
  const saved=history.state?.manualFocus;
  if(!reading&&saved)target=Array.from(index.querySelectorAll('a')).find(a=>a.hash===saved)||target;
  target.focus({preventScroll:true});
  window.scrollTo(0,history.state?.manualScroll||0);
 }
}
function updateSearch(keepHints){
 const query=search.value.trim(),section=category.value;
 if(!keepHints){guideQuery='';guideEntries=[];}
 const params=new URLSearchParams();
 if(query){
  params.set('search',query);
  if(section)params.set('category',section);
  for(const id of guideEntries)params.append('entry',id);
 }else if(section)params.set('section',section);
 const url=location.pathname+location.search+(params.size?'#'+params:'');
 history.replaceState({manualAppPath:appPath},'',url);
 setBack(query||section?'Manual':'','#');
 document.title=section?section+' — Workout manual':'Workout manual';
 renderIndex();
}
search.addEventListener('input',()=>updateSearch(false));
category.addEventListener('change',()=>updateSearch(true));
document.addEventListener('click',event=>{
 const link=event.target.closest('a[href^="#"]');
 if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 event.preventDefault();
 if(link===back&&history.state?.manualParent!==undefined&&link.hash===history.state.manualParent){
  history.back();return;
 }
 const parent=location.hash;
 history.replaceState({...history.state,manualScroll:window.scrollY,manualFocus:link.hash},'');
 const state={manualAppPath:appPath};
 if(link.dataset.entryId)state.manualParent=parent;
 history.pushState(state,'',link.href);
 render(true);
});
window.addEventListener('hashchange',()=>render(true));
render();
})();
