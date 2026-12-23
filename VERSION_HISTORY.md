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

## v270 · 23 December 2026 · Personal mappings and guided review

Core and manual `20261223-mapping-review-2`. Optional viewer unchanged at `20261219-shared-periods-viewer-1`. Training opens the personal mapping list. More opens Review mappings or Mapping rules. Both single exercise selection and a review queue use the existing draggable review sheet. A confirmed unmodified proposal stays Default. Guided review remembers the matching position on this profile. The Pro label is a preview with the existing feature switch. No billing or entitlement changes.

Validated with the web build and checks, UI audit, 22 mapping unit checks and the disposable Chrome workspace test, including entry motion, performed exercises, scoped review, resume, custom and default filters, restore and unchanged workout history. A disposable v269 upgrade through the recovery route preserved an active set and queued deferred mapping through sync. No schema or API changes. Source checkpoint precedes private push and web deployment. See the owner operations guide for observed publication and backup results. No device installation, physical Safari test or Apple upload.

## v271 · 23 December 2026 · Grouped exercise cards and expandable muscle selections

Core and manual `20261223-mapping-parts-3`. Optional viewer `20261219-shared-periods-viewer-1` unchanged. Muscle Mapping and guided review use the exercise library's card and control styles. The Default filter omits repeated labels. Expand a group to inspect this setup's anatomical selections, contribution labels and draft status. A group without selected portions stays unspecified. Viewing details never approves an assignment. The bottom sheet retains both editors, evidence, history and decision controls.

The web suite, UI audit, 22 mapping unit checks and disposable Chrome workspace regression passed. Tested 320, 390 and 430 pixel widths, enlarged text, both colour schemes, keyboard operation, unsaved changes, group-only assignments and unchanged exercise history. A synthetic v270 upgrade retained an active set and a queued deferred mapping through recovery and sync. No schema, API or calculation changes. This checkpoint precedes publication. The owner's operating guide records the deployed release and backup results. No native installation or Apple upload. Physical iPhone verification remains separate.
