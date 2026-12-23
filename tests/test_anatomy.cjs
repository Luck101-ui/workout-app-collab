const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const mapping=require('../static/anatomy/mapping.json'),structures=require('../static/anatomy/assets/structures.json'),names=new Set(structures.map(s=>s.name));
const load=()=>import('../static/anatomy/metrics.js');const now=Date.parse('2026-12-03T08:00:00Z'),hour=3600000;
const attr=(roles=[{target_id:'muscle.triceps_brachii',role:'direct'}])=>({catalogue_id:mapping.catalogue_id,catalogue_version:'1.0.0',source:'manual',roles});
const set=(id,fields={})=>({id,completed:true,completed_at:new Date(now-hour).toISOString(),type:'normal',...fields});
const session=(sets,fields={})=>({id:'s',status:'completed',started_at:new Date(now-2*hour).toISOString(),exercises:[{id:'e',muscle_attribution:attr(),sets}],...fields});
test('all selected targets have verified asset names; exclusions and partial coverage explicit',()=>{
 assert.equal(mapping.targets.length,79);assert.equal(new Set(mapping.targets.map(t=>t.entity_id)).size,79);
 for(const t of mapping.targets){assert(t.names.length||t.coverage==='unavailable');assert.equal(t.names.length,new Set(t.names).size);for(const n of t.names)assert(names.has(n),n);}
 const wrist=mapping.targets.find(t=>t.entity_id==='collection.wrist_flexors');assert(!wrist.names.some(n=>/digitorum/i.test(n)));
 const calf=mapping.targets.find(t=>t.entity_id==='muscle.gastrocnemius');assert(!calf.names.some(n=>/soleus/i.test(n)));
 assert.equal(mapping.targets.find(t=>t.entity_id==='collection.neck_flexors').coverage,'partial');
 const pec=mapping.targets.find(t=>t.entity_id==='muscle.pectoralis_major');assert(pec.fallback);assert(pec.names.some(n=>n.includes('Clavicular'))&&pec.names.some(n=>n.includes('Sternocostal')));
});
test('recency uses saved attributed working sets, includes active checked sets and keeps roles separate',async()=>{
 const M=await load(),roles=[{target_id:'muscle.triceps_brachii',role:'direct'},{target_id:'region.deltoid.anterior',role:'assisting'}];
 const s=session([set('one',{muscle_attribution:attr(roles)}),set('two',{muscle_attribution:attr(roles)}),set('warm',{type:'warmup'}),set('incomplete',{completed:false}),set('future',{completed_at:new Date(now+hour).toISOString()}),set('old',{completed_at:new Date(now-73*hour).toISOString()})],{status:'active'});
 const r=M.exposure([s],mapping.targets,now,72);assert.equal(r.eligible,2);assert.equal(r.targets['muscle.triceps_brachii'].direct,2);assert.equal(r.targets['region.deltoid.anterior'].assisting,2);assert.equal(r.targets['region.deltoid.anterior'].intensity,0);assert(Math.abs(r.targets['muscle.triceps_brachii'].intensity-71/72)<1e-8);
 assert.equal(M.exposure([{...s,status:'cancelled'}],mapping.targets,now).eligible,0);
});
test('unknown, explicit null, explicit none and broad fallback never become invented region data',async()=>{
 const M=await load();const s=session([set('unknown',{muscle_attribution:null}),set('none',{muscle_attribution:attr([])}),set('whole',{muscle_attribution:attr([{target_id:'muscle.pectoralis_major',role:'direct'}])})]);
 const r=M.exposure([s],mapping.targets,now);assert.equal(r.unknown,1);assert.equal(r.explicitNone,1);assert.equal(r.targets['muscle.pectoralis_major'].direct,1);assert.equal(r.targets['region.pectoralis_major.clavicular'].direct,0);
 const unmapped=session([set('u')]);delete unmapped.exercises[0].muscle_attribution;assert.equal(M.exposure([unmapped],mapping.targets,now).unknown,1);
});
test('duplicate records count once, invalid catalogue is unknown, library preview never uses proposals',async()=>{
 const M=await load(),s=session([set('same'),set('same'),set('invalid',{muscle_attribution:{...attr(),catalogue_version:'99'}})]);const before=JSON.stringify(s),r=M.exposure([s,s],mapping.targets,now);
 assert.equal(r.eligible,2);assert.equal(r.targets['muscle.triceps_brachii'].direct,1);assert.equal(r.unknown,1);assert.equal(JSON.stringify(s),before);
 assert.equal(M.exerciseHighlights({id:'ex-leg-press',name:'Leg Press'},mapping.targets).status,'unmapped');assert.equal(M.exerciseHighlights({muscle_attribution:attr([])},mapping.targets).status,'none');
});
test('optional asset download is separate from core shell installation',()=>{
 const sw=fs.readFileSync('./static/sw.js','utf8');const files=sw.slice(sw.indexOf('const FILES='),sw.indexOf("self.addEventListener('install'"));assert(!files.includes('ecorche'));assert(sw.includes("const ANATOMY_CACHE='workout-anatomy-"));
});

test('browsing regions distinguish femoris from facial oris muscles',async()=>{
 const {anatomicalInventory,searchAnatomy}=await import('../static/anatomy/inventory.js');const inventory=anatomicalInventory(structures);
 for(const item of inventory.filter(s=>/femoris/.test(s.id)))assert.equal(item.region,/quadratus/.test(item.id)?'Hips & glutes':'Thighs',item.id);
 assert(searchAnatomy(inventory,'rectus femoris','Thighs').length);
 for(const item of inventory.filter(s=>/\boris\b/.test(s.id)))assert.equal(item.region,'Head & neck',item.id);
});

test('Visible muscles keeps superficial neck/body structures and excludes head, feet, deep/mixed/tissue entries',async()=>{
 const {anatomicalInventory,searchAnatomy,SUPERFICIAL_REGION}=await import('../static/anatomy/inventory.js'),inventory=anatomicalInventory(structures),before=JSON.stringify(inventory);
 const list=searchAnatomy(inventory,'',SUPERFICIAL_REGION,true);assert(list.length>0&&list.length<inventory.length);assert(list.every(s=>s.kind!=='Associated tissue'&&s.layers.every(l=>l==='superficial muscles')));assert(list.some(s=>s.id==='rectus femoris'));assert(!list.some(s=>s.id==='subscapularis'));
 const neck=['omohyoid','splenius capitis','sternocleidomastoid','sternohyoid','sternothyroid','thyrohyoid'];
 assert.deepEqual(list.filter(s=>s.region==='Head & neck').map(s=>s.id).sort(),neck);
 assert(!list.some(s=>s.region==='Feet'));
 const expected=inventory.filter(s=>s.kind!=='Associated tissue'&&s.layers.length>0&&s.layers.every(l=>l==='superficial muscles')&&s.region!=='Feet'&&(s.region!=='Head & neck'||neck.includes(s.id)));
 assert.deepEqual(new Set(list.map(s=>s.id)),new Set(expected.map(s=>s.id)));
 for(const id of ['frontalis','superficial part of masseter','orbicularis oris','abductor hallucis','flexor digitorum brevis']){
  assert.equal(searchAnatomy(inventory,id,SUPERFICIAL_REGION,true).length,0,id);
  assert(searchAnatomy(inventory,id,'').some(s=>s.id===id),id+' remains in All regions');
 }
 for(const id of ['sternocleidomastoid','splenius capitis','rectus femoris','tibialis anterior','fibularis longus'])assert(list.some(s=>s.id===id),id+' stays in the collection');
 assert.equal(searchAnatomy(inventory,'subscapularis',SUPERFICIAL_REGION).length,0);assert.equal(searchAnatomy(inventory,'rectus femoris',SUPERFICIAL_REGION).length,1);assert(searchAnatomy(inventory,'subscapularis','').length);
 const mixed={...list[0],id:'mixed',layers:['superficial muscles','deep muscles']};assert(!searchAnatomy([mixed],'',SUPERFICIAL_REGION).length);assert.equal(JSON.stringify(inventory),before);
});
