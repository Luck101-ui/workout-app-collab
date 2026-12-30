const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('retained fatigue entry point uses continuous recovery and all contribution types',async()=>{
 const {fatigue}=await import('../static/anatomy/metrics.js'),now=Date.parse('2026-12-10T08:00:00Z'),targets=[{entity_id:'chest',names:[]}];
 const session={id:'s',status:'active',exercises:[{id:'e',muscle_attribution:{catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.0.0',roles:[{target_id:'chest',role:'assisting'}]},sets:[{id:'set',completed:true,type:'normal',completed_at:new Date(now-24*3600000).toISOString()}]}]};
 assert.equal(fatigue([session],targets,now).targets.chest.intensity,.3);session.exercises[0].sets[0].muscle_attribution=null;assert.equal(fatigue([session],targets,now).targets.chest.recoveryState,'unknown');
});
test('viewer preferences retain window and stable mode IDs, relabel recovery, preserve legacy storage',()=>{
 const c={window:{}};vm.runInNewContext(fs.readFileSync('./static/anatomy-settings.js','utf8'),c);const A=c.window.WorkoutAnatomySettings;
 assert.equal(A.normalize({}).anatomyRecoveryHours,48);for(const hours of ['',0,-1,Infinity,337,12.5])assert.equal(A.normalize({anatomyRecoveryHours:hours}).anatomyRecoveryHours,48);
 assert.equal(A.normalize({anatomyRecoveryHours:'96'}).anatomyRecoveryHours,96);assert.deepEqual(Array.from(A.normalize({anatomyViewOrder:['recent','recent','invalid']}).anatomyViewOrder),['recent','explore','exercise','volume']);assert.equal(A.views.find(v=>v[0]==='recent')[1],'Recent muscle work');assert.equal(A.normalize({anatomyFatigueAssisting:false}).anatomyFatigueAssisting,false);
});
