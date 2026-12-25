/* Dashboard module definitions and device-local configuration. No workout writes. */
(()=>{
'use strict';
const moduleDefinitions=Object.freeze([
 Object.freeze({"id": "exercise-watchlist", "name": "Record book", "category": "progress", "summary": "Show two record slots at Medium or three at Large. Each chosen record updates with your latest best and its date.", "description": "Show two record slots at Medium or three at Large. Each chosen record updates with your latest best and its date.", "aliases": "record book personal records PR best achievements watchlist exercise progress lifts reps assistance calisthenics distance duration", "size": "large", "source": "Core widgets", "icon": "bars", "feature": null, "needsWidget": true, "dashboardOnly": true}),
 Object.freeze({"id": "training-block", "name": "Training block", "category": "training", "summary": "See the current phase, week and your review date.", "description": "See the current phase, week and your review date.", "aliases": "phase block programme programming review", "size": "small", "source": "Programming", "icon": "bars", "feature": "programming", "availability": "deferred", "needsWidget": true, "dashboardOnly": true}),
 Object.freeze({"id": "conditioning", "name": "Conditioning activity", "category": "progress", "summary": "Review recorded cardio minutes and distances by activity.", "description": "Review recorded cardio minutes and distances by activity.", "aliases": "cardio endurance running cycling minutes distance fitness", "size": "large", "source": "Core widgets", "icon": "bars", "feature": null, "needsWidget": true, "dashboardOnly": true}),
 Object.freeze({"id": "body-measurements", "name": "Body measurements", "category": "progress", "summary": "Log and review selected body circumferences.", "description": "Log and review selected body circumferences.", "aliases": "waist hips chest arm thigh calf circumference inches centimetres", "size": "large", "source": "Core widgets", "icon": "bars", "feature": null, "needsWidget": true, "dashboardOnly": true}),
 Object.freeze({"id": "effort-profile", "name": "Effort profile", "category": "progress", "summary": "Review RPE and RIR separately with recording coverage.", "description": "Review RPE and RIR separately with recording coverage.", "aliases": "effort rpe rir intensity coverage ratings", "size": "large", "source": "Core widgets", "icon": "bars", "feature": null, "needsWidget": true, "dashboardOnly": true}),
 Object.freeze({id:'macros',category:"nutrition",summary:"Daily energy, protein, carbs and fat.",aliases:"calories calorie kcal kj energy food protein carbs fats nutrition",libraryName:"Calories & macros",size:'small',name:'Macros',source:'Core widgets',icon:'bars',feature:null,focusWidget:true,dashboardOnly:true,description:'Daily energy in kcal or kJ, with protein, carbs and fats in grams. Log food manually on this device.'}),
 Object.freeze({id:'training-week',category:"training",summary:"See your plan and open today’s workout.",aliases:"weekly plan schedule calendar routine program programme",size:'small',name:'Training week',source:'Core widgets',icon:'calendar',feature:null,focusWidget:true,dashboardOnly:true,description:'Choose a weekly plan, preview a day and start its workout.'}),
 Object.freeze({id:'lift-progression',category:"progress",summary:"Follow your strength over time.",aliases:"strength progress lift lifting pr personal record one rep max 1rm",size:'large',name:'Lift progression',source:'Goals',icon:'bars',feature:'coreGoals',focusWidget:true,dashboardOnly:true,description:'Follow a selected lift with the existing exercise progression charts and recorded setup filters.'}),
 Object.freeze({id:'bodyweight-trend',category:"progress",summary:"Log weight and follow your trend.",aliases:"body weight weigh scale weight loss gain trend",size:'large',name:'Bodyweight',source:'Goals',icon:'bars',feature:'coreGoals',focusWidget:true,dashboardOnly:true,description:'Log bodyweight, review its trend and see when your next entry is due.'}),
 Object.freeze({id:'activity-calendar',category:"progress",summary:"See which days you trained this month.",aliases:"activity calendar consistency streak monthly history days",size:'large',name:'Workout days active',source:'Basic Analytics',icon:'bars',feature:'coreAnalytics',description:'A compact monthly calendar of active training days.'}),
 Object.freeze({id:'muscle-volume-bars',category:"progress",summary:"Compare training volume across body regions.",aliases:"volume muscle sets bars regions workload",size:'large',name:'Muscle volume (bars)',source:'Basic Analytics',icon:'bars',feature:'coreAnalytics',description:'Compare all six body regions in their standard order using compact horizontal bars and estimated set equivalents.'}),
 Object.freeze({id:'muscle-distribution',category:"progress",summary:"See how your training is distributed.",aliases:"radar spider muscle balance volume distribution",size:'large',name:'Muscle distribution',source:'Basic Analytics',icon:'anatomy',feature:'coreAnalytics',description:'Spider chart of weighted muscle volume, with optional effort overlays and drill-down.'}),
 Object.freeze({id:'weekly-workouts',category:"progress",summary:"Compare your weekly workout frequency.",aliases:"frequency consistency weekly history workouts",size:'medium',name:'Workouts per week',source:'Basic Analytics',icon:'bars',feature:'coreAnalytics',description:'Completed workouts across the last 12 weeks.'}),
 Object.freeze({id:'start-workout',category:"training",summary:"Start a session or resume your workout.",aliases:"start resume workout exercise session template train",libraryName:"Start workout",size:'small',name:'Start Workout',source:'Core widgets',icon:'dumbbell',feature:null,description:'Start or resume a workout, with Choose a Template underneath. Replaces the Start pill in this preset.'}),
 Object.freeze({id:'start-workout-pill',category:"training",summary:"Start or resume beside the Training title.",aliases:"start resume shortcut header pill session",name:'Start pill',source:'Core widgets',icon:'dumbbell',feature:null,placement:'header',description:'Start or resume from a pill beside Training. Replaces the boxed Start Workout widget in this preset.'}),
 Object.freeze({id:'template-chooser',category:"training",summary:"Choose one of your saved workouts.",aliases:"template templates saved workout routine program programme",libraryName:"Choose a template",size:'large',libraryFeature:'templates',name:'Choose a Template',source:'Core widgets',icon:'folder',feature:null,description:'Choose one of your saved workouts or add a template.'}),
 Object.freeze({id:'monthly-workouts',category:"progress",summary:"Review this month’s completed workouts.",aliases:"monthly month history completed workouts training days",libraryName:"Workouts this month",size:'large',name:'Workouts This Month',source:'Basic Analytics',icon:'calendar',feature:'coreAnalytics',description:'Completed workouts and training days in the current calendar month.'}),
 Object.freeze({id:'muscle-visualiser',category:"training",summary:"Explore and identify muscles in 3D.",aliases:"anatomy anatomical muscle muscles map body 3d viewer visualizer visualiser explore",size:'large',name:'Explore muscles',source:'3D muscle viewer',icon:'anatomy',feature:'anatomy',anatomyMode:'explore',description:'Explore the 3D muscle model. Rotate, zoom, find and isolate muscles.'}),
 Object.freeze({id:'muscle-estimated-sets',category:"training",summary:"View logged training sets on the 3D model.",aliases:"anatomy 3d muscle sets volume direct indirect workload",size:'large',name:'Estimated sets',source:'3D muscle viewer',icon:'anatomy',feature:'anatomy',anatomyMode:'volume',description:'See logged working sets on the 3D muscle model. Choose a date range and direct, indirect or estimated sets.'}),
 Object.freeze({id:'muscle-recent-work',category:"recovery",summary:"See recent muscle involvement fade over time.",aliases:"recovery fatigue recent muscle work rest soreness",size:'large',name:'Recent muscle work',source:'3D muscle viewer',icon:'anatomy',feature:'anatomy',anatomyMode:'recent',description:'Recent muscle work fades from red as time passes. Based on logged exercise involvement, not measured recovery or fatigue.'}),
 Object.freeze({id:'core-overview',category:"progress",summary:"Review workout, time and set totals.",aliases:"summary total totals sessions minutes time sets history",size:'small',name:'Training totals',source:'Basic Analytics',icon:'bars',feature:'coreAnalytics',description:'Completed workouts, training time and working sets.'})
]);
// Deferred widgets retain their implementation and identity until their provider is finished.
// This release gate is independent of user plugin and widget-library switches.
const deferredModules=Object.freeze(moduleDefinitions.filter(m=>m.availability==='deferred'));
const modules=Object.freeze(moduleDefinitions.filter(m=>m.availability!=='deferred'));
// Retired dashboard widgets; history, review and exercise-detail views stay independent.
const retiredModules=Object.freeze(['weekly-target','goal-progress','training-checkin','muscle-targets','next-session', 'health-calendar', 'weekly-review', 'recent-history', 'exercise-estimated', 'exercise-weight', 'exercise-volume', 'exercise-pr', 'exercise-reps', 'strength-progress', 'rep-progress', 'muscle-volume', 'exercise-charts']);
const defaults=()=>({version:1,modules:['start-workout'],days:7});
const startingChoices=Object.freeze([
 {id:'muscle-recent-work',name:'Muscle Visualizer',description:'See which muscles your logged workouts involve on a diagram.',image:'anatomy-preview.webp'},
 {id:'muscle-distribution',name:'Muscle Distribution',description:'Compare how your training is spread over muscle groups.',image:'setup-previews/distribution.svg'},
 {id:'monthly-workouts',name:'Workouts This Month',description:'See how often you’ve trained this month.',image:'setup-previews/monthly.svg'},
 {id:'weekly-workouts',name:'Workouts Per Week',description:'Follow your training frequency from week to week.',image:'setup-previews/weekly.svg'},
 {id:'template-chooser',name:'Choose a Template',description:'Pick a saved workout to start your session.',image:'setup-previews/templates.svg'}
].map(Object.freeze));
// Compaction is a per-widget capability. Groups store identity and layout, never copied records.
const compactWidgets=Object.freeze(['exercise-watchlist','conditioning','effort-profile','body-measurements','lift-progression','bodyweight-trend','muscle-distribution','muscle-volume-bars','weekly-workouts','core-overview']);
// Shared composition model. Dashboard wraps it in presets; Profile owns one layout.
function mergedWidgets(value,ids,allowed=compactWidgets){
 const used=new Set(),seen=new Set(),result=[];
 for(const group of Array.isArray(value)?value:[]){
  if(!group||typeof group.id!=='string'||!/^merge-[a-zA-Z0-9_-]{1,100}$/.test(group.id)||seen.has(group.id)||!Array.isArray(group.widgets)||group.widgets.length!==2)continue;
  if(group.widgets[0]===group.widgets[1]||group.widgets.some(id=>!allowed.includes(id)||!ids.includes(id)||used.has(id)))continue;
  seen.add(group.id);group.widgets.forEach(id=>used.add(id));result.push({id:group.id,widgets:[...group.widgets],emphasis:'equal'});
 }
 return result;
}
function widgetUnits(ids,groups,definitions=modules,allowed=compactWidgets){
 groups=mergedWidgets(groups,ids,allowed);const seen=new Set(),result=[];
 for(const id of ids){const group=groups.find(g=>g.widgets.includes(id));if(group){if(!seen.has(group.id)){seen.add(group.id);result.push({...group,size:'large',name:group.widgets.map(id=>definitions.find(m=>m.id===id).name).join(' + '),merged:true});}}else result.push({...definitions.find(m=>m.id===id),widgets:[id],merged:false});}
 return result;
}
const sizeNames=Object.freeze(['small','medium','large']);
const sizeHeights=Object.freeze({small:130,medium:270,large:410});
// One solution for all four-unit combinations. Short viewports retain readable cards.
function fitHeights(available,gap=10){
 gap=Number.isFinite(gap)&&gap>=0?gap:10;
 const small=Number.isFinite(available)?Math.max(120,(available-3*gap)/4):sizeHeights.small;
 return {small,medium:2*small+gap,large:3*small+2*gap};
}
// Size capability is shared by saved layouts, library previews and every editor.
const sizePolicies=Object.freeze(Object.fromEntries(Object.entries({
 'training-week':['small'],'start-workout':['small'],'core-overview':['small'],'macros':['small'],
 'exercise-watchlist':['medium','large'],'effort-profile':['medium','large'],
 'activity-calendar':['medium','large'],'weekly-workouts':['medium','large'],
 'monthly-workouts':['large'],'muscle-distribution':['large'],
 'muscle-visualiser':['large'],'muscle-estimated-sets':['large'],'muscle-recent-work':['large']
}).map(([id,sizes])=>[id,Object.freeze(sizes)])));
function allowedSizes(id,definitions=modules){const w=definitions.find(w=>w.id===id);return w?.placement==='header'?[]:sizePolicies[id]||sizeNames;}
function widgetSize(id,sizes,definitions=modules){const w=definitions.find(w=>w.id===id),allowed=allowedSizes(id,definitions);return allowed.includes(sizes?.[id])?sizes[id]:allowed.includes(w?.size)?w.size:allowed.at(-1)||'large';}
function widgetSizes(value,definitions=modules){return Object.fromEntries(Object.entries(value&&typeof value==='object'&&!Array.isArray(value)?value:{}).filter(([id,size])=>definitions.some(w=>w.id===id&&w.placement!=='header')&&sizeNames.includes(size)).map(([id,size])=>[id,widgetSize(id,{[id]:size},definitions)]));}
function sizedUnits(units,sizes,definitions=modules){return units.map(w=>({...w,size:w.merged?'large':widgetSize(w.id,sizes,definitions)}));}
function dashboardUnits(value){return sizedUnits(widgetUnits(moduleOrder(value?.modules||[]),value?.mergedWidgets),value?.widgetSizes);}
function resizeDashboard(value,id,size){const d=presets(value),unit=dashboardUnits(d).find(w=>w.id===id);if(!unit||unit.merged||unit.placement==='header'||!allowedSizes(id).includes(size))throw Error('This widget cannot be resized.');return presets({...d,widgetSizes:{...d.widgetSizes,[id]:size}});}
function reorderLayout(value,order,{idsKey='modules',definitions=modules,allowed=compactWidgets}={}){
 const units=widgetUnits(value[idsKey],value.mergedWidgets,definitions,allowed);
 if(order.length!==units.length||new Set(order).size!==units.length||order.some(id=>!units.some(u=>u.id===id)))throw Error('The widget layout changed. Try arranging it again.');
 return {...value,[idsKey]:order.flatMap(id=>units.find(u=>u.id===id).widgets)};
}
function mergeLayout(value,widgets,id,{idsKey='modules',allowed=compactWidgets,fromLibrary=false}={}){
 const placed=value[idsKey],groups=mergedWidgets(value.mergedWidgets,placed,allowed),existing=groups.find(g=>g.id===id);
 if(!Array.isArray(widgets)||widgets.length!==2||widgets[0]===widgets[1]||widgets.some(w=>!allowed.includes(w)||(!fromLibrary&&!placed.includes(w))))throw Error('Choose two different compatible widgets.');
 if(groups.some(g=>g.id!==id&&g.widgets.some(w=>widgets.includes(w))))throw Error('Unmerge these widgets before combining them again.');
 if(!/^merge-[a-zA-Z0-9_-]{1,100}$/.test(id))throw Error('Invalid merge layout.');
 if(existing&&existing.widgets.some(w=>!widgets.includes(w)))throw Error('Unmerge this card before changing its widgets.');
 const ids=fromLibrary?[...new Set([...placed,...widgets])]:placed;
 const position=Math.min(...widgets.map(w=>ids.indexOf(w))),rest=ids.filter(w=>!widgets.includes(w));rest.splice(position,0,...widgets);
 return {...value,[idsKey]:rest,mergedWidgets:groups.filter(g=>g.id!==id).concat({id,widgets:[...widgets],emphasis:'equal'})};
}
function unmergeLayout(value,id,options={}){const idsKey=options.idsKey||'modules',groups=mergedWidgets(value.mergedWidgets,value[idsKey],options.allowed||compactWidgets);if(!groups.some(g=>g.id===id))throw Error('This merged card is no longer available.');return {...value,[idsKey]:widgetUnits(value[idsKey],groups,options.definitions||modules,options.allowed||compactWidgets).flatMap(u=>u.widgets),mergedWidgets:groups.filter(g=>g.id!==id)};}
function reorderDashboard(value,order){return presets(reorderLayout(presets(value),order));}
function mergeDashboard(value,widgets,id,options){return presets(mergeLayout(presets(value),widgets,id,options));}
function unmergeDashboard(value,id){return presets(unmergeLayout(presets(value),id));}
const starterIds=Object.freeze(['start-workout','start-workout-pill']);
function moduleOrder(ids){
 // Preserve an existing monthly card's position; otherwise replace the retired calendar in place.
 const current=ids.includes('monthly-workouts')?ids.filter(id=>id!=='health-calendar'):ids.map(id=>id==='health-calendar'?'monthly-workouts':id);
 let starter=false;return [...new Set(current)].filter(id=>{if(!modules.some(m=>m.id===id))return false;if(!starterIds.includes(id))return true;if(starter)return false;starter=true;return true;});}
function withWidget(ids,id){return moduleOrder([id,...ids.filter(existing=>!starterIds.includes(id)||!starterIds.includes(existing))]);}
// Preserve dormant placements through saves, preset switches, duplication and backups.
// Reactivation requires a future implemented release and an explicit restoration migration.
function deferredPlacements(value){
 const saved=new Map();
 for(const item of Array.isArray(value?.deferredWidgets)?value.deferredWidgets:[]){
  if(deferredModules.some(m=>m.id===item?.id)&&Number.isSafeInteger(item.index)&&item.index>=0&&!saved.has(item.id))saved.set(item.id,{id:item.id,index:item.index});
 }
 for(const [index,id] of (Array.isArray(value?.modules)?value.modules:[]).entries())if(deferredModules.some(m=>m.id===id)&&!saved.has(id))saved.set(id,{id,index});
 return [...saved.values()];
}
function layout(value){const base=defaults();if(!value||typeof value!=='object'||value.version!==1)return base;const deferredWidgets=deferredPlacements(value);return {version:1,modules:Array.isArray(value.modules)?moduleOrder(value.modules):base.modules,days:value.days===30?30:7,...(deferredWidgets.length?{deferredWidgets}:{})};}
const copy=value=>JSON.parse(JSON.stringify(value));
const settings=value=>value&&typeof value==='object'&&!Array.isArray(value)?copy(value):{};
const snapshot=value=>{const base=layout(value);return {...base,mergedWidgets:mergedWidgets(value?.mergedWidgets,base.modules),widgetSettings:settings(value?.widgetSettings),widgetSizes:widgetSizes(value?.widgetSizes)};};
const cleanName=value=>typeof value==='string'?value.trim().slice(0,60):'';
const freeze=value=>{for(const child of Object.values(value))if(child&&typeof child==='object')freeze(child);return Object.freeze(value);};
const presetCategories=freeze([{id:'consistency',name:'Consistency'},{id:'conditioning',name:'Conditioning'},{id:'weight-gain',name:'Weight gain'},{id:'strength',name:'Strength'},{id:'hypertrophy',name:'Hypertrophy'},{id:'fat-loss',name:'Fat loss'},{id:'health',name:'Health'},{id:'custom',name:'Custom'}]);
const focusStarters=['strength','strength-hypertrophy','strength-weight-loss','strength-health'];
const focusBase={primaryFocus:'strength',version:1,days:30,modules:['start-workout-pill','training-week','lift-progression'],widgetSettings:{'lift-progression':{exerciseId:'ex-bench-press-barbell',metric:'estimated',range:'all'},'bodyweight-trend':{interval:7},basic:{days:30,weeklyMax:7,libraryDefaults:true,mappingSource:'current',pins:[],layers:{}}}};

const needGoals=Object.freeze([['consistency','Build consistency'],['strength','Build strength'],['hypertrophy','Build muscle'],['fat-loss','Lose weight'],['weight-gain','Gain weight'],['health','Stay fit'],['conditioning','Improve conditioning'],['review','Review my training']].map(([id,name])=>({id,name})));

// Initial setup v3: preferences, capability defaults and placement are independent.
const setupGoals=Object.freeze([['consistency','Build a consistent routine'],['strength','Get stronger'],['hypertrophy','Build muscle'],['conditioning','Improve endurance and conditioning'],['health','Support general health and fitness'],['fat-loss','Lose weight'],['weight-gain','Gain weight'],['explore','Just track and explore']]);
const muscleFocuses=Object.freeze(['Glutes','Quadriceps','Hamstrings','Calves','Chest','Back','Shoulders','Arms','Abdominals']);
function initialConfiguration(input={}){
 let goals=[...new Set((input.selectedGoals||[]).filter(id=>setupGoals.some(g=>g[0]===id)))].slice(0,2);
 if(goals.includes('explore'))goals=['explore'];
 const detail=['simple','some','detailed'].includes(input.detail||input.familiarity)?input.detail||input.familiarity:'simple';
 const structure=['spontaneous','template','weekly','later'].includes(input.structure)?input.structure:'later';
 const weightGoal=goals.some(g=>['fat-loss','weight-gain'].includes(g));
 const needs={setupModel:3,selectedGoals:goals,detail,experience:['new','developing','experienced'].includes(input.experience)?input.experience:'unspecified',returning:input.returning===true,structure,
 trackWeight:typeof input.trackWeight==='boolean'?input.trackWeight:weightGoal,trackFood:input.trackFood===true,trackMeasurements:input.trackMeasurements===true,
 muscleFocus:goals.includes('hypertrophy')?[...new Set((input.muscleFocus||[]).filter(x=>muscleFocuses.includes(x)))].slice(0,2):[],
 removedWidgets:[...new Set((input.removedWidgets||[]).filter(id=>modules.some(m=>m.id===id)))],planId:typeof input.planId==='string'?input.planId:'',
 starterRoute:['own','beginner','later'].includes(input.starterRoute)?input.starterRoute:'later',starterId:typeof input.starterId==='string'?input.starterId:''};
 const signals={consistency:'weekly-workouts',strength:'exercise-watchlist',hypertrophy:'muscle-volume-bars',conditioning:'conditioning',health:'core-overview','fat-loss':'weekly-workouts','weight-gain':'weekly-workouts',explore:'core-overview'};
 let ids=structure==='weekly'?['start-workout-pill','training-week']:structure==='template'?['start-workout-pill','template-chooser']:['start-workout'];
 ids.push(...(goals.length?goals:['explore']).map(g=>signals[g]));
 if(needs.trackWeight)ids.push('bodyweight-trend');if(needs.trackFood)ids.push('macros');if(needs.trackMeasurements)ids.push('body-measurements');
 ids=[...new Set(ids)].filter(id=>!needs.removedWidgets.includes(id));
 return {version:1,name:'My starting dashboard',modules:ids,days:7,mergedWidgets:[],widgetSettings:{'training-week':{planId:needs.planId},'bodyweight-trend':{interval:7,range:'90',smooth:'off'},macros:{view:'day'},basic:{days:7,weeklyMax:7,libraryDefaults:true,mappingSource:'current',pins:[],layers:{}}},needs,review:null};
}

function needsConfiguration(input={}){
 if(input.setupModel===3)return initialConfiguration(input);
 const old=input.goals||[],goalFromOld=old.includes('Optimise training for hypertrophy')||old.includes('Build muscle')?'hypertrophy':old.includes('Build strength')?'strength':old.includes('Analyse my training history')?'review':old.includes('Improve fitness')?'health':'consistency';
 const primary=needGoals.some(g=>g.id===input.primary)?input.primary:goalFromOld,secondary=needGoals.some(g=>g.id===input.secondary)&&input.secondary!==primary?input.secondary:'',detail=['simple','some','detailed'].includes(input.detail||input.familiarity)?input.detail||input.familiarity:'simple',experience=['new','developing','returning','experienced'].includes(input.experience)?input.experience:'new',structure=['weekly','template','adaptive','spontaneous'].includes(input.structure)?input.structure:'spontaneous';
 const needs={primary,secondary,detail,experience,structure,returning:input.returning===true||experience==='returning',trackWeight:input.trackWeight===true,trackFood:input.trackFood===true,trackCheckin:input.trackCheckin===true,trackMeasurements:input.trackMeasurements===true,weeklyTarget:Number.isInteger(Number(input.weeklyTarget))&&Number(input.weeklyTarget)>=1&&Number(input.weeklyTarget)<=21?Number(input.weeklyTarget):null,exerciseIds:Array.isArray(input.exerciseIds)?[...new Set(input.exerciseIds.filter(x=>typeof x==='string'))].slice(0,5):[],planId:typeof input.planId==='string'?input.planId:'',templateId:typeof input.templateId==='string'?input.templateId:'',recipeId:typeof input.recipeId==='string'?input.recipeId:''};
 const signal={consistency:'weekly-workouts',strength:'exercise-watchlist',hypertrophy:'muscle-volume-bars','fat-loss':needs.trackWeight?'bodyweight-trend':'weekly-workouts','weight-gain':needs.trackWeight?'bodyweight-trend':'exercise-watchlist',health:'weekly-workouts',conditioning:'conditioning',review:'exercise-watchlist'};
 let ids=[structure==='spontaneous'?'start-workout':'start-workout-pill',signal[primary]];
 if(secondary)ids.push(signal[secondary]);
 if(detail!=='simple'){
  if(primary==='hypertrophy')ids.push('exercise-watchlist');
  if(primary==='strength'&&!secondary)ids.push('weekly-workouts');
  if(primary==='health')ids.push('conditioning');
  if(primary==='review')ids.push('muscle-distribution');
 }
 if(needs.returning&&!ids.includes('weekly-workouts'))ids.push('weekly-workouts');
 if(needs.trackFood)ids.push('macros');
 if(needs.trackWeight&&!ids.includes('bodyweight-trend'))ids.push('bodyweight-trend');
 if(needs.trackMeasurements)ids.push('body-measurements');
 ids=[...new Set(ids)];
 const pair=ids.includes('exercise-watchlist')&&ids.includes('bodyweight-trend')?['exercise-watchlist','bodyweight-trend']:ids.includes('exercise-watchlist')&&ids.includes('muscle-volume-bars')?['exercise-watchlist','muscle-volume-bars']:ids.includes('weekly-workouts')&&ids.includes('bodyweight-trend')?['weekly-workouts','bodyweight-trend']:[];
 const widgetSettings={'weekly-target':{mode:'count',target:needs.weeklyTarget,planId:needs.planId},'exercise-watchlist':{exerciseIds:needs.exerciseIds},'bodyweight-trend':{interval:7,range:'90',smooth:detail==='detailed'?'on':'off'},macros:{view:detail==='detailed'?'week':'day'},'effort-profile':{days:detail==='detailed'?30:7},basic:{days:detail==='detailed'?90:7,weeklyMax:7,libraryDefaults:true,mappingSource:'current',pins:[],layers:{}}};
 const name=needGoals.find(g=>g.id===primary).name+(secondary?' + '+needGoals.find(g=>g.id===secondary).name.toLowerCase():'')+' · '+({simple:'Light',some:'Standard',detailed:'Detailed'}[detail]);
 const reviewIds=['exercise-watchlist',...(primary==='hypertrophy'||secondary==='hypertrophy'?['muscle-volume-bars','muscle-estimated-sets']:['muscle-distribution']),'effort-profile',...(needs.trackMeasurements?['body-measurements']:[])];
 const layout={version:1,name,modules:ids,days:detail==='detailed'?30:7,widgetSettings,mergedWidgets:pair.length?[{id:'merge-needs-primary',widgets:pair,emphasis:'equal'}]:[]};
 return {...layout,needs,review:detail==='detailed'?{version:1,name:'Training review',modules:reviewIds,days:30,widgetSettings,mergedWidgets:[]}:null};
}
const needsStarters=needGoals.flatMap(goal=>['simple','some','detailed'].map(detail=>{const d=needsConfiguration({primary:goal.id,detail,structure:detail==='simple'?'spontaneous':'weekly'});return {...d,id:'needs-'+goal.id+'-'+detail,primaryFocus:goal.id==='review'?'custom':goal.id,name:d.name,description:'A '+detail+' starting layout for '+goal.name.toLowerCase()+'. Choose your own exercises, plan and targets in each widget.',needsStarter:true};}));

const starters=freeze([
 {id:'beginner',name:'Beginner',description:'Start or resume a workout and follow your training frequency and totals.',modules:['start-workout','activity-calendar','weekly-workouts','core-overview'],days:7,widgetSettings:{basic:{days:7,weeklyMax:7,libraryDefaults:true,mappingSource:'current',pins:[],layers:{}}}},
 {id:'experienced',name:'Experienced Lifter',description:'Keep your weekly consistency and muscle distribution in view. Open an exercise to review its performance charts and records.',modules:['start-workout','weekly-workouts','muscle-distribution'],days:30,widgetSettings:{basic:{days:30,weeklyMax:7,libraryDefaults:true,mappingSource:'current',pins:[],layers:{}}}},
 {id:'scientist',name:'Exercise Scientist',description:'Inspect training totals and muscle distribution. Muscle distribution uses a 90-day window, reviewed mappings and logged effort; estimates do not measure muscle growth or recovery.',modules:['core-overview','muscle-distribution'],days:30,widgetSettings:{basic:{days:90,weeklyMax:7,libraryDefaults:false,mappingSource:'current',pins:[],layers:{main:{effort:true}}}}}
 ,...[["strength","Strength",null],["strength-hypertrophy","Strength + Hypertrophy","muscle-distribution"],["strength-weight-loss","Strength + Fat loss","bodyweight-trend"],["strength-health","Strength + Health","monthly-workouts"]].map(([id,name,secondary])=>({...copy(focusBase),id,name,description:'A training-week preview and lift progression'+(secondary?' with '+({"muscle-distribution":'muscle distribution',"bodyweight-trend":'bodyweight tracking',"monthly-workouts":'completed workouts this month'}[secondary])+'.':'.'),modules:[...focusBase.modules,...(secondary?[secondary]:[])],...(id==='strength-weight-loss'?{mergedWidgets:[{id:'merge-strength-weight',widgets:['lift-progression','bodyweight-trend'],emphasis:'equal'}]}:{})}))
,...needsStarters
]);
// Stable starter identity determines grouping; personal copies belong to Custom.
function presetCategory(preset){const focus=starters.find(s=>s.id===preset?.starterId)?.primaryFocus;return presetCategories.some(c=>c.id===focus)?focus:'custom';}
// The top-level layout is the active preset, preserving existing widget writers.
function presets(value){
 const seen=new Set(),items=[];
 for(const item of Array.isArray(value?.presets)?value.presets:[]){
  if(!item||typeof item.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(item.id)||seen.has(item.id))continue;
  seen.add(item.id);items.push({id:item.id,name:cleanName(item.name)||'Dashboard',...snapshot({...item,version:1}),...(starters.some(s=>s.id===item.starterId)?{starterId:item.starterId}:{})});
 }
 if(!items.length)items.push({id:'default',name:'My dashboard',...snapshot(value)});
 const active=items.find(p=>p.id===value?.activePresetId)||items[0];
 if(!value?.presets||value.activePresetId===active.id)Object.assign(active,snapshot(value));
 return {...snapshot(active),activePresetId:active.id,presets:items,starterPresetsVersion:value?.starterPresetsVersion===1?1:0,focusPresetsVersion:value?.focusPresetsVersion===1?1:0,...(value?.reviewPresetsVersion===1?{reviewPresetsVersion:1}:{})};
}
function normalize(value){return Array.isArray(value?.presets)?presets(value):layout(value);}
function selectPreset(value,id){const d=presets(value),next=d.presets.find(p=>p.id===id);if(!next)throw Error('This preset is no longer available.');return {...d,...snapshot(next),activePresetId:id};}
function presetName(d,name,except){const clean=cleanName(name);if(!clean)throw Error('Enter a name for this preset.');if(String(name).trim().length>60)throw Error('Use a name of 60 characters or fewer.');if(d.presets.some(p=>p.id!==except&&p.name.toLocaleLowerCase()===clean.toLocaleLowerCase()))throw Error('A preset already has that name.');return clean;}
function createPreset(value,name,id,duplicate=true){const d=presets(value),label=presetName(d,name);if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(id)||d.presets.some(p=>p.id===id))throw Error('Could not create this preset. Try again.');const item={id,name:label,...snapshot(duplicate?d:{version:1,modules:[],days:7})};d.presets.push(item);return selectPreset(d,id);}
function renamePreset(value,id,name){const d=presets(value),item=d.presets.find(p=>p.id===id);if(!item)throw Error('This preset is no longer available.');item.name=presetName(d,name,id);return d;}
function deletePreset(value,id){const d=presets(value),index=d.presets.findIndex(p=>p.id===id);if(index<0)throw Error('This preset is no longer available.');if(d.presets.length===1)throw Error('Keep at least one dashboard preset.');d.presets.splice(index,1);if(d.activePresetId===id){const next=d.presets[Math.min(index,d.presets.length-1)];return {...d,...snapshot(next),activePresetId:next.id};}return d;}
function starterName(value,key){const d=presets(value),starter=starters.find(s=>s.id===key);if(!starter)throw Error('This starter dashboard is unavailable.');let name=starter.name,n=2;while(d.presets.some(p=>p.name.toLocaleLowerCase()===name.toLocaleLowerCase()))name=starter.name+' ('+(n++)+')';return name;}
function createStarterPreset(value,key,id,name,archive={}){const starter=starters.find(s=>s.id===key);if(!starter)throw Error('This starter dashboard is unavailable.');const d=createPreset(value,name??starterName(value,key),id,false),item=d.presets.find(p=>p.id===id);item.starterId=key;Object.assign(d,snapshot({...starter,version:1,modules:starter.modules.filter(id=>!archive[id])}));return presets(d);}
// Install once, retaining the selected preset and all user edits/deletions thereafter.
function withStarterPresets(value,archive={}){let d=presets(value);const active=d.activePresetId;for(const starter of starters){if(starter.needsStarter)continue;if((focusStarters.includes(starter.id)?d.focusPresetsVersion:d.starterPresetsVersion)===1||d.presets.some(p=>p.starterId===starter.id))continue;let id='starter-'+starter.id,n=2;while(d.presets.some(p=>p.id===id))id='starter-'+starter.id+'-'+n++;d=createStarterPreset(d,starter.id,id,undefined,archive);}return {...selectPreset(d,active),starterPresetsVersion:1,focusPresetsVersion:1};}
// Explicit, device-local review setup. Never called by startup or normalization.
const reviewPresets=freeze([{"key":"review-01-planning","name":"Review 01 - Planning & starting","modules":["start-workout","training-week","template-chooser"],"mergedWidgets":[]},{"key":"review-02-performance","name":"Review 02 - Performance","modules":["exercise-watchlist","lift-progression","conditioning","effort-profile"],"mergedWidgets":[]},{"key":"review-03-consistency","name":"Review 03 - Consistency & goals","modules":["activity-calendar","weekly-workouts","monthly-workouts","core-overview"],"mergedWidgets":[]},{"key":"review-04-health","name":"Review 04 - Health & body","modules":["macros","bodyweight-trend","body-measurements"],"mergedWidgets":[]},{"key":"review-05-muscles","name":"Review 05 - Muscles & anatomy","modules":["muscle-volume-bars","muscle-distribution","muscle-visualiser","muscle-estimated-sets","muscle-recent-work"],"mergedWidgets":[]},{"key":"review-06-everyday","name":"Review 06 - Mixed everyday","modules":["start-workout-pill","exercise-watchlist","macros"],"mergedWidgets":[]},{"key":"review-07-merges","name":"Review 07 - Mixed merges","modules":["lift-progression","bodyweight-trend","conditioning","weekly-workouts","exercise-watchlist","muscle-volume-bars","effort-profile","muscle-distribution","body-measurements","core-overview"],"mergedWidgets":[{"id":"merge-review-lift-weight","widgets":["lift-progression","bodyweight-trend"],"emphasis":"equal"},{"id":"merge-review-conditioning-frequency","widgets":["conditioning","weekly-workouts"],"emphasis":"equal"},{"id":"merge-review-exercises-volume","widgets":["exercise-watchlist","muscle-volume-bars"],"emphasis":"equal"},{"id":"merge-review-effort-distribution","widgets":["effort-profile","muscle-distribution"],"emphasis":"equal"},{"id":"merge-review-measurements-totals","widgets":["body-measurements","core-overview"],"emphasis":"equal"}]}]);
function reviewPresetPlan(value,{archive={}}={}){
 const before=presets(value);
 if(before.reviewPresetsVersion===1)throw Error('Widget review is already set up on this device. Removed widgets stay removed.');
 const blocked=modules.filter(w=>reviewPresets.some(p=>p.modules.includes(w.id))&&archive[w.id]);
 if(blocked.length)throw Error('Restore these archived widgets before setup: '+blocked.map(w=>w.libraryName||w.name).join(', ')+'.');
 const d=copy(before),changes=[];
 for(const review of reviewPresets){
  const matches=d.presets.filter(p=>p.name.toLocaleLowerCase()===review.name.toLocaleLowerCase());
  if(matches.length>1)throw Error('More than one preset is named '+review.name+'. Rename the extra copy before setup.');
  const existing=matches[0];let id=existing?.id||review.key,n=2;
  if(!existing)while(d.presets.some(p=>p.id===id))id=review.key+'-'+n++;
  let item=existing||{id,name:review.name,...snapshot({version:1,modules:[],days:7})};
  const previous=copy(item);
  for(const widget of review.modules)if(!item.modules.includes(widget))item={...item,modules:moduleOrder([...item.modules.filter(id=>!starterIds.includes(widget)||!starterIds.includes(id)),widget])};
  for(const group of review.mergedWidgets){
   const match=item.mergedWidgets.find(g=>group.widgets.every(w=>g.widgets.includes(w)));
   if(match)continue;
   if(item.mergedWidgets.some(g=>g.widgets.some(w=>group.widgets.includes(w))))throw Error('Unmerge the conflicting cards in '+review.name+' before setup. Your existing merges have been kept.');
   let mergeId=group.id,n=2;while(item.mergedWidgets.some(g=>g.id===mergeId))mergeId=group.id+'-'+n++;
   item=mergeLayout(item,group.widgets,mergeId);
  }
  if(existing)d.presets[d.presets.indexOf(existing)]=item;else d.presets.push(item);
  changes.push({id,name:item.name,created:!existing,added:item.modules.filter(id=>!previous.modules.includes(id)),removed:previous.modules.filter(id=>!item.modules.includes(id)),modules:[...item.modules],mergedWidgets:copy(item.mergedWidgets)});
 }
 // Align the active snapshot before normalization, which otherwise restores the old active layout.
 const first=d.presets.find(p=>p.id===changes[0].id);
 return {before,changes,dashboard:presets({...d,...snapshot(first),activePresetId:first.id,reviewPresetsVersion:1})};
}
// Bulk edits are pure and atomic; callers review the result before one preference write.
function bulkPresets(value,ids,operation,{widgets:chosen=[],replacement='',archive={}}={}){
 const before=presets(value),selected=new Set(ids);
 if(!Array.isArray(ids)||!ids.length||selected.size!==ids.length||ids.some(id=>!before.presets.some(p=>p.id===id)))throw Error('The selected presets changed. Select them again.');
 if(!['delete','add','remove'].includes(operation))throw Error('Choose a supported preset action.');
 const changes=[];let items,activeId=before.activePresetId;
 if(operation==='delete'){
  items=before.presets.filter(p=>!selected.has(p.id));if(!items.length)throw Error('Keep at least one dashboard preset.');
  if(selected.has(activeId)){if(!items.some(p=>p.id===replacement))throw Error('Choose the dashboard to switch to.');activeId=replacement;}
  for(const p of before.presets.filter(p=>selected.has(p.id)))changes.push({id:p.id,name:p.name,deleted:true,added:[],removed:[...p.modules],unmerged:p.mergedWidgets.length});
 }else{
  if(!Array.isArray(chosen)||!chosen.length||new Set(chosen).size!==chosen.length||chosen.some(id=>!modules.some(w=>w.id===id)))throw Error('Choose available widgets.');
  if(operation==='add'&&chosen.some(id=>archive[id]))throw Error('Restore archived widgets before adding them.');
  if(operation==='add'&&starterIds.every(id=>chosen.includes(id)))throw Error('Choose either Start workout or Start pill.');
  items=before.presets.map(p=>{
   if(!selected.has(p.id))return p;
   let ids=[...p.modules];if(operation==='remove')ids=ids.filter(id=>!chosen.includes(id));else for(const id of [...chosen].reverse())if(!ids.includes(id))ids=withWidget(ids,id);
   const next={...p,...snapshot({...p,modules:ids})},added=next.modules.filter(id=>!p.modules.includes(id)),removed=p.modules.filter(id=>!next.modules.includes(id));
   changes.push({id:p.id,name:p.name,added,removed,unmerged:p.mergedWidgets.length-next.mergedWidgets.length,deleted:false});return next;
  });
 }
 const active=items.find(p=>p.id===activeId),dashboard=presets({...before,...snapshot(active),presets:items,activePresetId:activeId});
 return {dashboard,changes,affected:changes.filter(c=>c.deleted||c.added.length||c.removed.length||c.unmerged).length};
}
// Library collections describe the capability people browse; provider ownership still controls availability.
const libraryGroups=Object.freeze([
 {id:'all',name:'All widgets'},
 {id:'essentials',name:'Essentials',icon:'plus',summary:'Different ways to start your workout.'},
 {id:'templates',name:'Templates',icon:'folder',summary:'Saved workouts and weekly plans.'},
 {id:'coreGoals',name:'Goals',icon:'trophy',summary:'Targets, commitments and goal progress.'},
 {id:'activity',name:'Activity',icon:'calendar',summary:'Completed workouts, training time and consistency.'},
 {id:'training-insights',name:'Training insights',icon:'bars',summary:'Performance, records, muscle volume and effort.'},
 {id:'health',name:'Health',icon:'heart',summary:'Nutrition, bodyweight and body measurements.'},
 {id:'anatomy',name:'Anatomy',icon:'muscle',summary:'Explore muscles, logged sets and recent muscle work.'},
 {id:'advanced',name:'Advanced Analytics',icon:'bars',summary:'Detailed training analysis.'},
 {id:'programming',name:'Programming',icon:'calendar',summary:'Structured programmes and upcoming sessions.'}
].map(Object.freeze));
const groupMembers=Object.freeze({
 essentials:['start-workout','start-workout-pill'],
 templates:['training-week','template-chooser','profile-template','profile-week'],
 coreGoals:['weekly-target','muscle-targets','goal-progress','profile-goals'],
 health:['macros','bodyweight-trend','body-measurements','training-checkin'],
 anatomy:['muscle-visualiser','muscle-estimated-sets','muscle-recent-work'],
 activity:['conditioning','activity-calendar','weekly-workouts','monthly-workouts','core-overview','recent-history'],
 'training-insights':['exercise-watchlist','lift-progression','effort-profile','muscle-volume-bars','muscle-distribution'],
 programming:['training-block']
});
const libraryGroup=id=>Object.keys(groupMembers).find(key=>groupMembers[key].includes(id))||({analytics:'advanced',programming:'programming'}[modules.find(w=>w.id===id)?.feature]||'training-insights');
// Detail describes the widget, not the user's training experience or its provider.
const detailLevels=Object.freeze([{id:'all',name:'All detail levels'},{id:'simple',name:'Simple'},{id:'detailed',name:'Detailed'},{id:'advanced',name:'Advanced'}].map(Object.freeze));
const widgetDetails=Object.freeze({
 'weekly-target':'simple','exercise-watchlist':'detailed','muscle-targets':'detailed','conditioning':'simple','effort-profile':'advanced',
 'macros':'simple','bodyweight-trend':'simple','body-measurements':'detailed','training-checkin':'simple',
 'lift-progression':'detailed','goal-progress':'simple','activity-calendar':'simple','muscle-volume-bars':'detailed','muscle-distribution':'detailed',
 'weekly-workouts':'simple','monthly-workouts':'simple','core-overview':'simple','recent-history':'simple','profile-goals':'simple'
});
const hasDetail=group=>['activity','training-insights','advanced','health'].includes(group);
const widgetDetail=id=>hasDetail(libraryGroup(id))?(widgetDetails[id]||'simple'):null;
// Dashboard renderers are bundled independently of their source-page switches.
const available=module=>modules.some(m=>m.id===module?.id);
function navigation(saved={}){const keys=['dashboard','templates','programming','core-analytics','advanced-analytics','anatomy','muscleMapping','setups'];if(saved.navigationVersion===2)return {navigationVersion:2,coreDashboard:saved.coreDashboard!==false,hiddenWorkspaces:Array.isArray(saved.hiddenWorkspaces)?[...new Set(saved.hiddenWorkspaces.filter(k=>keys.includes(k)))]:[],workspaceStart:saved.workspaceStart==='goals'?(saved.coreDashboard!==false?'dashboard':'first'):keys.includes(saved.workspaceStart)||saved.workspaceStart==='first'?saved.workspaceStart:'first'};const legacy=Object.keys(saved).length>0,wasDashboard=saved.homeLayout==='dashboard';return {navigationVersion:2,coreDashboard:!legacy||wasDashboard,hiddenWorkspaces:wasDashboard?keys.filter(k=>k!=='dashboard'&&k!=='setups'):[],workspaceStart:!legacy||wasDashboard?'dashboard':'first'};}
const widgetSource=id=>modules.find(m=>m.id===id)?.feature==='coreAnalytics'?'basic':modules.find(m=>m.id===id)?.feature==='analytics'?'advanced':null;
const widgets=source=>modules.filter(m=>!m.legacy&&widgetSource(m.id)===source);
function widgetLayouts(value={}){return Object.fromEntries(['basic','advanced'].map(source=>[source,Array.isArray(value?.[source])?[...new Set(value[source].filter(id=>widgets(source).some(m=>m.id===id)))]:source==='basic'?['muscle-distribution','weekly-workouts','core-overview']:[]]));}
// Providers remain available even when their current widget collection is empty.
const catalogue=source=>modules.filter(m=>!m.legacy&&(m.feature||'workout')===source);
const sources=Object.freeze([{id:'workout',feature:null,name:'Core widgets'},{id:'coreGoals',feature:'coreGoals',name:'Goals'},{id:'coreAnalytics',feature:'coreAnalytics',name:'Basic Analytics'},{id:'analytics',feature:'analytics',name:'Advanced Analytics'},{id:'anatomy',feature:'anatomy',name:'3D muscle viewer'}].map(Object.freeze));
// Library offers are independent of source screens and existing placements.
const libraryDefaults=Object.freeze({adaptiveTemplates:true,coreDashboard:true,coreGoals:true,templates:true,coreAnalytics:true,analytics:false,programming:false,anatomy:true});
function libraryPreferences(value){return Object.fromEntries(Object.entries(libraryDefaults).map(([key,fallback])=>[key,typeof value?.[key]==='boolean'?value[key]:fallback]));}
const libraryOwner=module=>module.libraryFeature||module.feature;
const offered=(module,p={})=>available(module)&&(!libraryOwner(module)||libraryPreferences(p.dashboardLibrary)[libraryOwner(module)]!==false);
const librarySources=(p={})=>sources.filter(s=>!s.feature||libraryPreferences(p.dashboardLibrary)[s.feature]!==false);
const libraryCatalogue=(source,p={})=>(source==='all'?modules:catalogue(source)).filter(m=>!m.legacy&&offered(m,p));
window.WorkoutDashboard=Object.freeze({initialConfiguration,setupGoals,muscleFocuses,sizeNames,allowedSizes,sizeHeights,fitHeights,widgetSizes,widgetSize,sizedUnits,resizeDashboard,reviewPresets,reviewPresetPlan,bulkPresets,libraryGroups,libraryGroup,detailLevels,hasDetail,widgetDetail,needsConfiguration,needGoals,widgetUnits,reorderLayout,mergeLayout,unmergeLayout,compactWidgets,mergedWidgets,dashboardUnits,reorderDashboard,mergeDashboard,unmergeDashboard,withWidget,libraryDefaults,libraryPreferences,libraryOwner,offered,librarySources,libraryCatalogue,modules,deferredModules,retiredModules,startingChoices,widgets,widgetSource,widgetLayouts,defaults,normalize,presets,selectPreset,createPreset,renamePreset,deletePreset,presetCategories,presetCategory,starters,starterName,createStarterPreset,withStarterPresets,available,navigation,sources,catalogue});
})();
