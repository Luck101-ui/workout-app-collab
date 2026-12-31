import { enrollDevice } from './device-session.mjs';
import { destination, verifyAccount, prepareInitialSync, uploadInitial } from './sync.mjs';
import { createProfileRegistry, describeProfile, openProfileDatabase } from './profiles.mjs';
import { NativeDriver } from './database/capacitor-driver.mjs';
import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { CapacitorSQLite } from '@capacitor-community/sqlite';
import { App } from '@capacitor/app';
import { Network } from '@capacitor/network';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { prepareBackupImport } from './import-backup.mjs';
import { installExerciseIdentity } from './database/exercise-identity.mjs';
import { Repository, migrate } from './database/repository.mjs';
import { runSmokeTest } from './smoke.mjs';

const Secrets=registerPlugin('WorkoutSecrets');
// Capture raw metadata storage before accounts.js installs the document's scope.
const profileStorage=window.localStorage,profiles=createProfileRegistry(profileStorage);
let currentProfile,profileWarning='';try{currentProfile=profiles.current();}catch(error){profileWarning=error.message;currentProfile=describeProfile({active:'owner',demos:[]});}
window.WorkoutNativeProfile=currentProfile;
let switching=false,testMode=false,binding='',connecting=false;

let database='workout';
let stage='starting';
let repository,opening,serverURL='',credential='',syncSpace='owner',generation='1';
const originalFetch=window.fetch.bind(window);
async function open(){
  if(switching)throw Error('Switching profiles. Please wait.');
  if(opening)return opening;
  opening=(async()=>{
    if(!Capacitor.isNativePlatform())throw Error('This build requires native SQLite.');
    stage='configuration';const configuration=await Secrets.configuration();testMode=!!configuration.testMode;database=testMode?configuration.database:currentProfile.database;
    await openProfileDatabase(CapacitorSQLite,database);
    const driver=new NativeDriver(CapacitorSQLite,database);
    const migrations=await(await originalFetch('/native/migrations.json')).json();
    stage='migrations';await migrate(driver,migrations);
    const hasExercises=(await driver.query('SELECT count(*) AS count FROM exercises'))[0].count;
    if(!hasExercises){const seed=await(await originalFetch('/native/catalogue.sql')).text();await driver.execute(seed);}
    // Each profile needs the packaged edition, including existing nonempty libraries.
    stage='exercise identities';
    await installExerciseIdentity(driver,await(await originalFetch('/native/exercise_identity.json')).json(),window.WorkoutExerciseIdentity);
    stage='repository';repository=new Repository(driver);await repository.init();
    const settings=Object.fromEntries((await driver.query("SELECT * FROM native_settings WHERE setting <> 'sync_before_link'")).map(r=>[r.setting,r.value]));
    serverURL=settings.sync_url||'';syncSpace=settings.sync_space||'owner';generation=settings.sync_generation||'1';
    binding=currentProfile.demo?'':settings.sync_initialized||'';
    if(currentProfile.demo){serverURL='';syncSpace='owner';generation='1';}
    stage='credentials';if(serverURL&&!currentProfile.demo){try{credential=(await Secrets.get({key:'sync-token'})).value||'';}catch{}}
    stage='integrity';const result=await repository.integrity();if(!result.ok)throw Error('Database integrity check failed. Existing data has been retained.');
    stage='ready';return repository;
  })();
  opening.catch(()=>{opening=null;});return opening;
}
let registration=null,checkedCredential=false,ended=false;
function sessionEnded(){
  if(ended)return;
  ended=true;
  window.dispatchEvent(new Event('workout-session-ended'));
}
async function upgradeSession(){
  if(checkedCredential||credential.startsWith('ws1.'))return;
  if(!registration)registration=(async()=>{
    const previous=credential;
    const next=await enrollDevice(CapacitorHttp,{base:serverURL,space:syncSpace,generation,code:previous},binding);
    if(credential!==previous||connecting||switching)throw Error('Device connection changed.');
    if(next!==previous){
      await Secrets.set({key:'sync-token',value:next});
      credential=next;
    }
    checkedCredential=true;
  })().finally(()=>{registration=null;});
  await registration;
}
async function connect(input){
  await open();
  if(currentProfile.demo || testMode)throw Error('Use a personal profile for sync.');
  const target=destination(input);
  const {base,code,space,generation:gen}=target;
  if(serverURL && !binding && (serverURL!==base || syncSpace!==space || generation!==gen))
    throw Error('Connect your original account before changing the server address.');
  const response=await CapacitorHttp.get({
    url:base+'/api/accounts/context',disableRedirects:true,
    headers:{Authorization:'Bearer '+code,'X-Workout-Space':space,'X-Workout-Generation':gen},
    connectTimeout:10000,readTimeout:15000
  });
  if(response.status!==200)throw Error('Check the private address and account access code.');
  const context=response.data;
  verifyAccount(context,target,binding);
  if(!binding && !window.confirm('Link this phone to '+context.account.name+' ('+space+') at '+base+
      '? Sync '+repository.state.sessions.length+' workouts, routines, exercises, equipment, plans and body weight. A recovery copy will stay on this phone.')) return false;
  const session=await enrollDevice(CapacitorHttp,target,context.sync_id,context);
  await prepareInitialSync(repository,context.sync_id,context.catalogue_ids);
  binding=context.sync_id;
  await repository.serial(async()=>{
    const driver=repository.driver;
    await driver.execute('BEGIN IMMEDIATE;');
    try{
      const values={sync_url:base,sync_space:space,sync_generation:gen};
      await driver.batch(Object.entries(values).map(([key,value])=>({
        statement:'INSERT OR REPLACE INTO native_settings VALUES(?,?)',values:[key,value]
      })));
      await driver.execute('COMMIT;');
    }catch(error){await driver.execute('ROLLBACK;');throw error;}
  });
  await Secrets.set({key:'sync-token',value:session});
  ended=false;checkedCredential=true;
  serverURL=base;credential=session;syncSpace=space;generation=gen;
  return true;
}
window.fetch=async(input,options={})=>{
  const url=new URL(typeof input==='string'?input:input.url,location.href);
  if(url.origin===location.origin&&url.pathname==='/api/accounts/context'){
    const repo=await open();return Response.json({enabled:false,admin:true,account:{id:repo.userId,kind:'owner',name:currentProfile.demo?currentProfile.name:'Local profile',active:true,nativeDemo:currentProfile.demo},consent_version:1});
  }
  if(url.origin===location.origin&&url.pathname.startsWith('/api/')){
    if(currentProfile.demo)throw Error('Demo profiles are local-only. No server request was sent.');
    await open();if(!window.WorkoutNative?.syncEnabled())throw Error('This feature needs a configured server connection. Your workouts are saved locally.');
    try{await upgradeSession();}
    catch(e){
      if(e.status===401){sessionEnded();return Response.json({error:'access',message:'Reconnect your account.'},{status:401});}
      throw e;
    }
    if(!window.WorkoutNative.syncEnabled())throw Error('Server connection interrupted.');
    const sent=credential;
    const headers=new Headers(options.headers);
    headers.set('Authorization','Bearer '+credential);
    headers.set('X-Workout-Space',syncSpace);
    headers.set('X-Workout-Generation',generation);
    headers.set('X-Workout-Workspace',binding);
    headers.set('Origin',serverURL);
    const response=await CapacitorHttp.request({
      url:serverURL+url.pathname+url.search,method:options.method||'GET',
      headers:Object.fromEntries(headers.entries()),disableRedirects:true,
      data:options.body?JSON.parse(options.body):undefined,connectTimeout:10000,readTimeout:30000
    });
    if(sent===credential&&response.status===401)sessionEnded();
    return new Response(typeof response.data==='string'?response.data:JSON.stringify(response.data),{status:response.status,headers:{'Content-Type':'application/json'}});
  }
  return originalFetch(input,options);
};
async function exportData(data){
  const path='workout-backup-'+new Date().toISOString().replaceAll(':','-')+'.json';
  const saved=await Filesystem.writeFile({directory:Directory.Documents,path,data:JSON.stringify(data,null,2),encoding:Encoding.UTF8});
  await Share.share({title:'Workout backup',url:saved.uri,dialogTitle:'Save your workout backup'});return data;
}
window.WorkoutNative={open,uploadInitial,
  deviceSession:()=>!currentProfile.demo&&credential.startsWith('ws1.'),
  get sessionEnded(){return ended;},
  async endSession(){
    sessionEnded();
    credential='';
    await Secrets.set({key:'sync-token',value:''});
  },
  workspace:()=>binding,hasRecovery:()=>!!binding,transaction:async change=>(await open()).transact(change),load:async()=>structuredClone((await open()).state),syncEnabled:()=>!ended&&!currentProfile.demo&&!switching&&!connecting&&window.WorkoutPreferences?.get().syncEnabled===true&&!!(binding&&serverURL&&credential),syncConfigured:()=>!currentProfile.demo&&!!(binding&&serverURL&&credential),connect,exportData,get stage(){return stage;},get repository(){return repository;}};
async function changeProfile(next){
 if(switching||connecting)throw Error('A profile switch is already in progress.');
 if(testMode)throw Error('Profile switching is unavailable during a native storage test.');
 if(window.WorkoutStore?.getState().syncing)throw Error('Wait for the current sync to finish before switching profiles.');
 await window.WorkoutStore?.flushLocal?.();
 const repo=await open();if(window.WorkoutStore?.getState().syncing)throw Error('Wait for the current sync to finish before switching profiles.');switching=true;
 try{
  await repo.serial(()=>CapacitorSQLite.closeConnection({database,readonly:false}));
  profiles.commit(next);
  location.replace('/');
 }catch(error){
  // A metadata/quota failure keeps the same profile selected. Reopen its connection.
  try{await openProfileDatabase(CapacitorSQLite,database);}finally{switching=false;}throw error;
 }
}
window.WorkoutNativeProfiles={
 current:currentProfile,warning:profileWarning,list:()=>profileWarning?[currentProfile]:profiles.list(),create:name=>profiles.create(name),
 switch:id=>changeProfile(profiles.planSwitch(id)),reset:id=>changeProfile(profiles.planReset(id)),
 restartSetup(){if(!currentProfile.demo)throw Error('Use Setup Launcher to reconfigure your personal profile.');localStorage.setItem('workout.demo.restart-setup','1');localStorage.removeItem('workout.alpha.setup-draft');window.WorkoutSetupPreview.startAccount(null);},
 mounted(){
  if(!currentProfile.demo)return;
  if(!localStorage.getItem('workout.profile'))localStorage.setItem('workout.profile',JSON.stringify({name:currentProfile.name}));
  const bar=document.createElement('div');bar.id='alpha-space-banner';bar.className='alpha-space-banner';
  bar.append(document.createTextNode('Demo · '+currentProfile.name+' · Local only '));
  bar.insertAdjacentHTML('beforeend',window.WorkoutUI.button({action:'native-profile-manager',html:'Switch profile',variant:'text'}));document.body.prepend(bar);
  const settings=JSON.parse(localStorage.getItem('workout.settings')||'{}');
  if(!settings.introSetup||localStorage.getItem('workout.demo.restart-setup')){
   let saved;try{saved=JSON.parse(localStorage.getItem('workout.alpha.setup-draft')||'null');}catch{}
   window.WorkoutSetupPreview.startAccount(saved);
  }
 }
};
window.WorkoutNativeUpdates={version:document.querySelector('meta[name="workout-release"]')?.content,async init(options={}){this.options=options;options.onReady?.(null);},async check(){return null;},async apply(){return false;},async refresh(){this.options?.onStatus?.('current','Native updates are installed through Xcode or TestFlight.');return null;}};
Network.addListener('networkStatusChange',({connected})=>{if(connected)window.WorkoutStore?.sync();else window.dispatchEvent(new Event('offline'));});
App.addListener('appStateChange',({isActive})=>{if(isActive)window.WorkoutStore?.sync();});
document.addEventListener('click',event=>{if(event.target.closest('[data-action="repair-app"]')){event.preventDefault();event.stopImmediatePropagation();location.replace('/');}},true);
Secrets.configuration().then(configuration=>{if(configuration.testMode)runSmokeTest(configuration.testMode,Secrets);}).catch(()=>{});

document.addEventListener('click',async event=>{
  const backup=event.target.closest('[data-action="sync-recovery"]');
  if(!backup&&!event.target.closest('[data-action="sync-connect"]'))return;
  event.preventDefault();event.stopImmediatePropagation();
  if(connecting||switching||registration||window.WorkoutStore?.getState().syncing)return;
  try{
    if(currentProfile.demo)throw Error('Demo profiles stay offline.');
    connecting=true;
    if(backup){
      const rows=await repository.driver.query("SELECT value FROM native_settings WHERE setting='sync_before_link'");
      if(rows.length)await exportData(JSON.parse(rows[0].value));
      return;
    }
    const address=serverURL+(syncSpace==='owner'?'':'/space/'+syncSpace+'/'+generation+'/');
    const input=await Secrets.requestConnection({url:address});
    if(input.cancelled||!await connect(input))return;
    connecting=false;
    await window.WorkoutStore.sync();
    window.dispatchEvent(new Event('workout-linked'));
    const state=window.WorkoutStore.getState();
    window.alert(state.conflict?'Review the two versions in Data & sync.':
      state.error|| (state.pending?'Connected. Open Data & sync to continue.':'Connected and synced.'));
  }catch(error){window.alert(error.message||'Could not connect. Your workouts remain saved locally.');}
  finally{connecting=false;}
},true);

document.addEventListener('click',event=>{
  if(!event.target.closest('[data-action="native-import-backup"]'))return;
  event.preventDefault();event.stopImmediatePropagation();
  const input=document.createElement('input');input.type='file';input.accept='.json,application/json';
  input.onchange=async()=>{
    try{
      const file=input.files?.[0];
      if(!file)return;
      if(file.size>100*1024*1024)throw Error('Backup is too large.');
      const backup=JSON.parse(await file.text()),repo=await open();
      if(binding||connecting)throw Error('Import backups into an empty, unlinked device before connecting an account.');
      const next=prepareBackupImport(repo.state,backup,window.WorkoutExerciseIdentity);
      const count=next.exercise_collections?.length||0;
      const lists=count?' and '+count+' exercise collection'+(count===1?'':'s'):'';
      if(!window.confirm('Import '+next.sessions.length+' workouts'+(count?', ':' and ')+next.templates.length+' routines'+lists+' into this empty local profile?'))return;
      await repo.importState(next);
      location.reload();
    }catch(error){window.alert(error.message||'Could not import this backup.');}
  };
  input.click();
},true);
