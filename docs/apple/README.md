# External beta readiness · 23 December 2026

**Hold the next external submission for review.** Scope is a local workout logger without a hosted social service. Evidence covers the reorganised v269 source and an unsigned 1.0.0 (14) device build. It does not establish what Apple reviewed in build 13. No change to that submission is implied.

## Fix or resolve before distribution

| Finding | Evidence and next check |
| --- | --- |
| Social is visible | A packaged Chromium run with a disposable native bridge found one visible Social navigation item. frontend/static/groups-ui.js enables it by default. Remove all entry points from the local-only candidate, including settings, profile links and sharing prompts. Test new and upgraded profiles offline. Do not build a server just for review. |
| Inconsistent privacy explanation | manual/entries/section.privacy.md and shared onboarding contain private-alpha server language. Inspect the actual native onboarding, privacy screen and help. Describe device storage, exports, optional transfers and deletion accurately. Provide a working public privacy policy link both in the app and in the appropriate metadata. |
| Preview features | The Sync Pro control displays a future feature and settings include development options. Exclude unfinished paths from the beta. Verify no nonfunctional purchase or login controls and no unadvertised functionality. |
| Automated failures | Review tests/known-failures.txt. Triage planner, effort, update and dashboard failures before relying on those paths. Browser tests use disposable bridges. Repeat on a physical phone and supported iOS simulator. |
| Signing and availability | Select the existing team locally, check provisioning and entitlements, choose a fresh build number and verify a signed archive. Confirm SDK eligibility, upload validation and actual processing separately. |

## Evidence and repeatable checks

- Run npm test and the browser checks in CONTRIBUTING.md. Follow native/README.md to build and audit the app. Check fresh install, offline first launch, interrupted workout, force close and reopen, edit and finish, history, data export, low connectivity and update over an existing sandbox profile. Check screen reader labels, large text and small screens.
- The unsigned build packaged the app privacy manifest plus Capacitor, ZIPFoundation and SQLCipher manifests. The app manifest declares no tracking or collected types and file timestamps reason C617.1. Check actual use, SDK versions, signatures, required reasons and the Xcode privacy report from the **signed archive**. A manifest alone does not prove privacy compliance. Inspect network traffic and device permissions, including health and fitness data. Confirm app privacy answers for data actually transmitted and retained by the developer or partners. Keep workout data out of analytics and logs.
- SQLCipher is linked although local database encryption is disabled in Capacitor configuration. Review the actual linked encryption functionality and Apple export questions. Do not infer exemption from that setting or a previous build. Verify rights and attribution for models, exercise media and dependencies before distribution.
- No personal workouts, accounts, export files or credentials belong in a submission. Review the final archive, app screenshots and example data. The scanner covers common credential patterns and packaged web files, not every possible leak.
- If login becomes required, supply working review credentials in Apple's private fields, ensure the backend is accessible during review, and test account deletion where applicable. If community content ships later, address moderation, filtering, reporting, blocking, contact details, access controls and retention. Treat those as a separate release review.

## Review handoff

Use [submission notes](submission.md) after verifying the selected build. Apple's first external build requires full review. Review can also apply to later builds. Check internal and external groups, automatic distribution, notifications and submission scope before upload. No local check guarantees approval.

[App Review Guidelines, especially 1.2, 2.1–2.3 and 5.1](https://developer.apple.com/app-store/review/guidelines/) · [External testers](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/) · [App privacy](https://developer.apple.com/app-store/app-privacy-details/) · [SDK requirements](https://developer.apple.com/support/third-party-SDK-requirements/) · [Export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/)
