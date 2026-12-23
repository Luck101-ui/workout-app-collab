const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/dashboard.js','utf8'),ctx);const D=ctx.window.WorkoutDashboard,plain=x=>JSON.parse(JSON.stringify(x));
function shells(){let d=D.withStarterPresets(null);for(const [i,p] of D.reviewPresets.entries())d=D.createPreset(d,p.name,'phone-'+i,false);d=D.selectPreset(d,'phone-0');d.modules=['next-session','training-block','training-week','start-workout','template-chooser'];d.days=30;d.widgetSettings={chosen:{exerciseId:'qa-exercise',days:90}};return D.selectPreset(D.presets(d),'phone-6');}
test('seven layouts cover every Dashboard choice and all ten mergeable widgets in five pairs',()=>{
 const r=D.reviewPresetPlan(null),d=r.dashboard;assert.equal(r.changes.length,7);assert(r.changes.every(p=>p.created));assert.equal(d.presets.length,8);assert.equal(d.activePresetId,r.changes[0].id);assert.equal(d.reviewPresetsVersion,1);
 assert.deepEqual([...new Set(r.changes.flatMap(p=>p.modules))].sort(),plain(D.modules.map(w=>w.id).sort()));
 const pairs=r.changes.at(-1).mergedWidgets;assert.equal(pairs.length,5);assert.deepEqual(plain(pairs.flatMap(g=>g.widgets).sort()),plain(D.compactWidgets.slice().sort()));
 for(const [i,p] of r.changes.entries())assert.deepEqual(plain(p.modules),plain(D.reviewPresets[i].modules));
});
test('partial phone setup reuses all seven IDs, preserving order, settings and unrelated layouts',()=>{
 const d=shells(),original=JSON.stringify(d),r=D.reviewPresetPlan(d);assert.equal(JSON.stringify(d),original);assert(r.changes.every(p=>!p.created));assert.equal(r.dashboard.presets.length,d.presets.length);
 for(const p of d.presets){const n=r.dashboard.presets.find(x=>x.id===p.id);assert(n);if(!p.id.startsWith('phone-'))assert.deepEqual(plain(n),plain(p));else{assert.deepEqual(plain(n.widgetSettings),plain(p.widgetSettings));assert.equal(n.days,p.days);}}
 assert.deepEqual(plain(r.dashboard.modules),plain(d.presets.find(p=>p.id==='phone-0').modules));assert.equal(r.dashboard.activePresetId,'phone-0');
});
test('completion survives normalization, switching, removals, empty presets, deletions and startup',()=>{
 let d=D.reviewPresetPlan(shells()).dashboard;d=D.bulkPresets(d,['phone-0'],'remove',{widgets:d.modules}).dashboard;assert.equal(d.modules.length,0);d=D.selectPreset(d,'phone-6');d=D.deletePreset(d,'phone-0');d=D.withStarterPresets(D.normalize(plain(d)));assert.equal(d.reviewPresetsVersion,1);assert.throws(()=>D.reviewPresetPlan(d),/already set up/);assert(!d.presets.some(p=>p.id==='phone-0'));
});
test('ambiguous names, archived widgets and incompatible merges fail without input mutation',()=>{
 for(const kind of ['names','archive','merge']){const d=shells();let options={};if(kind==='names')d.presets.push({...plain(d.presets.find(p=>p.id==='phone-0')),id:'duplicate'});if(kind==='archive')options.archive={'macros':{}};if(kind==='merge'){d.modules=['lift-progression','conditioning'];d.mergedWidgets=[{id:'merge-custom',widgets:d.modules,emphasis:'equal'}];}const before=JSON.stringify(d);assert.throws(()=>D.reviewPresetPlan(d,options),kind==='names'?/More than one/:kind==='archive'?/archived/:/conflicting/);assert.equal(JSON.stringify(d),before);}
});
test('existing matching pairs and extras are kept; new IDs avoid collisions',()=>{
 let d=shells();d.modules=['bodyweight-trend','lift-progression','macros'];d.mergedWidgets=[{id:'merge-my-pair',widgets:['bodyweight-trend','lift-progression'],emphasis:'equal'}];const r=D.reviewPresetPlan(d),merge=r.dashboard.presets.find(p=>p.id==='phone-6');assert(merge.modules.includes('macros'));assert.equal(merge.mergedWidgets.length,5);assert.equal(merge.mergedWidgets[0].id,'merge-my-pair');
 d=D.createPreset(null,'Personal layout',D.reviewPresets[0].key,false);const p=D.reviewPresetPlan(d);assert.equal(p.changes[0].id,D.reviewPresets[0].key+'-2');assert.equal(p.dashboard.presets.find(x=>x.id===D.reviewPresets[0].key).name,'Personal layout');
});
test('replacing the alternate Start control is explicitly reported',()=>{
 let d=shells();d=D.selectPreset(d,'phone-0');d.modules=['start-workout-pill'];const r=D.reviewPresetPlan(d);assert.deepEqual(plain(r.changes[0].removed),['start-workout-pill']);assert(r.dashboard.modules.includes('start-workout'));assert(!r.dashboard.modules.includes('start-workout-pill'));
});
