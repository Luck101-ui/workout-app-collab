/* Bundled by build_exercise_identity.py. Reference data is never part of an exercise mutation. */
(function(root, factory) {
  const identity = factory(__CATALOGUE__, __ADDITIONS__);
  if (typeof module === 'object' && module.exports) module.exports = identity;
  if (root) root.WorkoutExerciseIdentity = identity;
})(typeof window === 'undefined' ? null : window, function create(input, additions) {
  'use strict';
  // Each table is a list of flat records. Copy before freezing to leave the caller's data alone.
  const table = rows => Object.freeze(rows.map(row => Object.freeze({...row})));
  const catalogue = Object.freeze({
    schema: input.schema, version: input.version,
    exercises: table(input.exercises), families: table(input.families),
    equipment: table(input.equipment), aliases: table(input.aliases)
  });
  const suppliedAdditions = table(additions || []);
  const byId = new Map(catalogue.exercises.map(row => [row.id, row]));
  const equipment = new Map(catalogue.equipment.map(e => [e.id, e.label]));
  const byFamily = new Map(catalogue.families.map(row => [row.id, []]));
  const byExercise = new Map(), byKey = new Map();
  function append(index, key, value) {
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(value);
  }
  for (const row of catalogue.exercises) byFamily.get(row.family_id).push(row);
  for (const row of catalogue.aliases) {
    append(byExercise, row.exercise_id, row);
    append(byKey, row.key, row);
  }

  // Ordered tokens for discovery. Never use a normalised term to verify a saved identity.
  function key(text) {
    return String(text ?? '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  function aliases(id, scope) {
    return (byExercise.get(id) || []).filter(row => row.scope === scope);
  }
  function recognised(row, name) {
    if (typeof name !== 'string') return false;
    const label = name.trim();
    return label === row.name || aliases(row.id, 'historical').some(a => a.label === label);
  }
  function resolve(exercise) {
    const row = byId.get(exercise?.exercise_id || exercise?.id);
    if (!row || !recognised(row, exercise.name)) return null;
    // Some legacy snapshots only carry an ID and name. Conflicting metadata disqualifies an ID.
    for (const field of ['category', 'measurement']) {
      const value = exercise[field];
      if (value != null && value !== '' && value !== row[field]) return null;
    }
    return row;
  }
  function matches(exercise, expectedName) {
    const row = resolve(exercise);
    return !!row && recognised(row, expectedName);
  }
  // Project only the library. Old snapshots and queued mutations retain their
  // original text. Keep personal or archived names that occupy the new title.
  function libraryRows(exercises) {
    let titles;
    return exercises.map(e => {
      const row = resolve(e);
      if (!row || row.name === e.name) return e;
      titles ||= new Set(exercises.map(item => key(item.name)));
      if (titles.has(key(row.name))) return e;
      return {...e, name: row.name};
    });
  }
  // An older server may still supply the previous seed. Offer only the new
  // variants and never infer that an existing same-name ID is interchangeable.
  function missingAdditions(exercises) {
    const ids = new Set(exercises.map(e => e.id));
    const absent = suppliedAdditions.filter(e => !ids.has(e.id));
    if (!absent.length) return [];
    const titles = new Set(exercises.map(e => key(e.name)));
    return absent.filter(e => !titles.has(key(e.name))).map(e => ({...e}));
  }
  function displayLabels(exercise) {
    const row = resolve(exercise);
    return row ? [...new Set(aliases(row.id, 'display').map(a => a.label))] : [];
  }
  function displayName(exercise) {
    return (typeof window !== 'undefined' && window.WorkoutStore?.exerciseName?.(exercise)) || exercise?.name || '';
  }

  // Build the public vocabulary once. Import spellings and mutable profile data
  // must never leak into this index. A lookup is not evidence of identity.
  const shortEquipment = new Map([['barbell','bb'], ['dumbbell','db'], ['kettlebell','kb'], ['bodyweight','bw']]);
  const abbreviations = new Set(shortEquipment.values());
  // Give a complete reordered query like “OHP DB” priority over a longer
  // variation. This is only a ranking hint after checking movement direction.
  const signature = parts => parts.map(word => shortEquipment.get(word) || word).sort().join(' ');
  const vocabulary = new Map();
  for (const row of catalogue.exercises) {
    const terms = (byExercise.get(row.id) || []).filter(a =>
      a.locale === 'en' && ['historical','display','search'].includes(a.scope));
    const canonical = key(row.name);
    const names = [canonical, ...terms.map(a => a.key)];
    for (const label of [row.name, ...terms.map(a => a.label)]) {
      for (const code of label.match(/\b[A-Z]{2,}\b/g) || []) abbreviations.add(code.toLowerCase());
    }
    vocabulary.set(row.id, {
      canonical, names: names.map(name => ' ' + name + ' '), terms,
      equipment: key(equipment.get(row.equipment_id)),
      signatures: new Set(names.map(name => signature(name.split(' '))))
    });
  }

  // Dotted shorthand is a typing convenience, not a new import key.
  function searchKey(query) {
    return key(String(query ?? '').replace(/\b(?:[a-z]\.)+[a-z]\b/gi, dots => {
      const joined = dots.replaceAll('.', '').toLowerCase();
      return abbreviations.has(joined) ? joined : dots;
    }));
  }

  // Smaller ranks win. Ties are left to the caller's ordering and filters.
  function searchRank(exercise, query, extra = '', preferred = '') {
    const q = searchKey(query);
    if (!q) return 0;
    const row = resolve(exercise);
    const entry = row && vocabulary.get(row.id);
    const title = entry?.canonical ?? key(exercise?.name);
    if (title === q) return 0;
    if (entry) {
      const exact = entry.terms.find(a => a.key === q);
      if (exact) {
        if (exact.scope === 'display') return exact.label === preferred ? 0 : 1;
        return 2;
      }
    }
    const names = entry?.names ?? [' ' + title + ' '];
    const parts = q.split(' ');
    // Direction is semantic. Allow "high-low" without matching "low to high".
    if (parts.includes('high') && parts.includes('low')) {
      const highFirst = parts.indexOf('high') < parts.indexOf('low');
      if (!names.some(n => n.includes(' high ') && n.includes(' low ') &&
        (n.indexOf(' high ') < n.indexOf(' low ')) === highFirst)) return Infinity;
    }
    if (parts.length > 1 && entry?.signatures.has(signature(parts))) return 3;
    const whole = term => abbreviations.has(term) || (term.length === 1 && parts.length > 1);
    const needle = ' ' + q + (whole(parts.at(-1)) ? ' ' : '');
    if (names.some(name => name.startsWith(needle))) return 4;
    if (names.some(name => name.includes(needle))) return 5;
    // Short codes require whole words: "BB" must never match "dumbbell".
    // Ordinary terms retain partial matching, including across metadata fields.
    // Match one label at a time. Combining “overhead extension” with the
    // alias “French press” would incorrectly synthesize “overhead press”.
    const terms = parts.map(term => whole(term) ? ' ' + term + ' ' : term);
    const inName = tokens => names.some(name => tokens.every(token => name.includes(token)));
    if (inName(terms)) return 6;
    const implement = entry?.equipment ?? key(exercise?.category);
    const fields = ' ' + [implement, shortEquipment.get(implement), key(exercise?.category),
      key(exercise?.body_part), key(extra)].join(' ') + ' ';
    const remaining = terms.filter(term => !fields.includes(term));
    return remaining.length < terms.length && inName(remaining) ? 7 : Infinity;
  }

  // An import term must be explicitly scoped to its source. Return every candidate.
  function candidates(text, {source = '', locale = 'en'} = {}) {
    const rows = (byKey.get(key(text)) || []).filter(a =>
      a.locale === locale && (source ? a.scope === 'import' && a.source === source : a.scope !== 'import'));
    return [...new Set(rows.map(a => a.exercise_id))].map(id => byId.get(id));
  }
  return Object.freeze({
    catalogue, create, key, resolve, matches, aliases, displayLabels, displayName, candidates, searchKey, searchRank,
    libraryRows, missingAdditions,
    equipmentLabel: exercise => equipment.get(resolve(exercise)?.equipment_id),
    has: id => byId.has(id), get: id => byId.get(id) || null,
    variants: familyId => [...(byFamily.get(familyId) || [])]
  });
});
