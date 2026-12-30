# Editing and publishing the workout manual

The files in `entries/` are the authoritative user-facing explanations. The browsable manual and Axo’s guide search use the generated `static/manual-data.js`. The website receives an identical generated copy. Edit the Markdown source, not the generated JavaScript or a published website copy.

The manual is part of the Workout App source documentation. Infrastructure and GPV operating guides explain implementation, publication and recovery; they do not contain a second editable copy of every function. The GPV Infrastructure mirror remains generated separately through its allowlisted workflow.

## Edit a function

Find the function by its stable ID or search its title in `entries/`. Change the ordinary prose below the title. Keep the ID when renaming or moving a control. A file has JSON-valued metadata followed by Markdown prose:

```markdown
---
id: "action.dashboard-edit"
title: "Edit dashboard"
category: "Dashboard"
location: "Dashboard → pencil"
help: true
---
# Edit dashboard

Show the move and remove controls for your Dashboard widgets. Changes save automatically on this device. Tap the check mark when finished.
```

Use `##` headings when a function benefits from separate short sections. The reader uses those same sections. Ordinary paragraphs are supported; embedded HTML, scripts and arbitrary Markdown widgets are not rendered. Keep descriptions in plain language, describe what happens and how to do it, and add consequences or prerequisites only where useful. Scientific background belongs in separate linked material rather than every control description.

- The inventory labels a control with `help: true` as covered.
- Use `help: false` for conventional controls in the coverage inventory.
- `listed: false` hides an alias or compatibility-only record from the browsable index; its stable link still resolves.
- `aliasOf` points to the one authoritative entry for genuinely identical behaviour. Edit that target; the generator substitutes its content and rejects broken or chained aliases.
- `availability` records compatibility-only behaviour. Such entries are excluded from the public index rather than advertising unavailable functions.

Dynamic values such as a selected period, source sets, mapping coverage or the current scale are supplied by the app at runtime. They are not published into the manual. Do not put personal workout records, credentials or account codes in any entry: all entry content is publication material.

## Validate and publish

From the Workout App source directory:

```sh
python3 -B build_manual.py
python3 -B manual/test_manual.py
python3 -B build_manual.py --check
```

The generator checks duplicate/malformed IDs, missing content and aliases, then inventories static interaction identities across the maintained UI sources. Every discovered identity must resolve to a canonical entry or an explicit shared binding in `coverage-bindings.json`. A new undocumented action or custom control blocks the build. `INVENTORY.md` is generated evidence; do not hand-edit it.

To publish the same data and reader assets to the product website:

```sh
python3 -B build_manual.py --website '/path/to/site/dist'
python3 -B build_manual.py --check --website '/path/to/site/dist'
```

Change `VERSION` for a new manual edition. Package the generated assets with a new immutable app release using the normal shell release process; never overwrite a published bundle. The app installs the matching manual through Update App and can read it offline. Website readers see the published edition after a reload. Editing a Markdown file alone does not update an installed app or publish the website.

The manual opens to a searchable section directory. Opening an article shows a reading view. Back restores the previous list and search. Links from Axo carry the current visual preferences. The standalone reader uses the system colour scheme. A direct link ends with an entry ID, for example `manual.html#action.dashboard-edit`. Axo can link directly to an entry from a guide answer.

## Audit boundaries and recovery

`AUDIT.md` records the editorial decisions and `INVENTORY.md` links source identities to explanations. Static identities cover generated rows through their shared function; they do not enumerate each exercise, workout or user-entered value. Anonymous conventional links and disclosure headings use standard shared handling. Runtime browser checks remain necessary for conditional states, focus, enlarged text and offline behaviour. Source review cannot establish real-user comprehension or physical iPhone behaviour.

If the generator fails, fix the named source entry or add a justified binding, then regenerate. Do not silence a new non-obvious control with a generic explanation merely to pass the check. If a published explanation is wrong, correct the canonical entry, issue a new manual/app edition and republish the matching website copy. Preserve existing workout storage and queued changes.

## Quick Help and the manual

### When a button moves or changes name

`manual/navigation.json` defines stable control IDs. Each control has a label and a selector for the browser check. Its parent identifies the preceding screen or action. An optional `step` explains the gesture using `{label}`. Use `join` with value `next` to keep adjacent actions together. A control can provide a prerequisite for its descendants and one of the app’s existing screen shortcuts. Use `name` for a different accessible name in the disposable fixture, such as a workout title.

1. Keep the control ID stable. Change its parent or label, update the app’s layout and check its selector. Linked Settings and Conversations controls read their labels from `WorkoutManual.navigation.labels`. Other controls keep their own markup and the browser check compares it with the registry.
2. In the Markdown entry, use `location: "{{path:units}}"` for the breadcrumb and `{{steps:units}}` in a second-level section for the procedure. The section can include extra explanation before and after the steps. Use `{{label:units}}` for the control alone or `{{parent:units}}` for the path up to its containing page. A shared article such as `screen.axo` can have several procedures under separate headings. Conversation replies look up the section by its stable control ID.
3. In `axo-catalogue.json`, set `route` to the same ID on the topic for that article. Remove separate `where`, `how` and `requires` fields. The build generates them from the path, the manual section and inherited prerequisites. Path and label references also work in short answers and troubleshooting text. Keep metric definitions and instructions for alternative layouts under human review.
4. Rebuild the guide snapshot and index as described below. Use a fresh core, manual and worker release for a registry or manual change. Run `npm run test:web`. This includes `manual/test_manual.py` and `tests/test_navigation_routes_browser.cjs`. The latter needs Chrome or Playwright Chromium and supports `CHROME_PATH`. If a new path needs a special starting state, prepare it using disposable records in that test.

The browser follows registered paths offline, compares labels and checks that destinations are visible and enabled. It checks the corresponding Quick Help answers against the compiled articles. It stops before submitting the final action. Test the effect of that action separately. A UI move outside the registry needs a developer to review the new path. Selectors and fixture names are excluded from the shipped guide. Quick Help never executes those selectors.

Keep training decisions and requests to act on the user’s behalf outside Quick Help. Test an instruction such as “How do I move a workout?” beside a decision such as “I’m busy on Tuesday. What do I do?” Run `node tests/test_axo_language.cjs` and the `test_ask_axo_browser`, `test_axo_guide_retrieval_browser`, `test_axo_local_search_browser` and `test_axo_metric_help_browser` scripts after the web build. Check the actual controls in a disposable profile.

### Manual section search

Quick Help builds its index from every listed article in `manual-data.js`. A second-level heading defines a passage. An article without sections contributes its body. The answer always uses the manual shipped with the current app. Keep a short procedure under a distinct heading when an article covers several actions. Include any prerequisite or consequence the reader needs in that section. Use the shared paths above for locations and button names.

For tasks that are easy to confuse, `manual/quick-help.json` can link groups of search cues to a specific entry ID and heading. Supply alternatives in each group. The question must match every group. Use `exclude` for conflicting requests. Keep the instructions in Markdown. If you rename a linked heading, update its reference in the same change. The build rejects missing or ambiguous references. Run `python3 -B build_manual.py`, `python3 -B build_axo_help.py --check` and the web checks. If curated guide output changes, follow the guide edition procedure below.

Exact matches and keyword search use the installed app. The optional MiniLM worker searches guide phrases and sections together on the device. Its `passages.bin` cache stores a digest and vector for each distinct public input. The worker checks the file digest, then finds each section by the digest of its current input. It encodes changed or new inputs locally. Reordering or deleting sections cannot attach an old answer to another article. If the pack is unavailable, keyword search still works.

For typed help questions, `axo-guide.js` combines authored routes, exact matches, manual sections, keyword matches and optional semantic results. It presents up to five distinct choices with their section categories. A cold exact lookup can use bundled text immediately. If the optional worker takes over 3.5 seconds, the current search proceeds with local text. The conversation stores the ordered references and current choice. Selecting a row or **Back to results** changes the current reply in place. The selected result provides context for a follow-up. A new question closes the previous controls. Quick tours, topic browsing and referrals keep their own routes.

After building, run `node tests/test_axo_results_browser.cjs` with disposable data. Check narrow layouts, keyboard focus, repeated visits to the list, a draft and offline reload. Score the instructions visible after selection against the actual task. See the [paired evaluation](../docs/axo-quick-help-evaluation.md#choosing-a-quick-help-result) for the distinction between finding an answer and completing a task.

Ordinary manual changes need a fresh core, manual and worker release. They can reuse the optional cache. To replace the cache, choose a fresh `engine-vN` directory, run `node scripts/build_axo_search.cjs --manual-seed engine-vN` after compiling the manual, and put the reported digest in the new worker’s `seedHash`. Update the worker URL in `axo-guide.js` and the engine paths in the manual and browser tests. Retain existing directories for older clients. Run `node tests/test_axo_manual.cjs` and `node tests/test_axo_local_search_browser.cjs` against the packaged app. Verify a cold exact answer, a cached offline search, a changed section and a request for Axo to perform an action.

## Publishing Axo metric questions independently

Edit the stable topic in `manual/axo-catalogue.json`. Each topic links to a canonical manual entry for its definition and supplies search terms, missing-data guidance, related topics and contextual control IDs. Use a shared route where available. Other topics supply their own location and how-to. The first manual paragraph supplies the definition unless the topic requests additional paragraphs. Reuse an existing topic ID when adding a search phrase. List intentionally shared search terms in `ambiguous` so the guide can ask the user to choose. Tours link to topic IDs. For an app task, use phrases people would type, the exact screen and button labels, short instructions, and a specific reason the option might be missing. Check each task through typing, browsing, a follow-up, a similar but distinct question, and offline reload. Pack any new feature-dependent answers with the release that provides the feature.

For close topics, optional `signals` can express words that need to appear together. Each inner list contains alternatives, and a query needs a phrase from every list. For example, a rest-timer question mentioning sound goes to the sound setting. Optional `followups` give a destination topic, answer facet and short cues for a change of subject within the same task, such as moving from the sender’s instructions to the recipient’s. Try new wording in the chat field and open the offered answers before adding examples to the bank.

Increment the integer help edition for a content change. Contract 2 adds answer-specific question examples and an edition-matched search index. Contract 1 remains available to earlier clients. Changes requiring a new app feature or an incompatible data format need a new client contract and its own channel. Preserve the earlier channel for installed clients. Correct a published edition by releasing a higher edition.

Run these commands from the reviewed source. Choose a disposable static directory to rehearse publication. On the Mac mini use the existing service's static directory from the owner operations guide and a clean, pinned checkout.

```sh
python3 -B build_axo_help.py --check
python3 -B build_axo_help.py --publish "$STATIC_ROOT"
```

The publisher compiles the answers directly from Markdown and validates the entire catalogue, including manual entries, aliases, related topics, featured questions and tours. It serializes publications, retains each edition, and atomically switches `axo-help/v2/latest.json` after writing the complete edition. The manifest carries the edition number, compatible contract and content digest. Repeating the same publication is safe. A changed payload cannot reuse a published edition number. The client checks the manifest on entry, verifies a newer complete edition, and keeps its last usable copy when a download fails. Semantic search also loads a matching index and the optional local encoder. Typed questions stay in the guide on the device.

For a new app release, `python3 -B build_axo_help.py --snapshot` regenerates its offline fallback before running the shell build. Routine help publications do not require this step. Validate the hosted manifest and edition against the clean build on localhost and the private HTTPS origin.

### Authoring a guide entry

Use a stable ID for one user goal. Link the source Markdown entry and write the four answers: a short meaning (the opening manual paragraph or an authored shortAnswer), where to find it, how to use it, and what to check when it fails. Add requires for a real prerequisite. Document differences between web and native in the affected answer. Technical detail belongs in the linked manual. Add distinct examples for meaning, where, how and missing. Include spoken phrasing, screen labels and the words someone uses before learning the feature name. Related entries link to further reading. Clarifications name two easily confused goals and the question that separates them. Tours reference the same stable IDs.

For a new edition, increment the edition in the catalogue, run `python3 -B build_axo_help.py --snapshot`, then `node scripts/build_axo_search.cjs` and `python3 -B build_axo_help.py --check`. Commit the new edition directory. Keep prior index directories and the v1 help channel available to older shells. The build verifies route ordering, corpus fingerprint and vector digest. On-device search loads the index by guide edition and verifies the fingerprint and digest before use. A newer native package includes the guide, encoder and matching index for offline use.

Keep independently phrased acceptance questions out of the catalogue. Check correct answers, choices for ambiguity, and ranked suggestions for unresolved questions with `node tests/test_axo_guide_retrieval_browser.cjs`. Review both incorrect direct answers and unexpected clarifications when widening a topic.

When adding coverage from a failed question, check the first reply alongside the cited source. For example, test a running countdown, a saved rest interval and timer sound separately. For folders, check that moving one template never leads straight to moving the whole folder. Ask an ambiguous version, a follow-up and a request for Axo to perform the change. The last should point to Axo Pro. Include these cases in `tests/test_axo_guide_retrieval_browser.cjs` and check manual ranking with `node tests/test_manual_reader_browser.cjs`. Guide examples also contribute to manual search.

To check a new route, set up the needed disposable data in `tests/test_navigation_routes_browser.cjs`. The timer cases start a countdown, the Seconds case adds a timed exercise and the preset case switches the layout before checking Undo. The local profile case uses a simulated profile list. Verify profile switching on the device as part of a requested Workout Local update.

### Metric coverage and calculation owners

| Area | Questions and calculation sources |
| --- | --- |
| Logging | Weight, reps, duration, distance, rest, tempo, execution, W/D/F and target versus recorded effort. See `tracking.js`, `set-keypad.js` and the workout editor in `app.js`. |
| Performance | Estimated 1RM, its change, comparable workouts, heaviest set, volume load, max reps, running PR and fixed-load/fixed-rep series. See `analytics/progression.js`, `analytics/shared.js` and `exercise-analytics.js`. |
| Records | Per-set bests, minimum assistance, added weight, distance/time records, threshold and predicted loads, shared records and the Record book. See `exercise-records.js`, `record-book.js` and `groups.js`. |
| Time and frequency | Workout and distinct-day counts, time, completed sets, profile/History totals and weekly matched load increases. See `profile.js`, `analytics/core.js`, `app.js` and `weekly-review.js`. |
| Muscle and effort | Distribution, rating coverage, direct/indirect equivalents, reviewed and older broad-role counts, 3D working sets, recent exposure and recovery colour. See `analytics/basic.js`, `analytics/volume.js`, `mapping.js`, `muscle-accounting.js`, `anatomy/history.js` and `anatomy/recovery.js`. |
| Programming and goals | Volume, frequency, exposure spacing, effort ranges and goal progress. See `planner.js` and `groups.js`. |
| Conditioning and measurements | Timed cardio and distance, weigh-ins, circumference, energy and macros, and historical self-rated journal measures. See `needs-model.js`, `focus-model.js` and `nutrition-model.js`. |

Source names in the table refer to `frontend/static/`. When adding a displayed measure, add its guide entry and exercise the nearest ambiguous term, a follow-up, the empty state and its manual link.
