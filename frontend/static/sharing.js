/* Private online plan exchange and self-reported, temporary gym check-ins.
 * Keep the transport out of WorkoutStore's persistent offline mutation queue. */
(()=>{
'use strict';
let api,connection;
const init=(host,source)=>{api=host;connection=source;window.WorkoutTogether.init(host,{live,call,device:source.device,selectedPartner,training,replace,partnerTable,avatar,contact});};
const live=()=>connection?.live(),esc=x=>api.esc(String(x)),b=(...args)=>api.button(...args);
const action=(key,label,attrs='',cls='text-button')=>b('share-'+key,label,cls,attrs);
const attr=id=>`data-id="${esc(id)}"`;
const peerId=id=>id?.startsWith('presence:')?id.slice(9):'';
const friend=(id,s=live())=>s?.friends.find(p=>p.id===id);
const enabled=()=>connection?.eligible()&&window.WorkoutGroupsUI.enabled();
const call=payload=>connection.command(payload);
function show(type,values={}){
 const parent=api.getModal();
 const messagePage=!!(messageList(parent)||parent?.messagePage||['share-thread','share-local-thread'].includes(parent?.type));
 const open=()=>api.openModal({type:'share-'+type,returnTo:parent,messagePage,...values});
 return type==='preview'&&!messagePage?api.navigatePage(1,open):open();
}
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
function gym(id,s=live()){
 const p=friend(peerId(id),s);
 return p?.venue_until>s?.now?s.venues[p.venue]:null;
}
const friendCount=id=>friend(peerId(id))?.friends_count??null;
function selectedPartner(s=live(),social){
 const chosen=(s||connection?.last())?.partner_choice;
 if(chosen){
  const person=friend(chosen,s||connection.last());
  return {id:'presence:'+chosen,name:person?.name||'Connected friend',pending:!person?.training_partner};
 }
 social??=window.WorkoutGroupsStore.get();
 return social&&window.WorkoutGroups.demoPartner(social);
}
function partnerLabel(){
 const partner=selectedPartner(),incoming=live()?.friends.some(p=>p.partner_requested&&!p.training_partner);
 return partner?[partner.name,partner.demo?'demo':partner.pending?'pending':''].filter(Boolean).join(' · ')+(incoming?' · Request':''):incoming?'Partner request':'Choose';
}
function partnerButton(){
 return b('share-partner',api.icon('profile')+'<span class="settings-value-pair"><span>Training partner</span><span data-partner-label>'+esc(partnerLabel())+'</span></span>'+api.icon('chevron'),'settings-link full','aria-haspopup="dialog"');
}
function partnerPicker(m,s){
 const demo=localFriends().filter(p=>p.demo);
 const peers=(s?.friends||[]).filter(p=>p.mutual&&'partner_choice' in s);
 const choices=[...peers.map(p=>({id:'presence:'+p.id,label:p.name+(p.partner_requested&&!p.training_partner?' · Invited you':'')})),
  ...demo.map(p=>({id:p.id,label:p.name+' · Demo'}))];
 const selected=selectedPartner(s);
 const note=selected?.demo?selected.name+' is your demo partner.':selected?.pending?'Waiting for '+selected.name+' to choose you back.':selected?selected.name+' is your training partner.':'You can choose one training partner.';
 return api.sheet('Training partner',`<p>${esc(note)}</p><p class="sheet-note">Choose each other to share live exercises, set values, previous performance, effort and completion while activity sharing is on. Changing or removing your partner ends the previous partnership.</p>
 <label class="field">Partner<select data-training-partner><option value="">No partner</option>${choices.map(p=>`<option value="${esc(p.id)}" ${p.id===m.selected?'selected':''}>${esc(p.label)}</option>`).join('')}</select></label>
 ${!peers.length?'<p class="sheet-note">Exchange activity codes both ways to choose a connected friend.</p>':''}`,b('share-partner-save','Save choice','primary full'));
}
function training(){
 const social=window.WorkoutGroupsStore.get();
 if(!social)return [];
 const s=live(),partner=selectedPartner(s,social);
 return window.WorkoutGroups.friendDirectory(social).sections.flatMap(v=>v.people)
  .flatMap(p=>{
   const venue=gym(p.id,s),status=connection.status(p.id);
   if(!venue&&status.kind!=='training')return [];
   const startedAt=venue?friend(peerId(p.id),s).venue_started_at:status.startedAt;
   return [{...p,demo:status.demo===true,gym:venue,gymName:venue?.[0]||status.gymName||'',startedAt,
    canViewLiveWorkout:status.demo===true?p.id===partner?.id:status.kind==='training'&&friend(peerId(p.id),s)?.training_partner===true}];
  });
}
function sessionClock(p){
 if(!Number.isFinite(p.startedAt))return '';
 const label=p.demo?'Simulated workout duration':'Elapsed workout time';
 return `<span class="friend-workout-clock" role="timer" aria-live="off" aria-label="${label}" title="${label}" data-clock-start="${p.startedAt}"${p.demo?' data-demo-clock':''}><span></span></span>`;
}
function trainingRow(p){
 const dot=`<span class="friend-training-dot" role="img" aria-label="${p.demo?'Simulated workout':'Training now'}"></span>`;
 const identity=`<span class="friend-identity"><strong>${esc(p.name)}</strong>${dot}${p.gymName?`<small title="${esc(p.gymName)}">${esc(p.gymName)}</small>`:''}</span>`;
 const profile=b('groups-person',identity+sessionClock(p),'training-contact',attr(p.id)+' aria-haspopup="dialog"');
 const detail=p.canViewLiveWorkout?b('share-live-workout','<span>View</span>','text-button training-detail-button',attr(p.id)+' aria-label="View live workout" aria-haspopup="dialog"'):'';
 return `<div class="friend-row training-message-row">${profile}${detail}${messageButton(p)}</div>`;
}
function trainingSection(title,people){
 const pins=people.some(p=>p.gym);
 const heading=`<div class="groups-heading"><h2>${title} <span class="friends-contact-count">${people.length}</span></h2>${pins?action('map','Map ›'):''}</div>`;
 return heading+(people.length?`<div class="social-surface">${people.map(trainingRow).join('')}</div>`:'<p class="small muted">No friends sharing a workout right now.</p>');
}
function now(){
 const people=training(),real=people.filter(p=>!p.demo),demo=people.filter(p=>p.demo);
 if(!people.length)return trainingSection('Training now',people);
 return (real.length?trainingSection('Training now',real):'')+
  (demo.length?trainingSection(real.length?'Demo workouts':'Training now',demo):'');
}
function partnerExercise(ex){
 const title=`<div class="exercise-heading"><h3 class="exercise-title grow">${esc(ex.name)}</h3></div>`;
 const summary=`<p class="sheet-note" data-partner-summary>${esc(ex.completed)} of ${esc(ex.planned)} sets complete</p>`;
 if(!Array.isArray(ex.sets))return `<section class="exercise-card">${title}${summary}</section>`;
 return `<section class="exercise-card">${title}${partnerTable(ex)}${summary}</section>`;
}
function partnerTable(ex,joint=false,planning=false){
 const tracking=window.WorkoutTracking,measurement=ex.measurement;
 const fields=measurement==='duration'?['duration']:measurement==='reps'?['reps']:measurement==='distance_duration'?['distance','duration']:['weight','reps'];
 const rir=fields.includes('reps')&&(!joint||tracking.preferences().rirEnabled);
 let number=0;
 const rows=ex.sets.map((set,i)=>{
  if(set.type!=='warmup')number++;
  const badge=({warmup:'W',drop:'D',failure:'F'})[set.type]||(joint?number:i+1);
  const values=fields.map(field=>{
   const value=set[field];
   const display=value==null?'—':['weight','distance'].includes(field)?tracking.format(value,field):value;
   return `<span data-partner-value>${esc(display)}</span>`;
  }).join('');
  const scale=set.effort_scale||set.target_effort_scale;
  const effort=scale?(set.effort_scale?(set.effort_value??'?'):'Target '+set.target_effort_value)+(scale==='rpe'?' RPE':''):'—';
  let effortValues=`<span>${esc(effort)}</span>`;
  if(joint&&rir){
   const logged=set.effort_scale;
   const value=logged==='rpe'?'RPE '+(set.effort_value??'?'):set.effort_value??'?';
   const target=set.target_effort_scale;
   const enteringTarget=planning||tracking.preferences().effortEntry==='target';
   effortValues=(enteringTarget?target:logged)?'':'<span class="effort-add">—</span>';
   if(logged)effortValues+=`<span class="effort-tag effort-rating">${esc(value)}</span>`;
   if(target)effortValues+=`<span class="effort-tag effort-target">Target ${esc(target.toUpperCase())} ${esc(set.target_effort_value)}</span>`;
  }
  return `<div class="set-row ${fields.length===1?'one-value':''} ${set.completed?'complete':''}"><span class="set-number ${esc(set.type)}">${badge}</span><span class="previous">${esc(api.formatSet(set.previous,measurement,false))}</span>${values}${rir?`<span class="set-effort readonly-effort">${effortValues}</span>`:''}<span class="set-check" role="img" aria-label="${set.completed?'Complete':'Incomplete'}">${api.icon('check')}</span></div>`;
 }).join('');
 return `<div class="set-table${rir?' with-rir-column':''}">${api.workoutSetHeader(measurement,rir)}${rows}</div>`;
}
function liveWorkoutDetails(id){
 const person=training().find(p=>p.id===id&&p.canViewLiveWorkout);
 const demo=person?.demo&&window.WorkoutSocialDemo.liveWorkout(person,selectedPartner()?.id);
 if(!person||(person.demo&&!demo))return '<p class="sheet-note">This workout is no longer shared with you.</p>';
 const startedAt=person.demo?person.startedAt:connection.status(id).startedAt;
 const date=Number.isFinite(startedAt)?new Date(startedAt*1000).toLocaleDateString(undefined,{day:'numeric',month:'short'}):'';
 const heading=`<div data-partner-meta>${sessionClock({...person,startedAt})}</div><header class="editor-header"><h1>${esc(person.name)}’s workout</h1><div class="editor-meta"><p class="editor-date">${api.icon('calendar')}<span>${esc(date)}</span></p>${person.gymName?`<span class="small muted">${esc(person.gymName)}</span>`:''}</div></header>`;
 if(demo){
  const rows=window.WorkoutTogether.demoWorkout(person)||[demo];
  return heading+window.WorkoutTogether.joinButton(person)+rows.map(partnerExercise).join('');
 }
 const progress=friend(peerId(id))?.workout_progress;
 if(!progress)return heading+'<p class="sheet-note" role="status">Loading workout…</p>';
 if(!progress.length)return heading+window.WorkoutTogether.joinButton(person)+'<p class="sheet-note">No exercises added yet.</p>';
 return heading+window.WorkoutTogether.joinButton(person)+progress.map(partnerExercise).join('');
}
function messageButton(person,identity){
 if(identity)return action('thread',identity,attr(person.id)+` aria-label="Message ${esc(person.name)}"`,'friend-open');
 return action('thread',api.icon('friendChat'),attr(person.id)+` aria-label="Message ${esc(person.name)}"`,'icon-button friend-message-button');
}
// Preview conversations belong only to this open app instance.
const previews=new Map();
function localFriends(){
 const social=window.WorkoutGroupsStore.get();
 return social?window.WorkoutGroups.friendDirectory(social).sections.flatMap(section=>section.people).filter(person=>!peerId(person.id)):[];
}
function avatar(person){
 return window.WorkoutAvatars.markup(window.WorkoutContactPhotos.display(person),'friend-avatar');
}
function contact(id,name){
 const social=window.WorkoutGroupsStore.get();
 return (social&&window.WorkoutGroups.people(social).find(p=>p.id===id))||{id,name};
}
function httpLink(text){
 if(!/^https?:\/\/[^\s<>"\\]+$/i.test(text))return '';
 try{const url=new URL(text);return url.hostname&&!url.username&&!url.password?url.href:'';}catch{return '';}
}
function messageText(body){
 return body.split(/(\s+)/).map(word=>{
  const href=httpLink(word);
  return href?`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(word)}</a>`:esc(word);
 }).join('');
}
function emptyMessage(mark,title,detail,control=''){
 return `<div class="message-empty">${mark}<h3>${esc(title)}</h3>${detail?`<p>${esc(detail)}</p>`:''}${control}</div>`;
}
const newMessage=()=>action('new-message',api.icon('newMessage')+'New message','','secondary');
const backButton=()=>b('close-modal',api.icon('back'),'icon-button','aria-label="Back"');
function previewThread(m){
 const person=localFriends().find(p=>p.id===m.id);
 if(!person)return api.sheet('Messages','<p>Friend unavailable.</p>');
 return threadSheet(person.name,previewTimeline(m,person),composer(m));
}
function previewTimeline(m,person){
 const items=previews.get(m.id)||[];
 const note='Local preview · Clears on reload';
 return items.length?`<p class="sheet-note">${note}</p>`+items.map((item,i)=>
  `<article class="message-entry" data-side="out"><small>You · ${esc(messageTime(item.time/1000))}</small>${item.card?
   action('local-card',esc(item.card.name)+' ›',`data-index="${i}"`,'sharing-card'):`<p>${messageText(item.body)}</p>`}</article>`).join(''):
  emptyMessage(avatar(person),'Message '+person.name,note);
}
function threadSheet(name,body,footer){
 return window.WorkoutUI.sheet({title:name,large:true,className:'message-sheet',headerLeft:backButton(),
  body:`<div class="message-timeline" data-message-timeline>${body}</div>`,footer});
}
function header(){
 return action('inbox',api.icon('envelope')+'<span data-share-count aria-hidden="true"></span>','aria-label="Messages" title="Messages"','icon-button social-inbox' );
}
function settings(){
 const sharing=connection.eligible()?action('preferences',api.icon('settings')+'<span>Plan & gym sharing</span>'+api.icon('chevron'),'','settings-link'):'';
 return partnerButton()+sharing;
}
function sendButton(kind,id){
 return enabled()?action('compose','Send to friend',`data-kind="${esc(kind)}" ${attr(id)}`,'text-button full'):'';
}
function mapContent(m){
 const list=training().filter(p=>p.gym);
 if(!list.length)return '<p>No gyms are currently shared with you.</p>';
 const selected=list.find(p=>p.id===m.id)||list[0];
 const [name,lat,lon]=selected.gym;
 const bbox=[lon-.009,lat-.006,lon+.009,lat+.006].join(',');
 const src='https://www.openstreetmap.org/export/embed.html?bbox='+bbox+'&amp;layer=mapnik&amp;marker='+lat+','+lon;
 return `<div class="segmented">${['Map','List'].map(t=>action('view',t,`data-view="${t}" aria-pressed="${m.view===t}"`,m.view===t?'selected':'')).join('')}</div>
 ${m.view==='Map'?`<h3>${esc(name)}</h3><iframe class="gym-map" title="Map of ${esc(name)}" referrerpolicy="no-referrer" src="${src}"></iframe>
 <small>Self-reported · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></small>`:''}
 ${list.map(p=>action('pin',`<strong>${esc(p.name)}</strong><span>${esc(p.gym[0])}</span>`,attr(p.id)+` aria-pressed="${selected===p&&m.view==='Map'}"`,'training-contact')).join('')}`;
}
function replace(node,html){if(node&&node._last!==html){if(node._last!==undefined||node.innerHTML!==html)node.innerHTML=html;node._last=html;}}
function update(){
 if(!api)return;
 const s=live(),last=connection.last(),m=api.getModal();
 window.WorkoutTogether.update();
 const label=document.querySelector('[data-partner-label]');
 if(label)label.textContent=partnerLabel();
 const stat=document.querySelector('[data-friend-count]');
 if(stat){
  const n=friendCount(stat.dataset.friendCount);
  stat.querySelector('strong').textContent=n==null?'—':n.toLocaleString();
  stat.setAttribute('aria-label',n==null?'Friend count private':'Connected friends: '+n);
 }
 const area=document.querySelector('[data-working-now]');
 if(area){
  replace(area,now());
 }
 if(m?.type==='share-live-workout')replace(document.querySelector('[data-live-workout-details]'),liveWorkoutDetails(m.id));
 for(const clock of document.querySelectorAll('[data-working-now] [data-clock-start],[data-live-workout-details] [data-clock-start]')){
   const nowSeconds=clock.hasAttribute('data-demo-clock')?Date.now()/1000:s?.now;
   if(!Number.isFinite(nowSeconds))continue;
   const text=api.duration(nowSeconds-Number(clock.dataset.clockStart));
   if(clock.lastElementChild.textContent!==text)clock.lastElementChild.textContent=text;
 }
 const count=document.querySelector('[data-share-count]');
 if(count){
  replace(count,s?.unread?String(s.unread):'');
  count.closest('button').setAttribute('aria-label',s?.unread?'Messages, '+s.unread+' unread':'Messages');
 }
 const control=document.querySelector('[data-gym-control]');
 if(control){
  const own=last?.checkin;
  const stop=action('stop','Stop');
  replace(control,own?`<div class="sharing-live"><span>${s&&own.until>s.now?'Sharing '+esc(s.venues[own.venue]?.[0]||'gym'):'Check-in unverified · Reconnect to stop'}</span>${stop}</div>`:enabled()&&s?.options?.venues?action('checkin','Share gym for this workout ›'):'');
 }

 if(m?.type==='share-map')replace(document.querySelector('[data-gym-list]'),mapContent(m));
}
function planChoices(){
 const store=api.getData();
 return ['template','weekly'].flatMap(kind=>(store[kind==='weekly'?'weekly_plans':'templates']||[])
  .filter(x=>!x.adaptive&&!x.deleted&&!x.archived).map(x=>({kind,x})));
}
function makeCard(kind,x){
 const rows=kind==='weekly'?window.WorkoutPlanner.weeklyEntries(api.getData(),x):[{weekday:0,template:x}];
 if(!rows.length||rows.some(r=>!r.template?.exercises?.length))throw Error('Each workout needs exercises before sharing.');
 return {kind,name:x.name,days:rows.map(({weekday,template})=>{
  const pairs=new Map();
  return {weekday,name:template.name,exercises:template.exercises.map(e=>{
   if(!e.sets.length)throw Error('Add sets before sending this workout.');
   if(e.superset_id&&!pairs.has(e.superset_id))pairs.set(e.superset_id,pairs.size+1);
   return {key:e.exercise_id,rest:e.rest_seconds??90,pair:pairs.get(e.superset_id)||0,
    sets:e.sets.map(({type,reps,weight,duration,distance,target_effort,target_reps,tempo})=>
      ({type,reps,weight,duration,distance,target_effort,target_reps,tempo}))};
  })};
 })};
}
function preview(card){
 const exerciseList=api.getData().exercises;
 const describe=set=>[set.type!=='normal'?set.type:'',set.weight!=null?set.weight+' kg':'',
  set.target_reps?set.target_reps.min+'–'+set.target_reps.max+' reps':set.reps!=null?set.reps+' reps':'',
  set.distance!=null?set.distance+' km':'',set.duration!=null?set.duration+' s':'',
  set.target_effort?set.target_effort.scale.toUpperCase()+' '+set.target_effort.value:'',set.tempo].filter(Boolean).join(' · ')||'Open target';
 return `<h3>${esc(card.name)}</h3>${card.message?`<p>${esc(card.message)}</p>`:''}${card.days.map(day=>`<section class="sharing-card">${card.kind==='weekly'?`<strong>${days[day.weekday]} · ${esc(day.name)}</strong>`:''}
 ${day.exercises.map(e=>`<details><summary>${esc(e.name||exerciseList.find(x=>x.id===e.key)?.name||'Unavailable exercise')} · ${e.sets.length} set${e.sets.length===1?'':'s'}</summary><small>Rest ${e.rest}s${e.pair?' · Superset '+e.pair:''}</small><ol>${e.sets.map(v=>`<li>${esc(describe(v))}</li>`).join('')}</ol></details>`).join('')}</section>`).join('')}`;
}
function copyPlan(card,previewOnly=false){
 const uid=()=>crypto.randomUUID(),catalogue=api.getData().exercises;
 const workouts=card.days.map(day=>{
  const pairs=new Map();
  return {id:uid(),version:0,name:day.name,folder:'',notes:'',archived:false,pinned:false,
   exercises:day.exercises.map(spec=>{
    const exercise=catalogue.find(e=>e.id===spec.key&&!e.archived&&e.measurement===spec.measurement) || (previewOnly && {...spec,id:spec.key});
    if(!exercise)throw Error('Restore or sync '+spec.name+' before saving.');
    if(spec.pair&&!pairs.has(spec.pair))pairs.set(spec.pair,uid());
    const {id,name,body_part,category,measurement}=exercise;
    return {id:uid(),exercise_id:id,name,body_part,category,measurement,notes:'',rest_seconds:spec.rest,
     setup:null,superset_id:pairs.get(spec.pair)||null,sets:spec.sets.map(set=>({weight:null,duration:null,reps:null,distance:null,...set,id:uid(),completed:false,completed_at:null,effort:null,setup:null}))};
   })};
 });
 return card.kind==='template'?{kind:'template',entity:workouts[0]}:{kind:'weekly_plan',entity:{
  id:uid(),version:0,name:card.name,notes:'',week_start:null,phase_id:null,archived:false,pinned:false,
  slots:workouts.map((template,i)=>({id:uid(),template,weekday:card.days[i].weekday,template_id:template.id}))}};
}
const reasonField='<label class="field">Reason<select data-report-reason><option>Harassment</option><option>Spam</option><option>Unsafe content</option><option>Privacy</option><option>Other</option></select></label>';
function options(m){
 const peer=peerId(m.id),p=friend(peer),online=p||live()?.viewers.some(v=>v.id===peer);
 return `<div class="sharing-actions">${p?.mutual?action('compose','Send plan',attr(m.id))+action('inbox','Messages',attr(m.id)):''}
 ${b('groups-person-photo','Choose contact photo','text-button',attr(m.id))}
 ${p?.mutual?action('mute',p.muted?'Unmute message notifications':'Mute message notifications',attr(m.id)):''}
 ${p?action('disconnect','Disconnect activity',attr(m.id)):''}
 ${online?action('report','Report friend',attr(m.id))+action('block','Block friend',attr(m.id)):''}
 ${b('groups-friend-remove','Remove friend','text-button red',attr(m.id))}</div>`;
}
function preferences(s){
 const pref=(key,label)=>action('pref',`<span>${label}</span><strong>${s.options[key]?'On':'Off'}</strong>`,`role="switch" aria-checked="${!!s.options[key]}" data-key="${key}"`,'training-contact');
 return `<p>Exchange activity codes both ways to connect. You can then turn activity status off separately.</p>
 ${pref('inbox','Send and receive plans and replies')}${pref('counts','Show connected friend count to friends')}${pref('venues','Allow gym check-ins')}
 <p class="small muted">Choose your gym and audience each workout. Friends may keep a screenshot. Maps load a public gym area from OpenStreetMap when opened.</p>
 ${s.checkin?action('stop','Stop sharing gym'):''}${b('presence-open','Activity sharing','text-button full')}
 ${s.blocked.map(p=>action('unblock','Unblock '+esc(p.name),attr(p.id),'text-button full')).join('')}
 ${window.WorkoutAccounts.context?.account?.kind==='owner'?action('reports','Review reports','','text-button full'):''}`;
}
function checkin(s){
 const list=s.friends.filter(p=>p.mutual);
 return list.length?`<label class="field">Public gym<select data-share-venue><option value="">Choose a gym</option>${Object.entries(s.venues).map(([id,v])=>`<option value="${id}">${esc(v[0])}</option>`).join('')}</select></label>
 <h3>Visible to</h3>${list.map(p=>`<label class="setting-toggle">${esc(p.name)}<input type="checkbox" data-share-peer value="${esc(p.id)}"></label>`).join('')}
 <p>The friends you select can see this gym and your elapsed workout time until you stop or leave this workout. If offline, it may remain visible for up to two minutes. Friends can take screenshots.</p>
 ${action('start','Share gym','','primary full')}`:'<p>Exchange activity codes both ways to choose friends.</p>';
}
const messageTime=value=>{
 const date=new Date(value*1000),today=new Date();
 return date.toDateString()===today.toDateString()?date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):
  date.toLocaleDateString([],{month:'short',day:'numeric',...(date.getFullYear()!==today.getFullYear()?{year:'numeric'}:{})});
};
function conversations(m,s){
 const rows=(s?m.threads||[]:[]).flatMap(row=>{
  const p=friend(row.peer,s);
  if(!p)return [];
  const snippet=(row.sender===s.me.id?'You · ':'')+(row.kind?(row.kind==='weekly'?'Weekly plan · ':'Template · '):'')+row.snippet;
  return [{person:contact('presence:'+p.id,p.name),time:row.created,snippet,unread:row.unread}];
 });
 for(const person of localFriends()){
  const last=previews.get(person.id)?.at(-1);
  if(last)rows.push({person,time:last.time/1000,snippet:'Preview · '+(last.card?.name||last.body)});
 }
 return rows.sort((a,b)=>b.time-a.time).map(({person,time,snippet,unread})=>
  action('thread',avatar(person)+`<span class="friend-identity"><strong>${esc(person.name)}</strong><small>${esc(snippet)}</small></span><span class="message-meta">${esc(messageTime(time))}${unread?`<strong>${unread} unread</strong>`:''}</span>`,attr(person.id),'message-row')).join('')||
  m.threadError||emptyMessage(api.icon('friendChat'),'No conversations yet','Choose a friend to send your first message.',newMessage());
}
function inbox(m,s){
 return window.WorkoutUI.sheet({title:'Messages',large:true,className:'message-sheet',
  headerRight:action('new-message',api.icon('newMessage'),'aria-label="New message" title="New message"','icon-button'),
  body:`${WorkoutFriendInvites.requestsSection()}<div data-message-list>${conversations(m,s)}</div>`});
}
function recipientDirectory(query){
 const connected=(live()?.friends||[]).filter(p=>p.mutual).map(p=>contact('presence:'+p.id,p.name));
 const previews=localFriends().map(p=>({...p,localPreview:true}));
 return window.WorkoutGroups.contactDirectory([...connected,...previews],query);
}
function timeline(m,s){
 if(!m.items.length){
  const p=friend(m.peer,s);
  return emptyMessage(avatar(contact('presence:'+m.peer,p.name)),'Message '+p.name,'');
 }
 return (m.more?action('older','Load older messages'):'')+m.items.map(x=>{
  const mine=x.sender===s.me.id,card=x.card&&JSON.parse(x.card);
  const stamp=new Date(x.created*1000).toLocaleString();
  const content=card?action('preview',`<small>${card.kind==='weekly'?'Weekly plan':'Template'}</small><strong>${esc(card.name)}</strong>${card.message?`<span>${esc(card.message)}</span>`:''}<span>${x.saved?'Saved to library':'Preview'}</span>`,attr(x.id),'sharing-card')+
   action('quote','Reply to this plan',attr(x.id)):
   (x.quote?`<small>${x.quoted?'Re: '+esc(x.quoted.name)+' · '+esc(new Date(x.quoted.created*1000).toLocaleString()):'Shared plan unavailable'}</small>`:'')+`<p>${messageText(x.body)}</p>`+
   (mine?'':action('report','Report',attr('presence:'+m.peer)+` data-item="${esc(x.id)}"`));
  return `<article class="message-entry" data-side="${mine?'out':'in'}"><small>${mine?'You':esc(friend(m.peer,s)?.name||'Friend')} · ${esc(stamp)}</small>${content}</article>`;
 }).join('');
}
function attachmentMenu(){
 const item=(key,icon,title,kind)=>action(key,api.icon(icon)+`<span>${title}</span>`,kind?`data-kind="${kind}"`:'','');
 return window.WorkoutUI.sheet({variant:'quick',nativeDialog:true,className:'attachment-menu',title:'Add attachment',headingHidden:true,
  body:`<div class="action-list">${item('link','link','Web link')}${item('compose','dumbbell','Workout template','template')}${item('compose','calendar','Weekly plan','weekly')}</div>`});
}
function openAttachments(button){
 const footer=button?.closest('.sheet-footer');
 if(!footer||footer.querySelector('.attachment-menu[open]'))return;
 footer.insertAdjacentHTML('beforeend',attachmentMenu());
 const menu=footer.lastElementChild;
 const viewport=window.visualViewport,events=new AbortController(),options={signal:events.signal};
 function position(){
  if(!button.isConnected){cleanup();return;}
  const anchor=button.getBoundingClientRect(),left=(viewport?.offsetLeft||0)+12,top=(viewport?.offsetTop||0)+12;
  const width=(viewport?.width||innerWidth)-24,bottom=Math.min(anchor.top-10,top+(viewport?.height||innerHeight)-24);
  menu.style.maxWidth=width+'px';
  menu.style.maxHeight=Math.max(44,bottom-top)+'px';
  menu.style.left=Math.max(left,Math.min(anchor.left,left+width-menu.offsetWidth))+'px';
  menu.style.top=Math.max(top,bottom-menu.offsetHeight)+'px';
 }
 const observer=new ResizeObserver(position);
 function cleanup(){
  observer.disconnect();events.abort();menu.remove();
  if(!footer.querySelector('.attachment-menu[open]'))button.setAttribute('aria-expanded','false');
 }
 menu.addEventListener('close',cleanup,options);
 menu.addEventListener('click',event=>{
  if(event.target.closest('button'))menu.close();
  else if(event.target===menu){
   const r=menu.getBoundingClientRect();
   if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)menu.close();
  }
 },options);
 button.focus({preventScroll:true});button.setAttribute('aria-expanded','true');
 menu.showModal();position();
 observer.observe(button);observer.observe(menu);observer.observe(footer);
 window.addEventListener('resize',position,options);
 viewport?.addEventListener('resize',position,options);
 viewport?.addEventListener('scroll',position,options);
 if(!window.WorkoutMotion.reduced())menu.animate([{opacity:0,transform:'scale(.92)'},{opacity:1,transform:'scale(1)'}],{duration:145,easing:'ease-out'});
}
function composer(m,s){
 const local=m.type==='share-local-thread';
 if(!local&&(!friend(m.peer,s)?.accepts||!s?.options.inbox))return '<p class="sheet-note">Both friends need to allow messages in Sharing options.</p>';
 const quote=m.quote?`<small>Replying to ${esc(m.quote.name)} ${action('unquote','Cancel')}</small>`:'';
 const link=m.link?`<small>${esc(m.link)} ${action('unlink','Remove link')}</small>`:'';
 const plus=action('attachments',api.icon('plus'),'aria-label="Add attachment" aria-haspopup="dialog" aria-expanded="false"','icon-button');
 const send=action(local?'preview-message':'reply','↑','aria-label="Send"'+(m.draft?.trim()||m.link?'':' disabled'),'primary');
 return `<div class="message-compose">${quote}${link}${plus}<input id="friend-message-draft" enterkeyhint="done" aria-label="Message" placeholder="Message…" maxlength="1000" autocomplete="off" value="${esc(m.draft||'')}">${send}</div>`;
}
// Updating a sent thread in place keeps the focused field, keyboard and caret.
function showSentMessage(m,body){
 const input=document.querySelector('#modal-root #friend-message-draft');
 if(!input){api.renderModal();return;}
 replace(document.querySelector('#modal-root [data-message-timeline]'),body);
 const compose=input.closest('.message-compose');
 if(input.value!==(m.draft||''))input.value=m.draft||'';
 for(const note of compose.querySelectorAll('small')){
  if(!m.quote||!note.querySelector('[data-action=share-unquote]'))note.remove();
 }
 compose.querySelector('.primary').disabled=!input.value.trim()&&!m.link;
 const scroll=compose.closest('.sheet').querySelector('.sheet-content');
 scroll.scrollTop=scroll.scrollHeight;
}
// Before the first send, Back can return to the filtered recipient list.
// Once sent, the conversation belongs directly to the inbox.
function finishRecipient(thread){
 if(thread.returnTo?.type==='share-recipients')thread.returnTo=thread.returnTo.returnTo;
}
function outgoing(m){
 const body=[m.draft?.trim(),m.link].filter(Boolean).join(' ');
 if(!body)throw Error('Write a message first.');
 if(body.length>1000)throw Error('Keep the message and link within 1,000 characters.');
 return body;
}
const messageList=m=>m?.type==='share-inbox'&&!m.kind;
let refreshingMessages=false,interaction=0;
async function refreshMessages(){
 const m=api?.getModal();
 if(busy||refreshingMessages||!live()||(!messageList(m)&&m?.type!=='share-thread'))return;
 const isThread=m.type==='share-thread';
 if(isThread&&!friend(m.peer)?.mutual){m.items=[];api.renderModal();return;}
 if(isThread&&m.history)return;
 const started=interaction;
 refreshingMessages=true;
 try{
  const result=await call(isThread?{action:'thread',peer:m.peer}:{action:'threads'});
  if(api.getModal()!==m||started!==interaction||!live())return;
  if(isThread){
   Object.assign(m,{items:result.items,more:result.more});
   const timelineNode=document.querySelector('[data-message-timeline]');
   const scroll=timelineNode?.closest('.sheet-content');
   const atEnd=scroll&&scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<30;
   replace(timelineNode,timeline(m,live()));
   if(atEnd)scroll.scrollTop=scroll.scrollHeight;
  }else{
   m.threads=result.threads;delete m.threadError;
   replace(document.querySelector('[data-message-list]'),conversations(m,live()));
  }
 }catch{/* A later presence refresh retries while the screen stays open. */}
 finally{refreshingMessages=false;}
}
document.addEventListener('input',event=>{
 if(event.target.id==='friend-message-draft'){
  const m=api.getModal();if(m?.type==='share-thread'||m?.type==='share-local-thread'){
   m.draft=event.target.value;m.nonce=null;
   event.target.parentElement.querySelector('.primary').disabled=!m.draft.trim()&&!m.link;
  }
 }
});
function dismissedShares(){
 try{
  const ids=JSON.parse(localStorage.getItem('workout.dismissedShares')||'[]');
  return new Set(Array.isArray(ids)?ids:[]);
 }catch{return new Set();}
}
function receivedRows(m,s){
 const dismissed=dismissedShares(),query=(m.query||'').trim().toLocaleLowerCase();
 const matching=m.items.filter(item=>item.recipient===s.me.id&&JSON.parse(item.card).kind===m.kind);
 const sections=[[false,'Received'],[true,'Previously added']];
 const groups=sections.map(([saved,title])=>{
  const rows=matching.filter(item=>{
   const card=JSON.parse(item.card),sender=friend(item.sender,s)?.name||'Friend';
   return !!item.saved===saved && dismissed.has(item.id)===!!m.showDismissed &&
    (card.name+' '+sender).toLocaleLowerCase().includes(query);
  });
  if(!rows.length)return '';
  return '<h3>'+title+'</h3>'+rows.map(item=>{
   const card=JSON.parse(item.card),sender=friend(item.sender,s)?.name||'Friend';
   const description=`<small>From ${esc(sender)} · ${new Date(item.created*1000).toLocaleDateString()}</small><strong>${esc(card.name)}</strong><span>${item.saved?'Added':item.opened?'Preview':'New · Preview'}</span>`;
   const copyId='shared-'+item.id;
   const hasCopy=api.getData()[m.kind==='weekly'?'weekly_plans':'templates'].some(x=>x.id===copyId&&!x.archived&&!x.deleted);
   return '<article>'+action('preview',description,attr(item.id),'sharing-card')+
    (hasCopy?action('open-copy','Open your copy',attr(item.id)):'')+
    action('dismiss',m.showDismissed?'Restore to inbox':'Dismiss',attr(item.id))+'</article>';
  }).join('');
 }).join('');
 return (groups||'<p>No matching items.</p>')+(matching.some(item=>dismissed.has(item.id))?action('show-dismissed',m.showDismissed?'Back to received items':'Show dismissed items'):'');
}
function receivedLibrary(m,s){
 const kind=m.kind,dismissed=dismissedShares();
 const unseen=(m.items||[]).filter(item=>s&&item.recipient===s.me.id&&!item.opened&&!dismissed.has(item.id)&&JSON.parse(item.card).kind===kind).length;
 if(m.returnTo?.kind===kind)m.returnTo.unseen=unseen;
 const controls=window.WorkoutLibraryBrowser.tabs({kind,tab:'shared',unseen});
 if(!s)return controls+'<p>Open your personal account online to see items from friends.</p>';
 return controls+`<label class="settings-search"><input type="search" aria-label="Search shared items" placeholder="Search items or friends…" data-share-query value="${esc(m.query||'')}"></label><div data-received-items>${receivedRows(m,s)}</div>`+action('preferences','Sharing options');
}
document.addEventListener('input',event=>{
 const m=api?.getModal(),s=live();
 if(!event.target.matches('[data-share-query]')||m?.type!=='share-inbox'||!s)return;
 m.query=event.target.value;document.querySelector('[data-received-items]').innerHTML=receivedRows(m,s);
});
const attachmentGroups=[['created','Created by you'],['library','Saved from library'],['downloads','Downloaded'],['friends','From friends']];
function attachmentRows(m){
 const items=window.WorkoutLibraryBrowser.attachmentItems(m.kind),weekly=m.kind==='weekly';
 const query=(m.query||'').trim().toLocaleLowerCase(),unit=weekly?'workout':'exercise';
 if(!items.length)return `<p class="sheet-note">No ${weekly?'weekly plans':'workout templates'} yet. Create one in Training or download a pack from the library.</p>`;
 return attachmentGroups.map(([group,title])=>{
  const matches=items.filter(x=>x.group===group&&[x.name,x.detail].some(v=>v?.toLocaleLowerCase().includes(query)));
  if(!matches.length)return '';
  const rows=matches.map(x=>{
   const summary=`${x.count} ${unit}${x.count===1?'':'s'}`+(x.detail?' · '+x.detail:'');
   return action('review',`<span class="friend-identity"><strong>${esc(x.name)}</strong><small>${esc(summary)}</small></span>${api.icon('chevron')}`,
    attr(x.id)+` data-source="${group}"`,'attachment-choice');
  }).join('');
  return `<section><h3>${title}</h3><div class="attachment-list">${rows}</div></section>`;
 }).join('')||'<p class="sheet-note" role="status">No matches. Try another name.</p>';
}
function attachmentPicker(m){
 const title=m.kind==='weekly'?'Weekly plans':'Workout templates';
 return window.WorkoutUI.sheet({title,large:true,headerLeft:backButton(),body:`
  <label class="friends-contact-search">${api.icon('search')}<input type="search" data-attachment-search aria-label="Search ${title.toLowerCase()}" placeholder="Search ${title.toLowerCase()}" autocomplete="off" value="${esc(m.query||'')}"></label>
  <div class="attachment-results">${attachmentRows(m)}</div>`});
}
function attachmentReview(m){
 const label=m.local?'Add to preview':'Send to '+esc(friend(m.peer)?.name||'friend');
 return window.WorkoutUI.sheet({title:m.card.kind==='weekly'?'Review weekly plan':'Review template',large:true,headerLeft:backButton(),
  body:`<div class="sharing-panel">${preview(m.card)}
   <label class="field">Message (optional)<textarea maxlength="240" data-plan-message>${esc(m.note||'')}</textarea></label>
   <p class="sheet-note">Includes exercises, set targets, loads, rest and schedule. Notes and equipment stay private. Share only plans you have permission to send.</p></div>`,
  footer:action(m.local?'local-send':'send',label,'','primary full')});
}
document.addEventListener('input',event=>{
 if(event.target.matches('[data-attachment-search]')){
  const m=api.getModal();
  if(m?.type!=='share-picker')return;
  m.query=event.target.value;
  document.querySelector('#modal-root .attachment-results').innerHTML=attachmentRows(m);
 }else if(event.target.matches('[data-plan-message]')){
  const m=api.getModal();
  if(m?.type==='share-review')m.note=event.target.value;
 }
});
function compose(m,s){
 if(s&&!s.options.inbox)return '<p>Turn on plan sharing in Sharing options first.</p>';
 const choices=planChoices(),locked=m.returnTo?.type.endsWith('thread'),friends=s?.friends.filter(p=>p.accepts)||[];
 if(!locked&&!friends.length)return '<p>Both friends need to exchange activity codes and allow plan sharing.</p>'+b('presence-open','Activity sharing','text-button');
 if(!choices.length)return '<p>Save a template or weekly plan to your library first.</p>';
 return (locked?'':`<label class="field">Friend<select data-plan-friend><option value="">Choose a friend</option>${friends.map(p=>`<option value="${esc(p.id)}" ${p.id===m.peer?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>`)+`
 <label class="field">Training plan<select data-plan-choice>${choices.map(({kind,x},i)=>`<option value="${i}" ${x.id===m.id&&kind===m.kind?'selected':''}>${kind==='weekly'?'Weekly plan':'Template'} · ${esc(x.name)}</option>`).join('')}</select></label>
 <label class="field">Message (optional)<textarea maxlength="240" data-plan-message>${esc(m.note||'')}</textarea></label>
 <p>Includes exercise and set targets, loads, rest and schedule. Private notes and equipment stay here. Recipients can keep their own copy. Share only plans you have permission to send.</p>
 ${action('review','Review plan','','primary full')}`;
}
function modal(m){
 if(!m?.type.startsWith('share-'))return null;
 const s=live(),sheet=(title,body)=>window.WorkoutUI.sheet({title,body:`<div class="sharing-panel">${body}</div>`,large:true,headerLeft:m.messagePage?backButton():''});
 if(m.type==='share-partner')return partnerPicker(m,s);
 if(m.type.startsWith('share-together-'))return window.WorkoutTogether.modal(m);
 if(m.type==='share-live-workout')return window.WorkoutUI.sheet({title:m.name+'’s live workout'+(peerId(m.id)?'':' (demo)'),headingHidden:true,large:true,className:'large-task-sheet partner-workout-sheet',body:'<div data-live-workout-details></div>'});
 if(m.type==='share-local-thread')return previewThread(m);
 if(m.type==='share-inbox'&&!m.kind)return inbox(m,s);
 if(m.type==='share-recipients')return window.WorkoutUI.sheet({title:'New message',large:true,headerLeft:backButton(),body:window.WorkoutGroupsUI.recipientPicker(m.query)});
 if(m.type==='share-link')return window.WorkoutUI.sheet({title:'Web link',large:true,headerLeft:backButton(),
  body:'<label class="field">Link<input data-message-url type="url" placeholder="https://example.com" autocomplete="off"></label>',footer:action('attach-link','Add to message','','primary full')});
 if(m.type==='share-picker')return attachmentPicker(m);
 if(m.type==='share-review'&&m.returnTo?.type==='share-picker')return attachmentReview(m);
 if(m.type==='share-local-card')return sheet(m.card.name,preview(m.card));
 if(m.type==='share-options')return sheet('Friend options',options(m));
 if(m.type==='share-map')return sheet('Training now','<div data-gym-list>'+mapContent(m)+'</div>');
 if(m.type==='share-inbox'&&m.kind)return sheet(m.kind==='weekly'?'Weekly-plan library':'Template library',receivedLibrary(m,s));
 if(!s)return sheet(m.kind?'Shared with you':'Messages','<p>Open your personal account online to share plans and gym check-ins. Local demo contacts cannot receive plans.</p>');
 switch(m.type){
 case 'share-preferences':return sheet('Sharing options',preferences(s));
 case 'share-checkin':return sheet('Share gym',checkin(s));
 case 'share-thread':return friend(m.peer,s)?.mutual?threadSheet(friend(m.peer,s).name,timeline(m,s),composer(m,s)):
  sheet('Messages','<p>This conversation is unavailable.</p>');
 case 'share-compose':return sheet('Send to friend',compose(m,s));
 case 'share-review':return sheet('Review plan',preview(m.card)+action('send','Send to '+esc(friend(m.peer)?.name||'friend'),'','primary full'));
 case 'share-preview':{
  const card=JSON.parse(m.item.card),sender=friend(m.item.sender,s);
  let body;
  try{body=window.WorkoutDestinationPreview.training(card.kind,copyPlan(card,true).entity);}
  catch(error){body='<p role="status">'+esc(error.message)+'</p>'+preview(card);}
  const content=(sender?'<p>From '+esc(sender)+'</p>':'')+(card.message?'<p>'+esc(card.message)+'</p>':'')+body;
  const controls=m.item.recipient===s.me.id?
   action('save',m.item.saved?'Saved to library':card.kind==='weekly'?'Add to My plans':'Add to My templates',m.item.saved?'disabled':'','primary full')+
   action('report','Report plan',attr('presence:'+m.item.sender)):'';
  if(m.messagePage)return window.WorkoutUI.sheet({title:card.name,large:true,headerLeft:backButton(),body:content,footer:controls});
  return api.sheet(card.name,content,b('close-modal','Back','secondary')+controls,true,'','library-destination');}
 case 'share-report':return sheet('Report',reasonField+'<p>The owner can review this report and the reported content.</p>'+action('submit','Send report','','primary full'));
 case 'share-block':return sheet('Block friend?',`<p>Stop both connections and hide exchanged plans. Previously saved copies remain. Unblocking requires a new connection.</p>${action('confirm','Block friend','','danger-soft full')}`);
 case 'share-reports':return sheet('Review reports',m.reports.map(r=>`<article class="sharing-card"><strong>${esc(r.name)} · ${esc(r.reason)}</strong>${r.card?preview(JSON.parse(r.card)):r.body?'<p>'+esc(r.body)+'</p>':''}
 ${['Dismiss',...(r.card||r.body?['Remove item']:[]),'Suspend sharing'].map(v=>action('decide',v,attr(r.id)+` data-decision="${v}"`)).join('')}</article>`).join('')||'<p>No open reports.</p>');
 }
}
let busy=false;
async function handle(key,d){
 if(!key.startsWith('share-'))return false;
 if(busy)return true;
 const op=key.slice(6),m=api.getModal(),peer=peerId(d.id),get=selector=>document.querySelector('#modal-root '+selector);
 busy=true;interaction++;
 try{
  if(op.startsWith('together-'))return await window.WorkoutTogether.handle(op.slice(9),d,m);
  if(op==='partner'){
   if(connection.eligible()&&navigator.onLine)await call({action:'state'});
   const partner=selectedPartner();
   show('partner',{selected:partner?.id||'',previous:live()?.partner_choice||null});
   return true;
  }
  if(op==='partner-save'&&m?.type==='share-partner'){
   const id=get('[data-training-partner]').value,remote=peerId(id)||null;
   if(id===m.selected){api.closeModal();return true;}
   if(remote||m.previous||connection.last()?.partner_choice){
    if(!live())throw Error('Reconnect to change your connected training partner.');
    await call({action:'training-partner',previous:m.previous,peer:remote});
   }
   await window.WorkoutGroupsStore.command('demo-partner',{id:remote?null:id||null},[]);
   api.closeModal();api.render();api.toast('Training partner updated');return true;
  }
  if(op==='live-workout'){
   if(peer){await call({action:'state',partner_view:peer});if(api.getModal()!==m)return true;}
   const p=training().find(person=>person.id===d.id&&person.canViewLiveWorkout);
   if(p)show('live-workout',{id:p.id,name:p.name,restoreSelector:`[data-action="share-live-workout"][data-id="${CSS.escape(p.id)}"]`});
   return true;
  }
  if(op==='thread'&&!peer){
   if(localFriends().some(person=>person.id===d.id))await show('local-thread',{id:d.id});
   return true;
  }
  if(op==='new-message'){show('recipients');return true;}
  if(op==='attachments'){openAttachments(get('[data-action=share-attachments]'));return true;}
  if(op==='link'){show('link');return true;}
  if(op==='attach-link'){
   const value=get('[data-message-url]').value.trim();
   if(!httpLink(value)||value.length>1000)throw Error('Enter a full http or https link, up to 1,000 characters.');
   Object.assign(m.returnTo,{link:value,nonce:null});api.closeModal();get('#friend-message-draft')?.focus();return true;
  }
  if(op==='unlink'){m.link='';m.nonce=null;api.renderModal();get('#friend-message-draft')?.focus();return true;}
  if(op==='compose'&&['share-thread','share-local-thread'].includes(m?.type)){
   if(['weekly','template'].includes(d.kind))show('picker',{kind:d.kind,local:m.type==='share-local-thread',peer:m.peer});
   return true;
  }
  if(op==='review'&&m?.type==='share-picker'){
   const kind=m.kind,lib=window.WorkoutSplitLibrary;
   const item=window.WorkoutLibraryBrowser.attachmentItems(kind).find(x=>x.id===d.id&&x.group===d.source);
   if(!item)throw Error('This item is no longer available.');
   const record=item.record||(kind==='weekly'?lib.preview(item.id,api.getData()):lib.prepareSingle(item.id,api.getData())[0].entity);
   show('review',{card:makeCard(kind,record),local:m.local,peer:m.peer});return true;
  }
  if((op==='send'||op==='local-send')&&m?.returnTo?.type==='share-picker'){
   m.card.message=(m.note||'').trim();
  }
  if(op==='review'){
   const to=get('[data-plan-friend]')?.value??m.peer;
   if(!m.local&&!to)throw Error('Choose a friend.');
   const selected=planChoices()[Number(get('[data-plan-choice]').value)];
   if(!selected)throw Error('Choose a saved plan.');
   const {kind,x}=selected,card=makeCard(kind,x);
   card.message=get('[data-plan-message]').value.trim();
   Object.assign(m,{id:x.id,kind,note:card.message,peer:to});
   show('review',{card,local:m.local,peer:to});return true;
  }
  if(op==='local-card'){show('local-card',{card:previews.get(m.id)[Number(d.index)].card});return true;}
  if(op==='local-send'){
   const thread=m.returnTo.returnTo,items=previews.get(thread.id)||[];
   items.push({card:m.card,time:Date.now()});previews.set(thread.id,items);
   finishRecipient(thread);m.returnTo=thread;api.closeModal();
   const scroll=get('.sheet-content');if(scroll)scroll.scrollTop=scroll.scrollHeight;
   return true;
  }
  if(op==='preview-message'){
   if(m?.type!=='share-local-thread'||!localFriends().some(person=>person.id===m.id))return true;
   const body=outgoing(m);
   finishRecipient(m);Object.assign(m,{draft:'',link:''});
   const items=previews.get(m.id)||[];
   items.push({body,time:Date.now()});previews.set(m.id,items);
   showSentMessage(m,previewTimeline(m,localFriends().find(person=>person.id===m.id)));
   get('#friend-message-draft')?.focus({preventScroll:true});
   return true;
  }
  if(op==='thread'&&peer&&!connection.eligible())throw Error('Open your connected account to message this friend.');
  if(op==='options'){show('options',{id:d.id});return true;}
  if(op==='map'){show('map',{view:'Map'});return true;}
  if(op==='pin'||op==='view'){m.id=d.id||m.id;m.view=d.view||'Map';update();return true;}
  if(op==='stop'){
   connection.stop();
   await call({action:'stop'});api.toast('Gym sharing stopped');if(m)api.renderModal();return true;
  }
  if(!connection.eligible()){await show('inbox',{kind:d.kind,items:[]});return true;}
  if(!live())await call({action:'state'});
  if(!live())throw Error('Reconnect to share with friends.');
  const s=live();
  switch(op){
  case 'open-copy':{
   const recordId='shared-'+d.id;
   if(m.type!=='share-inbox'||!m.kind||!m.items.some(x=>x.id===d.id&&x.recipient===s.me.id))break;
   api.openModal({type:'library-browser',kind:m.kind,tab:'created',query:'',sort:'default',filter:'all',
    returnTo:m,receiptCopy:true,detail:{id:recordId,origin:'saved'}});
   break;
  }
  case 'dismiss':{
   if(m.type!=='share-inbox'||!m.kind||!m.items.some(x=>x.id===d.id&&x.recipient===s.me.id))break;
   const ids=dismissedShares();
   if(m.showDismissed)ids.delete(d.id);else ids.add(d.id);
   localStorage.setItem('workout.dismissedShares',JSON.stringify([...ids]));
   if(!ids.size)m.showDismissed=false;
   api.renderModal();break;
  }
  case 'show-dismissed':m.showDismissed=!m.showDismissed;api.renderModal();break;
  case 'preferences':show('preferences');break;
  case 'pref':await call({action:'preferences',key:d.key,enabled:!s.options[d.key]});api.renderModal();break;
  case 'checkin':show('checkin',{session:api.getTraining()});break;
  case 'start':{
   if(!m.session||m.session!==api.getTraining())throw Error('Open your active workout first.');
   const venue=get('[data-share-venue]').value,audience=[...document.querySelectorAll('[data-share-peer]:checked')].map(v=>v.value);
   if(!venue||!audience.length)throw Error('Choose a gym and at least one friend.');
   await call({action:'checkin',session:m.session,venue,audience,device:connection.device});
   if(m.session!==api.getTraining()){connection.stop();await call({action:'stop'});}
   if(m===api.getModal())api.closeModal();break;
  }
  case 'thread':
  case 'inbox':{
   if(!d.kind){
    if(peer){
     const page=await call({action:'thread',peer});
     if(api.getModal()===m){
      const list=m?.type==='share-recipients'?m.returnTo:m;
      if(messageList(list)){const row=list.threads?.find(x=>x.peer===peer);if(row)row.unread=page.peer_unread;}
      await show('thread',{peer,items:page.items,more:page.more});
      const scroll=get('.sheet-content');if(scroll)scroll.scrollTop=scroll.scrollHeight;
     }
    }else{
     const {threads}=await call({action:'threads'});
     if(api.getModal()===m)await show('inbox',{threads});
    }
    break;
   }
   let {items,more}=await call({action:'inbox'});
   while(d.kind&&more&&api.getModal()===m){
    const page=await call({action:'inbox',before:items.at(-1).cursor});
    items.push(...page.items);more=page.more;
   }
   if(api.getModal()===m)await show('inbox',{peer,items,more,kind:d.kind});break;
  }
  case 'older':{
   const page=await call({action:'thread',peer:m.peer,before:m.items[0].id});
   if(api.getModal()!==m)break;
   const scroll=get('.sheet-content'),height=scroll.scrollHeight;
   m.items.unshift(...page.items);m.more=page.more;m.history=true;api.renderModal();
   get('.sheet-content').scrollTop=get('.sheet-content').scrollHeight-height;
   break;
  }
  case 'quote':
  case 'unquote':{
   const item=m.items.find(x=>x.id===d.id&&x.card);
   m.quote=item?{id:item.id,name:JSON.parse(item.card).name,created:item.created}:null;
   m.nonce=null;api.renderModal();get('#friend-message-draft')?.focus();break;
  }
  case 'reply':{
   const body=outgoing(m),sentDraft=m.draft;
   m.nonce||=crypto.randomUUID();
   const page=await call({action:'reply',peer:m.peer,nonce:m.nonce,body,quote:m.quote?.id||null});
   if(api.getModal()!==m)break;
   finishRecipient(m);
   if(sentDraft===m.draft)Object.assign(m,{draft:'',quote:null});
   m.link='';
   Object.assign(m,{items:page.items,more:page.more,nonce:null,history:false});
   showSentMessage(m,timeline(m,live()));
   if(messageList(m.returnTo))m.returnTo.threads=(await call({action:'threads'})).threads;
   break;
  }
  case 'more':{
   const page=await call({action:'inbox',before:m.items.at(-1).cursor});
   m.items.push(...page.items);m.more=page.more;api.renderModal();break;
  }
  case 'preview':{
   const item=m.items.find(x=>x.id===d.id);
   if(item.recipient===s.me.id){await call({action:'read',item:item.id});item.opened=true;}
   if(m===api.getModal())await show('preview',{item});break;
  }
  case 'compose':show('compose',{id:d.id,kind:d.kind,peer});break;
  case 'send':{
   await call({action:'share',card:m.card,peer:m.peer});
   if(m===api.getModal()){
    const parent=m.returnTo?.returnTo;
    if(messageList(parent)||parent?.type==='share-thread'){
     finishRecipient(parent);m.returnTo=parent;api.closeModal();
     const list=messageList(parent)?parent:parent.returnTo;
     if(messageList(list))list.threads=(await call({action:'threads'})).threads;
     const page=await call({action:'thread',peer:m.peer});
     if(api.getModal()===parent){
      if(parent.type==='share-thread'&&parent.peer===m.peer){Object.assign(parent,{items:page.items,more:page.more,history:false});api.renderModal();}
      else await show('thread',{peer:m.peer,items:page.items,more:page.more});
      const scroll=get('.sheet-content');if(scroll)scroll.scrollTop=scroll.scrollHeight;
     }
     api.toast('Plan sent');break;
    }
    m.returnTo=parent;api.closeModal();
   }
   api.toast('Plan sent');break;
  }
  case 'save':{
   if(m.item.saved||m.item.recipient!==s.me.id)break;
   await call({action:'read',item:m.item.id});
   const entry=copyPlan(JSON.parse(m.item.card));
   entry.entity.id='shared-'+m.item.id;
   entry.entity.notes='Shared by '+(friend(m.item.sender,s)?.name||'a friend');
   const records=api.getData()[entry.kind==='template'?'templates':'weekly_plans'];
   if(!records.some(record=>record.id===entry.entity.id)){
    const days=entry.kind==='weekly_plan'?entry.entity.slots.map(slot=>{
     slot.id='linked-'+slot.id;
     return {kind:'template',entity:slot.template};
    }):[];
    await window.WorkoutStore.saveBatch([...days,entry]);
   }
   m.item.saved=true;api.renderModal();
   try{await call({action:'saved',item:m.item.id});api.toast('Independent copy saved');}
   catch{api.toast('Saved on device. Receipt could not be sent.');}
   break;
  }
  case 'mute':await call({action:'mute',peer,enabled:!friend(peer)?.muted});api.renderModal();break;
  case 'disconnect':await call({action:'disconnect',id:peer});api.closeModal();api.render();break;
  case 'block':show('block',{peer});break;
  case 'confirm':await call({action:'block',peer:m.peer});await window.WorkoutGroupsStore.command('friend-remove',{id:'presence:'+m.peer},[]);api.closeModal(true);api.render();break;
  case 'unblock':await call({action:'unblock',peer:d.id});api.renderModal();break;
  case 'report':show('report',{peer,item:d.item||m?.item?.id});break;
  case 'submit':await call({action:'report',peer:m.peer,item:m.item,reason:get('[data-report-reason]').value});api.closeModal();api.toast('Report sent');break;
  case 'reports':show('reports',{reports:(await call({action:'reports'})).reports});break;
  case 'decide':
   if(d.decision!=='Dismiss'&&!window.confirm(d.decision+'?'))break;
   m.reports=(await call({action:'resolve',id:d.id,decision:d.decision})).reports;api.renderModal();break;
  }
 }catch(error){
  if(op==='inbox'&&!d.kind&&api.getModal()===m&&WorkoutFriendInvites.hasReceived()){
   show('inbox',{threads:[],threadError:'Conversations could not be loaded.'});
  }
  api.toast(op==='stop'?'Could not reach the server. Renewal stopped on this device.':error.message);}
 finally{busy=false;}
 return true;
}
window.WorkoutSharing={init,header,messageButton,recipientDirectory,now,gym,friendCount,sendButton,settings,modal,update,refreshMessages,handle};
})();
