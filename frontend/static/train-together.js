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
 // Jess moves on her own clock. A simulated rendezvous only advances her example.
 const elapsed=Math.max(0,Date.now()-demo.started);
 const base=Math.floor(elapsed/20000);
 const count=demo.readyAt&&Date.now()>=demo.readyAt+3500
  ?Math.max(base,(demo.advance||0)+Math.floor((Date.now()-demo.readyAt-3500)/20000)):base;
 let index=0;
 for(const row of rows){
  row.sets.forEach((set,i)=>{
   if(set.completed){set.completed_at=new Date(demo.started-(3-i)*20000).toISOString();return;}
   if(++index<=count){
    set.completed=true;set.effort_scale='rir';set.effort_value=2;
    set.completed_at=new Date(Math.min(demo.started+index*20000,(demo.readyAt||Infinity)+3500+Math.max(0,index-(demo.advance||0))*20000)).toISOString();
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
 return {...demo,name:'Jess',personId:demo.peer,state:'joined',exercises,
  peer_ready:demo.ready&&Date.now()-demo.readyAt>=3500?demo.pairs[demo.ready]:null};
}
function joinButton(p,viewer=false){
 if(!p?.canViewLiveWorkout)return '';
 const s=source.live(),peer=s?.friends.find(f=>'presence:'+f.id===p.id);
 if(!isJess(p)&&!peer?.together_workout)return '';
 const r=liveRoom(),resume=r?.personId===p.id;
 return button('open',viewer?(resume?'Open partner session':'Train together'):(resume?'Open':'Join'),
  'data-id="'+esc(p.id)+'" data-together-join aria-label="'+esc((resume?'Open session with ':'Join workout with ')+p.name)+'"',viewer?'secondary':'text');
}
function available(p){
 if(isJess(p))return demoWorkout(p);
 return source.live()?.friends.find(f=>'presence:'+f.id===p?.id&&f.training_partner)?.workout_progress||[];
}
function latest(ex){
 return (ex?.sets||[]).reduce((last,s,i)=>{
  if(!s.completed)return last;
  const when=Date.parse(s.completed_at)||0;
  return !last||when>=last.when?{set:s,index:i,when}:last;
 },null);
}
function summary(set,ex){
 const effort=set.effort_scale&&set.effort_value!=null?' · '+set.effort_value+' '+set.effort_scale.toUpperCase():'';
 return api.formatSet(set,ex.measurement,false)+effort;
}
function currentExercise(rows){return rows?.find(x=>x.sets.some(s=>!s.completed));}
function header(room,entity){
 if(!room)return '';
 const name=esc(room.name),leave=button('end','Leave','','text');
 if(room.state==='invited')return `<aside data-together-strip><strong>${name} wants to train with you</strong><div>${button('accept','Accept')}${button('leave','Decline','','text')}</div></aside>`;
 if(room.state==='waiting')return `<aside data-together-strip><span>Waiting for ${name} to accept</span>${button('leave','Cancel','','text')}</aside>`;
 const my=entity.exercises.find(e=>e.sets.some(s=>!s.completed));
 const upcoming=entity.exercises.filter(e=>room.pairs[e.id]&&e.sets.some(s=>!s.completed));
 const next=upcoming.find(e=>e.id===room.ready||room.pairs[e.id]===room.peer_ready)||upcoming[0];
 const other=currentExercise(room.exercises);
 let status='';
 if(!room.exercises.length)status='Partner progress unavailable';
 else if(room.peer_ready&&room.pairs[my?.id]!==room.peer_ready){
  const waiting=room.exercises.find(ex=>ex.slot===room.peer_ready);if(waiting)status=room.name+' is ready for '+waiting.name;
 }else if(other&&my&&room.pairs[my.id]!==other.slot)status=room.name+' is doing '+other.name;
 return `<div data-together-header-line><strong>Training with ${name}${room.demo?' · Demo':''}</strong>${leave}</div>${status?`<aside data-together-strip><span>${esc(status)}${next?`<small>Next together · ${esc(next.name)}</small>`:''}</span></aside>`:''}`;
}
function exerciseStrip(room,ex){
 if(room?.state!=='joined'||!room.pairs[ex.id])return '';
 const slot=room.pairs[ex.id],partner=room.exercises.find(e=>e.slot===slot),last=latest(partner);
 const mine=latest(ex),name=esc(room.name),done=ex.sets.length&&ex.sets.every(s=>s.completed);
 const ready=room.ready===ex.id,theyReady=room.peer_ready===slot;
 const current=currentExercise(room.exercises),same=current?.slot===slot||theyReady;
 const cue=done?'Your sets complete':!partner?'Partner progress unavailable':ready&&theyReady?'Both ready':theyReady?name+' is ready':ready?'You’re ready':same?(last&&(!mine||last.when>=mine.when)?'Your turn':mine?name+'’s turn':'Together'):'Meet here';
 const label=last?`${name} logged set ${last.index+1}<small>${esc(summary(last.set,partner))}</small>`:name+(same?' is on this exercise':' · No sets logged here yet');
 const attrs='data-slot="'+esc(ex.id)+'"';
 return `<div data-together-cue>${cue==='Together'?cue:'Together · '+cue}</div><div data-together-strip>${partner?button('sets',label,attrs,'text'):`<span>${name}</span>`}${!ready&&!done&&(!same||theyReady)&&partner&&partner.completed<partner.planned?button('ready','I’m ready',attrs,'secondary'):''}</div>`;
}
function history(r,m){
 const ex=r?.token===m.token&&r.exercises.find(e=>e.slot===r.pairs[m.slot]);
 if(!ex)return '<p>These sets are no longer shared.</p>';
 const sets=ex.sets.flatMap((s,i)=>s.completed?[`<li>Set ${i+1} · ${esc(summary(s,ex))}</li>`]:[]);
 return `<h3>${esc(ex.name)}</h3>${sets.length?`<ul>${sets.join('')}</ul>`:'<p>No sets logged yet.</p>'}`;
}
function update(){
 const entity=api.editorSession(),node=document.querySelector('[data-together-header]');
 if(!entity||!node)return;
 const r=liveRoom(),room=r?.session===entity.id?r:null;
 source.replace(node,header(room,entity));
 const m=api.getModal();
 if(m?.type==='share-together-sets')source.replace(document.querySelector('[data-together-history]'),history(room,m));
 for(const el of document.querySelectorAll('[data-together-slot]')){
  const ex=entity.exercises.find(e=>e.id===el.dataset.togetherSlot);
  if(ex)source.replace(el,exerciseStrip(room,ex));
 }
}
function match(room,ex){return room.exercises.find(e=>e.exercise_id===ex.exercise_id&&e.measurement===ex.measurement&&!Object.values(room.pairs).includes(e.slot));}
function menu(ex){
 if(!ex||!api?.editorSession())return '';
 const r=liveRoom();
 if(r?.state!=='joined'||r.session!==api.editorSession().id)return '';
 const paired=r.pairs[ex.id];
 return paired||match(r,ex)?button(paired?'unpair':'pair',paired?'Do separately':'Do together','data-slot="'+esc(ex.id)+'"','text'):'';
}
function modal(m){
 if(m.type==='share-together-choose'){
  const list=m.rows.map(r=>`<label data-together-choice><input type="checkbox" value="${esc(r.slot)}" checked><span>${esc(r.name)}<small>${r.sets.length} planned sets</small></span></label>`).join('');
  return api.sheet('Train with '+m.name,`<p class="sheet-note">${m.demo?'Jess accepts automatically in this demo.':'Your partner will receive an invitation.'} ${m.expected?'Selected exercises are matched or added to your active workout.':'Start a personal workout with the selected exercises.'} Each person logs their own sets.</p><h3>Shared exercises</h3>${list||'<p>No matching library exercises are available.</p>'}`,button('join','Join workout',list?'':'disabled','primary'));
 }
 if(m.type==='share-together-end')return api.sheet('Leave partner session?', '<p>Your workout and logged sets stay open.</p>',button('leave','Leave session','','primary'));
 if(m.type==='share-together-sets'){
  const r=liveRoom();
  return api.sheet((r?.name||'Partner')+'’s sets','<div data-together-history>'+history(r,m)+'</div>');
 }
 return null;
}
async function handle(op,d,m){
 const r=liveRoom();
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
  if(!selected.size)throw Error('Select at least one shared exercise.');
  const p=source.training().find(p=>p.id===m.person&&p.canViewLiveWorkout);
  if(!p||(!m.demo&&source.live()?.friends.find(f=>'presence:'+f.id===p.id)?.together_workout!==m.workout))throw Error('This workout has changed. Reopen Join.');
  joining=true;
  try{
   const result=await api.joinPartnerWorkout(m.rows.filter(row=>selected.has(row.slot)),m.expected);
   if(m.demo){
    saveDemo({...result,demo:true,token:crypto.randomUUID(),peer:p.id,started:Date.now(),ready:null});
   }else{
    const store=window.WorkoutStore;
    await store.sync();
    // save() starts synchronization asynchronously. Wait behind the active sync
    // before the presence service checks that the personal session exists.
    await store.flushLocal();
    const saved=store.getState();
    if(saved.pending||saved.conflict)throw Error('Your workout is saved on this device. Sync it, then reopen Join.');
    await source.call({action:'pulse',device:source.device,session:result.session});
    await source.call({action:'together',operation:'invite',peer:p.id.slice(9),workout:m.workout,...result});
   }
   update();
  }finally{joining=false;}
  return true;
 }
 if(!r||r.session!==api.editorSession()?.id)throw Error('Open the active partner workout first.');
 if(op==='end'){api.openModal({type:'share-together-end',token:r.token});return true;}
 if(op==='sets'){api.openModal({type:'share-together-sets',slot:d.slot,token:r.token});return true;}
 const ex=api.editorSession().exercises.find(e=>e.id===d.slot);
 if(m?.token&&m.token!==r.token)throw Error('The partner session has changed.');
 if(!['accept','leave','ready','pair','unpair'].includes(op))return true;
 const other=ex&&match(r,ex)?.slot;
 if(r.demo){
  if(op==='leave')saveDemo(null);
  else{
   const next={...demo,pairs:{...demo.pairs}};
   if(op==='ready'&&next.pairs[d.slot]){
    next.ready=d.slot;next.readyAt=Date.now();
    const rows=demoWorkout(source.selectedPartner()),index=rows.findIndex(row=>row.slot===next.pairs[d.slot]);
    next.advance=Math.max(next.advance||0,rows.slice(0,index).reduce((sum,row)=>sum+row.planned,0)-2);
   }else if(op==='unpair'){delete next.pairs[d.slot];next.ready=null;}
   else if(op==='pair'&&other)next.pairs[d.slot]=other;
   saveDemo(next);
  }
 }else await source.call({action:'together',operation:op,peer:r.peer,token:r.token,slot:d.slot,other});
 if(m)api.closeModal(true);
 update();return true;
}
window.WorkoutTogether={init,joinButton,menu,update,modal,handle,demoWorkout};
})();
