// Test the actual offline guide against only public content, with no workout store.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {createHash}=require('node:crypto');
const folder=path.resolve(__dirname,'../frontend/static');
const window={addEventListener(){}};
const context=vm.createContext({window,URL,document:{currentScript:{src:'http://localhost/guide.js'}}});
for(const id of ['manual-data','axo-bank','axo-language','axo-manual','axo-guide'])
  vm.runInContext(fs.readFileSync(path.join(folder,id+'.js'),'utf8'),context);
const {WorkoutAxoManual:manual,WorkoutManual:data,WorkoutAxoGuide:guide}=window;
const listed=data.entries.filter(e=>e.listed!==false);
const rows=manual.passages(data);
assert.equal(new Set(rows.map(r=>r.entry)).size,listed.length);
assert(rows.length>listed.length);
const pack=path.join(folder,'axo-search/engine-v2');
const seed=fs.readFileSync(path.join(pack,'passages.bin'));
assert.equal(seed.length%416,0);
const digest=createHash('sha256').update(seed).digest('hex');
assert(fs.readFileSync(path.join(pack,'search.js'),'utf8').includes(digest));

// The automatic index does not depend on a curated ID, or expose hidden articles.
const mock={entries:[
  {id:'a',title:'Session playback',category:'Playback',location:'Options',sections:[
    ['Video speed','Choose a frame rate.'],['Contrast adjustment','Turn the dial.']]},
  {id:'b',title:'Weekly review',category:'Review',body:'See a weekly summary.'},
  {id:'c',title:'Hidden preference',category:'Test',listed:false,body:'Private text.'}
]};
const index=manual.compile(mock);
assert.equal(index.inputs().length,3);
assert.equal(index.exact('Hidden preference'),null);
assert.equal(index.exact('What is contrast adjustment?').heading,'Contrast adjustment');
assert.equal(index.choose('Where is video speed?').heading,'Video speed');
assert.equal(index.choose('buy a ticket'),null);
assert.equal(index.rank('playback',[{row:1,score:.88}])[0].p.heading,'Contrast adjustment');
assert.equal(index.choose('playback').page,'clarify');
const input=index.inputs()[1];
mock.entries[0].sections[1][1]='Use the new slider.';
assert.notEqual(manual.compile(mock).inputs()[1],input);

const reply=(q,last)=>{let node=guide.resolve(q,last,!!last);if(guide.unresolved(node))node=guide.fallback(q,last);return node;};
const visible=n=>{const v=guide.view(n);return [v.title,...v.lines].join(' ');};
for(const [question,expected] of [
  ['Can I discard this unfinished session?',/Discard Workout/],
  ['Can I erase a set from this exercise?',/swipe left/i],
  ['How do I fix the start time of a workout?',/Started/],
  ['Can I clone a routine?',/Duplicate Template/],
  ['How do I make dashboard widgets wider?',/bottom right/],
  ['Where can I preview presets?',/Preview layout/],
  ['How can I send a URL in Messages?',/Web link/],
  ['Can I participate in a shared goal?',/Join goal/],
  ['How can I add a friend to our group?',/Add friends/],
  ['How can I recover my unsent chat draft?',/same device|this device/],
  ['Where is the app icon?',/Home Screen/],
  ['How do I change my distance units?',/miles/],
  ['How do I export my exercise lists?',/Export Backup/]
]){
  const n=reply(question); assert.match(visible(n),expected,question);
}
const join=reply('How can I join a group goal?');
assert.match(visible(reply('What happens if I leave it?',join)),/recorded workouts/);
assert.match(visible(reply('Which sets count?',reply('What does the orange line mean?'))),/10 − RIR/);
for(const q of ['How do I add or remove a set?','Can I export or restore collections?',
  'How can I rename or delete a folder?','How can I change the time?','Why is my chart blank?'])
  assert.equal(reply(q).page,'clarify',q);
for(const q of ['Can you copy my routine?','Please join the group for me','I’m busy on Tuesday, what should I do?',
  'How do I delete my account?', 'I do not want to delete this folder']){
  assert.equal(reply(q).page,'referral',q);
}
for(const [q,title] of [['delete a set','Add another set'],['close my account','Remove your profile photo'],
  ['restore a backup','Export history'],['preview a preset','Switch dashboard presets']])
  assert(!manual.compatible(q,{title,terms:[]}),q);
console.log('Manual search checked',listed.length,'listed articles,',rows.length,'sections and the guide boundary.');
