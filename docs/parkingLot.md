CODEX COMMANDER SCRIPT — Fix Discord OAuth “redirects but not logged in” (Main Auth V2)

Goal
Find why Discord OAuth returns to /login (or login UI) without an authenticated session, then fix it.
Keep changes minimal: wiring/URLs/session handoff visibility. No DB work.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
0) Preflight: reproduce + capture the exact failing path (don’t guess)
- Use a clean browser profile (or incognito) so cookies/session are obvious.
- Start from the Login page and click “Continue with Discord”.
- Observe the URL you’re sent to BEFORE Discord consent:
  - MUST be:  {BACKEND_ORIGIN}/rora/main/auth/discord/start
  - If it is: {BACKEND_ORIGIN}/rora/main/auth/connect/discord/start  → that’s the bug (connect flow requires existing login).
- After consent, observe the callback URL in the address bar:
  - MUST be: {BACKEND_ORIGIN}/rora/main/auth/discord/callback?code=...&state=...
- Observe the redirect target after callback:
  - SHOULD be: {FRONTEND_ORIGIN}/app  (or /register/complete?... for brand-new users)
  - If it redirects to: {BACKEND_ORIGIN}/app → you’ll see “Cannot GET /app” (backend doesn’t serve SPA)

Capture:
- Final landing URL (where it ends up)
- Any query params (?error=..., ?connected=..., etc)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
1) Verify frontend buttons hit the correct backend routes
Read:
- rora-frontend/src/pages/Login.jsx
- rora-frontend/src/pages/Register.jsx
- rora-frontend/src/main/utils/backendUrl.js
- rora-frontend/src/axios.jsx (baseURL + withCredentials)

Actions:
- Search the codebase for:
  - "/rora/main/auth/connect/discord/start"
  - "/rora/main/auth/discord/start"
- Ensure:
  - Login/Register “Continue with Discord” uses ONLY: /auth/discord/start
  - Settings “Connect Discord” uses ONLY: /auth/connect/discord/start

If any auth buttons use /connect/*, change them.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
2) Fix the most common real cause: backend redirects are relative (/app, /login)
Because the OAuth callback runs on the backend domain, `res.redirect("/app")` sends users to BACKEND/app (wrong).
The backend already supports env-based redirects:
- OAUTH_REDIRECT_SUCCESS_URL
- OAUTH_REDIRECT_COMPLETE_URL
- OAUTH_REDIRECT_ERROR_URL

Task:
- Add a tiny client-side “diagnostic banner” on Login.jsx that prints:
  - backend origin being used (from backendUrl.js)
  - current window.origin
This makes mismatched domains obvious.

Then in code (frontend) enforce correct redirect values are used by the backend by documenting them in the repo:
- Create/Update docs snippet: docs/auth-envs.md (or parkingLot.md section)
Include examples:
  OAUTH_REDIRECT_SUCCESS_URL=https://<frontend-domain>/app
  OAUTH_REDIRECT_COMPLETE_URL=https://<frontend-domain>/register/complete
  OAUTH_REDIRECT_ERROR_URL=https://<frontend-domain>/login

(You can’t set Railway envs from code, but you can prevent future confusion by making it explicit + surfaced.)

Optional (if you want it fully self-healing via code, still “light backend”):
- In backend authOnboardingService.js, wrap redirect targets:
  - If successUrl starts with "/" then prefix with process.env.FRONTEND_ORIGIN
  - Same for completeUrl and errorUrl
- Only do this if FRONTEND_ORIGIN exists; otherwise keep current behavior.

But before changing backend, confirm your current env values.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
3) Confirm session cookie is actually being set on OAuth callback
If redirect target is correct but you still aren’t logged in, it’s usually cookie domain/origin mismatch.

Frontend-side checks (no backend changes yet):
- In DevTools → Application → Cookies:
  - Confirm a session cookie exists for BACKEND_ORIGIN after OAuth callback completes.
- In Network tab, after landing on frontend:
  - Confirm frontend calls GET /rora/main/me using the SAME BACKEND_ORIGIN that issued the cookie.
  - Confirm request includes Cookie header (browser does this if same origin + credentials rules correct).

If frontend is calling a different backend origin than the callback domain:
- Fix backendUrl.js (or VITE_BACKEND_URL usage) so the app uses ONE canonical backend origin everywhere.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
4) Detect the other plausible cause: Discord didn’t provide email → treated as “new user”
If the Discord strategy doesn’t request scope "email", the backend can’t link by email and will create a pending oauth signup.
That should redirect to: /register/complete?token=...&via=discord

Checks:
- Inspect backend-logic/roraArch/services/passportSetup.js
- Confirm Discord strategy scopes include:
  - identify
  - email
- Confirm frontend is requesting the same via /auth/discord/start route.

If email isn’t present:
- Expect new-user flow → /register/complete
- If you’re being sent to /login instead, backend likely hit errorUrl:
  - check for ?error=oauth_failed in redirect

If you see oauth_failed:
- Add a visible error surface on Login.jsx to show the error param cleanly.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
5) Implement minimal code changes + leave proof
Make the fixes you find, then add a tiny verification checklist comment block at the top of:
- Login.jsx
- Register.jsx
- SettingsPage.jsx (connected accounts)

Checklist comment should state:
- Auth buttons use /auth/discord/start
- Connect buttons use /auth/connect/discord/start
- Backend redirect envs must be ABSOLUTE frontend URLs
- frontend backendUrl must match the backend domain used in OAuth callback

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
6) Output report (required)
Write: docs/discord-oauth-debug-report.md

Include:
- Root cause (one of: wrong route, wrong redirect envs, backend origin mismatch, missing email scope)
- Files changed
- Exact envs user must set in Railway (names + example values)
- Manual test steps:
  1) Click Discord login
  2) Confirm callback hits BACKEND /auth/discord/callback
  3) Confirm redirect goes to FRONTEND /app or /register/complete
  4) Confirm /rora/main/me succeeds and UI enters app

Stop when Discord login is actually sticky (me returns user) and redirect lands on the real frontend.