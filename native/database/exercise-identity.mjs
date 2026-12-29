// Packaged reference data and local display preferences have separate lifecycles.
// Reference upgrades never replace exercises, identifier mappings or sync revisions.
function catalogueRows(data) {
  const rows=[];
  function append(table, columns, values) {
    if(values.some(v=>typeof v!=='string'||!v.trim()))throw Error('Invalid exercise reference');
    rows.push({statement:'INSERT INTO '+table+' ('+columns+') VALUES ('+values.map(()=>'?').join(',')+')',values});
  }
  for(const item of data.families)append('exercise_families','family_id,label',[item.id,item.label]);
  for(const item of data.equipment)append('exercise_implements','equipment_id,label',[item.id,item.label]);
  for(const e of data.exercises)append('exercise_catalogue','exercise_id,canonical_name,family_id,equipment_id,category,measurement',
    [e.id,e.name,e.family_id,e.equipment_id,e.category,e.measurement]);
  for(const a of data.aliases){
    if(typeof a.source!=='string'||typeof a.locale!=='string'||!a.label?.trim()||!a.key?.trim())throw Error('Invalid exercise alias');
    rows.push({statement:'INSERT INTO exercise_aliases (exercise_id,label,lookup_key,scope,locale,source) VALUES (?,?,?,?,?,?)',
      values:[a.exercise_id,a.label,a.key,a.scope,a.locale,a.source]});
  }
  return rows;
}

// These are new, unedited local entries. Until a sync supplies the same ID,
// their first edit must use base version zero even on an older server. In
// SQLite null represents this state (positive versions belong to the server).
export function localAdditions(identity,exercises){
  return identity.missingAdditions(exercises).map(e=>({...e,version:null,updated_at:null}));
}

async function installAdditions(driver,identity){
  const current=await driver.query('SELECT exercise_id AS id,name FROM exercises WHERE version_id IS NULL');
  const additions=localAdditions(identity,current);
  if(!additions.length)return;
  const rows=[];
  for(const e of additions){
    // A transferred or minimal profile may lack category reference rows.
    for(const [table,field] of [['body_parts','body_part'],['exercise_categories','category'],['measurement_types','measurement']])
      rows.push({statement:'INSERT OR IGNORE INTO '+table+' ('+field+') VALUES (?)',values:[e[field]]});
    rows.push({statement:'INSERT INTO exercises (exercise_id,name,body_part,category,measurement,notes,version) VALUES (?,?,?,?,?,?,?)',
      values:[e.id,e.name,e.body_part,e.category,e.measurement,e.notes,e.version]});
  }
  await driver.batch(rows);
}

export async function installExerciseIdentity(driver,data,identity){
  if(data?.schema!==1||!Number.isSafeInteger(data.version)||data.version<1||
    !['families','equipment','exercises','aliases'].every(k=>Array.isArray(data[k]))||!data.exercises.length)
    throw Error('Invalid exercise catalogue');
  await driver.execute('BEGIN IMMEDIATE;');
  try{
    const previous=(await driver.query('SELECT version FROM exercise_catalogue_version WHERE singleton=1'))[0]?.version;
    if(previous>data.version)throw Error('This exercise catalogue needs a newer application.');
    if(previous!==data.version){
      const rows=catalogueRows(data);
      await driver.execute('DELETE FROM exercise_aliases; DELETE FROM exercise_catalogue; DELETE FROM exercise_implements; DELETE FROM exercise_families;');
      for(let i=0;i<rows.length;i+=500)await driver.batch(rows.slice(i,i+500));
      if(previous==null){
        // Only verified pristine v6 seeds can safely recover omitted movements.
        // All edits, custom exercises and queued or historical rows retain nulls.
        await driver.execute(
          'UPDATE exercises SET movement_present=CASE WHEN EXISTS ('+
          'SELECT 1 FROM exercise_catalogue c WHERE c.exercise_id=exercises.exercise_id '+
          'AND (c.canonical_name=exercises.name OR EXISTS (SELECT 1 FROM exercise_aliases h '+
          "WHERE h.exercise_id=c.exercise_id AND h.scope='historical' AND h.label=exercises.name)) "+
          'AND c.category=exercises.category AND c.measurement=exercises.measurement) THEN 0 ELSE 1 END WHERE movement_present=2;'
        );
      }
      if(data.version>=2&&(previous??0)<2){
        if(identity?.catalogue?.version!==data.version)throw Error('Exercise package and reference versions differ.');
        await installAdditions(driver,identity);
      }
      await driver.batch([{statement:'INSERT OR REPLACE INTO exercise_catalogue_version (singleton,version) VALUES (1,?)',values:[data.version]}]);
      if((await driver.query('PRAGMA foreign_key_check')).length)throw Error('Invalid exercise catalogue references');
    }
    await driver.execute('COMMIT;');
    return previous!==data.version;
  }catch(error){
    await driver.execute('ROLLBACK;');
    throw error;
  }
}

// Retain old preferences on transfer and during unrelated edits, even when
// the currently bundled edition lacks their display alias. Validate new picks.
export async function validateLabelChanges(driver,previous,next){
  for(const [id,label] of Object.entries(next.exercise_display_labels||{})){
    if(previous.exercise_display_labels?.[id]===label)continue;
    const exercise=next.exercises.find(e=>e.id===id);
    const matches=exercise&&await driver.query(
      'SELECT 1 FROM exercise_catalogue c JOIN exercise_aliases a ON a.exercise_id=c.exercise_id '+
      "WHERE c.exercise_id=? AND a.scope='display' AND a.label=? AND c.category=? AND c.measurement=? "+
      "AND (c.canonical_name=? OR EXISTS (SELECT 1 FROM exercise_aliases h WHERE h.exercise_id=c.exercise_id AND h.scope='historical' AND h.label=?)) LIMIT 1",
      [id,label,exercise.category,exercise.measurement,exercise.name.trim(),exercise.name.trim()]);
    if(!matches?.length)throw Error('Choose a display alias for this exercise.');
  }
}
