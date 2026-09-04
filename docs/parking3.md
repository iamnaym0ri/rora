Claude Opus Planning Brief — Rora Intelligence Core

Mission

Use the Codex deep-recon truth packet at docs/reports/intelligence-core/deep-recon-truth-packet.md as the evidence map, while independently inspecting the active repo as the runtime authority, to produce a concrete implementation plan for the new Rora Intelligence Core.

This pass is planning + targeted verification only.

Do not implement runtime code, install dependencies, create migrations, change provider configuration, call paid providers, deploy, or modify Admin behavior.

The plan will be reviewed against the Codex packet line by line before implementation begins.

1. Desired end state

The target architecture is:

Consumers
│
├── Translation / Self-Verse generation
├── Aesthetic Naming
├── Observability Intelligence
└── future intelligence workloads
        ↓
Rora Intelligence Core
│
├── Normalized Invocation / Result / Error Contract
├── Workload + Call-Role Routing Policy
├── Model Policy
├── Provider Registry
├── Model / Capability Registry
├── Provider Adapters
│   ├── Anthropic
│   ├── OpenAI
│   └── future providers
├── Provider / Route Health Truth
├── Run + Call Usage Ledger
├── Pricing Catalog / Historical Cost Accounting
└── Admin Economics + Intelligence Operations Surface
        ↓
Provider SDKs / APIs

Initial production routing after certification:

translation / Self-Verse       -> OpenAI
aesthetic naming               -> OpenAI
observability intelligence     -> Anthropic

The routing must be policy/configuration-driven, not hardcoded into business logic.

Adding a future provider should ideally require only:

new adapter
provider/model/capability registration
pricing data
contract/live proof
routing activation

and should not require edits to planner business logic, Aesthetic Naming business rules, Observer escalation logic, or public API contracts.

The existing Verse Config Core is not the routing authority for this system. Intelligence is a sibling platform domain.

2. Starting truth from Codex — verify before adopting

Codex classified the current state as:

Provider architecture readiness: PARTIAL_PROVIDER_ABSTRACTION
Routing readiness:              ROUTING_AUTHORITY_NEEDS_DESIGN
Usage/cost persistence:         DEDICATED_INTELLIGENCE_LEDGER_JUSTIFIED
Admin readiness:                ADMIN_BACKEND_REUSABLE_UI_WORK_NEEDED
Implementation risk:            MODERATE

The truth packet proposes a sibling Intelligence Core while temporarily preserving modelProvider.generateStructured(...) as a compatibility façade.

Do not merely repeat Codex. Independently verify any claim that materially affects architecture.

3. Mandatory verification matrix before architecture planning

Create a verification matrix:

Claim
Codex evidence
Opus active-repo verification
Result: CONFIRMED / REFINED / REJECTED / UNKNOWN
Planning consequence

At minimum verify:

Shared seam and workload inventory

Confirm exactly three active external generative workload families:

Self-Verse Translation

Aesthetic Naming

Observer/control-plane interpretation

Confirm their real generateStructured call paths and search for any hidden provider call elsewhere.

Current provider seam

Inspect backend-logic/verseArch/translation/core/modelProvider.mjs and verify:

Anthropic SDK ownership;

credential predicate;

client caching;

request/content/schema mapping;

effort/model logic;

refusal/truncation/error normalization;

returned usage;

richer discarded usage and provider request IDs.

Self-Verse paid fanout

Verify:

4 calls without recipe hint / 3 with hint;

max validation path 7 / 6;

structure + framing parallelism;

1-call clarify/out-of-scope path;

Promise.all sibling-success telemetry loss.

Reroll lifecycle

Verify old Verse discard-before-spend, replacement identity availability, late new Verse ID, and existing audit limitations. This project should account for existing reroll behavior, not redesign the UX unless required by a core invariant.

Aesthetic Naming

Verify Anthropic-native image blocks, schema, one-call path, fallback semantics, timeout layering, active caller, and total telemetry discard.

Observer

Verify Anthropic-only dispatch, automatic scheduler, call budgets, schema optionality, post-call dedupe, success-only usage persistence, failure usage loss, unused concurrency setting, and health/config truth.

Existing observability persistence

Sample and verify why platform_analyses, platform_observations, platform_process_runs, and verse_operational_events are not suitable canonical per-attempt financial ledgers.

Admin architecture

Verify current control-plane router, privilege gates, root/admin inheritance, high-blast mutation patterns, Observability UI primitives, and absence of current economics/routing UI.

Deployment/config

Inspect checked-in deployment/config surfaces. Mark external Railway/runtime facts OPERATOR VERIFY if they cannot be safely established. Never print secrets.

4. Core architecture requirements

These are requirements unless active repo evidence proves a better equivalent.

Consumers speak Rora; adapters speak vendors

No consumer may emit Anthropic/OpenAI request blocks.

Consumer-facing inputs should be Rora-owned concepts:

instructions/system intent;

ordered text/image parts;

canonical schema;

reasoning intent;

max output budget;

workload/call role;

correlation context.

Provider-native wire objects must terminate inside provider adapters.

Provider SDK isolation

Provider SDK imports should live only inside adapter modules, with tests preventing future leakage.

Workload is separate from provider/model

Consumers ask for a workload/call role. Routing resolves provider/model.

Simultaneous split routing

Architecture must support:

Translation      -> OpenAI
Aesthetic Naming -> OpenAI
Observer         -> Anthropic

Product/security contracts remain stable

Avoid behavioral changes to:

/verses/generate;

planner semantics;

plan validator;

resolver/recipe adapters;

Verse persistence;

Observer non-executable output;

Aesthetic Naming fallback.

Accounting is not creation authority

A ledger failure must not turn successful product work into user-visible failure.

Unknown cost is not zero

Support explicit unpriced/incomplete/indeterminate states.

Historical economics must remain reproducible

A current price change cannot rewrite prior cost.

No prompt/content ledger

Do not persist prompts, descriptions, generated framing/raw structured output, image URLs/bytes, raw provider errors, credentials, auth/session material, or arbitrary metadata.

5. Design the normalized Intelligence Core contract

Do not blindly preserve the old signature. Define the smallest stable contract required by current workloads.

Evaluate input concepts such as:

workload
callRole
instructions
ordered content parts
schema
reasoning intent
maxOutputTokens
optional route/model override where allowed
run/call correlation
timeout/abort
privacy/storage controls

Define a normalized result with at least:

parsed
provider
model
wallMs
normalized outcome/finish
provider request ID if permitted
usage dimensions
routing policy revision
pricing status/cost coordinates

Define a Rora-owned error taxonomy that can normalize:

unconfigured
auth
rate limit
unavailable/network
timeout
refusal
incomplete/truncated
malformed/parse
schema/capability

Retryability must be separate from whether Rora automatically retries.

Never expose SDK error objects.

6. Workload and call-role vocabulary

Create fixed enumerated workload/call-role identifiers suitable for routing, model selection, accounting, Admin grouping, and retries.

Reconcile current reality including:

translation:
  recipe
  structure
  framing
  overrides
  retry roles

aesthetic_naming:
  naming

observability:
  fast
  reasoning
  critical

Codex found current callKind insufficient because structure and overrides share selection semantics and attempts are not explicit.

Do not create arbitrary per-recipe workloads unless evidence demonstrates a real need.

7. Provider and capability registries

Settle the boundary between static identity and runtime policy.

Codex evidence favors:

checked-in adapter/provider identities;

conservative model/capability truth;

durable enablement/routing policy overlay.

Capability truth must cover current requirements:

structured output;

vision;

supported reasoning effort levels;

max output constraints;

usage dimensions;

refusal/incomplete semantics;

storage control;

timeout behavior;

cached-input accounting.

Capability validation must occur before spend.

Avoid speculative tool/audio/web capabilities unless needed to express a verified current contract.

8. Anthropic adapter extraction phase

Plan a distinct behavior-preserving phase that:

moves Anthropic client/wire/error/usage logic into an Anthropic adapter;

keeps effective runtime behavior unchanged;

keeps Anthropic active during equivalence certification;

adds mocked adapter contract tests;

proves existing planner/Naming/Observer contracts still pass.

This must separate architecture-refactor bugs from OpenAI behavior differences.

9. OpenAI adapter

Plan support using the then-current official OpenAI Responses/Structured Outputs contract.

Cover:

instructions/system mapping;

text input;

neutral image_url → provider image mapping;

strict structured output;

refusal;

incomplete/max-output;

reasoning effort;

usage and cached input;

provider/model identity;

provider request ID;

store:false;

safe metadata/safety identifier if used;

timeout;

normalized errors.

Model-specific live proof is required before activation. Generic provider documentation is not enough.

Do not choose target models in this planning pass unless current model capabilities/pricing are explicitly verified.

10. Aesthetic Naming migration

Initial desired provider: OpenAI.

Plan:

neutral ordered multimodal content;

adapter-owned image mapping;

no provider-native block construction in Naming;

unchanged title/subtitle/tags validation;

unchanged null/fallback behavior;

central accounting retained even when product falls back;

reconcile Intelligence Core timeout with the existing outer HTTP timeout.

Do not add image-fetch/SSRF infrastructure unless real provider URL behavior requires it.

Image URL accessibility is a live activation gate.

11. Observer portability while retaining Anthropic

Initial provider remains Anthropic.

Still remove architectural Anthropic lock-in.

Codex suggests a provider-neutral strict schema where optional semantics become required nullable fields. Verify that representation against current Anthropic behavior and the intended OpenAI structured-output subset before adopting it.

Preserve:

non-executable Observer results;

escalation/call budgets;

no implicit cheaper-tier fallback;

scheduling behavior.

Address the duplicate-spend-before-dedupe problem.

Separate:

analysis artifact caching/deduplication;

append-only provider-attempt accounting.

platform_analyses must not remain billing truth.

12. Routing policy authority

Codex found no existing shared scoped routing authority.

Design a dedicated versioned Intelligence policy using the strongest verified Rora-native precedent.

Strong candidate:

checked-in provider/model/capability identities
+
DB-backed versioned/effective routing policy
+
environment bootstrap/emergency rollback

The plan must specify:

policy version;

effective/activation semantics;

audit;

rollback;

validation;

capability preflight;

startup behavior;

unrouted provider behavior;

routed-but-unconfigured behavior.

Initial effective policy:

translation.*        -> OpenAI
aesthetic_naming.*   -> OpenAI
observability.*      -> Anthropic

Installed but unrouted providers must not make startup unhealthy merely because their credentials are absent.

13. Model policy

Resolve the difference between:

Translation's direct per-kind models;

Observer's logical fast/reasoning/critical tiers.

Evaluate:

workload/call role
→ provider
→ logical model policy/tier
→ exact versioned model ID

Snapshot the exact selected provider/model on each physical call.

Do not introduce per-user arbitrary model routing.

14. Dedicated run/call ledger

Codex strongly justified a dedicated parent/child ledger. Design its exact semantics.

Intelligence run

One logical operation:

Self-Verse generation;

Aesthetic Naming operation;

Observer analysis.

Evaluate fields such as:

run UUID;

workload;

actor/subject coordinate if permitted;

authoritative recipe when known;

replaced Verse;

resulting Verse after creation;

reroll correlation;

start/end;

run outcome;

accepted/rejected/fallback;

routing policy revision;

call/retry counts;

aggregate latency;

aggregate usage/cost status.

Intelligence call

One physical provider attempt:

call UUID;

run UUID;

workload/call role;

attempt index;

provider/model;

capability/routing/model-policy revision;

start/end/wall;

normalized outcome;

finish/error/retryability;

provider request/response IDs if permitted;

complete normalized usage;

pricing revision;

rate/currency snapshot;

calculated cost;

pricing status.

Calls are append-only attempts. Do not semantic-input-dedupe them.

Instrumentation idempotency and genuine repeated provider attempts are separate concepts.

15. Correlation rules

Create server-generated run IDs at workload boundaries and server-generated call IDs per physical invocation.

Request IDs and provider IDs are secondary correlation, never the financial primary key.

Handle late-known coordinates:

recipe only authoritative after classification unless hinted;

Verse ID only known after creation.

Classification cost:

successful/proceeding run may be backfilled to final recipe;

clarify/out-of-scope/unresolved remains recipe-null.

Plan safe late attachment of Verse/recipe coordinates.

16. Accounting durability decision

Codex could not fully settle this. You must.

Constraints:

accounting is non-fatal;

every paid attempt should be captured whenever technically possible;

same primary DB can fail;

generic independent outbox was not found.

Evaluate:

awaited-but-nonfatal DB writes;

async best effort;

durable job queue adaptation;

process/local spool;

Railway Redis queue;

provider reconciliation;

minimal hybrid.

Do not claim exactly-once accounting unless actually guaranteed.

Specify:

failure detection;

accounting-gap state;

retry/reconciliation;

Admin visibility;

latency impact;

expected loss guarantee/SLA.

17. Pricing catalog and historical cost

Plan a versioned pricing catalog containing:

provider;

model;

effective interval;

currency;

billable usage dimension;

unit rate;

revision identity;

activation/audit.

Historical calls must preserve enough rate truth to remain stable after pricing edits.

Evaluate Codex's recommended combination:

immutable pricing revision reference;

per-call unit-rate/currency snapshot.

Support provider-specific dimensions, not just input/output.

Examples include:

input;

cached input;

cache write if applicable;

output;

reasoning/thinking;

service tier or other explicit provider billing categories.

Use priced, unknown_model, usage_incomplete, etc. rather than $0 for unknowns.

Exact rollout prices must come from authoritative provider documentation later.

18. Central capture of all paid attempts

The central invocation boundary must create accounting for every physical attempt, including:

success;

refusal;

truncation;

malformed output;

validation retry;

sibling parallel success when another call fails;

Observer duplicate invocation;

Naming fallback.

Explicitly solve the current Promise.all sibling-loss bug: call persistence cannot depend on the parent aggregate promise resolving.

19. Richer normalized usage

Do not preserve only the current three fields if providers expose more billable detail.

Design typed common usage fields and bounded provider-specific numeric extensions only where necessary.

Evaluate:

inputTokens
cachedInputTokens
cacheWriteTokens where applicable
outputTokens
reasoning/thinkingTokens
serviceTier
usage completeness/status

Do not make an opaque JSON blob the only financial source.

20. Admin intelligence/economics surface

Reuse existing Admin/control-plane infrastructure.

Plan root/admin read APIs for:

total spend;

spend by workload/provider/model;

spend over time;

average/median/p95 Self-Verse cost;

p50/p95 latency;

cost/latency by recipe;

reroll rate/cost;

retry rate;

failed paid attempts;

refusal/truncation/error rates;

calls per accepted Verse;

cost per accepted plan;

current routing truth;

provider/model distribution;

configured/routed/reachable/capability health;

unpriced calls;

accounting gaps.

Canonical truth is the raw ledger.

Prefer Postgres aggregate/RPC/view for percentiles/time grouping and let the service shape bounded responses with explicit unavailable/unpriced states.

Do not add maintained rollups before real volume/query evidence requires them.

Identify which existing Admin components are reusable and which new chart/time-range primitives are actually required.

21. Root/admin authority

Initial desired split:

root + admin:
  read economics
  read provider/workload health
  read effective routing/model/pricing state

root only:
  enable/disable providers
  mutate routing
  mutate model policy
  mutate pricing
  activate/rollback policy revisions

Use backend privilege gates as the security authority.

Prefer distinct privilege actions over one broad mutation permission.

Assess existing high-blast protections:

typed confirmation;

execution intent;

step-up;

privileged operation runs;

security audit.

Observer output must remain advisory/non-executable.

22. Health architecture

Replace current config-equals-health semantics.

Distinguish:

configured
routed
reachable
recently healthy
capability healthy
workload-route healthy

Examples:

configured but unrouted provider = idle, not current;

Naming routed to provider where vision fails = Naming degraded;

text success but strict schema failure = route capability unhealthy;

Anthropic healthy only for Observer = not Translation's current provider.

Prefer recent real-call evidence over paid synthetic probes unless a safe no-cost mechanism is verified.

Define staleness/unknown states.

23. Provider request IDs and privacy

Determine whether vendor request IDs may be retained and whether they should be visible only in root drill-down or remain backend-only.

If vendor/security policy is unresolved, make support optional but do not persist until approved.

Never expose provider IDs to ordinary users.

24. DB migration plan

If dedicated persistence is confirmed, plan a checked-in migration using current Rora conventions:

UUID facts;

timestamptz;

typed query dimensions;

bounded JSON only where appropriate;

checks/indexes/comments;

service-only RLS/grants;

explicit retention/lifecycle.

Plan:

exact table responsibilities;

indexes for Admin aggregates;

FK/SET NULL decisions;

retention;

account/Verse deletion behavior;

backend-only access;

rollback/reversal conventions.

Do not make ledger tables browser-readable.

25. Compatibility façade

Evaluate retaining:
verseArch/translation/core/modelProvider.mjs

as a temporary compatibility façade.

If adopted:

implementation moves entirely behind Intelligence Core;

façade becomes provider-neutral;

consumers migrate incrementally;

isolation tests prevent new coupling;

plan states whether façade is removed at final certification.

26. Implementation phases

Produce a phased plan at least as granular as:

Targeted verification + architecture lock.

Intelligence Core skeleton + normalized contracts.

Anthropic adapter extraction with zero intended behavior change.

Dedicated run/call accounting + pricing persistence.

Versioned routing/model/capability policy with Anthropic still effective.

Admin economics/read APIs + root policy controls.

OpenAI adapter contract implementation.

Aesthetic Naming neutral multimodal migration and OpenAI activation.

Translation OpenAI paid matrix/evaluation.

Translation OpenAI activation with rollback.

Observer consumer migration to core while remaining Anthropic.

Health/control-plane/system-registry truth cleanup.

Final certification and third-provider extensibility proof.

Reorder only when repo dependencies justify it.

Accounting should preferably be live before the OpenAI bakeoff, so the evaluation itself creates durable comparative economics.

For every phase include:

files/modules touched;

DB/config changes;

tests;

paid/live calls, if any;

acceptance gate;

rollback;

what remains unchanged.

27. OpenAI model bakeoff

Do not prematurely choose models from memory.

Plan a bounded paid evaluation against the current Anthropic route.

Capture per configuration:

provider;

exact model;

call role;

schema validity;

acceptance/quality;

retries;

refusal/truncation;

p50/p95 latency;

input/cached/output/reasoning tokens;

cost per attempt;

cost per accepted run.

Avoid production shadow calls by default.

Use a curated corpus/matrix.

28. Non-goals

Do not expand this phase into:

landing/login reconstruction;

general Admin redesign;

Verse Config Core rewrite;

planner redesign;

recipe changes;

reroll UX redesign;

moderation redesign;

tool/web/audio provider features;

billing/subscription infrastructure.

This is Intelligence infrastructure, economics, provider routing, and Admin operations.

29. Recon traceability

Every major plan decision must include:

Plan decision
Codex recon section/source
Opus active-repo verification
Why chosen
What breaks if omitted

This is mandatory because the next step is to validate the plan directly against the truth packet.

30. Required plan artifact

Write:

docs/reports/intelligence-core/opus-implementation-plan.md

Optionally create a separate:
docs/reports/intelligence-core/opus-verification-matrix.md

Only planning/report artifacts may be changed in this pass.

31. Required plan structure

Executive Summary

Codex Packet Verification Matrix

Confirmed Current Architecture

Goals / Non-Goals

Proposed Intelligence Core Module Map

Normalized Invocation Contract

Normalized Result / Error Contract

Workload / Call-Role Vocabulary

Provider Registry

Model / Capability Registry

Routing Policy Authority

Model Policy

Anthropic Adapter

OpenAI Adapter

Aesthetic Naming Migration

Translation Migration

Observer Migration / Portability

Run / Call Ledger

Correlation / Reroll / Recipe Attribution

Accounting Durability

Pricing Catalog / Historical Cost

Admin Read Model / APIs

Admin UI Surface

Root/Admin Privileges / High-Blast Safeguards

Health / Availability Model

Security / Privacy / Retention

DB Migration Plan

Tests / Contract Verification

Paid Live Evaluation

Deployment / Secret / Environment Changes

Rollout / Canary / Rollback

Phase-by-Phase Build Order

Per-Phase Acceptance Gates

Implementation Blast Radius

Risks / Failure Modes

Decisions Deferred to Operator

Third-Provider Extensibility Proof

Recon Traceability Matrix

Final Architecture Verdict

32. High-risk claims that must remain explicit

Codex listed these as requiring independent verification or operator confirmation. Do not silently assume them:

exact OpenAI target model compatibility with every schema/vision/reasoning shape;

Observer nullable strict-schema compatibility across both providers;

OpenAI retention/storage behavior for Rora's account/features;

current Anthropic model/pricing/caching dimensions;

production incidence of Observer duplicate spend;

live DB schema/RLS/index parity;

ledger volume/query-plan behavior;

Railway service topology/redeploy/rollback semantics;

image URL reachability/lifetime/provider fetch rules;

privacy/deletion policy for user/Verse correlations;

acceptable accounting loss during DB outage;

exact root actions needing step-up/typed approval;

Naming production cadence;

vendor request-ID retention policy.

Mark unresolved items as OPERATOR VERIFY, LIVE PROOF REQUIRED, or POLICY DECISION, not as facts.

33. Stop condition

Finish with:

PLAN COMPLETE
IMPLEMENTATION NOT STARTED

Do not:

install OpenAI SDK;

create or apply migrations;

change environment variables;

change routing;

modify Admin code;

call providers;

deploy.

34. Final pressure test

End the plan by answering:

If Rora adds a third intelligence provider six months from now, exactly which files/modules should need to change, and which current consumer/business-logic files should provably remain untouched?

If adding provider #3 still requires changes to the Self-Verse planner, Aesthetic Naming business logic, Observer escalation logic, or Admin economics queries merely to support the adapter, the proposed architecture is not provider-neutral enough.

Use Codex as the evidence map.
Use the active repository as the authority.
Challenge conflicts instead of smoothing them over.
Design only what current workloads and near-term provider switching actually require.