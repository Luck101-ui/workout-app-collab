# Release ledger

| Source | iOS | Evidence |
| --- | --- | --- |
| v267 | 1.0.0 (13) | Previous TestFlight upload recorded 22 December 2026. Current review and distribution status unverified. |
| v269 | 1.0.0 (14) | Last documented in-place owner install and launch, 22 December 2026. |

23 December 2026. Independent project baseline from the reviewed v269 application with later workflow documentation. Core and manual `20261222-rir-button-1`, viewer `20261219-shared-periods-viewer-1`, native schema 6, web schema 8. Layout, packaging and tests changed. No new app checkpoint, upload, web deployment or phone installation. The unsigned check used the existing project version. Never reuse 14 for a new installation or upload.

Keep earlier history private. Start future application checkpoints at the next unused integer after 269, checking all ledgers first. Check build numbers separately across all device and Apple destinations. Record source tag and commit, tests, schema compatibility, private recovery verification and each actual distribution state separately.

## Web-first workflow adopted 23 December 2026

The private web app moved from v255 to the shared v269 frontend from a393439. Core and manual `20261222-rir-button-1`, optional viewer `20261219-shared-periods-viewer-1`. No database migration or backend change. A disposable upgrade retained the active workout, template and queued offline edit. The live release and recovery routes passed on both origins with 168 unique static assets checked against source. The previous bundle remains available. Existing Home Screen clients may need Update App. Physical iPhone acceptance is unverified.

The web app is the default destination for completed shared changes. Workout Local stays at the last recorded build 14 until explicitly requested. TestFlight is independent. No new app checkpoint for this publication of existing code and workflow tooling.
