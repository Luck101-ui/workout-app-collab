/* Shared first-launch pages. Developer previews are temporary; live account
 * setup resumes an account-scoped draft and saves through WorkoutAccounts. */
(() => {
 'use strict';
 const steps = [
  ['appearance', 'Appearance', 'Pick a theme and a light or dark look.'],
  ['welcome', 'Welcome', 'A first introduction to Workout.'],
  ['account', 'Account', 'Preview signing up or continuing as a guest.'],
  ['profile', 'Your profile', 'Choose a name and make it yours.'],
  ['goals', 'Your goals', 'Tell us what brings you here.'],
  ['training', 'Your training', 'Experience, schedule and equipment.'],
  ['preferences', 'Preferences', 'Units and optional reminders.'],
  ['ready', 'Ready to begin', 'Review your setup before entering the app.'],
  ['tour-home', 'Guide: your workspace', 'Find templates and plan your week.'],
  ['tour-log', 'Guide: log a workout', 'Try completing a sample set.'],
  ['tour-progress', 'Guide: your progress', 'Find history, analytics and screen help.'],
  ['finish', 'All set', 'The end of the first-launch experience.']
 ];
 const goals = ['Build strength', 'Build muscle', 'Stay consistent', 'Improve fitness', 'Track my training', 'Explore the app'];
 const experiences = ['Just getting started', 'Some experience', 'Experienced'];
 const places = ['Gym', 'Home', 'Both'];
 let host;
 const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const button = (action, text, cls='primary', attrs='') => window.WorkoutUI.button({action:'onboarding-'+action,html:text,className:cls,attributes:attrs});
 const icon = name => host.icon(name);
 const arrow = (direction, disabled) => button('move', icon('back'), 'icon-button onboarding-arrow '+(direction===1?'onboarding-next':''), `data-direction="${direction}" aria-label="${direction===1?'Next preview screen':'Previous preview screen'}" ${disabled?'disabled':''}`);
 const options = selected => steps.map(([key,label],i)=>`<option value="${i}" data-step-key="${key}" ${i===selected?'selected':''}>${i+1}. ${esc(label)}</option>`).join('');
 const initialAppearance=()=>{const A=window.WorkoutAppearance,p=A.normalize(host.getAppearance());return {...p,scheme:p.scheme==='system'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p.scheme};};
 const create = (step=0) => ({type:'onboarding',step:Math.max(0,Math.min(steps.length-1,Number(step)||0)),draft:{appearance:initialAppearance(),name:'Alex',email:'alex@example.com',account:'demo',goals:['Stay consistent'],experience:experiences[0],days:'3',place:'Gym',units:'metric',reminders:false,setDone:false}});
 const field = (key,label,value,attrs='') => `<label class="field">${label}<input id="onboarding-${key}" data-onboarding-field="${key}" value="${esc(value)}" autocomplete="off" ${attrs}></label>`;
 const select = (key,label,value,items) => `<label class="field">${label}<select id="onboarding-${key}" data-onboarding-field="${key}">${items.map(([id,text])=>`<option value="${id}" ${value===id?'selected':''}>${text}</option>`).join('')}</select></label>`;
 const choices = (key,items,selected,multiple=false) => `<div class="onboarding-choices">${items.map((text,i)=>`<label class="onboarding-choice"><input type="${multiple?'checkbox':'radio'}" name="onboarding-${key}" data-onboarding-field="${key}" value="${esc(text)}" ${multiple?selected.includes(text)?'checked':'':selected===text?'checked':''}><span>${esc(text)}</span></label>`).join('')}</div>`;
 const callout = (title,body) => `<aside class="onboarding-callout">${icon('bulb')}<div><strong>${title}</strong><p>${body}</p></div></aside>`;
 function appearanceStyle(value) {
  const A=window.WorkoutAppearance,v=A.palette(value),d=A.design(value),vars={};
  ['bg','raised','surface','deep','line','text','muted'].forEach((key,i)=>vars[key]=v.colors[i]);
  Object.assign(vars,v.actionColors,A.shapes(value),{'blue':v.ink,'blue-soft':v.soft,'accent-fill':v.p.accent,'on-accent':v.onAccent,'theme-radius':d.radius+'px','theme-card-radius':d.cardRadius+'px','theme-heading-font':d.headingFont,'theme-heading-weight':d.headingWeight,'theme-heading-tracking':d.headingTracking});
  return Object.entries(vars).map(([key,val])=>'--'+key+':'+val).join(';')+';font-family:'+d.bodyFont+';color-scheme:'+v.mode+';color:var(--text)';
 }
 function appearanceMarkup(d) {
  const A=window.WorkoutAppearance,p=d.appearance,shown=A.resolve(p),locks=A.themes[p.theme].locks||{};
  return `<h2 id="onboarding-title" tabindex="-1">Make it feel like you.</h2><p class="onboarding-intro">Choose your look. You can change it later.</p><div class="onboarding-scheme" role="group" aria-label="Colour scheme">${[['light','Light'],['dark','Dark']].map(([key,label])=>button('scheme',label,'onboarding-scheme-button',`data-scheme="${key}" aria-pressed="${shown.scheme===key}" ${locks.scheme?'disabled':''}`)).join('')}</div>${A.themes[p.theme].lockNote?`<p class="sheet-note" data-help-keep>${esc(A.themes[p.theme].lockNote)}</p>`:''}<div class="onboarding-theme-grid" role="group" aria-label="Theme">${Object.entries(A.themes).map(([key,t])=>button('theme',`<span class="onboarding-theme-sample" aria-hidden="true"><span class="onboarding-mini-header">Training<span>＋</span></span><span class="onboarding-mini-tabs"><b>Templates</b><span>Progress</span></span><span class="onboarding-mini-workout"><strong>Full body</strong><span>Squat <b>3 × 8</b></span><span>Row <b>3 × 10</b></span><span class="onboarding-mini-action">Start workout <span>›</span></span></span></span><span class="onboarding-theme-name"><strong>${esc(t.name)}</strong><span class="onboarding-theme-check" aria-hidden="true">${p.theme===key?'✓':''}</span></span>`,'onboarding-theme-card',`data-theme="${key}" data-preview-theme="${key}" style="${esc(appearanceStyle({...p,theme:key}))}" aria-label="${esc(t.name)} theme" aria-pressed="${p.theme===key}" title="${esc(t.description)}"`)).join('')}</div><p class="sheet-note onboarding-appearance-note">Preview only. Your saved appearance stays unchanged.</p>`;
 }
 function launcherMarkup(m) {return window.WorkoutSetupPreview.launcherMarkup(m);}
 function content(m) {
  const d=m.draft, key=steps[m.step][0], name=d.name.trim()||'Alex';
  if(key==='appearance')return appearanceMarkup(d);
  if(key==='welcome')return `<div class="onboarding-emblem">${icon('dumbbell')}</div><p class="onboarding-eyebrow">YOUR TRAINING, YOUR WAY</p><h2 id="onboarding-title" tabindex="-1">A little setup.<br>A strong start.</h2><p class="onboarding-intro">Make room for the way you train. Build a routine, record your workouts and see your progress over time.</p><div class="onboarding-benefits">${[['folder','Make a plan','Keep your favourite workouts ready.'],['check','Log as you go','Record sets, reps and how they felt.'],['trend','See your progress','Look back at the work you’ve put in.']].map(([im,title,body])=>`<div>${icon(im)}<span><strong>${title}</strong><small>${body}</small></span></div>`).join('')}</div>`;
  if(key==='account')return `<p class="onboarding-eyebrow">01 / GET CONNECTED</p><h2 id="onboarding-title" tabindex="-1">Your place to begin.</h2><p class="onboarding-intro">A preview of the account screen. Use the sample details or continue as a guest.</p>${field('email','Demo email',d.email,'type="email" inputmode="email" maxlength="160" spellcheck="false"') }<label class="field">Password<input type="password" value="preview-only" disabled aria-describedby="onboarding-account-note" autocomplete="off"></label><p class="sheet-note" id="onboarding-account-note">Account creation is a mockup. No password is needed or submitted.</p>${button('guest','Continue as guest','secondary full')}`;
  if(key==='profile')return `<p class="onboarding-eyebrow">02 / MAKE IT YOURS</p><h2 id="onboarding-title" tabindex="-1">What should we call you?</h2><p class="onboarding-intro">Add a name for your training space. You can change it later.</p><div class="onboarding-avatar" aria-hidden="true">${icon('profile')}</div>${field('name','Display name',d.name,'maxlength="60" placeholder="Your name"')}<p class="sheet-note">This name is used only in this preview.</p>`;
  if(key==='goals')return `<p class="onboarding-eyebrow">03 / YOUR DIRECTION</p><h2 id="onboarding-title" tabindex="-1">What brings you here?</h2><p class="onboarding-intro">Choose what matters to you. Pick as many as you like, or decide later.</p><fieldset class="onboarding-fieldset"><legend>Training goals</legend>${choices('goals',goals,d.goals,true)}</fieldset>`;
  if(key==='training')return `<p class="onboarding-eyebrow">04 / YOUR ROUTINE</p><h2 id="onboarding-title" tabindex="-1">Meet yourself where you are.</h2><p class="onboarding-intro">Start with a rhythm that fits your week. There’s room to adjust.</p><fieldset class="onboarding-fieldset"><legend>Training experience</legend>${choices('experience',experiences,d.experience)}</fieldset>${select('days','Training days per week',d.days,[['unsure','Not sure yet'],...Array.from({length:7},(_,i)=>[String(i+1),String(i+1)])])}${select('place','Where do you usually train?',d.place,places.map(v=>[v,v]))}`;
  if(key==='preferences')return `<p class="onboarding-eyebrow">05 / THE SMALL DETAILS</p><h2 id="onboarding-title" tabindex="-1">Set things your way.</h2><p class="onboarding-intro">Choose how you’d like your training to feel.</p>${select('units','Measurement units',d.units,[['metric','Metric · kg / km'],['imperial','Imperial · lb / miles']])}<label class="onboarding-choice"><input type="checkbox" data-onboarding-field="reminders" ${d.reminders?'checked':''}><span>Training reminders<small>A preview of an optional reminder preference.</small></span></label><p class="sheet-note">These choices stay in the preview. Reminders do not request permission or schedule notifications.</p>`;
  if(key==='ready')return `<div class="onboarding-emblem">${icon('check')}</div><p class="onboarding-eyebrow">READY WHEN YOU ARE</p><h2 id="onboarding-title" tabindex="-1">Let’s get started, ${esc(name)}.</h2><p class="onboarding-intro">Here’s your starting point. Next, take a quick look around your sample workspace.</p><dl class="onboarding-summary">${[['Appearance',window.WorkoutAppearance.themes[d.appearance.theme].name+' · '+(window.WorkoutAppearance.resolve(d.appearance).scheme==='light'?'Light':'Dark')],['Account',d.account==='guest'?'Guest preview':'Demo account'],['Your focus',d.goals.join(', ')||'Explore at my own pace'],['Experience',d.experience],['Routine',`${d.days==='unsure'?'Decide later':d.days+' days a week'} · ${d.place}`],['Units',d.units==='metric'?'kg / km':'lb / miles'],['Reminders',d.reminders?'On in preview':'Off']].map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
  if(key==='tour-home')return `<p class="onboarding-eyebrow">A QUICK LOOK AROUND · 1 OF 3</p><h2 id="onboarding-title" tabindex="-1">This is your training space.</h2><p class="onboarding-intro">Use Training to start a session, keep templates and plan your week.</p><div class="onboarding-demo"><div class="onboarding-demo-header"><strong>Training</strong><span class="onboarding-demo-label">Sample workspace</span></div><div class="onboarding-demo-tabs"><strong>Templates</strong><span>Dashboard</span></div><article class="onboarding-sample-card">${icon('dumbbell')}<h3>Full body essentials</h3><p>Squat · Row · Press<br>3 exercises · Your pace</p>${button('jump','Try a sample workout','secondary full','data-step="tour-log"')}</article><div class="onboarding-week" aria-label="Example training week"><span>Mon ●</span><span>Wed ●</span><span>Fri ●</span></div></div>${callout('Make it repeatable','Save a workout as a template, then arrange templates into a weekly plan. New starts an empty workout whenever you need it.')}`;
  if(key==='tour-log')return `<p class="onboarding-eyebrow">A QUICK LOOK AROUND · 2 OF 3</p><h2 id="onboarding-title" tabindex="-1">One set at a time.</h2><p class="onboarding-intro">Enter your weight and reps, then tick the set when you’re done. Try the sample checkmark below.</p><div class="onboarding-demo"><div class="onboarding-demo-header"><strong>Full body essentials</strong><span class="onboarding-demo-label">Sample workout</span></div><h3>Goblet squat</h3><div class="onboarding-set" aria-label="Sample set"><span>Set<br><strong>1</strong></span><span>${d.units==='metric'?'kg':'lb'}<br><strong>${d.units==='metric'?'12':'25'}</strong></span><span>Reps<br><strong>10</strong></span>${button('set',icon('check'),'icon-button onboarding-set-check',`aria-label="Complete sample set" aria-pressed="${d.setDone}"`)}</div><p class="onboarding-set-status" role="status">${d.setDone?'Sample set complete. Nice work!':'Tap the checkmark to complete this sample set.'}</p></div>${callout('Keep your place','A workout in progress stays accessible while you move around the app. Finish it to add the completed session to History.')}`;
  if(key==='tour-progress')return `<p class="onboarding-eyebrow">A QUICK LOOK AROUND · 3 OF 3</p><h2 id="onboarding-title" tabindex="-1">See the work add up.</h2><p class="onboarding-intro">Your completed workouts tell a story. Find them in History, and explore trends with analytics.</p><div class="onboarding-demo"><div class="onboarding-demo-header"><strong>Your week</strong><span class="onboarding-demo-label">Sample data</span></div><div class="onboarding-stats"><div><strong>3</strong><span>Workouts</span></div><div><strong>2h 15m</strong><span>Training time</span></div></div><div class="onboarding-demo-history">${icon('history')}<span>Full body essentials<small>Today · 45 min</small></span>${icon('check')}</div></div>${callout('Help is always close','Tap the Help button at the top of a screen for a guide to its controls. Settings lets you choose plugins, arrange your workspace and change your preferences.')}`;
  return `<div class="onboarding-emblem">${icon('trophy')}</div><p class="onboarding-eyebrow">YOU’RE ALL SET</p><h2 id="onboarding-title" tabindex="-1">Your next chapter starts here.</h2><p class="onboarding-intro">That’s the first-launch walkthrough. A real setup would now leave you in your personalised workspace.</p><div class="onboarding-callout"><div><strong>Preview complete</strong><p>Finish to return to Setup Launcher. Your demo details are discarded when you leave. Launch again whenever you want to review another part.</p></div></div>`;
 }
 function previewMarkup(m) {
  const [key,label]=steps[m.step];
  const cta=m.live?(key==='finish'?'Start training':key==='ready'?'Take a quick tour':key==='welcome'?'Get started':'Continue'):(key==='welcome'?'Get started':key==='account'?'Create demo account':key==='ready'?'Enter sample workspace':key==='finish'?'Finish preview':'Continue');
  const navigation=m.live?`${m.step>0?button('move','Back','secondary','data-direction="-1" '+(m.saving?'disabled':'')):''}${button(key==='finish'?'exit':'continue',m.saving?'Starting…':cta,'primary',m.saving?'disabled':'')}`:`${button(key==='finish'?'exit':'continue',cta,'primary full')}<span>Preview controls above can skip every step.</span>`;
  return `<div class="modal-backdrop onboarding-backdrop" style="${esc(appearanceStyle(m.draft.appearance))}"><section class="sheet onboarding-preview${m.live?' onboarding-account':''}" role="dialog" aria-modal="true" aria-label="${m.live?'Get started':'Setup preview'}" data-onboarding-theme="${m.draft.appearance.theme}" data-onboarding-scheme="${window.WorkoutAppearance.resolve(m.draft.appearance).scheme}">${m.live?'':`<header class="onboarding-toolbar"><div class="onboarding-controls">${arrow(-1,m.step===0)}<div class="onboarding-preview-caption"><strong>Setup preview</strong><span aria-live="polite">${m.step+1} of ${steps.length} · ${esc(label)}</span></div>${arrow(1,m.step===steps.length-1)}${button('exit',icon('close'),'icon-button','aria-label="Exit setup preview"')}</div><div class="onboarding-jump"><label for="onboarding-screen">Screen</label><select id="onboarding-screen" data-onboarding-screen>${options(m.step)}</select>${button('restart',icon('refresh'),'icon-button','aria-label="Restart setup preview" title="Restart with sample details"')}</div><p>Demo only · Skip freely · Nothing is saved</p></header>`}<div class="sheet-content onboarding-content" data-onboarding-step="${key}">${content(m)}${m.error?`<p class="onboarding-error" role="alert">${esc(m.error)}</p>`:''}</div><footer class="onboarding-footer">${navigation}</footer></section></div>`;
 }
 function redraw(focus='title') {
  const scroll=focus==='title'?0:document.querySelector('.onboarding-content')?.scrollTop||0;host.render();
  if(host.getModal()?.live)localStorage.setItem('workout.alpha.setup-draft',JSON.stringify(host.getModal()));
  if(focus!=='title')document.querySelector('.onboarding-content').scrollTop=scroll;
  document.querySelector(focus==='title'?'#onboarding-title':focus)?.focus({preventScroll:true});
 }
 function move(m,step) {if(steps.some(([key])=>key===step))step=steps.findIndex(([key])=>key===step);m.step=Math.max(0,Math.min(steps.length-1,Number(step)||0));delete m.error;redraw();}
 function handleAction(action,el) {
  if(window.WorkoutSetupPreview.handleAction(action,el))return true;
  if(!action.startsWith('onboarding-'))return false;
  const m=host.getModal(),kind=action.slice(11);
  if(kind==='launch'&&m?.type==='settings'&&m.section==='setup-launcher'){
   host.open({...create(m.previewStart),returnTo:m});document.querySelector('#onboarding-title')?.focus();return true;
  }
  if(m?.type!=='onboarding')return true;
  if(m.saving)return true;
  if(kind==='exit'&&m.live){if(m.step===steps.length-1)finish(m);return true;}
  if(kind==='exit')host.close();
  else if(kind==='restart'&&!m.live){Object.assign(m,create());redraw();}
  else if(kind==='move')move(m,m.step+Number(el.dataset.direction));
  else if(kind==='jump')move(m,el.dataset.step);
  else if(kind==='guest'&&!m.live){m.draft.account='guest';move(m,'profile');}
  else if(kind==='continue'){if(m.live&&!validateStep(m,steps[m.step][0]))return true;if(steps[m.step][0]==='account')m.draft.account='demo';move(m,m.step+1);}
  else if(kind==='theme'&&Object.hasOwn(window.WorkoutAppearance.themes,el.dataset.theme)){m.draft.appearance.theme=el.dataset.theme;redraw(`[data-action="onboarding-theme"][data-theme="${el.dataset.theme}"]`);}
  else if(kind==='scheme'&&!window.WorkoutAppearance.themes[m.draft.appearance.theme].locks?.scheme&&['light','dark'].includes(el.dataset.scheme)){m.draft.appearance.scheme=el.dataset.scheme;redraw(`[data-action="onboarding-scheme"][data-scheme="${el.dataset.scheme}"]`);}
  else if(kind==='set'){m.draft.setDone=!m.draft.setDone;redraw('[data-action="onboarding-set"]');}
  return true;
 }
 function init(context) {
  host=context;window.WorkoutSetupPreview.init(context);
  document.addEventListener('input',event=>{
   const m=host.getModal(),el=event.target,key=el.dataset.onboardingField;
   if(m?.type!=='onboarding'||!key)return;
   const d=m.draft;
   if(key==='goals'&&goals.includes(el.value))d.goals=el.checked?[...new Set([...d.goals,el.value])]:d.goals.filter(g=>g!==el.value);
   else if(['name','email'].includes(key))d[key]=el.value.slice(0,key==='name'?60:160);
   else if(key==='reminders')d.reminders=el.checked;
   else if((key==='experience'&&experiences.includes(el.value))||(key==='place'&&places.includes(el.value))||(key==='days'&&['unsure','1','2','3','4','5','6','7'].includes(el.value))||(key==='units'&&['metric','imperial'].includes(el.value)))d[key]=el.value;
  });
  document.addEventListener('change',event=>{
   const m=host.getModal(),el=event.target;
   if(el.hasAttribute('data-onboarding-start')&&m?.type==='settings')m.previewStart=Number(el.value);
   if(el.hasAttribute('data-onboarding-screen')&&m?.type==='onboarding'&&!m.live)move(m,el.value);
  });
 }
 function startAccount(){let m;try{m=JSON.parse(localStorage.getItem('workout.alpha.setup-draft'));}catch{}window.WorkoutSetupPreview.startAccount(m);}
 function validateStep(m,key){
  const field=key==='account'&&!m.draft.consent?'[data-onboarding-consent]':key==='profile'&&!m.draft.name.trim()?'#onboarding-name':null;
  if(!field)return true;
  m.error=key==='account'?'Please confirm the data explanation before continuing.':'Please enter a display name.';
  redraw(field);return false;
 }
 function markup(m){
  if(m.previewVersion===2)return window.WorkoutSetupPreview.markup(m);
  let html=previewMarkup(m);if(!m.live)return html;
  html=html.replace('Preview only. Your saved appearance stays unchanged.','You can change your appearance anytime in Settings.').replace('This name is used only in this preview.','This name will appear on your private profile.');
  if(steps[m.step][0]==='account'){
   const start=html.indexOf('<div class="sheet-content onboarding-content"'),end=html.indexOf('</div><footer',start);
   html=html.slice(0,start)+`<div class="sheet-content onboarding-content" data-onboarding-step="account"><h2 id="onboarding-title" tabindex="-1">Your account</h2><p>Your access code connects you to ${esc(window.WorkoutAccounts.context.account.name)}. No password or email signup is needed here.</p><p>Your workouts and setup sync to Luis’s Mac. Your account administrators can view your profile, workouts, usage events, import/export results and technical errors to support this alpha. Offline activity arrives after reconnection. Suspending access does not erase your phone’s offline copy.</p><label class="onboarding-choice"><input type="checkbox" data-onboarding-consent ${m.draft.consent?'checked':''}>I agree to this alpha data access and activity collection.</label>${m.error?`<p class="onboarding-error" role="alert">${esc(m.error)}</p>`:''}`+html.slice(end);
  }
  html=html.replace('That’s the first-launch walkthrough. A real setup would now leave you in your personalised workspace.','Your training space is ready. Let’s make it yours.').replace('Preview complete','Ready when you are').replace('Finish to return to Setup Launcher. Your demo details are discarded when you leave. Launch again whenever you want to review another part.','Start a workout or build your first template. The sample workout from this tour won’t appear in your history.').replace('<dd>Demo account</dd>',`<dd>${esc(window.WorkoutAccounts.context.account.name)}</dd>`).replace('On in preview','Preference saved; notifications are not scheduled');
  html=html.replace('A preview of an optional reminder preference.','Preference only; notifications are not available yet.').replace('These choices stay in the preview. Reminders do not request permission or schedule notifications.','Your units save with setup. Reminders are a preference only; no notification is scheduled.').replace('Nothing was saved. Your existing workouts and settings are unchanged.','Save your setup to begin using your own account.');
  return html;
 }
 async function finish(m){
  for(const key of ['account','profile'])if((key==='account'&&!m.draft.consent)||(key==='profile'&&!m.draft.name.trim())){move(m,key);validateStep(m,key);return;}
  m.saving=true;redraw();
  try{await window.WorkoutAccounts.finishSetup(m.draft);host.close();}catch(e){m.saving=false;m.error=e.message;redraw();}
 }
 document.addEventListener('change',e=>{if(e.target.hasAttribute('data-onboarding-consent')&&host.getModal()?.live){host.getModal().draft.consent=e.target.checked;localStorage.setItem('workout.alpha.setup-draft',JSON.stringify(host.getModal()));}});
 document.addEventListener('input',()=>{if(host?.getModal()?.live)localStorage.setItem('workout.alpha.setup-draft',JSON.stringify(host.getModal()));});
 window.WorkoutOnboarding=Object.freeze({init,launcherMarkup,markup,handleAction,startAccount});
})();
