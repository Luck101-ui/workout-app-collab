import { copyFile, mkdir, writeFile, chmod } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { NodeDriver } from './database/node-driver.mjs';
import { Repository, migrate } from './database/repository.mjs';
import { kinds, emptyState } from './database/codec.mjs';
import { readMigrations } from './database/files.mjs';

const [relational,legacy,destination]=process.argv.slice(2);
if(!relational||!legacy||!destination)throw Error('Usage: node native/migrate-personal.mjs relational.sqlite3 current-backup.sqlite3 new-destination.sqlite3');
if(existsSync(destination))throw Error('Refusing to replace an existing database.');
await copyFile(relational,destination);await chmod(destination,0o600);
const driver=new NodeDriver(destination);await migrate(driver,await readMigrations());
const repo=new Repository(driver);await repo.init();
const old=new DatabaseSync(legacy,{readOnly:true}),state=emptyState();
for(const table of Object.values(kinds))state[table]=old.prepare('SELECT snapshot FROM '+table).all().map(r=>JSON.parse(r.snapshot));
if(old.prepare("SELECT name FROM sqlite_master WHERE name='history_imports'").get())state.history_imports=old.prepare('SELECT snapshot FROM history_imports').all().map(r=>JSON.parse(r.snapshot));
const original=JSON.parse(JSON.stringify(state));
await repo.importState(state);await repo.load();
const differences=[];
function compare(expected,actual,path){
  if(expected==null&&actual==null)return;
  if(Array.isArray(expected)){if(!Array.isArray(actual)||expected.length!==actual.length){differences.push(path+': length');return;}expected.forEach((v,i)=>compare(v,actual[i],path+'/'+i));return;}
  if(expected&&typeof expected==='object'){for(const[k,v]of Object.entries(expected))compare(v,actual?.[k],path+'/'+k);return;}
  if(expected!==actual)differences.push(path);
}
for(const table of Object.values(kinds)){const loaded=new Map(repo.state[table].map(r=>[r.id,r]));for(const row of original[table])compare(row,loaded.get(row.id),table+'/'+row.id);}
const counts=Object.fromEntries(Object.values(kinds).map(table=>[table,repo.state[table].length]));
const report={counts,integrity:await repo.integrity(),semanticDifferences:differences};
await writeFile(destination+'.verification.json',JSON.stringify(report,null,2),{mode:0o600});
console.log(JSON.stringify({counts,integrity:report.integrity.ok,semanticDifferenceCount:differences.length,firstDifferences:differences.slice(0,20)},null,2));
driver.close();old.close();if(!report.integrity.ok||differences.length)process.exitCode=1;
