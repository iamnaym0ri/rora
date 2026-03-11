# Discord OAuth Login Bounce: Root Cause + Deep Agent Handoff

Date: 2026-03-11  
Owner context: Rora Main auth stack (`backend-logic` + `rora-frontend`)

## 1) Problem Statement

Primary production symptom:

- User clicks **Continue with Discord** on Login.
- Discord consent/callback returns, but user lands back at Login (or appears not auto-logged-in).
- In mismatch cases (Discord email different from existing Rora account), expected UX messaging is inconsistent.

User-provided server log sample:

```txt
➡️ Incoming: GET /rora/main/auth/discord/start
[oauth/start] trace=940a34464fab4b2b provider=discord intent=login debug=true session=cxQdjgyBgydZwEPPdl7k3bnX-7pxlVE2 origin=
➡️ Incoming: GET /rora/main/auth/discord/callback
[oauth/callback-entry] trace=940a34464fab4b2b provider=discord intent=login debug=true hasCode=true hasState=false session=cxQdjgyBgydZwEPPdl7k3bnX-7pxlVE2 user=none
[oauth/callback] trace=940a34464fab4b2b provider=discord intent=login emailPresent=true debug=true
➡️ Incoming: GET /rora/main/me
➡️ Incoming: GET /rora/main/me
➡️ Incoming: GET /rora/main/me
➡️ Incoming: GET /rora/main/me
```

## 2) Executive Root-Cause Call

Most likely root cause (high confidence): **session handoff failure after OAuth callback**, not provider auth failure.

Why:

- `start` and `callback-entry` share the same session id (`cxQdj...`) and same trace id.  
  This proves start -> callback session continuity exists.
- `[oauth/callback] ... emailPresent=true` confirms Passport profile extraction succeeded.
- Immediate repeated `/me` calls after callback indicate frontend auth re-check is failing to find `req.session.user`.

Likely concrete causes under that umbrella:

1. **Backend-origin mismatch for cookie scope** (very likely)
   - `DISCORD_CALLBACK_URL` host differs from frontend `VITE_BACKEND_URL` host used for `/me`.
   - Cookie set on callback host is not sent to `/me` host.
2. **In-memory session store in production** (likely, deployment-dependent)
   - `express-session` default `MemoryStore` is used.
   - Callback can hit instance A; `/me` can hit instance B -> session not found.
3. **CORS/credentials origin mismatch** (possible)
   - Allowed origins are strict; any `www` vs apex mismatch or unexpected origin can break credentialed flows.

Secondary UX bug (separate but real):

- Login/Register can overwrite a real OAuth error banner with `pending_unknown` after query stripping when a pending OAuth marker remains in sessionStorage.
- This makes mismatch/error UX appear absent even when backend sent useful query params.

## 3) What Has Already Been Implemented

These hardening changes are already in the repo:

- OAuth intent capture and tracing at start:
  - `backend-logic/roraArch/mainController.js` (`stashOAuthIntent`, `beginOAuth`)
- Callback entry logging:
  - `mainController.js` (`logOAuthCallbackEntry`)
- Frontend-safe redirect normalization:
  - `backend-logic/roraArch/contracts/oauthRedirects.js`
- Intent-aware callback logic:
  - `backend-logic/roraArch/services/authOnboardingService.js` (`handleOAuthCallback`)
  - For `intent=login` + no link/no email match: redirects `?error=oauth_not_linked`
- Session-save-before-redirect in callback success/error branches:
  - `redirectWithSession(...)` in `authOnboardingService.js`
- OAuth tripwire endpoint:
  - `GET /rora/main/auth/oauth/tripwire`
- Frontend OAuth diagnostics and CTA banners:
  - `rora-frontend/src/pages/Login.jsx`
  - `rora-frontend/src/pages/Register.jsx`
- Retry logic for post-OAuth `/me` in Auth provider:
  - `rora-frontend/src/Auth.jsx`

## 4) Current Code Path Map (Important Jump Points)

Backend entry/session:

- `backend-logic/server.js`
  - `app.set("trust proxy", 1)`
  - `session({ secure: true, sameSite: "none", ... })`
  - `allowedOrigins = ["http://localhost:5173", process.env.FRONTEND_URL]`

OAuth routes:

- `backend-logic/roraArch/mainController.js`
  - `/auth/discord/start` -> `beginOAuth("discord", "discord")`
  - `/auth/discord/callback` -> `passport.authenticate("discord")` -> `handleOAuthCallback`
  - `/auth/oauth/tripwire` for session snapshots
  - `/me` returns `401` if `req.session.user` missing

OAuth callback behavior:

- `backend-logic/roraArch/services/authOnboardingService.js`
  - `consumeOAuthIntent(...)`
  - `handleOAuthCallback(...)`
    - Branch A: existing provider identity -> set session -> redirect `/app`
    - Branch B: email match -> link identity -> set session -> redirect `/app`
    - Branch C: login intent + not linked -> redirect `/login?error=oauth_not_linked`
    - Branch D: signup path -> create pending signup -> `/register/complete?token=...`
  - `setOAuthTripwireSnapshot(...)` stores session diagnostics in `req.session.oauthLast`

Frontend auth recovery:

- `rora-frontend/src/Auth.jsx`
  - Calls `/rora/main/me`, retries on OAuth-pending route (`[0,250,750]`)
  - Redirects to `/login?error=session_missing` when unresolved
- `rora-frontend/src/pages/Login.jsx`
  - Parses OAuth query params and maps banners/CTAs
  - Strips OAuth params from URL after handling
- `rora-frontend/src/main/utils/oauthIntent.js`
  - Stores pending OAuth marker + trace in `sessionStorage`

## 5) Evidence-Based Diagnosis from Provided Logs

From logs:

- `intent=login` is preserved end-to-end.
- Callback is reached with code and profile email.
- No explicit passport failure signal appears.
- Post-callback `/me` calls happen repeatedly, indicating frontend is trying to hydrate auth state and cannot.

Therefore:

- This is **not** mainly a Discord strategy registration issue.
- This is **not** mainly a callback route missing issue.
- This is **not** mainly the old intent-mismatch bug.
- This is primarily a **session visibility problem after callback redirect**.

## 6) Highest-Value Missing Tripwires (Add First)

Add these before deeper refactors so the next run conclusively identifies the failing boundary.

1. Add `/me` tripwire logging (temporary):
   - Request host (`req.headers.host`)
   - Origin (`req.headers.origin`)
   - Referer (`req.headers.referer`)
   - Cookie header present/absent
   - `req.sessionID`
   - `Boolean(req.session?.user)`

2. Add callback-exit log in `handleOAuthCallback` right before each redirect:
   - bucket name
   - redirect target host
   - `req.sessionID`
   - `Boolean(req.session.user)`

3. In browser devtools (network):
   - Inspect callback response `Set-Cookie` domain/path/secure/samesite.
   - Inspect `/me` request URL host and whether cookie is sent.

These three checks will prove if the break is cookie scope vs store affinity.

## 7) Root Cause Tree with Confidence

### A. Cookie scope / backend-origin mismatch (0.75 confidence)

Condition:

- OAuth callback uses backend host A (`DISCORD_CALLBACK_URL`)
- Frontend API calls use backend host B (`VITE_BACKEND_URL`)

Result:

- Cookie from A is not sent to B.
- `/me` sees no authenticated session.

### B. Multi-instance + MemoryStore session loss (0.60 confidence)

Condition:

- More than one backend instance active.
- Default `MemoryStore` in `express-session`.

Result:

- callback writes session in instance A.
- `/me` reads on instance B -> missing session.

### C. CORS allowed-origin mismatch (0.35 confidence)

Condition:

- frontend origin differs from `process.env.FRONTEND_URL` (e.g. `www` vs apex).

Result:

- credentialed requests behave inconsistently/fail in browser despite backend receiving traffic.

## 8) Concrete Work Plan for Deep Agent

### Step 1: Verify host consistency (must be same backend origin)

Check and align:

- `DISCORD_CALLBACK_URL=https://<backend-origin>/rora/main/auth/discord/callback`
- Frontend runtime `VITE_BACKEND_URL=https://<same-backend-origin>`
- OAuth start URL generated by frontend also points to same backend origin.

Do not mix:

- Railway default domain in one place
- Custom API domain in another

### Step 2: Replace MemoryStore in production

Current backend uses default in-memory session store.  
Move to Redis store (`connect-redis` or equivalent) for OAuth/session durability across instances.

### Step 3: Improve diagnostics at `/me`

Implement temporary logs listed in section 6, run one OAuth attempt, capture:

- callback host
- callback set-cookie attributes
- `/me` host and cookie presence

### Step 4: Fix UX notice override

In `Login.jsx` and `Register.jsx`:

- when OAuth payload is parsed and mapped, clear pending OAuth marker so `pending_unknown` does not replace real notices after URL strip.
- or gate `pending_unknown` so it only appears if no prior oauth notice state exists.

### Step 5: Keep tripwire gated and removable

- Keep logs behind `OAUTH_DEBUG`/`OAUTH_TRIPWIRE_ENABLED`.
- Remove high-volume logs once confirmed.

## 9) Acceptance Criteria (Definition of Done)

1. Existing linked Discord user:
   - click login with Discord -> lands on `/app` authenticated.
   - first `/me` after callback returns `200` with session user.

2. Existing Rora account but Discord not linked (and different email):
   - click login with Discord -> lands on `/login?error=oauth_not_linked&provider=discord`
   - visible UX banner with CTA:
     - password login
     - connect provider in settings / or create account with Discord

3. New Discord user:
   - login intent should not silently create account.
   - signup intent should route to `/register/complete?token=...&via=discord`.

4. No session bounce:
   - no unexpected `/login?error=session_missing` after successful linked login.

5. Infra stability:
   - works consistently across multiple repeated OAuth attempts.

## 10) Quick Triage Checklist (Run Order)

1. Confirm envs in deployed frontend/backend (actual runtime values, not repo placeholders).
2. Confirm callback host equals API host used by `/me`.
3. Check callback `Set-Cookie` + `/me` Cookie transmission in browser network.
4. Confirm backend session store type in production (not memory).
5. Run one trace id through start -> callback -> `/me` with tripwire logs.

## 11) Notes / Risks

- `docs/parkingLot.md` had become empty earlier; this report replaces it.
- `server.js` currently logs sensitive-ish setup info (`SESSION_SECRET` presence printed). Remove secret-adjacent logs in production hardening pass.
- `hasState=false` in callback logs is observed; not primary blocker for this incident, but review CSRF/state handling after session issue is resolved.
