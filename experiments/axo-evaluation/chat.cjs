const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright');
const {all} = require('./cases.cjs');

async function prepare(page, origin) {
  const ready = () => page.waitForFunction(() =>
    window.WorkoutStore?.getState().initialized && navigator.serviceWorker.controller
  );
  await page.goto(origin);
  await ready();
  const warm = () => page.evaluate(async () => {
    const match = await WorkoutAxoGuide.semantic('How can I keep this session to repeat it next week?');
    return {match, edition: WorkoutAxoGuide.edition(), manual: WorkoutManual.version};
  });
  const online = await warm();
  assert(online.match);
  await page.waitForFunction(async () => Boolean(await caches.match('/axo-search/minilm-v1/minilm/onnx/model_quantized.onnx')));
  await page.context().setOffline(true);
  await page.reload();
  await ready();
  assert.deepEqual(await warm(), online);
  assert.equal(await page.evaluate(() => navigator.onLine), false);
  await page.locator('.bottom-nav [data-tab=axo]').click();
  console.log('Offline chat', online.manual, 'guide', online.edition);
}

async function newChat(page) {
  await page.getByRole('button', {name: 'Conversations', exact: true}).click();
  const drawer = page.getByRole('dialog', {name: 'Conversations', exact: true});
  await drawer.getByRole('button', {name: 'New conversation'}).click();
  await drawer.waitFor({state: 'detached'});
  await page.locator('.ask-welcome').waitFor();
}

async function ask(page, query) {
  const input = page.getByRole('textbox', {name: 'Ask Axo', exact: true});
  await input.fill(query);
  await input.press('Enter');
  await page.waitForFunction(() =>
    document.querySelector('.ask-composer textarea')?.value === '' &&
    document.querySelector('.ask-thread .ask-turn') &&
    !document.querySelector('[data-guide-status]')?.textContent
  );
  return page.locator('.ask-screen').evaluate(screen => {
    const guide = screen.querySelector('[data-axo-guide]');
    const reply = guide || screen.querySelector('.ask-turn');
    const text = [...reply.children]
      .filter(node => !node.matches('.ask-answer,[data-guide-actions]'))
      .map(node => node.innerText.trim()).filter(Boolean).join('\n');
    const actions = [...screen.querySelectorAll('.ask-turn button,.ask-turn a,.ask-replies button')]
      .filter(node => node.getClientRects().length && !node.closest('[data-guide-history]'))
      .map(node => ({
        label: node.innerText.trim() || node.getAttribute('aria-label'),
        target: node.tagName === 'A' ? node.pathname + node.hash : node.dataset.value || node.dataset.kind
      }));
    const articles = [];
    const article = guide?.querySelector('a[href*="#"]:not([href*="#search="])');
    if (article) {
      articles.push(decodeURIComponent(article.hash.slice(1)));
    } else if (guide) {
      const topics = window.WorkoutAxoBank.topics;
      for (const option of guide.querySelectorAll('[data-guide-choices] button')) {
        const node = JSON.parse(option.dataset.value);
        const topic = topics.find(t => t.id === node.id && t.title === option.innerText.trim());
        if (topic) articles.push(topic.entry);
      }
    }
    return {text, actions, articles};
  });
}

async function withApp(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'axo-evaluation-'));
  const server = spawn('python3', ['-B', 'server.py', '--port', '0', '--db', path.join(dir, 'qa.db')],
    {cwd: path.resolve(__dirname, '../..'), stdio: ['ignore', 'pipe', 'ignore']});
  let browser;
  try {
    const [message] = await Promise.race([
      once(server.stdout, 'data'),
      once(server, 'exit').then(() => { throw Error('Server failed to start'); })
    ]);
    server.stdout.resume();
    const origin = String(message).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    });
    const page = await browser.newPage({viewport: {width: 390, height: 844}, reducedMotion: 'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', req => {
      if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== origin) errors.push(req.url());
    });
    await prepare(page, origin);
    const output = await run(page);
    assert.deepEqual(errors, []);
    return output;
  } finally {
    await browser?.close();
    if (server.exitCode === null && server.signalCode === null) {
      const closed = once(server, 'close');
      server.kill();
      await closed;
    }
    fs.rmSync(dir, {recursive: true, force: true});
  }
}

async function captureChat() {
  return withApp(async page => {
    const results = new Map();
    for (const item of all) {
      if (results.size && !item.prior) await newChat(page);
      const reply = await ask(page, item.query);
      assert(reply.text || reply.actions.length, item.id);
      results.set(item.id, reply);
    }
    return results;
  });
}

module.exports = {captureChat, withApp, newChat, ask};
