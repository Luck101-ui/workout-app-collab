# Needs-based dashboards

This feature extends the existing Dashboard catalogue, preset composition and profile setup. It adds nine widgets, bodyweight trend options, a weekly nutrition view, and 24 optional goal/depth starter layouts. It does not create a schedule, send a message, prescribe training targets or modify existing workout records during setup.

## Configuration

Setup combines a primary goal, optional secondary goal, training experience, tracking detail and training structure. Supported goals are consistency, strength, muscle growth, weight loss, weight gain, general fitness, conditioning and training review. Light, Standard and Detailed tracking remain independent of experience. Bodyweight, food, check-ins and body measurements are independent opt-ins. An optional chosen weekly target and actual saved exercises, plan, template or adaptive recipe configure the corresponding widgets.

Applying the recommendation creates and selects a new home preset. Detailed tracking also creates Training review. All previous presets remain saved. Unique names and IDs avoid collisions; archived widgets remain excluded. The setup transaction journal protects preferences and profile writes. Saved declarative configuration is normalized and layouts are regenerated when account setup initializes another device. Legacy explicitly selected two-card starting dashboards remain readable. Later layout edits remain device/account-local under the existing preference contract.

The 24 new starter choices are available in New preset. They are not silently installed into existing preset lists. Their settings remain independent after creation. They do not assume a bench press, a weekly target or consent to weight/food/journal logging.

## Widget contracts

| Widget | Inputs and interpretation |
| --- | --- |
| This week’s target | Completed workouts against a user-selected recurring count, or recorded weekly-plan/weekday/workout identities against this week’s slots. Fixed-date plans outside this week have no current slots. Monday–Sunday uses device time. |
| Exercise progress | Up to five exercises; latest and earlier matching recorded setups. Loaded comparisons also match repetition count. Supports added weight, assistance, repetitions, duration and distance. Unknown import units and uncertain sets are excluded. Unconfirmed setups remain labelled. |
| Muscle volume against plan | Existing Programming direct-set counting for selected muscles. Current completed and remaining dated-plan totals remain separate. Optional explicit target overrides, otherwise the active phase’s minimum. Unmapped exercises remain visible. Past dated plans and completed plan identities are excluded from remaining planned work. No optimal-dose claim. |
| Next session | Existing weekly-plan, template or adaptive-rotation records. Active workouts take priority through Resume. Weekly matching uses saved plan snapshots. Adaptive selection reuses the existing preview/start guard. Start creates a session now. |
| Training block | Active dated phase, relative week, dates and notes. An optional review date is a label, not a notification. |
| Conditioning activity | Four calendar weeks of completed timed cardio working sets, or a selected timed exercise. Rest and workout elapsed time are excluded. Distances stay separated by activity. Optional user-chosen minutes target. |
| Training check-in | Optional 1–5 energy, sleep-quality and soreness self-reports, plus dated notes. No combined readiness score, medical inference or automatic training changes. |
| Body measurements | Selected circumference, latest entries and change; cm stored, cm/in displayed. Not measured fat loss or muscle gain. |
| Effort profile | Separate RPE/RIR distributions over 7/30/90 days, optional exercise filter and rated/missing coverage. Completed non-warm-up sets only. |

This week’s target, Exercise progress, Muscle volume against plan, Conditioning, Effort profile and Body measurements support the existing two-widget merge mechanism. All nine are Dashboard-only; they are excluded from Profile and shared-profile catalogues. Each has an explicit labelled sample preview, aliases, topic and help entry.

## Existing widget enhancements

Bodyweight can display raw entries or a trailing seven-calendar-day average of available recorded weights, evaluated at recorded dates. Missing days are not invented. The latest numeric value and editable entries retain actual measurements. Coverage and change are shown for the selected period.

Macros offers Today and Last 7 days. Weekly averages include only days with entries and display the number of logged days. Logged zero is distinct from missing. Provider snapshots and manual entries remain separate; existing energy units and chosen daily targets are retained. No tracker integration is added.

## Local journal storage and recovery

`static/needs-model.js` validates and projects data. `static/needs-widgets.js` renders controls. `static/store.js` stores `journal: {schema_version: 1, checkins: [], measurements: []}` in the existing account-scoped IndexedDB state. Absent journal data initializes additively. IndexedDB version 1 and server SQLite schema 8 remain unchanged. Journal operations do not enter the workout outbox and do not sync to the Mac or another device. They commit in a single IndexedDB transaction before success is shown and participate in existing multi-tab refresh.

Records have stable IDs, dates, versions and update timestamps. Edits/deletes require the current version. Notes are limited to 500 characters; circumferences must be positive and no more than 500 cm. Failed saves preserve the form. Delete requires confirmation.

App & data → Export Backup includes the journal. Journal History also exports `workout-journal-v1` JSON. Restore accepts this journal format or a full device export, validates the complete selected backup, shows counts, and adds missing IDs atomically after the user presses Restore. Existing IDs are retained, including conflicting records; a restore is not a destructive replacement. The file limit is 10 MiB and each record list is limited to 50,000 entries. Keep an export before clearing website storage or moving devices.

## Operation and troubleshooting

Add widgets through Training → Edit → Add widgets. Configure them through their own settings control. New preset offers the goal/depth starters. Settings → profile setup exposes the complete onboarding configuration; first-run quick setup also reaches that configuration screen.

An empty progress widget needs logged eligible sets and a selected exercise. An empty next-session card needs a plan, template or recipe. Muscle targets need chosen muscles or phase rules; dated plans and weekly templates are different planning sources. Zero counted work does not prove physiological inactivity. Conditioning requires eligible timed sets and a cardio classification or explicit exercise selection. Missing or uncertain effort remains missing.

A changed active preset prevents an already-open widget settings form from writing to another preset. A stale journal editor must be reopened. If storage fails, keep the page and form open; export recoverable state and resolve device space before retrying.

## Validation and deployment

Model, browser, immutable bundle, help inventory and documentation results are recorded in the release entry and GPV `System/Maintenance/Needs dashboards 2026-12-17/`. A prepared source copy is not a deployed release. Physical iPhone receipt requires separate observation.

Recovery restores reviewed source through a new numbered version and fresh immutable runtime identifier. Preserve existing bundles, workout records, presets, pending queues and journal exports. Older source may not expose journal data but must not erase it.
