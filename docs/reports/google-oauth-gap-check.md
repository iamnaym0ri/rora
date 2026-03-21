# Google OAuth Gap Check

## 1. Verdict
- Google OAuth was not backend-missing. The backend already had strategy registration, start/callback routes, shared callback processing, account linking, pending-signup handling, session regeneration, and post-auth redirect logic in place.
- Google OAuth was not "backend env vars only" either. The frontend also needed to be checked because Google login/signup visibility and shared OAuth notices lived there.
- Repo state before this pass: `PARTIALLY IMPLEMENTED, SMALL CODE GAPS REMAIN`.
- Repo state after this pass: Google OAuth is code-complete alongside Discord. The remaining work is configuration:
  - backend env vars and Google Cloud OAuth client setup
  - frontend provider enablement env var
- Current local config snapshot is still incomplete for Google enablement:
  - `backend-logic/.env` contains no relevant `GOOGLE_*`, `OAUTH_REDIRECT_*`, or `FRONTEND_*` keys
  - `rora-frontend/.env` currently exposes `VITE_BACKEND_URL` only and does not include a Google auth flag

## 2. Existing Discord OAuth Reference
- Strategy registration:
  - [`backend-logic/roraArch/services/passportSetup.js#L45`](../../backend-logic/roraArch/services/passportSetup.js#L45)
  - Discord uses `passport-discord-auth`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, and `DISCORD_CALLBACK_URL`
- Provider profile normalization:
  - [`backend-logic/roraArch/contracts/oauthContracts.js#L29`](../../backend-logic/roraArch/contracts/oauthContracts.js#L29)
- Auth start + callback routes:
  - [`backend-logic/roraArch/mainController.js#L322`](../../backend-logic/roraArch/mainController.js#L322)
  - [`backend-logic/roraArch/mainController.js#L323`](../../backend-logic/roraArch/mainController.js#L323)
- Connect-account routes:
  - [`backend-logic/roraArch/mainController.js#L343`](../../backend-logic/roraArch/mainController.js#L343)
  - [`backend-logic/roraArch/mainController.js#L344`](../../backend-logic/roraArch/mainController.js#L344)
- Shared callback/session/login flow:
  - [`backend-logic/roraArch/services/authOnboardingService.js#L552`](../../backend-logic/roraArch/services/authOnboardingService.js#L552) `handleOAuthCallback`
  - [`backend-logic/roraArch/services/authOnboardingService.js#L582`](../../backend-logic/roraArch/services/authOnboardingService.js#L582) existing identity lookup
  - [`backend-logic/roraArch/services/authOnboardingService.js#L590`](../../backend-logic/roraArch/services/authOnboardingService.js#L590) session regeneration on login
  - [`backend-logic/roraArch/services/authOnboardingService.js#L646`](../../backend-logic/roraArch/services/authOnboardingService.js#L646) pending OAuth signup creation
  - [`backend-logic/roraArch/services/authOnboardingService.js#L746`](../../backend-logic/roraArch/services/authOnboardingService.js#L746) identity linking during OAuth profile completion
- Account linking + status:
  - [`backend-logic/roraArch/services/authOnboardingService.js#L242`](../../backend-logic/roraArch/services/authOnboardingService.js#L242) `getConnectStatus`
  - [`backend-logic/roraArch/services/authOnboardingService.js#L785`](../../backend-logic/roraArch/services/authOnboardingService.js#L785) `handleConnectCallback`
  - [`backend-logic/roraArch/services/authOnboardingService.js#L26`](../../backend-logic/roraArch/services/authOnboardingService.js#L26) `CONNECTABLE_PROVIDERS = ["google", "discord"]`
- Data model:
  - [`backend-logic/migrations/002_auth_providers_and_email_verification.sql`](../../backend-logic/migrations/002_auth_providers_and_email_verification.sql)
  - [`backend-logic/roraArch/models/authOnboardingModel.js#L168`](../../backend-logic/roraArch/models/authOnboardingModel.js#L168) `findOAuthIdentity`
  - [`backend-logic/roraArch/models/authOnboardingModel.js#L192`](../../backend-logic/roraArch/models/authOnboardingModel.js#L192) `createOAuthIdentity`
- Frontend entry points:
  - [`rora-frontend/src/pages/Login.jsx#L164`](../../rora-frontend/src/pages/Login.jsx#L164)
  - [`rora-frontend/src/pages/Register.jsx#L188`](../../rora-frontend/src/pages/Register.jsx#L188)
  - [`rora-frontend/src/main/settings/SettingsPage.jsx#L251`](../../rora-frontend/src/main/settings/SettingsPage.jsx#L251)
- Frontend callback completion/session handling:
  - [`rora-frontend/src/pages/RegisterComplete.jsx#L175`](../../rora-frontend/src/pages/RegisterComplete.jsx#L175)
  - [`rora-frontend/src/Auth.jsx#L72`](../../rora-frontend/src/Auth.jsx#L72)
- Env vars in code path:
  - `DISCORD_CLIENT_ID`
  - `DISCORD_CLIENT_SECRET`
  - `DISCORD_CALLBACK_URL`
  - `OAUTH_REDIRECT_SUCCESS_URL`
  - `OAUTH_REDIRECT_COMPLETE_URL`
  - `OAUTH_REDIRECT_ERROR_URL`
  - `FRONTEND_ORIGIN` or `FRONTEND_URL`
  - `VITE_BACKEND_URL`
  - `VITE_AUTH_DISCORD_ENABLED`

## 3. Existing Google OAuth State
- Strategy registration already existed:
  - [`backend-logic/roraArch/services/passportSetup.js#L19`](../../backend-logic/roraArch/services/passportSetup.js#L19)
  - Google uses `passport-google-oauth20`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL`
- Provider profile normalization already existed:
  - [`backend-logic/roraArch/contracts/oauthContracts.js#L10`](../../backend-logic/roraArch/contracts/oauthContracts.js#L10)
- Backend auth start + callback routes already existed:
  - [`backend-logic/roraArch/mainController.js#L311`](../../backend-logic/roraArch/mainController.js#L311)
  - [`backend-logic/roraArch/mainController.js#L312`](../../backend-logic/roraArch/mainController.js#L312)
- Backend connect-account routes already existed:
  - [`backend-logic/roraArch/mainController.js#L333`](../../backend-logic/roraArch/mainController.js#L333)
  - [`backend-logic/roraArch/mainController.js#L334`](../../backend-logic/roraArch/mainController.js#L334)
- Backend callback handling was already shared with Discord:
  - [`backend-logic/roraArch/services/authOnboardingService.js#L552`](../../backend-logic/roraArch/services/authOnboardingService.js#L552)
  - The same `handleOAuthCallback` flow covers Google login, signup handoff, email-match protection, pending-signup creation, and session restoration
- Backend account linking and connect status were already provider-agnostic:
  - [`backend-logic/roraArch/services/authOnboardingService.js#L242`](../../backend-logic/roraArch/services/authOnboardingService.js#L242)
  - [`backend-logic/roraArch/services/authOnboardingService.js#L785`](../../backend-logic/roraArch/services/authOnboardingService.js#L785)
- Backend callback/session safety already accounted for Google:
  - [`backend-logic/server.js#L133`](../../backend-logic/server.js#L133) Google callback is excluded from CSRF double-submit enforcement
  - [`backend-logic/server.js#L229`](../../backend-logic/server.js#L229) host consistency warning for `GOOGLE_CALLBACK_URL`
- Frontend entry points already existed, but were partially gated:
  - [`rora-frontend/src/pages/Login.jsx#L165`](../../rora-frontend/src/pages/Login.jsx#L165)
  - [`rora-frontend/src/pages/Register.jsx#L189`](../../rora-frontend/src/pages/Register.jsx#L189)
  - [`rora-frontend/src/main/settings/SettingsPage.jsx#L556`](../../rora-frontend/src/main/settings/SettingsPage.jsx#L556)
  - [`rora-frontend/src/pages/RegisterComplete.jsx#L104`](../../rora-frontend/src/pages/RegisterComplete.jsx#L104)
- Frontend provider flag already existed:
  - [`rora-frontend/src/main/utils/authProviders.js#L9`](../../rora-frontend/src/main/utils/authProviders.js#L9)
- Local configuration state during this audit:
  - `backend-logic/.env`: no relevant Google/OAuth redirect/frontend-origin keys found by presence-only inspection
  - `rora-frontend/.env`: `VITE_BACKEND_URL` present; `VITE_AUTH_GOOGLE_ENABLED` absent

## 4. Gaps Found
- Severity: `medium`
  - Exact file(s): [`rora-frontend/src/pages/Login.jsx`](../../rora-frontend/src/pages/Login.jsx), [`rora-frontend/src/pages/Register.jsx`](../../rora-frontend/src/pages/Register.jsx)
  - What was missing: shared OAuth notices, success toasts, and retry CTAs still hard-coded Discord labels and Discord retry targets in paths that also handled Google failures
  - Why it matters: Google was nominally supported, but a failed Google flow would tell users to retry Discord or connect Discord, which is incorrect and confusing

- Severity: `medium`
  - Exact file(s): [`rora-frontend/src/pages/Login.jsx`](../../rora-frontend/src/pages/Login.jsx), [`rora-frontend/src/pages/Register.jsx`](../../rora-frontend/src/pages/Register.jsx)
  - What was missing: Google login/signup visibility depended on an extra `VITE_ENABLE_GOOGLE_OAUTH` gate in addition to the shared provider flag, while Settings and the rest of the auth model already treated `AUTH_PROVIDER_FLAGS.google` as the source of truth
  - Why it matters: this made Google entry-point visibility inconsistent and created an avoidable extra rollout toggle not mirrored by Discord

- Severity: `high`
  - Exact file(s): `backend-logic/.env`, `rora-frontend/.env`
  - What was missing: the local environment snapshot does not currently define Google backend credentials, backend OAuth redirect targets, or the frontend Google provider flag
  - Why it matters: even with the code complete, Google OAuth cannot actually be enabled until those runtime values and Google Cloud redirect settings exist

## 5. Changes Implemented
- Files touched:
  - [`rora-frontend/src/pages/Login.jsx`](../../rora-frontend/src/pages/Login.jsx)
  - [`rora-frontend/src/pages/Register.jsx`](../../rora-frontend/src/pages/Register.jsx)
- What changed:
  - removed the extra `VITE_ENABLE_GOOGLE_OAUTH` gate from login/register provider lists so Google visibility now follows the same provider-flag model already used elsewhere
  - added provider inference for shared OAuth payload handling so Google and Discord errors resolve to the correct provider even when only `google_failed` or `discord_failed` is returned
  - changed shared success toasts, notices, and retry CTA labels/actions to use the active provider instead of hard-coded Discord text/routes
- Why:
  - this makes Google behave like a first-class peer of Discord in the existing OAuth architecture instead of a partially hidden or mislabeled variant

## 6. Required Environment / Google Cloud Setup
- Backend env vars required:
  - `GOOGLE_CLIENT_ID`
  - `GOOGLE_CLIENT_SECRET`
  - `GOOGLE_CALLBACK_URL=https://<backend-origin>/rora/main/auth/google/callback`
  - `FRONTEND_ORIGIN=https://<frontend-origin>` or `FRONTEND_URL=https://<frontend-origin>`
  - `OAUTH_REDIRECT_SUCCESS_URL=https://<frontend-origin>/app`
  - `OAUTH_REDIRECT_COMPLETE_URL=https://<frontend-origin>/register/complete`
  - `OAUTH_REDIRECT_ERROR_URL=https://<frontend-origin>/login`
- Frontend env vars required:
  - `VITE_BACKEND_URL=https://<backend-origin>`
  - `VITE_AUTH_GOOGLE_ENABLED=true`
  - `VITE_AUTH_DISCORD_ENABLED=true` if Discord should remain visible alongside Google
  - `VITE_OAUTH_TRIPWIRE=1` is optional for development diagnostics only
- Exact Google Cloud OAuth configuration required:
  - OAuth client type: `Web application`
  - Authorized redirect URI: exactly `https://<backend-origin>/rora/main/auth/google/callback`
  - If you set a custom `GOOGLE_CALLBACK_URL`, the Google Cloud redirect URI must match that exact absolute URL byte-for-byte
- Important routing note:
  - `/app`, `/login`, and `/register/complete` are frontend redirect targets controlled by backend env vars; they are not Google Cloud redirect URIs
- Backend-only answer:
  - no, this is not backend-env-only
  - backend credentials and redirect envs are required, but frontend also needs `VITE_AUTH_GOOGLE_ENABLED=true` so the Google entry points appear

## 7. Verification
- Static verification performed:
  - traced Discord and Google from Passport strategy setup to route entry to shared callback handling to user lookup/create/link to session regeneration to frontend completion flow
  - verified both providers are normalized in [`backend-logic/roraArch/contracts/oauthContracts.js`](../../backend-logic/roraArch/contracts/oauthContracts.js)
  - verified both providers share the same `oauth_identities` table and onboarding model methods in [`backend-logic/roraArch/models/authOnboardingModel.js`](../../backend-logic/roraArch/models/authOnboardingModel.js)
  - verified frontend OAuth session recovery in [`rora-frontend/src/Auth.jsx#L72`](../../rora-frontend/src/Auth.jsx#L72)
  - verified OAuth signup completion in [`rora-frontend/src/pages/RegisterComplete.jsx#L175`](../../rora-frontend/src/pages/RegisterComplete.jsx#L175)
  - performed presence-only inspection of local env files without printing secret values
- Commands run:
  - `npm run build` in `rora-frontend` -> passed
  - `npm run check:syntax` in `backend-logic` -> passed
- Blockers:
  - no live end-to-end Google login was executed because the local environment is not configured with Google OAuth credentials yet
