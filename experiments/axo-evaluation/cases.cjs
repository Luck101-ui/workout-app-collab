const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {corpus} = require('../axo-resolver/index.cjs');

const here = name => path.join(__dirname, name);
const lines = file => fs.readFileSync(here(file), 'utf8').trim().split('\n');
const articles = new Set(corpus.original.map(row => row.id));
const cases = lines('development.txt').map((line, index) => {
  const [id, task, query, prior, key, outcome] = line.split('|');
  assert.equal(id, 'D' + String(index + 1).padStart(2, '0'));
  assert(task && query && outcome);
  const sources = ['?', '-'].includes(key) ? [] : key.split(' ');
  for (const source of sources) assert(articles.has(source), source);
  return {id, task, query, prior, sources, outcome};
});
assert.equal(cases.length, 80);
for (const [index, item] of cases.entries()) {
  if (item.prior) {
    assert.equal(item.prior, cases[index - 1].id);
    assert.equal(item.task, cases[index - 1].task);
  }
}

const legacy = ['baseline', 'fresh', 'confirmation'].flatMap(group =>
  require('../axo-resolver/' + group + '.json').map(({query, target}, index) => {
    assert(articles.has(target), target);
    return {id: group + '-' + (index + 1), task: group, query, sources: [target]};
  })
);
assert.equal(legacy.length, 44);
const all = [...cases, ...legacy];
assert.equal(new Set(all.map(row => row.query.toLowerCase())).size, all.length);
module.exports = {here, lines, cases, legacy, all};
