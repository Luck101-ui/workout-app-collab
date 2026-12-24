/* Profile presentation reuses the application's saved history and detail actions. */
(()=>{'use strict';
const P=window.WorkoutProfile,T=window.WorkoutTracking,A=window.WorkoutAvatars;let api,draft=null;
const view={month:P.monthKey(Date.now()),day:null,limit:20};
function init(context){api=context;window.WorkoutProfileWidgets.init(context);}
const esc=value=>api.esc(value),button=(...args)=>api.button(...args);
const iconButton=(action,im,label,attrs='')=>button(action,api.icon(im),'icon-button',`aria-label="${esc(label)}" title="${esc(label)}" ${attrs}`);
function dateTitle(day){return new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric'});}
function calendarMarkup(rows=api.getData().sessions,calendarView=view,options={}){
 const prefix=options.prefix||'profile',now=options.now??Date.now();
 // Library samples use the same calendar without interactive controls or personal data.
 const cell=(action,label,cls='',attrs='',disabled=false)=>options.preview?`<span class="${esc(cls)}"${disabled?' aria-disabled="true"':''}>${label}</span>`:button(action,label,cls,`${attrs}${disabled?' disabled':''}`);
 const arrow=(direction,label,disabled=false)=>cell(prefix+'-month-'+direction,api.icon('back'),'icon-button'+(direction==='next'?' profile-calendar-next':''),`aria-label="${esc(label)}" title="${esc(label)}"`,disabled);
 const c=P.calendar(rows,calendarView.month,now),month=P.monthDate(calendarView.month).toLocaleDateString(undefined,{month:'long',year:'numeric'}),current=P.monthKey(now);
 return `<section class="profile-calendar" aria-label="${esc(options.label||'Workout calendar')}"><div class="profile-month"><h2>${esc(month)}</h2><div class="row">${arrow('prev','Previous month')}${arrow('next','Next month',calendarView.month>=current)}</div></div><div class="profile-calendar-grid"><div class="profile-weekdays" aria-hidden="true">${['M','T','W','T','F','S','S'].map(d=>`<span>${d}</span>`).join('')}</div><div class="profile-days" style="--calendar-weeks:${Math.ceil((c.offset+c.days.length)/7)}">${'<span aria-hidden="true"></span>'.repeat(c.offset)}${c.days.map(d=>cell(prefix+'-day','','profile-day'+(d.count?' trained':'')+(d.today?' today':''),`data-day="${d.key}" aria-label="${esc(dateTitle(d.key)+', '+d.count+(options.shared?' shared workout':' workout')+(d.count===1?'':'s'))}" title="${esc(dateTitle(d.key)+', '+d.count+(options.shared?' shared workout':' workout')+(d.count===1?'':'s'))}" aria-pressed="${calendarView.day===d.key}" ${d.today?'aria-current="date"':''}`,d.future)).join('')}</div></div><div class="profile-calendar-caption"><span>${c.workouts} ${options.shared?'shared ':''}workout${c.workouts===1?'':'s'} · ${c.trainingDays} training day${c.trainingDays===1?'':'s'}</span>${calendarView.month!==current?cell(prefix+'-month-current','This month'):''}</div></section>`;
}
function statsMarkup(shared){
 if(shared){
  const item=(label,n,action,description)=>button(action,`<strong>${n==null?'—':n.toLocaleString()}</strong><span>${label}</span>`,'profile-stat',`aria-label="${description}${n==null?'':': '+n}"${n==null?' disabled':''}`);
  const count=window.WorkoutSharing.friendCount(shared.person.id);
  return `<nav class="profile-stats" aria-label="Shared profile statistics"><div class="profile-stat" data-friend-count="${esc(shared.person.id)}" aria-label="${count==null?'Friend count private':'Connected friends: '+count}"><strong>${count==null?'—':count.toLocaleString()}</strong><span>Friends</span></div>${item('Groups',shared.groups.length,'groups-person-common','Groups in common')}${item('Sessions',shared.workouts.length,'groups-person-sessions','Shared sessions')}</nav><small class="shared-stat-note">Groups in common · Sessions shared with you</small>`;
 }
 const social=window.WorkoutGroupsStore.get(),G=window.WorkoutGroups;
 const friends=social?G.friendDirectory(social).total:null,groups=social?social.groups.filter(g=>!g.archived&&G.membership(social,g.id)).length:null;
 // Match History: completed imports count even while their dates need review.
 const completed=(api.getData().sessions||[]).filter(s=>s.status==='completed').length;
 const stat=(action,count,label)=>button(action,`<strong>${count===null?'—':count.toLocaleString()}</strong><span>${label}</span>`,'profile-stat',`aria-label="${esc(label+': '+(count===null?'unavailable':count.toLocaleString()))}"`);
 return `<nav class="profile-stats" aria-label="Profile statistics">${stat('profile-friends',friends,'Friends')}${stat('profile-groups',groups,'Groups')}${stat('profile-sessions',completed,'Sessions')}</nav>`;
}
function toolbar(){
 const editing=window.WorkoutProfileWidgets.isEditing();
 const edit=editing?button('profile-edit','Done','text-button profile-edit-done'):iconButton('profile-edit','edit','Edit profile');
 return `<nav class="profile-back-row" aria-label="Profile navigation">${button('profile-back',`${api.icon('back')}<span>Back</span>`,'text-button','aria-label="Back"')}<div class="header-actions">${iconButton('screen-help','bulb','Explain this screen','aria-haspopup="dialog"')}${edit}${editing?iconButton('profile-widget-add','plus','Add widgets','aria-haspopup="dialog"'):iconButton('settings','settings','Settings')}</div></nav>`;
}
function identityMarkup(){
 const editing=window.WorkoutProfileWidgets.isEditing(),p=editing?(draft||P.read()):P.read();
 const subtitle=p.name?'':'Add your profile name';
 const names=editing?`<form id="profile-inline-form"><h1><input name="profile_name" id="profile-name-input" data-profile-inline="name" value="${esc(p.name)}" placeholder="Your profile" aria-label="Profile name" maxlength="50" autocomplete="nickname"></h1><p><input name="full_name" id="profile-full-name-input" data-profile-inline="fullName" value="${esc(p.fullName)}" placeholder="${subtitle||'Add your name'}" aria-label="Name, optional" maxlength="80" autocomplete="name"></p><button type="submit" hidden>Done</button></form>`:`<h1>${esc(p.name||'Your profile')}</h1><p>${esc(p.fullName||subtitle)}</p>`;
 return `${button('profile-avatar-open',A.markup(P.read()),'profile-avatar-button','aria-label="Change profile avatar"')}<div class="profile-name">${names}${button('privacy-open','Privacy','text-button profile-privacy-link')}</div>${statsMarkup()}`;
}
function render(){return `<div class="profile-page"><section class="profile-identity ${window.WorkoutProfileWidgets.isEditing()?'is-editing':''}" aria-label="Your profile">${identityMarkup()}</section>${window.WorkoutProfileWidgets.render()}</div>`;}
function prepareEditing(editing){
 if(editing){draft={name:P.read().name,fullName:P.read().fullName};return true;}
 try{if(draft)P.save({...P.read(),...draft});draft=null;return true;}
 catch(e){api.toast('Could not save your profile on this device. Try Done again.');return false;}
}
function editingChanged(){
 const identity=document.querySelector('#app .profile-identity'),nav=document.querySelector('#app .profile-back-row');
 if(identity){identity.innerHTML=identityMarkup();identity.classList.toggle('is-editing',window.WorkoutProfileWidgets.isEditing());}if(nav)nav.outerHTML=toolbar();
 window.WorkoutProfileWidgets.layoutControls();
}
function modalMarkup(m){
 const widget=window.WorkoutProfileWidgets.modalMarkup(m);if(widget!==null)return widget;
 if(m.type==='profile-avatar')return avatarPicker(m);
 if(m.type==='profile-edit'){const p=m.draft||P.read();return api.sheet('Edit profile',`<div class="avatar-picker-preview">${A.markup(p)}${button('profile-avatar-open','Change avatar','text-button')}</div><form id="profile-form"><label class="field">Profile name<input name="profile_name" id="profile-name-input" value="${esc(p.name)}" placeholder="The name you want to use" maxlength="50" required autocomplete="nickname"></label><label class="field">Name <span class="muted">Optional</span><input name="full_name" value="${esc(p.fullName)}" maxlength="80" autocomplete="name"></label><p class="sheet-note">Saved on this device. Your profile is private.</p><button class="primary full" type="submit">Save profile</button></form>`);}
 return null;
}
function handleAction(action,d={}){
 if(window.WorkoutProfileWidgets.handleAction(action,d))return true;
 switch(action){
 case 'profile-avatar-open':{const parent=api.getModal();if(parent?.type==='profile-edit'){const values=new FormData(document.querySelector('#profile-form'));parent.draft={...P.read(),name:String(values.get('profile_name')||''),fullName:String(values.get('full_name')||'')};}api.openModal({type:'profile-avatar',draft:{...P.read()},returnTo:parent});return true;}
 case 'profile-avatar-default':{const m=api.getModal();if(m?.type==='profile-avatar'){m.uploadToken=(m.uploadToken||0)+1;m.uploading=false;m.draft.avatar=A.defaultId;m.draft.avatarChosen=false;m.draft.photo='';m.error='';api.renderModal();}return true;}
 case 'profile-avatar-select':{const m=api.getModal();if(m?.type==='profile-avatar'&&A.valid(d.avatar)){m.uploadToken=(m.uploadToken||0)+1;m.uploading=false;m.draft.avatar=d.avatar;m.draft.avatarChosen=true;m.draft.photo='';m.error='';api.renderModal();document.querySelector(`[data-avatar="${d.avatar}"]`)?.focus();}return true;}
 case 'profile-avatar-remove':{const m=api.getModal();if(m?.type==='profile-avatar'){m.draft.photo='';m.error='';api.renderModal();}return true;}
 case 'profile-avatar-save':{const m=api.getModal();if(m?.type!=='profile-avatar'||m.uploading)return true;const saved=P.save({...P.read(),avatar:m.draft.avatar,avatarChosen:m.draft.avatarChosen,photo:m.draft.photo});if(m.returnTo?.type==='profile-edit')m.returnTo.draft={...m.returnTo.draft,avatar:saved.avatar,avatarChosen:saved.avatarChosen,photo:saved.photo};api.closeModal();api.render();api.toast('Avatar saved on this device');return true;}

 case 'profile-edit':window.WorkoutProfileWidgets.toggleEditing();return true;
 case 'profile-back':if(window.WorkoutProfileWidgets.isEditing()&&!window.WorkoutProfileWidgets.toggleEditing())return true;return false;
 case 'profile-month-prev':view.month=P.shiftMonth(view.month,-1);view.day=null;view.limit=20;api.render();return true;
 case 'profile-month-next':if(view.month<P.monthKey(Date.now()))view.month=P.shiftMonth(view.month,1);view.day=null;view.limit=20;api.render();return true;
 case 'profile-month-current':view.month=P.monthKey(Date.now());view.day=null;view.limit=20;api.render();return true;
 case 'profile-clear-day':view.day=null;view.limit=20;api.render();return true;
 case 'profile-more':view.limit+=20;api.render();return true;
 }
 return false;
}
function selectDay(day){if(!P.calendar(api.getData().sessions,view.month).days.some(d=>d.key===day&&!d.future))return;view.day=view.day===day?null:day;view.limit=20;api.render();document.querySelector(`[data-day="${day}"]`)?.focus({preventScroll:true});}
function submit(form){
 if(form.id==='profile-inline-form'){window.WorkoutProfileWidgets.toggleEditing();return true;}
 if(form.id==='profile-form'){const data=new FormData(form),name=String(data.get('profile_name')||'').trim();if(!name)throw new Error('Enter a profile name');P.save({...P.read(),name,fullName:String(data.get('full_name')||'')});api.closeModal();api.render();api.toast('Profile saved on this device');return true;}
 return false;
}
function avatarPicker(m){const d=m.draft,selected=A.presets.find(p=>p.id===A.displayId(d));return api.sheet('Choose your avatar',`<div class="avatar-picker-preview">${A.markup(d)}<div><strong>${d.photo?'Your photo':!d.avatarChosen?'Default profile image':esc(selected?.name||'Your avatar')}</strong><p>Default images follow Visual flourishes in Appearance. Chosen characters and photos stay the same at every level.</p></div></div><div class="avatar-picker-grid" role="group" aria-label="Choose a character">${A.presets.map(p=>button('profile-avatar-select',`${A.markup({avatar:p.id,avatarChosen:true})}<span>${p.name}</span>`,'avatar-choice',`data-avatar="${p.id}" aria-pressed="${!d.photo&&d.avatarChosen===true&&A.displayId(d)===p.id}" aria-label="${p.name}"`)).join('')}</div><div class="avatar-picker-actions">${button('profile-avatar-default','Use default avatar','text-button',`aria-pressed="${!d.photo&&!d.avatarChosen}"`)}<label class="secondary avatar-upload">Upload an image<input type="file" accept="image/jpeg,image/png,image/webp" data-avatar-upload aria-label="Upload an avatar image" ${m.uploading?'disabled':''}></label>${d.photo?button('profile-avatar-remove','Remove photo','text-button'):''}</div><p class="sheet-note">JPG, PNG or WebP, up to 10 MB. Images are cropped to a square and saved on this device.</p>${m.error?`<p class="avatar-upload-error" role="alert">${esc(m.error)}</p>`:''}<p class="avatar-save-status" role="status">${m.uploading?'Preparing image…':'Your choice changes after you save.'}</p>${button('profile-avatar-save','Save avatar','primary full',m.uploading?'disabled':'')}`,'',true);}
async function imageData(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP image.');if(file.size>10*1024*1024)throw Error('Choose an image smaller than 10 MB.');
 const url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('This image could not be read. Try another image.'));reader.readAsDataURL(file);});const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('This image could not be opened. Try another JPG, PNG or WebP.'));img.src=url;});if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>80000000)throw Error('Choose a smaller image.');const size=Math.min(img.naturalWidth,img.naturalHeight),canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,256,256);ctx.drawImage(img,(img.naturalWidth-size)/2,(img.naturalHeight-size)/2,size,size,0,0,256,256);const value=canvas.toDataURL('image/jpeg',.88);if(!A.photo(value))throw Error('This image could not be prepared. Try a smaller image.');return value;
}
document.addEventListener('change',async event=>{if(!event.target.matches('[data-avatar-upload]'))return;const m=api?.getModal(),file=event.target.files[0];if(m?.type!=='profile-avatar'||!file)return;const token=m.uploadToken=(m.uploadToken||0)+1;m.uploading=true;m.error='';api.renderModal();try{const photo=await imageData(file);if(api.getModal()!==m||m.uploadToken!==token)return;m.draft.photo=photo;}catch(e){if(api.getModal()!==m||m.uploadToken!==token)return;m.error=e.message;}finally{if(api.getModal()===m&&m.uploadToken===token){m.uploading=false;api.renderModal();document.querySelector('[data-action=profile-avatar-save]')?.focus();}}});

document.addEventListener('input',event=>{const key=event.target.dataset.profileInline;if(draft&&['name','fullName'].includes(key))draft[key]=event.target.value;});
window.WorkoutProfileUI={statsMarkup,init,render,toolbar,prepareEditing,editingChanged,modalMarkup,handleAction,selectDay,submit,calendarMarkup,prepareImage:imageData};
})();
