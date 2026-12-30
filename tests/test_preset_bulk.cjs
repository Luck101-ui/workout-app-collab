const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/dashboard.js','utf8'),ctx);const D=ctx.window.WorkoutDashboard,plain=x=>JSON.parse(JSON.stringify(x));
function fixture(){let d=D.withStarterPresets(null);d=D.selectPreset(d,'starter-strength-weight-loss');d.widgetSettings['lift-progression'].exerciseId='chosen-exercise';return D.presets(d);}
test('bulk additions preserve unrelated presets and each selected preset’s settings and order',()=>{
 const d=fixture(),before=JSON.stringify(d),ids=['starter-strength-weight-loss','starter-beginner'],r=D.bulkPresets(d,ids,'add',{widgets:['start-workout','effort-profile']});
 assert.equal(JSON.stringify(d),before);assert.equal(r.affected,2);assert.equal(r.dashboard.activePresetId,d.activePresetId);
 assert(r.dashboard.modules.includes('start-workout'));assert(!r.dashboard.modules.includes('start-workout-pill'));assert.equal(r.dashboard.widgetSettings['lift-progression'].exerciseId,'chosen-exercise');
 for(const p of d.presets){const n=r.dashboard.presets.find(x=>x.id===p.id);if(!ids.includes(p.id))assert.deepEqual(plain(n),plain(p));else{assert.deepEqual(plain(n.widgetSettings),plain(p.widgetSettings));assert.equal(n.name,p.name);assert.equal(n.starterId,p.starterId);}}
 assert.deepEqual(plain(r.dashboard.mergedWidgets),plain(d.mergedWidgets));assert.equal(D.bulkPresets(r.dashboard,ids,'add',{widgets:['start-workout','effort-profile']}).affected,0);
});
test('bulk removal dissolves affected merges, retains the other member and preserves stored settings',()=>{
 const d=fixture(),r=D.bulkPresets(d,['starter-strength-weight-loss'],'remove',{widgets:['bodyweight-trend']});assert.equal(r.affected,1);assert.equal(r.dashboard.mergedWidgets.length,0);assert(r.dashboard.modules.includes('lift-progression'));assert(!r.dashboard.modules.includes('bodyweight-trend'));assert.deepEqual(plain(r.dashboard.widgetSettings),plain(d.widgetSettings));
});
test('bulk deletion requires a surviving active replacement and protects the final preset',()=>{
 const d=fixture(),before=JSON.stringify(d);assert.throws(()=>D.bulkPresets(d,[d.activePresetId],'delete'),/switch/);assert.throws(()=>D.bulkPresets(d,d.presets.map(p=>p.id),'delete'),/at least one/);
 const r=D.bulkPresets(d,[d.activePresetId,'starter-beginner'],'delete',{replacement:'starter-strength'});assert.equal(r.dashboard.activePresetId,'starter-strength');assert.equal(r.dashboard.presets.length,d.presets.length-2);assert.deepEqual(plain(r.dashboard.modules),plain(d.presets.find(p=>p.id==='starter-strength').modules));assert.equal(JSON.stringify(d),before);
});
test('invalid and archived additions fail without modifying input',()=>{
 const d=fixture(),before=JSON.stringify(d);for(const ids of [[],['missing'],['default','default']])assert.throws(()=>D.bulkPresets(d,ids,'add',{widgets:['macros']}));
 for(const widgets of [[],['unknown'],['macros','macros'],['start-workout','start-workout-pill']])assert.throws(()=>D.bulkPresets(d,['default'],'add',{widgets}));
 assert.throws(()=>D.bulkPresets(d,['default'],'add',{widgets:['muscle-distribution'],archive:{'muscle-distribution':{}}}),/archived/);assert.equal(JSON.stringify(d),before);
});
test('removing a missing widget is a no-op and removing all widgets keeps the named preset',()=>{
 const d=fixture();assert.equal(D.bulkPresets(d,['starter-strength'],'remove',{widgets:['macros']}).affected,0);
 const p=d.presets.find(p=>p.id===d.activePresetId),r=D.bulkPresets(d,[p.id],'remove',{widgets:p.modules});assert.equal(r.dashboard.modules.length,0);assert.equal(r.dashboard.presets.length,d.presets.length);assert.equal(r.dashboard.activePresetId,p.id);
});
test('discovery groups cover all dashboard widgets and retain provider independence',()=>{
 assert.deepEqual(plain(D.libraryGroups.map(g=>g.name)),['All widgets','Essentials','Templates','Goals','Activity','Training insights','Health','Anatomy','Advanced Analytics','Programming']);const counts={};for(const w of D.modules){const group=D.libraryGroup(w.id);assert(D.libraryGroups.some(g=>g.id===group));counts[group]=(counts[group]||0)+1;}
 assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),D.modules.length);
 assert.equal(D.libraryGroup('profile-week'),'templates');assert.equal(D.libraryGroup('profile-goals'),'coreGoals');assert.equal(D.libraryGroup('core-overview'),'activity');assert.equal(D.libraryGroup('exercise-watchlist'),'training-insights');
 const p={dashboardLibrary:{coreAnalytics:false}};assert(!D.libraryCatalogue('all',p).some(w=>w.id==='core-overview'));assert(D.libraryCatalogue('all',p).some(w=>w.id==='exercise-watchlist'));
});
