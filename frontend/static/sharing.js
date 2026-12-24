/* Private online plan exchange and self-reported, temporary gym check-ins.
 * Keep the transport out of WorkoutStore's persistent offline mutation queue. */
(()=>{
'use strict';
let api,connection;
const init=(host,source)=>{api=host;connection=source;};
const live=()=>connection?.live(),esc=x=>api.esc(String(x)),b=(...args)=>api.button(...args);
const action=(key,label,attrs='',cls='text-button')=>{
 const topic=['checkin','stop','start','map','view','pin'].includes(key)?'checkin':'inbox';
 return b('share-'+key,label,cls,attrs+' data-help-id="action.share-'+topic+'"');
};
const attr=id=>`data-id="${esc(id)}"`;
const peerId=id=>id?.startsWith('presence:')?id.slice(9):'';
const friend=(id,s=live())=>s?.friends.find(p=>p.id===id);
const enabled=()=>connection?.eligible()&&window.WorkoutGroupsUI.enabled();
const call=payload=>connection.command(payload);
const show=(type,values={})=>api.openModal({type:'share-'+type,returnTo:api.getModal(),...values});
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
function gym(id,s=live()){
 const p=friend(peerId(id),s);
 return p?.venue_until>s?.now?s.venues[p.venue]:null;
}
const friendCount=id=>friend(peerId(id))?.friends_count??null;
function training(){
 const social=window.WorkoutGroupsStore.get();
 if(!social)return [];
 const s=live();
 return window.WorkoutGroups.friendDirectory(social).sections.flatMap(v=>v.people)
  .map(p=>({...p,gym:gym(p.id,s)})).filter(p=>p.gym||connection.status(p.id).kind==='training');
}
function now(){
 const people=training(),pins=people.some(p=>p.gym);
 return `<div class="groups-heading"><h2>Working out now${people.length?' ('+people.length+')':''}</h2>${pins?action('map','Map ›'):''}</div>${people.length?`<div class="social-surface">${people.map(p=>b('groups-person',`<span class="friend-training-dot"></span><strong>${esc(p.name)}</strong><small>${p.gym?esc(p.gym[0]):'Training now'}</small>`,'training-contact',attr(p.id))).join('')}</div>`:'<p class="small muted">No friends sharing a workout right now.</p>'}`;
}
function header(){
 return action('inbox','Inbox <span data-share-count></span>','','text-button social-inbox');
}
function settings(){
 return connection.eligible()?`<div class="settings-group">${action('preferences',api.icon('settings')+'<span>Plan & gym sharing</span>'+api.icon('chevron'),'','settings-link')}</div>`:'';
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
 const stat=document.querySelector('[data-friend-count]');
 if(stat){
  const n=friendCount(stat.dataset.friendCount);
  stat.querySelector('strong').textContent=n==null?'—':n.toLocaleString();
  stat.setAttribute('aria-label',n==null?'Friend count private':'Connected friends: '+n);
 }
 const area=document.querySelector('[data-working-now]');
 if(area)replace(area,now());
 const count=document.querySelector('[data-share-count]');
 if(count)replace(count,s?.unread?String(s.unread):'');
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
 return `<div class="sharing-actions">${p?.mutual?action('compose','Send plan',attr(m.id))+action('inbox','Shared plans',attr(m.id)):''}
 ${b('groups-person-photo','Choose contact photo','text-button',attr(m.id))}
 ${p?.mutual?action('mute',p.muted?'Unmute plan notifications':'Mute plan notifications',attr(m.id)):''}
 ${p?action('disconnect','Disconnect activity',attr(m.id)):''}
 ${online?action('report','Report friend',attr(m.id))+action('block','Block friend',attr(m.id)):''}
 ${b('groups-friend-remove','Remove friend','text-button red',attr(m.id))}</div>`;
}
function preferences(s){
 const pref=(key,label)=>action('pref',`<span>${label}</span><strong>${s.options[key]?'On':'Off'}</strong>`,`role="switch" aria-checked="${!!s.options[key]}" data-key="${key}"`,'training-contact');
 return `<p>Exchange activity codes both ways to connect. You can then turn activity status off separately.</p>
 ${pref('inbox','Send and receive plans')}${pref('counts','Show connected friend count to friends')}${pref('venues','Allow gym check-ins')}
 <p class="small muted">Choose your gym and audience each workout. Friends may keep a screenshot. Maps load a public gym area from OpenStreetMap when opened.</p>
 ${s.checkin?action('stop','Stop sharing gym'):''}${b('presence-open','Activity sharing','text-button full')}
 ${s.blocked.map(p=>action('unblock','Unblock '+esc(p.name),attr(p.id),'text-button full')).join('')}
 ${window.WorkoutAccounts.context?.account?.kind==='owner'?action('reports','Review reports','','text-button full'):''}`;
}
function checkin(s){
 const list=s.friends.filter(p=>p.mutual);
 return list.length?`<label class="field">Public gym<select data-share-venue><option value="">Choose a gym</option>${Object.entries(s.venues).map(([id,v])=>`<option value="${id}">${esc(v[0])}</option>`).join('')}</select></label>
 <h3>Visible to</h3>${list.map(p=>`<label class="setting-toggle">${esc(p.name)}<input type="checkbox" data-share-peer value="${esc(p.id)}"></label>`).join('')}
 <p>Share this gym until you stop or leave this workout. If offline, it may remain visible for up to two minutes. Friends can take screenshots.</p>
 ${action('start','Share gym','','primary full')}`:'<p>Exchange activity codes both ways to choose friends.</p>';
}
function inbox(m,s){
 const rows=(m.items||[]).filter(x=>(!m.peer||[x.sender,x.recipient].includes(m.peer))&&
  (!m.kind||(x.recipient===s.me.id&&JSON.parse(x.card).kind===m.kind)));
 return `${m.kind?b('close-modal','‹ Back to library','text-button'):''}<div class="row">${action('compose','Send plan',m.peer?attr('presence:'+m.peer):'')}${action('preferences','Sharing options')}</div>
 ${s.friends.some(p=>p.mutual)?'':'<p>Exchange activity codes both ways with a friend to share plans.</p>'}
 ${rows.map(x=>{
  const card=JSON.parse(x.card),mine=x.sender===s.me.id,p=friend(mine?x.recipient:x.sender,s);
  if(!p)return '';
  return action('preview',`<small>${mine?'To':'From'} ${esc(p.name)} · ${new Date(x.created*1000).toLocaleDateString()}${x.saved?' · Saved':!mine&&!x.opened?' · New':''}</small><strong>${esc(card.name)}</strong><span>${card.kind==='weekly'?'Weekly plan':'Template'} · ${card.days.length} workout${card.days.length===1?'':'s'}</span>`,attr(x.id),'sharing-card');
 }).join('')||'<p>No shared plans here yet.</p>'}${m.more?action('more','Load older plans'):''}`;
}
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
function compose(m,s){
 if(!s.options.inbox)return '<p>Turn on plan sharing in Sharing options first.</p>';
 const choices=planChoices(),friends=s.friends.filter(p=>p.accepts);
 if(!friends.length)return '<p>Both friends need to exchange activity codes and allow plan sharing.</p>'+b('presence-open','Activity sharing','text-button');
 if(!choices.length)return '<p>Save a template or weekly plan to your library first.</p>';
 return `<label class="field">Friend<select data-plan-friend><option value="">Choose a friend</option>${friends.map(p=>`<option value="${esc(p.id)}" ${p.id===m.peer?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
 <label class="field">Training plan<select data-plan-choice>${choices.map(({kind,x},i)=>`<option value="${i}" ${x.id===m.id&&kind===m.kind?'selected':''}>${kind==='weekly'?'Weekly plan':'Template'} · ${esc(x.name)}</option>`).join('')}</select></label>
 <label class="field">Message (optional)<textarea maxlength="240" data-plan-message>${esc(m.note||'')}</textarea></label>
 <p>Includes exercise and set targets, loads, rest and schedule. Private notes and equipment stay here. Recipients can keep their own copy. Share only plans you have permission to send.</p>
 ${action('review','Review plan','','primary full')}`;
}
function modal(m){
 if(!m?.type.startsWith('share-'))return null;
 const s=live(),sheet=(title,body)=>api.sheet(title,`<div class="sharing-panel">${body}</div>`,'',true);
 if(m.type==='share-options')return sheet('Friend options',options(m));
 if(m.type==='share-map')return sheet('Working out now','<div data-gym-list>'+mapContent(m)+'</div>');
 if(m.type==='share-inbox'&&m.kind)return sheet(m.kind==='weekly'?'Weekly-plan library':'Template library',receivedLibrary(m,s));
 if(!s)return sheet(m.kind?'Shared with you':'Inbox','<p>Open your personal account online to share plans and gym check-ins. Local demo contacts cannot receive plans.</p>');
 switch(m.type){
 case 'share-preferences':return sheet('Sharing options',preferences(s));
 case 'share-checkin':return sheet('Share gym',checkin(s));
 case 'share-inbox':return sheet(m.kind?'Shared with you · '+(m.kind==='weekly'?'Weekly plans':'Templates'):'Inbox',inbox(m,s));
 case 'share-compose':return sheet('Send to friend',compose(m,s));
 case 'share-review':return sheet('Review plan',preview(m.card)+action('send','Send to '+esc(friend(m.peer)?.name||'friend'),'','primary full'));
 case 'share-preview':{
  const card=JSON.parse(m.item.card),sender=friend(m.item.sender,s);
  let body;
  try{body=window.WorkoutDestinationPreview.training(card.kind,copyPlan(card,true).entity);}
  catch(error){body='<p role="status">'+esc(error.message)+'</p>'+preview(card);}
  return api.sheet(card.name,(sender?'<p>From '+esc(sender.name)+'</p>':'')+(card.message?'<p>'+esc(card.message)+'</p>':'')+body,
  b('close-modal','Back','secondary')+(m.item.recipient===s.me.id?
  action('save',m.item.saved?'Saved to library':card.kind==='weekly'?'Add to My plans':'Add to My templates',m.item.saved?'disabled':'','primary full')+
  action('report','Report plan',attr('presence:'+m.item.sender)):''),true,'','library-destination');}
 case 'share-report':return sheet('Report',reasonField+'<p>The owner can review this report and the reported content.</p>'+action('submit','Send report','','primary full'));
 case 'share-block':return sheet('Block friend?',`<p>Stop both connections and hide exchanged plans. Previously saved copies remain. Unblocking requires a new connection.</p>${action('confirm','Block friend','','danger-soft full')}`);
 case 'share-reports':return sheet('Review reports',m.reports.map(r=>`<article class="sharing-card"><strong>${esc(r.name)} · ${esc(r.reason)}</strong>${r.card?preview(JSON.parse(r.card)):''}
 ${['Dismiss',...(r.card?['Remove item']:[]),'Suspend sharing'].map(v=>action('decide',v,attr(r.id)+` data-decision="${v}"`)).join('')}</article>`).join('')||'<p>No open reports.</p>');
 }
}
let busy=false;
async function handle(key,d){
 if(!key.startsWith('share-'))return false;
 if(busy)return true;
 const op=key.slice(6),m=api.getModal(),peer=peerId(d.id),get=selector=>document.querySelector('#modal-root '+selector);
 busy=true;
 try{
  if(op==='options'){show('options',{id:d.id});return true;}
  if(op==='map'){show('map',{view:'Map'});return true;}
  if(op==='pin'||op==='view'){m.id=d.id||m.id;m.view=d.view||'Map';update();return true;}
  if(op==='stop'){
   connection.stop();
   await call({action:'stop'});api.toast('Gym sharing stopped');if(m)api.renderModal();return true;
  }
  if(!connection.eligible()){show('inbox',{kind:d.kind,items:[]});return true;}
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
  case 'inbox':{
   let {items,more}=await call({action:'inbox'});
   while(d.kind&&more&&api.getModal()===m){
    const page=await call({action:'inbox',before:items.at(-1).cursor});
    items.push(...page.items);more=page.more;
   }
   if(api.getModal()===m)show('inbox',{peer,items,more,kind:d.kind});break;
  }
  case 'more':{
   const page=await call({action:'inbox',before:m.items.at(-1).cursor});
   m.items.push(...page.items);m.more=page.more;api.renderModal();break;
  }
  case 'preview':{
   const item=m.items.find(x=>x.id===d.id);
   if(item.recipient===s.me.id){await call({action:'read',item:item.id});item.opened=true;}
   if(m===api.getModal())show('preview',{item});break;
  }
  case 'compose':show('compose',{id:d.id,kind:d.kind,peer});break;
  case 'review':{
   const to=get('[data-plan-friend]').value;
   if(!to)throw Error('Choose a friend.');
   const {kind,x}=planChoices()[Number(get('[data-plan-choice]').value)];
   const card=makeCard(kind,x);card.message=get('[data-plan-message]').value.trim();
   Object.assign(m,{note:card.message,id:x.id,kind,peer:to});show('review',{card,peer:to});break;
  }
  case 'send':{
   await call({action:'share',card:m.card,peer:m.peer});
   if(m===api.getModal()){
    const parent=m.returnTo?.returnTo;
    if(parent?.type==='share-inbox'){
     const {items,more}=await call({action:'inbox'});Object.assign(parent,{items,more});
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
   if(!records.some(record=>record.id===entry.entity.id))await window.WorkoutStore.saveBatch([entry]);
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
  case 'report':show('report',{peer,item:m?.item?.id});break;
  case 'submit':await call({action:'report',peer:m.peer,item:m.item,reason:get('[data-report-reason]').value});api.closeModal();api.toast('Report sent');break;
  case 'reports':show('reports',{reports:(await call({action:'reports'})).reports});break;
  case 'decide':
   if(d.decision!=='Dismiss'&&!window.confirm(d.decision+'?'))break;
   m.reports=(await call({action:'resolve',id:d.id,decision:d.decision})).reports;api.renderModal();break;
  }
 }catch(error){api.toast(op==='stop'?'Could not reach the server. Renewal stopped on this device.':error.message);}
 finally{busy=false;}
 return true;
}
window.WorkoutSharing={init,header,now,gym,friendCount,sendButton,settings,modal,update,handle};
})();
