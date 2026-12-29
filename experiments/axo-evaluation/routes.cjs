// Independent v393 observations. Check the controls behind several material judgments.
const assert = require('node:assert/strict');
const {cases} = require('./cases.cjs');
const {withApp, ask, newChat} = require('./chat.cjs');

async function shortcuts(page) {
  // Asking from the open drawer is impossible. Verify both segments of the route.
  await ask(page, cases[0].query);
  await newChat(page);
  const action = name => page.locator('[data-action="' + name + '"]').first();
  for (const [id, selector] of [
    ['D45', '[data-setting=textSize]'],
    ['D46', '[data-setting=unitSystem]'],
    ['D47', '[data-setting=scheme]'],
    ['D49', '[data-groups-enabled]']
  ]) {
    await ask(page, cases.find(row => row.id === id).query);
    await page.locator('[data-kind=guide-open]').click();
    const sheet = page.locator('#modal-root');
    await sheet.locator(selector).first().waitFor({state: 'attached'});
    if (id === 'D46') {
      await sheet.locator('[data-setting=restSound]').waitFor({state: 'attached'});
      assert.match(await sheet.locator(selector).innerText(), /Imperial/);
    }
    if (id === 'D47') assert.match(await sheet.locator(selector).innerText(), /Dark/);
    await action('settings-close').click();
    await newChat(page);
  }
  await ask(page, cases.find(row => row.id === 'D40').query);
  await page.locator('[data-kind=guide-open]').click();
  await page.getByRole('button', {name: 'Customise dashboard', exact: true}).click();
  await page.getByRole('button', {name: 'Add widgets', exact: true}).click();
  await page.locator('.dashboard-widget-browser').waitFor();
  console.log('New conversation, settings destinations, timer sound, dashboard and widget library verified');
}

async function weekly(page) {
  await page.evaluate(() => {
    localStorage.setItem('workout.settings', JSON.stringify({
      navigationVersion: 2, workspaceStart: 'templates', weeklyExpanded: true, templates: true
    }));
  });
  await page.reload();
  await page.waitForFunction(() => window.WorkoutStore?.getState().initialized);
  await page.locator('.bottom-nav [data-tab=start]').click();
  await page.locator('[data-action=weekly-add]').click();
  const button = name => page.getByRole('button', {name, exact: true});
  await button('Create your own').click();
  await page.locator('#weekly-plan-form [name=name]').fill('Test recurring week');
  await page.locator('#weekly-plan-form [type=submit]').click();
  const library = page.locator('.library-browser');
  await library.getByText('Test recurring week', {exact: true}).click();
  await button('Open weekly plan').click();
  await page.locator('.wk-detail').waitFor();
  assert.equal(await button('View plan').count(), 0);
  await button('Add workout').first().click();
  await page.locator('#weekly-assignment-form').waitFor();
  console.log('Creation returns to library. Preview → Open weekly plan → Add workout verified');
}

async function photo(page) {
  await page.evaluate(async () => {
    const exercise = WorkoutStore.getState().exercises.find(e => e.measurement === 'weight_reps');
    const now = new Date().toISOString();
    await WorkoutStore.save('session', {
      id: 'photo-test', name: 'Test session', status: 'completed', started_at: now, ended_at: now,
      exercises: [{...exercise, id: 'test-exercise', exercise_id: exercise.id,
        sets: [{id: 'test-set', type: 'normal', weight: 40, reps: 8, completed: true, completed_at: now}]}]
    });
  });
  await page.locator('.bottom-nav [data-tab=history]').click();
  await page.locator('[data-action=history-options][data-id=photo-test]').click();
  await page.locator('#modal-root [data-action=groups-share]').click();
  const form = page.locator('#groups-share-form');
  await form.locator('[name=friends]').check();
  const data = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]);
  await form.locator('[data-workout-photo]').setInputFiles({
    name: 'test.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64')
  });
  const preview = form.locator('.workout-photo-editor img');
  await preview.waitFor();
  await form.locator('[data-action=groups-photo-remove]').click();
  await preview.waitFor({state: 'detached'});
  assert(await form.locator('[name=friends]').isChecked());
  await form.locator('[type=submit]').click();
  await page.waitForFunction(() => WorkoutGroupsStore.get().posts.some(p => !p.photo));
  console.log('Photo removed from draft, audience retained and post saved');
}

async function logging(page) {
  await page.evaluate(async () => {
    localStorage.setItem('workout.settings', JSON.stringify({
      navigationVersion: 2, restTimer: true, restSound: false,
      warmupEnabled: true, dropEnabled: true, failureEnabled: true
    }));
    const exercise = WorkoutStore.getState().exercises.find(e => e.measurement === 'weight_reps');
    await WorkoutStore.save('session', {
      id: 'logging-test', name: 'Logging', status: 'active',
      started_at: new Date().toISOString(), ended_at: null,
      exercises: [{...exercise, id: 'logging-ex', exercise_id: exercise.id, rest_seconds: 90,
        sets: [{id: 'logging-set', type: 'normal', weight: 45, reps: 8, completed: false}]}]
    });
  });
  await page.reload();
  const action = name => page.locator('[data-action="' + name + '"]').first();
  await action('resume').click();
  await action('exercise-options').click();
  await action('replace-exercise').waitFor();
  await page.keyboard.press('Escape');
  for (const type of ['drop', 'failure', 'warmup', 'warmup']) {
    await action('set-options').click();
    await page.locator('[data-action=set-type][data-type=' + type + ']').click();
    await page.locator('.set-options-sheet').waitFor({state: 'detached'});
  }
  await action('toggle-set').click();
  await action('timer-plus').waitFor();
  const until = () => page.evaluate(() => JSON.parse(localStorage.getItem('workout.rest')).until);
  const initial = await until();
  await action('timer-plus').click();
  assert.equal(await until(), initial + 15000);
  await action('timer-minus').click();
  assert.equal(await until(), initial);
  await action('finish-prompt').click();
  await page.locator('#finish-form [type=submit]').click();
  await page.waitForFunction(() => WorkoutStore.getState().sessions.some(
    s => s.id === 'logging-test' && s.status === 'completed' && s.exercises[0].sets[0].completed
  ));
  console.log('Exercise options, set types, checkmark, timer adjustments and offline finish verified');
}

async function run() {
  for (const check of [logging, shortcuts, weekly, photo]) {
    await withApp(async page => {
      page.setDefaultTimeout(10000);
      await check(page);
    });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
