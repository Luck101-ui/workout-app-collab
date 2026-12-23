# Workout App change and version rules

The user wants the current app preserved as **Version 1** and future completed batches of app changes saved as **Version 2, Version 3, ...**, so any earlier version can be recovered. Apply this to authorized app changes; discussion and competitor research alone do not request implementation.

## Default workflow for Workout Local

In the owner’s local development environment, for an authorized mobile app change, **automatically take the completed, tested batch from source to the owner's paired iPhone, then stop**. Follow any narrower request such as “source only”. Discussion, documentation, experiments and unfinished edits do not trigger an install.

1. Start from the latest reviewed mobile source in `Documents/Workout App`. Work in an isolated branch or worktree. Use disposable data for browser and simulator tests. Edit authored source only. Check the selected source for private files as described in `SOURCE_CONTROL.md`. Verify this clean repository and the latest reviewed checkpoint. Never merge legacy history.
2. Run the checks in `SOURCE_CONTROL.md` and the mobile checkout's `native/README.md`. Keep a recoverable source checkpoint. Build and sign one local update per completed batch. Allocate each new build a unique number from one increasing sequence across device installs and TestFlight uploads.
3. Verify the package and a consistent private backup before installing **in place** over Workout Local. Preserve personal and demo data, active workouts, settings and queued changes. Verify the installed build, data and launch separately. Do not interrupt an in-progress edit or uninstall to fix a failure.
4. If tests, data safety, signing or device access block the update, preserve the last working installation, finish the safe source work and report the exact step still pending. Resume from the verified commit when possible. Never use TestFlight to bypass a device issue.

### Separate release decisions

- **TestFlight always requires an explicit request for the selected collection of changes**, including internal testing. No automatic Apple upload, review submission, tester assignment or notification. A Git push, tag, phone install or successful test grants no release permission. “Prepare a beta” stops before upload.
- On request, identify the approved source and changes since the previous TestFlight build. Release only that source to the requested destination. Check group and notification settings before upload. Clarify only unresolved scope. Approval applies to that batch and those actions alone.
- App Store publication and deployment to the Mac mini web service each require their own explicit instruction.
- Report the source checkpoint, checks and backup, iPhone build and verification, TestFlight and Mac mini status separately. Say “unchanged by this task” for untouched destinations. Distinguish device launch from hands-on acceptance.

## Source and version history

- Read `SOURCE_CONTROL.md` and `VERSION_HISTORY.md`. Earlier checkpoints through v269 remain private in the legacy archive. Keep the numbering continuous. Do not push historical tags here.
- The checkout is independent of the running web service. Never switch, reset or clean that service tree to test a change.
- For future native/TestFlight releases, follow the adopted Beta / Release Candidate / Released naming and numeric version/build rules in `SOURCE_CONTROL.md`. Record exact source-to-build mappings and observed distribution status in `VERSION_HISTORY.md`; keep existing integer source tags and web release IDs unchanged.
- Save meaningful development checkpoints as commits. For each completed, verified batch of app changes, add an entry to `VERSION_HISTORY.md`, commit the reviewed files, and create the next unused annotated integer tag (`v2`, `v3`, etc.). A documentation-only change does not consume an app version. Check local and remote tags before choosing the number; never move or force-replace an existing tag.
- Each history entry states the date, change, source tag, core/manual and optional-viewer release identifiers, relevant validation, data/schema compatibility and deployment status. Keep planned, source-saved, deployed and phone-verified states distinct. A Git tag does not deploy anything.
- Push authorized completed commits and the specific new tag to the existing private repository, then verify the remote commit and dereferenced tag. If access or an explicit task restriction prevents this, report the checkpoint as local only. Never stage unrelated files, credentials, private runtime state or generated duplicate bundles.
- Preserve the existing immutable asset-release procedure. App checkpoint tags and runtime release IDs are different identifiers. Always use fresh runtime IDs for changed bundles, including rollback releases; retain earlier bundles.
- For a requested rollback, preserve the latest work, review schema/API compatibility and unsynced device state, then prepare the chosen behavior in an isolated branch and validate it with disposable data. Publish the recovery as a new numbered version. Do not rewind history, replace workout databases, clear browser storage or discard queues as part of a code rollback. Data recovery is a separate explicit request.
- On the owner’s Mac maintain canonical and GPV documentation using the `maintain-system-documentation` skill, including the allowlisted mirror and applicable checks. Report the version/tag, backup verification, relevant tests and actual deployment status when completing app changes.

These instructions are the development workflow, not a background watcher or an in-app version-switching feature.

## UI component changes

Before changing an interface family, read `ui/README.md` and run `python3 -B ui/audit.py --component <id>` (for example `ui.button` or `ui.sheet`). Use the compact result rather than loading the whole generated inventory. Keep IDs, variants, sources and relevant tests current in `ui/registry.json`; assign new CSS classes in `ui/classes.json`.

Use `WorkoutUI` for new button/app/planner sheet markup. Preserve feature event namespaces and caller-owned state. Migrate legacy controls when changing them, or record a specific justified exception in `ui/legacy-markup.json`; never blanket-refresh that ledger to bypass the gate. Other families are catalogued and migrate gradually. Do not assume this initial phase makes every CSS override or dynamic element compliant.

Run `python3 -B ui/audit.py`, `python3 -B ui/check.py` and relevant browser tests. The immutable shell builder includes the audit gate. Preserve current appearance and behaviour unless the task requests a change. The synthetic gallery is a development aid and must not read or modify workout records.

Use README.md as the entry point. Update docs and VERSION_HISTORY.md as applicable. Collaborator clones and automated checks stop at local testing. Never publish, sign or install from a collaborator checkout.
