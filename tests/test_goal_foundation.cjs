const test=require('node:test'),assert=require('node:assert/strict'),D=require('../static/groups.js');
const base={title:'Build my bench',kind:'weight',target:100,exerciseId:'bench',minReps:5,startDay:'2026-01-01'};
const backup=s=>({format:'workout-groups-backup',data:s});
test('personal planning fields survive old callers and backups without changing schema',()=>{
 const s=D.initial(),id=D.apply(s,'goal-save',{...base,priority:'primary',templateId:'upper',reviewDay:'2027-01-01',note:'Add a little each week'});
 D.apply(s,'goal-save',{...base,id,title:'New title'});
 const g=s.goals[0];assert.equal(g.priority,'primary');assert.equal(g.templateId,'upper');assert.equal(g.reviewDay,'2027-01-01');assert.equal(g.note,'Add a little each week');
 assert.deepEqual(D.validateBackup(backup(s)).goals,s.goals);assert.equal(s.schema,1);
 D.apply(s,'goal-save',{...base,id,templateId:'',reviewDay:'',note:''});assert.equal(g.templateId,null);assert.equal(g.reviewDay,null);assert.equal(g.note,'');
 for(const key of ['priority','templateId','reviewDay','note'])delete g[key];
 assert.doesNotThrow(()=>D.validateBackup(backup(s)));D.apply(s,'goal-save',{...base,id});assert.equal(g.priority,'normal');
});
test('invalid planning data is rejected before mutation, including backup import',()=>{
 const s=D.initial(),before=JSON.stringify(s);
 for(const fields of [{priority:'urgent'},{reviewDay:'2027-02-30'},{reviewDay:'tomorrow'},{note:'x'.repeat(501)},{templateId:'x'.repeat(181)}]){
  assert.throws(()=>D.apply(s,'goal-save',{...base,...fields}));assert.equal(JSON.stringify(s),before);
 }
 D.apply(s,'goal-save',base);s.goals[0].priority='invalid';assert.throws(()=>D.validateBackup(backup(s)));
});
test('own goals include joined groups, order active then priority, and derive progress without mutating records',()=>{
 const s=D.initial(),rows=[{id:'done',status:'completed',started_at:'2026-01-02T12:00:00Z',exercises:[{exercise_id:'bench',measurement:'weight_reps',sets:[{weight:60,reps:5,type:'normal',completed:true}]}]}],before=JSON.stringify(rows);
 const done=D.apply(s,'goal-save',{...base,title:'Achieved',target:50,priority:'primary'},rows);
 const supporting=D.apply(s,'goal-save',{...base,title:'Supporting',priority:'supporting'},rows);
 const primary=D.apply(s,'goal-save',{...base,title:'Primary',priority:'primary',templateId:'missing-is-safe'},rows);
 const groupId=D.apply(s,'group-save',{title:'Gym',description:'',theme:'mountains'});
 const joined=D.apply(s,'goal-save',{groupId,title:'Joined',kind:'workouts',target:20,startDay:base.startDay,join:true,priority:'primary',note:'private context'},rows);
 D.apply(s,'goal-save',{groupId,title:'Not joined',kind:'workouts',target:20,startDay:base.startDay},rows);
 assert.equal(s.goals.find(g=>g.id===joined).note,undefined);
 const stateBefore=JSON.stringify(s),result=D.ownGoals(s,rows);assert.deepEqual(result.map(x=>x.goal.id),[primary,joined,supporting,done]);assert.equal(result[0].value,60);assert(result.at(-1).met);assert.equal(JSON.stringify(s),stateBefore);assert.equal(JSON.stringify(rows),before);
 D.apply(s,'goal-archive',{id:primary},rows);assert(D.ownGoals(s,rows).find(x=>x.goal.id===primary).goal.archived);
 D.apply(s,'goal-archive',{id:primary},rows);assert.equal(s.goals.find(g=>g.id===primary).templateId,'missing-is-safe');
});
test('planning metadata does not bypass creator permissions or expose private goals',()=>{
 const s=D.initial();const id=D.apply(s,'goal-save',base);s.actorId='another-person';
 assert.throws(()=>D.apply(s,'goal-save',{...base,id,priority:'primary'}),/creator/);assert.deepEqual(D.ownGoals(s),[]);
});
