# Kickstarter Username Reservation + Waitlist-Only Signup Mode + Backer Ad Toggle

Date: 2026-04-17
Spec: `docs/parking3.md`

This report summarizes the full implementation of the Rora Kickstarter
username reservation system, the temporary waitlist-only signup phase, the
public reservation-claim flow, and the permanent ad-toggle privilege for
verified backers.

---

## 1. Summary of what changed

### New backend surface
- Two new tables (`username_reservation_requests`, `username_reservations`).
- A new shared contract module owning claim-code hashing, username
  normalization, `username/CLAIMCODE` parsing, availability checks, and
  atomic claim marking.
- A new `backer_ads_disabled` column on `rora` plus a contract, service, and
  two routes for the permanent ad-toggle privilege.
- Five operator scripts covering import -> process -> confirm -> reopen ->
  release.
- A public `GET /rora/main/auth/signup/mode` endpoint that the frontend uses
  to decide whether to show the waitlist overlay.
- A generic `sendTransactionalEmail` helper that reuses the existing Resend
  wiring.

### Patched backend flows
- `authOnboardingService.signupStart`, `signupCompleteProfile`,
  `oauthCompleteProfile`, and the new-user branch of `handleOAuthCallback`
  all consult `isWaitlistOnly()`; they return `signup_waitlist_only` (403 on
  JSON endpoints, an error-redirect query param on OAuth).
- `signupCompleteProfile` and `oauthCompleteProfile` now parse raw username
  input for a `username/CLAIMCODE` reservation claim, validate it against
  the reservations table, create the account with only the canonical
  username, and mark the reservation `claimed`. When no claim code is
  given, they reject usernames that are actively reserved with
  `username_unavailable`.
- Legacy `identityService.register` (dev-only; 410 in prod) also enforces
  `signup_waitlist_only` as a belt-and-suspenders guard.
- `buildSessionUser` now emits `backerAdsDisabled` so frontends get the
  current preference with every session payload.

### Frontend
- `Register.jsx` fetches `/rora/main/auth/signup/mode` on mount and renders
  a centered waitlist overlay with a `Join the waitlist` CTA plus an
  `I already have an account` link when mode is `waitlist_only`. The
  overlay completely replaces the form; login is untouched.
- The step-three username input accepts a `username/CLAIMCODE` reservation
  attempt; the frontend parses on the last slash and validates only the
  username portion, letting the backend run the full reservation check.
- A small helper line under the username field tells Kickstarter backers
  how to enter their reserved username.
- `SettingsPage.jsx` shows a "Hide ads" toggle inside the existing Backer
  Badge section, visible only when `user.isBacker` is true. Flipping the
  toggle hits `POST /rora/main/ads/preference` and refreshes session state.

### Verification
- `npm run check:syntax` (backend) — passes.
- `npx vite build` (frontend) — passes.
- `npx eslint src/pages/Register.jsx src/main/settings/SettingsPage.jsx` —
  no new errors. One pre-existing `react-hooks/exhaustive-deps` warning at
  `Register.jsx:402` is unrelated and untouched by this pass.

---

## 2. Files added

### Migrations
- `backend-logic/migrations/051_username_reservations.sql` — the full
  schema for both reservation tables. Active-reservation uniqueness is
  enforced with a partial unique index on `username_normalized` WHERE
  `status IN ('reserved','claimed')`, so released/expired rows never
  permanently block reuse. RLS is enabled with a service-role-bypass
  policy. Includes updated_at triggers and an FK from requests ->
  reservations.
- `backend-logic/migrations/052_backer_ads_disabled_pref.sql` — adds
  `backer_ads_disabled boolean NOT NULL DEFAULT false` on `rora`. New
  accounts pick up the default without any code changes.

### Contracts (pure, no side effects beyond DB reads they own)
- `backend-logic/roraArch/contracts/usernameReservation.js` — single
  source of truth for: signup-mode env (`RORA_SIGNUP_MODE`), claim-code
  normalize/hash/generate, `username/CLAIMCODE` parsing on the last
  slash, stateless `validateReservationClaim`, atomic
  `markReservationClaimed` (only transitions `reserved -> claimed`),
  plus `isUsernameActivelyReserved` and
  `isUsernameAvailableForReservation` helpers used by the processing
  script. Claim codes are generated as `RSRV-XXXX-XXXX-XXXX` over the
  same ambiguity-free alphabet as backer badge codes but with a distinct
  prefix.
- `backend-logic/roraArch/contracts/backerAdsPreference.js` — defines
  `canToggleBackerAds` (gated on canonical `is_backer`, not badge
  display), `readBackerAdsDisabled`, and
  `shouldRenderAdsForSessionUser` for future ad surfaces.

### Services
- `backend-logic/roraArch/services/backerAdsService.js` — owns
  `getAdsPreference` and `setAdsPreference`. Entitlement is verified
  against the DB row, never the session cache. Non-backers get 403
  `backer_privilege_required`; the column is never touched for
  non-backers.

### Operator scripts
- `backend-logic/scripts/importUsernameReservationRequests.js` — reads a
  normalized CSV and upserts rows into `username_reservation_requests`.
- `backend-logic/scripts/processUsernameReservations.js` — converts
  pending requests to reservations in priority-then-backer-number order.
- `backend-logic/scripts/sendUsernameReservationConfirmations.js` —
  sends the first confirmation email per reservation via Resend.
- `backend-logic/scripts/sendUsernameReopenInvites.js` — at reopen, issues a
  fresh claim code, stores only its hash/prefix/last4, marks the 30-day
  claim window, and sends the invite email.
- `backend-logic/scripts/releaseExpiredUsernameReservations.js` — releases
  any reservation whose `claim_deadline_at` is in the past.

---

## 3. Files modified

- `backend-logic/roraArch/contracts/sessionUser.js`
  Added `backerAdsDisabled` to the session user payload via
  `readBackerAdsDisabled`. Everything that uses `buildSessionUser`
  (password signup, OAuth signup, login, session refresh) now carries the
  preference forward automatically.

- `backend-logic/roraArch/services/authOnboardingService.js`
  - Imports from the new `usernameReservation` contract.
  - `signupStart` gates on `isWaitlistOnly()` and returns
    `signup_waitlist_only` (403).
  - `signupCompleteProfile`: gates on waitlist mode, parses
    `username/CLAIMCODE`, routes claim attempts through
    `validateReservationClaim`, creates users with the canonical
    username, and calls `markReservationClaimed` after success (non-fatal
    on failure — the user exists either way; operators can re-sync).
    When no claim code is given, it calls `isUsernameActivelyReserved`
    and rejects reserved names with `username_unavailable`.
  - `handleOAuthCallback`: in waitlist_only mode, the new-user branch
    redirects to the login screen with `?error=signup_waitlist_only`
    instead of creating a pending OAuth signup.
  - `oauthCompleteProfile`: same waitlist gate + claim-flow treatment as
    the password path.

- `backend-logic/roraArch/services/identityService.js`
  Legacy `register` (410 in prod, dev shortcut otherwise) also enforces
  `signup_waitlist_only`.

- `backend-logic/roraArch/services/emailSender.js`
  Added `sendTransactionalEmail({to, subject, text, html, purpose})`
  following the same MODE rules as `sendVerificationEmail`. Reservation
  scripts use it.

- `backend-logic/roraArch/mainController.js`
  - Public `GET /rora/main/auth/signup/mode`: returns
    `{ mode, waitlistUrl }` with zero auth. Defaults to `public` if the
    env var is unset or invalid.
  - `GET /rora/main/ads/preference` and `POST /rora/main/ads/preference`
    (both auth-required).

- `rora-frontend/src/pages/Register.jsx`
  - Fetches signup mode on mount. While the fetch is in flight,
    `signupMode === null` keeps the form from briefly flashing.
  - Renders a centered waitlist overlay with a `Join the waitlist` CTA
    (opens `waitlistUrl`, defaulting to `https://join.rorasocial.com`)
    plus an `I already have an account` link when mode is
    `waitlist_only`.
  - Step 3 username input parses an optional `username/CLAIMCODE`
    reservation attempt (last-slash split). The frontend validator runs
    against the username portion only; the backend runs the full
    reservation check.
  - Added a helper line under the username field for reserved backers.
  - Error handling honors the new codes: `signup_waitlist_only` flips
    the UI into the overlay; `username_unavailable`,
    `username_claim_expired`, `username_reservation_unavailable`, and
    `invalid_username_*` all surface in the username field.

- `rora-frontend/src/main/settings/SettingsPage.jsx`
  - Added state and `handleToggleBackerAds` that hits
    `POST /rora/main/ads/preference` and refreshes the session user.
  - Added a "Hide ads" row inside the Backer Badge section, visible only
    when `user.isBacker` is true. Optimistic flip with rollback on error.

---

## 4. Expected CSV shape for `importUsernameReservationRequests`

Header row is required with these exact column names (case-insensitive):

```
backer_number,backer_name,email,reward_tier,preferred_username,backup_1,backup_2,backup_3,backup_4,backup_5
```

Rules:
- `backer_number` — positive integer.
- `reward_tier` — exactly `username_standard` or `username_priority`.
- `email` — required.
- `preferred_username` — required.
- `backup_*` — optional, may be blank.
- Empty cells become null.
- Standard RFC4180-style quoting is supported (`"Last, First"`, `""` escape
  for embedded double-quotes).

Rows that fail validation are logged and skipped — the script continues
with the remainder. On insert conflict the row is updated in place
(`ON CONFLICT (source, kickstarter_backer_number, reward_tier)`).

---

## 5. Environment variables

Already used elsewhere, newly consumed here:
- `EMAIL_SENDER_MODE` — `log` or `resend` (default `log`).
- `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS` — needed when MODE=resend.

New:
- `RORA_SIGNUP_MODE` — `public` (default) or `waitlist_only`. The backend
  and frontend both honor this; flipping it live immediately closes
  signup without a redeploy.
- `RORA_WAITLIST_URL` — optional. Overrides the default
  `https://join.rorasocial.com` that the public signup-mode endpoint
  returns.

---

## 6. Operator runbook (reservation flow)

```
# 1. Import cleaned CSV
node backend-logic/scripts/importUsernameReservationRequests.js --file=./ks-2026-04.csv

# 2. Assign reservations in priority order. This creates reservation rows only;
#    no claim codes are generated yet.
node backend-logic/scripts/processUsernameReservations.js

# 3. Send the first confirmation email to each newly-reserved user.
node backend-logic/scripts/sendUsernameReservationConfirmations.js

# 4. When Rora reopens to the public, generate fresh claim codes at send time:
node backend-logic/scripts/sendUsernameReopenInvites.js --days=30

# 5. Nightly (or manual) cron after reopen:
node backend-logic/scripts/releaseExpiredUsernameReservations.js
```

All scripts support `--dry-run`. The process script supports
`--tier=username_priority|username_standard` and `--limit=N`.

---

## 7. Commands run during verification

```
cd /home/iamnaym0ri/projects/rora/backend-logic && npm run check:syntax
cd /home/iamnaym0ri/projects/rora/rora-frontend && npx eslint src/pages/Register.jsx src/main/settings/SettingsPage.jsx
cd /home/iamnaym0ri/projects/rora/rora-frontend && npx vite build
```

All three succeeded. The lint run reports one pre-existing warning
(`react-hooks/exhaustive-deps` at `Register.jsx:402`) that was present on
`main` before this work and is outside the scope of this change.

---

## 8. Notes / edge cases worth knowing

- **Codes are issued at reopen time.** Reservation rows can exist before any
  claim code has been issued. `processUsernameReservations.js` reserves the
  username only; `sendUsernameReopenInvites.js` later generates a fresh raw
  code, stores only the sha256 hash plus prefix/last4, emails the raw code,
  and starts the 30-day claim window.
- **Reserved-username hijack protection.** Active reservations live under
  a partial unique index; the public signup path also explicitly calls
  `isUsernameActivelyReserved` when no claim code is provided. Together
  that blocks both the "type the reserved name plainly" and "race the
  insert" attacks.
- **OAuth signup under waitlist_only.** The OAuth callback does not
  create a pending signup in waitlist mode — it short-circuits to the
  login screen with `?error=signup_waitlist_only`. Existing linked
  accounts still log in normally.
- **Ad privilege gating.** `canToggleBackerAds` uses the canonical
  `is_backer` column via `normalizeBackerBadgeEntitlement`, not the
  badge-visibility booleans. A backer who hides their badge keeps the
  ad-toggle privilege.
- **Waitlist URL.** Frontend prefers the backend-returned
  `waitlistUrl` (from `RORA_WAITLIST_URL`) and falls back to
  `VITE_WAITLIST_URL`, then `https://join.rorasocial.com`.
- **Signup mode is live.** Flipping `RORA_SIGNUP_MODE` changes behavior on
  the next request — no deploy needed. Frontend picks it up on the next
  page load.

---

## 9. Not included in this pass (explicitly out of scope)

- No new waitlist app — the existing `rora-waitlist/` standalone app
  at `https://join.rorasocial.com` remains the CTA target.
- No 15d/7d/1d reservation reminder scripts (spec deferred these).
- No ad rendering engine — just the privilege check + persistent
  preference + helper. `shouldRenderAdsForSessionUser` is ready for any
  future ad surface to import.
- No badge visual or badge-code system changes — the existing backer
  badge code flow is untouched.
- No settings schema version bump — the ad preference is a dedicated
  column + endpoint, not a settings-JSONB field.
