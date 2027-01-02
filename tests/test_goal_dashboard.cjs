const test=require('node:test'),assert=require('node:assert/strict'),D=require('../static/groups.js'),vm=require('node:vm'),fs=require('node:fs');
const create=(s,intent,extra={})=>D.apply(s,'goal-save',{kind:'direction',intent,exerciseId:intent==='strength'?'bench':null,title:'Goal '+intent,startDay:'2026-01-01',...extra});
test('directions have no numeric completion and round trip with existing goal backups',()=>{
 const s=D.initial();for(const intent of ['strength','muscle','fitness'])create(s,intent,{note:'Keep my plan',templateId:'plan'});
 for(const g of s.goals){assert.equal(g.target,null);assert.deepEqual(D.progress(g,{manual:10000},[]),{value:null,met:false,percent:null});}
 D.reconcile(s,[]);assert(s.participations.every(p=>!p.met&&p.value===null&&p.achievedAt===null));assert.equal(s.posts.length,0);
 assert.deepEqual(D.validateBackup({format:'workout-groups-backup',data:s}).goals,s.goals);
});
test('direction validation rejects missing exercises, unknown intent and group direction before mutation',()=>{
 const s=D.initial();for(const args of [{intent:'invalid'},{intent:'strength',exerciseId:''}]){const before=JSON.stringify(s);assert.throws(()=>create(s,'muscle',args));assert.equal(JSON.stringify(s),before);}
 const groupId=D.apply(s,'group-save',{title:'Gym',theme:'mountains',description:''}),before=JSON.stringify(s);assert.throws(()=>create(s,'fitness',{groupId}));assert.equal(JSON.stringify(s),before);
 create(s,'muscle');s.goals[0].target=100;assert.throws(()=>D.validateBackup({format:'workout-groups-backup',data:s}));
});
test('a direction can gain a real lift target without a new identity or lost planning context',()=>{
 const s=D.initial(),id=create(s,'strength',{note:'My note',priority:'primary',templateId:'upper'});
 D.apply(s,'goal-save',{id,kind:'weight',title:'Bench 100',target:100,exerciseId:'bench',minReps:5,startDay:'2026-01-01'});
 assert.equal(s.goals.length,1);assert.equal(s.goals[0].id,id);assert.equal(s.goals[0].note,'My note');assert.equal(s.goals[0].templateId,'upper');assert.equal(D.goalIntent(s.goals[0]),'strength');assert.equal(D.progress(s.goals[0],{},[]).percent,0);
});
test('dashboard focus refuses missing, archived and foreign goals without mutating records',()=>{
 const s=D.initial(),id=create(s,'fitness'),before=JSON.stringify(s);assert.equal(D.focusGoal(s,[],{id}).goal.id,id);assert.equal(D.focusGoal(s,[],{id:{bad:true}}),null);assert.equal(D.focusGoal(s,[],{id:'missing'}),null);assert.equal(JSON.stringify(s),before);
 D.apply(s,'goal-archive',{id});assert.equal(D.focusGoal(s,[],{id}),null);D.apply(s,'goal-archive',{id});assert.equal(D.focusGoal(s,[],{id}).goal.id,id);s.actorId='foreign';assert.equal(D.focusGoal(s,[],{id}),null);
});
test('each goal context chooses relevant existing widgets, including older numeric goals',()=>{
 assert.deepEqual(D.goalModules({kind:'direction',intent:'muscle'}),['start-workout','muscle-distribution','core-overview','template-chooser']);
 assert(!D.goalModules({kind:'workouts'}).includes('weekly-review'));assert(D.goalModules({kind:'direction',intent:'fitness'}).includes('monthly-workouts'));
 assert.deepEqual(D.goalModules({kind:'weight'}),D.goalModules({kind:'direction',intent:'strength'}));
});
test('focus and collapsed state are independent per preset and preserve saved layouts',()=>{
 const ctx={window:{}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/dashboard.js','utf8'),ctx);const B=ctx.window.WorkoutDashboard;
 let p=B.presets({version:1,modules:['core-overview'],widgetSettings:{goalFocus:{id:'bench',collapsed:true}}});p=B.createPreset(p,'Other','other');p.widgetSettings.goalFocus={id:'muscle',collapsed:false};p=B.selectPreset(p,'default');
 assert.equal(p.widgetSettings.goalFocus.id,'bench');assert.equal(p.widgetSettings.goalFocus.collapsed,true);assert.equal(p.modules.join(','),'core-overview');p=B.selectPreset(p,'other');assert.equal(p.widgetSettings.goalFocus.id,'muscle');
});

test('legacy Goals navigation moves to Dashboard without exposing a Training entry',()=>{
 const ctx={window:{}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/dashboard.js','utf8'),ctx);const B=ctx.window.WorkoutDashboard;
 const saved={navigationVersion:2,workspaceStart:'goals',hiddenWorkspaces:['goals','templates']},before=JSON.stringify(saved);
 const migrated=B.navigation(saved);assert.equal(migrated.workspaceStart,'dashboard');assert.equal(migrated.hiddenWorkspaces.join(','),'templates');assert.equal(JSON.stringify(saved),before);
 assert.equal(B.navigation({...saved,coreDashboard:false}).workspaceStart,'first');
});
