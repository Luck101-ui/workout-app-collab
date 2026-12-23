# Local demo profiles

Component `workout-app`. Source checkpoint Version 260 (`v260`), Draft 1.0.0 build 5. Core/manual `20261222-native-demo-profiles-3`; optional viewer `20261219-shared-periods-viewer-1`; SQLite schema 6 unchanged. Signed Release build 5 was installed from v260 and subsequently updated to v261 on the physical iPhone 13 Pro; v261 includes these demo profiles. Startup and data preservation are verified; hands-on demo-screen acceptance is pending. The served web app is unchanged.

## Use

Open **Settings → Developer → Demo profiles**. Enter a unique name (up to 60 characters), choose **Create demo**, then **Open demo**. Up to 20 named demos are supported. A new demo contains the exercise catalogue and no personal workouts. Choose Light, Standard or Detailed during its first-run setup, then experiment with tools, dashboards and saved workouts.

Each demo retains its own configuration and unfinished setup. **Switch profile** is available in the demo banner and during setup. **Return to my profile** restores the existing personal profile. Switching saves outstanding local edits and reloads the app; an active sync or failed local save blocks the switch with an explanation.

**Run setup again** restarts the current demo's setup while keeping its workouts and existing settings until the new configuration is applied. **Reset demo to a fresh start** requires confirmation and selects a new empty generation of that demo. Other demos and the personal profile are unaffected. These are offline testing profiles; they do not duplicate or connect to hosted web demo accounts. Demo sync and server connection are blocked even if the Sync preference is enabled. Hosted duplication, access-code management and activity inspection are not local features.

## Storage and implementation

`native/profiles.mjs` validates the device-local registry `workout.native.profiles.v1`, containing only names, random IDs, generation numbers and active selection. `native/runtime.mjs` captures raw storage before `accounts.js` scopes the document. The selected profile is immutable for the document lifetime.

The personal profile retains the exact `workout` SQLite database (`Library/CapacitorDatabase/workoutSQLite.db`) and its unprefixed preferences. Each demo uses `workout_demo_<id>_<generation>` and the browser-storage prefix `native-demo:<id>:<generation>:`. Local/session storage, IndexedDB names and BroadcastChannel names are scoped. The global registry and demo preferences are excluded from personal preference enumeration/clear operations. No workouts or credentials live in the registry.

Profile switching drains the existing store/editor save queues, closes the current SQLite connection, writes the new active selection and reloads. The next boot initializes that profile's repository and catalogue. A close or registry-write failure retains the current selection, reopens its connection and exposes the error. Repeated WKWebView reloads reuse the native plugin's existing connection instead of creating a duplicate. Demos never read the owner's Keychain token, configure sync or forward server API calls. Personal sync behaviour remains unchanged.

## Recovery and limits

Reset advances only the chosen demo's generation. Previous SQLite files and preference namespaces remain on the device for recovery; they are not automatically removed. The UI opens only the latest generation, so repeated resets can grow device storage. The personal profile cannot be reset with these controls.

Export important demo records from that demo before resetting. Portable workout exports do not contain every browser preference or the profile registry. For full recovery, preserve the app container, registry and scoped browser data as well as consistent SQLite backups. Never delete the app, clear storage or replace a populated personal database to repair a demo. Advanced recovery can select an earlier generation in a preserved registry after validating the matching file/namespace; keep originals and test a copy first. Malformed registry metadata is retained, displays a warning in the manager and falls back to the existing personal profile; no registry is silently replaced.

Source recovery is the local `workout-demo-v260.bundle` under GPV `System/Maintenance/Local demo profiles 2026-12-22/`. It is a source backup, not a workout-data backup. No remote push, hosted deployment, new service, schedule, monitoring contract, permission or Android support is introduced.

## Verification

- 22 native unit/storage tests: profile validation, namespace stability, reset isolation, write failures, connection reuse and existing repository/data contracts.
- `node native/test-profiles-browser.mjs`: actual runtime and packaged UI against disposable file-backed SQLite, with only native transport mocked. Covers creation/switching, personal records and outbox preservation, independent preferences, unfinished setup resume, completed configuration, rerun, reset retention, reload reuse, close/metadata failure recovery, no server/Keychain access and 320/390/430px layouts.
- `python3 -B native/test-ios.py --simulator SIMULATOR_UUID`: real iOS SQLite plugin, offline write (7 checks), process restart (9), and separate connection close/reopen/isolation (11), including integrity and bundled anatomy. Uses unique test-only databases; Release cannot enable this test mode.
- Setup/store regression tests, UI audits, manual tests, immutable asset builders and independent source recovery checks.

Browser checks do not substitute for physical iPhone visual/touch verification or authenticated live sync. Build/install through the normal native workflow only when requested, preserving the existing app container.

Installation receipt and backup details: [native operating guide](README.md#iphone-installation--22-december-2026). A subsequent, separately verified v261 installation is now current on the phone and includes these demo profiles; both installations reported build 5. Use a new number above 5 for the next phone release.
