# Admin Portal Stress / Resilience Pass - 2026-04-21

## 1. Bigger-picture alignment

This was the admin portal / privileged control-plane stress and resilience pass on top of the already-hardened architecture. The goal was not to redesign the portal. It was to prove the final prerequisites, run controlled pressure against the action-bound execution and ledger contracts, patch concrete cracks, rerun, and report what remains unproven.

The two prerequisites that had to be proven before stress work were:

- browser verification must run to real app assertions, not fail at Chromium startup
- Redis/protection readiness must truthfully reflect the backend runtime environment

No live destructive root/operator action was fired. Stress traffic used mocked Express route tests and did not mutate live Supabase state.

## 2. Catch-up summary

Docs read:

- `docs/parking3.md`
- `docs/reports/admin-portal-control-layer-expansion-2026-04-20.md`
- `docs/reports/admin-portal-expansion-execution-report-2026-04-20.md`
- `docs/reports/admin-portal-foundation-layer-2026-04-20.md`
- `docs/reports/admin-portal-schema-alignment-2026-04-21.md`
- `docs/reports/admin-portal-hardening-wave-final-2026-04-21.md`
- `docs/reports/admin-portal-verification-cleanup-pass-2026-04-21.md`

Code inspected:

- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/privilege/executionIntentService.js`
- `backend-logic/moderationArch/privilege/opsRunLedgerService.js`
- `backend-logic/moderationArch/privilege/privilegeSafetyGuard.js`
- `backend-logic/moderationArch/privilege/privilegeAuthService.js`
- `backend-logic/moderationArch/privilege/privilegeManagementService.js`
- `backend-logic/moderationArch/privilege/emergencyService.js`
- `backend-logic/roraArch/services/adminOpsService.js`
- `backend-logic/shared/rateLimit.js`
- `backend-logic/tests/privilegeContract.mjs`
- `backend-logic/tests/privilegeRouteContracts.test.mjs`
- `rora-admin-portal/tests/visual/portal.spec.ts`
- `rora-admin-portal/tests/visual/helpers.ts`

Environment constraints discovered:

- The worktree was already broadly dirty from previous admin-portal work. This pass preserved existing changes and made only targeted additions/fixes.
- `backend-logic/.env` is the accessible backend env file. It exposes `REDIS_URL`, `DATABASE_URL`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`.
- The Redis URL points at a private/internal Railway host that is configured but not reachable from this workspace.
- Supabase is reachable when network escalation is allowed.
- `supertest` route tests need an ephemeral local listener; the default sandbox blocks that with `listen EPERM`, so route/stress tests were rerun with approved local-listener escalation.

## 3. Prerequisite verification

### Playwright / browser verification

Initial run:

- `npm run test:visual` in `rora-admin-portal`
- Browser launched successfully and 10/11 tests passed.
- The only failure was an app/test assertion: the flagged queue test used `getByRole("button", { name: "Clear" })`, but the current UI has both a row-level `Clear` and a batch-bar `Clear`.

Patch:

- Updated `rora-admin-portal/tests/visual/portal.spec.ts` to scope the bulk-clear click to `.batch-bar`.

Rerun:

- `npm run test:visual` passed 11/11.
- After adding desktop/iPad layout coverage, final sweep rerun passed 13/13.

Browser verification is now proven unblocked in this environment.

### Redis / readiness truth

Backend env visibility check:

- `REDIS_URL`: present
- `DATABASE_URL`: present
- `SUPABASE_URL`: present
- `SUPABASE_SERVICE_ROLE_KEY`: present

Sandboxed readiness probe:

- Reported Redis DNS failure and Supabase fetch failure because network is restricted by the sandbox.
- This was treated as an environment artifact, not readiness truth.

Escalated non-mutating readiness probe:

- Redis: `backend: "memory_fallback"`, `configured: true`, `ready: false`
- Supabase: `ready: true`, `latencyMs: 951`
- Schema:
  - `privilegedExecutionIntents: true`
  - `privilegedOpsRuns: true`
  - `userCaseNotes: true`
  - `privilegedSessionStepUpColumns: true`
- Protections:
  - `mode: "degraded"`
  - `throttling: "degraded_memory_fallback"`
  - `stepUpStore: "shared_db"`
  - `sessionStore: "shared"`
  - `executionIntents: "shared_db"`
  - `opsLedger: "shared_db"`
  - `ipAllowlistParsing: "limited_ipv4"`
  - `degradedReasons: ["rate_limit_memory_fallback", "ip_allowlist_ipv6_unsupported"]`

Conclusion:

- Readiness truth is working.
- Supabase-backed step-up, execution intents, and run ledger are live and shared.
- Redis is configured but unreachable from this workspace, so Redis-backed throttling is not proven active here.
- The portal correctly reports degraded protection rather than pretending full protection.

## 4. Stress harness

Added:

- `backend-logic/tests/privilegeStress.test.mjs`
- `backend-logic/package.json` script: `npm run test:privilege:stress`

Harness shape:

- Express + real `privilegeRouter`
- mocked privileged session middleware dependencies through Vitest module mocks
- mocked Supabase tables for `privileged_execution_intents` and `privileged_ops_runs`
- mocked high-blast services so no live destructive side effects can occur
- scenario runner captures:
  - request count
  - duration
  - p95 latency
  - status-code counts
  - structured error-code counts
  - run ledger state
  - invalidated session IDs

Selected flows:

- backer-code batch generation as a high-blast intent-bound execute path
- execution-intent issue/consume
- replay and mismatch rejection
- step-up fallback run-ledger lifecycle
- typed acknowledgement / reason enforcement
- targeted privileged-session revocation

## 5. Stress findings

### Crack status

One crack was found and patched during the prerequisite browser-verification phase, before controlled stress began:

- The flagged-queue bulk-clear visual test used an ambiguous `Clear` button locator.
- The current portal legitimately renders both a row-level `Clear` action and the batch-bar `Clear` action.
- The test was patched to scope the action to `.batch-bar`, then `npm run test:visual` was rerun and passed.

The controlled stress harness did not expose a backend production-code crack. It found stable behavior across replay rejection, mismatch rejection, ledger lifecycle, approval enforcement, and targeted session invalidation.

### Duplicate execution-intent race

Scenario:

- 32 concurrent submits reused the same valid `generate_backer_code_batch` execution intent.

Observed:

- 1 request returned 200
- 31 requests returned 403 `intent_already_consumed`
- 1 service execution occurred
- 1 successful run ledger row was completed
- 0 failed or stuck run rows
- intent row was consumed and linked to the successful run

Metric:

- p95 latency: 123 ms

Finding:

- Replay and duplicate-submit behavior held under pressure.

### Scope/action/target/session mismatch storm

Scenario:

- 24 concurrent requests with unique invalid intents:
  - 8 scope mismatches
  - 8 wrong-action mismatches
  - 8 wrong-target mismatches
- 8 additional concurrent requests with session mismatches.

Observed:

- first phase: 24/24 returned 403 with the expected split:
  - `intent_scope_mismatch`: 8
  - `intent_action_mismatch`: 8
  - `intent_target_mismatch`: 8
- second phase: 8/8 returned 403 `intent_session_mismatch`
- 0 service executions
- 0 run ledger rows

Metrics:

- first phase p95 latency: 56 ms
- second phase p95 latency: 14 ms

Finding:

- Invalid intents were rejected before execution and before ledger start.

### Step-up fallback pressure and ledger lifecycle

Scenario:

- 20 concurrent `generate_backer_code_batch` requests using the transitional `stepUpToken` fallback.
- 10 were configured to succeed.
- 10 were configured to fail at the mocked service layer with status 503.

Observed:

- 10 returned 200
- 10 returned 503 `forced_failure`
- 10 run rows completed with `success`
- 10 run rows completed with `failed`
- 0 run rows remained `running`

Metric:

- p95 latency: 46 ms

Finding:

- Ledger lifecycle handled mixed success/failure pressure cleanly.

### Approval enforcement under pressure

Scenario:

- 30 high-blast requests under repeated operator interaction:
  - 15 with wrong typed acknowledgement
  - 15 with missing reason

Observed:

- 30 returned 400
- `typed_ack_required`: 15
- `reason_required`: 15
- 0 service executions
- 0 run ledger rows

Metric:

- p95 latency: 64 ms

Finding:

- Approval semantics did not drift or fall through under pressure.

### Targeted privileged-session revocation pressure

Scenario:

- 12 concurrent per-session revoke requests, each targeting a distinct privileged session.

Observed:

- 12 returned 200
- exactly the 12 selected sessions were invalidated
- `invalidateAllSessions` was not called
- 12 successful run rows
- 0 failed run rows

Metric:

- p95 latency: 38 ms

Finding:

- Targeted invalidation held under concurrent pressure and did not overreach into account-wide invalidation.

## 6. Patches applied

Fixed crack:

- `rora-admin-portal/tests/visual/portal.spec.ts`
  - scoped the flagged queue bulk-clear test to `.batch-bar`
  - reason: the current UI legitimately exposes two `Clear` buttons, one row-level and one batch-level
  - proof: `npm run test:visual` passed after the patch and final desktop/iPad coverage passed 13/13

Added:

- `backend-logic/tests/privilegeStress.test.mjs`
  - reusable controlled stress harness for privileged route invariants
- `backend-logic/package.json`
  - `test:privilege:stress` script

Continuation cracks patched after the initial stress report:

- Live database schema:
  - `public.system_settings.updated_by` was still `bigint` in the live database.
  - All four admin System Controls write `req.privilegedActor.id` as a UUID through `setSetting(...)`, so signup mode, waitlist URL, backer claim mode, and email sender mode were vulnerable to the same `invalid input syntax for type bigint` failure.
  - Applied the small schema fix directly to live DB: converted `system_settings.updated_by` to `uuid` and added `system_settings_updated_by_fkey` to `privileged_accounts(id) ON DELETE SET NULL`.
  - No manual migration file was created for this live fix.
- `rora-admin-portal/src/index.css`
  - forced the gate credential inputs back to transparent backgrounds, removed browser autofill color bleed with the existing black portal surface, and kept focus indication to a plain bright-white border.
  - changed the credential text selection tint from the old pink accent to neutral white translucency.
- `rora-frontend/src/main/sections/OverviewSection.jsx`
  - added pointer-based swipe handling for the main overview aesthetic post carousel, with the existing touch handler kept as fallback for browsers without pointer events.
- `rora-frontend/src/main/main.css`
  - changed the aesthetic carousel touch policy to `pan-y pinch-zoom` so iPad horizontal swipes are handled by the carousel while vertical page scroll remains native.
- `rora-admin-portal/tests/visual/portal.spec.ts`
  - fixed a stale/ambiguous Playwright password locator by matching the exact `Password` input label; the show-password icon button remains unchanged.

No backend production-code patch was required by the initial controlled stress scenarios themselves. The later execution-control audit did find and patch backend routing/preflight cracks; see section 9.3.

## 7. Re-run results

Reruns after the visual patch:

- `npm run test:visual`: 11/11 passed
- final `npm run test:visual` after desktop/iPad layout coverage: 13/13 passed

Stress reruns:

- first `npm run test:privilege:stress` failed only because the sandbox blocked local `supertest` listener binding with `listen EPERM`
- rerun with approved local-listener escalation passed 5/5
- verbose rerun passed 5/5 and emitted scenario metrics

Stabilized:

- browser verification
- duplicate intent replay rejection
- mismatch rejection
- ledger success/failure lifecycle
- approval enforcement
- targeted invalidation
- live System Controls schema compatibility for all four `/system-settings/*` controls
- admin gate credential-input styling and browser autofill neutralization
- iPad swipe handling for the main overview aesthetic carousel

Partially unresolved:

- Redis-backed throttling cannot be proven active from this workspace because the configured Redis endpoint is unreachable here.

## 8. Verification results

Commands run:

- `npm run test:visual` in `rora-admin-portal`
  - initial: 10/11 passed, 1 stale locator failure
  - rerun: 11/11 passed
  - final rerun after adding desktop/iPad layout checks: 13/13 passed
- `node --input-type=module -e "...getPlatformReadinessSnapshot..."`
  - sandboxed: network-blocked artifact
  - escalated non-mutating rerun: Supabase/schema reachable, Redis configured but unreachable, protections degraded truthfully
- `npm run test:privilege`
  - 28 passed, 0 failed
- `npm run test:privilege:routes`
  - 27 passed, 0 failed
- `npm run test:privilege:stress -- --reporter=verbose`
  - 5 passed, 0 failed
- live DB schema check for System Controls
  - before fix: `system_settings.updated_by` was `bigint`; `moderation_policy_versions.created_by` was already `uuid`
  - after fix: `system_settings.updated_by` is `uuid` with FK `system_settings_updated_by_fkey`
- rollback-only live DB verification for all System Controls
  - `system_settings.signup_mode`: UUID write passed
  - `system_settings.waitlist_url`: UUID write passed
  - `system_settings.backer_claim_mode`: UUID write passed
  - `system_settings.email_sender_mode`: UUID write passed
  - `privileged_ops_runs.actor_account_id`: UUID write passed
  - `privilege_audit_log.actor_account_id`: UUID write passed
  - `privileged_execution_intents.actor_and_session`: UUID write passed
- `npm run build` in `rora-frontend`
  - passed
- `npm run lint` in `rora-frontend`
  - failed on pre-existing unrelated lint debt outside the touched carousel files:
    `SharedPostCard.jsx`, `SharedPostOverlay.jsx`, `FeedSection.jsx`, `ProfileSection.jsx`, `VersesSection.jsx`, `verseVisuals.js`, and `verseNav.jsx`
- `npx eslint src/main/sections/OverviewSection.jsx` in `rora-frontend`
  - passed for the touched carousel file
- `npm run check:syntax`
  - passed
- `npm run build` in `rora-admin-portal`
  - passed
  - rebuilt `backend-logic/priv-portal-dist/`
- `git diff --check`
  - passed
- pre-push cleanup checks
  - new backend/Supabase migration copies `055`/`056`/`057` now compare byte-identical
  - no `console.*`, `debugger`, or `.only(` residue remains in the new privilege route/stress tests or admin portal visual tests
  - generated Playwright `rora-admin-portal/test-results/` artifact was removed
- `npm test`
  - final rerun: 9 passed, 0 failed
  - fixed by adding exact Supabase mirror files for backend RLS migrations `016` through `037`
- continuation reruns:
  - `npm run test:visual` in `rora-admin-portal`: initial continuation run failed 12/15 because `getByLabel("Password")` matched both the input and show-password button; after the test locator patch, rerun passed 15/15
  - `npm run test:privilege:routes`: 27 passed, 0 failed
  - `npm run test:privilege:stress`: 5 passed, 0 failed
  - `node --check moderationArch/privilege/privilegeRouter.js`: passed
  - `git diff --check`: passed
- execution-control continuation reruns:
  - `npm run test:privilege:routes`: 94 passed, 0 failed
  - `npm run test:privilege:stress`: 5 passed, 0 failed
  - `npm run test:privilege`: 28 passed, 0 failed
  - `npm test`: 9 passed, 0 failed
  - `npm run check:syntax`: passed
  - `node --check routes.js`: passed
  - `node --check moderationArch/privilege/privilegeRouter.js`: passed
  - `node --check moderationArch/privilege/privPortalRouteAllowlist.js`: passed
  - `npm run build` in `rora-admin-portal`: passed and rebuilt `backend-logic/priv-portal-dist/`
  - `npm run test:visual` in `rora-admin-portal`: 15 passed, 0 failed
  - `git diff --check`: passed
- DB-first realtime-control continuation reruns:
  - `npm run test:privilege:routes`: 94 passed, 0 failed
  - `npm run test:privilege:stress`: 5 passed, 0 failed
  - `npm run test:privilege`: 28 passed, 0 failed
  - `npm test`: 9 passed, 0 failed
  - `npm run check:syntax`: passed
  - `node --check roraArch/contracts/systemSettings.js`: passed
  - `node --check moderationArch/emergencyMiddleware.js`: passed
  - `node --check moderationArch/moderation/policyService.js`: passed
  - read-only live DB schema check: `system_settings`, `platform_emergency_state`, and `moderation_policy_versions` are present and DB-backed
  - `git diff --check`: passed
- final admin-control/input transparency reruns:
  - `npm run build` in `rora-admin-portal`: passed and rebuilt `backend-logic/priv-portal-dist/`
  - `npm run test:visual` in `rora-admin-portal`: final rerun passed 15/15
  - `npm run test:privilege:routes`: 94 passed, 0 failed
  - `npm run test:privilege:stress`: 5 passed, 0 failed
  - `npm run test:privilege`: 28 passed, 0 failed
  - `npm test`: 9 passed, 0 failed
  - `npm run check:syntax`: passed
  - `node --check roraArch/contracts/systemSettings.js`: passed
  - `node --check moderationArch/emergencyMiddleware.js`: passed
  - `node --check moderationArch/moderation/policyService.js`: passed
  - `git diff --check`: passed

## 9. UI/CSS conformity audit

Production UI/CSS conformance follow-up:

- Audited the current admin portal source diff for gradients, decorative shadows, blur/backdrop filters, new color tokens, and new palette usage.
- No new gradients or new color palette additions were found.
- Tightened the new paginator CSS so its select control uses the existing transparent underline input pattern instead of a boxed control.
- Removed decorative blur/backdrop-filter, drawer shadow, and rounded tablet-drawer styling so the drawer follows the existing black panel, sharp border, and portal token pattern.
- Confirmed color remains minimal and role-driven: red/danger remains reserved for emergency/destructive flows, amber/warning for warnings, white/accent for primary actions, and neutral/muted tokens for ordinary portal UI.
- Added visual coverage proving desktop and iPad layouts do not interfere:
  - desktop keeps the permanent sidebar and hides the drawer toggle
  - iPad/touch layout uses the icon drawer with lucide `Menu`/`X`
  - iPad drawer starts off-canvas, opens into a constrained 300px sidebar, closes on navigation, and avoids page-level horizontal overflow

Test-only UI verification change:

- scoped a Playwright locator to the existing `.batch-bar` structure
- scoped password-field Playwright locators to the exact `Password` input label so the existing show-password icon button is not mistaken for the field

No new visual system, gradients, fancy colors, or decorative CSS remain in the new admin portal diff. Existing portal primitives are reused: `button` variants, `field`/underline inputs, `inline-actions`, `table-meta`, `portal-line`, `portal-hover`, black panels, and the existing muted text tokens.

## 9.1 Pre-push cleanup follow-up

Additional crack found and patched during the pre-push systems check:

- `backend-logic/migrations/056_user_case_notes.sql`
  - added the same deny-all RLS lockdown already present in the Supabase migration copy
- `backend-logic/migrations/057_privileged_execution_intents.sql`
  - added deny-all RLS enablement for `privileged_execution_intents` and `privileged_ops_runs`, matching the Supabase copy
- `supabase/migrations/20260420000055_privileged_session_step_up.sql`
- `supabase/migrations/20260420000056_user_case_notes.sql`
- `supabase/migrations/20260420000057_privileged_execution_intents.sql`
  - aligned comments/content with the backend copies so both migration paths are byte-identical

Testing/dead-weight cleanup:

- removed generated `rora-admin-portal/test-results/`
- removed the stress harness console metric emitter
- removed an unused `delete()` branch from the route-contract Supabase mock
- kept active visual mock data because the current Playwright suite still uses it for queue, report, policy, emergency, account, and stats coverage
- added exact Supabase mirror files for backend RLS migrations `016` through `037`, resolving the previous `npm test` migration-inventory failure

## 9.2 System Controls and iPad UI continuation follow-up

System Controls code path traced:

- Admin portal `SystemScreen.jsx` exposes four controls:
  - `/system-settings/signup-mode`
  - `/system-settings/waitlist-url`
  - `/system-settings/backer-claim-mode`
  - `/system-settings/email-sender-mode`
- Backend routes require the correct capability, strong typed acknowledgement, reason, execution intent or step-up, then start an ops run ledger row.
- Each route writes through `setSignupMode`, `setWaitlistUrl`, `setBackerClaimMode`, or `setEmailSenderMode`.
- All four helpers call shared `setSetting(key, value, { updatedBy })`, which upserts `system_settings.updated_by = req.privilegedActor.id`.

Crack found and patched:

- Live DB had `system_settings.updated_by` as `bigint`.
- The application passes UUID privileged account IDs.
- That mismatch explains the signup-mode `invalid input syntax for type bigint` error.
- Because the same shared writer backs the other three System Controls, the same live bug could have hit them too.
- The live column is now UUID and FK-backed.

Similar type-error audit:

- `moderation_policy_versions.created_by`: already UUID in live DB.
- `privileged_ops_runs.actor_account_id`: UUID and rollback insert passed.
- `privileged_ops_runs.session_id`: UUID.
- `privilege_audit_log.actor_account_id`: UUID and rollback insert passed.
- `privilege_audit_log.session_id`: UUID.
- `privileged_execution_intents.issued_by_account_id`: UUID and rollback insert passed.
- `privileged_execution_intents.issued_by_session_id`: UUID and rollback insert passed.

Admin portal UI continuation:

- Credential fields remain native to the black portal style.
- Default, filled, focused, and WebKit autofill states now avoid blue/colored field backgrounds.
- Focus is a plain bright-white border, matching the existing control-panel style.
- No gradients, new palette, rounded card system, or decorative CSS were introduced.

iPad main overview continuation:

- The aesthetic post carousel now supports horizontal pointer swipes on iPad/touch devices.
- The change is scoped to the main overview carousel component and its existing CSS.
- Desktop arrow-button behavior and scroll-state tracking are preserved.
- `touch-action: pan-y pinch-zoom` keeps vertical page scrolling native while giving horizontal carousel swipes to the component.

## 9.3 Execution Controls continuation follow-up

Execution controls audited from the admin portal UI:

- Policy management:
  - `/policy/create`
  - `/policy/:policyId/activate`
- Emergency controls:
  - `/emergency/writes-disabled`
  - `/emergency/full-lockdown`
  - `/emergency/deactivate`
  - `/emergency/mass-revoke-sessions`
- System controls:
  - `/system-settings/signup-mode`
  - `/system-settings/waitlist-url`
  - `/system-settings/backer-claim-mode`
  - `/system-settings/email-sender-mode`
  - `/mail/test-send`
- Account/session execution controls:
  - `/accounts/:accountId/reset-credentials`
  - `/accounts/:accountId/ip-allowlist`
  - `/sessions/:sessionId/revoke`
  - `/users/:userId/erase`
  - `/users/:userId/purge-records`
- Fulfillment controls:
  - `/fulfillment/reservations/confirmation-blast/execute`
  - `/fulfillment/reservations/reopen-blast/execute`
  - `/fulfillment/backer-codes/generate`
- Curated ops controls:
  - `/ops/reap-embed-jobs`
  - `/ops/cleanup-auth-onboarding`

Crack found and patched:

- `backend-logic/routes.js` had an inline privilege-portal API allowlist for mounted `/p/:portalToken/...` requests.
- Some inner `privilegeRouter` execution routes existed and had tests, but the outer portal wrapper did not admit every UI route through to the router.
- Affected mounted portal paths included targeted session revoke, account IP allowlist/session inventory, erase/purge, case notes, and curated ops commands.
- Patch:
  - moved the portal API allowlist into `backend-logic/moderationArch/privilege/privPortalRouteAllowlist.js`
  - added the missing execution/control paths
  - updated `routes.js` to call `isPrivPortalApiPath(req.path)`
  - added `backend-logic/tests/privilegePortalRouteAllowlist.test.mjs`
  - wired that test into `npm run test:privilege:routes`

Preflight consistency crack found and patched:

- `/emergency/mass-revoke-sessions` relied on the service layer for final capability enforcement but did not run the route-level `assertCan(req.privilegedActor, "mass_session_revoke")` preflight before approval/gate/run setup.
- Patch:
  - added the route-level assertion before strong approval and execution gating.
- This keeps the emergency route aligned with the other root-only emergency controls and avoids spending approval/gate/run work before a permission denial.

Execution-control verification added:

- `backend-logic/tests/privilegeRouteContracts.test.mjs`
  - expanded high-risk execution coverage to policy create/activate, all four emergency controls, all four system controls, privileged credential reset, blasts/batches, targeted session revoke, IP allowlist edit, user erase, and moderation-record purge.
  - each high-risk route now rejects without intent/step-up and accepts a valid step-up fallback with a successful run ledger row.
  - curated ops commands execute through their service and run ledger.
  - mail test send executes through `adminOpsService.sendTestEmail`.
- `backend-logic/tests/privilegePortalRouteAllowlist.test.mjs`
  - proves the mounted portal wrapper admits every known admin portal API/control path and rejects static/document/unknown paths.

Live destructive controls:

- Not fired.
- Verification used route-contract tests, mocked service execution, live rollback-only schema probes from the prior System Controls fix, and visual/admin portal tests.

## 9.4 DB-first realtime controls follow-up

Operator requirement clarified:

- Admin controls that change platform behavior must take their truth from the database.
- Env vars are allowed only as fallbacks when no valid DB override exists.
- Code constants and env-only behavior are not sufficient for these controls because they require manual deploy/env edits and do not give the portal realtime authority.

DB-first controls traced:

- System Controls:
  - `signup_mode` writes to `system_settings` and is consumed by `/auth/signup/mode`, email signup start, OAuth pending-signup creation, OAuth complete-profile, and the legacy dev register path.
  - `waitlist_url` writes to `system_settings` and is returned by public `/auth/signup/mode`.
  - `backer_claim_mode` writes to `system_settings` and is consumed at claim validation, reservation, and authenticated redemption time.
  - `email_sender_mode` writes to `system_settings` and is consumed at verification/transactional send time.
- Emergency Controls:
  - writes-disabled/full-lockdown/deactivate write `platform_emergency_state`.
  - `emergencyMiddleware` reads `platform_emergency_state` before applying read/write locks.
- Policy Controls:
  - create/activate write `moderation_policy_versions`.
  - moderation decisions read the active policy through `policyService`.

Cracks found and patched:

- `systemSettings.js` was DB-first, but it cached reads in-process for 10 seconds.
- `emergencyMiddleware.js` read the DB but cached emergency state in-process for 5 seconds.
- `policyService.js` read the DB but cached the active moderation policy in-process for 60 seconds.
- In a multi-process deployment, those caches could delay an admin portal change even though the DB row had already changed.

Patches:

- Removed the `systemSettings.js` read cache; every `resolve*` call now reads `system_settings` directly, then falls back to env/default only when the DB has no valid override.
- Removed the emergency-state cache; every protected request reads `platform_emergency_state`.
- Removed the active-policy cache; every moderation policy lookup reads `moderation_policy_versions`.
- Left `invalidateSystemSettingCache`, `invalidateEmergencyCache`, and `invalidatePolicyCache` as no-op compatibility hooks so existing call sites remain stable.
- Updated comments that still described these controls as env-driven.

Verification added:

- `backend-logic/tests/systemSettingsRealtime.test.mjs`
  - proves database values beat env fallbacks.
  - proves changing the mocked DB row between reads is visible on the next read.
  - proves writes upsert normalized values into `system_settings` with the privileged actor UUID.
- `backend-logic/tests/runtimeControlsRealtime.test.mjs`
  - proves emergency middleware sees DB state changes on the next request.
  - proves active moderation policy changes are seen on the next policy decision.

Live DB read-only check:

- `system_settings.updated_by`: UUID.
- `platform_emergency_state.activated_by`: UUID.
- `platform_emergency_state` has row `id=1`, currently `state='normal'`.
- `moderation_policy_versions` has an active DB row.

Live DB seed applied:

- Before seeding, `system_settings` only had `waitlist_url`.
- Inserted missing rows without overwriting existing values:
  - `signup_mode = "public"`
  - `backer_claim_mode = "codes_only"`
  - `email_sender_mode = "log"`
- Existing `waitlist_url = "https://landing.rorasocial.com"` was preserved.
- These seed values match the current effective fallback behavior, so the seed makes the DB authoritative without changing runtime behavior.

## 9.5 Final admin-control realtime and input transparency sweep

Admin-control coverage after the latest follow-up:

- Platform runtime controls are now DB-first and next-read/next-request effective:
  - System Controls read `system_settings` every call and only use env/defaults as fallback.
  - Emergency Controls read `platform_emergency_state` every protected request.
  - Policy Controls read the active `moderation_policy_versions` row every moderation decision.
- Admin actions that directly affect accounts, sessions, content, casework, fulfillment, or operator data were checked from the portal API call sites:
  - account create/suspend/reactivate/revoke/IP allowlist/session revoke/reset credentials are direct backend mutations and the UI reloads accounts or session inventory after mutation
  - review queue/content actions, report decisions, appeals, feedback, bug reports, and case notes write through backend action routes and reload affected detail/list state after mutation
  - fulfillment/import/blast/backer-code/ops controls return the immediate service result instead of relying on env or pending code changes
- No additional admin portal control was found where a platform/account/data change depends on a code constant or env var as its primary source of truth.
- Remaining portal `localStorage` usage is cosmetic Root portal appearance only, not platform/account/data control state.
- Remaining timers are UI/session timers only and do not delay platform-control application.

Input-field styling patch:

- Added a global transparent baseline for all text-like `input`, `select`, and `textarea` controls in `rora-admin-portal/src/index.css`.
- Removed the WebKit autofill inset fill from credential fields and global text fields.
- Kept focus indication to the existing admin style: plain bright-white border/underline, no colored glow or new palette.
- Confirmed no inline field background colors exist in the admin portal source.
- The admin portal remains on the existing deep black base surface (`--portal-bg: #000` / body `background: #000`), with red and amber still reserved for danger/emergency and warning roles.

Test crack found and patched during this final sweep:

- The header-spacing visual test measured `.panel-header` before waiting for a rendered header.
- Added an explicit visible-header wait before measuring title/eyebrow spacing.
- This was test-only timing cleanup; no production layout change was required.

## 9.6 Live signup-mode and account-control realtime follow-up

Follow-up date: 2026-04-21 PT / 2026-04-22 UTC.

User-reported production symptom:

- The admin portal showed the system control as changed from waitlist to public signup mode.
- After refresh on Rora, the public app still showed the waitlist overlay and used the old waitlist behavior.
- Root also needs the same control authority as Admin/Mod plus Root-only actions.

Fixed:

- Live database and deployed API were checked first.
  - `system_settings.signup_mode = "public"`.
  - `system_settings.waitlist_url = "https://landing.rorasocial.com"`.
  - `system_settings.updated_by` is UUID-backed, so the previous BIGINT/UUID syntax class is not present on these rows.
  - deployed `GET https://api.rorasocial.com/rora/main/auth/signup/mode?_=live-check-final` returned:
    - `mode: "public"`
    - `waitlistUrl: "https://landing.rorasocial.com"`
- The remaining bug was frontend stale state, not a failed database write.
  - `rora-frontend/src/pages/auth/signupAvailability.js` no longer reads or writes the old `sessionStorage` cache key.
  - signup availability now coalesces only in-flight requests, then performs a fresh GET every time.
  - the GET includes a cache-busting query param and `Cache-Control: no-cache` / `Pragma: no-cache` request headers.
  - `rora-frontend/src/pages/Login.jsx` no longer reuses stale React `signupAvailability` when opening registration; it asks the backend again.
  - backend `GET /auth/signup/mode` now sends `Cache-Control: no-store, max-age=0` once this patch is deployed.
- Root privilege inheritance was verified and covered by test.
  - Existing policy code already lets Root inherit lower-tier actions through tier ordering.
  - Added a regression check for representative Mod/Admin controls: review queue, content clear, reports, user history, mod management, IP allowlist, session revoke, fulfillment view, and ops reap jobs.
- Main user ban/suspension realtime enforcement was tightened.
  - `requireAuth` now checks `moderation_subject_state` synchronously on every authenticated platform request.
  - Permanent bans return `403 account_banned`, clear the session, and do not run the protected route.
  - Active suspensions return `403 account_suspended`, include `suspended_until`, clear the session, and do not run the protected route.
  - Expired suspensions are auto-lifted to visible/clean before the request continues, matching login behavior.
  - `/users/:userId/ban` and `/users/:userId/suspend` now await `revoke_user_sessions` instead of firing the RPC in the background.
  - Their responses include `sessionsRevoked` and `sessionRevocationFailed` so the portal can distinguish the account action from session-cleanup status.
- Read-only live schema sanity check:
  - `revoke_user_sessions(integer)` exists.
  - `system_settings` has DB rows for signup, waitlist URL, backer claim mode, and email sender mode.
- Cleanup:
  - Removed generated Linux Playwright screenshot artifacts from the workspace.
  - Removed temporary live-check scripts from `/tmp`.

Audited and unchanged:

- No `rora-admin-portal` source files changed in this follow-up, so no new admin portal CSS/theme surface was introduced.
- The admin portal remains on the existing deep-black theme from the prior pass.
- Existing platform controls remain DB-first:
  - signup mode and waitlist URL through `system_settings`
  - backer claim mode through `system_settings`
  - email sender mode through `system_settings`
  - emergency controls through `platform_emergency_state`
  - policy controls through `moderation_policy_versions`
- Privileged portal account controls already validate privileged sessions against DB account/session state on every request.
- Execution controls remain routed through backend services and the run ledger; no inspected execution control depends on a code constant or env var as its primary source of truth.

Verification:

- `npm run test:privilege` passed: 29/29.
- `npm run test:privilege:routes` passed: 4 files, 98 tests.
- `npm test` in `backend-logic` passed: 9/9 confidence checks.
- `node --check middlewares/requireAuth.js` passed.
- `node --check moderationArch/privilege/privilegeRouter.js` passed.
- `npx eslint src/pages/auth/signupAvailability.js src/pages/Login.jsx tests/visual/auth.spec.ts tests/visual/helpers.ts` passed with two expected warnings because the visual `.ts` files are ignored by the current ESLint config.
- `npx playwright test tests/visual/auth.spec.ts -g "register ignores stale waitlist availability stored by an older build"` passed: 1/1.
- `npm run build` in `rora-frontend` passed.

Partial / deferred / audit mismatch:

- The deployed backend already returns the correct live public values, but it will not include the new `Cache-Control: no-store` response header until this code patch is deployed.
- The full auth visual suite still cannot be used as a clean green signal in this Linux workspace because many baseline screenshots are missing; the new stale-cache regression was run directly and passed.
- No live destructive user ban/suspension was executed during this pass. Realtime behavior is verified by route/runtime tests plus read-only live schema checks.

## 9.7 Waitlist URL, reservations, backer codes, and readiness state follow-up

Follow-up date: 2026-04-21 PT / 2026-04-22 UTC.

Scope checked:

- System Control: waitlist URL.
- Username reservation operations:
  - search/detail
  - import
  - process pending requests
  - release expired reservations
  - confirmation blast
  - reopen invite blast
  - claim-code reissue
- Backer-code operations:
  - inventory stats
  - generate batch
  - inspect/revoke
  - cleanup expired reservations
  - manual badge grant
- Platform readiness snapshot and its inline ops panels.

Backend realtime finding:

- No backend cache was found on these control surfaces.
- Waitlist URL reads from `system_settings` through the DB-first system-settings contract.
- Reservation reads/writes go directly to `username_reservations` and `username_reservation_requests`.
- Backer-code reads/writes go directly to `backer_claim_codes` and backer badge account fields.
- Platform readiness is recomputed on every `GET /platform/readiness` request from live DB/dependency inputs.

Cracks found and patched:

- The reservation screen could leave an already-open search result/detail stale after live operations changed reservation state.
  - Added a shared refresh version.
  - Live import, process, release sweep, confirmation blast, reopen blast, and claim-code reissue now trigger the open reservation search/detail to reload.
  - Dry runs intentionally do not trigger a state refresh because they do not mutate DB state.
- The backer-code screen refreshed inventory after generation and cleanup, but not after revoke or manual badge grant.
  - Revoke now refreshes backer-code inventory counts.
  - Manual grant now refreshes inventory/capacity fields because `granted_total` and remaining badge slots can change.
- Platform readiness inline ops (`reap stale embed jobs`, `cleanup auth onboarding`) did not refresh the readiness snapshot after execution.
  - Live execution now reloads `/platform/readiness` after the operation finishes.
  - Dry runs still leave the snapshot alone.

Audited and unchanged:

- Waitlist URL system-control UI already refreshed its state after save by reloading `/system-settings/waitlist-url`.
- System-control backend already writes the normalized waitlist URL into `system_settings` and then resolves the effective value again before responding.
- No new admin portal CSS, colors, gradients, or visual styles were introduced in this follow-up.
- The admin portal built bundle was regenerated so the tracked `priv-portal-dist` matches the source changes.

Read-only live database check:

- `system_settings.waitlist_url = "https://landing.rorasocial.com"`.
- `system_settings.signup_mode = "public"`.
- `system_settings.backer_claim_mode = "codes_only"`.
- `system_settings.email_sender_mode = "log"`.
- `system_settings.updated_by` type is UUID for the checked rows.
- Live reservation readiness inputs were queryable:
  - reserved reservations: 1
  - confirmation emails pending: 1
  - reopen invites pending: 1
- Live backer-code inputs were queryable:
  - active: 2
  - redeemed: 2
- Required readiness tables exist:
  - `system_settings`
  - `privileged_execution_intents`
  - `privileged_ops_runs`
  - `privileged_sessions`

Verification:

- `npm run build` in `rora-admin-portal` passed and regenerated `backend-logic/priv-portal-dist`.
- `npm run test:privilege:routes` passed: 4 files, 98 tests.
- `node --check roraArch/services/adminOpsService.js` passed.
- `node --check moderationArch/privilege/privilegeRouter.js` passed.
- `git diff --check` passed.

Partial / deferred / audit mismatch:

- This pass did not execute live destructive reservation/backer-code mutations against production data.
- The realtime guarantee here is: backend reads/writes are DB-direct, readiness recomputes from DB on every request, and the portal now refreshes affected displayed state after live mutations.

## 9.8 User/system action state and tier separation follow-up

Follow-up date: 2026-04-21 PT / 2026-04-22 UTC.

Scope checked:

- User actions:
  - user restrict, suspend, ban, lift ban
  - user erase and purge records
  - user case notes
  - content moderation clear, soft-hide, quarantine, remove, restore
  - reports, appeals, bug reports, feedback
- Privileged account actions:
  - create, suspend, reactivate, revoke
  - credential reset
  - IP allowlist
  - targeted session revoke
- System/execution actions:
  - system settings, emergency controls, policy controls
  - reservation, backer-code, and readiness execution controls
- Tier privilege separation between Mod, Admin, and Root.

Cracks found and patched:

- The content detail restore button was hidden because the portal checked `restore_content`, but the backend grants `restore_content_own` and `restore_content_any`.
  - `ModerationActionBar` now treats either backend action key as restore authority.
  - The backend remains the final enforcement layer, including own-decision vs any-decision restore rules.
- Mods with `action_appeal_own` could be authorized by the backend to action appeals on decisions they made, but the UI only showed action controls for `action_appeal`.
  - `AppealDetailScreen` now shows uphold/overturn when the actor has `action_appeal_own` and the current moderation state was actioned by that actor.
  - Non-own mod appeals still only show escalation.
- Privileged account mutations could leave expanded account/session rows stale after session-invalidating operations.
  - Suspend and revoke now close the expanded session panel for that account.
  - Revoke now also clears the inline confirmation panel after success.
  - Credential reset now reloads the account table and refreshes any expanded session inventory for that account.
  - IP allowlist updates now refresh any expanded session inventory after the backend invalidates sessions.

Audited and unchanged:

- User detail actions already call `loadDetail()` after restrict, suspend, ban, and lift-ban.
- Content detail actions already call `loadItem()` after moderation and notify-owner actions.
- Queue actions already call `loadQueue()` after single actions, assignments, and batch actions.
- Reports, appeals, bug report detail, and feedback detail already reload their list/detail state after mutations.
- System-setting panels already reload their effective state after every save.
- Emergency actions reload emergency state after execution.
- Policy create/activate reload both active policy and version history after execution.
- No new admin portal CSS, colors, gradients, or theme styles were added in this follow-up.

Tier separation finding:

- Backend action tiers remain the authority in `privilegePolicyGate`.
- Root inherits Mod and Admin actions through tier ordering; this is covered by the `root inherits representative mod and admin controls` regression test.
- Admin can manage Mod-level accounts and sessions, but target-tier asymmetry blocks Admin from targeting Admin/Root accounts for high-blast actions.
- Root-only surfaces remain Root-only:
  - emergency controls
  - signup/waitlist/backer/email system settings
  - policy create/activate
  - username confirmation/reopen blasts
  - backer-code batch generation
  - user erase/purge
- UI navigation and route gates are hints only; backend `assertCan` and safety guards remain the security boundary.

Verification:

- `npm run build` in `rora-admin-portal` passed and regenerated `backend-logic/priv-portal-dist`.
- `npm run test:visual` in `rora-admin-portal` passed: 15/15.
  - Includes iPad drawer/no-sidebar-interference coverage.
  - Includes image-preview no document-level horizontal overflow coverage.
  - Includes admin header/subtitle spacing coverage.
- `node tests/privilegeContract.mjs` passed: 29/29.
- `npm run test:privilege:routes` in `backend-logic` passed: 4 files, 98 tests.
- `npm test` in `backend-logic` passed: 9/9 confidence checks.
- `git diff --check` passed.

Partial / deferred / audit mismatch:

- No live destructive user/account/system mutation was executed during this follow-up.
- The guarantee from this follow-up is code-path and UI-state correctness: affected screens now refresh or close stale panels after mutations, and tier-gated UI action keys match backend-granted action keys.

## 9.9 System-control password-only confirmation follow-up

Follow-up date: 2026-04-21 PT / 2026-04-22 UTC.

Request:

- Remove the TOTP requirement from system controls.
- Keep password confirmation for system controls.
- Keep TOTP required for emergency controls.

Fixed:

- System-setting controls now use password-only confirmation:
  - signup mode
  - waitlist URL
  - backer claim mode
  - email sender mode
- The backend now allows direct password verification only on those system-setting routes.
- The password-only path does not mint or consume a reusable generic step-up token.
- Emergency controls still require the existing password + TOTP step-up flow.
- The admin portal system-control forms no longer render or submit a TOTP code field.
- The emergency overlay was left on the TOTP-required path.

Security / tier behavior:

- The change is intentionally scoped to system-setting controls, not emergency controls.
- Root remains able to execute the system-setting controls through the same backend action gate.
- The backend still performs the privileged session, action, target, typed acknowledgement, and run-ledger checks around system-setting execution.

Verification:

- `node --check moderationArch/privilege/privilegeAuthService.js` passed.
- `node --check moderationArch/privilege/privilegeRouter.js` passed.
- `npm run test:privilege:routes` in `backend-logic` passed: 4 files, 100 tests.
  - Includes password-only approval for system controls.
  - Includes emergency rejection when only a password is supplied.
- `npm run build` in `rora-admin-portal` passed and regenerated `backend-logic/priv-portal-dist`.
- Focused Playwright coverage passed for system password-only confirmation while emergency keeps TOTP.
- Full `npm run test:visual` in `rora-admin-portal` passed: 16/16.
- `npm test` in `backend-logic` passed: 9/9 confidence checks.
- `node tests/privilegeContract.mjs` passed: 29/29.
- `git diff --check` and `git diff --cached --check` passed.

Partial / deferred / audit mismatch:

- This follow-up did not execute a live system-setting mutation against production state.
- The guarantee here is route, contract, and admin-portal behavior: system controls require password only, and emergency controls still require TOTP.

## 10. Risks / remaining gaps

Still blocking a stronger "trustworthy under real-world pressure" claim:

- Redis is configured but unreachable from this workspace; rate limiting truthfully reports memory fallback here.
- The stress harness is mocked and route-level. It proves route/service invariants without live destructive traffic, but it does not prove production load balancer, Redis, or external email behavior under pressure.
- Transitional bare `stepUpToken` fallback remains supported and was stress-tested for ledger lifecycle, but strict intent-only execution remains future work.
- Two-person approval for the highest-blast actions remains future work.
- IP allowlist parsing still reports `limited_ipv4`; IPv6/general CIDR remains deferred.

## 11. Honest limits

This pass did not prove:

- live Redis-backed throttling is active in production
- live destructive high-blast execute paths are safe under load
- real external email blast infrastructure under concurrent operator pressure
- behavior behind the deployed production load balancer
- strict intent-only operation after removing step-up fallback

What this pass did prove:

- browser verification is unblocked and passing
- readiness correctly distinguishes shared Supabase-backed protections from degraded Redis throttling
- action-bound intent replay/mismatch rejection holds under controlled concurrent pressure
- run ledger lifecycle does not leave stuck `running` rows in mixed success/failure route pressure
- approval enforcement rejects before execution under repeated high-blast interaction
- targeted privileged-session revocation does not accidentally become account-wide invalidation
