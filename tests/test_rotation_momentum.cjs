const {test}=require('node:test'),assert=require('node:assert/strict');
const model=()=>import('../static/anatomy/rotation-momentum.js').then(m=>m.createAngularMomentum());
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
function flick(m,speed=5){m.begin(0);for(let t=16;t<=80;t+=16)m.sample(speed*.016,0,t);assert(m.release(80));}
test('rotation stays direct while held; release decelerates to a finite stop',async()=>{
 const m=await model();m.begin(0);m.sample(.4,0,50);assert.equal(m.active,false);assert.deepEqual(m.step(.1),[0,0]);assert(m.release(50));near(m.speed,8);const a=m.step(.05),b=m.step(.05);assert(a[0]>b[0]&&b[0]>0);for(let i=0;i<200;i++)m.step(1/60);assert.equal(m.active,false);assert.deepEqual(m.step(.1),[0,0]);
});
test('gentle cutoff suppresses slow releases and follows size/sensitivity conversion',async()=>{
 for(const size of [280,390,600])for(const sensitivity of [.5,1,2]){
  const gain=Math.PI*2/size*sensitivity,threshold=70*gain;
  for(const px of [25,60,69,71,120]){const m=await model();m.begin(0);m.sample(px*gain*.02,0,20);assert.equal(m.release(20,threshold),px>=70);if(px>=70)near(m.speed,px*gain);}
 }
});
test('tap, stationary hold, cancelled drag and invalid release do not fling',async()=>{
 const m=await model();m.begin(0);assert.equal(m.release(20),false);m.begin(0);m.sample(.5,0,40);assert.equal(m.release(150),false);m.begin(0);m.sample(.001,0,50);assert.equal(m.release(50),false);flick(m);m.cancel();assert.equal(m.active,false);assert.deepEqual(m.step(.1),[0,0]);m.begin(10);m.sample(.2,0,20);assert.equal(m.release(NaN),false);
});
test('terminal speed captures acceleration, braking and reversal without the older average',async()=>{
 for(const end of [2,8,24,-8]){const m=await model();m.begin(0);m.sample(.5,0,16);m.sample(.5,0,32);m.sample(end*.016,0,48);assert(m.release(48));near(m.speed,Math.abs(end));assert.equal(Math.sign(m.step(.001)[0]),Math.sign(end));}
 const m=await model();m.begin(0);m.sample(.5,0,16);m.sample(.004,0,32);assert.equal(m.release(32),false,'gentle finish must suppress an earlier fast drag');
 // A reversal in the final high-frequency sample must not inherit the old sign.
 m.begin(0);m.sample(.5,0,16);m.sample(-.04,0,24);assert(m.release(24));near(m.speed,5);assert(m.step(.001)[0]<0);
});
test('pointer-up latency keeps terminal speed, but an intentional pause suppresses it',async()=>{
 for(const delay of [0,8,16,32]){const m=await model();m.begin(0);m.sample(.16,0,16);assert(m.release(16+delay));near(m.speed,10);}
 const m=await model();m.begin(0);m.sample(.16,0,16);assert(m.release(76));assert(m.speed<5);m.begin(0);m.sample(.16,0,16);assert.equal(m.release(96),false);
});
test('fast flicks retain speed above the old cap and coast farther and longer',async()=>{
 let previous={time:0,distance:0};for(const speed of [2,5,12,24,40]){const m=await model();flick(m,speed);near(m.speed,speed);const initial=m.step(.000001)[0]/.000001;assert(Math.abs(initial-speed)<.001);let time=0,distance=0;while(m.active){distance+=m.step(1/120)[0];time+=1/120;assert(time<10);}assert(time>previous.time&&distance>previous.distance);previous={time,distance};}
});
test('motion is frame-rate independent, including dropped frames and final stopping distance',async()=>{
 const distances=[];for(const fps of [15,30,60,120]){const m=await model();flick(m,24);let x=0;for(let i=0;i<fps*4;i++)x+=m.step(1/fps)[0];assert.equal(m.active,false);distances.push(x);}for(const d of distances)near(d,distances[0]);
 const m=await model();flick(m,24);near(m.step(4)[0],distances[0]);assert.deepEqual(m.step(NaN),[0,0]);assert.deepEqual(m.step(-1),[0,0]);
});
test('a fresh touch discards old momentum; diagonal speed preserves direction',async()=>{
 const m=await model();flick(m);m.begin(200);assert.equal(m.active,false);m.sample(-.08,.06,220);assert(m.release(220));near(m.speed,5);const d=m.step(.1);near(d[0]/d[1],-4/3);
});
test('orbit unwrapping preserves boundary crossings and exact multiple full turns',async()=>{
 const {unwrapAngularDelta}=await import('../static/anatomy/rotation-momentum.js'),turn=Math.PI*2;
 for(const start of [-3,0,3])for(const expected of [-turn*3,-turn,-4,-.3,.3,4,turn,turn*3]){const next=Math.atan2(Math.sin(start+expected),Math.cos(start+expected));near(unwrapAngularDelta(start,next,expected),expected);}
});
