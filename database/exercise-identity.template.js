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
  // An import term must be explicitly scoped to its source. Return every candidate.
  function candidates(text, {source = '', locale = 'en'} = {}) {
    const rows = (byKey.get(key(text)) || []).filter(a =>
      a.locale === locale && (source ? a.scope === 'import' && a.source === source : a.scope !== 'import'));
    return [...new Set(rows.map(a => a.exercise_id))].map(id => byId.get(id));
  }
  return Object.freeze({
    catalogue, create, key, resolve, matches, aliases, displayLabels, candidates,
    libraryRows, missingAdditions,
    equipmentLabel: exercise => equipment.get(resolve(exercise)?.equipment_id),
    has: id => byId.has(id), get: id => byId.get(id) || null,
    variants: familyId => [...(byFamily.get(familyId) || [])]
  });
});
