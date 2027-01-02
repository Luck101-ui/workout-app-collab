# Workout App

In Friends, open a training partner’s live workout and choose **Train together**. Tap exercise rows to choose what to add, or use **Clear all** and **Join without exercises**.

Tap the Training title and choose Goals to add a personal target or direction, view progress, or make an active goal primary. Use New in the Goals toolbar to add a goal. Tap the Goals title to switch Training views. Edit dashboard → Add widgets → Goals adds a Small shortcut. Enable local program matching in Goals to review a catalogue program against your priorities, days, equipment and estimated session time. Reviewing a match leaves the active plan in place.

Open **Settings → Appearance** for Visual style, Typography and App icon on one page. **Settings → Accessibility** contains text size, contrast and motion.

Use **Settings → Navigation & layout** for launch choices, tab order and Training views. Open **Settings → Templates** to reorder Weekly plans and My Templates, choose how each opens, or change exercise previews.

Dashboard and Profile show one card per widget. Previously paired widgets keep their saved order, sizes and settings.

An offline-first workout logger. Start with a disposable browser profile, or run the packaged interface in Xcode. The two clients share screens and use different storage adapters.

Use **Settings → Social Beta → Show demo friends** to show or hide the device preview. The Friends plus opens your QR invitation directly, with **Share link** and **Scan code**, in either private web view. Opened invitations can be accepted later in **Messages → Friend requests** on the receiving device.

Private web profiles get shared Social during normal setup. Open Social → Friends → Add friends to share an invite link, display your QR, scan another person's code or paste their link. Workouts shared with Friends or a joined group appear in Activity across both web apps.

Open Axo beside Training or select “Browse workout help” during setup. Help Search explains app controls, logging and metrics on this device. In Axo, More questions also offers local training cards. Ask “What is my weekly plan?” to browse the selected Training week by day in chat. “What is this week looking like?” opens the current calendar week. A short follow-up can show the same card again. Ask what was planned on Friday or what is scheduled tomorrow. Axo checks locally and identifies any fallback to the current repeating plan. Show today’s workout, draft a template from library exercises, or arrange saved templates by weekday. Review the card and tap Save or Start workout. Personal advice and requests to make changes point to Axo Pro and show its availability. A related “Show me how” button opens instructions you can follow yourself. Existing chats keep their stored questions, selections and drafts. Older workout cards are read-only summaries.

Axo can look up logged sets, resume a workout, check a scheduled session against History, open saved items, show personal goal progress and control the rest timer. Everyday wording works in both chat modes. On-device intent matching uses the optional local language model for additional paraphrases. The normal workout functions resolve the records and apply actions.

Axo also answers calendar and clock questions locally. Ask which weekday a date falls on, what date is two weeks after a given day, or how long two clock times are apart. The same date resolver supplies plan lookups and weekly draft placement.

For future Axo features, use [the local calendar module](frontend/static/axo-calendar.js). `parseDate(text, today)` returns a resolved ISO date, a clarification, or no match. Use `calendarOffset` and `daysBetween` for civil dates, and `addElapsed` and `elapsedSeconds` for timestamps in milliseconds. `query(text, now)` produces typed calendar and calculator answers without reading workout records.

Guide choices reveal complete paragraphs and steps in sequence. Reduce Motion shows them immediately. Open **Read the manual entry** for the full article, or browse the manual by section. Opening it from Axo carries your theme and text size into the reader.

Open Conversations with the three-line menu or a right swipe from the left edge. Start a new conversation from the bubble with a plus inside Conversations. Hold a conversation or choose Select chats from its menu, tap other chats, then tap Delete and confirm. Search keeps your selection across results. Tap a conversation’s ellipsis for a compact menu beside that row. Tap outside it or press Escape to dismiss it. The menu also supports pinning, renaming and deleting one chat. Drafts stay with the conversation. The default tab order is History, Exercises, Training, Axo and Social. Custom orders are preserved. Show or hide Axo in Settings → Navigation & layout.

Help Search shows suggested questions as plain text actions. A checkmark identifies the current mode and sharing preference. Choose Help Search for the local guide or Axo Pro for training and app questions. In a conversation, tap the mode name and choose Model information to see the selected model. GPT-6.1 Terra is the default. Select GPT-6.3 Astra for detailed reasoning. This profile remembers the choice for subsequent messages. In the private web app, owner chats stream from OpenAI. Sending a message scrolls to the loading line above the message field. The latest text stays in view as the reply arrives and the keyboard opens or closes. Scroll up to read earlier messages, or return to the bottom to follow the reply again. In the private owner web app, sending a question in Axo Pro lets the selected model choose a tool from the wording alone. The device reads your plan, exercise records, goals or workout and displays the result. Ask “Have I ever benched over 100 kg?” to compare the load with your logged working sets. Help Search and supported offline requests use on-device matching. General Pro chat can include up to seven earlier general exchanges. The shield stores the saved-data preference on this device.

In online Axo Pro, ask “Is my rest timer sound on?” or “Mute the beep between sets.” Axo can read or change automatic rest timers, rest sound, warm-up sets, drop sets, failure sets, advanced set measures, supersets, RPE, RIR, template exercise previews and increased contrast. A change offers **Undo** until that switch changes again. Turning automatic rest timers off also stops a running countdown. Undo restores the preference. The app reads and saves the settings on this device.

When moving a setting, keep its public ID in `backend/axo_settings.json`. Update the preference binding or the shared preferences adapter and migrate the stored value and any Undo receipt with the profile. The Settings screen and Axo both use `readSetting` and `changeSetting`. The shell build validates the catalogue and generates the matching browser copy.

In Axo, ask “Where do I start?” or “Where to begin” for workout instructions or a quick tour. These questions also work offline after a conversation about today’s workout. The first-workout walkthrough goes through recording sets, finishing, finding a past session and reusing it. In Axo, use the microphone for on-device English dictation. The web app loads the optional Whisper pack on request. Inspect the transcript in your draft before sending. The native preparation step includes the same files. In Axo, type “How can I keep this session to repeat it next week?” to try local guide search. Help Search shows up to five matches from the [built-in manual and guide](manual/README.md#manual-section-search). Ask “How do I change the weight for an exercise?” Choose a result to read the steps or open the full article. Tap **Back to results** to try another option without repeating the question. Names and keywords work offline with the bundled manual. Questions that need semantic search load the optional MiniLM pack from this app and run on-device. After the first successful online search the pack can work offline. Choose **Browse help topics** for a first-workout walkthrough or help using workouts, templates, dashboard widgets and settings. Ask “How do I add an exercise?” and choose between adding it to a workout and creating a custom movement. Ask “Where do I find it?” to see its location. You can also ask about workout metrics, such as “Why is my estimated 1RM missing?” In the Axo tab, type the name of a metric to look it up. Tap a topic to show the guide text and navigation choices immediately. Scroll up to revisit earlier searches. Guidance works offline and checks for new editions when opened online. See the [question bank publishing instructions](manual/README.md#publishing-axo-metric-questions-independently).

Help Search gives task steps, locations, explanations and troubleshooting checks. Choose Add a dashboard widget for the steps and an Open Training dashboard shortcut. My widget isn’t listed explains where to check widget availability.

When a control moves, update its [shared path for Help Search and the manual](manual/README.md#when-a-button-moves-or-changes-name). The web checks follow those paths offline in a disposable profile.

Help Search can distinguish one change from a recurring setting. Ask “How do I extend this countdown?” and follow up with “What about every set?” For templates, ask “How do I remove a folder and keep the templates?” or “How do I move one template to a different folder?” You can also ask about dashboard presets, exercise filters, a saved friend’s photo and group polls. See the [offline evaluation](docs/axo-quick-help-evaluation.md#choosing-a-quick-help-result).

Axo can also walk you through correcting a finished workout, importing a Strong CSV, making a recurring training week, or saving a friend’s template. You can follow up in the same conversation. For example, after asking how to send a routine, ask “How do they open it?” for the recipient’s steps.

Profile and Settings share a pill on the main tabs. Profile groups Edit and Settings in a pill with a separate Back arrow. In Exercise Library, open an exercise and tap Edit. Back returns to the exercise and prompts before discarding edits. When there are approved alternatives, use the arrow inside Name to choose one. Save Exercise applies it to this profile on this device. Choose Default to restore the library title. Entering an unlisted name renames the exercise itself. Review muscle mapping stays on the current exercise. Save Exercise stays visible while the fields scroll. Search for the exercise name. If there are no matches, Create exercise opens with the search text in the name field.

In Exercises → Exercise Collections, tap the top-left plus. Enter a name and use the plus beside Exercises to select several library entries. Search recognises aliases and keeps selections across filters. Use the arrows to set the order, then tap Save Collection. Open a personal card and choose Edit to rename it, change its members or delete it. These actions leave the exercise library and workout history intact.

Collections stay in the current profile on this device. Export a device backup to keep a copy. Restore collections from backup below the built-in cards adds new collections and skips existing IDs and names. Restoring collections alone does not transfer the exercises themselves. Archived or unavailable exercises remain visible in Edit. See [storage and recovery](database/README.md#personal-exercise-collections).

Adding a weekly plan from Explore saves its day workouts in My Templates. Under Weekly plans, tap a weekday on the Training week widget to see its workouts and start one. Tap the day again to collapse it. Deleting a library template lists the affected plans before removing its assignments.

In Basic Analytics → Muscle distribution, tap a region to see its sets and average effort below the chart. Tap the value row for the muscle breakdown. The Effort toggle shows a dashed orange outline.

Use the plus beside My Templates or Weekly plans to open its library. Explore offers catalogue items and Shared opens the incoming collection for that type. Preview the workout or week, then use the floating controls to go back or save a copy. Tap the Training or Exercises title to unfold its menu from the arrow. The title and arrow stay bright while the page dims and the menu reveals its rows from top to bottom. A checkmark shows the current view. You can reorder Training views in Settings → Navigation & layout. Tap the round sliders button at the top left of Training or either Analytics dashboard to arrange widgets. Tap Done to finish. In Training, Edit → Presets opens your saved dashboard layouts. Use a layout’s options to preview it, or choose New preset to create one.

In the widget library, drag a preview’s bottom-right corner or tap it to try a supported size. On the dashboard, tap an outlined Add record slot in Record book to choose its exercise. Medium has two slots and Large has three. Exercise searches use the system keyboard. The numeric workout keypad still has a handle to collapse it.

Open a group to see Overview. The banner keeps Back, Profile, Settings and group options above the title as you scroll either view. Admins and Co-admins open Module library to choose Shared total, Benchmark, Consistency or Leaderboard. Configure the score and dates, preview the cards and add the challenge. Join to score future completed workouts automatically. Group Activity holds the qualifying results and optional video evidence. A weekly-plan challenge counts sessions from each participant’s chosen plan. The demo uses fictional activity. Challenges and clips stay in this device’s group space. Tap Activity for group posts and Feed options. Switching views restores your place in the feed. Back returns to your groups.

An empty Social tab offers Add friends or Create a group. Archived groups remain accessible from Groups.

Social → Activity shows completed workouts shared by friends and people in your groups. Each workout appears once. Find your own workouts and sharing settings in History. Each Activity post uses the History card surface and rounded corners, spans the feed and opens on its exercise overview. Each exercise has an initials badge to the left of its name. If a photo is attached, swipe left or tap the second dot to see it edge to edge. Tap the exercise overview in Activity or View workout in Groups to open the read-only History-style summary of shared sets. Comment opens the audience conversation. Tap See more for the full description or open the overview for set-level records. Share a completed session from History → workout options → Workout post & audience. Open Groups for discussions, polls, and milestones. Group feed posts use the same width, surface and spacing. Shared workouts open with the exercise overview and show an optional photo on the next page.

Tap another person in Friends, Activity, a post, a reply or a member list to open their full shared profile from the bottom. Tap the handle or drag it down to return to where you were. On a friend’s profile, tap Message to open the conversation. Messages and Axo use your device keyboard. The entry field follows the keys while the header stays in place and the keyboard covers navigation. Tap the conversation background or swipe down in the conversation to dismiss the keyboard. Inside Messages, screens slide in from the right. Tap Back or swipe right to return one step. New message uses the same contact list as Friends, with search, letter headings and an alphabet index for longer lists. Tap a row to open the conversation. Tap + beside the message field for Web link, Workout template or Weekly plan. Each training option opens its own searchable list of creations, saved copies and downloads. Tap an item to review it and add an optional message before sending. Tap outside the card to keep writing. Local preview chats clear on reload. In Training now, a green dot beside each name marks an active session. The gym follows the dot and the elapsed time appears on the right. In Settings → Social Beta → Training partner, choose one friend. Connected friends exchange activity codes and select each other. With activity sharing enabled and the workout active, the partner can tap View beside the elapsed time to open a full-height, read-only workout sheet with each exercise’s previous performance, weight, reps, recorded effort and set completion. Removing or changing a partner revokes that access. Jess is the initial fictional partner in the demo. Select View beside Jess under Training now, then Train together to start a partner session. Choose any existing exercises to join. Connected partners accept the invitation in their active workout.

In a partner session, Add Exercises creates a shared plan. Both people can change the set count, reps and target RIR until the first person taps + Join. Each person sees their own previous performance and suggested weights. Tap + Join to participate before checking off a set. Your profile appears on the left. Tap the other profile on the right to view their sets, even before joining. Select yourself or tap their name again to return. Leave keeps your own workout open, including joined exercises and personal weight edits.

Each segment under a name represents one working set. Warm-ups stay in the table. A green check means all current working sets are complete. Add another set to reopen progress. With rest timers enabled, each profile can show its own countdown between sets.

Tap × on your half of an exercise to skip it immediately, even after logging sets. Skipping at the invitation works the same way. The exercise keeps its place in the program. Your partner fills the row as the sets fold away. Reduce Motion makes the change immediate. Tap their name to expand or collapse their read-only sets. Tap + Join beside the exercise menu to restore your logged sets and unfinished entries. The workout options menu includes Rename workout and Leave partner session.

Finish saves your personal workout. The other participant sees your finish time and can continue logging. Select Share joint post when finishing to share one Activity post once both people finish and opt in. Both names and each person’s workout duration are visible to the two participants and their mutual friends in common.

Focused opens Training with the current day expanded. Tap its weekday to collapse or reopen it. The top bar includes Edit dashboard, Profile and Settings. In General, Suggest missed workouts defaults on with Step by step. When there is one unfinished workout earlier in the current week and today is a rest day, start it directly from Training week or choose Keep rest day. The completed session records the day you trained.

On Training, tap the Training week ellipsis to open the weekly plan library. Tap a saved plan to use it immediately, choose Automatic to follow the first pinned or available plan, or explore a new week. Tap a day in Training week to open its workout below the weekday buttons. Tap another day to switch, or tap the open day to collapse the card. The weekday cells stay in place as the chosen workout slides open. The card fits every workout on the selected day. The workout title has its exercise and set totals on the right. Each exercise row shows its sets and reps, duration or distance on the right. Collapsing the day restores the Small widget height. Start workout appears below each session’s exercise list.

Training → Muscle Mapping has My exercises and Full library tabs. Filter by All, Custom or Default beside search. Tap Review to open the queue and Mapping rules. In a completed workout, W marks a warm-up, D a drop set and F a failure set.

In the web app, open Settings → Data & sync → Update App to retry a failed update.

Settings → Accessibility and the profile step after Welcome to Axo share a live text and icon size slider. The Dashboard switch stays in Settings. Open Training → Dashboard → Edit to arrange widgets.

## Development workflow

The [exercise identity catalogue](database/README.md#supplied-exercise-identity) links 356 exercises to families and equipment offline. Equipment labels distinguish variations such as Romanian Deadlift (Barbell), (Cable) and (Trap Bar). Older workout names and personal edits stay intact. Six built-in collections remain. Bodybuilding is still available as a training goal. The 66 historical labels protect existing exercise records. They do not populate the optional display menu.

The [offline alias reference](database/README.md#alias-scopes) covers all 356 built-in exercises. Each name has a scope and a source. The reference distinguishes shared search terms such as RDL from variant-specific choices such as DB RDL. Search the library, exercise pickers, collections, muscle mapping and Axo by supplied names, earlier titles and public aliases. Try RDL to see all eight variations or DB RDL for the dumbbell lift. In Strong imports an alias can suggest a match for review. A personal label does not change the exercise ID, history, comparison settings or synced name.

In Muscle Mapping, open an exercise to check its movement assumptions and sources. The [guidance supplement](attribution/README.md#exercise-guidance-310) covers six Olympic lifts and eight additional variants. Olympic lifting proposals assume technique or power work. They show the muscles involved and leave working-set credit at zero unless you change it. Choose Later when the setup or available targets leave a decision open.

Use `npm run build:web` for a browser preview and `npm run test:web` for focused checks. The [release policy](SOURCE_CONTROL.md) makes the web app the default destination during owner-authorized tasks. Updating Workout Local requires a separate request. A browser update does not sync workouts with the iPhone database.

In an active workout, tap Add Spotify Jam to save a Spotify invite on this device. Tap Jam link added to share, copy, replace or remove it. After joining a partner’s workout, use Join Spotify Jam to paste the invite they sent, then tap the link to open Spotify. The invite stays in the current tab for this workout. Your partner can also open the shared invite directly.

In active workouts, tap the RIR cell beside Reps to open the RiR keypad. Choose a preset, tap +½, or enter a custom value. Enable RIR in Settings → Workout settings.

In the set pad, Execution opens ROM and Focus for the current set. Choose a row to edit it. The right-hand controls stay in place while either list is open.

## Layout and guidance

Setup uses the app’s blue accent from the first screen. A profile with a custom accent keeps its colour. Setup suggests a layout from training experience. Choose your layout shows three borderless Graphite cards. Tap a card to select it or open its chevron to compare the home screen, logging controls and a sample set. The progress indicator slides from five to seven segments when a layout includes goals and starting workouts. Reduce Motion updates it immediately. Training experience offers importing previous workout history after setup or later in Settings → Import data. Complete and Full control show the selected layout, goals and starting point on the final review. Fine-tune setup holds guidance, dashboard cards, tools, tracking extras and appearance. Focused setup lists saved weekly plans and the weekly plan catalogue. Choose Use this plan or Skip for now. Focused opens Training with your expanded training week. Choose a weekly plan, open a day, then start or resume its workout. Your latest completed workout appears below the same Training week card used on the Training dashboard. Training includes dashboard editing, Profile and Settings. Social, History and Axo keep their page-specific controls alongside Profile and Settings. Its other tabs are History, Axo and Social. Select exercises inside a workout. Complete adds the exercise library, templates, basic analytics, RIR, RPE, drop sets and failure sets. Full control also enables programming, equipment setups, tempo, execution and muscle tools. Settings → General previews each layout and lists its switches under See everything. Step by step, Occasional guidance and On request control the existing dashboard guide independently. Previously configured profiles adopt a layout when you choose and apply one.

## First run

Use macOS with symlink support, Node 26 (tested with 26.13.1), npm and Python 3.14. Clone with Git so internal symlinks survive. No personal database, account, API key or signing identity is required for the browser.

```sh
git clone https://github.com/Luck101-ui/workout-app-collab.git "Workout App"
cd "Workout App"
npm ci
npm run build:web
python3 -B server.py --port 8515 --db "$(mktemp -d)/workouts.sqlite3"
```

Open http://127.0.0.1:8515/ in a new temporary browser profile. Stop with Ctrl-C. The server creates a disposable SQLite file with the exercise catalogue. Browser storage can outlive that file. Use a fresh browser context and database for each isolated run. Never point a development command at a personal database.

## Plans & subscriptions

Settings lists Stats Pro, Social Pro and Axo Pro independently. Tap Axo Pro directly above the Help Search composer for plan details. In the details or in Help Search, “Which Pro plan fits me?” lets you choose a goal and see the matching plan’s purpose and availability. An unconfigured installation shows Coming soon. Local Help Search and existing Analytics and Social tools remain available.

## Settings and sharing

Search Settings or open Navigation & layout to choose the starting tab and visible sections. In Navigation & layout → Resume workout control, choose Floating pill or Slim bottom bar for the active workout timer. Data & sync contains backups and import. About & support contains updates and recovery. Exercise detail groups completed sets by workout in History. Records opens milestone history from the row below the personal bests. Analytics shows each metric under the period filter. Exercise → About uses the inline mapping editor. Its information controls and evidence disclosure do not change saved mappings.

The ordinary disposable preview runs without account services. For a two-person exercise, run `PYTHONPATH=backend node tests/test_friend_presence_browser.cjs` on a Mac with Chrome. It creates temporary accounts, exchanges synthetic plans and checks gym visibility with a simulated map. See [sharing boundaries](docs/architecture.md#private-web-sharing).

## Where to work

| Area | Start here |
| --- | --- |
| Screens, styles and offline store | [frontend/static](frontend/static), [UI contracts](ui/README.md) |
| HTTP API and web database | [backend](backend), [data flow](docs/architecture.md) |
| Mobile schema and exercise seeds | [database](database/README.md) |
| Capacitor and platform projects | [native](native/README.md), [iOS](ios), [Android scaffold](android) |
| Assets, help and exercise rules | [assets](assets), [manual](manual/README.md), [attribution](attribution/README.md) |
| Collaboration and regression checks | [Contributing](CONTRIBUTING.md), [tests](tests), [scripts](scripts) |
| Releases | [Workflow](SOURCE_CONTROL.md), [history](VERSION_HISTORY.md), [Apple audit](docs/apple/README.md) |

Run `npm test` for the migration regression check. After the web build, use [the exercise recovery rehearsal](CONTRIBUTING.md#exercise-upgrade-and-recovery-tests) to test offline upgrades, two clients, a web rollback and native schema compatibility. Read the [known test limitations](CONTRIBUTING.md) before interpreting results. Nothing in setup installs on a physical device, contacts Apple for distribution or publishes a web service.

Axo can clarify the focus of a training draft in chat and populate a weekly plan, one session or a reusable template from the program library. Review the preview, then save or start it from the card.
