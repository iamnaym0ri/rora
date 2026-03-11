```txt
CODEX SCRIPT — Discord OAuth “Email mismatch vs login” Debug + UX Guards (Rora Main)

Goal
- Confirm whether the “bounced back to /login” behavior is caused by:
  A) OAuth intent mismatch (user expected login, but flow created pending signup)
  B) callback error path (oauth_failed)
  C) session cookie not sticking / not read after redirect
  D) redirect URL normalization issues
- Then add UX guards + graceful degradation so users never feel “stuck” or confused.
- Do NOT do DB migrations. Do NOT do deep backend logic refactors. Light backend changes OK if needed (mainly redirect/query + error codes). Focus on frontend + small glue.

Context you MUST assume
- Backend callback logic:
  1) existing oauth identity => login => redirect success
  2) email matches existing user => link => login => redirect success
  3) else => create pending signup => redirect to /register/complete?token=...&via=discord
- Users can have Discord email ≠ account email. That should be treated as “not linked” (for login intent) or “new signup” (for signup intent).
- Railway envs exist:
  OAUTH_REDIRECT_SUCCESS_URL, OAUTH_REDIRECT_COMPLETE_URL, OAUTH_REDIRECT_ERROR_URL,
  FRONTEND_ORIGIN/FRONTEND_URL, DISCORD_CALLBACK_URL.

Deliverables
1) Reproduce + identify which bucket (A/B/C/D) is happening in production and local.
2) Add UX guards on Login and Register flows:
   - Clear messaging for oauth_failed vs not_linked vs needs_complete vs session_missing
   - Toasts + inline banners
   - A “Fix it” path: link Discord from Settings if already has account
3) Add an “intent” parameter on frontend start links (login vs signup) and preserve it through callback via state (frontend-only if backend already supports it; otherwise lightweight backend support).
4) Add graceful fallback when session isn’t recognized after redirect:
   - auto retry refreshUser
   - if still not authed, show actionable CTA instead of blank login

--------------------------------------------------------------------
PHASE 0 — Quick Inventory (read first)
A) Frontend auth entry:
- rora-frontend/src/pages/Login.jsx
- rora-frontend/src/pages/Register.jsx
- rora-frontend/src/pages/RegisterComplete.jsx
- rora-frontend/src/Auth.jsx (setAuthedUser / refreshUser)

B) Backend auth callback handler:
- backend-logic/roraArch/services/authOnboardingService.js (handleOAuthCallback, handleConnectCallback)
- backend-logic/roraArch/mainController.js (passport route mounts)

C) Any redirect normalization helper:
- backend-logic/roraArch/contracts/oauthRedirects.js (or similar)
- docs/auth-envs.md

Confirm existing query params used: ?error=..., ?token=..., ?via=..., ?connected=...

--------------------------------------------------------------------
PHASE 1 — Reproduce + Categorize the bug (DO THIS FIRST)
1) Add temporary diagnostics (frontend only) to log the exact redirect outcome:
- In Login.jsx and Register.jsx:
  - On mount, parse URL params:
    - error, provider, via, token, connected
  - console.info("[oauth-debug]", { location.href, params, backendUrl, frontendOrigin })
  - show a small non-invasive debug line in dev only (import.meta.env.DEV)

2) Repro scenarios (both local and production if possible):
Scenario S1: Existing account already linked to Discord
- Expect: redirect to /app and user is logged in.

Scenario S2: Existing account NOT linked, Discord email == account email
- Expect: backend links automatically => /app logged in.

Scenario S3: Existing account NOT linked, Discord email != account email
- Expected behavior depends on INTENT:
  - login intent: should show “not linked” guidance (NOT create new account silently)
  - signup intent: should go to /register/complete

Scenario S4: OAuth callback errors (invalid secret, mismatch redirect, etc.)
- Expect: /login?error=oauth_failed

3) Determine which bucket is happening NOW:
- If you see /login?error=oauth_failed => bucket B
- If you see /register/complete?token=... and then end up at /login => could be C (session not set later), or frontend route guard issues
- If you see backend host /app (Cannot GET /app) => bucket D (redirect target wrong)
- If you see /login with no error but you expected /app => bucket C (session cookie not sticking) or route logic

Write findings into a short comment block at top of Login.jsx so future you remembers why this was fixed.

--------------------------------------------------------------------
PHASE 2 — UX Guards (required, regardless of bucket)
Implement user-facing, non-confusing states.

A) Login page guards (Login.jsx)
- If query param error=oauth_failed:
  - show inline banner:
    Title: “Discord sign-in failed”
    Text: “Try again. If this keeps happening, your Discord app config may be wrong.”
  - CTA: “Try again” button triggers window.location = `${BACKEND}/rora/main/auth/discord/start?intent=login`

- If error=oauth_not_linked (we’ll add this) OR error=provider_not_linked:
  - show inline banner:
    Title: “This Discord account isn’t linked”
    Text: “Log in with your email/password, then connect Discord in Settings. Or create a new account with Discord.”
  - CTAs:
    1) “Log in with password” (scroll/focus password form)
    2) “Create account with Discord” -> backend start with intent=signup

- If connected=discord (from account linking callback):
  - toast.success("Discord connected.") and remove query params (history.replaceState)

B) Register page guards (Register.jsx)
- If error=oauth_failed:
  - same banner but oriented for signup
- If token missing on /register/complete:
  - show clear “Session expired, please start over” state with “Back to Register” CTA

C) RegisterComplete page (RegisterComplete.jsx)
- If token present:
  - render username form
- If token missing/expired response:
  - show “Signup session expired” banner + “Start over” CTA
- If username_taken etc:
  - inline errors (already exists likely)

D) Global: always remove OAuth-related query params after showing toast/banner
- Use a helper: stripParams(["error","token","via","connected"]) via URLSearchParams and history.replaceState

--------------------------------------------------------------------
PHASE 3 — Add “intent” parameter (login vs signup)
Goal: prevent confusion. Login button should not silently start a “new account” flow.

Frontend change (no backend required yet):
1) In Login.jsx Discord button:
- start URL: `${BACKEND}/rora/main/auth/discord/start?intent=login`

2) In Register.jsx Discord button:
- start URL: `${BACKEND}/rora/main/auth/discord/start?intent=signup`

Also do this for Google if it exists but is hidden:
- keep code, just guard render (see Phase 5).

Backend compatibility:
- If backend ignores intent, no harm.
- If backend supports intent via state, great.
- If backend doesn’t support it and you want minimal backend glue:
  - Add a tiny pass-through: include intent in state, return it in callback, and set redirect behavior:
    - intent=login + no match => redirect to errorUrl with error=oauth_not_linked&provider=discord
    - intent=signup + no match => pending signup => /register/complete
BUT: only do this if the current behavior is confusing in S3. Implement it as the smallest possible patch in authOnboardingService.js.
(If you touch backend, do NOT refactor; just parse req.query.intent in start and pass it through state.)

--------------------------------------------------------------------
PHASE 4 — Session handoff robustness (graceful degradation)
Even if backend sets session, the first frontend load might not see it immediately (cross-site cookies timing).

In Auth.jsx / Protect route:
- After OAuth redirect to /app:
  - call refreshUser({ clearOnError:false }) up to 2 times with short delay (250ms then 750ms) before deciding user is not authed.
  - If still not authed, route to /login?error=session_missing and show a banner:
    “We couldn’t restore your session. Try again.”

In Login.jsx when seeing error=session_missing:
- show “Session didn’t stick” banner
- CTA “Retry Discord sign-in” and “Go back”

Also ensure axios has withCredentials enabled (already does).
Ensure backend cookie settings + sameSite=none + secure are consistent with custom domain (don’t change here).

--------------------------------------------------------------------
PHASE 5 — Hide Google from UI (requested)
- Do NOT delete code. Just hide rendering.
- In Login.jsx and Register.jsx:
  - Wrap Google button in:
    const SHOW_GOOGLE = Boolean(import.meta.env.VITE_ENABLE_GOOGLE_OAUTH === "1");
  - default false if env missing
- Keep Discord visible.
- Add small comment: “Google disabled until envs configured.”

--------------------------------------------------------------------
PHASE 6 — Final sanity checklist (code-level)
- Login page:
  - shows correct banners for oauth_failed / oauth_not_linked / session_missing
  - Discord “Continue” starts with intent=login
- Register page:
  - Discord “Continue” starts with intent=signup
- RegisterComplete:
  - handles missing token
- Query param cleanup:
  - after showing banner/toast, strip params via history.replaceState
- Build passes.

Output
- After implementing, write a short report (in a comment at top of Login.jsx or in docs/debug-notes.md) with:
  - Which bucket was the real cause in production
  - What UX guard now prevents confusion
  - What to do for users who want to link Discord to an existing account with different email:
    “Log in with password -> Settings -> Connect Discord”

END.
```
