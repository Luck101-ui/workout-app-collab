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
let switching=false,testMode=false;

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
    const settings=Object.fromEntries((await driver.query('SELECT * FROM native_settings')).map(r=>[r.setting,r.value]));
    serverURL=settings.sync_url||'';syncSpace=settings.sync_space||'owner';generation=settings.sync_generation||'1';
    if(currentProfile.demo){serverURL='';syncSpace='owner';generation='1';}
    stage='credentials';if(serverURL&&!currentProfile.demo){try{credential=(await Secrets.get({key:'sync-token'})).value||'';}catch{}}
    stage='integrity';const result=await repository.integrity();if(!result.ok)throw Error('Database integrity check failed. Existing data has been retained.');
    stage='ready';return repository;
  })();
  opening.catch(()=>{opening=null;});return opening;
}
async function connect({url,token,space='owner',generation:gen='1'}){
  if(currentProfile.demo)throw Error('Demo profiles stay offline and cannot connect to your personal server.');
  const parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||parsed.hash)throw Error('Use an HTTPS server address without credentials or query parameters.');
  const base=parsed.origin;if(!token?.trim())throw Error('Enter the server access code.');
  const response=await CapacitorHttp.get({url:base+'/api/accounts/context',headers:{Authorization:'Bearer '+token,'X-Workout-Space':space,'X-Workout-Generation':gen},connectTimeout:10000,readTimeout:10000});
  if(response.status!==200||response.data?.account?.kind!=='owner')throw Error('Use your private server’s owner account. Other accounts need a separate local profile.');
  await open();await Secrets.set({key:'sync-token',value:token});
  await repository.serial(async()=>{await repository.driver.execute('BEGIN IMMEDIATE;');try{await repository.driver.batch(Object.entries({sync_url:base,sync_space:space,sync_generation:gen}).map(([setting,value])=>({statement:'INSERT OR REPLACE INTO native_settings VALUES(?,?)',values:[setting,value]})));await repository.driver.execute('COMMIT;');}catch(error){await repository.driver.execute('ROLLBACK;');throw error;}});
  serverURL=base;credential=token;syncSpace=space;generation=gen;return response.data;
}
window.fetch=async(input,options={})=>{
  const url=new URL(typeof input==='string'?input:input.url,location.href);
  if(url.origin===location.origin&&url.pathname==='/api/accounts/context'){
    const repo=await open();return Response.json({enabled:false,admin:true,account:{id:repo.userId,kind:'owner',name:currentProfile.demo?currentProfile.name:'Local profile',active:true,nativeDemo:currentProfile.demo},consent_version:1});
  }
  if(url.origin===location.origin&&url.pathname.startsWith('/api/')){
    if(currentProfile.demo)throw Error('Demo profiles are local-only. No server request was sent.');
    await open();if(!serverURL||!credential)throw Error('This feature needs a configured server connection. Your workouts are saved locally.');
    const headers=Object.fromEntries(new Headers(options.headers).entries());
    Object.assign(headers,{Authorization:'Bearer '+credential,'X-Workout-Space':syncSpace,'X-Workout-Generation':generation});
    const response=await CapacitorHttp.request({url:serverURL+url.pathname+url.search,method:options.method||'GET',headers,data:options.body?JSON.parse(options.body):undefined,connectTimeout:10000,readTimeout:15000});
    return new Response(typeof response.data==='string'?response.data:JSON.stringify(response.data),{status:response.status,headers:{'Content-Type':'application/json'}});
  }
  return originalFetch(input,options);
};
async function exportData(data){
  const path='workout-backup-'+new Date().toISOString().replaceAll(':','-')+'.json';
  const saved=await Filesystem.writeFile({directory:Directory.Documents,path,data:JSON.stringify(data,null,2),encoding:Encoding.UTF8});
  await Share.share({title:'Workout backup',url:saved.uri,dialogTitle:'Save your workout backup'});return data;
}
window.WorkoutNative={open,transaction:async change=>(await open()).transact(change),load:async()=>structuredClone((await open()).state),syncEnabled:()=>!currentProfile.demo&&!switching&&window.WorkoutPreferences?.get().syncEnabled===true&&!!(serverURL&&credential),syncConfigured:()=>!currentProfile.demo&&!!(serverURL&&credential),connect,exportData,get stage(){return stage;},get repository(){return repository;}};
async function changeProfile(next){
 if(switching)throw Error('A profile switch is already in progress.');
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
  if(!event.target.closest('[data-action="sync-now"]')||serverURL&&credential)return;
  event.preventDefault();event.stopImmediatePropagation();
  try{if(currentProfile.demo)throw Error('Demo profiles stay offline.');const input=await Secrets.requestConnection({url:serverURL});if(input.cancelled)return;await connect(input);await window.WorkoutStore.sync();}
  catch(error){window.alert(error.message||'Could not connect. Your workouts remain saved locally.');}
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
