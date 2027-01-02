# Initial configuration — local Version 259

Component: `workout-app`. Implemented on the native Workout Mobile branch, based on installed-source Version 258. Source targets Draft 1.0.0 build 4; the installed phone remains build 3. Core/manual: `20261222-local-setup-configuration-4`. No web deployment, schema migration, account mutation, programme installation or new assistance engine is part of this change.

## Flow and ownership

Settings → Developer → Setup Launcher → Set up this profile opens the same seven-screen flow used for new accounts: name/units and applicable alpha consent, training experience, tracking detail, goals, workout starting preference, food/macros, final review. The developer preview uses temporary sample state. Compatible old unfinished drafts restart at the first screen; current `setupModel: 3` drafts resume their saved screen. Completed profiles are not automatically reconfigured.

`static/setup-preview.js` owns the draft, rendering and explicit review. `static/dashboard.js` owns the pure `initialConfiguration` mapping. `static/setup-application.js` validates a version-2 transport plan with the additive `configuration.setupModel: 3` contract and applies it through the existing rollback journal. `static/app.js` opens a selected starter preview only after preferences apply. Authored source is packaged by `native/prepare.mjs`; never edit generated native assets directly.

| Tracking | RIR | RPE | Tempo/execution | Advanced Analytics | Programming |
| --- | --- | --- | --- | --- | --- |
| Light | Off | Off | Off | Off | Off |
| Standard | On | On | Off | On | Off |
| Detailed | On | On | On | On | On |

Templates, Dashboard, Basic Analytics and Muscle Visualizer default on at all levels. Tool overrides win over suggested values. The weight widget enables its existing Goals dependency. Enabling tools makes their existing workspaces available; placement stays separate. Exercise-library rendering, record rules, estimates and comparability remain unchanged.

Experience suggests guidance only: New → Step-by-step, Building confidence → Occasional, Experienced → Minimal; Skip leaves experience unspecified with Occasional. Explicit guidance wins. Returning after a break is separate saved context with no automatic dashboard effect. The current starting checklist/link remains the only implemented guidance; future contextual assistance is not promised.

## Goals and dashboard mapping

At most two unordered goals; Just track and explore is exclusive. Goal order affects card order, not priority. Duplicate cards are combined. One new dashboard preset is created and selected. Existing presets remain. No additional Training review preset, detail-based chart smoothing or automatic longer analysis window is created.

| Goal | Suggested card |
| --- | --- |
| Consistency | Workouts per week |
| Strength | Record book |
| Build muscle | Muscle volume (bars) |
| Conditioning | Conditioning activity |
| General health | Training totals |
| Weight loss or gain | Workouts per week plus Bodyweight |
| Explore / no goal | Training totals |

Build muscle alone offers up to two muscle areas. The focus is saved as preference context; focused library views are deferred. Record book starts without invented exercise choices. Existing widget empty states explain missing records/configuration. Weight-change goals include bodyweight unless explicitly declined. Food/macros and body measurements add their existing cards only on opt-in; training check-ins remain outside setup.

Start fresh / Decide later → Start Workout. Saved workouts → Start pill plus Template chooser. Weekly plan → Start pill plus Training week, with an optional saved plan ID. Empty libraries retain create/choose paths. Cards can be removed before applying and restored; explicit removals persist when other answers change. Reviewed cards restore only their matching archive entries so saved placement matches review. The dashboard preview is a labelled card list with descriptions, not fabricated performance charts.

## Quiz and starter content

The optional ten-question quiz lives under Help me choose. The existing score is retained as a reversible suggestion: Detailed requires at least eight correct responses including two of the first three; Standard requires at least three; otherwise Light. The result explains its scope and supports Keep my choice / Use this suggestion. Accepting changes the tracking level, preserves tool overrides and guidance, and records missed topics for the existing starting guide. It does not independently enable topic-specific tools. This scoring is a product heuristic, not a validated assessment of training ability.

Structured workout routes offer Use my own / Browse beginner starters / Decide later. Beginner browsing uses existing catalogue entries explicitly labelled Beginner to intermediate (Everyday functional strength and Push/Pull/Legs 3 days); intermediate specialist content is not relabelled. Muscle-building goals prioritise the hypertrophy option. Cards show actual level, equipment, schedule and description. Applying with a selection opens the existing pack/day preview. The user must separately review/download/add it; setup does not generate or install a programme. Native offline download availability still depends on existing pack availability.

## Storage, validation and recovery

Preferences remain profile/device scoped. Existing alpha account transport can retain the setup plan for device initialisation; later edits do not continuously sync. No workout, routine, equipment, nutrition or journal data is changed by applying setup. Individual tool disabling preserves historical data. Storage failures roll back settings/profile/analytics keys through the existing journal. Current code remains compatible with older saved setup plans.

Run:

```
node --test test_initial_configuration.cjs test_setup_application.cjs test_setup_preview_v2.cjs test_needs.cjs
node test_initial_configuration_browser.cjs
QA_NATIVE=1 node test_initial_configuration_browser.cjs
npm run build
npm run test:native
python3 -B ui/check.py
python3 -B build_shell.py --check
```

Browser tests use disposable databases/profiles; native browser mode uses the packaged store with a synthetic bridge. They do not establish physical iPhone verification. 51 model/compatibility tests include 768 level/goal/start combinations, overrides, archives, atomic failure recovery and draft compatibility. Native storage tests: 15. UI audit fixtures: eight, shared renderer tests: four. Two older broad tests have baseline failures (retired `goal-progress` expectation and missing theme fixture in `test_dashboard_presets.cjs`); focused setup checks replace neither contract silently.

Rollback source through a new compatible checkpoint/release. Never clear profile storage or workout databases. This source batch is local-only per the request: no private GitHub push, served-web publication or phone installation. The prepared build number is 4; installed build 3 is unchanged. To use the new UI on the phone, build and install over the existing app using the native runbook; preserve bundle identity and data.

## Installation follow-up — 22 December 2026

This setup flow is included in signed Release 1.0.0/build 5 from v260, now installed on the iPhone 13 Pro. The earlier build-4 preparation record remains historical. See [the native installation receipt](README.md#iphone-installation--22-december-2026) for data preservation and verification limits.

## Changing app complexity after setup

Open Settings → General → App complexity, choose Simple, Basic or Advanced, review the switch changes and tap Apply. Cancel or Back discards the preview. The control starts with the level saved during initial setup. Older profiles without a recorded level show a matching preset or a customised state. Individual feature switches remain editable after applying a level.

Simple turns off RIR, RPE, advanced set measures, Advanced Analytics and Programming. Basic enables RIR, RPE and Advanced Analytics. Advanced enables all five and exposes exercise setups. Simple and Basic log new exercises without equipment or execution setup snapshots. Returning to Advanced restores setup editing, the set override, and setup-specific muscle mapping. The saved equipment library and historical snapshots are retained. Muscle Mapping Beta, dashboard layouts, guidance, appearance, workout records and other preferences retain their own values.

## Shared onboarding update, January 2027

New setup opens on Welcome to Axo. Your profile includes a continuous text and icon size slider with 100% at its midpoint. Alpha users can open About your data inside the consent card. Layout examples expand from the chevron beside each radio button. Focused setup lists saved and catalogue weekly plans. Use this plan selects the week, and Skip for now leaves Training ready for a later choice. Current drafts resume by screen key. See VERSION_HISTORY.md for the source checkpoint and the operations guide for web deployment.
