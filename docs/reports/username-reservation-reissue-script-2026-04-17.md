# Username Reservation Support Reissue Script

Date: 2026-04-17
Spec: `docs/parkingLot.md`

This pass adds the support/operator script requested in the parking-lot follow-up:
`backend-logic/scripts/reissueUsernameReservationClaimCode.js`

It reissues a fresh username reservation claim code for an eligible
`username_reservations` row without changing the public signup flow or the
general reservation lifecycle.

---

## 1. What changed

Fixed:

- Added `backend-logic/scripts/reissueUsernameReservationClaimCode.js`
- Supports lookup by `--reservation-id` or `--email`
- Validates the reservation is still eligible before reissuing
- Uses the shared `allocateReservationClaimCode()` helper from
  `usernameReservation.js`
- Replaces `claim_code_hash`, `claim_code_prefix`, and `claim_code_last4`
- Stores lightweight support audit data inside `username_reservations.metadata`
  using:
  - `reissue_count`
  - `last_reissued_at`
  - `last_reissue_reason`
  - `last_reissued_by` when `--reissued-by` is supplied
- Supports:
  - `--dry-run`
  - `--no-email`
  - `--json`
- Sends the new code with the existing transactional email helper unless
  `--no-email` is used

Partially fixed:

- The script supports machine-readable `--json` output, but because the wider
  backend currently logs Supabase startup on import, the script suppresses
  logger output in JSON mode by setting `LOG_LEVEL=silent` before dynamically
  importing backend dependencies. That keeps JSON mode clean without changing
  shared backend startup behavior.

Deferred:

- No separate support dashboard or admin UI
- No schema widening for dedicated reissue columns because `metadata` already
  cleanly supports the needed audit trail

Audit mismatch:

- None found in this pass beyond the already-known in-flight/uncommitted repo
  state

---

## 2. Files changed

- `backend-logic/scripts/reissueUsernameReservationClaimCode.js`
  New support/operator script implementing lookup, eligibility checks,
  code replacement, optional email delivery, and JSON/human output modes.

No schema changes were needed in this pass.

---

## 3. CLI usage

Examples:

```bash
# dry run by email
node backend-logic/scripts/reissueUsernameReservationClaimCode.js \
  --email=user@example.com \
  --dry-run

# live reissue by reservation id, send email
node backend-logic/scripts/reissueUsernameReservationClaimCode.js \
  --reservation-id=42 \
  --reason=lost_code

# live reissue without sending email
node backend-logic/scripts/reissueUsernameReservationClaimCode.js \
  --reservation-id=42 \
  --reason=manual_support_followup \
  --no-email

# machine-readable JSON output
node backend-logic/scripts/reissueUsernameReservationClaimCode.js \
  --reservation-id=42 \
  --json
```

Optional:

```bash
node backend-logic/scripts/reissueUsernameReservationClaimCode.js \
  --reservation-id=42 \
  --reason=lost_code \
  --reissued-by=support@rora.example
```

---

## 4. Behavior

Lookup rules:

- exactly one of `--reservation-id` or `--email` must be provided
- email lookup fails safely when multiple reserved rows match the same email

Eligibility rules:

- reservation must exist
- reservation must be `status='reserved'`
- reservation must not already be claimed
- reservation must not be released / expired / cancelled
- reservation must still be within the claim window when a deadline exists
- reservation must have a real reserved username
- email must exist unless `--no-email` is used

Safe ordering:

1. allocate a fresh code
2. replace the stored hash/prefix/last4
3. update metadata audit info
4. send email unless `--no-email`

If email send fails:

- the new stored code remains valid
- the script exits non-zero
- the raw code is surfaced in output so support can retry intentionally

---

## 5. Verification

Concrete verification completed against temporary dummy rows in the live
database, then cleaned up:

1. `--dry-run --email=... --json` returned a clean preview and did not write
   the reservation row
2. live `--reservation-id=... --no-email --json` replaced the stored hash and
   returned the new raw code
3. the previous code became invalid after replacement
4. the new code validated successfully through the normal
   `validateReservationClaim({ username, claimCode })` contract path
5. claimed reservation lookup failed safely
6. released reservation lookup failed safely
7. multiple-match email lookup failed safely
8. live email path worked with `EMAIL_SENDER_MODE=log`
9. metadata audit fields updated cleanly across reissues
10. temporary verification rows were deleted afterward
11. live reservation table count returned to `0` after cleanup

Syntax checks run:

```bash
cd /home/iamnaym0ri/projects/rora
node --check backend-logic/scripts/reissueUsernameReservationClaimCode.js
node --check backend-logic/roraArch/contracts/usernameReservation.js

cd /home/iamnaym0ri/projects/rora/backend-logic
npm run check:syntax
```

Unrelated pre-existing repo/test noise:

- the repo still contains unrelated modified/untracked files from earlier
  in-flight work; this pass did not revert or reshape them
