```text
CODEX COMMANDER SCRIPT — Deep Verification Pass (No Fixes, Data-Gathering Only)

Mission
Do a repo-wide verification that all “Backend + DB Audit Report (2026-03-11)” findings are now resolved.
You are NOT allowed to fix anything in this pass. Only inspect, trace, and report.
Goal outcome: “all green across the board” OR a precise list of remaining gaps with file+line+proof.

Scope
- backend-logic (roraArch, verseArch, shared, middlewares, server.js, routes.js)
- rora-frontend (Main + Verse relevant)
- Supabase DB assumptions based on migrations present in repo (you cannot actually query Supabase unless you have credentials/tools; treat runtime DB state as “unknown” and verify migrations exist + are wired).

Inputs
- Use these canonical audit issue IDs as checklist:
CRITICAL:
  S-C1 updateProfile IDOR
  S-C2 SESSION_SECRET fallback
HIGH:
  S-H1 OAuth silent email linking
  S-H2 fail-open block enforcement (messaging/look-into/presence)
  S-H3 LiveKit webhook verification optional
  S-H4 multer DoS vulns
  S-H5 axios prototype pollution
MEDIUM:
  S-M1 CSRF missing + sameSite=none
  S-M2 permissive chat MIME filter
  S-M3 in-memory-only rate limiting
  S-M4 oauth redirect validation gap (// or external)
  S-M6 session user logged to console
  S-M7 settings fail-open enforcement
  A3 pending signup cleanup cron absent (auth onboarding cleanup)
DB/RLS/Reatime:
  RLS enabled for realtime tables used by frontend (friend_activity_events, user_verse_activity_events, connector_activity, dm_messages, main_messages)
  Realtime token bridge claim compatibility (get_app_user_id)
  db.js service-role fallback removed

Hard rule
- No code edits. No commits. No “quick fix while I’m here.” Just report.

————————————————————————————————————
0) Preflight: Identify “what changed” footprints
A) Locate and open:
- backend-logic/server.js
- backend-logic/shared/db.js
- backend-logic/middlewares/multer.js
- backend-logic/roraArch/services/identityService.js
- backend-logic/roraArch/services/authOnboardingService.js
- backend-logic/roraArch/contracts/oauthRedirects.js
- backend-logic/roraArch/services/callService.js
- backend-logic/roraArch/contracts/presenceContract.js
- backend-logic/roraArch/services/messagingService.js
- backend-logic/roraArch/services/lookIntoService.js
- backend-logic/roraArch/services/gifProxyService.js
- backend-logic/scripts/cleanupAuthOnboarding.js (and package.json scripts)
- backend-logic/migrations/* (list and read auth + rls + security migrations)

B) Produce a short “Observed Recent Fixes” section:
- List each major fix you see with file+line evidence.

————————————————————————————————————
1) Verification Checklist (Must be evidence-based)

For each item below, produce:
- Status: PASS / FAIL / UNKNOWN
- Evidence: file path + exact line ranges + snippet summary

1.1 S-C1 updateProfile IDOR
- Confirm updateProfile handler uses req.session.user.id as the ONLY target user id.
- Confirm any body user.id is ignored or strictly checked against session id.
- Confirm returns 403 with a clear code on mismatch.

1.2 S-C2 SESSION_SECRET fallback removed
- Confirm server boot requires SESSION_SECRET and does not default to "fallback_secret" or any constant.
- Confirm failure mode is explicit throw / process exit.

1.3 S-H1 OAuth silent email linking removed or consent-gated
- Confirm OAuth callback no longer auto-links identity purely on email match.
- Acceptable patterns:
  A) redirect to frontend with explicit error oauth_email_match_needs_link (or similar)
  B) creates pending flow requiring explicit user confirmation while already authenticated
- FAIL if auto-link on email match still exists.

1.4 S-H2 fail-open block enforcement eliminated
- Confirm messagingService, lookIntoService, presenceContract: on block-check DB errors, they deny or hide, NOT allow.
- Verify return codes and error messages are consistent.

1.5 S-H3 LiveKit webhook verification not optional
- Confirm webhook route rejects when LIVEKIT_WEBHOOK_SECRET is missing (503) AND rejects invalid signature (401).
- Confirm raw body handling exists and is correctly wired to webhook verification.

1.6 S-H4/S-H5 dependency vulns resolved
- Confirm backend-logic/package.json versions for multer and axios are at safe versions.
- Confirm npm audit report in code or lockfile indicates resolved.
- PASS if versions meet minimums and lockfile matches.

1.7 S-M1 CSRF protection
- Confirm presence of a CSRF middleware (csurf OR double-submit cookie) in server.js.
- Confirm it applies to state-changing routes but excludes external webhooks (LiveKit, etc).
- Confirm frontend sends expected headers/cookies OR at least backend is ready and documented.
- If CSRF is not implemented yet, FAIL (or UNKNOWN if intentionally deferred, but report expects solved).

1.8 S-M2 Chat MIME allowlist
- Confirm multer filter no longer accepts application/* blanket.
- Confirm returns 400 unsupported_media_type (or similar) on disallowed.

1.9 S-M3 distributed rate limiting
- Confirm rate limiting is not solely in-memory for auth + gifs.
- PASS conditions:
  - Redis-backed limiter exists (rateLimit.js or similar) AND used in relevant routes
  - or explicit infra present (Upstash) with env gating
- If still in-memory Maps, FAIL.

1.10 S-M4 OAuth redirect validation gap
- Confirm oauthRedirects rejects protocol-relative URLs (“//evil.com”).
- Confirm rejects external origins not matching FRONTEND_ORIGIN/FRONTEND_URL.
- Confirm safe fallback behavior.

1.11 S-M6 Sensitive logging cleanup
- Search for logging of:
  - req.session.user
  - verification codes (outside dev-guard)
  - SESSION_SECRET
  - SUPABASE_SERVICE_ROLE_KEY
- PASS if removed or properly gated behind explicit DEBUG flag.

1.12 S-M7 Settings fail-open enforcement
- Identify the previously flagged services:
  - socialService, inboxService, verseEventService (and any others)
- Confirm enforcement defaults are no longer permissive on DB failure for privacy/contact controls.
- PASS if fail-closed or safe defaults are documented.

1.13 A3 pending signup cleanup cron exists
- Confirm cleanupAuthOnboarding script exists and package.json includes an npm target.
- Confirm script deletes expired pending_signups and old email codes.
- Report Railway cron command and schedule suggestion if present.

1.14 /shell production exposure
- Confirm /shell is not mounted in production (NODE_ENV=production gating).
- Ensure dev behavior is explicitly guarded (and doesn’t accidentally expose prod).

1.15 Supabase RLS for realtime tables (security-critical)
- Verify migration file exists enabling RLS and adding policies for:
  - friend_activity_events
  - user_verse_activity_events
  - connector_activity
  - dm_messages
  - main_messages
- Verify get_app_user_id() function exists and policy uses it.
- Verify backend realtime token bridge issues claim matching that function.
- If migrations exist but token claim doesn’t match, FAIL.
- If migrations missing entirely, FAIL.

1.16 db.js service-role fallback removed
- Confirm shared/db.js errors if service_role is missing (or only allows anon in explicit dev override).
- FAIL if silent fallback remains.

————————————————————————————————————
2) Cross-check: Frontend usage risk
Even though focus is backend, do a quick check:
- Identify any frontend Supabase Realtime subscriptions and list which tables they subscribe to.
- Verify they rely on token bridge (not anon).
- Flag if any realtime subscription would leak without RLS (should now be solved).

————————————————————————————————————
3) Output Format (STRICT)
Deliver a single report file at:
- docs/backend-audit-verification-2026-03-11.md

Report sections:
A) Executive verdict
- “ALL GREEN” only if every item is PASS (UNKNOWN counts as not green).
- If any FAIL/UNKNOWN, list them up top.

B) Checklist table
Columns: Issue ID | Status | Proof (file:lines) | Notes

C) Remaining gaps (if any)
- For each gap: minimal reproduction / why it matters / which agent should fix (Codex vs Claude)

D) Safe-to-ship conclusion
- State explicitly whether backend is beta-safe from the audit POV.

No fixes, no patches, no code edits. End.
```
