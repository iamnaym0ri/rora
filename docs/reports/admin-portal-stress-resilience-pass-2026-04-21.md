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

No backend production-code patch was required by the stress scenarios.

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
