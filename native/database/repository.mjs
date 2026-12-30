import { validateState, assertPreserved } from './validation.mjs';
import { validateLabelChanges } from './exercise-identity.mjs';
import { Encoder, Decoder, kinds, emptyState } from './codec.mjs';

export const SCHEMA_VERSION = 8;
const clone = x => JSON.parse(JSON.stringify(x));
const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const domainTables = ['body_parts','exercise_categories','measurement_types','anatomical_targets','muscle_roles','stimulus_types','entity_versions','muscle_maps','muscle_map_targets','muscle_map_emphasis','emphasis_comparisons','emphasis_evidence','muscle_map_resolution_adjustments','muscle_map_assumptions','mapping_reviews','gyms','equipment','equipment_adjustments','equipment_setups','setup_adjustments','exercises','exercise_setup_mappings','exercise_mapping_history','phases','phase_muscle_rules','workout_contents','templates','plans','sessions','weekly_plans','weekly_plan_slots','session_plan_history','workout_exercises','workout_sets','bodyweights','nutrition_entries','nutrition_targets','nutrition_provider_totals','journal_checkins','body_measurements','exercise_disciplines','exercise_display_labels','exercise_collections','exercise_collection_members','adaptive_configs','adaptive_sources','adaptive_weekdays','adaptive_history','adaptive_reasons','adaptive_history_sessions','import_provenance','native_identifiers','sync_operations','sync_conflicts','recovery_records'];

export function insert(table, row) {
  const columns=Object.keys(row);
  if(!/^[a-z_]+$/.test(table)||columns.some(k=>!/^[a-z_]+$/.test(k)))throw Error('Invalid SQL identifier');
  return {statement:`INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map(()=>'?').join(',')})`,values:columns.map(k=>row[k]??null)};
}
export async function migrate(driver, migrations) {
  await driver.execute('PRAGMA foreign_keys=ON;');
  const tables=await driver.query("SELECT name FROM sqlite_master WHERE type='table'");
  let version=tables.some(t=>t.name==='schema_migrations')?(await driver.query('SELECT max(version) AS version FROM schema_migrations'))[0]?.version||0:tables.some(t=>t.name==='users')?1:0;
  if(version>SCHEMA_VERSION)throw Error('This database needs a newer application.');
  for(const migration of migrations){
    if(migration.version<=version)continue;
    try {
      if(migration.ownsTransaction||migration.version<=2)await driver.execute(migration.sql);
      else {await driver.execute('BEGIN IMMEDIATE;');await driver.execute(migration.sql);await driver.batch([insert('schema_migrations',{version:migration.version,applied_at:now()})]);await driver.execute('COMMIT;');}
      version=migration.version;
    }catch(e){try{await driver.execute('ROLLBACK;');}catch{}await driver.execute('PRAGMA foreign_keys=ON; PRAGMA legacy_alter_table=OFF;');throw e;}
  }
  await driver.execute('PRAGMA foreign_keys=ON;');
  const violations=await driver.query('PRAGMA foreign_key_check');if(violations.length)throw Error('Migration produced foreign-key violations.');
}
function flattened(value,path='',result={}){
  if(path.endsWith('/setup_key')&&typeof value==='string'&&value.startsWith('[')){try{return flattened(JSON.parse(value),path,result);}catch{}}
  if(value!==null&&typeof value==='object'){for(const [k,v]of Object.entries(value))flattened(v,path+'/'+k.replaceAll('~','~0').replaceAll('/','~1'),result);}
  else result[path]=value;
  return result;
}
function auditScalar(prefix,value){return {[prefix+'_type']:value===undefined?'absent':value===null?'null':typeof value,[prefix+'_text']:typeof value==='string'?value:null,[prefix+'_number']:typeof value==='boolean'?Number(value):typeof value==='number'?value:null};}

export class Repository {
  constructor(driver,{appVersion='1.0.0',deviceName='This device'}={}){this.driver=driver;this.appVersion=appVersion;this.deviceName=deviceName;this.chain=Promise.resolve();}
  async init(){
    const settings=Object.fromEntries((await this.driver.query("SELECT * FROM native_settings WHERE setting <> 'sync_before_link'")).map(r=>[r.setting,r.value]));
    const users=await this.driver.query('SELECT * FROM users');
    if(users.length>1)throw Error('Open each user in a separate local profile database before migration.');
    this.userId=settings.user_id||users[0]?.user_id||uuid();this.deviceId=settings.device_id||uuid();this.actorId=this.userId+':human';
    await this.driver.execute('BEGIN IMMEDIATE;');
    try{
      if(!users.length)await this.driver.batch([insert('users',{user_id:this.userId,display_name:'Local profile',email:null})]);
      await this.driver.batch([
        {statement:'INSERT OR IGNORE INTO devices VALUES(?,?,?,?)',values:[this.deviceId,this.userId,this.deviceName,now()]},
        {statement:'INSERT OR IGNORE INTO actors VALUES(?,?,?,?)',values:[this.actorId,this.userId,'human','Local user']},
        ...Object.entries({user_id:this.userId,device_id:this.deviceId}).map(([setting,value])=>({statement:'INSERT OR REPLACE INTO native_settings VALUES(?,?)',values:[setting,value]}))]);
      await this.driver.execute('COMMIT;');
    }catch(e){await this.driver.execute('ROLLBACK;');throw e;}
    this.primaryKeys={};for(const table of domainTables)this.primaryKeys[table]=(await this.driver.query('PRAGMA table_info('+table+')')).filter(c=>c.pk).sort((a,b)=>a.pk-b.pk).map(c=>c.name);
    await this.load();return clone(this.state);
  }
  async load(){
    const rows={};for(const table of domainTables)rows[table]=await this.driver.query('SELECT * FROM '+table);
    this.rows=rows;const decoded=new Decoder(rows).decode(this.userId);this.state=decoded.state;this.revisions=decoded.revisions;return clone(this.state);
  }
  serial(fn){const result=this.chain.then(fn);this.chain=result.catch(()=>{});return result;}
  async transact(change){return this.serial(async()=>{const next=clone(this.state),result=await change(next);await this.persist(next);return {state:clone(this.state),result};});}
  async importState(state,{queue=false}={}){
    return this.serial(async()=>{
      const next={...emptyState(),...clone(state),outbox:queue?clone(state.outbox||[]):[],conflict:null,recovery:[]};
      await this.persist(next,{operation:'import',auditFields:false});return clone(this.state);
    });
  }
  async persist(next,{operation='save',auditFields=true,settings={}}={}){
    validateState(next);
    if(next.exercise_collections?.length===0)delete next.exercise_collections;
    if(operation!=='import')await validateLabelChanges(this.driver,this.state,next);
    const revisions=clone(this.revisions),revisionMap=new Map(revisions.map(r=>[r.version_id,r]));
    const addRevision=(kind,entity,id=uuid())=>{if(!entity)return null;if(!revisionMap.has(id)){const r={version_id:id,user_id:this.userId,entity_kind:kind,entity_id:entity.id,created_at:now(),entity:clone(entity)};revisions.push(r);revisionMap.set(id,r);}return id;};
    const operations=(next.outbox||[]).map((o,position)=>({op_id:o.op_id,user_id:this.userId,device_id:this.deviceId,entity_kind:o.kind,entity_id:o.entity.id,base_version:o.base_version,version_id:addRevision(o.kind,o.entity,o.op_id),queued_at:revisionMap.get(o.op_id).created_at,position,attempts:0,last_error:null}));
    const conflicts=[];
    if(next.conflict){const c=next.conflict;conflicts.push({conflict_id:'active',op_id:c.op_id,entity_kind:c.kind,entity_id:c.id,server_version_id:addRevision(c.kind,c.current),message:c.message||'This record changed on another device.'});}
    const recovery=(next.recovery||[]).map((r,i)=>({recovery_id:String(i),saved_at:r.saved_at,entity_kind:r.kind,reason:r.reason??null,local_version_id:addRevision(r.kind,r.local),server_version_id:addRevision(r.kind,r.server)}));
    const encoder=new Encoder({userId:this.userId,identifiers:this.rows.native_identifiers,references:this.rows});
    const encoded=encoder.encode(next,revisions);encoded.sync_operations=operations;encoded.sync_conflicts=conflicts;encoded.recovery_records=recovery;
    const decoded=new Decoder(encoded).decode(this.userId);
    for(const list of Object.values(kinds))assertPreserved(next[list],decoded.state[list],list);
    for(const feature of ['nutrition','journal','history_imports','exercise_display_labels','exercise_collections'])assertPreserved(next[feature],decoded.state[feature],feature);
    revisions.forEach(r=>assertPreserved(r.entity,decoded.revisions.find(v=>v.version_id===r.version_id)?.entity,'queued-revision/'+r.version_id));
    const statements=[];
    // Stable relational identifiers allow small transactional changes instead of
    // rewriting the complete workout history for each recorded set.
    const additions=[];
    for(const table of [...domainTables].reverse()){
      const pk=this.primaryKeys[table];if(!pk?.length)throw Error('Missing primary key: '+table);
      const key=row=>JSON.stringify(pk.map(k=>row[k]));
      const previous=new Map((this.rows[table]||[]).map(r=>[key(r),r])),current=new Map((encoded[table]||[]).map(r=>[key(r),r]));
      for(const[k,row]of previous)if(!current.has(k))statements.push({statement:'DELETE FROM '+table+' WHERE '+pk.map(k=>k+'=?').join(' AND '),values:pk.map(k=>row[k])});
      // Unique positions are enforced immediately, even with deferred FKs.
      // Move rows that change slots first, using the full key for membership.
      if(operation!=='import'&&['workout_exercises','workout_sets','exercise_collections','exercise_collection_members','sync_operations'].includes(table)){
        let offset=1;
        for(const rows of [previous,current])for(const row of rows.values())offset=Math.max(offset,row.position+1);
        const statement='UPDATE '+table+' SET position=? WHERE '+pk.map(k=>k+'=?').join(' AND ');
        for(const [key,row] of previous){
          const nextRow=current.get(key);
          if(nextRow&&nextRow.position!==row.position)
            statements.push({statement,values:[row.position+offset,...pk.map(k=>row[k])]});
        }
      }
      for(const[k,row]of current){const old=previous.get(k);if(old&&Object.keys(row).every(f=>(old[f]??null)===(row[f]??null)))continue;
        const item=insert(table,row),updated=Object.keys(row).filter(k=>!pk.includes(k));
        if(old)item.statement+=' ON CONFLICT('+pk.join(',')+') DO UPDATE SET '+updated.map(k=>k+'=excluded.'+k).join(',');
        additions.push(item);
      }
    }
    if(operation==='import'){
      statements.length=0;additions.length=0;
      for(const table of [...domainTables].reverse())statements.push({statement:'DELETE FROM '+table,values:[]});
      for(const table of domainTables)for(const row of encoded[table]||[])additions.push(insert(table,row));
    }
    statements.push(...additions);
    for (const [setting,value] of Object.entries(settings)) {
      statements.push(insert('native_settings',{setting,value}));
    }
    let changes=0;
    for(const [kind,list]of Object.entries(kinds)){
      const before=new Map((this.state[list]||[]).map(e=>[e.id,e])),after=new Map((next[list]||[]).map(e=>[e.id,e]));
      for(const id of new Set([...before.keys(),...after.keys()])){
        const old=before.get(id),updated=after.get(id);if(JSON.stringify(old)===JSON.stringify(updated))continue;
        changes++;const eventId=uuid(),op=operations.findLast(o=>o.entity_kind===kind&&o.entity_id===id);
        statements.push(insert('audit_events',{event_id:eventId,actor_id:this.actorId,device_id:this.deviceId,occurred_at:now(),entity_kind:kind,entity_id:id,operation:updated?operation:'delete',version_id:op?.version_id??null,app_version:this.appVersion,schema_version:SCHEMA_VERSION,outcome:'committed'}));
        if(auditFields){const a=flattened(old),b=flattened(updated);for(const path of new Set([...Object.keys(a),...Object.keys(b)])){if(a[path]===b[path])continue;statements.push(insert('audit_field_changes',{event_id:eventId,field_path:path,...auditScalar('old',a[path]),...auditScalar('new',b[path])}));}}
      }
    }
    for(const feature of ['nutrition','journal','exercise_display_labels','exercise_collections'])if(JSON.stringify(this.state[feature])!==JSON.stringify(next[feature]))statements.push(insert('audit_events',{event_id:uuid(),actor_id:this.actorId,device_id:this.deviceId,occurred_at:now(),entity_kind:feature,entity_id:this.userId,operation,version_id:null,app_version:this.appVersion,schema_version:SCHEMA_VERSION,outcome:'committed'}));
    await this.driver.execute('BEGIN IMMEDIATE; PRAGMA defer_foreign_keys=ON;');
    try{await this.driver.batch(statements);const bad=await this.driver.query('PRAGMA foreign_key_check');if(bad.length)throw Error('Save rejected: relational references are invalid ('+JSON.stringify(bad.slice(0,2))+').');await this.driver.execute('COMMIT;');}
    catch(e){await this.driver.execute('ROLLBACK;');throw e;}
    // Persist and send the same wire shape even after an interrupted transfer.
    this.state=clone(next);
    this.state.outbox=decoded.state.outbox;
    this.revisions=revisions;
    this.rows=encoded;
    return changes;
  }
  async integrity(){const checks=await this.driver.query('PRAGMA integrity_check'),foreignKeys=await this.driver.query('PRAGMA foreign_key_check');return {ok:checks.length===1&&Object.values(checks[0])[0]==='ok'&&!foreignKeys.length,checks,foreignKeys};}
}
