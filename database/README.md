# Database development

| Store | Definition | Access |
| --- | --- | --- |
| iPhone SQLite, schema 7 | migrations/001_relational.sql through 007_exercise_identity.sql | native/database/repository.mjs, codec.mjs, validation.mjs |
| Web SQLite, schema 8 | backend/database.py at the repository root | backend/server.py |
| Browser preferences and offline queue | frontend/static/store.js and app.js | Browser profile |

The version sequences are independent. The web and native files are not interchangeable. seeds/seed_exercises.json contains the built-in library. seeds/catalogue.sql is a reviewed native reference catalogue. Personal data is unnecessary. Use the tests for synthetic workouts, including migration, retry and rollback examples.

Append new native migrations and register them in native/database/files.mjs. Test a fresh install and an upgrade, failed transactions, duplicate retries and reopening after restart. Preserve IDs, version checks, queued edits and immutable snapshots. Check SQLite integrity and foreign keys. Never rebuild the catalogue from a personal database or add private imports, database files or WAL sidecars to Git.

## Supplied exercise identity

[exercise_identity.json](seeds/exercise_identity.json) is the versioned reference catalogue. It links every supplied exercise ID to a family and an equipment detail. Edition 1 covers the original 348 exercises, 124 search families and 33 equipment entries. Family membership is independent of broad movement classification, guidance inheritance, progression and discipline. For example, the four Romanian Deadlift and two single-leg variants retain six IDs within one family. The generic barbell label is unchanged. Smith machine remains under Machine, EZ bar under Barbell, and trap bar under Other. Unspecified details keep the existing category.

The immutable web shell includes the generated `exercise-identity.js` before classification and guidance scripts. The same reference file ships inside the native package, independently of the reviewed initial SQL. Neither app downloads exercise identity from a server at startup. The web app still needs its ordinary first sync to populate the user's library. Web schema 8, the existing synced exercise shape, historical rows, Strong rules and catalogue membership are unchanged.

### Change an edition

1. Keep exercise IDs stable across wording changes. Review the supplied seed, discipline, guidance, description, native SQL and importer references together. Build-time validation checks IDs, canonical names, categories and measurements against the web seed. Treat IDs in the family and equipment tables as durable keys. Do not derive them from user text or the current order.
2. For a supplied rename, retain the exact earlier label as a historical alias on its ID. Canonical and historical labels may verify an existing ID when category and tracking agree. A custom name, search term, conflicting implement or lookalike ID cannot grant catalogue defaults. Saved classifications, clears and mapping reviews still take precedence. Preserve historical proposal evidence and stale-edit checks.
3. Increase `version` and append its digest to [exercise_identity_versions.json](seeds/exercise_identity_versions.json). Never replace an existing edition. Print the digest with `python3 -B -c "import json, build_exercise_identity as i; print(i.digest(json.loads(i.REFERENCE.read_text())))"`. Increment the schema separately for breaking format changes. Run `python3 -B build_exercise_identity.py` and its `--check` mode. Build a fresh immutable shell for any change. Do not hand-edit the generated JS. The source template lives in [database](exercise-identity.template.js).
4. Rehearse a fresh profile, an upgrade, a second open, rollback of an invalid reference and a retry. Verify the generated bundle and SQL agree with every supplied ID, role key and suggested movement. Run the library tests on offline edits and active sessions. The browser upgrade test takes an optional `QA_PREVIOUS_ROOT` pointing to a previously built disposable checkout.

### Alias scopes

Every row contains `exercise_id`, `label`, `key`, `locale`, `source` and `scope`. The lookup key keeps word order, normalises case and accents, and separates tokens at punctuation. Supply a locale such as en and explicit source provenance for imports. Search terms may be shared across IDs. Never auto-select the first candidate. The reference provides four scopes.

| Scope | Meaning |
| --- | --- |
| display | An approved personal label for one variant. Normalised display labels cannot name another supplied ID. |
| search | Discovery only. A broad abbreviation may find many variants. |
| historical | A prior exact supplied name, verified only in combination with its exercise ID and compatible metadata. |
| import | A source-specific candidate. Source-only strings stay out of search and the display menu. Existing importer checks on prior decisions, measurements and loads still apply. |

Edition 1 deliberately ships no aliases. Search and importer behaviour have separate rollout steps. The `WorkoutExerciseIdentity` API exposes exact identity resolution, family variants, display choices and candidate lists. The asynchronous store methods `preferredLabel(id)` and `setPreferredLabel(id, labelOrNull)` manage a separate optional `exercise_display_labels` map in the active account's IndexedDB state or native profile. A null choice restores the default. The map survives local backups and stays out of synced records and queues. If a saved label becomes unavailable, retain it without displaying it. An unrelated custom rename cannot activate it.

### Native migration and recovery

Native schema 7 adds reference tables, local labels and movement presence. On each profile open, install the packaged catalogue inside one transaction if the edition has changed. The installer replaces reference rows only, rejects a downgrade and leaves existing user exercise names, history, reviews and queues in place. An invalid reference update rolls back and can be retried. A new app must support schema 7 even when rolling back a feature. Never open an upgraded database in an older build or reset storage to recover a catalogue.

The old format conflated explicit null with a missing movement. Only pristine, verified supplied v6 rows without edit evidence recover a default. Ambiguous nulls on edited records, historical instances, saved revisions and custom entries stay explicit. New rows preserve the distinction across restart. The basic muscle mapper uses stable legacy keys, including the colon and dot ID forms. It preserves the ten reviewed native maps and any newer personal decisions.

The web and native profiles remain separate. A web release does not migrate an installed phone.
