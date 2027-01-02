# Architecture and trust boundaries

## A workout through the system

1. Shared screens in `frontend/static/app.js` call WorkoutStore. The web implementation in `store.js` persists data and pending operations in IndexedDB.
2. In browser development the Python loopback server in `backend/server.py` exposes state, mutation, export and account routes. Web migrations and validation run in `backend/database.py`. Use one isolated database per test. The optional time projection requires an explicitly selected, already migrated external target. Leave it off. Tests use only a minimal SQL fixture.
3. For mobile, `native/prepare.mjs` packages the selected web release, substitutes the native store and updater, and bundles the bridge. `native/runtime.mjs` opens profile-specific SQLite via Capacitor. A fresh personal profile works locally. A server connection requires separate configuration, credentials and opt-in. No production sync is provisioned here.
4. Server conflicts and queued changes must remain recoverable. Tests cover retries and conflicts. Demo profiles have isolated storage. Never connect them to live accounts.
5. The [reference catalogue](../database/README.md#supplied-exercise-identity) is bundled for the browser and installed separately into native SQLite. The exercise ID remains the variant and history key. Display choices are local profile settings.

## Directory contract

The repository root remains the npm and Capacitor working directory. Xcode and Gradle stay at their standard top-level paths for plugin resolution. Relative links expose the single authored frontend, seed, migration and anatomy trees to existing tooling. Keep those links inside the checkout. The root server entry loads the backend. The build copies real files into native/dist. Generated paths, device data and signing material stay outside the index.

The existing web service has its own controller and data. This project does not operate it. Do not import its control scripts or credentials.

## Shared web Social

On account-enabled installations, the private service reads its bridge credential from the protected Accounts directory. It authenticates the current personal profile, checks onboarding consent, and forwards scoped invitations, community and presence commands to the PostgreSQL web service on loopback. PostgreSQL maps the private account ID and generation to a stable social identity. Standalone installations and demo spaces keep device storage. Earlier groups and connections remain available through the Social settings on the private app.

Single-use friend invites expire after seven days. The QR contains the same URL as the share action. The browser generates and reads the QR locally. The service stores the token digest, issuer, expiry and eventual recipient. Preview reads the inviter’s display name. On the private web app a successful preview retains the invitation in the receiving profile’s device-scoped Messages inbox. Acceptance creates both relationship directions in one transaction. The public web app can pass the invitation to the recipient’s Tailscale app. Personal access URLs and friendship tokens are issued separately.

The private app keeps each workout in its own SQLite space. It forwards the selected completed workout’s display fields and working sets when sharing. The PostgreSQL service applies audience checks for feeds and replies. Finishing offline queues an account-scoped audience update until workout sync succeeds. Private suspension changes are recorded alongside the local access change and retried on account activity. Each revision is applied at most once by the social service.

## Private web sharing

The account-enabled private web service supports earlier local connections. The browser uses `frontend/static/sharing.js` and `friend-presence.js`. The server routes POST `/api/accounts/presence` through `backend/presence.py` and `social_sharing.py`. Signed-in personal accounts must complete setup. One-use activity codes link each direction separately. Mutual links permit plan exchange, counts and individual check-in invitations. Disabling activity status is independent of these controls. Local previews, demo people, group posts, goals and profile widgets remain separate.

When two mutual contacts select each other as training partners, the live viewer requests set details for one partner. The server checks active sharing, a fresh workout pulse and the reciprocal choice on each request. It returns ordered set types, measurement values, recorded effort, completion flags and the previous comparable performance for each current set. Exercise notes, equipment setup and history identifiers stay private. Older clients can still read the planned and completed totals.

Train together uses the same temporary presence room. Existing selected exercise pairs are compatible with earlier clients. Clients supporting plans may start with an empty selection. Each new library occurrence has an ID, revision, ordered targets and one optional personal exercise ID per participant. Under the account lock, the server checks the active room and mutual permissions, validates shared set fields and rejects stale revisions. Joining binds only the caller’s slot. The first join freezes that plan for both. Repeated join requests for the same slot are idempotent.

Leaving one exercise marks only the caller’s bound slot as away. Its rows are excluded from the active room and partner detail projection. Rejoining clears the marker without recreating the exercise or changing the frozen targets. The personal exercise remains in the owner’s log throughout. These markers expire with the room. While away, the personal table shows checked rows in their original positions in the set order, including completed warm-ups. If none are checked it keeps the full preview. This filter only changes the rendered card. Rejoining restores the full table without a session write.

An optional pulse carries a room token, the timer preference and remaining seconds for the active rest. The service checks session and slot membership and returns the deadline on its own clock only in the partner room. Each client ticks locally. Progress ignores warm-ups and is recalculated from current rows. Profile switches compare displayed fields by row and column, honor reduced motion and never expose writable peer controls.

Each phone overlays its own history and stores unjoined drafts in profile-scoped local storage. Weights, completion, notes and equipment stay out of the shared prescription. Joining copies the draft into that phone’s active session with fresh personal set IDs. Normal offline logging and sync then apply. The other person’s table uses the live viewer’s read-only projection, including effort targets when available. Selection is local to each exercise. Joining and adding require a connection. Live room state expires on termination, revocation, service restart or timeout. Leaving retains existing logs and personal draft edits and discards untouched plans.

The account registry creates `social_preferences`, `social_rules`, `social_items` and `social_reports` additively. Identity follows the account generation. Plan sharing starts available between mutual connections. Connected friend totals and gym check-ins start off. The server rebuilds cards from catalogue IDs and validated prescriptions. Private notes, equipment, workout history, arbitrary attachments and custom exercises are excluded. An explicit save creates a new template or weekly plan through the existing store and sync path. Sending and check-ins require a connection and never enter the offline mutation queue.

A text or HTTP(S) link can start a mutual conversation. Replies use the existing social_replies table, nonce and hourly limit. Links render as external anchors and load when opened. The service does not retrieve previews. Plan cards retain their existing content restrictions. Local preview messages and cards live in memory.

A check-in identifies a public gym chosen for an active session and selected mutual recipients. No GPS is requested. Server memory holds the grant for up to 120 seconds between valid foreground pulses with a four-hour ceiling. The server rechecks active workouts before serving a venue. Stop, revocation, block and process restart can end access sooner. Map view loads an OpenStreetMap frame for the selected venue. That request exposes the map area and viewer network address to the provider. The list works without loading the frame.

Inbox reports go to the owner for manual review. Text checks and hourly limits are basic safeguards. An owner can dismiss reports, remove an item or suspend sharing. Copies already saved are independent. Server cards, receipts and report records persist in the account registry until explicit removal or maintenance. There is no automatic retention schedule or public moderation service. Review retention, deletion, moderation staffing, third-party maps and consent before any broader release. Do not infer public or native availability from the private deployment.

## Weekly plan library links

New downloaded plans retain an embedded prescription for compatibility with older clients and use a linked slot ID for each library assignment. The current client resolves those slots against active library templates. Catalogue previews can use the embedded prescription before saving. Deletion saves the affected plan revisions and the template deletion marker in one local batch. Legacy plan-owned workouts remain editable. Older downloaded plans offer a conversion action that preserves the saved prescription when creating the day template.
