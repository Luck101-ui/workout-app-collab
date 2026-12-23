const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/dashboard.js','utf8'),ctx);const D=ctx.window.WorkoutDashboard,M=require('../static/focus-model.js'),plain=x=>JSON.parse(JSON.stringify(x));
test('four focus examples share the strength base and isolate all settings',()=>{
 const starters=D.starters.filter(s=>!s.needsStarter).slice(3);assert.deepEqual(plain(starters.map(s=>s.name)),['Strength','Strength + Hypertrophy','Strength + Fat loss','Strength + Health']);
 const extra=[[],['muscle-distribution'],['bodyweight-trend'],['monthly-workouts']];let d=D.withStarterPresets(null);
 starters.forEach((s,i)=>assert.deepEqual(plain(s.modules),['start-workout-pill','training-week','lift-progression',...extra[i]]));
 d=D.selectPreset(d,'starter-strength');d.widgetSettings['lift-progression'].exerciseId='another';d.widgetSettings['training-week']={day:2};
 d=D.selectPreset(d,'starter-strength-hypertrophy');assert.equal(d.widgetSettings['lift-progression'].exerciseId,'ex-bench-press-barbell');assert.equal(d.widgetSettings['training-week'],undefined);
 assert.equal(D.selectPreset(d,'starter-strength').widgetSettings['lift-progression'].exerciseId,'another');
});
test('upgrade installs only new family, preserves custom/removed starters and never resurrects deleted focus presets',()=>{
 const old={version:1,modules:[],activePresetId:'custom',presets:[{id:'custom',name:'Strength',version:1,modules:[]}],starterPresetsVersion:1,widgetSettings:{basic:{days:7}}};
 let d=D.withStarterPresets(old);assert.equal(d.activePresetId,'custom');assert.equal(d.presets.length,5);assert.deepEqual(plain(d.modules),[]);assert.equal(d.presets.find(p=>p.starterId==='strength').name,'Strength (2)');assert(!d.presets.some(p=>p.starterId==='beginner'));
 d=D.deletePreset(d,'starter-strength');assert.equal(D.withStarterPresets(d).presets.length,4);
});
test('due dates cross month/leap boundaries and exclude removed/future records',()=>{
 assert.equal(M.addDays('2028-02-28',1),'2028-02-29');assert.equal(M.validDate('2026-02-30'),false);
 const rows=[{date:'2026-11-30',weight_kg:80},{date:'2026-12-10',weight_kg:79,archived:true},{date:'2027-01-01',weight_kg:78}];assert.equal(M.nextLog(rows,7,'2026-12-15'),'2026-12-07');assert.equal(M.nextLog([],7,'2026-12-15'),'2026-12-15');
});
test('health combines workouts on a day, classifies cardio explicitly and excludes active, future and uncertain imports',()=>{
 const ex=(id,measurement,completed=true)=>({exercise_id:id,name:id,measurement,sets:[{type:'normal',completed}]}),session=(id,date,exercises,extra={})=>({id,status:'completed',started_at:date+'T12:00:00',exercises,...extra});
 const rows=[session('a','2026-12-01',[ex('bench','weight_reps')]),session('b','2026-12-01',[ex('run','distance_duration')]),session('c','2026-12-02',[ex('unknown','duration')]),session('d','2026-12-03',[ex('bench','weight_reps')],{status:'active'}),session('e','2026-12-04',[ex('run','distance_duration')],{import_source:{date_confirmed:false}}),session('future','2026-12-30',[ex('bench','weight_reps')])];
 const cal=M.healthCalendar(rows,[{id:'run',disciplines:['cardio']}],'2026-12',new Date('2026-12-15T12:00:00').getTime());assert.equal(cal.days[0].kind,'both');assert.equal(cal.days[0].sessions.length,2);assert.equal(cal.days[1].kind,'other');assert.equal(cal.trainingDays,2);assert.equal(cal.workouts,3);
});
