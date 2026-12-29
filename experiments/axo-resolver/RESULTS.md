# Axo offline retrieval experiment

## Results on the frozen v391 manual

Each cell gives intended article ranked first / in the first three. Grading uses the designated article ID fixed before running retrieval. The scorer deduplicates passages by article.

| Method | Original 20 | Fresh 16 | Untouched confirmation 8 |
|---|---:|---:|---:|
| Original article representation, MiniLM only, same query embedding as hybrid | 3 / 10 | 3 / 7 | 4 / 8 |
| BM25 with title weighting and aliases, passage index | 11 / 17 | 2 / 10 | 6 / 6 |
| MiniLM only, passage index | 9 / 14 | 5 / 6 | 4 / 8 |
| Combined resolver | 15 / 19 | 4 / 9 | 5 / 7 |

The original publication reported 4 / 11 on the 20 queries. Running its historical script unchanged again against its v391 checkout gave 3 / 11. Both the historical script and the new scorer use the bundled quantized encoder. The new scorer embeds queries individually and batches documents by eight across distinct inputs; the historical script embeds the twenty questions together. The paired rows above use the same query vectors across methods. Minor rank variation was observed; its precise cause was not isolated.

The question labels for all three lists were chosen by the implementer, not by app users. The original 20 were visible during development. The fresh 16 were fixed before implementation, then inspected after the first run. On that first run the hybrid scored 4 / 8; correcting a false timer route moved one more target into the top three. The final eight were written after the corrections and run once on the frozen implementation. They focus on non-curated controls and do not represent a random sample.

## Direct answers and errors

On the original set, the hybrid answered 15 times and used the designated article for 12. On the fresh 16 it answered three times, with zero exact article matches. One alternate was the rename-folder form rather than the rename-folder action. On the untouched eight it answered three times and used the designated article twice. The other direct answer sent a workout-photo removal question to audience settings. The poll voting question prompted clarification. These are programmatic article and routing checks plus spot review of answer text, not user task-completion measurements.

“Add a widget” moved from rank 99 in the published pilot to first and now returns the dashboard path and steps. Extra countdown time returns the extension instruction. Repeating a past session still produces advice about a weekly schedule. Passage selection is separate from article selection so a correct task match returns instructions even when the definition was its highest-scoring search match. There is no automatic rollout from this experiment.

On current v392, the same 20 questions gave 14 / 19 combined, with 13 designated sources among 16 direct answers. The original article representation in the paired scorer gave 3 / 10. Scores for the historical comparison above all use the frozen v391 manual.

## Per-question evidence

### Baseline questions

| Question | Designated article | Article MiniLM rank | Hybrid rank | Reply |
|---|---|---:|---:|---|
| Where can I switch the app to pounds? | `setting.unitSystem` | 421 | 1 | answer |
| Where do I start a workout? | `action.start-empty` | 5 | 2 | clarification |
| How do I include another lift while I am training? | `action.add-exercises` | 41 | 2 | clarification |
| How do I check off a set I just did? | `action.toggle-set` | 10 | 1 | answer |
| How can I end the session when I am done lifting? | `action.finish-prompt` | 2 | 1 | answer |
| Where can I look up the sets I did yesterday? | `action.open-session` | 12 | 9 | answer |
| How can I repeat the workout I just did another day? | `action.history-template` | 12 | 2 | answer |
| Where is the option to increase the size of the writing? | `setting.textSize` | 3 | 1 | clarification |
| Why is my estimated 1RM blank? | `topic.exercise-chart.estimated` | 146 | 2 | answer |
| What does RIR mean? | `setting.rirEnabled` | 1 | 1 | answer |
| Where is the microphone for dictating my question? | `screen.axo` | 1 | 1 | answer |
| How do I add a widget to my training screen? | `action.dashboard-browser-add` | 97 | 1 | answer |
| How do I put my tabs in a different order? | `section.layout` | 2 | 1 | answer |
| My break is too short, can I give the countdown a little more time? | `action.timer-plus` | 2 | 1 | answer |
| I want to end the rest countdown early | `action.timer-stop` | 8 | 1 | answer |
| Where can I look up someone in my friends list by name? | `attribute.friendsSearch` | 2 | 1 | answer |
| How can I combine two dashboard widgets? | `action.dashboard-merge` | 3 | 1 | clarification |
| How can I load my saved exercise collections from a backup? | `action.collection-restore` | 1 | 1 | clarification |
| How do I stop the beep after my rest between sets? | `setting.restSound` | 10 | 1 | answer |
| Where do I pick the CSV that I exported from Strong? | `import.choose` | 3 | 1 | answer |

### Fresh questions

| Question | Designated article | Article MiniLM rank | Hybrid rank | Reply |
|---|---|---:|---:|---|
| How do I go back to the dashboard preset I was using a minute ago? | `action.dashboard-preset-undo` | 136 | 47 | suggestions |
| I gave my dashboard layout a silly name. Where can I fix the name? | `action.dashboard-preset-rename` | 3 | 5 | suggestions |
| My template folder needs a new name. | `action.rename-folder` | 5 | 2 | answer |
| Can I keep my regular routine at the top of the templates list? | `action.pin-template` | 44 | 5 | clarification |
| How can I move curls ahead of squats in this session? | `action.reorder-exercises` | 7 | 14 | suggestions |
| How do I send the rest of this collection filter back to the default? | `action.collection-clear` | 23 | 3 | suggestions |
| I filtered the exercise library and want to see all the movements again. | `action.library-clear-filters` | 12 | 12 | clarification |
| Where can I make a new folder for my routine templates? | `action.new-folder` | 1 | 1 | suggestions |
| I have the wrong local profile open. How do I swap to mine? | `action.native-profile-switch` | 1 | 1 | suggestions |
| Where do I look over what I did last week? | `action.weekly-review` | 30 | 3 | answer |
| Where do I save a picture for one of my contacts? | `action.groups-person-photo-save` | 3 | 2 | clarification |
| How do I take my groups and goals with me as a backup? | `action.groups-backup` | 3 | 1 | clarification |
| I want to record the length of a plank instead of counting reps. | `attribute.setField.duration` | 59 | 3 | suggestions |
| Where do I type a smaller list of names to find my training buddy? | `attribute.friendsSearch` | 3 | 12 | suggestions |
| How do I remove a template folder but keep the workouts in it? | `action.ungroup-folder` | 1 | 1 | clarification |
| Where do I pick the backup file for my saved exercise lists? | `attribute.id.collection-file` | 27 | 5 | answer |

### Confirmation questions

| Question | Designated article | Article MiniLM rank | Hybrid rank | Reply |
|---|---|---:|---:|---|
| Is there somewhere to see groups we archived? | `action.groups-archived` | 1 | 1 | suggestions |
| How do I take a picture off a workout post? | `action.groups-photo-remove` | 2 | 4 | answer |
| How do I cast my vote in the group poll? | `action.groups-vote` | 2 | 2 | clarification |
| Can I get rid of the photo on my profile? | `action.profile-avatar-remove` | 3 | 1 | clarification |
| Which name will other people see on my profile? | `attribute.name.profile_name` | 2 | 3 | suggestions |
| I need to remove an entry from my record book. | `needs.record-remove` | 1 | 1 | answer |
| Can I search Settings instead of opening every section? | `topic.settings-search` | 1 | 1 | answer |
| Where do I enter the possible answers for a poll? | `attribute.name.options` | 1 | 1 | clarification |
