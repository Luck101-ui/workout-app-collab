const {test}=require('node:test'),assert=require('node:assert/strict'),M=require('../static/mapping.js');
const now=Date.parse('2026-12-07T05:00:00Z'),date=new Date(now).toISOString();
const role=(id,volume='direct',role='direct')=>({target_id:id,role,volume});
const attr=roles=>({catalogue_id:M.catalogue.catalogue_id,catalogue_version:'1.1.0',source:'manual',roles});
const setup=(value=3)=>({equipment_id:'bench',equipment_name:'Bench',confirmed:false,adjustments:[{id:'angle',label:'Angle',unit:'degrees',value}]});
const ex=()=>({id:'ex-leg-press',name:'Leg Press',version:2,archived:false,muscle_attribution:null});
test('My exercises uses stable IDs with completed sets in finished sessions, deduplicating history',()=>{
 const library=['done','empty','unfinished','active','planned','archived','not-used'].map(id=>({...ex(),id,name:id,archived:id==='archived'}));
 const instance=(id,completed=true)=>({exercise_id:id,name:'Renamed historical label',sets:[{completed}]}),sessions=[{status:'completed',ended_at:date,exercises:[instance('done'),instance('done'),instance('unfinished',false),{exercise_id:'empty',sets:[]},instance('archived'),instance('missing')]},{status:'active',exercises:[instance('active')]},{status:'planned',exercises:[instance('planned')]}];
 assert.deepEqual(M.myRows(library,sessions).map(r=>r.e.id),['done']);assert.equal(M.myRows(library,sessions,'unmapped','renamed').length,0);assert.equal(M.myRows(library,sessions,'unmapped','DONE').length,1);assert.equal(M.myRows(library,sessions,'all','',['empty']).length,0);assert.equal(M.myRows(library,[]).length,0);
});
test('My exercises distinguishes accepted mappings from unaccepted and deferred decisions',()=>{
 const base=id=>({...ex(),id,name:id}),a=M.change(base('accepted'),null,attr([]),false,date,'a'),d=M.change(base('deferred'),null,attr([]),true,date,'d'),both=M.change(a,null,attr([]),true,date,'b');both.id='accepted-with-draft';both.name=both.id;
 const old={...base('legacy'),muscle_attribution:{...attr([]),catalogue_version:'1.0.0'}},pending=base('pending'),library=[a,d,both,old,pending],sessions=[{status:'completed',ended_at:date,exercises:library.map(e=>({exercise_id:e.id,sets:[{completed:true}]}))}];
 assert.deepEqual(M.myRows(library,sessions,'mapped').map(r=>r.e.id),['accepted','accepted-with-draft']);assert.deepEqual(M.myRows(library,sessions,'unmapped').map(r=>r.e.id),['deferred','legacy','pending']);assert.equal(M.myRows(library,sessions,'all').length,5);
});
test('My exercises keeps setup-specific review scopes and recent completed order',()=>{
 const a=M.change(ex(),null,attr([]),false,date,'a'),b={...ex(),id:'older',name:'A older'};a.setup_mappings=[{setup:setup(),muscle_attribution:null,mapping_review:null}];
 const history=[{status:'completed',ended_at:date,exercises:[{exercise_id:a.id,sets:[{completed:true}]}]},{status:'completed',ended_at:'2026-11-01T00:00:00Z',exercises:[{exercise_id:b.id,sets:[{completed:true}]}]}];
 assert.equal(M.myRows([a,b],history,'mapped')[0].setup,null);assert.deepEqual(M.myRows([a,b],history,'unmapped').map(r=>[r.e.id,M.setupKey(r.setup)]),[[a.id,M.setupKey(setup())],[b.id,'default']]);
});
test('library reset clears default and setup decisions, retaining independent history and setup metadata',()=>{
 let e=M.change(ex(),null,attr([role('muscle.rectus_femoris')]),false,date,'first');
 e=M.change(e,setup(),attr([role('muscle.gluteus_maximus')]),true,date,'second');
 e.default_setup=setup();e.archived=true;e.notes='Keep notes';const before=structuredClone(e);
 const reset=M.resetExercise(e,date);assert.deepEqual(e,before);assert(!M.hasMapping(reset));assert.equal(reset.muscle_attribution,null);assert.equal(reset.mapping_review,null);
 assert.deepEqual(reset.default_setup,e.default_setup);assert.deepEqual(reset.setup_mappings[0].setup,e.setup_mappings[0].setup);assert.equal(reset.setup_mappings[0].mapping_review,null);assert.equal(reset.notes,'Keep notes');assert(reset.archived);
 assert.equal(reset.mapping_history.length,4);assert.equal(reset.mapping_history.at(-1).action,'reset');assert.equal(reset.mapping_history.at(-1).before.mapping_review.status,'deferred');
 const restored=M.restore(reset,reset.mapping_history.at(-1),date);assert.equal(M.status(M.scope(restored,setup())),'deferred');
 assert.deepEqual(M.draft(reset).roles,M.proposalDraft(reset).roles);assert.deepEqual(M.resetExercise(reset,date),reset);
});
test('reset history keeps the existing fifty-decision limit and empty accepted mappings count as decisions',()=>{
 const e=ex();e.muscle_attribution=attr([]);e.mapping_history=Array.from({length:50},(_,i)=>({id:String(i)}));assert(M.hasMapping(e));
 const reset=M.resetExercise(e,date);assert.equal(reset.mapping_history.length,50);assert.equal(reset.mapping_history.at(-1).action,'reset');assert.deepEqual(reset.mapping_history.at(-1).before.muscle_attribution.roles,[]);
});
test('role and volume are independent; collection members are selectable without automatic expansion',()=>{
 const a=attr([role('muscle.infraspinatus','none','stabilizing'),role('muscle.serratus_anterior','direct','stabilizing')]);assert.equal(M.validate(a),a);
 for(const id of ['muscle.vastus_medialis','muscle.rhomboid_minor','muscle.subscapularis'])assert(M.options.some(t=>t.entity_id===id));
 assert.throws(()=>M.validate(attr([role('collection.vasti'),role('muscle.vastus_medialis')])));
 assert.throws(()=>M.validate(attr([role('muscle.pectoralis_major'),role('region.pectoralis_major.clavicular')])));
 assert.throws(()=>M.validate(attr([role('muscle.soleus')])));assert.throws(()=>M.validate(attr([role('muscle.triceps_brachii','guessed')])));
});
test('proposals are review-only; old mappings need explicit volume acceptance and empty differs from unknown',()=>{
 const e=ex(),before=structuredClone(e),draft=M.draft(e);assert(draft.roles.length);assert.deepEqual(e,before);assert.equal(M.status(M.scope(e)),'pending');
 e.muscle_attribution={...draft,catalogue_version:'1.0.0',roles:draft.roles.map(({volume,...r})=>r)};assert.equal(M.status(M.scope(e)),'pending');
 const accepted=M.change(e,null,draft,false,date,'revision');assert.equal(M.status(M.scope(accepted)),'mapped');assert.equal(accepted.mapping_history[0].before.muscle_attribution.catalogue_version,'1.0.0');
 assert(M.reviewed(attr([])));assert(!M.reviewed(null));
});
test('defer preserves accepted mapping and edited draft; history supports restoration',()=>{
 const a=M.change(ex(),null,M.draft(ex()),false,date,'r1'),draft=M.draft(a);draft.roles[0].volume='indirect';const deferred=M.change(a,null,draft,true,date,'r2');
 assert.equal(M.status(M.scope(deferred)),'deferred');assert.deepEqual(deferred.muscle_attribution,a.muscle_attribution);assert.deepEqual(M.draft(deferred).roles,draft.roles);
 const restored=M.restore(deferred,deferred.mapping_history.at(-1),date);assert.equal(M.status(M.scope(restored)),'mapped');assert.equal(restored.mapping_history.at(-1).action,'restored');
});
test('setup overrides compare equipment and field identity, preserve default and require explicit reuse for unseen setups',()=>{
 let e=M.change(ex(),null,attr([role('collection.vasti')]),false,date,'r1');e=M.change(e,setup(30),attr([role('muscle.gluteus_maximus','indirect')]),false,date,'r2');
 assert.equal(M.anatomicalRows(M.resolve(e,setup(30)))[0].target_id,'muscle.gluteus_maximus');assert(!M.reviewed(M.resolve(e,setup(45))));assert.equal(M.anatomicalRows(M.resolve(e,{...setup(45),mapping_policy:'default'}))[0].target_id,'collection.vasti');
 const renamed={...setup(30),equipment_name:'New label',confirmed:true};renamed.adjustments[0].label='Renamed angle';assert.equal(M.setupKey(renamed),M.setupKey(setup(30)));
 assert.equal(M.rows([e],[],'mapped').length,2);
});
test('review during workout preserves completed unknown/old mappings and updates only uncompleted sets',()=>{
 const old={catalogue_id:M.catalogue.catalogue_id,catalogue_version:'1.0.0',source:'manual',roles:[{target_id:'collection.vasti',role:'direct'}]};const e=M.change(ex(),null,attr([role('muscle.gluteus_maximus')]),false,date,'r1');
 for(const previous of [null,old]){const instance={id:'i',muscle_attribution:previous,setup:null,sets:[{id:'done',completed:true},{id:'explicit',completed:true,muscle_attribution:null},{id:'future',completed:false}]};const before=structuredClone(instance),next=M.refreshInstance(instance,e);assert.deepEqual(instance,before);assert.deepEqual(next.sets[0].muscle_attribution,previous);assert.equal(next.sets[1].muscle_attribution,null);assert.equal(next.sets[2].muscle_attribution.catalogue_version,'1.1.0');}
});
test('volume deduplicates sets/groups, separates indirect/involvement and never infers unknown history',()=>{
 const a=attr([role('muscle.rectus_femoris'),role('muscle.vastus_medialis'),role('muscle.vastus_lateralis','indirect'),role('muscle.infraspinatus','none','stabilizing')]);
 const s=(id,extra={})=>({id,completed:true,completed_at:date,type:'normal',...extra}),session={id:'s',status:'active',exercises:[{id:'e',muscle_attribution:a,sets:[s('one'),s('one'),s('warm',{type:'warmup'}),s('unknown',{muscle_attribution:null}),s('old',{muscle_attribution:{...a,catalogue_version:'1.0.0'}}),s('none',{muscle_attribution:attr([])}),s('future',{completed_at:new Date(now+1000).toISOString()}),s('unfinished',{completed:false})]}]};
 const v=M.volume([session,session],now);assert.equal(v.eligible,4);assert.equal(v.unknown,2);assert.equal(v.explicitNone,1);assert.equal(v.groups['group.quadriceps'].direct,1);assert.equal(v.groups['group.quadriceps'].indirect,0);assert.equal(v.targets['muscle.vastus_lateralis'].indirect,1);assert.equal(v.groups['group.rotator_cuff'].none,1);assert.equal(v.targets['collection.vasti'].direct,0);
});
test('collection volume never becomes member volume, queue favors active exercises and deferrals persist',()=>{
 const a=attr([role('collection.vasti')]),s={id:'s',status:'completed',exercises:[{id:'e',muscle_attribution:a,sets:[{id:'a',type:'normal',completed:true,completed_at:date}]}]};const v=M.volume([s],now);assert.equal(v.targets['collection.vasti'].direct,1);assert.equal(v.targets['muscle.vastus_medialis'].direct,0);
 const a1={...ex(),id:'z',name:'Z exercise'},a2={...ex(),id:'a',name:'A exercise'},sessions=[{status:'active',exercises:[{exercise_id:'z'}]}];assert.equal(M.rows([a2,a1],sessions)[0].e.id,'z');const d=M.change(a1,null,attr([]),true,date,'r');assert.equal(M.rows([d,a2],sessions,'pending').length,1);assert.equal(M.rows([d,a2],sessions,'deferred')[0].e.id,'z');
});
test('3D recovery uses all contribution weights while exercise shading retains anatomical role',async()=>{
 const A=await import('../static/anatomy/metrics.js'),a=attr([role('muscle.serratus_anterior','direct','stabilizing'),role('muscle.triceps_brachii','none','direct'),role('muscle.infraspinatus','indirect','stabilizing')]);
 const s={id:'s',status:'active',exercises:[{id:'e',muscle_attribution:a,sets:[{id:'a',completed:true,type:'normal',completed_at:date}]}]};
 const r=A.fatigue([s],M.options,now);
 assert.equal(r.targets['muscle.serratus_anterior'].intensity,1);assert.equal(r.targets['muscle.triceps_brachii'].intensity,.3);assert.equal(r.targets['muscle.infraspinatus'].intensity,.6);
 assert.equal(A.exerciseHighlights({muscle_attribution:a},M.options).targets['muscle.serratus_anterior'].role,'stabilizing');
});
test('programming uses set snapshots and reviewed volume independently of anatomical role',()=>{
 const P=require('../static/planner.js'),target='muscle.serratus_anterior',a=attr([role(target,'direct','stabilizing')]);
 const session={id:'s',status:'completed',started_at:'2026-12-07T02:00:00Z',ended_at:date,exercises:[{id:'i',exercise_id:'exercise',muscle_attribution:a,sets:[{id:'old',completed:true,type:'normal',muscle_attribution:null},{id:'new',completed:true,type:'normal',muscle_attribution:a}]}]};
 const data={sessions:[session],exercises:[],plans:[],phases:[]};assert.equal(P.summary(data,'2026-12-07',target,'completed').directSets,1);
 session.exercises[0].sets[1].muscle_attribution=attr([role(target,'none','direct')]);assert.equal(P.summary(data,'2026-12-07',target,'completed').directSets,0);
});
