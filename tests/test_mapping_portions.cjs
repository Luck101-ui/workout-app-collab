const {test}=require('node:test'),assert=require('node:assert/strict'),M=require('../static/mapping.js'),G=require('../static/group-proposals.js'),B=require('../static/analytics/basic.js'),P=require('../static/planner.js'),T=require('../static/taxonomy.js');
const role=(target_id,volume='direct',role='direct')=>({target_id,role,volume}),a=(roles,version='1.3.0')=>({catalogue_id:'workout.hypertrophy.luck101',catalogue_version:version,source:'manual',roles}),rear='region.deltoid.posterior',front='region.deltoid.anterior',side='region.deltoid.lateral',delts='muscle-group.deltoids';
const e={id:'ex-chest-supported-t-bar-row',name:'Chest Supported T Bar Row'},at='2026-12-08T03:00:00.000Z',now=Date.parse(at),s=attr=>({id:'session',status:'completed',started_at:at,ended_at:at,exercises:[{id:'instance',exercise_id:e.id,muscle_attribution:attr,sets:[{id:'one',type:'normal',completed:true,completed_at:at}]}]});
test('older saved targets, roles, volume and evidence survive draft preparation and acceptance exactly',()=>{
 const old=a([role(rear,'indirect','assisting'),role('region.trapezius.middle'),role('collection.rhomboids')],'1.1.0');old.basis_proposal={id:'ex-chest-supported-t-bar-row',version:'1.0.0'};
 const ex={...e,muscle_attribution:old},before=structuredClone(ex),draft=M.draft(ex);assert.deepEqual(draft.anatomy.roles,old.roles);assert.deepEqual(draft.basis_proposal,old.basis_proposal);assert.deepEqual(ex,before);assert.equal(draft.catalogue_version,'1.3.0');
 const saved=M.change(ex,null,draft,false,at,'r');assert.deepEqual(saved.muscle_attribution.anatomy.roles,old.roles);assert.deepEqual(saved.mapping_history[0].before.muscle_attribution,old);
 const group=a([role(delts,'indirect','assisting')],'1.2.0');assert.deepEqual(M.draft({...e,muscle_attribution:group}).roles,group.roles,'earlier unspecified groups remain unspecified');
});
test('specific proposals use a new immutable reference; old group evidence remains readable',()=>{
 const newP=G.evidence({id:e.id,version:'2.1.0'}),old=G.evidence({id:e.id,version:'2.0.0'});assert.equal(newP.reference.version,'2.1.0');assert(newP.roles.some(r=>r.target_id===rear&&r.volume==='indirect'));assert(old.roles.some(r=>r.target_id===delts));assert(!old.roles.some(r=>r.target_id===rear));assert(newP.justifications[rear]);assert.equal(G.proposal({...e,name:'Renamed'}),null);
});
test('portion choices replace unspecified and overlapping parent targets without affecting other groups',()=>{
 const original=a([role(delts,'indirect','assisting'),role('muscle-group.lats')]);let next=M.setPortion(original,rear,true);assert.equal(next.roles.length,2);assert.deepEqual(next.roles.find(r=>r.target_id===rear),role(rear,'indirect','assisting'));assert(original.roles.some(r=>r.target_id===delts));
 next=M.setPortion(next,side,true);next.roles.find(r=>r.target_id===side).volume='direct';assert.equal(next.roles.filter(r=>M.groupFor(r.target_id).id===delts).length,2);M.validate(next);
 next=M.useUnspecified(next,delts);assert.equal(next.roles.find(r=>r.target_id===delts).volume,'direct');assert(!next.roles.some(r=>r.target_id===side||r.target_id===rear));assert(next.roles.some(r=>r.target_id==='muscle-group.lats'));
 next=M.setPortion(next,'muscle.deltoid',true);next=M.setPortion(next,rear,true);assert(!next.roles.some(r=>r.target_id==='muscle.deltoid'));assert(next.roles.some(r=>r.target_id===rear));
 assert.equal(M.setPortion(next,rear,false).roles.length,1);
});
test('mixed version rejects group/member and anatomical overlap but permits independent portions',()=>{
 for(const roles of [[role(delts),role(rear)],[role('muscle.deltoid'),role(rear)],[role('collection.rhomboids'),role('muscle.rhomboid_major')],[role(rear),role(rear)],[role('muscle-group.no_such_group')]])assert.throws(()=>M.validate(a(roles)));
 M.validate(a([role(rear),role(side,'indirect'),role('muscle-group.lats')]));
 assert.throws(()=>M.validate(a([role(rear)],'1.2.0')),'historical group-only schema is not widened');
 for(const g of M.groupOptions)for(const t of M.portionOptions(g.entity_id)){assert.equal(M.groupFor(t.entity_id).id,g.entity_id);M.validate(a([role(t.entity_id)]));}
});
test('mixed group and portion totals deduplicate per set, preserve direct precedence and never fill unspecified members',()=>{
 const attr=a([role(rear,'indirect','assisting'),role(side),role('muscle-group.upper_back')]),session=s(attr),v=M.volume([session,session],now),b=B.aggregate([session,session],7,now);
 assert.equal(v.groups[delts].direct,1);assert.equal(v.groups[delts].indirect,0);assert.equal(v.targets[rear].indirect,1);assert.equal(v.targets[front].direct,0);assert.equal(v.targets['region.trapezius.middle'].direct,0);assert.equal(v.groups['muscle-group.upper_back'].direct,1);
 assert.equal(b.values[delts].sets,1);assert.equal(b.values['body.Shoulders'].sets,1);assert.equal(b.values[front],undefined);assert.equal(b.values['muscle-group.upper_back.unspecified'].sets,1);
 const state={sessions:[session],exercises:[],plans:[],phases:[]};assert.equal(P.summary(state,'2026-12-08',delts,'completed').directSets,1);assert.equal(P.summary(state,'2026-12-08',rear,'completed').assistingSets,1);
 assert(T.matches({...e,muscle_attribution:attr},'Shoulders',delts,rear));assert(!T.matches({...e,muscle_attribution:attr},'Shoulders',delts,front));
});
test('deferred portion decisions and setup overrides preserve completed snapshots and can be restored',()=>{
 const setup={equipment_id:'tbar',equipment_name:'T bar',adjustments:[],confirmed:false};const ex={...e,muscle_attribution:a([role(delts)],'1.2.0')},d=a([role(rear,'indirect','assisting'),role('muscle-group.lats')]);
 const deferred=M.change(ex,setup,d,true,at,'a');assert.deepEqual(M.detailDraft(M.draft(deferred,setup)).roles,d.roles);assert(!M.reviewed(M.resolve(deferred,setup)));assert.deepEqual(M.resolve(deferred,setup).roles,ex.muscle_attribution.roles);
 const accepted=M.change(deferred,setup,d,false,at,'b');assert.deepEqual(M.anatomicalRows(M.resolve(accepted,setup)),d.roles);assert.deepEqual(M.resolve(accepted,null),ex.muscle_attribution);
 const instance={id:'i',setup,muscle_attribution:ex.muscle_attribution,sets:[{id:'old',completed:true},{id:'explicit',completed:true,muscle_attribution:null},{id:'next',completed:false}]},updated=M.refreshInstance(instance,accepted);assert.deepEqual(updated.sets[0].muscle_attribution,ex.muscle_attribution);assert.equal(updated.sets[1].muscle_attribution,null);assert.deepEqual(M.anatomicalRows(updated.sets[2].muscle_attribution),d.roles);
 assert.deepEqual(M.restore(accepted,accepted.mapping_history.at(-1),at).setup_mappings[0].mapping_review.draft.roles,d.roles);
});
test('3D and fatigue shade only saved specific targets while retaining unspecified group coverage',async()=>{
 const A=await import('../static/anatomy/metrics.js'),attr=a([role(rear,'indirect','assisting'),role(side),role('muscle-group.upper_back')]);const info=A.exerciseHighlights({muscle_attribution:attr},M.options);assert.equal(info.status,'mixed');assert.equal(info.targets[rear].role,'assisting');assert.equal(info.targets[front],undefined);assert.equal(info.groups.length,1);
 const r=A.fatigue([s(attr)],M.options,now);assert.equal(r.targets[rear].intensity,.6);assert.equal(r.targets[side].intensity,1);assert.equal(r.targets[front].recoveryState,'unknown');assert.equal(r.targets['region.trapezius.middle'].recoveryState,'unknown');assert.equal(r.mapped,1);assert.equal(r.unknown,0);
});
