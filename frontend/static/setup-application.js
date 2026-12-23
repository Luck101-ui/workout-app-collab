/* Account-scoped setup application. Only preferences and the display name change. */
(()=>{
'use strict';
const keys=['workout.settings','workout.analyticsBeta','workout.profile'];
const journal='workout.setup.transaction';
const tools=['rirEnabled','rpeEnabled','executionEnabled','coreAnalytics','advancedAnalytics','programming','anatomy'];
const levels=Object.freeze({simple:'Simple',some:'Basic',detailed:'Advanced'});
const levelControls=Object.freeze({
 exerciseSetups:'Setups',rirEnabled:'Reps in reserve (RIR)',rpeEnabled:'Perceived exertion (RPE)',
 executionEnabled:'Tempo and execution',advancedAnalytics:'Advanced Analytics',programming:'Programming'
});
function levelDefaults(level){
 if(!Object.hasOwn(levels,level))throw Error('Choose an app complexity level.');
 const effort=level!=='simple',advanced=level==='detailed';
 return {rirEnabled:effort,rpeEnabled:effort,executionEnabled:advanced,advancedAnalytics:effort,programming:advanced};
}
function savedLevel(settings){
 return [settings.appComplexity,settings.introSetup?.configuration?.detail,settings.introSetup?.familiarity].find(level=>Object.hasOwn(levels,level));
}
let lastSettings,enabled=false;
function exerciseSetupsEnabled(){
 const raw=localStorage.getItem('workout.settings');
 if(raw!==lastSettings){
  try{enabled=savedLevel(JSON.parse(raw)||{})==='detailed';}catch{enabled=false;}
  lastSettings=raw;
 }
 return enabled;
}
function levelChanges(level,current){
 const changes=Object.entries(levelDefaults(level)).filter(([key,on])=>current[key]!==on);
 if((savedLevel(current)==='detailed')!==(level==='detailed'))changes.push(['exerciseSetups',level==='detailed']);
 return changes;
}
function applyLevel(level,storage=localStorage){
 const defaults=levelDefaults(level);
 recover(storage);
 const settings=parse(storage,'workout.settings',{});
 const {advancedAnalytics,...tracking}=defaults;
 const updated={...settings,...tracking,appComplexity:level,
  advancedSetMeasures:tracking.executionEnabled,tempoEnabled:tracking.executionEnabled};
 commit(storage,{'workout.settings':updated,'workout.analyticsBeta':advancedAnalytics});
}
function parse(storage,key,fallback){try{return JSON.parse(storage.getItem(key))??fallback;}catch{return fallback;}}
function recover(storage=localStorage){
 const before=parse(storage,journal,null);if(!before)return;
 if(!keys.every(k=>Object.hasOwn(before,k)&&(before[k]===null||typeof before[k]==='string')))throw Error('Setup recovery needs attention. Please keep this browser’s data.');
 for(const k of keys)before[k]===null?storage.removeItem(k):storage.setItem(k,before[k]);
 storage.removeItem(journal);
}
function plan(d,r,learning=[]){
 const name=String(d.name||'').trim().slice(0,50);
 if(!name)throw Error('Please enter a display name.');
 // Keep completed Axo plans readable; new onboarding offers Midnight instead.
 if(!['graphite','performance','midnight','axo'].includes(r.theme)||!['light','dark'].includes(r.scheme))throw Error('Choose a valid appearance.');
 if(!['metric','imperial'].includes(r.unitSystem))throw Error('Choose valid measurement units.');
 if(!['guided','occasional','minimal'].includes(d.support))throw Error('Choose your preferred guidance.');
 if(!tools.every(k=>typeof r[k]==='boolean'))throw Error('Review the starting tools before applying.');
 const selected=window.WorkoutDashboard.startingChoices.find(c=>c.id===d.dashboardChoice);
 if(d.dashboardChoice&&!selected)throw Error('Choose an available starting dashboard.');
 const modules=selected?['start-workout',selected.id]:Array.isArray(r.dashboard?.modules)?r.dashboard.modules.filter(id=>!window.WorkoutDashboard.retiredModules.includes(id)):r.dashboard?.modules;
 if(!Array.isArray(modules)||modules.some(id=>!window.WorkoutDashboard.modules.some(m=>m.id===id&&!m.legacy)))throw Error('Review the dashboard before applying.');
 return {version:2,...(d.needsConfig||d.configuration?{configuration:window.WorkoutDashboard.needsConfiguration(d.configuration||{...d,detail:d.familiarity}).needs}:{}),name,theme:r.theme,scheme:r.scheme,unitSystem:r.unitSystem,flourishLevel:r.theme==='axo'?'minimal':'none',tools:Object.fromEntries(tools.map(k=>[k,r[k]])),modules:[...new Set(modules)],...(selected?{dashboardChoice:selected.id}:{}),dashboardMode:selected?'replace':['keep','add','replace'].includes(d.dashboardMode)?d.dashboardMode:'add',experience:['new','developing','returning','experienced','unspecified'].includes(d.experience)?d.experience:'unspecified',familiarity:['simple','some','detailed'].includes(d.familiarity)?d.familiarity:'simple',support:d.support,goals:(r.configuration?.setupModel===3?r.configuration.selectedGoals.map(id=>window.WorkoutDashboard.setupGoals.find(g=>g[0]===id)[1]):d.configuration?.setupModel===3?d.configuration.selectedGoals.map(id=>window.WorkoutDashboard.setupGoals.find(g=>g[0]===id)[1]):d.needsConfig||d.configuration?[window.WorkoutDashboard.needsConfiguration(d.configuration||d).needs.primary,window.WorkoutDashboard.needsConfiguration(d.configuration||d).needs.secondary].filter(Boolean).map(id=>window.WorkoutDashboard.needGoals.find(g=>g.id===id).name):d.goals||[]).filter(x=>typeof x==='string').slice(0,8),learning:learning.filter(x=>typeof x==='string').slice(0,10)};
}
function validate(p){
 if(p?.version!==2)throw Error('This setup version is not supported.');
 return plan({...p,dashboardMode:p.dashboardMode},{...p,...p.tools,dashboard:{modules:p.modules}},p.learning||[]);
}
function prepare(raw,current={},profile={}){
 const p=validate(raw),D=window.WorkoutDashboard;
 const analyticsArchive={...current.analyticsArchive};
 // An explicit widget choice restores that widget only; automatic legacy plans
 // continue respecting the archive. Other archived widgets are untouched.
 if(p.dashboardChoice)delete analyticsArchive[p.dashboardChoice];
 if(p.configuration?.setupModel===3)for(const id of p.modules)delete analyticsArchive[id];
 const existing=D.normalize(current.dashboard),suggested=p.modules.filter(id=>!analyticsArchive[id]);
 const modules=p.dashboardMode==='keep'?existing.modules:p.dashboardMode==='replace'?suggested:[...new Set([...existing.modules,...suggested])];
 const layouts=D.widgetLayouts(current.analyticsWidgets);
 if(p.dashboardMode!=='keep')for(const source of ['basic','advanced'])layouts[source]=[...new Set([...layouts[source],...suggested.filter(id=>D.widgetSource(id)===source)])];
 const settings={...current,appComplexity:p.familiarity,...p.tools,advancedSetMeasures:p.tools.executionEnabled,tempoEnabled:p.tools.executionEnabled,...(p.dashboardChoice?{startTab:'start'}:{}),theme:p.theme,scheme:p.scheme,accent:p.theme==='axo'?'#a97ca6':'#8e9eaa',flourishLevel:p.flourishLevel,unitSystem:p.unitSystem,templates:true,coreDashboard:true,navigationVersion:2,workspaceStart:'dashboard',hiddenWorkspaces:(current.hiddenWorkspaces||[]).filter(k=>k!=='dashboard'),dashboard:{...existing,modules},analyticsArchive,analyticsWidgets:layouts,introSetup:{...p,dismissed:false,appliedAt:new Date().toISOString()}};
 // The analytics switch has a legacy storage key which its consumers still read.
 delete settings.advancedAnalytics;
 if(p.configuration){const config=D.needsConfiguration(p.configuration);if(p.configuration.setupModel===3){config.modules=p.modules;settings.coreGoals=config.modules.includes('bodyweight-trend')?true:current.coreGoals;settings.hiddenWorkspaces=settings.hiddenWorkspaces.filter(k=>!({anatomy:p.tools.anatomy,'core-analytics':p.tools.coreAnalytics,'advanced-analytics':p.tools.advancedAnalytics,programming:p.tools.programming,templates:true})[k]);}let dashboard=D.presets(current.dashboard);const make=(layout,label)=>{let id='setup-'+Date.now().toString(36),n=0;while(dashboard.presets.some(x=>x.id===id))id='setup-'+Date.now().toString(36)+'-'+(++n);let name=label.slice(0,60),suffix=1;while(dashboard.presets.some(x=>x.name.toLocaleLowerCase()===name.toLocaleLowerCase()))name=label.slice(0,54)+' ('+(++suffix)+')';dashboard=D.createPreset(dashboard,name,id,false);const visible=layout.modules.filter(id=>!analyticsArchive[id]);dashboard=D.presets({...dashboard,...layout,modules:visible,mergedWidgets:layout.mergedWidgets.filter(g=>g.widgets.every(id=>visible.includes(id)))});return id;};const homeId=make(config,config.name);if(config.review)make(config.review,'Training review');dashboard=D.selectPreset(dashboard,homeId);settings.dashboard=dashboard;settings.introSetup.configuration=config.needs;settings.introSetup.modules=dashboard.modules;settings.adaptiveTemplates=config.needs.structure==='adaptive'?true:settings.adaptiveTemplates;}
 return {settings,advanced:p.tools.advancedAnalytics,profile:{...profile,name:p.name},skipped:p.modules.filter(id=>analyticsArchive[id])};
}
function apply(p,current,storage=localStorage){
 recover(storage);
 const result=prepare(p,current,parse(storage,'workout.profile',{}));
 commit(storage,{[keys[0]]:result.settings,[keys[1]]:result.advanced,[keys[2]]:result.profile});
 return result;
}
function commit(storage,changes){
 const before=Object.fromEntries(keys.map(k=>[k,storage.getItem(k)]));
 storage.setItem(journal,JSON.stringify(before));
 try{
  for(const [key,value] of Object.entries(changes))storage.setItem(key,JSON.stringify(value));
  storage.removeItem(journal);
 }catch(e){
  try{recover(storage);}catch{throw Error('Setup could not finish saving. Keep this browser’s data and reopen the app to restore your previous settings.');}
  throw Error('Setup could not be saved. Your previous settings were restored. Free some device storage and try again.');
 }
}
window.WorkoutSetupApplication={plan,prepare,apply,recover,levels,savedLevel,exerciseSetupsEnabled,levelControls,levelDefaults,levelChanges,applyLevel};
})();
