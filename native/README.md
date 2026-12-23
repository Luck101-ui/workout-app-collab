# Workout Local

From the repository root use npm ci, npm run build, npx cap sync ios and npm run test:native. Use Xcode 27 with the iOS platform and open ios/App/App.xcodeproj, scheme App. Android is a scaffold. The native app does not need a server to record workouts.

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
