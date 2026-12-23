const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm'),fs=require('node:fs');
const context={window:{}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/dashboard.js','utf8'),context);const D=context.window.WorkoutDashboard;
test('all four-unit combinations consume the same available height for varied gaps and fractions',()=>{
 for(const gap of [0,8,10,12.5,19])for(const height of [560,574.25,576,620,800.875]){
  const {small:s,medium:m,large:l}=D.fitHeights(height,gap);
  for(const total of [4*s+3*gap,2*m+gap,l+s+gap,m+2*s+2*gap])assert(Math.abs(total-height)<1e-8,JSON.stringify({gap,height,s,m,l,total}));
 }
});
test('the 576px example has a unique consistent solution with 10px gaps',()=>{
 const h=D.fitHeights(576);assert.equal(h.small,136.5);assert.equal(h.medium,283);assert.equal(h.large,429.5);
});
test('short or invalid spaces retain positive readable sizes and gap relationships',()=>{
 for(const available of [0,300,-1,NaN,Infinity]){const h=D.fitHeights(available);assert(h.small>=120);assert.equal(h.medium,2*h.small+10);assert.equal(h.large,3*h.small+20);}
});
