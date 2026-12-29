// Build the versioned search vectors from public guide text using the same encoder shipped to users.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const pack = 'axo-search/minilm-v1';
const examples = {
  'start-workout': ['I want to record my lifts at the gym', 'Begin tracking my training session'],
  'save-template': ['Keep this session to repeat it next week', 'Reuse the same workout another day'],
  'choose-template': ['Start training from a routine I already saved'],
  'history-totals': ['Look up the weights and sets I logged in a past workout'],
  'add-widget': ['Put another chart on my training dashboard'],
  'create-exercise': ['My exercise is missing from the library'],
  'add-movement': ['Include a lift in the workout I am doing']
};
(async () => {
  const server = spawn('python3', ['-u', '-m', 'http.server', '0', '--bind', '127.0.0.1', '--directory', path.join(root, 'frontend/static')], {stdio:['ignore','pipe','ignore']});
  let browser;
  try {
    const [line] = await once(server.stdout, 'data');
    const port = /port (\d+)/.exec(line.toString())[1];
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:'+port+'/'+pack+'/minilm/config.json');
    await page.addScriptTag({url:'/axo-bank.js'});
    const {ids, bytes} = await page.evaluate(async ({pack, examples}) => {
      const {encode} = await import('/'+pack+'/encoder.js');
      const ids = [], bytes = [];
      for (const topic of window.WorkoutAxoBank.topics) {
        const phrases = [...new Set([topic.title, topic.question, ...topic.terms, ...(examples[topic.id] || [])].filter(Boolean))];
        const output = await encode(phrases);
        for (const value of output.data) bytes.push(Math.round(value * 127));
        ids.push(...phrases.map(() => topic.id));
      }
      return {ids, bytes};
    }, {pack, examples});
    const directory = path.join(root, 'frontend/static', pack);
    fs.writeFileSync(path.join(directory, 'vectors.bin'), Buffer.from(Int8Array.from(bytes).buffer));
    fs.writeFileSync(path.join(directory, 'topics.json'), JSON.stringify(ids)+'\n');
    console.log('Encoded', ids.length, 'guide phrases.');
  } finally { await browser?.close(); server.kill(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
