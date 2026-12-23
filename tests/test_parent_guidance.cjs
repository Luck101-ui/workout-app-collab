const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../static/muscle-accounting.js'),M=require('../static/mapping.js'),G=require('../static/group-proposals.js'),A=require('../static/analytics/basic.js');
const seed=require('../seed_exercises.json'),parent=seed.find(e=>e.id==='ex-tricep-pushdown'),child={...parent,id:'custom-back-supported',name:'Back Supported Pushdown',muscle_parent_id:parent.id,muscle_attribution:null};
const now=Date.parse('2026-12-11T08:00:00Z'),date=new Date(now-3600000).toISOString();
const instance=e=>({id:'i-'+e.id,exercise_id:e.id,name:e.name,measurement:'weight_reps',muscle_attribution:null,sets:[{id:'s-'+e.id,weight:25,reps:12,type:'normal',completed:true,completed_at:date,setup:null,muscle_attribution:null}]});
const session=(es=[child])=>({id:'w',name:'Variant QA',status:'completed',started_at:date,ended_at:date,exercises:es.map(instance)});
const resolve=(e=child,p=parent,opts={defaults:true})=>C.resolve(instance(e),instance(e).sets[0],new Map([[e.id,e],[p.id,p]]),M,opts);
test('explicit parent supplies exact roles and evidence without renaming or accepting the child',()=>{
 const before=JSON.stringify(child),a=G.proposal(child),b=G.proposal(parent);assert.deepEqual(a.roles,b.roles);assert.deepEqual(a.reference,b.reference);assert.equal(a.inherited_from.name,parent.name);assert.equal(M.draft(child).group_status,'proposed');assert.equal(M.draft(child).anatomy.status,'proposed');assert.equal(JSON.stringify(child),before);assert.equal(resolve().inheritedFrom.id,parent.id);
 assert.equal(G.proposal({...child,muscle_parent_id:null}),null);assert.equal(G.proposal({...child,muscle_parent_id:'custom-other'}),null);
});
test('child overrides, deferrals, resets and setup review requirements take priority',()=>{
 const override=M.change(child,null,{...M.draft(child),roles:[{target_id:'muscle-group.chest',role:'direct',volume:'direct'}]});assert.equal(resolve(override).origin,'current');assert.equal(resolve(override).attribution.roles[0].target_id,'muscle-group.chest');
 for(const e of [M.change(child,null,M.draft(child),true),M.resetExercise(override),M.change(child,null,{...M.draft(child),roles:[]})])assert.equal(resolve(e).estimated,false);
 const ex=instance(child),set={...ex.sets[0],setup:{equipment_id:'context',adjustments:[],execution:{style:'custom',label:'Different'},mapping_policy:'review'}};assert.equal(C.resolve(ex,set,new Map([[child.id,child],[parent.id,parent]]),M,{defaults:true}).estimated,false);
 assert.equal(resolve(child,parent,{defaults:false}).estimated,false);
});
test('reviewed parent changes flow to estimates; unreviewed layers do not transfer as approved',()=>{
 const d=M.draft(parent);d.roles=[{target_id:'muscle-group.triceps',role:'assisting',volume:'indirect'}];let p=M.change(parent,null,d),r=resolve(child,p);assert.equal(r.parentOrigin,'reviewed');assert.deepEqual(r.attribution.roles,p.muscle_attribution.roles);assert.deepEqual(r.attribution.anatomy.roles,[]);assert.equal(r.estimated,true);
 p=M.change(parent,null,{...d,roles:[]});assert.deepEqual(resolve(child,p).attribution.roles,[]);
 p=M.change(parent,null,d,true);assert.equal(resolve(child,p).attribution,null);
});
test('current totals have parent provenance, recorded snapshots and distinct histories stay unchanged',()=>{
 const s=session([child,parent]),before=JSON.stringify(s),r=A.aggregate([s],30,now,{exercises:[child,parent],source:'current',defaults:true});assert.equal(r.values['muscle-group.triceps'].sets,2);assert.equal(r.breakdown['muscle-group.triceps'].filter(r=>r.inheritedFrom).length,1);assert.equal(new Set(r.breakdown['muscle-group.triceps'].map(r=>r.exerciseId)).size,2);
 assert.equal(A.aggregate([s],30,now,{exercises:[child,parent],source:'recorded',defaults:true}).unknown,2);assert.equal(JSON.stringify(s),before);
});
test('chart and separately packaged 3D agree for inherited guidance',async()=>{
 const {historyMetrics}=await import('../static/anatomy/history.js'),s=session(),a=A.aggregate([s],30,now,{source:'current',exercises:[child,parent],defaults:true}),b=historyMetrics([s],require('../static/anatomy/mapping.json').targets,{now,range:{start:a.start,end:now},mapper:M,groups:require('../static/taxonomy.js').groups,exercises:[child,parent],source:'current',includeEstimates:true});
 for(const [id,v] of Object.entries(a.values))if(b.targets[id])assert.equal(b.targets[id].total,v.sets,id);assert.equal(b.groupSets,1);assert.equal(b.unknown,1);assert(Object.values(b.targets).every(v=>v.total===0));
 const hp=seed.find(e=>e.id==='ex-hack-squat'),hc={...child,muscle_parent_id:hp.id},hs=session([hc]),ha=A.aggregate([hs],30,now,{source:'current',exercises:[hc,hp],defaults:true}),hb=historyMetrics([hs],require('../static/anatomy/mapping.json').targets,{now,range:{start:ha.start,end:now},mapper:M,groups:require('../static/taxonomy.js').groups,exercises:[hc,hp],source:'current',includeEstimates:true});assert.equal(hb.unknown,0);for(const [id,v] of Object.entries(ha.values))if(hb.targets[id])assert.equal(hb.targets[id].total,v.sets,id);
});
