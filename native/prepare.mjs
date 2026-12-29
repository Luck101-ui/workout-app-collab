import { readFile,writeFile,mkdir,cp,rm } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { build } from 'esbuild';
import { readMigrations } from './database/files.mjs';
const root=resolve('.'),dist=join(root,'native/dist');
await rm(dist,{recursive:true,force:true});await mkdir(join(dist,'native'),{recursive:true});
const sw=await readFile('static/sw.js','utf8'),version=sw.match(/const VERSION=['"]([^'"]+)/)[1];
const anatomy=await readFile('static/anatomy/boot.js','utf8').catch(()=> '');
await cp('frontend/static',dist,{recursive:true,filter:source=>!source.includes('/releases/')||source.split('/releases/')[1].split('/')[0]===version||!source.startsWith('frontend/static/releases/')});
// The source clone contains only reconstructed current immutable bundles.
let index=await readFile(join(dist,'index.html'),'utf8');
index=index.replace('</head>','<script src="/native/runtime.js"></script>\n</head>');
index=index.replace(new RegExp('/releases/'+version+'/store\\.js','g'),'/native/store.js');
index=index.replace(new RegExp('/releases/'+version+'/updates\\.js','g'),'/native/updates.js');
index=index.replace(new RegExp('/releases/'+version+'/app\\.js','g'),'/native/app.js');
index=index.replaceAll('href="/api/open-workout','href="/');
await writeFile(join(dist,'index.html'),index);
let store=await readFile('static/store.js','utf8');
const replace=(from,to)=>{if(!store.includes(from))throw Error('Store contract changed: '+from.slice(0,55));store=store.replace(from,to);};
const start=store.indexOf('  function transaction(change) {'),end=store.indexOf('  function lock(fn) {');
if(start<0||end<start)throw Error('Store transaction boundary changed');
store=store.slice(0,start)+`  function transaction(change) {
    return window.WorkoutNative.transaction(change).then(({state:next,result})=>{state=normalize(next);emit();channel?.postMessage('changed');return result;});
  }
  async function reload(){if(db)state=normalize(await window.WorkoutNative.load());}
`+store.slice(end);
const openStart=store.indexOf('    db = await new Promise'),openEnd=store.indexOf('    await reload(); initialized=true;',openStart);
if(openStart<0||openEnd<openStart)throw Error('Store initialization boundary changed');
store=store.slice(0,openStart)+'    await window.WorkoutNative.open(); db=true;\n'+store.slice(openEnd);
replace('    if(!db || syncing) return;','    if(!db || syncing || !window.WorkoutNative.syncEnabled()) return;');
replace("    const blob=new Blob([JSON.stringify(data,null,2)]", "    window.WorkoutNative.exportData(data).catch(e=>{error=e.message;emit();}); return data;\n    const blob=new Blob([JSON.stringify(data,null,2)]");
await writeFile(join(dist,'native/store.js'),store);
let app=await readFile('static/app.js','utf8');
const exportRow="${row('export-data','Export Backup','export')}";
if(!app.includes(exportRow))throw Error('Data settings contract changed');
app=app.replace(exportRow,exportRow+"${row('native-import-backup','Import device backup','export')}");
await writeFile(join(dist,'native/app.js'),app);
await writeFile(join(dist,'native/updates.js'),'window.WorkoutUpdates=window.WorkoutNativeUpdates;\n');
await writeFile(join(dist,'native/migrations.json'),JSON.stringify(await readMigrations()));
await cp('database/seeds/catalogue.sql',join(dist,'native/catalogue.sql'));
await cp('database/seeds/exercise_identity.json',join(dist,'native/exercise_identity.json'));
await build({entryPoints:['native/runtime.mjs'],bundle:true,format:'iife',platform:'browser',target:'safari16',outfile:join(dist,'native/runtime.js'),sourcemap:false});
console.log('Packaged local interface:',version);
