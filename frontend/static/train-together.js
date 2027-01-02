/* The personal editor owns every writable set. This layer only coordinates partners. */
(()=>{
'use strict';
let api,source,demo,joining=false;
const key='workout.together.demo';
const esc=value=>api.esc(String(value??''));
const button=(op,label,attrs='',variant='secondary',modifiers=[])=>window.WorkoutUI.button({
 action:'share-together-'+op,html:label,variant,modifiers,attributes:attrs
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
  row.rest_seconds=60;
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
 const finish = demoFinishTime(demo,exercises);
 return {...demo,joint:true,peer_finished_at:Date.now()>=finish?new Date(finish).toISOString():null,plans:demo.plans||[],name:'Jess',personId:demo.peer,state:'joined',exercises};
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
function finishTime(value){
 const date=new Date(value);
 const hour=date.getHours();
 return (hour%12||12)+':'+String(date.getMinutes()).padStart(2,'0')+(hour<12?' a.m.':' p.m.');
}
function demoFinishTime(room,exercises=demoWorkout(source.selectedPartner())){
 return room.started+20000*exercises.reduce((sum,ex)=>sum+ex.sets.length,0);
}
function header(room){
 if(!room)return '';
 const name=esc(room.name);
 if(room.state==='invited')return `<aside data-together-strip><strong>${name} wants to train with you</strong><div>${button('accept','Accept')}${button('leave','Decline','','text')}</div></aside>`;
 if(room.state==='waiting')return `<aside data-together-strip><span>Waiting for ${name} to accept</span>${button('leave','Cancel','','text')}</aside>`;
 const status=room.peer_finished_at?'Finished at '+finishTime(room.peer_finished_at):'<i aria-hidden="true"></i>Training';
 const avatar=source.avatar(source.contact(room.personId,room.name));
 return `<div data-together-header-line>${avatar}<strong>${name}</strong><small>${status}</small>${window.WorkoutJam.row(jamContext(room.session,room),true)}</div>`;
}
function joinedRoom(session){
 if(!api||!source)return null;
 const room=liveRoom();
 return room?.state==='joined'&&room.session===session?room:null;
}
function finishContext(session){
 const room=joinedRoom(session);
 if(room)return {token:room.token,session,owner:room.demo?'demo':source.live().me.id,peer:room.peer,demo:!!room.demo,supported:!!room.joint};
 return !source.live()&&cache?.session===session?cache.finish:null;
}
function finishForm(session){
 const context=finishContext(session);
 if(!context)return '';
 if(context.supported===false)return '<p class="sheet-note">This workout saves privately. Both participants need the updated app to share a joint post.</p>';
 return '<label class="setting-toggle"><span>Share joint post<small>Both participants and friends you have in common can see it once you both finish and share.</small></span><span class="core-switch"><input name="joint_share" type="checkbox" role="switch" aria-label="Share joint post"><span class="core-switch-track" aria-hidden="true"></span></span></label>';
}
const receiptPrefix='workout.together.finish.';
function rememberFinish(context,session,share){
 if(!context||context.supported===false)return;
 const receipt={...context,share};
 if(context.demo){
  receipt.name=window.WorkoutProfile.read().name?.trim()||'Athlete';
  receipt.minutes=Math.max(0,Math.round((Date.parse(session.ended_at)-Date.parse(session.started_at))/60000));
  receipt.partnerEnd=demoFinishTime(demo);
  receipt.partnerMinutes=Math.round((receipt.partnerEnd-demo.started)/60000);
  receipt.published=Math.max(Date.now(),receipt.partnerEnd)/1000;
 }
 localStorage.setItem(receiptPrefix+context.token,JSON.stringify(receipt));
}
function receipts(){
 return Object.keys(localStorage).filter(k=>k.startsWith(receiptPrefix)).map(key=>JSON.parse(localStorage.getItem(key))).filter(Boolean);
}
let sending=false;
async function syncFinishes(){
 const live=source?.live();
 if(sending||!live)return;
 sending=true;
 try{
  for(const item of receipts()){
   if(item.demo||item.owner!==live.me.id||!api.getData().sessions.some(s=>s.id===item.session&&s.status==='completed'))continue;
   const result=await source.call({action:'joint-finish',token:item.token,session:item.session,share:item.share});
   if(['saved','ended'].includes(result.joint_result))localStorage.removeItem(receiptPrefix+item.token);
  }
 }finally{sending=false;}
}
function posts(){
 if(!source)return [];
 const feed=[...(source.live()?.joint_posts||[])];
 for(const item of receipts()){
  if(!item.demo||!item.share||Date.now()<item.partnerEnd||!api.getData().sessions.some(s=>s.id===item.session&&s.status==='completed'))continue;
  feed.push({id:item.token,published:item.published,participants:[{name:item.name,minutes:item.minutes},{name:'Jess',minutes:item.partnerMinutes}]});
 }
 return feed.map(post=>({...post,kind:'joint',id:'joint:'+post.id,createdAt:new Date(post.published*1000).toISOString()}));
}
function match(room,ex){return room.exercises.find(e=>e.exercise_id===ex.exercise_id&&e.measurement===ex.measurement&&!Object.values(room.pairs).includes(e.slot)&&!room.plans?.some(p=>p.other===e.slot));}
function menu(ex){
 if(!ex||!api?.editorSession())return '';
 const r=liveRoom();
 if(r?.state!=='joined'||r.session!==api.editorSession().id||r.plans?.some(plan=>plan.mine===ex.id))return '';
 const paired=r.pairs[ex.id];
 return paired||match(r,ex)?button(paired?'unpair':'pair',paired?'Do separately':'Do together','data-slot="'+esc(ex.id)+'"','text'):'';
}
function joinLabel(count){
 return count?'Join with '+count+(count===1?' exercise':' exercises'):'Join without exercises';
}
function updateChoices(sheet,selected){
 const count=selected.size;
 sheet.querySelector('[data-choice-count]').textContent=count+' selected';
 sheet.querySelector('[data-action="share-together-clear"]').disabled=!count;
 sheet.querySelector('[data-action="share-together-join"]').textContent=joinLabel(count);
}
document.addEventListener('change',event=>{
 const input=event.target;
 if(!input.matches('[data-together-choice] input'))return;
 const m=api.getModal();
 if(m?.type!=='share-together-choose')return;
 if(input.checked)m.selected.add(input.value);
 else m.selected.delete(input.value);
 updateChoices(input.closest('[role="dialog"]'),m.selected);
});
function modal(m){
 if(m.type==='share-together-jam')return window.WorkoutJam.sheet(m);
 if(m.type==='share-together-choose'){
  const count=m.selected.size;
  const list=m.rows.map(r=>`<label data-together-choice><input type="checkbox" value="${esc(r.slot)}" ${m.selected.has(r.slot)?'checked':''}><span>${esc(r.name)}<small>${r.sets.length} planned ${r.sets.length===1?'set':'sets'}</small></span></label>`).join('');
  const controls=`<div data-together-choice-tools><span data-choice-count role="status">${count} selected</span>${button('clear','Clear all',count?'':'disabled','text')}</div>`;
  const body='<h3>Exercises to add</h3>'+(list?controls+list:'<p>No exercises to add yet.</p>');
  return api.sheet('Train with '+m.name,body,button('join',joinLabel(count),'','primary',['full']));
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
  api.openModal({type:'share-together-choose',name:p.name,person:p.id,demo:!!p.demo,rows,selected:new Set(rows.map(row=>row.slot)),workout,expected:api.activeSession()||null,returnTo:m});return true;
 }
 if(op==='clear'&&m?.type==='share-together-choose'){
  m.selected.clear();
  const sheet=document.querySelector('#modal-root [role="dialog"]');
  const choices=sheet.querySelectorAll('[data-together-choice] input');
  for(const input of choices)input.checked=false;
  choices[0]?.focus({preventScroll:true});
  updateChoices(sheet,m.selected);
  return true;
 }
 if(op==='join'&&m?.type==='share-together-choose'){
  if(joining)return true;
  const selected=new Set(m.selected);
  const p=source.training().find(p=>p.id===m.person&&p.canViewLiveWorkout);
  if(!p||(!m.demo&&source.live()?.friends.find(f=>'presence:'+f.id===p.id)?.together_workout!==m.workout))throw Error('This workout has changed. Reopen Join.');
  joining=true;
  try{
   const declined=m.rows.filter(row=>!selected.has(row.slot));
   const result=await api.joinPartnerWorkout(m.rows,m.expected,selected);
   const paired=new Set(Object.values(result.pairs));
   const skipped=declined.filter(row=>!paired.has(row.slot));
   if(m.demo){
    const plans=skipped.map(row=>({id:crypto.randomUUID(),exercise_id:row.exercise_id,other:row.slot,revision:1,skipped:true,
     sets:row.sets.map(({type,reps,duration})=>({id:crypto.randomUUID(),type,reps,duration,target_effort:null}))}));
    saveDemo({...result,demo:true,token:crypto.randomUUID(),peer:p.id,started:Date.now(),program_slots:m.rows.map(row=>row.slot),plans});
   }else{
    const store=window.WorkoutStore;
    await store.sync();
    // save() starts synchronization asynchronously. Wait behind the active sync
    // before the presence service checks that the personal session exists.
    await store.flushLocal();
    const saved=store.getState();
    if(saved.pending||saved.conflict)throw Error('Your workout is saved on this device. Sync it, then reopen Join.');
    await source.call({action:'pulse',device:source.device,session:result.session});
    const response=await source.call({action:'together',operation:'invite',plans_client:true,peer:p.id.slice(9),workout:m.workout,skipped:skipped.map(row=>row.slot),...result});
    if(response.together)window.WorkoutJam.rememberGuest(response.together.token);
   }
   update();
  }finally{joining=false;}
  return true;
 }
 if(!r||r.session!==api.editorSession()?.id)throw Error('Open the active partner workout first.');
 if(op==='rename'){api.closeModal(true);const input=document.querySelector('.editor-name-input');input?.focus();input?.select();return true;}
 if(op==='end'){api.openModal({type:'share-together-end',token:r.token});return true;}
 if(m?.token&&m.token!==r.token)throw Error('The partner session has changed.');
 if(op==='view'||op==='self'){
  switchPerson(r,d.slot,op);
  return true;
 }
 if(op==='exit'||op==='participate'&&r.away?.includes(d.slot)){
  const ex=api.editorSession().exercises.find(e=>e.id===d.slot);
  if(!ex||r.state!=='joined')throw Error('Reopen this exercise.');
  await changeMembership(r,ex.id,op==='participate',async()=>{
   await api.flushEditor();
   switches.get(ex.id)?.animations.forEach(animation=>animation.cancel());
   switches.delete(ex.id);
   viewing.delete(ex.id);
   await command(r,op==='exit'?'leave-exercise':'rejoin-exercise',{slot:ex.id});
   if(m)api.closeModal(true);
   update();
  });
  return true;
 }
 if(op==='participate'){await changeMembership(r,d.slot,true,()=>participate(r,d.slot));return true;}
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
  localStorage.removeItem(receiptPrefix+r.token);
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
function title(session){
 if(!api||!source)return session.name;
 const room=liveRoom();
 if(room?.session!==session.id||room.state!=='joined'||!/^(Morning|Afternoon|Evening) Workout$/.test(session.name))return session.name;
 return 'Partner workout';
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
 else if(operation==='leave-exercise'||operation==='rejoin-exercise'){
  const away=new Set(next.away);
  if(operation==='leave-exercise')away.add(fields.slot);
  else away.delete(fields.slot);
  next.away=[...away];
 }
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
  keeping=api.keepPartnerExercises(session,active.map(item=>item.exercise),cache.order);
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

function arrangeExercises(room,entity,container){
 const nodes=new Map(Array.from(container.children,node=>[node.dataset.exerciseCard||node.dataset.togetherDrafts,node]));
 const personal=entity.exercises.map(ex=>ex.id);
 const slots=new Map(Object.entries(room.pairs).map(([mine,other])=>[other,mine]));
 const planned=[];
 for(const plan of room.plans||[]){
  const id=plan.mine||cache.entries.find(item=>item.plan===plan.id)?.exercise.id;
  if(!nodes.has(id))continue;
  planned.push(id);
  if(plan.other)slots.set(plan.other,id);
 }
 const original=room.program_slots||(room.demo||room.plans?.some(p=>p.skipped)?room.exercises.map(ex=>ex.slot):[]);
 const program=Array.from(new Set([...original.map(slot=>slots.get(slot)),...planned])).filter(id=>nodes.has(id));
 // Only insert the missing drafts. Personal rows retain any deliberate reorder.
 const order=personal.slice();
 for(let i=program.length-1;i>=0;i--){
  const id=program[i];
  if(order.includes(id))continue;
  const next=order.indexOf(program[i+1]);
  const previous=next<0?program.slice(0,i).reverse().find(slot=>order.includes(slot)):null;
  order.splice(next>=0?next:previous?order.indexOf(previous)+1:order.length,0,id);
 }
 let anchor=null;
 for(let i=order.length-1;i>=0;i--){
  const node=nodes.get(order[i]);
  if(!node)continue;
  if(node.hasAttribute('data-together-drafts')&&node.nextElementSibling!==anchor)container.insertBefore(node,anchor);
  anchor=node;
 }
 if(JSON.stringify(cache.order)!==JSON.stringify(order)){cache.order=order;saveCache();}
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
  if(!old)container.insertAdjacentHTML('beforeend','<div data-together-drafts="'+esc(ex.id)+'">'+api.renderExerciseCard(ex)+'</div>');
  else if(redraw)old.outerHTML=api.renderExerciseCard(ex);
 }
 for(const node of container.querySelectorAll('[data-together-drafts]')){
  if(!visible.has(node.dataset.togetherDrafts))node.remove();
 }
 arrangeExercises(room,entity,container);
 const removed=cache.entries.filter(entry=>!room.plans?.some(p=>p.id===entry.plan));
 if(removed.length){
  recover.push(...removed.filter(entry=>entry.personal));
  cache.entries=cache.entries.filter(entry=>entry.personal||!removed.includes(entry));
  saveCache();
 }
 if(recover.length&&!keeping)keepDrafts(entity.id,recover).catch(error=>api.toast(error.message));
}
function away(id){return !!liveRoom()?.away?.includes(id);}
const timersEnabled=()=>window.WorkoutTracking.preferences().restTimer;
function remaining(room,exercise,own){
 if(!timersEnabled()||!exercise?.rest_seconds)return 0;
 const timer=api.exerciseTimer();
 if(own)return timer?.exId===exercise.id?Math.ceil((timer.until-Date.now())/1000):0;
 if(room.demo){
  const latest=Math.max(0,...room.exercises.flatMap(e=>e.sets.map(s=>Date.parse(s.completed_at)||0)));
  return latest&&exercise.sets.some(s=>Date.parse(s.completed_at)===latest)?
   Math.ceil((latest-Date.now())/1000)+exercise.rest_seconds:0;
 }
 const rest=room.peer_rest;
 return rest?.enabled&&rest.slot===exercise.slot?Math.ceil(rest.until-source.live().now):0;
}
function profile(room,ex,person,own,pressed){
 const name=own?'You':room.name;
 const work=person?.sets.filter(set=>set.type!=='warmup')||[];
 const count=work.filter(set=>set.completed).length;
 const summary=work.length?count+' of '+work.length+' working sets complete':person?.sets.length?'Warm-ups only':'No working sets';
 const avatar=own?window.WorkoutAvatars.markup(window.WorkoutProfile.read()):source.avatar(source.contact(room.personId,room.name));
 const progress=work.map(s=>s.completed?'<i data-done></i>':'<i></i>').join('');
 const ended=!own&&room.peer_finished_at;
 const status=ended?'<small data-peer-ended>Finished</small>':count&&count===work.length?'<span data-finished>'+api.icon('check')+'</span>':
  remaining(room,person,own)>0?'<span data-countdown>'+api.icon('timer')+'<span></span></span>':'';
 const attrs=`data-slot="${esc(ex.id)}" aria-label="${esc(name+', '+(ended?'Finished, ':'')+summary)}" data-person="${own?'self':'view'}" aria-pressed="${pressed}"`;
 const content=`${avatar}<span data-person-name>${esc(name)}</span>${status}<span data-progress role="presentation" ${work.length>15?'data-dense':''}>${progress}</span>`;
 return own?button('self',content,attrs,'text'):button('view',content,attrs,'text');
}
function skipping(room,id){
 return room.away?.includes(id)||!!room.plans?.find(p=>p.id===entryFor(id)?.plan)?.skipped;
}
function rail(room,ex,joined,other,partner,selected){
 const attrs='data-slot="'+esc(ex.id)+'"';
 const mine=joined?profile(room,ex,ex,true,!selected)+button('exit',api.icon('close'),
  attrs+' aria-label="Skip exercise '+esc(ex.name)+'"','text'):'';
 let peer=other?profile(room,ex,partner,false,selected):'';
 const skipped=!joined&&skipping(room,ex.id);
 if(skipped&&other){
  const hint='<small data-skip-label>You’re skipping</small>'+'<span data-peer-chevron aria-hidden="true">'+api.icon('chevron')+'</span>';
  peer=peer.replace('aria-pressed=',`aria-expanded="${selected}" aria-pressed=`).replace('<span data-progress',hint+'<span data-progress');
 }
 return `<div data-together-people ${joined?'data-joined':''}>${mine}${peer}${!joined&&!other&&skipped?'<small data-skip-label>You’re skipping</small>':''}</div>`;
}
function partnerBody(room,partner,id){
 const rest=timersEnabled()&&room.peer_rest?.enabled!==false&&partner?.rest_seconds?
  '<span data-read-rest>'+api.icon('timer')+api.duration(partner.rest_seconds)+'</span>':'';
 const lock='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
 return (partner?source.partnerTable(partner,true,!!draft(id)):'<p class="sheet-note">Partner sets unavailable</p>')+
  `<div data-joint-footer>${rest}<span data-view-only>${lock}<span>${esc(room.name)}’s sets · View only</span></span></div>`;
}
function personalControls(card,ex,joined){
 if(!card.querySelector('[data-joint-footer]')){
  const add=card.querySelector('.add-set'),rest=card.querySelector('.rest-divider');
  const footer=document.createElement('div');
  footer.dataset.jointFooter='';
  if(rest){
   rest.insertAdjacentHTML('afterbegin',api.icon('timer'));
   footer.append(rest);
  }
  add.textContent='+ Add Set';
  footer.append(add);
  card.append(footer);
  let number=0;
  card.querySelectorAll('.set-number').forEach((node,i)=>{
   if(ex.sets[i]?.type!=='warmup')number++;
   if(ex.sets[i]?.type==='normal')node.textContent=number;
  });
 }
 card.querySelectorAll('.set-check').forEach(check=>check.disabled=!joined);
}
function details(room,id,entity){
 const item=entryFor(id),ex=entity.exercises.find(e=>e.id===id)||draft(id);
 if(!ex||room?.state!=='joined')return null;
 const plan=room.plans?.find(p=>p.mine===id||p.id===item?.plan);
 const slot=room.pairs[id]||plan?.other;
 if(!plan&&!slot)return null;
 const other=room.peer_away?.includes(slot)?null:slot;
 const partner=other&&room.exercises.find(row=>row.slot===other&&row.exercise_id===ex.exercise_id);
 return {ex,joined:!draft(id)&&!room.away?.includes(id),other,partner};
}
// A presence refresh can land between pointerdown and click. Preserve the actual
// buttons (and keyboard focus) when only their contents or selection change.
function updateRail(node,html){
 if(node._last===html)return;
 const template=document.createElement('template');
 template.innerHTML=html;
 const previous=node.firstElementChild,next=template.content.firstElementChild;
 if(!previous||previous.hasAttribute('data-joined')!==next.hasAttribute('data-joined')){
  node.replaceChildren(next);
 }else{
  for(const current of [...previous.children]){
   const replacement=next.querySelector('[data-action="'+current.dataset.action+'"]');
   if(!replacement){current.remove();continue;}
   if(current.hasAttribute('data-person')){
    current.removeAttribute('aria-description');
    current.setAttribute('aria-label',replacement.getAttribute('aria-label'));
    current.setAttribute('aria-pressed',replacement.getAttribute('aria-pressed'));
    if(replacement.hasAttribute('aria-expanded'))current.setAttribute('aria-expanded',replacement.getAttribute('aria-expanded'));
    current.replaceChildren(...replacement.childNodes);
   }
   replacement.remove();
  }
  previous.append(...next.children);
 }
 node._last=html;
}
function updateCard(room,node,entity){
 const id=node.dataset.togetherSlot,card=node.closest('[data-exercise-card]');
 const state=details(room,id,entity);
 if(!state){
  if(node.childElementCount){
   const ex=entity.exercises.find(e=>e.id===id);
   if(ex)card.outerHTML=api.renderExerciseCard(ex);
   viewing.delete(id);
  }
  return;
 }
 const {ex,joined,other,partner}=state;
 if(!other)viewing.delete(id);
 const selected=viewing.has(id);
 const collapsed=!joined&&!selected&&skipping(room,id);
 const restoreRows=card.hasAttribute('data-collapsed-exercise')&&!collapsed;
 const tools=card.querySelector('.exercise-tools');
 const join=tools?.querySelector('[data-action=share-together-participate]');
 if(joined)join?.remove();
 else if(tools&&!join)tools.insertAdjacentHTML('afterbegin',button('participate','+ Join','data-slot="'+esc(id)+'" aria-label="Join '+esc(ex.name)+'"','text'));
 if(!selected&&!collapsed&&(card.hasAttribute('data-viewing-partner')||restoreRows)){
  const restored=document.createElement('template');
  restored.innerHTML=api.renderExerciseCard(ex);
  const slot=restored.content.querySelector('[data-together-slot]');
  card.replaceWith(restored.content);
  updateCard(room,slot,entity);
  return;
 }
 updateRail(node,rail(room,ex,joined,other,partner,switches.get(id)?.peer??selected));
 for(const clock of node.querySelectorAll('[data-countdown]')){
  const own=clock.closest('[data-person]').dataset.person==='self';
  const value=api.duration(remaining(room,own?ex:partner,own));
  clock.closest('[data-person]').setAttribute('aria-description','Rest remaining '+value);
  if(clock.lastElementChild.textContent!==value)clock.lastElementChild.textContent=value;
 }
 if(collapsed){
  card.setAttribute('data-collapsed-exercise','');
  card.removeAttribute('data-viewing-partner');
  while(node.nextElementSibling)node.nextElementSibling.remove();
  return;
 }
 card.removeAttribute('data-collapsed-exercise');
 if(!selected){personalControls(card,ex,joined);return;}
 if(!card.hasAttribute('data-viewing-partner')){
  card.setAttribute('data-viewing-partner','');
  while(node.nextElementSibling)node.nextElementSibling.remove();
  node.insertAdjacentHTML('afterend','<div data-partner-sets></div>');
 }
 source.replace(node.nextElementSibling,partnerBody(room,partner,id));
}
// Measure before the membership command. Play against the committed card,
// which can be a new DOM node when a draft becomes a personal exercise.
const membershipChanges=new Map();
const membershipEffects=new Map();
const motionAllowed=()=>document.documentElement.dataset.reducedMotion!=='true'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
function exerciseCard(id){
 return document.querySelector('.active-workout [data-exercise-card="'+CSS.escape(id)+'"]');
}
async function changeMembership(room,id,join,change){
 if(membershipChanges.has(id))return;
 const card=exerciseCard(id),slot=card?.querySelector('[data-together-slot]');
 const peer=slot?.querySelector('[data-person=view]')?.getBoundingClientRect();
 const bounds=card?.getBoundingClientRect();
 const before={token:room.token,join,height:bounds?.height,peerWidth:peer?.width,
  peerLeft:peer&&bounds?peer.left-bounds.left:null,played:!motionAllowed()||!slot};
 membershipEffects.get(id)?.();
 if(!join&&slot&&!before.played){
  before.body=[];
  for(let node=slot.nextElementSibling;node;node=node.nextElementSibling)before.body.push(node);
  before.bodyTop=slot.getBoundingClientRect().bottom-bounds.top;
 }
 membershipChanges.set(id,before);
 try{await change();}finally{membershipChanges.delete(id);}
}
function animateMembership(room){
 for(const [id,before] of membershipChanges){
  if(before.played||before.token!==room?.token)continue;
  const card=exerciseCard(id),rail=card?.querySelector('[data-together-people]');
  if(!rail||rail.hasAttribute('data-joined')!==before.join)continue;
  before.played=true;
  if(!motionAllowed())continue;
  const bounds=card.getBoundingClientRect(),peer=rail.querySelector('[data-person=view]');
  const options={duration:200,easing:'cubic-bezier(.2,.7,.25,1)'};
  const effects=[];
  let outgoing;
  if(Math.abs(bounds.height-before.height)>1){
   card.setAttribute('data-membership-motion','');
   effects.push(card.animate([{height:before.height+'px'},{height:bounds.height+'px'}],{...options,id:'membership-height'}));
  }
  if(peer&&before.peerWidth){
   const after=peer.getBoundingClientRect(),dx=before.peerLeft-(after.left-bounds.left);
   effects.push(peer.animate([
    {transform:'translateX('+dx+'px)',width:before.peerWidth+'px',maxWidth:'none'},
    {transform:'translateX(0)',width:after.width+'px',maxWidth:'none'}
   ],{...options,id:'membership-peer'}));
  }
  if(before.join){
   for(const node of card.querySelectorAll('.set-table,[data-joint-footer],[data-person=self]')){
    effects.push(node.animate([{opacity:0},{opacity:1}],{duration:150,easing:'ease-out',id:'membership-in'}));
   }
  }else if(before.body?.length){
   outgoing=document.createElement('div');
   outgoing.dataset.membershipOutgoing='';
   outgoing.inert=true;
   outgoing.setAttribute('aria-hidden','true');
   outgoing.style.top=before.bodyTop+'px';
   outgoing.append(...before.body.filter(node=>!node.isConnected));
   rail.parentNode.append(outgoing);
   effects.push(outgoing.animate([{opacity:1},{opacity:0}],{duration:110,fill:'forwards',id:'membership-out'}));
  }
  function clean(){
   if(membershipEffects.get(id)!==clean)return;
   membershipEffects.delete(id);
   for(const effect of effects)effect.cancel();
   outgoing?.remove();
   card.removeAttribute('data-membership-motion');
  }
  membershipEffects.set(id,clean);
  Promise.allSettled(effects.map(effect=>effect.finished)).then(clean);
 }
}

// Compare rendered fields by visual row, independent of each log's set IDs.
function fields(root){
 const result=new Map();
 root.querySelectorAll('.set-row:not(.header)').forEach((row,i)=>{
  const put=(key,node)=>{
   if(node)result.set(i+':'+key,{node,value:node.tagName==='INPUT'?node.value:node.textContent});
  };
  put('label',row.querySelector('.set-number'));
  put('previous',row.querySelector('.previous-set-value,.previous:not(button)'));
  row.querySelectorAll('input[data-set-field],[data-partner-value]').forEach((el,j)=>put(j,el));
  row.querySelectorAll('.set-effort>*').forEach(el=>put(el.classList.contains('effort-target')?'target':
   el.classList.contains('effort-rating')?'logged':'empty',el));
 });
 return result;
}
function fadeChanges(current,other,out){
 const animations=[];
 for(const [key,{node,value}] of current){
  if(!value||value===other.get(key)?.value)continue;
  // Only the glyphs fade, leaving input fills, badges and row backgrounds in place.
  const color=getComputedStyle(node).color;
  const frames=[{color,webkitTextFillColor:color},{color:'transparent',webkitTextFillColor:'transparent'}];
  animations.push(node.animate(out?frames:frames.reverse(),{id:'switch-field',
   duration:out?85:145,easing:out?'ease-in':'ease-out',fill:out?'forwards':'none'}));
 }
 return animations;
}
const switches=new Map();
function switchPerson(room,id,op){
 const slot=()=>document.querySelector('[data-together-slot="'+CSS.escape(id)+'"]');
 const node=slot(),entity=api.editorSession(),state=details(room,id,entity);
 if(!node||!state)return;
 const last=switches.get(id),card=node.closest('[data-exercise-card]');
 const peer=op==='view'&&!(last?.peer??viewing.has(id));
 if(!state.joined&&skipping(room,id)){
  if(peer)viewing.add(id);else viewing.delete(id);
  updateCard(room,node,entity);
  slot()?.querySelector('[data-person=view]')?.focus({preventScroll:true});
  return;
 }
 if(last){
  last.animations.forEach(a=>a.cancel());
  switches.delete(id);
 }
 const focus=()=>slot()?.querySelector('[data-person="'+op+'"]')?.focus({preventScroll:true});
 const block=value=>{
  for(let el=node.nextElementSibling;el;el=el.nextElementSibling)el.inert=value;
 };
 block(false);
 if(peer===viewing.has(id)){
  updateCard(room,node,entity);focus();return;
 }
 const motion=motionAllowed();
 const task={peer,animations:[]};
 switches.set(id,task);
 const before=fields(card),table=card.querySelector('.set-table');
 const height=table?.getBoundingClientRect().height||0;
 const backgrounds=Array.from(card.querySelectorAll('.set-row:not(.header)'),row=>getComputedStyle(row).backgroundColor);
 const commit=()=>{
  if(switches.get(id)!==task)return;
  task.animations.forEach(a=>a.cancel());
  switches.delete(id);
  block(false);
  const live=liveRoom();
  if(!slot()||room.token!==live?.token||api.editorSession()?.id!==room.session)return;
  if(peer)viewing.add(id);else viewing.delete(id);
  updateCard(live,slot(),api.editorSession());
  if(document.activeElement===document.body||node.contains(document.activeElement))focus();
  if(!motion)return;
  const target=slot()?.closest('[data-exercise-card]'),next=target?.querySelector('.set-table');
  if(!next)return;
  const end=next.getBoundingClientRect().height;
  task.animations=fadeChanges(fields(target),before,false);
  next.querySelectorAll('.set-row:not(.header)').forEach((row,i)=>{
   const color=getComputedStyle(row).backgroundColor;
   if(backgrounds[i]&&backgrounds[i]!==color)task.animations.push(row.animate(
    [{backgroundColor:backgrounds[i]},{backgroundColor:color}],{duration:145,id:'switch-completion'}));
  });
  if(Math.abs(height-end)>.5)task.animations.push(next.animate([{height:height+'px'},{height:end+'px'}],
   {duration:185,easing:'cubic-bezier(.22,.7,.26,1)',id:'switch-height'}));
  switches.set(id,task);
  Promise.allSettled(task.animations.map(a=>a.finished)).then(()=>{if(switches.get(id)===task)switches.delete(id);});
 };
 if(!motion){commit();return;}
 const preview=document.createElement('template');
 preview.innerHTML=peer?partnerBody(room,state.partner,id):api.renderExerciseCard(state.ex);
 if(!peer)personalControls(preview.content.querySelector('section'),state.ex,state.joined);
 block(true);
 updateCard(room,node,entity);
 task.animations=fadeChanges(before,fields(preview.content),true);
 Promise.allSettled(task.animations.map(a=>a.finished)).then(commit);
}
function jamContext(session,r){
 const room=r?.session===session?r:null;
 return window.WorkoutJam.context(session,room,!!room&&room.personId===demo?.peer);
}
let lastTimer='';
function update(){
 const entity=api.editorSession(),node=document.querySelector('[data-together-header]');
 if(!entity||!node)return;
 const r=liveRoom(),room=r?.session===entity.id?r:null;
 if(room?.state==='joined'&&!room.demo){
  const timer=api.exerciseTimer();
  const signature=[room.token,timersEnabled(),timer?.exId,timer?.until].join('/');
  if(signature!==lastTimer){
   lastTimer=signature;
   queueMicrotask(()=>window.WorkoutFriendPresence.refresh(true));
  }
 }
 const container=document.querySelector('.active-workout [data-together-list]');
 const input=document.querySelector('.active-workout .editor-name-input');
 if(input&&document.activeElement!==input&&input.value!==title(entity))input.value=title(entity);
 const joined=room?.state==='joined';
 const edit=node.closest('.editor-header').querySelector('[data-action=editor-options]');
 if(edit)source.replace(edit,joined?api.icon('more'):'Edit');
 source.replace(node,header(room));
 source.replace(document.querySelector('[data-workout-jam]'),joined?'':window.WorkoutJam.row(jamContext(entity.id,room)));
 if(joined&&container){
  syncDrafts(room,entity,container);
  if(!cache.finish){cache.finish=finishContext(entity.id);saveCache();}
 }
 else if(!room&&cache?.session===entity.id){
  if(source.live()||cache.demo){
   container?.querySelectorAll('[data-together-drafts]').forEach(node=>node.remove());
   if(!keeping){
    const old=cache;
    keepDrafts(entity.id).then(()=>{
     if(cache===old){cache=null;saveCache();viewing.clear();}
    }).catch(error=>api.toast(error.message));
   }
  }else{
   source.replace(node,'<p class="sheet-note">Reconnect to resume shared planning.</p>');
   container?.querySelectorAll('[data-together-drafts]').forEach(node=>node.remove());
  }
 }
 for(const el of document.querySelectorAll('.active-workout [data-together-slot]'))updateCard(room,el,entity);
 animateMembership(room);
}
window.WorkoutTogether={joinedRoom,finishContext,finishForm,rememberFinish,syncFinishes,posts,init,joinButton,menu,away,update,modal,handle,demoWorkout,draft,draftMenu,typedWeight,planning,addPlans,capture,nextLoad,title};
})();
