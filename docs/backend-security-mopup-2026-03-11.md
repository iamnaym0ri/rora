# Backend Security Mop-Up Report (2026-03-11)

## Executive Summary
Completed the low/medium-complexity backend hardening items from `docs/parkingLot.md` (A-G), with fail-closed behavior for webhook verification and verse invariants, production lockout for legacy `/shell`, and logging cleanup for sensitive data exposure.

## A) SESSION_SECRET fallback removed
- Implemented fail-fast startup in `backend-logic/server.js`:
  - `SESSION_SECRET` now resolves from env only.
  - Startup throws `Error("SESSION_SECRET is required")` when missing/empty.
  - Removed insecure fallback secret behavior.

## B) LiveKit webhook now fail-closed
- Implemented in `backend-logic/roraArch/services/callService.js`:
  - If `LIVEKIT_WEBHOOK_SECRET` missing: `503` with `{ code: "webhook_not_configured", message: "LiveKit webhook secret not configured." }`.
  - If auth header missing or signature invalid: `401` with `{ code: "invalid_signature", message: "Invalid webhook signature." }`.
  - Removed legacy path that accepted unverified webhook payloads.

## C) Joined-verse invariant checks are now blocking
- Implemented fail-closed behavior in:
  - `backend-logic/roraArch/services/settingsService.js`
  - `backend-logic/roraArch/services/verseRootSettingsService.js`
- Behavior:
  - Invalid/unjoined verse references return `400` with `code: "verse_not_joined"`.
  - Invariant validation DB failures return `503` with `code: "verse_invariant_check_failed"`.

## D) intelligenceState passthrough removed
- Implemented Option 1 (preferred) in `backend-logic/roraArch/contracts/mainSettingsSchema.js`:
  - Removed `intelligenceState` from passthrough sections.
  - Unknown section payloads now fail schema validation (`400`) instead of persisting arbitrary JSON.

## E) Helmet + production HSTS + JSON body limit tightening
- Implemented in `backend-logic/server.js`:
  - Added `helmet` middleware.
  - Added HSTS only when `NODE_ENV === "production"`.
  - Reduced JSON body limit to `2mb`.
  - Preserved webhook raw-body capture in `express.json({ verify })` for signature verification.
- Dependency added:
  - `helmet` in `backend-logic/package.json` and lockfile.

## F) /shell locked down in production
- Implemented in `backend-logic/routes.js`:
  - `/shell` is mounted only when not production.
  - In production, `/shell` routes are not mounted.
  - `/rora/main` route mounting remains unchanged.

## G) Logging cleanup (PII/secrets)
- Reduced sensitive logging in:
  - `backend-logic/roraArch/services/emailSender.js`
  - `backend-logic/middlewares/sessionTimeout.js`
  - `backend-logic/roraShell/shellModel.js`
  - `backend-logic/roraShell/shellService.js`
  - `backend-logic/shared/db.js`
- Removed/avoided logs that exposed:
  - `req.session.user` object dumps
  - full user object dumps (including password hash/email fields)
  - verification codes and direct recipient email logging in dev sender mode
  - full Supabase URL logging (now host-only log)

## Files Touched
- `backend-logic/server.js`
- `backend-logic/routes.js`
- `backend-logic/roraArch/services/callService.js`
- `backend-logic/roraArch/services/settingsService.js`
- `backend-logic/roraArch/services/verseRootSettingsService.js`
- `backend-logic/roraArch/contracts/mainSettingsSchema.js`
- `backend-logic/roraArch/services/emailSender.js`
- `backend-logic/middlewares/sessionTimeout.js`
- `backend-logic/roraShell/shellModel.js`
- `backend-logic/roraShell/shellService.js`
- `backend-logic/shared/db.js`
- `backend-logic/package.json`
- `backend-logic/package-lock.json`

## Behavior / Compatibility Notes
- `SESSION_SECRET` is now mandatory; backend no longer boots without it.
- Webhook endpoint is now strict fail-closed when webhook secret is missing or signature is invalid.
- Verse settings writes now fail when verse membership invariants cannot be verified (no silent allow on DB errors).
- `intelligenceState` payload passthrough is no longer accepted.
- Legacy `/shell` routes are unavailable in production (intentional hardening break).
- JSON payloads over `2mb` now receive `413` from Express JSON parser.

## Verification Commands and Outcomes
Run date: **2026-03-11**

1. `npm --prefix backend-logic run -s check:syntax`
- Outcome: passed.

2. `npm --prefix backend-logic audit --omit=dev`
- Outcome: `found 0 vulnerabilities`.

3. Quick smoke: boot with `SESSION_SECRET` set
- Command style: started `node server.js` with `SESSION_SECRET` set.
- Outcome: server booted and listened on `http://localhost:5000`.

4. Quick smoke: boot without `SESSION_SECRET`
- Command style: started `node server.js` with `SESSION_SECRET` intentionally empty.
- Outcome: process exited with `Error: SESSION_SECRET is required`.

5. Production route sanity (`NODE_ENV=production`)
- `GET /shell/test` -> `404` (not mounted).
- `GET /rora/main/me` -> `401` (route mounted and auth-enforced).

## Explicitly Remaining for Claude
- RLS enablement for realtime tables.
- CSRF strategy.
- OAuth consent/linking redesign.
- Redis-backed rate limiting.
- Settings fail-open policy sweep (system-wide).
