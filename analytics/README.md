# Core and Advanced Analytics Beta rules

## Group and portion contributions — 8 December 2026

Release `20261208-mapping-portions-1` accepts mixed catalogue **1.3.0** snapshots: a group is either unspecified or represented by its selected anatomical targets. Specific direct/indirect volume remains visible while the parent group/body region counts the underlying set once, with direct precedence. An unspecified group does not create individual counts. Existing 1.1.0 anatomical and 1.2.0 group snapshots retain their meanings and are not rewritten.

Basic Analytics retains its “Group only · members unspecified” row for unspecified contributions and uses existing specific rows when recorded. Programming uses the same group/individual rules and snapshot separation. In 3D, specific portions can shade while unspecified groups are listed without shading; Fatigue reports sets containing unspecified group contributions separately from unknown mappings. No inference fills missing front/side delts from a recorded rear-delt contribution. Working-set eligibility, time windows and effort calculations are unchanged. See the latest portion-mapping section in the Workout App guide for evidence, tests, deployment and recovery.


## Muscle-group attribution — 8 December 2026

Release `20261208-group-mapping-1` recognizes reviewed catalogue 1.2.0 group snapshots as well as 1.1.0 anatomical snapshots. Each contributing set counts once in its group and body region, with direct precedence; group totals overlap. Group-only sets receive a separate “Group only · members unspecified” breakdown row in Basic Analytics. They never fill individual targets. The existing eligibility/effort rules are unchanged.

Programming accepts the 18 group IDs alongside the 79 anatomical IDs and deduplicates older detailed mappings into group rules. Group attribution does not satisfy an individual-muscle rule. The 3D Working sets view lists group values without individual shading; Fatigue reports group-only coverage separately from unknown mappings. Historical snapshots and current-library separation remain intact. Refer to the current muscle-group review section of the Workout App guide for evidence, workflow, validation and rollback.


Owned by component `workout-app`. The browser calculates directly from its existing offline store; there is no database write, new service, analytics upload, schedule or external dependency. Outputs are transient and recomputed on rendering. Advanced Analytics retains the local opt-in flag `workout.analyticsBeta`; it is device/browser-specific and does not synchronize.

## Basic Analytics card presentation — 8 December 2026

Release `20261208-basic-cards-1` encloses Muscle distribution, Workouts per week and Training totals. Counting explanations and weekly counts live behind each card's settings icon; the recent-workout list is removed from Basic Analytics. Radar calculations, popups and pins are unchanged.

`core.js` draws weekly frequency as one segment per completed session with a gridline at every whole count. Multiple sessions on one day count separately. The same 12 Perth Monday–Sunday bins are retained. `weeklyScale` defaults to seven and uses the larger of the user preference (integer 7–52) and the largest count, so outlying weeks are shown in full. Chart height grows by 24 SVG units for each count. `basic-ui.js` stores `weeklyMax` in `workout.basicAnalytics`, preserving existing days/layers/pins; the dashboard weekly widget reads the same setting. No SQL or record changes. Scale editing, settings, mobile/offline persistence, zero/overflow and week-boundary checks are in `test_core_analytics.cjs` and `test_basic_analytics_browser.cjs`.

## Editable map

- `static/analytics/shared.js`: rule version, timezone, window, working-set eligibility, effort and equipment identity.
- `static/analytics/progression.js`: fixed-rep load and fixed-load rep series.
- `static/analytics/volume.js`: weekly direct/assisting muscle sets.
- `static/analytics/ui.js` and `style.css`: presentation and filters only.
- `test_analytics.cjs`: independently checked numerical examples and boundary cases.
- `test_analytics_browser.cjs`: isolated temporary SQL/browser fixtures, offline and mobile checks.

The Obsidian entry point is GPV `System/Documentation/Workout Analytics.md`. Notes describe the rules; prose changes do not execute or automatically change the app. Implement a requested rule change in its module, change its example tests and rule version, and publish a new immutable app release. Do not overwrite an existing release.

## Contracts

`records(sessions, now)` returns chronological completed working-set evidence, preserving workout, exercise and set references. Completed workouts with valid non-future start timestamps only; warm-ups and incomplete sets excluded. Logged numeric RPE 1–10 and RIR 0–10 stay separate. Target, missing, invalid and uncertain ratings are not numeric evidence.

Progression uses `weight_reps` with positive finite numeric weight and positive integer reps. It excludes bodyweight, assisted, timed and distance measurements because interpreting their load requires additional logic. Strength is maximum logged load at exactly the selected reps per session; endurance proxy is maximum reps at exactly the selected load. Each point exposes all matching sets, not only the winner. Filter effort exactly in its saved scale, or explicitly include all/unknown. The original fixed-rep/fixed-load views do not estimate 1RM. The separate Exercise charts view adds explicitly labelled estimates under the rules below; no forecast or capacity score is claimed.

Comparisons partition by exercise ID plus recorded set equipment ID, confirmation state, and sorted adjustment IDs/units/values. Equipment display names are not identity. Unknown setups form a clearly labelled group; unconfirmed setups stay distinct. Missing positions and unrecorded technique limit comparability. Never fill past setup from the current exercise default. Logged loads retain the user's convention (including per-dumbbell entries).

Volume uses 12 Monday–Sunday weeks including the incomplete current week, fixed Australia/Perth time, assigned by workout start. Each completed non-warm-up set counts once per attributed muscle. Direct and assisting are separate integer counts, not fractional equivalents. A direct role wins over a duplicate assisting role. Saved exercise muscle roles take precedence, including explicit empty roles; only missing roles may fall back to the original plan snapshot matched by instance and exercise IDs. Current library roles and inferred suggestions never backfill history. Unattributed working sets are reported separately. Empty weeks represent zero recorded attributed sets, not proof of no training.

## Verification and recovery

From the app source: `node --test test_analytics.cjs`, `node test_analytics_browser.cjs`, `python3 -B build_shell.py --check`. Browser tests require the existing Playwright/Chrome installation and a free loopback port 18556; they use a disposable database. Native iPhone testing is separate.

Disable the beta in App options to hide its navigation. Code rollback must be a new immutable shell release with the prior implementation, preserving all SQL, IndexedDB, pending queues and older release assets. No database rollback or schema change is needed.


## Core Analytics overview (release 20261205-workout-analytics-1)

Both analytics features now live in the Workout workspace. Core Analytics Beta is independently opt-in via `workout.settings.coreAnalytics` (default false). Advanced retains its existing flag and calculations. Neither adds a bottom-navigation item. A single enabled workspace renders without a tab strip; multiple workspaces expose tabs.

`static/analytics/core.js` exports `overview(sessions, days, now)` for 7 or 30 calendar days including today in the device timezone. Count completed sessions with finite starts between local midnight at the first day and now; count completed non-warm-up sets across those sessions. Duration sums valid non-future finish-minus-start seconds; invalid/missing durations are excluded from duration alone and reported as `missingDurations`. Presentation rounds aggregate minutes. Recent sessions retain their source references for read-only history navigation. Active/discarded and future-start sessions are excluded. No exposure/growth/recovery inference.

`test_core_analytics.cjs` covers windows, durations and set eligibility. `test_home_analytics_browser.cjs` covers 16 workspace-feature combinations, zero/one-tab suppression, navigation and offline behavior. Native iPhone receipt is unverified.

## Exercise charts and weekly workouts — 6 December 2026

Release `20261206-exercise-charts-1` adds Advanced Analytics → Exercise charts: best set estimated 1RM, heaviest set, total weight×reps per workout, running estimated-1RM PR, and maximum reps in one set. Select exercise and recorded equipment setup; all saved history is used. Each card has an expandable values/source-set list; tapping or keyboard-activating a chart point opens its evidence. Core Analytics adds Workouts per week across 12 Monday–Sunday Perth weeks, including the incomplete current week. Dashboard's Core-feature editor offers optional Workouts per week (Core Analytics) and Exercise charts (Advanced Analytics) modules, with their existing feature dependency controls.

The exercise charts use the same eligible weight-and-reps working sets and recorded setup partition as existing progression; bodyweight, assisted, reps-only, timed/distance, missing/invalid load/reps, warm-ups and unfinished sets are excluded. Epley estimated 1RM is weight×(1+reps/30) for 2–10 reps; logged singles use their weight, and sets above 10 reps remain in load/volume/reps but not estimates. Estimates do not establish tested maximum strength. PR is the running best per exercise/setup, with source evidence retained from the record-producing workout. Maximum reps is per set at any load, not a sum. Volume is kg·reps using the user's logged load convention; dumbbell values are not doubled. Unknown setups stay labelled and distinct. Weekly counts include completed sessions only, exclude invalid/future starts and zero-fill weeks with no recorded workouts. Nothing is imported from Strong.

Verification: new hand-calculated model checks, all eight existing analytics tests, dashboard migration/configuration checks and 11 service-worker tests passed. Isolated phone browser verified five chart cards, weekly bars, source evidence, Advanced Analytics navigation, dashboard modules, 320/390/430 widths and offline reload. Screenshot inspected; syntax and immutable packaging passed. Native iPhone receipt remains unverified.

Install through Settings → App & data → Update App. This static release has no database migration, backend restart, workout-record mutation or scheduling changes. Source/runbook preimages: `Backups/Workout Exercise Charts 20261206/`. Rollback requires a fresh immutable release containing selected preimages, preserving SQL, device queues and preferences.
