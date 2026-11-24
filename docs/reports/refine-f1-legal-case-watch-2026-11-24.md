# F1: rora-Server's legal-case deadline reminder runs again (#2745, 24 Nov 2026)

Owner (24 Nov): "we can fix that server's legal case reminders." This is option (b) of finding F1 in
`docs/reports/refine-2219z-legal-activation-server-2026-11-23.md` §6. The work is local to rora-Server: no production
deploy, no environment variable, and no secret file was created or copied.

## Result

| Item | State | Evidence |
|---|---|---|
| 1. Lazy database import in the email sender | **fixed** | `ef2f4fafc` `backend-logic/roraArch/services/emailSender.js:24` `resolveSenderMode()` |
| 2. Checkout moved to current main + the code-only change | **fixed** | `~/projects/rora` on local branch `legal-case-watch` = `ef2f4fafc` (parent `0cc2842b2` = `origin/main`), clean, no `.env` |
| 3a. Unit restarted, 3 consecutive runs succeed | **fixed** | 08:03:09Z, 08:09:09Z, 08:15:09Z: `Legal deadline check complete`, `Result=success`, `ExecMainStatus=0` |
| 3b. `watch-status.json` fresh | **fixed** | `lastRunAt 2026-11-24T08:15:09.346Z`, `nextDueAt 08:20:09Z`, active 0, emitted 0, failed 0 |
| 3c. Dry-run deadline computes correctly | **verified** | §3 |
| 3d. Alerts the operator through the same path as before | **verified** | §4 |
| 4. `absence_and_removal`: F1 part resolved | **recorded** | activation tracker row 10, O6 step and §6 F1; the flag stays `false` until the owner's O6 cover line |

## 1. Cause (two faults, one after the other)

- **From 19 Nov 23:47Z: import failure.** `scripts/watchLegalCases.mjs` → `shared/legalCaseAlerts.js` →
  `roraArch/services/emailSender.js` imported `contracts/systemSettings.js` statically → `shared/db.js`, which throws
  `Missing required environment variable: SUPABASE_URL` at import. The unit's environment
  (`~/.config/rora/legal-case-watch.env`) has never named a database: it holds the case directory, the alert switch and
  recipient, and the Resend sender. Until 19 Nov, `dotenv` in `db.js` loaded `~/projects/rora/backend-logic/.env`. That
  file went away, so every run died before any deadline was assessed.
- **From 5 Nov 19:30 local: a stale index lock (found in this turn).** A run at 19:30:02 on 5 Nov created
  `.case-index-lock/` and an empty `cases.<uuid>.tmp`, then died before its `finally` removed them, most likely when the
  machine shut down (the current boot is 19 Nov 15:31 local). `withCaseIndex()` takes the lock with `mkdir` and never
  steals one ("a crashed holder is an explicit operator repair"). So every later run would have failed with `EEXIST`,
  even with the import fixed. This explains why `watch-status.json` stopped on 5 Nov, two weeks before the `.env` went.

## 2. The fix

- `emailSender.js`: `resolveSenderMode()`. With `SUPABASE_URL` set, it dynamically imports `resolveEmailSenderMode()`
  exactly as before, so the `system_settings` value still wins. With no database, it uses `EMAIL_SENDER_MODE`, else
  `"log"`: the same result as an unset system setting. Both `sendVerificationEmail` and `sendTransactionalEmail` use it.
  No request/response or function signature changed. The API always has `SUPABASE_URL`, so its behaviour is unchanged.
- `shared/legal/release.json`: the `emailSender.js` binding was re-recorded.
  `assertLegalArtifactIntegrity({verifySources:true})` PASS, with 358 bindings.
- Operator repair: before the restart, the empty `.case-index-lock/` (mtime 2026-11-05 19:30:02 local) and the 0-byte
  `cases.<uuid>.tmp` were removed. No watch process was alive. `cases.jsonl` holds 0 cases and the tmp held 0 bytes,
  so nothing was lost. No case file was read into this report.

## 3. Dry run: the deadline (`~/rora-refine/f1/dryrun.mjs`, run with the unit's Node, checkout and env file)

A synthetic intimate-image case (no register write):

- Valid notice `2026-11-24T07:30:47.198Z` → `qualifyRemoval` deadline `2026-11-26T07:30:47.198Z` = receipt + 48 h
  (**correct**).
- `assessCaseAlerts`: at 13 h before, active 0 (outside the 12-hour window). At 6 h before, 1 alert,
  `deadline_approaching`. At 1 s after, 1 alert, `overdue`. Every alert carries the computed deadline.
- A privacy case without a deadline: 1 alert (`assessment_needed`).

## 4. The alert path, same as before

- Before (with the `.env`): `emitLegalCaseAlert` → `sendTransactionalEmail` → mode from production
  `system_settings.email_sender_mode`, which is `"resend"` (read-only now: set 2026-09-09 22:17:32Z) → Resend.
- Now (no database): the same chain; the mode comes from the unit's `EMAIL_SENDER_MODE=resend`. This dry run called
  `emitLegalCaseAlert` with its defaults (the unit's `RORA_LEGAL_ALERT_SEND`/`RORA_LEGAL_ALERT_TO`). `axios.post` was
  captured, the Resend key was replaced with a dummy, and a dead proxy was set, so **no email was sent**.
  Result `{sent:true}`, 1 POST to `https://api.resend.com/emails`, recipient = the configured operator address,
  from = `EMAIL_FROM_ADDRESS`, bearer present, subject "Rora: restricted case review required". The text carries the
  reference and deadline only, with no contact or message references.
- On a delivery failure, the run exits 1 and the alert retries with backoff (unchanged).

## 5. Tests

- `npx vitest run tests/emailSenderLazyDatabase.test.mjs tests/legalCaseAlerts.test.mjs tests/legalCaseWorkflow.test.mjs`:
  3 files, 9 tests passed. The new file covers three cases: a child process with no DB imports the sender (resend or
  log by env); the real `watchLegalCases.mjs` runs DB-less to the sender and writes `watch-status.json`; with a
  database, the system setting still decides.
- `SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/controlPlaneVerseSupportLifecycle.test.mjs
  tests/privilegeRouteContracts.test.mjs tests/systemSettingsRealtime.test.mjs tests/mediaOperatorAlert.test.mjs
  tests/takedownRequests.test.mjs` (the suites that mock `systemSettings` or call the sender): 5 files, 114 tests passed.
- Legal integrity: PASS (358).

## 6. Notes

- The timer fires every ~6 min: `OnUnitActiveSec=5min` plus systemd's default 1-minute `AccuracySec`. The unit file
  was not changed.
- `rora-privacy-delivery-expiry.service` runs from the same checkout. It also succeeded after the move (08:15:09Z).
- The checkout is on the local branch `legal-case-watch`. After the next release carries `ef2f4fafc` into `main`:
  `git switch main && git merge --ff-only origin/main`, then the branch can be deleted.
- Not changed: production, any environment variable, the unit files, and the TAKE IT DOWN production alerts.
