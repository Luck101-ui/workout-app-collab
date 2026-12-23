# Architecture and trust boundaries

## A workout through the system

1. Shared screens in `frontend/static/app.js` call WorkoutStore. The web implementation in `store.js` persists data and pending operations in IndexedDB.
2. In browser development the Python loopback server in `backend/server.py` exposes state, mutation, export and account routes. Web migrations and validation run in `backend/database.py`. Use one isolated database per test. The optional time projection requires an explicitly selected, already migrated external target. Leave it off. Tests use only a minimal SQL fixture.
3. For mobile, `native/prepare.mjs` packages the selected web release, substitutes the native store and updater, and bundles the bridge. `native/runtime.mjs` opens profile-specific SQLite via Capacitor. A fresh personal profile works locally. A server connection requires separate configuration, credentials and opt-in. No production sync is provisioned here.
4. Server conflicts and queued changes must remain recoverable. Tests cover retries and conflicts. Demo profiles have isolated storage. Never connect them to live accounts.

## Directory contract

The repository root remains the npm and Capacitor working directory. Xcode and Gradle stay at their standard top-level paths for plugin resolution. Relative links expose the single authored frontend, seed, migration and anatomy trees to existing tooling. Keep those links inside the checkout. The root server entry loads the backend. The build copies real files into native/dist. Generated paths, device data and signing material stay outside the index.

The existing web service has its own controller and data. This project does not operate it. Do not import its control scripts or credentials. Social screens and examples are present in source. A hosted social service, cross-account access policy, moderation queue, deletion and reporting workflows are future work. Do not assume server access in a public beta.
