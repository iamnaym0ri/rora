# Username Reservation Claim-Code Lifecycle Follow-Up

Date: 2026-04-17
Spec: `docs/parkingLot.md`
Prior implementation report reviewed first: `docs/reports/kickstarter-username-reservation-2026-04-17.md`

This pass refines the already-built Kickstarter username reservation flow so
claim codes are no longer generated during reservation processing and lost to
stdout. Reservation codes are now created only when the reopen invite is sent.

---

## 1. What changed

- `processUsernameReservations.js` now creates reservation rows without
  generating a claim code.
- `sendUsernameReservationConfirmations.js` still sends the first
  confirmation email, but its messaging now clearly says the code will arrive
  later when Rora reopens.
- `sendUsernameReopenInvites.js` now generates a fresh one-time claim code at
  send time, stores only `claim_code_hash` plus `claim_code_prefix` and
  `claim_code_last4`, sets the 30-day claim window, and emails the raw code.
- `usernameReservation.js` now exposes
  `allocateReservationClaimCode()` so reopen-time issuance uses one shared
  helper for generation + uniqueness checks.
- `051_username_reservations.sql` now allows reservation rows to exist before
  a code is issued by making `claim_code_hash` nullable while keeping it
  unique when present.
- The older implementation report's operator runbook was updated so it no
  longer tells operators to capture stdout claim-code artifacts.

---

## 2. Files changed and why

- `backend-logic/roraArch/contracts/usernameReservation.js`
  Added `allocateReservationClaimCode()` and clarified the lifecycle comments
  so the contract explicitly supports reserved rows with no claim code yet.

- `backend-logic/scripts/processUsernameReservations.js`
  Removed all processing-time claim-code generation, hashing, and stdout JSON
  emission. The script now only reserves the username and updates the linked
  request row.

- `backend-logic/scripts/sendUsernameReservationConfirmations.js`
  Updated the confirmation copy so it promises a later reopen email with the
  one-time code instead of referring to an earlier out-of-band delivery.

- `backend-logic/scripts/sendUsernameReopenInvites.js`
  Added reopen-time code issuance, DB persistence of hash/prefix/last4, and
  updated email content showing the exact `username/CLAIMCODE` value to enter
  during public signup.

- `backend-logic/migrations/051_username_reservations.sql`
  Updated the repo schema definition to reflect the new lifecycle: claim-code
  fields can be empty until reopen.

- `docs/reports/kickstarter-username-reservation-2026-04-17.md`
  Updated the operator runbook and edge-case notes so repo documentation no
  longer treats stdout as the source of truth for claim codes.

---

## 3. Live database work

The production database did not yet have
`public.username_reservation_requests` or
`public.username_reservations` at the start of this pass. That meant the
follow-up schema work could be applied directly with the corrected shape
instead of altering an already-populated table.

Applied to the live production database through `backend-logic/.env`:

- created `username_reservation_requests`
- created `username_reservations`
- kept the active-username partial unique index
- enabled RLS with service-role-only access
- made `claim_code_hash` nullable while keeping uniqueness when present

No new repo migration file was added for this follow-up because the repo rules
prefer direct live SQL for small and medium Supabase schema changes.

---

## 4. Behavioral notes

- Reservations may now sit in `status='reserved'` with
  `claim_code_hash = null` until reopen.
- Claim validation still works off the latest stored hash. Until a reopen
  invite issues a code, `username/CLAIMCODE` attempts simply do not match any
  reservation.
- Reopen invites now prepare the code hash in the DB before the email send and
  mark `opening_invite_sent_at` only after the email succeeds. If email send
  fails, the next run can overwrite the prepared code with a fresh one because
  the row still has `opening_invite_sent_at IS NULL`.
- The reservation-processing flow no longer depends on capturing stdout.

---

## 5. Verification

Concrete verification performed:

1. Read the prior implementation report first, then inspected the live schema
   assumptions in code and in the production database.
2. Confirmed the production database initially had neither reservation table.
3. Applied the corrected reservation schema directly to production.
4. Verified the live column shape afterward:
   - `claim_code_hash` is nullable
   - `claim_code_prefix` is nullable
   - `claim_code_last4` is nullable
5. Ran a focused live-data exercise with dummy reservation rows under a
   temporary verification source to confirm:
   - reservation processing can create a reservation with no claim code
   - confirmation handling does not require a code
   - reopen-time issuance stores hash/prefix/last4 and starts the 30-day
     claim window
   - claim validation accepts the newly issued reopen-time code and rejects
     wrong usernames/codes
   - release logic still transitions expired reserved rows to `released`
6. Ran syntax checks on the changed backend files.
7. Deleted the temporary verification rows from production after the checks.

Key commands executed:

```bash
cd /home/iamnaym0ri/projects/rora
node --check backend-logic/roraArch/contracts/usernameReservation.js
node --check backend-logic/scripts/processUsernameReservations.js
node --check backend-logic/scripts/sendUsernameReservationConfirmations.js
node --check backend-logic/scripts/sendUsernameReopenInvites.js

cd /home/iamnaym0ri/projects/rora/backend-logic
node scripts/processUsernameReservations.js --tier=username_priority --limit=1
EMAIL_SENDER_MODE=log node scripts/sendUsernameReservationConfirmations.js --limit=1
EMAIL_SENDER_MODE=log node scripts/sendUsernameReopenInvites.js --days=30 --limit=1
node scripts/releaseExpiredUsernameReservations.js --reason=verification_cleanup
npm run check:syntax
```

An inline Node/pg script was also executed from `backend-logic/` to apply
`migrations/051_username_reservations.sql` directly through `DATABASE_URL`.

---

## 6. Status

Fixed:

- processing-time claim-code generation
- stdout/raw-code operational dependency
- confirmation email wording that implied the code had already been delivered
- reopen invite flow not being the source of truth for code issuance
- schema mismatch that prevented reservations from existing before code issue

Deferred:

- a dedicated support-side "reissue claim code" script was left out of this
  pass to keep the diff small and low-risk; the shared allocation helper now
  makes that straightforward later if needed

Audit mismatch:

- the prior report described live behavior as if the reservation tables
  already existed in production; during this pass, production still lacked
  both reservation tables, so the schema had to be applied before verification
