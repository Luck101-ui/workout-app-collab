# App Store Connect worksheet

Draft for a future local-only build. Verify every statement on the selected signed candidate. Do not submit while the [readiness items](README.md) are unresolved.

## Beta description

Workout Local helps you create routines, record sets and review your training history on your iPhone.

## What to test

Complete setup with sample data. Start a workout, add an exercise, log repetitions and weight, then close and reopen the app. Finish the session offline and check History after reopening. Try updating a routine. Report any missing sets, layout issues or unexpected network prompts. Include the build, device, iOS version and steps. Omit personal health information.

## Reviewer notes to verify

The intended beta uses on-device storage. Verify that first launch and the logging workflow require no account, special access or private network. Provide the actual navigation steps from onboarding to Training and History, any supported export steps and limitations. Include a working contact and instructions for any gated functionality.

## Before sending

- Record the authorised checkpoint, version, unique build, changes since last upload, platform and intended tester groups.
- Confirm working feedback email, review contact details, privacy and support URLs, data handling, encryption answers, content rights and any required age-rating information in App Store Connect. Keep contact details and credentials outside Git.
- Record the actual states separately for validation, upload, processing, review, approval and tester availability. An invitation is not evidence of installation.

[Apple test information fields](https://developer.apple.com/help/app-store-connect/test-a-beta-version/provide-test-information/)
