# Discord OAuth Debug Report

Date: 2026-03-11

## Root Cause

Primary cause identified in code:

- OAuth redirect targets in backend logic defaulted to relative paths (`/app`, `/login`, `/register/complete`).
- OAuth callbacks execute on backend origin, so relative redirects can land on backend host paths instead of frontend SPA paths.
- Session handoff on OAuth callback did not explicitly save session before redirect, which can cause the first frontend auth check to miss the newly written session in some deployments.

Classification:

- `wrong redirect envs / relative redirect fallback`
- `session handoff timing risk`
- `intent mismatch guard needed for login vs signup when provider email differs`

## Changes Made

1. Backend redirect normalization helper added:
   - `backend-logic/roraArch/contracts/oauthRedirects.js`
   - Resolves relative redirect targets against `FRONTEND_ORIGIN` (fallback `FRONTEND_URL`).
   - Supports safe query param appending.

2. OAuth callback/session flow hardened:
   - `backend-logic/roraArch/services/authOnboardingService.js`
   - `handleOAuthCallback` now:
     - resolves redirect URLs with frontend-safe normalization
     - saves session explicitly before redirect in authenticated callback paths
   - `handleConnectCallback` now uses frontend-safe redirect normalization.

3. Passport failure redirects made frontend-safe:
   - `backend-logic/roraArch/mainController.js`
   - Google/Discord login + connect failure redirects now use normalized frontend targets.

4. Frontend diagnostics + checklist comments:
   - `rora-frontend/src/pages/Login.jsx`
     - Added OAuth diagnostic banner showing backend origin and frontend origin.
   - `rora-frontend/src/pages/Register.jsx`
   - `rora-frontend/src/main/settings/SettingsPage.jsx`
   - Added checklist comments for route usage and env expectations.

5. OAuth env documentation:
   - `docs/auth-envs.md`

6. Intent-aware mismatch guard (login vs signup):
   - Login/Register now start OAuth with `?intent=login|signup`.
   - Backend stores OAuth intent at start and consumes it on callback.
   - For `intent=login` and no identity/email match, callback now redirects with:
     - `?error=oauth_not_linked&provider=discord`
   - This prevents silent pending-signup creation when a user expected sign-in.

7. UX guardrails:
   - Login/Register parse OAuth query params, show clear banners, and strip OAuth params from URL after handling.
   - Login now shows actionable CTAs for:
     - `oauth_failed`
     - `oauth_not_linked`
     - `session_missing`
     - `needs_complete`
   - Session restore now retries before failing and routes to `?error=session_missing` if unresolved.
   - Google button hidden by default unless `VITE_ENABLE_GOOGLE_OAUTH=1`.

## Railway Environment Variables (Production)

Set these explicitly:

```env
OAUTH_REDIRECT_SUCCESS_URL=https://<frontend-domain>/app
OAUTH_REDIRECT_COMPLETE_URL=https://<frontend-domain>/register/complete
OAUTH_REDIRECT_ERROR_URL=https://<frontend-domain>/login

FRONTEND_URL=https://<frontend-domain>
FRONTEND_ORIGIN=https://<frontend-domain>

DISCORD_CALLBACK_URL=https://<backend-domain>/rora/main/auth/discord/callback
VITE_BACKEND_URL=https://<backend-domain>
```

## Manual Verification Steps

1. Open Login and click `Continue with Discord`.
2. Confirm pre-consent URL is:
   - login: `https://<backend-domain>/rora/main/auth/discord/start?intent=login`
   - signup: `https://<backend-domain>/rora/main/auth/discord/start?intent=signup`
3. After consent, confirm callback URL is:
   - `https://<backend-domain>/rora/main/auth/discord/callback?...`
4. Confirm post-callback redirect goes to frontend:
   - Existing user: `https://<frontend-domain>/app`
   - Existing account but Discord email mismatch with login intent:
     - `https://<frontend-domain>/login?error=oauth_not_linked&provider=discord`
   - New OAuth user: `https://<frontend-domain>/register/complete?token=...&via=discord`
5. After frontend load, confirm `GET /rora/main/me` succeeds with authenticated user.
6. Confirm user remains logged in (no bounce to `/login`).

## User Guidance (Different Discord Email)

If Discord email is different from the email used for an existing Rora account:

1. Log in with email/username + password.
2. Open Settings.
3. Connect Discord from Connected Accounts.
