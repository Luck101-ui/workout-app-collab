const {test}=require('node:test'),assert=require('node:assert/strict'),G=require('../static/group-proposals.js'),M=require('../static/mapping.js');
const entry=id=>{const name=G.currentProposals.exercises[id].name;return {id,name}},p=id=>G.proposal(entry(id)),role=(p,id)=>p.roles.find(r=>r.target_id===id);
test('344 independent exact-identity proposals retain the same taxonomy and auditable evidence for every contribution',()=>{
 assert.equal(G.currentProposals.version,'3.0.0');assert.equal(G.currentProposals.catalogue_version,'1.3.0');assert.equal(G.currentProposals.profiles,undefined);assert.equal(Object.keys(G.currentProposals.exercises).length,344);
 for(const [id,e] of Object.entries(G.currentProposals.exercises)){
  assert.equal(e.profile_id,undefined);assert(e.exercise_note.includes(e.name));assert(e.reviewed_on);const x=p(id);M.validate(M.proposalDraft(entry(id)));
  assert.equal(x.reference.version,'3.0.0');assert.equal(G.proposal({id,name:'Renamed'}),null);
  for(const r of x.roles){assert(x.justifications[r.target_id]);const a=x.assessments[r.target_id];assert(a.basis);assert(a.evidence_ids.every(id=>x.sources.some(s=>s.id===id)));}
 }
 const before=p('ex-leg-press');before.roles.length=0;assert(p('ex-leg-press').roles.length>0);assert(p('ex-single-leg-press').roles.length>0);
});
test('reverse curl separates brachioradialis, brachialis and wrist stabilization, while wrist curls stay distinct',()=>{
 const x=p('ex-reverse-curl-barbell');assert.equal(role(x,'muscle.brachioradialis').volume,'direct');assert.equal(role(x,'muscle.brachialis').volume,'direct');assert.equal(role(x,'muscle.biceps_brachii').volume,'indirect');assert.equal(role(x,'collection.wrist_extensors').volume,'none');assert(!role(x,'muscle-group.forearms'));
 assert.equal(role(p('ex-wrist-curl-barbell'),'collection.wrist_flexors').volume,'direct');assert.equal(role(p('ex-reverse-wrist-curl-barbell'),'collection.wrist_extensors').volume,'direct');assert(!role(p('ex-reverse-wrist-curl-barbell'),'muscle.brachioradialis'));
});
test('leg press, abduction and hip extension distinguish relevant portions without inventing missing targets',()=>{
 const x=p('ex-leg-press');for(const id of ['collection.vasti','muscle.gluteus_maximus','muscle.adductor_magnus'])assert.equal(role(x,id).volume,'direct');assert.equal(role(x,'muscle.rectus_femoris').volume,'none');assert.equal(x.assessments['muscle-group.hamstrings'].accounting,'low');assert(!role(x,'muscle.gluteus_medius'));
 const abd=p('ex-hip-abduction-machine');assert(role(abd,'muscle.gluteus_medius'));assert(role(abd,'muscle.gluteus_minimus'));assert(!role(abd,'muscle.gluteus_maximus'));
 assert.match(p('ex-back-extension').assumptions,/hip hinge/);assert(!/assumes deliberate spinal extension/.test(p('ex-back-extension').assumptions));assert.equal(role(p('ex-back-extension'),'muscle-group.lower_back').role,'stabilizing');
 assert.match(p('ex-seated-calf-raise').attention,/soleus/);assert.equal(p('ex-tibialis-raise').roles.length,0);assert.equal(p('ex-around-the-world').roles.length,0);
});
test('rows, pressing, calf raises and conditioning preserve intentional differences',()=>{
 const row=p('ex-chest-supported-t-bar-row');assert.equal(role(row,'region.deltoid.posterior').volume,'indirect');assert(role(row,'region.trapezius.middle'));assert(!role(row,'region.trapezius.upper'));assert(!role(row,'muscle-group.lower_back'));
 const incline=p('ex-incline-bench-press-dumbbell');assert.equal(role(incline,'region.deltoid.anterior').volume,'indirect');assert(role(incline,'region.pectoralis_major.clavicular'));assert(role(incline,'region.pectoralis_major.sternocostal'));
 const overhead=p('ex-single-arm-overhead-tricep-extension-dumbbell');assert.match(overhead.exercise_note,/no separate triceps-head IDs/);
 assert.equal(role(p('ex-push-press'),'collection.vasti').volume,'indirect');assert.equal(role(p('ex-thruster-dumbbell'),'collection.vasti').volume,'direct');
 for(const id of ['ex-jump-rope','ex-burpee','ex-bird-dog','ex-running'])assert(p(id).roles.every(r=>r.volume==='none'));
});
test('previous proposal evidence stays frozen; default/setup/manual/deferred decisions survive until explicit replacement',()=>{
 const e=entry('ex-leg-press'),old=G.evidence({id:e.id,version:'2.1.0'}),older=G.evidence({id:e.id,version:'2.0.0'});assert(old.roles.some(r=>r.target_id==='muscle-group.quads'));assert(older.roles.some(r=>r.target_id==='muscle-group.quads'));
 const a={catalogue_id:'workout.hypertrophy.luck101',catalogue_version:'1.3.0',source:'manual',roles:old.roles,basis_proposal:old.reference},setup={equipment_id:'test',equipment_name:'Machine',adjustments:[]};
 const saved={...e,muscle_attribution:a,setup_mappings:[{setup,muscle_attribution:{...a,roles:[{target_id:'muscle-group.quads',role:'direct',volume:'direct'}]}}]},before=structuredClone(saved);
 assert.deepEqual(M.draft(saved).roles,old.roles);assert.deepEqual(M.draft(saved,setup).roles,saved.setup_mappings[0].muscle_attribution.roles);assert(M.proposalUpdate(saved));assert(M.proposalUpdate(saved,setup));
 const draft=M.proposalDraft(saved),changes=M.proposalChanges(M.draft(saved).anatomy,draft.anatomy);assert(changes.some(c=>c.target_id==='collection.vasti'&&!c.before));assert(changes.some(c=>c.target_id==='muscle-group.quads'&&!c.after));assert.equal(M.proposalUpdate(saved,null,draft),null);assert.deepEqual(saved,before);
 const deferred=M.change(saved,null,draft,true,'2026-12-08T04:00:00Z','later');assert.deepEqual(deferred.muscle_attribution,a);assert.equal(deferred.mapping_review.draft.basis_proposal.version,'3.0.0');assert.equal(M.evidence(deferred.muscle_attribution,e).reference.version,'2.1.0');
 const accepted=M.change(saved,null,draft,false,'2026-12-08T04:00:00Z','accept');assert.equal(accepted.muscle_attribution.basis_proposal.version,'3.0.0');assert.deepEqual(accepted.mapping_history[0].before.muscle_attribution,a);assert.deepEqual(M.restore(accepted,accepted.mapping_history[0]).muscle_attribution,a);
 const instance={muscle_attribution:a,sets:[{completed:true,muscle_attribution:a},{completed:true,muscle_attribution:null},{completed:false}]},updated=M.refreshInstance(instance,accepted);assert.deepEqual(updated.sets[0].muscle_attribution,a);assert.equal(updated.sets[1].muscle_attribution,null);assert.equal(updated.sets[2].muscle_attribution.basis_proposal.version,'3.0.0');
 assert.equal(M.proposalUpdate({id:'unknown',name:'Custom',muscle_attribution:a}),null);
});
