/* Shared setup: preview, account startup and reviewed application to this profile. */
(()=>{'use strict';
const steps=[['welcome','Welcome to Axo'],['profile','Your profile'],['experience','Training experience'],['familiarity','Layout and guidance'],['goals','Your goals'],['dashboard','Starting workouts'],['ready','Your starting setup']];
const focusedSteps=steps.filter(([key])=>!['goals','dashboard'].includes(key));
const themes={graphite:[window.WorkoutAppearance.themes.graphite.name,'A clean, familiar look for everyday training. Plain and simple.'],performance:[window.WorkoutAppearance.themes.performance.name,'Sharper shapes and strong headings for a focused training workspace.'],midnight:[window.WorkoutAppearance.themes.midnight.name,'Cool blue surfaces with a calm, focused feel. Available in light and dark.']};
const experiences=[
 ['new','New to training','I’m learning the exercises and how to put a workout together.'],
 ['developing','Some experience','I know the basic exercises and can follow a familiar workout.'],
 ['experienced','Experienced','I plan my own training and adjust it as I progress.']
];
const setup=window.WorkoutSetupApplication;
const familiarities=Object.entries(setup.levels).map(([id,name])=>[id,name,setup.descriptions[id]]);
const supports=setup.guidance;
const hypertrophyGoal='Optimise training for hypertrophy';
const analyticsGoal='Analyse my training history';
const goals=[hypertrophyGoal,analyticsGoal,'Build strength','Build muscle','Stay consistent','Improve fitness','Track my training','Explore the app'];
const goalDetails={
 [hypertrophyGoal]:{description:'Review muscle distribution and exercise-specific progress.'},
 [analyticsGoal]:{description:'Explore training summaries and each exercise’s analytics.'}
};
const quiz=[
 {id:'rir',section:'Effort & execution',topic:'Reps in reserve (RIR)',feature:'RIR logging',q:'What does “2 reps in reserve” describe?',a:['An estimate that two more reps were possible','Two sets still to complete','A two-second pause','I’m not sure'],answer:0,why:'RIR records how many more repetitions you estimate you could have completed at the end of a set.',tools:['rirEnabled']},
 {id:'rpe',section:'Effort & execution',topic:'Perceived effort (RPE)',feature:'RPE logging',q:'What does a perceived-effort rating describe?',a:['How much pain you felt','How hard the set felt','The weight on the bar','I’m not sure'],answer:1,why:'RPE records perceived exertion. It is an effort rating, not a pain score or a measurement of the load.',tools:['rpeEnabled']},
 {id:'execution',section:'Effort & execution',topic:'Comparing execution',feature:'Execution focus & equipment setup',q:'You change the range of motion or machine setup. How should you compare the next set with your previous best?',a:['Treat any heavier set as equivalent progress','Ignore the change if the exercise name is the same','Record the change and compare similar execution and setup','I’m not sure'],answer:2,why:'Range, execution and equipment setup give a result context. Recording the change helps you avoid treating different performances as directly comparable.',tools:['executionEnabled']},
 {id:'progression',section:'Progress & hypertrophy analytics',topic:'Progression charts',feature:'Exercise analytics',q:'Which comparison makes a progression chart easier to interpret?',a:['Use only the largest weight, regardless of reps','Compare load at the same reps, or reps at the same load, with similar execution','Add every exercise’s weights into one personal record','I’m not sure'],answer:1,why:'Compare similar reps, load, execution and setup when interpreting a trend. Open an exercise’s Analytics tab to review its recorded performance.',tools:['advancedAnalytics'],modules:['strength-progress','rep-progress']},
 {id:'volume',section:'Progress & hypertrophy analytics',topic:'Muscle-volume estimates',feature:'Muscle distribution',q:'A muscle receives work from several exercises. What does its volume summary tell you?',a:['A summary of logged training using the selected muscle mappings','The exact amount of muscle you gained','A guaranteed ideal number of sets for you','I’m not sure'],answer:0,why:'Muscle summaries depend on logged sets, selected mappings and the counting model. Direct and indirect work are not proof of measured muscle growth.',tools:['coreAnalytics','advancedAnalytics'],modules:['muscle-distribution','muscle-volume']},
 {id:'mapping',section:'Progress & hypertrophy analytics',topic:'Muscle mapping',feature:'Muscle mapping & Muscle Visualizer',q:'An exercise has no confirmed muscle mapping. What is the most useful next step?',a:['Assume every involved muscle receives equal work','Hide the exercise so the chart looks complete','Review its mapping and keep uncertain contributions identifiable','I’m not sure'],answer:2,why:'Reviewing mappings helps explain what a muscle chart includes. Unknown or provisional coverage should stay visible rather than becoming a confident anatomical claim.',tools:['anatomy']},
 {id:'recovery',section:'Progress & hypertrophy analytics',topic:'Recovery displays',feature:'Muscle Visualizer recovery view',q:'The recovery view’s colour fades over time. What does that mean?',a:['The muscle is definitely fully recovered','The display has changed according to its configured time window','The app has measured your fatigue directly','I’m not sure'],answer:1,why:'This view fades logged contributions over a chosen time window. It is a display estimate, not a direct fatigue measurement or proof that you are ready to train.',tools:['anatomy']},
 {id:'programming',section:'Planning & data quality',topic:'Training structure',feature:'Templates, weekly plans & Programming',q:'You want to repeat workouts and organise how training changes over several weeks. Which tools fit that job?',a:['Reusable templates, weekly plans and programming blocks','Only the list of personal records','Changing historical workout dates','I’m not sure'],answer:0,why:'Templates hold reusable workouts; weekly plans arrange sessions. Programming tools add structure across longer training periods. They remain optional and editable.',tools:['programming']},
 {id:'records',section:'Planning & data quality',topic:'Estimated records',feature:'Exercise records & performance analytics',q:'An exercise record shows an estimated one-rep maximum from a multi-rep set. How should you read it?',a:['As a weight you have already lifted for one rep','As a guaranteed target for your next workout','As a model-based estimate, separate from a directly performed lift','I’m not sure'],answer:2,why:'An estimated maximum is calculated from a recorded set. It is not a completed one-rep lift, and different execution or load conventions can affect comparison.',tools:['advancedAnalytics'],modules:['exercise-weight']},
 {id:'imports',section:'Planning & data quality',topic:'Imported exercise comparisons',feature:'Import matching & review',q:'An imported exercise name matches your library. What else may need checking before comparing records?',a:['Only the spelling of the name','Units, load meaning and relevant execution or equipment differences','Nothing; a matching name makes every set equivalent','I’m not sure'],answer:1,why:'Alias matching identifies a movement. Imported units, per-implement versus total load, assistance and execution may still need review before performance comparisons.',tools:[]}
];
const toolLabels=[['rirEnabled','Reps in reserve (RIR)'],['rpeEnabled','Perceived exertion (RPE)'],['executionEnabled','Advanced set measures · tempo and execution'],['coreAnalytics','Basic Analytics'],['advancedAnalytics','Advanced Analytics'],['programming','Programming'],['anatomy','Muscle Visualizer']];

let host,tour=null;
const previewBase=typeof document!=='undefined'?(document.currentScript?.src.replace(/[^/]+$/,'')||'/'):'/';
const dashboardChoice=d=>window.WorkoutDashboard.startingChoices.find(c=>c.id===d.dashboardChoice);
function dashboardMarkup(d){
 if(d.needsConfig){const r=window.WorkoutDashboard.needsConfiguration({...d,detail:d.familiarity}),data=window.WorkoutStore?.getState?.()||{},fields=[['trackWeight','Track bodyweight'],['trackFood','Log food and macros'],['trackCheckin','Record training check-ins'],['trackMeasurements','Log body measurements']];return title('Your starting dashboards.','Choose the detail and records that fit your routine.')+`<div class="needs-config-options">${select('primary','Primary goal',r.needs.primary,window.WorkoutDashboard.needGoals.map(g=>[g.id,g.name]))}${select('secondary','Secondary goal',r.needs.secondary,[['','None'],...window.WorkoutDashboard.needGoals.filter(g=>g.id!==r.needs.primary).map(g=>[g.id,g.name])])}${select('experience','Training experience',d.experience,experiences.map(([id,name])=>[id,name]))}${select('familiarity','Tracking detail',d.familiarity,familiarities.map(([id,name])=>[id,name]))}${select('structure','How you start training',r.needs.structure,[['spontaneous','Start a session when ready'],['weekly','Follow a weekly plan'],['template','Choose a saved workout'],['adaptive','Follow an adaptive rotation']])}${select('weeklyTarget','Your weekly workout target',d.weeklyTarget||'',[['','Decide later'],...Array.from({length:7},(_,i)=>[String(i+1),String(i+1)+' workouts'])])}${r.needs.structure==='weekly'?select('planId','Weekly plan',d.planId||'',[['','Choose later'],...(data.weekly_plans||[]).filter(p=>!p.archived).map(p=>[p.id,p.name])]):''}${r.needs.structure==='template'?select('templateId','Saved workout',d.templateId||'',[['','Choose later'],...(data.templates||[]).filter(t=>!t.archived&&!t.adaptive).map(t=>[t.id,t.name])]):''}${r.needs.structure==='adaptive'?select('recipeId','Adaptive rotation',d.recipeId||'',[['','Choose later'],...(data.templates||[]).filter(t=>!t.archived&&t.adaptive).map(t=>[t.id,t.name])]):''}<p class="sheet-note">Choose up to four achievements in Record book after setup.</p><label class="onboarding-choice"><input type="checkbox" data-setup-field="returning" ${d.returning?'checked':''}>Rebuilding my routine after a break</label>${fields.map(([key,label])=>`<label class="onboarding-choice"><input type="checkbox" data-setup-field="${key}" ${d[key]?'checked':''}>${label}</label>`).join('')}</div><section class="needs-config-summary"><h3>${esc(r.name)}</h3><p>${r.modules.map(id=>esc(window.WorkoutDashboard.modules.find(w=>w.id===id).name)).join(' · ')}</p>${r.review?`<p>Also creates Training review: ${r.review.modules.map(id=>esc(window.WorkoutDashboard.modules.find(w=>w.id===id).name)).join(' · ')}</p>`:''}<p>Creates a new preset and selects it. Existing presets and records stay available. You can edit every widget later.</p></section>${b('jump','Guidance options','text-button','data-step="support"')}`;}

 return title('Choose your starting dashboard.','Keep Start Workout at the top, then choose one widget below it.')+`<p class="sheet-note">Example previews. Your charts use your own workout history.</p><fieldset class="onboarding-fieldset setup-dashboard-choices"><legend class="visually-hidden">Starting dashboard widget</legend>${window.WorkoutDashboard.startingChoices.map(c=>`<label class="setup-dashboard-choice"><input type="radio" name="setup-dashboard" data-setup-field="dashboardChoice" value="${c.id}" ${d.dashboardChoice===c.id?'checked':''}><span class="setup-dashboard-label">${esc(c.name)}</span><img class="setup-dashboard-image ${c.id==='muscle-recent-work'?'is-muscle':''}" src="${previewBase+c.image}" alt="" width="320" height="200" decoding="async"><span class="setup-dashboard-description">${esc(c.description)}</span></label>`).join('')}</fieldset><p class="sheet-note setup-dashboard-effect">${d.dashboardChoice==='template-chooser'?'Start Workout stays above your template chooser.':'Start Workout and Choose a Template stay together above your chosen widget.'} You can change or add widgets later.</p>`;
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const b=(action,text,cls='primary',attrs='')=>window.WorkoutUI.button({action:'onboarding-v2-'+action,html:text,className:cls,attributes:attrs});
const label=(items,value)=>items.find(x=>x[0]===value)?.[1]||value;
const options=i=>steps.map(([id,title],n)=>`<option value="${n}" ${n===i?'selected':''}>${n+1}. ${title}</option>`).join('');
function appearance(d){
 const current=host.getAppearance();
 return window.WorkoutAppearance.normalize({...current,theme:d.theme,scheme:d.scheme,accent:setup.setupAccent(current.accent)});
}
function style(d){const a=appearance(d),A=window.WorkoutAppearance,v=A.palette(a),design=A.design(a),vars={};['bg','raised','surface','deep','line','text','muted'].forEach((k,i)=>vars[k]=v.colors[i]);Object.assign(vars,A.shapes(a),{blue:v.ink,'blue-soft':v.soft,'setup-card':a.theme==='graphite'&&v.mode==='dark'?v.colors[3]:v.colors[1],'accent-fill':v.p.accent,'on-accent':v.onAccent,'theme-radius':design.radius+'px','theme-card-radius':design.cardRadius+'px','theme-heading-font':design.headingFont,'theme-heading-weight':design.headingWeight,'theme-heading-tracking':design.headingTracking});return Object.entries(vars).map(([k,v])=>`--${k}:${v}`).join(';')+`;color:var(--text);color-scheme:${d.scheme};font-family:${design.bodyFont}`;}
function setupTheme(theme){return theme==='axo'?'midnight':Object.hasOwn(themes,theme)?theme:'graphite';}
function create(start=0,applySetup=false){const a=host.getAppearance();return {type:'onboarding',previewVersion:2,applySetup,step:Math.max(0,Math.min(steps.length-1,Number(start)||0)),draft:{textSize:window.WorkoutAppearance.textSize(a.textSize),theme:setupTheme(a.theme),followSystemScheme:a.scheme==='system',scheme:window.WorkoutAppearance.palette(a,window.matchMedia('(prefers-color-scheme: dark)').matches).mode,layoutEdition:1,setupModel:3,selectedGoals:[],muscleFocus:[],removedWidgets:[],starterRoute:'later',starterId:'',experience:'unspecified',familiarity:'simple',support:'occasional',needsConfig:true,primary:'consistency',secondary:'',structure:'later',weeklyTarget:'',trackWeight:null,trackFood:false,trackCheckin:false,trackMeasurements:false,historyImport:'later',returning:false,exerciseIds:[],planId:applySetup?(a.dashboard?.widgetSettings?.['training-week']?.planId||''):'',templateId:'',recipeId:'',name:applySetup?(window.WorkoutProfile?.read().name||window.WorkoutAccounts?.context?.account?.name||''):'Alex',units:applySetup?(a.unitSystem||'metric'):'metric',consent:!!window.WorkoutAccounts?.context?.account?.consent,dashboardMode:'add',dashboardChoice:'',goals:['Stay consistent'],quizAnswers:[],quizIndex:0,quizOpen:false,quizReviewed:false,quizAccepted:null,overrides:{}}};}
function recommendation(d){
 if(d.setupModel===3){
  const c=window.WorkoutDashboard.initialConfiguration({...d,detail:d.familiarity,
   ...(d.structure==='axo'&&d.familiarity!=='simple'?{structure:'weekly',starterRoute:'later',starterId:'',planId:''}:{})});
  const focused=d.layoutEdition===1&&d.familiarity==='simple';
  const config={...setup.levelDefaults(d.familiarity),...(!focused&&d.overrides)};
  if(focused)c.modules=['start-workout'];
  c.modules=c.modules.filter(id=>{const feature=window.WorkoutDashboard.modules.find(m=>m.id===id)?.feature;return !feature||config[feature]!==false;});
  return {name:c.name,...config,templates:true,coreDashboard:true,dashboard:c,configuration:c.needs,theme:d.theme,scheme:d.scheme,flourishLevel:'none',support:d.support,unitSystem:d.units};
 }

 if(d.needsConfig){const c=window.WorkoutDashboard.needsConfiguration({...d,detail:d.familiarity}),detailed=d.familiarity==='detailed',standard=d.familiarity!=='simple',config={rirEnabled:standard,rpeEnabled:detailed,executionEnabled:detailed,coreAnalytics:true,advancedAnalytics:standard,programming:detailed,anatomy:detailed&&(c.needs.primary==='hypertrophy'||c.needs.secondary==='hypertrophy'),...d.overrides};return {name:c.name,...config,templates:true,coreDashboard:true,dashboard:c,configuration:c.needs,theme:d.theme,scheme:d.scheme,flourishLevel:'none',support:d.support,unitSystem:d.units};}

 const familiar=d.familiarity!=='simple',advanced=d.familiarity==='detailed',experienced=d.experience==='experienced',hypertrophy=d.goals.includes(hypertrophyGoal),analytics=d.goals.includes(analyticsGoal);
 const advancedModules=['exercise-weight','muscle-volume','strength-progress','rep-progress'];
 const accepted=quizComplete({quizAnswers:d.quizAccepted})?quizResult(d.quizAccepted):null;
 let modules=['start-workout'];
 if(d.goals.includes('Stay consistent')||d.goals.length===0)modules.push('weekly-workouts');
 if(d.goals.some(g=>['Improve fitness','Track my training'].includes(g)))modules.push('core-overview');
 if(d.goals.includes('Build strength'))modules.push(familiar?'exercise-weight':'weekly-workouts');
 if(d.goals.includes('Build muscle'))modules.push(familiar?'muscle-distribution':'core-overview');
 if(hypertrophy)modules.push('muscle-distribution','muscle-volume','strength-progress','rep-progress');
 if(analytics)modules.push('core-overview',...advancedModules);
 if(accepted)modules.push(...accepted.modules);
 modules=[...new Set(modules)];
 const base={rirEnabled:familiar||hypertrophy,rpeEnabled:advanced,executionEnabled:advanced||hypertrophy,coreAnalytics:modules.some(id=>['weekly-workouts','core-overview','muscle-distribution'].includes(id)),advancedAnalytics:modules.some(id=>advancedModules.includes(id)),programming:advanced&&experienced,anatomy:hypertrophy||d.goals.includes('Explore the app'),templates:true,coreDashboard:true};
 if(accepted)for(const key of accepted.tools)base[key]=true;
 const config={...base,...d.overrides};
 if(!config.coreAnalytics)modules=modules.filter(id=>!['weekly-workouts','core-overview','muscle-distribution'].includes(id));
 if(!config.advancedAnalytics)modules=modules.filter(id=>!advancedModules.includes(id));
 modules=modules.filter(id=>window.WorkoutDashboard.modules.some(m=>m.id===id&&!m.legacy));
 const selected=dashboardChoice(d);if(selected)modules=['start-workout',selected.id];
 return {name:hypertrophy?'Hypertrophy setup':analytics?'Training history setup':advanced&&experienced?'Detailed starting point':familiar?'Build on the basics':'Keep it simple',...config,dashboard:{version:1,modules,days:7},theme:d.theme,scheme:d.scheme,flourishLevel:d.theme==='axo'?'minimal':'none',support:d.support,unitSystem:d.units};
}
function choice(key,items,current){return `<div class="setup-choices">${items.map(([id,title,note])=>`<label class="setup-choice"><input type="radio" name="setup-${key}" data-setup-field="${key}" value="${esc(id)}" ${id===current?'checked':''}><span><strong>${title}</strong>${note?`<small>${note}</small>`:''}</span></label>`).join('')}</div>`;}
function field(key,title,value,attrs=''){return `<label class="field">${title}<input data-setup-field="${key}" value="${esc(value)}" ${attrs}></label>`;}
function select(key,title,value,items){return `<label class="field">${title}<select data-setup-field="${key}">${items.map(([id,text])=>`<option value="${id}" ${id===value?'selected':''}>${text}</option>`).join('')}</select></label>`;}
function title(text,intro=''){return `<h2 id="setup-preview-title" tabindex="-1">${text}</h2>${intro?`<p class="onboarding-intro">${intro}</p>`:''}`;}
function face(){return `<span class="setup-axo-portrait" aria-hidden="true"><img src="/axo-guide/releases/20261210-guide-1/reader.png" alt="" width="1280" height="1248" draggable="false"></span>`;}
function quizComplete(d){return Array.isArray(d.quizAnswers)&&quiz.every((q,i)=>Number.isInteger(d.quizAnswers[i])&&d.quizAnswers[i]>=0&&d.quizAnswers[i]<q.a.length);}
function quizResult(answers=[]){
 const correct=quiz.filter((q,i)=>q.answer===answers[i]),foundation=quiz.slice(0,3).filter((q,i)=>q.answer===answers[i]).length;
 return {familiarity:correct.length>=8&&foundation>=2?'detailed':correct.length>=3?'some':'simple',tools:[...new Set(correct.flatMap(q=>q.tools))],modules:[...new Set(correct.flatMap(q=>q.modules||[]))],learn:quiz.filter((q,i)=>q.answer!==answers[i]).map(q=>q.topic)};
}
function quizMarkup(d){
 const i=Math.max(0,Math.min(quiz.length-1,d.quizIndex||0)),q=quiz[i],answers=d.quizAnswers||[];
 if(d.quizReviewed&&quizComplete(d)){
  const result=quizResult(answers),proposed=recommendation({...d,familiarity:result.familiarity,quizAccepted:answers}),tools=toolLabels.filter(([key])=>proposed[key]).map(([,name])=>name);
  return title('Your quiz suggestion.','Based on the concepts you recognised. Keep your choice if you prefer a different amount of tracking.')+`<aside class="onboarding-callout setup-quiz-result"><div><strong>${label(familiarities,result.familiarity)}</strong><p>${tools.length?'Suggested starting tools: '+tools.join(', ')+'.':'Start with templates and simple logging. Add more tools whenever you want.'}</p><p>This suggests a tracking level from your answers. Individual tool overrides still take priority. Nothing changes until you accept.</p></div></aside><section class="setup-quiz-learning"><h3>${result.learn.length?'Topics to explore':'Ready to explore further'}</h3><p>${result.learn.length?esc(result.learn.join(', '))+'.':'You recognised the concepts across all ten topics. Explore the features at your own pace.'}</p><p class="sheet-note">Every feature remains available, whatever your answers.</p></section><details class="setup-quiz-review"><summary>Answers & feature guide</summary>${quiz.map((item,n)=>`<article><h3>${n+1}. ${esc(item.topic)}</h3><p>${esc(item.q)}</p><p class="sheet-note">Your answer: ${esc(item.a[answers[n]])}</p><p class="setup-quiz-explanation"><strong>${item.answer===answers[n]?'Recognised':'Topic to explore'}</strong><br>${esc(item.why)}</p><p class="sheet-note">In the app: ${esc(item.feature)}</p></article>`).join('')}</details>${b('quiz-edit','Review my answers','text-button full')}`;
 }
 const answered=quiz.filter((item,n)=>Number.isInteger(answers[n])&&answers[n]>=0&&answers[n]<item.a.length).length;
 return `<div class="setup-quiz-progress"><span>Question ${i+1} of ${quiz.length}</span><span>${esc(q.section)}</span></div><progress class="setup-quiz-meter" value="${answered}" max="${quiz.length}" aria-label="Questions answered"></progress>`+title(q.q,'Choose the closest answer. “I’m not sure” is useful too.')+`<section class="setup-quiz" aria-label="Exercise and tracking questions"><fieldset class="onboarding-fieldset"><legend class="visually-hidden">${esc(q.topic)}</legend>${choice('quiz-'+i,q.a.map((a,n)=>[String(n),a]),String(answers[i]))}</fieldset><p class="setup-quiz-feature">Related feature: ${esc(q.feature)}</p></section>${b('quiz-skip','Skip quiz for now','text-button full')}`;
}

function checkbox(key,label,checked,attrs=''){return `<label class="onboarding-choice"><input type="checkbox" data-setup-field="${key}" ${checked?'checked':''} ${attrs}>${esc(label)}</label>`;}
function beginnerPacks(d){const packs=window.WorkoutPresetCatalogue?.packs||[];return packs.filter(p=>/^Beginner/i.test(p.level)).sort((a,b)=>Number(b.goal==='Hypertrophy'&&d.selectedGoals.includes('hypertrophy'))-Number(a.goal==='Hypertrophy'&&d.selectedGoals.includes('hypertrophy')));}
const layoutComparison={
 simple:['Training opens to your training week. Choose a day to see its workout.',
  'Log weight and reps, then mark each set complete.'],
 some:['Training brings together templates, weekly plans and progress charts.',
  'Log weight, reps and effort. Mark drop sets and failure sets.'],
 detailed:['Training also includes programming blocks, muscle mapping and advanced analytics.',
  'Track effort, tempo and execution, and record your equipment setup.']
};
function layoutChooser(d){
 const examples={simple:'40 kg × 8 reps',some:'40 kg × 8 reps · 2 reps in reserve',detailed:'40 kg × 8 reps · Tempo 3–1–1'};
 const options=familiarities.map(([id,name])=>{
  const [home,workout]=layoutComparison[id];
  return `<div class="setup-layout-card">
   <label class="setup-choice"><input type="radio" name="setup-familiarity" data-setup-field="familiarity" value="${id}" ${id===d.familiarity?'checked':''}><strong>${name}</strong></label>
   <details data-layout-disclosure><summary aria-label="Details for ${name}"></summary>
    <dl class="setup-layout-preview"><div><dt>Home screen</dt><dd>${home}</dd></div>
    <div><dt>During a workout</dt><dd>${workout}</dd></div>
    <div><dt>Example · Bench press</dt><dd>${examples[id]}</dd></div></dl>
   </details></div>`;
 }).join('');
 return title('Choose your layout')+
  `<fieldset class="setup-layout-options"><legend class="visually-hidden">Layout</legend>${options}</fieldset>`+
  (d.familiarity==='simple'?'':'<details><summary>Starting guide · '+label(supports,d.support)+'</summary>'+
   select('support','Guidance',d.support,supports.map(([id,name])=>[id,name]))+'<p class="sheet-note">'+supports.find(([id])=>id===d.support)[2]+'</p></details>');
}
function setupHeader(m,isQuiz){
 // A resumed draft can still be on a longer-route screen after a layout change.
 const current=steps[m.step];
 const route=m.draft.familiarity==='simple'&&focusedSteps.includes(current)?focusedSteps:steps;
 const total=route.length,step=route.indexOf(current)+1;
 const progress=isQuiz?'<span class="setup-stage">Optional quiz</span>':
  `<span class="setup-stage" role="progressbar" aria-label="Setup progress" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${step}" aria-valuetext="Step ${step} of ${total}"><span class="setup-stage-track" style="--setup-stages:${steps.length};--setup-hidden-stages:${steps.length-total}">${Array.from({length:steps.length},(_,i)=>`<i aria-hidden="true" data-filled="${i<step}"></i>`).join('')}</span></span>`;
 const back=!isQuiz&&(m.step>0||(!m.live&&m.returnTo))?b(m.step===0?'exit':'back',host.icon('back'),'icon-button','aria-label="Back"'+(m.saving?' disabled':'')):'';
 const demo=m.live&&window.WorkoutNativeProfile?.demo;
 const end=demo?window.WorkoutUI.button({action:'native-profile-manager',variant:'text',
  html:'Demo · '+esc(window.WorkoutNativeProfile.name),attributes:'aria-label="Switch demo profile"'}):
  '';
 return `<header class="setup-apply-header">${back}${end}${progress}</header>`;
}
function landing(d){
 if(d.historyImport==='after')return ['Save &amp; import history','Choose a source and review your previous workouts after saving.'];
 if(host.editorOpen?.())return ['Save setup','Your current editor will stay open.'];
 if(d.structure==='axo'&&host.getAppearance().axoEnabled!==false)return ['Save setup &amp; open guide','Axo will open the guide to logging your first workout.'];
 const pack=d.starterRoute==='beginner'&&['weekly','template'].includes(d.structure)&&beginnerPacks(d).find(item=>item.id===d.starterId);
 if(pack)return [d.structure==='weekly'?'Save setup &amp; preview plan':'Save setup &amp; preview workout','Review '+esc(pack.name)+' before adding it to your library.'];
 return ['Save setup &amp; open Training','Your training dashboard will open when you finish.'];
}
function focusedReview(m){
 const weeks=m.applySetup?window.WorkoutLibraryBrowser.setupWeeks():window.WorkoutSplitLibrary.packs.map(p=>({id:p.id,name:p.name,meta:p.goal,packId:p.id}));
 const group=(heading,items)=>items.length?'<h3>'+heading+'</h3>'+
  choice('setupWeek',items.map(w=>[w.id,esc(w.name),esc(w.meta)]),m.draft.setupWeek):'';
 return title('Your weekly plan','Choose a plan for Training, or skip this step and choose later.')+
  group('Saved plans',weeks.filter(w=>!w.packId))+
  group('Weekly plan library',weeks.filter(w=>w.packId));
}
const disclosure='Your workouts and setup sync to Luis’s Mac. Account administrators can view your profile, workouts, usage events, import/export results and technical errors to support this alpha. Offline activity arrives after reconnection. Suspending access does not erase your phone’s offline copy.';
function consentCard(d){
 return '<div class="setup-consent-card">'+checkbox('consent','I agree to share my training and app activity with account admins for support.',d.consent)+
  b('data','About your data','text-button','aria-haspopup="dialog"')+'</div>';
}
function initialContent(m,key,r){
 const d=m.draft,D=window.WorkoutDashboard;
 if(d.quizOpen)return quizMarkup(d);
 if(key==='welcome')return face()+title('Welcome to Axo','Smarter training at your fingertips.');
 if(key==='profile'){
  const account=window.WorkoutAccounts?.context?.account,consent=m.applySetup&&account&&account.kind!=='owner';
  return title('Your profile')+window.WorkoutUI.sizeControl(d.textSize,true)+field('name','Profile name',d.name,'maxlength="50" autocomplete="nickname"')+select('units','Measurement units',d.units,[['metric','Metric · kg / km'],['imperial','Imperial · lb / miles']])+(consent?consentCard(d):'');
 }
 if(key==='experience')return title('Training experience')+
  '<fieldset class="onboarding-fieldset"><legend class="visually-hidden">Training experience</legend>'+
  choice('experience',experiences.map(([id,name])=>[id,name]),d.experience)+'</fieldset>'+
  checkbox('returning','Returning after a break',d.returning)+
  (m.applySetup?select('historyImport','Previous workout history',d.historyImport,[['later','Complete later in Settings'],['after','Import after setup']]):'')+b('experience-skip','Skip for now','text-button');
 if(key==='familiarity')return layoutChooser(d);
 if(key==='goals')return title('Your training goals','Choose up to two goals.')+D.setupGoals.map(([id,name])=>checkbox('selectedGoal',name,d.selectedGoals.includes(id),`value="${id}" ${!d.selectedGoals.includes(id)&&d.selectedGoals.length>=2&&id!=='explore'?'disabled':''}`)).join('')+(d.selectedGoals.includes('hypertrophy')?`<details><summary>Optional muscle focus</summary><p>Whole body is the default. Choose up to two areas if you have a particular focus.</p>${D.muscleFocuses.map(name=>checkbox('muscleFocus',name,d.muscleFocus.includes(name),`value="${name}" ${!d.muscleFocus.includes(name)&&d.muscleFocus.length>=2?'disabled':''}`)).join('')}<p class="sheet-note">Saved for your preferences. Focused exercise-library views will come later.</p></details>`:'')+b('goals-skip','Decide later','text-button');
 if(key==='dashboard'){
  const data=window.WorkoutStore?.getState?.()||{},structured=['template','weekly'].includes(d.structure),packs=beginnerPacks(d);
  return title('How do you start your workouts?')+choice('structure',[...(host.getAppearance().axoEnabled!==false?[['axo','Browse workout help','Open Help Search after setup for a walkthrough of your first workout.']]:[]),['spontaneous','Start fresh','Choose exercises as I go.'],['template','Use saved workouts','Reuse a workout and adjust it.'],['weekly','Follow a weekly plan','Organise workouts around my week.'],['later','Decide later','Use a general workout launcher.']],d.structure)+(structured?'<h3>Choose a starting point</h3>'+choice('starterRoute',[['own','Use my own','Create or choose your workouts or plan.'],['beginner','Browse beginner starters','Ready-made foundations for learning the basics and building a routine.'],['later','Decide later']],d.starterRoute)+(d.starterRoute==='own'?(d.structure==='weekly'?select('planId','Your weekly plan',d.planId,[['','Create or choose later'],...(data.weekly_plans||[]).filter(p=>!p.archived).map(p=>[p.id,p.name])]):'<p>Your dashboard will open your saved-workout chooser. You can create a workout there if your library is empty.</p>'):d.starterRoute==='beginner'?'<h3>Beginner training foundations</h3><p>General starting programmes you can customise. Review the equipment and schedule before adding one.</p>'+choice('starterId',[['','Browse later'],...packs.map(p=>[p.id,p.name,`${p.goal} · ${p.level} · ${p.days.length} days/week · ${p.equipment}. ${p.description}`])],d.starterId)+'<p class="sheet-note">After Apply setup, we’ll open your selection for review. Nothing is added to your workouts automatically. Other programmes remain available in the library.</p>':''):'');
 }
 if(d.layoutEdition===1&&d.familiarity==='simple')return focusedReview(m);
 const rows=[['Profile',d.name+' · '+(d.units==='imperial'?'lb / miles':'kg / km'),'profile'],['Experience',(d.experience==='unspecified'?'Not specified':label(experiences,d.experience))+(d.returning?' · Returning after a break':''),'experience'],['Goals',d.selectedGoals.map(id=>D.setupGoals.find(g=>g[0]===id)?.[1]).join(' · ')||'Just track and explore','goals'],...(d.muscleFocus.length&&d.selectedGoals.includes('hypertrophy')?[['Muscle focus',d.muscleFocus.join(' · '),'goals']]:[]),['Layout',label(familiarities,d.familiarity),'familiarity'],['Starting point',({axo:'Browse workout help',spontaneous:'Start fresh',template:'Use saved workouts',weekly:'Follow a weekly plan',later:'Decide later'})[d.structure],'dashboard']];
 const highlights=['Layout','Goals','Starting point'];
 const summaryRow=([name,value,step])=>b('jump',
  '<span><small>'+esc(name)+'</small><strong>'+esc(value)+'</strong></span>'+host.icon('chevron'),
  'setup-review-row',`data-step="${step}" aria-label="Edit ${esc(name)}, ${esc(value)}"`);
 const summary=highlights.map(name=>summaryRow(rows.find(row=>row[0]===name))).join('');
 const other=rows.filter(([name])=>!highlights.includes(name)).map(summaryRow).join('');
 return title('Ready to train?',landing(d)[1])+
  '<div class="setup-review-list">'+summary+'</div>'+
  '<details class="setup-review-options"><summary>Fine-tune setup</summary>'+
  '<div class="setup-review-list">'+other+'</div>'+
  select('support','Guidance',d.support,supports.map(([id,name])=>[id,name]))+'<p class="sheet-note">'+supports.find(([id])=>id===d.support)[2]+'</p><details><summary>Edit dashboard cards</summary><p class="sheet-note">Untick a card to remove it from this layout.</p>'+r.dashboard.modules.map(id=>{const widget=D.modules.find(w=>w.id===id);return checkbox('previewWidget',widget.name,true,`value="${id}"`)+`<p class="sheet-note">${esc(widget.description)}</p>`;}).join('')+(d.removedWidgets.length?b('restore-widgets','Restore removed cards','text-button'):'')+`</details><details class="setup-defaults"><summary>Customise tools</summary>${toolLabels.map(([key,name])=>`<label class="setting-toggle"><span>${name}${['advancedAnalytics','programming'].includes(key)?' · Alpha':''}</span><span class="core-switch"><input type="checkbox" role="switch" aria-label="${name}" data-setup-tool="${key}" ${r[key]?'checked':''}><span class="core-switch-track" aria-hidden="true"></span></span></label>`).join('')}${b('defaults','Reset tool suggestions','text-button')}</details><details><summary>Optional extras</summary>${checkbox('trackFood','Food and macros',d.trackFood)}${checkbox('trackWeight','Bodyweight',r.configuration.trackWeight)}${checkbox('trackMeasurements','Body measurements',d.trackMeasurements)}</details>`+`<details><summary>Appearance</summary>${select('theme','Theme',d.theme,Object.entries(themes).map(([id,[name]])=>[id,name]))}${select('scheme','Colour scheme',d.scheme,[['light','Light'],['dark','Dark']])}</details>`+'</details>';
}
function content(m){const d=m.draft,r=recommendation(d),key=steps[m.step][0];
 if(d.setupModel===3)return initialContent(m,key,r);
 if(d.quizOpen)return quizMarkup(d);
 if(key==='appearance')return title('Make it feel like you.','Choose a look. Your training tools stay the same.')+`<div class="onboarding-scheme" role="group" aria-label="Colour scheme">${['light','dark'].map(s=>b('scheme',s==='light'?'Light':'Dark','onboarding-scheme-button',`data-value="${s}" aria-pressed="${d.scheme===s}"`)).join('')}</div><div class="setup-theme-list" role="group" aria-label="Theme">${Object.entries(themes).map(([id,[name,description]])=>b('theme',`<span class="setup-theme-art" style="${esc(style({...d,theme:id}))}" aria-hidden="true">${id==='axo'?face():`<strong>${id==='performance'?'08 / 12':'Training'}</strong><span class="setup-mini-line"></span><span class="setup-mini-line short"></span>`}</span><span><strong>${name}</strong><small>${description}</small></span><span aria-hidden="true">${d.theme===id?'✓':''}</span>`,'setup-theme',`data-value="${id}" aria-pressed="${d.theme===id}"`)).join('')}</div><p class="sheet-note">${d.theme==='axo'?'Axel guides you around the app. Choose how much guidance you want during setup.':'Plain guidance is still available whenever you need it.'}</p>`;
 if(key==='experience')return title('How much training experience do you have?')+`<fieldset class="onboarding-fieldset"><legend class="visually-hidden">Training experience</legend>${choice('experience',experiences,d.experience)}</fieldset>`;
 if(key==='familiarity')return title('How much would you like to track?')+`<fieldset class="onboarding-fieldset"><legend class="visually-hidden">Tracking familiarity</legend>${choice('familiarity',familiarities,d.familiarity)}</fieldset>`;
 if(key==='quiz-intro')return title('Find your starting point.')+`<section class="setup-quiz-invite"><p class="setup-quiz-recommended">Optional · 10 questions</p><p>${d.quizAccepted?'Suggestion saved: '+esc(label(familiarities,d.familiarity))+'.':'A short quiz to suggest useful tools and topics to explore.'}</p>${b('quiz-toggle',d.quizAccepted?'Review my quiz':'Take the exercise quiz','primary full')}</section>`;
 if(key==='support')return title('How much support would you like?')+`<fieldset class="onboarding-fieldset"><legend class="visually-hidden">Your preferred guidance</legend>${choice('support',supports,d.support)}</fieldset><p class="sheet-note">These are starting defaults. Every tool remains available to turn on later.</p>`;
 if(key==='welcome'){const detailed=d.familiarity==='detailed',simple=d.familiarity==='simple';return `${d.theme==='axo'?`<div class="setup-axo-welcome">${face()}<span>Axel · Your guide</span></div>`:''}`+title('Your training, your way.','Plan your workouts, record your sets and see the work add up.')+`<div class="onboarding-benefits">${(simple?[['folder','Build a routine','Keep a few favourite workouts ready.'],['check','Log one set at a time','Start with weights, reps and a checkmark.'],['history','Find your rhythm','Look back at completed workouts.']]:detailed?[['dashboard','Make the workspace yours','Choose modules around the way you train.'],['dumbbell','Capture the detail you need','Add effort ratings and execution cues.'],['trend','Review meaningful progress','Use your goals to choose the charts you see.']]:[['folder','Keep your workouts ready','Start with templates and a clear training log.'],['dumbbell','Add detail at your pace','Bring in effort tracking when it helps.'],['trend','Notice your progress','Choose a few useful summaries.']]).map(([icon,t,body])=>`<div>${host.icon(icon)}<span><strong>${t}</strong><small>${body}</small></span></div>`).join('')}</div><p class="sheet-note">${d.support==='guided'?'Your dashboard will include a starting checklist.':d.support==='occasional'?'Your dashboard will include a compact link to your starting guide.':'Explore at your own pace. Help is always available.'}</p>`;}
 if(key==='account'&&m.applySetup){const account=window.WorkoutAccounts?.context?.account,requiresConsent=account&&account.kind!=='owner';return title('Your training space.',requiresConsent?'Your access code connects you to '+esc(account.name)+'.':'These choices will apply to your current profile.')+(requiresConsent?`<p>Your workouts and setup sync to Luis’s Mac. Your account administrators can view your profile, workouts, usage events, import/export results and technical errors to support this alpha. Offline activity arrives after reconnection. Suspending access does not erase your phone’s offline copy.</p><label class="onboarding-choice"><input type="checkbox" data-setup-field="consent" ${d.consent?'checked':''}>I agree to this alpha data access and activity collection.</label>`:'<p>Your display name, appearance, set options, enabled tools and dashboard will update after the final review.</p>')+`<p class="sheet-note">Your workouts, imports and saved templates stay intact. You can adjust your settings later.</p>`;}
 if(key==='account')return title('Your place to begin.','Your alpha account connects your own training space.')+`<div class="onboarding-callout"><div><strong>Private alpha access</strong><p>In real setup, your invitation link and access code identify your account. There is no public email signup yet.</p></div></div><p class="sheet-note">This is a preview. No account is created and no access code is needed.</p>`;
 if(key==='profile')return title('What should we call you?','Make your training space yours.')+field('name','Display name',d.name,'maxlength="50" autocomplete="off"')+select('units','Measurement units',d.units,[['metric','Metric · kg / km'],['imperial','Imperial · lb / miles']]);
 if(key==='dashboard')return dashboardMarkup(d);
 if(key==='goals'&&d.needsConfig)return title('Your direction.','Choose one main goal and an optional supporting goal.')+select('primary','Primary goal',d.primary,window.WorkoutDashboard.needGoals.map(g=>[g.id,g.name]))+select('secondary','Secondary goal',d.secondary,[['','None'],...window.WorkoutDashboard.needGoals.filter(g=>g.id!==d.primary).map(g=>[g.id,g.name])]);
 if(key==='goals')return title('What brings you here?','Pick what matters. We’ll suggest useful tools.')+`<fieldset class="onboarding-fieldset"><legend>Your direction</legend><div class="setup-goals">${goals.map(g=>`<label class="setup-choice"><input type="checkbox" data-setup-field="goal" value="${g}" ${d.goals.includes(g)?'checked':''}><span>${g}${goalDetails[g]?`<small>${goalDetails[g].description}</small>`:''}</span></label>`).join('')}</div></fieldset>`;
 return title('Ready to begin'+(d.name.trim()?', '+esc(d.name.trim()):'')+'.')+`<section class="setup-ready-overview"><h3>${dashboardChoice(d)?esc(dashboardChoice(d).name):r.name}</h3><p>${themes[d.theme][0]} · ${d.scheme==='light'?'Light':'Dark'} · ${d.units==='imperial'?'lb / miles':'kg / km'}</p><p>${d.support==='guided'?'Step-by-step guidance':label(supports,d.support)}</p></section>${dashboardChoice(d)?`<p class="setup-dashboard-summary">Start Workout ${d.dashboardChoice==='template-chooser'?'':'and Choose a Template '}above ${esc(dashboardChoice(d).name)}. ${b('jump','Change widget','text-button','data-step="dashboard"')}</p><p class="sheet-note">Applying replaces this profile’s current dashboard layout. Other saved presets stay available.</p>`:''}<details class="setup-advanced"><summary>Advanced</summary><div class="setup-summary"><div><span>Appearance</span><strong>${themes[d.theme][0]} · ${d.scheme==='light'?'Light':'Dark'}</strong>${b('jump','Edit','text-button','data-step="appearance"')}</div><div><span>Profile</span><strong>${esc(d.name.trim()||'Choose a name')} · ${d.units==='imperial'?'lb / miles':'kg / km'}</strong>${b('jump','Edit','text-button','data-step="profile"')}</div><div><span>Training experience</span><strong>${label(experiences,d.experience)}</strong>${b('jump','Edit','text-button','data-step="experience"')}</div><div><span>Tracking familiarity</span><strong>${label(familiarities,d.familiarity)}</strong>${b('jump','Edit','text-button','data-step="familiarity"')}</div><div><span>Your guidance</span><strong>${label(supports,d.support)}</strong>${b('jump','Edit','text-button','data-step="support"')}</div><div><span>Your direction</span><strong>${esc(d.needsConfig?[d.primary,d.secondary].filter(Boolean).map(id=>window.WorkoutDashboard.needGoals.find(g=>g.id===id)?.name||id).join(', '):d.goals.join(', ')||'Decide later')}</strong>${b('jump','Edit','text-button','data-step="goals"')}</div></div><details class="setup-defaults"><summary>Review starting tools</summary>${toolLabels.map(([key,name])=>`<label class="setting-toggle"><span>${name}</span><span class="core-switch"><input type="checkbox" role="switch" aria-label="${name}" data-setup-tool="${key}" ${r[key]?'checked':''}><span class="core-switch-track" aria-hidden="true"></span></span></label>`).join('')}${b('defaults','Reset suggestions','text-button')}</details>${m.applySetup?applicationReview(d,r):`<p class="sheet-note">Suggested dashboard: ${r.dashboard.modules.map(id=>window.WorkoutDashboard.modules.find(m=>m.id===id)?.name).join(', ')}.</p>`}</details>${m.applySetup?'':`<p class="setup-preview-note">Preview only. Your saved settings stay unchanged.</p>${b('finish','Skip tour and finish preview','text-button full')}`}`;
}
function applicationPlan(d){return window.WorkoutSetupApplication.plan(d,recommendation(d),quizComplete({quizAnswers:d.quizAccepted})?quizResult(d.quizAccepted).learn:[]);}
function applicationReview(d,r){
 const p=host.getAppearance(),result=d.name.trim()?window.WorkoutSetupApplication.prepare(applicationPlan(d),p,{}):null;
 const enabled=toolLabels.filter(([key])=>r[key]).map(([,name])=>name),disabled=toolLabels.filter(([key])=>!r[key]).map(([,name])=>name);
 return `<section class="setup-apply-review"><h3>What will change</h3><p>On: ${esc(enabled.join(', ')||'Simple logging only')}.</p><p class="sheet-note">Off: ${esc(disabled.join(', ')||'None')}. Templates and the dashboard stay available. Turning off a tool hides its controls; saved data stays intact.</p>${d.needsConfig?'<p>Creates and selects your recommended dashboard. Detailed tracking also creates a Training review preset. Existing presets are preserved.</p>':dashboardChoice(d)?'<p>This replaces the current dashboard layout with your two selected cards. Other saved dashboard presets stay available. Selecting an archived widget restores that widget.</p>':select('dashboardMode','Dashboard layout',d.dashboardMode,[['add','Add suggested widgets to my layout'],['replace','Use the suggested layout'],['keep','Keep my current widgets']])}<p class="sheet-note">${result?'Your dashboard after setup: '+result.settings.dashboard.modules.map(id=>window.WorkoutDashboard.modules.find(m=>m.id===id)?.name).join(', ')+'.':''}</p>${result?.skipped.length?'<p class="sheet-note">Archived widgets stay archived. Restore them in the widget library if you want to use them.</p>':''}<p>Training will open on your dashboard. Other navigation choices stay as they are.</p><details><summary>What setup does—and what is still planned</summary><p>These choices save your appearance, units, optional set fields, enabled tools and dashboard. Your guidance choice controls a saved starting guide. Accepted quiz answers also select topics to learn.</p><p>Goals select your dashboard composition. A weekly target is saved only when you choose one. Setup does not generate a workout programme or automatically adjust your training. Adaptive coaching, automatic progression decisions and personalised in-context lessons are not implemented by this setup.</p><p>Charts need completed, comparable workouts and relevant muscle mappings. Muscle and recovery displays are estimates, not measured growth or readiness.</p><p>Preferences apply to this profile in this browser. Alpha accounts also save the setup plan on the Mac so it can initialise a new device; later settings edits are not continuously synchronised between devices.</p></details></section>`;
}
function guidanceBody(p){
 const plan=p.introSetup||{};
 const topics=quiz.filter(q=>plan.learning?.includes(q.topic));
 return `<p class="sheet-note">Based on your setup choices. You can change every tool in Settings.</p><ol class="setup-starting-steps"><li><strong>Make a first session.</strong> ${setup.focused(p)?'In Training, choose your weekly plan and start the workout under its day.':'Use Start a workout for an empty session, and choose the exercises you want to record.'}</li><li><strong>Record what you did.</strong> Add exercises, enter weights and reps, and mark completed sets.${p.rirEnabled?' RIR is your estimate of reps left at the end of a set.':''}${p.rpeEnabled?' RPE records how hard the set felt.':''}${p.executionEnabled?' Keep execution and equipment setup consistent when comparing results.':''}</li><li><strong>Review your training.</strong> Finish the session to add it to History. Your dashboard summaries fill in as you log comparable workouts.${p.programming?' Programming can organise training across weeks; it does not create a programme for you.':''}</li></ol>${topics.length?`<h3>Topics to explore</h3>${topics.map(q=>`<details class="setup-learning-topic"><summary>${esc(q.topic)}</summary><p>${esc(q.why)}</p><p class="sheet-note">Find it in: ${esc(q.feature)}.</p></details>`).join('')}`:'<p>Open the Axo tab and choose Help me use the app for a walkthrough.</p>'}`;
}
function guidanceCard(p,hasPlan){
 const plan=p.introSetup||{},support=p.guidance||plan.support;
 if(!support||(p.guideDismissed??plan.dismissed)||support==='minimal')return '';
 const shortcut=p.axoEnabled?window.WorkoutUI.button({action:'ask-axo',variant:'text',
  html:'Search the app guide',
  attributes:`data-kind="launch" data-value="guide"`}):'';
 const steps=support==='guided'?`<ol class="setup-starting-steps">
  <li>${setup.focused(p)?'Choose a day in your weekly plan and start its workout.':hasPlan?'Open a planned workout or choose your own exercises.':'Start with a routine or choose your own exercises.'}</li>
  <li>Log your sets and mark them complete.</li><li>Finish the session, then review your dashboard.</li>
 </ol>`:'<p class="sheet-note">A few first steps and your suggested learning topics.</p>';
 return `<aside class="setup-starting-guide">
  <div class="row"><h3>Your starting guide</h3>${b('guide-dismiss','Dismiss','text-button')}</div>
  ${steps}${plan.learning?.length?`<p class="sheet-note">${plan.learning.length} topics to explore from your quiz.</p>`:''}
  ${shortcut}${b('guide-open','Open starting guide','text-button')}
 </aside>`;
}
function guideMarkup(){return `<div class="modal-backdrop"><section class="sheet setup-guide-sheet" role="dialog" aria-modal="true" aria-label="Your starting guide"><header class="sheet-header"><h2>Your starting guide</h2>${b('guide-close',host.icon('close'),'icon-button','aria-label="Close starting guide"')}</header><div class="sheet-content">${guidanceBody(host.getAppearance())}</div><footer class="onboarding-footer">${b('guide-close','Back to app','primary full')}</footer></section></div>`;}
function persist(m){if(m?.live){m.stepKey=steps[m.step]?.[0]||'appearance';try{localStorage.setItem('workout.alpha.setup-draft',JSON.stringify(m));}catch{m.error='Your draft could not be saved on this device. Keep this screen open until setup finishes.';}}}
function migrateLegacyDraft(saved){
 const m=create(0,true),d=m.draft,old=saved?.draft;
 d.dashboardMode='replace';
 // Review the updated flow from the beginning: legacy screens never asked about
 // tracking familiarity, the optional quiz or guidance. Keep compatible answers.
 if(!old||typeof old!=='object'||Array.isArray(old))return m;
 if(typeof old.name==='string')d.name=old.name;
 if(['metric','imperial'].includes(old.units))d.units=old.units;
 if(typeof old.consent==='boolean')d.consent=old.consent;
 if(Array.isArray(old.goals))d.goals=[...new Set(old.goals.filter(g=>goals.includes(g)))];
 const experience=new Map([['Just getting started','new'],['Some experience','returning'],['Experienced','experienced']]).get(old.experience);
 if(experience)d.experience=experience;
 if(old.appearance?.theme)d.theme=setupTheme(old.appearance.theme);
 if(['light','dark'].includes(old.appearance?.scheme))d.scheme=old.appearance.scheme;
 return m;
}
function quickMarkup(m){
 const d=m.draft,account=window.WorkoutAccounts?.context?.account,needsConsent=account&&account.kind!=='owner';
 return `<div class="modal-backdrop onboarding-backdrop setup-v2" style="${esc(style(d))}"><section class="sheet onboarding-preview onboarding-account" role="dialog" aria-modal="true" aria-label="Quick setup" data-setup-step="quick"><div class="sheet-content onboarding-content">${title('Let’s get started')}${window.WorkoutUI.sizeControl(d.textSize,true)}${field('name','Profile name',d.name,'maxlength="50" autocomplete="nickname"')}${select('units','Measurement units',d.units,[['metric','Metric · kg / km'],['imperial','Imperial · lb / miles']])}${needsConsent?consentCard(d):''}${b('detailed','More setup options','text-button setup-quick-options')}${m.error?`<p class="onboarding-error" role="alert">${esc(m.error)}</p>`:''}</div><footer class="onboarding-footer setup-footer">${b('quick-next','Continue','primary full')}</footer></section></div>`;
}
function startAccount(saved){
 const m=create(0,true),old=saved?.draft;
 if(old&&typeof old==='object'&&!Array.isArray(old)){
  const d=m.draft;
  if(old.textSize!=null)d.textSize=window.WorkoutAppearance.textSize(old.textSize);
  for(const key of ['name','planId','starterId','setupWeek'])if(typeof old[key]==='string')d[key]=old[key];
  for(const key of ['consent','returning','detailChosen','supportChosen','trackFood','trackMeasurements','quizReviewed'])if(typeof old[key]==='boolean')d[key]=old[key];
  if(typeof old.trackWeight==='boolean')d.trackWeight=old.trackWeight;
  for(const [key,values] of Object.entries({historyImport:['later','after'],units:['metric','imperial'],scheme:['light','dark'],experience:['new','developing','experienced','unspecified'],familiarity:['simple','some','detailed'],support:['guided','occasional','minimal'],structure:['spontaneous','template','weekly','later','axo'],starterRoute:['own','beginner','later']}))if(values.includes(old[key]))d[key]=old[key];
  if(old.scheme || old.appearance?.scheme)d.followSystemScheme=d.followSystemScheme && old.followSystemScheme===true;
  d.theme=setupTheme(old.theme||old.appearance?.theme||d.theme);
  if(['light','dark'].includes(old.appearance?.scheme))d.scheme=old.appearance.scheme;
  if(d.followSystemScheme)d.scheme=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
  const oldExperience=new Map([['Just getting started','new'],['Some experience','developing'],['Experienced','experienced']]).get(old.experience);if(oldExperience)d.experience=oldExperience;
  if(old.experience==='returning'){d.returning=true;d.experience='unspecified';}
  for(const key of ['selectedGoals','muscleFocus','removedWidgets','quizAnswers'])if(Array.isArray(old[key]))d[key]=[...old[key]];
  if(!Array.isArray(old.selectedGoals)){const goalMap={'Build muscle':'hypertrophy','Build strength':'strength','Stay consistent':'consistency','Improve fitness':'health','Analyse my training history':'explore'};d.selectedGoals=[old.primary,old.secondary,...(Array.isArray(old.goals)?old.goals.map(g=>goalMap[g]):[])].filter(id=>window.WorkoutDashboard.setupGoals.some(g=>g[0]===id));}
  if(Array.isArray(old.quizAccepted))d.quizAccepted=[...old.quizAccepted];
  if(Number.isInteger(old.quizIndex))d.quizIndex=Math.max(0,Math.min(9,old.quizIndex));
  for(const [key] of toolLabels)if(typeof old.overrides?.[key]==='boolean')d.overrides[key]=old.overrides[key];
  const normalized=window.WorkoutDashboard.initialConfiguration(d).needs;d.selectedGoals=normalized.selectedGoals;d.muscleFocus=normalized.muscleFocus;d.removedWidgets=normalized.removedWidgets;
  if(old.setupModel===3){const i=steps.findIndex(([id])=>id===(saved.stepKey==='nutrition'?'ready':saved.stepKey));m.step=i<0?0:i;}else{d.quizOpen=false;}
 }
 m.type='onboarding';m.live=true;m.applySetup=true;persist(m);host.open(m);
}
function valid(m,key){if(!m.applySetup)return true;const needsConsent=window.WorkoutAccounts?.context?.account?.kind!=='owner'&&!!window.WorkoutAccounts?.context?.account;
 if((key==='account'||key==='profile')&&needsConsent&&!m.draft.consent){m.error='Please confirm the data explanation before continuing.';redraw();return false;}
 if(key==='dashboard'&&!m.draft.needsConfig&&!dashboardChoice(m.draft)){m.error='Choose one widget for your starting dashboard.';redraw();return false;}
 if(key==='profile'&&!m.draft.name.trim()){m.error='Please enter a display name.';redraw();return false;}delete m.error;return true;}
async function finishSetup(m,destination){
 for(const key of ['profile','dashboard'])if(!valid(m,key)){m.step=steps.findIndex(([id])=>id===key);redraw();return;}
 m.saving=true;redraw();
 try{
  const draft={...m.draft};
  if(draft.familiarity==='simple'){
   draft.deferPlan=destination==='skip-plan';
   draft.planId=draft.deferPlan?'':await window.WorkoutLibraryBrowser.useSetupWeek(draft.setupWeek);
  }
  const application=applicationPlan(draft),payload={setupVersion:2,application,name:application.name,units:application.unitSystem,appearance:{theme:application.theme,scheme:application.scheme,flourishLevel:application.flourishLevel},consent:!!m.draft.consent};await host.applySetup(payload);if(m.live)localStorage.removeItem('workout.alpha.setup-draft');host.close();await host.setupApplied(application,m.draft.structure==='axo',destination);
  if(draft.historyImport==='after')host.openHistoryImport();}
 catch(e){m.saving=false;m.error=e.message||'Setup could not be applied. Please try again.';redraw();}
}
function markup(m){
 if(m.dataDisclosure){
  const panel=window.WorkoutUI.sheet({title:'About your data',body:'<p>'+disclosure+'</p>',footer:b('data-close','Done','primary full')});
  return '<div class="setup-v2" style="'+esc(style({...m.returnTo.draft,theme:'graphite'}))+'">'+panel+'</div>';
 }
 if(m.guide)return guideMarkup();
 document.documentElement.style.setProperty('--setup-scale',window.WorkoutAppearance.textSize(m.draft.textSize)/100);
 if(m.quickStart)return quickMarkup(m);
 const isQuiz=m.draft.quizOpen,key=isQuiz?'quiz':steps[m.step][0],ready=key==='ready';
 // Keep the setup surface Graphite while preserving the profile's chosen theme on save.
 const d=m.applySetup?{...m.draft,theme:'graphite'}:m.draft;
 const quizIndex=Math.max(0,Math.min(quiz.length-1,d.quizIndex||0)),hasAnswer=Number.isInteger(d.quizAnswers?.[quizIndex]);
 const focusedReady=ready&&m.applySetup&&d.layoutEdition===1&&d.familiarity==='simple';
 const applyLabel=focusedReady?(d.historyImport==='after'?'Use plan &amp; import history':'Use this plan'):ready?landing(d)[0]:'Apply setup';
 const skip=focusedReady?b('apply',d.historyImport==='after'?'Skip plan &amp; import':'Skip for now','text-button','data-destination="skip-plan"'+(m.saving?' disabled':'')):'';
 const footer=isQuiz?(d.quizReviewed?`${b('quiz-skip','Keep my choice','secondary')}${b('quiz-use','Use this suggestion','primary',quizComplete(d)?'':'disabled')}`:`${b('quiz-back','Back','secondary')}${b(quizIndex===quiz.length-1?'quiz-review':'quiz-next',quizIndex===quiz.length-1?'See my suggestion':'Next question','primary',hasAnswer?'':'disabled')}`):`${skip}${m.applySetup?'':b('back','Back','secondary',m.step===0||m.saving?'disabled':'')}${b(ready?(m.applySetup?'apply':'tour'):'next',m.saving?'Applying…':ready?(m.applySetup?applyLabel:'Take a look around'):key==='quiz-intro'&&!d.quizAccepted?'Skip for now':'Continue','primary',m.saving||(focusedReady&&!d.setupWeek)?'disabled':'')}`;
 return `<div class="modal-backdrop onboarding-backdrop setup-v2" style="${esc(style(d))}"><section class="sheet onboarding-preview${m.live?' onboarding-account':''}" role="dialog" aria-modal="true" aria-label="${isQuiz?'Optional exercise quiz':m.applySetup?'Set up your profile':'Setup preview'}" data-setup-step="${key}" data-setup-theme="${d.theme}">${m.applySetup?setupHeader(m,isQuiz):`<header class="onboarding-toolbar"><div class="setup-toolbar"><strong>Setup preview <small>${isQuiz?'Optional quiz':`${m.step+1} / ${steps.length}`}</small></strong>${b('exit',host.icon('close'),'icon-button','aria-label="Exit setup preview"')}</div>${isQuiz?'':`<div class="onboarding-jump"><label for="setup-screen">Screen</label><select id="setup-screen" data-setup-screen>${options(m.step)}</select>${b('restart',host.icon('refresh'),'icon-button','aria-label="Restart setup preview"')}</div>`}</header>`}<div class="sheet-content onboarding-content">${content(m)}${m.error?`<p class="onboarding-error" role="alert">${esc(m.error)}</p>`:''}</div><footer class="onboarding-footer setup-footer">${footer}</footer></section></div>`;
}
function launcherMarkup(m){return `<div class="onboarding-launcher"><div class="onboarding-emblem">${host.icon('play')}</div><h3>A starting point for everyone.</h3><p class="sheet-note">Choose your appearance, tracking tools, guidance and dashboard. Review everything before applying it to this profile.</p>${b('configure','Set up this profile','primary full')}${host.getAppearance().introSetup?b('guide-open','Your saved starting guide','secondary full'):''}<details class="setup-preview-options"><summary>Developer preview</summary><p class="sheet-note">Explore sample choices without applying settings.</p><label class="field">Starting screen<select data-setup-start>${options(Number(m.previewStart)||0)}</select></label><button type="button" class="secondary full" data-action="onboarding-launch">Launch setup preview</button>${b('tour-launch','Preview in-app tour','text-button full')}</details></div>`;}
function redraw(selector){
 const previous=document.querySelector('.setup-v2 [data-setup-step]'),content=previous?.querySelector('.onboarding-content');
 const track=previous?.querySelector('.setup-stage-track');
 const from=track&&getComputedStyle(track).transform;
 const scroll=selector?content?.scrollTop||0:0,disclosures=[...content?.querySelectorAll('details')||[]].map(e=>e.open);
 persist(host.getModal());host.render();
 const current=document.querySelector('.setup-v2 [data-setup-step]'),next=current?.querySelector('.onboarding-content');
 if(previous?.dataset.setupStep===current?.dataset.setupStep)next?.querySelectorAll('details').forEach((e,i)=>e.open=disclosures[i]||false);
 const target=current?.querySelector('.setup-stage-track');
 if(from&&target&&!window.WorkoutMotion.reduced()){
  const to=getComputedStyle(target).transform;
  if(from!==to)target.animate([{transform:from},{transform:to}],{duration:260,easing:'ease-out'});
 }
 if(next)next.scrollTop=scroll;
 document.querySelector(selector||'#setup-preview-title')?.focus({preventScroll:true});
}
function move(m,n){const found=steps.findIndex(([key])=>key===n);m.step=Math.max(0,Math.min(steps.length-1,found>=0?found:Number(n)||0));m.draft.quizOpen=false;delete m.error;redraw();}
function returnFromQuiz(m){m.draft.quizOpen=false;m.step=steps.findIndex(([key])=>key==='familiarity');redraw();const trigger=document.querySelector('[data-action="onboarding-v2-quiz-toggle"]');const details=trigger?.closest('details');if(details)details.open=true;trigger?.focus();}
const tourStops=[['training','Your training space','Start a workout from New. Keep templates and planning tools in Training.'],['progress','See your progress','Completed workouts live in History. Your profile also keeps a view of your training.'],['settings','Make it yours','Choose your tracking tools and adjust text and icon size in Settings.']];
function paintTour(){if(!tour)return;const [key,title,copy]=tourStops[tour.step],d=tour.preview.draft;host.tourShow(key);let el=document.getElementById('setup-preview-tour');if(!el){el=document.createElement('div');el.id='setup-preview-tour';document.body.append(el);}el.setAttribute('style',style(d));el.innerHTML=`<div class="setup-tour-shade"></div><div class="setup-tour-highlight" aria-hidden="true"></div><section class="setup-tour-card" role="dialog" aria-modal="true" aria-labelledby="setup-tour-title">${d.theme==='axo'?`<div class="setup-tour-axo">${face()}<span>Axel · Your guide</span></div>`:'<p class="onboarding-eyebrow">A QUICK LOOK AROUND</p>'}<p class="sheet-note">${tour.step+1} of 3 · Preview</p><h2 id="setup-tour-title" tabindex="-1">${title}</h2><p>${copy}</p>${d.support==='guided'?`<p class="sheet-note">${['When you start a session, add exercises, enter weights and reps, then mark sets complete.','Finish a session to add it to History. Your existing records stay unchanged during this tour.','Start simple and add detail later. The suggested tools from setup are optional.'][tour.step]}</p>`:''}<div class="setup-tour-actions">${b('tour-back','Back','secondary',tour.step===0?'disabled':'')}${b('tour-next',tour.step===2?'Finish preview':'Next','primary')}</div>${b('tour-exit','Skip tour','text-button full')}</section>`;tour.locked.forEach(({el})=>el.inert=true);positionTour();el.querySelector('h2').focus({preventScroll:true});}
function positionTour(){if(!tour)return;const target=host.tourTarget(tourStops[tour.step][0]),ring=document.querySelector('.setup-tour-highlight');if(!ring)return;ring.hidden=!target;if(target){const r=target.getBoundingClientRect();Object.assign(ring.style,{left:Math.max(4,r.left-4)+'px',top:Math.max(4,r.top-4)+'px',width:Math.min(innerWidth-8,r.width+8)+'px',height:r.height+8+'px'});}}
function startTour(m){tour={preview:m,step:0,locked:[]};host.tourBegin();for(const id of ['app','modal-root','planner-modal-root']){const el=document.getElementById(id);if(el)tour.locked.push({el,inert:el.inert});}paintTour();}
function endTour(finish=false){if(!tour)return;const saved=tour;tour=null;saved.locked.forEach(({el,inert})=>el.inert=inert);document.getElementById('setup-preview-tour')?.remove();host.tourEnd(finish?saved.preview.returnTo:saved.preview);}
function handleAction(action,el){
 if(action==='onboarding-v2-data'){
  host.open({type:'onboarding',previewVersion:2,dataDisclosure:true,returnTo:host.getModal(),restoreSelector:'[data-action="onboarding-v2-data"]'});
  return true;
 }
 if(action==='onboarding-v2-data-close'){host.close();return true;}
 if(action==='onboarding-v2-guide-open'){host.open({type:'onboarding',previewVersion:2,guide:true,returnTo:host.getModal()});return true;}
 if(action==='onboarding-v2-guide-close'){host.close();return true;}
 if(action==='onboarding-v2-guide-dismiss'){host.dismissGuide();return true;}
 if(action==='onboarding-v2-configure'&&host.getModal()?.section==='setup-launcher'){host.open({...create(0,true),returnTo:host.getModal()});return true;}
 if(action==='onboarding-v2-tour-launch'&&host.getModal()?.section==='setup-launcher'){startTour({...create(steps.length-1),returnTo:host.getModal()});return true;}
 if(action==='onboarding-launch'&&host.getModal()?.section==='setup-launcher'){const previous=host.getModal();host.open({...create(previous.previewStart),returnTo:previous});return true;}
 if(!action.startsWith('onboarding-v2-'))return false;
 const kind=action.slice('onboarding-v2-'.length),m=host.getModal();
 if(tour){if(kind==='tour-next'){if(tour.step===2)endTour(true);else{tour.step++;paintTour();}}else if(kind==='tour-back'){tour.step=Math.max(0,tour.step-1);paintTour();}else if(kind==='tour-exit')endTour(true);return true;}
 if(m?.previewVersion!==2||m.guide||m.saving)return true;const d=m.draft;
 if(['exit','finish'].includes(kind)&&!m.live)host.close();
 else if(kind==='quick-next'&&m.quickStart){if(valid(m,'account')&&valid(m,'profile')){m.quickStart=false;m.quickPath=true;move(m,'dashboard');}}
 else if(kind==='detailed'&&m.quickStart){m.quickStart=false;delete m.quickPath;move(m,0);}
 else if(kind==='experience-skip'){d.experience='unspecified';if(!d.detailChosen)d.familiarity='simple';if(!d.supportChosen)d.support='occasional';move(m,'familiarity');}
 else if(kind==='goals-skip'){d.selectedGoals=[];d.muscleFocus=[];move(m,'dashboard');}
 else if(kind==='restore-widgets'){d.removedWidgets=[];redraw();}
 else if(kind==='apply'&&m.applySetup)finishSetup(m,el.dataset.destination);
 else if(kind==='next'){if(valid(m,steps[m.step][0]))move(m,d.familiarity==='simple'&&steps[m.step][0]==='familiarity'?'ready':m.step+1);}else if(kind==='back'){if(m.quickPath&&steps[m.step][0]==='dashboard'){m.quickStart=true;redraw();}else move(m,d.familiarity==='simple'&&steps[m.step][0]==='ready'?'familiarity':m.step-1);}else if(kind==='jump'){if(el.dataset.step!=='dashboard')delete m.quickPath;move(m,el.dataset.step);}
 else if(kind==='restart'&&!m.applySetup){Object.assign(m,create(),{returnTo:m.returnTo});redraw();}
 else if(kind==='theme'&&themes[el.dataset.value]){d.theme=el.dataset.value;redraw(`[data-action="${action}"][data-value="${d.theme}"]`);}
 else if(kind==='scheme'&&['light','dark'].includes(el.dataset.value)){d.followSystemScheme=false;d.scheme=el.dataset.value;redraw(`[data-action="${action}"][data-value="${d.scheme}"]`);}
 else if(kind==='quiz-toggle'){m.quizReturnScroll=document.querySelector('.setup-v2 .onboarding-content')?.scrollTop||0;d.quizOpen=true;redraw();}
 else if(kind==='quiz-next'){const i=d.quizIndex||0;if(i<quiz.length-1&&Number.isInteger(d.quizAnswers[i])){d.quizIndex=i+1;redraw();}}
 else if(kind==='quiz-back'){if((d.quizIndex||0)>0){d.quizIndex--;redraw();}else returnFromQuiz(m);}
 else if(kind==='quiz-edit'){d.quizIndex=0;d.quizReviewed=false;redraw();}
 else if(kind==='quiz-review'){if(quizComplete(d)){d.quizReviewed=true;redraw();}}
 else if(kind==='quiz-use'&&d.quizReviewed&&quizComplete(d)){d.detailChosen=true;d.familiarity=quizResult(d.quizAnswers).familiarity;d.quizAccepted=[...d.quizAnswers];returnFromQuiz(m,true);}
 else if(kind==='quiz-skip')returnFromQuiz(m);
 else if(kind==='defaults'){d.overrides={};redraw();}else if(kind==='tour'&&!m.applySetup)startTour(m);return true;
}
function followSystemScheme(event){
 const m=host.getModal();
 if(!m?.applySetup||!m.draft?.followSystemScheme||m.saving)return;
 m.draft.scheme=event.matches?'dark':'light';
 const panel=document.querySelector('.setup-v2');
 panel?.setAttribute('style',style({...m.draft,theme:'graphite'}));
 const scheme=panel?.querySelector('[data-setup-field=scheme]');
 if(scheme)scheme.value=m.draft.scheme;
 persist(m);
}
// Keep native summary keyboard semantics while animating the actual content height.
const disclosureMotion=new WeakMap();
function setDisclosure(details,open){
 const previous=disclosureMotion.get(details);
 const from=details.getBoundingClientRect().height;
 previous?.animation.cancel();
 details.open=open;
 const to=details.getBoundingClientRect().height;
 if(window.WorkoutMotion.reduced()||from===to){disclosureMotion.delete(details);return;}
 details.open=true;
 const animation=details.animate([{height:from+'px',overflow:'clip'},{height:to+'px',overflow:'clip'}],{duration:240,easing:'ease-in-out'});
 disclosureMotion.set(details,{animation,open});
 animation.onfinish=()=>{
  if(disclosureMotion.get(details)?.animation!==animation)return;
  details.open=open;
  disclosureMotion.delete(details);
 };
}
function toggleDisclosure(event){
 const summary=event.target.closest?.('.setup-v2 summary');
 if(!summary||event.defaultPrevented)return;
 event.preventDefault();
 const details=summary.parentElement,open=!(disclosureMotion.get(details)?.open??details.open);
 if(open&&details.hasAttribute('data-layout-disclosure')){
  for(const other of details.closest('fieldset').querySelectorAll('details[open]')){
   if(other!==details)setDisclosure(other,false);
  }
 }
 setDisclosure(details,open);
}
function init(context){host=context;document.addEventListener('click',toggleDisclosure);window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',followSystemScheme);document.addEventListener('change',e=>{const el=e.target,m=host.getModal();if(el.hasAttribute('data-setup-start')&&m?.section==='setup-launcher')m.previewStart=Number(el.value);if(m?.previewVersion!==2||m.guide||m.saving)return;if(el.hasAttribute('data-setup-screen')&&!m.applySetup)return move(m,el.value);const d=m.draft,field=el.dataset.setupField,key=field==='layoutAnswer'?'familiarity':field;if(el.dataset.setupTool){d.overrides[el.dataset.setupTool]=el.checked;redraw(`[data-setup-tool="${el.dataset.setupTool}"]`);document.querySelector('.setup-defaults').open=true;document.querySelector(`[data-setup-tool="${el.dataset.setupTool}"]`)?.focus({preventScroll:true});return;}if(!key)return;
 if(key==='selectedGoal'){d.selectedGoals=el.checked?(el.value==='explore'?['explore']:[...new Set([...d.selectedGoals.filter(g=>g!=='explore'),el.value])].slice(0,2)):d.selectedGoals.filter(g=>g!==el.value);if(!d.selectedGoals.includes('hypertrophy'))d.muscleFocus=[];redraw();}
 else if(key==='muscleFocus'){d.muscleFocus=el.checked?[...new Set([...d.muscleFocus,el.value])].slice(0,2):d.muscleFocus.filter(v=>v!==el.value);redraw('[data-setup-field=muscleFocus]');}
 else if(key==='previewWidget'){d.removedWidgets=[...new Set([...d.removedWidgets,el.value])];redraw();}
 else if(key==='historyImport'){d.historyImport=el.value;}
 else if(key==='setupWeek'){
  d.setupWeek=el.value;
  const apply=document.querySelector('.setup-footer .primary');
  if(apply)apply.disabled=false;
 }
 else if(key==='foodChoice'){d.trackFood=el.value==='yes';redraw();}
 else if(['starterRoute','starterId','theme','scheme'].includes(key)){if(key==='scheme')d.followSystemScheme=false;d[key]=el.value;redraw();}
 else if(key.startsWith('quiz-')){d.quizAnswers[Number(key.slice(5))]=Number(el.value);d.quizReviewed=false;redraw(`[data-setup-field="${key}"][value="${el.value}"]`);}
 else if(['primary','secondary','structure','weeklyTarget','planId','templateId','recipeId'].includes(key)){d[key]=el.value;if(d.secondary===d.primary)d.secondary='';redraw(`[data-setup-field="${key}"]`);}
 else if(['trackWeight','trackFood','trackCheckin','trackMeasurements','returning'].includes(key)){d[key]=el.checked;redraw(`[data-setup-field="${key}"]`);}
 else if(key==='exerciseIds'){d.exerciseIds=[...el.selectedOptions].map(o=>o.value).slice(0,5);redraw('[data-setup-field="exerciseIds"]');}
 else if(key==='goal'){d.goals=el.checked?[...new Set([...d.goals,el.value])]:d.goals.filter(g=>g!==el.value);redraw(`[data-setup-field="goal"][value="${el.value}"]`);}
 else if(key==='consent'){d.consent=el.checked;if(m.quickStart&&el.checked&&m.error==='Please confirm the data explanation before continuing.'){delete m.error;document.querySelector('.onboarding-error')?.remove();}}
 else if(key==='dashboardChoice'){if(window.WorkoutDashboard.startingChoices.some(c=>c.id===el.value)){d.dashboardChoice=el.value;d.dashboardMode='replace';delete m.error;redraw(`[data-setup-field="dashboardChoice"][value="${el.value}"]`);}}
 else if(key==='dashboardMode'){d.dashboardMode=el.value;redraw('[data-setup-field="dashboardMode"]');}
 else if(['experience','familiarity','support','units'].includes(key)){d[key]=el.value;if(key==='support')d.supportChosen=true;if(key==='experience'&&!d.supportChosen)d.support=d.experience==='new'?'guided':d.experience==='experienced'?'minimal':'occasional';if(key==='experience'&&!d.detailChosen)d.familiarity=({new:'simple',developing:'some',experienced:'detailed'})[d.experience]||'simple';if(key==='familiarity'){d.detailChosen=true;d.quizAccepted=null;}if(d.needsConfig)redraw(el.type==='radio'?`[data-setup-field="${field}"][value="${el.value}"]`:`[data-setup-field="${key}"]`);}persist(m);
 });document.addEventListener('input',e=>{const m=host.getModal();
 if(m?.previewVersion===2&&!m.guide&&!m.saving&&e.target.dataset.setupField==='textSize'){
  m.draft.textSize=window.WorkoutAppearance.previewSize(e.target,true);persist(m);return;
 }
 if(m?.previewVersion===2&&!m.guide&&!m.saving&&e.target.dataset.setupField==='name'){m.draft.name=e.target.value.slice(0,50);if(m.quickStart&&m.draft.name.trim()&&m.error==='Please enter a display name.'){delete m.error;document.querySelector('.onboarding-error')?.remove();}persist(m);}});window.addEventListener('resize',positionTour);document.addEventListener('keydown',e=>{if(!tour)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();endTour(true);}else if(e.key==='Tab'){const buttons=[...document.querySelectorAll('#setup-preview-tour button:not(:disabled)')],i=buttons.indexOf(document.activeElement),n=e.shiftKey?(i<=0?buttons.length-1:i-1):(i+1)%buttons.length;e.preventDefault();e.stopImmediatePropagation();buttons[n]?.focus();}},true);}
window.WorkoutSetupPreview={create,init,launcherMarkup,markup,handleAction,recommendation,quizComplete,quizResult,quiz,startAccount,guidanceCard};
})();
