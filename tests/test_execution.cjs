const {test}=require('node:test'),assert=require('node:assert/strict'),T=require('../static/tracking.js');
test('execution vocabulary records range, pattern and intent independently from tempo',()=>{
 for(const range of Object.keys(T.executionRanges))assert.equal(T.execution({range}).range,range);
 for(const [control,label] of Object.entries(T.executionControls))assert.equal(T.executionLabel(T.execution({control})),label);
 const cue={range:'lengthened_partial',pulses:true,control:'strict',note:'  triceps; lower half  '};
 assert.deepEqual(T.execution(cue),{...cue,note:cue.note.trim()});assert.equal(cue.note,'  triceps; lower half  ');
 assert.equal(T.executionLabel(T.execution(cue)),'Lengthened partials · Pulses · Strict control');
 assert.equal(T.executionLabel(T.execution(cue),true),'Lengthened partials · Pulses · Strict control · triceps; lower half');
 assert.equal(T.tempo('3-1-x-0'),'3-1-X-0');assert.equal(T.execution({control:'strict'}).range,null);
 assert.equal(T.execution(),null);assert.equal(T.execution({}),null);assert.equal(T.execution({note:'  '}),null);
 assert.equal(T.normalize({}).executionEnabled,true);assert.equal(T.normalize({executionEnabled:false}).executionEnabled,false);
});
test('invalid or contradictory execution annotations are rejected without inventing range or pace',()=>{
 for(const value of [[],1,'slow',true,{tempo:'slow'},{range:'stretch'},{range:'toString'},{range:[]},{range:['full']},{pulses:1},{pulses:null},{note:null},{note:'\0'},{note:'x'.repeat(241)},{control:'slow'},{control:true},{pulses:true},{range:'full',pulses:true}])assert.throws(()=>T.execution(value));
 assert.equal(T.execution({range:'mixed',pulses:true}).pulses,true);
});
