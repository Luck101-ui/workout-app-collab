# Workout Local

From the repository root use npm ci, npm run build, npx cap sync ios and npm run test:native. Use Xcode 27 with the iOS platform and open ios/App/App.xcodeproj, scheme App. Android is a scaffold. The native app does not need a server to record workouts.

## Optional personal sync

Use the [Mac mini setup and iPhone pairing guide](../workout-postgres/README.md#conectar-el-iphone-con-historial) with PostgreSQL schema 3. Update the existing app in place after checking a full backup. Connect the personal profile in Settings → Data & sync. The credential lives in Keychain. The profile binding, pre-link recovery copy and pending operations live in the personal SQLite database. The initial transfer includes old sessions with an empty outbox. History stays private unless shared. Keep one server profile per personal database. Demo profiles, previous local groups, journal, nutrition, exercise collections and display choices remain local.

History → Deleted workouts restores a discarded session using the original ID and its existing SQLite sync queue. Check canceled sessions carefully before marking them completed. This feature uses the existing schema. The server backup only contains data already synced.

The integration test in `tests/test_postgres.py` runs `native/test-postgres.mjs` with the packaged store and a disposable database. It never connects to a phone. Verify the Keychain prompt, HTTPS, backup export and reconnection on iOS before distributing a build.

## Local voice dictation

Native preparation copies the Whisper English pack in `frontend/static/axo-voice/whisper-v1/` and its shared inference runtime in `frontend/static/axo-search/minilm-v1/vendor/` into the installer assets. The first mic tap prepares the local model. Recording requires the system microphone permission. For device acceptance, launch offline after installation, dictate a short question, review the draft, deny microphone permission and verify typing remains available. Android remains a scaffold.

## Offline exercise catalogue

The [reviewed SQL seed](../database/seeds/catalogue.sql) supplies 356 exercises to a fresh profile. The [catalogue edition](../database/README.md#supplied-exercise-identity) is separate from the native schema version. The current package uses catalogue edition 3 and SQLite schema 8. When an existing profile first receives this edition, the app installs the supplied references and any missing members of the [eight additions](../database/seeds/exercise_additions.json) in a single transaction. A matching ID or normalised title, including an archived one, blocks that addition. A first transfer from an older backup applies the same rule.

The library projects equipment qualifiers for recognised historical names. Saved exercise names, past sets and queued changes keep their original text. New local variants have a null SQLite version until edited or supplied by sync. Installing them adds no pending operations. Their first edit uses base version zero on a service without those IDs. If an upgrade fails, retain the profile and retry with the matching package. Do not replace the profile with the clean seed.

Run `node --test native/tests/exercise-identity.test.mjs` against the supplied files to test fresh profiles, upgrades, rollback and transfers with disposable databases. The packaged store tests in `npm run test:native` also check reconnecting to an earlier library.

## Personal exercise collections

Schema 8 adds ordered exercise collections and memberships to each local profile. SQLite applies migration 008 in a single transaction. Opening an existing profile keeps workouts, preferences and unsent operations. Exercise IDs survive an archive or a temporary absence from the library. Removing a list or one of its members leaves the exercises and logged history intact.

Collections stay on this device and accompany Export Backup. Transfer a fully synced device backup into an empty local profile. A profile containing only custom exercise collections already has personal data and cannot be overwritten. Older backups can omit collections. If migration fails, keep the database intact and retry with a compatible package. Do not downgrade an upgraded profile to a build that only understands schema 7.

Run `node --test native/tests/exercise-collections.test.mjs` with disposable SQLite databases to check fresh installs, upgrades, interrupted transactions, ordering and backup validation. The packaged store tests exercise first transfer and stale edits.

## Unsigned verification

```sh
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' -derivedDataPath native/artifacts/DerivedData CODE_SIGNING_ALLOWED=NO build
python3 -B scripts/audit.py --package native/artifacts/DerivedData/Build/Products/Release-iphoneos/App.app
```

Use a fresh disposable simulator for persistence testing. Never use a physical device identifier with this command.

```sh
python3 -B native/test-ios.py --simulator SIMULATOR_UUID
```

## Owner workflow on explicit device request

Supply the existing development team through local Xcode build settings at invocation. Never commit team-specific overrides, credentials or profiles. Choose a fresh CURRENT_PROJECT_VERSION using the device and TestFlight ledger. See [Apple readiness](../docs/apple/README.md).


1. Use an isolated worktree from the latest reviewed mobile source. Edit the authored web and native files. Regenerate `native/dist/` and `ios/App/App/public/` from source. Iterate in a browser or simulator with disposable data.
2. Run the affected browser tests, UI audit and checks, manual tests and `npm run test:native`. Run `npm run build`, verify both immutable builds with `build_shell.py --check` and `build_anatomy.py --check`, and run `npx cap sync ios`. Test changes to storage, plugins and lifecycle on the simulator, including persistence after relaunch. Keep the last working phone build if validation fails.
3. Pin the tested source commit. Choose an unused build number above the recorded direct and TestFlight builds. Build the signed Release for the paired iPhone. Verify the signature, bundle identifier, build number and packaged assets. Keep the previous working source and a recovery path.
4. Check that the app can be updated without losing in-progress work. Preserve all profiles and pending writes. Make a consistent private device backup and check integrity before installation. Include SQLite sidecars when present. If a save is in progress, wait for it to settle. Never force-quit over unsaved work.
5. Install in place with the same bundle ID and team. Read back the installed version and build. Compare the saved data to the backup before first launch when possible. Check preserved records, queues and integrity across any migration. Launch and record the result. Keep visual or gesture acceptance pending until actually observed.
6. If blocked, finish the source checkpoint and report the precise remaining step. On retry, check the installed version and saved state first. If the update is installed but launch is blocked, retry launch without reinstalling.

### TestFlight is a separate request

The default workflow publishes the web app. Install Workout Local only on request. Do not automatically upload an archive, assign an internal or external group, submit for review or notify testers. Follow the [TestFlight batch procedure](../SOURCE_CONTROL.md#testflight-batches) only for an explicit request covering that collection of changes. Git backups and the Mac mini web deployment are independent of Apple distribution.
