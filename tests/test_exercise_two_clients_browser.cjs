// Both clients sync to one disposable server. Their profiles never share browser storage.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {mkdtempSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {DatabaseSync} = require('node:sqlite');
const {chromium} = require('playwright');

const hinge = 'ex-romanian-deadlift-dumbbell';
const canonical = 'Romanian Deadlift (Dumbbell)';
const errors = [];

async function boot(page, origin) {
  if (origin) await page.goto(origin);
  else await page.reload();
  await page.waitForFunction(() => window.WorkoutStore?.getState().initialized &&
    navigator.serviceWorker.controller && !document.getElementById('app-launch'));
  await idle(page);
}
async function idle(page) {
  await page.waitForFunction(() => !WorkoutStore.getState().syncing);
}
async function sync(page) {
  await idle(page);
  await page.evaluate(() => WorkoutStore.sync());
  await idle(page);
  const s = await snapshot(page);
  assert.equal(s.conflict, null);
  assert.deepEqual(s.outbox, []);
}
function snapshot(page) {
  return page.evaluate(id => {
    const s = WorkoutStore.getState();
    const exercise = s.exercises.find(e => e.id === id);
    return {
      exercise, sessions:s.sessions, outbox:s.outbox, conflict:s.conflict, recovery:s.recovery,
      local:{collections:s.exercise_collections, aliases:s.exercise_display_labels,
        display:WorkoutStore.exerciseName(exercise)}
    };
  }, hinge);
}
async function startSession(page) {
  await page.evaluate(async exercise_id => {
    const {name, category, body_part, measurement} = WorkoutStore.getState().exercises.find(e => e.id === exercise_id);
    const entry = {id:'instance', exercise_id, name, category, body_part, measurement, notes:'', rest_seconds:0,
      sets:[{id:'set', type:'normal', weight:20, reps:8, duration:null, distance:null, completed:false, completed_at:null}]};
    await WorkoutStore.save('session', {id:'workout', name:'Hinge session', notes:'', status:'active',
      started_at:new Date(Date.now()-600000).toISOString(), ended_at:null, template_id:null, version:0, exercises:[entry]});
  }, hinge);
  await sync(page);
}
async function personalize(page, name, label, ids) {
  const row = {id:'custom-'+crypto.randomUUID(), name, exercise_ids:ids, version:0};
  await page.evaluate(async ({row, label, hinge}) => {
    await WorkoutStore.setPreferredLabel(hinge, label);
    await WorkoutStore.saveExerciseCollection(row);
  }, {row, label, hinge});
  const expected = {collections:[{...row, version:1}], aliases:{[hinge]:label}, display:label};
  const current = await snapshot(page);
  assert.deepEqual(current.local, expected);
  assert.deepEqual(current.outbox, []);
  return expected;
}
async function edit(page, notes) {
  await page.evaluate(async ({hinge, notes}) => {
    const e = WorkoutStore.getState().exercises.find(e => e.id === hinge);
    await WorkoutStore.save('exercise', {...e, notes});
  }, {hinge, notes});
  await idle(page);
}
async function log(page, finish) {
  await page.evaluate(async finish => {
    const s = WorkoutStore.getState().sessions[0], set = s.exercises[0].sets[0];
    if (finish) {
      s.status = 'completed';
      s.ended_at = new Date().toISOString();
    } else {
      set.weight = 25;
      set.completed = true;
      set.completed_at = new Date().toISOString();
    }
    await WorkoutStore.save('session', s);
  }, finish);
  await idle(page);
}
async function choose(page, choice) {
  await page.locator('.bottom-nav [data-tab=exercises]').click();
  await page.locator('#app [data-sync-line].problem').click();
  await page.locator('[data-action=conflict-'+choice+']').click();
  if (choice === 'server') await page.locator('[data-action=confirm-action]').click();
  await page.waitForFunction(() => !WorkoutStore.getState().conflict && !WorkoutStore.getState().syncing &&
    !document.querySelector('#modal-root .sheet'));
}

(async () => {
  const dir = mkdtempSync(join(tmpdir(),'workout-two-clients-')), db = join(dir,'test.sqlite3');
  const server = spawn('python3',['-B','server.py','--db',db,'--port','0'],
    {cwd:join(__dirname,'..'),stdio:['ignore','pipe','ignore']});
  let browser, sql;
  try {
    const [line] = await Promise.race([once(server.stdout,'data'), once(server,'exit').then(() => {throw Error('Test server stopped');})]);
    const origin = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    sql = new DatabaseSync(db, {readOnly:true});
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    async function client() {
      const ctx = await browser.newContext({viewport:{width:390,height:844}, reducedMotion:'reduce'});
      const p = await ctx.newPage();
      p.setDefaultTimeout(12000);
      p.on('pageerror',e => errors.push(e.message));
      await boot(p, origin);
      return p;
    }
    const a = await client();
    await startSession(a);
    const b = await client();
    const baseline = await snapshot(a);
    assert.equal(baseline.exercise.name, canonical);
    assert.deepEqual((await snapshot(b)).sessions, baseline.sessions);
    const localA = await personalize(a, 'Home', 'DB RDL', [hinge,'ex-romanian-deadlift']);
    const localB = await personalize(b, 'Gym', 'Dumbbell RDL', ['ex-box-jump',hinge]);
    const expected = new Map([[a,localA],[b,localB]]);
    const operations = () => sql.prepare('SELECT op_id FROM mutation_log').all().map(x => x.op_id);
    assert.equal(operations().length, 1);
    let version = baseline.exercise.version;
    // Two rounds cover both review choices and a later workout edit behind each blocked exercise.
    for (const choice of ['local','server']) {
      const finish = choice === 'server';
      const first = 'First '+choice, second = 'Second '+choice;
      for (const p of [a,b]) await p.context().setOffline(true);
      await Promise.all([edit(a,first), edit(b,second)]);
      await log(b,finish);
      const pending = await snapshot(b);
      assert.deepEqual(pending.outbox.map(op => op.kind), ['exercise','session']);
      assert.equal(pending.exercise.version, version+1);
      assert.equal(pending.sessions[0].status,finish?'completed':'active');
      const [exerciseOp,workoutOp] = pending.outbox;
      const aOp = (await snapshot(a)).outbox[0];
      for (const p of [a,b]) {
        const before = await snapshot(p);
        await boot(p);
        assert.equal(await p.evaluate(() => navigator.onLine),false);
        assert.deepEqual(await snapshot(p), before);
      }
      await a.context().setOffline(false);
      await sync(a);
      assert.ok(operations().includes(aOp.op_id));
      await b.context().setOffline(false);
      await b.waitForFunction(() => WorkoutStore.getState().conflict && !WorkoutStore.getState().syncing);
      const blocked = await snapshot(b);
      assert.equal(blocked.conflict.op_id,exerciseOp.op_id);
      assert.equal(blocked.conflict.current.notes,first);
      assert.deepEqual(blocked.outbox,pending.outbox);
      assert.deepEqual(blocked.sessions,pending.sessions);
      assert.equal(operations().includes(workoutOp.op_id),false);
      // An unresolved choice must survive relaunch without losing either draft.
      await boot(b);
      assert.deepEqual(await snapshot(b),blocked);
      let lost;
      if (finish) {
        // The server has committed the completed workout, but the phone never gets the acknowledgement.
        await b.route('**/api/mutate', async route => {
          const response = await route.fetch();
          lost = {op:route.request().postDataJSON(), status:response.status(), body:await response.json()};
          await route.abort('connectionreset');
        }, {times:1});
      }
      await choose(b,choice);
      const resolved = await snapshot(b);
      const copy = resolved.recovery.at(-1);
      assert.equal(copy.server.notes,first);
      assert.equal(copy.local.notes,second);
      assert.equal(copy.local.id,hinge);
      assert.equal(copy.server.id,hinge);
      assert.equal(operations().includes(exerciseOp.op_id),false);
      if (finish) {
        assert.deepEqual(lost.op,workoutOp);
        assert.equal(lost.status,200);
        assert.equal(lost.body.entity.status,'completed');
        assert.deepEqual(resolved.outbox,[workoutOp]);
        assert.ok(operations().includes(workoutOp.op_id));
        await b.context().setOffline(true);
        await boot(b);
        assert.deepEqual((await snapshot(b)).outbox,[workoutOp]);
        const replay = b.waitForResponse(r => r.url() === origin+'/api/mutate');
        await b.context().setOffline(false);
        const reply = await replay;
        assert.deepEqual(reply.request().postDataJSON(),workoutOp);
        assert.equal((await reply.json()).replayed,true);
      }
      await sync(b);
      await sync(a);
      version += choice==='local'?2:1;
      for (const p of [a,b]) {
        const saved = await snapshot(p);
        assert.deepEqual(saved.local, expected.get(p));
        assert.equal(saved.exercise.version,version);
        assert.equal(saved.exercise.notes,choice==='local'?second:first);
        assert.equal(saved.exercise.name,canonical);
        assert.equal(saved.exercise.id,hinge);
        assert.equal(saved.sessions.length,1);
        assert.equal(saved.sessions[0].version,finish?3:2);
        assert.equal(saved.sessions[0].status,finish?'completed':'active');
        const instance = saved.sessions[0].exercises[0];
        assert.equal(instance.name,canonical);
        assert.equal(instance.exercise_id,hinge);
        assert.equal(instance.sets[0].weight,25);
      }
    }
    assert.deepEqual((await snapshot(a)).sessions,(await snapshot(b)).sessions);
    assert.equal((await snapshot(b)).recovery.length,2);
    assert.equal(operations().length,6); // start, three accepted exercise edits, set, finish
    const rows = sql.prepare('SELECT session_id,exercise_id,exercise_name,set_id,weight,reps FROM completed_workout_sets').all();
    assert.deepEqual(rows.map(r => ({...r})),[{session_id:'workout',exercise_id:hinge,exercise_name:canonical,set_id:'set',weight:25,reps:8}]);
    const response = await a.request.get(origin+'/api/state');
    const remote = await response.json();
    assert.equal(remote.exercise_collections,undefined);
    assert.equal(remote.exercise_display_labels,undefined);
    assert.equal(remote.exercises.filter(e => e.id===hinge).length,1);
    assert.deepEqual(remote.sessions,(await snapshot(a)).sessions);
    assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);
    assert.deepEqual(errors,[]);
    console.log('PASS two offline clients, independent names and collections, both conflict choices, active workout, lost acknowledgement and exactly one completed set');
  } finally {
    await browser?.close();
    sql?.close();
    if (server.exitCode===null && !server.signalCode) {
      const stopped=once(server,'exit');
      server.kill();
      await stopped;
    }
    rmSync(dir,{recursive:true,force:true});
  }
})().catch(error => {console.error(error);process.exitCode=1;});
