const {test}=require('node:test'),assert=require('node:assert/strict'),T=require('../static/tracking.js');
test('legacy sound and effort migrate, explicit preferences win, and defaults stay metric',()=>{
 assert.deepEqual(T.normalize({}, {sound:false,effortScale:'rir'}),{...T.defaults,unitSystem:'metric',effortScale:'rir',restTimer:true,restSound:false});
 assert.deepEqual(T.normalize({...T.defaults,unitSystem:'imperial',effortScale:'rpe',restTimer:false,restSound:true},{sound:false,effortScale:'rir'}),{...T.defaults,unitSystem:'imperial',effortScale:'rpe',restTimer:false,restSound:true});
 assert.deepEqual(T.normalize({unitSystem:'garbage',effortScale:'garbage'}),T.defaults);
});
test('imperial entry is stored in canonical units and missing values stay missing',()=>{
 assert.equal(T.toStored(100,'weight','imperial'),45.359237);
 assert.equal(T.toStored(3,'distance','imperial'),4.828032);
 assert.equal(T.input(45.359237,'weight','imperial'),100);
 assert.equal(T.input(4.828032,'distance','imperial'),3);
 assert.equal(T.toStored(0,'weight','imperial'),0);
 assert.equal(T.toStored('','weight','imperial'),null);
 assert.equal(T.input(null,'weight','imperial'),'');
 assert.equal(T.toDisplay(8,'reps','imperial'),8);
 assert.equal(T.unit('weight','imperial'),'lb');assert.equal(T.unit('distance','imperial'),'mi');
});
test('rounding display never rewrites canonical history, even when unchanged text is submitted',()=>{
 const kg=80;const display=T.input(kg,'weight','imperial');assert.equal(display,176.37);
 assert.equal(T.entered(String(display),'weight',kg,'imperial'),80);
 assert.equal(T.entered('100','weight',kg,'imperial'),45.359237);
 assert.equal(T.entered('','weight',kg,'imperial'),null);
 assert.equal(T.entered(T.input(45.359237,'weight','metric'),'weight',45.359237,'metric'),45.359237);
});

test('workout effort entry defaults to logged and preserves only the explicit target preference',()=>{
 assert.equal(T.normalize({}).effortEntry,'logged');assert.equal(T.normalize({effortEntry:'target'}).effortEntry,'target');assert.equal(T.normalize({effortEntry:'invalid'}).effortEntry,'logged');
});

// Older saved preferences become one combined switch without rewriting records.
test('advanced measures migrate either old control and an explicit combined switch wins',()=>{
 for(const [value,enabled] of [[{},true],[{executionEnabled:true,tempoEnabled:false},true],[{executionEnabled:false,tempoEnabled:true},true],[{executionEnabled:false,tempoEnabled:false},false],[{advancedSetMeasures:false,tempoEnabled:true,executionEnabled:true},false],[{advancedSetMeasures:true,tempoEnabled:false,executionEnabled:false},true]]){
  const before=JSON.stringify(value),p=T.normalize(value);assert.equal(p.advancedSetMeasures,enabled);assert.equal(p.tempoEnabled,enabled);assert.equal(p.executionEnabled,enabled);assert.equal(JSON.stringify(value),before);
 }
});
