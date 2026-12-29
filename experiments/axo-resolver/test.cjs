const assert=require('node:assert/strict');
const test=require('node:test');
const {corpus}=require('./index.cjs');
const {compile}=require('./resolver.cjs');
const resolve=compile(corpus.passages);

test('timer directions, an ambiguous request, and a follow-up work offline',()=>{
  const extend=resolve('Can I extend my rest timer?').response;
  assert.equal(extend.entry,'action.timer-plus');
  assert.match(extend.text,/Add 15 seconds/);
  assert.equal(resolve('Actually stop the countdown').response.entry,'action.timer-stop');
  assert.equal(resolve('No, every time I finish a set',{previous:extend.entry}).response.entry,'action.rest-options');
  const ambiguous=resolve('Change my rest timer').response;
  assert.equal(ambiguous.kind,'clarification');
  assert.equal(resolve('Change my rest timer',{choice:ambiguous.choices[1].entry}).response.entry,'action.rest-options');
  assert.notEqual(resolve('Reset the rest of the collection filters').response.entry,'action.rest-options');
});

test('answer uses the task passage; no-match questions have no direct answer',()=>{
  const result=resolve('How do I add a widget to my training screen?').response;
  assert.equal(result.source,'guide/add-widget/how');
  assert.match(result.text,/sliders/);
  assert.equal(resolve('Weather in Paris this weekend?').response.kind,'suggestions');
  assert.throws(()=>resolve('  '),/question/);
});
