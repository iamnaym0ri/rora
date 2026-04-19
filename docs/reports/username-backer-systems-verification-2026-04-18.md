# Username + Backer Systems Verification Pass

Date: 2026-04-18

Scope:
- Username signup gating
- Username reservation import, processing, confirmation, reopen-state transition, claim validation, support reissue, and expiration release
- Backer badge claim-code system, legacy/shared-key compatibility, and backer ads toggle readiness
- Railway/env readiness for launch sequencing

Method:
- Read `docs/parkingLot.md` and prior implementation reports before verification
- Reviewed the implemented code paths in backend and frontend
- Ran targeted live-database verification against temporary audit fixtures using `backend-logic/.env`
- Cleaned up all temporary audit rows after verification and confirmed cleanup counts returned to zero

Temporary audit fixtures used:
- Username source: `verification_audit_20260418_systemcheck`
- Backer code source: `verification_audit_20260418_backer_systemcheck`
- Cleanup status: verified removed from `username_reservation_requests`, `username_reservations`, and `backer_claim_codes`

## 1. Overall status

- Username reservation system: conditional go
- Backer claim-code system: conditional go in `codes_only`
- Backer ads toggle: no-go
- Full combined rollout: no-go until the blocker below is fixed

Short version:
- The username reservation stack is behaving correctly in live verification for import, ordering, fallback selection, claim-code validation, support reissue, and expiration release.
- The backer claim-code stack is behaving correctly for code generation, inspection, reservation, release, expired-reservation cleanup, and legacy/shared-key compatibility branches.
- The live production database is still missing `rora.backer_ads_disabled`, which blocks the backer ad-toggle feature from being production-ready.
- The existing-user backer redeem endpoint still bypasses `BACKER_CLAIM_MODE`, so `hybrid` or `shared_key` rollout would be inconsistent unless that route is fixed first.

## 2. What was verified successfully

### Username signup gating

- Reviewed the waitlist/public gating path and confirmed the backend exposes signup mode and enforces waitlist-only behavior in the signup-start and signup-complete flows.
- Reviewed the frontend register page and confirmed it reads backend signup mode, shows waitlist behavior when the backend says `waitlist_only`, and handles the backend `signup_waitlist_only` error path.
- Reviewed the login path and did not find a waitlist-only block on existing account logins.

### Username reservation import + processing

- Ran `node scripts/importUsernameReservationRequests.js --file=/tmp/verification_audit_20260418_systemcheck.csv --source=verification_audit_20260418_systemcheck` against live DB with six imported rows.
- Ran `node scripts/processUsernameReservations.js` against live DB and confirmed:
- `username_priority` requests were processed before `username_standard`
- lower backer number won within the same tier
- preferred username was chosen when available
- backup usernames were used in order when the preferred username collided
- real-account username collisions were rejected
- active reservation collisions were rejected
- Inserted an additional tightly constrained pending row and ran `node scripts/processUsernameReservations.js --tier=username_standard` to verify the `needs_followup` branch with all six candidates exhausted.
- Verified the generated `notes` text included exact rejection reasons like `taken_by_user` and `actively_reserved`.

Observed live outcomes from the audit fixture:
- Priority backer `10` claimed the shared preferred username.
- Priority backer `20` fell back to its first backup because the shared preferred name was already reserved by the earlier priority request.
- Standard backer `5` lost the shared preferred username despite a lower backer number, confirming tier precedence over raw backer-number ordering.
- Real username collision correctly fell back to a safe backup.
- Active reservation collision correctly fell back to a safe backup.
- Fully exhausted candidate set correctly became `needs_followup`.

### Username confirmation / reopen-state / claim validation

- Ran `EMAIL_SENDER_MODE=log node scripts/sendUsernameReservationConfirmations.js` and confirmed confirmation state can be marked without claim codes present.
- During that live run, one older audit reservation outside this audit source was also picked up because the script is global; its `confirmation_sent_at` was restored to its prior null state immediately after identification.
- Did not run `sendUsernameReopenInvites.js` live end-to-end because it is a global script and there was unrelated audit data in the same eligibility pool.
- Performed a scoped row-level reopen-state emulation using `allocateReservationClaimCode()` plus the same persisted fields the reopen script writes:
- `claim_code_hash`
- `claim_code_prefix`
- `claim_code_last4`
- `claim_window_started_at`
- `claim_deadline_at`
- `opening_invite_sent_at`
- Verified `validateReservationClaim()` accepted the scoped reopen-style `username/CLAIMCODE` pair before deadline.

### Username support reissue script

- Ran `node scripts/reissueUsernameReservationClaimCode.js --reservation-id=11 --no-email --json` and confirmed:
- it issued and stored a fresh claim code
- it returned the raw code in JSON mode
- it incremented reissue metadata
- it skipped email delivery cleanly with `--no-email`
- Verified runtime claim behavior:
- invalid code failed
- wrong username with a valid code failed
- correct username with the valid code succeeded
- Ran a second reissue and confirmed the old code was immediately invalid while the new code became the only valid one.

### Username expiration release

- Confirmed there were zero globally eligible expired username reservations before the release test.
- Forced one audit reservation into an expired claim window and ran:
- `node scripts/releaseExpiredUsernameReservations.js --reason=verification_expired_release`
- Verified the reservation moved to `released`.
- Verified the linked request row moved to `released`.
- Verified the released username became available again through `isUsernameAvailableForReservation()`.

### Backer claim-code system

- Ran `node scripts/generateBackerCodes.js --count=2 --source=verification_audit_20260418_backer_systemcheck --format=json` and confirmed new codes were inserted and raw fulfillment output was emitted.
- Ran `node scripts/manageBackerCodes.js --action=inspect --code=...` and confirmed inspection output matched the stored code row.
- Verified `validateBackerClaim()` in default `codes_only` mode accepted a generated code and returned the expected grant values.
- Verified `reserveBackerClaim()` reserved a code for a signup token and `releaseReservation()` returned it to `active`.
- Forced an expired backer-code reservation and ran `node scripts/manageBackerCodes.js --action=cleanup-reservations`, then confirmed the code returned to `active`.
- Verified `BACKER_CLAIM_MODE=shared_key` still accepts the configured legacy key and returns the expected backer grant values.
- Verified `BACKER_CLAIM_MODE=hybrid` still accepts and reserves a valid claim code through the unified `reserveBackerClaim()` path.

### Static verification / build health

- `backend-logic`: `npm run check:syntax` passed
- `rora-frontend`: `npx vite build` passed
- `rora-frontend`: `npx eslint src/pages/Register.jsx src/main/settings/SettingsPage.jsx` returned one warning only
- `backend-logic`: `node tests/confidence.mjs` failed one unrelated pre-existing check for missing migration `20260316000016_rora_rls.sql`

## 3. What could not be fully verified

- `sendUsernameReopenInvites.js` was not executed live end-to-end against only this audit dataset because it is a global one-shot script with no source filter, and there was other audit reservation data present in the same pool.
- The authenticated existing-user backer redemption route at `POST /cockpit/backer-badge/redeem` was not exercised end-to-end against a real live user because that would mutate a real account entitlement.
- The backer ads toggle API/UI was not exercised end-to-end because the live database is missing the required `rora.backer_ads_disabled` column.
- Full outbound email delivery via Resend was not exercised because mail verification was intentionally run in `EMAIL_SENDER_MODE=log`.

## 4. Issues found

### Blocker

1. Live DB is missing `rora.backer_ads_disabled`, but the shipping code already depends on it.

Files:
- `backend-logic/roraArch/services/backerAdsService.js:21`
- `backend-logic/roraArch/services/backerAdsService.js:96`
- `backend-logic/migrations/052_backer_ads_disabled_pref.sql:7`

Why this matters:
- The service reads and writes `backer_ads_disabled` directly.
- Live schema audit on 2026-04-18 showed that column does not currently exist on `rora`.
- That means the backer ads preference endpoints are not production-ready and will fail once exercised.

Recommended fix:
- Apply the intended SQL directly to live DB before rollout:

```sql
ALTER TABLE rora
  ADD COLUMN IF NOT EXISTS backer_ads_disabled boolean NOT NULL DEFAULT false;
```

- After applying it, smoke test the ads preference endpoints for a real backer account.

### High, conditional on rollout mode

2. Existing-user backer redemption bypasses `BACKER_CLAIM_MODE`, so `hybrid` and `shared_key` rollout would be inconsistent.

Files:
- `backend-logic/roraArch/mainController.js:1009`
- `backend-logic/roraArch/mainController.js:1011`
- `backend-logic/roraArch/contracts/backerClaimCode.js:397`
- `backend-logic/roraArch/contracts/backerClaimCode.js:436`
- `backend-logic/roraArch/services/authOnboardingService.js:602`
- `backend-logic/roraArch/services/authOnboardingService.js:937`

Why this matters:
- Signup flows use the unified `reserveBackerClaim()` path, which honors `BACKER_CLAIM_MODE`.
- The existing-user settings route calls `redeemClaimCode()` directly, which is code-only.
- If Railway is set to `hybrid` or `shared_key`, signup-time behavior and settings-time behavior diverge.

Recommended fix:
- Route existing-user redemption through a mode-aware path that mirrors `validateBackerClaim()` / `reserveBackerClaim()`, or
- keep production on `BACKER_CLAIM_MODE=codes_only` until that route is fixed.

### Low

3. There is still a frontend lint warning in the register page effect dependencies.

Files:
- `rora-frontend/src/pages/Register.jsx:402`

Why this matters:
- `npx eslint src/pages/Register.jsx src/main/settings/SettingsPage.jsx` still reports a `react-hooks/exhaustive-deps` warning for the effect around that area.
- Build still passes, so this is not a rollout blocker.

Recommended fix:
- Either include the missing dependency intentionally, or suppress the warning with an explicit comment after confirming the current dependency list is desired.

## 5. End-to-end operational checklist

1. Apply the live `backer_ads_disabled` SQL if the backer ads toggle is part of this rollout.
2. Decide and explicitly set `BACKER_CLAIM_MODE`.
3. If `BACKER_CLAIM_MODE` will be `hybrid` or `shared_key`, fix the existing-user redeem route before rollout.
4. Set `RORA_SIGNUP_MODE=waitlist_only` until the public reopen moment.
5. Set working mailer env vars and switch `EMAIL_SENDER_MODE` to a real sender before any real email run.
6. Import Kickstarter username reservations with `importUsernameReservationRequests.js`.
7. Process them with `processUsernameReservations.js`.
8. Review and resolve all `needs_followup` rows before sending confirmations.
9. Run `sendUsernameReservationConfirmations.js` once the reservation list is final.
10. On reopen day, switch `RORA_SIGNUP_MODE=public`.
11. Run `sendUsernameReopenInvites.js` once, with the real mailer configured.
12. Keep `reissueUsernameReservationClaimCode.js` available for support.
13. Schedule or periodically run `releaseExpiredUsernameReservations.js`.
14. For backer codes, generate and distribute codes, then periodically run `manageBackerCodes.js --action=cleanup-reservations`.
15. After the backer ads column exists, smoke test ads preference GET/POST with a real backer account.

## 6. Railway env vars to set

Required / recommended:
- `RORA_SIGNUP_MODE`
- `RORA_WAITLIST_URL`
- `BACKER_CLAIM_MODE`
- `EMAIL_SENDER_MODE`
- `RESEND_API_KEY`
- `EMAIL_FROM_ADDRESS`

Conditional / legacy:
- `KICKSTARTER_BACKER_KEY`

Frontend fallback:
- `VITE_WAITLIST_URL`

Recommended values right now:
- `RORA_SIGNUP_MODE=waitlist_only` before reopen, then `public` on launch
- `BACKER_CLAIM_MODE=codes_only` until the existing-user redeem route is made mode-aware
- `EMAIL_SENDER_MODE=resend` for real outbound mail
- Keep `KICKSTARTER_BACKER_KEY` only if you intentionally support `hybrid` or `shared_key`

Observed during this audit:
- Backend `.env` had `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, and `KICKSTARTER_BACKER_KEY`
- Backend `.env` did not contain explicit values for `RORA_SIGNUP_MODE`, `RORA_WAITLIST_URL`, `BACKER_CLAIM_MODE`, `EMAIL_SENDER_MODE`, `RESEND_API_KEY`, or `EMAIL_FROM_ADDRESS`
- With those env vars absent, the current code defaults effectively behave like `public`, `codes_only`, and `log`
- Frontend `.env` had backend and Supabase URLs/keys but did not include `VITE_WAITLIST_URL`

## 7. Final go / no-go recommendation

- Full combined rollout: no-go
- Username reservation rollout by itself: conditional go
- Backer badge code rollout in `codes_only`: conditional go
- Backer badge rollout in `hybrid` or `shared_key`: no-go until the existing-user redeem route is fixed
- Backer ads toggle rollout: no-go until the live DB column exists and the endpoint is smoke tested

Recommended release decision:
- If you need one single answer for the combined parking-lot scope today, the answer is no-go.
- If you split the rollout, the username system is the closest to ready.
- The fastest path to green is:
- apply the `backer_ads_disabled` column live
- keep `BACKER_CLAIM_MODE=codes_only`
- set the Railway env vars explicitly
- run final real-mail smoke checks at launch time
