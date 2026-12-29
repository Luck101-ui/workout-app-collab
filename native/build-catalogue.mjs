import { readFile,writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { Decoder,Encoder,emptyState } from './database/codec.mjs';
const path=process.argv[2];if(!path)throw Error('Provide the reviewed relational catalogue source.');
const database=new DatabaseSync(path,{readOnly:true}),rows={};
for(const {name}of database.prepare("SELECT name FROM sqlite_master WHERE type='table'").all())rows[name]=database.prepare('SELECT * FROM '+name).all();
const loaded=new Decoder(rows).decode(rows.users[0].user_id).state;
const maps=new Map(loaded.exercises.map(e=>[e.id,e]));
const state=emptyState(),seeds=JSON.parse(await readFile('seed_exercises.json','utf8'));
const additions=new Set(JSON.parse(await readFile('database/seeds/exercise_additions.json','utf8')));
state.exercises=seeds.map(seed=>{const e=maps.get(seed.id);const attribution=e?.muscle_attribution?structuredClone(e.muscle_attribution):null;if(attribution)delete attribution.setup_resolution;return{...seed,version:additions.has(seed.id)?null:1,updated_at:null,muscle_roles:e?.muscle_roles??null,muscle_attribution:attribution,default_setup:null,mapping_review:null,setup_mappings:[],mapping_history:[]};});
const encoded=new Encoder({userId:'unused',references:Object.fromEntries(['body_parts','exercise_categories','measurement_types','anatomical_targets','muscle_roles','stimulus_types'].map(k=>[k,rows[k]]))}).encode(state);
const allowed=new Set(['body_parts','exercise_categories','measurement_types','anatomical_targets','muscle_roles','stimulus_types','muscle_maps','muscle_map_targets','muscle_map_emphasis','emphasis_comparisons','emphasis_evidence','muscle_map_assumptions','exercises','native_identifiers']);
const quote=value=>value==null?'NULL':typeof value==='number'?String(value):"'"+String(value).replaceAll("'","''")+"'";
const statements=['-- Catalogue only. No user identities, history, equipment or personal settings.','BEGIN;','PRAGMA defer_foreign_keys=ON;'];
for(const [table,items]of Object.entries(encoded)){if(!items.length)continue;if(!allowed.has(table))throw Error('Unexpected private or unsupported seed table: '+table);for(const row of items)statements.push(`INSERT INTO ${table} (${Object.keys(row).join(',')}) VALUES (${Object.values(row).map(quote).join(',')});`);}
statements.push('COMMIT;');await writeFile('native/database/catalogue.sql',statements.join('\n')+'\n');database.close();console.log('Clean catalogue:',state.exercises.length,'exercises; 0 sessions; 0 users.');
