const {test}=require('node:test'),assert=require('node:assert/strict'),S=require('../static/import-sources.js');
test('each source owns its entry and batch review, with no fallback to another parser',async()=>{
 const seen=[],render=()=>'<p>Example</p>',openBatch=async id=>seen.push(id),input={id:'example',name:'Example App',format:'JSON',description:'Workout export',keywords:['sample'],render,openBatch};
 const source=S.register(input);assert.equal(S.get('example'),source);assert.equal(S.require('example').render(),'<p>Example</p>');await S.require('example').openBatch('batch-2');assert.deepEqual(seen,['batch-2']);assert.equal(S.label('example'),'Example App');assert.match(S.searchTerms(),/Example App JSON Workout export sample/);
 input.keywords.push('changed');assert.deepEqual(source.keywords,['sample']);assert(Object.isFrozen(source));assert(Object.isFrozen(source.keywords));const list=S.list();list.length=0;assert.equal(S.list().length,1);
 assert.throws(()=>S.register(input),/already registered/);assert.throws(()=>S.require('unsupported'),/not available/);assert.equal(S.label('unsupported'),'Unavailable source');assert.equal(S.get('unsupported'),undefined);assert.deepEqual(seen,['batch-2']);
});
test('entries need valid identity and implemented entry/review handlers',()=>{
 for(const source of [{id:'planned',name:'Planned',format:'CSV',description:'History'},null,{id:'../bad',name:'Bad',format:'CSV',description:'History',render(){},openBatch(){}}])assert.throws(()=>S.register(source),/need an ID/);
});
test('source metadata takes priority and legacy rules are unambiguous',()=>{
 S.register({id:'legacy',name:'Legacy',format:'CSV',description:'Old records',render(){},openBatch(){},matchesLegacyBatch:b=>b.id==='legacy-1'});
 assert.equal(S.sourceId({id:'legacy-1'}),'legacy');assert.equal(S.sourceId({id:'legacy-1',source:'unsupported'}),'unsupported');assert.equal(S.sourceId({id:'old'},[{import_source:{batch_id:'old',source:'example'}}]),'example');assert.equal(S.sourceId({id:'unknown'}),null);
 S.register({id:'ambiguous',name:'Ambiguous',format:'CSV',description:'Test',render(){},openBatch(){},matchesLegacyBatch:b=>b.id==='legacy-1'});assert.equal(S.sourceId({id:'legacy-1'}),null);
});
