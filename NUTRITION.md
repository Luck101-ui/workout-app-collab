# Local nutrition and future tracker contract

The Workout App component owns this feature. `static/nutrition-model.js` validates and totals data; `static/nutrition-ui.js` renders the dashboard card and sheets. The existing `WorkoutStore` owns atomic persistence, export and account-scoped cross-tab updates. `accounts.js` scopes IndexedDB and BroadcastChannel before the store opens.

## Compact widget and energy units

Version 146 uses the small widget size. It shows energy first, then Protein, Carbs and Fats in three columns with gram values below. Use + to log food and the day/source below energy to open the macro log for dates, entries, target progress, estimate notices and provider receipt details. Empty values remain dashes; logged zero remains zero.

Macros settings offers Calories (kcal) or Kilojoules (kJ). `dashboard.widgetSettings.macros.energyUnit` is a preset preference, defaulting to kcal. It applies to all displayed energy, entry forms and targets; changing the selector converts the current target. `displayEnergy` and `readEnergy` in the nutrition model convert at 1 kcal = 4.184 kJ. Input ceilings convert to 418,400 kJ. Form values retain conversion precision so opening/saving existing entries or toggling targets does not introduce rounding drift; stored calories still use the existing two-decimal validation. Existing entries, targets, exports and provider snapshots always retain kcal/grams. This is a UI preference and requires no schema migration.

## Storage and operation

The `nutrition` property of the existing `workout-offline-v1` state contains `schema_version: 1`, `entries`, `targets` and `snapshots`. Account spaces retain their existing database-name prefix. No object store or database version changes. Legacy states receive an empty nutrition object when read; normal workout sync preserves it and does not queue nutrition operations. Earlier source versions ignore and retain this additive property through their existing sync path.

Manual entry fields are `id`, `version`, `name`, `date` (device-local YYYY-MM-DD), `calories` (kcal), `protein`, `carbs`, `fat` (grams), `calories_estimated`, `source: manual`, `created_at`, and `updated_at`. Multiple entries per date are summed with two-decimal rounding. Names are required, up to 120 characters; past/today dates only. Macros must be supplied, including zero. Blank calories estimate 4 × protein + 4 × carbs + 9 × fat; explicit calories are independent of macros. Non-finite/negative values are rejected, with input ceilings of 100,000 kcal and 10,000 g per field. These are input limits, not dietary advice. UI labels estimates explicitly.

`saveNutritionEntry(input)` creates a UUID or updates a supplied id/version after optimistic conflict checking inside the IndexedDB transaction. `removeNutritionEntry(id, version)` removes exactly that revision. An old editor cannot recreate a deleted record. `setNutritionTargets(input)` saves optional positive calorie/gram targets; blank values clear targets. Targets belong to the account/device, while `dashboard.widgetSettings.macros.source` is a preset preference. No targets are prescribed automatically.

## Future integration boundary

A future authorized adapter can call `WorkoutStore.applyNutritionSnapshot(snapshot)` with this normalized shape:

```json
{
  "schema_version": 1,
  "provider_id": "example-tracker",
  "provider_name": "Example Tracker",
  "date": "2026-12-16",
  "captured_at": "2026-12-16T10:00:00+08:00",
  "totals": {"calories": 1600, "protein": 110, "carbs": 165, "fat": 60}
}
```

The caller must map the provider's units to kcal/grams, choose the intended local calendar date, and supply a timestamp with timezone. This method stores one full daily total per `(provider_id, date)`, not individual foods or increments. Equal or older captured timestamps are no-ops; newer snapshots replace the prior day total. The reserved provider id `manual` is rejected. A provider with snapshots appears in the settings source selector. Missing dates show no data, never another day's totals or fabricated zero. Last-received time remains visible in the macro log; this is a saved snapshot, not a live connection. Manual entries and each provider remain separate, including in exports.

No adapter, API endpoint, token handling, refresh polling, background job or external service is implemented. Real provider reconciliation, deletions, timezone mapping and authorization must be designed and verified when integration is requested. Do not feed a partial meal into the full-day snapshot API.

## Troubleshooting and recovery

- Missing card: open Dashboard → Edit → Add widgets → Core widgets → Macros. Existing dashboards are not modified automatically. The card is dashboard-only and does not publish private nutrition to profile widgets.
- Unexpected totals: tap the day/source below energy to check the date, source and entries. Logging individual meals and a whole-day total counts both; edit or delete the duplicate. Explicit calories need not equal the 4/4/9 estimate.
- Save failure: retain the sheet and its values; free device storage if needed and retry. Reopen an entry after a concurrent-edit error. No success is reported before the transaction commits.
- Other device lacks entries: nutrition is intentionally local in this release. Use Export Backup before clearing browser data. Its `nutrition` object includes entries, targets and snapshots, but export is not automatic synchronization. A built-in restore/import UI is not supplied; preserve the JSON for a separately reviewed recovery procedure rather than copying an entire workout state over pending queues.
- Rollback: publish retained source under fresh runtime/version identifiers through SOURCE_CONTROL.md. Preserve IndexedDB, workout queues, local nutrition and prior bundles. Do not erase databases or browser storage to roll back UI code.

## Verification and deployment

`node --test test_nutrition.cjs test_store.cjs test_dashboard_starters.cjs test_focus_dashboards.cjs` tests calculations, validation, conflict handling, local persistence, export, snapshot idempotency and exclusion from server mutations. `node test_nutrition_browser.cjs` uses a disposable server/browser to cover user flows, storage errors, cross-tab/account boundaries, offline caching and responsive layouts. Existing widget-preview regression and `python3 -B -m unittest manual.test_manual`, `build_shell.py --check`, and `build_anatomy.py --check` cover packaging and documentation. The browser test requires the installed local Chrome/Playwright paths; fake-indexeddb uses the existing temporary test-tool installation, with no new runtime dependencies.

Runtime release: `20261216-v136-macros-1`; source checkpoint: Version 136 (`v136`). Published and verified: 224 served-byte comparisons over loopback/private HTTPS and two release endpoints. Source `0d04f6520f4d3a4931e36caae019fdeb5b1754bf`; 38 preimages/absence records and a complete local recovery bundle are verified. GitHub branch/tag backup awaits explicit user approval after automatic approval review blocked external source-code transfer. Physical iPhone/WebKit interaction is unverified. Catalogue/monitoring/schedule contracts are unchanged.

Compact presentation update: Version 146 (`v146`), core/manual `20261216-compact-macros-1`, published and verified with 228 served-byte comparisons and two release endpoints. Twenty-three source preimages/absence records and local Git recovery are verified. Nutrition browser checks now include both energy units, converted targets, kJ entry/edit, saved provider conversion and 16 layouts. Evidence: GPV `System/Maintenance/Compact macros widget 2026-12-16/`. Physical iPhone unverified.

## Weekly dashboard view

Macros settings offers Today or Last 7 days. The weekly view reports logged-day coverage, averages across days that have entries, daily energy totals and chosen daily targets. A missing day is not zero intake. Manual and provider sources remain separate; display units still belong to the preset. No provider connection or nutrition schema change is introduced. See `NEEDS_DASHBOARDS.md` for the dashboard configuration contract.
