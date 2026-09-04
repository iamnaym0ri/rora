Claude Opus Continuation Brief — Finish Rora Intelligence Core Rollout

Post-deploy verification → pricing → routing activation → live proof → Admin economics UI → final closure

Executor: Claude Opus
Mode: Active rollout + verification + UI completion
Current operator state: backend has been pushed and deployed; OPENAI_API_KEY has been provisioned in the backend service
Primary implementation report: latest docs/reports/intelligence-core/implementation-and-closure-report.md
Primary plan: docs/reports/intelligence-core/opus-implementation-plan.md
Deep recon: docs/reports/intelligence-core/deep-recon-truth-packet.md

0. Mission

The Intelligence Core implementation is complete in source and all 13 phases closed green in the implementation report.

What remains is the production rollout and final operational closure:

deployed-build verification
↓
pricing revision
↓
safe routing activation rehearsal
↓
target routing activation
↓
full live production verification
↓
Admin economics UI completion
↓
final certification / closure

Do not reopen architecture design unless live evidence proves a real defect.
Do not skip the production verification gates.

The goal is to reach a stable checkpoint where the full-platform product recon can begin immediately afterward.

1. Intended final routing

The desired production route split is:

translation.recipe       -> OpenAI DEEP model policy
translation.structure    -> OpenAI selected model policy
translation.framing      -> OpenAI selected model policy
translation.overrides    -> OpenAI selected model policy

aesthetic_naming.name    -> OpenAI vision-capable model policy

observability.fast       -> Anthropic
observability.reasoning  -> Anthropic
observability.critical   -> Anthropic

Important: translation.recipe must retain the deeper tier unless new evidence overturns the bake-off result.

Do not retier recipe classification merely for cost.

2. Verify the deployed build first

Before touching pricing or routing, prove production is actually running the Intelligence Core build.

Verify:

deployed SHA / release
backend health
Intelligence Core runtime present
OpenAI credential recognized as configured
Anthropic credential still configured
routing state readable
ledger writer active
Admin intelligence backend endpoints reachable

Expected routing at this moment should still be:

bootstrap effective
all routes -> Anthropic

unless the operator already activated a revision.

If production is not running the intended build:

STOP
DEPLOYMENT_STATE_MISMATCH

Do not proceed.

3. Post-deploy baseline

Before changing effective provider routes, run a bounded baseline through the deployed system.

Verify:

Self-Verse generation works under current route
Aesthetic Naming works
Observer path works
retry/deadline ownership behaves as certified
ledger records attempts
no accounting gaps
health states are coherent

Do not run a large paid corpus. This is only to establish a pre-activation production baseline.

Record baseline attempt counts, gap state, and effective routes.

4. Create the first authoritative pricing revision

The current ledger contains real attempts but they may still be unpriced_pending.

Create a pricing revision using current authoritative provider/account pricing for the exact registered models.

Requirements:

provider
exact model ID
currency
effective_from
billable dimension
unit rate
service tier where rate-selecting
cache dimensions where applicable

Do not guess prices.

Preserve the architecture:

usage truth       = intelligence_calls
pricing truth     = intelligence_pricing_revisions / rates
valuation truth   = intelligence_call_valuations

After pricing activation:

revalue existing unpriced_pending attempts;

verify new valuation rows append;

verify intelligence_calls remain immutable;

verify valuation history remains inspectable;

verify unknown/incomplete usage never becomes $0.

If pricing cannot be verified authoritatively:

STOP
PRICING_REVISION_BLOCKED

State exactly which model/rate is unresolved.

5. Activate routing revision seq 1 first

Use the root-gated named-account flow.

Do not bypass activation with direct SQL.

Seq 1 mirrors current Anthropic behavior and should create no user-visible provider change.

Purpose:

prove activation path
prove named operator attribution
prove privileged_ops_runs
prove root mutation safeguards
prove policy-backed effective routing
prove rollback

After seq 1 activation verify:

active revision = seq 1
all effective routes still match previous Anthropic behavior
backend healthy
Self-Verse works
Naming works
Observer works
ledger writes continue
valuations continue
0 accounting gaps

Rehearse rollback if safe, then restore seq 1.

If the agent cannot authenticate as a named root:

STOP
WAITING_ON_ROOT_ACTIVATION_SEQ1

State the exact operator action and resume point.

6. Activate target routing revision seq 2

Once seq 1 is proven, activate seq 2 through the normal root-gated path.

Target:

translation.*       -> OpenAI
aesthetic_naming.*  -> OpenAI
observability.*     -> Anthropic

Preserve the DEEP recipe-classification route from the bake-off.

Immediately read the effective production route table from the actual authority.

Do not infer activation success from the requested revision.

7. Full live verification after seq 2

7.1 Translation / Self-Verse

Run a bounded real Self-Verse generation using a safe operator/test account.

Verify:

request succeeds
recipe classification valid
structure valid
framing valid
overrides valid
Verse creation succeeds
planner semantics unchanged
public response unchanged

Then verify ledger truth:

run exists
every physical attempt exists
provider = OpenAI
exact models correct
call roles correct
attempt lineage correct
usage populated
valuation populated
billing state coherent
no prompt/content persisted

Specifically prove translation.recipe uses the intended deep policy.

7.2 Aesthetic Naming

Run a bounded real Naming call.

Verify:

provider = OpenAI
image URL fetch succeeds
schema succeeds
ledger attempt present
usage present
valuation present
fallback behavior unchanged

Do not use the base64 contingency unless URL reachability actually fails.

7.3 Observer

Run or wait for one controlled Observer analysis.

Verify:

provider = Anthropic
call role correct
nullable strict schema succeeds
non-executable contract intact
dedupe occurs before paid invocation
ledger row present
usage/valuation present

Do not change Observer cadence or call budgets.

7.4 Health truth

Verify:

configured
routed
reachable
recently_healthy
capability_healthy

Expected:

OpenAI:
  configured=true
  routed=Translation + Naming
  reachable=true
  capability healthy for strict JSON + vision

Anthropic:
  configured=true
  routed=Observer
  reachable=true
  capability healthy for Observer schema

No stale Anthropic-only "current provider" truth may remain.

7.5 Accounting

Verify:

new attempts > baseline
valuations present
unpriced count behaves correctly
accounting_gap count = 0
buffer depth = 0
oldest undrained = none

If accounting gaps appear, investigate before closure.

8. Rollback proof

Before declaring the target routing stable, prove provider rollback does not require a deploy.

At minimum verify the emergency override path remains valid:

RORA_INTELLIGENCE_ROUTE_OVERRIDE=anthropic

Prefer a bounded route-revision rollback rehearsal if safe.

Do not leave the emergency override enabled.

9. Complete the Admin economics UI

Once real production data exists under seq 2, complete the missing Admin visual/read layer.

Backend endpoints already exist.

Required surfaces:

Economics overview

total AI spend
today / 7d / 30d spend
spend by workload
spend by provider
spend by model

Self-Verse economics

mean / median / p95 cost
cost per accepted Verse
calls per accepted Verse
retry rate
failed paid attempts
reroll rate
reroll cost
cost by recipe
latency by recipe
p50 / p95 latency

Provider/model health

configured
routed
reachable
recently healthy
capability healthy
effective routes
effective models

Accounting truth

unpriced calls
usage-incomplete calls
indeterminate attempts
accounting gaps
buffer depth
last ledger failure
oldest undrained age

Pricing state

Admin/root read:

active pricing revision
effective date
models covered
unpriced model count

Root-only mutation controls may expose:

routing revision activation/rollback
provider enable/disable
model policy
pricing revision management
revaluation

using existing high-blast privilege flow.

10. Admin UI constraints

Reuse the existing Admin design language.

Reuse:

AccessGate
PortalContext
API client
StatusBadge
JsonBlock
Paginator
InlineConfirmPanel
InlineStepUpPanel
ReasonCodeField
existing loading/error/empty/Refresh patterns

Add only:

time-range control
currency formatter
cost/latency series view
unpriced/gap indicators

Prefer a simple inline SVG/series view before adding a chart dependency.

Manual refresh is acceptable for MVP.

Do not redesign the Admin portal.

11. Admin visual verification

After UI implementation, verify with a browser-capable path if available.

Check:

root sees intended mutation controls
admin sees economics/health but not root mutation controls
non-admin denied backend-side
time ranges work
currency formatting correct
unpriced/gap states explicit
no per-user identity in normal economics views
responsive layout acceptable
no console errors
loading/empty/error states correct

If visual browser verification is unavailable:

UI_VISUAL_VERIFY_REQUIRED

Do not claim visual certification from source inspection alone.

12. Park unrelated defects

Do not absorb these into the Intelligence Core rollout unless they block closure:

recipeHint validated after destructive reroll discard
per-process rate-limit fallback
dead Observer knobs
observerContract.js stale phase2Status

The recipeHint defect remains recommended urgent and should be fixed separately after closure.

13. Final production certification

Run the complete safe contract/certification suite:

baseline tests
intelligence isolation
Anthropic adapter
OpenAI adapter
routing
ledger
durability/gaps
pricing/revaluation
health
Observer portability
Admin route/privilege tests
Admin frontend tests

Then bounded live proofs:

Translation -> OpenAI
Naming -> OpenAI
Observer -> Anthropic
ledger + valuation
health truth
routing rollback

No unnecessary paid corpus.

14. Final closure report

Update the existing Intelligence Core implementation/closure report or add a final rollout addendum.

Required final sections:

Production Deployment State

Pricing Revision

Seq 1 Activation Proof

Seq 2 Activation Proof

Effective Routes

Translation Live Proof

Naming Live Proof

Observer Live Proof

Ledger / Valuation Proof

Accounting Gap State

Health State

Admin UI Completion

Root/Admin Authorization Proof

Rollback Proof

Final Test Totals

Remaining Parked Issues

Stable Checkpoint Commit / Deployment SHA

The final route table must be explicit.

15. Final verdict

End with exactly one:

INTELLIGENCE_CORE_PRODUCTION_GREEN
STABLE_CHECKPOINT_READY_FOR_PLATFORM_RECON

or:

INTELLIGENCE_CORE_ROLLOUT_BLOCKED

with the exact blocker.

16. Handoff to the full-platform recon

Only when the verdict is:

STABLE_CHECKPOINT_READY_FOR_PLATFORM_RECON

may the separate product-recon agent begin using:

rora-claude-full-platform-product-recon-brief.md

That recon must record the final deployed SHA and effective provider routes as its checkpoint.

17. Operator-intervention rule

Continue automatically until a genuinely operator-only action is required.

Likely operator-held actions:

root login / routing activation
pricing approval
environment mutation if needed

When blocked:

STOP destructive progress
state exactly one operator action
state expected result
state exact resume point

Do not substitute direct SQL for a root-gated product control.

18. Safety constraints

Never:

delete historical usage/valuation rows
mutate intelligence_calls
bypass root-gated routing activation
store prompts/content/raw provider payloads
expose provider credentials
set unknown cost to zero
turn accounting failure into generation failure
re-enable broad hidden provider retries
move Observer to OpenAI in this rollout
change landing/login during this program

The goal is to switch on the architecture that is already built, prove it under real production conditions, expose its economics cleanly to Admin/root, and freeze the checkpoint for the landing-page product recon.