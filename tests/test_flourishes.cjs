const {test}=require('node:test'),assert=require('node:assert/strict');
const F=require('../static/flourishes.js'),A=require('../static/avatars.js');
F.init(()=> 'none',()=> 'axo');
test('only three valid levels; missing, invalid and unknown elements fail neutral',()=>{
 assert.deepEqual(F.levels,['none','minimal','high']);
 for(const bad of [undefined,null,'','HIGH','automatic',{},'__proto__'])assert.equal(F.normalize(bad),'none');
 assert.equal(F.variant('missing','high'),null);assert.equal(F.variant('__proto__','high'),null);
});
test('each registry element declares independent frozen choices for all levels',()=>{
 for(const entry of Object.values(F.registry)){assert.deepEqual(Object.keys(entry),F.levels);assert(Object.isFrozen(entry));}
 assert(Object.isFrozen(F.registry));assert.equal(F.enabled('defaultAvatar','none'),false);
 assert.equal(F.variant('defaultAvatar','minimal'),'axolotl');assert.equal(F.variant('defaultAvatar','high'),'axolotl');
});
test('automatic avatar follows preference without changing stored identity or chosen images',()=>{
 let selected='none';F.init(()=>selected,()=>'axo');const legacy={avatar:'owl',name:'Retained',photo:'data:image/png;base64,YQ=='},before=JSON.stringify(legacy);
 for(selected of F.levels){assert.equal(F.getLevel(),selected);assert.match(A.markup(legacy),selected==='none'?/avatar-neutral/:/avatar-axolotl/);assert.match(A.markup(legacy),/<img src="data:image\/png;base64,YQ=="/);assert.equal(JSON.stringify(legacy),before);}
 for(selected of F.levels){const chosen=A.markup({avatar:'axolotl',avatarChosen:true});assert.match(chosen,/avatar-axolotl/);assert(!chosen.includes('data-flourish='));assert(!A.markup({avatar:'fox',avatarChosen:true}).includes('data-flourish='));}
 selected='none';assert.match(A.markup({avatar:'invalid',avatarChosen:true}),/avatar-neutral/);
});

test('every flourish is gated by theme, including explicit level requests; saved levels survive switches',()=>{
 let theme='graphite',level='high';F.init(()=>level,()=>theme);
 for(theme of ['graphite','midnight','performance','typewriter','unknown',null,undefined])for(level of F.levels){
  assert.equal(F.getLevel(),'none');
  for(const key of Object.keys(F.registry))for(const requested of F.levels)assert.equal(F.variant(key,requested),null);
 }
 theme='axo';level='high';assert.equal(F.getLevel(),'high');assert.equal(F.variant('placedIllustrations'),'placed');
 theme='graphite';assert.equal(F.getLevel(),'none');assert.equal(level,'high');theme='axo';assert.equal(F.getLevel(),'high');
 level='minimal';assert.equal(F.variant('defaultAvatar'),'axolotl');theme='typewriter';assert.equal(F.variant('defaultAvatar'),null);
});
