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
