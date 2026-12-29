const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const {once} = require('node:events');
const {chromium} = require('playwright');

// The browser only gets access to the shipped model directory, on loopback.
async function withEncoder(pack, fn) {
  const server = http.createServer(async (req, res) => {
    const file = path.resolve(pack, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!file.startsWith(pack + path.sep)) return res.writeHead(404).end();
    try {
      const bytes = await fs.readFile(file);
      const type = {'.js':'text/javascript','.wasm':'application/wasm','.json':'application/json'}[path.extname(file)];
      res.writeHead(200, {'Content-Type': type || 'application/octet-stream'}).end(bytes);
    } catch { res.writeHead(404).end(); }
  });
  server.listen(0, '127.0.0.1');
  let browser;
  try {
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const page = await browser.newPage();
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(origin + '/minilm/config.json');
    const encode = async texts => {
      const chunks = [];
      for (let i = 0; i < texts.length; i += 8) {
        const data = await page.evaluate(async batch => {
          const {encode} = await import('/encoder.js');
          return Array.from((await encode(batch)).data);
        }, texts.slice(i, i + 8));
        chunks.push(Float32Array.from(data));
      }
      const result = new Float32Array(texts.length * 384);
      let offset = 0;
      for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
      return result;
    };
    return await fn(encode);
  } finally {
    try { await browser?.close(); } finally { server.close(); }
  }
}
module.exports = {withEncoder};
