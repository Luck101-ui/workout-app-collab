/* The personal editor owns every writable set. This layer only coordinates partners. */
(()=>{
'use strict';
let api,source,demo,joining=false;
const key='workout.together.demo';
const esc=value=>api.esc(String(value??''));
const button=(op,label,attrs='',variant='secondary')=>window.WorkoutUI.button({
 action:'share-together-'+op,html:label,variant,attributes:'data-help-id="topic.train-together" '+attrs
});
function init(host,context){
 api=host;source=context;
 try{demo=JSON.parse(localStorage.getItem(key));}catch{demo=null;}
 try{cache=JSON.parse(localStorage.getItem(draftKey));}catch{cache=null;}
}
function saveDemo(value){
 if(value)localStorage.setItem(key,JSON.stringify(value));
 else localStorage.removeItem(key);
 demo=value;
}
const isJess=p=>p?.demo&&p.name==='Jess'&&p.id===source.selectedPartner()?.id;
function demoWorkout(person){
 if(!isJess(person))return null;
 const step=window.WorkoutSocialDemo.liveWorkout(person,person.id);
 const rows=[{...step,slot:'step',exercise_id:'ex-step-up-dumbbell'}];
 for(const [slot,exercise_id,name,weight,reps] of [
  ['bench','ex-bench-press-barbell','Bench Press (Barbell)',65,8],
  ['curl','ex-wrist-curl-dumbbell','Wrist Curl (Dumbbell)',10,12],
  ['lat','ex-lat-pulldown','Lat Pulldown',50,10]
 ]){
  rows.push({slot,exercise_id,name,measurement:'weight_reps',planned:3,completed:0,
   sets:Array.from({length:3},()=>({type:'normal',weight,reps,completed:false,previous:{weight,reps}}))});
 }
 if(demo?.peer!==person.id||demo.session!==api.activeSession())return rows;
 // Jess moves on her own clock.
 const elapsed=Math.max(0,Date.now()-demo.started);
 const count=Math.floor(elapsed/20000);
 let index=0;
 for(const row of rows){
  row.sets.forEach((set,i)=>{
   if(set.completed){set.completed_at=new Date(demo.started-(3-i)*20000).toISOString();return;}
   if(++index<=count){
    set.completed=true;set.effort_scale='rir';set.effort_value=2;
    set.completed_at=new Date(demo.started+index*20000).toISOString();
   }
  });
  row.completed=row.sets.filter(s=>s.completed).length;
 }
 return rows;
}
function liveRoom(){
 const s=source.live(),r=s?.together;
 if(r){
  const p=s.friends.find(person=>person.id===r.peer&&person.training_partner);
  if(p)return {...r,name:p.name,personId:'presence:'+p.id};
 }
 if(!demo||demo.session!==api.activeSession())return null;
 const partner=source.selectedPartner();
 if(!isJess(partner)||partner.id!==demo.peer)return null;
 const exercises=demoWorkout(partner);
 return {...demo,plans:demo.plans||[],name:'Jess',personId:demo.peer,state:'joined',exercises};
}
function joinButton(p){
 if(!p?.canViewLiveWorkout)return '';
 const s=source.live(),peer=s?.friends.find(f=>'presence:'+f.id===p.id);
 if(!isJess(p)&&!peer?.together_workout)return '';
 const r=liveRoom(),resume=r?.personId===p.id;
 return button('open',resume?'Open partner session':'Train together',
  'data-id="'+esc(p.id)+'" data-together-join aria-label="'+esc((resume?'Open session with ':'Join workout with ')+p.name)+'"','secondary');
}
function available(p){
 if(isJess(p))return demoWorkout(p);
 return source.live()?.friends.find(f=>'presence:'+f.id===p?.id&&f.training_partner)?.workout_progress||[];
}
function header(room){
 if(!room)return '';
 const name=esc(room.name),leave=button('end','Leave','','text');
 if(room.state==='invited')return `<aside data-together-strip><strong>${name} wants to train with you</strong><div>${button('accept','Accept')}${button('leave','Decline','','text')}</div></aside>`;
 if(room.state==='waiting')return `<aside data-together-strip><span>Waiting for ${name} to accept</span>${button('leave','Cancel','','text')}</aside>`;
 return `<div data-together-header-line><strong>Training with ${name}</strong>${leave}</div>`;
}
function match(room,ex){return room.exercises.find(e=>e.exercise_id===ex.exercise_id&&e.measurement===ex.measurement&&!Object.values(room.pairs).includes(e.slot)&&!room.plans?.some(p=>p.other===e.slot));}
function menu(ex){
 if(!ex||!api?.editorSession())return '';
 const r=liveRoom();
 if(r?.state!=='joined'||r.session!==api.editorSession().id||r.plans?.some(plan=>plan.mine===ex.id))return '';
 const paired=r.pairs[ex.id];
 return paired||match(r,ex)?button(paired?'unpair':'pair',paired?'Do separately':'Do together','data-slot="'+esc(ex.id)+'"','text'):'';
}
function modal(m){
 if(m.type==='share-together-jam')return window.WorkoutJam.sheet(m);
 if(m.type==='share-together-choose'){
  const list=m.rows.map(r=>`<label data-together-choice><input type="checkbox" value="${esc(r.slot)}" checked><span>${esc(r.name)}<small>${r.sets.length} planned sets</small></span></label>`).join('');
  return api.sheet('Train with '+m.name,`<p class="sheet-note">${m.demo?'Jess accepts automatically in this demo.':'Your partner will receive an invitation.'} ${m.expected?'Join the selected exercises in your active workout.':'Join the selected exercises. You can also start with none selected.'} Each person logs their own sets.</p><h3>Shared exercises</h3>${list||'<p>Add exercises together once connected.</p>'}`,button('join','Join workout','','primary'));
 }
 if(m.type==='share-together-end')return api.sheet('Leave partner session?', '<p>Your workout and logged sets stay open.</p>',button('leave','Leave session','','primary'));
 return null;
}
async function handle(op,d,m){
 const r=liveRoom();
 if(op.startsWith('jam-')){
  const session=api.editorSession()?.id;
  if(!session||api.activeSession()!==session)throw Error('Open the active workout first.');
  return window.WorkoutJam.handle(op.slice(4),api,()=>jamContext(session,liveRoom()),m);
 }
 if(op==='open'){
  if(r?.personId===d.id){api.resumePartner();return true;}
  if(!isJess(source.training().find(p=>p.id===d.id)))await source.call({action:'state',partner_view:d.id.replace(/^presence:/,'')});
  const p=source.training().find(p=>p.id===d.id&&p.canViewLiveWorkout);
  if(!p)throw Error('This partner is no longer sharing a workout.');
  const s=source.live(),workout=s?.friends.find(f=>'presence:'+f.id===p.id)?.together_workout;
  if(!workout&&!isJess(p))throw Error('Join is unavailable for this workout.');
  const lib=api.getData().exercises;
  const rows=available(p).filter(row=>row.slot&&lib.some(e=>!e.archived&&e.id===row.exercise_id&&e.measurement===row.measurement));
  api.openModal({type:'share-together-choose',name:p.name,person:p.id,demo:!!p.demo,rows,workout,expected:api.activeSession()||null,returnTo:m});return true;
 }
 if(op==='join'&&m?.type==='share-together-choose'){
  if(joining)return true;
  const selected=new Set([...document.querySelectorAll('[data-together-choice] input:checked')].map(n=>n.value));
  const p=source.training().find(p=>p.id===m.person&&p.canViewLiveWorkout);
  if(!p||(!m.demo&&source.live()?.friends.find(f=>'presence:'+f.id===p.id)?.together_workout!==m.workout))throw Error('This workout has changed. Reopen Join.');
  joining=true;
  try{
   const result=await api.joinPartnerWorkout(m.rows.filter(row=>selected.has(row.slot)),m.expected);
   if(m.demo){
    saveDemo({...result,demo:true,token:crypto.randomUUID(),peer:p.id,started:Date.now(),plans:[]});
   }else{
    const store=window.WorkoutStore;
    await store.sync();
    // save() starts synchronization asynchronously. Wait behind the active sync
    // before the presence service checks that the personal session exists.
    await store.flushLocal();
    const saved=store.getState();
    if(saved.pending||saved.conflict)throw Error('Your workout is saved on this device. Sync it, then reopen Join.');
    await source.call({action:'pulse',device:source.device,session:result.session});
    const response=await source.call({action:'together',operation:'invite',plans_client:true,peer:p.id.slice(9),workout:m.workout,...result});
    if(response.together)window.WorkoutJam.rememberGuest(response.together.token);
   }
   update();
  }finally{joining=false;}
  return true;
 }
 if(!r||r.session!==api.editorSession()?.id)throw Error('Open the active partner workout first.');
 if(op==='end'){api.openModal({type:'share-together-end',token:r.token});return true;}
 if(m?.token&&m.token!==r.token)throw Error('The partner session has changed.');
 if(op==='view'||op==='self'){
  if(op==='self'||viewing.has(d.slot))viewing.delete(d.slot);
  else viewing.add(d.slot);
  api.render();
  document.querySelector('[data-together-slot="'+CSS.escape(d.slot)+'"] [data-person="'+op+'"]')?.focus({preventScroll:true});
  return true;
 }
 if(op==='participate'){await participate(r,d.slot);return true;}
 if(op==='remove'){
  const entry=entryFor(d.slot);
  if(!entry||entry.frozen)throw Error('This exercise has changed.');
  await command(r,'remove-plan',{plan:entry.plan,revision:entry.revision});
  api.closeModal(true);return true;
 }
 const ex=api.editorSession().exercises.find(e=>e.id===d.slot);
 if(!['accept','leave','pair','unpair'].includes(op))return true;
 const other=ex&&match(r,ex)?.slot;
 if(op==='leave'){
  await api.flushEditor();
  await keepDrafts(r.session);
 }
 if(r.demo){
  if(op==='leave')saveDemo(null);
  else{
   const next={...demo,pairs:{...demo.pairs}};
   if(op==='unpair')delete next.pairs[d.slot];
   else if(op==='pair'&&other)next.pairs[d.slot]=other;
   saveDemo(next);
  }
 }else await source.call({action:'together',operation:op,peer:r.peer,token:r.token,slot:d.slot,other});
 if(m)api.closeModal(true);
 update();return true;
}

// Only this profile's drafts are stored. Partner rows are read from fresh presence.
const draftKey='workout.together.plans';
let cache=null,keeping=null;
const viewing=new Set(),pending=new Map(),joiningPlans=new Set();
const entryFor=id=>cache?.entries.find(item=>item.exercise.id===id);
function draft(id){
 if(!cache||cache.session!==api.editorSession()?.id)return null;
 const item=entryFor(id);
 return item&&!item.kept?item.exercise:null;
}
function saveCache(){
 if(cache)localStorage.setItem(draftKey,JSON.stringify(cache,(key,value)=>key==='kept'?undefined:value));
 else localStorage.removeItem(draftKey);
}
function planning(session){
 const room=liveRoom();
 return room?.session===session&&room.state==='joined'||cache?.session===session;
}
function selfName(room){
 return (!room.demo&&source.live()?.me.name)||window.WorkoutProfile.read().name?.trim()||'You';
}
function title(session){
 if(!api||!source)return session.name;
 const room=liveRoom();
 if(room?.session!==session.id||room.state!=='joined'||!/^(Morning|Afternoon|Evening) Workout$/.test(session.name))return session.name;
 if(selfName(room)==='You')return room.name+' & You · Workout';
 const names=[room.name,selfName(room)].sort();
 return names.join(' and ').slice(0,150)+'’s Workout';
}
function planRows(exercise){
 return exercise.sets.map(({id,type,reps,duration,target_effort})=>({
  id,type,reps:reps??null,duration:duration??null,target_effort:target_effort??null
 }));
}
function applyRows(item,plan){
 const ex=item.exercise,old=new Map(ex.sets.map(set=>[set.id,set]));
 ex.sets=plan.sets.map((row,index)=>{
  const personal=old.get(row.id)||item.suggestions[index]||item.suggestions.at(-1);
  return {...structuredClone(personal),...row};
 });
 item.revision=plan.revision;
 item.base=JSON.stringify(planRows(ex));
}
function makeDraft(plan){
 const library=api.getData().exercises.find(e=>e.id===plan.exercise_id&&!e.archived);
 if(!library)return null;
 const exercise=api.instanceFromExercise(library);
 const item={plan:plan.id,exercise,suggestions:exercise.sets};
 applyRows(item,plan);
 return item;
}
function nextLoad(ex){
 const item=entryFor(ex.id);
 if(!item||item.personal)return {};
 const previous=item.suggestions[ex.sets.length];
 return previous?{weight:previous.weight}:{};
}
function typedWeight(ex){
 const item=entryFor(ex.id);
 if(item&&!item.kept)item.personal=true;
}
async function command(room,operation,fields){
 if(room.state!=='joined'||room.token!==liveRoom()?.token)throw Error('Reconnect to the partner session.');
 if(!room.demo){
  const response=await source.call({action:'together',operation,token:room.token,peer:room.peer,...fields});
  return response.together;
 }
 const next=structuredClone(demo);
 next.plans??=[];
 const plan=next.plans.find(p=>p.id===fields.plan);
 if(operation==='add-plans'){
  for(const row of fields.plans)next.plans.push({...row,revision:1});
 }else if(operation==='edit-plan'){
  plan.sets=fields.sets;
  plan.revision++;
 }else if(operation==='remove-plan'){
  next.plans=next.plans.filter(p=>p!==plan);
 }else if(operation==='join-plan')plan.mine=fields.slot;
 saveDemo(next);
 update();
 return liveRoom();
}
async function addPlans(exercises,picker){
 const room=liveRoom();
 if(!room||!room.plans||cache?.token!==room.token)throw Error('Reconnect to add exercises together.');
 if(api.editorSession().exercises.length+cache.entries.length+exercises.length>100)throw Error('A workout can hold 100 exercises.');
 // Begin with one blank target. Never seed a public plan with someone's history.
 const selection=JSON.stringify(exercises.map(ex=>ex.exercise_id));
 if(picker.planSelection!==selection){
  picker.planSelection=selection;
  picker.plans=exercises.map(ex=>({id:crypto.randomUUID(),exercise_id:ex.exercise_id,
  sets:[{id:crypto.randomUUID(),type:'normal',reps:null,duration:null,target_effort:null}]}));
 }
 await command(room,'add-plans',{plans:picker.plans});
}
function capture(exId){
 const item=entryFor(exId);
 if(!item||item.kept)return;
 if(item.frozen)item.personal=true;
 else if(JSON.stringify(planRows(item.exercise))!==item.base)scheduleEdit(item);
 saveCache();
}
function scheduleEdit(item){
 if(pending.has(item))return;
 const timer=setTimeout(()=>flushPlan(item).catch(error=>api.toast(error.message)),350);
 pending.set(item,{timer});
}
async function flushPlan(item){
 const task=pending.get(item);
 if(task?.promise)return task.promise;
 clearTimeout(task?.timer);
 pending.delete(item);
 const room=liveRoom();
 if(!cache||room?.token!==cache.token||!cache.entries.includes(item))return;
 const write=async()=>{
  while(!item.frozen&&cache?.token===room.token&&cache.entries.includes(item)){
   const sets=planRows(item.exercise),sent=JSON.stringify(sets);
   if(sent===item.base)break;
   const response=await command(room,'edit-plan',{plan:item.plan,revision:item.revision,sets});
   const server=response?.plans.find(p=>p.id===item.plan);
   if(!server)break;
   item.revision=server.revision;
   item.base=sent;
   saveCache();
  }
 };
 const promise=write().catch(async error=>{
  // Refresh the winning revision before scheduling any further edits.
  if(!room.demo&&navigator.onLine)await window.WorkoutFriendPresence.refresh(true);
  throw error;
 }).finally(()=>pending.delete(item));
 pending.set(item,{promise});
 return promise;
}
async function participate(room,id){
 const item=entryFor(id);
 if(!item||item.kept||joiningPlans.has(id))return;
 if(!room.plans.some(p=>p.id===item.plan))throw Error('Refresh this partner session.');
 joiningPlans.add(id);
 try{
  await api.flushEditor();
  await flushPlan(item);
  if(api.editorSession()?.id!==room.session||!cache?.entries.includes(item))throw Error('Reopen your partner session.');
  if(api.editorSession().exercises.length>=100)throw Error('A workout can hold 100 exercises.');
  const result=await command(room,'join-plan',{plan:item.plan,slot:id});
  if(!result?.plans.some(p=>p.id===item.plan&&p.mine===id))throw Error('Refresh your workout to check the join.');
  viewing.delete(id);
  item.joined=true;
  saveCache();
  await keepDrafts(room.session,[item]);
  if(api.getModal()?.type==='exercise-options')api.closeModal(true);
 }finally{joiningPlans.delete(id);}
}
async function keepDrafts(session,items=cache?.entries.filter(item=>item.personal||item.joined)||[]){
 while(keeping)await keeping;
 if(!items.length||cache?.session!==session)return;
 const active=items.filter(item=>cache.entries.includes(item));
 if(!active.length)return;
 try{
  for(const item of active)item.kept=true;
  keeping=api.keepPartnerExercises(session,active.map(item=>item.exercise));
  await keeping;
  if(cache?.session===session){
   cache.entries=cache.entries.filter(item=>!active.includes(item));
   saveCache();
  }
 }catch(error){
  for(const item of active)item.kept=false;
  throw error;
 }finally{keeping=null;}
}
function draftMenu(ex){
 const item=entryFor(ex.id),attrs='data-slot="'+esc(ex.id)+'"';
 return button('participate','Join exercise',attrs)+
  (!item.frozen?button('remove','Remove from shared plan',attrs,'text'):'');
}

function syncDrafts(room,entity,container){
 if(cache?.session!==entity.id||cache.token!==room.token){
  viewing.clear();
  cache={session:entity.id,token:room.token,demo:!!room.demo,entries:[]};
  saveCache();
 }
 const visible=new Set(),recover=[];
 for(const plan of room.plans||[]){
  if(plan.mine&&entity.exercises.some(ex=>ex.id===plan.mine))continue;
  let item=cache.entries.find(entry=>entry.plan===plan.id);
  if(!item){
   // A joined log may still be arriving through the personal store on another device.
   if(plan.mine)continue;
   item=makeDraft(plan);
   if(!item)continue;
   cache.entries.push(item);
   saveCache();
  }
  if(item.kept)continue;
  const ex=item.exercise;
  let redraw=false;
  let dirty=JSON.stringify(planRows(ex))!==item.base;
  if(!item.frozen&&plan.revision>item.revision&&(!pending.has(item)||plan.mine||plan.other)){
   if(dirty&&!(plan.mine||plan.other))api.toast('Your partner updated the shared sets. Check the new targets.');
   applyRows(item,plan);
   dirty=false;
   redraw=true;
   saveCache();
  }
  if(!item.frozen&&(plan.mine||plan.other)){
   item.frozen=true;
   if(dirty)item.personal=true;
   saveCache();
  }
  if(plan.mine&&plan.mine===ex.id&&!joiningPlans.has(ex.id)){
   item.joined=true;
   recover.push(item);
   continue;
  }
  if(dirty&&!item.frozen&&!pending.has(item))scheduleEdit(item);
  visible.add(ex.id);
  const old=container.querySelector('[data-exercise-card="'+CSS.escape(ex.id)+'"]');
  if(!old)container.insertAdjacentHTML('beforeend',api.renderExerciseCard(ex));
  else if(redraw)old.outerHTML=api.renderExerciseCard(ex);
 }
 for(const node of container.querySelectorAll('[data-exercise-card]')){
  if(!visible.has(node.dataset.exerciseCard))node.remove();
 }
 const removed=cache.entries.filter(entry=>!room.plans?.some(p=>p.id===entry.plan));
 if(removed.length){
  recover.push(...removed.filter(entry=>entry.personal));
  cache.entries=cache.entries.filter(entry=>entry.personal||!removed.includes(entry));
  saveCache();
 }
 if(recover.length&&!keeping)keepDrafts(entity.id,recover).catch(error=>api.toast(error.message));
}
function rail(room,ex,joined,other,selected){
 const attrs='data-slot="'+esc(ex.id)+'"';
 const personAttrs=(side,pressed)=>attrs+' data-person="'+side+'" aria-pressed="'+pressed+'"';
 const mine=joined?button('self',window.WorkoutAvatars.markup(window.WorkoutProfile.read())+
  '<span>'+esc(selfName(room))+'</span>',personAttrs('self',!selected),'text'):'';
 const peer=other?button('view',source.avatar(source.contact(room.personId,room.name))+
  '<span>'+esc(room.name)+'</span>',personAttrs('view',selected),'text'):'';
 const join=joined?'':button('participate',api.icon('plus'),attrs+' aria-label="Join '+esc(ex.name)+'"','text');
 return `<div data-together-people>${mine}${join}${peer}</div>`;
}
function updateCard(room,node,entity){
 const id=node.dataset.togetherSlot,card=node.closest('[data-exercise-card]');
 const item=entryFor(id);
 const ex=entity.exercises.find(e=>e.id===id)||draft(id);
 if(!ex)return;
 const plan=room?.plans?.find(p=>p.mine===id||p.id===item?.plan);
 const other=room?.pairs[id]||plan?.other;
 const partner=other&&room.exercises.find(row=>row.slot===other&&row.exercise_id===ex.exercise_id);
 const joined=!draft(id);
 const active=room?.state==='joined'&&(plan||other);
 const selected=!!(active&&other&&viewing.has(id));
 if(!selected&&card.hasAttribute('data-viewing-partner')){
  const restored=document.createElement('template');
  restored.innerHTML=api.renderExerciseCard(ex);
  const slot=restored.content.querySelector('[data-together-slot]');
  if(active)source.replace(slot,rail(room,ex,joined,other,false));
  card.replaceWith(restored.content);
  return;
 }
 source.replace(node,active?rail(room,ex,joined,other,selected):'');
 if(!selected)return;
 if(!card.hasAttribute('data-viewing-partner')){
  card.setAttribute('data-viewing-partner','');
  while(node.nextElementSibling)node.nextElementSibling.remove();
  card.querySelector('.exercise-tools')?.remove();
  node.insertAdjacentHTML('afterend','<div data-partner-sets></div>');
 }
 const body=partner?source.partnerTable(partner)+'<div class="sheet-note">'+esc(room.name)+'’s sets · View only</div>':
  '<p class="sheet-note">Partner sets unavailable</p>';
 source.replace(node.nextElementSibling,body);
}
function jamContext(session,r){
 const room=r?.session===session?r:null;
 return window.WorkoutJam.context(session,room,!!room&&room.personId===demo?.peer);
}
function update(){
 const entity=api.editorSession(),node=document.querySelector('[data-together-header]');
 if(!entity||!node)return;
 const r=liveRoom(),room=r?.session===entity.id?r:null;
 const container=document.querySelector('[data-together-drafts]');
 const input=document.querySelector('.active-workout .editor-name-input');
 if(input&&document.activeElement!==input&&input.value!==title(entity))input.value=title(entity);
 source.replace(node,header(room));
 source.replace(document.querySelector('[data-workout-jam]'),window.WorkoutJam.row(jamContext(entity.id,room)));
 if(room?.state==='joined'&&container)syncDrafts(room,entity,container);
 else if(!room&&cache?.session===entity.id){
  if(source.live()||cache.demo){
   container?.replaceChildren();
   if(!keeping){
    const old=cache;
    keepDrafts(entity.id).then(()=>{
     if(cache===old){cache=null;saveCache();viewing.clear();}
    }).catch(error=>api.toast(error.message));
   }
  }else{
   source.replace(node,'<p class="sheet-note">Reconnect to resume shared planning.</p>');
   container?.replaceChildren();
  }
 }
 for(const el of document.querySelectorAll('.active-workout [data-together-slot]'))updateCard(room,el,entity);
}
window.WorkoutTogether={init,joinButton,menu,update,modal,handle,demoWorkout,draft,draftMenu,typedWeight,planning,addPlans,capture,nextLoad,title};
})();
