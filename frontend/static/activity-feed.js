/* Private, account-scoped read position. Never sends receipts or changes posts. */
(()=>{'use strict';
const KEY='workout.social.seen.v1';
const key=p=>p.kind==='workout'&&p.snapshot?.sessionId?JSON.stringify([p.authorId,'workout',p.snapshot.sessionId]):JSON.stringify(['post',p.id]);
function snapshot(posts,seen){return {fresh:posts.filter(p=>!seen.has(key(p))).map(key),older:posts.filter(p=>seen.has(key(p))).map(key)};}
function project(posts,visit){const current=new Map(posts.map(p=>[key(p),p])),known=new Set([...visit.fresh,...visit.older]);return {fresh:visit.fresh.map(k=>current.get(k)).filter(Boolean),older:visit.older.map(k=>current.get(k)).filter(Boolean),pending:posts.filter(p=>!known.has(key(p)))};}
let api,visit=null,seen=new Set(),latest=null,newLimit=20,oldLimit=20,observer=null,moreObserver=null,frame=0,anchor=null,jump=false,saveWarning=false;
const timers=new Map(),photoPages=new Set(),expandedDescriptions=new Set();
function read(){try{const v=JSON.parse(localStorage.getItem(KEY)||'[]');return new Set(Array.isArray(v)?v.filter(k=>typeof k==='string'):[]);}catch{return new Set();}}
function reset(){visit=null;newLimit=20;oldLimit=20;photoPages.clear();expandedDescriptions.clear();}
function capture(){const root=document.querySelector('#app>.screen .activity-page');if(!root||jump)return;const top=document.querySelector('#app>.screen .social-header')?.getBoundingClientRect().bottom||0,card=[...root.querySelectorAll('[data-activity-key]')].find(e=>e.getBoundingClientRect().bottom>top);if(card)anchor={key:card.dataset.activityKey,top:card.getBoundingClientRect().top};}
// Gesture previews must not start a visit, mark posts or move the reading anchor.
function preview(posts){const current=project(posts,snapshot(posts,read()));return {...current,shown:current.fresh.slice(0,20),history:current.older.slice(0,20),hasMore:current.fresh.length>20,hasOlder:current.older.length>20,oldLimit:20};}
function view(posts){capture();for(const k of read())seen.add(k);if(!visit)visit=snapshot(posts,seen);latest=project(posts,visit);return {...latest,shown:latest.fresh.slice(0,newLimit),history:latest.older.slice(0,oldLimit),hasMore:latest.fresh.length>newLimit,hasOlder:latest.older.length>oldLimit,oldLimit};}
function visible(card){
 if(document.visibilityState!=='visible'||api?.getModal()||window.WorkoutMotion?.tabBusy()||!card.isConnected||card.closest('[inert]'))return false;
 const header=document.querySelector('#app>.screen .social-header'),nav=document.querySelector('#app>.bottom-nav'),top=header?.getBoundingClientRect().bottom||0,bottom=nav?.getBoundingClientRect().top||innerHeight,r=card.getBoundingClientRect(),height=Math.max(0,Math.min(r.bottom,bottom)-Math.max(r.top,top));
 return height>=Math.min(r.height*.5,Math.max(1,bottom-top)*.5)&&r.height>0;
}
function mark(k){
 if(seen.has(k))return;seen.add(k);
 try{const merged=read();for(const value of seen)merged.add(value);localStorage.setItem(KEY,JSON.stringify([...merged]));seen=merged;}
 catch{if(!saveWarning){saveWarning=true;api.toast('Read position could not be saved on this device. It may reset when you reopen the app.');}}
 status();
}
function status(){
 const root=document.querySelector('#app>.screen .activity-page');if(!root||!latest)return;
 const unread=latest.fresh.filter(p=>!seen.has(key(p))),more=latest.fresh.length>newLimit,pending=latest.pending.length,title=root.querySelector('[data-catchup-title]'),detail=root.querySelector('[data-catchup-detail]'),back=root.querySelector('[data-action=groups-activity-unread]');
 if(title)title.textContent=more?'More new activity':unread.length?'Continue catching up':pending?'New activity is available':"You’re caught up";
 if(detail){detail.textContent=more?'Keep scrolling to see the next posts.':unread.length?'There are new posts above you haven’t viewed yet.':pending?'Use the new-posts button to catch up.':'';detail.hidden=!detail.textContent;}
 if(back)back.hidden=more||!unread.length;
 const button=root.querySelector('[data-action=groups-activity-new]');if(button){button.hidden=!pending;button.textContent=pending+' new post'+(pending===1?'':'s');button.style.top=((document.querySelector('#app>.screen .social-header')?.getBoundingClientRect().bottom||0)+8)+'px';}
}
function scan(){
 frame=0;const root=document.querySelector('#app>.screen .activity-page');
 for(const [k,timer] of timers)if(!root||!visible(timer.card)){clearTimeout(timer.id);timers.delete(k);}
 if(!root)return;
 for(const card of root.querySelectorAll('[data-activity-key]')){const k=card.dataset.activityKey;if(seen.has(k)||timers.has(k)||!visible(card))continue;const id=setTimeout(()=>{timers.delete(k);if(visible(card))mark(k);},350);timers.set(k,{id,card});}
}
function schedule(){if(!frame)frame=requestAnimationFrame(scan);}
function bindWorkoutPages(root){
 root.querySelectorAll('.activity-pages').forEach(pages=>{
  const buttons=pages.nextElementSibling.querySelectorAll('button');
  const key=pages.closest('article').dataset.activityKey||'group:'+pages.closest('[data-post]').dataset.post;
  const select=page=>buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===page)));
  if(photoPages.has(key)){pages.scrollLeft=pages.clientWidth;select(1);}
  pages.onscroll=()=>{
   const page=Math.round(pages.scrollLeft/pages.clientWidth);
   if(page)photoPages.add(key);else photoPages.delete(key);
   select(page);
  };
 });
}
function bind(){
 observer?.disconnect();moreObserver?.disconnect();for(const t of timers.values())clearTimeout(t.id);timers.clear();
 const feed=document.querySelector('#app>.screen .activity-page, #app>.screen .group-feed');
 if(feed)bindWorkoutPages(feed);
 const root=document.querySelector('#app>.screen .activity-page');if(!root)return;
 if(jump){window.scrollTo({top:0,behavior:'instant'});jump=false;anchor=null;}
 else if(anchor){const card=[...root.querySelectorAll('[data-activity-key]')].find(e=>e.dataset.activityKey===anchor.key);if(card)window.scrollTo({top:scrollY+card.getBoundingClientRect().top-anchor.top,behavior:'instant'});anchor=null;}
 root.querySelectorAll('.activity-description').forEach(details=>{
  const id=details.closest('[data-activity]').dataset.activity;
  details.open=expandedDescriptions.has(id);
  details.ontoggle=()=>{if(details.open)expandedDescriptions.add(id);else expandedDescriptions.delete(id);};
 });
 status();
 if(typeof IntersectionObserver==='function'){
  observer=new IntersectionObserver(schedule,{threshold:[0,.25,.5,.75,1]});root.querySelectorAll('[data-activity-key]').forEach(e=>observer.observe(e));
  const more=root.querySelectorAll('[data-action=groups-activity-more],[data-action=groups-activity-older]');
  if(more.length){moreObserver=new IntersectionObserver(entries=>{
   const next=entries.find(e=>e.isIntersecting&&e.target.isConnected&&!e.target.closest('[inert]'));
   if(next&&document.visibilityState==='visible'&&!api.getModal()&&!window.WorkoutMotion?.tabBusy()){moreObserver.disconnect();handle(next.target.dataset.action);}
  },{rootMargin:'0px 0px 250px 0px'});more.forEach(e=>moreObserver.observe(e));}
 }
 schedule();
}
function handle(action){
 if(!['groups-activity-new','groups-activity-more','groups-activity-older','groups-activity-unread'].includes(action))return false;
 if(action==='groups-activity-new'){reset();jump=true;api.render();}
 else if(action==='groups-activity-more'){newLimit+=20;api.render();}
 else if(action==='groups-activity-older'){oldLimit+=20;api.render();}
 else{const root=document.querySelector('#app>.screen .activity-page'),card=[...root.querySelectorAll('[data-activity-key]')].find(e=>!seen.has(e.dataset.activityKey));if(card){card.scrollIntoView({block:'center',behavior:'instant'});card.querySelector('button')?.focus({preventScroll:true});schedule();}}
 return true;
}
function init(host){api=host;window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',()=>{status();schedule();},{passive:true});document.addEventListener('visibilitychange',schedule);document.addEventListener('click',schedule);document.addEventListener('keydown',schedule);window.addEventListener('storage',event=>{if(!event.key||event.key.endsWith(KEY)){for(const k of read())seen.add(k);status();schedule();}});}
window.WorkoutActivityFeed=Object.freeze({key,snapshot,project,init,view,preview,bind,handle,reset});
})();
