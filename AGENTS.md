# Workout App change and version rules

The user wants the current app preserved as **Version 1** and future completed batches of app changes saved as **Version 2, Version 3, ...**, so any earlier version can be recovered. Apply this to authorized app changes; discussion and competitor research alone do not request implementation.

## Default workflow for the owner's web app

For an authorized, completed change, develop once in `~/Documents/Workout App`. Test with disposable data, checkpoint the reviewed source, publish compatible changes to the existing private Workout web app on the Mac mini and verify the release. Then stop. Apply narrower instructions such as “source only”. No deployment for discussion, documentation alone, unfinished work, or experiments.

1. Use an isolated branch or worktree of the independent repository. Run `npm run test:web` plus affected browser tests. Exercise data and contract changes with appropriate migration and compatibility tests. Keep personal data out of source and test fixtures. No edits or testing on live records.
2. Keep the core, manual, worker and asset versions aligned. Use the owner's local operations runbook and publish the checked web assets from a clean pinned source, never native/dist. Retain older releases and preserve the existing origin, account access, time projection and offline queues. Verify the server and private HTTPS release and report the actual result. No background watcher or deployment from a collaborator clone.
3. Native-only changes stay in tested source until requested. Do not run a routine native build, signing, backup or device installation for web iterations. If a change does not work in a browser or needs unavailable services, identify the pending work. Never silently deploy incompatible schema or API changes, replace private integrations, or bypass failing checks.
4. **Only on an explicit request to update Workout Local**, select the requested checkpoint or latest completed batch. Review cumulative changes since the last device build. Follow `native/README.md` in the independent project. Run relevant native tests, verify the signed package, allocate an unused build number, check a consistent backup and update in place. Verify installed version, data and launch. Protect personal and demo profiles, settings, active workouts and pending edits. If blocked, preserve the working installation. Never uninstall or substitute a TestFlight upload.

### Separate release decisions

- TestFlight requires explicit approval for each batch, including internal testing. Preparing a beta stops before upload. Check intended groups, review and notifications. Public App Store publication is separate.
- Keep source checkpoint, web release, physical device and Apple states distinct. A commit, tag or web deployment does not imply any device installation or Apple upload.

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
