const {test}=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');const {randomUUID}=require('node:crypto');
const context={window:{WorkoutSetupApplication:{exerciseSetupsEnabled:()=>true},WorkoutSetupContext:require('../static/setup-context.js')},document:{addEventListener(){},querySelector(){return null;}},crypto:{randomUUID},structuredClone};vm.createContext(context);vm.runInContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/setup.js','utf8'),context);const model=context.window.WorkoutSetup;
test('duration correction holds start fixed, supports fractional minutes, and rejects invalid or future ends',()=>{
 const start='2026-11-26T00:00:00.000Z',now=Date.parse('2026-11-26T02:00:00.000Z');
 assert.equal(model.durationEnd(start,'30',now),'2026-11-26T00:30:00.000Z');assert.equal(model.durationEnd(start,'30.5',now),'2026-11-26T00:30:30.000Z');
 for(const n of ['',-1,0,Infinity,'bad',121])assert.throws(()=>model.durationEnd(start,n,now));
});
test('copying a setup never carries actual confirmation or aliases historical values',()=>{
 const original={equipment_id:'machine',confirmed:true,adjustments:[{id:'pad',value:7}]};const copy=model.suggestion(original);assert.equal(copy.confirmed,false);copy.adjustments[0].value=8;assert.equal(original.adjustments[0].value,7);
});
test('field suggestions distinguish degrees from printed positions and use stable unique identifiers',()=>{
 const fields=model.fieldsFor({name:'Back Extension',category:'Bodyweight'});assert.equal(fields[0].unit,'degrees');assert.equal(fields[1].unit,'position');assert.notEqual(fields[0].id,fields[1].id);
 const leg=model.fieldsFor({name:'Leg Extension',category:'Machine'});assert(leg.every(f=>f.unit==='position'));
});
test('remembered values are specific to exercise and equipment and only come from confirmed completed sets',()=>{
 const setup=(id,value,confirmed=true)=>({equipment_id:id,equipment_name:id,confirmed,adjustments:[{id:'pad',value}]});
 const data={sessions:[{id:'past',status:'completed',started_at:'2026-11-26',exercises:[{exercise_id:'leg',sets:[{completed:true,setup:setup('a',4)},{completed:true,setup:setup('b',7)},{completed:true,setup:setup('b',9,false)}]}]}]};
 model.init({getData:()=>data,editor:()=>null});assert.equal(model.lastSetup('leg','a').adjustments[0].value,4);assert.equal(model.lastSetup('leg','b').adjustments[0].value,7);assert.equal(model.lastSetup('other','a'),null);assert.equal(model.lastSetup('leg','c'),null);
});
test('common per-set setup displays without an exercise default and never mutates records',()=>{
 const setup={equipment_id:'bench',equipment_name:'Gym bench',confirmed:true,adjustments:[{id:'seat',label:'Seat',unit:'position',value:2}]};
 const ex={id:'exercise',setup:null,sets:[{setup:structuredClone(setup)},{setup:structuredClone(setup)}]};const before=JSON.stringify(ex);
 model.init({esc:String,button:(action,label)=>`<button>${label}</button>`});
 assert.equal(model.commonSetup(ex).equipment_id,'bench');assert.match(model.card(ex,false,false),/Gym bench · Seat 2/);assert.match(model.card(ex,false,false),/Setup/);assert.equal(JSON.stringify(ex),before);
 ex.sets[1].setup.adjustments[0].value=3;assert.equal(model.commonSetup(ex),null);assert.match(model.card(ex,false,false),/Set setups vary/);
 ex.sets[1].setup=null;assert.equal(model.commonSetup(ex),null);
 ex.sets.pop();assert.equal(model.commonSetup(ex).equipment_id,'bench');
 ex.sets[0].setup.confirmed=false;assert.equal(model.commonSetup(ex).confirmed,false);
 ex.sets=[];assert.equal(model.commonSetup(ex),null);
});
test('equipment field definitions update defaults without rewriting saved snapshots or guessing unmatched values',()=>{
 const old={equipment_id:'old',equipment_name:'Bench',confirmed:false,adjustments:[{id:'unknown',label:'Adjustment',unit:'position',value:7}]};const data={exercises:[{id:'curl',default_setup:old}],equipment:[{id:'old',name:'Bench',archived:true,adjustments:[]},{id:'current',name:'Bench',archived:false,adjustments:[{id:'back',label:'Backrest position',unit:'position'},{id:'seat',label:'Seat position',unit:'position'}]}]};model.init({getData:()=>data});const result=model.defaultSetup('curl');assert.equal(result.equipment_id,'current');assert.equal(result.adjustments.length,2);assert.equal(result.adjustments[0].value,null);assert.equal(old.adjustments[0].value,7);assert.equal(old.equipment_id,'old');
});
test('previous values isolate exercise, equipment, component and units across defaults, history, templates and active editor',()=>{
 const field={id:'back',unit:'position'},snap=(value,equipment_id='bench',id='back',unit='position')=>({equipment_id,adjustments:[{id,unit,value}]});
 const instance=(exercise_id,value)=>({exercise_id,setup:snap(value),sets:[{setup:snap(value)}]});
 const data={exercises:[{id:'incline',default_setup:snap(5)},{id:'curl',default_setup:snap(7)}],templates:[{exercises:[instance('incline',2),instance('curl',9)]}],sessions:[{status:'completed',exercises:[instance('incline',3),instance('curl',8)]},{status:'discarded',exercises:[instance('incline',99)]}]};
 const ed={entity:{exercises:[instance('incline',0),instance('curl',6)]}},before=JSON.stringify([data,ed]);model.init({getData:()=>data,editor:()=>ed});
 assert.deepEqual(Array.from(model.previousValues('bench',field,'incline')),[0,2,3,5]);assert.deepEqual(Array.from(model.previousValues('bench',field,'curl')),[6,7,8,9]);
 for(const args of [['bench',field],['other',field,'incline'],['bench',{id:'seat',unit:'position'},'incline'],['bench',{id:'back',unit:'degrees'},'incline'],['bench',field,'new-exercise']])assert.deepEqual(Array.from(model.previousValues(...args)),[]);
 assert.equal(JSON.stringify([data,ed]),before);
});
test('execution and applicability distinguish common setups without rewriting historical suggestions',()=>{
 const base={equipment_id:'bench',equipment_name:'Bench',confirmed:true,adjustments:[],execution:{style:'hip_hinge'},mapping_policy:'default'},other={...structuredClone(base),execution:{style:'spinal_extension'}};
 assert.equal(model.commonSetup({sets:[{setup:base},{setup:other}]}),null);assert.equal(model.commonSetup({sets:[{setup:base},{setup:{...base,mapping_policy:'review'}}]}),null);
 const data={exercises:[{id:'ex',default_setup:base}],equipment:[{id:'bench',name:'Bench renamed',adjustments:[]}]};model.init({getData:()=>data});const same=model.defaultSetup('ex');assert.equal(same.execution.style,'hip_hinge');assert.equal(same.mapping_policy,'default');assert.equal(same.confirmed,false);
 data.equipment[0].adjustments.push({id:'pad',label:'Pad',unit:'position'});assert.equal(model.defaultSetup('ex').mapping_policy,'review');assert.equal(base.mapping_policy,'default');assert.equal(base.adjustments.length,0);
});
test('selecting shared equipment restores only this exercise default ahead of history',async()=>{
 const field={id:'back',label:'Backrest',unit:'position'},snap=(equipment_id,value)=>({equipment_id,equipment_name:equipment_id,adjustments:[{...field,value}]}),ex={id:'instance',exercise_id:'incline',name:'Incline press',category:'Dumbbell',setup:snap('other',1),sets:[]};
 const data={equipment:[{id:'bench',name:'Bench',adjustments:[field]},{id:'other',name:'Other',adjustments:[field]}],exercises:[{id:'incline',default_setup:snap('bench',5)},{id:'curl',default_setup:snap('bench',7)}],sessions:[],templates:[]};let html='';model.init({getData:()=>data,editor:()=>({kind:'session',entity:{status:'active',exercises:[ex]}}),exercise:()=>ex,openModal(){},renderModal(){html=model.markup();},esc:String,button:()=>'',sheet:(title,body)=>body});
 await model.handleAction('equipment-setup',{exId:ex.id});await model.handleAction('equipment-reuse',{equipmentId:'bench'});assert.match(html,/data-setup-value="0"[^>]*value="5"/);assert.doesNotMatch(html,/<option value="\d+">7<\/option>/);assert.equal(ex.setup.adjustments[0].value,1);
});
