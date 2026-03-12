```text
CLAUDE COMMANDER SCRIPT — Backend/DB “Meat” Security Pass (Post-Codex Mop-Up)

Context / What already got fixed (DO NOT redo)
Another agent (Codex) already implemented + verified these items. Treat them as DONE unless you find a regression:
- SESSION_SECRET fallback removed (server now fails fast if missing/empty)
- LiveKit webhook verification is fail-closed (503 if not configured, 401 invalid signature)
- Verse joined-only invariant checks are now blocking (reject writes on verify failure)
- intelligenceState passthrough removed from main settings schema validation
- helmet + prod-only HSTS added; JSON body limit tightened to 2mb without breaking webhook raw-body
- /shell not mounted in production; sensitive logging cleanup done
- Small-fry security pack A–G completed earlier:
  - updateProfile IDOR locked to session user
  - fail-open block checks changed to fail-closed for messaging/look-into/presence
  - chat MIME allowlist tightened
  - deps updated (axios/multer), npm audit clean
  - db.js no longer silently falls back to anon key (requires service_role by default)
  - onboarding cleanup cron script added
  - oauth redirect validation hardened (blocks // and external origin)

Your mission now (the “meat”)
Deliver beta-grade security posture for Rora Main + Verse system by implementing:
1) Supabase RLS enablement for Realtime-accessed tables (and any client-accessed tables)
2) CSRF defense compatible with cross-origin cookies (sameSite none)
3) OAuth silent-linking consent redesign (prevent account takeover/confusion)
4) Distributed rate limiting (replace in-memory maps for auth + gifs + any abuse-prone endpoints)
5) Settings/privacy “fail-open” enforcement sweep with explicit policy decisions
You must produce SQL migrations, backend changes, and a final report + verification checklist.
No frontend work beyond documenting what Codex must wire later.

Non-goals
- Do not refactor unrelated subsystems.
- Do not change public API shapes unless required; if required, keep backward compatibility.
- Do not introduce large new dependencies unless necessary (prefer minimal, well-known libs).

————————————————————————————————————————————————————————
0) Preflight (MANDATORY)
Read + map current state before edits. Provide a “Preflight Findings” section.

Inspect:
- backend-logic/shared/db.js (service role, anon usage, claims)
- backend-logic/roraArch/services/realtimeTokenService.js (token bridge / JWT claims)
- any existing RLS policies/functions (get_app_user_id, current publications)
- backend-logic/roraArch/services/authOnboardingService.js (OAuth linking behavior)
- backend-logic/server.js (cookies, cors, helmet, session config)
- backend-logic/roraArch/services/gifProxyService.js (rate limiting)
- backend-logic/roraArch/services/authOnboardingService.js (rate limiting)
- settings readers across services: socialService, inboxService, verseEventService, recommendationService, etc.
- identify all tables currently subscribed via Realtime in frontend (search codebase):
  - friend_activity_events
  - user_verse_activity_events
  - connector_activity
  - dm_messages
  - main_messages
  - any others used in message/DM systems

Output:
- List all realtime tables and what the intended “viewer can see this” rule is for each.
- Confirm what JWT claims the realtime token bridge issues (e.g., app_user_id) and how Supabase verifies it.
- Confirm whether Supabase project currently has RLS disabled “project-wide” or selectively (trust but verify).

————————————————————————————————————————————————————————
1) RLS ENABLEMENT FOR REALTIME (P0)
Goal: if any client subscribes to Realtime, it must not leak data cross-user.

1.1 Decide policy approach
We use your existing realtime token bridge (like DM chats) with a JWT claim `app_user_id`.
We will enforce RLS policies using:
- get_app_user_id() SQL function (already exists) that reads claim from auth.jwt()
- Policies MUST be fail-closed.

1.2 Implement migrations
Create new SQL migration file:
- backend-logic/migrations/003_realtime_rls_policies.sql

Must include:
A) Enable RLS on these tables (if not already):
- friend_activity_events
- user_verse_activity_events
- connector_activity
- dm_messages
- main_messages

B) Policies:
friend_activity_events:
- SELECT: friend_user_id = get_app_user_id()

user_verse_activity_events:
- SELECT: user_id = get_app_user_id()

connector_activity:
- SELECT: user_id = get_app_user_id()

dm_messages:
- SELECT: ONLY if viewer is member of that dm_thread
  - You likely have dm_members table; enforce via EXISTS join:
    EXISTS (SELECT 1 FROM dm_members m WHERE m.thread_id = dm_messages.thread_id AND m.user_id = get_app_user_id())

main_messages:
- SELECT: ONLY if viewer is participant of the thread
  - Use your thread membership table (main_threads/main_thread_members or equivalent):
    EXISTS (SELECT 1 FROM main_thread_members tm WHERE tm.thread_id = main_messages.thread_id AND tm.user_id = get_app_user_id())

C) Realtime publication
- Ensure these tables are in `supabase_realtime` publication (some already are).
- If currently added, keep. If not, add them explicitly.

D) Insert/update/delete
- For client: we likely do NOT want client inserts into these core tables directly (you use backend endpoints).
- So policies should generally allow only SELECT.
- If any client path legitimately writes via Realtime, document it and implement narrowly.

1.3 Verification queries
Provide SQL snippets to verify:
- RLS enabled: SELECT relrowsecurity FROM pg_class ...
- Policies exist: SELECT * FROM pg_policies WHERE tablename IN (...)
- Realtime publication: SELECT * FROM pg_publication_tables WHERE pubname='supabase_realtime' ...

1.4 Runtime verification plan
Provide an explicit test recipe:
- Use two users (A and B) with realtime token bridge
- Subscribe as user A and confirm A cannot see B’s rows
- Confirm backend service_role writes still work

Deliverable:
- RLS policies deployed and safe for realtime usage.

————————————————————————————————————————————————————————
2) CSRF DEFENSE (P0)
Goal: protect state-changing routes because cookies are cross-site (sameSite none).

2.1 Choose a strategy
Use Double-Submit Cookie pattern (recommended for SPAs) because:
- works with cross-origin cookies
- minimal server state
- compatible with fetch/axios
Mechanics:
- Server issues a CSRF token cookie (non-HttpOnly) and expects it echoed in a header `X-CSRF-Token`.
- If missing/mismatch → 403.

2.2 Implement backend
A) Create middleware: backend-logic/middlewares/csrfDoubleSubmit.js
- On GET/HEAD/OPTIONS: no check
- On state-changing methods (POST/PATCH/PUT/DELETE):
  - require cookie `csrf_token`
  - require header `x-csrf-token`
  - compare timing-safe
- Token generation:
  - random 32 bytes base64url
- Cookie config:
  - sameSite='none', secure=true in prod, path='/', domain aligned to backend domain
  - NOT httpOnly (double-submit requires JS read or simply browser sends cookie + JS sets header from cookie)

B) Add endpoint to mint token:
- GET /rora/main/csrf
- Sets csrf cookie + returns { ok:true }
This allows frontend to initialize once.

C) Wire middleware globally in server.js, but allowlist exceptions:
- OAuth callbacks (GET) should be fine.
- LiveKit webhook (POST) must be excluded (provider won’t send CSRF header).
- Any other external webhooks must be excluded.
- File upload routes should be protected (they’re POSTs from your SPA).

2.3 Document Codex requirements (frontend)
- Axios should call `/rora/main/csrf` once on app boot (or when 403 csrf occurs), store token in memory, send header on all requests.
- If already has XSRF config, align to your header/cookie names.

Deliverable:
- CSRF protection added with minimal breakage + clear exemptions.

————————————————————————————————————————————————————————
3) OAUTH SILENT-LINKING CONSENT REDESIGN (P0)
Goal: eliminate “email-match auto-link” takeover/confusion.

Current risky behavior:
- If OAuth callback has email that matches existing user, system links automatically.

New behavior (safe):
- NEVER auto-link accounts on email match during OAuth login.
- If email matches an existing account and oauth identity doesn’t exist:
  - redirect to frontend with explicit error code:
    - /login?error=oauth_email_match_needs_link&provider=discord
  - instruct user: login with password first, then connect provider from settings.
This kills the pre-registration linking attack path.

Edge case:
- If existing user was created via oauth previously and has no password, they’ll still have oauth identity and be able to log in normally.

Implementation:
- In authOnboardingService.handleOAuthCallback:
  - keep path 1: existingIdentity → login (unchanged)
  - remove/disable path 2: email-match auto-link
  - replace with redirect error to frontend (no linking performed)
- In connect flow (requireAuth) linking remains allowed (user consent is implicit by being logged in).

Deliverable:
- Attack class S-H1 removed entirely.
- Update docs/auth-envs or relevant doc with new flow.

————————————————————————————————————————————————————————
4) DISTRIBUTED RATE LIMITING (P1)
Goal: replace in-memory rate limiting that breaks in multi-instance.

4.1 Choose infra
- Use Redis (Railway Redis or Upstash).
- Library choice: rate-limiter-flexible (common) OR implement minimal Redis INCR+EXPIRE.
Prefer minimal Redis INCR/EXPIRE to avoid dependency sprawl.

4.2 Implement
A) Create shared limiter utility:
- backend-logic/shared/rateLimit.js
- Exports functions:
  - rateLimitKeyed({ key, windowSec, limit }) returns { allowed, remaining, resetAt }
Uses Redis if REDIS_URL present; else falls back to in-memory ONLY in dev (explicitly gated).

B) Wire to:
- POST /rora/main/auth/signup/start (per email)
- POST /rora/main/auth/signup/verify-email (per token)
- /rora/main/gifs/* (per session or per user)
Optionally:
- /rora/main/realtime/token (per user)
- /rora/main/login (per IP/email) to reduce brute force

C) Env vars:
- REDIS_URL (or UPSTASH_REDIS_REST_URL + token, depending)
Document both options; implement one.

Deliverable:
- Rate limits survive restarts and scale.

————————————————————————————————————————————————————————
5) SETTINGS/PRIVACY FAIL-OPEN POLICY SWEEP (P1)
Goal: eliminate “DB outage → privacy ignored” patterns by centralizing stance.

5.1 Define explicit policy
For privacy/security controls:
- Fail-closed (deny) when enforcement cannot be evaluated.
Examples:
- friend request policy checks
- blocks checks
- presence visibility
- profile visibility gates
For “quality-of-life” toggles:
- safe default can be fail-open if it doesn’t harm privacy (explainRecommendations, recommendVerses)
But anything that can expose user data or allow unsolicited contact should be fail-closed.

5.2 Implement approach
A) Create a helper:
- backend-logic/roraArch/contracts/enforcementPolicy.js
Exports wrappers like:
- withFailClosed(fn, { defaultDecision, onErrorCode })
Where fn does DB reads; on error return deny + proper code.

B) Apply to key services flagged in report:
- socialService: friend request policy gating
- inboxService: notification gating
- verseEventService: privacy-gated event writes (friend activity fan-out)
- any other noted fail-open sites from audit

C) Ensure errors return consistent codes:
- 503 settings_unavailable (or similar) OR 403 denied_by_policy.
Pick one consistent pattern.

Deliverable:
- No more permissive defaults on DB failure for privacy/abuse surfaces.

————————————————————————————————————————————————————————
6) OUTPUT REPORT (REQUIRED)
Write docs report:
- docs/backend-security-meat-pass-2026-03-11.md

Include:
1) RLS migration SQL + policy explanation
2) CSRF strategy + endpoints + webhook exemptions
3) OAuth linking change (before/after) + threat it fixes
4) Redis rate limiting design + env vars + fallback rules
5) Settings enforcement policy decisions + list of updated callsites
6) Verification checklist (SQL + curl + two-user realtime test plan)
7) Codex handoff:
   - frontend: CSRF token bootstrap + header injection
   - frontend: OAuth email-match error UI messaging
   - ops: add Redis addon + env, run migrations

DONE.
```
