# Rora Intelligence Core — Implementation Plan

**Date:** 2026-09-04
**Author:** Claude Opus (planning pass; implementation not started)
**Governing brief:** `docs/parking3.md`
**Amendment brief:** `docs/parkingLot.md` (amendments A–D, §§2–5)
**Evidence map:** [`deep-recon-truth-packet.md`](./deep-recon-truth-packet.md) (Codex)
**Verification:** [`opus-verification-matrix.md`](./opus-verification-matrix.md)

Codex is the evidence map. The active repository is the authority. Where they conflict, the
repository wins and the conflict is stated.

---

## 1. Executive Summary

Rora has three workloads that spend provider tokens — Self-Verse translation, Aesthetic Naming and
Observer interpretation. All three reach one Anthropic-shaped seam,
`verseArch/translation/core/modelProvider.mjs`, which owns an Anthropic client, Anthropic content
blocks, Claude-name-based effort inference and an Anthropic-only credential predicate. Provider
choice is therefore not configuration; it is code.

This plan introduces **`backend-logic/intelligenceArch/`**, a sibling platform domain that owns a
normalized invocation/result/error contract, a fixed workload/call-role vocabulary,
provider/model/capability registries, versioned routing policy, provider adapters, an append-only
run/call ledger with a separate valuation history, and provider/route health truth. After it lands,
`translation → OpenAI`, `aesthetic_naming → OpenAI`, `observability → Anthropic` is a policy row,
not a deploy.

**Four things independent verification changed.** They are the reason this plan is not simply Codex
restated:

1. **The seam already retries, invisibly.** `modelProvider.mjs:80` constructs the client with only
   `apiKey`, so the SDK default `maxRetries: 2` is live and retries 408/409/429/5xx **and connection
   timeouts** (`@anthropic-ai/sdk/client.js:111,705-739`). One logical call is up to **three billable
   HTTP attempts**. Codex states three times that no retry exists. The ledger's unit is therefore the
   *physical attempt*, and retry ownership moves to the Core in its own certified phase (Amendment A).
2. **Correct cost is impossible today, not merely imprecise.** The seam keeps 3 of 9 Anthropic usage
   fields and discards `cache_creation_input_tokens` (billed at a premium) and `service_tier` (which
   *selects the rate card*). No arithmetic over what the seam returns can be right.
3. **An intelligence routing contract already exists.** `controlPlaneArch/intelligence.js` is
   literally titled "THE INTELLIGENCE ROUTING CONTRACT". Building a second one would create two
   competing authorities, so this plan splits it: the Observer *domain* contract stays, its *vendor
   choice* leaves (Amendment C).
4. **There is no durable spool to reuse, and a local file is not one.** No job-queue library exists;
   `ioredis` serves only rate limiting and the realtime bus. A JSONL file on an ephemeral Railway
   filesystem cannot be called durable. The guarantee is therefore stated honestly as best-effort
   with observable gaps (Amendment B).

**The bar for "done" is set by the repository's own history.** `intelligence.js:182-205` records that
Anthropic rejects `minimum`/`maximum`/`maxItems`, so **every intelligence call this architecture ever
made failed** — and pure contract tests never caught it. Three such incidents are documented in-tree.
Every provider-shape change in this plan therefore carries a live proof gate; a mocked test is never
sufficient evidence to activate a route.

**Risk:** `MODERATE`. Small consumer count, but the boundary crosses multimodal mapping, structured
output, unattended Observer spend, durable economics, security, Admin authorization and deployment
configuration.

---

## 2. Codex Packet Verification Matrix

Full matrix in [`opus-verification-matrix.md`](./opus-verification-matrix.md): 21 CONFIRMED,
9 REFINED, 3 REJECTED, 6 UNKNOWN. The rows that changed the architecture:

| Claim | Result | Consequence |
|---|---|---|
| "No transport retry" (stated 3×) | **REJECTED** — SDK `maxRetries: 2` is live | Amendment A; ledger unit is the physical attempt |
| `policyService` is the versioned-policy precedent | **REJECTED** — no revisions, no rollback | Revision shape comes from `moderation_policy_versions` instead |
| (omission) `controlPlaneArch/intelligence.js` already routes | **REJECTED** as an omission | Amendment C; one authority |
| "No explicit timeout" | **REFINED** — SDK default is 10 min/attempt, ~30 min worst case | Core owns deadlines via existing `shared/boundedFetch.js` |
| 3 usage fields kept | **REFINED** — the two dropped fields are rate-determining | Cost is structurally impossible today |
| `Promise.all` loses the sibling | **REFINED** — loss is *total*; no try/catch in `generatePlan` | Accounting writes at the invocation boundary |
| Observer duplicate spend | **REFINED** — structurally real, frequency latent not routine | Fix on architecture grounds, not a claimed loss rate |
| Naming has one caller | **REFINED** — three; one bypasses route, token and rate limit | All three must route through the Core |
| Money convention exists | **REFINED** — `numeric(p,s)` appears **zero** times in 73 migrations | Establish one explicitly |

---

## 3. Confirmed Current Architecture

```text
POST /verses/generate ──> planner.mjs ──┐
aestheticBuilder ──> /internal/…/name ──┤──> modelProvider.generateStructured()
proposeCanonicalGaps.mjs (direct) ──────┤          │  Anthropic client (cached, apiKey only)
observerScheduler ──> observerService ──┘          │  Anthropic content blocks
                                                   │  output_config.format
                                                   ▼
                                          client.messages.create()
                                          + SDK maxRetries: 2  ← invisible
                                          + SDK timeout 10 min ← invisible
```

Measured truths that constrain the design:

- **Fanout.** 4 paid calls without a recipe hint, 3 with one; maximum 7/6 on the validation path;
  clarify/out-of-scope/unresolved exits at 1. `failedShape`/`failedContent` are independent `if`s
  (`planner.mjs:811,840`), which is what makes 7 reachable. Each of those is a *logical* call — the
  physical count is up to 3× higher.
- **Durable paid-call coverage is zero** for Self-Verse and Naming, and success-only for Observer.
- **Telemetry loss is total on any throw**: `generatePlan` has no try/catch, so a rejection discards
  the already-billed recipe call along with everything else, and the losing parallel sibling is never
  aborted and keeps billing.
- **Health is configuration.** `HEALTHY` currently means "an API key string is non-empty and three
  model-name env vars are non-empty" — a revoked key reads healthy.
- **The Observer cache sits downstream of the money.** The provider call is `observerService.js:45`;
  the deduplicating upsert is `:46`. A duplicate pays, discards the fresh row, and returns the old one.

---

## 4. Goals / Non-Goals

**Goals.** Provider-neutral consumer contracts; policy-driven routing supporting a simultaneous
three-way split; capability validation before spend; every physical provider attempt durably
accounted with complete normalized usage; reproducible historical cost; Admin economics and health
truth; root-owned high-blast mutations; a third provider addable without touching consumer business
logic.

**Non-goals** (brief §28). Landing/login, general Admin redesign, Verse Config Core, planner
redesign, recipe changes, reroll UX, moderation, tool/web/audio provider features, billing or
subscription infrastructure. Also explicitly out: fixing the parked defects in §36, and building
provider-side reconciliation.

**Invariants.** Accounting is never creation authority — a ledger failure must never turn a
successful product result into a user-visible failure. Unknown cost is never $0. No prompt, content,
raw provider payload, image URL or credential enters the ledger. Observer output stays non-executable.

---

## 5. Proposed Intelligence Core Module Map

`backend-logic/intelligenceArch/` — the repo convention is `<domain>Arch/` (`verseArch`,
`observerArch`, `controlPlaneArch`, `automationArch`, `moderationArch`, `mediaArch`, `realtimeArch`),
so this is the repo-native name, not `intelligenceCore/`.

```text
intelligenceArch/
  index.mjs                     invoke() — the ONLY entry point consumers import
  contract/
    workloads.mjs               frozen workload + callRole vocabulary
    content.mjs                 neutral ordered parts: {kind:"text"} | {kind:"image_url"}
    invocation.mjs              normalized request shape + validation
    result.mjs                  normalized result shape
    errors.mjs                  IntelligenceError taxonomy (Rora-owned)
    usage.mjs                   normalized usage dimensions + completeness
  registry/
    providers.mjs               checked-in provider identities + credential predicates
    models.mjs                  checked-in model entries
    capabilities.mjs            capability vocabulary + preflight validation
  policy/
    routingPolicy.mjs           workload/callRole -> provider (versioned, DB-backed)
    modelPolicy.mjs             provider + logical tier -> exact versioned model ID
    executionPolicy.mjs         deadline + retry + backoff as ONE subsystem  (amendment §6.4)
    policyModel.mjs             revision read/write, activation, rollback
  adapters/
    index.mjs                   adapter registry + uniform interface
    anthropicAdapter.mjs        the ONLY file importing @anthropic-ai/sdk
    openaiAdapter.mjs           the ONLY file importing openai
  accounting/
    ledger.mjs                  run/attempt recording (non-fatal, buffered)
    ledgerModel.mjs             DB writes
    pricing.mjs                 catalog resolution + valuation
    gaps.mjs                    accounting-gap state + buffer telemetry
  health/
    intelligenceHealth.mjs      configured/routed/reachable/recent/capability fold
```

**Import rule, enforced by test:** consumers import `intelligenceArch/index.mjs` and nothing deeper.
Provider SDKs appear only under `adapters/`. Modelled on `tests/translationCoreIsolation.mjs`, which
already proves this style of boundary by grep plus a uniform-interface assertion.

---

## 6. Normalized Invocation Contract

The old signature is not preserved. This is the smallest contract the three current workloads need.

```js
invoke({
  // routing
  workload,            // "translation" | "aesthetic_naming" | "observability"
  callRole,            // enum within workload (§8)

  // content — Rora-owned, never provider-shaped
  instructions,        // system intent (string)
  content,             // ordered parts: [{kind:"text",text}, {kind:"image_url",url}]
  schema,              // canonical JSON Schema, strict-subset compliant

  // execution intent
  reasoning,           // "low" | "high" | "max"  — INTENT, not a provider parameter
  maxOutputTokens,

  // correlation (server-generated; never client-supplied)
  run: { runId, logicalInvocationId },

  // bounded execution
  timeoutMs,           // clamped by executionPolicy
  signal,              // optional caller AbortSignal

  // privacy
  privacy: { store: false },   // default; adapters must honour it

  // escape hatch, gated
  routeOverride,       // { provider, model } — permitted only for the paid evaluation harness
})
```

Notes:

- `reasoning` is an **intent**, resolved per model by the capability registry. Today's
  `modelSupportsEffort` substring test (`modelProvider.mjs:127-129`) silently drops `effort` for any
  `/haiku/i` model, so Naming's `effort:"low"` never reaches the wire. Under the registry, an
  unsupported reasoning level is either mapped or **refused before spend** — never silently dropped.
- `timeoutMs` is clamped by `executionPolicy` using the existing
  `shared/boundedFetch.js:boundedTimeoutMs(value, fallback, {minMs, maxMs})`. Naming's caller has a
  12 s outer budget (`discoverEmergentSeeds.js:137`), so its route policy must fit inside it.
- `content` carries no provider vocabulary. Naming stops constructing
  `{type:"image",source:{type:"url",url}}` (`aestheticNamingService.js:184-187`) and emits
  `{kind:"image_url", url}`; each adapter maps it.

---

## 7. Normalized Result / Error Contract

```js
{
  parsed,                       // schema-validated object
  provider, model,              // exactly what was used, snapshotted
  outcome:  "ok",               // ok | refused | incomplete | malformed
  finish:   "complete",         // exhaustive normalization of provider stop reasons
  wallMs,
  providerRequestId,            // retained; root-only exposure (§26)
  usage: { …§19… },
  attempts: [ { callId, attemptIndex, billingState, … } ],   // physical attempts (§18)
  routing:  { policyRevision, modelPolicyRevision, capabilityRevision },
  run:      { runId, logicalInvocationId },
}
```

**Error taxonomy** — Rora-owned, never an SDK object. Today `UNAVAILABLE` is a catch-all: a 400 bad
schema, a 404 typo'd model, a 413 and a genuine 529 all collapse into one `retryable: true` code that
`translationRoutes.js:371` turns into a 503 — so a permanently misconfigured model presents to the
user as "temporarily unavailable, try again" forever. The in-tree comment at `modelProvider.mjs:118-126`
records exactly this misdiagnosis. The new taxonomy splits it:

| Code | Meaning | `retryable` | Rora auto-retries? |
|---|---|---|---|
| `unconfigured` | no credential for the routed provider | no | no |
| `auth` | credential rejected | no | no |
| `rate_limited` | provider throttled, pre-inference | yes | yes (honours `retry-after`) |
| `unavailable` | 5xx / transport, request not completed | yes | yes |
| `timeout` | deadline elapsed after submission | yes | **no** — may already be billed (§18) |
| `refused` | provider declined to answer | no | no |
| `incomplete` | truncated at max output | yes | no (caller decides) |
| `malformed` | response not parseable as the schema | yes | no |
| `schema_unsupported` | provider rejected the schema shape | **no** | no |
| `capability_unsupported` | preflight refused before spend | **no** | no |

`retryable` is a fact about the class; whether Rora retries is `executionPolicy`'s decision. The last
two are the codes that would have made the `minimum`/`maximum`/`maxItems` incident diagnosable in
minutes instead of surviving an entire phase.

**Finish normalization must be exhaustive.** Anthropic's `StopReason` has seven values
(`messages.d.ts:1067`); the current code handles two, so `model_context_window_exceeded` and
`pause_turn` fall through and surface as a misleading `model_output_not_json`. Each adapter maps
every documented value or raises `malformed` with the raw reason recorded as a bounded enum label.

---

## 8. Workload / Call-Role Vocabulary

Frozen enums. Codex correctly found `callKind` insufficient because structure and overrides share one
selector and attempts are implicit. The fix separates **role** (semantic, routable, accountable) from
**attempt** (physical, counted).

```text
translation.recipe            classification; may exit the run at 1 call
translation.structure         shape
translation.framing           content/voice
translation.overrides         preset overrides   ← distinct role, no longer merged with structure
aesthetic_naming.name
observability.fast
observability.reasoning
observability.critical
```

- `attemptIndex` is a separate 1-based integer per `(logicalInvocationId, callRole)`. A retry is not
  a new role; `translation.structure` attempt 2 is a retry, and the regenerated override after a
  structure retry is `translation.overrides` attempt 2. This is honest about what was sent and keeps
  routing keyed to a small stable set.
- **No per-recipe workloads.** Codex found no evidence a recipe needs its own route, and per-recipe
  routing would multiply policy rows for no measured benefit. Recipe stays an *attribution* coordinate
  on the run (§19), not a routing key.
- The Observer tiers stay in the vocabulary as call roles, which is what lets Amendment C move vendor
  choice out of Observer while leaving its tier semantics intact.

---

## 9. Provider Registry

**Checked-in identities with a durable enablement overlay** — the pattern the repo already runs for
support services (`verseArch/controlPlane/roraSupportCatalog.js` + `supportPolicyStore.js`).

```js
// registry/providers.mjs  (checked in; adapter identity is code, not data)
{
  id: "anthropic",
  adapter: () => import("../adapters/anthropicAdapter.mjs"),
  credential: { env: "ANTHROPIC_API_KEY" },
  configured: (env) => nonEmpty(env.ANTHROPIC_API_KEY),
}
```

- Provider identity is **never** DB-defined: a row that names an executable adapter is an
  arbitrary-code-selection surface. The DB owns only *enablement* and *routing*.
- The overlay copies `supportPolicyStore.js`'s read-failure ladder — table → in-memory emergency
  cache → checked-in defaults — and surfaces which rung answered, so a cold node with a degraded DB
  returns honest defaults rather than fabricated state.
- **An installed but unrouted provider with no credential must not make startup unhealthy.**
  `configured` is per provider; only an *effective route* whose provider is unconfigured degrades a
  workload (§25).

---

## 10. Model / Capability Registry

Conservative, checked-in, updated only with contract or live proof. It replaces three pieces of
hardcoded inference: the `/haiku/i` effort test, Naming's implicit vision requirement, and the three
per-workload token ceilings.

```js
{
  provider: "anthropic",
  id: "<exact versioned model id>",         // OPERATOR VERIFY at rollout
  capabilities: {
    structuredOutput: true,
    strictSchema: true,
    vision: false,
    reasoningEfforts: ["low","high","max"],
    maxOutputTokens: <n>,
    usageDimensions: ["input","cachedInput","cacheWrite5m","cacheWrite1h","output","reasoning"],
    serviceTiers: ["standard","priority","batch"],
    storageControl: true,
    refusalSemantics: "stop_reason",
    incompleteSemantics: "stop_reason",
  },
}
```

**Capability preflight runs after route resolution and before spend.** A route sending
`aesthetic_naming.name` to a model without `vision` is refused with `capability_unsupported` and
costs nothing. Text-only success must never mark such a route healthy.

`streaming` and `toolCalling` are representable as `false` because provider models have those
dimensions, but no current workload uses them. Web search, audio, files, batch and fine-tuning are
**not** modelled — no consumer evidence (brief §7).

---

## 11. Routing Policy Authority

**Amendment C: `intelligenceArch` is the sole platform-wide provider/model routing authority.**

Codex proposed `automationArch/policyService.js` as the versioned-policy precedent. Verification
rejects that for the property that matters: it arms/disarms one row with an effective window and a
breaker, and its `version` is a monotonic counter for decision attribution — there are **no prior
revisions and no rollback** (`policyModel.js:114-124`). The activate/rollback precedent is
`moderation_policy_versions` (`moderationArch/moderation/repository.js:502-568`), whose DDL is not
checked in. This plan therefore takes:

- **revision + activate/rollback** shape from `moderation_policy_versions` (and ships its missing DDL style),
- **effective-window, arm/disarm and breaker** semantics from `automationArch`,
- **read-failure ladder and honest defaults** from the support catalog overlay.

```text
intelligence_routing_revisions   id, revision_seq, status(draft|active|superseded),
                                 activated_at/by, superseded_at, note, created_at/by
intelligence_routing_rules       revision_id, workload, call_role (nullable = wildcard),
                                 provider_id, model_policy_key, enabled
```

Precedence, fixed and validated: `workload.callRole` → `workload.*` → global default.
Exactly one revision is `active`. Activation is atomic (deactivate-all then activate-one) and
**validates capability preflight for every rule before it can become active** — a revision that would
route Naming to a vision-less model cannot be activated at all.

Bootstrap and emergency rollback: environment supplies the initial routing when no active revision
exists, and an env-only override can force a provider without a DB write. Behaviours specified:

| Situation | Behaviour |
|---|---|
| No active revision | Fall back to env bootstrap; health reports `bootstrap`, not `policy` |
| Routed provider unconfigured | That workload is `unavailable`; other workloads unaffected |
| Installed provider unrouted | `configured / idle` — never unhealthy, never "current" |
| Rule names an unknown model | Revision fails validation; cannot activate |

Initial active revision: `translation.* → OpenAI`, `aesthetic_naming.* → OpenAI`,
`observability.* → Anthropic` — activated only after each workload's live proof passes (§29).

**What stays in `controlPlaneArch/intelligence.js`** (Observer domain contract): tier vocabulary,
`ANALYSIS_SCHEMA`, `parseIntelligenceOutput`, `assertNoExecutableDirective`, `FORBIDDEN_OUTPUT_FIELDS`,
`shouldEscalate`/`DETERMINISTIC_QUESTIONS`, severity→tier mapping.
**What leaves:** `RORA_INTELLIGENCE_PROVIDER`, `RORA_INTELLIGENCE_MODEL_*` resolution, the `configured`
computation and the whole `intelligenceAdapter.js` dispatch — whose `provider !== "anthropic"` refusal
disappears entirely. `resolveIntelligenceTier()` keeps its signature and availability-shaped return
but delegates provider/model. Old env vars survive as **policy bootstrap only** and are removed at
Phase 12.

---

## 12. Model Policy

Two shapes exist today and must reconcile: Translation names models directly per call kind; Observer
names logical tiers. Resolution is layered:

```text
workload + callRole ──> routing policy ──> provider
                                            │
                        logical model policy key (e.g. "fast" | "balanced" | "deep")
                                            │
                                            ▼
                              exact versioned model ID   ← snapshotted on every attempt
```

Logical keys keep consumers free of vendor identifiers — the argument
`controlPlaneArch/intelligence.js:20-27` already makes for tiers. Exact IDs give precise rollback.
Every physical attempt records the exact `provider` + `model` resolved, so a policy change never
rewrites what a past call actually used.

Two verified traps this closes:

- **`TRANSLATION_MODEL` inheritance.** It sits *above* the per-call naming default
  (`modelProvider.mjs:148-150`), so setting it for translation silently promotes Naming from Haiku to
  that model — a large unit-rate change triggered by an unrelated variable. Model policy is explicit
  per workload and **does not inherit** across workloads.
- **Silent effort drop.** Reasoning intent resolves through capability data, not a `/haiku/i` regex.

No per-user model routing (brief §13). `routeOverride` exists only for the paid evaluation harness
and is rejected on normal request paths.

---

## 13. Anthropic Adapter

Extraction is a **behaviour-preserving** phase whose entire purpose is to separate refactor bugs from
OpenAI behaviour differences later. Anthropic stays the effective provider throughout.

Moves into `adapters/anthropicAdapter.mjs`: the SDK import, client construction and caching, the
request mapping (`model`, `max_tokens`, `system`, `messages`, `output_config.format`), stop-reason
handling, error classification and usage normalization.

Preserved exactly in Phase 2 — **including the defaults that are currently implicit**:

- `maxRetries: 2` is set **explicitly**. Today it is inherited invisibly; writing it down changes no
  behaviour but makes the equivalence certification honest and the later transition auditable.
- Model selection precedence is reproduced as-is, including the `TRANSLATION_MODEL` inheritance quirk,
  so extraction is provably a no-op. The quirk is corrected in Phase 5 with model policy, under its
  own gate.

Added in Phase 2 without changing outcomes: complete usage capture (all 9 Anthropic fields mapped to
the normalized model), `message.id` / `_request_id` capture, and exhaustive stop-reason mapping.
These are strictly additive — they populate fields that were previously discarded.

Changed in **Phase 3** (certified separately, Amendment A): SDK retries → `0`; `executionPolicy` owns
retry and deadline; a bounded `fetch` from `shared/boundedFetch.js:createBoundedFetch` is injected via
the SDK's `fetch` option so the Core sees every real HTTP attempt and can distinguish a connect
failure from a read timeout — the distinction that separates `known_unbilled` from
`possibly_processed` (§18).

**Equivalence certification.** A characterization suite freezes the current seam against a mocked SDK
— request bodies byte-compared, and the full error matrix (auth, rate limit, refusal, truncation,
malformed, transport) asserted — then the same suite runs against the adapter. The existing
`tests/translationPlanner.mjs` (20 checks), `controlPlaneObservability.contract.mjs` (20) and
`translationCoreIsolation.mjs` (15) must pass unchanged.

---

## 14. OpenAI Adapter

Targets the current Responses + Structured Outputs contract. Model selection is deliberately **not**
made here (brief §9); it is an operator decision at rollout with live proof.

| Concern | Mapping |
|---|---|
| Instructions | `instructions` |
| Ordered content | `input[]` with `input_text` / `input_image` |
| Neutral `{kind:"image_url"}` | `{type:"input_image", image_url}` |
| Schema | `text.format = {type:"json_schema", name, strict:true, schema}` |
| Reasoning intent | `reasoning: { effort }` |
| Output budget | `max_output_tokens` (**includes reasoning tokens**) |
| Refusal | content item `type:"refusal"` — note `status` is `completed` and **usage is populated**, so it is billed and must be ledgered |
| Incomplete | `status:"incomplete"` + `incomplete_details` |
| Usage | `input_tokens`, `input_tokens_details.{cached_tokens,cache_write_tokens}`, `output_tokens`, `output_tokens_details.reasoning_tokens` |
| Identity | response `id` → `providerRequestId` |
| Storage | **`store: false` always.** The account is on standard terms (operator-confirmed), so there is no account-level retention agreement to rely on; the API default is `store: true` |
| Safety identifier | Only if used, and only as a stable salted hash — never a raw email or username |
| Retries | Set to 0 at construction; `executionPolicy` owns retry (Amendment A) |

Strict mode requires every property in `required` and `additionalProperties:false` per object, with
optional semantics expressed by adding `null` to the type. Naming's schema already complies
(3 properties, all required, `minItems:1` is within the subset). Observer's does not — §17.

---

## 15. Aesthetic Naming Migration

Target provider: OpenAI. **Business behaviour must not change.**

Changes: the service emits `content: [{kind:"image_url", url}, {kind:"text", text}]` instead of
Anthropic blocks (`aestheticNamingService.js:184-187`); it consumes the full normalized result instead
of destructuring `{parsed}` (`:177`); it passes `workload:"aesthetic_naming"`, `callRole:"name"` and
run correlation.

Unchanged and asserted by test: the `title/subtitle/tags` schema; `clean()` and `namesANeighbour()`
validation; all six null-return paths (`:149,:150,:197,:203×2,:221`); the 204 response
(`verseController.js:362`); and the builder's placeholder fallback chain
(`discoverEmergentSeeds.js:1136-1140`). Accounting is retained **even when the product falls back** —
a fallback is a product outcome, not an accounting exemption.

**All three callers route through the Core.** `scripts/proposeCanonicalGaps.mjs:135,154` imports the
service directly, bypassing the route, the `AESTHETIC_NAMING_TOKEN` gate and the rate limit; because
it calls the service (not the seam), it inherits the migration automatically — but its spend now
appears in the ledger, which is the point.

**Timeout reconciliation.** The builder's outer budget is 12 s (`discoverEmergentSeeds.js:137`). The
Naming route policy sets a deadline strictly inside it, so the Core fails first with a typed
`timeout` rather than the caller aborting blind.

**Image-URL activation gate — `LIVE PROOF REQUIRED`.** OpenAI fetches image URLs server-side. Rora's
media work moved several image paths behind gateways and 302 redirects, so reachability is not
assumable. Before activation, prove that a representative aesthetic URL is fetchable by the provider.
If it is not, the adapter sends base64 bytes fetched from a **fixed internal-origin allowlist** — a
single known Storage origin, not a general fetcher, so no SSRF surface is introduced. No image-fetch
infrastructure is built unless this gate fails (brief §10).

---

## 16. Translation Migration

The planner's semantics do not change. It stops calling `generateStructured` and calls
`invoke({workload:"translation", callRole, run, …})`, passing role and attempt rather than `callKind`.

Unchanged: fanout (4/3 normal, 7/6 max), the `Promise.all` parallelism, retry branch logic, the plan
validator, resolver and recipe adapters, Verse persistence, and the `/verses/generate` request and
201 response contracts.

**One behavioural improvement that is not a semantic change:** because accounting is written at the
invocation boundary, a rejection no longer erases the record of already-billed calls. Today
`generatePlan` has no try/catch, so any throw discards all telemetry including the completed recipe
call, and the losing parallel sibling is never aborted and keeps billing. After migration, each
attempt is recorded when it completes, independently of whether the parent promise resolves. The Core
also propagates an abort to the sibling on failure, so the loser stops billing — the planner's own
control flow is untouched.

Recipe attribution follows §19. Activation is policy-only and reversible (§31).

---

## 17. Observer Migration / Portability

Observer **remains on Anthropic**. What is removed is architectural lock-in, not the provider.

**Amendment C split.** `controlPlaneArch/intelligence.js` keeps the domain contract — tiers,
`ANALYSIS_SCHEMA`, `parseIntelligenceOutput`, `assertNoExecutableDirective`, `FORBIDDEN_OUTPUT_FIELDS`,
`shouldEscalate`, severity→tier mapping. Provider/model resolution leaves. Observer maps severity to a
logical tier locally, then calls `invoke({workload:"observability", callRole: tier, …})`.
`observerArch/intelligenceAdapter.js` collapses into a thin call site; its non-Anthropic refusal
(`:19-21`) is deleted because refusing a vendor is no longer Observer's decision.

**Schema portability.** `ANALYSIS_SCHEMA` has 10 properties and requires 4
(`controlPlaneArch/intelligence.js:167`); OpenAI strict mode requires all. The canonical schema
promotes all 10 to `required` with nullable type unions for the 6 optional ones.

Verification proves this is safe rather than assuming it: `parseIntelligenceOutput` (`:244-277`)
already null-coalesces every one of the six — `classification` defaults to `"unclassified"` (`:264`),
`correlatedSystems`/`evidenceRefs` to `[]` (`:267-268`), `hypothesis`/`recommendedInspection`/
`recommendedOperationId` to `null` (`:269-271`), `escalationRequested` to `false` (`:272`). The two
that throw on null, `summary` (`:250`) and `severity` (`:253`), are already required, so nothing
changes for them. Explicit null therefore behaves identically to absent, with no parser weakening.
**Anthropic's acceptance of nullable unions in `output_config.format` is `LIVE PROOF REQUIRED`** —
this is the exact class of subset mismatch that once failed every intelligence call
(`:182-205`), so it is proven with a real call before the schema ships.

**Duplicate spend.** The provider call at `observerService.js:45` precedes the deduplicating upsert at
`:46`, and `model.js:159-162` discards the fresh row and returns the old one as `cached` — so a
duplicate both pays and degrades (a `cached` status skips recommendations at `:84` and breaks
escalation at `:97`). Frequency is *latent* rather than routine: `input_fingerprint` includes a
per-row `anomaly.id` and `analyzeConfirmedAnomaly` runs only for `newlyConfirmed`, so collisions need
a retried failed sweep or a dual trigger. The fix is justified on architecture, not on a claimed loss
rate: **the dedupe check moves before invocation**, and artifact caching is separated from
append-only attempt accounting. `platform_analyses` stops being billing truth.

Preserved: non-executable output, per-tier call budgets (`fast:2, reasoning:1, critical:1`), depth ≤2,
no implicit cheaper-tier substitution, and the scheduler's cadence and overlap guard.

---

## 18. Run / Call Ledger

**Amendment A — the ledger's unit is the physical provider attempt.**

`parking3.md` §14 already defined `intelligence_calls` as "one physical provider attempt … append-only
attempts". Verification makes that mandatory rather than stylistic: the SDK performs up to 2 hidden
retries today, so a row per *logical* call would under-count real outbound attempts by up to 3×.

**Shape chosen: two levels, not three.** A third `provider_attempts` table was considered and
rejected. Once the Core owns retry, a "logical call" is only "the consumer asked once" — it holds no
financial fact of its own. A third level would add a join to every economics query and split cost
(on attempts) from outcome (on calls) for no semantic gain. Grouping is a column, not a table.

```text
intelligence_runs
  run_id uuid PK · workload · user_id (nullable, ON DELETE SET NULL)
  recipe_id (nullable, late) · verse_id (nullable, late) · replaces_verse_id (nullable)
  reroll_of_run_id (nullable) · opened_at · completed_at
  outcome (accepted|rejected|fallback|abandoned) · routing_revision · logical_call_count
  physical_attempt_count · aggregate_wall_ms

intelligence_calls              -- IMMUTABLE physical provider attempt; append-only BY GRANT
  call_id uuid PK · run_id → runs · logical_invocation_id uuid · attempt_index int
  retry_of_call_id uuid (nullable, self-ref)
  workload · call_role · provider · model
  routing_revision · model_policy_revision · capability_revision
  started_at · ended_at · wall_ms
  outcome · finish_reason · error_code · retryable
  billing_state            -- §18.1
  provider_request_id (nullable) · provider_response_id (nullable)
  usage_* typed columns (§19) · usage_completeness
```

Calls are **never** deduplicated by semantic input fingerprint. Instrumentation idempotency (not
writing the same row twice) is a different concern from genuinely repeated provider attempts, and is
handled by the `call_id` primary key.

### 18.1 Billing state — because an HTTP attempt is not a billable attempt

| `billing_state` | Meaning | Valuation consequence |
|---|---|---|
| `known_usage` | provider returned usage — **includes refusal and truncation**, both billed | priced from usage |
| `known_unbilled` | positive evidence no inference ran: pre-inference 429, 401, connect refused, DNS failure | valued 0, status `unbilled` |
| `usage_unavailable` | response received, usage absent or unparseable — inference happened, amount unknown | `usage_incomplete`, never 0 |
| `possibly_processed` | request submitted, no response: read timeout, reset after send, abort | `indeterminate`, never 0 |
| `indeterminate` | unclassifiable | `indeterminate`, never 0 |

The injected bounded `fetch` distinguishes a connect failure from a read timeout, which is exactly
what separates `known_unbilled` from `possibly_processed`. **A timeout after submission never becomes
$0.** This is also why the Core never auto-retries `timeout`: today's SDK does, which is the silent
double-billing path.

### 18.2 Central capture

The invocation boundary — not the consumer — records every attempt: success, refusal, truncation,
malformed output, validation retry, a parallel sibling that succeeded while its partner failed,
Observer duplicates, and Naming fallbacks. This structurally solves the `Promise.all` loss, because
persistence never depends on the parent aggregate promise resolving.

Retention: calls and valuations 400 days (`retain_until`, matching the platform convention); runs 400
days. Both are service-only; the browser never reads them.

---

## 19. Correlation / Reroll / Recipe Attribution

Identities are **server-generated**. The inbound `x-request-id` (`server.js:77-78`) is
client-influenceable and absent for background jobs, so it is retained only as secondary correlation
and is never the financial key.

- `run_id` is minted at the workload boundary: the HTTP handler for Self-Verse, the naming service
  entry, the anomaly analysis entry.
- `logical_invocation_id` is minted per consumer request to the Core; `call_id` per physical attempt.

**Late-known coordinates.** A supplied hint makes the recipe authoritative before any call; without
one it is known only after `adapterFor(call0.parsed?.recipeId)` succeeds (`planner.mjs:671-683`). So
the classification call is billed before its recipe is known. Rules:

- A run that proceeds or succeeds backfills `recipe_id`, including onto the classification attempt.
- Clarify / out-of-scope / unresolved runs stay `recipe_id NULL` — attributing them to a recipe that
  was never accepted would be false. They retain only a bounded outcome label.
- `verse_id` is backfilled after creation; it is nullable and never blocks.

**Reroll.** The old Verse is discarded before any spend and the new Verse ID does not yet exist, so
`replaces_verse_id` is recorded at run open and `reroll_of_run_id` links chains. Domain IDs use
`ON DELETE SET NULL`: a cost row must outlive the Verse or account it describes, matching the repo's
existing practice of preserving incident history past terminal entities.

**Normal Admin economics endpoints are aggregate-only and never expose `user_id`** (amendment §6.1).
The column exists for future abuse and operational use; exposing it requires a new root action and a
separate policy decision.

---

## 20. Accounting Durability

**Amendment B. The previous plan's local JSONL spool was wrong** — a Railway container filesystem is
ephemeral, so a redeploy erases exactly the evidence the spool existed to protect. Calling it durable
would have been a false guarantee.

Verified constraints: there is no job-queue library in any `package.json`; `ioredis` serves only rate
limiting and the realtime bus; Redis persistence semantics on Railway are unverified and the amendment
forbids assuming them; and the failure being guarded against is the primary database being
unavailable. Volume is low — Self-Verse is rate-limited, Observer is capped at 4 calls per 5-minute
sweep, Naming is batch.

**Chosen mechanism — minimal hybrid:**

1. **Primary:** awaited-but-non-fatal insert with a short bounded deadline
   (`shared/boundedFetch.js:boundedTimeoutMs`). A ledger failure never fails the product result.
2. **Fallback:** a bounded in-process retry buffer with backoff. This covers the dominant real case —
   a transient database blip while the process survives.
3. **Gap record:** on buffer overflow, or exit with a non-empty buffer, emit a bounded accounting-gap
   event (run, workload, provider, model, timestamp). No financial value is fabricated.
4. **Reconciliation:** designed for, explicitly **not built**. Both providers expose usage APIs; the
   gap record is shaped so a future job can heal it.

**Guarantee, stated exactly and repeated in the Admin surface:**

> Best-effort with observable gaps. An attempt is durably recorded if PostgreSQL is reachable at call
> time, or becomes reachable before the process exits without the buffer overflowing. Records are lost
> if the process terminates with a non-empty buffer, or if the buffer overflows. Rora does not claim
> at-least-once delivery, and does not claim exactly-once.

**Rejected, with reasons:** an external Redis stream (persistence unverified; a second network
dependency with correlated failure); a Railway persistent volume (multi-replica and failover
behaviour unverified). Both are named as the **designated upgrade path with a measured trigger** —
promote if the observed gap rate exceeds an agreed threshold. That follows the repo's own discipline
of adding machinery only from measured need.

**Admin visibility** (§22): gap count over a window, buffer depth, last write failure, and **oldest
undrained item age**. The last one matters because the job-lease migration proved a count-based check
hides a backlog — its own header records a queue whose oldest pending job was ~54 days old, which no
count would have flagged.

---

## 21. Pricing Catalog / Historical Cost

**Amendment D — usage truth, pricing truth and valuation truth are three different things.**

```text
intelligence_pricing_revisions   id · revision_seq · status(draft|active|superseded)
                                 currency · effective_from · effective_until
                                 activated_at/by · note
intelligence_pricing_rates       revision_id · provider · model · dimension · unit_rate numeric(20,10)
intelligence_call_valuations     id · call_id → calls · valuation_seq
                                 pricing_revision_id (nullable) · pricing_status
                                 currency · rate_snapshot jsonb · amount numeric(20,10) (nullable)
                                 computed_at · computed_by · note
```

`pricing_status ∈ { priced, unknown_model, usage_incomplete, unbilled, indeterminate, unpriced_pending }`.
Unknown cost is **never** written as 0.

**Why a separate valuations table rather than repricing the call row.** With valuations separate, the
call row is never `UPDATE`d at all — so append-only can be enforced *at the grant level*
(`GRANT SELECT, INSERT` only, exactly the repo's existing append-only-by-grant precedent). Repricing
in place would require `UPDATE` on the ledger, weakening the guarantee for every column including
usage. That is an enforceable difference, not a stylistic preference.

A call may be valued more than once: `unknown_model` at call time, then `priced` once a verified
pricing revision covers that model. Latest valid = highest `valuation_seq`; history stays inspectable;
Admin displays the latest and **never recomputes historical display cost from today's catalog**.
Re-valuation is a root-only high-blast operation (§24) that writes new rows and never touches usage.

**Dimensions are provider-specific, not input/output.** Modelled: `input`, `cachedInput`,
`cacheWrite5m`, `cacheWrite1h`, `output`, `reasoning`, plus `serviceTier` as a rate-selecting
coordinate. Two verified traps:

- Anthropic splits cache writes by TTL (`CacheCreation.ephemeral_5m_input_tokens` /
  `ephemeral_1h_input_tokens`) at **different rates** — one cache-write dimension would be wrong.
- `output_tokens_details.thinking_tokens` is documented "Always ≤ `output_tokens`" — a **subset**.
  Adding it to output would double-count. It is stored for visibility and excluded from the additive
  cost fold unless a provider prices it separately.

**Money convention is established here, not inherited.** `numeric(p,s)` appears **zero** times across
all 73 checked-in migrations, so there is no precedent. Choice: `numeric(20,10)` for both unit rates
and computed amounts, with `CHECK (amount IS NULL OR amount >= 0)`, justified in the migration header
because it sets a new repo-wide convention. Per-token rates are small enough that 10 decimal places
are required. `OPERATOR VERIFY`: confirm Supabase/PostgREST serialization of `numeric(20,10)` before
the migration is applied.

Exact prices, models and effective dates are `LIVE PROOF REQUIRED` at rollout and are deliberately
absent from this plan (brief §17).

---

## 22. Admin Read Model / APIs

The canonical truth is the raw ledger. Percentiles and time grouping are computed in Postgres; the
service shapes bounded responses with explicit three-state semantics
(`ok` / `unavailable` / `not_applicable`) rather than returning zero when data or pricing is missing.

New read routes on the existing control-plane router, matching the shape at
`controlPlaneRouter.js:749-772` and the shared `respondError` (`:77-90`):

```text
GET /control-plane/intelligence/economics      spend by workload/provider/model, over time
GET /control-plane/intelligence/runs           run outcomes, cost per accepted run, reroll rate
GET /control-plane/intelligence/attempts       failure/refusal/truncation/retry rates
GET /control-plane/intelligence/routing        effective revision, rules, model policy, pricing state
GET /control-plane/intelligence/health         configured/routed/reachable/recent/capability
GET /control-plane/intelligence/accounting-gaps gap count, buffer depth, oldest undrained age
```

Metrics served: total spend; spend by workload/provider/model/recipe over time; mean/median/p95
Self-Verse cost; p50/p95 latency; cost and latency by recipe; reroll rate and cost; retry rate; failed
paid attempts; refusal/truncation/error rates; **calls per accepted Verse** (now physically honest,
since attempts are rows); cost per accepted plan; current routing truth; provider/model distribution;
configured/routed/reachable/capability health; unpriced calls; accounting gaps.

Placement follows measured cost: low-cardinality recent groupings may start as bounded service
queries; spend-over-time, percentiles and per-recipe folds are DB aggregates or RPCs from the start,
because shipping raw ledger rows to the service would not survive volume. **No maintained rollups**
until query plans on real data justify them (brief §20).

Two states must never be conflated in responses: *no calls in this window* (`not_applicable`) and
*calls exist but are unpriced* (`unavailable`, with the unpriced count). Admin analytics failure never
affects product traffic.

---

## 23. Admin UI Surface

Reused as-is: `AccessGate` (`rora-admin-portal/src/components/AccessGate.jsx`), the API client
(`src/lib/api.js`, cookie credentials + `x-priv-csrf-token`), `PortalContext`
(`src/portal/PortalContext.jsx`), `StatusBadge`, `JsonBlock`, `Paginator`, `InlineConfirmPanel`,
`InlineStepUpPanel`, `ReasonCodeField`, and the load/error/empty/Refresh skeleton from
`ObservabilityScreen.jsx:254-309`.

*(Codex's paths for `PortalContext` and `systemSettings` were both wrong; corrected here and in the
matrix.)*

Pattern copied exactly: **one `IntelligenceScreen` with a `view` prop**, plus a `NAV_GROUPS` entry in
`PortalShell.jsx`, mirroring how ten observability routes render from one screen.

Genuinely new primitives — the portal has **no chart library, no time-range picker and no polling**
(dependencies are exactly `lucide-react`, `qrcode`, `react`, `react-dom`, `react-router-dom`):

1. A **time-range control** (generalising the ad-hoc date inputs in `PerformanceScreen.jsx`).
2. A **cost/latency series view**. Start with an inline SVG sparkline and a numeric table rather than
   adding the portal's first chart dependency; revisit only if the series view proves inadequate.
3. A **currency formatter** — `src/lib/format.js` has 22 exports and none is monetary.
4. An **unpriced/gap badge**, so a number that excludes unpriced calls says so on the tile rather than
   silently under-reporting.

Manual refresh only, matching every other screen.

---

## 24. Root/Admin Privileges / High-Blast Safeguards

| Action | Tier | Safeguards |
|---|---|---|
| `view_intelligence_economics` | admin (root inherits) | standard read gate |
| `manage_intelligence_providers` | **root** | typed ack + reason + execution intent + ops run |
| `manage_intelligence_routing` | **root** | typed ack + reason + execution intent + ops run |
| `manage_intelligence_model_policy` | **root** | typed ack + reason + execution intent + ops run |
| `manage_intelligence_pricing` | **root** | typed ack + reason + execution intent + ops run |
| `revalue_intelligence_calls` | **root** | typed ack + reason + execution intent + ops run |
| `halt_intelligence_routing` (revert to bootstrap) | **mod** | reason only |

Distinct actions rather than one broad mutation permission, so the audit record says what changed.
The asymmetry is deliberate and copies the rule stated at `privilegePolicyGate.js:183-187` — *the safe
direction is cheap and the dangerous direction is expensive*: arming a route is root; halting back to
a known-good bootstrap is mod, because during an incident the cheap direction must be the safe one.

Mutations copy the verified ladder from `POST /policy/:policyId/activate`
(`privilegeRouter.js:1991-2039`): `assertCan` → `requireStrongApproval` (typed ack + reason) →
`requireExecutionIntentOrStepUp` → `opsRunLedger.startRun` **before** the effect → audit →
`completeRun`/`failRun`. Backend `assertCan` is the security boundary; `AccessGate` is presentation.

`OPERATOR VERIFY`: which of these additionally require step-up versus typed confirmation alone.
Observer output remains advisory and non-executable and never acquires any of these authorities.

---

## 25. Health / Availability Model

Replaces config-equals-health. Today `HEALTHY` means an API key string is non-empty and three
model-name env vars are set — a revoked key, an exhausted quota or a misspelled model all read
healthy. Worse, `telemetryCollector.js:83` attaches
`reachability: "updated_by_actual_analysis_calls"` while nothing anywhere folds call outcomes into
health; a grep for that string returns exactly one hit, the string itself.

Five independent states:

| State | Meaning |
|---|---|
| `configured` | the provider's credential is present |
| `routed` | an active policy revision selects it for some workload/call role |
| `reachable` | a recent real attempt reached and authenticated |
| `recently_healthy` | recent attempts meet outcome and latency expectations |
| `capability_healthy` | recent attempts succeeded for the *required shape* (schema, vision, reasoning) |

Folded per workload route, so the four cases the split creates are all expressible:

```text
OpenAI configured, not routed              -> configured / idle, NOT "current", NOT unhealthy
OpenAI routed for Naming, vision failing   -> Naming degraded (text health is irrelevant)
Text succeeds, strict schema fails         -> route capability unhealthy
Anthropic healthy for Observer only        -> healthy provider, NOT current for translation
```

Evidence comes from **recent real call outcomes**, never a paid synthetic probe — the repo already
takes this position honestly at `providerCollector.js:35-36`
(`reachability: "not_probed_to_avoid_billable_request"`). Staleness is explicit: with no recent
attempt, reachability is `unknown`, not `healthy`.

Phase 12 corrects the three stale truths: the hardcoded `"Anthropic (model provider)"` label
(`systemRegistry.js:676-687`) becomes per-workload provider truth; `phase2Status`
(`intelligence.js:309`) is corrected; and the unbacked reachability string is either backed by a real
fold or removed.

---

## 26. Security / Privacy / Retention

**Never in the ledger:** user descriptions, prompts or system instructions; generated framing,
content, raw structured output or refusal prose; raw provider errors; image bytes, source URLs,
captions or neighbour text; cookies, auth headers, provider keys, IPs, session tokens or execution
intents; arbitrary metadata blobs.

**Permitted:** opaque run/call UUIDs; workload, call role, attempt index; provider and model;
policy/pricing/capability revisions; capability names; timestamps and wall time; normalized outcome,
error class and finish reason; provider request/response IDs; numeric usage, rate snapshots and
amounts; nullable domain IDs.

Preserved from the current seam: `ModelProviderError` never retains the provider's raw error object
because response headers carry credentials (`modelProvider.mjs:46-55`). The adapters keep this, which
also matters because `translationRoutes.js:519-523` logs a full Error object on the unexpected path.

**Actor identity.** `user_id` is a nullable FK with `ON DELETE SET NULL`, so deleting an account
preserves historical cost while dropping the personal link. No MVP endpoint exposes it; economics
reads are aggregate-only. Per-user drill-down needs a new root action and a policy decision
(amendment §6.1).

**Provider request IDs** are persisted and exposed only in root drill-down (operator-confirmed) —
they are the only handle for a provider support ticket or billing dispute, and are not user content.
Never exposed to ordinary users.

**OpenAI storage.** The account is on standard terms, so `store: false` is sent on every request and
asserted by adapter test; there is no account-level retention agreement to rely on. If a safety
identifier is used it is a stable salted hash, never a raw email or username.

**Access.** Ledger tables are service-only: RLS enabled, zero policies, `anon` and `authenticated`
revoked, narrow `service_role` grants. The browser never reads them; Admin reads through backend
capability gates.

**Noted, not actioned:** the ignored `backend-logic/.env` and its timestamped backups contain an
Anthropic credential in plaintext. Rotation is outside this brief and needs separate authorization.

---

## 27. DB Migration Plan

One checked-in migration, `backend-logic/scripts/sql/2026-XX-XX_intelligence_core_ledger.sql`.
`AGENTS.md` permits direct live SQL for small and medium changes and reserves migration files for
high-impact ones; a financial, security-relevant, audit-bearing plane is squarely the latter, and the
Observer plane set that precedent for exactly this reason.

Tables: `intelligence_runs`, `intelligence_calls`, `intelligence_call_valuations`,
`intelligence_pricing_revisions`, `intelligence_pricing_rates`, `intelligence_routing_revisions`,
`intelligence_routing_rules`, `intelligence_accounting_gaps`.

Conventions copied from `2026-08-29_phase3_observer_plane.sql` and
`2026-08-30_phase5_incidents_automation_containment.sql`:

- `BEGIN; … COMMIT;`; `uuid PRIMARY KEY DEFAULT gen_random_uuid()`; `timestamptz` throughout.
- `retain_until timestamptz NOT NULL DEFAULT (now() + interval '400 days')` with its own index.
- CHECK-constrained closed vocabularies on every enum-like column — and the **live-CHECK trap** the
  job-lease migration documents: a vocabulary widened in code while the CHECK still refuses it fails
  silently in production, so every state in §7, §18.1 and §21 must exist in the CHECK on day one.
- **Structural impossibility via CHECK**, the observer plane's strongest idea. Here:
  `CHECK (billing_state <> 'known_usage' OR usage_input_tokens IS NOT NULL)` and
  `CHECK (pricing_status <> 'priced' OR amount IS NOT NULL)` — a priced valuation with no amount
  cannot exist.
- `jsonb NOT NULL DEFAULT '{}'::jsonb` for bounded detail only; every query coordinate is a typed column.
- `COMMENT ON TABLE` for each table, stating what is truth and what is evidence.

**Access block** — copied structurally, including the REVOKE-before-GRANT ordering:

```sql
ALTER TABLE public.intelligence_calls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.intelligence_calls FROM anon, authenticated;
REVOKE ALL ON public.intelligence_calls FROM service_role;
GRANT SELECT, INSERT ON public.intelligence_calls TO service_role;              -- append-only BY GRANT
GRANT SELECT, INSERT ON public.intelligence_call_valuations TO service_role;    -- append-only BY GRANT
GRANT SELECT, INSERT, UPDATE ON public.intelligence_runs TO service_role;       -- late backfill only
```

`intelligence_calls` and `intelligence_call_valuations` receive **no UPDATE and no DELETE** — this is
what makes Amendment D's immutability enforceable rather than conventional. `intelligence_runs` gets
UPDATE solely for the late `verse_id`/`recipe_id`/outcome backfill.

Indexes for the §22 aggregates: `(workload, started_at)`, `(provider, model, started_at)`,
`(run_id)`, `(billing_state) WHERE billing_state <> 'known_usage'`,
`(call_id, valuation_seq DESC)` for latest-valuation lookup, and the `retain_until` indexes.

FKs: `run_id` cascades from runs; `user_id`, `verse_id`, `replaces_verse_id` are
`ON DELETE SET NULL` so cost history outlives deleted entities. Rollback is a commented block at the
foot of the file, per repo convention. `PostgREST` schema reload (`notify pgrst, 'reload schema';`)
is required after apply — a step the system-settings repair records as easy to miss.

`OPERATOR VERIFY`: live schema/RLS/index parity with checked-in DDL, and `numeric(20,10)`
serialization through Supabase.

---

## 28. Tests / Contract Verification

Existing suites that must keep passing unchanged (227 checks across 8 files today):
`translationPlanner` 20, `translationPlanValidator` 55, `translationResolverDry` 27,
`translationCoreIsolation` 15, `translationChoiceSpace` 23, `controlPlaneCore` 63,
`controlPlaneObservability` 20, `controlPlaneObserverRoutes` 4.

New suites:

| Suite | Proves |
|---|---|
| `intelligenceIsolation.mjs` | **No provider SDK import outside `adapters/`**; no provider literal in consumers or in `controlPlaneArch/intelligence.js`; exactly one module exports provider/model resolution; every adapter exposes the uniform interface; **every adapter sets retries explicitly** |
| `anthropicAdapter.contract.mjs` | Request byte-equivalence with the pre-extraction seam; full error matrix; all 9 usage fields; exhaustive stop-reason mapping |
| `openaiAdapter.contract.mjs` | Request mapping; refusal (**with usage**), incomplete, strict-schema rejection; usage incl. cached and cache-write; `store:false` asserted present |
| `intelligenceContract.mjs` | Cross-adapter parity: one invocation shape → equivalent normalized result/error from both |
| `routingPolicy.contract.mjs` | Precedence; capability preflight refusing before spend; activation/rollback; unrouted-provider and unconfigured-route behaviour |
| `intelligenceLedger.contract.mjs` | Every outcome produces an attempt row; parallel sibling survives partner failure; retries produce distinct rows with lineage; billing-state classification |
| `intelligenceAccounting.durability.mjs` | Ledger write failure is non-fatal; buffer captures and drains; overflow records a gap; product result unaffected |
| `intelligencePricing.contract.mjs` | Valuation lifecycle: unpriced → later priced without rewriting usage; latest-valuation selection; history retained; unknown never 0 |
| `intelligenceHealth.contract.mjs` | Five states independent; configured-unrouted is idle; vision failure degrades only Naming |

**Live proof is mandatory where a mocked test cannot decide** (§29). This is not caution for its own
sake: `intelligence.js:182-205` records that a schema-subset mismatch failed **every** intelligence
call ever made while pure contract tests passed, and two further incidents of the same class are
documented in-tree.

---

## 29. Paid Live Evaluation

Bounded, curated, off production traffic. **No paid shadowing by default** — it doubles cost and
creates privacy and accounting ambiguity.

Gates requiring at least one real call:

1. Anthropic accepts the required-nullable Observer schema (Phase 11 blocker).
2. The chosen OpenAI model accepts each exact schema — translation's three, Naming's, Observer's.
3. Aesthetic image URLs are fetchable by OpenAI (Phase 8 blocker; §15 contingency if not).
4. `store:false` is accepted alongside the features used.
5. Reasoning-effort levels and output ceilings behave as the registry claims.

**Bakeoff** (Phase 9), on a curated corpus with a fixed matrix, run **after** accounting is live so
the evaluation itself produces durable comparative economics. Per configuration: provider; exact
model; call role; schema validity; acceptance/quality; retries; refusal/truncation; p50/p95 latency;
input/cached/cache-write/output/reasoning tokens; cost per attempt; **cost per accepted run**.

Cost per *accepted run* is the decision metric, not cost per call — a cheaper model that fails
validation more often can cost more per accepted Verse, and only run-level accounting reveals that.

Existing paid tools (`scripts/runTranslationPlanMatrix.mjs`, `runTranslationV2Matrix.mjs`,
`tests/intelligenceTiers.verify.mjs`) are adapted to route through the Core so their spend is ledgered
too. `scripts/runVariantReachabilityLiveProof.mjs` writes production and stays behind its explicit
acknowledgement.

`OPERATOR VERIFY`: the acceptable evaluation budget.

---

## 30. Deployment / Secret / Environment Changes

- Add the OpenAI SDK to `backend-logic/package.json` (Node 22). All three workloads terminate in this
  service, so it belongs here and nowhere else.
- `OPENAI_API_KEY` in the backend service. The key exists on standard terms (operator-confirmed).
- `aestheticBuilder` needs **no** provider key — it calls the backend endpoint and needs only
  `NAME_API_URL` / `NAME_API_TOKEN` / `NAME_API_TIMEOUT_MS`. Its cadence lives in Railway
  configuration, outside the repo, and is `OPERATOR VERIFY`.
- Deprecated after Phase 12: `RORA_INTELLIGENCE_PROVIDER`, `RORA_INTELLIGENCE_MODEL_*`,
  `TRANSLATION_MODEL*`, `AESTHETIC_NAMING_MODEL`. They survive until then as policy bootstrap.
- **Ship a checked-in `.env.example`.** None exists today, and the intelligence surface is 24+
  variables documented only in scattered comments. This is a reviewable artifact, not a secret.
- `OPERATOR VERIFY`: Railway topology, whether a variable change restarts the service, and rollback
  timing. Do **not** encode an assumed redeploy behaviour into the rollback plan (§31).

**Startup rule:** a missing credential for an installed-but-unrouted provider must not degrade
startup. Only an effective route whose provider is unconfigured makes that workload unavailable.

---

## 31. Rollout / Canary / Rollback

Activation is per workload, one at a time, each with its own gate and its own reversal.

| Layer | Rollback | Speed |
|---|---|---|
| Routing revision | activate the prior revision (one root operation) | seconds, no deploy |
| Emergency | env bootstrap override forces a provider without a DB write | seconds |
| Halt | `halt_intelligence_routing` reverts to bootstrap (mod-tier) | seconds |
| Code | revert the phase commit | deploy-bound, `OPERATOR VERIFY` |

Because a routing revision is data, **provider rollback never requires a deploy** — which matters
given that Railway restart semantics are unverified. The env override exists precisely so a rollback
does not depend on the database that may itself be the problem.

Canary: activate Naming first. It has the smallest blast radius — a null-returning fallback already
absorbs every failure mode, so a bad activation degrades a batch job's naming quality rather than
breaking a user-facing request. Translation activates only after the bakeoff, Observer last.

---

## 32. Phase-by-Phase Build Order

Order follows amendment §8. **Invariant: the OpenAI bakeoff happens only after canonical accounting
is live**, so the evaluation produces durable comparative economics.

| # | Phase | Key files | DB | Paid | Rollback |
|---|---|---|---|---|---|
| 0 | Verification lock | plan artifacts | — | no | n/a |
| 1 | Contracts + routing-ownership skeleton | `intelligenceArch/contract,registry` | — | no | revert |
| 2 | **Anthropic extraction, behaviour-preserving** (`maxRetries: 2` explicit) | `adapters/anthropicAdapter.mjs`, `modelProvider.mjs` façade | — | no | revert |
| 3 | **Retry/timeout ownership transition** (SDK retries → 0) | `policy/executionPolicy.mjs`, adapters | — | no | revert |
| 4 | Run/attempt accounting + durability + pricing/valuation | `accounting/*` | **migration** | no | revert + drop |
| 5 | Versioned routing/model/capability policy (Anthropic still effective) | `policy/*` | same migration | no | revision rollback |
| 6 | Admin economics / gaps / health reads + root controls | control-plane router, portal | — | no | revert |
| 7 | OpenAI adapter | `adapters/openaiAdapter.mjs`, `package.json` | — | **proof calls** | not routed yet |
| 8 | Naming neutral multimodal + **OpenAI activation** | `aestheticNamingService.js` | policy row | **yes** | revision rollback |
| 9 | Translation paid evaluation | scripts | — | **yes** | n/a |
| 10 | Translation **OpenAI activation** | policy row | policy row | **yes** | revision rollback |
| 11 | Observer migration to Core (stays Anthropic) | `observerArch/*`, `controlPlaneArch/intelligence.js` | — | **proof call** | revert |
| 12 | Health / registry / config cleanup | `systemRegistry.js`, `telemetryCollector.js` | — | no | revert |
| 13 | Final certification + third-provider pressure test | tests | — | no | n/a |

Phases 2 and 3 are deliberately separate. Merging them would make an equivalence failure ambiguous
between "the extraction broke something" and "the new retry policy changed behaviour" — the exact
confusion the extraction phase exists to prevent.

---

## 33. Per-Phase Acceptance Gates

| # | Gate | Stays unchanged |
|---|---|---|
| 1 | Isolation test passes on an empty core; vocabulary frozen | everything |
| 2 | **Byte-equivalent requests** vs pre-extraction seam; full error matrix identical; 227 existing checks pass; usage capture additive only | all runtime behaviour, incl. implicit retry now explicit |
| 3 | Every physical attempt observable; SDK retries provably 0; `timeout` never auto-retried; billing states classified; latency bounded | product contracts |
| 4 | Every outcome writes an attempt row incl. parallel-sibling survival; ledger failure non-fatal; gap surfaces; unknown never 0 | product results |
| 5 | Precedence correct; capability preflight refuses before spend; activation + rollback proven; Anthropic still effective | effective routing |
| 6 | Root-only mutations enforced backend-side; ops runs + audit written; unpriced/gap states explicit | product traffic |
| 7 | Adapter contract suite green; **live proof** of schema/vision/reasoning/`store:false` | no route changed |
| 8 | **Image URL reachability proven** (or base64 contingency); Naming fallback behaviour bit-identical; accounting present on fallback | title/subtitle/tags validation, 204, builder fallback |
| 9 | Matrix complete incl. cost per accepted run | production |
| 10 | Acceptance ≥ Anthropic baseline; rollback rehearsed | `/verses/generate` contract, planner semantics |
| 11 | **Anthropic accepts required-nullable schema (live)**; parser output identical; dedupe precedes invocation | non-executable output, budgets, cadence |
| 12 | No stale provider label, `phase2Status`, or unbacked reachability claim remains | — |
| 13 | Third-provider proof (§37); no hidden SDK retry anywhere | all consumers |

### New stress gates (amendment §10)

1. **Retry ownership** — one logical invocation experiences a retry; every physical attempt is a
   distinct accounted row with lineage; provider request IDs retained per attempt; a timeout is
   classified `possibly_processed` and never valued 0; no hidden SDK retry survives certification.
2. **Accounting fallback** — primary write fails; the buffer captures or a gap is recorded; restart
   behaviour matches the stated guarantee exactly (**and no stronger claim is made**); the product
   result stays successful.
3. **Routing authority** — all three workloads resolve through one authority; Observer keeps tier
   semantics but cannot select a provider; no consumer imports policy internals.
4. **Repricing** — a call is initially unpriced; a pricing revision is added later; a new valuation is
   created without rewriting usage; prior valuations remain inspectable; Admin shows the latest.

---

## 34. Implementation Blast Radius

**Existing files modified — 17**, matching Codex's floor:

- 8 runtime/health: `modelProvider.mjs`, `planner.mjs`, `translationRoutes.js`,
  `aestheticNamingService.js`, `observerArch/intelligenceAdapter.js`,
  `controlPlaneArch/intelligence.js`, `systemRegistry.js`, `telemetryCollector.js`
- 2 Observer persistence: `observerService.js`, `observerArch/model.js`
- 2 manifests: `backend-logic/package.json`, lockfile
- 3 Admin/auth: `controlPlaneRouter.js`, `privilegePolicyGate.js`, `privilegeSafetyGuard.js`
- 2 portal: `src/App.jsx`, `src/components/PortalShell.jsx`

**New:** ~20 core modules, 1 adapter per provider, 9 test suites, 1 migration, 1 Admin screen,
`.env.example`.

Files that must **not** change for provider support: the plan validator, resolver, recipe adapters,
Verse persistence, `/verses/generate` request/response shapes, Observer escalation logic, and the
Naming business rules.

---

## 35. Risks / Failure Modes

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| OpenAI rejects a schema the registry claims is supported | medium | blocks a workload | Live proof per model per schema before activation (§29) |
| Aesthetic URLs unreachable by OpenAI | **medium-high** | blocks Naming | Base64 contingency from a fixed internal origin (§15) |
| Anthropic rejects nullable unions | medium | blocks Observer | Live proof; fall back to adapter-side transform |
| Retry-ownership change alters latency/failure profile | medium | user-visible | Phase 3 is certified separately from extraction |
| Accounting gap during a DB outage | medium | incomplete economics | Honest guarantee + visible gaps + measured upgrade trigger (§20) |
| Ledger volume degrades Admin queries | low-medium | slow Admin | DB aggregates from the start; rollups only on measured need |
| Two routing authorities re-emerge | low | split-brain routing | Isolation test asserts exactly one resolver (§28) |
| Cost silently wrong from missing dimensions | **was certain** | wrong economics | 6 dimensions + TTL-split cache writes + reasoning-as-subset (§21) |
| Provider #3 SDK hides retries | medium | invisible spend | Adapter must set retries explicitly; asserted by test (§37) |
| Live schema drifts from checked-in DDL | unknown | migration failure | `OPERATOR VERIFY` parity before apply |

---

## 36. Decisions Deferred to Operator

**`OPERATOR VERIFY`** — Railway topology, restart-on-variable-change, rollback timing; live
schema/RLS/index parity; `numeric(20,10)` serialization through Supabase; Naming's production cadence
and fanout; which mutations need step-up versus typed confirmation; acceptable paid-evaluation budget;
acceptable accounting-gap rate (the trigger for the durability upgrade); `.env` credential rotation.

**`LIVE PROOF REQUIRED`** — exact OpenAI model capabilities per schema/vision/reasoning shape;
Anthropic acceptance of required-nullable unions; `store:false` honoured with the features used;
aesthetic image-URL reachability; current model IDs, prices and billing dimensions at rollout.

**`POLICY DECISION`** — whether per-user economics drill-down is ever exposed (default: no);
retention beyond 400 days; whether provider request IDs may leave root drill-down (default: no).

### Parked defects — recorded, deliberately not absorbed (amendment §6.2)

1. **`recipeHint` is validated after the destructive reroll discard.** `translationRoutes.js:356-360`
   runs after `:336-349`, so an unrecognised hint destroys the user's existing Verse and returns 400
   with nothing created and no compensation. **Recommended urgent** — it destroys user data and the
   fix is moving four lines above the discard. Filed separately; not in this program.
2. **Rate-limit scope.** The generate route's own wrapper returns `next()` when no user id is present
   (`translationRoutes.js:94`), which is defensive rather than exploitable because `requireAuth`
   precedes it at `:272`. The material property is different: `rateLimitKeyed` counts **per process**
   when Redis is unset or unreachable — a documented anti-bypass choice, not a defect
   (`shared/rateLimit.js:4-7`) — so the "10/user/hour" cap is effectively 10 × replicas and resets on
   restart. It is the only pre-spend cap.
3. **Two dead Observer knobs.** `maxConcurrentAnalyses` (`config.js:19`) and `anomalyCooldownMs`
   (`config.js:15`) are configurable and never read.

None blocks a phase gate.

---

## 37. Third-Provider Extensibility Proof

**Question (brief §34):** if Rora adds a third provider in six months, exactly which files change,
and which provably do not?

**Must change — 6 items, none of them business logic:**

1. `intelligenceArch/adapters/<new>Adapter.mjs` — new file
2. `intelligenceArch/adapters/index.mjs` — one registry entry
3. `intelligenceArch/registry/providers.mjs` — identity + credential predicate
4. `intelligenceArch/registry/models.mjs` — model + capability entries
5. `backend-logic/package.json` + lockfile — SDK dependency
6. `tests/<new>Adapter.contract.mjs` — contract fixture

Then, as **data, not code**: pricing rows, a routing revision, and a live proof run.

**Provably unchanged — asserted by `intelligenceIsolation.mjs`, not by convention:**

`planner.mjs` · `translationRoutes.js` · the plan validator · resolver · recipe adapters ·
`aestheticNamingService.js` business rules · `observerService.js` escalation ·
`controlPlaneArch/intelligence.js` domain contract · Admin economics aggregation (it groups by
`provider`/`model` as *values*, never by literal) · `/verses/generate` and every public response shape.

**Why this holds now and did not before.** Codex's pressure test found a third provider would have
required changes in at least nine places, because schemas passed through unadapted and Naming built
Anthropic blocks itself. Both leaks are closed: schemas are canonical core inputs, and multimodal
content is neutral. The remaining requirement is that the canonical contract can express what the new
provider needs — if a future workload genuinely requires provider-native features the contract cannot
express, that is a contract extension, not an adapter escape hatch.

**Retry and accounting stay provider-neutral.** This is the amendment's specific addition, and it is
enforced rather than assumed: `intelligenceIsolation.mjs` asserts that **every adapter sets its SDK
retry count explicitly**. A provider #3 whose SDK silently retries — as Anthropic's does today, which
is how this whole class of invisibility was found — cannot pass certification while hiding it. Every
physical attempt reaches the ledger regardless of which vendor produced it.

---

## 38. Recon Traceability Matrix

| Plan decision | Codex source | Opus verification | Why chosen | What breaks if omitted |
|---|---|---|---|---|
| Sibling `intelligenceArch/`, not an expanded translation module | Decision §1 | Repo convention is `<domain>Arch/` (12 instances) | Removes ownership confusion; Observer already crosses the translation boundary | Intelligence stays owned by Translation; Observer's cross-import stays wrong |
| Checked-in provider identity + DB enablement overlay | Decision §2 | Support catalog + `supportPolicyStore.js` read-failure ladder | DB-defined adapter identity is code selection by data | Either an arbitrary-code surface, or no audit history |
| Versioned routing policy from `moderation_policy_versions`, not `policyService` | Decision §3 | **REJECTED** — `policyService` has no revisions/rollback (`policyModel.js:114-124`) | Only the moderation shape supports activate + rollback | No reproducible routing history; rollback needs a deploy |
| `intelligenceArch` is the sole routing authority | *(omission)* | `controlPlaneArch/intelligence.js` already routes | Amendment C; two authorities means split-brain | Competing effective provider decisions |
| Ledger unit = physical attempt | §14; Amendment A | **REJECTED** — SDK `maxRetries: 2` is live | Up to 3 HTTP attempts per logical call today | Spend under-counted up to 3× exactly when it matters |
| Two levels, not three | Amendment A option choice | — | A logical call holds no financial fact once Core owns retry | A join on every economics query; cost split from outcome |
| Billing state per attempt | Amendment A | Anthropic retries connection timeouts (`client.js:549`) | HTTP attempt ≠ billable attempt | A possibly-billed timeout silently becomes $0 |
| Best-effort accounting with observable gaps | Decision §10; Amendment B | No queue library; ephemeral container FS | Honest guarantee beats a false one | A durability claim the system cannot keep |
| Separate append-only valuations table | Amendment D | Append-only-by-grant precedent exists | Call row never UPDATEd → immutability enforced by GRANT | Repricing needs UPDATE on the ledger, weakening every column |
| 6 usage dimensions + TTL-split cache writes | §19 | `CacheCreation` splits 5m/1h at different rates; `thinking_tokens ⊆ output` | Correct cost is otherwise impossible | Cost wrong by the premium-rate cache-write volume; reasoning double-counted |
| Capability preflight before spend | §7 | `/haiku/i` inference; Naming vision implicit | Refuse before paying | Paid failures on impossible routes; text health masks vision failure |
| Required-nullable Observer schema | Decision §16 | Parser already null-coalesces all 6 optionals (`:264-272`) | Portable without weakening the parser | OpenAI strict rejects the schema outright |
| Live proof gates on every provider-shape change | §27 | `intelligence.js:182-205` — every call ever made failed; contract tests passed | The repo's own history says mocks are insufficient | A repeat of the subset incident, undetected for a phase |
| Deadline + retry as one subsystem | Amendment §6.4 | `shared/boundedFetch.js` already exists | Reuses a repo primitive; one place owns bounded execution | Disconnected knobs; ~30 min worst-case call survives |
| Aggregate-only economics reads | Amendment §6.1 | — | Per-user identity has no MVP use case | Unnecessary personal-data exposure in Admin |
| Five-state health | Decision §13 | Reachability string backed by nothing (1 grep hit) | Config-equals-health is false green | A revoked key reads healthy |
| Distinct root actions; halt is mod | Decision §12 | `privilegePolicyGate.js:183-187` safe-direction-is-cheap rule | Least privilege + meaningful audit | One broad permission; incident recovery gated behind root |

---

## 39. Amendment Change-Log

### Amendment A — Retry ownership and physical-attempt accounting

- **Previous assumption:** a single `provider_http_attempts` counter on a logical call row was enough.
- **Problem found:** a counter records *how many* attempts happened but not *what happened* in each —
  no per-attempt request ID, usage, outcome, latency or billing state. With the SDK silently retrying
  on connection timeouts, the unrecorded attempts are precisely the possibly-double-billed ones.
- **New decision:** `intelligence_calls` **is** the physical attempt (Option 1), with
  `logical_invocation_id` + `attempt_index` + `retry_of_call_id`. SDK retries → 0 in Phase 3; the Core
  owns bounded retry and never auto-retries `timeout`. Every attempt carries a `billing_state`.
- **Files/modules:** `policy/executionPolicy.mjs` (new), both adapters, `accounting/ledger.mjs`.
- **DB/schema:** three lineage columns + `billing_state` CHECK on `intelligence_calls`.
- **Phase:** new Phase 3, separate from extraction so an equivalence failure is unambiguous.
- **Tests/acceptance:** stress gate 1; `intelligenceIsolation.mjs` asserts every adapter sets retries
  explicitly.
- **Rollback:** Phase 3 is code-only; reverting restores SDK-managed retry. The ledger shape is
  unaffected, so no data migration is implied.

### Amendment B — Accounting durability

- **Previous assumption:** local JSONL spool drained at boot gives at-least-once.
- **Problem found:** Railway container filesystems are ephemeral — a redeploy erases exactly the
  evidence the spool protects. The claim was false.
- **New decision:** minimal hybrid — non-fatal bounded primary write, bounded in-process retry buffer,
  explicit gap records on overflow or exit. Guarantee stated as **best-effort with observable gaps**;
  no at-least-once claim. Redis and volumes are the designated upgrade path with a *measured* trigger.
- **Files/modules:** `accounting/ledger.mjs`, `accounting/gaps.mjs`, health + Admin surfaces.
- **DB/schema:** `intelligence_accounting_gaps` table.
- **Phase:** 4, with the mechanism and its guarantee certified together.
- **Tests/acceptance:** stress gate 2, including that **no stronger claim than the stated guarantee**
  is made anywhere in Admin copy.
- **Rollback:** buffer and gap recording are additive; disabling them reduces the system to plain
  non-fatal writes without data loss in the ledger already written.

### Amendment C — Single routing authority

- **Previous assumption:** `intelligenceArch` policy modules would coexist with
  `controlPlaneArch/intelligence.js`.
- **Problem found:** that file is already the intelligence routing contract, so coexistence means two
  modules able to produce a competing effective provider decision.
- **New decision:** `intelligenceArch` is the sole platform-wide provider/model authority.
  `controlPlaneArch/intelligence.js` keeps the Observer domain contract (tiers, schema, parser,
  escalation, non-execution) and loses vendor choice. Observer tiers become call roles.
- **Files/modules:** `controlPlaneArch/intelligence.js`, `observerArch/intelligenceAdapter.js`
  (collapses), `policy/routingPolicy.mjs`.
- **DB/schema:** none beyond the routing tables already planned.
- **Phase:** ownership established in Phase 1; Observer physically migrates in Phase 11; deprecated env
  vars removed in Phase 12.
- **Tests/acceptance:** stress gate 3 — exactly one module exports provider/model resolution, and
  `controlPlaneArch/intelligence.js` contains no provider literal or model env read.
- **Rollback:** the compatibility shim keeps `resolveIntelligenceTier()`'s signature, so reverting
  Phase 11 restores Observer's own resolution without touching its callers.

### Amendment D — Valuation lifecycle

- **Previous assumption:** pricing status and cost live on the call row.
- **Problem found:** a later verified pricing revision must be able to value a historically unpriced
  call — which requires either mutating a supposedly append-only row, or an unauditable recompute.
- **New decision:** `intelligence_call_valuations`, append-only, one row per valuation with
  `valuation_seq`. The call row holds only immutable operational and usage truth and is never updated;
  Admin reads the latest valuation and retains history.
- **Files/modules:** `accounting/pricing.mjs`, Admin economics reads, root re-valuation operation.
- **DB/schema:** new table; `GRANT SELECT, INSERT` only on both calls and valuations — immutability
  becomes a **privilege**, not a convention.
- **Phase:** 4, alongside the ledger.
- **Tests/acceptance:** stress gate 4 — unpriced → priced without rewriting usage, history retained.
- **Rollback:** valuations are additive; dropping the table loses derived cost but never usage truth,
  and cost can be recomputed from the immutable usage plus a pricing revision.

---

## 40. Final Architecture Verdict

The smallest boundary that makes provider switching configuration-driven while preserving every
current product and security contract:

> A sibling `backend-logic/intelligenceArch/` owning a normalized invocation/result/error contract, a
> frozen workload/call-role vocabulary, checked-in provider/model/capability registries, versioned
> routing and model policy, and Anthropic/OpenAI adapters that are the only files importing a provider
> SDK. `modelProvider.generateStructured` survives as a temporary façade. Aesthetic Naming moves to
> neutral image parts; the Observer schema becomes portable without weakening its non-executable
> parser; server-generated run and attempt IDs flow through without changing any public response. The
> ledger's unit is the **physical provider attempt**, each carrying a billing state, with financial
> valuations kept in a separate append-only history so provider truth is never rewritten by a price
> change. Accounting is non-fatal to product work and states a **best-effort guarantee with observable
> gaps** rather than a durability claim the infrastructure cannot keep. Exactly one module resolves
> workload → provider/model. Provider policy mutation is root-only; halting to a known-good bootstrap
> is deliberately cheaper than arming.

Four properties this architecture has that the current one cannot:

1. **Every paid attempt is visible** — including the SDK retries that are invisible today.
2. **Cost can be correct** — the rate-determining dimensions are captured rather than discarded.
3. **Provider choice is data** — rollback is a revision activation, not a deploy, which matters
   because restart semantics are unverified.
4. **A wrong route cannot be armed** — capability preflight is validated before a revision activates,
   and refuses before spend at call time.

The residual risks are concentrated in facts no repository can settle: exact model capabilities and
prices, image-URL reachability, and Anthropic's acceptance of nullable unions. Each is a live-proof
gate on a specific phase rather than an assumption inside the design — which is the lesson the repo
already paid for once, when a schema-subset mismatch failed every intelligence call it ever made while
the contract tests stayed green.

---

`PLAN_AMENDED_READY_FOR_FINAL_REVIEW`

Implementation not started. No runtime source, migration, dependency, environment variable, Admin
code, routing configuration or provider call was changed in this pass.
