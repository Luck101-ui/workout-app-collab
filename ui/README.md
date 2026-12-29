# Workout UI component framework

This is the developer contract for the web UI of the existing `workout-app` component in Time and Planning. It is maintained with application source. It has no account data, service, scheduled job or separate deployment. Shared renderers centralise buttons and app/planner/quick sheets while callers retain event namespaces, draft ownership, focus and navigation. The styling contract below governs intentional presentation updates. Other families are inventoried for gradual migration.

## Start with the component

From the Workout App repository:

```sh
python3 -B ui/audit.py --component ui.button
python3 -B ui/audit.py --component ui.sheet
python3 -B ui/check.py
```

The component command returns canonical sources, status, variants, candidate consumer files and relevant tests without writing. Use this focused context before searching the whole application. Do not load the complete generated inventory into an agent conversation by default.

- `registry.json` owns stable family IDs, status, source/test references, runtime variants and the reviewed compatibility adapters. `enforced` applies to the shared button and app/planner/quick sheet renderers; `catalogued` means ownership only. The legacy family is reserved for explicitly justified migration exceptions.
- `classes.json` assigns every literal class found in authored CSS to a family. Keep existing IDs when renaming a component. New classes require explicit ownership.
- `legacy-markup.json` records exact existing raw button/sheet opening markup, its occurrence count and a migration reason. New/changed occurrences fail until migrated or explicitly reviewed. Removing a legacy occurrence requires removing/reducing its exception. Do not blanket-regenerate this ledger to make a check pass.
- `inventory.json` is generated: class definitions, candidate references, family consumers and CSS custom-property references. It excludes vendor files and historical releases. These are literal references, not proof of runtime reachability; computed classes and indirect dependency injection still need source review.
- `static/ui-contracts.js` is generated from registry runtime metadata; `static/ui-components.js` implements the shared renderers. Both are immutable core/offline release assets. `static/ui-overlays.js` coordinates which modal layer draws the shared scrim, without taking over focus, dismissal or persistence. The gallery, registry and audit tools remain development files in the source checkpoint.

## Shared renderers

New code uses explicit registered variants:

```javascript
WorkoutUI.button({action: 'save-example', html: 'Save', variant: 'primary'});
WorkoutUI.button({action: 'add-example', html: icon('plus'), variant: 'icon',
  attributes: 'aria-label="Add example"'});
WorkoutUI.sheet({title: 'Example', body: escapedBodyMarkup, footer: saveButton});
WorkoutUI.sheet({title: 'Plan', body: escapedBodyMarkup, variant: 'planner'});
```

Button variants are primary, secondary, text, icon, danger and planner. Supported modifiers are full and small. Event namespaces are registered explicitly. Callers still own handlers, save guards, drafts, focus restoration, sheet dismissal and navigation. The renderers return markup and perform no storage/network operations.

`html`, `body`, `footer`, `headerRight` and `attributes` accept trusted application markup. Escape user-entered text before putting it in these fields; they are not sanitizers. Sheet titles and button action/class attribute values are escaped by the shared renderer. Icon controls need an accessible name. Preserve disabled/pressed semantics and keyboard focus. Do not attach anonymous event handlers inside the renderer.

The ten existing button wrappers preserve their positional APIs and route through `WorkoutUI.button`. Their `className` option is a compatibility boundary for existing feature classes. New controls should use variants/modifiers. The app/planner sheet adapters preserve their existing markup, including class names and semantic tags. The fixed baseline fixtures compare 44 default/custom/busy/large/escaped examples against Version 242. Changing those fixtures requires an intentional component contract change, not an automatic refresh.

Styles remain in the existing stylesheets. This phase does not move CSS declarations, eliminate every override, enforce a spacing scale or convert every hand-written control. Register a justified feature-specific exception when semantics require it. The registry does not substitute for accessibility or physical-device testing.

## Action hierarchy

Give the current task at most one leading action within its screen or open sheet. Use primary for the next meaningful commitment, such as Resume workout, Save plan or Send. Browsing can have no primary. A selected day, tab, checkmark or switch describes state and keeps its own accent. Use secondary for enabled alternatives, text or icon for low-emphasis navigation, and danger for destructive confirmations. Keep disabled styling, focus indicators and touch targets distinct.

The theme palette supplies a muted accent surface with the theme's text for primary actions and a neutral surface with readable text for secondary actions. Use the shared variants or their palette tokens for specialized controls. Respect custom accents, locked theme palettes, Increase Contrast and scoped setup previews.

On Training, a single selected planned workout leads when idle. A generic Start control leads when no single planned start is open. During an active session Resume leads. Multiple workouts offered together have equal weight. Catalogue rows, repeated widget actions and optional setup choices give way to their enclosing task. The bottom timer provides persistent access to the active session. Test presets both with and without a dedicated Start card or header pill, the Focused Today layout and inline day changes.

| Surface | Leading action | Other available actions |
| --- | --- | --- |
| Active session | Finish opens the review. Finish Workout submits that sheet. | Add set, timer and set options |
| Weekly planner | Add to week or Save plan inside its form | Choosing a template or applying a subset of rules while editing a phase |
| Libraries | Add the chosen item from its detail view | Actions on repeated catalogue rows |
| Messaging and Axo | Send when a draft is ready | Attachments, navigation and suggestions |
| Optional setup quiz | Take the quiz on first entry, Continue after accepting a suggestion | Skip for now or review a completed quiz |
| Social and History | A browse view usually has no main action. A compose or edit sheet can have one. | Opening a post, workout, friend or group |

## Popup and equipment styling

This is the standing styling contract for current and future menus, sheets and equipment browsing. It supersedes older outlined popup treatments. Keep the selected theme's palette and corner tokens; do not hard-code a charcoal palette into light themes.

- **Small choices stay small.** Set-number menus use the shared `quick` sheet variant, anchored to their row and capped at 202px with viewport margins. Type choices are vertical rows with a checkmark and shaded current selection. The accessible title identifies the set without consuming a visible title row. Tap the checked type again to clear it. RIR (or RPE), Tempo and Execution stack vertically. They open the shared keypad on the same shade, moving the menu above it when needed. Configured values tint the controls and remain in their accessible labels. W, D and F carry the type colour. Advanced setup override is a direct action. Muscle mapping lives on the exercise. Editors keep their per-set meaning and existing feature switches. Set deletion stays on the row gesture, with Delete on the focused set-number button as the keyboard equivalent.
- **One light scrim.** Blocking app/quick/planner overlays and native modal dialogs use `--modal-scrim` (black at 48% opacity). The workout stays recognisable. `ui-overlays.js` marks lower live layers `data-modal-covered`; only the top modal draws the scrim, including native dialogs opened above sheets. Saved gesture backgrounds are transparent. Drag dismissal fades from the current scrim opacity rather than jumping to a darker hard-coded value. Tooltips, inline expansions and the non-blocking keypad do not acquire scrims. Full-screen onboarding remains an opaque destination.
- **Borderless surfaces.** Popup cards have no decorative outer stroke. Use the theme's raised surface, `--popup-shadow`, spacing and darker grouped controls for separation. App/planner footers and action rows do not add strong rules. Equipment row separators use the quiet `--popup-divider` token. Selected states, validation indicators, keyboard focus outlines and Help inspection markings are semantic and must remain visible.
- **Browsing owns the available space.** The saved-equipment library inside Equipment setup keeps its compact heading and Search above a flexible scrolling list; secondary actions remain below it. Do not restore a fixed 240px list cap. Gym headings are quiet and sticky, list surfaces use `--deep`, rows have no outer border, and long labels wrap. Searching keeps the same focused input and keyboard selection. Choosing a result reveals the adjustment form; browsing hides that form without discarding its draft. Short/keyboard-height viewports can scroll to retain usable controls. Reuse this layout for future equipment-library entry points instead of creating a divergent picker.
- **Dismissal and access.** Ordinary quick menus close on outside tap or Escape and return focus to their trigger. Existing form save guards still own sheet dismissal. Preserve 44px touch targets, visible focus, correct accessible names, viewport fitting, and all enabled/disabled feature states. The focus trap excludes controls inside collapsed content and defers to native modal dialogs above a sheet.

Use `WorkoutUI.sheet({variant:'quick', title, body, className, headingHidden})` for anchored popup markup. Positioning and restoration remain caller-owned. Use the app/planner variants for larger tasks. `tests/test_compact_menus_browser.cjs` exercises theme/text/viewport layouts, detail return, nested scrims, equipment scrolling/search/cancellation, focus and offline deletion with disposable records. `tests/test_workout_controls_browser.cjs` and the shared component/app checks retain the wider contracts.

## Full-screen navigation

A child page enters from the right and its parent exits to the left. Back reverses both movements. Use the shared `navigatePage(direction, change)` navigation transaction for new destinations. Pass +1 to open and −1 to return. Commit the route, restore scroll and move keyboard focus inside the callback. Complete remote lookups and save checks before starting the transition. Keep in-place edits, filtering and background refreshes outside it. The device and in-app Reduce Motion settings apply to both directions.

Profile keeps its interactive edge gesture. Bottom navigation and Social section tabs keep their peer navigation behavior. Messages, conversations, Settings, pickers, and other bottom sheets use the shared sheet spring and downward dismissal. Changing sections inside an open sheet keeps the background stationary. The page-motion coordinator checks the mounted presentation before and after a navigation and cancels an in-flight page slide when a popup opens. This includes the fallback for browsers without viewport snapshots. When a full-screen preview opens above a sheet or Back reveals that sheet, only the full-screen view travels sideways.

## Profile widget picker

Profile opens a single horizontal carousel with Workout calendar, Record book, Goals, Recent workouts, Training totals and Weekly plan. Reuse the shared carousel’s swipe, pointer and keyboard navigation. Keep the caption and action positions stable through scrolling. Each preview uses the placed Profile card with illustrative data, its actual size class, and a common scale. The preview area reserves enough space for the tallest card. Smaller cards retain their proportions. Drag the corner or tap it for supported sizes. During a corner drag, the shared editor dims the contents of the active card and keeps its grip, size label and proximity outline clear. Cancellation restores full contrast immediately. A completed drag restores it as soon as the height settles. Each gallery keeps these choices in its open sheet. Add uses the original placement size. The editor can resize the placed card. Fixed widgets have no resize control.

The picker list is independent of the saved-layout catalogue so previously placed widgets and merged pairs can still render. Record book uses the active Dashboard preset’s record choices and is available on the owner’s Profile. Shared profiles retain their existing visibility rules.

## Preview and check

```sh
python3 -B ui/preview.py
```

Open `http://127.0.0.1:8514/`. Stop with Control-C. The loopback-only server serves the source gallery and static assets, with no account/API routes. It is a foreground development command, not an installed service. The gallery uses shared renderers, current styles and synthetic examples; it does not load the application store or service worker and does not write preferences. Theme, colour scheme and enlarged text controls are local preview state. Typewriter retains its actual light-mode lock. Focus trapping/dismissal in this preview is a synthetic host; production gesture/navigation checks remain separate.

```sh
python3 -B ui/check.py
python3 -B ui/check.py --browser chromium
QA_WEBKIT_PATH=/path/to/pw_run.sh python3 -B ui/check.py --browser webkit
node tests/test_ui_app_browser.cjs
```

The default command validates ownership and generated drift, injects failures into disposable audit fixtures, and tests renderer compatibility/variants/escaping. Optional gallery browser checks cover five themes, both requested schemes, 320/760px, 100/135% text, both sheet variants, focus/disabled states and absence of storage/service workers. `tests/test_ui_app_browser.cjs` covers actual Settings, nested library return, planner sheets, responsive layouts and offline controls with a disposable database. It supports `QA_BROWSER=webkit` and `QA_WEBKIT_PATH`; WebKit offline reload is intentionally not asserted because of the existing engine limitation. Existing workout-control and other relevant feature tests supplement these focused checks.

Browser tests use the already installed Playwright package and Chrome. Browsers and local ports require execution permission outside the filesystem sandbox on this Mac. No browser or package download is performed by the check command. `QA_OUT` selects test evidence output; tests must never use production databases or personal browser profiles.

## Change, package and recover

1. Inspect the component and its current consumers. Make authorised changes in an isolated checkout under the existing source-control rules.
2. Update the canonical implementation and deliberate variants/ownership. For legacy controls, migrate through a shared renderer or record the specific remaining exception and its reason.
3. Run `python3 -B ui/audit.py` to regenerate metadata and inventory; it validates ownership/legacy gates before writing. Run `python3 -B ui/check.py` and the affected browser tests. An unchanged generated inventory is not evidence of identical rendering.
4. Package with a fresh core/manual release using `build_shell.py`. The builder runs the UI audit, verifies matching manifests/offline assets and retains immutable releases. `build_shell.py --check` detects UI inventory/contracts drift as well as release drift. Run the normal manual, source checkpoint, documentation, publication and recovery workflow.
5. Review the exact source diff and test evidence. Recheck the live baseline before merging/publishing so concurrent work is retained.

The audit deliberately checks literal CSS ownership, exact legacy-opening-markup exceptions and declared renderer adapters. It is not a full JS/CSS parser and does not detect every dynamically assembled element, inline-style change or accessibility issue. CSS custom properties are indexed, not yet a mandatory token scale. No remote CI job is installed; the build gate and focused check command run locally.

Recover with a new source/runtime release containing the previous compatible implementation. Keep current records, preferences, queued sync and older immutable bundles. The registry and gallery are source artifacts, not a backup of workout data. Initial evidence and recovery live in GPV `System/Maintenance/UI component framework 2026-12-20/`.

## Widget edit motion and library samples

`ui.widget` includes the shared `widget-editor.js` arrangement lifecycle and `motion.css` edit feedback. Cards receive motion only while arrangement controls exist; an IntersectionObserver excludes offscreen cards. CSS rotates without changing layout, disables motion for modal/reorder/resize/focus and honours both motion preferences. Profile rerenders use the same pin/observation lifecycle. No animation loop, persistence field or service is introduced for the wiggle.

The library reuses the placed Template chooser renderer and Conditioning body renderer with explicit synthetic inputs. Its native canvas is uniformly scaled only when needed; a height-driven minimum of 80% retains readable content and lets short screens scroll. A collection shares one scale, caption area and preview centre so paging cannot move the surrounding layout. `tests/test_widget_gallery_wiggle_browser.cjs` covers safe-area phone geometry, both schemes, enlarged text, inert samples, Dashboard/Profile/Analytics editing, reorder/resize, motion preferences and offline operation; the existing gallery motion regression checks swipe stability.

## Whole-widget hold and drag

Widget cards disable text selection/callouts while preserving selection in editable fields. `reorder.js` accepts a 450ms hold on non-control areas of `.widget-editable` cards. Movement beyond 8px, scrolling, multiple touches and cancellation stop an uncompleted hold. Once picked up, the non-passive touchmove handler prevents native panning; the same original card becomes fixed-position with its width/height, children and internal scroll retained. A separate empty placeholder reflows the grid. No cloned chart/canvas, reduced drag badge or data write occurs during the gesture. Existing non-widget lists and keyboard ordering retain their existing path.

The shared snapshot/save guard commits only on a valid drop. Escape, outside drops, a second touch, view/modal changes, viewport resizing and lost capture restore normal geometry; failures preserve the saved layout. Reduced Motion disables the settling animation. Editing cards are excluded from page-swipe navigation. `tests/test_widget_hold_drag_browser.cjs` covers native Chrome touch input and desktop Chrome/WebKit mouse/keyboard behavior with disposable records. Physical iOS Safari/Home Screen confirmation remains a separate check.

## Tall Settings sheets

Settings and large child pages use the shared `large-task-sheet` frame assigned by `prepareTaskSheet`. The `--sheet-max-height` token keeps short and long pages equally tall, leaves the phone safe area visible, and centres the width-limited sheet on larger screens. The theme sets the corner radius. Content scrolls beneath the header. Back, pull-to-dismiss, focus restoration and Reduce Motion use the shared sheet behaviour. Compact confirmations keep their own size. The Settings browser tests measure every list destination, nested import sources, themes, phone and desktop layouts, scrolling and offline preference persistence. The native profile tests cover the local demo manager.

## Settings and widget-library refinement — 22 December 2026

Settings remains one searchable sheet. Set Options stays one page. Features contains Dashboard, Templates, Basic Analytics and Muscle Visualizer; In development contains Adaptive Templates, Goals, Advanced Analytics and Programming. Developer is retained for tools. Keep stable preference/action IDs and existing enabled states; this regrouping does not add payment gates or change muscle mappings. Settings uses the shared tall-sheet contract above, with internal content scrolling.

Dashboard Edit places Done at the left and Presets/plus at the right. Library Merge and Collections/Results back buttons use themed controls with 44px targets. The back button uses the registered `widget-library-back` namespace. Profile previews share placed-card theme surfaces. Both carousels omit the visible sample footer while retaining non-personal preview data and accessible sample descriptions.

Anatomy previews use the existing attributed model snapshots with a flexible model stage, vertical camera-height cue, Interactive/Reset controls, and mode-specific selectors/scales. They are inert previews, not live calculations, and have no obsolete horizontal rotation strip.

A successful widget addition dismisses the sheet using the shared exit, then focuses and reveals the saved card with a short highlight. Reduce Motion uses an immediate reveal. Save failures retain the sheet. Dashboard, Profile and Analytics use the same completion flow; layout ownership and records remain separate. Main-tab swipes remain enabled; Activity/Friends/Groups are selected by tapping and retain their selection across main-tab navigation.

`tests/test_settings_library_refinement_browser.cjs` covers grouped Settings, shared sheet height, toolbar placement, theme parity, anatomy controls, collection navigation and saved insertion. `tests/test_social_swipe_browser.cjs` verifies real main-tab gestures, Social selection preservation, custom ordering, cancellation, native-control ownership, reduced motion and offline behaviour. Existing Profile merge and Dashboard header suites cover composition and preset persistence.

The transition follows [Apple’s Motion guidance](https://developer.apple.com/design/human-interface-guidelines/motion) and [Sheets guidance](https://developer.apple.com/design/human-interface-guidelines/sheets): brief task feedback, dismissal to the parent context, and motion alternatives. Durations and styling are this app’s implementation choices, not a claim of native UIKit presentation.

## Muscle Mapping in Training

The Training title keeps the workspace selector and adds a More menu. The menu uses the shared quick sheet. Review mappings opens a large bottom sheet with its own filters, search and progress. The exercise card uses the shared tall sheet, drag handle, motion preferences and decision footer. Single exercise selection returns to the personal list. Review next advances a snapshot of the selected queue. Only a matching exercise and setup in the selected queue can resume. Later stores edits through the existing review contract. The local view preference contains only the last review selection, search and position, separate from workout records.

Run `node tests/test_mapping_workspace_browser.cjs` with a disposable server and Chrome. The test exercises both entry paths, actual vertical entry frames, independent levels, performed sets, default restoration, the queue and the inline About editor.

Mapping lists share the exercise library's grouped surface, row typography, equipment names, inset separators, search and selectors. Preserve usage and queue order when reusing the library styles. Group summaries use native disclosures to show only the selected anatomical rows for the current setup and draft. Unspecified groups stay undivided. The read-only breakdown and the separate explanation, sources and history disclosures never trigger a save. Keep inline About on its enclosing card. The workspace browser test covers the Hip Abduction proposal, pending edits, unspecified groups, keyboard access and light and dark mobile layouts.
