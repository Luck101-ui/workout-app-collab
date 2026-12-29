# How useful is basic Axo on the first reply?

On 80 authored development cases the existing local chat helped on **22**, and the offline full-manual prototype helped on **16**. Nine passed on both systems. The prototype helped on seven requests the chat missed, while the chat helped on 13 the prototype missed. The cases deliberately probe weak spots such as similar actions, changing controls and incomplete questions. These figures describe this test set. A single author wrote and graded it. Independent review is pending.

**Start Bundle 2 with Conversations.** Test whether a shared route for starting a chat can drive both manual steps and a concise reply. Measure the path from the chat screen and the final action from the drawer. Test rename, pin, search, deletion and dictation as distinct nearby tasks. The current drawer is modal, so a user can only describe that state in a typed question. A claim of automatic drawer awareness would require separate app work.

## Results

| Measure | Local chat | Full-manual prototype |
|---|---:|---:|
| Useful first reply | 22/80 (27.5%) | 16/80 (20%) |
| Gave a direct answer | 46/80 | 44/80 |
| Useful among direct answers | 21/46 | 14/44 |
| Wrong instructions among direct answers | 14/46 | 13/44 |
| Useful on requests with a documented answer | 20/67 | 14/67 |
| Handled ambiguity | 2/8 | 2/8 |
| Recognized an unsupported request | 0/5 | 0/5 |
| Useful on follow-ups, included above | 2/6 | 0/6 |

An answer that explains the wrong action or gives a broken route receives a wrong-instruction flag. A correct but incomplete definition, unnecessary clarification or list of articles can miss the goal without that flag. “I can’t help” on every request would fail the rubric. The gym-booking question has a documented negative answer, which both systems handled.

| Primary cause of an unsuccessful reply | Chat misses | Prototype misses |
|---|---:|---:|
| Task guidance missing from the available answers | 23 | 0 |
| Wrong topic or passage despite available material | 11 | 15 |
| Relevant topic offered without necessary answer | 9 | 21 |
| Relevant reply lacks a necessary detail | 4 | 15 |
| Confirmed obsolete instructions | 0 | 2 |
| Missed clarification | 6 | 6 |
| Unhandled unsupported request | 5 | 5 |
| Total | 58 | 64 |

Each miss has one attributed primary cause. These are reviewer diagnoses. The 23 chat gaps include six deliberately clustered Conversations examples. Nine of the 14 wrong chat instructions fell in that gap group. Giving the prototype access to more text helped on **2 of those 23**, D62 and D63. Curate a few important tasks and test them against their neighbors before expanding. The sample cannot establish which tasks have the most traffic.

| Article selection on the 67 questions with sources | First | Top three |
|---|---:|---:|
| Chat manual link or displayed topic selections | 35 | 39 |
| Prototype keywords | 40 | 47 |
| Prototype MiniLM | 34 | 53 |
| Prototype combined | 42 | 59 |

A chat link is visible to users. The prototype ranking is an internal diagnostic, even when its final reply is a question. Of the 42 questions with a correct article first in combined search, **only 14 received useful replies**. Twelve lacked a necessary detail, nine returned choices, six selected the wrong passage within the article, and one contained an obsolete route. Use the ranking to investigate manual discovery. Check the passage and the specific requested action before using it for direct answers.

## What went wrong and what to test next

* **D01–D06.** “How do I change the name of this Axo conversation?” elicited microphone instructions from both systems. Chat has a dictation topic linked to the general Axo article. The prototype put that article first on all six requests and picked the same dictation passage every time. Its answer logic prefers a guide passage matching the requested kind of answer within the winning article. Track task and passage as well as article. For the pilot, require the bubble-plus route for a new chat and the row menu for rename. [Resolver](../axo-resolver/resolver.cjs) · [Actual drawer](../../frontend/static/axo-drawer.js) · [Manual](../../manual/entries/screen.axo.md)
* **D63 and D64.** When asked to remove a picture, chat included instructions to clear all audiences and save, which removes social copies and replies. The prototype got D63 right, yet the earlier wording “How do I take a picture off a workout post?” still triggered audience directions on both systems. Prioritize this distinction before enabling more direct answers. Exercise photo removal with audience retained and verify that changing visibility still takes its own path. [Photo action](../../manual/entries/action.groups-photo-remove.md) · [Sharing](../../manual/entries/action.groups-share.md)
* **D36 and D37.** Saving a new weekly plan returns to the library. Chat left out the preview and Open weekly plan step. The prototype included it for creation, then told someone rescheduling a workout to use the removed View plan button. The same stale instruction still exists in the curated guide, although chat selected exercise substitution for D37. The other observed obsolete reply, D34, referred to removed filter chips. [Guide](../../manual/axo-catalogue.json) · [Current weekly UI test](../../tests/test_templates_distribution_browser.cjs) · [Filters](../../manual/entries/action.library-filters.md)
* **D60 and D61.** Chat gave recipient instructions to the sender, then answered the recipient follow-up correctly. Both answers already exist. Test the direction of the transfer before considering another topic.
* **D67–D80.** Both systems handled only two ambiguous requests and missed every unsupported request. Test one specific clarifying question when context is missing and an honest answer when the feature is unavailable. D77 shows how a supported negative answer can still help.

## Reproduce

Use the experimental checkout with Node 24 or newer, the lockfile dependencies installed with `npm ci`, Python 3 and Google Chrome. The run used Node 26.13.1 on macOS. Chrome defaults to its macOS application path and accepts a CHROME_PATH override. Run from the repository root.

```sh
node experiments/axo-evaluation/run.cjs
```

This builds the web assets, warms the bundled semantic search on loopback, reloads offline, and checks that semantic search still works. It submits each question through Ask Axo in a disposable profile at 390 × 844 with reduced motion. Each independent case starts a new thread. The follow-ups stay in the preceding thread. The resolver uses the same release files, one query embedding at a time and a locally cached index. The command compares the captured text, links, controls, sources and rankings against the frozen transcripts before displaying the provisional grades. It fails on any difference. A new output needs fresh judgment.

* `node experiments/axo-evaluation/run.cjs --report` reads the saved results only.
* `node experiments/axo-evaluation/run.cjs --candidate /tmp/axo-candidate.jsonl` writes a fresh capture to an unused path and lists changes. Recheck affected instructions even when the wording is identical.
* `node experiments/axo-evaluation/routes.cjs` checks selected controls and end states in disposable browser profiles after the web build.
* [Pre-run rubric](RUBRIC.md) and [development cases](development.txt) were frozen at `f93f1ead7cc067577f10b3a06ff9ea4afca2286b`. All questions are authored. No real conversations or personal records were sampled. The 40 reserved cases were excluded from all runs. Keep them out of tuning until comparing a fixed candidate against the pinned versions.
* [Second-reader sample](REVIEW.md) hides system names and grades. [Full observations](baseline.jsonl) contain one JSON record per question. [Judgments](judgments.txt) give case, chat verdict, prototype verdict and reason. A trailing exclamation point flags wrong instructions. Numeric totals are reproducible from those judgments. Rerunning the capture cannot independently judge prose.
* The earlier 44 cases are retrieval regressions only. Combined first / top-three counts on v393 were 14 / 19 of the original 20, 2 / 9 of the next 16 and 5 / 7 of the last 8. The earlier 15/20 used v391 and measured first-ranked articles. [Earlier results](../axo-resolver/RESULTS.md)

## Verification and limits

The reproduction command matched all 124 captures on both systems. The web suite, two resolver tests and four targeted workflow checks passed. The focused checks reach New conversation, verify chat shortcuts and the dashboard library, follow plan creation into Add workout, remove the photo from a draft and save the post with the audience selected, and exercise set types, completion, timer changes and offline finish. Other cases use the manual, current control implementations and existing browser tests as evidence. Full user task completion and physical phone behavior remain unmeasured.

Fourteen of 18 existing browser scripts passed, covering chat, selection, guide retrieval, offline search, metric help, dictation, custom collections, template and distribution changes, exercise filtering and editing, history imports, Messages, Activity and dashboard editing. Four existing checks failed on this unmodified v393 app. The dashboard library check expected the dashboard immediately on launch, set checkmark could not find Start empty, library expected two templates and saw five, and workout set cards expected two detail cards and found none. The focused checks exercise the relevant paths directly. The original four failures remain open.

The benchmark is confined to the experimental branch. It changes no shipping assets, app version, database or deployment.
