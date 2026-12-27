/* Set-entry controls. The editor owns validation, units, records and saving. */
(() => {
'use strict';
const fields='#app .editor input[data-set-field]:not(:disabled)';
const icons={
 hide:'<rect x="2" y="3" width="20" height="13" rx="2"/><path d="M6 7h.1M9 7h.1M12 7h.1M15 7h.1M18 7h.1M6 10h.1M9 10h.1M12 10h.1M15 10h.1M18 10h.1M9 13h6M9 19l3 2.5 3-2.5"/>',
 erase:'<path d="M10 4h10q2 0 2 2v12q0 2-2 2H10q-1 0-1.8-.9L2 12l6.2-7.1Q9 4 10 4Z"/><path d="m11 9 6 6m0-6-6 6"/>',
 next:'<path d="m9 5 7 7-7 7"/>'
};
const icon=name=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+icons[name]+'</svg>';
const ranges={full:'Full ROM',mixed:'Mixed ROM',lengthened_partial:'Lengthened partials',shortened_partial:'Shortened partials',mid_range_partial:'Mid-range partials',partial:'Partials · unspecified'};
const phases=['Lower','Pause','Lift','Pause'];
const phaseLabels=['lowering time','bottom pause','lifting time','top pause'];
const key=(name,html,label,className='')=>window.WorkoutUI.button({action:name,namespace:'key',html,className,
 attributes:'data-help-id="topic.set-keypad"'+(label?' aria-label="'+label+'"':'')});
const numberKeys=[1,2,3,4,5,6,7,8,9,'.',0,'erase'].map(k=>key(k,k==='erase'?icon(k):k,k==='erase'?'Backspace':k==='.'?'Decimal point':'')).join('');
const hideKey=key('hide',icon('hide'),'Hide keyboard','set-pad-hide');
const fmt=value=>String(Number(value.toFixed(6)));

function init({context,toast,positionMenu}){
 const T=window.WorkoutTracking;
 const dock=document.createElement('section');
 dock.className='set-pad-dock';dock.id='workout-set-keypad';
 dock.setAttribute('aria-label','Set keypad');
 dock.innerHTML=key('dismiss','<span></span>','Dismiss keypad','set-pad-grip')+'<div class="set-pad"><div class="set-pad-keys"></div><div class="set-pad-rail"></div><div class="set-pad-effort-strip" role="group" aria-label="Effort rating" hidden></div></div><span class="set-pad-status" role="status"></span>';
 const readout=document.createElement('span');
 readout.className='set-pad-readout';readout.setAttribute('aria-hidden','true');
 const digits=document.createElement('span');readout.append(digits);
 const grid=dock.querySelector('.set-pad-keys'),rail=dock.querySelector('.set-pad-rail'),strip=dock.querySelector('.set-pad-effort-strip');
 const findKey=name=>dock.querySelector('[data-key="'+name+'"]');
 const announce=msg=>{dock.querySelector('.set-pad-status').textContent=msg;};
 let ratingEntry=null; // Direct entry keeps the field identity when saving redraws the badge.
 const currentContext=()=>input&&context(input,menu,ratingEntry?.field);
 let executionPage='';
 let enteringRir=false,replaceRir=false;
 let rirDraft=''; // null means Unsure; an empty field clears the rating.
 let touchEntry=false,tap=null,closingOwner=null,lifecycle=0;
 let menu=null,input=null,editor=null,mode='number',buffer='',fresh=true,tempo=[],layout='',frame=0;
 const field=()=>input.dataset.setField;
 const decimal=()=>input.step==='any';
 const isPad=el=>dock.contains(el)||el?.closest?.('.set-pad-hide');
 const allFields=()=>Array.from(editor.querySelectorAll(fields));
 const following=()=>{const inputs=allFields();return inputs[inputs.indexOf(input)+1];};
 function showNumber(){
  if(!touchEntry||!input){readout.remove();return;}
  if(readout.parentNode!==input.parentNode)input.after(readout);
  digits.textContent=buffer;
  readout.classList.toggle('is-selected',fresh&&!!buffer);
  readout.style.setProperty('--digits',Math.max(1,buffer.length));
 }
 function close({immediate=false}={}){
  tap=null;
  if(!input&&!closingOwner)return;
  if(closingOwner&&!immediate)return;
  const owner=editor||closingOwner,trigger=menu,previous=input,run=++lifecycle;
  closingOwner=owner;dock.inert=true;touchEntry=false;readout.remove();cancelAnimationFrame(frame);
  previous?.classList.remove('set-pad-active');previous?.removeAttribute('aria-controls');
  const restore=ratingEntry&&previous?.closest('.set-row');
  const restoreFocus=restore&&(dock.contains(document.activeElement)||document.activeElement===document.body);
  if(restoreFocus)(restore.querySelector('[data-effort-field="'+ratingEntry.field+'"]')||restore.querySelector('.set-number'))?.focus({preventScroll:true});
  input=editor=menu=ratingEntry=null;layout='';
  if(trigger){trigger.setAttribute('aria-expanded','false');trigger.focus({preventScroll:true});positionMenu();}
  if(previous&&(document.activeElement===previous||document.activeElement===previous.parentElement))document.activeElement.blur();
  const finish=()=>{
   if(run!==lifecycle)return;
   owner.classList.remove('has-set-pad');owner.style.removeProperty('--set-pad-space');
   owner.querySelector('.set-pad-hide-extra')?.remove();dock.remove();closingOwner=null;
   window.WorkoutMotion?.reset('keypad-sheet');
  };
  if(immediate||!window.WorkoutMotion){window.WorkoutMotion?.cancelDismiss(dock);finish();}
  else void window.WorkoutMotion.dismiss(dock,finish);
 }
 // The live sheet scrolls independently. Template and history editors use the page.
 function fit(){
  if(!input?.isConnected||!dock.isConnected)return;
  if(menu){positionMenu();return;}
  const space=dock.offsetHeight;
  editor.style.setProperty('--set-pad-space',space+'px');
  const top=Math.max(editor.querySelector('.editor-toolbar').getBoundingClientRect().bottom,
      editor.querySelector('.rest-banner')?.getBoundingClientRect().bottom||0)+5;
  const bottom=dock.getBoundingClientRect().top-new DOMMatrix(getComputedStyle(dock).transform).m42-5,rect=input.getBoundingClientRect();
  let diff=rect.bottom>bottom?rect.bottom-bottom:Math.min(0,rect.top-top);
  const hide=editor.querySelector('.set-pad-hide-extra')?.getBoundingClientRect();
  if(hide&&hide.top<bottom&&hide.bottom>bottom&&rect.top-(hide.bottom-bottom)>=top)diff=hide.bottom-bottom;
  if(Math.abs(diff)>.5)(editor.classList.contains('active-workout')?editor:window).scrollBy({top:diff,behavior:'instant'});
 }
 function scheduleFit(){
  cancelAnimationFrame(frame);
  if(input)frame=requestAnimationFrame(fit);
 }
 window.addEventListener('resize',scheduleFit);
 window.visualViewport?.addEventListener('resize',scheduleFit);
 if(window.ResizeObserver)new ResizeObserver(scheduleFit).observe(dock);
 function open(el,touch=false,trigger=null,ratingButton=null){
  if(!el?.isConnected||!context(el,trigger))return;
  const detail=trigger?.dataset.action.slice(4);
  if(trigger&&menu&&input===el){press(detail);return;}
  menu=trigger;
  ratingEntry=ratingButton?{field:ratingButton.dataset.effortField,scale:ratingButton.dataset.effortScale}:null;
  const entering=!dock.isConnected||!!closingOwner;
  lifecycle++;dock.inert=false;
  if(closingOwner){closingOwner.classList.remove('has-set-pad');closingOwner.style.removeProperty('--set-pad-space');closingOwner.querySelector('.set-pad-hide-extra')?.remove();closingOwner=null;}
  touchEntry=touch;
  if(input&&input!==el){
   input.classList.remove('set-pad-active');input.removeAttribute('aria-controls');
   editor.querySelector('.set-pad-hide-extra')?.remove();
  }
  executionPage='';enteringRir=false;input=el;editor=input.closest('.editor');mode='number';buffer=input.value;fresh=true;
  if(menu){
   // Keep the existing modal, focus scope and shade. Never focus a numeric field underneath it.
   menu.closest('.quick-backdrop').append(dock);
   press(detail);
  }else{
   input.classList.add('set-pad-active');input.setAttribute('aria-controls',dock.id);
   editor.classList.add('has-set-pad');
   if(dock.parentNode!==document.body)document.body.append(dock);
   if(ratingEntry){
    press('effort');
    findKey('custom')?.focus({preventScroll:true});
    if(!findKey('custom'))findKey('effort')?.focus({preventScroll:true});
   }else{draw();showNumber();}
  }
  fit();
  if(entering)window.WorkoutMotion?.enter(dock,'keypad','keypad-sheet');
  scheduleFit();
 }
 function selectField(el,touch){
  open(el,touch);
  if(input!==el)return;
  // Keep WebKit's editable selection and viewport scrolling out of touch entry.
  const target=touch?el.parentElement:el;
  if(document.activeElement!==target)target.focus({preventScroll:true});
 }
 function write(raw){
  const value=raw.endsWith('.')?raw.slice(0,-1):raw;
  if(value!==''&&(!Number.isFinite(+value)||+value>Number(input.max)||+value<0||(!decimal()&&!Number.isInteger(+value)))){
   toast('Enter a value between 0 and '+fmt(Number(input.max)));return;
  }
  fresh=false;buffer=raw;showNumber();
  if(input.value!==value||input.validity.badInput){
   input.value=value;
   input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  announce((raw||'Empty')+' '+(T.unit(field(),input.dataset.unitSystem)||field()));
 }
 function digit(k){
  if(k==='erase')write(buffer.slice(0,-1));
  else{
   const start=fresh?'':buffer;
   if(k==='.'){
    if(!decimal()||start.includes('.'))return;
    write((start||'0')+'.');
   }else{
    if(start.includes('.')&&start.split('.')[1].length>=2)return;
    write((start==='0'?'':start)+k);
   }
  }
 }
 function step(scale){
  if(mode==='effort')return [.5,scale==='rpe'?1:0,10];
  const by={weight:input.dataset.unitSystem==='imperial'?5:2.5,reps:1,duration:1,distance:.1};
  return [by[field()],0,Number(input.max)];
 }
 function rate(ctx,scale,k){
  const rating=k==='clear'?null:k==='unsure'?{scale,value:null,status:'uncertain'}:{scale,value:+k};
  ctx.save(ctx.effortField,rating);
  announce(rating?scale.toUpperCase()+' '+(rating.value??'unsure'):'Effort cleared');
 }
 function bump(ctx,scale,sign){
  const [amount,min,max]=step(scale);
  const saved=ctx.set[ctx.effortField];
  const old=mode==='effort'?(saved?.scale===scale?saved.value:null):input.value;
  const value=Math.max(min,Number(old||0)+sign*amount);
  if(value>max)return;
  if(mode==='effort')rate(ctx,scale,value);
  else{write(fmt(value));fresh=true;showNumber();}
 }
 function rirKeys(target){
  return '<div class="set-pad-effort-tools">'+(target?'':key('unsure','<span>Unsure</span>',null,'word'))+key('clear','<span>Clear</span>',null,'word')+'</div>'+
   '<div class="set-pad-rir-entry"><span>'+(target?'Aim to leave':'You could perform')+'</span> '+
   '<span class="set-pad-rir-controls">'+key('custom','',target?'Target RiR':'RiR value','set-pad-rir-value')+key('half','+½','Add half a rep in reserve','word')+'</span> '+
   '<span class="set-pad-rir-unit"></span></div>';
 }
 function rirNumbers(){
  return [1,2,3,4,5,'.',6,7,8,9,0,'erase'].map(k=>key(k,k==='erase'?icon(k):k,k==='erase'?'Backspace':k==='.'?'Decimal point':'')).join('')+
   key('apply-rir','<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5 5 11-11"/></svg>','Apply RiR');
 }
 function validRir(){
  const text=(rirDraft??'').trim().replace(',','.');
  const n=Number(text);
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)&&n>=0&&n<=10&&Number.isInteger(n*2);
 }
 function effortKeys(target){
  return '<div class="set-pad-effort-tools">'+(target?'':key('unsure','Unsure',null,'word'))+key('clear','Clear',null,'word')+'</div><p class="set-pad-effort-hint" role="status"></p>';
 }
 function effortChoices(scale){
  const choices=scale==='rir'?[0,1,2,3,4,5]:[5,6,6.5,7,7.5,8,8.5,9,9.5,10];
  if(scale==='rpe'&&ratingEntry)choices.push(1,1.5,2,2.5,3,3.5,4,4.5,5.5);
  return choices.map(v=>key('rate-'+v,scale==='rir'?'<span>'+v+'</span>':v,scale.toUpperCase()+' '+v)).join('');
 }
 function effortHint(rating,scale,target){
  if(rating?.status==='uncertain')return 'Unsure how this set felt.';
  if(rating?.value==null)return target?'Choose the target effort.':scale==='rir'?'How many more reps could you perform?':'Choose how hard this set felt.';
  if(scale==='rpe')return (target?'Target RPE: ':'RPE: ')+rating.value+' of 10.';
  const n=rating.value;
  return target?'Target: '+n+' '+(n===1?'rep':'reps')+' in reserve.':n===0?'No reps left in reserve.':'You could perform '+n+' more '+(n===1?'rep.':'reps.');
 }
 function tempoKeys(){
  return phases.map(label=>'<div class="set-pad-phase"><span>'+label+'</span><strong></strong></div>').join('')+
    ['up','down'].map(dir=>phases.map((_,i)=>key(dir+i,dir==='up'?'+':'−',(dir==='up'?'Increase ':'Decrease ')+phaseLabels[i])).join('')).join('')+
    key('explode','X · Explosive','Explosive lift','word')+key('clear','Clear','Clear tempo','word');
 }
 function executionKeys(cue={}){
  const row=(page,label,value)=>key(page,'<span><small>'+label+'</small><strong>'+(value||'Choose')+'</strong></span>'+icon('next'));
  if(!executionPage)return '<div class="execution-pad-page" data-page="summary">'+
   row('rom','ROM',ranges[cue.range])+row('focus','Focus',T.executionControls[cue.control])+
   key('pulses','Pulses<span aria-hidden="true"></span>')+'</div>';
  const rom=executionPage==='rom',choices=rom?ranges:T.executionControls;
  const current=rom?cue.range:cue.control;
  const options=Object.entries(choices).map(([value,label])=>
   key(value,label+'<span aria-hidden="true">'+(current===value?'✓':'')+'</span>')).join('');
  return '<div class="execution-pad-page" data-page="list">'+
   key('back',icon('next')+(rom?'ROM':'Focus'),'Back to Execution')+
   '<div class="execution-pad-list" role="group" aria-label="'+(rom?'Range of motion':'Primary focus')+'">'+options+'</div></div>';
 }
 function navigateExecution(page){
  const previous=executionPage;
  executionPage=page;
  draw();
  const target=findKey(page?'back':previous);
  target?.focus({preventScroll:true});
  const pane=grid.firstElementChild;
  if(document.documentElement.dataset.reducedMotion!=='true'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   pane.animate([{transform:'translateX('+(page?'100%':'-100%')+')'},{transform:'translateX(0)'}],{duration:190,easing:'ease-out'});
  }
 }

 // Preserve the pressed DOM node during rapid entry, including consecutive +/- taps.
 function draw(){
  const ctx=currentContext();
  if(!ctx){close();return;}
  if(menu){
   const card=menu.closest('.quick-card');
   const current=[...card.querySelectorAll('.set-detail-control')].find(b=>b.dataset.action==='set-'+mode);
   if(current){menu.setAttribute('aria-expanded','false');menu=current;menu.setAttribute('aria-expanded','true');}
  }
  const {set,effortField}=ctx,p=T.preferences(),saved=set[effortField];
  const target=effortField==='target_effort';
  const scale=saved&&!T.scales().includes(saved.scale)?null:T.scale(ratingEntry?.scale||saved?.scale);
  const rating=saved?.scale===scale?saved:null;
  const rirMode=mode==='effort'&&scale==='rir';
  const features=[scale&&'effort',p.tempoEnabled&&'tempo',p.executionEnabled&&'execution'].filter(Boolean);
  const extra=p.advancedSetMeasures;
  const card=input.closest('.exercise-card');
  if(!menu&&extra&&!card.querySelector('.set-pad-hide-extra')){
   const add=card.querySelector('.add-set');
   add.insertAdjacentHTML('afterend',hideKey);
   add.nextElementSibling.classList.add('set-pad-hide-extra');
  }
  if(!extra)card.querySelector('.set-pad-hide-extra')?.remove();
  const signature=[mode,...features,scale,target].join('/');
  if(signature!==layout){
   layout=signature;
   const alt=mode==='effort'&&!rirMode?['effort']:features.length===2&&scale?['effort',features.find(f=>f!=='effort')]:features;
   dock.classList.toggle('is-effort',mode==='effort');dock.classList.toggle('is-rir',rirMode);strip.hidden=mode!=='effort';
   strip.classList.remove('rir-numbers');dock.classList.remove('rir-editing');
   strip.innerHTML=mode==='effort'?effortChoices(scale):'';
   grid.dataset.mode=mode;
   if(mode==='execution')grid.removeAttribute('data-page');
   grid.innerHTML=mode==='number'?numberKeys:rirMode?rirKeys(target):mode==='effort'?effortKeys(target):mode==='tempo'?tempoKeys():'';
   const shortcuts=alt.map(f=>key(f,f==='execution'?'Execution':f==='tempo'?'Tempo':'')).join('');
   const adjust=features.length<=1&&(mode==='number'||mode==='effort')?'<div class="set-pad-adjust">'+key('minus','−','Decrease')+key('plus','+','Increase')+'</div>':'';
   const hide=extra||mode==='effort'?'':hideKey;
   rail.innerHTML=(scale==='rir'?shortcuts+hide:hide+shortcuts)+(rirMode?'':adjust)+key('next','',null,'set-pad-next');
   rail.style.gridTemplateRows='repeat('+rail.childElementCount+',minmax(0,1fr))';
  }
  for(const f of features)findKey(f)?.setAttribute('aria-pressed',mode===f);
  if(scale){
   const label=scale==='rir'?'RiR':'RPE';
   const value=rating?' '+(rating.value??'?'):'';
   const effort=findKey('effort');
   effort.textContent=scale==='rir'?label:label+value;
   const other=ratingEntry&&mode==='effort'&&T.scales().find(v=>v!==scale);
   if(other){const hint=document.createElement('small');hint.textContent='Use '+other.toUpperCase();effort.append(hint);}
   if(target)effort.insertAdjacentHTML('afterbegin','<small>Target</small>');
   effort.setAttribute('aria-label',(target?'Target ':'')+label+value+(other?', switch to '+other.toUpperCase():''));
  }
  if(p.tempoEnabled&&findKey('tempo')){
   const b=findKey('tempo');b.textContent='Tempo';
   const explosive=set.execution_focus?.control==='explosive';
   const detail=[set.tempo,explosive&&set.tempo?.split('-')[2]!=='X'?'X · intent':''].filter(Boolean).join(' · ');
   if(detail){const small=document.createElement('small');small.textContent=detail;b.append(small);}
  }
  if(p.executionEnabled&&findKey('execution')){
   const b=findKey('execution');
   b.classList.toggle('has-cue',!!set.execution_focus);
   b.setAttribute('aria-label',set.execution_focus?'Execution, '+T.executionLabel(set.execution_focus):'Execution');
  }
  if(mode==='number'){
   findKey('.').disabled=!decimal();
   findKey('.').setAttribute('aria-pressed',buffer.endsWith('.'));
  }else if(rirMode){
   const entry=grid.querySelector('.set-pad-rir-value');
   const value=rirDraft??'';
   if(strip.classList.contains('rir-numbers')!==enteringRir){
    strip.classList.toggle('rir-numbers',enteringRir);
    strip.innerHTML=enteringRir?rirNumbers():effortChoices(scale);
   }
   dock.classList.toggle('rir-editing',enteringRir);
   entry.textContent=rirDraft===null?'Unsure':value;
   entry.setAttribute('aria-expanded',String(enteringRir));
   entry.setAttribute('aria-label',(target?'Target RiR':'RiR value')+(entry.textContent?', '+entry.textContent:''));
   const valid=validRir(),n=Number(value.replace(',','.'));
   const unit=valid&&n===1?'rep':'reps';
   grid.querySelector('.set-pad-rir-unit').textContent=target?unit+' in reserve.':'more '+unit+'.';
   const invalid=Boolean(value)&&!valid;

   entry.setAttribute('aria-invalid',String(invalid));
   strip.setAttribute('aria-label',enteringRir?'Enter RiR':(target?'Target ':'')+'RIR rating');
   if(!enteringRir)for(const b of strip.children)b.setAttribute('aria-pressed',valid&&Number(b.dataset.key.slice(5))===n);
   findKey('unsure')?.setAttribute('aria-pressed',rirDraft===null);
   findKey('half').disabled=invalid||n>=10;
  }else if(mode==='effort'){
   grid.querySelector('.set-pad-effort-hint').textContent=effortHint(rating,scale,target);
   strip.setAttribute('aria-label',(target?'Target ':'')+scale.toUpperCase()+' rating');
   for(const b of [...grid.querySelectorAll('button'),...strip.querySelectorAll('button')]){
    const k=b.dataset.key;
    b.setAttribute('aria-pressed',k==='unsure'?rating?.status==='uncertain':k==='rate-'+rating?.value);
   }
   const selected=strip.querySelector('[aria-pressed=true]');
   if(selected){const x=selected.offsetLeft-strip.offsetLeft;if(x<strip.scrollLeft||x+selected.offsetWidth>strip.scrollLeft+strip.clientWidth)strip.scrollLeft=x-(strip.clientWidth-selected.offsetWidth)/2;}
  }else if(mode==='tempo'){
   grid.querySelectorAll('strong').forEach((node,i)=>{
    node.textContent=tempo[i];findKey('down'+i).disabled=+tempo[i]===0;findKey('up'+i).disabled=+tempo[i]===99;
   });
   findKey('explode').setAttribute('aria-pressed',tempo[2]==='X');
  }else{
   const v=set.execution_focus||{};
   if(grid.dataset.page!==executionPage){
    grid.dataset.page=executionPage;
    grid.innerHTML=executionKeys(v);
   }
   if(executionPage){
    const selected=executionPage==='rom'?v.range:v.control;
    for(const button of grid.querySelectorAll('.execution-pad-list button'))button.setAttribute('aria-pressed',button.dataset.key===selected);
   }else{
    const pulses=findKey('pulses');
    pulses.setAttribute('role','switch');
    pulses.setAttribute('aria-checked',!!v.pulses);
    pulses.disabled=!v.range||v.range==='full';
   }
  }
  if(findKey('minus')){
   const [amount,min,max]=step(scale);
   const old=mode==='effort'?rating?.value:input.value;
   const units=mode==='effort'?scale.toUpperCase():T.unit(field(),input.dataset.unitSystem)||field();
   findKey('minus').setAttribute('aria-label','Decrease '+units+' by '+amount);
   findKey('plus').setAttribute('aria-label','Increase '+units+' by '+amount);
   findKey('minus').disabled=old==null||+old<=min;
   findKey('plus').disabled=Number(old||0)+amount>max;
  }
  findKey('next').innerHTML=mode==='tempo'?'Apply':mode==='number'&&following()?'Next'+icon('next'):'Done';
 }
 function press(k){
  const ctx=currentContext();
  if(!ctx){close();return;}
  const {set,effortField}=ctx,scale=T.scale(ratingEntry?.scale||set[effortField]?.scale);
  const rirMode=mode==='effort'&&scale==='rir';
  if(rirMode&&enteringRir&&['apply-rir','custom','next','effort','tempo','execution'].includes(k)){
   if(rirDraft!==''&&!validRir()){toast('Enter 0 to 10 in half steps.');return;}
   rate(ctx,scale,rirDraft===''?'clear':Number(rirDraft));
   enteringRir=false;
   if(k==='apply-rir'||k==='custom'||k==='next'){draw();return;}
  }
  if(k==='hide'||k==='dismiss'){close();return;}
  if(k==='effort'&&mode==='effort'&&ratingEntry&&T.scales().length>1){
   ratingEntry.scale=T.scales().find(v=>v!==scale);
   const saved=set[effortField]?.scale===ratingEntry.scale?set[effortField]:null;
   rirDraft=saved?.status==='uncertain'?null:String(saved?.value??'');
   draw();findKey('effort').focus({preventScroll:true});scheduleFit();return;
  }
  if(k==='next'){
   if(mode==='execution'){close();return;}
   if(mode==='number'){
    if(!input.checkValidity()){input.reportValidity();return;}
    const next=following();
    if(!next){close();return;}
    selectField(next,touchEntry);return;
   }
   if(mode==='tempo')ctx.save('tempo',T.tempo(tempo.join('-')));
   mode='number';
  }else if(['effort','tempo','execution'].includes(k)){
   if(k==='effort'&&mode!=='effort'&&scale==='rir'){
    enteringRir=false;
    const rating=set[effortField]?.scale===scale?set[effortField]:null;
    rirDraft=rating?.status==='uncertain'?null:String(rating?.value??'');
   }
   executionPage='';
   mode=k===mode?'number':k;
   if(mode==='tempo')tempo=(set.tempo||(set.execution_focus?.control==='explosive'?'2-0-X-0':'2-0-1-0')).split('-');
  }else if(rirMode){
   if(k==='custom'){
    enteringRir=true;replaceRir=true;rirDraft=rirDraft??'';
   }else if(enteringRir&&(k==='erase'||/^[0-9.]$/.test(k))){
    const old=replaceRir?'':rirDraft;
    const next=k==='erase'?old.slice(0,-1):old+k;
    if(/^\d{0,2}(?:\.\d?)?$/.test(next)){rirDraft=next;replaceRir=false;}
   }else{
    if(k==='half')rirDraft=String((validRir()?Number(rirDraft):0)+.5);
    else if(k==='unsure')rirDraft=null;
    else rirDraft=k==='clear'?'':k.replace(/^rate-/,'');
    enteringRir=false;
    rate(ctx,scale,rirDraft===null?'unsure':rirDraft===''?'clear':Number(rirDraft));
   }
  }else if(k==='minus'||k==='plus')bump(ctx,scale,k==='minus'?-1:1);
  else if(mode==='number')digit(k);
  else if(mode==='effort'){
   rate(ctx,scale,k.replace(/^rate-/,''));mode='number';
  }else if(mode==='tempo'){
   if(k==='clear'){ctx.save('tempo',null);mode='number';}
   else if(k==='explode')tempo[2]=tempo[2]==='X'?'1':'X';
   else{
    const i=Number(k.at(-1)),delta=k.startsWith('up')?1:-1;
    tempo[i]=String(Math.max(0,Math.min(99,(Number(tempo[i])||0)+delta)));
   }
   announce(mode==='tempo'?'Tempo '+tempo.join('-'):'Tempo cleared');
  }else{
   const v={...set.execution_focus};
   if(k==='rom'||k==='focus'||k==='back'){navigateExecution(k==='back'?'':k);return;}
   if(executionPage==='focus')v.control=v.control===k?null:k;
   else if(k==='pulses')v.pulses=!v.pulses;
   else{v.range=v.range===k?null:k;if(!v.range||v.range==='full')v.pulses=false;}
   const value=T.execution(v);
   ctx.save('execution_focus',value);announce(T.executionLabel(value)||'Execution cleared');
   if(executionPage){navigateExecution('');return;}
  }
  if((menu||ratingEntry)&&mode==='number'){close();return;}
  draw();scheduleFit();
 }

 function pressButton(button){
  if(!button||button.disabled||!isPad(button))return;
  try{press(button.dataset.key);}catch(error){toast(error.message);}
 }

 // WebKit may defer the compatibility mouse sequence for double-tap zoom.
 // Accept a single stationary tap on release, before WebKit positions its caret.
 // Don't intercept scrolling, pinching, help or a row swipe/reveal.
 document.addEventListener('touchstart',e=>{
  tap=null;
  if(e.touches.length!==1)return;
  const t=e.touches[0];
  const key=input&&isPad(e.target)&&e.target.closest('button[data-key]');
  // Touch targeting can snap to a nearby form control. Use the visible cell at
  // the finger's position, including its readout and the edges around the text.
  const cell=!key&&document.elementFromPoint(t.clientX,t.clientY)?.closest('.set-pad-cell');
  const el=key||cell?.querySelector('input[data-set-field]:enabled');
  if(!el||(!key&&(!el.matches(fields)||el.closest('.swipe-revealed')||!context(el))))return;
  const ratingStrip=el.closest('.set-pad-effort-strip');
  tap={el,key,id:t.identifier,x:t.clientX,y:t.clientY,strip:ratingStrip,scroll:ratingStrip?.scrollLeft||0,horizontal:false};
 },{capture:true,passive:true});
 const moved=(t,p)=>t.identifier!==p.id||Math.hypot(t.clientX-p.x,t.clientY-p.y)>=10;
 document.addEventListener('touchmove',e=>{
  if(!tap)return;
  if(e.touches.length!==1){tap.moved=true;return;}
  const t=e.touches[0],dx=t.clientX-tap.x,dy=t.clientY-tap.y;
  if(moved(t,tap))tap.moved=true;
  if(tap.strip&&!dock.classList.contains('is-rir')&&(tap.horizontal||Math.abs(dx)>=10&&Math.abs(dx)>Math.abs(dy))){
   tap.horizontal=true;tap.strip.scrollLeft=tap.scroll-dx;
   if(e.cancelable)e.preventDefault();
  }
 },{capture:true,passive:false});
 document.addEventListener('touchcancel',()=>{tap=null;},true);
 document.addEventListener('touchend',e=>{
  const p=tap;tap=null;
  if(!p||e.touches.length||e.changedTouches.length!==1||!p.el.isConnected)return;
  if(e.defaultPrevented||!e.cancelable||p.el.closest('.swipe-revealed'))return;
  if(p.moved||moved(e.changedTouches[0],p)){
   const t=e.changedTouches[0],dx=t.clientX-p.x,dy=t.clientY-p.y;
   if(mode==='execution'&&executionPage&&grid.contains(p.el)&&t.identifier===p.id&&dx>52&&dx>1.6*Math.abs(dy)){
    e.preventDefault();navigateExecution('');return;
   }
   if(p.key)e.preventDefault(); // A short pull must not enter the digit underneath it.
   return;
  }
  e.preventDefault();
  pressedField=null;
  if(p.key)pressButton(p.key);
  else selectField(p.el,true);
 },{capture:true,passive:false});

 // Mouse selection, keyboard tabbing and assistive clicks keep native editing.
 let pressedField=null;
 document.addEventListener('focusin',e=>{
  if(e.target===pressedField)return;
  if(e.target===input){touchEntry=false;showNumber();return;}
  if(e.target.matches(fields))open(e.target);
  else if(input&&!isPad(e.target)&&e.target.matches('input,textarea,select'))close();
 });
 document.addEventListener('input',e=>{
  if(e.target!==input||!e.isTrusted)return;
  touchEntry=false;showNumber();buffer=input.value;fresh=false;mode='number';draw();
 });
 document.addEventListener('mousedown',e=>{
  pressedField=e.target.matches(fields)?e.target:null;
  if(input&&isPad(e.target))e.preventDefault();
 },true);
 document.addEventListener('pointercancel',()=>{pressedField=null;},true);
 document.addEventListener('click',e=>{
  pressedField=null;
  const el=e.target;
  if(el.matches(fields)){
   selectField(el,false);return;
  }
  if(!input)return;
  if(!isPad(el)){if(!menu||!el.closest('.quick-card'))close();return;}
  e.preventDefault();
  pressButton(el.closest('button[data-key]'));
 },true);
 document.addEventListener('keydown',e=>{
  pressedField=null;
  if(!input||e.isComposing)return;
  const virtual=touchEntry&&e.target===input.parentElement;
  if(mode==='effort'&&enteringRir&&!e.metaKey&&!e.altKey&&!e.ctrlKey){
   if(e.key==='Escape'){
    e.preventDefault();enteringRir=false;
    const ctx=currentContext(),saved=ctx?.set[ctx.effortField],rating=saved?.scale==='rir'?saved:null;
    rirDraft=rating?.status==='uncertain'?null:String(rating?.value??'');draw();return;
   }
   if(/^[0-9.,]$/.test(e.key)||e.key==='Backspace'||e.key==='Enter'){
    e.preventDefault();press(e.key==='Enter'?'apply-rir':e.key==='Backspace'?'erase':e.key===','?'.':e.key);return;
   }
  }
  if(virtual&&mode==='number'&&!e.metaKey&&!e.altKey&&!e.ctrlKey){
   if(/^[0-9.]$/.test(e.key)||e.key==='Backspace'){e.preventDefault();press(e.key==='Backspace'?'erase':e.key);return;}
  }
  if(e.key==='Escape'){
   e.preventDefault();
   if(mode==='execution'&&executionPage){e.stopImmediatePropagation();navigateExecution('');return;}
   if(menu||ratingEntry||mode==='number')close();else{enteringRir=false;mode='number';draw();if(input)(touchEntry?input.parentElement:input).focus({preventScroll:true});}
  }else if((e.target===input||virtual)&&e.key==='Enter'){e.preventDefault();press('next');}
 },true);
 const ownsFocus=el=>input&&(menu&&menu.closest('.quick-card')?.contains(el)||el===input||el===input.parentElement||isPad(el));
 document.addEventListener('focusout',e=>{
  if(!ownsFocus(e.target))return;
  if(e.relatedTarget&&!ownsFocus(e.relatedTarget)&&!e.relatedTarget.matches(fields)){
   requestAnimationFrame(()=>{if(input&&!ownsFocus(document.activeElement))close();});
  }
 });
 return {close,openDetail:(el,trigger)=>open(el,false,trigger),openRating:(el,button)=>open(el,false,null,button)};
}
window.WorkoutKeypad={init};
})();
