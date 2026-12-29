// Compile only the bundled public manual and guide. Never load a workout store.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadCorpus(folder) {
  const sandbox = {window: {}};
  for (const file of ['manual-data.js', 'axo-bank.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(folder, file), 'utf8'), sandbox);
  }
  const manual = sandbox.window.WorkoutManual;
  const entries = manual.entries.filter(entry => entry.listed !== false);
  const listed = new Set(entries.map(entry => entry.id));
  const passages = [];
  for (const entry of entries) {
    const sections = entry.sections?.length ? entry.sections : [['', entry.body]];
    sections.forEach(([heading, body], section) => {
      body.split(/\n\s*\n/).filter(Boolean).forEach((text, paragraph) => {
        passages.push({
          id: entry.id, key: entry.id + '/' + section + '/' + paragraph,
          title: entry.title, heading, text, location: entry.location || '',
          category: entry.category, aliases: [], facet: 'reference'
        });
      });
    });
  }
  for (const topic of sandbox.window.WorkoutAxoBank.topics) {
    if (!listed.has(topic.entry)) continue;
    for (const [facet, text] of Object.entries({
      meaning: topic.answer, how: topic.how, where: topic.where, missing: topic.missing
    })) {
      passages.push({
        id: topic.entry, key: 'guide/' + topic.id + '/' + facet,
        title: topic.title, heading: '', text, category: topic.group,
        location: topic.where, aliases: [...topic.terms, ...topic.examples[facet]],
        exactQuestions: topic.examples[facet], facet
      });
    }
  }
  // Keep the historical comparison separate from the section index.
  const original = entries.map(e => ({
    id: e.id, title: e.title, input: (e.title + '. ' + (e.body || '') + ' ' +
      (e.sections || []).flat().join(' ')).split(/\s+/).slice(0, 90).join(' ')
  }));
  return {edition: manual.version, passages, original};
}
module.exports = {loadCorpus};
