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
