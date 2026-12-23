const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{randomUUID}=require('node:crypto');
const {IDBFactory}=require('fake-indexeddb');
const N=require('../static/nutrition-model.js'),date=N.today(),at='2026-12-16T02:00:00.000Z';
const meal=(patch={})=>({name:'Lunch',date,protein:'30.5',carbs:'60',fat:'10',calories:'',...patch});
const snap=(patch={})=>({schema_version:1,provider_id:'test-tracker',provider_name:'Test Tracker',date,captured_at:at,totals:{calories:600,protein:40,carbs:65,fat:20},...patch});
test('manual totals distinguish empty days and logged zero; calories can be explicit or estimated',()=>{
 const s=N.empty();assert.equal(N.summary(s,date).hasData,false);
 const row=N.saveEntry(s,meal(),'a',at);assert.equal(row.calories,452);assert.equal(row.calories_estimated,true);
 N.saveEntry(s,meal({calories:500}),'b',at);assert.equal(N.summary(s,date).totals.calories,952);
 assert.equal(N.summary(s,date).totals.protein,61);
 const zero=N.empty();N.saveEntry(zero,meal({calories:0,protein:0,carbs:0,fat:0}),'zero',at);assert.equal(N.summary(zero,date).hasData,true);assert.equal(N.summary(zero,date).totals.calories,0);
});
test('invalid dates, absent macros and non-finite or negative numbers are rejected',()=>{
 for(const patch of [{date:'2026-02-30'},{date:'9999-01-01'},{protein:''},{fat:-1},{carbs:Infinity},{calories:NaN},{protein:true},{name:' '},{calories:100001}])assert.throws(()=>N.entry(meal(patch)));
 assert.throws(()=>N.targets({protein:0}));assert.equal(N.targets({protein:120}).protein,120);assert.equal(N.targets({}).calories,null);
});
test('edit/delete preserve identity and reject stale revisions and resurrecting deleted entries',()=>{
 const s=N.empty(),first=N.saveEntry(s,meal(),'a',at),next=N.saveEntry(s,{...first,calories:550},'unused',at);
 assert.equal(s.entries.length,1);assert.equal(next.id,'a');assert.equal(next.version,2);
 assert.throws(()=>N.saveEntry(s,first,'b',at));assert.throws(()=>N.removeEntry(s,'a',1));N.removeEntry(s,'a',2);assert.equal(s.entries.length,0);assert.throws(()=>N.saveEntry(s,next,'c',at));
});
test('provider snapshots are idempotent, replace a day, reject older snapshots and stay separate',()=>{
 const s=N.empty();N.saveEntry(s,meal(),'manual',at);N.applySnapshot(s,snap());N.applySnapshot(s,snap());assert.equal(s.snapshots.length,1);
 N.applySnapshot(s,snap({captured_at:'2026-12-16T01:00:00Z',totals:{calories:1,protein:1,carbs:1,fat:1}}));assert.equal(N.summary(s,date,'test-tracker').totals.calories,600);
 N.applySnapshot(s,snap({captured_at:'2026-12-16T03:00:00Z',totals:{calories:700,protein:40,carbs:65,fat:20}}));assert.equal(N.summary(s,date,'test-tracker').totals.calories,700);assert.equal(N.summary(s,date).totals.calories,452);
 assert.equal(N.summary(s,'2000-01-01','test-tracker').hasData,false);assert.throws(()=>N.snapshot(snap({provider_id:'manual'})));assert.throws(()=>N.snapshot(snap({captured_at:'2026-12-16'})));
});
function device(idb){const window={WorkoutNutrition:N,addEventListener(){}},document={visibilityState:'visible',addEventListener(){},createElement(){return {click(){}}}};let posts=0;
 const context={window,document,indexedDB:idb,navigator:{},crypto:{randomUUID},fetch:async(_url,opts)=>{if(opts?.method==='POST')posts++;return {ok:true,json:async()=>({exercises:[],templates:[],sessions:[]})};},setTimeout,clearTimeout,setInterval:()=>0,AbortController,console,Blob,URL};vm.createContext(context);vm.runInContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/store.js','utf8'),context);return {store:window.WorkoutStore,posts:()=>posts};}
async function idle(store){while(store.getState().syncing)await new Promise(r=>setTimeout(r,5));}
test('IndexedDB persists through reload and normal sync, exports nutrition, avoids outbox and detects concurrent edits',async()=>{
 const idb=new IDBFactory(),a=device(idb);await a.store.init();await idle(a.store);
 const saved=await a.store.saveNutritionEntry(meal());await a.store.setNutritionTargets({protein:120});await a.store.applyNutritionSnapshot(snap());assert.equal(a.store.getState().pending,0);
 await a.store.sync();assert.equal(a.store.getState().nutrition.entries.length,1);assert.equal(a.posts(),0);
 const b=device(idb);await b.store.init();await idle(b.store);assert.equal(b.store.getState().nutrition.entries[0].calories,452);assert.equal(b.store.getState().nutrition.targets.protein,120);
 await b.store.saveNutritionEntry({...saved,name:'Corrected'});await assert.rejects(a.store.saveNutritionEntry({...saved,name:'Stale'}),/changed/);
 const dump=b.store.exportData();assert.equal(dump.nutrition.snapshots.length,1);assert.equal(dump.nutrition.entries[0].name,'Corrected');assert.equal(dump.outbox.length,0);
});

test('kJ input and display retain the kcal contract, zero, blanks and exact round trips',()=>{
 assert.equal(N.displayEnergy(1000,'kJ'),4184);
 assert.equal(N.readEnergy('4184','kJ'),1000);
 assert.equal(N.readEnergy('','kJ'),'');
 assert.equal(N.readEnergy(0,'kJ'),0);
 for(const value of [0,0.01,500.01,99999.99,100000])assert.equal(N.entry(meal({calories:N.readEnergy(N.displayEnergy(value,'kJ'),'kJ')})).calories,value);
 for(const value of [-1,Infinity,NaN,true,418400.01])assert.throws(()=>N.readEnergy(value,'kJ'));
 assert.equal(N.readEnergy(418400,'kJ'),100000);
 const s=N.empty();N.saveEntry(s,meal({calories:N.readEnergy(4184,'kJ')}),'kj',at);N.applySnapshot(s,snap());
 assert.equal(N.displayEnergy(N.summary(s,date).totals.calories,'kJ'),4184);
 assert.equal(N.displayEnergy(N.summary(s,date,'test-tracker').totals.calories,'kJ'),2510.4);
 assert.equal(N.energyUnit('invalid'),'kcal');
});
