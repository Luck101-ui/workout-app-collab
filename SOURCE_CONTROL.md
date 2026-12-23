# Source to iPhone

Use the clean private repository and [contribution guide](CONTRIBUTING.md). Check `git status`, review the exact staged diff and run the index and history audit before packaging or publishing. Legacy tags through v269 stay outside this repository. Keep all personal state outside source control.


Use this repository for the shared web and mobile source. The private web host has a separate service controller and data store.

| Request | Action during the task | Stop point |
| --- | --- | --- |
| Discuss, document or prototype | Review or test in isolation | No deployment |
| Implement a shared app change | Check the source, test, checkpoint and publish the web release | Verify the served app and private URL |
| Source only | Test and save the requested source | No web or device update |
| Implement native-only behaviour | Test the relevant native code and record the checkpoint | Report what cannot be previewed on the web |
| Push to Workout Local | Review the batch since the last install and update the paired iPhone in place | Verify the backup, data, build and launch |
| Prepare a beta | Compare the selected source with the last upload and validate locally | Before any Apple upload |
| Push a selected batch to TestFlight | Use only the specified release scope | No wider distribution |

### Daily development

Run `npm run test:web` from the independent project and select browser regressions for the change. Use fresh runtime IDs for changed assets. Test upgrades with synthetic data, including offline changes. Retain prior releases. Verify the web app using the owner's local operating guide. Never run the hosted update against native SQLite data. This policy applies during owner-authorized implementation tasks. A Git push alone does not deploy anything.

### Workout Local on demand

Only an explicit device request starts the installation procedure. Confirm the selected source and cumulative changes, rerun appropriate browser and native checks, and verify storage, plugin and lifecycle changes in the simulator. Check the identity, next unique build, signing, consistent private backup, data and launch as described in the independent project's `native/README.md`. Stop on a blocker without replacing the working install. Apple distribution is a separate decision.

### TestFlight batches

Group any number of verified phone checkpoints into one owner-selected release. Compare against the last **uploaded** source recorded in the mobile `VERSION_HISTORY.md`. Summarise included changes, known limitations, data migrations and what to test. Pin the approved tag and exact app commit. If newer changes exist, build the selected revision in a clean worktree. Do not silently include later work.

Only an explicit TestFlight request authorizes sending that batch to Apple. Respect the requested scope for upload, internal or external groups, review and notifications. Check automatic distribution settings before upload. If they would reach an unapproved audience, resolve that first. Prior approvals do not carry over. Keep credentials and private workout data out of the archive.

For an authorized upload, recheck the release, allocate a fresh build number and archive from the pinned source. Record the build override and each observed state separately in the mobile history, including upload, processing, review and availability to the intended group. Never infer distribution from upload success. A TestFlight request leaves the daily phone installation, Mac mini deployment and App Store publication unchanged unless separately requested.

Before a new checkpoint, inspect local and remote tags, review and commit only the intended files, and update `VERSION_HISTORY.md` with change, validation, runtime release identifiers, schema/data compatibility and deployment status. Create an annotated tag on the final source commit. Push the reviewed branch and that specific tag, without force, then verify the remote branch and dereferenced tag against the local commit. Do not label a local-only checkpoint backed up. Concurrent work must choose the next available number without replacing a tag.

## Native beta naming and release status — adopted 12 December 2026

The user adopted this convention for the future native app and TestFlight releases. It is a naming policy; it does not create a native build, upload to Apple, publish an app, or relabel an existing web-app checkpoint.

- **Version:** the intended public release, initially `1.0.0`. Keep it at `1.0.0` throughout that first-release beta cycle. Apple’s version field contains three numeric parts separated by periods; do not place Beta or RC text in that field.
- **Build** uses one increasing sequence across directly installed iPhone builds and TestFlight uploads, including later versions. Check the Xcode project, installed build, mobile history and latest known App Store Connect build. Resolve uncertain or concurrent allocations before release. Record any command-line build override.
- **Tester-facing name:** `1.0.0 Beta 1`, `1.0.0 Beta 2`, and so on. Beta labels can go in release notes and a future in-app version display. They are independent of build numbers: an internal-only build or a replacement upload can advance the build without defining another tester milestone.
- **Release stage:** Draft (prepared, not distributed), Beta (available to the intended testers), Release Candidate (a candidate for public launch undergoing final checks), and Released (actually available publicly). Use `1.0.0 Release Candidate 1`, then RC 2 if another candidate is needed. A label is not proof of upload, approval, distribution or device verification.
- **After launch:** use `1.0.1` for a maintenance release, `1.1.0` for a feature release, and `2.0.0` for a major release. Each release may have its own Beta and Release Candidate sequence. The final tested build can be submitted for release; a rebuild is only needed if its contents change or Apple requires it.

Example sequence (illustrative; none of these rows records an actual upload):

| Tester-facing label | Apple version | Apple build | Intended stage |
| --- | --- | --- | --- |
| 1.0.0 Beta 1 | 1.0.0 | 1 | Beta |
| 1.0.0 Beta 2 | 1.0.0 | 2 | Beta |
| 1.0.0 Beta 3 | 1.0.0 | 3 | Beta |
| 1.0.0 Release Candidate 1 | 1.0.0 | 4 | Release Candidate |
| 1.0.0 | 1.0.0 | 4 | Released, only after public availability |

Record actual native builds in `VERSION_HISTORY.md`: version, build, tester-facing label/stage, exact source commit and existing numbered source tag, changes, validation, data compatibility, and the observed upload/review/distribution/device-verification status. Leave unavailable evidence pending rather than inferring it. A prepared Beta 1 is still Draft until distributed. Never change an earlier upload’s source mapping or reuse an already accepted build number.

Existing `v1`, `v2`, ... Git checkpoints and immutable web asset release IDs retain their current meanings and values. A native Beta 1 need not come from source tag `v1`. Documentation-only adoption creates no new numbered app tag or runtime release. The current web app is not retroactively assigned a native beta number.

Apple references checked on 12 December 2026: [version and build workflow](https://help.apple.com/xcode/mac/current/en.lproj/devba7f53ad4.html), [numeric version format](https://developer.apple.com/help/glossary/version-number/), and [uploaded builds](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/).

