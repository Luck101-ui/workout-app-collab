const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');const ctx={window:{}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/dashboard.js','utf8'),ctx);const D=ctx.window.WorkoutDashboard,copy=v=>JSON.parse(JSON.stringify(v));
assert.deepEqual(copy(D.normalize(null)),{version:1,modules:['start-workout'],days:7});assert.deepEqual(copy(D.normalize({version:1,modules:['missing','core-overview','core-overview','start-workout'],days:30})),{version:1,modules:['core-overview','start-workout'],days:30});assert.deepEqual(copy(D.normalize({version:1,modules:[],days:999})),{version:1,modules:[],days:7});assert.deepEqual(copy(D.normalize({version:2,modules:[]})),copy(D.defaults()));assert(D.available(D.modules.find(m=>m.id==='core-overview'),{coreAnalytics:false}));for(const module of D.modules)assert(D.available(module,{coreAnalytics:false,advancedAnalytics:false}));assert(!D.available({id:'missing'}));assert(!D.available(null));assert(D.available(D.modules.find(m=>m.id==='start-workout'),{}));console.log('PASS dashboard defaults, versioned normalization, duplicate/unknown modules, intentional empty state and plugin-independent widget availability.');

assert.equal(D.navigation({}).coreDashboard,true);
assert.equal(D.navigation({homeLayout:'tabs'}).coreDashboard,false);
assert.deepEqual(copy(D.navigation({homeLayout:'dashboard'}).hiddenWorkspaces),['templates','programming','core-analytics','advanced-analytics','anatomy','muscleMapping']);
assert.deepEqual(copy(D.navigation({navigationVersion:2,hiddenWorkspaces:['setups'],workspaceStart:'setups'}).hiddenWorkspaces),['setups']);
assert.deepEqual(copy(D.navigation({navigationVersion:2,coreDashboard:false,hiddenWorkspaces:['templates','templates','bad'],workspaceStart:'bad'})),{navigationVersion:2,coreDashboard:false,hiddenWorkspaces:['templates'],workspaceStart:'first'});
console.log('PASS new preferences and legacy navigation migration, selected screens and malformed preference recovery.');

assert.deepEqual(copy(D.widgetLayouts({basic:[],advanced:['weekly-workouts','exercise-reps','exercise-reps','bad']})),{basic:[],advanced:[]});assert.equal(D.widgets('basic').length,6);assert.equal(D.widgets('advanced').length,0);assert.equal(D.normalize({version:1,modules:['exercise-charts','muscle-distribution'],days:30}).modules.length,1);console.log('PASS widget ownership, empty layouts, deduplication and retired standalone widget filtering.');

const old={version:1,modules:['start-workout',...D.retiredModules.filter(id=>id!=='health-calendar'),'core-overview'],days:30,activePresetId:'a',widgetSettings:{advanced:{exercise:'saved',range:90}},presets:[{id:'a',name:'A',modules:[...D.retiredModules.filter(id=>id!=='health-calendar'),'start-workout']},{id:'b',name:'B',modules:[...D.retiredModules.filter(id=>id!=='health-calendar'),'weekly-workouts']}]},before=JSON.stringify(old),clean=D.presets(old);
assert.deepEqual(copy(clean.modules),['start-workout','core-overview']);assert.deepEqual(copy(clean.presets[1].modules),['weekly-workouts']);assert.deepEqual(copy(clean.widgetSettings),old.widgetSettings);assert.equal(JSON.stringify(old),before);assert.equal(D.catalogue('analytics').length,0);assert(D.sources.some(s=>s.id==='analytics'));assert.equal(D.navigation({navigationVersion:2,workspaceStart:'advanced-analytics'}).workspaceStart,'advanced-analytics');assert.deepEqual(copy(D.widgetLayouts().advanced),[]);
console.log('PASS all retired widget IDs removed from active/inactive saved presets without data mutation; chart settings and Advanced Analytics provider/navigation retained.');

assert(D.retiredModules.includes('goal-progress'));assert(!D.catalogue('coreGoals').some(m=>m.id==='goal-progress'));assert(D.catalogue('coreGoals').some(m=>m.id==='lift-progression'));assert.equal(D.widgetSource('goal-progress'),null);

// Library visibility changes only offers, never navigation or saved placements.
const libraryPrefs={coreAnalytics:false,anatomy:false,templates:false,dashboardLibrary:{coreAnalytics:true,anatomy:false,templates:false,analytics:true}};
const libraryBefore=JSON.stringify(libraryPrefs);
assert(D.librarySources(libraryPrefs).some(s=>s.id==='coreAnalytics'));
assert(!D.librarySources(libraryPrefs).some(s=>s.id==='anatomy'));
assert(D.librarySources(libraryPrefs).some(s=>s.id==='analytics'));
assert(!D.librarySources().some(s=>s.id==='analytics'));
assert(!D.libraryCatalogue('workout',libraryPrefs).some(w=>w.id==='template-chooser'));
assert(D.catalogue('workout').some(w=>w.id==='template-chooser'));
assert.equal(D.libraryCatalogue('anatomy',libraryPrefs).length,0);
assert(D.available(D.modules.find(w=>w.id==='muscle-visualiser'),libraryPrefs));
assert.equal(JSON.stringify(libraryPrefs),libraryBefore);
assert.deepEqual(copy(D.libraryPreferences({analytics:'false',anatomy:0,programming:true,unknown:false})),{adaptiveTemplates:true,coreDashboard:true,coreGoals:true,templates:true,coreAnalytics:true,analytics:false,programming:true,anatomy:true});
console.log('PASS independent library defaults/filtering, malformed settings, hidden template offers and retained renderer availability.');

assert.deepEqual(copy(D.catalogue('workout').map(m=>m.id)),['exercise-watchlist','conditioning','body-measurements','effort-profile','macros','training-week','start-workout','start-workout-pill','template-chooser']);
const oldLayout={version:1,modules:['weekly-review','start-workout','recent-history','template-chooser'],activePresetId:'main',presets:[{id:'main',name:'Main',modules:['weekly-review','start-workout','recent-history','template-chooser']},{id:'other',name:'Other',modules:['recent-history','core-overview','weekly-review']}],widgetSettings:{basic:{days:90}}};
const oldBefore=JSON.stringify(oldLayout),cleaned=D.presets(oldLayout);
assert.deepEqual(copy(cleaned.modules),['start-workout','template-chooser']);assert.deepEqual(copy(cleaned.presets[1].modules),['core-overview']);assert.equal(cleaned.widgetSettings.basic.days,90);assert.equal(JSON.stringify(oldLayout),oldBefore);
assert(D.starters.every(s=>!s.modules.some(id=>['weekly-review','recent-history'].includes(id))));
console.log('PASS retired dashboard widgets excluded from library, defaults and every preset without mutating source settings.');

assert.deepEqual(copy(D.modules.filter(m=>m.size==='small').map(m=>m.id)),['macros','training-week','start-workout','core-overview']);
assert(D.modules.filter(m=>m.placement!=='header').every(m=>['small','medium','large'].includes(m.size)));
const sized=D.dashboardUnits({modules:['training-week','muscle-volume-bars','lift-progression'],mergedWidgets:[{id:'merge-size',widgets:['muscle-volume-bars','lift-progression'],emphasis:'equal'}]});
assert.deepEqual(copy(sized.map(m=>m.size)),['small','large','large']);
console.log('PASS every card has a supported size and merged groups always use large without storing size choices.');

// The retired calendar consolidates into the retained monthly widget on every saved layout.
assert(D.retiredModules.includes('health-calendar'));assert(!D.modules.some(m=>m.id==='health-calendar'));assert(!D.catalogue('coreGoals').some(m=>m.id==='health-calendar'));assert(D.libraryCatalogue('coreAnalytics').some(m=>m.id==='monthly-workouts'));
const legacyMonthly={version:1,modules:['training-week','health-calendar','lift-progression'],activePresetId:'main',widgetSettings:{'health-calendar':{month:'2026-11'},basic:{days:90}},presets:[{id:'main',name:'Main',modules:['training-week','health-calendar','lift-progression']},{id:'both',name:'Both',modules:['health-calendar','training-week','monthly-workouts','bodyweight-trend'],widgetSettings:{basic:{days:30}}},{id:'removed',name:'Removed',modules:['training-week']}]};
const legacyBefore=JSON.stringify(legacyMonthly),monthly=D.presets(legacyMonthly);
assert.deepEqual(copy(monthly.modules),['training-week','monthly-workouts','lift-progression']);assert.deepEqual(copy(monthly.presets.find(p=>p.id==='both').modules),['training-week','monthly-workouts','bodyweight-trend']);assert.deepEqual(copy(monthly.presets.find(p=>p.id==='removed').modules),['training-week']);assert.deepEqual(copy(monthly.widgetSettings),legacyMonthly.widgetSettings);assert.equal(JSON.stringify(legacyMonthly),legacyBefore);assert.deepEqual(copy(D.presets(monthly)),copy(monthly));assert.deepEqual(copy(D.createPreset(monthly,'Copy','copy').modules),copy(monthly.modules));
assert(D.starters.find(s=>s.id==='strength-health').modules.includes('monthly-workouts'));
console.log('PASS Training consistency retired; monthly replacements are ordered, deduplicated, non-mutating and preserved across presets/copies.');

// Retiring Next session preserves intentional empty layouts and saved settings for recovery.
const nextOnly={version:1,modules:['next-session'],days:30,reviewPresetsVersion:1,activePresetId:'only',widgetSettings:{'next-session':{source:'weekly',planId:'saved-plan'}},presets:[{id:'only',name:'Only',modules:['next-session']},{id:'other',name:'Other',modules:['training-week','next-session','start-workout-pill','template-chooser']}]};
const nextBefore=JSON.stringify(nextOnly),nextClean=D.presets(nextOnly);
assert(D.retiredModules.includes('next-session'));assert.deepEqual(copy(nextClean.modules),[]);assert.deepEqual(copy(nextClean.presets[1].modules),['training-week','start-workout-pill','template-chooser']);assert.deepEqual(copy(nextClean.widgetSettings),nextOnly.widgetSettings);assert.equal(nextClean.reviewPresetsVersion,1);assert.equal(JSON.stringify(nextOnly),nextBefore);assert.deepEqual(copy(D.presets(nextClean)),copy(nextClean));
assert(D.starters.every(p=>!p.modules.includes('next-session')));assert(D.reviewPresets.every(p=>!p.modules.includes('next-session')));
console.log('PASS Next session retirement preserves empty layouts, other controls, review completion and recoverable settings.');
