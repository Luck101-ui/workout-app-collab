# Editing and publishing the workout manual

The files in `entries/` are the authoritative user-facing explanations. The app’s plain Help, Minimal Axo Help and the browsable manual use the generated `static/manual-data.js`. The website receives an identical generated copy. Edit the Markdown source, not the generated JavaScript or a published website copy.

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

Use `##` headings when a function benefits from separate short sections. The reader and contextual Help use those same sections. Ordinary paragraphs are supported; embedded HTML, scripts and arbitrary Markdown widgets are not rendered. Keep descriptions in plain language, describe what happens and how to do it, and add consequences or prerequisites only where useful. Scientific background belongs in separate linked material rather than every control description.

- `help: true` makes a specific explanation eligible for contextual Help.
- `help: false` keeps a familiar function in the manual while normally avoiding another red outline. Disabled controls may still receive an availability explanation.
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

The manual page has search, subject sections, stable function links and the edition label. A direct link ends with an entry ID, for example `manual.html#action.dashboard-edit`. The plain and Axo Help presentations remain alternative wrappers around the same entry.

## Audit boundaries and recovery

`AUDIT.md` records the editorial decisions and `INVENTORY.md` links source identities to explanations. Static identities cover generated rows through their shared function; they do not enumerate each exercise, workout or user-entered value. Anonymous conventional links and disclosure headings use standard shared handling. Runtime browser checks remain necessary for conditional states, grouping, event interception, focus, enlarged text and offline behaviour. Source review cannot establish real-user comprehension or physical iPhone behaviour.

If the generator fails, fix the named source entry or add a justified binding, then regenerate. Do not silence a new non-obvious control with a generic explanation merely to pass the check. If a published explanation is wrong, correct the canonical entry, issue a new manual/app edition and republish the matching website copy. Preserve existing workout storage and queued changes.
