# Admin Portal Verification / Cleanup Pass - 2026-04-21

## 1. Bigger-picture alignment

This was a finishing verification and cleanup pass on top of the already-established admin portal hardening architecture. The prior passes had already added DB-backed step-up direction, action-bound execution intents, a privileged ops run ledger, safety/preflight helpers, readiness protection truth, typed acknowledgements/reasons on many sensitive flows, and route-level contract tests.

This pass did not redesign that architecture. It focused on closing implementation and verification debt before any separate stress/load campaign.

## 2. Catch-up summary

Docs read:

- `docs/parking3.md`
- `docs/reports/admin-portal-control-layer-expansion-2026-04-20.md`
- `docs/reports/admin-portal-expansion-execution-report-2026-04-20.md`
- `docs/reports/admin-portal-foundation-layer-2026-04-20.md`
- `docs/reports/admin-portal-schema-alignment-2026-04-21.md`
- `docs/reports/admin-portal-hardening-wave-final-2026-04-21.md`

Code inspected:

- privilege router, policy gate, auth service, management service, emergency service, safety guard, execution intent service, run ledger service
- curated ops router and portal ops service usage
- readiness synthesis in `adminOpsService`
- admin portal account and step-up UI
- backend privilege contract tests and Playwright visual setup

Repo drift:

- The worktree was already broadly dirty from prior passes. I preserved unrelated changes and patched only the pieces required for this verification/cleanup pass.

## 3. Protection/readiness verification

The accessible backend environment has `DATABASE_URL`, Supabase URL, and Supabase service-role credentials, but no `REDIS_URL`.

Live readiness initially reported `unsafe` because `public.privileged_sessions` was missing the step-up columns from migration 055:

- `step_up_token_hash`
- `step_up_expires_at`

Direct live schema verification confirmed both columns were absent. I applied the existing small additive migration `backend-logic/migrations/055_privileged_session_step_up.sql` directly to the live database, with `NOTIFY pgrst, 'reload schema'`, then verified both columns exist.

Post-fix readiness now reports:

- `supabase.ready: true`
- `schema.privilegedExecutionIntents: true`
- `schema.privilegedOpsRuns: true`
- `schema.userCaseNotes: true`
- `schema.privilegedSessionStepUpColumns: true`
- `protections.stepUpStore: shared_db`
- `protections.executionIntents: shared_db`
- `protections.opsLedger: shared_db`
- `protections.sessionStore: shared`
- `protections.mode: degraded`

The remaining degraded reasons are truthful for this environment:

- `redis_unconfigured`
- `ip_allowlist_ipv6_unsupported`

I also added `NOTIFY pgrst, 'reload schema'` to both 055 migration copies so future applications do not depend on a delayed PostgREST schema cache refresh.

## 4. Visual/admin verification

`npm run test:visual` now reaches the Playwright runner and starts the Vite web server, but Chromium cannot launch. Every browser test fails before app assertions.

Proven blocker:

- Chromium headless shell cannot load `libnspr4.so`.
- `ldd` also reports missing `libnss3.so`, `libnssutil3.so`, and `libasound.so.2`.

Attempted unblock:

- `npx playwright install-deps`

Result:

- failed because the installer needs sudo and this environment has no password/TTY: `sudo: a terminal is required to read the password`.

Remediation:

- run Playwright dependency installation from a sudo-capable shell, or install the missing OS packages directly (`libnspr4`, `libnss3`, and the platform package providing `libasound.so.2`), then rerun `npm run test:visual`.

## 5. Consistency sweep

Fixed inconsistencies:

- Applied missing live migration 055 so DB-backed step-up is actually available.
- Changed `set_ip_allowlist` policy tier from root-only to admin+, matching the existing route/service contract where admins may edit mod allowlists subject to target-tier asymmetry.
- Added `assertCan(..., "set_ip_allowlist")` in the IP allowlist route so the backend permission path and execution-intent issue path agree.
- Moved admin account creation and admin account revocation onto the intent-or-step-up plus run-ledger path with required typed acknowledgement and reason.
- Rejected unsupported privileged account tiers at both route and management-service boundaries, closing the crafted `tier: "root"` account-creation gap.
- Added run-ledger lifecycle records to curated ops routes.
- Fixed per-session revoke so it invalidates only the selected session instead of all sessions for the target account.
- Fixed ops-run `preview_fingerprint` to hash the preview payload, not the scope.

Intentionally untouched:

- Policy-gate placeholders such as `configure_portal_path`, `export_audit`, and `backfill_moderation` still have no mounted route in this portal surface.
- Strict intent-only execution is still deferred because current UI clients still use the transitional step-up fallback.

## 6. Fallback tightening

The bare `stepUpToken` fallback remains for compatibility.

Tightened behavior:

- fallback audit events now include target type, target id, scope hash, and preview fingerprint when available
- `promote_admin` and `revoke_admin` are now in the execution-intent-required set
- intent actor/session comparisons now use stable string comparison, matching the UUID-backed live schema

Deferred:

- removing fallback globally
- strict intent-only frontend migration
- two-person approval for the highest-blast actions

## 7. Regression / bug fixes

Fixed:

- live step-up column migration was missing
- session revoke invalidated all target-account sessions instead of just the selected session
- admin IP allowlist intent path was blocked by root-only policy metadata
- admin create/revoke lifecycle was still step-up-only and not ledgered
- crafted root-tier account creation was not rejected early enough
- ops ledger preview fingerprinting hashed the wrong payload
- curated ops commands lacked run-ledger lifecycle records

Verification:

- `npm run test:privilege:routes` - passed, 27/27
- `npm run test:privilege` - passed, 28/28
- `npm run check:syntax` - passed
- `node --check` on changed privilege files - passed
- `npm run build` in `rora-admin-portal` - passed
- `git diff --check` - passed
- `npm run test:visual` - blocked by missing OS browser libraries
- `npx playwright install-deps` - blocked by sudo password/TTY requirement
- `npm test` - 8/9 passed, with the known pre-existing failure: missing Supabase migration `20260316000016_rora_rls.sql`

## 8. Files changed

Backend:

- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/privilege/privilegePolicyGate.js`
- `backend-logic/moderationArch/privilege/privilegeSafetyGuard.js`
- `backend-logic/moderationArch/privilege/privilegeManagementService.js`
- `backend-logic/moderationArch/privilege/executionIntentService.js`
- `backend-logic/moderationArch/privilege/opsRunLedgerService.js`
- `backend-logic/moderationArch/privilege/router/opsRouter.js`

Frontend:

- `rora-admin-portal/src/screens/AccountsScreen.jsx`

Tests:

- `backend-logic/tests/privilegeContract.mjs`
- `backend-logic/tests/privilegeRouteContracts.test.mjs`

Migrations / build output:

- `backend-logic/migrations/055_privileged_session_step_up.sql`
- `supabase/migrations/20260420000055_privileged_session_step_up.sql`
- `backend-logic/priv-portal-dist/` regenerated by the admin portal build

## 9. UI/CSS conformity audit

UI changes were limited to `AccountsScreen.jsx`.

The admin create/revoke additions reuse existing `InlineStepUpPanel`, existing field layout, existing button tones, existing inline flow placement, and existing reason / typed-ack patterns. No new CSS, palette, card system, or visual language was introduced.

## 10. Risks / remaining gaps

Still blocking a fully trusted production control plane:

- `REDIS_URL` is absent from the accessible backend env, so rate limiting truthfully reports memory-only protection here.
- Playwright/browser verification remains blocked by host OS libraries.
- IP allowlist parsing is still limited IPv4 exact, `/24`, and `/32`; IPv6/general CIDR remains deferred.
- strict intent-only execution remains deferred until clients stop using bare step-up fallback
- two-person approval remains future work
- no stress/load campaign was run in this pass

## 11. Honest limits

This pass proves the implementation-level cleanup and schema/readiness truth from the accessible workspace and live Supabase connection. It does not prove production Redis connectivity, visual behavior in a fully provisioned browser host, high-concurrency intent consumption, or heavy real-world operator load.

Next cycle should install Playwright OS dependencies, rerun visual tests, set/verify production Redis, and then begin the separate stress/patch campaign.
