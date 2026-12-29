import {CapacitorSQLite} from '@capacitor-community/sqlite';
import {NativeDriver} from './database/capacitor-driver.mjs';
import {openProfileDatabase} from './profiles.mjs';
// Only the Debug native bridge can enable this, and it selects a separate database.
export async function runSmokeTest(mode,bridge){
  const checks=[];const check=(name,value)=>{checks.push({name,passed:!!value});if(!value)throw Error(name);};
  try{
    const started=Date.now();await bridge.reportTest({report:{mode,passed:false,status:'Starting'}});
    while(!window.WorkoutStore?.getState().initialized||!document.querySelector('[data-tab]')){if(Date.now()-started>45000)throw Error('Application boot timed out ('+window.WorkoutNative?.stage+'): '+document.querySelector('#app')?.innerText?.slice(0,400));await new Promise(r=>setTimeout(r,200));}
    const store=window.WorkoutStore,state=store.getState();
    const identity=window.WorkoutExerciseIdentity;
    check('Catalogue is bundled locally',identity.catalogue.exercises.length===356&&identity.missingAdditions(state.exercises).length===0);
    check('Anatomical mappings are bundled',state.exercises.some(e=>e.muscle_attribution?.roles?.length));
    if(mode==='profiles'){
      const config=await bridge.configuration(),base=config.database;
      check('Disposable test database selected',base.startsWith('workout_test_'));
      await openProfileDatabase(CapacitorSQLite,base);
      await openProfileDatabase(CapacitorSQLite,base);
      check('Active connection can be reused', (await window.WorkoutNative.repository.integrity()).ok);
      const names=[base+'_a',base+'_b'];
      for(let i=0;i<names.length;i++){
        await openProfileDatabase(CapacitorSQLite,names[i]);
        const driver=new NativeDriver(CapacitorSQLite,names[i]);
        await driver.execute('CREATE TABLE profile_probe (value TEXT);');
        await driver.batch([{statement:'INSERT INTO profile_probe VALUES (?)',values:['profile-'+i]}]);
        await CapacitorSQLite.closeConnection({database:names[i],readonly:false});
      }
      for(let i=0;i<names.length;i++){
        await openProfileDatabase(CapacitorSQLite,names[i]);
        await openProfileDatabase(CapacitorSQLite,names[i]);
        const driver=new NativeDriver(CapacitorSQLite,names[i]);
        check('Profile '+i+' survives close, switch and reopen',(await driver.query('SELECT value FROM profile_probe'))[0].value==='profile-'+i);
        check('Profile '+i+' integrity',(await driver.query('PRAGMA integrity_check'))[0].integrity_check==='ok');
        await CapacitorSQLite.closeConnection({database:names[i],readonly:false});
      }
      check('Original test profile unchanged',state.sessions.length===0&&state.pending===0);
    }else if(mode==='personal'){
      const addedIds=new Set(identity.missingAdditions([]).map(e=>e.id));
      check('Migrated exercise catalogue',state.exercises.filter(e=>!addedIds.has(e.id)||e.version!=null).length===350);
      check('Migrated workout history',state.sessions.length===60);check('Migrated routines',window.WorkoutNative.repository.state.templates.length===12);check('Imported history is not queued as new data',state.pending===0);
    }else if(mode==='write'){
      check('Clean seed contains all supplied exercises',state.exercises.length===356);
      check('Clean seed contains no personal workouts',state.sessions.length===0&&state.templates.length===0&&state.gyms.length===0);
      const exercise=state.exercises.find(e=>e.measurement==='weight_reps');
      const gym=await store.save('gym',{id:'native-test-gym',name:'Test gym',notes:'',archived:false});
      const equipment=await store.save('equipment',{id:'native-test-equipment',name:'Test machine',gym_id:gym.id,notes:'',label:'',archived:false,adjustments:[{id:'seat',label:'Seat',unit:'position'}]});
      const setup={equipment_id:equipment.id,equipment_name:equipment.name,confirmed:true,execution:{style:'unspecified'},mapping_policy:'default',adjustments:[{id:'seat',label:'Seat',unit:'position',value:3}]};
      const x={id:'native-test-instance',exercise_id:exercise.id,name:exercise.name,body_part:exercise.body_part,category:exercise.category,measurement:exercise.measurement,notes:'',rest_seconds:90,superset_id:null,muscle_roles:exercise.muscle_roles,muscle_attribution:exercise.muscle_attribution,setup,sets:[{id:'native-test-set',type:'normal',weight:50,reps:10,completed:true,completed_at:new Date().toISOString(),effort:{scale:'rir',value:2},setup}]};
      const planned=structuredClone(x);planned.setup.confirmed=false;planned.sets.forEach(s=>{s.completed=false;s.completed_at=null;s.effort=null;s.setup.confirmed=false;});
      const template=await store.save('template',{id:'native-test-template',name:'Offline routine',folder:'',notes:'',archived:false,pinned:false,deleted:false,exercises:[planned]});
      const session=await store.save('session',{id:'native-test-session',name:'Offline workout',template_id:template.id,source_plan_id:null,started_at:new Date().toISOString(),ended_at:null,status:'active',notes:'',exercises:[x]});
      session.status='completed';session.ended_at=new Date().toISOString();await store.save('session',session);
      await store.save('bodyweight',{id:'native-test-bodyweight',name:'Weight',date:'2026-12-21',weight_kg:80,notes:'',archived:false});
      check('Offline saves committed',store.getState().sessions[0].status==='completed');
      check('Pending operations retained',store.getState().pending===6);
    }else{
      const session=state.sessions.find(s=>s.id==='native-test-session');check('Workout survives process restart',session?.status==='completed');
      check('Set values survive process restart',session?.exercises[0].sets[0].weight===50&&session?.exercises[0].sets[0].reps===10);
      check('Equipment settings survive process restart',session?.exercises[0].sets[0].setup?.adjustments[0].value===3);
      check('Routine and bodyweight survive process restart',state.templates.length===1&&state.bodyweights.length===1);
      check('Queue survives process restart',state.pending===6);
    }
    const model=await import('/anatomy/model-download.js');const modelBytes=await model.downloadModel();check('Anatomy model loads from packaged assets',new DataView(modelBytes).getUint32(0,true)===0x46546c67);
    check('Native database integrity',(await window.WorkoutNative.repository.integrity()).ok);
    await bridge.reportTest({report:{mode,passed:true,checks}});
  }catch(error){await bridge.reportTest({report:{mode,passed:false,checks,error:String(error),stack:error.stack}});}
}
