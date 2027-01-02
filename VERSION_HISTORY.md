# Release ledger

| Source | iOS | Evidence |
| --- | --- | --- |
| v267 | 1.0.0 (13) | Previous TestFlight upload recorded 22 December 2026. Current review and distribution status unverified. |
| v269 | 1.0.0 (14) | Last documented in-place owner install and launch, 22 December 2026. |

23 December 2026. Independent project baseline from the reviewed v269 application with later workflow documentation. Core and manual `20261222-rir-button-1`, viewer `20261219-shared-periods-viewer-1`, native schema 6, web schema 8. Layout, packaging and tests changed. No new app checkpoint, upload, web deployment or phone installation. The unsigned check used the existing project version. Never reuse 14 for a new installation or upload.

Keep earlier history private. Start future application checkpoints at the next unused integer after 269, checking all ledgers first. Check build numbers separately across all device and Apple destinations. Record source tag and commit, tests, schema compatibility, private recovery verification and each actual distribution state separately.

## Web-first workflow adopted 23 December 2026

The private web app moved from v255 to the shared v269 frontend from a393439. Core and manual `20261222-rir-button-1`, optional viewer `20261219-shared-periods-viewer-1`. No database migration or backend change. A disposable upgrade retained the active workout, template and queued offline edit. The live release and recovery routes passed on both origins with 168 unique static assets checked against source. The previous bundle remains available. Existing Home Screen clients may need Update App. Physical iPhone acceptance is unverified.

The web app is the default destination for completed shared changes. Workout Local stays at the last recorded build 14 until explicitly requested. TestFlight is independent. No new app checkpoint for this publication of existing code and workflow tooling.

## v270 · 23 December 2026 · Personal mappings and guided review

Core and manual `20261223-mapping-review-2`. Optional viewer unchanged at `20261219-shared-periods-viewer-1`. Training opens the personal mapping list. More opens Review mappings or Mapping rules. Both single exercise selection and a review queue use the existing draggable review sheet. A confirmed unmodified proposal stays Default. Guided review remembers the matching position on this profile. The Pro label is a preview with the existing feature switch. No billing or entitlement changes.

Validated with the web build and checks, UI audit, 22 mapping unit checks and the disposable Chrome workspace test, including entry motion, performed exercises, scoped review, resume, custom and default filters, restore and unchanged workout history. A disposable v269 upgrade through the recovery route preserved an active set and queued deferred mapping through sync. No schema or API changes. Source checkpoint precedes private push and web deployment. See the owner operations guide for observed publication and backup results. No device installation, physical Safari test or Apple upload.

## v271 · 23 December 2026 · Grouped exercise cards and expandable muscle selections

Core and manual `20261223-mapping-parts-3`. Optional viewer `20261219-shared-periods-viewer-1` unchanged. Muscle Mapping and guided review use the exercise library's card and control styles. The Default filter omits repeated labels. Expand a group to inspect this setup's anatomical selections, contribution labels and draft status. A group without selected portions stays unspecified. Viewing details never approves an assignment. The bottom sheet retains both editors, evidence, history and decision controls.

The web suite, UI audit, 22 mapping unit checks and disposable Chrome workspace regression passed. Tested 320, 390 and 430 pixel widths, enlarged text, both colour schemes, keyboard operation, unsaved changes, group-only assignments and unchanged exercise history. A synthetic v270 upgrade retained an active set and a queued deferred mapping through recovery and sync. No schema, API or calculation changes. This checkpoint precedes publication. The owner's operating guide records the deployed release and backup results. No native installation or Apple upload. Physical iPhone verification remains separate.

## v272 · 24 December 2026 · Settings, friend profiles, plans and exercise mapping

Core and manual `20261224-social-settings-5`. Optional viewer `20261219-shared-periods-viewer-1` unchanged. Settings groups, search and return paths are standardised. Shared profiles show activity beside the name, Friend options and a privacy-aware statistics row. Social has a plan inbox and Working out now with individual gym invitations. Exercise About uses compact, editable groups with inline explanations and independent anatomical detail.

The existing private presence endpoint gains additive operations and four new account registry tables. Web workout schema 8 and native schema 6 are unchanged. Older clients retain their sync and activity contracts. No new background process. The optional map uses OpenStreetMap only when opened.

The web gate, UI contracts, nine disposable Chrome suites and a v271 recovery with an active set and offline edit passed. Two accounts exchanged both plan formats, saved independent copies and tested check-in visibility and Stop using a simulated third-party frame. Additional mapping and profile unit checks passed 47 of 48. The registered frozen proposal coverage failure reproduces on v271 for Clean. No proposal data changed. This source checkpoint precedes publication. See the owner operations guide for deployment and backups. No device installation, physical Safari acceptance or Apple upload.

## v273 · 24 December 2026 · Training libraries and full-screen previews

Core and manual `20261224-library-previews-5`, viewer `20261219-shared-periods-viewer-1`. My templates and My plans include personal and accepted copies. Explore opens catalogue items and fetches optional prescriptions on demand. Shared uses the existing private inbox, filtered by incoming item type, with search, reversible device-local dismissal and editable copies. A weekly plan keeps its included workouts. Training previews reuse workout and week views. Dashboard previews use sample data and the dashboard grid. Saving a layout from Explore preserves the current selection.

Verified with the web gate, UI audit and contracts, four disposable Chrome suites, two-account sharing, all 31 dashboard starters, four viewport widths, and a synthetic v272 upgrade preserving an active set and an offline edit through sync. Web workout schema 8, native schema 6 and the existing sharing API remain compatible. This tag records the verified source before publication. See the owner operations guide for observed publication, recovery and connectivity checks. Device build and Apple distribution remain separate.

## v274 · 24 December 2026 · Friend conversations

Core and manual `20261224-friend-messages-1`, viewer `20261219-shared-periods-viewer-1`. Social opens Messages with one thread per connected friend. A template or weekly plan starts the exchange. Friends can reply, quote a particular share, open its full-screen preview and save an independent library copy. Previous shares appear in their original conversations.

The account registry adds a replies table, indexes and a combined view. Existing plan receipts, legacy plan inboxes, workout schema 8, native schema 6 and local queues remain compatible. The web gate, two-account Chrome flow, Social header layouts and a disposable v273 upgrade exercise messaging, access, moderation, plan saving and offline edit recovery. This checkpoint precedes web publication. The owner operations guide records the deployed commit and backup verification.

## v275 · 24 December 2026 · Friend profile cleanup

The shared profile omits the Profile and Settings shortcuts, the caption below the counts and the About biography. Back, Friend options, counts, calendar and Groups in common remain available. The owner's profile uses its existing presentation. Core and manual use `20261224-friend-profile-1`, with viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6 and APIs stay compatible.

The web gate, UI checks, friend-profile browser regression and owner-profile counts across 19 layouts passed. A disposable upgrade from v274 preserved an active set and a queued edit through sync. Two older tests reproduce their v274 failures in owner profile editing: the community suite expects a form submit button and the navigation suite expects an edge swipe to exit edit mode. This checkpoint precedes web publication. The owner operations guide records observed publication and recovery verification.

## v276 · 24 December 2026 · Friend message shortcuts

The Social envelope opens Messages. A separate bubble beside each friend in Working out now and All friends opens their conversation directly. Local friends accept a text-first preview held in memory until reload. Connected accounts use the existing authenticated plan and reply contracts. Core and manual use `20261224-friend-shortcuts-1`, with viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, and offline queues remain compatible.

The web gate and UI checks passed. Disposable Chrome tests covered both shortcut locations, returning through the inbox, profile navigation, two connected accounts, existing plan replies and responsive layouts. A v275 upgrade preserved an active set and synced a queued edit. This checkpoint precedes publication. The owner operations guide records the web deployment and backup verification.

## v277 · 24 December 2026 · Friends list status and message icons

Working out now shows a green dot, the name and a rounded grey message shortcut. Shared gym details remain available through Map and the friend profile. All friends anchors the training dot at the avatar’s lower-right corner and exposes its meaning to screen readers. Both shortcuts retain a 44-pixel tap target. Core and manual use `20261224-friend-rows-1`, with viewer `20261219-shared-periods-viewer-1`.

The web and UI checks passed. Disposable browser tests measured avatar dot placement, icon colour and tap targets, opened both messaging shortcuts, and checked two-account presence updates, privacy and offline behavior. A v276 upgrade preserved an active set and synced a queued edit. Web schema 8, native schema 6 and APIs remain compatible. This source checkpoint precedes publication. The owner operations guide records deployment and backup verification.

## v278 · 24 December 2026 · Full-screen navigation motion

Child pages slide in from the right. Back slides the current page to the right and reveals its parent. Friend profiles, group feeds, workout and weekly-plan editors, collections, goals, Settings subpages, conversations and full-screen library previews share Profile’s 300 ms timing. Fixed navigation and Resume stay in place between main pages. Reduce Motion opens the destination immediately. Core and manual use `20261224-page-slides-3`, with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6 and APIs are compatible.

The web gate, UI contracts and disposable Chrome checks passed. The motion test measured the outgoing and incoming pages one viewport apart in both directions, including the examples from the recordings. Friend profiles, weekly details, gallery previews, Settings layouts, sharing, fixed-bar handoff and a v277 upgrade with an active set and queued offline edit were exercised. Two older tests also fail on v277: Goal Manager expects three dashboard modules and exercise collections expects a Done button. This checkpoint precedes publication. See the owner operations guide for observed deployment and backup verification. Physical iPhone acceptance remains separate.

## v279 · 24 December 2026 · Bottom-sheet motion

Messages, conversations and exercise pickers rise from the bottom and dismiss downward. Settings subpages keep the open sheet in place. The shared motion code checks the mounted surfaces before and after navigation, including deferred renders and the browser animation fallback. Friend profiles and group feeds keep their horizontal page transitions. Opening a full-screen preview above a sheet, or returning from it, keeps the sheet anchored.

Core and manual use `20261224-sheet-motion-2`, with viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and offline queues remain compatible. The web gate and UI checks passed. Disposable Chrome checks covered inbox and friend shortcut opening and dismissal, workout and exercise-picker motion, Settings navigation, both snapshot and fallback rendering, reduced motion, connected sharing and the stationary sheet under a full-screen preview. All 31 dashboard preview layouts passed. A v278 upgrade preserved an active set and synced a queued edit. This checkpoint precedes publication. See the owner operations guide for the served release and backup verification. Physical iPhone acceptance is pending.

## v280 · 24 December 2026 · Friend profile previews

Names and avatars in Working out now and All friends open a compact bottom sheet with the available activity status and latest shared workout. View full profile opens the existing profile page. Back restores the originating list position and focus. Message buttons open conversations directly. Profile links from posts and group members keep their full-page navigation.

Core and manual use `20261224-friend-preview-1`, with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, API contracts and offline queues are compatible. The web gate, UI checks, 19 social model tests and disposable profile, widget, presence and motion browser checks passed, including live-to-offline preview updates and both animation engines. The v279 upgrade preserved an active set and a queued edit. Three older browser checks also fail on v279 before reaching the preview: directory feed pagination, the avatar toolbar icon and the flourishes demo-group fixture. This source checkpoint precedes web publication. The owner operations guide records the deployed release and recovery verification.

## v281 · 24 December 2026 · Graphite exercise search

On compact touch screens the Graphite exercise library and picker open a four-row keyboard. The globe hands off to system input. The microphone uses browser speech recognition with a system keyboard fallback. Done retains the query. The keys work offline.

Core and manual use `20261224-graphite-search-3`, viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, API and queue formats are compatible. Web and UI gates, disposable touch search, selection, held delete, simulated speech, offline picker selection and numeric keypad checks passed. A v280 recovery upgrade retained an active set and synced a queued edit. Two older tests also time out on v280 at the collection filter Done button and start-empty selector. Physical iPhone keyboard handoff and real dictation await verification. This checkpoint precedes web publication. See owner operations for deployment and recovery evidence.

## v282 · 24 December 2026 · Full shared profiles open from below

Tapping another person in Friends, Activity, posts, replies, member lists or Add friends opens their complete shared profile in a full-height window. Done, the drag handle and Escape dismiss the window downward and return to the originating control. Workout history, dates, photos and friend options open within the same navigation stack. Unsent post replies survive a profile visit.

Core and manual use `20261224-profile-window-2`, with viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and offline queues are compatible. The web gate, UI checks and 19 social model tests passed. Disposable browser checks covered direct full-profile entry, both animation engines, drag dismissal, focus and scroll restoration, nested profiles, photos, shared widgets, live and offline presence and reduced motion. A disposable v281 upgrade preserved an active set and synced a queued edit. This checkpoint precedes publication. The owner operations guide records the verified web release and recovery backup.

## v283 · 24 December 2026 · Live workout duration in Friends

Working out now shows an elapsed clock beside each name. Connected sessions use the synced workout start and the server clock, scoped to an active training grant or a gym check-in shared with the viewer. The display updates locally once per second. Stale or offline live activity drops out. Fictional training friends have labelled sample timers that restart when the app opens.

Core and manual use `20261224-workout-clock-1`, with optional viewer `20261219-shared-periods-viewer-1`. Two optional presence response fields supply session starts to compatible clients. Web schema 8, native schema 6 and offline queue formats are compatible. The web gate, UI checks, disposable two-account and demo browser checks passed, including a workout over an hour, active ticking, focus retention, offline clearing and check-in permissions. A disposable v282 upgrade retained an active set and synced a queued edit. Shared source includes the clock for future builds. This checkpoint precedes service and web publication. The owner runbook records deployment and recovery verification.

## v284 · 24 December 2026 · Illustrative live workout in Friends

Working out now shows names and available gyms on the left and ticking durations on the right. Fictional friends appear together under Working out now (demo). Jess shares a read-only example of her current exercise and completed sets. The name and message controls retain their existing destinations. Gym, elapsed time and permission to open details are independent. Real accounts continue using their existing activity and check-in grants. Workout-detail permissions and data for real sessions require future server support.

Core and manual use `20261224-demo-live-workout-1`, with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and offline queues are compatible. The web gate, UI checks and 16 social model tests passed. Disposable browser tests covered the three locations, clock alignment, Jess’s separate detail sheet, denial for Maya and connected accounts, and profile and message actions. A disposable v283 upgrade retained an active set and synced a queued edit. This source checkpoint precedes web publication. The owner runbook records deployment and recovery verification.

## v285 · 24 December 2026 · Execution ROM and Focus menus

Execution opens the current set’s ROM and primary Focus. Each row opens an in-place list with tap-to-save, tap-again-to-clear, Back and rightward swipe. Pulses remains available for partial or mixed ROM. RiR, Tempo, Execution and Done retain their positions. Done closes the pad. Strict control, Max force and Explosive are alternative primary cues. Explosive indicates lifting intent and preserves recorded tempo and effort.

Core and manual use `20261224-execution-lists-3`, with viewer `20261219-shared-periods-viewer-1`. The web validator accepts two additional control values in the existing execution field. Web schema 8 and native schema 6 are unchanged. Older sets, strict cues, notes and queued writes retain their values. Use the updated client to edit the new cues. Code recovery must retain a validator that accepts both values.

The web gate, UI audit, execution model and database checks and disposable Chrome keypad, compact-menu and workout-controls tests passed. A v284 upgrade retained an active set with a strict cue and synced a queued edit. The standalone legacy effort fixture also fails before its assertions on the prior source because its mock omits the widget editor. This checkpoint precedes web publication. The owner operating guide records the observed deployment and recovery checks.

## v286 · 24 December 2026 · Inline gym names in Friends

Working out now places each gym beside the person’s name, with the ticking duration and message control to the right. The workout action on the line below is a compact View pill with a 44-pixel minimum touch target and a descriptive accessible name.

Core and manual use `20261224-inline-gym-1`, with viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, existing APIs and offline queues are compatible. The web and UI gates and disposable friend profile and presence browsers passed, including inline alignment at 320, 390 and 430 pixels, direct workout access, focus restoration and messaging. A v285 upgrade retained an active set and synced a queued edit. This source checkpoint precedes web publication. The owner operations guide records the deployed release and backup verification.

## v287 · 24 December 2026 · Compact View spacing and Revo gym names

In Working out now, the View pill sits directly beneath the name and gym. The two demo venues are Revo Innaloo for Jess and Revo Scarborough for Theo. Phone-width browser checks verify a gap of at most six CSS pixels between the name and pill and a separate touch target of at least 44 by 44 pixels.

Core and manual use `20261224-compact-view-1`, with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and offline queues remain compatible. The web gate, UI audit and checks, disposable profile and connected-presence browser tests passed. A disposable v286 upgrade preserved an active set and synced a queued edit. This checkpoint precedes publication. The owner operations guide records the deployed release and backup verification.

## v288 · 24 December 2026 · Rounded shared profiles

Other people’s profiles open in the standard tall sheet with themed corners and a shaded backdrop. The person’s avatar, name and activity sit below the dismissal handle. The visible Shared profile heading, Done button and demo subtitle are gone. Tapping or dragging the handle returns to the opening context.

Core and manual use `20261224-rounded-profile-2`, with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and offline queues remain compatible. The web gate, UI checks and disposable profile, presence, Settings and sheet motion browser tests passed. A v287 upgrade retained an active set and synced a queued edit. This source checkpoint precedes publication. The owner operations guide records the deployed release and backup verification.

## v289 · 24 December 2026 · Muscle mapping review controls

Muscles worked and the standalone review card open on muscle groups. Each group shows its involvement label, information icon and disclosure arrow in that order. The review queue lists group decisions. Group explanations still open the separate anatomical editor.

Source tag v289. Core and manual use `20261224-mapping-controls-2`, with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, existing APIs and stored mappings remain compatible. The web and UI gates and disposable workspace, layered review and equipment setup browser tests passed. Phone-width checks covered disclosure order, separate actions and large text. A disposable v288 upgrade preserved an active set and synced an offline mapping edit. This checkpoint precedes publication. The owner operations guide records deployment and backup verification.

## v290 · 24 December 2026 · Retire the dashboard Explore gallery

Training → Edit → Presets opens saved dashboards directly. The 31 starter cards, goal and detail filters and gallery actions have been removed. Existing saved copies can still be previewed, selected and edited. Onboarding and the New preset form keep their starter choices.

Core and manual use `20261224-saved-layouts-1`, with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, preferences, APIs and queue formats are compatible. The web and UI gates, manual checks and disposable browser test passed, including saved-copy previews and offline creation. A v289 upgrade retained an active set and synced a queued edit. Five older checks also failed on the prior source: two browser fixtures expect a retired Close control and training-checkin widget, and three model cases expect older setup dependencies or widget catalogues. This source checkpoint precedes web publication. See the owner operations guide for deployment and recovery verification.

## v291 · 24 December 2026 · Training partners and inline live workouts

Social → Friends now has a single training partner choice. Connected friends choose each other before either can view the other’s exercises and completed set counts during an actively shared session. Switching partners, removing a partner or disconnecting ends the previous grant. View sits inline between the session clock and message button. Demo friends simulate acceptance locally, starting with Jess. The feature has no subscription requirement.

Source tag v291. Core and manual `20261224-training-partner-2`, optional viewer `20261219-shared-periods-viewer-1`. One additive table and index in the account registry store partner choices. Workout web schema 8, native schema 6, older clients and queued operations remain compatible. The web and UI gates, HTTP tests with three disposable accounts, profile and connected presence browsers passed. Tests covered unilateral selection, reciprocal consent, replacement, expiry, blocking, scoped reads and the inline layout at 320, 390 and 430 pixels. A v290 upgrade retained an active set and synced a queued edit. This checkpoint precedes the owner service and web release. The operations guide records deployment and recovery verification.

## v292 · 24 December 2026 · Active friend indicators

Working out now places a small green circle at the lower right of each active friend’s name, before the gym. The demo-only list uses the heading Working out now. When connected and demo sessions appear together, Demo workouts identifies the sample list. Screen readers can distinguish simulated and shared activity.

Source tag v292. Core and manual use `20261224-active-friend-dot-1`, with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and offline queues remain compatible. Web and UI gates and both Friends browser suites passed, including circle placement at 320, 390 and 430 pixels. A disposable v291 web upgrade retained an active set and synced a queued edit. This checkpoint precedes private web publication. The owner operations guide records deployment and backup verification.

## v293 · 24 December 2026 · Messages inbox and attachments

The empty inbox opens a friend picker. Conversation rows show the contact, latest message, time and unread count. The composer supports a first text or web link and a reviewed workout template or weekly plan. Local previews clear on reload. Connected messages use the existing mutual connection, consent, inbox preferences, report, rate limit and retry checks. Links open on tap. Plan contents use the existing prescription rules.

Source tag v293. Core and manual use `20261224-message-composer-3`, optional viewer `20261219-shared-periods-viewer-1`. The sharing module accepts first messages and HTTP(S) links through the existing reply action. Web schema 8, native schema 6 and offline queues require no migration. The web gate, manual and UI checks, disposable two-account and local preview browsers, link and plan sends, draft retention and a 320-pixel layout passed. A disposable v292 upgrade retained an active workout and synced its pending edit. This checkpoint precedes publication. The owner operations guide records verified deployment and recovery.

## v294 · 24 December 2026 · View before the workout clock

In Friends → Working out now, the training partner’s View button sits immediately to the left of the elapsed time. The clock still belongs to the profile control and the message button is at the right edge.

Source tag v294. Core and manual `20261224-view-before-clock-1`, optional viewer `20261219-shared-periods-viewer-1`. This CSS layout change requires no schema, API or queue migration. The web and UI gates and both disposable Friends browser suites passed. Checks covered geometry, a 44-pixel View target, tap handling at 320, 390 and 430 pixels, and a connected partner’s running clock. A disposable v293 upgrade retained an active set and synced a queued edit. This checkpoint precedes web publication. See the owner operations guide for deployment and recovery verification.

## v295 · 24 December 2026 · Remove the Training partner row from Friends

All friends now follows Working out now directly. Partner selection is available in Settings → Social Beta. Existing partner choices continue to control live workout access.

Source tag v295. Core and manual `20261224-friends-directory-1`, optional viewer `20261219-shared-periods-viewer-1`. No changes to schemas, APIs or stored choices. The web and UI gates and both Friends browser suites passed with demo and connected accounts, including changing and removing a partner through Settings. A disposable v294 upgrade retained an active set and synced a queued edit. This checkpoint precedes web publication. The owner operations guide records deployment and recovery verification.

## v296 · 24 December 2026 · Resume workout layout

Settings → Navigation & layout → Resume workout control offers Floating pill and Slim bottom bar. Existing profiles use the floating pill by default. The bar sits directly above the bottom tabs. Either control resumes the current workout and shows its elapsed time.

Source tag v296. Core and manual `20261224-resume-layout-3`, optional viewer `20261219-shared-periods-viewer-1`. The preference is local to the device. Web schema 8, native schema 6 and sync contracts remain compatible. The web gate, UI checks, floating Resume and layout browser suites passed, including mobile and desktop geometry, safe areas, keyboard access and offline persistence. A disposable v295 upgrade retained an active set and synced a queued edit. This checkpoint precedes web publication. The owner operations guide records publication and backup verification.

## v297 · 24 December 2026 · Slim Resume workout row

The slim bar uses the app’s dumbbell icon and primary text for Resume workout, with a muted elapsed timer and an upward chevron. The full row opens the active session. The saved layout preference and floating pill carry forward.

Source tag v297. Core and manual `20261224-slim-resume-row-1`, optional viewer `20261219-shared-periods-viewer-1`. No schema, storage or API changes. Web and UI gates and both Resume browser suites passed, including the Friends layout in light and dark modes, larger text, safe areas, switching styles and keyboard resume offline. A synthetic v296 upgrade retained an active set and synced a pending edit. This checkpoint precedes web publication. The owner operations guide records publication and recovery verification.

## v298 · 24 December 2026 · Darker slim Resume bar

The slim Resume bar uses the deep surface from the active dark theme. In Graphite it is charcoal (#191919) above the #252525 tab bar. The light-mode surface, touch feedback and timer follow their existing styles.

Source tag v298. Core and manual `20261224-darker-resume-1`, optional viewer `20261219-shared-periods-viewer-1`. This styling change needs no data, schema or API migration. The web and UI gates and both Resume browser suites passed, including a computed-colour check in dark and light Graphite and offline resume. A disposable v297 upgrade retained an active set and synced a pending edit. This checkpoint precedes web publication. The owner operations guide records publication and recovery verification.

## v299 · 24 December 2026 · New message button

Messages uses a speech bubble with a plus for New message in the header and empty inbox. Both buttons open the friend picker. The header cogwheel is gone. Connected accounts can open Plan & gym sharing from Settings → Social Beta. The plain bubble beside a friend opens their chat directly.

Source tag v299. Core and manual use `20261224-new-message-bubble-1`, with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and offline queues are compatible. Web and UI checks and disposable Chrome profile and connected-account tests passed, including both compose entry points and the Settings route. A disposable upgrade from v298 retained an active set and synced a queued edit. This checkpoint precedes web publication. The owner operations guide records the release and recovery checks.

## v300 · 24 December 2026 · Inline Training week previews

Tap a day to expand Training week to the measured Medium widget height. The card highlights the day, fits exercise rows beneath its workout heading and shows a blue count for the remaining exercises. The count opens the complete list. Another day replaces the preview and tapping the open day collapses it. Empty days retain Start workout and Add workout. The expansion choice is stored with the dashboard preset. Existing saved day selections start compact.

Source tag v300. Core and manual use `20261224-inline-training-week-1`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6 and sync APIs are compatible. The web suite, UI checks, widget sizing browser and inline day browser passed. Disposable tests covered four preview geometries, larger text, long and multiple workouts, overflow counts and full lists, keyboard collapse and offline selection. A v299 recovery upgrade retained an active set and synced a queued edit. This source checkpoint precedes web publication. The owner operations guide records publication and backup verification.

## v301 · 24 December 2026 · Workout details, Training week and Muscle Mapping

History groups completed sets in borderless exercise cards, centres the timestamp and uses W, D and F for special sets. Training week gives the workout title the full width inside a thin frame, places Start workout alongside the overflow count and measures the remaining rows within Medium height. Muscle Mapping uses library tabs, a type filter beside search and direct Review access. Mapping rules are in the review sheet. The fingerprint summary and Training volume shortcut are retired.

Source tag v301. Core and manual use `20261224-training-polish-2`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, saved mappings, offline queues and sync APIs remain compatible. The web suite, UI checks and seven disposable browser suites passed, including workout actions, summary geometry, week sizing, setup-specific and layered reviews and library filters. A v300 recovery upgrade preserved an active set and synced a pending edit. This source checkpoint precedes private web publication. The owner operations guide records publication and backup verification.

## v302 · 24 December 2026 · Chat attachments and friend selection

Tap + in a conversation to open the attachment card above the button. The chat stays visible and dismissing the card preserves the draft. New message uses the Friends directory, search, presence badges and alphabet index. Eligible connected contacts and clearly labeled local previews open directly from the row.

Source tag v302. Core and manual use `20261224-chat-popover-2`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, offline queues and APIs remain compatible. Web and UI checks and six disposable Chrome suites passed, covering local and connected messaging, search, alphabet navigation, activity pagination, compact menus and the component gallery. A v301 recovery upgrade preserved an active set and synced a queued edit. This source checkpoint precedes private web publication. The owner operations guide records publication and recovery verification. Physical iPhone testing remains pending.

## v303 · 24 December 2026 · Separate chat attachment libraries

The chat + card offers Web link, Workout template and Weekly plan. Each training button opens its own searchable list grouped by origin. Saved copies take precedence over downloads. Selecting a download prepares a preview without adding to Training. Review supports an optional message before explicit confirmation.

Source tag v303. Core and manual use `20261224-attachment-libraries-2`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, offline queues and APIs remain compatible. The web and UI checks and four disposable Chrome suites passed, covering local previews, connected sending and saving, private notes, edited copies, downloads, search and offline libraries. A disposable v302 recovery retained an active set and synced an offline edit. This source checkpoint precedes web publication. See the owner operations guide for actual release and recovery checks. Physical iPhone acceptance remains pending.

## v304 · 24 December 2026 · Horizontal navigation inside Messages

Messages keeps its initial sheet presentation. New message, chats, links, attachment lists and reviews slide in from the right. Back reverses the slide. A rightward swipe reveals the previous screen and a partial swipe can be cancelled. Before sending, Back from a new chat returns to the filtered recipient list. After sending, it returns to Messages. The + card remains anchored to the composer. Reduce Motion skips automatic slides.

Source tag v304. Core and manual use `20261224-message-navigation-3`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and offline queues are compatible. Web and UI checks, ten motion tests and five disposable Chrome suites passed, covering touch direction, cancellation, drafts, scroll position, connected sharing, sheets and reduced motion. The sheet regression now checks direct tab taps and directional swipes separately. A disposable v303 recovery preserved an active set and synced a pending offline edit. This source checkpoint precedes web publication. See the owner operations guide for publication and backup verification. Physical iPhone testing is pending.

## v305 · 25 December 2026 · Workout-only Activity

Activity shows shared completed workouts from Friends and visible joined groups, once per shared session. The Workouts plus opens the completed-session picker. Photo posts page between the photo and exercise overview. Shared load PRs appear with their lift and, when identifiable, the winning working set in detail. The existing Activity, Friends and Groups navigation and audience-specific conversations continue to apply.

Source tag v305. Core and manual use `20261225-workout-feed-2`, optional viewer `20261219-shared-periods-viewer-1`. New social snapshots carry optional record positions. Older snapshots and backups are readable. Web schema 8, native schema 6, APIs and queues remain compatible. Web/UI checks, 26 domain tests, six focused Chrome suites and the isolated feed catch-up checks passed, including touch paging, record placement, group visibility, deduplication, tab navigation, and offline access. A disposable v304 recovery preserved an active set and synced an offline edit. Three older suites also failed on v304 before the relevant checks (widget Analytics selector, Groups initial view, and group-card setup). The owner operations guide records actual private publication and backup verification. Physical iPhone acceptance is pending.

## v306 · 25 December 2026 · Workout post overview

Activity cards put the description behind a short preview with See more. The stats row shows duration, working-set volume in the viewer's preferred unit, shared record count and optional average BPM entered in the post editor. A framed media area contains the photo and exercise overview with accessible page dots. Exercise rows use movement icons or initials and a set count. Individual load records and audience conversations are available in workout details. Group and Demo subtitles are omitted from the feed card.

Source tag v306. Core and manual use `20261225-post-overview-2`, viewer `20261219-shared-periods-viewer-1`. The optional heart-rate value belongs to the local post. Existing posts and backups remain compatible. Web schema 8, native schema 6, APIs and offline queues remain compatible. The web gate, UI audit and contracts, 27 domain tests and six disposable Chrome suites passed. Coverage includes touch and keyboard navigation, captions, photo paging, exercise rows, optional BPM, PR detail, audience-specific replies, narrow layouts and offline access. A v305 recovery retained an active set and synced a queued edit. This source checkpoint precedes web publication. The owner operations guide records actual release and backup verification. Physical iPhone acceptance is pending.

## v307 · 25 December 2026 · Plain exercise circles

The Social Activity workout overview uses a plain 36-pixel circle before each working-set count and exercise name. The circles are decorative and hidden from screen readers. This applies to every exercise in saved and newly shared posts.

Source tag v307. Core and manual use `20261225-exercise-circles-1`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs, saved records and queues remain compatible. The web gate, UI audit and contracts, two disposable Chrome suites and a v306 recovery with an active set and a queued offline edit passed. The Friends directory regression checks marker geometry and empty content on workout rows. This checkpoint precedes web publication. The owner operations guide records deployment and backup verification. Physical iPhone verification is pending.

## v308 · 25 December 2026 · Direct Activity feed and single-line volume

Activity opens straight to shared workouts. The caught-up marker still separates new and previously viewed posts. Completed workouts can be shared from History options. Each metric uses its content width, with room for the volume unit and Avg BPM at the right edge. At narrow widths or large text sizes, the layout keeps each value and its unit together.

Source tag v308. Core and manual use `20261225-direct-feed-2`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs, saved data and offline queues remain compatible. The web/UI checks and five disposable Chrome suites passed, including four-column geometry and single-line 3,220 kg at 320, 390, 430 and 960 pixel widths with enlarged text, catch-up, History sharing, offline and feed navigation. A v307 upgrade preserved an active set and synced its queued edit. This checkpoint precedes web publication. The owner operations guide records release and backup verification. Physical iPhone verification is pending.

## v309 · 25 December 2026 · Docked chat keyboard

On touch phones, tapping Message opens the app’s custom keyboard in the conversation footer. The header stays fixed, and the message field follows the keys. The newest messages stay visible at the end of a thread. Reading an earlier message preserves the scroll position. The keyboard includes numbers, punctuation, Done and a globe for the system keyboard. Sending keeps the field and keys in place.

Source tag v309. Core and manual use `20261225-chat-keyboard-2`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and queues remain compatible. The web and UI gates and four disposable Chrome suites passed, including intermediate animation frames, scroll anchoring, reduced motion, typing, sending, attachments, narrow layouts and search. Connected-account messaging checks passed before an existing Activity presence assertion failed at the same step on v308. A disposable v308 upgrade retained an active set and synced a queued edit. This checkpoint precedes publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v310 · 25 December 2026 · Training week expansion

The seven weekday cells keep their collapsed size and position as the workout opens and closes. The card below follows the sliding edge in both directions. Each planned workout shows Start workout at the right of its title and the exercise list below. Rapid taps can reverse the transition. Reduce Motion opens and closes immediately.

Source tag v310. Core and manual use `20261225-week-reveal-3`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs, per-preset selection and offline queues remain compatible. The web and UI gates and two targeted browser suites passed. Coverage includes intermediate geometry, reversal, reduced motion, four viewport sizes, enlarged text, long titles, multiple workouts, the full list, starting the selected workout and offline reopening. A disposable v309 upgrade preserved an active set and synced a queued edit. Two older dashboard suites also time out on v309 at preset Close and the grid height assertion. This source checkpoint precedes private publication. The owner operations guide records deployment and recovery verification. Physical iPhone acceptance is pending.

## v311 · 25 December 2026 · Resizable gallery previews, Record book slots and keyboard handles

Drag the bottom-right corner of a resizable gallery preview or tap it to choose a supported size. The gallery keeps its size choices for that visit. Record book shows two slots at Medium and three at Large. Tap a dashed Add record cell to choose the exercise for that position. The gallery uses sample records and leaves one visible slot empty. Custom text keyboards slide with the search picker or chat composer and have a centered handle to tap or swipe down. Reduce Motion opens and closes them immediately.

Source tag v311. Core and manual use `20261225-widget-preview-4`, viewer `20261219-shared-periods-viewer-1`. An optional slot-ID list preserves gaps in the existing widget preference. Older books retain their order and previously retained records. Web schema 8, native schema 6 and offline queues are compatible. Web, UI, manual and domain checks and eight disposable Chrome suites passed. Coverage included gallery drag, tap and paging, Profile placement, record selection and recovery, keyboard animation, dismissal, cancellation, reduced motion and the set keypad. A v310 recovery retained an active set and synced a queued edit. This checkpoint precedes private web publication. The owner operations guide records the deployment and backup checks. Physical iPhone acceptance is pending.

## v312 · 25 December 2026 · Match empty Record book slots to filled cards

Dashed Add record slots match the width and height of the tallest visible record card. An empty book uses the space for a single-line exercise name and its result. Compact cards use their own typography and spacing.

Source tag v312. Core, manual and worker use `20261225-record-slot-height-2`, optional viewer `20261219-shared-periods-viewer-1`. This presentation change uses the existing markup, slot preferences and record data. Web schema 8, native schema 6, APIs and queues remain compatible. The web, UI and manual gates and two disposable browser suites passed. Checks compared rendered button dimensions for empty and partial books, wrapped titles, enlarged text, merged cards and Medium and Large previews. A v311 recovery preserved an active set and synchronized a queued edit. This checkpoint precedes web publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v313 · 25 December 2026 · Dim widget contents during resizing

Dragging the bottom-right corner dims the contents of the active widget while its resize handle, size label and target outline stay clear. Full contrast returns when the widget settles, immediately on cancellation, or on release with Reduce Motion. The shared editor applies this behavior to placed widgets and library previews.

Source tag v313. Core, manual and worker use `20261225-resize-shading-1`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, saved layouts and offline queues remain compatible. The web and UI gates and two disposable browser suites passed. Touch tests checked the active card and its neighbor, the resize controls, cancellation, snap frames and a reduced-motion library preview. A disposable v312 upgrade retained an active set and synchronized a queued edit. This checkpoint precedes web publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v314 · 26 December 2026 · Exercise detail tabs

About uses grouped theme surfaces around its inline editor. History shares completed-workout set markers and inset row separators. Records groups personal bests above a history navigation row and distinguishes logged values from predictions. Analytics shows each metric without repeating the sheet title and keeps both filters aligned at enlarged text sizes.

Source tag v314. Core, manual and worker use `20261226-exercise-detail-4`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, record calculations and queues remain compatible. The web gate, UI audit, ten exercise unit tests and four disposable browser suites passed. A disposable v313 upgrade preserved an active set and synchronized a queued offline edit. This checkpoint precedes web publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v315 · 26 December 2026 · Ask Axo

Ask Axo opens beside Training and can be hidden, reordered or chosen at launch. Guided replies use a setup goal, available days and equipment to preview a beginner routine. Start a workout, save the week, check the next scheduled session or explore an exercise. Setup, the starting guide and exercise About offer shortcuts. The last twelve conversations use profile-scoped local storage. Existing workout and plan actions use the offline store. The included routine works offline and the optional pack uses the existing download path.

Source tag v315. Core, manual and worker use `20261226-ask-axo-4`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and sync queues remain compatible. Web, UI and manual checks and six disposable Chrome suites passed. The separate main-header scroll assertion at line 34 also fails on v314. A synthetic v314 upgrade retained an active set and synced a queued offline change. This checkpoint precedes private publication. The owner operations guide records the live release and backup checks. Device acceptance remains separate.

## v316 · 26 December 2026 · Ask Axo workout cards

Ask Axo keeps the existing blue-tinted answers and groups completed choices into one expandable reply. The workout uses the History and library card colours, corners and flat finish. The bookmark saves a weekly plan. See my week switches days, exercise rows expand in place and Start workout spans the card.

Source tag v316. Core, manual and worker use `20261226-axo-cards-3` with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and sync queues are unchanged. Web, UI and manual checks and four disposable Chrome suites passed. Checks covered the five themes, small screens at 120% text, offline plan saving and starting the chosen day. A v315 upgrade restored an existing conversation and active set and synced a queued offline edit. This checkpoint precedes private web publication. The owner operations guide records publication and backup verification. Physical iPhone acceptance is pending.

## v317 · 26 December 2026 · Axo navigation

The Axo tab uses an outline axolotl with the normal tab accent and muted states. The page and navigation settings use Axo. Setup offers Let Axo guide me and contextual buttons say Ask Axo. Existing tab keys, recent conversations, workout cards and message colours are preserved.

Source tag v317. Core, manual and worker use `20261226-axo-tab-2` with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and sync queues remain unchanged. The web, UI and manual checks and three disposable Chrome suites passed, including icon colours, starting tab, onboarding and tab swipes. A synthetic v316 upgrade reopened a conversation, preserved an active set and synced a queued edit. This checkpoint precedes private publication. The owner operations guide records the actual deployment and backup verification. Physical iPhone acceptance is pending.

## v318 · 26 December 2026 · Axo conversations

Axo opens with suggested questions and a multiline composer. Local interpretation supports routine preferences, exercise lookup, training terms, today’s workout and a recap. Plan saves require confirmation. The sliding Conversations drawer supports search, pinning, renaming and deletion. Profile-local drafts and existing conversations carry forward without the previous twelve-entry limit. Training sits between Exercises and Axo in the default bar. Saved custom orders keep priority.

Source tag v318. Core, manual and worker use `20261226-axo-chat-3` with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and queues are unchanged. Web, UI, manual, local interpretation and five disposable Chrome suites passed. A synthetic v317 upgrade restored a conversation with an expanded exercise, retained an active set and synced a queued edit. This source checkpoint precedes publication. The owner operations guide records the deployed release and verified backup. Physical iPhone acceptance is pending.

## v319 · 26 December 2026 · Main tab headers

Profile and Settings share a shaded pill on the five tabs. The Axo menu and Social inbox use individual circles. Axo has a simpler tab icon and keeps its heading available to screen readers. New conversation is in Conversations, which opens with focus on the heading. Create exercise sits beside the first library group and below empty results, where it carries the search into the editable name.

Source tag v319. Core, worker and manual use `20261226-header-2` with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, storage, APIs and queues are unchanged. Web, UI, manual and seven disposable Chrome suites passed, including swipes across all five tabs, keyboard focus and offline use. A v318 upgrade restored an expanded exercise in an existing chat, retained an active set and synced a queued edit. This checkpoint precedes private publication. The owner operations guide records publication and backup verification. Physical iPhone acceptance is pending.

## v320 · 26 December 2026 · Dashboard sliders

Training, Basic Analytics and Advanced Analytics use the same shaded three-slider button to enter editing. Done remains a text button. Switching modes preserves the focused control and restores its icon.

Source tag v320. Core, worker and manual use `20261226-sliders-2` with optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and storage are unchanged. Web, UI, manual and two disposable Chrome suites passed, including repeated edit cycles in both colour schemes, swipes and offline use. A v319 upgrade restored an existing conversation, retained an active set and synced a queued edit. This checkpoint precedes private publication. The operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v321 · 26 December 2026 · Navigation icon heights

The five tab icons share the History outline height inside their 24 px boxes. The Training and Analytics sliders use 20 px icons in the existing 44 px buttons. The general exercise, add and group controls retain their original dimensions.

Source tag v321. Core, worker and manual use 20261226-nav-height-1 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, storage and APIs are unchanged. Web, UI, manual and three disposable Chrome suites passed, including icon bounds, swipe overlays and both colour schemes. A v320 upgrade restored an existing chat, retained an active set and synced a queued edit. This checkpoint precedes private publication. The operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v322 · 27 December 2026 · System text keyboards

Axo, Social messages and exercise searches use system text entry. The custom text keyboard remains in source outside the active bundle. The numeric set keypad stays available. Chat fields follow the visual viewport, keeping headers anchored and covering the tab bar during keyboard use. Tap the conversation background or swipe down to dismiss. Safari controls the accessory row and system predictions.

Source tag v322. Core, worker and manual use 20261227-system-keys-2 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, APIs, storage and queues are unchanged. Web, UI, manual and six disposable Chrome suites passed, including simulated panning, layout resizing, draft retention, attachments, search and the set keypad. A v321 upgrade restored a conversation, preserved an active set and synced an offline edit. This checkpoint precedes private web publication. The operations guide records publication and backup verification. Real iOS keyboard acceptance is pending.

## v323 · 27 December 2026 · Proportional navigation icons

Restored the v320 bottom tab artwork. The bar scales each icon uniformly around its visual centre to match History's height. Wider shapes have room to extend horizontally, including both highlight layers during swipes. Tab targets, labels and the 20 px dashboard sliders are unchanged.

Source tag v323. Core, worker and manual use 20261227-nav-scale-1 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, APIs, storage and queues are unchanged. Web, UI, manual and three disposable Chrome suites passed, including aspect ratio, height, clipping, swipes and responsive layouts. The v322 upgrade restored a chat, preserved an active set and synced an offline edit. This checkpoint precedes private web publication. The operations guide records publication and backup verification. Physical iPhone acceptance is pending.

## v324 · 27 December 2026 · Matching tab line weights

All five bottom navigation icons use History's stroke thickness. Scaling preserves the original path proportions and centres each icon at a shared height. Graphite uses 2 px strokes and Typewriter uses 1.65 px strokes, including the swipe highlights.

Source tag v324. Core, worker and manual use 20261227-tab-strokes-1 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, APIs, storage and queues are unchanged. Web, UI, manual and three disposable Chrome suites passed. Tests check stroke thickness, height, proportions and bounds for both layers across 16 layouts. A v323 upgrade restored a chat, preserved an active set and synced an offline edit. This checkpoint precedes private web publication. The operations guide records publication and backup verification. Physical iPhone acceptance is pending.

## v325 · 27 December 2026 · Smaller bottom navigation icons

History, Training, Axo and Social now measure 18 px high and the Exercises dumbbell measures 17 px. The painted heights include each theme's stroke thickness. Shapes retain their proportions, shared line weight and centre alignment. Tab labels, tap targets and header controls are unchanged.

Source tag v325. Core, worker and manual use 20261227-tab-size-2 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, APIs, storage and queues are unchanged. Web, UI, manual and four disposable Chrome suites passed. Tests cover both icon layers across 16 layouts, live swipe and cancellation, Axo and Social. A v324 upgrade restored a chat, preserved an active set and synced an offline edit. This checkpoint precedes private web publication. The operations guide records publication and backup verification. Physical iPhone acceptance is pending.

## v326 · 27 December 2026 · Exercise search and Profile controls

The Exercise Library offers Create exercise only when a typed search returns no matches in the loaded library. The search text still prefills the form. The workout picker is unchanged. Profile uses a shaded Back circle and a shared Edit and Settings pill, retaining optional Help and the editing controls.

Source tag v326. Core, manual and worker use 20261227-profile-search-1 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, APIs, storage and queues are unchanged. Web, UI, manual, exercise library layout, exercise choices, stationary toolbar, live swipe and workout sheet/profile checks passed. The v325 upgrade restored a chat, retained an active set and synced a queued edit. Supplemental Axo foreground, element help, manual help and disciplines tests timed out at the same older controls on v325 and this version before reaching creation. This checkpoint precedes private publication. The operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v327 · 27 December 2026 · Subscription previews

Settings → Plans & subscriptions lists Stats Pro, Social Pro and Axo Pro as Coming soon. Analytics, Social Activity and the Axo landing page open the corresponding preview. Axo Quick Help identifies the local rule-based guide. This release offers plan information. Purchases, prices and paid destinations are pending.

Source tag v327. Core, worker and manual use `20261227-subscription-cards-2`. Optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6, APIs and saved data remain compatible. Web, UI, manual, Settings, Axo, Social and subscription checks passed. Disposable billing fixtures exercised independent plan states. The synthetic v326 upgrade retained a conversation, an active set and an offline edit through sync. Two supplemental Analytics checks fail identically on v326 and this checkpoint (widget sizing and a geometry selector). This entry precedes private publication. The operations guide records deployment and backup verification.

## v328 · 27 December 2026 · Profile toolbar alignment

Profile shares the main tabs’ vertical toolbar spacing. On portrait phones, Back, Edit and Settings sit 12 px lower and align with Social. Button sizes, navigation and scrolling behaviour are unchanged.

Source tag v328. Core, manual and worker use 20261227-profile-align-1 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, APIs, storage and queues are unchanged. Web, UI, manual, toolbar, workout sheet/Profile and Social swipe checks passed. The toolbar test compares all three controls with Social across 16 layouts. A v327 upgrade restored a conversation, retained an active set and synced an offline edit. This checkpoint precedes private publication. The operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v329 · 27 December 2026 · Centred workout buttons

The Start Workout widget centres the button stack within the full card. Start or Resume Workout stays centred when templates are turned off. Button sizes and the gap between actions are unchanged.

Source tag v329. Core, manual and worker use 20261227-center-start-1 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, APIs, saved data and queues are unchanged. Web, UI, manual, widget sizing, Start Workout, stationary toolbar and workout sheet/Profile checks passed. The new regression test measures both axes across four viewport sizes and two text sizes with templates on and off. A v328 upgrade restored a conversation, preserved an active set and synced an offline edit. This checkpoint precedes private publication. The operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v330 · 27 December 2026 · Resume workout bar

Removed the dumbbell badge from the docked Resume workout bar. The title starts at the leading inset. The timer, chevron, floating pill and Exercises tab are unchanged.

Source tag v330. Core, manual and worker use 20261227-resume-label-1 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, APIs, storage and queues are unchanged. Web, UI, manual, Resume layout and Start Workout checks passed, including three widths, offline resume and keyboard activation. A v329 upgrade retained an active set, restored a chat and synced a queued edit. This checkpoint precedes private publication. The operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v331 · 27 December 2026 · RIR column for active workouts

Rep-based sets show a separate RIR cell immediately after Reps when RIR is enabled. Tap the dash to record a rating or tap a saved value to edit it. Existing RPE and target values keep their labels. Timed exercises and RIR-disabled layouts retain their previous presentation.

Source tag v331. Core, manual and worker use 20261227-rir-column-3, optional viewer 20261219-shared-periods-viewer-1. The existing effort fields and save flow remain compatible with web schema 8 and native schema 6. Web, UI, manual, keypad, compact-menu and workout-control tests passed. Coverage includes eight viewport/theme combinations, all six measurement types, an offline zero RIR save, and hiding the column without losing the saved rating. A disposable v330 upgrade preserved a conversation, an active set and a queued edit through sync. This checkpoint precedes private web publication. See the operations guide for observed deployment and backup verification.

## v332 · 27 December 2026 · One keypad for set effort

The RIR cell beside Reps, saved logged ratings and target badges open the workout keypad directly. The old effort sheet and its submit handler are retired. Blank RIR cells start in RiR, existing ratings retain their scale, and Done returns to the set. The set-options and numeric-keypad paths retain their original return behavior.

Source tag v332. Core, manual and worker use 20261227-effort-keypad-1 with optional viewer 20261219-shared-periods-viewer-1. The same effort fields support web schema 8 and native schema 6. Web, UI, manual, workout controls, keypad, compact menus and effort-entry browser checks passed. Disposable coverage includes templates, logged and target separation, zero, half steps, custom values, Unsure, Clear, scale switching and offline saves. A v331 upgrade retained the active set, conversation and queued edit through sync. The operations guide records web publication and backup verification separately. Physical iPhone acceptance is pending.

## v333 · 27 December 2026 · Compact Intelligent Axo row and Pro guide

Tap anywhere on the two-line Intelligent Axo row to explore Axo Pro. “Which Pro plan fits me?” explains the three plans by goal in the details or in Quick Help. The composer sits 12 px above the slim Resume workout bar or floating pill. At 390 px wide, the row measured 52 px tall and the gap above the slim bar fell from 44 px to 12 px.

Source tag v333. Core, worker and manual use 20261227-axo-pro-row-3 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, APIs and offline queues remain compatible. Web, UI, manual, Axo chat, subscription, keyboard and Resume layout checks passed. A disposable upgrade from v332 retained a conversation, active set and queued edit through sync. The separate historical Training help-dialogue test expects a retired header control and also timed out on v331. This checkpoint precedes private publication. The operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v334 · 27 December 2026 · Select and delete Axo conversations

Hold a conversation for half a second or choose Select chats in its menu. Tap rows to select or deselect them, including across search results and pinned groups. The header shows the selected count. Confirm Delete to remove those IDs in one local write. Cancelling leaves the chats in place.

Source tag v334. Core, worker and manual use 20261227-chat-selection-3 with optional viewer 20261219-shared-periods-viewer-1. The existing profile-local conversation format, web schema 8, native schema 6 and workout sync stay compatible. Web, UI, manual, Axo chat, keyboard and touch-selection checks passed. Tests cover scrolling, cancellation, filtered selection, drafts, offline reload, write failure and retry, stale tabs and deleting the last conversation. A disposable v333 upgrade retained a chat, an active set and a queued edit through sync. This checkpoint precedes private publication. The operations guide records release and backup verification. Physical iPhone acceptance is pending.

## v335 · 27 December 2026 · Align the Conversations header

The Conversations header uses the same height, portrait padding and safe-area placement as the main toolbar. The back arrow, title and new-chat bubble align with Settings. Selection controls occupy the same row.

Source tag v335. Core, worker and manual use 20261227-header-align-1 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8 and native schema 6 remain compatible. Web, UI, manual, chat and touch-selection checks passed. Browser geometry covered four portrait, landscape and desktop sizes, including a simulated 47px top inset. A disposable upgrade from v334 retained a conversation, active set and queued edit through sync. A legacy main-header test still expects Training’s former Edit label and failed identically on v334. This checkpoint precedes web publication. See the operations guide for deployment and backup verification. Physical iPhone acceptance is pending.

## v336 · 27 December 2026 · Other people’s workouts in Activity

Social → Activity excludes workouts authored by the current social profile. Workouts shared by friends and members of visible joined groups appear once per author and workout. Open History → workout options → Workout post & audience to review your own shared post.

Source tag v336. Core, manual and worker use 20261227-others-activity-2 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, sharing audiences, APIs, stored records and offline queues remain compatible. Web, UI, manual, Activity model, sharing, Friends, catch-up and offline browser checks passed. Tests cover matching session IDs across authors, group copies, older seen posts and new-post counts. A disposable v335 upgrade retained a conversation, active set and queued edit through sync. This checkpoint precedes private publication. The operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v337 · 27 December 2026 · Exercise About card spacing

Adjacent cards on the exercise viewer’s About tab now use the same 12 px gap as the preview and The movement. The shared panel margin had doubled the gap between text cards.

Source tag v337. Core, manual and worker use 20261227-about-spacing-1 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, APIs, data and queues remain compatible. Web, UI, manual and mapping workspace browser checks passed, including direct measurements at widths of 320, 390 and 430 px. A disposable v336 upgrade retained a conversation, active set and queued edit through sync. This checkpoint precedes private publication. See the operations guide for deployment and backup verification. Physical iPhone verification is pending.

## v338 · 27 December 2026 · Shared workout viewer

Activity and Groups open shared workouts in a read-only History-style sheet with the workout title, author, date, duration, volume, working-set count and exercise result tables. Shared records appear beside their corresponding sets. Comment opens the audience conversation. The viewer reads the permitted post snapshot.

Source tag v338. Core, worker and manual use 20261227-shared-viewer-2 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, the snapshot format and offline queues remain compatible. Web, UI, manual, Activity, Friends, older-feed navigation and History viewer checks passed. A v337 upgrade retained a conversation, active set and queued edit through sync. The historical Groups browser test expects a retired landing page and also fails on v337. This checkpoint precedes publication. The operations guide records deployment and backup verification. Physical iPhone verification is pending.

## v339 · 27 December 2026 · Live training partner workout sheet

View in Friends opens a full-height, read-only training partner workout sheet with elapsed time, exercise names and live set progress. The demo shows its shared reps for each set. Connected partners see the progress counts allowed by the existing reciprocal sharing contract.

Source tag v339. Core, worker and manual use 20261227-partner-sheet-1 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, account access and queues remain compatible. Web, UI, manual, demo and connected partner browser checks passed. A disposable upgrade from v338 preserved an active workout, a conversation and a queued edit through sync. This checkpoint precedes private publication. The operations guide records deployment and backup verification. Physical iPhone verification is pending.

## v340 · 27 December 2026 · Compact Friends and Inbox contacts

Friends and New message share single-action contact rows with letter headings and training indicators. Tap a friend to view their profile, or tap a recipient to open their conversation. Message on a friend’s profile opens the same thread. The alphabet rail appears for 24 or more matching contacts spanning multiple letters where screen height permits.

Source tag v340. Core, manual and worker use 20261227-contacts-2 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, accounts and queue formats remain compatible. Web, manual, UI, Friends directory, profile, Messages navigation and chat keyboard checks passed. A v339 upgrade retained an active set, conversation and queued edit through sync. This checkpoint precedes web publication. See the operations guide for deployment and backup verification. Physical iPhone verification is pending.

## v341 · 27 December 2026 · Read-only active workout layout

View in Working out now uses the active editor’s date, exercise headings, numbered set grid and elapsed timer. Completion marks and shared values are static. Connected partners see the aggregate progress that the existing contract permits. A partly complete exercise never infers which set was checked.

Source tag v341. Core, worker and manual use 20261227-live-layout-2 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6, sharing permissions and queues remain compatible. Web, UI, manual, demo partner and two-account live progress checks passed. A v340 upgrade retained an active set, conversation and queued edit through sync. This checkpoint precedes web publication. The operations guide records deployment and backup verification. Physical iPhone verification is pending.

## v342 · 27 December 2026 · Live partner set values

Mutually selected training partners can read the active workout’s actual set type, previous performance, load, reps, recorded effort and completion. The partner viewer and personal editor use the same measurement-specific column headings and set grid. The demo includes a weighted exercise and fictional previous sets.

Source tag v342. Core, worker and manual use 20261227-partner-values-1 with optional viewer 20261219-shared-periods-viewer-1. The presence response adds set details to the existing reciprocal partner view and retains the counts used by older clients. Web schema 8, native schema 6 and offline queues remain compatible. Validation covers web/UI gates, two-account live updates, access revocation, previous-set lookup, demo rendering and a disposable v341 upgrade. This checkpoint precedes deployment. The operating guide records service and web publication, verification and backups. Physical iPhone verification is pending.

## v343 · 27 December 2026 · Axo Pro above the chat field

Axo Pro is attached to the top of the Quick Help welcome composer. The full-width row opens plan details or the entitled feature and reads “Ask about workouts, technique, and exercise science.” Plan details show current availability.

Source tag v343. Core, worker and manual use 20261227-axo-dock-2 with optional viewer 20261219-shared-periods-viewer-1. The change preserves web schema 8, native schema 6, account interfaces and offline queues. Checks cover mobile widths, composer adjacency, Resume workout, keyboard behaviour, subscriptions and draft preservation. A disposable v342 upgrade retained a conversation, active set and queued edit through sync. This checkpoint precedes private publication. The operating guide records deployment and backup verification. Physical iPhone verification is pending.

## v344 · 27 December 2026 · Linked weekly plan templates and expanded day cards

Saving a downloaded weekly plan adds its day templates to My Templates. The Training week widget opens to Large height, and Templates uses the same weekday strip and workout preview for each plan, expanded on its first scheduled day. Deleting library templates lists affected plans and removes the placements on confirmation. Older preset plans offer Add day templates to My Templates. Completed session snapshots are retained.

Source tag v344. Core, manual and worker use 20261227-linked-week-3 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6 and the existing mutation format remain compatible. Disposable checks covered pack preparation, connected sharing, editing, cancellation and confirmed deletion, legacy conversion, offline sync, history, Large widget sizing and the upgrade from live v342. This checkpoint precedes publication. The operations guide records deployment and backup verification. Physical iPhone verification is pending.

## v345 · 27 December 2026 · Weekly workouts sized to their content

Training and Templates expand the selected day to show every exercise in each scheduled workout. Each session has a full-width title and a Start workout button below its exercises. The preview groups consecutive sets with matching targets and distinguishes warm-up sets. Rest days and short sessions take only the space they need.

Source tag v345. Core, worker and manual use 20261227-content-week-2. Optional viewer 20261219-shared-periods-viewer-1, web schema 8 and native schema 6 remain compatible. Disposable checks covered narrow layouts, enlarged text, a 40-exercise day, multiple sessions, varied targets, keyboard access, reduced motion, offline start and upgrading from v344 with queued changes. Web, UI, dashboard size and linked-template checks passed. A separate legacy focus-dashboard script timed out in the preset manager on both v344 and this revision. The operating guide records publication and backup verification after this source checkpoint. Physical iPhone verification is pending.

## v346 · 27 December 2026 · Gold Axo Pro label

The compact Axo Pro row above the Quick Help composer has a four-point sparkle and a matching gold title and chevron. Dark mode uses champagne and light mode uses deep gold. Typewriter uses its monochrome text colour.

Source tag v346. Core, worker and manual use 20261227-axo-gold-2 with optional viewer 20261219-shared-periods-viewer-1. Web schema 8, native schema 6 and queued changes remain compatible. Validation covered web and UI gates, narrow layouts, twenty theme settings, keyboard activation, subscription states and a disposable upgrade from v345. The operating guide records publication and backup verification after this source checkpoint. Physical iPhone verification is pending.

## v347 · 27 December 2026 · Axo metric help

Axo’s landing prompt, typed questions and contextual metric guides share 61 authored topics, four browse paths and three walkthroughs. Definitions, locations, logging steps, eligibility and missing results use local deterministic routes. Contextual questions keep the originating screen open. A content-only Mac mini publication can replace the bundled fallback on compatible web clients after complete validation.

Source tag v347. Core, manual and worker use 20261227-axo-metrics-2. The optional viewer remains 20261219-shared-periods-viewer-1. Help contract 1 begins with edition 1. Web schema 8, native schema 6 and workout API/queues remain compatible. Validation included web/UI gates, all 61 topic routes, dialogue branches, offline reload, manifest compatibility, rejected payloads, publication retries, immutable editions, manual reading, existing training chat and a synthetic v346 upgrade with an active set, saved conversation and queued edit. An older artwork-dialogue regression times out looking for a former Training header Help button on both v346 and this revision. Contextual Help passed via the current Settings entry point. This checkpoint precedes publication. The operations guide records observed web deployment and backup verification. Physical iPhone verification is pending.

## v348 · 27 December 2026 · Axo writes replies in the conversation

Tapping a metric help option leaves the choice and earlier messages in the chat. Axo writes the new answer underneath and brings each line into view as it grows. Scrolling up pauses automatic scrolling for that reply. With Reduce Motion enabled the full reply appears immediately. The same behavior is available in contextual metric Help. Saved Axo chats reopen with completed replies, including when the user left mid-sentence.

Source tag v348. Core, worker and manual use 20261227-axo-replies-1, with optional viewer 20261219-shared-periods-viewer-1 and metric help contract 1, edition 1. The existing chat record can store the text shown for each help turn. Older saved routes remain readable. Web schema 8, native schema 6 and queued workout edits remain compatible. The web and UI gates, manual checks and disposable Chrome tests passed, including partial text in both help views, automatic scrolling on a 320-pixel viewport, scrollback, keyboard use, reduced motion and offline reopening. A v347 upgrade retained an existing guide, a training conversation, an active set and a queued edit through sync. The operations guide records deployment and backup verification after this source checkpoint. Physical iPhone acceptance is pending.

## v349 · 27 December 2026 · Train together

Social → Friends → Working out now offers Join beside the live workout of a mutually selected partner. Choose shared exercises, keep existing logged sets and use the personal workout editor. Both participants can see the partner’s latest set, split or pair matching exercises again, and signal readiness. Jess’s demo accepts automatically and simulates its own sets. Connected partners explicitly accept the invitation. Leaving keeps both workout logs.

Source tag v349. Core, worker and manual use 20261227-train-together-5. The optional viewer is 20261219-shared-periods-viewer-1. The presence service adds temporary session coordination; web schema 8, native schema 6, existing clients and the workout mutation queue remain compatible. Validation covers a two-account join into an existing routine, consent, independent set logging, unpairing, readiness, revocation, mobile layouts, the local Jess demo and the offline upgrade from v348. The operating guide records publication, server verification and recovery copies. Physical iPhone acceptance is pending.

## v350 · 27 December 2026 · Axo’s suggested replies enter in sequence

Axo writes “What would you like help with?” and subsequent guide prompts in the same type as the conversation. The blue choices rise gently into place in reading order once the text is complete. A visible choice can be selected while later ones are arriving. Reduce Motion and reopened conversations show the complete choices immediately. Main Axo and contextual metric Help share the interaction.

Source tag v350. Core, manual and worker use 20261227-axo-choices-1. Optional viewer 20261219-shared-periods-viewer-1, help contract 1 edition 1, web schema 8 and native schema 6 remain compatible. The change uses the existing conversation records and question bank. The web and UI gates, motion and manual checks, Axo browser and keyboard tests passed. A disposable v349 upgrade retained saved conversations, an active set and a queued edit through recovery and sync. The operating guide records deployment and backup verification after this source checkpoint. Physical iPhone acceptance is pending.

## v351 · 27 December 2026 · Working out now count and partner entry

Social → Friends shows a small, muted count beside Working out now using the All friends count style. The count follows the people visible in each section. Open View beside a partner and choose Train together in their live workout. The viewer populates its controls before the first presence refresh so tapping the action works immediately.

Source tag v351. Core, manual and worker use 20261227-friends-count-2. The optional viewer is 20261219-shared-periods-viewer-1. Help contract 1 edition 1, web schema 8, native schema 6 and pending workout edits remain compatible. Validation covers the web suite, UI checks, friend profiles, Jess’s demo, two-account partner joining and an offline upgrade from v350 with a saved conversation, an active workout and a queued edit. The operations guide records publication and backup verification after this checkpoint. Physical iPhone verification is pending.

## v352 · 27 December 2026 · Training now

The Friends activity heading and its map now say Training now. The small live count and View → Train together flow are unchanged. The in-app manual uses the new label.

Source tag v352. Core, worker and manual use 20261227-training-now-1. Optional viewer 20261219-shared-periods-viewer-1, help edition 1, web schema 8 and native schema 6 remain compatible. Validation covers the web and UI gates, friend presence, profiles, demo partner joining and the v351 offline upgrade. The operations guide records observed deployment and backup verification. Physical iPhone verification is pending.

## v353 · 27 December 2026 · Neutral Axo reply choices

Axo’s guided replies, Back and All help topics use a shaded gray cell with the conversation text color. Pressing a choice deepens its shading. The chat and contextual metric guide share the styling.

Source tag v353. Core, manual and worker use 20261227-axo-gray-1. Optional viewer 20261219-shared-periods-viewer-1, help edition 1, web schema 8 and native schema 6 remain compatible. Validation covers web and UI checks, conversational help and offline upgrade from v352. The operations guide records publication and backup verification. Physical iPhone verification is pending.

## v355 · 28 December 2026 · Training layouts and setup guidance

Focused opens Today, History, Axo and Social with contextual exercise selection and essential set logging. Complete includes RIR, RPE, warm-up, drop and failure sets. Full control adds tempo, execution, programming, equipment setups and muscle tools. Experience suggests a layout and independent starting guide. Settings → General previews the controlled features. Setup uses grouped choices and a short Focused review. Existing profiles opt in, and saved workouts and layouts survive switching. Guidance uses the existing dashboard checklist or link.

Core, manual and worker use 20261228-training-layouts-2. Optional viewer 20261219-shared-periods-viewer-1 and help edition 1 continue. No API or database migration. Tested the web suite, UI contracts, 20 setup unit cases, responsive browser onboarding and Settings, contextual exercise picking, set menus, and the offline upgrade from the served v353 with an active workout and queued edit. The private operations guide records publication and backup verification. Web source follows main at v353. The separate PostgreSQL work owns v354. Native build and Apple distribution remain at their previous releases.

## v356 · 28 December 2026 · Weekly workouts on Today

Focused opens an expanded Training week in place of the standalone Start Workout button. Users without a plan can add one from the weekly library. Day cards start their scheduled workouts or resume the active one. Rest days link to the next scheduled day. The account banner owns the top safe-area inset above the page header. Core, manual and worker use 20261228-today-week-4. Optional viewer 20261219-shared-periods-viewer-1 and help edition 1 continue.

The disposable browser checks covered first setup, plan preview and addition, start, reload, resume, rest days, weekly controls, and link hit testing with a simulated phone inset. The web suite and UI gates passed. Recovery from v355 preserved an active session and queued edit through sync. Web schema 8 and native schema 6 remain compatible. The operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v357 · 29 December 2026 · Shared Training week card on Today

Focused Today uses the Training dashboard card renderer and the registered small Training week widget with its day expanded. New profiles see the weekday strip and weekly-plan chooser. The starting guide card is removed from Today. Today shows a Settings gear, History and Axo keep their page-specific actions, and Social retains Inbox, Profile and Settings. Standard Training dashboards retain their existing widget interactions.

Core, manual and worker use 20261229-shared-week-2. Optional viewer 20261219-shared-periods-viewer-1 and help edition 1 continue. Browser checks covered the shared card at phone width, all four headers, empty plan selection, starting from a selected day, resume after reload, the regular dashboard widget and a v356 offline upgrade with an active session and queued edit. Web schema 8 and native schema 6 remain compatible. The operations guide records publication and backup verification. Physical iPhone acceptance remains pending.

## v358 · 29 December 2026 · Shaded Settings gear on Today

Focused Today uses the shared toolbar button styling for its single Settings gear. It has a circular shaded background, the same theme foreground and icon size as Social, and a 44-pixel tap target. The phone-width browser test compares the computed foreground, shade, dimensions and icon size on Today and Social. A v357 offline upgrade retained the active session and queued edit through sync.

Core, manual and worker use 20261229-today-gear-1. Optional viewer 20261219-shared-periods-viewer-1, help edition 1, web schema 8 and native schema 6 continue. The operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v359 · 29 December 2026 · Bottom Resume control on Today

An active workout shows the selected floating pill or slim bottom bar on Focused Today, including when the expanded Training week card also offers Resume workout. Both controls use the existing active-session action. Core, manual and worker use 20261229-today-resume-1. Optional viewer 20261219-shared-periods-viewer-1 and help edition 1 continue. Web schema 8, native schema 6 and saved preferences remain compatible.

Validation covers the web and UI checks, tapping both bottom layouts and the day-card action after reload, and upgrading from v358 with an active session and queued offline edit. The operations guide records actual deployment and backup verification. Physical iPhone acceptance is pending.

## v360 · 29 December 2026 · RIR keypad action row

The logged RIR keypad places Unsure to the left of Clear in content-sized buttons. Target RIR keeps Clear alone. Tempo and Execution remain available from the number keypad and set options. Core, manual and worker use 20261229-rir-actions-1. Optional viewer 20261219-shared-periods-viewer-1 and help edition 1 continue.

Validation covers the shared web and UI checks, phone and landscape keypad geometry, logged and target effort, advanced controls, and a synthetic offline upgrade from v359. Web schema 8, native schema 6 and saved ratings remain compatible. The operations guide records publication and backup verification. Physical iPhone acceptance is pending.

## v361 · 29 December 2026 · Weekly plan library on Training week

On Today and Training, the widget’s ellipsis opens the weekly plan library as a bottom sheet. Choosing a saved plan updates the widget for the active preset and returns to the dashboard. Automatic follows the first pinned or available plan. Explore adds and selects a catalogue week. Social Activity omits the Social Pro offer. Subscription settings and active Social features retain their existing access.

Core, worker and manual use `20261229-widget-week-library-2`. The optional viewer uses `20261219-shared-periods-viewer-1`. Web schema 8, native schema 6 and existing widget preferences remain compatible. The web and UI gates and disposable Chrome suites covered Today, preset switching, offline plan selection, the library, subscriptions and the Activity feed. A v360 upgrade retained an active workout and synced its queued edit. This source checkpoint precedes publication. The owner operations guide records the deployed revision and backup verification.

## v362 · 29 December 2026 · Edit Exercise layout and navigation

Edit Exercise returns to the originating page with a choice to keep editing or discard changes. A read-only Aliases disclosure sits below Name. Body Region pairs with Movement and Track with Equipment. The fields stack when space is tight. The mapping row opens review and retains the draft. New Exercise shares the paired fields.

Core, manual and worker use `20261229-exercise-editor-2`, optional viewer `20261219-shared-periods-viewer-1`. Web schema 8 and native schema 6 stay compatible. Web and UI checks, classification and discipline tests, Chrome library, editor, equipment and mapping tests passed. A disposable v361 upgrade retained an active session and synced a queued edit. Source checkpoint before web publication. See the owner operations guide for publication and backup evidence. Physical device acceptance pending.

## v363 · 29 December 2026 · Training title dropdown

Tapping the large or pinned Training title opens a compact dropdown beneath it. The current view has a checkmark. Tap a row to switch, drag a handle to reorder, or tap outside to dismiss. Escape restores focus to the title.

Core, manual and worker use `20261229-training-dropdown-1`. Optional viewer `20261219-shared-periods-viewer-1`, web schema 8 and native schema 6 remain compatible. The web and UI gates, phone-width dropdown checks and widget drag suite passed. A disposable v362 upgrade retained an active workout and synced a queued edit. Four older browser suites reproduced their v362 failures in the weekly review shortcut, dashboard widget reordering, tab swiping and dashboard edit reset. This source checkpoint precedes publication. The owner operations guide records the deployed revision and backup verification. Physical iPhone acceptance is pending.

## v364 · 29 December 2026 · Shared action hierarchy

Primary actions use a subdued theme accent and high-contrast text. Secondary actions use neutral surfaces. Training highlights a single open scheduled start, the generic Start shortcut on an empty day, or Resume during an active workout. The matching week card shows progress when the dashboard has a Resume shortcut and provides Resume itself on Today or when used alone. The timer remains available. Shared controls, planner forms, setup, library actions, Axo and theme previews use the same hierarchy. See the action hierarchy in ui/README.md.

Core, worker and manual use `20261229-action-hierarchy-5`. Optional viewer `20261219-shared-periods-viewer-1`, web schema 8, native schema 6 and existing preferences remain compatible. Validation includes the web and UI gates, theme contrast, disposable browser checks and a v363 upgrade with an active workout and offline edit. This tag records source before publication. The operations guide records deployment and backup verification.

## v365 · 29 December 2026 · Training and Exercises title menus

Both title menus dim the page and unfold downward from the chevron on the large or pinned title. The current view has a checkmark. Training view order follows Settings → Navigation & layout, and the dropdown shows only view choices. Reduce Motion opens the menu immediately.

Core, worker and manual use `20261229-title-unfold-1`. Optional viewer `20261219-shared-periods-viewer-1`, web schema 8, native schema 6 and stored view order remain compatible. The web and UI gates, widget hold test and both title menus passed, including animation geometry, background shade, dismissal, focus, offline switching and reduced motion. A disposable v364 upgrade retained an active session and synced a queued offline edit. Three broader browser tests also failed on v364 at the Exercises filter Done button, a dashboard widget reorder handle and a tab swipe. This source checkpoint precedes publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v366 · 29 December 2026 · Consistent exercise controls

Name and the four native selectors share a height. The Name chevron opens the alias menu, currently empty. Training disciplines shows the current selections on a separate line. Save Exercise stays visible while the form scrolls. Muscle mapping from Edit Exercise stays on one exercise and returns to the draft. The mapping workspace retains its previous and next actions.

Core, manual and worker use `20261229-exercise-controls-2`. Optional viewer `20261219-shared-periods-viewer-1`, web schema 8 and native schema 6 remain compatible. Web, UI, classification, discipline and disposable Chrome checks passed, including paired field geometry, a synthetic alias, pinned Save, draft return and workspace navigation. A v365 upgrade retained an active session and synced a queued edit. This checkpoint precedes publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v367 · 29 December 2026 · Update App in Data & sync

Settings → Data & sync offers Update App beside Sync Now. The manual updater shows its progress and any retry instructions inside the sheet. About & support shares the same control. A failed check or incomplete download keeps the current workout open and permits another attempt.

Core, worker and manual use `20261229-data-update-2`. The optional viewer remains `20261219-shared-periods-viewer-1`, with web schema 8 and native schema 6. Disposable browser tests cover a failed check, interrupted download and successful retry with an active workout and pending edit, plus an offline upgrade from v366. The native source reports its installation channel. The operations guide records web publication and backup verification separately.

## v368 · 29 December 2026 · Bright title and downward menu reveal

The Training and Exercises menus keep the active title and chevron at their original colours over the shaded page. A 360 ms reveal exposes the rows from top to bottom at their final width and text size. Large and pinned titles share the behaviour. Reduce Motion shows the complete menu immediately.

Core, worker and manual use `20261229-title-reveal-1`. Optional viewer `20261219-shared-periods-viewer-1`, web schema 8, native schema 6 and saved preferences remain compatible. The web and UI gates passed. Real-tap browser tests sampled successive paints, compared title and chevron pixels, switched views offline and checked focus, dismissal and reduced motion. Data settings passed. A v367 upgrade recovered the active workout and synced a queued edit. An older compact-menu test timed out at the Tempo keypad selector on both the initial candidate and v366. This checkpoint precedes publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v369 · 29 December 2026 · Restore earlier button styling

Reapplied the pre-v364 button colors and visual emphasis on top of v368. Training uses the selected accent for Start or Resume and a tinted Choose a Template. Restored the corresponding planner, library, help, Axo, setup and preview treatments. Kept active-session handling, the weekly plan picker, updated exercise controls, title dropdowns and the Data & sync retry.

Core, manual and worker use `20261229-restore-buttons-1`. Optional viewer `20261219-shared-periods-viewer-1`, web schema 8, native schema 6 and preferences remain compatible. The web and UI gates, theme gallery, dashboard button states, title menus and Data & sync retry passed. A disposable offline upgrade from v368 preserved an active workout and synced a queued edit. This checkpoint precedes web publication. The operations guide records deployment and backup verification.

## v370 · 29 December 2026 · Full-width Activity workouts

Social Activity presents each completed workout as a feed-width band with an inset header, stats and actions. The exercise overview opens first. An attached photo occupies the second page. Each page sets its own height. Posts without photos omit paging controls.

Core, manual and worker use `20261229-activity-bands-2`. Optional viewer `20261219-shared-periods-viewer-1`, web schema 8, native schema 6 and stored post formats stay compatible. Web and UI gates, touch swipes, responsive photo-free geometry, eight theme/width layouts, sharing, reactions, details and offline persistence passed. A disposable v369 upgrade preserved an active session and synced a queued edit. This source checkpoint precedes publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v371 · 29 December 2026 · Darker Activity post bands

Social Activity uses a darker edge-to-edge background for workout posts. In Graphite dark the post is near-black against the grey page. Light mode uses a lighter tint. Web and UI gates passed. Activity tests measured darker post backgrounds, square corners and primary text contrast of at least 4.5:1 across eight responsive light/dark layouts. A disposable v370 upgrade retained an active workout and synced its queued edit.

Core, manual and worker use `20261229-darker-activity-1`. Optional viewer `20261219-shared-periods-viewer-1`, web schema 8 and native schema 6 remain compatible. This checkpoint precedes publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v372 · 29 December 2026 · Activity post surfaces and spacing

Full-width Activity posts use the shared History card surface and rounded corners. Dashboard widget spacing separates posts. The stats row uses neutral icons with no divider below it. Tap the exercise overview to open workout details. Longer lists retain the extra exercise count. Attached photos remain on the second page.

Core, worker and manual use `20261229-activity-surface-1`. Optional viewer `20261219-shared-periods-viewer-1`, web schema 8 and native schema 6 stay compatible. The web and UI gates and disposable Activity suite passed, including eight light/dark layouts, shared surface and spacing comparisons, overview navigation, actual touch swipes and offline use. A v371 upgrade retained an active workout and synced a queued edit. This checkpoint precedes publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v373 · 29 December 2026 · Axo conversations and app-task guidance

Conversation options use grouped icon rows and themed confirmation controls. The active-workout welcome shows Help me use the app. The help menu opens with four choices. Help edition 2 adds ten app tasks and a first-workout walkthrough. Typed questions and taps use the same offline answers, locations, follow-ups and manual entries.

Core, worker and manual use `20261229-axo-app-help-3`. Viewer `20261219-shared-periods-viewer-1`, web schema 8, native schema 6, chat storage and help contract 1 remain compatible. Web, UI and Axo browser checks covered selection, confirmation, drafts, topic ambiguity, follow-ups, scrolling and offline answers. A disposable v372 upgrade retained the active workout, saved chat and queued edit through sync. This source checkpoint precedes web publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v374 · 29 December 2026 · Exercise initials in Activity

Workout posts show the exercise name’s first one or two initials in a contrasting 36-pixel circle to the left of the set count and name. Equipment labels in parentheses are omitted. The badge is decorative for screen readers.

Core, worker and manual use `20261229-exercise-initials-1`. Optional viewer `20261219-shared-periods-viewer-1`, help edition 2, web schema 8 and native schema 6 remain compatible. Web and UI gates, Activity and Friends directory browser tests passed, including badge placement, shape, shared workout navigation and offline use. A disposable upgrade from v373 retained an active session and synced a queued edit. This checkpoint precedes publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v375 · 29 December 2026 · Group feed posts

Group posts use the full feed width, History surface and widget spacing. Group workouts show the shared stats, exercise initials and optional photo pager. Tap the exercise overview or title for the shared sets. Polls, conversations, milestones, reactions and group replies retain their group context.

Core, worker and manual `20261229-group-feed-bands-1`. Optional viewer `20261219-shared-periods-viewer-1`. Web schema 8 and native schema 6 are compatible. Disposable browser checks covered group overview, photo navigation, comments, layout and offline Activity. A v374 upgrade retained the active workout and synced a queued edit. Source checkpoint precedes private web publication. See the owner operations guide for the observed deployment and backup checks. Physical iPhone acceptance is pending.

## v376 · 29 December 2026 · Offline exercise identity

Exercise catalogue edition 1 links 348 supplied IDs to 124 families and 33 equipment entries. The app recognises verified historical names while guarding against repurposed records. Local display preferences stay separate from exercise names, personal edits and snapshots. Existing exercise names, Strong rules and collections are unchanged. No alias content ships yet.

Native SQLite schema 7 installs reference data on new and existing profiles. It preserves explicit movement clears and restores omitted defaults for verified pristine records. A clean round trip returned 326 suggested movements and 531 basic muscle roles, preserving ten native advanced mappings. Ambiguous v6 nulls stay explicit.

Web and UI checks, all 28 native tests and seven browser suites passed, including a disposable v375 upgrade with an active workout and queued edit replay. The full migration gate passed with 57 registered JavaScript failures and one optional Python skip. Core, manual and worker use `20261229-exercise-identity-3`. Optional viewer `20261219-shared-periods-viewer-1`, web schema 8 and the sync API are unchanged. This source checkpoint precedes publication. See the owner operations guide for web verification and the static backup. Native changes are source only. No phone installation or Apple upload.

## v377 · 29 December 2026 · Equipment-specific exercise catalogue

Edition 2 keeps all 348 earlier IDs, adds equipment qualifiers to 66 names and introduces eight variants for a total of 356. The six built-in collections omit Bodybuilding. Saved classifications, training goals, custom names, historical snapshots and sync queues retain their meaning. Prior labels verify defaults on compatible IDs. A bare Romanian Deadlift and eleven other ambiguous Strong names need review unless a saved choice applies.

The cached web library can show the eight variants on the previous service without a bulk write. Server-side seeding and the revised Python matcher are separate source changes. Native SQLite installs missing additions within the existing schema 7 reference upgrade. Web schema 8 and the sync API remain compatible. Core, worker and manual use `20261229-exercise-catalogue-2`. Optional viewer `20261219-shared-periods-viewer-1` is unchanged.

Web and UI checks, nine Chrome suites, 31 native tests and the full regression gate passed with 56 registered JavaScript failures and one optional Python skip. Disposable tests covered a v376 upgrade with an active workout and queued edit, two clients, legacy Strong review and a first offline edit. No source IDs were merged. This checkpoint precedes publication. See the owner operations guide for actual static backup and deployment results. No phone installation or Apple distribution.

## v378 · 29 December 2026 · On-device guide search in Axo

Axo can match paraphrased questions to the written guide using a lazily loaded MiniLM encoder and a local index of 416 phrases across 71 topics. The model, browser runtime and index ship under /axo-search/minilm-v1/. A service worker caches the files on demand independently of the core shell. The guide uses its existing answers, links and topic choices. Exact matches and quick-help prompts keep their existing routes.

Core, worker and manual use `20261229-axo-local-search-3`. Optional viewer `20261219-shared-periods-viewer-1`. Web schema 8, native schema 7 and existing data contracts are compatible. Disposable Chrome checks exercised first search, local-only requests, a cold offline reload, an unsupported question, established guide paths and a v377 upgrade with a queued edit. Source checkpoint precedes private web publication. See the owner operations guide for observed backup and deployment verification. Physical iPhone acceptance is pending.

## v379 · 29 December 2026 · Exercise guidance and setup checks

All 356 built-in exercises have descriptions and 355 have a suggested movement. Guidance 3.1.0 adds 14 editable proposals across six Olympic lifts and eight equipment variants. The review shows setup checks for 53 earlier cautions and distinguishes the evidence for each saved layer. Four entries remain open. Earlier proposals, saved reviews, explicit clears, queued edits and exercise IDs are preserved.

Core, worker and manual use `20261229-exercise-guidance-2`. Optional viewer `20261219-shared-periods-viewer-1`. Web schema 8 and native schema 7 are unchanged. The private service requires the additive 3.1.0 reference validator and four new movement keys before web publication. Its existing seeding, import and time integration stay in place.

The web and UI gates, nine browser suites, 32 native storage tests and a disposable service rehearsal passed, including offline review, reconnect, evidence lookup and upgrade from v378. The full gate met its existing baseline with 55 known JavaScript failures and one Python skip. Source checkpoint precedes publication. See the owner operations guide for the verified release and backups. No device installation or Apple upload.

## v380 · 29 December 2026 · Local English voice dictation in Axo

Axo's microphone loads Whisper Tiny English on demand and transcribes up to 30 seconds into the editable draft. The web app caches its own encoder, decoder and shared local runtime. The prepared native assets include the same pack and the platform permission declarations are in source. The existing service needs the same-origin microphone policy before publishing the web component.

Core, manual and worker use `20261229-axo-dictation-1`. Optional viewer `20261219-shared-periods-viewer-1`, web schema 8 and native schema 7 remain compatible. The web and UI gates, 32 native tests, prepared native asset comparison, synthetic microphone recognition online and offline, permission denial, semantic guide routing and v379 upgrade with queued edit replay passed. This source checkpoint precedes private web deployment. See owner operations for the observed release and service backups. Physical iPhone microphone acceptance and native device installation are pending.

## v381 · 29 December 2026 · On-device Axo guidance by question type

The guide covers 80 topics with written definitions, locations, instructions and troubleshooting. The local MiniLM index routes 777 phrases to specific answers. Getting-started questions open a workout explanation or a six-step tour. Related topics, targeted clarification questions and manual search help readers continue. The v2 help channel pairs each catalogue edition with its own search index. Older shells retain their v1 channel and model pack.

Core, worker and manual use `20261229-guide-catalogue-3`; the optional viewer uses `20261219-shared-periods-viewer-1`. Web schema 8 and native schema 7 remain compatible. The web and UI gates, 16 held-out questions, end-to-end workout tour, contextual help, cold offline reload, native asset comparison and disposable v380 upgrade with queued edit replay passed. This checkpoint precedes web deployment. Owner operations records the observed release and backup verification. Physical iPhone acceptance remains pending.

## v382 · 29 December 2026 · Offline exercise aliases

Exercise identity edition 3 covers 356 exercises with 552 eligible display names, 1,674 search associations, 51 Strong source associations and all 66 earlier titles. The source ledger records reviewed terminology and 193 shared keys. The catalogue keeps equipment, unilateral variants and tracking distinct. This phase supplies data for later search, editor and importer integration. Existing importer rules, exercise names and user choices are unchanged.

Core, manual and worker use `20261229-exercise-aliases-1`. Optional viewer `20261219-shared-periods-viewer-1`. Web schema 8 and native schema 7 are unchanged. Web and UI checks, nine disposable browser suites and 33 native tests passed. Tests covered a v381 upgrade with queued edits and an active session, offline label persistence, a resumed Strong draft and an interrupted edition 2 SQLite upgrade with rollback, retry and complete package comparison. The broader suite met its baseline with 55 known JavaScript failures and one Python skip.

Source checkpoint precedes private web publication. The owner operations guide records observed publication and backup verification. No device installation or Apple upload.

## v383 · 29 December 2026 · Getting started from the Axo conversation

Axo recognises short getting-started questions and common spoken variations, including “Where to begin” after a weekly-plan reply. General questions immediately offer workout instructions or the first-workout tour. Requests that name a workout or another feature keep their specific guide routes.

Core, manual and worker use `20261229-axo-getting-started-1`. The optional viewer uses `20261219-shared-periods-viewer-1`. Guide edition 3, the index, web schema 8 and native schema 7 remain compatible. The web gate, UI checks, 19 guide questions, saved-plan conversation with a cold model offline, workout tour, contextual help, local semantic search and main Axo workout flow passed. A disposable v382 upgrade preserved a conversation, an active workout and a queued edit through replay. Two additional browser checks reproduced their v382 timeouts on the Training screen-help launcher and the Goblet Squat autocomplete suggestion.

This checkpoint precedes private web deployment. See the owner operations guide for the verified backup and publication. Physical iPhone acceptance is pending.

## v384 · 29 December 2026 · Exercise alias search and personal names

Search recognises current and earlier exercise names, public aliases and abbreviations across the library, exercise pickers, collections, mapping and Axo. An approved choice under Name stays on this device for the active profile. The default title, exercise ID and saved history remain intact. Strong review offers eligible destinations and keeps ambiguous matches open for a decision. Choosing a suggestion leaves comparisons off.

Core, manual and worker use `20261229-exercise-lookup-5`. The optional viewer uses `20261229-exercise-names-viewer-1`. No schema or API change. Web schema 8, native schema 7 and exercise catalogue edition 3 remain compatible. The web and UI checks, 18 disposable browser suites and 34 native tests passed. A v383 upgrade preserved an active workout and replayed a queued edit. A rehearsal with the older service found all eight RDL variants and offered only the six synced destinations. The full suite met the existing baseline with 55 known JavaScript failures and one Python skip.

This checkpoint precedes private web publication. The owner operations guide records publication and backup verification. No physical installation or Apple upload.

## v385 · 29 December 2026 · Personal exercise collections

The plus in Exercise Collections opens a named draft with an empty list. Search the library by exercise or alias, select several items across filters and arrange them in a saved order. Personal cards sit above the six built-in collections. Renaming, removing members or deleting a collection leaves the library and history intact. Archived and unavailable links stay visible in Edit.

Core, manual and worker use `20261229-personal-collections-2`. The optional viewer remains `20261229-exercise-names-viewer-1`. Collections are local to each device profile. Web schema 8, the server API and outbox are unchanged. Native migration 008 upgrades schema 7 to 8 and adds ordered collections and membership. Device backups include collections. A collections-only restore copies new lists after preview and skips existing IDs and names. First transfer into an empty native profile preserves the original collection IDs.

The web and UI gates, nine disposable browser suites and 39 native tests passed. The v384 web upgrade preserved an active session and replayed a queued edit. The new flow passed at 320 and 390 pixels, including offline reload, archive recovery and backup restore. Native tests covered interrupted migration, retry, stale edits and rollback. The full suite met its baseline with 55 existing JavaScript failures and one Python skip.

This checkpoint precedes private web publication. The owner operations guide records publication and backup verification. No installed profile was migrated and no physical device or Apple distribution was updated.

### Phase 8 validation of v385 · 29 December 2026

The private web app was verified on v385, core, manual and worker `20261229-personal-collections-2` and optional viewer `20261229-exercise-names-viewer-1`. Both serving routes matched 187 cached assets. All eight backed-up web files matched v384. The subsequent v386 release has its own entry below. This checkpoint adds validation and documentation only. No new runtime was published, no installed database was migrated and no physical device or Apple release was changed.

The [recovery rehearsal](CONTRIBUTING.md#exercise-upgrade-and-recovery-tests) upgraded v375, loaded v384 behaviour under a fresh test ID and returned to current behaviour under another fresh ID. The active workout, original names, ordered collection, personal label and both queued writes survived. Two offline clients exercised both conflict choices and a lost completion reply. The retry left one completed set. A compatible reader reopened the native schema 8 copy. Earlier readers refused it without altering its bytes.

The web and browser gates, 18 focused browser suites and 40 native tests passed. Python ran 320 cases with the optional personal CSV skipped. The JavaScript baseline registered 572 passes and 54 known failures in 626 cases. Unmodified v375 and v385 reproduced the same 55 failures before correcting a stale whole-group guidance expectation. The passing pack download test also left the register. No failures were added.

## v386 · 29 December 2026 · Related guide topics in Axo

Uncertain questions offer up to three selectable topics and a search of the manual using the original prompt. The local ranking uses MiniLM when available, the bundled guide vocabulary and relevant conversation context. The main composer and contextual Help share the choices. Saved unresolved chats can open a suggested answer. Explicit exercise requests and guided workout actions keep their established routes.

Core, manual and worker use `20261229-axo-related-topics-4`. Guide edition 3, the search pack, optional viewer `20261229-exercise-names-viewer-1`, web schema 8, native schema 8 and all data contracts remain compatible. The web and UI gates, five Axo browser suites and a v385 recovery with an active workout and queued edit passed. Replaying 24 usability questions across 16 conversations produced 13 ranked lists and zero generic no-match replies. Cold offline choices, cached-model search, saved legacy turns and return navigation were verified. Some broad prompts still lead to loosely related suggestions.

This source checkpoint precedes private web publication. The owner operations guide records the observed deployment and verified backup. Physical iPhone acceptance is pending.

**Phase 8 follow-up · 29 December 2026.** Verified v386 on the private web app after its separate Axo publication. The eight backed-up files matched v385 and both origins served all 187 expected cached assets. The direct upgrade from v385, 18 exercise-related browser suites, web gate, 40 native tests and recovery rehearsal passed again. The validation checkpoint leaves v386, its app assets and all installed profiles unchanged.

## v387 · 29 December 2026 · Axo guide coverage and follow-up questions

Axo guide contract 2 edition 4 has 105 written topics and 1,183 locally indexed phrases. The additions cover workout corrections, weekly schedules, exercise collections, sharing, import, transfer and offline use. Topic cues distinguish specific tasks from similarly named metrics. Follow-ups can move from an active workout to History, or from a template sender to its recipient. Manual search ranks terms from the same guide and can carry relevant article IDs from the chat into its initial search.

Core, manual and worker use `20261229-axo-guide-field-3`. The optional viewer uses `20261229-exercise-names-viewer-1`. The existing MiniLM pack, earlier bank editions, API, offline queue and web/native schema 8 remain compatible. The web and UI gates, targeted Axo and manual checks, and a v386 upgrade preserving an active set, saved chat and queued edit passed. Two older optional appearance checks time out looking for the header Help control on both v386 and this checkpoint.

In a disposable mobile browser, the initial guide gave a usable answer directly or through a choice on 5 of 25 questions. All 25 received a direct answer on replay. A second set of 11 previously unseen questions yielded 9 usable answers on first use. After correcting those misses, 7 answered directly or offered an appropriate clarification and 4 needed one tap on the first suggestion. The field tests used authored sample questions. Physical iPhone verification is pending.

This checkpoint precedes private web publication. The owner operations guide records the observed deployment and backup verification.

## v388 · 29 December 2026 · Social empty states

Empty Activity, Friends and Groups tabs share an aligned card with a section icon, explanation and primary action. Archived groups remain reachable. Directory searches, populated tabs and group feeds keep their established layouts. Core, manual and worker use `20261229-social-empty-1`. Optional viewer `20261229-exercise-names-viewer-1`, APIs, offline queues and schema 8 remain compatible.

Web checks, UI audit and the five Social browser suites passed, including matching card positions, archive navigation, group creation, populated feeds, offline navigation and search. A disposable v387 upgrade preserved an active set and synced a queued edit. A separate Goal Manager check still expects three dashboard modules and sees two on both versions. This source checkpoint precedes private web publication. The owner operations guide records deployment and backup verification.

## v389 · 29 December 2026 · Axo conversation options

Conversation options opens beside the chat’s ellipsis in a compact, single-surface menu. The drawer uses neutral selection and focus indicators and aligns New conversation at the right content edge. Rename and delete confirmations keep their labels and cancellation controls.

Core, manual and worker use `20261229-conversation-menu-2`. Optional viewer `20261229-exercise-names-viewer-1`, schema 8, APIs and offline queues remain compatible. Three Axo browser suites covered touch and keyboard access, menu alignment at 320, 390 and 768 pixels, chat actions and offline reload. A disposable v388 upgrade preserved a chat, an active set and a pending edit through sync. This source checkpoint precedes web publication. The owner operations guide records deployment and backup verification.

## v390 · 29 December 2026 · Axo Cancel controls

Cancel uses the theme’s deep surface in conversation selection and in rename and deletion dialogs. Keyboard focus underlines the label. The delete confirmation keeps Cancel as its initial focus. Core, manual and worker use `20261229-axo-cancel-1`. The optional viewer remains `20261229-exercise-names-viewer-1`. Presentation only, compatible with schema 8, existing APIs and offline queues. Release checks cover the web suite, UI contracts, drawer chat and selection and a disposable v389 upgrade. This checkpoint precedes private web publication. See the owner operations guide for deployment and backup verification.

## v391 · 29 December 2026 · Actionable Axo Quick Help replies

The shared offline guide formats task instructions as steps, leads location questions with their path, and pairs metric explanations with worked examples. Browsing for a named task opens its instructions. A specific missing-control question opens troubleshooting. The widget route distinguishes a missing plus from a missing library item. Answer cards offer one follow-up, quiet navigation and, for supported destinations in chat, a direct shortcut. Previous turns retain their saved text. Contextual Help stays on its originating screen.

Core, manual and worker use `20261229-actionable-help-3`. The optional viewer remains `20261229-exercise-names-viewer-1`. Guide contract 2 edition 4, its local search index, schema 8, storage and API contracts remain compatible. Validation covers the filmed widget flow, destination controls, typed questions, all topic facets, semantic search, context, offline reload and a v390 upgrade retaining a conversation, active set and queued edit. The older optional dialogue appearance test targets a missing Training header Help button on v390 as well. This checkpoint precedes private web publication. The owner operations guide records deployment and backup verification.

## v392 · 29 December 2026 · Templates and Muscle distribution

Templates uses the shared Training week widget for each saved plan. Selecting a day reveals its workouts in place. My Templates uses the same borderless card surface as History. The View plan and Add day templates to My Templates actions have been removed from the weekly list.

Basic Analytics places the period above the right-aligned Sets and Effort controls. Direct, Indirect and Mixed select the contributions used for both volume and rated effort, including region drill-down. Mixed keeps the existing weighting of one set equivalent for direct work and half for indirect work. The card omits the settings and counting links.

Core, manual and worker use `20261229-template-widgets-2`. The optional viewer uses `20261229-exercise-names-viewer-1`. Web schema 8, native schema 6 and sync APIs are compatible. The web suite, UI audit, analytics unit tests and disposable Chrome checks passed for dark and light phone layouts, inline day selection, legacy plan workouts, offline preferences, filtered totals and effort. A v391 upgrade preserved the active set and replayed its queued edit. This source checkpoint precedes private web publication. The owner operations guide records publication and backup verification.

## v393 · 29 December 2026 · Inspect Muscle distribution

In Basic Analytics, Sets has a blue dot and Effort toggles a dashed orange outline. Select a region or its label to highlight its point and read its set count and average effort below the chart. The value row opens the existing filtered breakdown. Selecting the same region again clears the row. Missing ratings show “No logged effort”.

Core, manual and worker use `20261229-distribution-inspect-2`. The optional viewer uses `20261229-exercise-names-viewer-1`. The selection is temporary UI state. Web schema 8, native schema 6, accounting and sync APIs remain compatible. The web suite, UI checks and disposable Chrome tests passed for plotted-point selection, keyboard inspection, filter changes, breakdown return focus, light and dark layouts at 320, 390 and 430 pixels, and offline use. A disposable v392 upgrade retained an active set and synced a pending edit. This source checkpoint precedes private web publication. See the owner operations guide for deployment and backup verification.

## v394 · 29 December 2026 · Joint exercise plans and personal set views

New partner exercises begin unclaimed. Plan set count, reps and target RIR together until the first join. Select a partner’s profile on the right to see their previous performance and sets before or after joining. The centered plus joins only the viewer. Weights come from personal history and edited drafts survive leaving. Default session titles use both names. Explicitly selected invitation exercises keep their existing pairings.

Source tag v394. Core, worker and manual use `20261229-joint-plans-2`. Optional viewer `20261229-exercise-names-viewer-1`. The presence API adds temporary plans and scoped joins. Web schema 8, native schema 6, older paired sessions and personal offline queues remain compatible. The web suite, UI gates, demo and two-account Chrome checks covered planning, shared RIR, different histories, pre-join viewing, simultaneous joins, repeated exercises, reconnect, leaving and ordinary workout controls. A disposable v393 upgrade retained an active set and replayed its queued edit. This checkpoint precedes private web publication. See the owner operations guide for deployment and backup results. Physical iPhone acceptance is pending.

## v395 · 30 December 2026 · Spotify Jam invite controls

An active workout can hold a Spotify Jam invite in the current tab. The person who starts the workout can add it before their partner joins. The Jam sheet opens Spotify, accepts an invite, and offers device sharing or copying. In a partner workout, the guest can paste the invite they received and open it from beneath the partner header. Delivery is manual. Spotify handles membership and playback.

Source tag v395. Core, manual and worker use `20261230-jam-ui-2`. Optional viewer `20261229-exercise-names-viewer-1`. Web schema 8, native schema 6, sync queues and API contracts remain compatible. The web suite, manual and UI checks, two-account and demo Chrome tests, and workout control regressions passed. The v394 upgrade rehearsal preserved an active set and replayed an offline edit. Chrome used synthetic invites and clipboard/share fixtures. This checkpoint precedes private web publication. See the owner operations guide for deployment and backup verification. Live Spotify and physical iPhone handoff are unverified.

## v396 · 30 December 2026 · Partner set progress and exercise controls

Two profile buttons show each person’s working sets, completion and active rest. Warm-ups stay in the table. Switching profiles fades only changed fields and adjusts table height, with a reduced motion option. The × leaves one exercise and the centered plus rejoins it without replacing personal rows.

Source tag v396. Core, manual and worker use `20261230-partner-motion-4`. Optional viewer `20261229-exercise-names-viewer-1`. The presence API adds temporary participation flags and rest deadlines. Web schema 8, native schema 6, prior clients and offline queues remain compatible. The web suite, UI and manual checks, two-account browser, demo, workout controls, effort entry and disposable v395 upgrade passed. The upgrade retained an active set and replayed a queued offline edit. Source checkpoint precedes private web publication. See the owner operations guide for deployment and backup verification. No native build, device install or Apple upload.

## v397 · 30 December 2026 · Retire contextual screen Help

Removed the lightbulb, its alternate Axo-face button, the visibility setting and the screen inspector that outlined controls and intercepted input. Settings, editors, sheets and the optional muscle viewer use their normal controls directly. Axo chat and the searchable offline manual remain available. The manual package drops the duplicate lookup tables used by the inspector.

Source tag v397. Core, manual and worker use `20261230-retire-context-3`. Optional viewer `20261230-retire-context-viewer-1`. Web schema 8, native schema 6 and sync APIs remain compatible. The web suite, UI and manual checks, and disposable Chrome tests covered both values of the old preference, Settings, exercise records and charts, workout controls, collection editing, viewer ranges, offline Axo and manual search. A v396 upgrade preserved an active set and replayed a pending offline edit. The older Settings and library suite timed out on the profile calendar preview on both v396 and this release. This checkpoint precedes private web publication. See the owner operations guide for deployment and backup verification.

## v398 · 30 December 2026 · Axo Quick Help for app guidance

Quick Help explains how to use Workout and refers personal training decisions or requests to act to Axo Pro. Help can show how to move a planned workout without changing a schedule. Setup, the exercise shortcut and saved chats use the same boundary. Selected replies now read the bundled manual directly. Earlier chats retain saved questions, choices and drafts. See [the evaluation](docs/axo-quick-help-evaluation.md).

Source tag v398. Core, manual and worker use `20261230-axo-help-only-7`. Optional viewer `20261230-retire-context-viewer-1`. Guide edition 4, its local search index, web schema 8, native schema 6 and APIs remain compatible. The web suite, UI checks, ten browser suites, 124 offline questions and an upgrade from v397 passed their execution checks. The upgrade retained an active set, a legacy chat and draft, and replayed a queued edit. Source checkpoint precedes private web publication. See the owner operations guide for deployment and backup verification. No native build, installation or Apple upload.

## v399 · 30 December 2026 · Stable partner profiles and checked sets after leaving

The partner profile keeps its position when the viewer leaves or rejoins an exercise. With at least one set checked, the personal preview shows only checked rows, including completed warm-ups. With no checks, the entire preview remains. Rejoining restores unfinished entries and the original set order.

Source tag v399. Core, manual and worker use `20261230-partner-exit-2`. Optional viewer `20261230-retire-context-viewer-1`, web schema 8, native schema 6, APIs and offline queues remain compatible. Web, manual, UI, demo, two-account and workout controls checks passed. A disposable v398 upgrade kept an active set and replayed a pending offline edit. This source checkpoint precedes private web publication. See the owner operations guide for release and backup verification. No device install, native build or Apple upload.

## v400 · 30 December 2026 · Shared navigation for Axo and the manual

Quick Help and the manual share the paths, control labels, prerequisites and instructions for 43 topics. Seven further topics reuse locations or labels. The conversation guide uses the same registry for six chat tasks. The web checks follow 44 paths through 71 controls offline. Quick Help remains a guide and directs training decisions to Axo Pro. See the [navigation checks and replay](docs/axo-quick-help-evaluation.md#shared-navigation-checks--30-december-2026).

Source tag v400. Core, manual and worker use `20261230-axo-routes-3`, guide edition 5 and matching local index, optional viewer `20261230-retire-context-viewer-1`. Web schema 8, native schema 6, APIs and storage stay compatible. The web suite, UI and manual checks, 14 additional browser suites, 124 offline prompts and a v399 upgrade passed their execution checks. The upgrade retained a chat draft and active set and replayed a queued edit. Two additional older visual suites failed on both v399 and this candidate. The Axo theme test expects accent controls directly under Appearance and the set cards test expects the former nested cards. The current Settings and workout control checks passed. This checkpoint precedes private web publication. See the owner operations guide for release and backup verification. No native build, installation or Apple upload.

## v401 · 30 December 2026 · More tasks in Axo Quick Help

Axo adds 26 guides covering running timers, workout order, dashboard presets, template folders, exercise filters, collections, friends, polls, profiles and settings. It distinguishes single changes from recurring settings and asks which object to change when a question is ambiguous. Quick Help gives instructions. Requests for personal decisions or actions go to Axo Pro. The manual and Quick Help now share procedures for 71 topics. The [offline replay](docs/axo-quick-help-evaluation.md#curated-task-coverage--30-december-2026) found the expected first source on 110 of 111 known questions, up from 86.

Source tag v401. Core, manual and worker use `20261230-axo-coverage-4`. The optional viewer remains `20261230-retire-context-viewer-1`. Guide contract 2 edition 6 includes 131 topics and 1,423 indexed phrases. Web schema 8, native schema 6, storage, sync and APIs remain compatible. The web suite, UI and manual checks, 14 additional browser suites and a disposable v400 upgrade passed. The route check covered 70 paths through 123 controls, including a simulated local profile menu. The upgrade kept an active set and chat draft and replayed an offline edit. This source checkpoint precedes private web publication. See the owner operations guide for release and backup verification. No native build, device installation or Apple upload.

## v402 · 30 December 2026 · Partner workout finishing, sharing and skipped exercises

Core, manual and worker use `20261230-joint-workout-4`. Optional viewer `20261230-retire-context-viewer-1`. Partner workouts have a compact participant and Spotify Jam row. Skipping from the invitation or the × collapses the exercise to the partner’s read-only disclosure. + Join beside the menu restores the personal rows. Finishing saves each workout independently and shows the finish time to the other participant. Both people must finish and opt in before one named Activity post appears for the participants and their mutual friends in common.

The existing presence endpoint adds opt-in joint-session operations. The account registry gains joint_sessions and joint_finishes. Web workout schema 8, native schema 6 and the personal sync queue remain compatible. Earlier clients retain their invitation protocol. A device-local finish receipt retries after a completed personal workout syncs.

Validation covers UI and manual checks, the web suite, phone-width demo and two-account Chrome flows, offline first finish, server restart, duplicate requests, private finish, leave, audience visibility, named post rendering, workout controls, Activity and a v401 offline queue upgrade. This tag records the source before private web publication. The owner’s operations guide records the deployed commit and recovery copies. Physical iPhone acceptance remains separate.

## v403 · 30 December 2026 · Keep partner exercises in program order

Core, manual and worker use `20261230-partner-order-1`. Optional viewer `20261230-retire-context-viewer-1`. The invitation, active workout and rejoined personal exercise use the same program positions, including repeated exercises. Skipped exercises remain collapsed in place. Skip and + Join animate the card height and partner row over 200 ms. Reduce Motion applies the final layout immediately.

The existing presence response adds an optional list of invited occurrence IDs in host order. Accepted rooms from earlier versions can reconstruct that order. Web workout schema 8, native schema 6 and sync queues stay compatible. Validation covers the web and UI gates, private two-account and demo regressions, repeated occurrences, server restart, old-room recovery, measured intermediate geometry, Reduce Motion and a disposable v402 offline upgrade. The source tag precedes web publication. The owner’s operations guide records the deployed commit and recovery checks.

## v404 · 30 December 2026 · Axo Quick Help searches the manual

Quick Help searches 1,440 sections across 1,223 listed articles. It can explain a matching procedure in chat, ask which task the user means or link to the full article. The manual supplies the steps for 23 additional task links. Quick Help remains limited to app guidance. Search runs on the device and can use the optional MiniLM pack. The [offline replay](docs/axo-quick-help-evaluation.md#manual-section-search--30-december-2026) found the expected first source on 33 of 33 recent cases and 110 of 111 earlier cases. These were known questions.

Source tag v404. Core, manual and worker use `20261230-axo-manual-4`. Optional viewer `20261230-retire-context-viewer-1` and guide contract 2 edition 6 are unchanged. Web schema 8, native schema 6, APIs, storage and personal sync remain compatible. Validation covers `npm run test:web`, UI and manual checks, 14 additional browser suites, 80 paths through 134 controls and an offline v403 upgrade preserving an active set, a chat draft and a pending edit. This source tag precedes private web publication. The owner’s operations guide records deployment and recovery verification. No native build, phone installation or Apple upload.

## v405 · 30 December 2026 · Choose an Axo Quick Help result

Quick Help offers up to five on-device guide and manual results with category labels. Choose one for instructions and a full article link. Back to results restores the list without adding messages or repeating the search. The manual now contains 1,441 sections in 1,223 listed articles. In a [paired offline evaluation](docs/axo-quick-help-evaluation.md#choosing-a-quick-help-result), a useful answer was available on 29 of 33 documented questions, compared with 20 of 33 in v404. This measures the available options. Actual user task completion remains unmeasured.

Source tag v405. Core, manual and worker use `20261230-axo-results-4`. Optional viewer `20261230-retire-context-viewer-1` and guide contract 2 edition 6 are unchanged. Web schema 8, native schema 6, APIs, storage and sync queues remain compatible. Validation covers `npm run test:web`, UI and manual checks, 15 additional browser suites, 80 paths through 134 controls and a disposable offline v404 upgrade preserving an active set, a chat draft and a pending edit. This source tag precedes private web publication. The owner’s operations guide records deployment and recovery verification. No native build, phone installation or Apple upload.

## v406 · 30 December 2026 · Axo composer modes and sharing preferences

The Axo composer has an expanding text field and a separate row for suggestions, mode selection, sharing preferences, dictation and Send. Simple uses local Quick Help. Axo Pro Assistant and Coach are draft-only previews. The shield offers Ask each time, Never share and Allow relevant data. The selection and draft persist on the current profile and device. The Pro preview sends no chat messages to a model. The built-in web keyboard continues using the existing viewport handling.

Source tag v406. Core, manual and worker use `20261230-axo-composer-1`. Optional viewer `20261230-retire-context-viewer-1` and guide contract 2 edition 6 are unchanged. The composer settings extend the local chat envelope. Older drafts default to Simple with Ask each time. Web schema 8, native schema 6, the API and pending sync queue remain compatible.

Validation covered the web and UI gates, the two-row layout at 320, 390 and 768 pixels, both pickers, focus and dismissal, reload offline, Quick Help, local speech input, simulated keyboard geometry, subscription return and selecting older conversations. A synthetic upgrade from v405 kept an active set, a chat draft and an offline edit through sync. This source checkpoint precedes private web publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v407 · 30 December 2026 · Axo Help Search

The local Axo mode is now called Help Search. Its search field opens existing guide instructions with an article title and immediately available navigation. A general request for help opens the topic browser. Unrecognized questions can reach the topic browser and full manual. The Axo figure, conversation history, dictation, drafts and Pro mode selector continue to use the shared composer.

Source tag v407. Core, worker and manual use `20261230-axo-help-search-2`. Optional viewer `20261230-retire-context-viewer-1` and guide contract 2 edition 6 carry forward. The stored Simple mode identifier is compatible with existing profiles. Existing chat, web schema 8, native schema 6 and offline sync remain compatible.

The web suite and ten affected browser suites passed, including search, guided results, voice input, mode selection and subscription navigation. A disposable offline upgrade from v406 retained the draft, active set and pending edit through sync. This source checkpoint precedes private web publication. The owner operations guide records publication and backup verification. Physical iPhone acceptance is pending.

## v408 · 30 December 2026 · Group Overview and Activity

Opening a group lands on Overview with one primary and two supporting module placeholders. The shared group title, member count and two views sit beneath the banner. The title and switch stay visible while the group feed scrolls. Activity retains posts, filters, replies and voting. A fresh visit starts on Overview. Each view remembers its scroll position during the visit.

Source tag v408. Core, manual and worker use `20261230-group-overview-4`. Guide contract 2 edition 7 includes the group Activity step for polls and posting. Optional viewer `20261230-retire-context-viewer-1`, web schema 8, native schema 6, sharing permissions and sync contracts remain compatible. The new navigation state lives in memory.

Validation includes UI and manual checks, four responsive widths, post return, feed position, group re-entry, offline reload, Social header and swipe navigation, page transitions and an upgrade from v407 with a saved draft, active set and pending edit. Ten older Social, administration, header and theme scripts failed in their earlier setup or assertions in both revisions. This source checkpoint precedes private web publication. The owner operations guide records deployment and recovery verification. Physical iPhone visual acceptance is pending.

## v409 · 30 December 2026 · Independent Dashboard and Profile widgets

Widget merging is retired. Existing pairs render as separate cards from the saved widget order, sizes and settings in Dashboard presets and Profile. Adding, removing, moving and resizing work independently. New layouts, the editor, library, preset previews, review setup and help use individual widgets. The Profile picker also supplies valid sample slots for its Weekly plan preview.

Source tag v409. Core, manual and worker use `20261230-independent-widgets-3`. Optional viewer `20261230-retire-context-viewer-1`, guide contract 2 edition 7, web schema 8 and native schema 6 carry forward. Layout normalization clears the obsolete pairing metadata on save. The change requires no record migration or backend update.

The web suite, UI gates and 54 layout, preset and shell checks passed. Disposable Chrome checks covered offline legacy pairs on both screens, saved presets, review setup, Profile editing and gallery, Dashboard edit controls, Record book and resizing by mouse, touch and keyboard. An upgrade from v408 retained the active set, widget size and both placements, and synced the queued edit. This source checkpoint precedes private web publication. The operations runbook records deployment and backup verification.

## v410 · 30 December 2026 · Guide transitions and the Workout manual

Choosing a Help Search card or opening a ranked result reveals the new heading, paragraphs, steps and actions in sequence. The full text and controls are available throughout the transition. The guide scrolls toward the new content and follows Reduce Motion. Axo opens the bundled manual in the same tab, using the active palette, font, contrast and text size. The reader has separate section, search and article views. Back restores results, keyboard focus and scroll position. Existing article IDs and guide search links continue to work offline.

Source tag v410. Core, manual and worker use `20261230-manual-navigation-2`. Optional viewer `20261230-retire-context-viewer-1`, guide contract 2 edition 7, web schema 8, native schema 6 and the sync API carry forward. A disposable v409 upgrade retained the active set and draft and synced the queued edit.

Validation covers the web suite, UI and manual checks, guide transitions and reduced motion, offline theme handoff, article deep links, back navigation, and 320, 390 and 960 pixel widths. The older appearance browser script stops at a missing Start Workout control in its fixture before exercising appearance. The same failure was reproduced before these changes. The owner operations runbook records private publication and recovery verification. Physical iPhone acceptance is pending.

## v411 · 30 December 2026 · Borderless Axo controls

Suggested questions, completions and replies use plain text actions. The composer keeps its surface when you tap the message field or change modes. The mode and data-permission pickers use a checkmark for the selection. Keyboard focus is visible on the label or icon; Escape returns focus to the picker button.

Source tag v411. Core, worker and manual use `20261230-axo-flat-controls-1`. Guide contract 2 edition 7, viewer `20261230-retire-context-viewer-1`, web schema 8, native schema 6 and sync contracts carry forward. The interface change is CSS only.

The web suite, UI gates, Axo composer, conversation and guide results checks passed. Disposable Chrome checks covered touch and keyboard focus, 320, 390 and 768 pixel widths, both menus and offline draft persistence. Both reported screen states were inspected at phone width. The borderless treatment was verified under Graphite, Performance and Typewriter. A v410 upgrade retained a draft and active set and synced a queued edit. This checkpoint precedes private web publication. The operations runbook records deployment and backup verification.

## v412 · 30 December 2026 · Axo picker selection

Axo mode and data-permission pickers keep bold option titles, regular descriptions and a checkmark on the selected row. A subtle background marks the current choice and a separate highlight follows keyboard focus. Option labels and descriptions stay free of underlines when the picker opens, when navigating with Tab and when returning to the current choice.

Source tag v412. Core, worker and manual use `20261230-axo-picker-highlight-1`. The change is presentation-only. Guide contract 2 edition 7, optional viewer `20261230-retire-context-viewer-1`, web schema 8, native schema 6 and sync APIs carry forward.

The web and UI checks and the composer browser regression passed. Checks covered touch selection, keyboard focus, dismissal and offline mode and sharing preferences. The picker was inspected at phone width, with appearance checks under Graphite, Performance and Typewriter. A disposable v411 upgrade retained the chat draft, active set and queued edit through sync. This checkpoint precedes private web publication. The operations runbook records deployment and backup verification.

## v413 · 30 December 2026 · Pinned group banner

The group banner stays below the phone status bar on Overview and Activity. Back, Profile, Settings and group options remain visible while scrolling, with the group title and tabs directly beneath. The group heading no longer covers the banner when the device has a top safe-area inset.

Source tag v413. Core, worker and manual use `20261230-group-banner-1`. Optional viewer `20261230-retire-context-viewer-1` and guide contract 2 edition 7 continue. This layout change keeps web schema 8, native schema 6, storage, sharing and sync contracts compatible.

Disposable Chrome reproduced the obscured banner on v412 with a 47px status inset. The group regression checks painted banner pixels, four touch targets, scroll and return, offline use and four viewport widths. The Social header, page transitions and v412 upgrade checks passed. The upgrade retained a chat draft, active set and queued edit through sync. The older general header suite fails before reaching Groups on the same History-title assertion on v412. The operations guide records actual publication and backup verification separately. Physical iPhone visual acceptance is pending.

## v414 · 30 December 2026 · Group challenge modules

Group Overview offers four organizer templates. Shared total pools contributions, Benchmark counts participants who reach a target, Consistency tracks weekly completion and streaks, and Leaderboard ranks scores or the first finisher. Organizers preview a group card and two supporting cards before saving. Participants opt in once. Subsequent qualifying completed workouts generate score entries linked to Activity. Set rankings show the original weight and reps. An optional video rule holds a score until a clip is attached.

Source tag v414. Core, worker and manual use `20261230-group-modules-3`. Optional viewer `20261230-retire-context-viewer-1` and guide contract 2 edition 7 continue. Groups remain account-scoped on the device. Older Groups backups can load without challenge records. Restoring a real group's backup requires the participant to resume automatic scoring. Web schema 8 and native schema 6 remain compatible.

The web suite, UI checks, scoring and group domain tests passed. Disposable browser checks covered all four setup flows, the race variant, a 90 kg × 5 bench entry, video qualification, playback with byte ranges, offline use, module replacement and backup. The v413 upgrade preserved an active set and queued offline edit through sync. This source checkpoint precedes private web publication. The operations guide records the verified release and private backup separately. Physical iPhone testing remains pending.

## 31 December 2026 · Axo Assistant API chat development checkpoint

Branch `feature/axo-api-chat` adds authenticated owner-only plain text chat in the private web Assistant. Core and manual candidate `20261231-axo-chat-1`, optional viewer `20261230-retire-context-viewer-1`. No database or queue migration. Disposable browser tests covered escaped replies, follow-up context, preview isolation and draft retention on failure. The account endpoint exercised allowed owner, unauthorized and demo requests. A synthetic question reached the provider through the app endpoint and returned HTTP 429. Provider credits are required to verify a generated answer. Development source only, with publication and the numbered release pending. No phone build or Apple upload.

## v422 · 31 December 2026 · Plain chat in Axo Assistant

The private web owner can chat with OpenAI from Axo → Assistant. The Mac sends the current message and up to seven preceding exchanges using its login Keychain credential. Core, worker and manual `20261231-axo-chat-1`. Optional viewer `20261230-retire-context-viewer-1`. Web schema 8, native schema 6 and existing sync queues remain compatible. The web gate, phone-sized composer regression and disposable account authorization tests passed. After funding, a synthetic request through the authenticated app endpoint returned the expected real model reply. Source tag v422 precedes the private web publication. Deployment evidence and backup verification belong to the owner operations guide. No native build or device installation.

## v423 · 31 December 2026 · Reuse the Axo Keychain credential

The Mac keeps the first successful Axo key lookup in process memory. A service restart or an OpenAI HTTP 401 makes the next message read Keychain again. Failed lookups can be retried. Two short real replies through a disposable owner took 12.62 and 1.65 seconds with one Keychain read total. Focused tests cover lookup failures, throttling and rejected credentials. Backend-only change. Core, worker and manual retain `20261231-axo-chat-1`, optional viewer `20261230-retire-context-viewer-1`, web schema 8 and native schema 6. The source tag precedes service publication. See the operations guide for deployment and backup evidence.

## v424 · 31 December 2026 · Progressive Axo Assistant replies

Axo Assistant displays text as OpenAI produces it and saves a turn after confirmed completion. Interrupted streams preserve the draft. Existing clients can continue to request a complete JSON reply. The owner access rules, Keychain cache, database schemas and offline queues retain their contracts. Core, manual and worker use `20261231-axo-live-1`, optional viewer `20261230-retire-context-viewer-1`. A disposable real request received 47 text chunks before the final confirmation. Validation includes the web suite, phone-sized browser coverage for partial rendering, interruption and follow-up context, and Keychain tests. Source checkpoint precedes private web publication. See the operations guide for backups and deployment verification.

## v425 · 31 December 2026 · Axo Pro and model selection

Assistant and Coach become Axo Pro. Their saved modes open in Pro, preserving profile drafts and conversations. The information button beside the composer mode selector opens model details. Terra is the default on the client and server. Selecting Astra applies to subsequent Pro messages and persists with the profile on this device. The authenticated endpoint accepts either model and streams replies with existing client and storage contracts. Both models returned real replies with synthetic prompts. The phone-sized browser regression covers model selection, saved mode migration, follow-ups, streaming and reduced-motion interaction. Core, manual and worker use `20261231-axo-pro-model-1`, viewer `20261230-retire-context-viewer-1`. No database migration. Source checkpoint precedes private web publication. See the operations guide for deployment and backup verification.

## v426 · 31 December 2026 · Prepare Axo credentials at service startup

The private web service starts one background Keychain lookup during startup. A first chat arriving during that lookup shares its result. A successful key stays in process memory. Startup failures remain retryable and provider authentication rejection invalidates the cached key. Warm-up makes no provider request. Focused tests cover an overlapping request, warm-up failure, retry and invalidation. Backend-only release. Core, worker and manual retain `20261231-axo-pro-model-1`, optional viewer `20261230-retire-context-viewer-1`, web schema 8 and native schema 6. Source checkpoint precedes service deployment. The owner operations guide records observed warm-up and backup verification.

## v427 · 31 December 2026 · Remove the Axo Pro composer caption

The available Axo Pro composer places its toolbar directly below the message field. Preview-only accounts still see the sending-unavailable status. Core, manual and worker use `20261231-axo-composer-1`, with optional viewer `20261230-retire-context-viewer-1`. The web suite, UI contract checks and phone-sized composer regression passed. A disposable upgrade from the previous web release preserved an active workout, a chat draft and a queued offline edit through sync. Web schema 8, native schema 6 and API contracts remain compatible. Source tag v427 precedes private web publication. The owner operations guide records deployment and backup verification.

## v428 · 31 December 2026 · Axo Pro send feedback

The Axo Pro field clears on send and shows progress beside the conversation. A new draft survives completion, and an untouched submitted message is available for retry after an error. Core, manual and worker use `20261231-axo-send-1`, optional viewer `20261230-retire-context-viewer-1`. The web gate, UI checks and phone-sized composer test passed. A disposable v427 upgrade preserved an active workout, chat draft and offline edit through sync. Web schema 8, native schema 6 and API contracts remain compatible. Source tag v428 precedes private web publication. The owner operations guide records deployment and backup verification.

## v429 · 31 December 2026 · Axo conversation toolbar and keyboard dismissal

Active Axo chats expose model information through the mode menu. The transcript scrolls within the screen so dismissing the keyboard returns the composer to the navigation bar. Core, manual and worker use `20261231-axo-chat-dock-1`, with optional viewer `20261230-retire-context-viewer-1`. The web and UI gates, composer, keyboard and chat drawer browser checks passed. Phone-sized Chrome covered keyboard pan, dismissal and a 34px bottom safe area. A disposable v428 upgrade preserved an active workout, draft and offline edit through sync. Web schema 8, native schema 6 and APIs stay compatible. Source tag v429 precedes private web publication. See the operations guide for deployment and backup verification. Physical iPhone keyboard confirmation is pending.

## v430 · 31 December 2026 · Axo reply loading line

A short line marks the reply position while Axo waits. Text replaces it in place and appears progressively as it arrives. Reduce Motion uses a steady line and displays arriving chunks immediately. Core, worker and manual use `20261231-axo-reply-line-1`, optional viewer `20261230-retire-context-viewer-1`. The web gate, UI checks and phone-sized composer regression passed, including partial text, reduced motion, draft recovery and interrupted streams. A disposable v429 upgrade preserved an active workout, draft and queued edit through sync. Web schema 8, native schema 6 and API contracts remain compatible. Source tag v430 precedes web publication. See the operations guide for backup and deployment verification.

## v431 · 31 December 2026 · Restore the Axo screen after keyboard dismissal

Active Axo conversations remember the touch screen’s resting height before keyboard focus. The composer, tabs and active-workout control share a bottom edge when the keyboard closes. Rotation clears the saved measurement. The phone recording showed a strip about 47 CSS pixels tall. A regression that kept the viewport short after dismissal failed on v430 and passed on v431 across two focus cycles and rotation. The web suite, UI checks, Axo and Messages keyboard tests and disposable v430 upgrade passed. The upgrade preserved the chat draft, active workout and queued offline edit. Safari WebDriver could not establish an iOS simulator session. Physical iPhone confirmation is pending.

Core, worker and manual use `20261231-axo-rest-height-1`. Optional viewer `20261230-retire-context-viewer-1`, web schema 8, native schema 6 and API contracts remain compatible. Source tag v431 precedes web publication. See the operations guide for deployment and backup verification.

## v432 · 31 December 2026 · Layout previews and first-workout onboarding

Setup shows a sample of each layout, a one-question layout chooser and an optional ten-question quiz. Progress follows the chosen route. Focused offers the weekly-plan library or Today for a new profile and names the available plan for a returning user. Complete and Full control show the proposed dashboard first, move food and macros into Optional extras and label the finish action for its destination.

Core, manual and worker use `20261231-onboarding-handoff-2`. Optional viewer `20261230-retire-context-viewer-1`, web schema 8, native schema 6 and API contracts remain compatible. Older nutrition-screen drafts resume on Review. The web suite, UI checks, setup model and phone-sized onboarding and Axo tests passed. Verified both starter preview destinations, keyboard focus and enlarged text in both themes. A disposable v431 upgrade preserved the active set and draft and replayed its offline edit. Source tag v432 precedes web publication. The owner operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v433 · 31 December 2026 · Shared web Social and friend invitations

The private v432 web app and v420 PostgreSQL service share friendships, groups and Activity. Regular profile onboarding enables Social. The administrator can include a separate friend invitation in a personal setup link. A member can share a one-use link, show or scan its QR, or paste an invitation and confirm the inviter.

Source tag v433 is paired with PostgreSQL commit `ac87ee94ddbba95244d715abc777b1faf789cb6b` on codex/server-admin. Private core, manual and worker use `20261231-social-invites-private-3`; hosted core, manual and worker use `20261231-social-invites-shared-4`. Both retain optional viewer `20261230-retire-context-viewer-1`. Workout SQLite schema 8 and the native migrations are unchanged. The private account registry gains a retry table for access changes. PostgreSQL migration 06 is additive to schema 3.

Tests covered reciprocal friends, consent, duplicate acceptance, independent invites, denied outsider access, a private workout shared to the hosted feed, replies, audience removal, the reverse direction and suspension. Phone-sized Chrome checked the invite card and decoded its QR with a simulated camera. A disposable v432 upgrade retained an active workout and replayed an offline edit. The earlier community/avatar script still stops on its profile form selector on v432 and on this checkpoint. The operations guide records the verified publication and recovery status. Physical-device verification is pending.

## v435 · 31 December 2026 · Follow the latest Axo reply

Sending from anywhere in an Axo Pro conversation scrolls to the loading line. The transcript follows incoming text through keyboard dismissal and reopening. Scrolling up pauses following until the reader returns to the bottom or sends another message.

Private web core, manual and worker use `20261231-axo-follow-2`, with optional viewer `20261230-retire-context-viewer-1`. This frontend change is compatible with the existing web schema 8, native storage, APIs and offline queues. The previous private web release was v433. The separate hosted PostgreSQL checkpoint uses v434.

Phone-sized Chrome reproduced the send regression on v433. The web suite, UI checks and composer, keyboard and conversation drawer regressions passed on this release. A disposable upgrade from v433 retained the Axo draft and active workout and replayed a queued edit. Source tag v435 precedes private web publication. The owner operations guide records deployment and backup verification. Physical iPhone confirmation is pending.

## v436 · 1 January 2027 · Default blue during setup

Setup uses the same accent as the app from the first screen through Save. The old automatic grey-blue accent falls back to the app’s default blue when running setup. Other personal accents carry through. The page layout remains the v432 design.

Private core, manual and worker use `20270101-setup-blue-1`. Optional viewer `20261230-retire-context-viewer-1`, web schema 8, native storage and API contracts remain compatible. The web suite, UI checks, appearance tests and phone-sized onboarding regression passed. Disposable profiles verified the button fill, the previous grey accent and a custom colour across light and dark modes. A disposable v435 upgrade preserved an active set and chat draft and replayed its queued edit. Source tag v436 precedes private web publication. See the owner operations guide for backup and deployment verification. Physical iPhone verification is pending.

## v437 · 1 January 2027 · Compare layout capabilities in setup

The layout chooser presents Focused, Complete and Full control in one row. Home screen and During a workout describe the selected layout. Optional guidance and quiz controls expand on request. Profile opens directly to name and units. Training experience uses shorter choices, and the header combines progress and Back. Focused review names the available weekly plan and offers one editable Layout row.

Private core, manual and worker use `20270101-layout-comparison-2`. Optional viewer `20261230-retire-context-viewer-1`, web schema 8, native storage and API contracts remain compatible. The web suite, UI audit and setup tests passed. Disposable browser checks covered consent, both route lengths, Settings cancellation, resumed drafts, the quiz, plan handoffs, arrow keys and 125% text at 320 pixels in light and dark. A disposable v436 upgrade preserved the active set and Axo draft and synced a queued edit. Source tag v437 precedes private web publication. The operations guide records deployment and backup verification. Physical iPhone acceptance is pending.

## v438 · 1 January 2027 · Graphite profile setup

Profile, training experience, layout, goals, workout starts and review share the Graphite light and dark surfaces. Four or six closely spaced progress segments show the active route. Borderless cards highlight the full selection with an accent tint and circled check. Each layout has an independent disclosure for its home screen, logging controls and an example set. Setup follows a system appearance change while the draft is open.

Core, manual and worker use `20270101-graphite-setup-2`. Optional viewer `20261230-retire-context-viewer-1`, web schema 8, native storage and service contracts remain compatible. The web gate, UI audit, 39 setup and appearance unit checks, disposable phone-sized setup and consent regressions passed. A disposable v437 upgrade kept the active workout and chat draft and replayed a queued edit. This checkpoint precedes private web publication. See the owner operations guide for deployment and backup verification. Physical iPhone verification is pending.

## v439 · 1 January 2027 · Graphite library surfaces

Exercise collection cards, collection overviews, and template and weekly-plan browser cards use borderless Graphite surfaces. Shared Graphite search fields show a neutral inset for click and keyboard focus. Collection hover uses a neutral shade.

Core, manual and worker use `20270101-graphite-library-1`. Optional viewer `20261230-retire-context-viewer-1`, web schema 8, native storage and API contracts remain compatible. The web gate, UI audit, library and collection browser suites, and Settings and widget checks passed. Disposable browsers verified both schemes, keyboard focus and a v438 upgrade preserving an active workout, draft and queued edit. The source checkpoint precedes private web publication. The owner operations guide records deployment and backup verification. Physical iPhone verification is pending.

## v440 · 1 January 2027 · Settings navigation and accessible sizing

The main Settings screen has one Dashboard switch. Dashboard → Edit owns widget placement and preset management. Templates has one opening-state selector per section, and Workout settings groups units, sets and effort controls. Settings opens as a sheet and child pages support horizontal forward and back transitions, swipe-back, focus restoration and reduced motion. Graphite shows darker borderless settings cards in both colour schemes.

Text and icon size ranges from 90% to 150% in 1% steps. It previews while dragging in Appearance → Accessibility and on the first profile setup screen. Setup retains draft sizing until confirmation. Existing size choices and Dashboard presets remain compatible. Core, manual and worker use `20270101-settings-readability-5`. The bundled Axo guide and optional search use edition 8. Optional viewer `20261230-retire-context-viewer-1`, web schema 8, native storage and APIs are compatible.

Validated with the web and UI gates, 40 Dashboard, appearance and setup checks, and disposable Chrome tests for gesture navigation, editing, reorder, presets, narrow screens, enlarged icons, keyboard accessibility, setup resumption and offline preferences. A v439 upgrade retained the active set, Axo draft and pending offline edit through replay. Source checkpoint v440 precedes publication. The owner operations guide records the deployed release, backup and origin checks. Physical iPhone acceptance is pending.

## v441 · 1 January 2027 · Compact navigation settings and Template page sections

Starting tab, Resume workout control and Opening Training screen have compact two-column rows. Training views stays in Navigation & layout. Tap Reorder to arrange views with touch, keyboard or arrows. In Templates, Page sections owns section order and opening states, and Template cards owns exercise previews. Each family's reset applies only to its own settings.

Core, worker and manual use `20270101-navigation-layout-3`. The optional viewer uses `20261230-retire-context-viewer-1`. Existing saved preferences, widget layouts, API and database formats remain compatible. Validation covered the web and UI gates, Graphite at 320–430 pixel widths up to 150% text, accessible labels and keyboard focus, view and section ordering, setup sizing, Settings navigation and an offline upgrade from v440. Checkpoint v441 precedes private publication. The owner operations guide records origin and backup verification. Physical iPhone acceptance remains pending.

## v442 · 1 January 2027 · Social settings and device demos

Social Beta groups navigation, device demos, training and sharing, and local backups. Training partner shows the selected name beside its label and wraps at large text sizes. Try demo friends opens the local Friends list from Settings or the private web invitation sheet. The Social view selector remembers Shared Social or This device separately from the selected tab. Existing device selections carry forward.

Core, manual and worker use `20270101-social-settings-2`. The optional viewer uses `20261230-retire-context-viewer-1`. The source preference is additive. APIs, database schemas and workout queues remain compatible. The web and UI checks, phone layouts at 320–430 px through 150% text, invite and demo entry points, legacy device selection, tab and reload persistence, training partner, group backups, and a disposable v441 offline upgrade were exercised. The upgrade retained an active set and draft and replayed the pending edit. Checkpoint v442 precedes private web publication. See the owner operations guide for deployment and backup verification. Physical iPhone acceptance is pending.

## v443 · 1 January 2027 · Direct friend invitations and demo visibility

On the private web app, Add friends and the Friends plus open the QR invitation card with Share link and Copy link in shared and device views. More invite options holds the scanner, paste and new-invite actions. Settings → Social Beta → Show demo friends turns the preview on and off while preserving practice posts, friendships and local group records. Existing v442 device demos remain visible until hidden.

Core, manual and worker use `20270101-direct-friend-invite-1`. The optional viewer uses `20261230-retire-context-viewer-1`. The visibility preference is profile-scoped and additive. The invitation API, database formats and offline queues remain compatible. Disposable browser tests covered QR decoding, share, copy, scan, paste, demo visibility and persistence, layouts, and a v442 upgrade retaining an active set, a draft and a queued edit through replay. Checkpoint v443 precedes publication. The owner operations guide records the deployed release and backup verification. Physical iPhone acceptance is pending.

## v444 · 2 January 2027 · Inline settings rows and expanded Appearance

Appearance shows Visual style, Typography and App icon in order on one scrollable page. Each section has its own reset. Settings search leads to the matching section, and the Settings home page owns Accessibility. In General and Workout settings, Starting guide, Units, Workout effort entry and Default effort scale use the same label-and-value rows as Navigation & layout.

Core, worker and manual use `20270102-inline-appearance-4`, with bundled guide and search edition 9 and optional viewer `20261230-retire-context-viewer-1`. Existing preferences, schemas, APIs and offline queues remain compatible. Disposable browser checks covered phone and desktop widths, enlarged text, focus, section resets, app icons, theme switching, offline use, and a v443 upgrade retaining an active set and replaying a queued edit. This source checkpoint precedes publication. The owner operations guide records the private release and backup verification. Physical iPhone acceptance is pending.

## v445 · 2 January 2027 · Focused Training and missed weekly workouts

Focused opens Training with Profile, Settings and dashboard editing. Its weekly plan opens on the current or active day and collapses when the selected day is tapped again. Starting to edit creates a separate Focused preset from the visible layout. In Settings → General, Suggest missed workouts follows Step by step until explicitly changed. On a rest day the widget offers one outstanding session from this week. Keep rest day dismisses the suggestion for today. With multiple missed sessions or a scheduled workout today, Choose another session offers the earlier placements. Completion keeps the original placement and records the actual training date.

Source v445, core, worker and manual `20270102-focused-training-week-4`, optional viewer `20261230-retire-context-viewer-1`. Existing snapshots, workout schemas, APIs and offline queues remain compatible. Tests covered weekly placement identity, repeat templates, actual finish and sync, scope by week, rest dismissal, active resume, editing, onboarding, and offline upgrade from v444. An older main-header regression expects a text Edit button and also fails against v444. The current dashboard-edit-header suite verifies the sliders button across 24 layouts. The owner operations guide records the publication and backup outcome. Physical iPhone acceptance is pending.

## v446 · 2 January 2027 · Weekly exercise details

Training week shows the workout name, exercise count and set total below the weekday strip. Each exercise opens independently to show its individual sets, types and planned targets. Rows start collapsed with 4 px between them and a minimum 44 px tap target. Exercise disclosures and weekday transitions use the same 240 ms timing and follow Reduce Motion. The shared library preview uses the same exercise rows.

Source v446, core, manual and worker `20270102-week-exercise-details-1`, optional viewer `20261230-retire-context-viewer-1`. Workout data, saved plans, schemas and sync APIs remain compatible. Browser checks covered keyboard operation, reversing motion, Reduce Motion, long workouts, narrow screens, offline library use, catch-up and starting a workout. A disposable v445 upgrade retained an active workout and replayed its queued edit. This checkpoint precedes private web publication. The owner operations guide records the verified release and backup. Physical iPhone acceptance is pending.

## v447 · 2 January 2027 · Compact Training week summaries

The collapsed Training week uses the standard Small widget height. Catch-up guidance appears inside today’s expanded rest day, with Choose another session available when several missed workouts qualify. Scheduled days show their planned workouts. The workout title and exercise/set totals share a line. Exercise cards show muted, right-aligned sets and reps, or timed and distance targets. The gap between adjacent cards is 7 px. Variable targets appear in their planned order.

Source v447, core, worker and manual `20270102-compact-week-summary-1`, optional viewer `20261230-retire-context-viewer-1`. The change preserves saved plans, sessions, preferences, APIs and offline queues. Disposable browser checks exercised the Small height, scheduled and rest days, choosing a session, dismissing a suggestion, weekday transitions, mixed targets, long workouts, narrow layouts, offline library use and a v446 upgrade with an active workout and queued edit. This checkpoint precedes publication. See the owner operations guide for the release and backup verification. Physical iPhone acceptance is pending.

## v448 · 2 January 2027 · Welcome, profile sizing and weekly plan selection

Welcome to Axo opens new setup. Profile name, measurement units and the account data disclosure share the profile step. The text and icon slider places 100% midway between its 90% and 150% endpoints. Layouts use separate selection and disclosure controls. Graphite cards use the deeper surface and disclosures animate vertically with Reduce Motion support. Focused setup lists saved and catalogue weekly plans. Use this plan selects the week. Skip for now defers the choice even if plans are already saved.

Source v448, core, worker and manual `20270102-welcome-plan-library-4`, optional viewer `20261230-retire-context-viewer-1`. The additive dashboard preference preserves legacy automatic selection for existing profiles. Current drafts resume by screen key. Database schemas and API contracts stay compatible. Disposable browser checks covered the Settings launcher, consent, draft resume, size limits, motion reversal, saved and catalogue choices, skipping, Training, Axo and offline recovery. A v447 upgrade retained an active workout and replayed its queued edit. This source checkpoint precedes private web publication. The owner operations guide records the deployment and backup verification. Physical iPhone acceptance is pending.

## v449 · 2 January 2027 · Setup progress, review and workout history import

Training experience and layout choices update a right-aligned, sliding progress indicator. The five-step Focused route expands to seven steps for goals and starting workouts in Complete and Full control. Returning after a break shows a solid blue selected state. The final review puts layout, goals and starting point in three editable rows and keeps the detailed controls under Fine-tune setup. Training experience offers opening the existing import source list after saving or completing import later in Settings. Closing the import review returns to the underlying setup destination.

Source v449, core, worker and manual `20270102-setup-history-review-2`, optional viewer `20261230-retire-context-viewer-1`. The import handoff is a local draft choice with a compatible default. Database formats, import and sync APIs, and existing queues remain compatible. Chrome checks covered progress motion and reversal, reduced motion, review edits, draft resume, the Focused and starter import handoffs, Strong CSV review, commit and undo, and the Axo guide. An upgrade from v448 retained an active workout and replayed a queued edit. This checkpoint precedes private web publication. The owner operations guide records the deployed release and verified backup. Physical iPhone acceptance is pending.

## v450 · 2 January 2027 · Friend invite sheet and inbox requests

The friend invite sheet reserves its final QR space while the single-use code loads. Share link and Scan code sit side by side with share and camera icons. The scanner also accepts a pasted link. Opening or scanning an invitation saves the verified inviter in Messages on the receiving device. Recipients can accept immediately or return later. Duplicate previews share one row. The existing Social service checks eligibility and validity at acceptance.

Source v450, core, worker and manual `20270102-friend-request-inbox-3`, optional viewer `20261230-retire-context-viewer-1`. Pending invitations use the existing profile storage boundary. Server APIs, database formats and offline queues remain compatible. Phone-sized Chrome checks verified stable sheet geometry, share and clipboard behavior, QR decode, camera cleanup, reload, duplicate and expired invitations, inbox acceptance and Messages navigation. A disposable v449 upgrade preserved an active workout and replayed a queued edit. The source checkpoint precedes private web publication. The owner operations guide records the served release and verified backup. Physical iPhone camera and system share-sheet acceptance is pending.

## v451 · 2 January 2027 · Text-only setup welcome

Removed the Axo character portrait and its spacing from the first onboarding page. The welcome heading and tagline stay centered, and Continue opens profile setup.

Source v451, core, worker and manual `20270102-text-welcome-1`, optional viewer `20261230-retire-context-viewer-1`. Presentation-only change with compatible setup drafts, storage, database and API formats. The disposable onboarding browser check verified the welcome copy, absence of portrait artwork and navigation to Your profile. A v450 upgrade preserved an active workout and replayed a queued edit. This checkpoint precedes private web publication. The owner operations guide records the deployed release and backup verification.

## v452 · 2 January 2027 · Goals in Training

Training → Goals groups active personal goals under Primary goal and Other goals. Open a goal to edit progress, archive it or make it primary. Joined group goals, achieved goals and archived records retain their existing detail pages. Edit dashboard offers a Small Goals shortcut. The optional on-device program matcher ranks eligible catalogue programs by primary goal, then secondary goals. It respects the selected day, equipment and estimated time limits. Opening the program preview requires no enrollment or change to the active plan.

Core, worker and manual use `20270102-training-goals-5`. The optional viewer remains `20261230-retire-context-viewer-1`. Goal IDs and stored progress are preserved. Matching preferences are additive device-local fields. Existing web/native database schemas and network APIs remain compatible. Disposable browser validation covered promotion, widget placement, offline persistence, matching limits, profile entry and return, and the v451 upgrade with an active workout and queued edit. This source checkpoint precedes private web publication. The owner operations guide records the verified release and backup. Physical iPhone acceptance is pending.

## v453 · 2 January 2027 · Goals in the Training title menu

Open the Training title menu and choose Goals. The permanent Overview / Goals selector has been removed. The optional Small Goals widget and existing Profile entry open the same Goals view. Back restores the originating screen. Focused Training offers Dashboard and Goals in its title menu.

Source v453 uses core, worker and manual `20270102-goals-title-menu-1` and optional viewer `20261230-retire-context-viewer-1`. Navigation-only change. Existing goal records, settings, widget layouts, database schemas and APIs remain compatible. Disposable browser checks cover menu entry, return navigation, the Small widget and offline goals. The owner operations guide records observed publication and backup results. Physical iPhone acceptance is pending.

## v454 · 2 January 2027 · One-tap skip in partner workouts

The date below the partner workout title now stands alone. Tap × on your own exercise tile to skip immediately. Tap + Join to restore completed sets and unfinished entries in the same program position. This uses the existing per-person exercise membership operation.

Source v454 uses core, manual and worker `20270102-partner-skip-1` and optional viewer `20261230-retire-context-viewer-1`. Web schema 8, native schema 6 and the presence API remain compatible. The web gate and disposable demo and two-account browser checks passed, including skipping with and without completed sets, rejoining, program order and reduced motion. An upgrade from v453 preserved an active set and replayed a pending offline edit. The owner operations guide records observed web publication and backup verification. Physical iPhone acceptance is pending.

## v455 · 2 January 2027 · Retire the Weekly review report

Removed the Training footer link, weekly comparison model, report sheet and report-only styles. The released shell and service worker omit the generator. The manual and Axo’s bundled guide and search edition 10 omit the retired topic. Older dashboard layouts can still load their remaining widgets. Weekly plans and workout history keep their existing behavior.

Source v455 uses core, manual and worker `20270102-training-footer-1` and optional viewer `20261230-retire-context-viewer-1`. Web schema 8, native schema 6, storage keys and APIs remain compatible. Disposable browser checks covered Training week, Goals, local guide search and upgrading from v454 with an active set and pending offline edit. See the owner operations guide for observed web publication and backup verification. Physical iPhone acceptance is pending.

## v456 · 2 January 2027 · Goals as a Training destination

Goals shares the Training toolbar, collapsible title and view menu with Templates and Basic Analytics. New opens goal creation. Use the title menu to switch destinations, including Dashboard in Focused mode. All goals returns from an individual goal to the list. The Dashboard shortcut, Profile widget and existing deep links open the same Training view.

Core, worker and manual use `20270102-goals-destination-1`. The optional viewer remains `20261230-retire-context-viewer-1`. Web schema 8, native schema 6, saved goals and APIs remain compatible. Disposable browser checks covered switching views, both widget entry points, creating, editing and archiving goals, offline use and a v455 upgrade with an active set and queued edit. The owner operations guide records verified private web publication and backup status. Physical iPhone acceptance is pending.

## v457 · 2 January 2027 · Actionable training cards in Axo

Ask “What’s on my plan today?” to see the scheduled exercises and open the workout logger. In Axo’s + menu, draft a workout or template from local exercises, or lay out saved templates by weekday. Save adds a draft to the appropriate library. Use this plan selects a saved week for the current dashboard preset. Starting from a scheduled card links the session to its plan. Reopening the card can resume it.

Core, manual and worker use `20270102-axo-training-cards-4`. The optional viewer uses `20261230-retire-context-viewer-1`. Web schema 8, native schema 6 and the existing save and sync APIs remain compatible. The chat stores typed drafts in the profile’s conversation history. Local training turns are excluded from Pro chat requests. Disposable browser checks covered explicit saving and activation, weekly and template library detail views, standalone and plan-linked workouts, offline resume, the preview menu, mocked Pro chat, mobile widths and a v456 upgrade with an active set and queued edit. The owner operations guide records verified publication and backup results. Physical iPhone acceptance is pending.

## v458 · 2 January 2027 · Weekday plan questions in Axo

“What was on my training plan on Friday?” resolves the local calendar date and returns a read-only card with the planned exercises and sets. Axo checks dated prescriptions and workout-start snapshots. If only the current repeating plan is available for a past date, the response identifies that source. The lookup supports relative days, weekdays, ISO dates and day follow-ups in both Help Search and Pro.

Source v458 uses core, worker and manual `20270102-axo-plan-dates-1`, optional viewer `20261230-retire-context-viewer-1`, web schema 8 and native schema 6. The existing store and sync APIs remain compatible. Disposable checks cover the reported prompt, source selection, year boundaries, offline behavior, Pro request isolation, chat and composer regressions, and a v457 upgrade with a queued edit. See the owner operations guide for observed publication and backup verification. Physical iPhone acceptance is pending.

## v459 · 2 January 2027 · Local calendar and time calculations in Axo

Axo resolves all seven weekday names and their abbreviations, named-month and ISO dates, relative dates, and calendar offsets. The same date resolver supplies dated plan cards and weekly draft placement. General calendar questions return a weekday and date. The local calculator supports elapsed durations, interval lengths and finish times. Calendar days use the device’s local dates. Ambiguous numeric dates and repeated or skipped local clock times ask for clarification.

Source v459 uses core, worker and manual `20270102-axo-calendar-2`, optional viewer `20261230-retire-context-viewer-1`, web schema 8 and native schema 6. No schema or API changes. Tests exercise all 49 reference/target weekday combinations, 731 consecutive dates, leap days, year rollover, midnight and daylight-saving transitions. Disposable browser checks cover schedule routing, private offline answers, chat and composer behavior, plus a v458 upgrade with a queued edit. See the owner operations guide for the observed web release and backup. Physical iPhone acceptance is pending.

## v460 · 2 January 2027 · Choose exercises when joining a partner

The Train together sheet opens directly to Exercises to add. Tappable rows show planned sets. A live selection count and Clear all control sit above the list. The full-width join button names the number of exercises, including Join without exercises when the selection is empty.

Source v460 uses core, worker and manual `20270102-join-exercises-1` and optional viewer `20261230-retire-context-viewer-1`. Web schema 8 and native schema 6 remain compatible with the existing APIs. Disposable browser checks cover empty and partial joins, connected partners, program order and an upgrade from v459 with an active session and queued edit. The owner operations guide records web publication and backup verification separately. Physical device acceptance is pending.

## v461 · 2 January 2027 · Read the selected weekly plan in Axo

“What is my weekly plan” displays the plan selected in Training as a read-only seven-day card. Tap any day to see its workouts, exercises and sets. Short weekday follow-ups use the displayed week. Questions about this, next or last week bring up the dated schedule. The lookup works locally in Help Search and Pro, including offline. Chat keeps the answer as it appeared when asked.

Source v461 uses core, worker and manual `20270102-axo-weekly-lookup-3`, optional viewer `20261230-retire-context-viewer-1`, web schema 8 and native schema 6. Existing APIs, saved plans and workout data remain compatible. Disposable browser checks cover the exact prompt, missing plan, weekday browsing and follow-ups, calendar-week scope, existing draft actions, unchanged library records, offline reload and exclusion from Pro requests. The v460 upgrade rehearsal uses an active workout and a queued edit. See the owner operations guide for actual publication and backup results. Physical iPhone acceptance is pending.

## v462 · 2 January 2027 · Conversational training-week questions in Axo

“What is this week looking like?” opens the calendar week from the local schedule. “What’s it look like?” repeats the week and day currently shown. A saved conversation with an older generic reply can recover from its previous weekly question. A fresh conversation asks whether the user means their training week. A change of subject ends the reference.

Source v462 uses core, worker and manual `20270102-axo-week-outlook-1` and optional viewer `20261230-retire-context-viewer-1`. Existing chat records, API, web schema 8 and native schema 6 remain compatible. Disposable browser coverage includes the screenshot wording in Pro, older transcripts, current and upcoming weeks, offline use, clarification and a change of subject. The upgrade rehearsal starts with v461, an active workout and a pending offline edit. The owner operations guide records actual publication and backup verification. Physical iPhone acceptance is pending.

## v463 · 2 January 2027 · Week-first training plan questions

“What is this weeks training plan” opens the locally scheduled calendar week. Axo reads the time range and the training subject in either order, with a straight, curly or omitted apostrophe. The same interpretation applies to an older chat’s follow-up and to named weekdays within the requested week.

Source v463 uses core, worker and manual `20270102-axo-week-phrases-1` and optional viewer `20261230-retire-context-viewer-1`. Web schema 8, native schema 6, stored chats and existing APIs remain compatible. Disposable tests cover the reported Pro message, 27 time-range and spelling combinations, dated prescriptions, offline follow-ups, unrelated topics and the v462 upgrade with a pending edit. The owner operations guide records publication and backup verification. Physical iPhone acceptance is pending.

## v464 · 2 January 2027 · Local Axo actions and intent matching

Axo can retrieve an exercise’s logged sets and its earlier sessions, report the active workout, match a scheduled day to completed training, open saved items, read personal goals and control the shared rest timer. Clear requests resolve on the device. An optional local MiniLM worker routes additional paraphrases using similarity and the margin over the next match. The app resolves record IDs and applies timer commands.

Core, worker and manual use `20270102-axo-harness-actions-8` with optional viewer `20261230-retire-context-viewer-1`. Web schema 8, native schema 6 and existing APIs remain compatible. The timer’s optional pause state uses the existing local storage record. Disposable tests cover all six actions, held-out utterances, ambiguous exercises, completion dates, saved navigation, timer pause and reload, offline lookup and provider isolation. The v463 upgrade rehearsal uses an active workout and pending edit. The owner operations guide records publication and backup verification. Physical iPhone acceptance is pending.

## v465 · 2 January 2027 · Guided training drafts and blue Axo messages

Axo can ask for the training focus, retain the requested days and build an editable weekly plan, session or reusable template from the existing program library. Weekly plans save with exercise snapshots. A template offers independent Save and Start workout actions. Sent messages use a deeper blue with white text.

Core, worker and manual use `20270102-axo-guided-drafts-2` with optional viewer `20261230-retire-context-viewer-1`. The existing exercise, template, session and weekly plan contracts remain compatible with web schema 8 and native schema 6. Disposable coverage includes clarification across reload, explicit prescriptions, independent saving and starting, optional program downloads, offline startup, bubble colors and an upgrade from v464 with a queued edit. The owner operations guide records web publication and backup verification. Physical iPhone acceptance is pending.

## v466 · 2 January 2027 · Live activity text in Axo

Axo shows Thinking… while waiting for a Pro reply, and names local work such as matching a request, searching the app guide or loading a program. A transient status follows the current conversation and clears when its result appears. The web chat client also understands explicit web-search start and finish events. The current private provider has no web-search tool configured.

Core, worker and manual use `20270102-axo-activity-line-2`; optional viewer `20261230-retire-context-viewer-1`. Existing chats, APIs, web schema 8 and native schema 6 remain compatible. Disposable browser coverage exercises real local program loading, streamed reply handoff, synthetic tool events, reduced motion and offline upgrade from v465. The owner operations guide records publication and backup verification. Physical iPhone acceptance is pending.

## v467 · 2 January 2027 · Personal exercise records in Axo

Questions such as “What’s my max bench?” look up the current profile’s Exercise Records. Axo can resolve a single-letter typo, ask which exercise variation was intended and open the source workout. For weight-and-rep exercises, it shows the heaviest logged working set and the estimated one-rep max with their source sets and dates. An earlier Pro text reply about a weekly plan or personal record can be rechecked locally while retaining the original conversation and unsent draft.

Core, worker and manual use `20270102-axo-lift-records-4`, with optional viewer `20261230-retire-context-viewer-1`. Existing workout data, saved chats, private APIs, web schema 8 and native schema 6 are compatible. Disposable regressions cover the reported questions, ambiguous lifts, prior sets versus records, provider isolation, old conversations and upgrade from v466 with a queued edit. The owner operations guide records publication and backup verification. Physical iPhone acceptance is pending.

## v468 · 2 January 2027 · Model-selected personal lookups in Axo Pro

The online private owner composer sends the submitted question and selected model to an owner-only routing endpoint. The model selects a typed function for records, exercise history, workout status, schedules, completion, library items, goals or timer status. The device resolves arguments, calculates results and renders its existing cards. A load comparison distinguishes exceeding a threshold from matching it. Saved records and result cards stay on the device for these requests. General conversations use the existing Pro chat transport. Help Search and supported offline lookups retain local routing.

Core, manual and worker use `20270102-axo-model-tools-2`, optional viewer `20261230-retire-context-viewer-1`. The additive route is compatible with earlier clients, saved chats, web schema 8 and native schema 6. Validation includes the web suite, malformed call and payload checks, Pro composer, synthetic owner workouts, the real provider selecting a bench comparison and a weekly schedule, and a v467 offline-queue upgrade. Publication and backup verification are recorded in the owner operations guide. Physical iPhone acceptance is pending.

## v469 · 2 January 2027 · Settings controls in Axo Pro

An owner can ask Axo Pro to read or change 11 on/off settings through the same controls used by Settings. The model selects a stable setting ID and an explicit on/off value from the question. The device applies the change. A repeated request keeps the current value. Undo works from saved chat, including offline, and checks whether someone has since changed that setting. For ambiguous timer commands Axo can clarify the choice between the running countdown and the saved preference.

Core, manual and worker use `20270102-axo-settings-3`. The optional viewer uses `20261230-retire-context-viewer-1`. Older clients receive the original tool list. Web schema 8, native schema 6 and existing workout records stay compatible. Disposable tests cover all registered switches, a moved preference store, the Settings screen, offline and stale Undo, real model routing and an upgrade from v468 with an active workout and pending edit. Two legacy exercise-editor checks also fail on v468 at obsolete tempo controls. The owner operations guide records publication and backup verification. Physical iPhone acceptance is pending.
