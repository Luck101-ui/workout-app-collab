# Quick Help evaluation · 30 December 2026

The shipped chat was replayed in a disposable web profile after caching MiniLM and going offline. The comparison used the Axo evaluation from `experiment/axo-bundle-1` at `c838488`. The original chat was v393. Each follow-up used the actual previous reply. The 40 reserved cases were excluded.

## First manual source displayed

The first linked manual article or the first offered guide topic with a manual article was compared with the case’s accepted IDs. We applied the same rule to both chat captures. Only 67 of the 80 development questions specify a source. Eight call for clarification and five test unsupported requests.

| Questions | Original chat | Guide-only chat |
| --- | ---: | ---: |
| Development, with a source | 35/67 | 66/67 |
| Earlier baseline | 15/20 | 17/20 |
| Earlier follow-up set | 2/16 | 2/16 |
| Earlier confirmation set | 0/8 | 1/8 |

The development set guided the implementation. The source check gives credit for finding the right article even if the answer misses a step. It can also miss a useful reply. For example, the quick tour was offered directly, while the first linked article covered starting a workout. The earlier 22/80 result measured first-reply usefulness. A comparable independent answer review is still pending. The separate full-manual prototype is outside this release.

## Behaviour and remaining limits

The browser test checks chat creation, renaming, pinning, search, deletion, dictation correction, logging, weekly plans, collection ordering, polls and workout photos. It verifies the question about a Tuesday conflict leads to Axo Pro and the how-to question leads to manual instructions. It compares sessions, templates and plans before and after these conversations, including stale action requests from an older chat. Pro availability comes from the installed subscription adapter. Quick Help never forwards the prompt.

The earlier sets still expose missed tasks around dashboard presets, template folders, contacts and profile settings. A partial match may produce an adjacent guide topic. Review the displayed answer and exercise its controls before counting a task as solved. Use the reserved set once against a frozen candidate before estimating general performance.

## Shared navigation checks · 30 December 2026

Guide edition 5 uses the manual’s procedures for 43 of 105 topics. Seven more topics include a shared location or label. Six conversation tasks read their sections from the manual. The browser check follows 44 paths through 71 controls in a disposable profile with a 390 × 844 viewport. It verifies the route, labels, final control and agreement between the reply and article. A separate fixture changes a label and moves a control to another parent, then checks that both outputs and the shortcut update together.

The offline replay used the same 124 questions and source scoring as above. The first-source counts stayed at 66/67, 17/20, 2/16 and 1/8 respectively. Wording changed on 46 replies. Search terms and example vectors did not change. The replay measures which source is shown. It gives no new estimate of first-reply usefulness. The reserved questions remain unused.

The automated paths cover a configured web profile with visible features. Verify alternative layouts, personal presets, hidden tabs and native-only controls separately. The tests cannot judge whether added prose accurately explains a product decision or the result of a destructive action.

## Curated task coverage · 30 December 2026

Bundle 4 adds 26 tasks to Quick Help. Guide edition 6 includes 131 topics and 1,423 indexed phrases. The existing local MiniLM encoder and the guide-only boundary remain in place. The manual still has a separate search covering its 1,223 listed entries.

We replayed the same 124 questions in the offline chat with the previous turn preserved where applicable. The table applies the first-source rule above to the 111 questions with an expected article.

| Questions | v400 | v401 |
| --- | ---: | ---: |
| Development with a source | 66/67 | 66/67 |
| Original baseline | 17/20 | 20/20 |
| Earlier follow-up set | 2/16 | 16/16 |
| Earlier confirmation set | 1/8 | 8/8 |
| Total with a source | 86/111 | 110/111 |

The displayed text changed on 34 replies. All eight ambiguity cases asked for clarification. All five unsupported requests mentioned Axo Pro. The remaining first-source miss was the quick tour. The chat offered the tour alongside Start a workout, whose article came first.

We reviewed the failures when selecting tasks. These counts measure improvements on known questions. They give no independent estimate of how often a new user will complete a task. The 40 reserved cases remain unused. A timed plank illustrates the difference. Both versions found Set duration. Only the new reply identifies Seconds, explains what to do when the row displays Reps and gives a worked example.

### Checks on the replies

- A running countdown offers +15s, −15s or Stop rest timer. Asking about every set leads to Save Timer. Muting the sound and disabling the timer have separate instructions.
- A folder can be renamed or removed while keeping its templates. The guide explains that moving all templates takes effect immediately. Following up about just one workout leads to that template’s folder field.
- Friend lookup, contact photo privacy, the user’s own photo, poll creation and voting have separate answers. A saved contact picture is private to the device.
- The chat browser test covers 21 original prompts, 28 further questions and offline exchanges. The manual reader test checks that a spreadsheet query still leads to Export Backup.

The navigation test follows 70 paths through 123 controls offline and compares 71 linked topics with the compiled manual. It uses disposable records and a simulated Workout Local profile list. It checks the final control before submission. Native switching, alternate user layouts and the result of each final action need separate verification.

## Manual section search · 30 December 2026

The 40 questions reserved above were opened for a separate v401 assessment. A reviewer judged 9 of the 40 first replies useful. Eight of 21 direct replies gave a wrong instruction. On the 33 questions with a documented answer, the first linked source was correct 12 times. We used those failures in developing Bundle 5, so the same questions now measure regressions.

The v404 chat can search all 1,223 listed articles in 1,440 passages. The existing guide still contains 131 topics. We added short procedures to the manual, linked 23 tasks to specific sections and checked that candidate actions and subjects fit the question. This comparison measures the combined change. It cannot isolate the effect of MiniLM, keyword search or new wording.

We replayed 164 questions in the packaged chat at phone width, offline after warming the optional model. Follow-ups continued the preceding conversation.

| Check | v401 | v404 |
| --- | ---: | ---: |
| First source matches one of the accepted articles on the 33 recent questions | 12/33 | 33/33 |
| First source matches on the earlier questions with a reference | 110/111 | 110/111 |

All four recent ambiguous requests prompted a specific choice. The three unsupported requests explained the scope of Quick Help and mentioned Axo Pro. The 124 earlier prompts retained their displayed reply text. For the earlier quick tour question, the chat offers the tour but still links to starting a workout first.

For example, deleting one extra set now explains how to swipe left on the row and tap the red trash button. Asking about a taller widget gives the resize handle’s location. The follow-up about leaving a group goal explains that logged workouts are kept. A separate browser check verified that a new passage could be matched offline after changing its text. The route test follows 80 paths through 134 controls with disposable data.

**Interpretation.** A correct link alone cannot show that a reader can complete the task. No unused questions from this set remain. For a fresh usefulness estimate, freeze this release, collect new questions before tuning, and grade the visible first reply independently of link rank. Include confusing alternatives, follow-ups, requests to act and unsupported features. Count wrong instructions separately and try the steps in disposable profiles.

## Choosing a Quick Help result

On 30 December 2026 we replayed 40 new synthetic questions on the packaged web apps for v404 (`20261230-axo-manual-4`) and v405 (`20261230-axo-results-4`). Both used guide contract 2 edition 6. Each ran in a disposable offline Chrome profile at 390 × 844 after caching MiniLM. On v405 the browser opened all 117 visible results across the run and confirmed that **Back to results** restored the same text and order.

The 33 questions with documented outcomes included two follow-ups. A seeded draw (10165333270054289011) selected 15 guide-linked articles and 16 other articles across 14 categories, excluding the 31 primary articles in the previous sample. We wrote the prompts and minimum answers before the v405 run, checked the frozen input hashes and graded the displayed instructions. Each primary question started a fresh conversation. For follow-ups the browser selected the first topic if a list was available. The questions and minimums were the same on both versions.

| Useful instructions available | Guide-linked (16) | Other manual (17) | Total (33) |
| --- | ---: | ---: | ---: |
| v404 initial answer or a visible topic choice | 10 | 10 | 20 (61%) |
| v405 first result | 10 | 13 | 23 (70%) |
| v405 within two | 12 | 15 | 27 (82%) |
| v405 within three | 13 | 16 | 29 (88%) |
| v405 within five | 13 | 16 | 29 (88%) |

The baseline included 11 direct answers and nine questions with a useful selectable topic. Titles, article links and generic follow-up prompts earned no credit by themselves. A result had to meet the minimum using the opened instructions. For example, the question about reusing a completed workout required the Save as Template route. Perform Again alone did not meet it. These are single-reviewer judgments about availability within one selection. The sample does not measure whether someone chooses correctly, how long that takes, or whether they succeed in the workout app. It also cannot isolate the effect of the interface from changes to ranking and excerpts.

Ten questions gained a useful answer. One lost it. The new list offered voting in an existing poll but dropped creating a poll. Both versions missed an assistance record tiebreaker, the control to exclude estimated muscle mappings and the maximum reps graph definition. The graph question was wrongly referred to Pro. Fourteen documented questions offered a fourth or fifth choice. Those positions added no successes in this sample. In a separate replay of the earlier questions, the fourth choice explained when warm-ups count in Basic Analytics.

We assessed seven further prompts separately. Ambiguous requests got a clarification or plausible alternatives on two of four in v404 and three of four in v405. Both versions handled two of three boundary cases. They referred personal scheduling and requested deletion to Pro but confused booking a flight with app topics. The new list also missed “Can I use another one?” These cases and the 33 documented questions now belong to regression testing. Use new questions for another independent estimate.
