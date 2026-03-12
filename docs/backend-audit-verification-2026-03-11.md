# Backend Audit Verification (2026-03-11)

## A) Executive Verdict
**NOT ALL GREEN**

Open items:
- `S-M1` CSRF integration mismatch between backend cookie naming and frontend token pickup.
- `S-M3` distributed rate-limiter path is incomplete in repo (Redis client dependency not declared).
- `S-M7` fail-open block/privacy enforcement still present in `socialService` and `inboxService`.

### Observed Recent Fixes (Repo Evidence)
- `S-C1` IDOR guard added in profile update path with explicit mismatch `403` code (`backend-logic/roraArch/services/identityService.js:177-202`).
- `S-C2` `SESSION_SECRET` fail-fast startup enforced (`backend-logic/server.js:23-26`).
- `S-H1` OAuth email-match no longer auto-links and redirects with explicit error (`backend-logic/roraArch/services/authOnboardingService.js:554-571`).
- `S-H3` webhook verification made fail-closed (`backend-logic/roraArch/services/callService.js:556-590` + raw body capture in `backend-logic/server.js:81-87`).
- `S-M2` chat MIME switched to explicit allowlist and standardized `unsupported_media_type` path (`backend-logic/middlewares/multer.js:14-49,62-68`; `backend-logic/server.js:153-157`).
- `/shell` production mount gate added (`backend-logic/routes.js:6-10`).
- Realtime RLS migration and claim bridge added (`backend-logic/migrations/003_realtime_rls_policies.sql:9-117`; `backend-logic/roraArch/services/realtimeTokenService.js:73-87`).

## B) Checklist Table
| Issue ID | Status | Proof (file:lines) | Notes |
|---|---|---|---|
| S-C1 updateProfile IDOR | PASS | `backend-logic/roraArch/services/identityService.js:177-202,206-247` | Target user is derived from `req.session.user.id`; body `user.id` mismatch returns `403` with `code: forbidden_profile_update`. |
| S-C2 SESSION_SECRET fallback | PASS | `backend-logic/server.js:23-26,96` | No fallback constant; missing/empty secret throws during startup. |
| S-H1 OAuth silent email linking | PASS | `backend-logic/roraArch/services/authOnboardingService.js:554-571` | Existing email match redirects with `error=oauth_email_match_needs_link`; no auto-link by email. |
| S-H2 fail-open block enforcement (messaging/look-into/presence) | PASS | `backend-logic/roraArch/services/messagingService.js:413-427`; `backend-logic/roraArch/services/lookIntoService.js:440-473`; `backend-logic/roraArch/contracts/presenceContract.js:89-106,133-149,203-210` | DB/check failures deny or hide (`403`/hidden), not allow. |
| S-H3 LiveKit webhook verification optional | PASS | `backend-logic/roraArch/services/callService.js:556-590`; `backend-logic/server.js:81-87`; `backend-logic/roraArch/mainController.js:1081` | Missing webhook secret => `503`; invalid/missing signature => `401`; raw body preserved for verification. |
| S-H4/S-H5 multer + axios dependency vulns | PASS | `backend-logic/package.json:24,37`; `backend-logic/package-lock.json:196,1327`; audit output: `found 0 vulnerabilities` | Axios and multer at upgraded versions; lockfile matches. |
| S-M1 CSRF protection | FAIL | Backend: `backend-logic/server.js:125-136`, `backend-logic/middlewares/csrfDoubleSubmit.js:3-5,49-57`; Frontend: `rora-frontend/src/axios.jsx:5-6,32-34` | Backend expects cookie `csrf_token`; frontend reads `XSRF-TOKEN`. Header injection likely misses backend cookie value. |
| S-M2 Chat MIME allowlist | PASS | `backend-logic/middlewares/multer.js:14-36,45-49,62-68`; `backend-logic/server.js:153-157` | `application/*` blanket removed; disallowed chat types map to `unsupported_media_type` 400. |
| S-M3 distributed rate limiting | FAIL | `backend-logic/shared/rateLimit.js:20-24,77-109`; `backend-logic/roraArch/services/authOnboardingService.js:280-282,369-371`; `backend-logic/roraArch/services/gifProxyService.js:68-71,136-138`; `backend-logic/package.json:22-42` | Redis path exists, but `ioredis` dependency is not declared in `package.json`, so distributed path is not repo-complete. |
| S-M4 OAuth redirect validation gap | PASS | `backend-logic/roraArch/contracts/oauthRedirects.js:19-21,62-63,66-74,80-82` | Rejects protocol-relative URLs and non-frontend external origins; falls back safely. |
| S-M6 sensitive logging cleanup | PASS | `backend-logic/roraArch/services/emailSender.js:20-23`; `backend-logic/shared/db.js:54-55`; `backend-logic/middlewares/sessionTimeout.js:1-20`; `rg` check on runtime code found no console logging of `req.session.user`/`SESSION_SECRET`/`SUPABASE_SERVICE_ROLE_KEY`/verification codes | Runtime logging no longer dumps session user objects or verification codes; db log is host-only. |
| S-M7 settings fail-open enforcement | FAIL | `backend-logic/roraArch/services/socialService.js:109-111`; `backend-logic/roraArch/services/inboxService.js:45-46,248-249,296-297`; contrast `backend-logic/roraArch/services/verseEventService.js:51-54` | Fail-open still present in social/inbox block gates (`catch { /* fail-open */ }`). |
| A3 pending signup cleanup cron | PASS | `backend-logic/scripts/cleanupAuthOnboarding.js:4-7,67-101,103-137`; `backend-logic/package.json:13` | Script exists, deletes expired `pending_signups` and old `email_verification_codes`, with cron command and schedule guidance in-file. |
| /shell production exposure | PASS | `backend-logic/routes.js:6-10` | `/shell` mounted only when `NODE_ENV` is not production. |
| Realtime RLS tables + token bridge claim compatibility | PASS (repo evidence) | `backend-logic/migrations/003_realtime_rls_policies.sql:9-117`; `backend-logic/roraArch/services/realtimeTokenService.js:73-87`; `backend-logic/roraArch/mainController.js:1085`; `rora-frontend/src/main/messages/lib/realtimeAdapter.js:24-37,190-203`; `rora-frontend/src/main/profileActivity/lib/realtimeProfileAdapter.js:93-145` | Migration defines RLS + policies for all 5 tables and uses `get_app_user_id`; token bridge emits `app_user_id`; frontend fetches bridge token and sets Realtime auth before subscribing. Runtime DB applied-state remains externally unverified. |
| db.js service-role fallback removed | PASS | `backend-logic/shared/db.js:17-24,26-27,43-45` | Backend hard-fails without service-role unless explicit dev override `ALLOW_SUPABASE_ANON_FALLBACK=1`; no silent fallback. |

## C) Remaining Gaps (if any)
### 1) S-M1 CSRF integration mismatch
- Minimal reproduction: load app, make state-changing request from frontend without manual meta token injection; backend enforces CSRF (`csrf_token` cookie + `X-CSRF-Token`) but frontend token pickup reads `XSRF-TOKEN` (`rora-frontend/src/axios.jsx:32-34`).
- Why it matters: requests may fail `403 csrf_invalid`, or teams may disable CSRF to unblock flows.
- Fix ownership: **Codex**.

### 2) S-M3 Distributed rate limiting not repo-complete
- Minimal reproduction: set `REDIS_URL` in production and hit signup/gif endpoints; limiter attempts Redis path (`backend-logic/shared/rateLimit.js:20-24`) but Redis client package is not declared in `backend-logic/package.json`.
- Why it matters: distributed limiter cannot be reliably enabled from repo state; behavior may degrade to deny-all in production fallback.
- Fix ownership: **Codex**.

### 3) S-M7 Fail-open privacy/block gates still present
- Minimal reproduction: force block-model read error during social/inbox event emission; handlers continue due `catch { /* fail-open */ }` in `socialService` and `inboxService`.
- Why it matters: can leak interactions/notifications despite blocked relationships when dependency checks fail.
- Fix ownership: **Codex**.

## D) Safe-to-Ship Conclusion
From this verification pass, backend is **not yet fully beta-safe against the full audit checklist** because `S-M1`, `S-M3`, and `S-M7` remain unresolved.

Critical/high paths (`S-C1`, `S-C2`, `S-H1`, `S-H2`, `S-H3`, dependency CVE upgrades) are materially improved and mostly green, but the remaining medium gaps should be closed before declaring full audit completion.
