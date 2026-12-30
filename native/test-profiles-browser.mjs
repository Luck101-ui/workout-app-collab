// Actual runtime, with only native transport replaced by real file-backed SQLite.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {build} from 'esbuild';
import {NodeDriver} from './database/node-driver.mjs';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=resolve('.'),dir=await mkdtemp(join(tmpdir(),'native-profiles-')),connections=new Map(),calls={http:0,secrets:0},base='http://127.0.0.1:18864';
let failClose=false;
const modules={
 '@capacitor/core':`export const Capacitor={isNativePlatform:()=>true};export const CapacitorHttp={get:async()=>window.__http(),request:async()=>window.__http()};export const registerPlugin=()=>({configuration:async()=>({testMode:'',database:'workout'}),get:async()=>window.__secret(),set:async()=>{},reportTest:async()=>{}});`,
 '@capacitor-community/sqlite':`export const CapacitorSQLite=new Proxy({},{get:(_,method)=>options=>window.__sqlite(method,options)});`,
 '@capacitor/app':`export const App={addListener:()=>{}};`,
 '@capacitor/network':`export const Network={addListener:()=>{}};`,
 '@capacitor/filesystem':`export const Filesystem={writeFile:async()=>({uri:'test'})};export const Directory={Documents:'documents'};export const Encoding={UTF8:'utf8'};`,
 '@capacitor/share':`export const Share={share:async()=>{}};`
};
const bundle=await build({entryPoints:['native/runtime.mjs'],bundle:true,write:false,format:'iife',platform:'browser',plugins:[{name:'native-test-transport',setup(b){b.onResolve({filter:/^@capacitor/},a=>({path:a.path,namespace:'transport'}));b.onLoad({filter:/.*/,namespace:'transport'},a=>({contents:modules[a.path],loader:'js'}));}}]});
const server=spawn('python3',['-u','-m','http.server','18864','--bind','127.0.0.1','--directory',join(root,'native/dist')]);server.stderr.on('data',()=>{});let browser;
const timeout=setTimeout(()=>{console.error('Profile browser test exceeded 180 seconds');server.kill();process.exit(1);},180000);
try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)));});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
 await ctx.exposeBinding('__http',()=>{calls.http++;throw Error('Unexpected server request');});await ctx.exposeBinding('__secret',()=>{calls.secrets++;return {value:''};});
 await ctx.exposeBinding('__sqlite',async(_,method,o)=>{
  const name=o.database,c=connections.get(name);
  if(method==='isDBOpen'){if(!c)throw Error('Connection not available');return {result:c.open};}
  if(method==='createConnection'){if(c)throw Error('Connection already exists');connections.set(name,{open:false,driver:new NodeDriver(join(dir,name+'.db'))});return;}
  if(!c)throw Error('Missing connection');
  if(method==='open'){c.open=true;return;}
  if(method==='closeConnection'){if(failClose){failClose=false;throw Error('Test close failed');}c.driver.close();connections.delete(name);return;}
  if(method==='query')return {values:await c.driver.query(o.statement,o.values||[])};
  if(method==='execute')return c.driver.execute(o.statements);
  if(method==='executeSet')return c.driver.batch(o.set);
  throw Error('Unimplemented '+method);
 });
 await ctx.route('**/native/runtime.js',r=>r.fulfill({contentType:'application/javascript',body:bundle.outputFiles[0].text}));
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.stack||e.message));p.setDefaultTimeout(10000);p.setDefaultNavigationTimeout(20000);
 const ready=async id=>{await p.waitForFunction(id=>window.WorkoutNativeProfile?.id===id&&window.WorkoutStore?.getState().initialized,id,{timeout:30000});};
 const openManager=async()=>{const banner=p.locator('[data-action=native-profile-manager]');if(await p.evaluate(()=>WorkoutNativeProfile.demo)){await banner.last().waitFor();await banner.last().click();}else{await p.locator('[data-action=settings]').click();await p.locator('[data-section=demo-profiles]').click();}await p.locator('#native-demo-name').waitFor();};
 const switchTo=async id=>{await p.locator(`[data-action=native-profile-switch][data-id="${id}"]`).click();await ready(id);};
 await p.goto(base);await ready('owner').catch(async error=>{console.error({pageErrors:errors,screen:(await p.locator('body').innerText()).slice(0,1500)});throw error;});
 await p.evaluate(async()=>{localStorage.setItem('qa-marker','owner');await WorkoutStore.save('gym',{id:'same-id',name:'Personal gym',notes:'',archived:false});});
 // Both profiles use the same catalogue and collection title. Keys, labels
 // and queued mutations must remain private to the active SQLite profile.
 const setCollection=async(key,label)=>p.evaluate(async({key,label})=>{
  const pending=WorkoutStore.getState().pending;
  await WorkoutStore.setPreferredLabel(key,label);
  await WorkoutStore.saveExerciseCollection({id:'custom-'+crypto.randomUUID(),
    name:'Hinges',version:0,exercise_ids:[key]});
  return pending===WorkoutStore.getState().pending;
 },{key,label});
 const local=()=>p.evaluate(()=>{
  const s=WorkoutStore.getState();
  return {labels:s.exercise_display_labels||{},collections:s.exercise_collections||[]};
 });
 const empty={labels:{},collections:[]};
 assert(await setCollection('ex-romanian-deadlift','BB RDL'));
 const personal=await local();
 assert.equal(personal.collections.length,1);
 const owner=await p.evaluate(()=>({state:WorkoutNative.repository.state,settings:localStorage.getItem('workout.settings')}));
 await writeFile(join(dir,'owner-before.json'),JSON.stringify(owner));
 const verifyOwner=async()=>{const after=await p.evaluate(()=>({state:WorkoutNative.repository.state,settings:localStorage.getItem('workout.settings')}));await writeFile(join(dir,'owner-after.json'),JSON.stringify(after));assert.deepEqual(after,owner);};
 await openManager();await p.locator('#native-demo-name').fill('Light tracking');await p.locator('[data-action=native-profile-create]').click();
 await p.locator('#native-demo-name').fill('Detailed tracking');await p.locator('[data-action=native-profile-create]').click();
 assert(await p.locator('.settings-page').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>0&&Math.abs(r.height-parseFloat(getComputedStyle(e).maxHeight))<1&&parseFloat(getComputedStyle(e).borderTopLeftRadius)>0;}));console.log('Created demo profiles');await p.screenshot({path:join(dir,'profiles.png'),fullPage:true});
 const demos=await p.evaluate(()=>WorkoutNativeProfiles.list().filter(p=>p.demo)),[a,b]=demos;
 await switchTo(a.id);await p.locator('[data-setup-step=profile]').waitFor();
 assert.equal(await p.evaluate(()=>localStorage.getItem('qa-marker')),null);assert.equal(await p.evaluate(()=>WorkoutStore.getState().gyms.length),0);
 await p.evaluate(async()=>{localStorage.setItem('qa-marker','A');await WorkoutStore.save('gym',{id:'same-id',name:'Demo gym',notes:'',archived:false});});
 assert.deepEqual(await local(),empty);
 assert(await setCollection('ex-romanian-deadlift-dumbbell','DB RDL'));
 const demo=await local();
 assert.equal(demo.collections.length,1);
 assert.notDeepEqual(demo,personal);
 await p.locator('[data-setup-field=name]').fill('Light example');await p.locator('[data-action=onboarding-v2-next]').click();await p.locator('[data-setup-field=experience][value=new]').check();await p.locator('[data-action=onboarding-v2-next]').click();await p.locator('[data-setup-field=familiarity][value=simple]').check();
 await openManager();await switchTo(b.id);await p.locator('[data-setup-step=profile]').waitFor();assert.equal(await p.evaluate(()=>localStorage.getItem('qa-marker')),null);
 assert.deepEqual(await local(),empty);
 await p.evaluate(()=>localStorage.setItem('qa-marker','B'));await openManager();await switchTo(a.id);await p.locator('[data-setup-step=familiarity]').waitFor();assert(await p.locator('[data-setup-field=familiarity][value=simple]').isChecked());assert.equal(await p.evaluate(()=>WorkoutStore.getState().gyms[0].name),'Demo gym');
 console.log('Switched profiles and resumed setup');
 // Repeated webview reload must reuse the plugin's still-open connection.
 await p.reload();await ready(a.id);await p.locator('[data-setup-step=familiarity]').waitFor();
 assert.deepEqual(await local(),demo);
 // The Focused path goes from familiarity straight to the setup review.
 await p.locator('[data-action=onboarding-v2-next]').click();
 await p.locator('[data-setup-step=ready]').waitFor();await p.locator('[data-action=onboarding-v2-apply]').click();await p.waitForFunction(()=>!document.querySelector('.onboarding-preview'));
 assert.equal(await p.evaluate(()=>WorkoutPreferences.get().rpeEnabled),false);
 await p.reload();await ready(a.id);assert.equal(await p.locator('.onboarding-preview').count(),0);
 assert.deepEqual(await local(),demo);
 console.log('Completed setup and reload');
 const localReport=await p.evaluate(()=>WorkoutStore.inspectSync(true));
 assert.equal(localReport.server,'local');
 assert.equal(localReport.sqlite,'ok');
 assert.equal(await p.evaluate(()=>WorkoutStore.getState().lastSyncAt),null);
 // Even explicitly enabling sync cannot make a demo contact the owner server/keychain.
 await p.evaluate(async()=>{localStorage.setItem('workout.settings',JSON.stringify({...WorkoutPreferences.get(),syncEnabled:true}));await WorkoutStore.sync();await WorkoutStore.inspectSync(true);await fetch('/api/sync').catch(()=>{});await WorkoutNative.connect({url:'https://example.com',token:'test'}).catch(()=>{});});assert.equal(calls.http,0);assert.equal(calls.secrets,0);
 await openManager();await p.locator('[data-action=native-profile-setup]').click();await p.locator('[data-setup-step=profile]').waitFor();assert.equal(await p.evaluate(()=>WorkoutStore.getState().gyms[0].name),'Demo gym');
 await openManager();failClose=true;await p.locator(`[data-action=native-profile-switch][data-id="owner"]`).click();await p.getByRole('alert').filter({hasText:'Test close failed'}).waitFor();assert.equal(await p.evaluate(()=>WorkoutNativeProfile.id),a.id);assert(!(await p.locator('[data-action=native-profile-create]').isDisabled()));await p.evaluate(async()=>WorkoutStore.save('gym',{id:'post-failure',name:'Still writable',notes:'',archived:false}));
 // Failed metadata storage must keep the original selection and reopened database.
 await p.evaluate(()=>{window.__originalStorageSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='workout.native.profiles.v1')throw Error('Test metadata quota');return window.__originalStorageSet.call(this,k,v);};});
 await p.locator('[data-action=native-profile-switch][data-id="owner"]').click();await p.getByRole('alert').filter({hasText:'Test metadata quota'}).waitFor();assert.equal(await p.evaluate(()=>WorkoutNativeProfile.id),a.id);assert.equal(await p.evaluate(async()=>(await WorkoutNative.repository.integrity()).ok),true);await p.evaluate(()=>{Storage.prototype.setItem=window.__originalStorageSet;});
 console.log('Recovered failed close and metadata writes');
 // Native manager remains usable on the smallest supported layout.
 for(const width of [320,390,430]){await p.setViewportSize({width,height:844});assert(await p.locator('.sheet').evaluate(e=>e.scrollWidth<=e.clientWidth+1));}await p.screenshot({path:join(dir,'manager.png'),fullPage:true});
 const oldRows=await p.evaluate(()=>WorkoutNative.repository.driver.query('SELECT * FROM gyms ORDER BY gym_id'));await switchTo('owner');assert.equal(await p.evaluate(()=>localStorage.getItem('qa-marker')),'owner');await verifyOwner();
 await openManager();p.once('dialog',d=>d.accept());await p.locator(`[data-action=native-profile-reset][data-id="${a.id}"]`).click();await ready(a.id);await p.locator('[data-setup-step=profile]').waitFor();assert.equal(await p.evaluate(()=>WorkoutNativeProfile.generation),2);assert.equal(await p.evaluate(()=>WorkoutStore.getState().gyms.length),0);assert.equal(await p.evaluate(()=>localStorage.getItem('qa-marker')),null);
 assert.deepEqual(await local(),empty);
 const old=new NodeDriver(join(dir,a.database+'.db'));assert.deepEqual(JSON.parse(JSON.stringify(await old.query('SELECT * FROM gyms ORDER BY gym_id'))),oldRows);old.close();
 await openManager();await switchTo(b.id);assert.equal(await p.evaluate(()=>localStorage.getItem('qa-marker')),'B');await openManager();await switchTo('owner');
 assert.deepEqual(await local(),personal);
 await verifyOwner();assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,evidence:dir,checks:'real runtime; UI create/switch; owner state and queue preserved; scoped preferences; unfinished setup resumes; completed setup persists; rerun retains data; reset isolation and recovery; reload connections; close failure recovery; no sync or keychain; three viewport widths'}));
}finally{clearTimeout(timeout);if(browser)await browser.close();server.kill();for(const c of connections.values())c.driver.close();}
