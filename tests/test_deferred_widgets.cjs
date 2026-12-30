const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/dashboard.js','utf8'),ctx);const D=ctx.window.WorkoutDashboard,plain=x=>JSON.parse(JSON.stringify(x));
const legacy=()=>({version:1,modules:['training-week','training-block','start-workout'],days:30,activePresetId:'main',reviewPresetsVersion:1,widgetSettings:{'training-block':{reviewDate:'2027-01-04'},other:{keep:true}},presets:[{id:'main',name:'Main',modules:['training-block']},{id:'only',name:'Only',modules:['training-block'],widgetSettings:{'training-block':{reviewDate:'2027-02-01'}}},{id:'removed',name:'Removed',modules:['weekly-target'],widgetSettings:{'training-block':{reviewDate:'2027-03-01'}}}]});
test('deferred definition and renderer identity are retained but plugin switches cannot offer it',()=>{
 const block=D.deferredModules.find(w=>w.id==='training-block');assert.equal(block.feature,'programming');assert.equal(block.source,'Programming');assert.equal(block.availability,'deferred');assert(!D.retiredModules.includes(block.id));assert(!D.modules.some(w=>w.id===block.id));
 for(const enabled of [false,true]){const p={programming:enabled,dashboardLibrary:{programming:enabled}};assert(!D.available(block,p));assert(!D.offered(block,p));for(const source of ['all','workout','programming'])assert(!D.libraryCatalogue(source,p).some(w=>w.id===block.id));}
 assert(D.starters.every(p=>!p.modules.includes(block.id)));assert(D.reviewPresets.every(p=>!p.modules.includes(block.id)));
 for(const g of D.needGoals)assert(!D.needsConfiguration({primary:g.id,detail:'detailed'}).review.modules.includes(block.id));
 assert.deepEqual(plain(D.withWidget(['training-week'],block.id)),['training-week']);assert.throws(()=>D.bulkPresets(legacy(),['main'],'add',{widgets:[block.id]}),/available/);
});
test('active and inactive placements become dormant without losing settings or mutating input',()=>{
 const input=legacy(),before=JSON.stringify(input),d=D.presets(input);assert.equal(JSON.stringify(input),before);assert.deepEqual(plain(d.modules),['training-week','start-workout']);assert.deepEqual(plain(d.deferredWidgets),[{id:'training-block',index:1}]);assert.deepEqual(plain(d.widgetSettings),input.widgetSettings);assert.equal(d.reviewPresetsVersion,1);
 const only=d.presets.find(p=>p.id==='only');assert.deepEqual(plain(only.modules),[]);assert.deepEqual(plain(only.deferredWidgets),[{id:'training-block',index:0}]);assert.equal(only.widgetSettings['training-block'].reviewDate,'2027-02-01');assert(!d.presets.find(p=>p.id==='removed').deferredWidgets);
 assert.deepEqual(plain(D.presets(d)),plain(d));assert.deepEqual(plain(D.dashboardUnits(input).map(w=>w.id)),['training-week','start-workout']);
});
test('dormant placement survives edit, switch, duplication, bulk edits and serialized restore',()=>{
 let d=D.presets(legacy());d=D.reorderDashboard(d,['start-workout','training-week']);d.widgetSettings['weekly-target']={target:3};
 // A retired widget keeps its settings but must not be offered for new placements.
 assert.throws(()=>D.bulkPresets(d,['main'],'add',{widgets:['weekly-target']}),/available/);
 d=D.bulkPresets(d,['main'],'add',{widgets:['weekly-workouts']}).dashboard;d=D.selectPreset(d,'only');assert.deepEqual(plain(d.modules),[]);d=D.selectPreset(d,'main');d=D.createPreset(d,'Copy','copy');d=D.renamePreset(d,'copy','Renamed copy');d=D.withStarterPresets(D.presets(plain(d)));
 assert.equal(d.activePresetId,'copy');assert.deepEqual(plain(d.deferredWidgets),[{id:'training-block',index:1}]);assert.equal(d.widgetSettings['training-block'].reviewDate,'2027-01-04');assert.equal(d.widgetSettings['weekly-target'].target,3);assert.deepEqual(plain(d.modules),['weekly-workouts','start-workout','training-week']);assert.equal(d.reviewPresetsVersion,1);
});
test('invalid dormant metadata is rejected, repeated identities are deduplicated and empty layouts stay empty',()=>{
 const value={version:1,modules:['training-block','training-block'],deferredWidgets:[null,{id:'missing',index:0},{id:'training-block',index:-1},{id:'training-block',index:'1'}]};const d=D.presets(value);assert.deepEqual(plain(d.modules),[]);assert.deepEqual(plain(d.deferredWidgets),[{id:'training-block',index:0}]);assert.deepEqual(plain(D.presets(d)),plain(d));
});
