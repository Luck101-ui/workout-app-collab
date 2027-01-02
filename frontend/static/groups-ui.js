/* Groups and goals use the app's navigation, sheets, profile and unit preferences. */
(()=>{'use strict';
const D=window.WorkoutGroups,S=window.WorkoutGroupsStore,T=window.WorkoutTracking,A=window.WorkoutAvatars,C=window.WorkoutContactPhotos,F=window.WorkoutFriendProfile;
let modules,api,groupId=null,descriptionExpanded=false,profileGoalsExpanded=false,filter='all',sort='newest',limit=30,archived=false,reconciling=false,rerun=false,restoreDraft=null;
let friendsQuery='',goalFilter='active',previewing=false;
const socialViews=[['activity','Activity','history'],['friends','Friends','profile'],['groups','Groups','groups']];
const savedSocialView=localStorage.getItem('workout.social.view');
let socialView=socialViews.some(([id])=>id===savedSocialView)?savedSocialView:'activity';
const enabled=()=>localStorage.getItem('workout.groups.enabled')!=='false';
const esc=v=>api.esc(v),b=(action,label,cls='text-button',attrs='')=>api.button(action,label,cls,attrs),attr=id=>`data-id="${esc(id)}"`,ic=(action,name,label,attrs='')=>b(action,api.icon(name),'icon-button',`aria-label="${esc(label)}" ${attrs}`);
const data=()=>S.get(),sessions=()=>api.getData().sessions||[],ownName=()=>window.WorkoutProfile.read().name||'You',name=id=>D.memberName(data(),id,ownName()),stamp=value=>new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const finishFriends=s=>S.connected?.()?s?.finishFriends===true:s?.finishFriends!==false;
const empty=(title,detail='')=>`<div class="empty compact"><h3>${esc(title)}</h3>${detail?`<p>${esc(detail)}</p>`:''}</div>`;
function refresh(){api.render();if(api.getModal()?.type?.startsWith('groups-')&&!document.activeElement?.matches('input,textarea,select'))api.renderModal();}
async function run(command,args={}){return S.command(command,args,sessions());}
async function reconcile(){if(!data())return;if(reconciling){rerun=true;return;}reconciling=true;try{do{rerun=false;await run('reconcile');}while(rerun);}catch(e){api.toast('Groups update needs a retry: '+e.message);}finally{reconciling=false;}}
async function init(context){api=context;window.WorkoutFriendInvites.init(context);modules=window.WorkoutGroupModuleUI({api,run,open,name,esc});window.WorkoutActivityFeed.init(context);await S.init();await C.init();window.WorkoutFriendPresence.init(context);F.init({getSocial:data,getTab:api.getTab,setTab:api.setTab,getModal:api.getModal,esc:api.esc,button:api.button,icon:api.icon,sheet:api.sheet,openModal:api.openModal,closeModal:api.closeModal,dismissModal:api.dismissModal,renderModal:api.renderModal,render:api.render,toast:api.toast});C.subscribe(()=>refresh());await reconcile();S.subscribe(()=>{if(!document.activeElement?.matches('input,textarea,select')||document.activeElement?.matches('[data-friends-search]'))refresh();});}
const open=(type,values={})=>api.openModal({type:'groups-'+type,returnTo:api.getModal(),...values});
function banner(g,small=false){return `<div class="group-banner ${esc(g.theme)} ${small?'small':''}" aria-hidden="true"><svg viewBox="0 0 600 160" preserveAspectRatio="xMidYMid slice"><circle cx="472" cy="42" r="22"/><path d="M0 155 134 42 214 107 319 13 488 155Z"/><path d="m134 42-36 52 38-15 21 16 9-26Zm185-29-51 69 52-25 25 17 17-15Z"/><path d="M0 160 99 112 167 147 252 99 355 152 467 92 600 135V160Z"/></svg></div>`;}
let groupPage='overview';
const groupScroll={overview:0,activity:0};
function enterGroup(id){
 groupId=id;
 groupPage='overview';
 groupScroll.overview=groupScroll.activity=0;
 resetDescription();
 filter='all';sort='newest';limit=30;
}
function groupPageNavigation(){
 const links=['Overview','Activity'].map(label=>{
  const page=label.toLowerCase();
  return window.WorkoutUI.button({action:'groups-page',variant:'text',html:label,
   attributes:`data-page="${page}" aria-current="${page===groupPage?'page':'false'}"`});
 });
 return `<nav class="group-page-nav" aria-label="Group views">${links.join('')}</nav>`;
}
function header(){const g=socialView==='groups'&&data()?.groups.find(g=>g.id===groupId&&!g.archived&&D.membership(data(),g.id));if(!g)return socialHeader();return `<div class="group-masthead">${banner(g)}<header class="group-navigation" aria-label="Group navigation">${b('groups-back',api.icon('back'),'groups-back','aria-label="All groups" title="All groups"')}<div class="row">${ic('profile-open','profile','Profile')}${ic('settings','settings','Settings')}${ic('groups-edit','more','Group settings',attr(g.id))}</div></header></div>`;}

function socialHeader(){
 const label=socialViews.find(([id])=>id===socialView)[1];
 return `<header class="page-top social-header"><div class="header-leading">${window.WorkoutSharing.header()}</div><div class="social-title-area"><h1 class="social-page-heading">${label}</h1><nav class="social-sections" aria-label="Social sections" style="--social-section-index:${socialViews.findIndex(([id])=>id===socialView)}">${socialViews.map(([value,title])=>b('groups-section',`<span>${title}</span>`,'social-section',`data-view="${value}" data-title="${title}" data-social-section aria-current="${socialView===value?'page':'false'}"`)).join('')}<span class="social-section-underline" aria-hidden="true"></span></nav></div><div class="header-actions">${ic('profile-open','profile','Profile')}${ic('settings','settings','Settings')}</div></header>`;
}
// One underline survives header replacement through geometry/timing state.
// Only an explicit section change starts motion; ordinary refreshes continue it.
let underlineMotion=null,underlineFrame=0,underlineOrigin=null,underlineNav=null,underlineObserver=null;
function captureSocialUnderline(view){
 underlineOrigin=null;
 const nav=document.querySelector('#app>.screen .social-sections'),line=nav?.querySelector('.social-section-underline');
 if(!line||view===socialView)return;
 const box=nav.getBoundingClientRect(),bar=line.getBoundingClientRect();
 underlineOrigin={left:bar.left-box.left,right:bar.right-box.left,width:box.width};
}
function syncSocialUnderline(){
 cancelAnimationFrame(underlineFrame);underlineFrame=0;
 const nav=document.querySelector('#app>.screen .social-sections'),line=nav?.querySelector('.social-section-underline'),selected=nav?.querySelector('[aria-current=page]');
 if(nav!==underlineNav){underlineObserver?.disconnect();underlineNav=nav;underlineObserver=null;if(nav&&typeof ResizeObserver!=='undefined'){underlineObserver=new ResizeObserver(()=>syncSocialUnderline());underlineObserver.observe(nav);}}
 if(!line||!selected){underlineMotion=null;underlineOrigin=null;return;}
 const box=nav.getBoundingClientRect(),target=selected.getBoundingClientRect().left-box.left,view=selected.dataset.view;
 if(underlineOrigin){
  if(Math.abs(underlineOrigin.width-box.width)<1)underlineMotion={...underlineOrigin,currentLeft:underlineOrigin.left,currentRight:underlineOrigin.right,target,view,start:performance.now()};
  else underlineMotion=null;
  underlineOrigin=null;
 }
 if(underlineMotion&&(underlineMotion.view!==view||Math.abs(underlineMotion.width-box.width)>=1||Math.abs(underlineMotion.target-target)>=1))underlineMotion=null;
 const paint=(left,right)=>{line.style.left=left+'px';line.style.width=Math.max(3,right-left)+'px';if(underlineMotion){underlineMotion.currentLeft=left;underlineMotion.currentRight=right;}};
 function tick(now){
  underlineFrame=0;
  if(!line.isConnected){underlineMotion=null;return;}
  const motion=underlineMotion,t=motion?Math.min(1,Math.max(0,(now-motion.start)/280)):1;
  if(t===1||window.WorkoutMotion?.reduced()){paint(target,target+24);underlineMotion=null;return;}
  const leading=1-(1-t)**3,trailing=t*t*(3-2*t),rightward=target+12>=(motion.left+motion.right)/2;
  paint(motion.left+(target-motion.left)*(rightward?trailing:leading),motion.right+(target+24-motion.right)*(rightward?leading:trailing));
  underlineFrame=requestAnimationFrame(tick);
 }
 // Restore the last painted frame before scheduling the next frame. A refresh
 // must not jump ahead simply because rebuilding the page took some time.
 if(underlineMotion&&!window.WorkoutMotion?.reduced()&&performance.now()-underlineMotion.start<280){paint(underlineMotion.currentLeft,underlineMotion.currentRight);underlineFrame=requestAnimationFrame(tick);}
 else tick(performance.now());
}
window.addEventListener('resize',syncSocialUnderline,{passive:true});
document.fonts?.ready.then(syncSocialUnderline);
// Only explicit Social section changes fade. The outgoing picture is inert,
// clipped below the stationary header, and never participates in navigation.
// Matched overlapping curves avoid the empty dark frame between sections.
const socialContentDuration=180;
let socialContentMotion=null,socialContentPending=null;
const socialContentNode=()=>document.querySelector('#app>.screen>.groups-page');
function cancelSocialContent(){
 socialContentPending=null;
 const motion=socialContentMotion;socialContentMotion=null;if(!motion)return;
 clearTimeout(motion.unlock);motion.incomingAnimation?.cancel();motion.outgoingAnimation?.cancel();
 if(motion.incoming)motion.incoming.inert=motion.wasInert;
 motion.layer?.remove();
}
function captureSocialContent(view){
 if(view===socialView||!socialViews.some(([id])=>id===view))return;
 const header=document.querySelector('#app>.screen>.social-header'),current=socialContentNode();
 if(!header||!current||window.WorkoutMotion?.reduced()||window.WorkoutMotion?.tabBusy()){cancelSocialContent();return;}
 const prior=socialContentMotion,out=prior?.outgoing?.isConnected?prior.outgoing:null;
 const opacity=node=>node?Number(getComputedStyle(node).opacity):0;
 const source=out&&opacity(out)>opacity(current)?out:current,alpha=opacity(source),box=source.getBoundingClientRect(),first=source.firstElementChild?.getBoundingClientRect();
 const snapshot=source.cloneNode(true),top=header.getBoundingClientRect().bottom,bottom=document.querySelector('#app>.bottom-nav')?.getBoundingClientRect().top||innerHeight;
 for(const node of [snapshot,...snapshot.querySelectorAll('[id]')])node.removeAttribute('id');
 snapshot.inert=true;snapshot.setAttribute('aria-hidden','true');
 cancelSocialContent();
 socialContentPending={view,snapshot,alpha,box,first,top,bottom,width:innerWidth};
}
function bindSocialContent(motion,node){
 const elapsed=performance.now()-motion.start;
 if(elapsed>=socialContentDuration){cancelSocialContent();return;}
 if(motion.incoming)motion.incoming.inert=motion.wasInert;
 motion.incomingAnimation?.cancel();motion.incoming=node;motion.wasInert=node.inert;
 node.inert=elapsed<motion.unlockAt||motion.wasInert;
 const animation=node.animate([{opacity:0},{opacity:1}],{duration:socialContentDuration,easing:'ease-in-out',fill:'both'});
 animation.currentTime=elapsed;motion.incomingAnimation=animation;
 clearTimeout(motion.unlock);motion.unlock=setTimeout(()=>{if(socialContentMotion===motion&&motion.incoming===node)node.inert=motion.wasInert;},Math.max(0,motion.unlockAt-elapsed));
 animation.finished.then(()=>{if(socialContentMotion===motion&&motion.incomingAnimation===animation)cancelSocialContent();},()=>{});
}
function syncSocialContent(){
 const node=socialContentNode(),header=document.querySelector('#app>.screen>.social-header');
 if(!node||!header||window.WorkoutMotion?.reduced()||typeof node.animate!=='function'){cancelSocialContent();return;}
 const pending=socialContentPending;
 if(pending){
  socialContentPending=null;
  if(pending.view!==socialView||pending.width!==innerWidth){cancelSocialContent();return;}
  const layer=document.createElement('div');layer.className='social-content-fade';layer.inert=true;layer.setAttribute('aria-hidden','true');
  Object.assign(layer.style,{left:pending.box.left+'px',top:pending.top+'px',width:pending.box.width+'px',height:Math.max(0,pending.bottom-pending.top)+'px'});
  const outgoing=pending.snapshot;
  Object.assign(outgoing.style,{position:'absolute',left:'0px',top:(pending.box.top-pending.top)+'px',width:pending.box.width+'px',maxWidth:'none',margin:'0',opacity:String(pending.alpha)});
  layer.append(outgoing);document.body.append(layer);
  // Absolute positioning changes margin collapse; preserve the visible content anchor.
  if(pending.first&&outgoing.firstElementChild)outgoing.style.top=(parseFloat(outgoing.style.top)+pending.first.top-outgoing.firstElementChild.getBoundingClientRect().top)+'px';
  const motion={view:socialView,start:performance.now(),unlockAt:socialContentDuration/2,layer,outgoing,incoming:null,wasInert:false};socialContentMotion=motion;
  motion.outgoingAnimation=outgoing.animate([{opacity:pending.alpha},{opacity:0}],{duration:socialContentDuration,easing:'ease-in-out',fill:'both'});
  motion.outgoingAnimation.finished.then(()=>{if(socialContentMotion===motion)layer.remove();},()=>{});
  bindSocialContent(motion,node);
 }else if(socialContentMotion){
  if(socialContentMotion.view!==socialView)cancelSocialContent();
  else if(socialContentMotion.incoming!==node)bindSocialContent(socialContentMotion,node);
 }
}
window.addEventListener('resize',cancelSocialContent,{passive:true});
window.addEventListener('scroll',()=>{if(socialContentMotion&&scrollY!==0)cancelSocialContent();},{passive:true});
window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change',()=>{if(window.WorkoutMotion?.reduced())cancelSocialContent();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelSocialContent();});

function pageKey(){return [socialView,groupId,archived].join(':');}
function swipeState(){return {view:socialView,views:socialViews.map(([id])=>id),root:!groupId};}
function previewView(view,renderPage){
 const saved={socialView,groupId,archived,descriptionExpanded,previewing};
 try{socialView=view;groupId=null;archived=false;previewing=true;return renderPage();}
 finally{({socialView,groupId,archived,descriptionExpanded,previewing}=saved);}
}
function setSocialView(view,{resetSearch=false}={}){if(view==='activity'&&socialView!=='activity')window.WorkoutActivityFeed.reset();if(resetSearch)friendsQuery='';socialView=socialViews.some(([id])=>id===view)?view:'activity';localStorage.setItem('workout.social.view',socialView);groupId=null;archived=false;resetDescription();}
function avatar(person){return A.markup(C.display(person),'friend-avatar');}
function personFor(id){return id===data().actorId?{...window.WorkoutProfile.read(),id,name:ownName()}:C.display(D.people(data()).find(p=>p.id===id)||{id,name:name(id)});}
function personName(id,label=name(id)){return `<span class="person-name-status"><span class="person-display-name">${esc(label)}</span>${window.WorkoutFriendPresence.badge(id)}</span>`;}
function authorButton(id,cls='group-author'){return b(id===data().actorId?'profile-open':'groups-person',`${A.markup(personFor(id))}<strong>${personName(id)}</strong>`,cls,`${attr(id)} ${id===data().actorId?'':'aria-haspopup="dialog"'} title="View ${esc(name(id))}'s profile"`);}
function relativeStamp(value){const minutes=Math.max(0,Math.floor((Date.now()-Date.parse(value))/60000));return minutes<1?'Just now':minutes<60?`${minutes}m`:minutes<1440?`${Math.floor(minutes/60)}h`:minutes<10080?`${Math.floor(minutes/1440)}d`:new Date(value).toLocaleDateString(undefined,{day:'numeric',month:'short'});}
function friendRow(person,add=false){return `<div class="friend-row">${b('groups-person',`${avatar(person)}<span class="friend-identity"><strong>${personName(person.id,person.name)}</strong>${person.demo?'<small>Demo · Fictional profile</small>':''}</span>${api.icon('chevron')}`,'friend-open',attr(person.id)+' aria-haspopup="dialog"')}${add?b('groups-friend-add','Add','text-button friend-add',`${attr(person.id)} aria-label="Add ${esc(person.name)} to friends"`):''}</div>`;}
const friendLetters='ABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('');
function contactRow(person,recipient){
 const s=data(),groups=s.groups.filter(g=>!g.archived&&D.membership(s,g.id,person.id)),shared=groups.length?groups[0].title+(groups.length>1?` +${groups.length-1}`:''):'No active shared groups';
 const identity=`<span class="contact-status-avatar">${avatar(person)}${window.WorkoutFriendPresence.badge(person.id,true)}</span><span class="friend-identity"><strong class="person-display-name">${esc(person.name)}</strong><small>${person.localPreview?'Local preview · ':person.demo?'Demo · ':''}${esc(shared)}</small></span>`;
 if(recipient)return `<div class="friend-row">${window.WorkoutSharing.messageButton(person,identity)}</div>`;
 return `<div class="friend-row">${b('groups-person',identity,'friend-open',`${attr(person.id)} data-contact="true" aria-haspopup="dialog"`)}</div>`;
}
function contactsMarkup(directory,recipient=false){
 const prefix=recipient?'recipient-letter-':'friends-letter-';
 const letters=new Set(directory.sections.map(v=>v.letter));
 const indexed=directory.count>=24&&letters.size>1;
 return `<div class="friends-directory-layout${directory.count?'':' is-empty'}"><div class="friends-list friends-contacts${directory.count?' social-surface':''}">${!directory.count?`<div class="friends-empty-copy social-surface"><p>${directory.total?'No friends found':'No friends yet'}</p><span>${directory.total?'Try another name.':'Added friends will appear here.'}</span></div>`:''}${directory.sections.map(section=>`<section class="friend-letter-section" aria-labelledby="${prefix}${section.letter==='#'?'other':section.letter}"><h3 class="friend-letter-heading" id="${prefix}${section.letter==='#'?'other':section.letter}" tabindex="-1">${section.letter}</h3><div class="friend-contact-group">${section.people.map(person=>contactRow(person,recipient)).join('')}</div></section>`).join('')}</div>${indexed?`<nav class="friends-letter-index" data-friends-index data-page-swipe="ignore" aria-label="Friends alphabet index">${friendLetters.map(letter=>letters.has(letter)?b('groups-friends-letter',letter,'',`data-letter="${letter}" aria-label="Jump to ${letter==='#'?'other names':letter}"`):`<span data-letter="${letter}" aria-hidden="true">${letter}</span>`).join('')}</nav>` : ''}</div>`;
}
function activityContexts(post){
 const entries=post.kind==='workout'&&post.snapshot?.sessionId?data().posts.filter(p=>p.kind==='workout'&&p.authorId===post.authorId&&p.snapshot?.sessionId===post.snapshot?.sessionId&&D.canViewPost(data(),p)&&(!p.groupId||!data().feedHiddenGroups.includes(p.groupId))):[post];
 return `<div class="activity-contexts">${entries.map(p=>{const g=data().groups.find(g=>g.id===p.groupId);return b('groups-post-open',esc(g?`${g.demo?'Demo · ':''}in ${g.title}`:'Friends'),'activity-context',`${attr(p.id)} aria-label="Open ${esc(g?.title||'Friends')} conversation"`);}).join('<span aria-hidden="true">·</span>')}</div>`;
}
function postActions(post,detail=false){
 const celebrated=post.kind==='achievement',reaction=celebrated?'Celebrate':'Encourage',reactionCount=post.reactions.length,replyCount=post.replies.length;
 const reactionLabel=`${reaction} · ${reactionCount} ${celebrated?'celebration':'encouragement'}${reactionCount===1?'':'s'}`,replyLabel=`Comment · ${replyCount} comment${replyCount===1?'':'s'}`;
 return `<footer class="group-post-actions">${b('groups-react',`${api.icon('check')}<span>${reactionCount}</span>`,'',`${attr(post.id)} aria-label="${reactionLabel}" aria-pressed="${post.reactions.includes(data().actorId)}"`)}${detail?'':b('groups-post-open',`${api.icon('chat')}<span>${replyCount}</span>`,'',`${attr(post.id)} aria-label="${replyLabel}"`)}</footer>`;
}
// Older shared records identify the lift and result but can omit the set position.
function workoutRecords(post){
 const exercises=post.snapshot.exercises;
 const byExercise=exercises.map(()=>[]);
 for(const record of post.includeRecords===false?[]:post.snapshot.records||[]){
  const matches=[];
  exercises.forEach((exercise,i)=>{
   if(record.exerciseId?exercise.exerciseId!==record.exerciseId:exercise.name!==record.name)return;
   exercise.sets.forEach((set,j)=>{if(set.weight===record.weight&&set.reps===record.reps)matches.push([i,j]);});
  });
  const exact=matches.find(([i,j])=>i===record.exerciseIndex&&j===record.setIndex);
  if(exact)byExercise[exact[0]].push({record,setIndex:exact[1]});
  else if(matches.length&&matches.every(([i])=>i===matches[0][0]))byExercise[matches[0][0]].push({record,setIndex:matches.length===1?matches[0][1]:null});
 }
 return byExercise;
}
function loadRecord(record){
 return `<span class="activity-record">${api.icon('trophy')} Load PR · ${esc(T.format(record.weight,'weight'))} ${esc(T.unit('weight'))} × ${esc(record.reps)}</span>`;
}
function exerciseInitials(name){
 const base=name.replace(/\([^)]*\)/g,' ').trim()||name;
 const words=base.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu)||[];
 return words.slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase()||'·';
}
function workoutOverview(post){
 const exercises=post.snapshot.exercises,more=exercises.length-3;
 const rows=exercises.slice(0,3).map(exercise=>{
  const count=exercise.sets.length;
  return `<span class="activity-exercise"><span class="activity-exercise-tile" aria-hidden="true">${esc(exerciseInitials(exercise.name))}</span><span><small>${count} ${count===1?'set':'sets'}</small> ${esc(exercise.name)}</span></span>`;
 }).join('');
 return b('groups-friend-activity',`<span class="friend-activity-exercises">${rows}</span>${more>0?`<span class="activity-detail-link">+${more} more ${more===1?'exercise':'exercises'}</span>`:''}`,'friend-activity-open',`${attr(post.id)} aria-label="Open ${esc(post.title)} workout details"`);
}
function sharedVolume(w){
 return w.exercises.reduce((total,e)=>total+e.sets.reduce((sum,set)=>sum+(set.weight||0)*(set.reps||0),0),0);
}
function postStats(post){
 const w=post.snapshot,minutes=w.minutes;
 const time=Number.isFinite(minutes)?(minutes>=60?`${Math.floor(minutes/60)}h${minutes%60?' '+minutes%60+'m':''}`:`${minutes} min`):null;
 const volume=sharedVolume(w);
 const metrics=[['Time','history',time],['Volume','dumbbell',T.format(volume,'weight')+' '+T.unit('weight')],['Records','trophy',post.includeRecords===false?null:w.records.length],['Avg BPM','heart',post.averageBpm]];
 return `<dl class="activity-stats">${metrics.map(([label,icon,value])=>`<div><dt>${esc(label)}</dt><dd>${api.icon(icon)}<span>${value==null?'<span aria-hidden="true">—</span><span class="sr-only">Not shared</span>':esc(value)}</span></dd></div>`).join('')}</dl>`;
}
function workoutMedia(post){
 const photo=postPhoto(post),overview=workoutOverview(post);
 return photo?`<div class="activity-pages" data-page-swipe="ignore" role="region" aria-label="Workout photo and overview"><div>${overview}</div><div>${photo}</div></div><nav class="activity-page-controls" aria-label="Workout pages">${['Workout overview','Photo'].map((label,i)=>b('groups-workout-page','<span class="sr-only">'+label+'</span>','text-button',`data-page="${i}" title="${label}" aria-pressed="${i===0}"`)).join('')}</nav>`:overview;
}
function activityCard(post){
 if(post.kind==='joint'){
  const [a,b]=post.participants,names=esc(a.name)+' &amp; '+esc(b.name);
  const initials=post.participants.map(person=>'<i>'+esc(Array.from(person.name.trim())[0]||'•')+'</i>').join('');
  return `<article data-joint-post class="friend-activity-card social-surface activity-workout" data-activity="${esc(post.id)}" data-activity-key="${esc(window.WorkoutActivityFeed.key(post))}"><header><span data-joint-avatars aria-hidden="true">${initials}</span><strong>${names}</strong><time datetime="${esc(post.createdAt)}">${esc(relativeStamp(post.createdAt))}</time></header><h3>${names} completed a workout.</h3><p>Partner workout</p>${post.participants.map(p=>`<div data-joint-minutes><strong>${esc(p.name)}</strong><span>${p.minutes} min</span></div>`).join('')}<small>${api.icon('check')} Shared by both participants</small></article>`;
 }
 const time=D.activityTime(post),relative=relativeStamp(time);
 const description=[post.body,post.highlight].filter(Boolean).join('\n');
 const caption=description?`<details class="activity-description"><summary><span class="activity-caption">${esc(description)}</span><span class="activity-more">See more</span><span class="activity-less">See less</span></summary></details>`:'';

 return `<article class="friend-activity-card social-surface activity-workout" data-activity="${esc(post.id)}" data-activity-key="${esc(window.WorkoutActivityFeed.key(post))}">
  <header>${authorButton(post.authorId,'friend-activity-author')}<time title="${esc(stamp(time))}" datetime="${esc(time)}">${esc(/^\d+[mhd]$/.test(relative)?relative+' ago':relative)}</time>${post.authorId===data().actorId?ic('groups-post-options','more','Post options',attr(post.id)):''}</header>
  <h3>${esc(post.title)}</h3>${caption}${postStats(post)}<div class="activity-media">${workoutMedia(post)}</div>${postActions(post)}</article>`;
}
function postPhoto(p){return D.photo(p.photo)?`<img class="activity-photo" src="${esc(p.photo)}" alt="Photo attached to ${esc(p.title)}" loading="lazy" decoding="async">`:'';}
function socialEmpty(icon,title,description,actions){
 return `<section class="social-empty-card social-surface"><span aria-hidden="true">${api.icon(icon)}</span><h2>${esc(title)}</h2><p>${esc(description)}</p>${actions}</section>`;
}
function renderActivity(){
 const posts=[...D.activityFeed(data(),data().posts.length),...window.WorkoutTogether.posts()].sort((a,b)=>Date.parse(D.activityTime(b))-Date.parse(D.activityTime(a))),v=window.WorkoutActivityFeed[previewing?'preview':'view'](posts);
 const catchup=`<div class="activity-caught-up" role="status"><strong data-catchup-title>Continue catching up</strong><p data-catchup-detail hidden></p>${b('groups-activity-unread','Return to unseen activity','text-button','hidden')}</div>`;
 if(!posts.length)return `<section class="groups-page activity-page" aria-label="Activity"><div class="activity-empty">${socialEmpty('history','No shared workouts yet','Workouts your friends and groups share will appear here.',b('groups-find-friends','Add friends','primary')+b('groups-section','View groups','text-button','data-view="groups"'))}</div>${window.WorkoutSubscriptions.feature('social')}<p class="groups-private">${S.connected?.()?'Posts and replies are visible to the audience selected by the author.':'Solo posts and comments stay on this device. Connected partner posts are shared with their audience.'}</p></section>`;
 return `<section class="groups-page activity-page" aria-label="Activity">${b('groups-activity-new','New posts','primary activity-new-posts','hidden')}<div class="activity-feed" aria-label="New activity">${v.shown.map(activityCard).join('')}</div>${v.hasMore?b('groups-activity-more','Show more new activity','secondary full'):''}${posts.length?catchup:''}${v.history.length?`<div class="activity-feed activity-history" aria-label="Older activity">${v.history.map(activityCard).join('')}</div>`:''}${v.hasOlder?b('groups-activity-older','Show more older activity','secondary full'):''}${window.WorkoutSubscriptions.feature('social')}<p class="groups-private">${S.connected?.()?'Posts and replies are visible to the audience selected by the author.':'Solo posts and comments stay on this device. Connected partner posts are shared with their audience.'}</p></section>`;
}
function feedSettings(){
 const s=data(),groups=s.groups.filter(g=>!g.archived&&D.membership(s,g.id));
 return `<div class="settings-group"><label class="setting-toggle"><span>Automatically post workouts to Friends<small>Future workouts only. Choose Only me when finishing any session.</small></span><span class="core-switch"><input type="checkbox" role="switch" data-friends-auto aria-label="Automatically post workouts to Friends" ${finishFriends(s)?'checked':''}><span class="core-switch-track" aria-hidden="true"></span></span></label></div><p class="sheet-note">${S.connected?.()?'Friends posts are visible to your mutual connections.':'Posts stay in this device’s social preview.'} Your private workout notes are never included.</p><h3>Groups in Activity</h3>${groups.length?groups.map(groupFeedToggle).join(''):'<p class="sheet-note">Join or create a group to include its shared workouts here.</p>'}`;
}
function groupFeedToggle(g){return `<label class="setting-toggle"><span>${esc(g.title)}<small>Show shared workouts in Activity.</small></span><span class="core-switch"><input type="checkbox" role="switch" data-group-feed="${esc(g.id)}" aria-label="Show ${esc(g.title)} in Activity" ${data().feedHiddenGroups.includes(g.id)?'':'checked'}><span class="core-switch-track" aria-hidden="true"></span></span></label>`;}
function workoutPostEditor(m){
 const s=data(),workout=sessions().find(v=>v.id===m.id&&v.status==='completed');
 if(!workout)return api.sheet('Workout unavailable',empty('Choose a completed workout from History'));
 const saved=D.workoutSharing(s,m.id),draft=m.draft||{...saved,groupIds:m.groupId?[...new Set([...saved.groupIds,m.groupId])]:saved.groupIds},groups=s.groups.filter(g=>!g.archived&&!g.demo&&D.membership(s,g.id)),records=D.snapshot(workout,sessions()).records;
 return api.sheet('Workout post',`<p><strong>${esc(workout.name)}</strong></p><form id="groups-share-form" ${attr(m.id)}><fieldset class="workout-post-audience"><legend>Audience</legend><label class="setting-toggle"><span>Friends</span><input type="checkbox" name="friends" ${draft.friends?'checked':''}></label>${groups.map(g=>`<label class="setting-toggle"><span>${esc(g.title)}</span><input type="checkbox" name="group" value="${esc(g.id)}" ${draft.groupIds.includes(g.id)?'checked':''}></label>`).join('')}<p class="sheet-note" data-workout-audience-note>${draft.friends||draft.groupIds.length?'Each selected audience has its own conversation. You can manage this post from History.':'Only me · This workout will not appear in Activity or groups.'}</p></fieldset><p class="sheet-note">${S.connected?.()?'Selected friends or group members can see the post, photo and comments.':'Local preview · Posts, photos and comments stay on this device.'} Completed working sets are included; private workout notes and equipment setup details are excluded.</p><label class="field">Caption (optional)<textarea name="body" maxlength="4000" rows="3" placeholder="How did it go?">${esc(draft.body)}</textarea></label><label class="field">Average BPM (optional)<input type="number" name="averageBpm" min="1" max="999" step="1" inputmode="numeric" value="${esc(draft.averageBpm??'')}"></label><label class="field">Something worth noting (optional)<input name="highlight" maxlength="240" value="${esc(draft.highlight)}" placeholder="First session back, stronger technique…"></label>${records.length?`<label class="setting-toggle"><span>Include ${records.length===1?'load PR':'load PRs'}<small>${records.map(r=>esc(`${r.name} · ${T.format(r.weight,'weight')} ${T.unit('weight')} × ${r.reps}`)).join('<br>')}</small></span><input type="checkbox" name="records" ${draft.includeRecords?'checked':''}></label>`:'<input type="hidden" name="records" value="on">'}<div class="workout-photo-editor">${draft.photo?`<img src="${esc(draft.photo)}" class="activity-photo" alt="Workout photo preview">${b('groups-photo-remove','Remove photo')}`:''}<label class="secondary full group-import">${draft.photo?'Replace photo':'Add a photo (optional)'}<input type="file" accept="image/jpeg,image/png,image/webp" data-workout-photo></label><p class="sheet-note">JPEG, PNG or WebP, up to 10 MB.</p><p class="sheet-note" data-photo-status role="status"></p></div><button type="submit" class="primary full">Save post & audience</button></form>`,'',true);
}
function saveWorkoutDraft(){const m=api.getModal(),f=document.querySelector('#groups-share-form');if(m?.type!=='groups-share'||!f)return;const v=new FormData(f);m.draft={friends:v.has('friends'),groupIds:v.getAll('group'),body:v.get('body')||'',highlight:v.get('highlight')||'',averageBpm:v.get('averageBpm'),includeRecords:v.has('records'),photo:m.draft?.photo??D.workoutSharing(data(),m.id).photo};}
async function readWorkoutPhoto(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error('Choose a JPEG, PNG or WebP image up to 10 MB.');
 const url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('This image could not be read. Try another photo.'));reader.readAsDataURL(file);}),img=new Image();img.src=url;await img.decode();if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>60000000)throw Error('Choose a smaller image.');const canvas=document.createElement('canvas'),scale=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);for(const quality of [.82,.65,.45,.3]){const encoded=canvas.toDataURL('image/jpeg',quality);if(D.photo(encoded))return encoded;}throw Error('This photo is too detailed. Try a smaller image.');
}
function finishAudience(session){
 const s=data();if(!enabled()||!s)return '';
 const groups=s.groups.filter(g=>g.autoSince&&!g.archived&&!g.demo&&D.membership(s,g.id));
 const friends=finishFriends(s);
 const auto=groups.length?[...(friends?['Friends']:[]),...groups.map(g=>g.title)]:[];
 const prior=s.workoutAudiences.find(v=>v.sessionId===session.id);
 const choice=prior&&!prior.friends&&!prior.groupIds.length?'private':auto.length?'default':friends?'friends':'private';
 return `<label class="field">Visible to<select name="social_audience">
  ${auto.length?`<option value="default" ${choice==='default'?'selected':''}>${esc(auto.join(', '))}</option>`:''}
  <option value="friends" ${choice==='friends'?'selected':''}>Friends</option>
  <option value="private" ${choice==='private'?'selected':''}>Only me</option>
 </select></label>`;
}
async function prepareFinish(session,choice){
 const s=data();if(!s)return;
 const automatic=choice==='default'&&enabled();
 const groupIds=automatic?s.groups.filter(g=>g.autoSince&&!g.archived&&!g.demo&&D.membership(s,g.id)).map(g=>g.id):[];
 const friends=enabled()&&(choice==='friends'||automatic&&finishFriends(s));
 await run('workout-audience',{sessionId:session.id,friends,groupIds});
}
function directoryControls(directory,query,recipient=false){
 return `<label class="friends-contact-search">${api.icon('search')}<input type="search" aria-label="Search friends" placeholder="Search friends" data-friends-search data-focus="${recipient?'recipient':'friends'}-search" value="${esc(query)}" autocomplete="off" autocapitalize="none" spellcheck="false"></label><div class="friends-directory-results">${contactsMarkup(directory,recipient)}</div><p class="visually-hidden" data-friends-search-status role="status">${directory.count} friends</p>`;
}
function recipientPicker(query=''){
 const directory=window.WorkoutSharing.recipientDirectory(query);
 return `<section class="friends-directory" data-recipients aria-label="Choose a friend">${directoryControls(directory,query,true)}</section>`;
}
function renderFriends(){
 const directory=D.friendDirectory(data(),friendsQuery);
 if(!directory.total)return `<section class="groups-page friends-page" aria-label="Friends list"><div class="friends-directory">${socialEmpty('profile','No friends yet','Add a friend to see when they’re training.',b('groups-find-friends','Add friends','primary'))}</div><div class="friends-sharing-action">${window.WorkoutFriendPresence.link()}</div><p class="groups-private friends-local-note">${S.connected?.()?'Connected friends · Activity updates online':'Contacts saved on this device · Connected activity updates online'}</p></section>`;
 return `<section class="groups-page friends-page" aria-label="Friends list"><div data-working-now>${window.WorkoutSharing.now()}</div><section class="friends-directory" aria-labelledby="friends-contacts-title"><div class="groups-heading"><h2 id="friends-contacts-title">All friends <span class="friends-contact-count" aria-live="polite">${directory.total}</span></h2>${ic('groups-find-friends','plus','Add friends')}</div>${directoryControls(directory,friendsQuery)}</section><div class="friends-sharing-action">${window.WorkoutFriendPresence.link()}</div><p class="groups-private friends-local-note">${S.connected?.()?'Connected friends · Activity updates online':'Contacts saved on this device · Connected activity updates online'}</p></section>`;
}
function jumpToFriends(letter,focus=true){
 const recipient=api.getModal()?.type==='share-recipients';
 const el=document.getElementById((recipient?'recipient-letter-':'friends-letter-')+(letter==='#'?'other':letter));
 if(!el)return;
 const scroller=el.closest('.sheet-content'),sectionTop=el.parentElement.getBoundingClientRect().top;
 if(scroller)scroller.scrollTop+=sectionTop-scroller.getBoundingClientRect().top;
 else{
  const bar=document.querySelector('.social-header'),top=(bar?.getBoundingClientRect().height||60)+(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top'))||0);
  window.scrollTo({top:window.scrollY+sectionTop-top,behavior:'instant'});
 }
 if(focus)el.focus({preventScroll:true});
}
document.addEventListener('input',event=>{
 if(event.target.matches('#groups-reply-form textarea')&&api.getModal()?.type==='groups-post')api.getModal().replyDraft=event.target.value;
});
document.addEventListener('input',event=>{
 if(!event.target.matches('[data-friends-search]'))return;
 const root=event.target.closest('.friends-directory'),recipient=root.hasAttribute('data-recipients'),query=event.target.value;
 if(recipient)api.getModal().query=query;
 else friendsQuery=query;
 const directory=recipient?window.WorkoutSharing.recipientDirectory(query):D.friendDirectory(data(),query);
 root.querySelector('.friends-directory-results').innerHTML=contactsMarkup(directory,recipient);
 root.querySelector('[data-friends-search-status]').textContent=`${directory.count} friend${directory.count===1?'':'s'} found`;
});
document.addEventListener('keydown',event=>{
 if(event.target.matches('[data-action=groups-friends-letter]')&&['ArrowUp','ArrowDown','Home','End'].includes(event.key)){event.preventDefault();const buttons=[...event.target.closest('nav').querySelectorAll('button')],i=buttons.indexOf(event.target),next=buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:Math.max(0,Math.min(buttons.length-1,i+(event.key==='ArrowUp'?-1:1)))];next.focus({preventScroll:true});jumpToFriends(next.dataset.letter,false);}
});
// The narrow alphabet rail is one draggable touch target; keyboard users get named buttons.
let indexGesture=null;
function scrubFriendsIndex(event){const nav=indexGesture?.nav;if(!nav)return;const box=indexGesture.box,slot=Math.max(0,Math.min(26,Math.floor((event.clientY-box.top)/box.height*27))),available=[...nav.querySelectorAll('button')],target=available.find(b=>friendLetters.indexOf(b.dataset.letter)>=slot)||available.at(-1);if(target)jumpToFriends(target.dataset.letter,false);}
document.addEventListener('pointerdown',event=>{const nav=event.target.closest?.('[data-friends-index]');if(!nav||event.button!==0||!nav.querySelector('button'))return;event.preventDefault();event.target.closest('button')?.focus({preventScroll:true});indexGesture={nav,id:event.pointerId,box:nav.getBoundingClientRect()};nav.setPointerCapture(event.pointerId);scrubFriendsIndex(event);});
document.addEventListener('pointermove',event=>{if(indexGesture?.id===event.pointerId){event.preventDefault();scrubFriendsIndex(event);}});
for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,event=>{if(indexGesture?.id===event.pointerId)indexGesture=null;});
// Keep the section order stable; arrow keys move focus, Enter/Space opens the section.
 document.addEventListener('keydown',event=>{
  const button=event.target.closest?.('[data-social-section]');
  if(!button||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();
  const buttons=[...button.closest('nav').querySelectorAll('[data-social-section]')],i=buttons.indexOf(button);
  const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(i+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
  buttons[next]?.focus({preventScroll:true});
 });
document.addEventListener('error',event=>{if(event.target.matches?.('.person-avatar img'))event.target.remove();},true);

function resetDescription(){descriptionExpanded=false;}
function resetProfileGoals(){profileGoalsExpanded=false;}
const goalPriority=value=>({primary:'Primary',normal:'Standard',supporting:'Supporting'})[value||'normal']||'Standard';
const ownGoals=()=>D.ownGoals(data(),sessions());
const goalSelection=()=>{const ids=window.WorkoutPreferences.get().dashboard.widgetSettings.goals?.ids;return Array.isArray(ids)?[...new Set(ids.filter(id=>typeof id==='string'))]:null;};
const directionNames={strength:'Improve strength',muscle:'Build muscle',fitness:'Stay fit'};
const chartViews=new Map();
const focusSettings=()=>window.WorkoutPreferences.get().dashboard.widgetSettings.goalFocus||{};
function dashboardFocus(){return window.WorkoutPreferences.get().coreGoals?D.focusGoal(data(),sessions(),focusSettings()):null;}
function saveFocus(id,presetId,collapsed=false){return window.WorkoutPreferences.saveDashboardWidgetSettings('goalFocus',{id:id||null,collapsed},presetId);}
function focusPresetCurrent(m){if(m?.presetId&&m.presetId!==window.WorkoutPreferences.get().dashboard.activePresetId){api.toast('The dashboard preset changed. Reopen the goal menu.');return false;}return true;}
function goalBar(){
 if(!window.WorkoutPreferences.get().coreGoals)return '';
 const selected=dashboardFocus(),title=selected?.goal.title||'No goal focus';
 return `<div class="goal-focus-bar" aria-label="Selected goal">${b('groups-goal-picker',`${api.icon('trophy')}<span><small>${selected?'Current goal':'Choose a goal'}</small><strong>${esc(title)}</strong></span>${api.icon('chevron')}`,'goal-focus-select',`aria-label="${esc(title)}, switch goal" aria-haspopup="dialog"`)}${selected?ic('groups-goal-open','more','Goal details',attr(selected.goal.id)):ic('groups-goal-workspace','trophy','Goals')}</div>`;
}
function goalPicker(){
 const selected=dashboardFocus()?.goal.id,goals=ownGoals().filter(e=>!e.goal.archived);
 return api.sheet('Choose your focus',`<div class="goal-picker-list">${b('groups-goal-select',`<span><strong>No goal focus</strong><small>Show your dashboard without a selected goal</small></span>${!selected?api.icon('check'):''}`,'goal-picker-row',`aria-pressed="${!selected}"`)}${goals.map(e=>b('groups-goal-select',`<span><strong>${esc(e.goal.title)}</strong><small>${e.goal.kind==='direction'?'Ongoing direction':e.met?'Achieved':'In progress'} · ${goalPriority(e.goal.priority)}</small></span>${selected===e.goal.id?api.icon('check'):''}`,'goal-picker-row',`${attr(e.goal.id)} aria-pressed="${selected===e.goal.id}"`)).join('')}</div><div class="goal-picker-actions">${b('groups-goal-workspace','Goals','primary full')}</div>`);
}
const exerciseName=e=>window.WorkoutExerciseIdentity?.displayName(e)||e?.name||'';
function goalExerciseChoice(draft){const exercise=api.getData().exercises.find(e=>e.id===draft.exerciseId);return `<div class="exercise-choice-field"><span>Exercise</span>${b('groups-goal-choose-exercise',`<span>${esc(exerciseName(exercise)||(draft.exerciseId?'Exercise unavailable':'Choose an exercise'))}</span><span aria-hidden="true">⌄</span>`,'focus-lift-select','aria-label="Choose exercise" aria-haspopup="dialog"')}<input type="hidden" name="exerciseId" value="${esc(draft.exerciseId||'')}"></div>`;}
function directionFields(draft){
 const exercises=api.getData().exercises.filter(e=>!e.archived||e.id===draft.exerciseId),missing=draft.exerciseId&&!exercises.some(e=>e.id===draft.exerciseId);
 return `<label class="field">I want to<select name="intent" data-goal-intent>${Object.entries(directionNames).map(([id,label])=>`<option value="${id}" ${draft.intent===id?'selected':''}>${label}</option>`).join('')}</select></label>${draft.intent==='strength'?`${goalExerciseChoice(draft)}`:''}`;
}
function goalStarter(m){
 const draft=m.draft||{intent:'strength'};
 return api.sheet('Add a goal',`${draft.exerciseId?'':benchGoalExample()}<form id="groups-goal-start-form">${directionFields(draft)}${goalPlanFields(draft)}<p class="sheet-note">Start with a direction. You can add a specific target later by editing the goal. Saved on this device.</p><button class="primary full" type="submit">Create goal</button></form>${b('groups-goal-custom','Create a custom target','text-button full')}`,'',true);
}
const benchExercise=()=>api.getData().exercises.find(e=>e.id==='ex-bench-press-barbell'&&!e.archived&&e.measurement==='weight_reps');
function benchGoalExample(){
 if(!benchExercise())return '';
 return `<section class="goal-example" aria-label="Example goal"><p class="small muted">Example goal</p><h3>Bench press progression</h3><p>Follow your estimated strength, heaviest sets and training volume together.</p>${b('groups-goal-bench-example','Use bench press example','secondary full')}<p class="small muted">Uses your logged workouts. Choose a target later.</p></section>`;
}
function goalFocusPanel(entry){
 if(!entry)return '';
 const {goal}=entry,collapsed=focusSettings().collapsed===true,intent=D.goalIntent(goal),copy=intent==='strength'?'Follow this exercise’s recorded performance and open your training plan.':intent==='muscle'?'Review your logged training volume and muscle distribution. These describe training, not measured muscle growth.':intent==='fitness'?'Keep your training routine in view with workout frequency and weekly reviews.':'Review your milestone and the actions that support it.';
 return `<section class="goal-focus-panel" aria-label="Selected goal details"><div class="groups-heading"><h2>${goal.kind==='direction'?'Your plan':'Goal progress'}</h2>${b('groups-goal-collapse',collapsed?'Show details':'Hide details','text-button',`aria-expanded="${!collapsed}" aria-controls="goal-focus-details"`)}</div><div id="goal-focus-details" ${collapsed?'hidden':''}>${goal.kind==='direction'?'':goalCards([goal],true,false)}<p class="sheet-note">${copy}</p>${goalTools(goal,true)}${goal.kind==='manual'?b('groups-goal-open','Update progress','text-button full',attr(goal.id)):''}</div></section>`;
}
function goalExercisePanel(entry){
 if(!entry||D.goalIntent(entry.goal)!=='strength')return '';
 const goal=entry.goal,exercise=api.getData().exercises.find(e=>e.id===goal.exerciseId);
 if(!exercise)return '<section class="goal-exercise-panel"><p class="sheet-note">This exercise is unavailable. Edit the goal to choose a replacement.</p></section>';
 const options=chartViews.get(goal.id)||{};options.overview=true;chartViews.set(goal.id,options);
 const rows=sessions().filter(s=>(s.exercises||[]).some(e=>e.exercise_id===goal.exerciseId));
 return `<section class="goal-exercise-panel" data-goal-charts="${esc(goal.id)}" aria-label="Selected exercise progress"><h2>${esc(exerciseName(exercise))} · Progression</h2>${exercise.measurement==='weight_reps'?window.WorkoutExerciseAnalytics.render(sessions(),exercise,options):`<p class="sheet-note">Recent completed workouts containing this exercise.</p>${window.WorkoutProfileWidgets.history(rows)}`}</section>`;
}
function goalPlanFields(draft){
 const templates=api.getData().templates.filter(t=>!t.archived&&!t.adaptive),missing=draft.templateId&&!templates.some(t=>t.id===draft.templateId);
 return `<details class="goal-planning-fields"><summary>Plan and priority</summary><label class="field">Priority<select name="priority">${['primary','normal','supporting'].map(v=>`<option value="${v}" ${(draft.priority||'normal')===v?'selected':''}>${goalPriority(v)}</option>`).join('')}</select></label><label class="field">Linked workout template<select name="templateId"><option value="">No linked template</option>${missing?`<option selected value="${esc(draft.templateId)}">Unavailable template — choose a replacement</option>`:''}${templates.map(t=>`<option value="${esc(t.id)}" ${draft.templateId===t.id?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label><label class="field">Review date (optional)<input type="date" name="reviewDay" value="${esc(draft.reviewDay||'')}"></label><label class="field">Why this matters / next step<textarea name="note" maxlength="500" rows="3" placeholder="What will help you work towards this goal?">${esc(draft.note||'')}</textarea></label></details>`;
}
function goalTools(goal,compact=false){
 const template=api.getData().templates.find(t=>t.id===goal.templateId&&!t.archived&&!t.adaptive),exercise=api.getData().exercises.find(e=>e.id===goal.exerciseId),p=window.WorkoutPreferences.get();
 return `${!goal.groupId?`<div class="goal-context">${!compact||goal.priority&&goal.priority!=='normal'||goal.reviewDay?`<p class="small muted">${goalPriority(goal.priority)} priority${goal.reviewDay?` · Review ${esc(goal.reviewDay)}`:''}</p>`:''}${goal.note?`<p class="goal-note">${esc(goal.note)}</p>`:''}</div>`:''}<div class="goal-tool-links">${!compact&&!goal.archived&&p.coreGoals&&p.coreDashboard&&ownGoals().some(e=>e.goal.id===goal.id)?b('groups-goal-dashboard',dashboardFocus()?.goal.id===goal.id?'Open dashboard':'Use on dashboard','secondary full',attr(goal.id)):''}${goal.templateId?(template?(p.templates?b('groups-goal-template',`Open ${esc(template.name)}`,'secondary full',attr(goal.id)):'<p class="sheet-note">Enable Templates in Features to open your linked workout.</p>'):'<p class="sheet-note">The linked template is unavailable or archived. Edit this goal to choose another.</p>'):''}${!compact&&D.goalIntent(goal)==='strength'&&exercise?b('groups-goal-exercise','View lift history & progress','secondary full',attr(goal.id)):''}</div>`;
}
function goalDetails(id,full=false){
 const s=data(),goal=s?.goals.find(v=>v.id===id);if(!goal)return full?empty('Goal unavailable','Return to your goals to choose another.'):api.sheet('Goal',empty('Goal unavailable'));
 const part=s.participations.find(p=>p.goalId===goal.id&&p.userId===s.actorId),count=s.participations.filter(p=>p.goalId===goal.id).length;
 const body=`${full?`<h2>${esc(goal.title)}</h2>`:''}${goalCards([goal],true,!full)}<p class="sheet-note">${goal.kind==='direction'?'Ongoing training direction':goal.kind==='manual'?'Self-reported progress':goal.kind==='weight'?`Target lift · minimum ${goal.minReps} reps · any setup`:'Completed workouts'} · From ${esc(goal.startDay)}${goal.groupId?` · ${count} participant${count===1?'':'s'}`:''}</p>${goalTools(goal)}${part&&goal.kind==='manual'&&!goal.archived?`<form id="groups-progress-form" ${attr(goal.id)}><label class="field">Your progress (${esc(goal.unit||'steps')})<input type="number" name="value" min="0" max="100000" step="any" required value="${part.manual||0}"></label><button type="submit" class="primary full">Update progress</button></form>`:''}${!part&&!goal.archived?b('groups-goal-join','Join goal','primary full',attr(goal.id)):''}${goal.authorId===s.actorId?b('groups-goal-edit','Edit goal','text-button full',attr(goal.id))+b('groups-goal-archive',goal.archived?'Restore goal':'Archive goal','text-button full',attr(goal.id)):''}${part&&goal.groupId?b('groups-goal-leave','Leave goal','text-button full',attr(goal.id)):''}`;
 return full?`<section class="goal-manager-detail" data-manager-goal="${esc(goal.id)}" aria-label="Goal details">${body}${!goal.groupId&&personalGoals().some((e,index)=>index>0&&e.goal.id===id)?b('groups-goal-primary','Make primary goal','secondary full',attr(id)):''}</section>`:api.sheet('Goal · Alpha',body);
}
function personalGoals(){return D.activePersonal(ownGoals());}
function goalShortcut(sample=false){
 const goals=sample?[{goal:{title:'Bench press 80 kg'}},{},{}]:personalGoals();
 return b('training-goals',`<small>Goals</small><strong>${esc(goals[0]?.goal.title||'Add your first goal')}</strong><span>${goals.length} active goal${goals.length===1?'':'s'}</span>`,'training-goal-shortcut');
}
function goalRow(entry){
 const {goal,value}=entry;
 const progress=goal.kind==='direction'?(goal.note||'Ongoing direction'):goal.kind==='weight'?
  T.format(value,'weight')+' / '+T.format(goal.target,'weight')+' '+T.unit('weight'):
  value+' / '+goal.target+' '+(goal.kind==='workouts'?'workouts':goal.unit||'steps');
 return b('groups-goal-open',`<span><strong>${esc(goal.title)}</strong><small>${esc(progress)}</small></span>${api.icon('chevron')}`,'group-goal training-goal-row',attr(goal.id)+` data-goal-id="${esc(goal.id)}"`);
}

function goalMatches(){
 const matchLimits=data().goalLimits||{};
 const goals=personalGoals();
 if(!goals.length)return '<p class="sheet-note">Add an active personal goal to see program matches.</p>';
 const select=(key,label,options)=>`<label class="settings-choice"><span>${label}</span><select data-goal-limit="${key}">${options.map(([v,name])=>`<option value="${v}" ${matchLimits[key]===v?'selected':''}>${name}</option>`).join('')}</select></label>`;
 const equipment=[['','Any equipment'],['gym','Full gym'],['cable','Dumbbells, bench and cables'],['db','Dumbbells only']];
 const controls=select('days','Days available',[['','Any'],...['1','2','3','4','5','6','7'].map(n=>[n,n])])+select('minutes','Minutes per session',[['','Any'],...['20','30','45','60','90'].map(n=>[n,n])])+select('equipment','Equipment',equipment);
 const eligible=window.WorkoutSplitLibrary.packs.filter(p=>(!matchLimits.days||p.days.length<=Number(matchLimits.days))&&(!matchLimits.minutes||p.maxSessionMinutes<=Number(matchLimits.minutes))&&
  (['','gym'].includes(matchLimits.equipment)||(matchLimits.equipment==='cable'&&!/barbell|rack|machines/i.test(p.equipment))||(matchLimits.equipment==='db'&&/^dumbbells?( only)?$/i.test(p.equipment))));
 const ranked=eligible.map(pack=>{
  const matches=goals.map(({goal})=>{
   if(goal.exerciseId&&pack.exerciseIds.includes(goal.exerciseId))return 2;
   const intent=D.goalIntent(goal);
   return Number((intent==='strength'&&/strength/i.test(pack.goal))||(intent==='muscle'&&pack.goal==='Hypertrophy')||(intent==='fitness'&&pack.goal==='Functional strength'));
  });
  return {pack,matches,secondary:matches.slice(1).reduce((sum,n)=>sum+n,0)};
 }).filter(item=>item.matches.some(Boolean)).sort((a,b)=>b.matches[0]-a.matches[0]||b.secondary-a.secondary||a.pack.days.length-b.pack.days.length||a.pack.name.localeCompare(b.pack.name));
 const best=ranked[0];
 if(!best)return controls+'<p class="sheet-note">No catalogue program matches these goals and limits.</p>';
 const {pack,matches}=best,goal=goals[matches.findIndex(Boolean)].goal;
 return controls+`<div class="group-goal"><strong>${esc(pack.name)}</strong><p>Matches ${esc(goal.title)} · ${pack.days.length} days/week · up to ~${pack.maxSessionMinutes} min/session</p><small>${esc(pack.equipment)}</small>${b('groups-goal-match-preview','Review program','text-button full',attr(pack.id))}</div>`;
}
function goalsWorkspace(){
 if(!data())return empty('Goals could not open',S.error()||'Reopen the app to retry.');
 const goals=ownGoals(),counts={active:0,achieved:0,archived:0};for(const entry of goals)counts[entry.goal.archived?'archived':entry.met?'achieved':'active']++;
 const visible=goals.filter(e=>(e.goal.archived?'archived':e.met?'achieved':'active')===goalFilter);
 const [primary,...others]=D.activePersonal(visible);
 const groupGoals=visible.filter(e=>e.goal.groupId);
 const section=(title,entries)=>entries.length?`<section><h3>${title}</h3>${entries.map(goalRow).join('')}</section>`:'';
 const list=goalFilter==='active'?section('Primary goal',primary?[primary]:[])+section('Other goals',others)+section('Group goals',groupGoals):visible.map(goalRow).join('');
 const filters=[['active','Active'],['achieved','Achieved'],['archived','Archived']].map(([key,label])=>b('groups-goal-filter',label+' ('+counts[key]+')',goalFilter===key?'selected':'',`data-filter="${key}" aria-pressed="${goalFilter===key}"`)).join('');
 const matching=data().goalMatching===true;
 return `<section class="goals-workspace" aria-label="Goals"><div class="goal-manager-heading"><span></span>${b('groups-goal-start','Add goal','secondary')}</div><div class="segmented goal-filters" role="group" aria-label="Goal status">${filters}</div><div class="goals-list">${list||empty(goalFilter==='active'?'What are you working towards?':'No '+goalFilter+' goals',goalFilter==='active'?'Add a goal to start tracking it.':'')}</div><h3>Program matching</h3><label class="setting-toggle"><span>Use goals for program matching</span><span class="core-switch"><input type="checkbox" role="switch" data-goal-matching ${matching?'checked':''}><span class="core-switch-track" aria-hidden="true"></span></span></label>${matching?goalMatches():''}<p class="sheet-note">Saved on this device. Back up goals in Data &amp; sync.</p></section>`;

}
function goalsDashboard(){
 if(!data())return empty('Goals unavailable',S.error());
 const all=ownGoals().filter(e=>!e.goal.archived),ids=goalSelection(),selected=Array.isArray(ids)?all.filter(e=>ids.includes(e.goal.id)):all.slice(0,3);
 return `<section class="goals-dashboard" aria-label="Goal progress"><div class="groups-heading">${b('groups-goal-workspace','Goals','text-button')}${ic('groups-goal-widget-settings','settings','Choose dashboard goals')}</div>${selected.length?goalCards(selected.map(e=>e.goal),true):'<p class="sheet-note">No goals selected.</p>'}${!all.length?b('groups-goal-create','Add a goal','secondary full'):''}</section>`;
}
function goalWidgetSettings(){
 const ids=goalSelection(),goals=ownGoals().filter(e=>!e.goal.archived);
 return api.sheet('Dashboard goals',`<form id="groups-goal-widget-form"><label class="field">Show<select name="mode"><option value="automatic" ${Array.isArray(ids)?'':'selected'}>Up to three goals, active first</option><option value="selected" ${Array.isArray(ids)?'selected':''}>Selected goals</option></select></label><fieldset class="goal-widget-choices"><legend>Selected goals</legend>${goals.map(({goal})=>`<label class="setting-toggle"><span>${esc(goal.title)}</span><input type="checkbox" name="goal" value="${esc(goal.id)}" ${ids?.includes(goal.id)?'checked':''}></label>`).join('')||'<p class="sheet-note">Create a goal to select it here.</p>'}</fieldset><p class="sheet-note">This dashboard preset only. Archived goals stay hidden; your selection is kept.</p><button type="submit" class="primary full">Save selection</button></form>`);
}
function render(){
 const s=data();if(!s)return empty('Social could not open',S.error()||'Reopen the app to retry.');
 if(S.connected?.()&&S.error())return empty('Social could not refresh',S.error());
 if(socialView==='activity')return renderActivity();
 if(socialView==='friends')return renderFriends();
 const g=s.groups.find(g=>g.id===groupId&&!g.archived&&D.membership(s,g.id));
 if(!g){groupId=null;resetDescription();const groups=s.groups.filter(g=>!!g.archived===archived&&D.membership(s,g.id));if(!archived&&!groups.length)return `<div class="groups-page groups-index">${socialEmpty('groups','No groups yet','Create a group for your gym, training partners, or a shared challenge.',b('groups-create','Create a group','primary')+b('groups-archived','Archived groups'))}</div>`;
 return `<div class="groups-page groups-index"><div class="groups-heading"><h2>${archived?'Archived groups':'Your groups'}</h2><div class="row">${ic('groups-create','plus','Create group')}</div></div>${groups.length?`<div class="group-list">${groups.map(g=>`<article class="group-list-card social-surface">${banner(g,true)}${b('groups-card-options',api.icon('more'),'icon-button group-card-options',`${attr(g.id)} aria-label="Options for ${esc(g.title)}" aria-haspopup="dialog"`)}${b('groups-open',`<span class="group-list-title">${esc(g.title)}</span><span class="group-list-description muted">${esc(g.description||'Your place to train together.')}</span><small>${g.demo?'Demo · Fictional activity':'Private group'} · ${s.members.filter(m=>m.groupId===g.id&&m.active!==false).length} member${s.members.filter(m=>m.groupId===g.id&&m.active!==false).length===1?'':'s'}</small>`,'group-list-open',attr(g.id))}${g.archived&&D.permissions(s,g.id).admin?b('groups-archive','Restore group','secondary',attr(g.id)):''}</article>`).join('')}</div>`:empty('No archived groups','Groups you archive will appear here.')}${b('groups-archived',archived?'Back to active groups':'Archived groups','text-button full')}</div>`;}
 const description=String(g.description||'').trim(),memberCount=s.members.filter(m=>m.groupId===g.id&&m.active!==false).length;
 const intro=`<div class="groups-page group-forum"><section class="group-header"><div class="group-intro"><div class="group-title-row"><h1>${esc(g.title)}</h1>${description?ic('groups-description','chevron',descriptionExpanded?'Collapse group description':'Expand group description',`aria-expanded="${descriptionExpanded}" aria-controls="group-description"`):''}</div>${description?`<p id="group-description" ${descriptionExpanded?'':'hidden'}>${esc(description)}</p>`:''}</div><span class="group-member-count">${g.demo?'<span class="group-demo-label">Demo</span> · ':''}${memberCount} member${memberCount===1?'':'s'}</span>${groupPageNavigation()}</section>`;
 if(groupPage==='overview')return intro+modules.overview(s,g)+'</div>';
 const posts=s.posts.filter(p=>p.groupId===g.id).filter(p=>filter==='all'||filter===p.kind||(filter==='highlights'&&(p.kind==='achievement'||p.snapshot?.records?.length))).sort((a,b)=>(sort==='oldest'?-1:1)*(Date.parse(b.createdAt)-Date.parse(a.createdAt)||b.id.localeCompare(a.id)));
 return intro+`<div class="group-feed-tools">${b('groups-feed-options',`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 7h18M3 17h18"/><circle cx="8" cy="7" r="3"/><circle cx="16" cy="17" r="3"/></svg><span>Feed options${filter!=='all'||sort!=='newest'?' ·':''}</span>`,'group-feed-options',attr(g.id))}</div><section class="group-feed" aria-label="Group feed">${posts.length?posts.slice(0,limit).map(p=>postCard(p)).join(''):empty(filter==='all'?'Start the conversation':'Nothing here yet',filter==='highlights'?'New personal records and achieved goals will appear here.':'Share a workout, ask a question or make a poll.')}</section>${posts.length>limit?b('groups-more','Show more','secondary full'):''}</div>`;
}
function prMarkup(p){const records=p.includeRecords===false?[]:p.snapshot?.records||[];return records.length?`<div class="group-pr">${api.icon('trophy')}<div><strong>${esc(name(p.authorId))} set ${records.length>1?`${records.length} load PRs`:'a load PR'}</strong>${records.map(r=>`<span>${esc(r.name)} · ${T.format(r.weight,'weight')} ${T.unit('weight')} × ${esc(r.reps)}</span>`).join('')}</div></div>`:'';}
function pollMarkup(p){const votes=Object.values(p.votes),count=votes.length,own=p.votes[data().actorId];return `<div class="group-poll" aria-label="${esc(p.title)}">${p.options.map((option,i)=>{const n=votes.filter(v=>v===i).length;return b('groups-vote',`<span>${own===i?'✓ ':''}${esc(option)}</span><small>${count?Math.round(n/count*100):0}% · ${n}</small>`,'group-poll-option',`${attr(p.id)} data-option="${i}" aria-pressed="${own===i}" style="--vote:${count?n/count*100:0}%"`);}).join('')}<p class="small muted">${count} vote${count===1?'':'s'} · ${own===undefined?'Choose one option':'Tap another option to change your vote'}</p></div>`;}
function workoutSummary(w){return `<div class="group-workout-stats"><span>${w.minutes===null?'—':esc(w.minutes)} min</span><span>${esc(w.sets)} working sets</span><span>${w.exercises.length} exercises</span></div>`;}
function postCard(p,detail=false){
 const own=data().actorId,achievement=p.kind==='achievement',title=achievement?`${name(p.authorId)} achieved a goal!`:p.title,type=({workout:'Workout',discussion:'Discussion',poll:'Poll',conversation:'Conversation',achievement:'Milestone'})[p.kind],body=p.body||'',preview=!detail&&body.length>240?body.slice(0,240).trim()+'…':body;
 const feedWorkout=p.kind==='workout'&&!detail;
 const chat=p.kind==='conversation'&&!detail&&p.replies.length?p.replies.at(-1):null;
 return `<article class="group-post ${detail?'group-post-detail ':'social-surface '}${achievement?'goal-celebration':p.kind==='workout'?(feedWorkout?'group-post-workout activity-workout':'group-post-workout'):''}" data-post="${esc(p.id)}"><header class="group-post-header">${authorButton(p.authorId)}<time class="group-post-time" datetime="${esc(p.createdAt)}" title="${esc(stamp(p.createdAt))}" aria-label="${esc(stamp(p.createdAt))}">${esc(relativeStamp(p.createdAt))}</time>${detail&&(p.authorId===own||D.permissions(data(),p.groupId).manage)?ic('groups-post-options','more','Post options',attr(p.id)):''}</header><div class="group-post-kind">${p.moduleEntry?'Challenge entry':type}</div><h3>${detail?esc(title):b(p.kind==='workout'?'groups-friend-activity':'groups-post-open',esc(title),'group-post-title',attr(p.id))}</h3>${achievement?`<div class="group-goal-highlight"><span class="group-goal-trophy" aria-hidden="true">${api.icon('trophy')}</span><p class="group-achieved-title">${esc(p.title)}</p></div>`:detail?'':prMarkup(p)}${p.highlight?`<p class="activity-highlight">${esc(p.highlight)}</p>`:''}${p.moduleEntry?modules.entry(p,detail):''}${feedWorkout?'':postPhoto(p)}${preview?`<p class="group-post-text">${esc(preview)}</p>${preview!==body?b('groups-post-open','Read more','group-read-more',attr(p.id)):''}`:''}${feedWorkout?`${postStats(p)}<div class="activity-media">${workoutMedia(p)}</div>`:p.kind==='workout'?workoutSummary(p.snapshot):''}${p.kind==='poll'?pollMarkup(p):''}${chat?`<div class="group-chat-preview">${A.markup(personFor(chat.authorId))}<div><small>${personName(chat.authorId)}</small><p>${esc(chat.body.length>160?chat.body.slice(0,160)+'…':chat.body)}</p></div></div>`:''}${postActions(p,detail)}</article>`;
}
function setLabel(set,measurement){if(['duration','distance_duration'].includes(measurement))return `${set.duration??'—'} sec${set.distance!=null?` · ${T.format(set.distance,'distance')} ${T.unit('distance')}`:''}`;return `${set.weight!=null?`${measurement==='weighted_bodyweight'?'+':''}${T.format(set.weight,'weight')} ${T.unit('weight')}${measurement==='assisted_bodyweight'?' assistance':''} × `:''}${set.reps??'—'} reps`;}
function workoutViewer(post){
 const w=post.snapshot,records=workoutRecords(post);
 const when=Number.isFinite(Date.parse(w.startedAt))?' · '+stamp(w.startedAt):'';
 const metric=(label,value)=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
 const metrics=metric('Duration',Number.isFinite(w.minutes)?w.minutes+' min':'—')+
   metric('Volume · '+T.unit('weight')+'·reps',T.format(sharedVolume(w),'weight'))+
   metric('Working sets',w.sets??w.exercises.reduce((sum,e)=>sum+e.sets.length,0));
 const cards=w.exercises.map((ex,i)=>{
   const sets=ex.sets.map(({weight,reps,distance,duration,effort})=>({
     weight,reps,distance,duration,completed:true,
     effort:effort&&['rir','rpe'].includes(effort.scale)&&(effort.status==='uncertain'||Number.isFinite(effort.value))?effort:null
   }));
   return api.historySummaryExercise({name:ex.name,measurement:ex.measurement,sets},records[i])+
     records[i].filter(r=>r.setIndex===null).map(r=>loadRecord(r.record)).join('');
 }).join('');
 return api.sheet(w.name||post.title,`<p class="history-summary-date">${esc(name(post.authorId)+when)}</p>
   <dl class="history-summary-stats">${metrics}</dl>${cards||'<p class="sheet-note">No shared sets.</p>'}`,'',false,'','history-summary-sheet');
}
function workoutSetDetail(post){
 const records=workoutRecords(post);
 return post.snapshot.exercises.map((exercise,i)=>{
  const sets=exercise.sets.map((set,j)=>`<li>${esc(setLabel(set,exercise.measurement))} ${records[i].some(r=>r.setIndex===j)?'<strong class="activity-record">Load PR</strong>':''}</li>`).join('');
  return `<h4>${esc(exercise.name)}</h4>${records[i].filter(r=>r.setIndex===null).map(r=>loadRecord(r.record)).join('')}<ol>${sets}</ol>`;
 }).join('');
}
function postDetail(p,replyDraft){return `${activityContexts(p)}${postCard(p,true)}${p.snapshot?`<section class="group-snapshot"><h3>Shared workout</h3><p class="sheet-note">${esc(stamp(p.snapshot.startedAt))} · Snapshot of completed working sets. Personal notes and setup details are excluded.</p>${workoutSetDetail(p)}</section>`:''}<section class="group-replies ${p.kind==='conversation'?'chat':''}" aria-label="${p.kind==='conversation'?'Messages':'Replies'}"><h3>${p.kind==='conversation'?'Conversation':'Replies'}</h3><p class="sheet-note">${p.groupId?'Replies stay in this group conversation.':'Replies belong to this Friends post.'}</p>${p.replies.length?p.replies.map(r=>`<article data-reply-id="${esc(r.id)}" class="group-reply ${r.authorId===data().actorId?'own':''}">${authorButton(r.authorId,'group-reply-author')}<p>${esc(r.body)}</p><small>${esc(stamp(r.createdAt))}</small></article>`).join(''):'<p class="sheet-note">Be the first to respond.</p>'}</section><form id="groups-reply-form" data-id="${esc(p.id)}"><label class="field">${p.kind==='conversation'?'Message':'Reply'}<textarea name="body" rows="2" maxlength="2000" required placeholder="Add a little encouragement…">${esc(replyDraft||'')}</textarea></label><button type="submit" class="primary full">${p.kind==='conversation'?'Send message':'Post reply'}</button></form>`;}
function goalCards(goals,compact=false,showTitle=true){const s=data();return goals.map(goal=>{const part=s.participations.find(p=>p.goalId===goal.id&&p.userId===s.actorId),value=part?.value||0,percent=Math.min(100,value/goal.target*100),g=s.groups.find(g=>g.id===goal.groupId),quantity=n=>goal.kind==='weight'?`${T.format(n,'weight')} ${T.unit('weight')}`:`${Number(n).toLocaleString()} ${goal.kind==='workouts'?'workouts':goal.unit||'steps'}`;return `<article data-goal-id="${esc(goal.id)}" class="group-goal ${part?.met?'met':''}"><div class="groups-heading"><small>${goal.demo?'Demo · ':''}${g?esc(g.title):'Personal goal'}${goal.archived?' · Archived':''}</small>${part?.met?api.icon('trophy'):''}</div>${showTitle?`<h3>${b('groups-goal-open',esc(goal.title),'group-post-title',attr(goal.id))}</h3>`:''}${goal.kind==='direction'?'<p class="small muted">Ongoing direction · No numeric target</p>':part?`<div class="goal-progress" role="progressbar" aria-label="${esc(goal.title)}" aria-valuemin="0" aria-valuemax="${goal.target}" aria-valuenow="${Math.min(value,goal.target)}"><span style="width:${percent}%"></span></div><p class="small">${esc(quantity(value))} / ${esc(quantity(goal.target))}${part.met?' · Achieved!':''}</p>`:`<p class="small muted">Target: ${esc(quantity(goal.target))}</p>`}${!compact&&!goal.groupId?goalTools(goal):''}${!compact&&!part&&!goal.archived?b('groups-goal-join','Join goal','secondary full',attr(goal.id)):''}</article>`;}).join('');}
function profileGoals(){const s=data();if(!s)return '';const ids=new Set(s.participations.filter(p=>p.userId===s.actorId).map(p=>p.goalId)),goals=s.goals.filter(g=>ids.has(g.id)&&!g.archived).sort((a,b)=>Number(s.participations.find(p=>p.goalId===a.id&&p.userId===s.actorId)?.met)-Number(s.participations.find(p=>p.goalId===b.id&&p.userId===s.actorId)?.met));return `<section class="profile-goals"><div class="groups-heading"><h2>${b('groups-profile-goals-toggle',`<span>Goals</span><span class="group-beta">Alpha</span>${api.icon('chevron')}`,'profile-goals-toggle',`aria-expanded="${profileGoalsExpanded}" aria-controls="profile-goals-content"`)}</h2>${b('groups-my-goals','View all')}</div><div id="profile-goals-content" ${profileGoalsExpanded?'':'hidden'}>${goals.length?goalCards(goals.slice(0,3),true):'<p class="sheet-note">Set a personal target or join a group goal.</p>'}${b('groups-goal-create','Add a goal','secondary full')}</div></section>`;}
function goalEditor(m){
 const old=data().goals.find(g=>g.id===m.id),group=m.groupId||old?.groupId,demo=!!data().groups.find(g=>g.id===group)?.demo;
 const draft=m.draft||old||{kind:demo?'manual':'workouts',title:'',target:12,startDay:D.day(Date.now()),minReps:1,unit:'',exerciseId:''};
 const kind=draft.kind,exercises=api.getData().exercises.filter(e=>['weight_reps','weighted_bodyweight'].includes(e.measurement));
 const types=[['workouts','Completed workouts'],['weight','Target lift'],['manual','Manual milestone'],...(!group?[['direction','Training direction']]:[])];
 const explanation=kind==='direction'?'An ongoing direction, with no completion percentage. Change Track to a target type when you want a measurable milestone.':kind==='weight'?'Uses completed working sets from the start date, across setups for the selected exercise. Only added load counts for weighted bodyweight movements.':kind==='workouts'?'Counts completed workouts by their start date, in this device’s time zone.':'Update your progress yourself. This is a self-reported milestone.';
 return `<form id="groups-goal-form" ${attr(m.id||'')} data-group="${esc(group||'')}"><label class="field">Goal title<input name="title" value="${esc(draft.title)}" required maxlength="100" placeholder="Build a consistent training habit"></label><label class="field">Track<select name="kind" data-goal-kind>${types.filter(([v])=>!demo||v==='manual').map(([v,l])=>`<option value="${v}" ${kind===v?'selected':''}>${l}</option>`).join('')}</select></label>${kind==='direction'?directionFields({...draft,intent:draft.intent||'strength'}):`${kind==='weight'?`${goalExerciseChoice(draft)}<label class="field">Minimum reps<input type="number" name="minReps" min="1" max="1000" step="1" required value="${esc(draft.minReps||1)}"></label>`:''}<label class="field">Target${kind==='weight'?` (${T.unit('weight')})`:''}<input name="target" type="number" min="${kind==='workouts'?1:.01}" max="100000" step="${kind==='workouts'?1:'any'}" required value="${esc(kind==='weight'?T.input(draft.target??100,'weight'):draft.target??12)}"></label>${kind==='manual'?`<label class="field">Progress unit<input name="unit" value="${esc(draft.unit||'')}" maxlength="30" placeholder="trail walks, kilometres, milestones…"></label>`:''}`}
 <label class="field">${kind==='direction'?'Start date':'Start counting from'}<input name="startDay" type="date" value="${esc(draft.startDay)}" required></label>${!group?goalPlanFields(draft):''}${m.groupId&&!old?'<label class="setting-toggle"><span>Join this goal</span><input name="join" type="checkbox" checked></label>':''}<p class="sheet-note">${explanation}${group?' Joining adds this goal to your profile and celebrates completion in this group.':' Personal goals are private and also appear in Goals and on your profile.'}</p><button type="submit" class="primary full">Save goal</button></form>`;
}
function backupContent(){return `<p class="sheet-note">${S.connected?.()?'This backup includes device-only groups and personal goals. Online groups and posts are backed up with PostgreSQL.':'Groups, friends, profile photos, posts, votes and goals are stored in this browser. They are separate from workout sync and workout backups.'}</p><div class="stack">${b('groups-backup','Export Groups & goals backup','secondary full')}<label class="secondary full group-import">Restore Groups & goals backup<input type="file" accept="application/json,.json" data-groups-restore></label></div><p class="sheet-note">Export before clearing browser data or moving devices. Restore replaces the Groups, friends and goals on this device. Automatic workout sharing is turned off after restore.</p>`;}
function tabToggle(){return `<label class="setting-toggle"><span>Show Social in bottom navigation</span><span class="core-switch"><input type="checkbox" role="switch" aria-label="Show Social in bottom navigation" data-groups-enabled ${enabled()?'checked':''}><span class="core-switch-track" aria-hidden="true"></span></span></label>`;}
function settingsContent(section){
 if(!data())return empty('Storage unavailable',S.error());
 if(section==='goals')return `<p class="sheet-note">Manage targets, priorities, linked templates and review dates in Goals. Keep progress and training tools on Dashboard.</p><div class="settings-group">${b('groups-goal-workspace',`${api.icon('trophy')}<span>Open Goals</span>${api.icon('chevron')}`,'settings-link')}${b('groups-goal-create',`${api.icon('plus')}<span>Add a goal</span>${api.icon('chevron')}`,'settings-link')}</div><p class="sheet-note">Goals are saved on this device. Export or restore them through Data & sync → Groups & goals backup.</p>`;
 const source=S.canSelectSource()?`<div class="settings-choice"><label for="social-source">Social view</label><select id="social-source"><option value="shared" ${S.connected()?'selected':''}>Shared Social</option><option value="device" ${S.connected()?'':'selected'}>This device</option></select></div>`:'';
 const row=(action,icon,label)=>b(action,api.icon(icon)+'<span>'+label+'</span>'+api.icon('chevron'),'settings-link');
 const demo=enabled()&&(S.canSelectSource()||!S.connected())?`<label class="setting-toggle"><span>Show demo friends</span><span class="core-switch"><input id="social-demo-friends" type="checkbox" role="switch" ${S.demoFriendsShown()?'checked':''}><span class="core-switch-track" aria-hidden="true"></span></span></label>`:'';
 return `<h3 class="appearance-heading">Navigation</h3><div class="settings-group">${tabToggle()}${source}</div>
 ${demo?`<h3 class="appearance-heading">Demo on this device</h3><div class="settings-group">${demo}</div>`:''}
 <h3 class="appearance-heading">Training &amp; sharing</h3><div class="settings-group">${row('groups-feed-settings','history','Workout posts &amp; Activity')}${window.WorkoutFriendPresence.settings()}${window.WorkoutSharing.settings()}</div>
 <h3 class="appearance-heading">Device backup</h3><div class="settings-group">${row('groups-settings','folder','Groups &amp; goals backup')}</div>`;
}
const roleLabel=value=>({admin:'Admin',coadmin:'Co-admin',member:'Member'})[value]||'Member';
function groupEditor(m,g,s){
 const rights=g?D.permissions(s,g.id):null,draft=m.draft||g||{},auto=m.draft?!!draft.auto:!!g?.autoSince;
 if(g&&!rights.manage)return api.sheet('Group details',`<h3>${esc(g.title)}</h3><p>${esc(g.description)}</p>${b('groups-members','Members & roles','secondary full',attr(g.id))}<p class="sheet-note">Only an Admin or Co-admin can edit this group.</p>`);
 return api.sheet(g?'Edit group':'Create group',`<form id="groups-group-form" ${attr(m.id||'')}><label class="field">Group name<input name="title" maxlength="70" required value="${esc(draft.title||'')}" placeholder="Your friends, your gym, your challenge"></label><label class="field">Description<textarea name="description" maxlength="240" rows="3">${esc(draft.description||'')}</textarea></label><label class="field">Banner<select name="theme">${D.themes.map(t=>`<option ${draft.theme===t?'selected':''} value="${t}">${t[0].toUpperCase()+t.slice(1)}</option>`).join('')}</select></label>${!g?.demo?`<label class="setting-toggle"><span>Share future completed workouts automatically<small id="group-auto-summary">This group only. Notes stay private.</small></span><span class="core-switch"><input name="auto" type="checkbox" role="switch" aria-label="Share future completed workouts automatically" aria-describedby="group-auto-summary" ${auto?'checked':''}><span class="core-switch-track" aria-hidden="true"></span></span></label>`:''}<p class="sheet-note">${g?.demo?'This is a practice group. It never reads or changes your training history.':'Private preview · only you have access.'}</p><button type="submit" class="primary full">Save group</button></form>${g?`<section class="group-management" aria-label="Group management"><div class="group-management-actions">${b('groups-members',`Members & roles <span>${s.members.filter(v=>v.groupId===g.id&&v.active!==false).length}</span>`,'secondary',attr(g.id))}${b('groups-add-friends','Add friends','secondary',attr(g.id))}</div>${rights.admin?`<div class="group-management-danger">${b('groups-archive','Archive group','text-button full',attr(g.id))}${b('groups-delete-prompt','Delete group','text-button full danger',attr(g.id))}${g.demo?b('groups-demo-remove-prompt','Remove demo community','text-button full danger',attr(g.id)):''}</div>`:''}</section>`:''}`);
}
function membersMarkup(g,s){
 const rights=D.permissions(s,g.id),members=s.members.filter(v=>v.groupId===g.id&&v.active!==false).sort((a,b)=>['admin','coadmin','member'].indexOf(D.role(s,g.id,a.userId))-['admin','coadmin','member'].indexOf(D.role(s,g.id,b.userId))||name(a.userId).localeCompare(name(b.userId)));
 return api.sheet('Members',`${rights.manage?b('groups-add-friends','Add friends','secondary full',attr(g.id)):''}<p class="sheet-note">${g.demo?'Fictional members · ':''}Admin manages roles and deletion. Co-admins help manage the group.</p><div class="group-members-list">${members.map(v=>`<div class="group-member group-member-row">${v.userId===s.actorId?`<div class="group-member-person">${A.markup(personFor(v.userId))}<span><strong>${personName(v.userId,name(v.userId)+" (you)")}</strong><small>${roleLabel(D.role(s,g.id,v.userId))}</small></span></div>`:b('groups-person',`${A.markup(personFor(v.userId))}<span><strong>${personName(v.userId)}</strong><small>${roleLabel(D.role(s,g.id,v.userId))}${v.demo?' · Demo':''}</small></span>`,'group-member-person',attr(v.userId)+' aria-haspopup="dialog"')}${D.canManageMember(s,g.id,v.userId)?ic('groups-member-manage','more',`Manage ${name(v.userId)}`,`${attr(g.id)} data-user="${esc(v.userId)}"`):''}</div>`).join('')}</div>`);
}
function saveGroupDraft(){const m=api.getModal(),form=document.querySelector('#groups-group-form');if(m?.type==='groups-edit'&&form){const values=Object.fromEntries(new FormData(form));m.draft={...values,auto:values.auto==='on'};}}
function modalMarkup(m){
 if(m.type==='friend-pass')return window.WorkoutFriendInvites.markup(m);
 const sharing=window.WorkoutSharing.modal(m);if(sharing)return sharing;
 if(m.type==='groups-feed-settings')return api.sheet('Activity settings',feedSettings());
 const presence=window.WorkoutFriendPresence.modal(m);if(presence)return presence;
 const friendMarkup=F.modalMarkup(m);if(friendMarkup!==null)return friendMarkup;
 if(!m.type.startsWith('groups-'))return null;const s=data();if(!s)return api.sheet('Groups',empty('Storage unavailable',S.error()));const g=s.groups.find(g=>g.id===(m.groupId||m.id));
 if(m.type.startsWith('groups-module-'))return modules.sheet(m,s,g);
 if(['groups-card-options','groups-feed-options','groups-goals','groups-members','groups-add-friends','groups-member-manage','groups-member-remove','groups-delete','groups-demo-remove'].includes(m.type)&&(!g||!D.membership(s,g.id)))return api.sheet('Group unavailable',empty('This group is no longer available'));
 if(m.type==='groups-demo-remove')return api.sheet('Remove demo community?',`<p>Remove this demo group, its sample posts, goals and demo friends from this device?</p><p class="sheet-note">Practice posts you added to this demo group will also be removed. Your other groups, profile and workout history are kept.</p>${b('groups-demo-remove','Remove demo community','danger full',attr(m.id))}`);
 if(m.type==='groups-find-friends'){
  if(S.connected?.())return api.sheet('Add friends','<p class="sheet-note">Exchange activity codes in both directions to add each other to Friends. Your mutual connections can be added to groups.</p>'+window.WorkoutFriendPresence.link());
  const people=D.people(s).filter(p=>!D.friendIds(s).includes(p.id));return api.sheet('Add friends',`<p class="sheet-note">Add someone from your groups, or connect a friend using their activity code.</p>${window.WorkoutFriendPresence.link()}${people.length?people.map(p=>friendRow(p,true)).join(''):empty('No more people to add','Members of your groups will appear here.')}${b('groups-demo-friends',D.people(s).some(p=>p.demo)?'Add demo friends':'Open demo friends','secondary full')}`);}
 if(m.type==='groups-card-options'){const rights=D.permissions(s,g.id);return api.sheet(g.title,`<div class="action-list">${b('groups-edit',api.icon(rights.manage?'edit':'info')+`<span>${rights.manage?'Edit group':'Group details'}</span>`,'',attr(g.id))}${groupFeedToggle(g)}${rights.admin?b('groups-delete-prompt',api.icon('trash')+'<span>Delete group</span>','red',attr(g.id)):''}</div>`);}
 if(m.type==='groups-feed-options')return api.sheet('Feed options',`<div class="group-options-section"><h3>Group</h3>${groupFeedToggle(g)}<div class="action-list">${b('groups-members','Members','group-option-row',attr(g.id))}${b('groups-goals','Goals','group-option-row',attr(g.id))}${b('groups-compose','Post','group-option-row',attr(g.id))}</div></div><div class="group-options-section"><h3>Show</h3><div role="group" aria-label="Feed content">${[['all','Everything'],['workout','Workouts'],['discussion','Discussions'],['poll','Polls'],['conversation','Conversations'],['highlights','Highlights']].map(([value,label])=>b('groups-filter',`<span>${label}</span>${filter===value?api.icon('check'):''}`,'group-option-row',`data-filter="${value}" aria-pressed="${filter===value}"`)).join('')}</div></div><div class="group-options-section"><h3>Sort</h3>${[['newest','Newest first'],['oldest','Oldest first']].map(([value,label])=>b('groups-sort',`<span>${label}</span>${sort===value?api.icon('check'):''}`,'group-option-row',`data-sort="${value}" aria-pressed="${sort===value}"`)).join('')}</div><details class="group-options-about"><summary>About this group</summary><p class="sheet-note">${g.demo?'Demo community · All nine people and their activity are fictional. This practice space does not read or change your workout history.':S.connected?.()?'Group members can see posts and challenges. Add people from your connected friends.':'Only you can access this group for now. Invitations come later. Saved on this device, separately from workout sync.'}</p>${b('groups-edit','Group settings','group-option-row',attr(g.id))}</details>`,'',true);
 if(m.type==='groups-edit')return m.id&&!g?api.sheet('Group unavailable',empty('This group was deleted')):groupEditor(m,g,s);
 if(['groups-members','groups-add-friends','groups-member-manage','groups-member-remove','groups-delete'].includes(m.type)&&!g)return api.sheet('Group unavailable',empty('This group was deleted'));
 if(m.type==='groups-members')return membersMarkup(g,s);
 if(m.type==='groups-add-friends'){
  if(!D.permissions(s,g.id).manage)return api.sheet('Add friends',empty('Admin or Co-admin access required'));
  const friends=D.people(s).filter(p=>D.friendIds(s).includes(p.id)),available=friends.filter(p=>!D.membership(s,g.id,p.id));
  return api.sheet('Add friends',`<p class="sheet-note">Add friends to ${esc(g.title)} as members. ${S.connected?.()?'They will be able to see the group’s posts immediately.':'Only the local preview will change.'}</p>${available.length?`<div class="group-members-list">${available.map(p=>`<div class="group-member-row"><div class="group-member-person">${A.markup(C.display(p))}<span><strong>${personName(p.id,p.name)}</strong>${p.demo?'<small>Demo · Fictional profile</small>':''}</span></div>${b('groups-member-add','Add','secondary',`${attr(g.id)} data-user="${esc(p.id)}" aria-label="Add ${esc(p.name)} to group"`)}</div>`).join('')}</div>`:empty(friends.length?'All your friends are already members':'No friends to add',friends.length?'New friends will appear here.':'Add friends from Social → Friends first. Connected account invitations are not available yet.')}`);
 }
 if(m.type==='groups-member-manage'){
  const member=D.membership(s,g.id,m.userId),rights=D.permissions(s,g.id);
  if(!member||!D.canManageMember(s,g.id,m.userId))return api.sheet('Member',empty('Member management unavailable'));
  return api.sheet('Manage member',`<div class="group-member-person">${A.markup(personFor(m.userId))}<span><strong>${personName(m.userId)}</strong><small>${roleLabel(D.role(s,g.id,m.userId))}</small></span></div>${rights.admin?`<p class="sheet-note">Co-admins can edit the group, add friends, remove regular members and moderate posts. Only the Admin can change roles or delete the group.</p>${b('groups-member-role',member.role==='coadmin'?'Make Member':'Make Co-admin','secondary full',`${attr(g.id)} data-user="${esc(m.userId)}" data-role="${member.role==='coadmin'?'member':'coadmin'}"`)}`:'<p class="sheet-note">Co-admins can remove regular members. Role changes belong to the Admin.</p>'}${b('groups-member-remove-prompt','Remove from group','text-button full danger',`${attr(g.id)} data-user="${esc(m.userId)}"`)}`);
 }
 if(m.type==='groups-member-remove')return api.sheet('Remove member?',`<p>Remove <strong>${esc(name(m.userId))}</strong> from ${esc(g.title)}?</p><p class="sheet-note">They lose group access in this preview. Existing posts and replies stay. Your friendship and their workout history are unchanged.</p><div class="stack">${b('groups-member-remove','Remove member','danger-soft full',`${attr(g.id)} data-user="${esc(m.userId)}"`)}${b('close-modal','Cancel','secondary full')}</div>`);
 if(m.type==='groups-delete')return api.sheet('Delete group?',`<p>Permanently delete <strong>${esc(g.title)}</strong>?</p><p class="sheet-note">This removes the group, its posts, replies, polls, shared workout snapshots and group goals from this device. Your friends, personal goals and workout history stay.</p><p class="sheet-note">This cannot be undone in the app. Archive the group instead if you may want it back.</p><div class="stack">${b('groups-delete','Delete group','danger-soft full',attr(g.id))}${b('close-modal','Cancel','secondary full')}</div>`);
 if(m.type==='groups-compose'&&m.id&&(!g||!D.membership(s,g.id)))return api.sheet('Group unavailable',empty('This group is no longer available'));
 if(m.type==='groups-compose')return api.sheet(g?'New group post':'Training update',`<p class="sheet-note">${g?'Audience: '+esc(g.title):'Audience: Friends'} · ${S.connected?.()?'Shared online':'Local preview'}</p><div class="group-compose-types">${[['discussion','Discussion'],['poll','Poll'],['conversation','Conversation']].map(([k,l])=>b('groups-compose-kind',l,'secondary',`data-kind="${k}" ${attr(m.id)} aria-pressed="${(m.kind||'discussion')===k}"`)).join('')}</div><form id="groups-post-form" ${attr(m.id||'')} data-kind="${m.kind||'discussion'}"><label class="field">${m.kind==='poll'?'Question':'Title'}<input name="title" required maxlength="120" value="${esc(m.draft?.title||'')}" placeholder="${m.kind==='poll'?'When should we train?':'What’s on your mind?'}"></label><label class="field">${m.kind==='poll'?'Details (optional)':'Message'}<textarea name="body" rows="4" maxlength="4000" ${m.kind==='poll'?'':'required'}>${esc(m.draft?.body||'')}</textarea></label>${m.kind==='poll'?`<label class="field">Options (one per line, 2–6)<textarea name="options" rows="4" required placeholder="Saturday\nSunday">${esc(m.draft?.options||'')}</textarea></label>`:''}<button type="submit" class="primary full">${m.kind==='conversation'?'Start conversation':g?'Post to group':'Post to Friends'}</button></form>${g&&!g.demo?b('groups-share-pick','Share a completed workout','text-button full',attr(m.id)):''}`);
 if(m.type==='groups-workout-view'){
  const p=s.posts.find(p=>p.id===m.id&&p.kind==='workout'&&D.canViewPost(s,p));
  return p?.snapshot?workoutViewer(p):api.sheet('Workout unavailable',empty('This shared workout is no longer available.'));
 }
 if(m.type==='groups-post'){const p=s.posts.find(p=>p.id===m.id&&D.canViewPost(s,p));return api.sheet(p?.kind==='workout'?'Workout snapshot':p?.kind==='conversation'?'Conversation':'Post',p?postDetail(p,m.replyDraft):empty('This post was removed'),'',true);}
 if(m.type==='groups-post-options'){const p=s.posts.find(p=>p.id===m.id&&D.canViewPost(s,p));if(!p)return api.sheet('Post unavailable',empty('This post is no longer available'));return api.sheet('Post options',`${p.authorId===s.actorId&&p.kind==='workout'?b('groups-share','Edit post & audience','secondary full',attr(p.snapshot.sessionId)):''}<p class="sheet-note">Remove this post and its replies from ${p.groupId?'this group':'Friends'}? Your workout history stays. Automatic sharing will not recreate it.</p>${b('groups-post-delete','Remove post','danger full',attr(m.id))}`);}
 if(m.type==='groups-share-pick')return api.sheet('Share a workout',sessions().filter(v=>v.status==='completed').sort((a,b)=>b.started_at.localeCompare(a.started_at)).map(v=>b('groups-share',`<strong>${esc(v.name)}</strong><small>${esc(stamp(v.started_at))}</small>`,'group-workout-pick',`${attr(v.id)} data-group="${esc(m.id||'')}"`)).join('')||empty('No completed workouts yet'),'',true);
 if(m.type==='groups-share')return workoutPostEditor(m);
 if(m.type==='groups-goals'||m.type==='groups-my-goals'){
  const mine=m.type==='groups-my-goals',joined=new Set(s.participations.filter(p=>p.userId===s.actorId).map(p=>p.goalId)),goals=s.goals.filter(v=>(mine?(v.authorId===s.actorId&&!v.groupId)||joined.has(v.id):v.groupId===m.id)&&!!v.archived===!!m.archived);return api.sheet(mine?'Your goals · Alpha':'Group goals',`${b('groups-goal-create','Add goal','primary full',mine?'':`data-group="${esc(m.id||'')}"`)}<p class="sheet-note">${mine?'Personal targets and goals you have joined.':'Join a shared target to track your own progress on your profile.'}</p>${goalCards(goals)||empty(m.archived?'No archived goals':'No goals yet')}${b('groups-goal-archived',m.archived?'Active goals':'Archived goals','text-button full')}`,'',true);}
 if(m.type==='groups-goal-picker')return goalPicker();
 if(m.type==='groups-goal-start')return goalStarter(m);
 if(m.type==='groups-goal-widget-settings')return goalWidgetSettings();
 if(m.type==='groups-goal-edit')return api.sheet(m.id?'Edit goal':'New goal · Alpha',goalEditor(m),'',true);
 if(m.type==='groups-goal')return goalDetails(m.id);
 if(m.type==='groups-settings')return api.sheet('Groups & goals backup',backupContent());
 if(m.type==='groups-restore-confirm')return api.sheet('Restore Groups & goals',`<p>Replace this device’s Groups, friends and goals with the selected backup?</p><p class="sheet-note">${restoreDraft?.data.groups.length||0} groups · ${restoreDraft?.data.posts.length||0} posts · ${restoreDraft?.data.goals.length||0} goals. Workout history and profile settings will stay unchanged.</p>${b('groups-restore-confirm','Replace Groups & goals','danger full')}`);
 return null;
}
async function handleAction(action,d={},origin){
 if(action==='detail-chart-expand'&&origin?.closest('[data-goal-charts]')){const id=origin.closest('[data-goal-charts]').dataset.goalCharts,options=chartViews.get(id)||{};options.expanded=d.chart;chartViews.set(id,options);api.render();document.querySelector('[data-goal-charts] [data-action=detail-chart-expand]')?.focus({preventScroll:true});return true;}
 if(window.WorkoutActivityFeed.handle(action))return true;
 if(await window.WorkoutSharing.handle(action,d))return true;
 if(await window.WorkoutFriendPresence.handle(action,d))return true;
 if(await window.WorkoutFriendInvites.handle(action,d))return true;
 if(await F.handleAction(action,d,origin))return true;
 if(!action.startsWith('groups-'))return false;
 if(action.startsWith('groups-module-')){await modules.action(action,d,origin);return true;}
 if(['groups-members','groups-add-friends','groups-delete-prompt','groups-member-manage'].includes(action))saveGroupDraft();
 if(api.getModal()?.type==='groups-feed-options'&&['groups-members','groups-goals','groups-compose','groups-edit'].includes(action))api.closeModal(true);
 switch(action){
 case 'groups-feed-settings':open('feed-settings');break;
 case 'groups-photo-remove':saveWorkoutDraft();api.getModal().draft.photo='';api.renderModal();break;
 case 'groups-demo-remove-prompt':open('demo-remove',{id:d.id});break;
 case 'groups-demo-remove':await run('demo-remove',{id:d.id});groupId=null;api.closeModal(true);api.render();api.toast('Demo community removed');break;
 case 'groups-section':case 'groups-view':{captureSocialContent(d.view);captureSocialUnderline(d.view);window.WorkoutMotion?.settle(null,'tab:groups:');setSocialView(d.view);api.render();document.querySelector('.social-section[aria-current=page]')?.focus({preventScroll:true});window.scrollTo(0,0);break;}
 case 'groups-find-friends':if(window.WorkoutFriendInvites.available())await window.WorkoutFriendInvites.open();else open('find-friends');break;

 case 'groups-friends-letter':jumpToFriends(d.letter);break;
 case 'groups-friend-activity':open('workout-view',{id:d.id,restoreSelector:`${origin?.classList.contains('group-post-title')?'.group-post-title':':not(.group-post-title)'}[data-action="groups-friend-activity"][data-id="${CSS.escape(d.id)}"]`});break;
 case 'groups-demo-friends':{
  await S.setDemoFriends(true,sessions(),true);
  setSocialView('friends',{resetSearch:true});
  api.closeModal(true);api.setTab('groups');api.render();
  document.querySelector('.social-section[aria-current=page]')?.focus({preventScroll:true});
  break;
 }
 case 'groups-friend-add':case 'groups-friend-remove':if(action==='groups-friend-remove')await window.WorkoutFriendPresence.remove(d.id);if(api.getModal()?.type==='share-options')api.closeModal();await run(action==='groups-friend-add'?'friend-add':'friend-remove',{id:d.id});refresh();api.toast(action==='groups-friend-add'?'Friend added on this device':'Friend removed');break;
 case 'groups-person-group':setSocialView('groups');enterGroup(d.id);api.closeModal(true);api.render();window.scrollTo(0,0);break;
 case 'groups-card-options':open('card-options',{id:d.id,restoreSelector:`[data-action="groups-card-options"][data-id="${CSS.escape(d.id)}"]`});break;
 case 'groups-feed-options':open('feed-options',{id:d.id});break;
 case 'groups-sort':sort=d.sort==='oldest'?'oldest':'newest';limit=30;api.closeModal(true);api.render();break;
 case 'groups-profile-goals-toggle':profileGoalsExpanded=!profileGoalsExpanded;api.render();document.querySelector('[data-action="groups-profile-goals-toggle"]')?.focus({preventScroll:true});break;
 case 'groups-description':descriptionExpanded=!descriptionExpanded;api.render();document.querySelector('[data-action="groups-description"]')?.focus({preventScroll:true});break;
 case 'groups-open':{socialView='groups';const g=data().groups.find(g=>g.id===d.id);if(g?.archived){api.toast('Restore this group to open it');break;}enterGroup(d.id);api.render();window.scrollTo(0,0);break;}
 case 'groups-page':{
  if(!groupId||!['overview','activity'].includes(d.page)||d.page===groupPage)break;
  groupScroll[groupPage]=window.scrollY;
  groupPage=d.page;
  api.render();
  window.scrollTo({top:groupScroll[groupPage],behavior:'instant'});
  document.querySelector('.group-page-nav [aria-current=page]')?.focus({preventScroll:true});
  break;
 }
 case 'groups-back':groupId=null;api.render();window.scrollTo(0,0);break;
 case 'groups-new':{const g=data()?.groups.find(g=>g.id===groupId&&!g.archived&&D.membership(data(),g.id));if(g)open('compose',{id:g.id,kind:'discussion'});else open('edit');break;}
 case 'groups-delete-prompt':open('delete',{id:d.id});break;
 case 'groups-delete':await run('group-delete',{id:d.id});groupId=null;api.closeModal(true);api.render();api.toast('Group deleted');break;
 case 'groups-add-friends':open('add-friends',{id:d.id});break;
 case 'groups-member-add':await run('member-add',{id:d.id,userId:d.user});api.renderModal();api.toast('Friend added to group');break;
 case 'groups-member-manage':open('member-manage',{id:d.id,userId:d.user});break;
 case 'groups-member-role':await run('member-role',{id:d.id,userId:d.user,role:d.role});api.renderModal();api.toast('Role updated');break;
 case 'groups-member-remove-prompt':open('member-remove',{id:d.id,userId:d.user});break;
 case 'groups-member-remove':{let parent=api.getModal()?.returnTo;while(parent&&parent.type!=='groups-members')parent=parent.returnTo;await run('member-remove',{id:d.id,userId:d.user});api.openModal(parent||{type:'groups-members',id:d.id});api.render();api.toast('Member removed');break;}
 case 'groups-create':open('edit');break;
 case 'groups-edit':open('edit',{id:d.id});break;
 case 'groups-archive':await run('group-archive',{id:d.id});api.closeModal(true);groupId=null;api.render();break;
 case 'groups-archived':archived=!archived;api.render();break;
 case 'groups-demo':enterGroup(await run('demo'));api.render();window.scrollTo(0,0);break;
 case 'groups-members':open('members',{id:d.id});break;
 case 'groups-goals':open('goals',{id:d.id});break;
 case 'groups-my-goals':await api.showGoals();break;
 case 'groups-filter':filter=d.filter;limit=30;api.closeModal(true);api.render();break;
 case 'groups-more':limit+=30;api.render();break;
 case 'groups-compose':open('compose',{id:d.id,kind:'discussion'});break;
 case 'groups-compose-kind':{const form=document.querySelector('#groups-post-form'),m=api.getModal();m.draft={...m.draft,...Object.fromEntries(new FormData(form))};m.kind=d.kind;api.renderModal();break;}
 case 'groups-post-open':open('post',{id:d.id,restoreSelector:`[data-action="groups-post-open"][data-id="${CSS.escape(d.id)}"]`});break;
 case 'groups-post-options':open('post-options',{id:d.id});break;
 case 'groups-post-delete':await run('post-delete',{id:d.id});api.closeModal(true);api.render();break;
 case 'groups-react':await run('react',{id:d.id});refresh();break;
 case 'groups-vote':await run('vote',{id:d.id,option:Number(d.option)});refresh();break;
 case 'groups-workout-page':{const pages=origin.closest('article').querySelector('.activity-pages');pages.scrollLeft=Number(d.page)*pages.clientWidth;break;}
 case 'groups-share-pick':open('share-pick',{id:d.id});break;
 case 'groups-share':open('share',{id:d.id,groupId:d.group});break;
 case 'groups-goal-picker':open('goal-picker',{presetId:window.WorkoutPreferences.get().dashboard.activePresetId,restoreSelector:'[data-action=groups-goal-picker]'});break;
 case 'groups-goal-start':if(api.getTab()!=='goals'&&!await api.showGoals())break;open('goal-start',{focusOnSave:false});break;
 case 'groups-goal-choose-exercise':{const m=api.getModal(),form=document.getElementById('groups-goal-form')||document.getElementById('groups-goal-start-form');if(!form)break;const draft=Object.fromEntries(new FormData(form));if(draft.target)draft.target=draft.kind==='weight'?T.toStored(draft.target,'weight'):Number(draft.target);m.draft=draft;window.WorkoutExercisePicker.open({singleSelect:true,selected:draft.exerciseId?[draft.exerciseId]:[],pickerMeasurement:draft.kind==='weight'?'weight_reps':null,returnTo:m,restoreSelector:'[data-action="groups-goal-choose-exercise"]',onSelect:exercise=>{m.draft.exerciseId=exercise.id;api.openModal(m);}});break;}
 case 'groups-goal-bench-example':{if(api.getTab()!=='goals'&&!await api.showGoals())break;const m=api.getModal();const exercise=benchExercise();if(!exercise){api.toast('Bench press is unavailable. Choose another exercise.');break;}const form=document.getElementById('groups-goal-start-form'),draft=form?Object.fromEntries(new FormData(form)):m?.draft||{};open('goal-start',{focusOnSave:false,draft:{...draft,intent:'strength',exerciseId:exercise.id}});break;}
 case 'groups-goal-custom':open('goal-edit',{focusOnSave:false});break;
 case 'groups-goal-select':{const m=api.getModal();if(!focusPresetCurrent(m))break;if(d.id&&!ownGoals().some(e=>e.goal.id===d.id&&!e.goal.archived)){api.toast('This goal is no longer available');break;}if(saveFocus(d.id,m?.presetId)){api.closeModal(true);await api.showGoalDashboard();document.querySelector('[data-action=groups-goal-picker]')?.focus({preventScroll:true});}break;}
 case 'groups-goal-dashboard':{const p=window.WorkoutPreferences.get();if(!p.coreGoals||!p.coreDashboard){api.toast('Enable Goals and Dashboard to use goal tools.');break;}if(!ownGoals().some(e=>e.goal.id===d.id&&!e.goal.archived)){api.toast('This goal is no longer available');break;}if(saveFocus(d.id,p.dashboard.activePresetId))await api.showGoalDashboard();break;}
 case 'groups-goal-collapse':{const entry=dashboardFocus();if(entry&&saveFocus(entry.goal.id,window.WorkoutPreferences.get().dashboard.activePresetId,focusSettings().collapsed!==true)){api.render();document.querySelector('[data-action=groups-goal-collapse]')?.focus({preventScroll:true});}break;}
 case 'groups-goal-workspace':await api.showGoals();break;
 case 'groups-goal-primary':await run('goal-primary',{id:d.id});refresh();api.toast('Primary goal updated');break;
 case 'groups-goal-match-preview':await window.WorkoutLibraryBrowser.reviewGoalMatch(d.id);break;
 case 'groups-goal-filter':if(['active','achieved','archived'].includes(d.filter)){goalFilter=d.filter;api.render();document.querySelector(`[data-action=groups-goal-filter][data-filter="${goalFilter}"]`)?.focus({preventScroll:true});}break;
 case 'groups-goal-widget-settings':open('goal-widget-settings',{presetId:window.WorkoutPreferences.get().dashboard.activePresetId});break;
 case 'groups-goal-template':{const goal=data().goals.find(g=>g.id===d.id),template=api.getData().templates.find(t=>t.id===goal?.templateId&&!t.archived&&!t.adaptive);if(!template||!window.WorkoutPreferences.get().templates){api.toast('Linked template is unavailable');break;}api.openModal({type:'template-preview',id:template.id,returnTo:api.getModal()});break;}
 case 'groups-goal-exercise':{const goal=data().goals.find(g=>g.id===d.id);if(goal&&D.goalIntent(goal)==='strength'&&api.getData().exercises.some(e=>e.id===goal.exerciseId))api.openModal({type:'detail',id:goal.exerciseId,tab:'analytics',returnTo:api.getModal()});break;}
 case 'groups-goal-create':if(!d.group&&api.getTab()!=='goals'&&!await api.showGoals())break;open('goal-edit',{groupId:d.group||null});break;
 case 'groups-goal-edit':open('goal-edit',{id:d.id});break;
 case 'groups-goal-open':if(api.getTab()==='groups'||api.getModal()?.type==='groups-goals')open('goal',{id:d.id});else await api.showGoals({id:d.id});break;
 case 'groups-goal-join':await run('goal-join',{id:d.id});api.toast('Goal added to your profile');refresh();break;
 case 'groups-goal-leave':await run('goal-leave',{id:d.id});refresh();break;
 case 'groups-goal-archive':await run('goal-archive',{id:d.id});refresh();break;
 case 'groups-goal-archived':api.getModal().archived=!api.getModal().archived;api.renderModal();break;
 case 'groups-settings':open('settings');break;
 case 'groups-backup':{const url=URL.createObjectURL(new Blob([JSON.stringify(S.backup(),null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`workout-groups-${D.day(Date.now())}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);break;}
 case 'groups-restore-confirm':if(!restoreDraft)throw Error('Choose a backup first');await S.restore(restoreDraft);restoreDraft=null;groupId=null;await reconcile();api.closeModal(true);api.render();api.toast('Groups and goals restored; automatic sharing is off');break;
 }
 return true;
}
async function submit(form){
 if(!form.id.startsWith('groups-'))return false;const values=Object.fromEntries(new FormData(form)),id=form.dataset.id;
 if(form.id==='groups-module-form'){modules.preview(form);return true;}
 if(form.id==='groups-group-form'){const fromCard=api.getModal()?.returnTo?.type==='groups-card-options',saved=await run('group-save',{...values,id:id||null,auto:values.auto==='on'});if(fromCard)groupId=null;else if(saved!==groupId)enterGroup(saved);api.closeModal(fromCard);api.render();if(fromCard)document.querySelector(`[data-action="groups-card-options"][data-id="${CSS.escape(saved)}"]`)?.focus({preventScroll:true});api.toast('Group saved');}
 if(form.id==='groups-post-form'){await run('post-create',{...values,kind:form.dataset.kind,groupId:id,options:(values.options||'').split('\n').map(s=>s.trim()).filter(Boolean)});api.closeModal(true);filter='all';api.render();}
 if(form.id==='groups-reply-form'){const post=api.getModal();await run('reply',{id,body:values.body});if(post)delete post.replyDraft;form.reset();api.renderModal();api.render();}
 if(form.id==='groups-share-form'){saveWorkoutDraft();if(api.getModal()?.photoLoading)throw Error('Wait for the photo to finish loading.');await run('workout-post',{sessionId:id,...api.getModal().draft});api.closeModal();api.render();api.toast('Workout post and audience saved');}
 if(form.id==='groups-goal-start-form'){const m=api.getModal();if(!focusPresetCurrent(m))return true;const exercise=api.getData().exercises.find(e=>e.id===values.exerciseId&&!e.archived);if(values.intent==='strength'&&!exercise)throw Error('Choose an available exercise');const title=values.intent==='strength'?`Improve strength · ${exercise.name}`:directionNames[values.intent];const goalId=await run('goal-save',{...values,title:title?.slice(0,100),kind:'direction',startDay:D.day(Date.now())});api.closeModal(true);await api.showGoals({id:goalId});}
 if(form.id==='groups-goal-form'){const m=api.getModal();if(m?.focusOnSave&&!focusPresetCurrent(m))return true;if(values.kind==='weight')values.target=T.toStored(values.target,'weight');const goalId=await run('goal-save',{...values,id:id||null,groupId:form.dataset.group||null,join:values.join==='on'});const parent=m?.returnTo?.type==='groups-goal'&&m.returnTo.id===goalId?m.returnTo.returnTo:m?.returnTo;if(api.getTab()==='goals'){api.closeModal(true);await api.showGoals({id:goalId});}else{api.openModal({type:'groups-goal',id:goalId,returnTo:parent});api.render();}}
 if(form.id==='groups-goal-widget-form'){const previous=goalSelection()||[],available=new Set(ownGoals().filter(e=>!e.goal.archived).map(e=>e.goal.id)),selected=new FormData(form).getAll('goal').filter(id=>available.has(id)),kept=previous.filter(id=>!available.has(id));if(!window.WorkoutPreferences.saveDashboardWidgetSettings('goals',{ids:values.mode==='selected'?[...new Set([...selected,...kept])]:null},api.getModal()?.presetId))return true;api.closeModal();api.render();}
 if(form.id==='groups-progress-form'){await run('goal-manual',{id,value:values.value});api.renderModal();api.render();}
 return true;
}
document.addEventListener('change',async event=>{const el=event.target;try{
 if(el.closest('#groups-module-form')){modules.change(el);return;}
 if(el.matches('[data-module-video]')){await modules.attach(el);return;}
 if(el.id==='social-demo-friends'){
  el.disabled=true;
  try{
   await S.setDemoFriends(el.checked,sessions());
   setSocialView('friends',{resetSearch:true});
  }finally{
   api.render();api.renderModal();
   document.getElementById('social-demo-friends')?.focus({preventScroll:true});
  }
  return;
 }
 if(el.id==='social-source'){
  await S.selectSource(el.value);
  setSocialView('activity',{resetSearch:true});
  api.render();api.renderModal();
  document.getElementById('social-source')?.focus({preventScroll:true});
  return;
 }
 if(el.matches('[data-friends-auto]')){await run('friends-auto',{enabled:el.checked});api.render();}
 if(el.matches('[data-group-feed]')){await run('feed-group',{id:el.dataset.groupFeed,show:el.checked});api.render();}
 if(el.matches('#groups-share-form input[name=friends],#groups-share-form input[name=group]')){saveWorkoutDraft();const d=api.getModal().draft,n=document.querySelector('[data-workout-audience-note]');if(n)n.textContent=d.friends||d.groupIds.length?'Each selected audience has its own conversation. You can manage this post from History.':'Only me · This workout will not appear in Activity or groups.';}
 if(el.matches('[data-workout-photo]')){const file=el.files[0];if(!file)return;saveWorkoutDraft();const m=api.getModal();m.photoLoading=true;el.disabled=true;const button=el.form.querySelector('[type=submit]'),status=el.form.querySelector('[data-photo-status]');button.disabled=true;status.textContent='Preparing photo…';try{const image=await readWorkoutPhoto(file);if(api.getModal()===m){saveWorkoutDraft();m.draft.photo=image;}}finally{m.photoLoading=false;if(api.getModal()===m)api.renderModal();}}
 if(el.matches('[data-groups-filter]')){filter=el.value;limit=30;api.render();document.querySelector('[data-groups-filter]')?.focus();}
 if(el.matches('[data-groups-enabled]')){localStorage.setItem('workout.groups.enabled',String(el.checked));if(!el.checked){api.leaveGroups();}api.render();if(['layout','groups'].includes(api.getModal()?.section))api.renderModal();}
 if(el.matches('[data-goal-matching]')){await run('goal-matching',{enabled:el.checked});refresh();document.querySelector('[data-goal-matching]')?.focus({preventScroll:true});}
 if(el.matches('[data-goal-limit]')){await run('goal-limit',{key:el.dataset.goalLimit,value:el.value});refresh();document.querySelector(`[data-goal-limit="${el.dataset.goalLimit}"]`)?.focus({preventScroll:true});}
 if(el.matches('[data-goal-intent]')){const m=api.getModal();m.draft={...Object.fromEntries(new FormData(el.form))};api.renderModal();document.querySelector('[data-goal-intent]')?.focus();}
 if(el.matches('[data-exchart-filter]')&&el.closest('[data-goal-charts]')){const id=el.closest('[data-goal-charts]').dataset.goalCharts,options=chartViews.get(id)||{};options[el.dataset.exchartFilter]=el.value;chartViews.set(id,options);api.render();document.querySelector('[data-goal-charts] [data-exchart-filter="'+el.dataset.exchartFilter+'"]')?.focus({preventScroll:true});}
 if(el.matches('[data-goal-kind]')){const form=el.form,m=api.getModal(),draft=Object.fromEntries(new FormData(form));draft.target=draft.target?draft.kind==='weight'?T.toStored(draft.target,'weight'):Number(draft.target):null;m.draft=draft;api.renderModal();}
 if(el.matches('#groups-goal-widget-form [name=goal]'))el.form.elements.mode.value='selected';
 if(el.matches('[data-groups-restore]')){const file=el.files[0];if(!file)return;if(file.size>48*1024*1024)throw Error('Choose a backup smaller than 48 MB');const value=JSON.parse(await file.text());D.validateBackup(value);restoreDraft=value;open('restore-confirm');}
 }catch(e){api.toast(e.message);if(el.matches('[data-friends-auto]'))el.checked=finishFriends(data());else if(el.matches('[data-group-feed]'))el.checked=!data()?.feedHiddenGroups.includes(el.dataset.groupFeed);else el.value='';}});
window.WorkoutGroupsUI={recipientPicker,tabToggle,showingArchived:()=>archived,pageKey,swipeState,previewView,finishAudience,prepareFinish,init,render,header,syncSocialUnderline,syncSocialContent,cancelSocialContent,goalsWorkspace,goalDetails,goalsDashboard,goalShortcut,dashboardFocus,goalBar,goalFocusPanel,goalExercisePanel,setSocialView,settingsContent,resetDescription,resetProfileGoals,modalMarkup,handleAction,submit,profileGoals,reconcile,enabled};
})();
