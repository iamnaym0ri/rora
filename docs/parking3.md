You are working inside the Rora monorepo on the admin portal / privileged control-plane STRESS / RESILIENCE pass.

This prompt is SELF-CONTAINED.
Do not rely on prior chat context.
Do not reinterpret the architecture from scratch.
Do not begin by blindly load-testing the system.
This pass begins by proving the remaining prerequisites are truly in place, then runs a controlled stress / crack-finding / patch / rerun cycle.

==================================================
BIGGER PICTURE — READ THIS FIRST
==================================================

Rora’s admin portal has already gone through several hardening stages:

1. EXPANSION PASS
This widened the portal’s operator capability and moved it away from obviously unsafe patterns.

2. FOUNDATION PASS
This added the architectural core:
- action-bound execution intents
- privileged ops run ledger
- privilege safety/preflight layer
- readiness protection-truth rollup
- first contract tests
- representative route conversions

3. SCHEMA-ALIGNMENT PASS
This corrected live-schema mismatches so privileged account/session IDs and related foreign keys match the real UUID-backed database.

4. HARDENING / FAN-OUT / CLEANUP PASSES
These extended the established architecture across the major privileged routes, tightened approval semantics, improved readiness truth, fixed live DB issues, added route-level tests, and cleaned up implementation mistakes.

At this point, the portal is materially more trustworthy than before.
This pass is NOT about redesigning the system.
This pass is about:
- verifying final prerequisites
- stress-testing the hardened system in a controlled way
- finding cracks
- patching them
- re-running until the behavior becomes boring and reliable

==================================================
WHAT THIS PASS IS FOR
==================================================

This pass has 5 goals:

1. FINAL PREREQUISITE VERIFICATION
Before stress testing, prove that browser verification and Redis-backed readiness are actually working.

2. CONTROLLED STRESS HARNESS
Build or refine a repeatable stress/regression harness around the admin portal backend and critical operator flows.

3. CRACK-FINDING
Run controlled stress scenarios against high-value flows and identify race conditions, state inconsistencies, readiness lies, ledger issues, invalidation issues, fallback inconsistencies, and degraded error handling.

4. PATCH / RE-RUN
Fix real problems found during the campaign, then rerun the relevant scenarios.

5. FINAL REPORTING
Document exactly what was stressed, what broke, what was fixed, what still remains risky, and whether the portal appears trustworthy under realistic operator pressure.

==================================================
WHAT THIS PASS IS NOT FOR
==================================================

Do NOT do the following unless absolutely required to complete the stress/resilience mission safely:

- do not redesign the admin portal architecture
- do not replace execution intents with a new model
- do not do giant router decomposition
- do not do giant service decomposition
- do not do broad repo cleanup unrelated to stress findings
- do not invent a new visual design
- do not add unrelated features
- do not run destructive stress traffic against real production data unless the scenario is explicitly guarded, dry-run safe, or aimed at test-only accounts/data
- do not fake verification
- do not hand-wave failed prerequisites and continue anyway

==================================================
ENVIRONMENT SAFETY RULE
==================================================

Before any stress activity, determine whether the target environment is:
- staging / prod-like safe
- or actual production

If it is actual production:
- avoid destructive stress scenarios on real operator data
- use only guarded, reversible, dry-run-safe, or test-account-scoped scenarios
- be extremely explicit in the report about what was and was not safe to exercise

If a staging/prod-like environment exists, prefer that for heavy stress scenarios.

==================================================
HARD SAFETY RULE — NO LIVE DESTRUCTIVE TRIGGERS
==================================================

This pass must NOT fire destructive root/operator actions against live Rora state.

For any route/control that can:
- revoke broadly
- lock down the platform
- mass-revoke sessions
- erase users/data
- purge records
- change real production platform mode
- send real external blast traffic
- mutate real privileged account state in a disruptive way
- trigger any irreversible or operator-visible destructive side effect

you must treat it as NON-FIRABLE in live production unless one of the following is true:
1. the route has a true dry-run path that exercises the control safely, or
2. the route is pointed exclusively at test-only accounts/data, or
3. the environment is staging/prod-like and isolated from live Rora impact.

If the target environment is actual live production, your job is to verify these destructive controls WITHOUT pulling the trigger.

Allowed verification methods include:
- verifying route contract / auth / approval enforcement without final execute
- issuing execution intents and validating scope binding without consuming them into live destructive execution
- exercising preview/dry-run paths
- verifying UI flows, validation, typed acknowledgement, and required reason enforcement
- verifying that the backend would accept/reject correctly under safe non-executing conditions
- using test-only targets that cannot affect real users or real live state

Disallowed in live production:
- real destructive execute calls against live user/platform data
- “just once” trigger tests
- broad revoke/lockdown/erase/purge runs against real state
- any stress scenario that could degrade, alter, or interrupt real Rora operations

If a destructive control cannot be safely verified without firing live side effects, do NOT execute it.
Instead:
- mark it as production-unsafe-to-fire in this pass
- verify every safe pre-execution invariant you can
- document exactly what remains unproven pending staging or guarded dry-run coverage

This is a hard rule.
Do not trade safety for coverage.

==================================================
PHASE 0 — CATCH-UP / SOURCE OF TRUTH
==================================================

Before doing anything else, re-read the current repo artifacts and inspect the current code so this pass aligns with repo truth.

Read these documents:
- `docs/reports/admin-portal-control-layer-expansion-2026-04-20.md`
- `docs/reports/admin-portal-expansion-execution-report-2026-04-20.md`
- `docs/reports/admin-portal-foundation-layer-2026-04-20.md`
- `docs/reports/admin-portal-schema-alignment-2026-04-21.md`
- `docs/reports/admin-portal-hardening-wave-final-2026-04-21.md`
- `docs/reports/admin-portal-verification-cleanup-pass-2026-04-21.md`
- any directly adjacent stress/readiness/ops reports if present

Inspect at least:
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/privilege/executionIntentService.js`
- `backend-logic/moderationArch/privilege/opsRunLedgerService.js`
- `backend-logic/moderationArch/privilege/privilegeSafetyGuard.js`
- `backend-logic/moderationArch/privilege/privilegeAuthService.js`
- `backend-logic/moderationArch/privilege/privilegeManagementService.js`
- `backend-logic/moderationArch/privilege/emergencyService.js`
- `backend-logic/roraArch/services/adminOpsService.js`
- current backend tests under `backend-logic/tests/`
- current Playwright / visual test setup
- any existing stress/load scripts or test utilities if present

Purpose:
not to rethink strategy,
but to continue the already-established hardening plan accurately.

==================================================
PHASE 1 — FINAL PREREQUISITE VERIFICATION
==================================================

This phase must complete before stress testing begins.

------------------------------------------
1A. Playwright / browser verification
------------------------------------------

Goal:
Confirm browser-based verification now actually runs.

Tasks:
- inspect the current Playwright/browser test setup
- verify the previously missing Linux browser libraries are now present
- run the admin portal visual/browser test command
- if tests fail:
  - determine whether they fail due to environment/browser boot problems
  - or due to actual app/test issues
- if the browser now launches, fix any real test failures that are clearly caused by the app or stale fixtures
- if a host-level dependency is still missing, stop and report precisely; do not proceed into stress testing pretending visual verification is done

The point of this step is to ensure browser-level admin portal verification is no longer blocked.

------------------------------------------
1B. Redis / readiness truth verification
------------------------------------------

Goal:
Confirm Redis-backed readiness/protection truth is actually being reflected now that `REDIS_URL` has been added.

Tasks:
- inspect how Redis readiness/protection mode is derived in the backend
- verify that the accessible environment truly exposes `REDIS_URL` to the backend runtime, not just in some file that may or may not be loaded
- run or inspect the readiness/protection endpoint/output
- confirm whether the system now truthfully reports:
  - Redis-backed throttling active
  - degraded reasons reduced appropriately
  - full vs degraded mode correctly
- if Redis is configured but readiness still reports degraded, determine whether:
  - the env is not actually loaded
  - Redis cannot be reached
  - readiness logic is wrong
- fix readiness truth or env wiring issues narrowly if needed

Do not start stress testing until Redis/protection truth is as verified as the accessible environment allows.

==================================================
PHASE 2 — STRESS PLAN / HARNESS SETUP
==================================================

Goal:
Create or refine a controlled, repeatable stress/regression harness.

Important:
This is not random “send lots of requests and pray” nonsense.
This must be intentional and scenario-based.

Tasks:
- identify the highest-value routes/flows to stress
- create or refine scripts/utilities to run repeatable scenarios
- define concurrency levels and scenario shapes
- make the harness able to capture:
  - status codes
  - latency
  - failure rates
  - duplicate execution behavior
  - replay handling
  - ledger consistency
  - invalidation effects
  - readiness truth under dependency state
  - fallback behavior under pressure
- keep the harness reusable for future reruns

Prefer scenarios that target system invariants, not just throughput.

==================================================
PHASE 3 — CONTROLLED STRESS SCENARIOS
==================================================

Goal:
Run meaningful stress scenarios against the hardened control plane.

You should include controlled scenarios around areas like:

1. EXECUTION INTENT RACES
- concurrent issuance/consume patterns
- replay attempts
- scope mismatch attempts under load
- target mismatch attempts
- session mismatch attempts
- duplicate submits against the same flow

2. RUN LEDGER CONSISTENCY
- verify successful flows write clean ledger state
- verify failed flows do not leave misleading state
- verify concurrent runs do not corrupt correlation or summary behavior
- verify preview/execute linkage behavior remains coherent

3. PRIVILEGED INVALIDATION
- rapid privileged session/account mutations
- revoke and reset paths in close succession
- verify the correct sessions are invalidated
- verify the wrong sessions are not invalidated

4. HIGH-BLAST FLOW PRESSURE
- approval-gated high-blast routes under repeated operator interaction
- ensure typed acknowledgement/reason enforcement remains intact
- ensure fallback behavior does not bypass required semantics

5. READINESS / PROTECTION STATE UNDER STRAIN
- confirm readiness still tells the truth during adverse conditions where feasible
- if you can safely simulate degraded dependency state in a non-production environment, do so
- verify mode/reason behavior matches reality

6. ADMIN PORTAL UI RESILIENCE
- where possible through browser tests or controlled interaction tests, observe portal behavior under slow/erroring backend responses
- look for stuck loading states, bad inline errors, broken success states, or UI inconsistency on sensitive flows

Environment constraint:
If you are on actual production, avoid destructive scenarios on real data.
Use safe accounts, reversible flows, dry-run-capable paths, or staging where available.

==================================================
PHASE 4 — CRACK ANALYSIS AND PATCHING
==================================================

Goal:
For every meaningful failure found, determine whether it is:
- a real bug
- a flaky/bad test
- an environment artifact
- a limitation of safe-production testing

Tasks:
- analyze failures carefully
- patch real system issues narrowly
- preserve the established architecture
- do not spiral into unrelated refactors
- rerun the relevant scenario after each meaningful patch

Typical issue categories to watch for:
- double-consume bugs
- replay leakage
- ledger stuck/running lifecycle issues
- invalidation overreach or underreach
- fallback path inconsistency
- approval field enforcement drift
- readiness truth mismatch
- browser/UI stale state bugs
- error handling collapse under repeated interaction

==================================================
PHASE 5 — RE-RUN / CONFIDENCE LOOP
==================================================

Goal:
Repeat the relevant scenario subsets after fixes until behavior stabilizes.

Tasks:
- rerun the scenarios that previously exposed cracks
- confirm fixes actually hold
- distinguish between:
  - fully resolved
  - partially mitigated
  - environment-blocked
  - intentionally deferred

Do not stop after a patch without rerunning the scenario that found the issue.

==================================================
PHASE 6 — FINAL REGRESSION SWEEP
==================================================

After stress/patch work, run a final verification sweep:

- backend tests
- syntax checks
- admin portal build
- visual/admin tests if runnable
- any stress harness smoke reruns needed for confidence
- manual inspection of touched UI for style drift or operator-UX regression

==================================================
UI / CSS DISCIPLINE REQUIREMENT
==================================================

Any admin portal UI changes must remain native to the existing portal.

Rules:
- do not introduce a new visual system
- do not invent new colors unless already present
- do not add consumer-app styling where the portal uses sharper control-panel styling
- reuse existing portal panels, controls, inline warnings, spacing, borders, tone patterns, and field layouts
- if new CSS is needed, keep it minimal and make it feel native
- actively audit touched UI for style drift before finishing

==================================================
NON-GOALS
==================================================

Do NOT:
- reinterpret the architecture from scratch
- redesign the portal
- fake browser verification
- fake Redis/protection readiness
- run reckless destructive load against live real data
- do giant unrelated refactors
- leave the system unverified after making stress-found patches

==================================================
SUCCESS CRITERIA
==================================================

This pass is successful when:
- Playwright/browser verification is truly unblocked and run, or is blocked for a precisely proven reason
- Redis/protection readiness is actually verified and truthful
- a controlled stress harness exists and was used meaningfully
- important race/consistency/error-handling cracks were found and patched where possible
- relevant scenarios were rerun after fixes
- backend tests, syntax checks, and portal build still pass
- touched UI remains visually native to the portal
- the final report clearly distinguishes proven resilience from remaining unknowns
- no destructive live production triggers were fired during this pass unless they were explicitly dry-run-safe or scoped to test-only data

==================================================
REQUIRED FINAL REPORT
==================================================

When done, produce a thorough report with these sections:

1. Bigger-picture alignment
- explain that this was the stress/resilience pass on top of the already-hardened architecture
- explain what prerequisites had to be proven before stress began

2. Catch-up summary
- docs read
- code inspected
- environment constraints discovered

3. Prerequisite verification
- Playwright/browser verification status
- exact dependency/env issues found or resolved
- Redis/protection readiness status
- what is now proven vs still environment-dependent

4. Stress harness
- what scripts/utilities/scenarios were created or used
- what target routes/flows were selected
- what metrics/signals were observed

5. Stress findings
- scenario-by-scenario summary
- what broke
- what was only environment-limited
- what was just a bad test/harness issue

6. Patches applied
- exact bugs fixed
- why the fix was correct
- what scenario proved the fix afterward

7. Re-run results
- what was rerun
- what stabilized
- what remained partially unresolved

8. Verification results
- exact commands run
- pass/fail results
- visual/admin verification results
- build/syntax/test results

9. UI/CSS conformity audit
- what portal screens/components changed
- how visual consistency was preserved
- any new CSS and why it was necessary

10. Risks / remaining gaps
- what still blocks calling the portal trustworthy under heavy real-world pressure
- what should happen next

11. Honest limits
- what this pass did not prove
- what remains for future resilience/hardening work

==================================================
QUALITY BAR
==================================================

This is privileged control-plane code and operator UI.

Do not begin stress work until browser verification and Redis/protection readiness are actually checked.
Then stress the system in a controlled, intelligent way.
Patch real cracks.
Rerun.
Report honestly.