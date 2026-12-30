const assert=require('node:assert/strict');
const {exercise,complete,boundary,subscription}=require('../frontend/static/axo-language.js');
const exercises=[{name:'Goblet Squat',id:'g'},{name:'Bench Press (Dumbbell)',id:'db'},
  {name:'Bench Press (Barbell)',id:'bb'},{name:'Squat',archived:true,id:'old'}];
const read=text=>exercise(text,exercises);
assert.equal(read('Explain gobelt squat').exerciseId,'g');
assert.equal(read('how do I do a db bench press?').exerciseId,'db');
assert.deepEqual(read('bench press').candidates.sort(),['bb','db']);
assert.deepEqual(complete('gobl',exercises),['Goblet Squat']);
assert.equal(subscription('Why Stats Pro?').plan,'stats');
assert.equal(subscription('Which Pro plan fits me?').topic,'pro');
for(const question of ['what should i do today','review my last workout','build muscle three days a week','can you make a weekly plan','how many reps should i do','im busy on tuesday what do i do','should i skip leg day','move my workout to friday','log my sets','how heavy should i lift','can you pin my routine','please vote in my group poll','rename my template folder','could you extend my timer','reorder my exercises']){
  assert.equal(boundary(question)?.page,'referral',question);
}
for(const question of ['how do i move my workout from tuesday to friday','what is rir','how can i edit my last workout','how do i start a workout today','how can i add sets','which sets count','where do i find my plan','how can i pin a template','where can i vote in a poll','how do i reorder exercises']){
  assert.equal(boundary(question),null,question);
}
console.log('Axo language checks passed');
