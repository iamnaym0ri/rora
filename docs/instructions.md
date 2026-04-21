You are working inside the Rora monorepo on the admin portal / privileged control-plane follow-on hardening pass.

This prompt is SELF-CONTAINED.
Do not rely on prior chat context.
Do not reinterpret the architecture from scratch.
Do not redo the schema-alignment work unless verification shows it is still incomplete.

==================================================
BIGGER PICTURE — READ THIS FIRST
==================================================

Rora’s admin portal is a privileged operator control surface.
It is being hardened into the real day-to-day operational control plane for:
- moderation
- fulfillment
- privileged account/session management
- sensitive platform configuration
- controlled recovery/ops actions

There have already been two major prior passes before this one:

1. EXPANSION PASS
This widened the portal’s capability and moved it away from obviously unsafe patterns.
That pass added or improved:
- shared-state rate limiting
- DB-backed step-up storage
- broader step-up coverage on high-blast routes
- session inventory and revoke
- IP allowlist editing
- case notes
- readiness improvements
- curated ops commands
- more real observability

2. FOUNDATION PASS
Claude then added the architectural foundation needed for the next maturity step:
- action-bound execution authorization via execution intents
- persistent privileged ops run ledger
- shared privilege safety/preflight guard
- readiness protection-truth rollup
- first contract-style proof tests
- representative route conversions to the new architecture

That foundation pass was intentionally narrow.
It proved the pattern but did NOT fan it out everywhere.

After that, a SCHEMA-ALIGNMENT PASS was required because the live database exposed a mismatch:
- live `privileged_accounts.id` is UUID
- live `privileged_sessions.id` is UUID
- some migrations/code had assumed numeric foreign keys

That schema-alignment pass has now already been done before this prompt is being used.
Therefore, this prompt assumes:
- migrations 056 and 057 have been corrected as needed
- live schema now matches code assumptions
- the prerequisite migrations have been applied successfully
- the hardening wave may now continue

Your job is to continue the hardening rollout from that stable point.

You are NOT inventing the architecture.
You are extending the already-established direction faithfully.

==================================================
WHAT HAS ALREADY BEEN DECIDED — DO NOT RE-LITIGATE
==================================================

The following decisions are already made:

- dangerous privileged execution should move toward ACTION-BOUND authorization
- execution intents are the correct direction
- a persistent privileged ops run ledger is the correct direction
- a central privilege safety/preflight layer is the correct direction
- readiness should explicitly express degraded protection truth
- rollout sequence is:
  1. expansion
  2. foundation
  3. schema alignment
  4. verification depth
  5. pattern fan-out
  6. invalidation fan-out
  7. approval tightening
  8. protection-truth depth
  9. only later broad structural decomposition

Do NOT replace this with a different strategy.
Do NOT invent a parallel execution model.
Do NOT broaden scope into redesign.

==================================================
WHAT YOUR JOB IS NOW
==================================================

Your job in this pass is to safely continue the rollout after schema alignment.

Specifically, your job is to:
1. verify the schema-alignment work is actually complete
2. deepen verification around the new foundation
3. fan out the established `intent-or-step-up` pattern to the remaining legacy step-up routes
4. fan out centralized privileged-session invalidation through the established hook
5. add the next layer of approval tightening where it naturally fits
6. extend protection-truth depth where the backend can know more
7. run a real regression/bug pass afterward
8. ensure any touched admin portal UI remains visually native to the existing portal

==================================================
WHAT IS NOT YOUR JOB
==================================================

Do NOT do any of the following unless absolutely required to complete the assigned rollout safely:

- reinterpret the architecture from scratch
- redo the schema-alignment pass from zero
- invent a new authorization model
- replace execution intents with something else
- redesign the ops ledger model
- write a giant new policy engine
- redesign the admin portal UI
- invent a new visual language
- do giant router decomposition as the primary task
- do giant service decomposition as the primary task
- do broad repo cleanup
- do unrelated refactors
- add arbitrary new features outside this hardening wave

If a small structural cleanup is directly necessary to complete the work safely, do it narrowly and explain why.

==================================================
PHASE 0 — VERIFY THE BLOCKER IS ACTUALLY GONE
==================================================

Before implementation, verify that the schema-alignment pass really cleared the prerequisite.

You must confirm:
- migrations `056_user_case_notes.sql` and `057_privileged_execution_intents.sql` are applied in the relevant live database
- the affected tables/columns now match live UUID-backed privileged parent tables where appropriate
- backend service-role reads/writes for:
  - `user_case_notes`
  - `privileged_execution_intents`
  - `privileged_ops_runs`
  succeed as expected
- current code assumptions around privileged account/session IDs match the live schema reality
- `REDIS_URL` is present and the protection-mode/readiness logic truthfully reflects Redis-backed behavior

If this verification fails, stop and report clearly.
Do not continue rollout work on top of a still-broken prerequisite.

This phase is verification only.
Do not redo the schema alignment unless verification proves it is incomplete.

==================================================
PHASE 1 — VERIFICATION DEPTH
==================================================

Goal:
Strengthen the regression net around the foundation already introduced.

Tasks:
- install/setup `vitest` + `supertest` in `backend-logic/` if not already present
- add a minimal, clean Supabase stub strategy for DB-touching privileged flows
- write route/integration-level tests for the representative flows already on the new pattern
- prove the execution-intent model and ledger behavior at the route contract level

At minimum, for each already-converted representative flow, test:
- reject without intent and without step-up
- accept with valid step-up fallback
- accept with valid intent
- reject replayed intent
- reject scope mismatch
- reject wrong action
- reject target mismatch where applicable
- reject session mismatch where applicable
- verify ledger lifecycle path is populated on success/failure where appropriate

Keep tests close to contract truth.
Do not create brittle over-mocked nonsense.

==================================================
PHASE 2 — PATTERN FAN-OUT
==================================================

Goal:
Move the remaining legacy step-up-only privileged routes onto the established `intent-or-step-up` pattern.

Target the remaining high-blast or step-up-gated privileged routes still using the legacy step-up-only approach, including routes such as:
- platform-mode switches
- waitlist / signup / backer-claim / email-sender mode routes
- credential reset paths
- emergency-state routes
- policy activation routes
- any other remaining privileged route still using the old helper discovered by inspection

For each converted route, preserve the established architecture:
- `assertCan`
- privilege safety/preflight checks where applicable
- `requireExecutionIntentOrStepUp`
- `startRun`
- execute mutation
- audit
- `completeRun` / `failRun`

Do not create route-specific one-off patterns.
Do not bypass the run ledger on high-blast routes.
Do not create a second competing model.

==================================================
PHASE 3 — INVALIDATION FAN-OUT
==================================================

Goal:
Finish routing privilege-relevant session invalidation through the central hook established by the foundation pass.

Use:
`invalidatePrivilegedSessionsFor`

Fan this out to the appropriate existing flows, especially:
- suspend/revoke privileged account flows
- password reset / credential reset / TOTP reset paths
- role downgrade paths if present
- other privileged-account security mutations still using ad-hoc invalidation

Then reduce or remove redundant ad-hoc invalidation call sites where the central hook now owns the contract.

Be careful:
the goal is centralization without behavior loss.

==================================================
PHASE 4 — STRONG-APPROVAL TIGHTENING
==================================================

Goal:
Add the next layer of approval safety on top of the established execution-intent model.

Implement where it fits cleanly:
- typed acknowledgement
- required reason text

Focus on:
- platform-mode switch flows
- blast-like sensitive actions
- other clearly high-blast execution flows where operator intent should be made more explicit

Use the existing execution-intent / preview-fingerprint / scope model where possible.
Do not build a giant new workflow engine.

If the repo state allows a clean seam for future two-person approval, create that seam carefully.
Do not overbuild full two-person approval in a destabilizing way unless it is obviously clean and safe.

==================================================
PHASE 5 — PROTECTION-TRUTH DEPTH
==================================================

Goal:
Make readiness/protection truth more accurate where the backend can know more.

Focus on knowable protection-state facts such as:
- whether Redis-backed throttling is actually active
- whether shared-state assumptions are truly satisfied vs merely inferred
- whether session-store sharedness can be surfaced
- whether protection-relevant capability remains degraded
- whether CIDR/IP parsing capability should be surfaced explicitly if the backend can know this cleanly

This phase is about truthful protection state, not dashboard bloat.
Do not stuff readiness full of random metrics unrelated to the protection story.

==================================================
UI / CSS DISCIPLINE REQUIREMENT
==================================================

Any admin portal UI changes must follow the EXISTING admin portal design language.

You are extending a control surface, not inventing a new product.

Rules:
- do not introduce a new visual system
- do not invent new colors unless the portal already uses them
- do not add rounded/soft/flashy consumer styling if the portal uses sharper control-panel styling
- do not create one-off layout patterns that ignore the existing portal structure
- reuse existing portal panels, controls, button styles, inline warnings, spacing logic, border logic, and tone patterns whenever possible
- if new CSS is required, keep it minimal and make it feel native to the current portal
- preserve consistency with the portal’s strict CSS conventions

You must actively audit your own UI changes for style drift before finishing.

==================================================
POST-IMPLEMENTATION REGRESSION / BUG PASS
==================================================

After implementation is complete, run a deliberate bug/regression pass.

This is mandatory.

You must:
- run the relevant backend tests
- run syntax checks
- run frontend/admin portal build
- run any available visual/admin tests if present
- manually inspect touched routes/screens/components for obvious regressions
- specifically look for:
  - broken intent issuance/consumption paths
  - ledger lifecycle bugs
  - invalidation mistakes
  - fallback logic mistakes
  - protection/readiness truth mismatches
  - broken high-blast flow behavior
  - UI state bugs
  - CSS/style drift
  - inconsistencies with existing portal controls

If you find small or medium mistakes introduced by your pass, fix them before reporting.
Do not knowingly leave fresh obvious breakage behind.

==================================================
NON-GOALS
==================================================

Do NOT:
- redo schema alignment unless verification proves it failed
- reinterpret the architecture from scratch
- redesign the admin portal
- invent a new privileged-execution model
- do giant router decomposition as the main task
- do giant service decomposition as the main task
- do broad cleanup unrelated to the mission
- create broad stylistic churn
- invent new admin UI paradigms
- leave the system unverified after code changes

==================================================
SUCCESS CRITERIA
==================================================

Your pass is successful when:
- Phase 0 verifies the schema-alignment blocker is actually cleared
- the foundation has deeper integration coverage
- the remaining appropriate legacy step-up routes are moved onto the established pattern
- invalidation is routed through the central hook in the relevant places
- typed acknowledgement / required reason tightening lands where appropriate
- readiness/protection truth is extended cleanly
- the admin portal still builds, tests, and behaves coherently
- touched UI remains visually native to the portal

==================================================
REQUIRED FINAL REPORT
==================================================

When done, produce a thorough report with these sections:

1. Bigger-picture alignment
- briefly explain the already-established control-plane architecture
- explain what the expansion pass did
- explain what the foundation pass did
- explain what the schema-alignment pass fixed
- explain what your pass extended rather than invented

2. Phase 0 verification
- confirm whether the schema-alignment blocker was fully cleared
- exact verification performed
- whether migrations 056/057 are present and effective
- whether live UUID assumptions now match code

3. Catch-up summary
- docs read
- code inspected
- any repo drift discovered

4. Implementation summary
- what was verified more deeply
- what routes were fanned out onto the established pattern
- what invalidation flows were centralized
- what approval/protection tightening was added
- what remained intentionally deferred

5. Files changed
- grouped by backend / frontend / tests / migrations if any follow-up migration was needed

6. Route and flow coverage
- every privileged route converted or touched
- every invalidation flow updated
- every UI screen/component touched

7. Test and verification results
- exact commands run
- pass/fail results
- what bugs/regressions were found and fixed

8. UI/CSS conformity audit
- what portal screens/components changed
- how you ensured they match the existing design language
- any new CSS added and why it was necessary

9. Risks / remaining gaps
- anything still blocking full trust as sole day-to-day control plane
- anything still requiring manual deployment or operational follow-up

10. Honest limits
- what your pass did not prove
- what should happen next if more hardening is desired

==================================================
QUALITY BAR
==================================================

This is privileged control-plane code and operator UI.

Start by verifying the schema-alignment blocker is actually gone.
Then continue the existing hardening architecture faithfully.
Then verify hard.
Then check for regressions and style drift.
Then report clearly.

Do not behave like you are discovering the project from scratch.
Behave like an implementation agent continuing a well-defined hardening plan after a prerequisite blocker was already resolved.