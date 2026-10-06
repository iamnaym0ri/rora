# Step 0: root, bounded correlation and exact session preparation

This scoped receipt supports the coordinated Main physical-acceptance runbook read in full from `rora/docs/parking.md`. It does not declare website or physical acceptance complete. Observations occurred on 6 October UTC, still 5 October in the owner's timezone. Source reviewed: server local `a242928f5712dbf0f32c5e4f93c3eb9061271a4f`; live API source `4a2f0b542090ffe3f48935fae3b676febff0ebe4` at 02:37:50Z. The deployment owner must replace this pin with the final Step 0 deployment in each window receipt.

No messages, inbox actions, ordinary sign-ins, phone operations, account changes, session mutations or privileged moderation actions were performed. There is no active watcher. Only root session validation, health, controlled-account metadata and bounded collector reads were made. No migrations or production application changes belong to this helper receipt.

## Root: original expiry and subsequent verified reauthentication

The supplied existing operator storage state returned HTTP 401. A read-only lookup of that exact cookie's stored digest verified that the root session expired at `2026-10-06T02:21:29.962Z`; its last activity was `2026-10-05T20:33:47.648Z`, also beyond the four-hour inactivity limit. The root account remains active and the session is not marked invalidated. No substitute identity was created or requested.

The necessary external action is to privately reauthenticate the existing root operator and refresh the same operator-browser storage-state file. Credentials and the concealed portal location stay out of chat and reports. Recheck only after the owner confirms, then verify `/auth/me` reports active root and privately match that cookie to its actor and session row. Store only booleans/fingerprints in shared evidence. Revalidate immediately before the W-M action because this credential is time-bounded. The deployment lead has already asked for this private reauthentication; do not duplicate the request.

Sanitized evidence: `phase8b-main-physical-preflight-server-2026-10-05-evidence/root-session-preflight.json`. This is a historical failed preflight, not evidence that the replacement session is valid.

## Controlled session targets

The current live database has exactly one active, confirmed protocol-2 binding for each named account. Both stored session references join to one live session of the same account:

| Controlled phone | Installation database row | Account | Revision | Provider/environment | Session fingerprint |
| --- | --- | --- | --- | --- | --- |
| A16 | 1 | 30 | 21 | FCM/development | `5a16c7a01f85f29da87b` |
| iPhone | 2 | 28 | 19 | APNs/development | `0fcdf38f46e334f9f316` |

The fingerprint is SHA-256 of the stored session row key, shortened to 20 hex characters. It is a correlation label, never a bearer value. The exact installation ID, stored key, provider-token digest and revision are held only in the private session-binding target file. The original browser session file and phone accounts were untouched. These are server binding observations; the device leads still establish physical-device identity and installed source from their own evidence.

Refresh this mapping at the start of W-S and again after case 1's restoration. Do not reuse this preflight's row key after a new sign-in. Match the device lead's private installation identity to the exact server installation, and require the expected account/platform/provider/environment/protocol, live same-account session, confirmed binding and revision. If any check is ambiguous, stop that case without broadening the target.

## W-S: two genuinely different operations

The live-source behavior is confirmed:

- `DELETE /rora/main/account/sessions/:sessionId` accepts the stored key from the user's session list. It rejects the current session with `cannot_revoke_current`, deletes only the named session belonging to that ordinary account and detaches its binding in the same transaction, followed by a scoped retry pass. Use an ordinary session of account 28 to end the positively identified iPhone session; the privileged root session is a separate principal. The supported route is in `accountSecurityService.js` and uses `ProtectedSessionStore.deleteForUser`.
- Ordinary `/logout` uses `ProtectedSessionStore.signOut` with transactional binding revocation and a scoped follow-up. Password change/reset and revoke-others detach account-wide installations, so they are inappropriate substitutes for an exact one-session case.
- `pushRegistrationService.js` `transferOnce` moves an existing other-account provider-token holder only if its named old session has ended and the new requesting session is live. It conditionally matches the old account, revision and session label; a live old session yields a conflict. The new revision retires old queued work/display credentials and confirmation gates delivery. The unconfirmed-binding sweep does not detach an already-confirmed binding merely because its session ended.

For normal named revocation, collect before/after snapshots, call only the supported exact-session route in W-S, verify detached iPhone and unaffected A16, then restore account 28 through ordinary sign-in before case 2.

Only after `GO W-S REPLACEMENT`, pause the iPhone's autonomous requests, resolve its fresh exact binding/session target and open a bounded database transaction. Lock and recheck that exact installation and session row, matching the controlled account, current revision, session reference and confirmation state. Delete only the positively identified session row with both its exact stored key and `sess->'user'->>'id' = '28'` predicates; require exactly one deleted row. Do not invoke the normal revoke/logout helper and do not write the installation. If any guard or row count fails, roll back. Capture before/after binding metadata showing the installation, account, revision and provider-token digest were unchanged by setup, while the single session is absent. Retain exact keys and digests privately. Display credentials are stateless signed values; there is no server credential table or stored display-credential digest. The phone lead supplies its local generation/credential-digest comparison without exposing bearer values. A targeted delete avoids an expiry timestamp being extended by an already loaded request; the protected store's writes cannot reinsert a row it previously read.

Then the owner/iPhone controller performs ordinary sign-in as account 30. Correlate the real server transfer/revision with the phone lead's local generation and display-credential rotation evidence, stale request rejection and unchanged A16 binding. Owner/device observations prove the app session experience and delayed/new push behavior; database/API state does not prove sound or presentation. Restore iPhone 28 and A16 30, verify both bindings and accounts, and publish `W_S_DONE` only after restoration. Case 2 is an injected session end followed by real sign-in, not a natural thirty-day expiry claim.

## Bounded collectors and concrete outputs

The existing operator-only `backend-logic/scripts/mainAcceptanceCorrelationReadonly.mjs` is ready. Its six focused tests pass. A live 30-second historical preflight interval completed read-only, without truncated/unavailable sections; both API and dispatcher log reads worked. It emits no message bodies, credentials, portal paths, raw request URLs or raw logs. Account/installation state is collection-time state; retained rows and log timestamps do not reconstruct every historical event.

The only addition is `--report-ids <UUID,...>` for the W-M controlled profile report. Both reporter and `user_profile` subject must be in the explicit account allowlist, and report IDs must be explicitly supplied. Outputs contain report status and bounded resolution audit metadata. Actor and privileged-session identifiers are emitted only as full MD5 correlation fingerprints, which the operator privately compares with the freshly verified root actor/session; these fingerprints alone are not authentication proof. No note, allegation, profile content or audit payload is emitted. The existing post-only collector remains backward compatible for historical receipts; retired Main-post creation is not scheduled.

A real disposable PostgreSQL proof verifies the profile-report allowlist, both controlled accounts, subject type, lower/upper time bounds, audit fingerprints, privacy and unchanged report rows. The disposable database/container/network were removed. A live empty-fixture query verifies the new SQL against the current schema without creating a report.

For each `START W-*`, the lead records actual UTC start, one run label, controller, installed source/artifact receipts, deployed source, accounts and eventual fixture IDs. The collector remains stopped before that cue. Proposed run labels and concrete output names are `W-A-<UTC-start>-baseline.json`, `W-A-<UTC-start>-0001.json`, ... and `W-A-<UTC-start>-final.json`, repeated separately for W-I, W-S and W-M under the living server evidence directory. No previous collector is silently presumed active.

At the start, take a baseline current-state snapshot. During the window, run an explicit bounded loop at 60-second intervals, writing a new exclusive-create output file each time over `[actualStart, collectionTime)`. Stop when the owner/lead ends the named window, the controller pauses, the source differs from the frozen pin, a required collection fails, a section truncates, or 90 minutes elapse. After stop, write the final bounded snapshot and publish that the collector is stopped. If the window must continue, explicitly name and start a new segment; the script rejects any single interval over two hours. Read-only sampling during the real 10-minute notification interval must not call any authenticated phone/inbox endpoint. No collector changes the clock or manufactures expiry.

Concrete one-shot invocation, with the placeholders populated from the agreed baseline and actual cue (never include credentials in arguments):

```sh
node --env-file=/private/backend.env scripts/mainAcceptanceCorrelationReadonly.mjs \
  --run W-A-20261006T030000Z-0001 \
  --start 2026-10-06T03:00:00Z --end 2026-10-06T03:01:00Z \
  --accounts 28,30 --api-origin https://api.rorasocial.com \
  --expected-sha <frozen-deployed-source> \
  --api-deployment <actual-api-deployment-UUID> \
  --dispatcher-deployment <actual-dispatcher-deployment-UUID> \
  --out /private/evidence/W-A-20261006T030000Z-0001.json
```

The example timestamp is illustrative, not a reservation or an actual start. Add the actual controlled report UUID with `--report-ids` only for the named W-M fixture. Add owner-supplied NSE evidence with `--nse-file` after iOS provides it; that remains recorder evidence, not independent server phone observation. Add controlled adult 54 only after the owner confirms control/eligibility and the window lead explicitly expands the cohort. If unavailable, continue all two-account cases and record only the group-case dependency.

For W-M, the owner/device submits the honest `[8B test]` profile report. Privately fetch only its exact report ID with the supplied root, verify the reporter/subject/run note, and use the supported no-action resolution for a harmless test after the named cue. Record root-auth verification, response, report status and matching actor/session audit fingerprints. The existing resolution route's audit is best-effort: do not call a missing audit successful or manufacture an audit row. No bans, child-safety case or punitive action is needed.

## Receipt status

`ROOT_REAUTHENTICATED_2026-10-06T03:13:11Z; COLLECTORS_VERIFIED; EXACT_SESSION_IDENTIFICATION_PREPARED; WATCHERS_STOPPED`.

All W-A/W-I/W-S/W-M physical results remain pending. The deployment lead owns the final `SERVER_PREFLIGHT_READY` receipt, actual deployment pin and hold after private root reauthentication and shared website verification. This helper made no deployment.

Owner-authorized follow-up: the existing root signed in through the actual portal
at03:12:37Z; dashboard loaded. At03:13:11Z auth/me200 and exact private actor/session
match passed. The saved storage state was refreshed privately. No moderation action
or phone/account change was performed. Original expired-session proof above remains
historical; its required private reauthentication is now complete. See the living
server report and `phase8b-product-readiness-server-2026-10-05-evidence/step0-root-reauthenticated.json`.
