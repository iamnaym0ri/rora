# Parking Lot Frontend Alignment Report (2026-03-10)

## Scope
Implemented the frontend-side Account Creation V1 alignment from `docs/parkingLot.md`:
- Register session handoff without redundant login.
- Client username policy validation.
- Backend error-code to inline field error mapping.
- New-account default visuals hardening for avatar/banner/background/bio fallbacks.

## Preflight Verification Summary (Backend Contract)
Verified before frontend changes:
1. `POST /rora/main/register` returns `201` with `{ message, user }` and full user payload.
   - Evidence: `backend-logic/roraArch/services/identityService.js`
2. Register writes session immediately (`req.session.user`), so `/rora/main/me` works without a follow-up `/login`.
   - Evidence: `backend-logic/roraArch/services/identityService.js`, `backend-logic/roraArch/mainController.js`
3. Required error codes exist.
   - Evidence: `backend-logic/roraArch/contracts/usernamePolicy.js`, `backend-logic/roraArch/services/identityService.js`

## Files Changed
- `rora-frontend/src/Auth.jsx`
- `rora-frontend/src/pages/Components/form.jsx`
- `rora-frontend/src/main/utils/usernamePolicy.js` (new)
- `rora-frontend/src/main/utils/profileDefaults.js` (new)
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/main/sections/OverviewSection.jsx`
- `rora-frontend/src/App.css`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/verse.css`

## Behavior Changes (Before -> After)
1. Register authentication flow
- Before: Register success path performed a second login call.
- After: Register uses `response.data.user` + `refreshUser()` and routes directly to `/app` with session cookie continuity (`withCredentials: true`).

2. Auth context hydration helpers
- Before: No explicit direct setter for authenticated user from register payload.
- After: Added `setAuthedUser(user, source)` and exposed it via auth context; `refreshUser` supports `clearOnError` option.

3. Register validation and field errors
- Before: Generic error handling; weak frontend parity with backend username rules.
- After: Added username policy utility (`validateUsername`) and inline field errors:
  - Username: `username_taken`, `invalid_username_*`
  - Email: `email_taken`, `invalid_email`
  - Password: `invalid_password*`
  - Confirm password mismatch handled inline

4. Default visuals for fresh/legacy accounts
- Before: Null/empty/legacy placeholder strings could render as broken or inconsistent visuals.
- After:
  - Avatar falls back to styled placeholder when missing.
  - Banner/background fallback to black in key profile/overview surfaces.
  - Bio normalization treats `""` and `"Add Bio"` as empty display state.

## Assumptions About Auth Wiring
- Register endpoint is authoritative for setting session cookie.
- `/rora/main/me` remains the canonical hydration endpoint for current user shape.
- `AuthProvider` is mounted around protected routes so `setAuthedUser` + `refreshUser` updates are visible before `/app` renders.

## Passport-Phase Blockers / Notes
- OAuth providers (Passport/Google/Discord) are still not wired in frontend auth flows.
- Current register/login UI assumes credential-based identity only.
- Future Passport rollout should define:
  - callback/session hydration contract,
  - unified error mapping for provider failures,
  - account linking/merge UX and duplicate-email conflict behavior.

## Validation Run
- `npm --prefix rora-frontend run -s build` completed successfully.
- Vite chunk-size warnings remain (non-blocking, pre-existing optimization concern).

## Remaining QA From Parking Lot Checklist
Manual runtime QA still needed in a live environment:
1. Register new user lands in `/app` without extra login call.
2. Refresh `/app` remains authenticated.
3. Case-insensitive duplicate username returns inline `username_taken`.
4. Username invalid cases render inline errors (`.bad`, `bad.`, `a`, `no spaces`).
5. Fresh-account visual defaults render (avatar fallback, black banner/background, empty bio).
