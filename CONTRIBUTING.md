# Working together

Start from main in this repository only. Create a topic branch, keep changes focused and open a pull request. Include the problem, changed behaviour, checks and limitations, data compatibility and rollback plan. Obtain review before merging. Never merge the historical repository or attach personal records, logs or device captures. Store credentials in local credential storage. This is a review convention, not server-enforced branch protection.

## Checks

- Run `npm ci`, then `npm test` from the root. This audits Git paths and content, builds immutable assets, checks packaged references, runs UI contracts, native tests, Python discovery and non-browser JS tests. Use an isolated checkout. Test servers need free loopback ports. Python's optional personal CSV test stays skipped by default.
- `npm run test:browser` adds Chromium checks for the gallery, keypad, sync UI, setup and demo profiles. Install Google Chrome at its default macOS location. These tests exercise the packaged UI via disposable bridges. Run the relevant feature checks as well.
- `npm run test:strict` requires a fully green suite. As of the v385 exercise release checks, the regression baseline has 54 failing JS cases in [the failure register](tests/known-failures.txt). All were observed before migration. They include incomplete mock dependencies and older assertions for planner, mapping and widget behaviour. Some may represent real defects. Default comparison flags new failing names or reduced test totals, prints all failures and still runs the registered tests. Review failure causes even when a name is unchanged. Retire resolved entries. Do not expand the register to hide regressions.
- Before publishing inspect staged files, commit history and package contents manually. The scanner is heuristic. Run `python3 -B scripts/audit.py --history --package native/dist`. Release builds also need the separate Apple review.
- Use `PYTHONPATH=.:backend:tests python3 -B -m unittest test_backend` for a focused server run. Native checks use `npm run test:native`. Consult ui/README.md before changing shared controls.

## Exercise upgrade and recovery tests

In an isolated, clean checkout with the local v375 and v384 Git history, run `npm ci`, `npm run test:web`, then `npm run test:exercise-recovery`. The last command uses temporary exports of committed sources, local servers, Chrome profiles and synthetic SQLite files. It does not read a device profile or modify the service. Run it with the current web shell built and committed so the temporary recovery copy is equivalent.

The rehearsal starts before the exercise identity catalogue, upgrades to the current shell and stages v384 behaviour under a fresh temporary release ID. It saves an active workout edit on that fallback, returns to a separately versioned current build, checks repeated offline starts and replays the queue. A separate two-client run resolves both conflict choices and simulates a lost completion receipt. The native check uses the v384 reader to verify that an old binary refuses a cold copy of the migrated profile.

Run `npm run test:browser` for the packaged profile, setup, sync, keypad and UI checks. For an exercise release, also run the affected library, collection, alias, import and muscle mapping browser tests. Use `QA_PREVIOUS_ROOT` with `tests/test_exercise_identity_browser.cjs` for a specific earlier built checkout.

## Recovery

Restore a reviewed commit into a fresh clone, use the lockfile and rebuild. Check schema compatibility and test on synthetic data before any rollback. Recover earlier behaviour via a new commit and new asset IDs. Never rewind shared history, discard device queues or replace personal databases.
