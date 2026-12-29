/* Disposable offline shell test. Optionally set QA_PREVIOUS_ROOT to an older built checkout. */
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const previous = process.env.QA_PREVIOUS_ROOT || root;
const edition = dir => fs.readFileSync(path.join(dir, 'static/sw.js'), 'utf8').match(/const VERSION='([^']+)'/)[1];
const catalogue = require('../database/seeds/exercise_identity.json');
const seeds = require('../database/seeds/seed_exercises.json');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'exercise-identity-'));
const db = path.join(temp, 'test.sqlite3');
let server, browser, origin;

async function start(cwd) {
  const port = origin ? new URL(origin).port : '0';
  server = spawn('python3', ['-B', 'server.py', '--port', port, '--db', db], {cwd, stdio:['ignore','pipe','pipe']});
  let stderr = '';
  server.stderr.on('data', d => { stderr = (stderr + d).slice(-1500); });
  const [data] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('Test server failed to launch ' + stderr); })]);
  const url = String(data).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  if (origin) assert.equal(url, origin);
  origin = url;
}
async function stop() {
  if (!server || server.exitCode !== null || server.signalCode) return;
  const stopped = once(server, 'exit');
  server.kill();
  await stopped;
}

(async () => {
  try {
    await start(previous);
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const context = await browser.newContext({viewport:{width:390,height:844}, reducedMotion:'reduce'});
    const p = await context.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.setDefaultTimeout(20000);
    async function boot(route, release) {
      if (route === null) await p.reload();
      else await p.goto(origin + route);
      await p.waitForFunction(() => window.WorkoutStore?.getState().initialized && !document.getElementById('app-launch'));
      assert.equal(await p.locator('meta[name=workout-release]').getAttribute('content'), release);
      // A recovery launch can show fresh HTML before its own worker takes control.
      await p.evaluate(() => {
        const workers = navigator.serviceWorker;
        workers.addEventListener('message', e => {
          if (e.source === workers.controller && e.data?.type === 'WORKOUT_VERSION') window.qaWorkerVersion = e.data.version;
        });
        const check = () => workers.controller?.postMessage({type:'WORKOUT_VERSION_REQUEST'});
        workers.addEventListener('controllerchange', check);
        check();
      });
      await p.waitForFunction(version => window.qaWorkerVersion === version, release);
    }
    const idle = () => p.waitForFunction(() => !WorkoutStore.getState().syncing);
    const synced = () => p.waitForFunction(() => !WorkoutStore.getState().pending && !WorkoutStore.getState().syncing);
    const inspect = () => p.evaluate(() => {
      const s = WorkoutStore.getState();
      return {session:s.sessions.find(x => x.id === 'qa-active'), outbox:s.outbox, conflict:s.conflict};
    });

    await boot('/', edition(previous));
    await synced();
    const baseline = await p.evaluate(() => WorkoutStore.getState().exercises.map(e => [e.id, e.name]).sort());
    const previousSeeds = JSON.parse(fs.readFileSync(path.join(previous,'seed_exercises.json'),'utf8'));
    assert.deepEqual(baseline, previousSeeds.map(e => [e.id, e.name]).sort());
    await p.evaluate(async () => {
      const {id, name, category, body_part, measurement} = WorkoutStore.getState().exercises.find(e => e.id === 'ex-romanian-deadlift');
      const exercise = {id:'qa-entry', exercise_id:id, name, category, body_part, measurement, notes:'', rest_seconds:0,
        sets:[{id:'qa-set', type:'normal', weight:60, reps:8, duration:null, distance:null, completed:false, completed_at:null}]};
      await WorkoutStore.save('session', {id:'qa-active', name:'Active', notes:'', status:'active', started_at:new Date().toISOString(),
        ended_at:null, template_id:null, version:0, exercises:[exercise]});
    });
    await synced();
    await context.setOffline(true);
    await p.evaluate(async () => {
      const e = WorkoutStore.getState().exercises.find(x => x.id === 'ex-leg-press');
      await WorkoutStore.save('exercise', {...e, name:'Personal movement', movement_family:null, disciplines:[], discipline_roles:{}});
    });
    await idle();
    const before = await inspect();
    assert.equal(before.session.exercises[0].sets[0].weight, 60);
    assert.equal(before.outbox.length, 1);
    assert.equal(before.outbox[0].entity.name, 'Personal movement');

    if (previous !== root) {
      await p.goto('about:blank');
      await stop();
      await start(root);
      await context.route('**/api/mutate', route => route.abort('internetdisconnected'));
      await context.setOffline(false);
      await boot('/api/open-workout', edition(root));
      await idle();
      assert.deepEqual(await inspect(), before);
      await context.setOffline(true);
      await context.unroute('**/api/mutate');
    }
    // Reload the document from the worker with no available API or network.
    await boot(null, edition(root));
    await idle();
    assert.equal(await p.evaluate(() => navigator.onLine), false);
    const offline = await p.evaluate(() => WorkoutExerciseIdentity.catalogue);
    assert.deepEqual(offline, catalogue);
    assert.deepEqual(offline.exercises.map(e => [e.id,e.name,e.category,e.measurement]).sort(),
      seeds.map(e => [e.id,e.name,e.category,e.measurement]).sort());
    assert.equal(offline.aliases.filter(a => a.scope === 'historical').length, 66);
    assert.equal(await p.evaluate(() => WorkoutStore.getState().exercises.find(e => e.id === 'ex-romanian-deadlift').name),
      'Romanian Deadlift (Barbell)');
    assert.equal(before.session.exercises[0].name, previousSeeds.find(e => e.id === 'ex-romanian-deadlift').name);
    const identity = await p.evaluate(async () => {
      const I = WorkoutExerciseIdentity, rows = WorkoutStore.getState().exercises;
      const edited = rows.find(e => e.id === 'ex-leg-press'), rdl = rows.find(e => e.id === 'ex-romanian-deadlift');
      const canonical = I.get(edited.id).name;
      return {
        accepted:rows.filter(e => I.matches(e, I.get(e.id).name)).length,
        variants:I.variants(I.get(rdl.id).family_id).map(e => e.equipment_id).sort(),
        edited:I.matches(edited, canonical), spoof:I.matches({...rdl, id:'qa-custom'}, rdl.name),
        incompatible:I.matches({...rdl, category:'Dumbbell'}, rdl.name),
        movement:WorkoutClassification.movement(edited), groups:WorkoutDisciplines.resolve(edited).disciplines,
        proposal:WorkoutGroupProposals.proposal(edited), rdl:WorkoutClassification.movement(rdl).id,
        preference:await WorkoutStore.preferredLabel(rdl.id)
      };
    });
    assert.deepEqual(identity, {accepted:seeds.length-1, edited:false, spoof:false, incompatible:false,
      variants:['barbell','cable','dumbbell','dumbbell','kettlebell','kettlebell','smith_machine','trap_bar'],
      movement:{id:null,source:'saved'}, groups:[], proposal:null, rdl:'hip_hinge', preference:null});
    await assert.rejects(p.evaluate(() => WorkoutStore.setPreferredLabel('ex-romanian-deadlift','Unregistered alias')), /display alias/i);
    const hinge='ex-romanian-deadlift';
    assert.deepEqual(await p.evaluate(() => ({
      rdl:WorkoutExerciseIdentity.candidates('RDL').length,
      exact:WorkoutExerciseIdentity.candidates('db rdl').map(e=>e.name),
      privateTerms:WorkoutExerciseIdentity.candidates('Box Jump Hieght').length
    })),{rdl:8,exact:['Romanian Deadlift (Dumbbell)'],privateTerms:0});
    for (const alias of ['RDL','DB RDL','Romanian Deadlift']) {
      await assert.rejects(p.evaluate(label => WorkoutStore.setPreferredLabel('ex-romanian-deadlift',label),alias),/display alias/i);
    }
    await p.evaluate(id => WorkoutStore.setPreferredLabel(id,'BB RDL'),hinge);
    await boot(null, edition(root));
    await idle();
    assert.equal(await p.evaluate(id => WorkoutStore.preferredLabel(id),hinge),'BB RDL');
    assert.deepEqual(await inspect(),before);
    // A pre-collections shell can still write the active workout. It must
    // preserve unfamiliar local state when the current client returns.
    let expected = before, collection;
    const rollback = process.env.QA_ROLLBACK_ROOT, recovered = process.env.QA_RECOVERED_ROOT;
    if (rollback || recovered) {
      assert.ok(rollback && recovered && previous !== root);
      const versions = [previous, root, rollback, recovered].map(edition);
      assert.equal(new Set(versions).size, versions.length, 'Recovery copies need fresh release IDs');
      collection = await p.evaluate(() => WorkoutStore.saveExerciseCollection({
        id:'custom-' + crypto.randomUUID(), version:0, name:'Recovery hinges',
        exercise_ids:['ex-romanian-deadlift-cable', 'ex-romanian-deadlift']
      }));
      const assertPersonal = async () => {
        const local = await p.evaluate(() => {
          const s = WorkoutStore.getState();
          return {collections:s.exercise_collections, labels:s.exercise_display_labels,
            ids:s.exercises.map(e => e.id).sort(), name:s.exercises.find(e => e.id === 'ex-leg-press').name};
        });
        assert.deepEqual(local, {collections:[collection], labels:{[hinge]:'BB RDL'},
          ids:seeds.map(e => e.id).sort(), name:'Personal movement'});
      };
      async function switchOffline(directory) {
        await p.goto('about:blank');
        await stop();
        await start(directory);
        // Download the shell through the recovery URL while data sync is unavailable.
        await context.route('**/api/mutate', route => route.abort('internetdisconnected'));
        await context.setOffline(false);
        await boot('/api/open-workout', edition(directory));
        await idle();
        await context.setOffline(true);
        await context.unroute('**/api/mutate');
        for (let i = 0; i < 2; i++) {
          await boot(null, edition(directory));
          await idle();
          assert.equal(await p.evaluate(() => navigator.onLine), false);
          assert.deepEqual(await inspect(), expected);
          await assertPersonal();
        }
      }
      await switchOffline(rollback);
      assert.equal(await p.evaluate(() => typeof WorkoutStore.saveExerciseCollection), 'undefined');
      await p.evaluate(async () => {
        const active = WorkoutStore.getState().sessions.find(s => s.id === 'qa-active');
        active.exercises[0].sets[0].weight = 62.5;
        await WorkoutStore.save('session', active);
      });
      await idle();
      expected = await inspect();
      assert.equal(expected.outbox.length, 2);
      assert.deepEqual(expected.outbox[0], before.outbox[0]);
      assert.equal(expected.outbox[1].entity.id, before.session.id);
      assert.equal(expected.session.exercises[0].sets[0].weight, 62.5);
      assert.equal(expected.session.exercises[0].name, before.session.exercises[0].name);
      await switchOffline(recovered);
      assert.equal(await p.evaluate(() => typeof WorkoutStore.saveExerciseCollection), 'function');
      const cachesKept = await p.evaluate(async versions => {
        const existing = await caches.keys();
        return Promise.all(versions.map(async version => {
          const key = 'workout-shell-' + version;
          if (!existing.includes(key)) return false;
          const cache = await caches.open(key);
          return !!(await cache.match('/releases/' + version + '/app.js')) &&
            !(await cache.keys()).some(r => new URL(r.url).pathname.startsWith('/api/'));
        }));
      }, versions);
      assert.deepEqual(cachesKept, versions.map(() => true));
      console.log('PASS repeated offline loads, ordered membership, original active set name,',
        'a second queued edit while rolled back and isolated asset caches:', versions.join(' → '));
    }
    await p.evaluate(id => WorkoutStore.setPreferredLabel(id,null),hinge);
    assert.deepEqual(await inspect(), expected);

    await context.setOffline(false);
    await p.evaluate(() => WorkoutStore.sync());
    await synced();
    const after = await inspect();
    // A successful server edit assigns the definitive update timestamp.
    if (collection) {
      assert.deepEqual(await p.evaluate(() => WorkoutStore.getState().exercise_collections), [collection]);
      assert.equal(after.session.version, before.session.version + 1);
      expected = {...expected, session:{...expected.session, updated_at:after.session.updated_at}};
    }
    assert.deepEqual(after, {...expected, outbox:[]});
    const persisted = await (await p.request.get(origin + '/api/state')).json();
    const saved = persisted.exercises.find(e => e.id === 'ex-leg-press');
    assert.equal(saved.name, 'Personal movement');
    assert.equal(saved.movement_family, null);
    assert.deepEqual(saved.disciplines, []);
    assert.deepEqual(persisted.sessions.filter(s => s.id === 'qa-active'), [expected.session]);
    assert.equal(persisted.exercise_collections, undefined);
    assert.equal(persisted.exercise_display_labels, undefined);
    assert.deepEqual(errors, []);
    console.log('PASS exercise identity', edition(previous), '→', edition(root), 'offline catalogue, protected defaults, active session and queued edit replay');
  } finally {
    await browser?.close();
    await stop();
    fs.rmSync(temp, {recursive:true, force:true});
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
