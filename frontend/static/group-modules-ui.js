'use strict';
/* Organizer sheets and member cards for the existing device-local group space. */
window.WorkoutGroupModuleUI=function({api,run,open,name,esc}){
 const M=window.WorkoutGroupModules,T=window.WorkoutTracking,D=window.WorkoutGroups;
 const state=()=>window.WorkoutGroupsStore.get();
 const btn=(verb,label,variant='text',attributes='')=>window.WorkoutUI.button({action:'groups-module-'+verb,html:label,variant,attributes});
 const groupAttr=g=>'data-id="'+esc(g.id)+'"';
 const current=(s,g)=>D.permissions(s,g.id);
 const defaults={total:'workouts',benchmark:'load',consistency:'planned',leaderboard:'estimated'};
 const icons={total:'groups',benchmark:'trophy',consistency:'calendar',leaderboard:'chart'};
 function unit(metric){
  if(M.weightMetric(metric))return T.unit('weight')+(metric==='volume'?'·reps':'');
  if(metric==='distance')return T.unit('distance');
  return ['planned','workouts'].includes(metric)?'sessions':'reps';
 }
 function amount(value,metric){
  if(!Number.isFinite(value))return '—';
  const field=M.weightMetric(metric)?'weight':metric==='distance'?'distance':null;
  const n=field?T.toDisplay(value,field):value;
  return n.toLocaleString(undefined,{maximumFractionDigits:1})+' '+unit(metric);
 }
 function setText(e){
  return e?.set?(e.set.weight?T.format(e.set.weight,'weight')+' '+T.unit('weight')+' × ':'')+e.set.reps+(e.set.weight?'':' reps'):'';
 }
 function period(c){return c.end?c.start+' – '+c.end:'From '+c.start+' · No deadline';}
 function bar(value,total){return '<progress aria-label="Progress" value="'+Math.min(value,total)+'" max="'+Math.max(1,total)+'"></progress>';}
 function stat(title,value,detail=''){return '<div><h3>'+esc(title)+'</h3><strong>'+esc(value)+'</strong>'+detail+'</div>';}
 function postLink(e,label){return e?window.WorkoutUI.button({action:'groups-post-open',html:esc(label),variant:'text',attributes:'data-id="'+esc(e.postId)+'"'}):'';}
 function dataCards(s,g,c,now=Date.now(),preview=false){
  const {rows,me,total,met,weekTotal}=M.summary(s,g,window.WorkoutProgression.estimate,now);
  let main='',a='',b='';
  if(c.kind==='total'){
   main='<strong>'+esc(amount(total,c.metric))+' / '+esc(amount(c.target,c.metric))+'</strong>'+bar(total,c.target);
   a=stat('This week',amount(weekTotal,c.metric));b=stat('My contribution',amount(me?.value||0,c.metric));
  }else if(c.kind==='benchmark'||c.kind==='consistency'){
   main='<strong>'+met+' / '+rows.length+' participants</strong>'+bar(met,rows.length);
   if(c.kind==='benchmark'){
    main+='<small>Reached '+esc(amount(c.target,c.metric))+' · '+esc(c.exerciseName)+'</small>';
    a=stat('My best',amount(me?.value||0,c.metric));b=stat('To target',amount(Math.max(0,c.target-(me?.value||0)),c.metric));
   }else{
    main+='<small>Completed their week</small>';
    a=stat('My week',me?me.value+' / '+me.goal+' sessions':'—');
    b=stat('My streak',(me?.streak||0)+' full weeks');
   }
  }else{
   const ranked=rows.filter(r=>r.rank);
   const leaders=ranked.slice(0,3);
   if(me?.rank&&!leaders.includes(me))leaders.push(me);
   main=leaders.map(r=>'<div class="module-standing" '+(r===me?'aria-current="true"':'')+'><span>'+r.rank+'</span><span>'+esc(D.memberName(s,r.member.userId,'You'))+'<small>'+esc(setText(M.bestMetric(c.metric)?r.best:null))+'</small></span><b>'+esc(amount(r.value,c.metric))+'</b>'+(c.race?bar(r.value,c.target):'')+'</div>').join('')||'<p>The first qualifying entry starts the board.</p>';
   if(ranked.length>leaders.length)main+=btn('standings','All standings', 'text',groupAttr(g));
   if(c.race){
    a=stat('To finish',amount(Math.max(0,c.target-(me?.value||0)),c.metric));
    b=stat('Last entry',me?.last?amount(me.last.value,c.metric):'—',preview?'':postLink(me?.last,me?.last?.video?'Video attached':'View entry'));
    if(ranked[0]?.finish)main+='<small>First to finish · '+esc(D.memberName(s,ranked[0].member.userId,'You'))+'</small>';
   }else{
    a=stat('My rank',me?.rank?'#'+me.rank+' of '+rows.length:'—');
    b=stat('To match first',ranked.length?amount(Math.max(0,ranked[0].value-(me?.value||0)),c.metric):'—',preview?'':postLink(me?.best,'View entry'));
   }
  }
  if(!preview&&me?.pending.length){
   const next=me.pending.at(-1);main+=postLink(next,'Attach video · '+me.pending.length+' pending');
  }
  return '<section class="group-module-grid" aria-label="Group challenge"><div><small>'+esc(M.templates[c.kind][0]+' · '+period(c))+'</small><h2>'+esc(c.title)+'</h2>'+main+'</div>'+a+b+'</section>';
 }
 function samplePreview(rule){
  const g={id:'preview',challenge:{...rule,id:'sample',members:[]}};
  const s={actorId:'sample-you',members:[],posts:[]};
  const now=Date.now(),date=M.localDay(now),sampleDay=date<rule.start?rule.start:rule.end&&date>rule.end?rule.end:date;
  const time=Date.parse(sampleDay+'T12:00:00'),sampleNow=time+3000;
  for(const [i,label] of ['Maya','You','Jess'].entries()){
   const userId=i===1?s.actorId:'sample-'+i;
   const plan={id:'example',slots:[1,3,5].map(day=>({weekday:day,templateId:'day-'+day}))};
   s.members.push({groupId:g.id,userId,name:label});M.join(g.challenge,userId,plan,'2000-01-01T00:00:00Z');
   const number=rule.kind==='consistency'?3-i:1;
   for(let j=0;j<number;j++){
    const value=rule.metric==='estimated'?[105,99.1666667,96][i]:rule.metric==='planned'?1:rule.metric==='workouts'?1:rule.metric==='load'?(rule.target||100)-i*2.5:Math.max(1,Math.round((rule.target||100)*(3-i)/7));
    const entry={challengeId:'sample',metric:rule.metric,performed:new Date(time+j*1000).toISOString(),value,
     ...(rule.metric==='estimated'?{set:{weight:[90,85,80][i],reps:[5,5,6][i]}}:{}),
     ...(rule.metric==='planned'?{slot:JSON.stringify([plan.slots[j].weekday,plan.slots[j].templateId])}:{})};
    s.posts.push({id:'sample-'+i+'-'+j,groupId:g.id,authorId:userId,moduleEntry:entry,moduleVideo:rule.proof});
   }
  }
  return '<h3>Sample preview</h3>'+dataCards(s,g,g.challenge,sampleNow,true);
 }
 function overview(s,g){
  const c=g.challenge,manage=current(s,g).manage;
  if(!c)return '<section class="module-empty"><h2>Group challenge</h2><p>'+ (manage?'Choose what this group is working toward.':'Your organizer can add a group challenge here.')+'</p>'+(manage?btn('library','Choose a module','primary',groupAttr(g)):'')+'</section>';
  const member=M.enrolled(c,s.actorId),joined=member&&!member.paused;
  return dataCards(s,g,c)+'<div class="module-controls">'+btn('rules','Challenge details','text',groupAttr(g))+(manage?btn('library','Module library','text',groupAttr(g)):'')+(!joined&&(!c.end||M.localDay(Date.now())<=c.end)?btn('join',member?.paused?'Resume scoring':'Join challenge','secondary',groupAttr(g)):'')+'</div>';
 }
 function exerciseList(g,metric){
  const real=api.getData().exercises||[];
  const demo=state().posts.filter(p=>p.groupId===g.id&&p.snapshot).flatMap(p=>p.snapshot.exercises.map(e=>({id:e.exerciseId,name:e.name,measurement:e.measurement})));
  return [...new Map((g.demo?[...demo,...real]:real).filter(e=>!e.archived&&!e.deleted&&(
   ['workouts','planned'].includes(metric)||metric==='distance'&&e.measurement==='distance_duration'||
   M.weightMetric(metric)&&e.measurement==='weight_reps'||['reps','bestReps'].includes(metric)&&['weight_reps','reps','weighted_bodyweight','assisted_bodyweight','bodyweight_reps'].includes(e.measurement)
  )).map(e=>[e.id,e])).values()].sort((x,y)=>x.name.localeCompare(y.name));
 }
 const option=(value,label,selected)=>'<option value="'+esc(value)+'" '+(value===selected?'selected':'')+'>'+esc(label)+'</option>';
 function select(field,label,items,selected){return '<label class="field">'+esc(label)+'<select name="'+field+'">'+items.map(([v,l])=>option(v,l,selected)).join('')+'</select></label>';}
 function numeric(field,label,value,step='any'){return '<label class="field">'+esc(label)+'<input required type="number" min="'+(step==='1'?1:0.001)+'" step="'+step+'" name="'+field+'" value="'+esc(value)+'"></label>';}
 function setup(m,g){
  const kind=m.kind,d=m.draft||{},metric=d.metric||defaults[kind],race=d.finish==='race';
  const exercises=exerciseList(g,metric).map(e=>[e.id,e.name]);
  const bench=exercises.find(([id])=>id==='ex-bench-press-barbell')?.[0];
  const exercise=metric==='workouts'?'':(d.exerciseId||bench||exercises[0]?.[0]);
  if(metric==='workouts')exercises.unshift(['','Any workout']);
  const dates=windowDates(d.window||'month');
  const defaultTitle={total:'Our shared target',benchmark:'Reach a benchmark',consistency:'Complete your training week',leaderboard:'Challenge leaderboard'}[kind];
  const fields='<label class="field">Challenge name<input required name="title" maxlength="80" value="'+esc(d.title??defaultTitle)+'"></label>'+
   select('metric','Score',M.choices[kind].map(k=>[k,M.metrics[k]]),metric)+
   (metric!=='planned'?select('exerciseId','Exercise',exercises,d.exerciseId??exercise):'')+
   (kind==='leaderboard'&&!M.bestMetric(metric)?select('finish','Win condition',[['highest','Highest score'],['race','First to target']],d.finish||'highest'):'')+
   (metric!=='planned'&&(kind!=='leaderboard'||race)?numeric('target',kind==='consistency'&&metric==='workouts'?'Sessions per week':'Target ('+unit(metric)+')',d.target||({workouts:kind==='consistency'?3:50,reps:1000,bestReps:10,distance:50}[metric]||100)): '')+
   (metric==='load'?select('repRule','Qualifying set',[['minimum','At least this many reps'],['exact','Exactly this many reps']],d.repRule||'minimum')+numeric('minReps','Reps in one set',d.minReps||1,'1'):'')+
   (kind==='consistency'&&metric==='load'?numeric('weekly','Qualifying sessions per week',d.weekly||1,'1'):'')+
   select('window','Scoring window',[['month','This month'],['open','No deadline'],['custom','Custom dates']],d.window||'month')+
   '<label class="field">Start date<input type="date" required name="start" value="'+esc(d.start||dates.start)+'"></label>'+
   '<label class="field">End date (optional)<input type="date" name="end" value="'+esc(d.end??dates.end)+'"></label>'+
   '<details '+(d.proof?'open':'')+'><summary>More rules</summary><label class="switch-row"><input type="checkbox" name="proof" '+(d.proof?'checked':'')+'> Require an attached video to count an entry</label></details>';
  return api.sheet('Set up '+M.templates[kind][0].toLowerCase(),'<form id="groups-module-form" class="stack">'+fields+btn('preview','Preview module','primary')+'</form>');
 }
 function describe(c){
  const score=M.metrics[c.metric]+(c.exerciseName?' · '+c.exerciseName:'');
  let goal=c.kind==='total'?'Together, reach '+amount(c.target,c.metric):c.kind==='benchmark'?'Each participant aims for '+amount(c.target,c.metric):c.kind==='consistency'?(c.metric==='planned'?'Complete each session in your chosen weekly plan':c.metric==='load'?'Reach '+amount(c.target,c.metric)+' in '+c.weekly+' sessions each week':'Complete '+c.target+' sessions per week'):c.race?'First participant to reach '+amount(c.target,c.metric):'Rank by '+score.toLowerCase();
  return '<p><strong>'+esc(goal)+'</strong></p><p>'+esc(score)+'</p><p>'+esc(period(c))+'</p>'+
   (c.metric==='estimated'?'<p>Singles use the recorded weight. Sets of 2–10 reps use the app’s estimated 1RM formula.</p>':'')+
   (c.metric==='load'?'<p>'+(c.exactReps?'Exactly ':'At least ')+c.minReps+' reps in one completed working set.</p>':'')+
   '<p class="sheet-note">Completed workouts after joining count automatically. '+(c.proof?'A video must be attached before an entry counts.':'Video attachments are optional.')+'</p>';
 }
 function plans(){const store=api.getData();return (store.weekly_plans||[]).filter(p=>!p.archived&&!p.deleted).map(p=>({id:p.id,name:p.name,slots:window.WorkoutPlanner.weeklyEntries(store,p).filter(e=>e.template).map(e=>({weekday:e.weekday,templateId:e.template_id}))})).filter(p=>p.slots.length);}
 function sheet(m,s,g){
  if(m.type==='groups-module-clip'){
   const post=s.posts.find(p=>p.id===m.postId&&D.canViewPost(s,p));
   if(!post?.moduleVideo)return api.sheet('Video','<p>This clip is unavailable.</p>');
   return api.sheet('Entry video','<video class="module-player" controls playsinline preload="metadata" src="'+esc(clipURL(m,post))+'"></video>'+btn('download','Save video','text','data-post="'+esc(post.id)+'"'));
  }
  if(!g||!current(s,g).participate)return api.sheet('Group unavailable','');
  const c=g.challenge,manage=current(s,g).manage;
  if(['groups-module-library','groups-module-setup','groups-module-preview'].includes(m.type)&&!manage)return api.sheet('Organizer access required','');
  if(m.type==='groups-module-library')return api.sheet('Module library','<div class="module-library">'+Object.entries(M.templates).map(([kind,[title,detail]])=>btn('setup',api.icon(icons[kind])+'<span><strong>'+title+'</strong><small>'+detail+'</small></span>'+api.icon('chevron'),'text',groupAttr(g)+' data-kind="'+kind+'"')).join('')+'</div><p class="sheet-note">Each template includes one group card and two supporting cards.</p>');
  if(m.type==='groups-module-setup')return setup(m,g);
  if(m.type==='groups-module-preview')return api.sheet('Preview module','<h3>'+esc(m.rule.title)+'</h3>'+describe(m.rule)+samplePreview(m.rule)+(c?'<p class="sheet-note">This replaces the Overview challenge. Earlier entries stay in Activity.</p>':'')+btn('save',c?'Replace module':'Add module','primary',groupAttr(g)));
  if(!c||m.challengeId!==c.id)return api.sheet('Challenge changed','<p>Reopen Overview for the current challenge.</p>');
  if(m.type==='groups-module-standings')return api.sheet('All standings',M.summary(s,g,window.WorkoutProgression.estimate).rows.map(r=>'<p>'+esc((r.rank?'#'+r.rank:'—')+' · '+name(r.member.userId)+' · '+amount(r.value,c.metric))+'</p>').join(''));
  if(m.type==='groups-module-join'){
   const scheduled=c.metric==='planned'&&!M.enrolled(c,s.actorId)?.plan,list=scheduled?plans():[];
   return api.sheet('Join challenge','<h3>'+esc(c.title)+'</h3>'+describe(c)+'<p>Joining shares your qualifying results with this group’s Activity on this device. Your full workout follows its own sharing settings.</p>'+
    (scheduled?(list.length?select('planId','My weekly plan',list.map(p=>[p.id,p.name]),list[0].id):'<p>Create a weekly plan in Training first.</p>'):'')+
    ((!scheduled||list.length)?btn('enroll','Join and score future workouts','primary',groupAttr(g)):''));
  }
  if(m.type==='groups-module-rules')return api.sheet(c.title,describe(c)+(M.enrolled(c,s.actorId)?btn('leave','Leave challenge','text',groupAttr(g)):''));
  return null;
 }
 function read(form){return {...Object.fromEntries(new FormData(form)),proof:form.elements.proof.checked};}
 function preview(form){
  if(!form.reportValidity())return;
  const m=api.getModal(),d=read(form);m.draft=d;
  const input={...d,kind:m.kind,race:d.finish==='race',exactReps:d.repRule==='exact',exerciseName:d.exerciseId?form.elements.exerciseId.selectedOptions[0].text:''};
  if(d.target&&M.weightMetric(d.metric))input.target=T.toStored(d.target,'weight');
  if(d.target&&d.metric==='distance')input.target=T.toStored(d.target,'distance');
  open('module-preview',{id:m.id,previous:m.previous,rule:M.rule(input)});
 }
 function windowDates(mode){
  const now=new Date();
  return mode==='month'?{start:M.localDay(new Date(now.getFullYear(),now.getMonth(),1)),end:M.localDay(new Date(now.getFullYear(),now.getMonth()+1,0))}:{start:M.localDay(now),end:''};
 }
 function change(el){
  const m=api.getModal();m.draft=read(el.form);
  if(el.name==='metric'){delete m.draft.exerciseId;delete m.draft.target;delete m.draft.finish;}
  if(el.name==='window')Object.assign(m.draft,windowDates(el.value));
  if(el.name==='start'||el.name==='end'){m.draft.window='custom';el.form.elements.window.value='custom';}
  if(['metric','finish','window'].includes(el.name)){api.renderModal();document.querySelector('#groups-module-form [name="'+el.name+'"]')?.focus();}
 }
 async function action(action,d,origin){
  const key=action.slice('groups-module-'.length),s=state(),g=s.groups.find(g=>g.id===d.id),m=api.getModal();
  if(key==='preview'){preview(origin.closest('form'));return;}
  if(key==='clip'){open('module-clip',{postId:d.post,token:crypto.randomUUID()});return;}
  if(key==='download'){download(d.post);return;}
  if(key==='remove-video'){await run('module-video-remove',{id:d.post});api.renderModal();return;}
  if(!g||!D.membership(s,g.id))throw Error('Group unavailable.');
  if(key==='library'){open('module-library',{id:g.id,previous:g.challenge?.id||''});return;}
  if(key==='setup'){if(!Object.hasOwn(M.templates,d.kind))return;open('module-setup',{id:g.id,kind:d.kind,previous:m.previous});return;}
  if(['rules','join','standings'].includes(key)){open('module-'+key,{id:g.id,challengeId:g.challenge?.id});return;}
  if(key==='save')await run('module-save',{id:g.id,previous:m.previous,rule:m.rule});
  if(key==='enroll')await run('module-join',{id:g.id,challengeId:m.challengeId,plan:plans().find(p=>p.id===document.querySelector('#modal-root [name=planId]')?.value)});
  if(key==='leave')await run('module-leave',{id:g.id,challengeId:m.challengeId});
  api.closeModal(true);api.render();
 }
 function entry(p,detail){
  const e=p.moduleEntry,attr='data-post="'+esc(p.id)+'"',own=p.authorId===state().actorId;
  const c=state().groups.find(g=>g.id===p.groupId)?.challenge,active=c?.id===e.challengeId;
  return '<p class="module-result"><strong>'+esc(amount(e.value,e.metric))+'</strong> '+esc(setText(e))+'</p>'+
   (p.moduleVideo?btn('clip','Video attached','text',attr):active&&c.proof?'<small>Awaiting video · unscored</small>':'')+
   (detail&&own&&p.moduleVideo?btn('remove-video','Remove video','text',attr):'')+
   (detail&&own&&active&&M.enrolled(c,p.authorId)?'<label class="field">Attach video (up to 3 MB)<input type="file" accept="video/mp4,video/webm,video/quicktime" data-module-video="'+esc(p.id)+'"></label>':'');
 }
 async function attach(input){
  const file=input.files[0];if(!file)return;
  if(!['video/mp4','video/webm','video/quicktime'].includes(file.type)||!file.size||file.size>3*1024*1024-64)throw Error('Choose an MP4, MOV or WebM clip up to 3 MB.');
  const expected=state().posts.find(p=>p.id===input.dataset.moduleVideo)?.moduleEntry;
  const video=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Could not read the video.'));reader.readAsDataURL(file);});
  await run('module-video',{id:input.dataset.moduleVideo,video,expected});api.renderModal();api.render();
 }
 function blob(video){
  const [header,bytes]=video.split(',');
  return new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],{type:header.slice(5,-7)});
 }
 function getPost(id){const s=state();return s.posts.find(p=>p.id===id&&p.moduleVideo&&D.canViewPost(s,p));}
 function download(id){
  const p=getPost(id);if(!p)return;
  const file=blob(window.WorkoutGroupsStore.video(p.id)),url=URL.createObjectURL(file),a=document.createElement('a');
  a.href=url;a.download='challenge-entry.'+({'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'}[file.type]);a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 function clipURL(m,p){
  if(navigator.serviceWorker?.controller)return '/group-entry-media/'+m.token;
  if(!m.objectURL){m.objectURL=URL.createObjectURL(blob(window.WorkoutGroupsStore.video(p.id)));const observer=new MutationObserver(()=>{if(api.getModal()!==m){URL.revokeObjectURL(m.objectURL);observer.disconnect();}});observer.observe(document.getElementById('modal-root'),{childList:true,subtree:true});}
  return m.objectURL;
 }
 navigator.serviceWorker?.addEventListener('message',event=>{
  if(event.data?.type!=='group-entry-media'||!event.ports[0])return;
  const m=api.getModal(),post=m?.type==='groups-module-clip'&&m.token===event.data.token&&getPost(m.postId);
  event.ports[0].postMessage(post?blob(window.WorkoutGroupsStore.video(post.id)):null);
 });
 return {overview,sheet,action,change,preview,entry,attach};
};
