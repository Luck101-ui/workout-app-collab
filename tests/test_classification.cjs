const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('../static/classification.js');
const data=obj=>({get:k=>obj[k]??null});
test('movement suggestions are exact built-in identity; saved selection wins',()=>{
 assert.equal(C.movement({id:'ex-ab-wheel',name:'Ab Wheel'}).id,'rollout');
 assert.equal(C.movement({id:'custom',name:'Ab Wheel'}).id,null);
 assert.equal(C.movement({id:'ex-ab-wheel',name:'Renamed'}).id,null);
 assert.equal(C.movement({id:'ex-ab-wheel',name:'Ab Wheel',movement_family:null}).id,null);
 assert.equal(C.movement({id:'ex-reverse-nordic-curl',name:'Reverse Nordic Curl'}).id,'knee_extension');
 assert.equal(C.movement({id:'ex-pallof-press',name:'Pallof Press'}).id,'trunk_hold');
});
test('manual mapping has provenance; unknown and explicit empty differ',()=>{
 const d={movement_family:'rollout',attribution_status:'mapped','attribution:muscle.rectus_abdominis':'direct'};
 const result=C.read(data(d));assert.equal(result.muscle_attribution.roles[0].target_id,'muscle.rectus_abdominis');assert.equal(result.muscle_attribution.source,'manual');
 assert.equal(C.read(data({...d,attribution_status:'unmapped'})).muscle_attribution,null);
 assert.deepEqual(C.read(data({...d,attribution_status:'none'})).muscle_attribution.roles,[]);
 assert(C.matches(result,'muscle.rectus_abdominis'));assert(!C.matches(result,'unmapped'));
});
test('empty and conflicting mappings rejected; region-unspecified allowed',()=>{
 assert.throws(()=>C.read(data({attribution_status:'mapped'})));
 const d={attribution_status:'mapped','attribution:muscle.pectoralis_major':'direct'};
 assert.equal(C.read(data(d)).muscle_attribution.roles.length,1);
 assert.throws(()=>C.read(data({...d,'attribution:region.pectoralis_major.clavicular':'direct'})));
});
test('custom labels escaped and all user targets selectable',()=>{
 assert.equal(C.targets.length,32);assert.equal(C.options.length,35);
 assert(C.form({name:'<script>'}).includes('Not yet mapped'));
 assert(!C.options.some(t=>t.entity_id==='muscle.soleus'));
});
