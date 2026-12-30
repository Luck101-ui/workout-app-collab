# Database development

| Store | Definition | Access |
| --- | --- | --- |
| iPhone SQLite, schema 8 | migrations/001_relational.sql through 008_exercise_collections.sql | native/database/repository.mjs, codec.mjs, validation.mjs |
| Mac mini PostgreSQL 17, schema 3 | [workout-postgres/sql](../workout-postgres/sql) | [Python adapter](../backend/postgres.py) and [setup guide](../workout-postgres/README.md) |
| Web SQLite, schema 8 | backend/database.py at the repository root | backend/server.py |
| Browser preferences and offline queue | frontend/static/store.js and app.js | Browser profile |

The version sequences are independent. The web and native files are not interchangeable. seeds/seed_exercises.json contains the built-in library. seeds/catalogue.sql is a reviewed native reference catalogue. Personal data is unnecessary. Use the tests for synthetic workouts, including migration, retry and rollback examples.

Append new native migrations and register them in native/database/files.mjs. Test a fresh install and an upgrade, failed transactions, duplicate retries and reopening after restart. Preserve IDs, version checks, queued edits and immutable snapshots. Check SQLite integrity and foreign keys. Never rebuild the catalogue from a personal database or add private imports, database files or WAL sidecars to Git.

## Personal exercise collections

The shared store keeps an optional ordered `exercise_collections` array in the current device profile. Rows contain a private collection ID, a name, an ordered `exercise_ids` list and a positive version. Personal names must be unique after Unicode normalisation, whitespace folding and case conversion. A personal title may match a built-in. The six supplied collections have their own stable IDs. No discipline is assigned when a collection changes.

The web client uses the existing account-scoped IndexedDB transaction. Saving or deleting checks the committed version to reject stale drafts. The server API, server schema and outbox are unchanged. The native v8 migration adds `exercise_collections` and `exercise_collection_members` with unique positions. Removing a collection removes only the membership links. Archived or unavailable IDs retain their slots for later recovery. Use Edit to remove them explicitly.

Device backups include collections. First transfer into an empty native profile preserves IDs, order and versions. A collections-only restore reads the device backup locally, previews additions and skips conflicting IDs or normalised names. It creates copies at version 1 with new IDs to isolate them from stale editors. Renaming a copy and restoring the same file again can add the earlier name. Unavailable exercise IDs remain attached. This operation leaves other data, pending edits and conflict records intact. For upgrades from native schema 7, test interruption and retry, then reopen and check order and active workouts. Do not open a migrated profile with an older binary.

## Supplied exercise identity

[exercise_identity.json](seeds/exercise_identity.json) links each supplied ID to a family and equipment detail. Edition 3 retains the 356 exercises in 124 families with 33 equipment entries. All 348 earlier IDs keep their tracking, equipment, body region and existing muscle data. The 66 equipment qualifiers have historical labels from edition 1. Family membership is independent of movement, guidance inheritance, progression and discipline. Smith machine stays under Machine, EZ bar under Barbell and trap bar under Other.

[The eight additions](seeds/exercise_additions.json) are Romanian Deadlift (Trap Bar) and (Cable), Bulgarian Split Squat (Barbell), Lunge (Barbell), Preacher Curl (Barbell), Skull Crusher (Barbell), Single Arm Row (Dumbbell) and Overhead Press (Cable). Each has a movement suggestion and description. The eight additions have reviewable muscle proposals in edition 3.1.0. No assignments are automatically accepted. Historical evidence retains the title used when the evidence was issued. The parent picker displays the current verified title.

### Existing profiles and clients

The browser still needs its normal first sync. The immutable shell caches `exercise-identity.js` before classification and guidance. When the web service supplies an older library, the browser shows missing additions from that bundle. Opening the library queues no writes. The first explicit exercise edit starts at base version zero when the service has no row. The synced version then takes precedence. The current Python source seeds these rows for new profiles and supplies missing IDs on upgrade. The web publisher ships static assets only. Server seed installation is separate.

A verified existing ID and compatible metadata allow a read-time title update. Stored exercise names, historical workout snapshots, pending edits and custom names are never bulk rewritten. A conflicting personal title blocks a projected rename. A matching ID or normalised title, including an archived or imported entry, suppresses a new addition. No automatic merge or history reassignment occurs. Backups carry actual saved records. The bundled reference restores missing defaults.

The six visible collections are Calisthenics, Plyometrics, HIIT, Powerlifting, Olympic lifting and Cardio. Keep the Bodybuilding discipline code for old backups, explicit selections, Strong defaults and compatibility. Browse, search, filters and the editor omit it. A saved empty list continues to differ from an absent or null selection. Bodybuilding goals remain available.

Strong keeps saved choices. Twelve ambiguous historical labels in `import-catalogue.json` prompt for review, including unqualified Romanian Deadlift. The web client also checks automatic matches from the older service. Its manual picker needs a server record, so a bundled-only variant can be selected there after an exercise edit syncs. The older service can still create a variant under its original Strong ID. Updated matcher source uses the edition 2 reference for verified matches. Never preselect an exercise on family membership alone.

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

Edition 3 adds 552 display choices for 333 exercises and 1,674 search associations. Every exercise has a public lookup term. There are 1,877 distinct normalised public keys across these two scopes. The other 23 exercises have search terms only. The 66 historical records from edition 2 remain unchanged. Another 51 associations link spellings from Strong to 28 supplied IDs for source-specific review. A public term may have its own independent Strong association. Only verified canonical and historical labels can identify a saved exercise.

[Source notes and shared terms](alias_sources.json) link the compact source IDs to the reviewed base terminology. The sources support the base wording or abbreviation. Equipment qualifiers, word order, spelling and grammatical variants are editorial combinations with the supplied title. A source link does not imply that the site uses every combined string. These are English labels, with no frequency ranking. The ledger is kept in source. The offline reference carries source IDs and scopes without downloading any articles.

The 193 shared keys in the ledger require a list of candidates. For example, RDL returns eight IDs including both single-leg variations. DB RDL is a display choice for the two-leg dumbbell variant. SLDL can refer to either single-leg or stiff-legged work, and PU to push-ups or pull-ups. The display menu must never offer a shared key. Qualify the exercise before inferring a tracking or comparison relationship. Strong spelling errors and unverified setup details stay in import scope. Existing importer decisions take precedence. Running (Treadmill) and Cycling (Indoor) have potentially conflicting legacy destinations. Leave them out of this source dictionary pending explicit review.

To amend the catalogue, review each exercise ID, its qualifier, all candidates for the normalised term and the separate import rules. Update the source ledger, reviewed date, shared keys and edition together. Run the edition checks above. The builder rejects unknown sources, duplicate lookup keys for an ID, changes to the shared list without review and cross-exercise display collisions.

The offline search index ranks full names, preferred labels, public terms and historical titles before partial matches. A matching term never establishes identity. Use `searchRank` for discovery and `displayName` for presentation. Keep stored exercise names in snapshots, templates and mutations. Editing Name to an approved choice sets a local preference. A free rename is an exercise edit. A combined edit changes the preference and the exercise in one transaction, with only the exercise in the outbox.

Strong review offers compatible, available library records as suggestions. Shared terms and conflicting legacy destinations require review even when some variants are unavailable. Keep explicit matches, measurement decisions and load conventions independent of the presentation label. The source-specific rules and server checks still apply.

The `WorkoutExerciseIdentity` API exposes exact identity resolution, family variants, display choices and candidate lists. The asynchronous store methods `preferredLabel(id)` and `setPreferredLabel(id, labelOrNull)` manage a separate optional `exercise_display_labels` map in the active account's IndexedDB state or native profile. A null choice restores the default. The map survives local backups and stays out of synced records and queues. If a saved label becomes unavailable, retain it without displaying it. An unrelated custom rename cannot activate it.

### Native migration and recovery

Native schema 7 adds reference tables, local labels and movement presence. On each profile open, install the packaged catalogue inside one transaction if the edition has changed. The installer refreshes reference rows and inserts missing additions. It rejects a downgrade and leaves existing user exercise names, history, reviews and queues in place. New local variants have no server version until edited or retrieved by ID. A later sync can hide a redundant untouched variant without removing its SQL row. An invalid reference update rolls back and can be retried. A new app must support schema 7 even when rolling back a feature. Never open an upgraded database in an older build or reset storage to recover a catalogue.

The old format conflated explicit null with a missing movement. Only pristine, verified supplied v6 rows without edit evidence recover a default. Ambiguous nulls on edited records, historical instances, saved revisions and custom entries stay explicit. New rows preserve the distinction across restart. The basic muscle mapper uses stable legacy keys, including the colon and dot ID forms. It preserves the ten reviewed native maps and any newer personal decisions.

The web and native profiles remain separate. A web release does not migrate an installed phone.
