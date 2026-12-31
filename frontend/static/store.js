/* Offline-first storage. A successful save means IndexedDB committed, not server sync. */
(() => {
  'use strict';
  const DB_NAME = 'workout-offline-v1';
  const lists = {exercise:'exercises', template:'templates', session:'sessions', plan:'plans', phase:'phases', equipment:'equipment', weekly_plan:'weekly_plans', gym:'gyms', bodyweight:'bodyweights'};
  const clone = value => JSON.parse(JSON.stringify(value));
  const empty = () => ({exercises:[], templates:[], sessions:[], plans:[], phases:[], equipment:[], weekly_plans:[], gyms:[], bodyweights:[], nutrition:{schema_version:1,entries:[],targets:{},snapshots:[]}, journal:{schema_version:1,checkins:[],measurements:[]}, history_imports:[], outbox:[], conflict:null, recovery:[], initialized:false});
  function normalize(value) { const next=value||empty(); if(!next.journal)next.journal={schema_version:1,checkins:[],measurements:[]}; if(!next.nutrition)next.nutrition={schema_version:1,entries:[],targets:{},snapshots:[]}; for(const key of Object.values(lists)) if(!Array.isArray(next[key]))next[key]=[]; return window.WorkoutPlanner?.detachWeeklyTemplates(next)||next; }
  let db, state = empty(), initialized = false, syncing = false, reachable = false, error = '', saveError = '', serial = Promise.resolve();
  // accounts.js scopes storage to the profile and generation. Never add
  // diagnostic metadata to workout snapshots, exports or the mutation queue.
  let lastSyncAt = null, protectionAlert = '', divergent = [], serverAdmin = false;
  const syncStampKey = () => 'workout.sync.last.' + (window.WorkoutNative ? window.WorkoutNative.workspace?.() || 'local' : 'web');
  const listeners = new Set();
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('workout-data') : null;
  function emit() { for (const cb of listeners) { try { cb(getState()); } catch(e) { console.error(e); } } }
  function libraryExercises(s) {
    const identity=window.WorkoutExerciseIdentity;
    if (!identity) return s.exercises;
    const rows=identity.libraryRows(s.exercises);
    // Older web services can supply the previous seed indefinitely. These
    // unedited variants live in the cached bundle until explicitly saved.
    // Native installs them transactionally in the profile instead.
    if (!window.WorkoutNative) {
      if (s.initialized) rows.push(...identity.missingAdditions(rows));
      return rows;
    }
    // A first sync can bring in a user's pre-existing copy after the native
    // install. Hide only untouched provisional duplicates, never delete an
    // exercise or change the IDs used by workouts or templates.
    const additions=new Set(identity.missingAdditions([]).map(e=>e.id));
    const provisional=rows.filter(e=>e.version==null && additions.has(e.id) && identity.resolve(e));
    if (!provisional.length) return rows;
    const remaining=rows.filter(e=>!provisional.includes(e));
    const available=new Set(identity.missingAdditions(remaining).map(e=>e.id));
    const duplicate=provisional.filter(e=>!available.has(e.id));
    if (!duplicate.length) return rows;
    return rows.filter(e=>!duplicate.includes(e) ||
      [s.sessions,s.templates,s.plans].some(list=>list.some(item=>item.exercises?.some(x=>x.exercise_id===e.id))));
  }
  function getState() { return clone({...state, exercises:libraryExercises(state), deleted_library_ids:{template:state.templates.filter(x=>x.deleted).map(x=>x.id),weekly_plan:state.weekly_plans.filter(x=>x.deleted).map(x=>x.id)}, templates:state.templates.filter(x=>!x.deleted), weekly_plans:state.weekly_plans.filter(x=>!x.deleted), pending:state.outbox.length, lastSyncAt, protectionAlert, divergent, online:reachable, syncing, error, saveError}); }
  function transaction(change) {
    return new Promise((resolve,reject) => {
      const tx = db.transaction('state','readwrite'), store = tx.objectStore('state');
      let result, next;
      const req = store.get('main');
      req.onsuccess = () => {
        try { next = normalize(req.result); result = change(next); next=normalize(next); store.put(next,'main'); }
        catch(e) { tx.abort(); reject(e); }
      };
      tx.oncomplete = () => { state=next; emit(); channel?.postMessage('changed'); resolve(result); };
      tx.onerror = () => reject(tx.error || new Error('Could not save on this device.'));
      tx.onabort = () => reject(tx.error || new Error('Save was interrupted.'));
    });
  }
  async function reload() {
    if (!db) return;
    await new Promise((resolve,reject) => {
      const tx=db.transaction('state','readonly'), req=tx.objectStore('state').get('main');
      req.onsuccess=()=>{ state=normalize(req.result); emit(); resolve(); };
      req.onerror=()=>reject(req.error);
    });
  }
  function lock(fn) {
    if (navigator.locks) return navigator.locks.request('workout-sync-v1',fn);
    const result=serial.then(fn,fn); serial=result.catch(()=>{}); return result;
  }
  async function request(path, options={}) {
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),12000);
    try {
      const response=await fetch(path,{...options,cache:'no-store',signal:controller.signal,credentials:'same-origin'});
      const data=await response.json(); reachable=true;
      if (!response.ok) { const e=new Error(data.message||data.error||`Server returned ${response.status}`); e.status=response.status; e.data=data; throw e; }
      return data;
    } finally { clearTimeout(timeout); }
  }
  async function init() {
    if(initialized) return getState();
    db = await new Promise((resolve,reject) => {
      const req=indexedDB.open(DB_NAME,1);
      req.onupgradeneeded=()=>req.result.createObjectStore('state');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error||new Error('Device storage is unavailable.'));
      req.onblocked=()=>reject(new Error('Close other Workout tabs and try again.'));
    });
    db.onversionchange=()=>db.close();
    await reload(); initialized=true;
    try { lastSyncAt=Number(localStorage.getItem(syncStampKey()))||null; } catch {}
    channel && (channel.onmessage=()=>reload().catch(()=>{}));
    window.addEventListener('online',()=>sync());
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync();});
    window.addEventListener('offline',()=>{reachable=false;emit();});
    setInterval(()=>{if(document.visibilityState==='visible')sync();},30000);
    // Persist is a best-effort browser request; exported backups remain available.
    navigator.storage?.persist?.().catch(()=>{});
    sync();
    return getState();
  }
  async function save(kind, input, options={}) {
    return (await saveBatch([{kind,entity:input,preferredLabel:options.preferredLabel}]))[0];
  }
  async function saveBatch(changes) {
    if(!db) throw new Error('Device storage is not ready.');
    if(!Array.isArray(changes)||!changes.length||changes.length>100)throw new Error('Choose between 1 and 100 records to save.');
    const seen=new Set();
    const entries=changes.map(change=>{
      if(!lists[change?.kind]||!change.entity?.id)throw new Error('Invalid workout record.');
      const key=change.kind+':'+change.entity.id;
      if(seen.has(key))throw new Error('A batch cannot save the same record twice.');
      seen.add(key);
      return {kind:change.kind,entity:clone(change.entity),preferredLabel:change.preferredLabel};
    });
    let result;
    try {
      result=await transaction(s=>applyEntries(s,entries));
    } catch(e) { error=e.message || 'Could not save on this phone. Keep this screen open and export your data.'; saveError=error;emit(); throw e; }
    if(saveError){saveError='';error='';emit();}
    if(!state.conflict)sync();
    return result;
  }
  function applyEntries(s,entries) {
    window.WorkoutPlanner?.detachWeeklyTemplates(s);
    return entries.map(({kind,entity,preferredLabel})=>{
      if(kind==='weekly_plan')window.WorkoutPlanner?.detachWeeklyTemplates({...s,weekly_plans:[entity]});
      const list=s[lists[kind]], index=list.findIndex(x=>x.id===entity.id), current=list[index];
      const base=current?.version||0;
      if(['template','weekly_plan'].includes(kind)){
        if(current?.deleted&&!entity.deleted){
          if(entity.version!==0)throw new Error('This item was deleted. Reopen the library.');
          entity.version=base;entity.deleted=false;
        }
        if(entity.deleted){
          Object.assign(entity,{name:kind==='template'?'Deleted template':'Deleted weekly plan',notes:'',archived:true,pinned:false});
          Object.assign(entity,kind==='template'?{folder:'',exercises:[]}:{week_start:null,phase_id:null,slots:[]});
        }
      }
      if (Number.isInteger(entity.version) && entity.version !== base) throw new Error('This record changed in another tab or device. Reopen it before editing.');
      entity.version=base+1; entity.updated_at=new Date().toISOString();
      if(index<0)list.push(entity); else list[index]=entity;
      // Commit a simultaneous preference and record edit together. Only the
      // actual record belongs in the sync operation and its historical snapshot.
      if(kind==='exercise' && preferredLabel!==undefined) changeLabel(s,entity.id,preferredLabel);
      s.outbox.push({setup_format:1,mapping_format:2,op_id:crypto.randomUUID(),kind,base_version:base,entity:clone(entity)});
      return clone(entity);
    });
  }
  // Older versions used "discarded" for both removed history and cancellations.
  // Never turn an undone CSV import back into a second copy of the same batch.
  function deletedWorkouts(data) {
    const undone=new Set((data?.history_imports||[]).filter(b=>b.status==='undone').map(b=>b.id));
    return (data?.sessions||[]).filter(row=>row.status==='discarded' && row.ended_at &&
      !undone.has(row.import_source?.batch_id)).sort((a,b)=>Date.parse(b.started_at)-Date.parse(a.started_at));
  }
  async function restoreWorkout(id,expectedVersion) {
    if(!db)throw Error('Device storage is not ready.');
    const saved=await transaction(s=>{
      if(s.conflict)throw Error('Resolve your sync conflict in Data & sync first.');
      const row=deletedWorkouts(s).find(r=>r.id===id);
      if(!row || !Number.isSafeInteger(expectedVersion) || row.version!==expectedVersion)
        throw Error('This workout changed. Reopen Deleted workouts.');
      if(s.sessions.some(r=>r.status==='completed' && Date.parse(r.started_at)===Date.parse(row.started_at)
          && Date.parse(r.ended_at)===Date.parse(row.ended_at)))
        throw Error('A workout with these times already exists. Check History before restoring.');
      // Re-read inside the same local write transaction as the versioned queue
      // entry. A stale preview or double tap cannot create a second workout.
      return applyEntries(s,[{kind:'session',entity:{...row,status:'completed'}}])[0];
    });
    sync();
    return saved;
  }
  async function resetMappings(expected) {
    if(!db)throw new Error('Device storage is not ready.');
    const M=window.WorkoutMapping;
    if(!Array.isArray(expected)||!expected.length||!M)throw new Error('There are no saved mappings to reset.');
    let result;
    try {
      result=await transaction(s=>{
        if(s.conflict)throw new Error('Resolve the sync conflict before resetting mappings.');
        const current=s.exercises.filter(M.hasMapping),before=new Map(expected.map(e=>[e.id,e]));
        if(before.size!==expected.length||current.length!==before.size||current.some(e=>!before.has(e.id)||!M.unchanged(e,before.get(e.id))))throw new Error('Mappings changed while this warning was open. Cancel and open Reset all mappings again.');
        const at=new Date().toISOString();
        return applyEntries(s,current.map(e=>({kind:'exercise',entity:M.resetExercise(e,at)})));
      });
    } catch(e) { error=e.message||'Could not reset mappings on this device.';saveError=error;emit();throw e; }
    if(saveError){saveError='';error='';emit();}
    sync();return result;
  }
  // Compare ordered exercise and set identities without names or notes.
  // Missing optional measurements and SQL null represent the same empty field.
  function sameSets(a,b) {
    const measurements=['weight','reps','duration','distance'];
    if(!Array.isArray(a.exercises)||!Array.isArray(b.exercises)||a.exercises.length!==b.exercises.length)return false;
    return a.exercises.every((x,i)=>{
      const y=b.exercises[i];
      if(!x?.id||!x.exercise_id||x.id!==y?.id||x.exercise_id!==y.exercise_id||
         !Array.isArray(x.sets)||!Array.isArray(y.sets)||x.sets.length!==y.sets.length)return false;
      return x.sets.every((s,j)=>{
        const t=y.sets[j];
        return !!s?.id&&s.id===t?.id&&!!s.type&&s.type===t.type&&
          typeof s.completed==='boolean'&&s.completed===t.completed&&
          measurements.every(k=>(s[k]??null)===(t[k]??null)&&(s[k]==null||Number.isFinite(s[k])));
      });
    });
  }
  function backupWarning(protection){
    const {backup,external}=protection||{};
    if(backup?.state==='failed')return 'Server backup failed';
    if(backup?.state==='overdue')return 'Server backup overdue';
    if(backup?.state==='unknown')return 'Server backup status unavailable';
    if(external?.state==='failed')return 'Encrypted copy failed';
    if(external?.state==='overdue')return 'Encrypted copy overdue';
    if(external?.state==='unknown')return 'Encrypted copy status unavailable';
    return '';
  }
  // Diagnostics deliberately bypass request(): a probe must not change the
  // connection indicator, outbox, conflicts or time of the last successful sync.
  async function inspectSync(verify=false) {
    const native=window.WorkoutNative;
    const result={server:'local'};
    if(verify) {
      if(native) {
        const repo=native.repository;
        try {
          const check=await repo.serial(()=>repo.integrity());
          result.sqlite=check.ok?'ok':'failed';
        } catch { result.sqlite='unknown'; }
      }
      const ids=new Set();
      result.unique=state.sessions.every(row=>{
        if(!row.id || ids.has(row.id))return false;
        ids.add(row.id);
        return true;
      });
    }
    if(native && (!native.syncEnabled?.() || window.WorkoutNativeProfile?.demo))return result;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    try {
      const reply=await fetch('/api/sync-status',{cache:'no-store',signal:controller.signal,
        headers:verify?{'X-Workout-Integrity':'sets-v1'}:{}});
      if(!reply.ok) {
        result.server=({401:'account',403:'account',409:'account',404:'legacy',503:'storage'})[reply.status]||'error';
        return result;
      }
      const report=await reply.json();
      const rows=report?.completed;
      if(report?.ok!==true || !['postgresql','sqlite'].includes(report.storage) ||
         !Array.isArray(rows) || !rows.every(r=>typeof r?.id==='string' && r.id &&
           Number.isSafeInteger(r.version) && r.version>0))return {...result,server:'error'};
      const versions=new Map(rows.map(row=>[row.id,row.version]));
      if(versions.size!==rows.length)return {...result,server:'error'};
      result.server='connected';
      result.storage=report.storage;
      result.count=versions.size;
      result.backup=report.backup;
      result.external=report.external;
      result.warning=report.storage==='postgresql'?backupWarning(report):'';
      if(verify) {
        const local=state.sessions.filter(row=>row.status==='completed');
        // Optimistic local edits can share the next version number with a
        // different server edit. Never certify a queued or conflicted revision.
        result.match=!state.conflict && !state.outbox.length && !saveError &&
          result.unique && local.length===versions.size &&
          local.every(row=>versions.get(row.id)===row.version && versions.has(row.id));
        if(result.match && report.integrity==='sets-v1'){
          const records=new Map(rows.map(row=>[row.id,row]));
          const changed=local.filter(row=>!sameSets(row,records.get(row.id)));
          result.differences=changed.map(row=>row.id);
          result.setsMatch=!changed.length;
          result.match=result.setsMatch;
        }
      }
      return result;
    } catch {
      return {...result,server:'unreachable'};
    } finally { clearTimeout(timer); }
  }
  async function sync() {
    if(!db || syncing) return;
    syncing=true; error=''; emit();
    try {
      await lock(async()=>{
        await reload();
        if(state.conflict) return;
        while(state.outbox.length) {
          const op=clone(state.outbox[0]);
          if(window.WorkoutNative && !window.WorkoutNative.syncEnabled())return;
          if(window.WorkoutNative?.uploadInitial && op.op_id.startsWith('initial-')) {
            await window.WorkoutNative.uploadInitial(state,request,transaction);
            if(state.conflict)return;
            continue;
          }
          let reply;
          try { reply=await request('/api/mutate',{method:'POST',headers:{'Content-Type':'application/json','X-Workout-Client':'workout-web'},body:JSON.stringify(op)}); }
          catch(e) {
            if(!window.WorkoutNative && e.status===400 && e.data?.error==='validation') {
              const repaired=await transaction(s=>{
                const queued=s.outbox.filter(x=>x.kind===op.kind&&x.entity.id===op.entity.id);
                if(queued.length<2)return false;
                const latest=clone(queued[queued.length-1].entity);
                s.recovery.push({saved_at:new Date().toISOString(),kind:op.kind,reason:'validation-repair',local:clone(op.entity)});
                s.recovery=s.recovery.slice(-20);
                latest.version=op.base_version+1;
                s.outbox=s.outbox.filter(x=>!(x.kind===op.kind&&x.entity.id===op.entity.id));
                s.outbox.unshift({setup_format:1,mapping_format:2,op_id:crypto.randomUUID(),kind:op.kind,base_version:op.base_version,entity:latest});
                const list=s[lists[op.kind]], index=list.findIndex(x=>x.id===latest.id);
                if(index<0)list.push(latest);else list[index]=latest;
                return true;
              });
              if(repaired)continue;
            }
            if(e.status===409 && (!e.data?.error||e.data.error==='conflict') && (e.data?.current || !window.WorkoutNative)) {
              await transaction(s=>{s.conflict={...e.data,kind:op.kind,id:op.entity.id,op_id:op.op_id};});
              error='This record also changed on another device. Choose which version to keep.';
              return;
            }
            throw e;
          }
          if(reply?.entity?.id!==op.entity.id || !Number.isSafeInteger(reply.entity.version))
            throw Error('Invalid synchronization response.');
          await transaction(s=>{
            s.outbox=s.outbox.filter(x=>x.op_id!==op.op_id);
            const pending=s.outbox.some(x=>x.kind===op.kind&&x.entity.id===op.entity.id);
            if(!pending) {
              const list=s[lists[op.kind]], i=list.findIndex(x=>x.id===op.entity.id);
              if(i<0)list.push(reply.entity);else if((reply.entity.version||0)>=(list[i].version||0))list[i]=reply.entity;
            }
          });
        }
        const remote=await request('/api/state');
        const differences=[],copies=new Map();
        await transaction(s=>{
          for(const [kind,key] of Object.entries(lists)) {
            const protectedIds=new Set(s.outbox.filter(x=>x.kind===kind).map(x=>x.entity.id));
            const merged=new Map((remote[key]||[]).map(x=>[x.id,x]));
            const nativeSeeds=kind==='exercise' && window.WorkoutNative && window.WorkoutExerciseIdentity
              ? new Set(window.WorkoutExerciseIdentity.missingAdditions([]).map(e=>e.id)) : null;
            for(const row of s[key]) {
              const synced=merged.get(row.id);
              // A completed revision with two different sets of measurements
              // must not silently replace the device copy on a background pull.
              if(kind==='session' && row.status==='completed' && synced?.status==='completed' &&
                 row.version>0 && row.version===synced.version && !protectedIds.has(row.id) &&
                 !sameSets(row,synced)){
                differences.push(row.id);copies.set(row.id,clone(synced));
                merged.set(row.id,row);
                continue;
              }
              if(protectedIds.has(row.id)||(row.version||0)>(synced?.version||0)||
                 (!synced && row.version==null && nativeSeeds?.has(row.id)))merged.set(row.id,row);
            }
            s[key]=[...merged.values()];
          }
          const batches=new Map((remote.history_imports||[]).map(b=>[b.id,b]));
          if(window.WorkoutNative)for(const batch of s.history_imports||[]){
            const server=batches.get(batch.id);
            batches.set(batch.id,server?.version>batch.version?{...batch,...server}:batch);
          }
          s.history_imports=[...batches.values()];
          s.initialized=true;
        });
        serverAdmin=remote.server_admin===true;
        divergent=differences;driftCopies=copies;
        protectionAlert=backupWarning(remote.protection);
        if(!state.conflict && !state.outbox.length && !saveError && !divergent.length) {
          lastSyncAt=Date.now();
          try { localStorage.setItem(syncStampKey(),String(lastSyncAt)); } catch {}
          window.dispatchEvent?.(new Event('workout-sync-complete'));
        }
        window.dispatchEvent?.(new Event('workout-synced'));
      });
    } catch(e) {
      if([401,403,409].includes(e.status))serverAdmin=false;
      if(!e.status) {reachable=false;error=state.initialized?'Saved on this phone. Waiting for your Mac.':'Connect to your Mac once to load the exercise library.';}
      else error=`Sync paused: ${e.message}. Your changes remain on this phone.`;
    } finally {syncing=false;emit();}
  }
  // A review is a snapshot. Rebuild it inside the write transaction before
  // applying anything. Keep snapshots in the profile's existing recovery log.
  let driftCopies=new Map();
  function equalReview(a,b) {
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equalReview(a[k],b[k]));
  }
  function workoutConflictPair(s) {
    const c=s.conflict;
    if(c?.kind!=='session'||!c.current?.id)return null;
    const a=s.sessions.find(x=>x.id===c.id),b=c.current;
    if(!a)return null;
    return {mode:a.id===b.id?'conflict':'transfer',a,b,op:c.op_id};
  }
  function decisionRows(s) {
    return (s.recovery||[]).filter(r=>r.kind==='session'&&r.local&&r.server).map(r=>{
      const [,choice,revision]=/^review:([a-z-]+):(\d+)$/.exec(r.reason||'')||[];
      return {mode:'history',a:r.local,b:r.server,choice:choice||'earlier',version:Number(revision)||0,stamp:r.saved_at};
    }).reverse();
  }
  function pairKey(a,b) {
    return JSON.stringify([a,b].map(x=>[x.id,x.version||1]).sort(([x],[y])=>x<y?-1:1));
  }
  function localProfile(){
    return typeof window.WorkoutNative?.workspace==='function'&&!window.WorkoutNative.workspace();
  }
  function reviewItems(s=state) {
    const pending=[],history=decisionRows(s);
    const conflict=workoutConflictPair(s);
    if(conflict)pending.push(conflict);
    const held=new Set(localProfile()?[]:s.outbox.filter(op=>op.kind==='session').map(op=>op.entity.id));
    const ignored=new Set(history.filter(r=>r.choice==='both').map(r=>pairKey(r.a,r.b)));
    const complete=[];
    for(const a of s.sessions){
      if(a.status!=='completed'||held.has(a.id))continue;
      const b=driftCopies.get(a.id);
      if(b&&a.version===b.version&&!sameSets(a,b)){pending.push({mode:'difference',a,b});continue;}
      complete.push(a);
    }
    // Use a two-minute window instead of comparing every pair in a long history.
    complete.sort((a,b)=>Date.parse(b.started_at)-Date.parse(a.started_at)||a.id.localeCompare(b.id));
    for(let i=0;i<complete.length;i++){
      const a=complete[i],start=Date.parse(a.started_at),end=Date.parse(a.ended_at);
      if(!Number.isFinite(start)||!Number.isFinite(end))continue;
      for(let j=i+1;j<complete.length;j++){
        const b=complete[j],gap=start-Date.parse(b.started_at),finish=Math.abs(end-Date.parse(b.ended_at));
        if(gap>120000)break;
        if(!(finish<=120000)||ignored.has(pairKey(a,b)))continue;
        if((gap||finish)&&(!a.exercises.length||a.exercises.length!==b.exercises.length||
           !a.exercises.every((x,k)=>x.exercise_id===b.exercises[k].exercise_id)))continue;
        if(pending.length>=50)return clone({pending,history,more:true});
        pending.push({mode:'duplicate',a,b});
      }
    }
    return clone({pending,history});
  }

  // Merge only aligned exercise instances and sets. An addition on either
  // side may also represent a deletion on the other. Show every inclusion.
  function reviewPlan(pair,picks={}) {
    const {a,b}=pair,rows=[];
    let unresolved=0,blocked='';
    function choose(label,left,right,kind,exercise){
      const comparable=x=>kind==='set'&&x?Object.fromEntries(Object.entries(x).filter(([,v])=>v!=null)):x;
      const different=!equalReview(comparable(left),comparable(right));
      const key=rows.length;
      const selected=different?(picks[key]||(!left?'b':!right?'a':'')):'a';
      if(different&&selected!=='a'&&selected!=='b')unresolved++;
      rows.push({key,label,left,right,kind,exercise,different,selected});
      return selected==='b'?right:left;
    }
    function aligned(left,right){
      const longer=left.length>=right.length?left:right,shorter=longer===left?right:left;
      const ids=new Set(shorter.map(x=>x.id));
      const shared=longer.filter(x=>ids.has(x.id));
      if(shared.length!==shorter.length||!shared.every((x,i)=>x.id===shorter[i].id))return null;
      const l=new Map(left.map(x=>[x.id,x])),r=new Map(right.map(x=>[x.id,x]));
      return longer.map(x=>[l.get(x.id),r.get(x.id)]);
    }
    const without=(x,...keys)=>Object.fromEntries(Object.entries(x).filter(([k,v])=>v!=null&&!keys.includes(k)));
    if(a.id!==b.id||a.status!=='completed'||b.status!=='completed')
      return {blocked:'Only completed versions of the same workout can be merged.',rows};
    const exercises=aligned(a.exercises,b.exercises);
    if(!exercises)return {blocked:'Exercise IDs or order changed. Choose a whole workout to avoid counting exercises twice.',rows};
    const result={...a,exercises:[]};
    const unsafe='Training context changed. Choose a whole workout to preserve the original references.';
    const header=x=>without(x,'exercises','name','notes','version','updated_at','started_at','ended_at');
    if(!equalReview(header(a),header(b)))blocked=unsafe;
    for(const field of ['name','notes']){
      result[field]=choose(field==='name'?'Workout':'Notes',a[field]??'',b[field]??'','text');
    }
    const times=choose('Time',[a.started_at,a.ended_at],[b.started_at,b.ended_at],'time');
    [result.started_at,result.ended_at]=times;
    const ids=new Set();
    for(const [x,y] of exercises){
      if(!x||!y){
        const one=x||y;
        if(one.import_source||one.superset_id)blocked=unsafe;
        const keep=choose(one.name,x,y,'exercise');
        if(keep)result.exercises.push(keep);
        continue;
      }
      const base=z=>without(z,'sets','notes');
      if(!equalReview(base(x),base(y)))blocked=unsafe;
      const sets=aligned(x.sets,y.sets);
      if(!sets){blocked='Set IDs or order changed. Choose one whole workout to avoid counting sets twice.';break;}
      const out={...x,sets:[]};
      out.notes=choose(x.name+' · Notes',x.notes??'',y.notes??'','text');
      for(const [index,[l,r]] of sets.entries()){
        if(!equalReview(l?.import_source??null,r?.import_source??null))blocked=unsafe;
        const selected=choose(x.name+' · Set '+(index+1),l,r,'set',x);
        if(selected)out.sets.push(selected);
      }
      if(out.sets.length>100||!out.sets.length&&(x.sets.length||y.sets.length))blocked='Keep at least one set per exercise or choose a whole workout.';
      result.exercises.push(out);
    }
    for(const x of result.exercises)for(const set of x.sets){
      if(ids.has(set.id))blocked=unsafe;
      ids.add(set.id);
    }
    if(!result.exercises.length)blocked='Choose a whole workout.';
    return {rows,blocked,unresolved,merged:!blocked&&!unresolved?clone(result):null};
  }

  function saveDecision(s,pair,choice,version) {
    s.recovery.push({kind:'session',reason:'review:'+choice+':'+(version||0),
      saved_at:new Date().toISOString(),local:clone(pair.a),server:clone(pair.b)});
    s.recovery=s.recovery.slice(-20);
  }
  function reviewWrite(s,pair,choice,picks) {
    const {a,b,mode}=pair;
    const stale=()=>{throw Error('Workout changed. Reopen the review before choosing a version.');};
    const get=id=>s.sessions.find(x=>x.id===id);
    const queued=id=>!localProfile()&&s.outbox.some(op=>op.kind==='session'&&op.entity.id===id);
    const revise=(input,current)=>applyEntries(s,[{kind:'session',entity:{...clone(input),version:current.version}}])[0];
    if(mode==='history'){
      const entry=s.recovery.find(r=>r.saved_at===pair.stamp&&equalReview(decisionRows({recovery:[r]})[0],pair));
      if(!entry||s.conflict||!['undo-a','undo-b'].includes(choice))return stale();
      if(pair.choice==='both'){
        entry.reason='review:undone:0';
        return;
      }
      if(!['local','server','merge','archive-a','archive-b'].includes(pair.choice))return stale();
      const original=choice==='undo-a'?a:b,current=get(original.id);
      if(a.id!==b.id&&choice!==(pair.choice==='archive-a'?'undo-a':'undo-b'))return stale();
      if(!current||current.version!==pair.version||queued(current.id)||driftCopies.has(current.id)||
         original.status!=='completed'||current.status==='active')return stale();
      const restored=revise(original,current);
      entry.reason='review:undone:0';
      saveDecision(s,{a:current,b:original},'restored',restored.version);
      return;
    }
    if(mode==='conflict'||mode==='transfer'){
      if(!equalReview(workoutConflictPair(s),pair)||!s.outbox.some(o=>o.op_id===pair.op&&o.kind==='session'&&o.entity.id===a.id))return stale();
    }else if(!reviewItems(s).pending.some(row=>equalReview(row,pair)))return stale();
    if(mode==='transfer'||mode==='duplicate'){
      const initial=mode==='transfer';
      if(initial&&(!pair.op.startsWith('initial-')||!window.WorkoutNative))return stale();
      if(choice!=='both'&&choice!=='archive-a'&&!(choice==='archive-b'&&!initial))return stale();
      const target=choice==='archive-b'?b:a;
      if(choice!=='both'&&(a.status!=='completed'||b.status!=='completed'||queued(b.id)))return stale();
      if(initial){
        // Replace only this ID's never-accepted operations. The new initial
        // operation remains replayable even if the acknowledgement is lost.
        const row=get(a.id);
        if(choice==='archive-a'){
          row.status='discarded';row.version=(row.version||0)+1;row.updated_at=new Date().toISOString();
        }
        s.outbox=s.outbox.filter(o=>o.kind!=='session'||o.entity.id!==a.id);
        s.outbox.unshift({op_id:'initial-reviewed-'+crypto.randomUUID(),kind:'session',entity:clone(row),
          base_version:0,mapping_format:2,setup_format:1});
        saveDecision(s,pair,choice,row.version);
        s.conflict=null;
      }else{
        const saved=choice==='both'?target:revise({...target,status:'discarded'},target);
        if(choice!=='both')s.outbox.at(-1).op_id='review-archive-'+crypto.randomUUID();
        saveDecision(s,pair,choice,saved.version);
      }
      return;
    }
    if(!['conflict','difference'].includes(mode)||a.id!==b.id)return stale();
    const result=choice==='merge'?reviewPlan(pair,picks).merged:choice==='local'?a:choice==='server'?b:null;
    if(!result)throw Error('Review every differing set before merging.');
    if(mode==='conflict'){
      s.outbox=s.outbox.filter(o=>o.kind!=='session'||o.entity.id!==a.id);
      s.conflict=null;
    }
    s.sessions[s.sessions.findIndex(x=>x.id===a.id)]=clone(b);
    const saved=choice==='server'?b:revise(result,b);
    if(choice!=='server')s.outbox.unshift(s.outbox.pop());
    saveDecision(s,pair,choice,saved.version);
  }
  async function applyReview(pair,choice,picks={}) {
    const expected=clone(pair),selections=clone(picks);
    await lock(async()=>{
      // Do not archive the only remaining copy if the other device changed
      // the candidate during review. A failed read leaves the queue untouched.
      if(!localProfile()&&(choice==='archive-a'||choice==='archive-b')){
        if(window.WorkoutNative&&!window.WorkoutNative.syncEnabled())throw Error('Reconnect to confirm both workouts.');
        const keep=choice==='archive-a'?expected.b:expected.a;
        let remote;
        try{remote=await request('/api/state');}
        catch{throw Error('Reconnect to confirm both workouts. Nothing was changed.');}
        const found=remote.sessions.find(x=>x.id===keep.id);
        if(!found||found.status!=='completed'||found.version!==keep.version||!sameSets(found,keep))
          throw Error('The other workout changed. Sync and review both copies again.');
      }
      await transaction(s=>reviewWrite(s,expected,choice,selections));
      if(expected.mode==='difference'){
        driftCopies.delete(expected.a.id);
        divergent=divergent.filter(id=>id!==expected.a.id);
      }
    });
    error='';
    await sync();
  }

  async function resolveConflict(choice) {
    const pair=workoutConflictPair(state);
    if(pair)return applyReview(pair,choice);
    if(!['local','server'].includes(choice))throw new Error('Choose phone or server.');
    await lock(async()=>{
      await transaction(s=>{
        const c=s.conflict;if(!c)return;
        const key=lists[c.kind], index=s[key].findIndex(x=>x.id===c.id), local=s[key][index];
        s.recovery.push({saved_at:new Date().toISOString(),kind:c.kind,local:clone(local||null),server:clone(c.current||null)});
        s.recovery=s.recovery.slice(-20);
        s.outbox=s.outbox.filter(x=>!(x.kind===c.kind&&x.entity.id===c.id));
        if(choice==='local'&&local) {
          const entity={...local,version:(c.current?.version||0)+1,updated_at:new Date().toISOString()};
          s[key][index]=entity;
          s.outbox.unshift({setup_format:1,mapping_format:2,op_id:crypto.randomUUID(),kind:c.kind,base_version:c.current?.version||0,entity:clone(entity)});
        } else if(c.current) {if(index<0)s[key].push(c.current);else s[key][index]=c.current;}
        else if(index>=0)s[key].splice(index,1);
        s.conflict=null;
      });
    });
    error=''; await sync();
  }
  // Keep the user's label in the current profile. Never rewrite an exercise,
  // a historical snapshot or the sync queue when choosing a display alias.
  function eligibleLabel(s, id, label) {
    const identity=window.WorkoutExerciseIdentity;
    const exercise=libraryExercises(s).find(e=>e.id===id);
    return !!exercise && identity?.has(id) && identity.displayLabels(exercise).includes(label);
  }
  async function preferredLabel(id) {
    const label=state.exercise_display_labels?.[id];
    return typeof label==='string' && eligibleLabel(state,id,label) ? label : null;
  }
  // Rendering a list must not clone the full state or read a different profile.
  function exerciseName(exercise) {
    const id=exercise?.exercise_id||exercise?.id;
    const label=state.exercise_display_labels?.[id];
    return typeof label==='string' && window.WorkoutExerciseIdentity?.displayLabels(exercise).includes(label)
      ? label : exercise?.name || '';
  }
  function changeLabel(s,id,label) {
    if(!window.WorkoutExerciseIdentity?.has(id)) throw new Error('Unknown catalogue exercise.');
    if(label===null) {
      if(s.exercise_display_labels) {
        delete s.exercise_display_labels[id];
        if(!Object.keys(s.exercise_display_labels).length) delete s.exercise_display_labels;
      }
    } else {
      if(!eligibleLabel(s,id,label)) throw new Error('Choose a display alias for this exercise.');
      s.exercise_display_labels={...s.exercise_display_labels,[id]:label};
    }
    return label;
  }
  async function setPreferredLabel(id,label) {
    if(!db) throw new Error('Device storage is not ready.');
    return transaction(s=>changeLabel(s,id,label));
  }
  // Collections are profile-local, like display choices. Keep them out of
  // lists and the outbox so a server refresh cannot replace or upload them.
  const invalidCollectionText=/[\u0000-\u001f\u007f\ud800-\udfff]/u;
  const collectionNameKey=name=>name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
  const validCollectionId=id=>typeof id==='string'&&/^custom-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);
  function collectionMembers(name,members){
    if(typeof name!=='string'||!name||name!==name.trim()||name.length>80||invalidCollectionText.test(name)){
      throw Error('Enter a collection name of 1 to 80 characters.');
    }
    if(!Array.isArray(members))throw Error('Choose exercises from the library.');
    const ids=[...members];
    if(ids.some(key=>typeof key!=='string'||!key.trim()||invalidCollectionText.test(key))||new Set(ids).size!==ids.length){
      throw Error('Choose each exercise only once.');
    }
    return ids;
  }
  function collectionIndex(rows,id,version){
    if(!validCollectionId(id))throw Error('Invalid collection ID.');
    const index=rows.findIndex(row=>row.id===id);
    if(!Number.isSafeInteger(version)||version!==(index<0?0:rows[index].version)){
      throw Error('This collection changed or was deleted. Reopen Collections before editing.');
    }
    return index;
  }
  async function saveExerciseCollection(input){
    if(!db)throw Error('Device storage is not ready.');
    const {id,version}=input||{};
    const name=typeof input?.name==='string'?input.name.trim():'';
    const ids=collectionMembers(name,input?.exercise_ids);
    // Read the committed version and membership inside the same transaction.
    // A prior member can survive archival or temporarily missing library data.
    return transaction(s=>{
      const rows=s.exercise_collections||[],index=collectionIndex(rows,id,version);
      if(!Number.isSafeInteger(version+1))throw Error('This collection cannot be updated.');
      const key=collectionNameKey(name);
      if(rows.some(row=>row.id!==id&&collectionNameKey(row.name)===key))throw Error('You already have a collection with this name.');
      const available=new Set(rows[index]?.exercise_ids);
      for(const e of libraryExercises(s))if(!e.archived&&!e.deleted)available.add(e.id);
      if(ids.some(member=>!available.has(member)))throw Error('A selected exercise is no longer available. Remove it before saving.');
      const row={id,name,exercise_ids:ids,version:version+1};
      if(index<0)rows.push(row);else rows[index]=row;
      s.exercise_collections=rows;
      return clone(row);
    });
  }
  async function deleteExerciseCollection(id,version){
    if(!db)throw Error('Device storage is not ready.');
    return transaction(s=>{
      const rows=s.exercise_collections||[],index=collectionIndex(rows,id,version);
      if(index<0)throw Error('This collection was already deleted.');
      rows.splice(index,1);
      if(!rows.length)delete s.exercise_collections;
    });
  }
  // This additive restore reads only the collection section of a device
  // backup. Preserve the original member order, including unavailable IDs.
  function backupCollections(backup){
    if(backup?.format!=='workout-device-backup-v1'||!Array.isArray(backup.exercise_collections)){
      throw Error('Choose a Workout device backup containing exercise collections.');
    }
    const ids=new Set(),names=new Set(),incoming=[];
    for(const row of backup.exercise_collections){
      if(!row||typeof row!=='object'||Object.keys(row).length!==4||!validCollectionId(row.id)||
        !Number.isSafeInteger(row.version)||row.version<1)throw Error('Invalid collection in this backup.');
      const {id,name}=row,members=collectionMembers(name,row.exercise_ids),key=collectionNameKey(name);
      if(ids.has(id)||names.has(key))throw Error('Duplicate collections in this backup.');
      ids.add(id);
      names.add(key);
      incoming.push({id,name,exercise_ids:members});
    }
    return incoming;
  }
  function collectionRestorePlan(rows,incoming){
    const ids=new Set(rows.map(row=>row.id)),names=new Set(rows.map(row=>collectionNameKey(row.name)));
    const additions=incoming.filter(row=>!ids.has(row.id)&&!names.has(collectionNameKey(row.name)));
    return {additions,counts:{add:additions.length,skip:incoming.length-additions.length}};
  }
  function collectionRestorePreview(backup){
    if(!db)throw Error('Device storage is not ready.');
    return collectionRestorePlan(state.exercise_collections||[],backupCollections(backup)).counts;
  }
  async function restoreExerciseCollections(backup,preview){
    if(!db)throw Error('Device storage is not ready.');
    const incoming=backupCollections(backup),{add,skip}=preview||{};
    return transaction(s=>{
      const rows=s.exercise_collections||[],{additions,counts}=collectionRestorePlan(rows,incoming);
      if(counts.add!==add||counts.skip!==skip)throw Error('Collections changed. Review the backup again.');
      // New IDs prevent an editor for a deleted collection from changing a copy.
      for(const row of additions)rows.push({...row,id:'custom-'+crypto.randomUUID(),version:1});
      if(additions.length)s.exercise_collections=rows;
      return counts;
    });
  }
  // Nutrition is device-local: transactions and exports include it, sync/outbox do not.
  function nutritionChange(change) {
    if(!db)return Promise.reject(new Error('Device storage is not ready.'));
    return transaction(s=>change(s.nutrition));
  }
  const saveNutritionEntry=input=>nutritionChange(n=>clone(window.WorkoutNutrition.saveEntry(n,input,crypto.randomUUID(),new Date().toISOString())));
  const removeNutritionEntry=(id,version)=>nutritionChange(n=>window.WorkoutNutrition.removeEntry(n,id,version));
  const setNutritionTargets=input=>nutritionChange(n=>{n.targets=window.WorkoutNutrition.targets(input);return clone(n.targets);});
  const applyNutritionSnapshot=input=>nutritionChange(n=>clone(window.WorkoutNutrition.applySnapshot(n,input)));
  const journalChange=change=>!db?Promise.reject(new Error('Device storage is not ready.')):transaction(s=>change(s.journal));
  const saveJournalRecord=(kind,input)=>journalChange(j=>window.WorkoutNeeds.saveRecord(j,kind,input,crypto.randomUUID(),new Date().toISOString()));
  const removeJournalRecord=(kind,id,version)=>journalChange(j=>window.WorkoutNeeds.removeRecord(j,kind,id,version));
  const restoreJournal=input=>{const backup=window.WorkoutNeeds.validateBackup({format:'workout-journal-v1',journal:input});return journalChange(j=>window.WorkoutNeeds.restoreJournal(j,backup));};
  function exportData() {
    window.WorkoutAccounts?.queue('export');
    const data={format:'workout-device-backup-v1',exported_at:new Date().toISOString(),...clone(state)};
    const D=window.WorkoutDisciplines;if(D){data.exercises=data.exercises.map(D.exportExercise);data.discipline_catalogue={version:D.catalogue.version,definitions:clone(D.definitions),role_labels:clone(D.catalogue.role_labels)};}
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}), url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download=`workout-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    return data;
  }
  async function flushLocal(){await lock(async()=>{});if(saveError)throw Error(saveError);}
  window.WorkoutStore={init,getState,reviewItems:()=>reviewItems(),reviewPlan,applyReview,inspectSync,canManageServer:()=>serverAdmin,deletedWorkouts,restoreWorkout,exerciseName,preferredLabel,setPreferredLabel,saveExerciseCollection,deleteExerciseCollection,collectionRestorePreview,restoreExerciseCollections,flushLocal,saveJournalRecord,removeJournalRecord,restoreJournal,saveNutritionEntry,removeNutritionEntry,setNutritionTargets,applyNutritionSnapshot,save,saveBatch,resetMappings,sync,resolveConflict,exportData,subscribe(cb){listeners.add(cb);return()=>listeners.delete(cb);}};
})();
