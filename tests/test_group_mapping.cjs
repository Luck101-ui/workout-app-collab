const {test}=require('node:test'),assert=require('node:assert/strict'),G=require('../static/group-proposals.js'),M=require('../static/mapping.js'),T=require('../static/taxonomy.js'),B=require('../static/analytics/basic.js'),P=require('../static/planner.js');
const e={id:'ex-leg-press',name:'Leg Press',muscle_attribution:null},at='2026-12-08T03:00:00Z',now=Date.parse(at),role=(id,volume='direct',role='direct')=>({target_id:id,volume,role});
const attr=roles=>({catalogue_id:G.catalogue.catalogue_id,catalogue_version:'1.2.0',source:'manual',roles});
const session=a=>({id:'s',status:'completed',started_at:at,ended_at:at,exercises:[{id:'x',exercise_id:e.id,muscle_attribution:a,sets:[{id:'set',type:'normal',completed:true,completed_at:at}]}]});
test('frozen proposal coverage includes all built-ins and both named custom exercises without runtime inference',()=>{
 const seed=require('../seed_exercises.json'),entries=Array.isArray(seed)?seed:seed.exercises;assert.equal(Object.keys(G.proposals.exercises).length,344);
 for(const x of entries)assert(G.proposal(x),x.name);
 for(const x of [{id:'19213f76-96e6-46eb-ad14-7be8a90110c9',name:'Kelso Shrugs'},{id:'b79ed9fd-30d6-47da-b76d-6f0152f7e1e4',name:'Single Arm Preacher Curl'}])assert(G.proposal(x));
 assert.equal(G.proposal({...e,name:'Different leg press'}),null);assert.equal(G.proposal({...e,id:'custom-new'}),null);
 for(const p of Object.values(G.proposals.profiles))for(const r of p.roles){assert(T.groups.some(g=>g.id===r.target_id));assert(p.justifications[r.target_id]);}
});
test('leg press distinguishes direct targets from modest hamstring assistance and taxonomy gaps remain empty drafts',()=>{
 const p=G.evidence({id:e.id,version:'2.1.0'}),r=Object.fromEntries(p.roles.map(r=>[r.target_id,r.volume]));assert.deepEqual(r,{'muscle-group.quads':'direct','muscle-group.glutes':'direct','muscle-group.adductors':'direct','muscle-group.hamstrings':'indirect'});assert.match(p.attention,/modest/);assert(p.sources.some(s=>s.kind==='Training study'));
 const gap=G.proposal({id:'ex-tibialis-raise',name:'Tibialis Raise'});assert.equal(gap.roles.length,0);assert.match(gap.attention,/Taxonomy gap/);
 const seated=G.proposal({id:'ex-seated-calf-raise',name:'Seated Calf Raise'});assert.match(seated.attention,/soleus/);assert.equal(seated.roles[0].volume,'indirect');
});
test('legacy accepted mapping and deferred details survive in the draft; loading proposals is explicit',()=>{
 const old={catalogue_id:G.catalogue.catalogue_id,catalogue_version:'1.1.0',source:'manual',roles:[role('muscle.biceps_brachii'),role('muscle.brachialis','indirect'),role('muscle.brachioradialis','none','stabilizing')]};
 const x={...e,muscle_attribution:old,mapping_review:{status:'deferred',draft:{...old,roles:[role('muscle.gluteus_maximus','indirect')]}}},before=structuredClone(x),d=M.draft(x);assert.deepEqual(x,before);assert.deepEqual(M.detailDraft(d).roles,[role('muscle.gluteus_maximus','indirect')]);assert.equal(d.catalogue_version,'1.3.0');assert.equal(M.evidence(d,x),null);
 const converted=G.toGroups(old.roles);assert.equal(converted.filter(r=>r.target_id==='muscle-group.biceps').length,1);assert.equal(converted.find(r=>r.target_id==='muscle-group.biceps').volume,'direct');
 const researched=M.proposalDraft(x);assert.deepEqual(researched.roles,G.toGroups(G.proposal(x).roles));assert.equal(researched.basis_proposal.version,'3.0.0');assert.deepEqual(x,before);
 const saved=M.change(x,null,d,false,at,'rev');assert.deepEqual(saved.mapping_history[0].before.muscle_attribution,old);assert.deepEqual(M.restore(saved,saved.mapping_history[0],at).mapping_review,x.mapping_review);
});
test('group decisions reject anatomical IDs and preserve saved set snapshots',()=>{
 assert.throws(()=>M.validate(attr([role('muscle.gluteus_maximus')])));assert.throws(()=>M.validate(attr([role('muscle-group.glutes'),role('muscle-group.glutes')])));
 const updated=M.change(e,null,M.draft(e),false,at,'r');const ex={id:'x',muscle_attribution:null,sets:[{id:'a',completed:true},{id:'b',completed:false}]},next=M.refreshInstance(ex,updated);assert.equal(next.sets[0].muscle_attribution,null);assert.equal(next.sets[1].muscle_attribution.catalogue_version,'1.3.0');assert.equal(ex.sets[1].muscle_attribution,undefined);
});
test('group snapshots feed group/body totals once, with no fabricated individual credit',()=>{
 const a=attr([role('muscle-group.glutes'),role('muscle-group.hamstrings','indirect'),role('muscle-group.rotator_cuff','none','stabilizing')]),s=session(a),v=M.volume([s,s],now),b=B.aggregate([s,s],7,now);
 assert.equal(v.groups['muscle-group.glutes'].direct,1);assert.equal(v.groups['muscle-group.hamstrings'].indirect,1);assert.equal(v.targets['muscle.gluteus_maximus'].direct,0);assert.equal(v.groups['muscle-group.rotator_cuff'].none,1);assert.equal(v.unknown,0);
 assert.equal(b.values['body.Legs'].sets,1);assert.equal(b.values['muscle-group.glutes.unspecified'].sets,1);assert.equal(b.values['muscle.gluteus_maximus'],undefined);assert(B.axes('muscle-group.glutes').some(x=>x.id.endsWith('.unspecified')));
 assert(T.matches({...e,muscle_attribution:a},'Legs','muscle-group.glutes'));assert(!T.matches({...e,muscle_attribution:a},'Legs','muscle-group.glutes','muscle.gluteus_maximus'));
});
test('programming uses group decisions and deduplicates older anatomical rollups',()=>{
 const s=session(attr([role('muscle-group.glutes')])),store={sessions:[s],exercises:[],plans:[],phases:[]};assert.equal(P.summary(store,'2026-12-08','muscle-group.glutes','completed').directSets,1);assert.equal(P.summary(store,'2026-12-08','muscle.gluteus_maximus','completed').directSets,0);
 s.exercises[0].muscle_attribution={...s.exercises[0].muscle_attribution,catalogue_version:'1.1.0',roles:[role('muscle.gluteus_maximus'),role('muscle.gluteus_medius')]};assert.equal(P.summary(store,'2026-12-08','muscle-group.glutes','completed').directSets,1);
});
test('anatomy distinguishes group-only coverage from unknown and does not shade unreviewed members',async()=>{
 const A=await import('../static/anatomy/metrics.js'),a=attr([role('muscle-group.glutes')]);assert.equal(A.exerciseHighlights({muscle_attribution:a},M.options).status,'groups');const f=A.fatigue([session(a)],M.options,now);assert.equal(f.unknown,1);assert.equal(f.targets['muscle.gluteus_maximus'].recoveryState,'unknown');
});
