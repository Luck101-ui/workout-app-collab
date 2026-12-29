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
function renderIndex(){
 const words=search.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
 const visible=entries.filter(entry=>(!category.value||groupOf(entry)===category.value)&&words.every(word=>(entry.title+' '+groupOf(entry)+' '+entry.body+' '+entry.id).toLocaleLowerCase().includes(word)));
 index.replaceChildren();count.textContent=visible.length+' '+(visible.length===1?'function':'functions');
 if(!visible.length){index.append(make('p','No matching functions. Try a shorter search or choose All sections.','empty'));return;}
 for(const group of categories){
  const members=visible.filter(entry=>groupOf(entry)===group);if(!members.length)continue;
  const section=make('section'), heading=make('h2',group), list=make('ul');
  for(const entry of members){const item=make('li'),link=make('a',entry.title);link.href='#'+encodeURIComponent(entry.id);link.dataset.entryId=entry.id;if(selected===entry.id)link.setAttribute('aria-current','page');item.append(link);list.append(item);}
  section.append(heading,list);index.append(section);
 }
}
function renderEntry(moveFocus=false){
 let id='';try{id=decodeURIComponent(location.hash.slice(1));}catch{}
 if(id==='entry'){if(moveFocus)article.focus();return;}
 selected=id;
 const entry=byId.get(id);article.replaceChildren();
 if(location.hash.startsWith('#search=')){
   search.value=id.slice(7);
   id='';
   renderIndex();
 }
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
 if(moveFocus){article.focus({preventScroll:true});article.scrollIntoView({block:'start',behavior:'instant'});}
}
search.addEventListener('input',renderIndex);category.addEventListener('change',renderIndex);
index.addEventListener('click',event=>{const link=event.target.closest('a[data-entry-id]');if(link&&link.dataset.entryId===selected){event.preventDefault();renderEntry(true);}});
window.addEventListener('hashchange',()=>renderEntry(true));
renderEntry(false);renderIndex();
if(location.hash&&selected)requestAnimationFrame(()=>article.scrollIntoView({block:'start',behavior:'instant'}));
})();
