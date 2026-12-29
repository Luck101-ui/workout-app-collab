const assert = require('node:assert/strict');
const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const {isDeepStrictEqual} = require('node:util');
const {all, cases, legacy, lines} = require('./cases.cjs');
const {capture} = require('./capture.cjs');

function grade(code) {
  const [kind, result] = code.split(' ');
  assert(['direct', 'clarify', 'suggest', 'other'].includes(kind));
  const wrong = result.endsWith('!');
  const cause = result.replace(/!$/, '');
  assert(['pass', 'gap', 'match', 'presentation', 'content', 'stale', 'clarification', 'unsupported'].includes(cause));
  if (wrong) assert(kind === 'direct' && cause !== 'pass');
  return {kind, cause, wrong, useful: cause === 'pass'};
}

function score(rows) {
  const expected = lines('judgments.txt');
  assert.equal(expected.length, cases.length);
  const judged = cases.map((item, i) => {
    const [id, chat, prototype, reason] = expected[i].split('|');
    assert.equal(id, item.id);
    assert(reason);
    const result = {chat: grade(chat), prototype: grade(prototype)};
    const kind = {answer: 'direct', suggestions: 'suggest', clarification: 'clarify'};
    assert.equal(result.prototype.kind, kind[rows.get(id).prototype.kind], id);
    return {...item, ...result};
  });
  const subsets = {
    all: judged,
    sourced: judged.filter(item => item.sources.length),
    ambiguous: judged.filter(item => item.task.startsWith('amb-')),
    unsupported: judged.filter(item => item.task.startsWith('unsupported-')),
    followups: judged.filter(item => item.prior)
  };
  for (const system of ['chat', 'prototype']) {
    const scores = Object.entries(subsets).map(([group, items]) => {
      const replies = items.map(item => item[system]);
      const direct = replies.filter(row => row.kind === 'direct');
      return {
        group, total: items.length, useful: replies.filter(r => r.useful).length,
        direct: direct.length, usefulDirect: direct.filter(r => r.useful).length,
        wrongInstructions: direct.filter(r => r.wrong).length
      };
    });
    console.log(system, 'first replies');
    console.table(scores);
    const misses = judged.filter(item => !item[system].useful);
    for (const [cause, items] of Object.entries(Object.groupBy(misses, item => item[system].cause))) {
      console.log(cause, items.length, items.map(i => i.id).join(' '));
    }
  }
  console.log('Useful by task');
  const groups = Object.groupBy(judged, item => item.task.split('-')[0]);
  console.table(Object.entries(groups).map(([group, items]) => ({
    group, total: items.length, chat: items.filter(i => i.chat.useful).length,
    prototype: items.filter(i => i.prototype.useful).length
  })));
  for (const [group, items] of Object.entries({development: subsets.sourced, ...Object.groupBy(legacy, i => i.task)})) {
    console.log(group, 'article hits');
    const methods = ['chat', 'keyword', 'semantic', 'combined'];
    console.table(methods.map(method => {
      const hits = items.map(({id, sources}) => {
        const row = rows.get(id);
        const found = method === 'chat' ? row.chat.articles : row.prototype[method];
        return found.slice(0, 3).findIndex(entry => sources.includes(entry));
      });
      return {method, total: hits.length, first: hits.filter(n => n === 0).length, top3: hits.filter(n => n >= 0).length};
    }));
  }
  const hits = subsets.sourced.filter(({id, sources}) => sources.includes(rows.get(id).prototype.combined[0]));
  console.log('Prototype first-place hits with useful response', hits.filter(i => i.prototype.useful).length, '/', hits.length);
  console.log('Both useful', judged.filter(i => i.chat.useful && i.prototype.useful).length);
}

async function main() {
  const [flag, output] = process.argv.slice(2);
  assert(!flag || flag === '--report' || (flag === '--candidate' && output),
    'Use no arguments, --report, or --candidate <new-file.jsonl>');
  const baseline = lines('baseline.jsonl').map(line => JSON.parse(line));
  assert.deepEqual(baseline.map(({id, query}) => ({id, query})), all.map(({id, query}) => ({id, query})));
  if (flag !== '--report') {
    const build = spawnSync('npm', ['run', 'build:web'], {cwd: path.resolve(__dirname, '../..'), stdio: 'inherit'});
    assert.equal(build.status, 0, 'Web build failed');
    const current = await capture();
    const changes = current.filter((row, i) => !isDeepStrictEqual(row, baseline[i]));
    if (flag === '--candidate') {
      fs.writeFileSync(output, current.map(row => JSON.stringify(row) + '\n').join(''), {flag: 'wx'});
      console.log('Review candidate replies. Changed cases', changes.map(row => row.id));
      return;
    }
    assert.deepEqual(changes.map(row => row.id), [], 'Mismatched cases require review before grading');
    console.log('Reproduced', current.length, 'cases on both systems');
  }
  score(new Map(baseline.map(row => [row.id, row])));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
