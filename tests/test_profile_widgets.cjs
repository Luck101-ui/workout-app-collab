const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const saved=new Map(),ctx={window:{WorkoutProfile:require('../static/profile.js')},document:{addEventListener(){}},localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}};vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/dashboard.js','utf8'),ctx);vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/profile-widgets.js','utf8'),ctx);const W=ctx.window.WorkoutProfileWidgets,copy=v=>JSON.parse(JSON.stringify(v));
assert.deepEqual(copy(W.normalize(null)),{version:1,widgets:['activity-calendar'],mergedWidgets:[],template:'',week:''});assert.deepEqual(copy(W.normalize({widgets:[]})).widgets,[]);assert.deepEqual(copy(W.normalize({widgets:['recent-history','unknown','recent-history','profile-week']})).widgets,['recent-history','profile-week']);
assert.deepEqual(copy(W.normalize({widgets:['profile-template','profile-week','muscle-distribution','exercise-weight','recent-history','activity-calendar','profile-goals']},true)).widgets,['recent-history','activity-calendar','profile-goals']);
saved.set('workout.profileWidgets','{malformed');assert.deepEqual(copy(W.read()).widgets,['activity-calendar']);saved.set('workout.profileWidgets',JSON.stringify({self:{widgets:[],template:'mine'},'person:friend':{widgets:['recent-history'],template:'private-id'}}));assert.deepEqual(copy(W.read()).widgets,[]);assert.deepEqual(copy(W.read('person:friend')).widgets,['recent-history']);assert.equal(W.catalogue(true).some(w=>['templates','analytics'].includes(w.feature)),false);assert.equal(W.catalogue(true).find(w=>w.id==='recent-history').feature,null);assert.equal(ctx.window.WorkoutDashboard.modules.some(w=>w.id==='recent-history'),false);assert.equal(ctx.window.WorkoutDashboard.widgetSource('activity-calendar'),'basic');console.log('PASS profile migration/defaults, intentional empty layout, malformed preferences, duplicate/unknown IDs, independent friend views and shared-only provider allowlist');

assert.equal(W.catalogue().some(w=>w.id==='goal-progress'),false);assert(W.catalogue().some(w=>w.id==='profile-goals'));

const viewerIds=['muscle-visualiser','muscle-estimated-sets','muscle-recent-work'];
assert.equal(W.catalogue().some(w=>w.feature==='anatomy'),false);
assert(viewerIds.every(id=>ctx.window.WorkoutDashboard.modules.some(w=>w.id===id)));
assert.deepEqual(copy(W.normalize({widgets:['profile-week',...viewerIds,'activity-calendar','recent-history'],template:'saved-template',week:'saved-week'})),{version:1,widgets:['profile-week','activity-calendar','recent-history'],mergedWidgets:[],template:'saved-template',week:'saved-week'});
assert.deepEqual(copy(W.normalize({widgets:viewerIds})).widgets,[]);
console.log('PASS Profile omits muscle viewers and retains other placements, source selections and Dashboard viewer choices');

const D=ctx.window.WorkoutDashboard,options={idsKey:'widgets',definitions:W.catalogue(),allowed:W.catalogue().map(w=>w.id)},initial=W.normalize({widgets:['activity-calendar','recent-history','profile-template','core-overview'],template:'keep-template',week:'keep-week'}),original=JSON.stringify(initial);
const upgraded=W.normalize({...initial,mergedWidgets:[{id:'merge-profile',widgets:['activity-calendar','recent-history']}]});
assert.deepEqual(copy(upgraded),copy(initial));
assert.deepEqual(copy(W.units(upgraded).map(w=>w.id)),copy(initial.widgets));
assert.deepEqual(copy(D.reorderLayout(upgraded,[...initial.widgets].reverse(),options).widgets),copy(initial.widgets).reverse());
