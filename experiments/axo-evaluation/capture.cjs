const assert = require('node:assert/strict');
const {all} = require('./cases.cjs');
const {captureChat} = require('./chat.cjs');
const {corpus, loadKeywordIndex, loadVectors, withModel} = require('../axo-resolver/index.cjs');
const {compile} = require('../axo-resolver/resolver.cjs');

async function capturePrototype(encode) {
  const search = compile(corpus.passages, await loadKeywordIndex());
  const {passages} = await loadVectors(encode);
  const results = new Map();
  for (const {id, query, prior} of all) {
    const vector = await encode([query]);
    const previous = results.get(prior)?.entry;
    const reply = search(query, {vector, vectors: passages, previous});
    const {kind, text, choices, entry, source, manualAnchor} = reply.response;
    const ranks = {};
    for (const method of ['keyword', 'semantic', 'combined']) {
      ranks[method] = reply[method].slice(0, 3).map(row => row.p.id);
    }
    const actions = choices?.map(c => ({label: c.title, target: c.entry})) || [];
    const result = {kind, text, actions, ...ranks};
    if (entry) Object.assign(result, {entry, source, manualAnchor});
    results.set(id, result);
  }
  return results;
}

async function capture() {
  assert(!process.env.AXO_MANUAL_DIR, 'Use the same checkout as the web app');
  const chat = await captureChat();
  console.log('Captured', chat.size, 'chat replies. Ranking', corpus.original.length, 'articles.');
  const prototype = await withModel(capturePrototype);
  return all.map(({id, query}) => ({id, query, chat: chat.get(id), prototype: prototype.get(id)}));
}

module.exports = {capture};
