# Database development

| Store | Definition | Access |
| --- | --- | --- |
| iPhone SQLite, schema 6 | migrations/001_relational.sql through 006_mapping_and_plan_context.sql | native/database/repository.mjs, codec.mjs, validation.mjs |
| Mac mini PostgreSQL 17, schema 2 | [workout-postgres/sql](../workout-postgres/sql) | [Python adapter](../backend/postgres.py) and [setup guide](../workout-postgres/README.md) |
| Web SQLite, schema 8 | backend/database.py at the repository root | backend/server.py |
| Browser preferences and offline queue | frontend/static/store.js and app.js | Browser profile |

The version sequences are independent. The web and native files are not interchangeable. seeds/seed_exercises.json contains the built-in library. seeds/catalogue.sql is a reviewed native reference catalogue. Personal data is unnecessary. Use the tests for synthetic workouts, including migration, retry and rollback examples.

Append new native migrations and register them in native/database/files.mjs. Test a fresh install and an upgrade, failed transactions, duplicate retries and reopening after restart. Preserve IDs, version checks, queued edits and immutable snapshots. Check SQLite integrity and foreign keys. Never rebuild the catalogue from a personal database or add private imports, database files or WAL sidecars to Git.
