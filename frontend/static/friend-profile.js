/* Full-page shared profiles. No access to the owner's private workout store. */
(()=>{'use strict';
const D=window.WorkoutGroups,P=window.WorkoutProfile,A=window.WorkoutAvatars,C=window.WorkoutContactPhotos,T=window.WorkoutTracking;let api,current=null;
const esc=v=>api.esc(v),b=(...args)=>api.button(...args),ic=(action,icon,label,attrs='')=>b(action,api.icon(icon),'icon-button',`aria-label="${esc(label)}" ${attrs}`),dateTitle=day=>new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const shared=()=>current?D.sharedProfile(api.getSocial(),current.id):null;
function init(context){api=context;}
function open(id,origin){const person=D.people(api.getSocial()).find(p=>p.id===id);if(!person)return api.toast('Profile unavailable');if(current?.id===id){api.closeModal(true);api.render();window.scrollTo(0,0);return;}
 const preview=api.getModal()?.type==='groups-friend-preview'?api.getModal():null;
 const selector=preview?.restoreSelector||`[data-action="groups-person"][data-id="${CSS.escape(id)}"]${origin?.dataset.contact?'[data-contact="true"]':origin?.classList.contains('friend-open')?'.friend-open':origin?.classList.contains('friend-activity-author')?'.friend-activity-author':origin?.classList.contains('group-reply-author')?'.group-reply-author':'.group-author'}`;
 current={id,month:P.monthKey(Date.now()),day:null,limit:20,goals:false,returnTo:{profile:current,tab:api.getTab(),modal:preview?null:api.getModal(),scroll:preview?.scroll??window.scrollY,modalScroll:document.querySelector('#modal-root .sheet-content')?.scrollTop||0,selector}};api.closeModal(true);api.setTab('groups');api.render();window.scrollTo(0,0);document.querySelector('.friend-profile-name')?.focus({preventScroll:true});
}
function back(){const restore=current?.returnTo;current=restore?.profile||null;if(restore?.tab)api.setTab(restore.tab);api.render();window.scrollTo(0,restore?.scroll||0);if(restore?.modal){api.openModal(restore.modal);const content=document.querySelector('#modal-root .sheet-content');if(content)content.scrollTop=restore.modalScroll;}if(restore?.selector)(restore.modal?document.querySelector('#modal-root'):document.querySelector('#app'))?.querySelector(restore.selector)?.focus({preventScroll:true});}
function header(){return `<nav class="profile-back-row friend-profile-toolbar" aria-label="Friend profile navigation">${b('groups-person-back',`${api.icon('back')}<span>Back</span>`,'text-button','aria-label="Back"')}<div class="header-actions">${ic('screen-help','bulb','Explain this screen')}</div></nav>`;}
function goalCards(goals){return goals.map(g=>`<article class="friend-shared-goal"><strong>${esc(g.title)}</strong><p>${esc(g.kind==='weight'?T.format(g.value,'weight'):g.value)} / ${esc(g.kind==='weight'?T.format(g.target,'weight'):g.target)} ${esc(g.unit|| (g.kind==='workouts'?'workouts':g.kind==='weight'?T.unit('weight'):'milestones'))}<span>${g.met?'Achieved':'In progress'}</span></p><div class="friend-goal-track" role="progressbar" aria-label="${esc(g.title)}" aria-valuemin="0" aria-valuemax="${g.target}" aria-valuenow="${Math.min(g.target,g.value)}"><span style="width:${Math.min(100,Math.max(0,g.value/g.target*100))}%"></span></div><small>${esc(g.groupName)}</small></article>`).join('')||'<p class="sheet-note">No goals shared with you yet.</p>';}
function workoutCard(w){return `<article class="history-card friend-history-card">${b('groups-person-workout',`<span class="history-date">${esc(new Date(w.started_at).toLocaleString(undefined,{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}))}</span><h3>${esc(w.name)}</h3><span class="friend-history-stats">${w.minutes!=null?`${w.minutes} min · `:''}${w.exercises.reduce((n,e)=>n+e.sets.length,0)} working sets · ${w.exercises.length} exercises</span><span class="friend-history-exercises">${w.exercises.slice(0,3).map(e=>`<span><small>${e.sets.length} ×</small> ${esc(e.name)}</span>`).join('')}${w.exercises.length>3?`<small>+${w.exercises.length-3} more</small>`:''}</span><small class="friend-history-source">Shared in ${esc(w.groupName)}</small>`,'friend-workout-open',`data-id="${esc(w.postId)}"`)}</article>`;}
function render(){const s=shared();if(!s)return `<div class="empty"><h1>Profile unavailable</h1><p>This member is no longer in your local groups.</p></div>`;const p=s.person,friend=D.friendIds(api.getSocial()).includes(p.id),rows=P.completed(s.workouts),shown=current.day?rows.filter(w=>P.dayKey(w.started_at)===current.day):rows;
 return `<div class="profile-page friend-profile friend-profile-page"><section class="profile-identity friend-profile-heading">${b('groups-person-photo',`${A.markup(C.display(p))}<span class="profile-avatar-edit-mark">${api.icon('edit')}</span>`,'profile-avatar-button',`aria-label="Choose a photo for ${esc(p.name)}"`)}<div class="profile-name"><h1 class="friend-profile-name" tabindex="-1">${esc(p.name)}</h1><p>${p.demo?'Demo · Fictional profile':'Shared profile'}</p>${window.WorkoutFriendPresence.profile(p.id,p.demo)}${b(friend?'share-options':'groups-friend-add',friend?'Friend options ›':'Add friend','text-button profile-privacy-link',`data-id="${esc(p.id)}"`)}</div>${window.WorkoutProfileUI.statsMarkup(s)}</section>${window.WorkoutProfileWidgets.render({shared:s})}<section class="friend-profile-about"><h2>Groups in common</h2>${s.groups.map(g=>b('groups-person-group',`<span>${esc(g.title)}</span>${api.icon('chevron')}`,'friend-common-group',`data-id="${esc(g.id)}"`)).join('')||'<p class="sheet-note">No active groups in common.</p>'}</section></div>`;
}
function photoMarkup(m){const p=D.people(api.getSocial()).find(p=>p.id===m.id);if(!p)return api.sheet('Contact photo','<p>Profile unavailable.</p>');const d=m.draft;return api.sheet('Photo for '+p.name,`<p class="sheet-note">Your personal image is visible only to you. Their profile image stays unchanged.</p><div class="contact-photo-choices" role="group" aria-label="Image to display">${b('groups-person-photo-mode',`${A.markup(p)}<strong>Their image</strong>`,'contact-photo-choice',`data-mode="profile" aria-pressed="${d.mode==='profile'}"`)}${b('groups-person-photo-mode',`${d.photo?A.markup({...p,photo:d.photo}):`<span class="contact-photo-placeholder">${api.icon('profile')}</span>`}<strong>My image</strong>`,'contact-photo-choice',`data-mode="personal" aria-pressed="${d.mode==='personal'}" ${d.photo?'':'disabled'}`)}</div><label class="secondary avatar-upload">${d.photo?'Replace my image':'Upload my image'}<input type="file" accept="image/jpeg,image/png,image/webp" data-contact-photo-upload aria-label="Upload personal contact image" ${m.uploading?'disabled':''}></label>${d.photo?b('groups-person-photo-remove','Remove my image','text-button full'):''}<p class="sheet-note">JPG, PNG or WebP, up to 10 MB. Saved only on this device; not included in shared profiles or Social backups.</p>${m.error?`<p class="avatar-upload-error" role="alert">${esc(m.error)}</p>`:''}<p class="avatar-save-status" role="status">${m.uploading?'Preparing image…':'Your choice changes after you save.'}</p>${b('groups-person-photo-save','Save photo choice','primary full',m.uploading?'disabled':'')}`,'',true);}
function previewMarkup(id){
 const social=api.getSocial(),shared=D.friendIds(social).includes(id)&&D.sharedProfile(social,id);
 if(!shared)return api.sheet('Profile unavailable','<p class="sheet-note">This friend is no longer available.</p>');
 const person=shared.person,latest=P.completed(shared.workouts)[0];
 const activity=`<div class="friend-preview-identity">${A.markup(C.display(person),'friend-avatar')}${window.WorkoutFriendPresence.profile(id,person.demo)}</div>`;
 const workout=latest?`<strong>${esc(latest.name)}</strong><p class="sheet-note">${esc(new Date(latest.started_at).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}))}${latest.minutes!=null?' · '+esc(latest.minutes)+' min':''}</p>`:'<p class="sheet-note">No shared workouts yet.</p>';
 return api.sheet(person.name,activity+`<section class="friend-preview-workout"><h3>Latest shared workout</h3>${workout}</section>`,b('groups-person-full','View full profile','primary full'));
}
function modalMarkup(m){
 if(m.type==='groups-friend-preview')return previewMarkup(m.id);
 if(m.type==='friend-sessions')return api.sheet('Shared sessions',shared()?.workouts.map(workoutCard).join('')||'<p>No sessions shared with you.</p>','',true);
 if(m.type==='friend-contact-photo')return photoMarkup(m);if(m.type==='friend-shared-goals')return api.sheet('Shared goals',goalCards(shared()?.goals||[]),'',true);return null;}
async function handleAction(action,d,origin){if(!action.startsWith('groups-person-'))return false;
 switch(action){
 case 'groups-person-preview':{
  const row=origin?.dataset.contact?'[data-contact="true"]':'.training-contact';
  api.openModal({type:'groups-friend-preview',id:d.id,scroll:window.scrollY,restoreSelector:`[data-action="groups-person-preview"][data-id="${CSS.escape(d.id)}"]${row}`});
  break;
 }
 case 'groups-person-full':{
  const m=api.getModal();
  if(m?.type==='groups-friend-preview'&&D.friendIds(api.getSocial()).includes(m.id))open(m.id);
  break;
 }
 case 'groups-person-back':back();break;
 case 'groups-person-common':document.querySelector('.friend-profile-about')?.scrollIntoView({block:'start'});break;
 case 'groups-person-sessions':api.openModal({type:'friend-sessions'});break;
 case 'groups-person-photo':api.openModal({type:'friend-contact-photo',id:current.id,draft:C.read(current.id)});break;
 case 'groups-person-photo-mode':{const m=api.getModal();if(m?.type==='friend-contact-photo'&&['profile','personal'].includes(d.mode)&&(d.mode==='profile'||m.draft.photo)){m.draft.mode=d.mode;api.renderModal();}break;}
 case 'groups-person-photo-remove':{const m=api.getModal();if(m?.type==='friend-contact-photo'){m.token=(m.token||0)+1;m.uploading=false;m.draft={photo:'',mode:'profile'};m.error='';api.renderModal();}break;}
 case 'groups-person-photo-save':{const m=api.getModal();if(m?.type!=='friend-contact-photo'||m.uploading)break;try{await C.save(m.id,m.draft);api.closeModal();api.render();api.toast('Contact photo saved only for you');}catch(e){m.error=e.message;api.renderModal();}break;}
 case 'groups-person-month-prev':current.month=P.shiftMonth(current.month,-1);current.day=null;current.limit=20;api.render();break;
 case 'groups-person-month-next':if(current.month<P.monthKey(Date.now()))current.month=P.shiftMonth(current.month,1);current.day=null;current.limit=20;api.render();break;
 case 'groups-person-month-current':current.month=P.monthKey(Date.now());current.day=null;current.limit=20;api.render();break;
 case 'groups-person-day':{const c=P.calendar(shared()?.workouts||[],current.month);if(c.days.some(v=>v.key===d.day&&!v.future)){current.day=current.day===d.day?null:d.day;current.limit=20;api.render();document.querySelector(`[data-action="groups-person-day"][data-day="${d.day}"]`)?.focus({preventScroll:true});}break;}
 case 'groups-person-clear-day':current.day=null;current.limit=20;api.render();break;
 case 'groups-person-more':current.limit+=20;api.render();break;
 case 'groups-person-workout':{if(shared()?.workouts.some(w=>w.postId===d.id))api.openModal({type:'groups-post',id:d.id,returnTo:api.getModal(),restoreSelector:`[data-action="groups-person-workout"][data-id="${CSS.escape(d.id)}"]`});break;}
 case 'groups-person-goals-toggle':current.goals=!current.goals;api.render();document.querySelector('[data-action=groups-person-goals-toggle]')?.focus({preventScroll:true});break;
 case 'groups-person-goals':api.openModal({type:'friend-shared-goals'});break;
 default:return false;}return true;
}
document.addEventListener('change',async event=>{const m=api?.getModal();if(!event.target.matches('[data-contact-photo-upload]')||m?.type!=='friend-contact-photo')return;const file=event.target.files[0];if(!file)return;const token=m.token=(m.token||0)+1;m.uploading=true;m.error='';api.renderModal();try{const photo=await window.WorkoutProfileUI.prepareImage(file);if(api.getModal()===m&&m.token===token)m.draft={photo,mode:'personal'};}catch(e){if(api.getModal()===m&&m.token===token)m.error=e.message;}finally{if(api.getModal()===m&&m.token===token){m.uploading=false;api.renderModal();document.querySelector('[data-action=groups-person-photo-save]')?.focus();}}});
window.WorkoutFriendProfile={init,open,header,render,modalMarkup,handleAction,pageKey:()=>current&&'person:'+current.id,active:()=>!!current,clear:()=>{current=null;}};
})();
