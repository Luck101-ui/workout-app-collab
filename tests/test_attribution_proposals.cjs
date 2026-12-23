const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('../static/classification.js');
const leg=()=>({id:'ex-leg-press',name:'Leg Press',version:4,archived:false,notes:'Keep this',default_setup:{angle_position:5}});
const reviewed=()=>C.proposedAttribution(leg());
test('proposals require recognized identity and never replace mapped or explicit none',()=>{
 const e=leg();assert(C.proposal(e).roles.length);
 for(const other of [{...e,name:'Personal leg press'},{...e,id:'custom'},{...e,archived:true},{...e,muscle_attribution:{roles:[]}},{...e,movement_family:'curl'}])assert.equal(C.proposal(other),null);
 assert(C.proposal({id:'ex-back-extension',name:'Back Extension'}).needs_detail.includes('varies'));
 assert.equal(C.proposal({id:'ex-seated-calf-raise',name:'Seated Calf Raise'}),null);
});
test('coarse incline and selected catalogue exclusions remain intact',()=>{
 const e={id:'ex-incline-bench-press-dumbbell',name:'Incline Bench Press (Dumbbell)',default_setup:{position:5}};
 const roles=C.proposal(e).roles;assert(roles.some(r=>r.target_id==='muscle.pectoralis_major'));
 assert(!roles.some(r=>r.target_id.includes('clavicular')));
 const proposals=require('../attribution/proposals.json');assert.equal(Object.values(proposals.exercises).filter(p=>p.profile_id).length,105);
 for(const p of Object.values(proposals.profiles))for(const r of p.roles)assert(C.options.some(t=>t.entity_id===r.target_id));
});
test('batch protects concurrent edits, preserves fields and does not mutate input',()=>{
 const e=leg(),before=structuredClone(e);const changes=C.proposalBatch([e],[e]);
 assert.deepEqual(e,before);assert.deepEqual(changes[0].entity.default_setup,e.default_setup);assert.equal(changes[0].entity.muscle_attribution.source,'reviewed_proposal');
 for(const current of [[],[{...e,version:5}],[{...e,muscle_attribution:{roles:[]}}],[{...e,archived:true}]])assert.throws(()=>C.proposalBatch([e],current));
 assert.throws(()=>C.proposalBatch([e,e],[e]));assert.throws(()=>C.proposalBatch([],[]));assert.throws(()=>C.proposalBatch(Array(101).fill(e),[e]));
});
test('provenance survives unchanged role edits and changes to manual when roles change',()=>{
 const a=reviewed(),original={muscle_attribution:a};const fields={attribution_status:'mapped'};for(const r of a.roles)fields['attribution:'+r.target_id]=r.role;
 const form={get:k=>fields[k]??null};assert.deepEqual(C.read(form,original).muscle_attribution,a);
 fields['attribution:collection.hip_adductors']='direct';const edited=C.read(form,original).muscle_attribution;assert.equal(edited.source,'manual');assert.equal(edited.proposal,undefined);
});
test('undo restores only attribution and refuses changed records',()=>{
 const before=leg(),after={...before,version:5,muscle_attribution:reviewed()};
 const sorted=JSON.parse(JSON.stringify(after));sorted.muscle_attribution=Object.fromEntries(Object.entries(after.muscle_attribution).reverse());
 const undone=C.undoProposalBatch([{before,after}],[sorted])[0].entity;assert.equal(undone.muscle_attribution,null);assert.equal(undone.notes,before.notes);assert.equal(undone.version,5);
 assert.throws(()=>C.undoProposalBatch([{before,after}],[{...after,version:6}]));
});
