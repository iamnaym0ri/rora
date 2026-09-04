Claude Opus Amendment Brief — Rora Intelligence Core Plan

Final architecture-tweak pass before implementation approval

Executor: Claude Opus
Mode: Plan amendment only
Primary plan: docs/reports/intelligence-core/opus-implementation-plan.md
Primary recon: docs/reports/intelligence-core/deep-recon-truth-packet.md
Implementation: FORBIDDEN in this pass

0. Mission

The Intelligence Core plan is fundamentally approved.

Do not redesign the architecture from scratch.
Do not repeat broad reconnaissance.
Do not implement runtime code, migrations, provider calls, deployments, or environment changes.

This pass exists to close four architectural ambiguities discovered during final stress-testing of the plan against the Codex deep recon, Opus's active-repo verification, and the intended provider-neutral architecture.

The desired result is a revised implementation plan ready for final approval, not another discovery report.

Preserve the plan's current strengths unless one amendment below directly requires a change.

1. Approved direction to preserve

Keep these decisions unless an amendment below requires refinement:

backend-logic/intelligenceArch/
    contract/
    registry/
    policy/
    adapters/
    accounting/
    health/

Approved principles:

Consumers speak Rora-owned contracts.
Provider adapters speak vendor wire formats.

Translation      -> OpenAI initially
Aesthetic Naming -> OpenAI initially
Observer         -> Anthropic initially

Routing is policy-driven, not hardcoded.

Provider SDK imports are adapter-isolated.

A dedicated intelligence accounting plane is justified.

Admin reads economics + health.
Root owns high-blast routing/model/pricing/provider mutation.

Accounting never becomes product authority.

Unknown cost is never coerced to zero.

No prompt/content/raw provider payload ledger.

Historical cost must remain reproducible.

Anthropic extraction happens before OpenAI activation.

Accounting should be live before the provider bakeoff.

Live provider proof is mandatory for provider-shape changes.

Future provider #3 should not require consumer business-logic edits.

2. Required Amendment A — Retry ownership and physical-attempt accounting

Problem

Your verification discovered that the current Anthropic SDK performs automatic retries because Rora does not override the SDK default:

one logical generateStructured call
    ->
up to 3 HTTP attempts

Those retries are invisible to application-level accounting.

A single call-row field such as:

provider_http_attempts = N

is not sufficient as the final canonical design if Rora intends to account for every paid or possibly-paid outbound attempt.

Required resolution

Make retry ownership explicit.

Preferred target:

Intelligence Core owns retry policy.
Provider SDK automatic retries are disabled after equivalence certification.
Each physical outbound attempt becomes independently observable/accountable.

Anthropic extraction phase

Preserve current runtime behavior:

maxRetries = 2

explicitly if needed.

Do not alter retry semantics during the Anthropic adapter-equivalence phase.

Canonical retry/accounting phase

After Anthropic extraction is certified:

provider SDK retries -> 0
Intelligence Core -> owns bounded retry policy

Settle the data-model semantics.

Two valid shapes:

Option 1 — intelligence_call = physical provider attempt

intelligence_run
    -> intelligence_call attempt 1
    -> intelligence_call attempt 2

with lineage such as:

callRole
attemptIndex
logicalInvocationId
retryOfCallId

Option 2 — logical call + physical-attempt child

intelligence_run
    -> intelligence_call
        -> intelligence_provider_attempts

Use a third table only if it materially improves semantics enough to justify the extra complexity.

Choose one and justify it.

Billing uncertainty

Do not assume:

HTTP attempt = billable attempt

Distinguish situations such as:

429 before inference
connection failure
timeout after the provider may have accepted work
provider response with explicit usage

Physical attempts need a normalized billing/accounting state such as:

known_unbilled
known_usage
usage_unavailable
possibly_processed
indeterminate

or a cleaner equivalent.

A timeout after submission must never silently become $0.

Acceptance requirement

At final certification, no provider SDK may hide retry behavior that affects:

latency
billing
request IDs
usage
retry count
health

without Intelligence Core visibility.

3. Required Amendment B — Replace the ephemeral JSONL durability assumption

Problem

The current plan selected:

async non-blocking Postgres write
    ->
on failure local JSONL spool
    ->
drain at boot / interval

The intent is good, but a normal deployment-local file on Railway is ephemeral.

Therefore:

ledger insert fails
provider call succeeds
JSONL is written
Railway crashes/redeploys
local filesystem disappears
accounting evidence disappears

A plain local JSONL file cannot be described as a durable at-least-once recovery path.

Required resolution

Revise the accounting durability design.

Choose one of these evidence-compatible models:

A. External durable queue/spool

Examples only if verified suitable:

durable Redis stream / queue
persistent external spool
another durable service

Do not assume Railway Redis persistence semantics without verification.

B. Railway persistent-volume spool

Only if operationally acceptable and multi-replica/failover behavior is addressed explicitly.

C. Explicit best-effort accounting

If independent durability is not justified for MVP:

central DB write
+
best-effort process fallback
+
visible accounting_gap state
+
NO at-least-once durability claim

This is acceptable if stated honestly.

D. Minimal hybrid

For example:

awaited-but-nonfatal primary ledger write
+
durable failure queue when available
+
gap reconciliation/admin visibility

Required guarantee statement

State one exact guarantee, for example:

best effort with observable gaps

or:

at least once while either PostgreSQL or the independent durable spool remains available

Do not claim exactly-once.

Do not call an ephemeral local filesystem durable.

Admin consequence

Admin should expose the relevant failure state:

accounting gaps
failed ledger writes
queued/spooled records
oldest undrained item
reconciliation failures

as appropriate to the selected mechanism.

4. Required Amendment C — Establish exactly one provider-routing authority

Problem

Your verification correctly found that:

controlPlaneArch/intelligence.js

already contains Observer intelligence-tier/routing semantics.

The new plan also creates:

intelligenceArch/policy/routingPolicy
intelligenceArch/policy/modelPolicy

Without an explicit ownership split, this risks two provider/model routing authorities.

Required resolution

Establish:

intelligenceArch = the sole platform-wide provider/model routing authority

It owns:

provider resolution
model resolution
workload/call-role routing
capability preflight
effective policy version
provider enablement
provider/model health
provider invocation

controlPlaneArch/intelligence.js remains an Observer-domain intelligence contract, not a platform provider router.

It may continue to own:

fast / reasoning / critical semantic tiers
Observer schema
Observer parser
severity -> logical tier mapping
escalation gates
non-executable recommendation contract

but provider/model resolution becomes:

Observer logical tier
    ->
intelligenceArch route/model resolution

It must not independently choose a vendor/provider.

Migration treatment

The revised plan must state:

what stays in controlPlaneArch/intelligence.js;

what provider/model resolution moves to intelligenceArch;

what compatibility layer exists during migration;

when old provider-specific Observer config is deprecated/removed;

how stale system-registry/telemetry descriptions are corrected.

Acceptance requirement

At final certification:

there is one authoritative code path for
workload/call-role -> provider/model

No second module may produce a competing effective provider/model decision.

5. Required Amendment D — Immutable call facts versus later repricing

Problem

The plan correctly wants append-only provider/usage evidence and also supports:

unknown_model
usage_incomplete
unpriced

But later a verified pricing revision may become available.

If intelligence_calls is strict insert-only, the plan must explain how a previously unpriced historical call receives an auditable later valuation.

Required resolution

Choose an explicit valuation lifecycle.

Preferred architecture:

intelligence_calls
    immutable operational/provider/usage fact

intelligence_call_valuations
    append-only financial valuation history

Example:

call abc
    provider=openai
    model=<exact>
    usage=<immutable>

valuation v1
    status=unknown_model

valuation v2
    pricing_revision=17
    amount=...
    supersedes valuation v1

This gives:

immutable provider truth
+
auditable financial corrections

without mutating provider usage facts.

An alternative is acceptable:

controlled pricing-only updates
+
append-only pricing audit history

but justify why it is simpler and still preserves historical auditability.

Required semantics

Distinguish clearly:

usage truth
pricing truth
valuation truth

The provider call fact must never be rewritten because a pricing catalog changes.

Admin should use the latest valid valuation while retaining valuation history.

Do not recompute historical display cost directly from today's catalog.

6. Minor required refinements

6.1 Actor identity visibility

If user_id is retained on intelligence runs:

nullable
ON DELETE SET NULL

is acceptable.

Normal Admin economics endpoints should remain aggregate and must not expose per-user identity by default.

Per-user/root drill-down should exist only if a concrete operational/abuse use case requires it and policy permits it.

6.2 Park unrelated defects

Record these as separate follow-up issues:

recipeHint validated after destructive reroll discard
rate-limit fail-open / in-memory fallback softness
dead Observer knobs

Do not broaden Intelligence Core implementation to absorb them unless one directly blocks a phase gate.

6.3 Provider request IDs

Keep the current direction:

persist if policy permits
root-only drill-down

but attach IDs at the physical attempt level after retry ownership is resolved.

6.4 Timeout ownership

Keep Intelligence Core ownership of bounded deadlines.

Make timeout and retry policy one coherent subsystem, not disconnected adapter knobs.

7. Preserve these strong plan decisions

Do not regress:

intelligenceArch/ repo-native naming
neutral text/image content parts
adapter-only provider SDK imports
checked-in provider/model/capability identity
versioned routing policy
provider-specific live proof gates
Anthropic extraction before behavior change
OpenAI activation workload-by-workload
Aesthetic Naming fallback unchanged
Observer remains Anthropic initially
dedicated accounting
pricing revision + rate snapshots
Admin economics in existing control-plane stack
root-only high-blast policy mutations
configured/routed/reachable/capability health distinction
accounting live before provider bakeoff
third-provider isolation test

8. Revised phase sequencing

Update the plan only as needed to accommodate these amendments.

A likely dependency order is:

0. verification / architecture lock

1. Intelligence Core contracts + routing ownership skeleton

2. Anthropic adapter extraction
   preserve current SDK retry semantics explicitly

3. timeout/retry ownership transition
   make physical provider attempts observable
   certify behavior change separately

4. run/call accounting
   + chosen durability/gap mechanism
   + pricing/valuation architecture

5. versioned routing/model/capability policy
   Anthropic remains effective route

6. Admin economics / accounting-gap / health reads
   + root policy controls

7. OpenAI adapter

8. Aesthetic Naming neutral multimodal migration
   + OpenAI activation

9. Translation paid evaluation

10. Translation OpenAI activation

11. Observer migration to Intelligence Core routing
    Observer remains Anthropic

12. health/system-registry/config cleanup

13. final certification
    + third-provider pressure test

Adjust only if repo dependencies justify it.

Invariant:

OpenAI bakeoff happens after canonical accounting is live

9. Required updates to the plan artifact

Revise:

docs/reports/intelligence-core/opus-implementation-plan.md

and update the verification matrix if the amendments change any claim.

Add an explicit amendment/change-log section covering:

A. Retry ownership / physical-attempt semantics
B. Durable accounting fallback guarantee
C. Single routing authority
D. Valuation lifecycle

For each amendment include:

previous assumption
problem found in final review
new decision
files/modules affected
DB/schema consequence
phase consequence
test/acceptance consequence
rollback implication

10. Required new stress tests / acceptance gates

Retry ownership

one logical invocation experiences a retry;

every physical attempt is visible/accounted;

unique provider request IDs retained where available;

timeout/indeterminate billing classified correctly;

no hidden SDK retries remain at final certification.

Accounting fallback

primary ledger write failure;

selected fallback captures the event or explicitly records the gap;

restart/redeploy behavior is tested according to the stated durability guarantee;

successful product work remains successful.

Routing authority

Translation, Naming, Observer resolve through one platform authority;

Observer tier semantics remain local but cannot select provider independently;

no consumer imports routing policy internals.

Repricing

call initially has unknown pricing;

verified pricing revision is later added;

a new valuation is created/applied without rewriting usage truth;

prior valuation/history remains inspectable;

Admin reports the latest valid valuation.

11. Final third-provider pressure test

After amendments, re-run the pressure test.

Adding provider #3 should require approximately:

new adapter
provider registration
model/capability registration
pricing entries
adapter tests
live proof
routing activation

It should not require provider-support changes to:

Self-Verse planner
Aesthetic Naming business rules
Observer escalation/business logic
Admin economics aggregation
public Verse APIs

Retry/accounting must also remain provider-neutral.

If provider #3's SDK has hidden retry behavior, the adapter must not be allowed to hide it from Intelligence Core.

12. Deliverable verdict

End the revised plan with exactly one:

PLAN_AMENDED_READY_FOR_FINAL_REVIEW

or:

PLAN_AMENDMENT_BLOCKED

If blocked, name the exact unresolved architecture decision.

Do not implement.

13. Stop condition

This is the final planning tweak pass.

Allowed changes:

planning/report artifacts only

Forbidden:

runtime source
migrations
dependencies
environment variables
provider calls
Admin implementation
deployments
routing changes

The next step is external final review against the Codex truth packet.

The goal is not to make the plan longer.
The goal is to make the four remaining architectural contracts unambiguous before code exists.