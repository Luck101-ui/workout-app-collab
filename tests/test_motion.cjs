const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function harness(reduce=false){let time=0;const animations=[];const context={window:{innerHeight:844,matchMedia:()=>({matches:reduce}),addEventListener(){}},document:{},performance:{now:()=>time},getComputedStyle:node=>({transform:node.transform||'none',backgroundColor:'rgba(0,0,0,.5)'}),DOMMatrix:class{constructor(transform){this.m42=Number(transform.match(/translateY\(([-.0-9]+)px\)/)?.[1]||0);}},Map};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/motion.js','utf8'),context);const node={offsetHeight:700,getBoundingClientRect:()=>({top:144}),animate(frames,options){const anim={frames,options};animations.push(anim);return Object.assign(anim,{finished:Promise.resolve(),cancel(){anim.cancelled=true;}});}};return {motion:context.window.WorkoutMotion,node,animations,setTime:n=>{time=n;}};}
test('navigation animation does not replay on ordinary rerenders and respects new screens',()=>{const h=harness();h.motion.enter(h.node,'history');assert.equal(h.animations.length,1);h.setTime(250);h.motion.enter(h.node,'history');assert.equal(h.animations.length,1);h.motion.enter(h.node,'exercises');assert.equal(h.animations.length,2);assert.equal(h.animations[1].options.duration,220);});
test('a rerender during navigation continues the remaining transition instead of restarting',()=>{const h=harness();h.motion.enter(h.node,'history');h.setTime(90);h.motion.enter(h.node,'history');assert(Math.abs(h.animations[1].options.duration-130)<.001);assert(h.animations[1].frames[0].opacity>.3);});
test('Reduce Motion skips transitions, including dismissal',async()=>{const h=harness(true);let closed=false;h.motion.enter(h.node,'history');await h.motion.dismiss(h.node,()=>{closed=true;});assert.equal(h.animations.length,0);assert(closed);});
test('dismiss waits for its short exit animation before committing',async()=>{const h=harness();let complete,closed=false;h.node.animate=()=>({finished:new Promise(r=>{complete=r;})});const pending=h.motion.dismiss(h.node,()=>{closed=true;});assert(!closed);complete();await pending;assert(closed);});

test('explicit reduced motion overrides a non-reduced device and Follow device restores its behavior',async()=>{const h=harness();h.motion.configure('reduce');assert(h.motion.reduced());h.motion.enter(h.node,'one');let closed=false;await h.motion.dismiss(h.node,()=>closed=true);assert(closed);assert.equal(h.animations.length,0);h.motion.configure('system');assert(!h.motion.reduced());h.motion.enter(h.node,'two');assert.equal(h.animations.length,1);const os=harness(true);os.motion.configure('system');assert(os.motion.reduced());os.motion.enter(os.node,'screen');assert.equal(os.animations.length,0);});

test('grabber sheets enter from below the viewport and rerenders retain the easing timeline',()=>{const h=harness();h.motion.enter(h.node,'details','sheet');const first=h.animations[0];assert.equal(first.frames[0].transform,'translateY(700px)');assert.equal(first.options.duration,440);h.setTime(120);h.motion.enter(h.node,'details','sheet');assert(first.cancelled);assert.equal(h.animations[1].currentTime,120);assert.deepEqual(h.animations[1].frames,first.frames);h.setTime(450);h.motion.enter(h.node,'details','sheet');assert.equal(h.animations.length,2);h.motion.reset('sheet');h.motion.enter(h.node,'details','sheet');assert.equal(h.animations[2].currentTime,0);});
test('short centred planner sheets also start below the bottom edge; reduced motion remains immediate',()=>{const h=harness();h.node.offsetHeight=200;h.node.getBoundingClientRect=()=>({top:322});h.motion.enter(h.node,'planner','planner-sheet');assert.equal(h.animations[0].frames[0].transform,'translateY(522px)');const reduced=harness(true);reduced.motion.enter(reduced.node,'details','sheet');assert.equal(reduced.animations.length,0);});

function exitHarness(){
 const h=harness();let finish,reject;
 Object.assign(h.node,{isConnected:true,matches:()=>true,getAnimations:()=>h.animations,animate(frames,options){const a={frames,options,finished:new Promise((ok,no)=>{finish=ok;reject=no;}),cancel(){reject();}};h.animations.push(a);return a;}});
 return Object.assign(h,{finish:()=>finish()});
}
test('sheet exit slides fully below the viewport, keeps opacity and commits only after finishing',async()=>{
 const h=exitHarness();h.node.offsetHeight=200;h.node.getBoundingClientRect=()=>({top:322});let closed=0;
 const pending=h.motion.dismiss(h.node,()=>closed++);assert.equal(closed,0);assert(h.motion.sheetBusy());
 assert.equal(h.animations[0].frames.at(-1).transform,'translateY(524px)');assert(!('opacity' in h.animations[0].frames[0]));
 await h.motion.dismiss(h.node,()=>closed++);assert.equal(h.animations.length,1);
 h.finish();await pending;assert.equal(closed,1);assert(!h.motion.sheetBusy());
});
test('interrupted sheet exit cannot commit stale removal',async()=>{
 const h=exitHarness();let closed=false;const pending=h.motion.dismiss(h.node,()=>closed=true);
 h.motion.cancelDismiss(h.node);await pending;assert(!closed);assert(!h.motion.sheetBusy());
});
test('Reduce Motion enabled during exit still completes the requested dismissal',async()=>{
 const h=exitHarness();let closed=false;const pending=h.motion.dismiss(h.node,()=>closed=true);
 h.motion.configure('reduce');await pending;assert(closed);assert(!h.motion.sheetBusy());
});
