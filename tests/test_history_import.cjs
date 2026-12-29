const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),cp=require('node:child_process');
const M=require('../static/import-model.js'),A=require('../static/analytics/shared.js'),D=require('../static/exercise-details.js');
const header='Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE\r\n';
const row='2026-11-20 10:00:00,Session,1h,Odd Row,1,100,8,,,"Grip, ""neutral""\nsecond line",,8.5\r\n';
test('local and server parsing agree on quoted text, blank lines, rows and workout fingerprints',async()=>{
 const text='\ufeff'+header+'\r\n'+row+row;const model=await M.inspect(text);
 const parsed=JSON.parse(cp.execFileSync('python3',['-B','-c','import sys,json;from history_import import parse;p=parse(sys.stdin.read());print(json.dumps({"key":p["workouts"][0]["key"],"rows":[r["_row"] for r in p["rows"]]}))'],{input:text,encoding:'utf8'}));
 assert.equal(model.workouts[0].key,parsed.key);assert.deepEqual(model.rows.map(r=>r._row),parsed.rows);assert.equal(model.counts.sets,2);assert.match(model.rows[0].Notes,/neutral"\nsecond/);
 for(const malformed of [header+'"unfinished',header+row.replace(',100,',',"100"oops,'),'wrong header\n'])assert.throws(()=>M.csv(malformed));
});
test('unknown dates, unreviewed identities and unknown measurements never become performance records',()=>{
 const s={id:'s',name:'Test',status:'completed',started_at:'2026-11-20T02:00:00Z',ended_at:'2026-11-20T03:00:00Z',import_source:{date_confirmed:false,duration_confirmed:false},exercises:[{id:'e',exercise_id:'row',measurement:'weight_reps',import_source:{comparison:false},sets:[{id:'set',completed:true,type:'normal',weight:100,reps:8,setup:null,import_source:{uncertain:true}}]}]};
 assert.equal(A.records([s]).length,0);s.import_source.date_confirmed=true;assert.equal(A.records([s]).length,0);s.exercises[0].import_source.comparison=true;assert.equal(A.records([s]).length,0);s.exercises[0].sets[0].import_source.uncertain=false;assert.equal(A.records([s]).length,1);assert.equal(D.filterRecords([s],'row').length,1);
 const window={WorkoutAnalytics:A,WorkoutTimePeriods:require('../static/time-periods.js')};vm.runInNewContext(fs.readFileSync('./static/analytics/core.js','utf8'),{window});s.import_source.date_confirmed=false;assert.equal(window.WorkoutCoreAnalytics.overview([s],30,Date.parse('2026-11-21')).workouts,0);assert.equal(window.WorkoutCoreAnalytics.weekly([s],Date.parse('2026-11-21')).reduce((n,b)=>n+b.count,0),0);
});
test('repeating imported history strips provenance and does not mutate the source',()=>{
 const code=fs.readFileSync('./static/app.js','utf8'),fn=code.slice(code.indexOf('function freshInstances('),code.indexOf('\n',code.indexOf('function freshInstances(')));
 const source=[{id:'old',exercise_id:'row',import_source:{batch_id:'original'},sets:[{weight:null,reps:8,import_source:{uncertain:true}}]}],before=JSON.stringify(source),ctx={window:{},exerciseSetupsEnabled:()=>true,clone:x=>structuredClone(x),attributionDefault:x=>x,id:()=>Math.random().toString(),newSet:s=>({weight:s.weight,reps:s.reps,completed:false})};vm.createContext(ctx);vm.runInContext(fn,ctx);
 const repeated=ctx.freshInstances(source);assert.equal(repeated[0].import_source,undefined);assert.equal(repeated[0].sets[0].import_source,undefined);assert.equal(JSON.stringify(source),before);
});
test('profile totals and previous-workout suggestions respect uncertainty',()=>{
 const P=require('../static/profile.js'),now=Date.parse('2026-11-21T10:00:00Z'),s={id:'s',status:'completed',started_at:'2026-11-20T02:00:00Z',ended_at:'2026-11-20T02:00:00Z',import_source:{date_confirmed:false,duration_confirmed:false},exercises:[{exercise_id:'row',measurement:'weight_reps',import_source:{comparison:false},sets:[{completed:true,type:'normal',weight:100,reps:8,import_source:{uncertain:false}}]}]};
 assert.equal(P.totals([s],'all',now).workouts,0);s.import_source.date_confirmed=true;const t=P.totals([s],'all',now);assert.equal(t.volume,0);assert.equal(t.missingLoads,1);assert.equal(t.missingDurations,1);
 const code=fs.readFileSync('./static/app.js','utf8'),fn=code.slice(code.indexOf('function previousInstance('),code.indexOf('\n',code.indexOf('function previousInstance('))),ctx={sessions:()=>[s]};vm.createContext(ctx);vm.runInContext(fn,ctx);assert.equal(ctx.previousInstance('row',null,true),null);assert.equal(ctx.previousInstance('row').sets[0].weight,100);s.exercises[0].import_source.comparison=true;assert.equal(ctx.previousInstance('row',null,true).sets[0].weight,100);
});

test('review separates recognised movements from uncertain source values',()=>{
 const e={name:'Chest Dip',rows:[{'Set Order':'1',Weight:'82'}]},library=[{id:'dip',measurement:'reps'},{id:'weighted',measurement:'weighted_bodyweight'}];
 assert.equal(M.reviewState(e,{action:'map',target_id:'dip',weight_mode:'unknown'},library).kind,'load');
 assert.equal(M.reviewState(e,{action:'map',target_id:'dip',weight_mode:'bodyweight_only',load_review:true},library).kind,'resolved');
 assert.equal(M.reviewState(e,{action:'map',target_id:'weighted',weight_mode:'added_load',load_review:true},library).kind,'resolved');
 assert.equal(M.reviewState(e,{action:'skip',load_review:true},library).kind,'excluded');
 assert.equal(M.reviewState(e,{action:'defer',keep_unresolved:true},library).kind,'identity');
 assert.equal(M.reviewState({...e,rows:[{'Set Order':'Rest Timer',Weight:'82'},{'Set Order':'1',Weight:'0'}]},{action:'map',target_id:'dip'},library).kind,'resolved');
});

test('Strong can match renamed seed destinations without guessing the equipment of a bare historical name',async()=>{
 const catalogue=require('../static/import-catalogue.json'),identity=require('../static/exercise-identity.js');
 const library=require('../seed_exercises.json').map(e=>({...e,version:1}));
 const names=['Leg Extension (Single Leg)','Romanian Deadlift','Romanian Deadlift (Barbell)'];
 const file=header+names.map(n=>row.replace('Odd Row',n)).join('');
 const targets=async list=>(await M.inspect(file,list,catalogue,identity)).exercises.map(e=>e.suggested_id);
 assert.deepEqual(await targets(library),['ex-single-leg-extension',undefined,'ex-romanian-deadlift']);
 const old=library.map(e=>e.id==='ex-single-leg-extension'?{...e,name:'Single Leg Extension'}:e);
 assert.deepEqual(await targets(old),['ex-single-leg-extension',undefined,'ex-romanian-deadlift']);
 assert.equal((await targets(old.map(e=>({...e,category:'Other'}))))[0],undefined);
 assert.deepEqual(M.importTargets([{id:'projected'},{id:'archived',version:3,archived:true},{id:'saved',version:1}]),[{id:'saved',version:1}]);
});
test('a legacy server guess is held for equipment review and previous choices survive',()=>{
 const catalogue=require('../static/import-catalogue.json'),name='Romanian Deadlift';
 const d={action:'map',target_id:'ex-romanian-deadlift',match_origin:'automatic'};
 const preview={decisions:{[name]:d},exercises:[{name,match_method:'exact'}]};
 const draft={decisions:{}};
 assert.deepEqual(M.legacyCorrections(preview,draft,catalogue),{[name]:{action:'defer',keep_unresolved:true}});
 assert.equal(M.legacyCorrections(preview,{batch_id:'saved',decisions:preview.decisions},catalogue),null);
 assert.equal(M.legacyCorrections({...preview,exercises:[{name,match_method:'personal'}]},draft,catalogue),null);
 assert.equal(M.legacyCorrections({...preview,decisions:{[name]:{...d,match_origin:'manual'}}},draft,catalogue),null);
 assert.equal(d.action,'map');
});
