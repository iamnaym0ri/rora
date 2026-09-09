# Rora Intelligence Core: deep-recon truth packet

Date: 2026-09-03  
Mode: read-only reconnaissance; no provider calls, migrations, configuration changes, refactors, or Admin changes  
Audience: architecture verification and planning by Claude Opus  
Instruction authority: `docs/parking.md`

Evidence labels used throughout:

- **CONFIRMED** — directly established by active runtime source, checked-in DDL, dependency metadata, or an executed safe test.
- **PARTIAL** — part of the claim is established, but a runtime/deployment fact or a missing boundary prevents a complete claim.
- **NOT FOUND** — an exhaustive targeted repository search did not find the named facility. This is not proof that an external system does not exist.
- **LEGACY** — history, comments, or tooling that is not the active production path.
- **UNKNOWN** — the repository cannot establish the fact; deployment or live-database verification is required.

## Executive Summary

**CONFIRMED — three active external generative-AI workload families exist:** Self-Verse generation, Aesthetic Naming, and Observer/control-plane interpretation. All three ultimately call `verseArch/translation/core/modelProvider.mjs:generateStructured`, and the only production generative SDK import found is `@anthropic-ai/sdk` in that module (`backend-logic/verseArch/translation/core/modelProvider.mjs:26,174-275`). No active moderation workload spends provider tokens. The local CLIP embedding worker is intelligence-like but is local ML, not an Anthropic/OpenAI token call.

**CONFIRMED — the existing seam is useful but not provider-neutral.** It centralizes one structured call and presents a small return/error vocabulary, but it owns an Anthropic client, Anthropic message blocks, `messages.create`, `output_config`, Claude-name-based effort detection, and only an Anthropic credential predicate (`modelProvider.mjs:65-80,118-151,174-275`). Aesthetic Naming constructs Anthropic-native image blocks itself (`aestheticNamingService.js:176-194`). Observer refuses any configured provider other than the literal `anthropic` (`observerArch/intelligenceAdapter.js:14-21`). Classification: `PARTIAL_PROVIDER_ABSTRACTION`.

**CONFIRMED — desired scoped routing does not exist.** Translation/Naming resolve models through one environment-variable family while always using Anthropic. Observer has a separate logical-tier provider/model family, but its provider switch only produces an unavailable result for non-Anthropic values. There is no shared global→workload→call-kind policy and Verse Config Core is Verse-instance configuration, not cross-platform provider authority. Classification: `ROUTING_AUTHORITY_NEEDS_DESIGN`.

**CONFIRMED — current accounting loses most paid-call evidence.** Self-Verse telemetry exists only in memory and is reduced to `model` and `attempts` in the success log; Aesthetic Naming destructures only `parsed`; provider failures lose response usage; and `Promise.all` can discard a successful paid sibling call when the other rejects. Observer persists successful normalized usage, but calls the provider before a deduplicating `platform_analyses` upsert. A repeated fingerprint can therefore incur a new paid call and return the old row, erasing the new attempt and its usage (`observerService.js:43-64`; `observerArch/model.js:156-163`). Classification: `DEDICATED_INTELLIGENCE_LEDGER_JUSTIFIED`.

**CONFIRMED — Self-Verse economics are larger than the stale “two calls” comment suggests.** Default successful generation is four paid calls without a recipe hint and three with a hint. The maximum validation path is seven calls without a hint and six with one. A classification that exits as clarify/out-of-scope/unresolved costs one call. Structure and framing initially run in parallel. A structure retry may itself trigger a fresh override call, and content may retry in the same validation retry pass (`planner.mjs:618-683,686-852`).

**CONFIRMED — OpenAI is feasible for Self-Verse and Aesthetic Naming, but not as a configuration-only change.** Their schemas are close to the strict structured-output subset and Aesthetic Naming requires a provider-neutral image input that an OpenAI adapter can map to `input_image`. Observer's schema makes only four of ten properties required (`controlPlaneArch/intelligence.js:163-180`), while OpenAI strict Structured Outputs requires all object properties to be required; the schema or adapter representation must change. OpenAI Responses also has refusal/incomplete states and a default storage behavior that require explicit normalization and `store: false`. See official API evidence in the Evidence Index.

**CONFIRMED — the existing Admin security and read surface are reusable, but an economics backend/read model and UI work do not exist.** The control-plane router already has 42 endpoints, including 11 observability read/review endpoints; `view_control_plane` is admin-gated and root inherits admin authority. The Admin app already has 10 observability routes rendered by one screen with eight subviews and reusable status/JSON/card/table states. It has no intelligence ledger API, pricing/routing mutations, chart dependency, time-range control, or observability polling. Classification: `ADMIN_BACKEND_REUSABLE_UI_WORK_NEEDED`.

**PARTIAL — the cleanest repo-native direction is a sibling Intelligence Core, not Verse Config Core.** Strong patterns exist for checked-in registries, logical capability/tier names, DB-backed versioned policy, root-gated high-blast mutations, service-only durable ledgers, and non-fatal evidence writes. The exact data model, policy layering, and rollback protocol remain architecture decisions for Opus. Risk classification: `MODERATE` because the consumer count is small but the boundary crosses multimodal mapping, structured output, automated Observer spend, durable economics, security, Admin authorization, and deployment configuration.

## Repo Source-of-Truth Map

| Concern | Authoritative file(s) | Why authoritative | Status / mirrors and consumers |
|---|---|---|---|
| Shared provider call | `backend-logic/verseArch/translation/core/modelProvider.mjs` | Sole production external generative SDK import and request construction | **ACTIVE RUNTIME**; consumed by planner, naming, Observer |
| Self-Verse planning | `backend-logic/verseArch/translation/core/planner.mjs` | Actual fanout, schemas, retries, validation telemetry | **ACTIVE RUNTIME**; route and matrix tools consume it |
| Self-Verse request/lifecycle | `backend-logic/verseArch/translation/translationRoutes.js` | Auth, rate limit, cheap gates, reroll discard, response/log contract | **ACTIVE RUNTIME** |
| Aesthetic Naming | `backend-logic/verseArch/aestheticNaming/aestheticNamingService.js` | Prompt, image block, schema, fallback | **ACTIVE RUNTIME** |
| Aesthetic job caller | `aestheticBuilder/discoverEmergentSeeds.js` | Calls backend naming endpoint for eligible clusters | **ACTIVE RUNTIME/TOOLING** depending deployment; cadence **UNKNOWN** |
| Observer intelligence adapter | `backend-logic/observerArch/intelligenceAdapter.js` | Tier→provider seam invocation and result shaping | **ACTIVE RUNTIME** |
| Observer analysis lifecycle | `backend-logic/observerArch/observerService.js`, `observerArch/model.js` | Escalation loop, call budget, analysis persistence/dedupe | **ACTIVE RUNTIME** |
| Observer configuration/scheduling | `backend-logic/observerArch/config.js`, `observerScheduler.js`, `server.js` | Runtime limits, retention constants, default scheduler trigger | **ACTIVE RUNTIME** |
| Intelligence tier/schema contract | `backend-logic/controlPlaneArch/intelligence.js` | Logical tiers, model env names, analysis schema and parser | **ACTIVE RUNTIME**; `phase2Status` field is stale |
| Health/system declarations | `backend-logic/controlPlaneArch/systemRegistry.js`, `observerArch/collectors/telemetryCollector.js` | Registered provider system and current configured-state observation | **ACTIVE RUNTIME**, behaviorally Anthropic-coupled |
| Observability persistence | `backend-logic/scripts/sql/2026-08-29_phase3_observer_plane.sql` | Durable Observer table definitions, indexes, retention, RLS/grants | **CHECKED-IN DDL**; live-schema parity **UNKNOWN** |
| Generic process/error evidence | `backend-logic/scripts/sql/2026-08-30_closure_observation_sources.sql` | Durable process-run and folded client-error semantics | **CHECKED-IN DDL** |
| Verse operational telemetry | `backend-logic/scripts/sql/2026-08-19_command_panel_operational_telemetry.sql` | Raw Verse event and rollup semantics/retention | **CHECKED-IN DDL**; unsuitable as cross-workload call ledger |
| Durable job retry pattern | `backend-logic/scripts/sql/2026-07-08_self_verse_media_features.sql`, `2026-09-02_self_verse_job_lease.sql` | Lease, attempts, retry and dead-letter precedent | **CHECKED-IN DDL/RUNTIME PATTERN** |
| Verse Config Core | `backend-logic/verseArch/configCore/*` | Canonical per-Verse configuration authority and revision behavior | **ACTIVE RUNTIME**; not intelligence routing authority |
| Runtime key/value settings | `backend-logic/moderationArch/privilege/systemSettings.js`, `scripts/sql/2026-08-20_system_settings_rls_repair.sql` | DB-first setting with safe fallback/upsert | **ACTIVE RUNTIME**; too weak alone for historical routing/pricing |
| High-blast versioned policy | `backend-logic/automationArch/policyService.js`, related automation migrations | Version/effective-time, simulation, arm/halt model | **ACTIVE RUNTIME**; strongest policy precedent |
| Admin control-plane API | `backend-logic/moderationArch/privilege/router/controlPlaneRouter.js` | Backend read/review routes and capability gate | **ACTIVE RUNTIME** |
| Role authority | `backend-logic/moderationArch/privilege/privilegePolicyGate.js`, `privilegeSafetyGuard.js` | Root/admin/mod hierarchy and high-blast safeguards | **ACTIVE RUNTIME** |
| Admin frontend | `rora-admin-portal/src/App.jsx`, `src/screens/ObservabilityScreen.jsx`, `src/contexts/PortalContext.jsx` | Routes, access gates, fetch path and reusable observability presentation | **ACTIVE RUNTIME** |
| Dependencies/runtime | `backend-logic/package.json`, `package-lock.json` | Node engine and installed production dependencies | **ACTIVE DEPLOYMENT METADATA** |
| Safe intelligence tests | `backend-logic/tests/translation*.mjs`, `controlPlane*.mjs` | Current planner/control-plane contracts | **ACTIVE TESTS** |
| Paid/live scripts | `backend-logic/tests/intelligenceTiers.verify.mjs`, `tests/runVariantReachabilityAudit.mjs`, `scripts/runTranslationPlanMatrix.mjs`, `scripts/runTranslationV2Matrix.mjs`, `scripts/runVariantReachabilityLiveProof.mjs`, `scripts/proposeCanonicalGaps.mjs` | Explicit provider and/or production proof paths | **ACTIVE TOOLING; NOT RUN** |
| Historic provider discussions | `docs/**`, comments describing earlier phases | Design history only | **DOCS/HISTORY** unless corroborated by runtime |

Worktree note: **CONFIRMED** dirty before this recon. `docs/parking.md` and multiple unrelated reports were modified/untracked. They were preserved. This report directory/file is the only artifact created by this pass.

## Current Intelligence Architecture

```text
Self-Verse POST /verses/generate
  -> translation/core/planner.mjs
       recipe | structure | framing | naming-like override calls
       -> translation/core/modelProvider.mjs
          -> @anthropic-ai/sdk -> client.messages.create()

Aesthetic builder
  -> HTTP POST /verses/internal/aesthetics/name
     -> aestheticNamingService.js
        -> translation/core/modelProvider.mjs
           -> Anthropic Messages

Resident Observer (boot + interval or external trigger)
  -> observerService.analyzeConfirmedAnomaly()
     -> intelligenceAdapter.analyzeInfrastructure()
        -> controlPlaneArch/intelligence.js tier/env resolution
        -> translation/core/modelProvider.mjs
           -> Anthropic Messages

Health/control plane
  -> telemetryCollector.isModelProviderConfigured()
     -> checks ANTHROPIC_API_KEY only
```

The apparent provider layering is therefore:

```text
consumer-specific input and schema
        ↓
generateStructured() compatibility seam
        ↓  (Anthropic client + Anthropic content blocks + Claude model checks)
Anthropic Messages API
```

**CONFIRMED:** exactly three active runtime modules directly consume `generateStructured`: `planner.mjs`, `aestheticNamingService.js`, and `observerArch/intelligenceAdapter.js`. **CONFIRMED:** health additionally consumes the seam's Anthropic-only configured predicate. **NOT FOUND:** another production external LLM SDK/client, direct OpenAI invocation, or model call in moderation.

## Active Workload Inventory

| Workload | Entry and gates | Current provider/model routing | Requirements | Fanout/fallback/frequency | Persistence and response |
|---|---|---|---|---|---|
| Self-Verse generation | `POST /verses/generate`; auth, 10/user/hour rate limit, multipart bounds, provider configured, slug, identity moderation, reroll discard (`translationRoutes.js:270-364`) | Anthropic; recipe/structure/framing env overrides with `TRANSLATION_MODEL`/default fallback (`modelProvider.mjs:85-151`) | Text; strict JSON; low/high effort; ceilings 2k/4k/16k; non-streaming; no tools | 4 normal / 3 hint; max 7 / 6; clarify/out-of-scope 1; no transport retry; one section-validation retry | Plan resolves/creates Verse and applies visuals; in-memory telemetry not persisted; 201 response omits telemetry (`translationRoutes.js:404-518`) |
| Aesthetic Naming | Authenticated internal bearer endpoint; 30/min; image URL validation; builder only calls eligible clusters | Anthropic; `AESTHETIC_NAMING_MODEL`, else `TRANSLATION_MODEL`, else Claude Haiku default (`modelProvider.mjs:111-151`) | Text + image URL; strict JSON; low effort; 400 max; non-streaming; no tools | One call/eligible cluster, sequential in builder; any error/bad name→null fallback; source comment says weekly but checked-in scheduler not found | Only cleaned title/subtitle/tags returned; usage/model/wall discarded; endpoint may return 204 fallback |
| Observer interpretation | Newly confirmed anomaly after deterministic escalation gate; no Admin browser trigger (`observerService.js:67-107`) | `RORA_INTELLIGENCE_PROVIDER` default `anthropic`; tier-specific model env; adapter rejects non-Anthropic (`intelligence.js:65-123`; `intelligenceAdapter.js:14-21`) | Text; structured JSON; effort low/high/max; ceilings 1.5k/3k/5k; non-streaming; no tools | Sequential escalation, depth ≤2; default per-sweep caps fast=2, reasoning=1, critical=1; no tier substitution | Writes `platform_analyses` then reports/recommendations; successful usage only; unavailable/failure usage null |
| Canonical-gap proposal tool | Manual `scripts/proposeCanonicalGaps.mjs` direct service import | Same naming/Anthropic seam | Same as Aesthetic Naming | Sequential, target default found as 60; manual | Local/tool output plus reads; not a scheduled production proof |
| Local image embeddings | Node media-feature service→Python `open_clip_torch` worker | Local model, not Anthropic/OpenAI | Image/vector, no generative structured output | Background job queue with leases/retries | Feature rows/job status; explicitly excluded from provider-token workload count |

**Admin-triggered intelligence:** **NOT FOUND.** Admin reads Observer analyses/reports/recommendations and can review recommendations; it does not initiate model calls. **Moderation model calls through this seam:** **NOT FOUND.** **Background provider call:** Observer is automatic; Aesthetic Naming is reachable by its separate builder and manual tool, but its deployed schedule/cadence is **UNKNOWN**.

## Self-Verse Full Call Graph

```text
POST /verses/generate
  auth -> rate-limit -> parse/validate description
  -> provider configured? -> slug free? -> identity moderation?
  -> if reroll: discard old Verse (non-blocking failure), before model spend
  -> generatePlan(description, optional recipeHint)
       if no hint:
         [0] RECIPE, low, 2,000
             ├─ clarify / out_of_scope / unresolved -> stop (1 paid call)
             └─ adapter resolved; authoritative recipe_id now known
       if hint: adapter is known with no classification call
       [A] STRUCTURE, low, 4,000 ─┐
                                  ├─ Promise.all by default
       [B] FRAMING, high, 16,000 ─┘
       [C] OVERRIDES, low, 4,000, after valid preset exists
       -> validate assembled plan
          ├─ pass -> resolvePlan -> create/apply visuals -> 201
          └─ fail, one retry pass:
               structure failure -> [A2] structure.retry
                                    -> [C2] fresh override call when preset valid
               else override failure -> [C2] overrides.retry
               content failure -> [B2] content.retry (can coexist with either branch)
               -> validate once more -> success or 422
```

Authoritative implementation: `planner.mjs:616-683,686-870`. Route/lifecycle: `translationRoutes.js:289-375,404-518`.

Context available today at the provider boundary:

| Coordinate | Available at route/workload? | Passed to seam / retained? |
|---|---|---|
| HTTP request ID | Yes, `server.js:77-91`; inbound `x-request-id` is accepted or UUID generated | No; planner/provider do not receive it |
| Actor/user ID | Yes, `translationRoutes.js:280,316-325` | No |
| Final recipe ID | After hint resolution or classification at `planner.mjs:671-683` | Planner telemetry only; not seam context |
| Recipe candidate/outcome | Classification response at `planner.mjs:631-678` | Partial in planner telemetry; not durable |
| Existing/replaced Verse ID | Route at `translationRoutes.js:294-349` | No |
| Newly created Verse ID | Only after resolver success | Never backfilled to provider-call records because none exist |
| Call kind | Yes | Passed; override and structure share `structure`, so it is insufficient as an attempt-role identifier |
| Attempt number | Planner knows validation pass and labels retry calls | Not passed; no call ID |
| Provider/model | Provider is implicitly Anthropic; model resolved | Model returned; provider omitted from seam return |
| Start/end | Only `Date.now()` start and derived wall time | No timestamps; wall time only on successful parse |
| Usage/cache | Provider response exposes it | Three fields returned only after successful parse |
| Finish/stop reason | Anthropic response has it | Refusal/truncation converted to errors; normal reason discarded |
| Provider request/response ID | SDK exposes message id and `_request_id` | Discarded |
| Error class/retryability | Normalized error code/retryable | Caller sees it; no durable attempt row |

**CONFIRMED:** an independently generated `intelligence_run_id` can be introduced at the HTTP/job/anomaly boundary and passed as optional invocation context through parallel/retry calls without changing the public Self-Verse response. Do not use the inbound request ID as the primary economic identity because the client may supply it and multiple jobs have no HTTP request. Preserve it only as secondary correlation.

Recipe attribution rule supported by current timing:

- A supplied valid hint makes the recipe authoritative before any call.
- Without a hint, the authoritative `recipe_id` is known only after `adapterFor(call0.parsed?.recipeId)` succeeds (`planner.mjs:671-683`).
- Earlier classification-call cost can be backfilled onto the resolved recipe when the run succeeds or proceeds. Clarify/out-of-scope/unresolved calls should remain recipe-null and retain only a bounded outcome/candidate field; attributing them to an unaccepted recipe would be false.

## Paid-Call / Retry / Reroll Economics

| Path | No recipe hint | Valid recipe hint | Notes |
|---|---:|---:|---|
| Cheap-gate rejection | 0 | 0 | Provider/slug/moderation failures occur before spend |
| Clarify/out-of-scope/unresolved | 1 | N/A | Classification response causes early exit |
| Normal success | 4 | 3 | Recipe + structure + framing + overrides |
| Initial preset unknown, override skipped | 3 | 2 | May lead to shape retry; count depends on validator outcome |
| Max validation path | 7 | 6 | Initial 4/3 + structure retry + regenerated override + simultaneous content retry |
| Provider transport/refusal/truncation/malformed | Calls already attempted | Calls already attempted | No automatic provider retry in seam |

The seven-call maximum is mechanically reachable because `failedShape` and `failedContent` are independent; a shape failure runs structure retry and `runOverrideCall`, then the separate content branch can also retry (`planner.mjs:803-851`). Override-only and shape branches are mutually exclusive because of `else if`.

Parallel loss mode: initial structure and framing use `Promise.all` (`planner.mjs:710-729`). Both provider operations continue once submitted. If one succeeds and its sibling rejects, the aggregate rejects before either successful result is appended to planner telemetry. That paid success has no log, no usage record, and no durable correlation.

Reroll truth:

- The old Verse is discarded after cheap gates but before model spend; discard failure is logged and generation continues (`translationRoutes.js:333-349`).
- A discarded/archived Verse retains its unique slug (`verseModel.js:3298-3310`), so repeated rerolls require new slugs.
- The lifecycle audit metadata is only `origin` plus a bounded text `detail` such as `replaced by <slug>`; the route does not pass `traceId` (`verseLifecycleService.js:339-366`).
- The owner-audit writer is intentionally non-throwing (`ownerAuditService.js:113-196`). A failed audit write does not block reroll.
- The future Verse ID is not known when the old Verse is discarded. If generation later fails, “replaced by slug” has no guaranteed counterpart. Repeated chains cannot be reconstructed reliably as structured relationships.

A run/call ledger should therefore be capable of opening a run with nullable `replaces_verse_id`, recording every attempt, and backfilling `verse_id` only after creation. Whether those coordinates are physical foreign keys is an Opus decision; existing lifecycle history often intentionally survives missing/terminal product entities.

## Current Provider Seam Contract

Exact signature (`modelProvider.mjs:174-195`):

```js
generateStructured({
  systemPrompt,
  userPrompt,
  schema,
  effort = "high",
  maxTokens = 16000,
  callKind = null,
  model = null,
  userContent = null,
})
```

Selection and request behavior:

- `model` override wins; otherwise `callKind` selects an env override; otherwise `TRANSLATION_MODEL`; otherwise a default (`modelProvider.mjs:85-151,195`).
- A cached Anthropic client is created from `ANTHROPIC_API_KEY` (`:65-82`).
- Request is `client.messages.create({model,max_tokens,system,messages,output_config})`; `effort` is omitted for model names matching `/haiku/i`; JSON schema uses Anthropic `output_config.format` (`:199-209`).
- There is no explicit timeout, abort signal, streaming, tools/functions, provider selection, storage flag, metadata, correlation, idempotency, service tier, or retry.

Successful return (`modelProvider.mjs:251-275`):

```js
{
  raw,
  parsed,
  model,
  wallMs,
  usage: { inputTokens, outputTokens, cacheReadTokens }
}
```

Errors (`modelProvider.mjs:36-55,210-260`):

| Code | Trigger | Retryable today | Evidence retained |
|---|---|---:|---|
| `model_provider_not_configured` | no Anthropic key or auth failure | No | sanitized cause only/null |
| `model_output_refused` | Anthropic stop reason `refusal` | No | bounded stop category; usage lost |
| `model_output_truncated` | stop reason `max_tokens` | Yes | usage/model/request IDs lost |
| `model_output_not_json` | JSON parse failure | Yes | raw and usage lost |
| `model_provider_unavailable` | all other SDK/network/API failures | Yes | numeric status only |
| `model_provider_rate_limited` | Anthropic rate-limit class | Yes | no retry-after/request ID/usage |

“Retryable” is descriptive; no seam/route retry is implemented for transport errors. Planner retries only schema-valid-but-business-invalid sections.

Installed Anthropic SDK evidence (`backend-logic/node_modules/@anthropic-ai/sdk/resources/messages/messages.d.ts:657-768,1619-1660`) shows the response can expose message ID/model/stop reason; ordinary input/output tokens; cache-creation/read tokens; cache-creation TTL detail; inference geography; output thinking-token detail; server-tool use; and service tier. The SDK also exposes an HTTP `_request_id` on parsed response objects. Current normalization keeps only three token fields.

## Anthropic Coupling Inventory

Two useful counts must not be conflated:

- **6 provider-literal/provider-shaped active runtime files:** `modelProvider.mjs`, `planner.mjs` (Anthropic schema constraints/history), `aestheticNamingService.js`, `observerArch/intelligenceAdapter.js`, `controlPlaneArch/intelligence.js`, and `controlPlaneArch/systemRegistry.js`.
- **7 behaviorally coupled active runtime files:** the above plus `observerArch/collectors/telemetryCollector.js`, which imports the Anthropic-key predicate without containing a provider literal at the decision point.

| File/symbol | Coupling | Required normalization boundary |
|---|---|---|
| `modelProvider.mjs` imports `@anthropic-ai/sdk` | Client/errors/request/response all Anthropic | Anthropic adapter only |
| `isModelProviderConfigured` | Tests `ANTHROPIC_API_KEY` only | Provider registry/adapter configured state |
| `modelSupportsEffort` | Claude family inferred from `/haiku/i` | Model capability registry |
| `generateStructured.userContent` | Pass-through Anthropic content block array | Provider-neutral ordered text/image input parts |
| `output_config.format` | Anthropic structured-output request | Adapter mapping |
| `stop_reason` handling | Anthropic refusal/truncation values | Normalized finish/error taxonomy |
| `aestheticNamingService` | Constructs `{type:"image",source:{type:"url",url}}` | Consumer emits neutral image URL part |
| `intelligenceAdapter` | Literal non-Anthropic refusal | Workload router + provider adapter selection |
| `controlPlaneArch/intelligence.js` | Provider default and tier env family | Policy layer may retain logical tiers but not adapter constraint |
| `systemRegistry.js` | Display says “Anthropic (model provider)” | Dynamic provider/workload health view |
| `telemetryCollector.js` | Config health equals Anthropic key + tier models | Provider/model/capability/workload health fold |

Direct `ANTHROPIC_API_KEY` reads: **2 code references in 1 runtime file**, representing **1 distinct env key** (`modelProvider.mjs:65-67,80`). The credential predicate affects all three workload families and health.

Repository-wide false positives classified during search include “Claude repair” prose/path names, ordinary uses of “provider” for non-AI dependencies, and `supabase/config.toml`'s local Supabase Studio AI `OPENAI_API_KEY`. None is a Rora backend OpenAI runtime path.

## Provider Capability Requirements

Minimum vocabulary required now:

| Capability/field | Translation | Naming | Observer | Why core must know |
|---|---:|---:|---:|---|
| Structured JSON output | Required | Required | Required | All callers parse an object and validate again |
| Strict schema support | Required | Required | Required after schema repair/transform | Provider subsets differ |
| Text/system instructions | Required | Required | Required | All calls use both |
| Ordered multimodal image URL input | No | Required | No | Naming currently leaks Anthropic blocks |
| Reasoning/effort levels | low/high | low | low/high/max | Not every model accepts same controls/levels |
| Per-call max output | 2k/4k/16k | 400 | 1.5k/3k/5k | Capability validation must refuse unsupported policy |
| Usage normalization | Required | Required | Required | Economics target |
| Refusal and incomplete normalization | Required | Required | Required | Providers encode them differently |
| Timeout/abort | Operationally required, currently absent | Existing caller has 12s HTTP timeout only | Scheduler must not hang | Core-owned bounded request behavior |
| `store/no-store` | OpenAI-required privacy control | OpenAI-required | OpenAI-required | Explicit `store:false` avoids default response storage |
| Metadata/correlation | Required for ledger | Required | Required | Run/call/provider IDs and safety identifier |

Registry fields strongly evidenced now: `structuredOutput`, `vision`, supported `reasoningEffort` values, `maxOutputTokens`, cached-input accounting dimensions, normalized refusal/incomplete semantics, and storage control. `streaming` and `toolCalling` should be representable as false/unsupported capability facts because provider models have those dimensions, but no current workload requires them. Automatic web search, audio, files, batch mode, fine-tuning, and tool execution are **speculative with no current consumer evidence**.

Capability validation should happen after route resolution and before a paid call. The registry must not infer capability from substrings such as `/haiku/i`; it should resolve a checked-in/provider-sourced model entry. A route that selects OpenAI for Naming must require `vision + structuredOutput`; text-only health must not make that route “healthy.”

Provider-specific constructs should disappear at these edges:

```text
consumer
  emits: instructions + [{kind:text}, {kind:image_url}] + schema + reasoning intent
       ↓
normalized invocation / capability preflight
       ↓
adapter
  Anthropic: system/messages/output_config/stop_reason/usage
  OpenAI:    instructions/input/input_image/text.format/incomplete/refusal/usage
       ↓
normalized result/error/call accounting
```

## Configuration and Routing Truth

Current intelligence-related environment variables:

| Name | Default | Consumer | Operative truth / leakage risk |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | none | `modelProvider` | Operative credential and global configured predicate; makes all workloads Anthropic-dependent |
| `TRANSLATION_MODEL` | code default `claude-opus-5` | provider seam | Operative translation fallback and also Naming fallback; provider/model family leaks |
| `TRANSLATION_MODEL_RECIPE` | translation fallback | recipe calls | Operative model override; provider fixed |
| `TRANSLATION_MODEL_STRUCTURE` | translation fallback | structure and override calls | Operative; cannot distinguish override call role |
| `TRANSLATION_MODEL_FRAMING` | translation fallback | framing calls | Operative |
| `AESTHETIC_NAMING_MODEL` | `TRANSLATION_MODEL`, then Claude Haiku default | naming | Operative; model identifier implies provider |
| `AESTHETIC_NAMING_TOKEN` | none | internal naming route | Operative endpoint auth, not provider auth |
| `RORA_INTELLIGENCE_PROVIDER` | `anthropic` | Observer tier resolution/adapter | Operative only as “Anthropic or unavailable”; not shared routing |
| `RORA_INTELLIGENCE_MODEL_FAST` | none | Observer | Required for tier to be configured |
| `RORA_INTELLIGENCE_MODEL_REASONING` | none | Observer | Required; no lower-tier substitution |
| `RORA_INTELLIGENCE_MODEL_CRITICAL` | none | Observer | Required; no lower-tier substitution |
| `RORA_OBSERVER_MAX_*_CALLS_PER_SWEEP` | 2/1/1 | Observer | Spend guard by logical tier (`observerArch/config.js:21-25`) |
| `RORA_OBSERVER_MAX_ESCALATION_DEPTH` | 2 | Observer | Limits escalation chain |
| `RORA_OBSERVER_ANALYSIS_CONCURRENCY` | 1 | config only | **Audit mismatch:** configured but analysis loop is sequential and does not use it |
| `NAME_API_URL`, `NAME_API_TOKEN`, `NAME_API_TIMEOUT_MS` | URL/token absent; 12s timeout | `aestheticBuilder` | Operative client-to-backend configuration; no provider key in builder |

Local ignored configuration was inspected by key-name presence only. Current `backend-logic/.env` contains an Anthropic credential and the Observer provider/tier configuration; it does not contain an OpenAI credential or translation/naming model overrides. Ignored backup files also contain an Anthropic credential. Values were not printed or changed. Deployment parity is **UNKNOWN**.

Authority comparison:

- **Verse Config Core:** canonicalizes and revisions a specific Verse's configuration/projection. It selects canonical/translated/pinned/predefined configuration lanes. It is the wrong semantic owner for platform-wide provider/model/pricing policy.
- **`system_settings`:** simple DB-first JSONB setting with fallback is useful for low-complexity runtime toggles, but has no inherent policy version/effective interval/history suitable for reproducible routing or prices.
- **Support catalog overlay:** checked-in catalog plus durable overlay and safe default demonstrates static identity/capability truth plus runtime operations.
- **Automation policy:** versioned policy, effective time, simulation, arm/halt, root/high-blast gating, and durable run/audit behavior is the closest Rora-native precedent for provider routing that can alter cost and availability.
- **System registry:** good descriptive registry and dependency graph, not a writable routing authority.

No usable scoped routing is present. Observer's one global provider field is isolated from Translation/Naming and cannot route to its stated non-Anthropic value. The cleanest evidence-backed pattern is a sibling Intelligence Core with checked-in provider/model/capability identities and DB-backed versioned policy, plus environment bootstrap/emergency rollback. Whether the exact precedence is global default→workload override→call-kind/model override is an Opus decision, but those scopes match current workload/call-kind facts.

## Aesthetic Naming Compatibility

**CONFIRMED current path:** `aestheticBuilder/discoverEmergentSeeds.js:610-650,1122` sends an authenticated HTTP request for each eligible cluster; the backend endpoint calls `nameEmergentAesthetic`; the service assembles bounded neighbor/caption context, an image content block, strict schema, low effort, and 400-token ceiling (`aestheticNamingService.js:143-215`). It performs no retry. All failures return `null`, preserving discovery and invoking the builder's existing placeholder fallback.

OpenAI feasibility:

- The `title/subtitle/tags` object marks every property required and disallows additional properties (`aestheticNamingService.js:46-88`). Its `minItems:1` is within the documented OpenAI structured-output subset. Exact target-model validation remains required.
- The image mapping is not portable. Anthropic consumes `{type:"image",source:{type:"url",url}}`; OpenAI Responses documents `{type:"input_image",image_url}` within an input content array. The consumer should emit a neutral `image_url` part and the adapter should map it.
- A URL's accessibility, redirects, media type, size, and expiration are runtime risks. The present code only checks `http(s)` syntax (`:149-150`); no prefetch/content validation exists.
- The current function discards `model`, `usage`, `wallMs`, finish state, and provider IDs by destructuring only `{parsed}` (`:176-194`). Central accounting is therefore mandatory if Naming economics matter.
- The builder endpoint has its own 12-second HTTP timeout. The provider seam itself has none. A core timeout must fit inside or deliberately redefine that outer budget.
- Provider failure, invalid title, neighbor collision, and empty result intentionally converge to fallback. Preserve this business contract during adapter migration; accounting/health may distinguish causes internally.

## Observability Intelligence Compatibility

**CONFIRMED current path:** only newly confirmed anomalies enter `analyzeConfirmedAnomaly`; deterministic severity mapping chooses the first tier; the loop is sequential, respects per-tier call caps and depth ≤2, and escalates only when a completed output asks for it (`observerService.js:67-107`; `controlPlaneArch/intelligence.js:150-160`). The in-process scheduler starts by default after 15 seconds and repeats every five minutes unless disabled; overlapping sweeps are skipped (`observerScheduler.js:54-125`). Thus provider calls can occur automatically without a user request.

**CONFIRMED OpenAI blocker:** `ANALYSIS_SCHEMA` has ten properties but requires only `summary`, `classification`, `severity`, and `confidence` (`controlPlaneArch/intelligence.js:163-180`). OpenAI strict Structured Outputs requires every object property to be listed as required. Optional semantic fields must become required-and-nullable, or a provider-neutral canonical schema must be transformed without weakening `parseIntelligenceOutput`. This is a code/schema change, not configuration.

The Observer adapter:

- refuses non-Anthropic configured providers without a call (`intelligenceAdapter.js:14-21`);
- passes a model override but no `callKind`, so its model comes from Observer tier config while its provider remains the shared Anthropic client;
- reports successful usage only; every caught error returns `usage:null` even when a response was received (`:22-59`);
- maps only `intelligence_output_executable` to `refused`; provider refusal becomes generic `failed` because the provider error code is not separately mapped;
- never falls back to a cheaper/different tier, which is an intentional truth contract (`controlPlaneArch/intelligence.js:57-118`).

**High-risk accounting defect:** provider invocation precedes `recordAnalysis`. `recordAnalysis` performs `upsert(... ignoreDuplicates:true)` on `(input_fingerprint,tier)` and, if no row is returned, reads and returns the old row as cached (`observerService.js:43-64`; `observerArch/model.js:156-163`). A duplicate analysis therefore pays first, then can hide the new attempt/usage behind the cached artifact. Deduplication must occur before invocation or be separated from an append-only call ledger; artifact caching cannot serve as billing evidence.

`maxConcurrentAnalyses` exists in `observerArch/config.js:19`, but the checked loop awaits each analysis and never consumes the setting. Mark this **CONFIRMED audit mismatch**, not available concurrency.

## Usage Telemetry Lifecycle

```text
Anthropic response
  message.id / _request_id / model / stop_reason / service_tier
  input + output + cache-create + cache-read + thinking details
        ↓ current modelProvider normalization
  model + wallMs + inputTokens + outputTokens + cacheReadTokens
        ├─ Self-Verse planner telemetry.calls[]
        │    └─ success log keeps model + validation attempts only -> all usage discarded
        ├─ Aesthetic Naming destructures parsed only -> all usage discarded
        └─ Observer adapter
             ├─ success -> platform_analyses.usage JSONB
             └─ any failure -> usage:null

Parallel sibling success, refusal, truncation, malformed JSON,
and duplicate Observer invocation -> response usage can be lost entirely.
```

Per-workload lifecycle:

- **Self-Verse:** `modelProvider` creates usage; `planner` appends `{call,usage,wallMs,model}` (`planner.mjs:616,629-630,724-727,758-766,811-851`). Route success logs model and validation-attempt count but neither `telemetry.calls` nor total usage (`translationRoutes.js:482-499`). Response omits telemetry (`:501-518`). Validation failure logs sufficiency/error codes only (`:376-401`). Provider errors log only normalized code (`:366-372`). **Durable paid-call coverage: zero.**
- **Aesthetic Naming:** the provider returns telemetry, but service reads only `{parsed}` (`aestheticNamingService.js:176-194`). **Durable paid-call coverage: zero.**
- **Observer:** success result keeps seam usage and `persistAnalysis` writes it to `platform_analyses.usage` (`intelligenceAdapter.js:37-47`; `observerService.js:43-63`). All caught failures force `usage:null` (`intelligenceAdapter.js:48-59`). Duplicate upsert can substitute an old cached row after a new call. **Durable coverage: successful, newly inserted analysis artifacts only—not every attempt.**

Failure-specific telemetry:

| Event | Provider may have returned usage? | Current preservation |
|---|---:|---|
| Success + parse success | Yes | Three normalized fields; only Observer may persist |
| Rate/auth/network error before response | Usually no; provider-dependent | No usage/request ID/timing result; only normalized error |
| Client timeout after provider processed request | Possibly; unknowable without later provider records | No explicit timeout or reconciliation |
| Provider refusal | Yes for a response-shaped refusal | Seam throws before return; usage lost |
| Max-token truncation | Yes | Seam throws before return; usage lost |
| Malformed JSON | Yes | Seam throws after response; raw/usage/IDs lost |
| Business/schema validation retry | First call usage known in planner | In-memory only; retry creates another paid call |
| Parallel sibling rejects | Successful sibling usage known to its promise, but aggregate rejects | Never appended; lost |
| Observer duplicate fingerprint | Yes | New attempt can be replaced by cached artifact row |

**CONFIRMED:** the central invocation layer is the only boundary that sees the provider request start, a response before parsing, and transport/normalized failures for all consumers. Usage persistence should be initiated there, with consumer-provided run context, rather than reimplemented in three callers.

## Durable Accounting Options

Evaluated options:

| Option | Fit | Evidence-backed problem |
|---|---|---|
| Extend `platform_analyses` | Poor | It represents interpreted anomaly artifacts, is Observer-only, deduplicates fingerprints, and stores one analysis—not every attempt |
| Extend `platform_observations` | Poor | Health evidence samples with source/dedupe/30-day lifecycle, not financial events |
| Extend `platform_process_runs` | Poor | Explicitly says process outcome is separate from individual job outcomes (`2026-08-30_closure_observation_sources.sql:18-31`) |
| Use `verse_operational_events` | Poor | Requires Verse/recipe-instance scope and excludes pre-creation, Naming, and Observer calls (`2026-08-19...sql:20-52`) |
| Add metrics only to rollups | Poor as source | Aggregates cannot reconstruct retries, provider IDs, routing decisions, or historical repricing |
| Dedicated parent/child ledger | Strong | Logical run and physical call/attempt have different lifecycle/cardinality; applies uniformly to all three workloads |

Conceptual compatibility—not a migration proposal:

- `intelligence_runs`: one logical user/background outcome; UUID identity; workload; actor/Verse/reroll/recipe coordinates where legitimately available; accepted/result status; opened/completed timestamps; routing-policy revision.
- `intelligence_calls`: one provider attempt; UUID; parent run; call role/kind and attempt; selected provider/model/capabilities; start/end/wall; normalized outcome/finish/error; provider response/request identifiers; complete usage dimensions; pricing revision/rate snapshot/currency/cost status.

Append-only call rows should not be deduplicated by semantic input fingerprint. Idempotency should prevent the same instrumentation write from creating a duplicate row while preserving genuinely repeated provider attempts.

Durability semantics:

- A successful provider call or Verse creation must not become user-visible failure because accounting persistence fails.
- Existing owner-audit and resource-event patterns tolerate evidence-write failure and log it; `platform_process_runs` separates work failure from evidence failure. These support a non-fatal application contract.
- However, “record every paid attempt” cannot be guaranteed if the same primary database is down and the product result proceeds. An in-memory fire-and-forget promise improves latency but not durability. A same-DB outbox also cannot be written while that DB is down. Independent queue/spool/provider reconciliation would improve guarantees but is **NOT FOUND** as a generic facility in this repo.
- Therefore Opus must choose an explicit guarantee: best-effort non-blocking central writes with a visible accounting-gap health state, or an independently durable delivery mechanism. Do not silently claim exactly-once economics.

## Existing Observability Ledger Audit

Seventeen relevant table families were examined through checked-in DDL and their active models/services:

| Table/family | Purpose and lifecycle | Correlation/Admin | Economics fit |
|---|---|---|---|
| `platform_observations` | Source samples, deduped evidence, 30 days | system/source/sweep/evidence refs; Admin read | No; ephemeral health evidence |
| `platform_observer_runs` | Sweep lifecycle, 90 days | UUID sweep and aggregate intelligence count | No; not per call |
| `platform_observer_state` | Current observer heartbeat/state | singleton observer state | No |
| `platform_anomalies` | Durable anomaly episodes, 365 days | observation/analysis/recommendation refs | No; incident semantics |
| `platform_analyses` | One interpreted artifact per fingerprint+tier, 180 days | anomaly and report coordinates; Admin read | Partial usage today, but dedupe destroys attempt truth |
| `platform_observer_reports` | Change/anomaly/routine reports, 180 days | arrays of evidence/anomaly/analysis IDs | No |
| `platform_recommendations` | Non-executable advisory workflow, 365 days | analysis/anomaly/review actor | No |
| `platform_process_runs` | Bounded out-of-band process episode, 30 days | composite process/run key | No; explicitly not job/call detail |
| `platform_client_errors` | Folded bounded frontend errors, 30 days | fingerprint/release/surface | No; aggregation pattern only |
| `platform_heartbeats` | Fixed-slot liveness evidence, 400-day convention | service/release slots | No |
| `platform_probe_observations` | Fixed-slot dependency probes | probe/target/slot | No |
| `verse_operational_events` | Verse+recipe-instance raw operations, 90 days | optional actor/correlation; Admin analytics | No; mandatory Verse scope excludes many calls |
| `verse_operational_rollups` | Current/hour/day Verse aggregates, 400/1095 days | Verse+recipe/bucket | Useful aggregate pattern, not call source of truth |
| `self_verse_target_feature_jobs` | Media-feature queue with lease/backoff/dead-letter | job/Verse/target/attempt | Mechanism precedent only; wrong semantics |
| `verse_owner_audit_events` | Owner-visible lifecycle/action audit | Verse/actor/trace | No; non-fatal and content-oriented |
| `privileged_ops_runs` | High-blast privileged execution lifecycle | actor/intent/policy/effect | No; provider calls are not privileged operations |
| `privilege_audit_log` | Security/privileged actor audit | actor/action/target | No; economics would pollute security audit |

The Observer migration itself labels its plane high-impact and retains checked-in DDL for incident reconstruction (`2026-08-29_phase3_observer_plane.sql:1-10`). It enables RLS and revokes browser roles; Admin reads through backend capability gates (`:198-215`). Those are good conventions to reuse.

Verdict: **DEDICATED_INTELLIGENCE_LEDGER_JUSTIFIED.** Existing tables can consume/aggregate the new facts, but none is semantically or durably sufficient as the canonical per-attempt ledger.

## Cost / Pricing Architecture Evidence

**NOT FOUND:** provider pricing catalog, model-price registry, currency helper, money/decimal convention, token-cost calculator, billing ledger, or intelligence-usage ledger in active source/DDL. Searches for pricing, billing, currency, rate snapshots, token fields, cached input, and cost found only comments/unrelated operational “cost” language plus the three seam usage fields.

**CONFIRMED:** the database uses `numeric` for confidence/weights/similarities in unrelated domains, but that does not establish a money scale or currency convention. A price type/scale must be chosen explicitly and verified against Supabase/Postgres client serialization.

Historical reproducibility requires both identities and snapshots:

- A time-versioned catalog/revision supplies governance, effective intervals, and explainability.
- A call record should also snapshot the applicable unit rates/currency and calculated amount or immutable pricing inputs. A revision reference alone becomes fragile if a catalog row is corrected/deleted; snapshots alone make policy management and audits harder.
- Record `pricing_status` (`priced`, `unknown_model`, `usage_incomplete`, etc.) rather than coercing unknown cost to zero.
- Never recalculate historic displayed spend only from today's catalog.

Provider usage does not map uniformly to two token counters:

- Installed Anthropic types distinguish ordinary input/output, cache creation, cache read, cache-creation TTL detail, thinking output details, and service tier (`messages.d.ts:1619-1660`). Anthropic's official pricing documentation says cache writes/reads and long-context conditions can carry distinct rates.
- OpenAI Responses exposes input/output totals and detail objects including cached input; `max_output_tokens` includes visible output and reasoning tokens. Prompt-cache reads/writes and service tier can price differently.
- Image inputs are provider/model-tokenized rather than a stable “one image” unit. Preserve provider-reported billable dimensions and raw bounded numeric usage facts, not images/URLs.

Current-price shopping was intentionally not performed. Exact target models, price dimensions, and effective dates remain **UNKNOWN** until rollout planning.

## Admin Panel Architecture

Current Admin data path:

```text
service-only Supabase tables
  -> observer/control-plane model + service
  -> /admin/control-plane/* router
       assertCan(actor, "view_control_plane")
  -> Admin API client (cookie credentials + CSRF conventions)
  -> ObservabilityScreen
       loading / error / empty / refresh
       cards + rows/tables + StatusBadge + JsonBlock
```

Relevant reusable inventory:

- Backend control-plane router: **42 routes total**. **11 directly relevant observability endpoints**: systems list/detail, health, observations, observer, anomalies list/detail, analyses, reports, recommendations, and recommendation review (`controlPlaneRouter.js:149-285`). Ten are reads; one is a review mutation.
- Frontend: **10 routed observability views** in `App.jsx:97-106`; one `ObservabilityScreen` with **8 navigation view labels** (`ObservabilityScreen.jsx:9-18,254+`).
- Reusable presentation: status badge, JSON block, cards, rows/tables, manual Refresh, and explicit loading/error/empty states in `ObservabilityScreen.jsx`.
- Reusable transport/auth: Portal context API client with credential/CSRF behavior, `AccessGate`, and backend `assertCan` enforcement.
- **NOT FOUND:** chart dependency, economics chart primitive, time-range picker, observability auto-polling, model/provider/routing/pricing controls, or intelligence aggregate endpoint. A shell session-countdown interval is not data polling.

Metric computation placement:

| Metric class | Likely source/placement | Reason |
|---|---|---|
| Current route/provider/model distribution and recent errors | Bounded service query may suffice initially | Low-cardinality groupings, recent window |
| Total spend and spend by workload/provider/model/recipe over time | DB aggregate/RPC/view over call ledger; service shapes response | Avoid shipping unbounded raw rows |
| p50/p95 latency/cost and calls per accepted Verse | DB percentile/group aggregate; service enforces three-state response | Postgres is the authoritative aggregation engine |
| Reroll rate/cost | Join/aggregate run outcomes and replacement coordinates | Requires parent run semantics, not just call rows |
| Failed paid attempts/refusal/truncation rates | Call outcome aggregate | Failure rows must retain usage/status |
| Provider/capability health/routing truth | Health service joins registry/policy/recent call evidence | Configuration alone is insufficient |

The service layer should retain Rora's explicit `ok/unavailable/not_applicable` or equivalent state instead of returning empty/zero when source data or pricing is incomplete. Admin analytics failure must not affect product traffic.

## Root/Admin Authorization

**CONFIRMED:** `view_control_plane` requires `admin` (`privilegePolicyGate.js:150`), and the numeric/ordered tier enforcement lets root satisfy admin actions. Frontend `AccessGate` is user experience only; backend `assertCan` at `controlPlaneRouter.js:94-111` is the security boundary.

Desired read split is compatible:

- Root + Admin: a new read action such as `view_intelligence_economics` may be admin-tier, or existing `view_control_plane` may gate it if its scope is accepted.
- Root only: provider enable/disable, routing/model policy, and price-catalog mutations should receive distinct root actions. Reusing one broad setting action would weaken audit meaning.

High-blast mutation patterns already require typed confirmation/execution intent/step-up for selected action sets, write `privileged_ops_runs`, and append security audit entries (`privilegePolicyGate.js:102,200-220`; privilege router policy routes around `:1911-1980`). Opus must decide the exact safeguards per mutation, but provider disable/global route/pricing activation can change production availability or financial truth and should be treated as high-blast. The Observer's model output remains non-executable and must never gain these authorities.

## Health / Control-Plane Truth

Current truth levels:

| State | Definition needed | Current repo behavior |
|---|---|---|
| Configured | Required credential/model/policy values are present and parseable | Only Anthropic key plus Observer tier model presence |
| Routed | Effective scoped policy currently selects provider/model for a workload/call kind | **NOT FOUND** across workloads |
| Reachable | A bounded recent request reached/authenticated with provider | Not directly represented |
| Healthy | Recent representative calls meet outcome/latency expectations | Not distinctly represented |
| Capability healthy | Selected provider/model succeeds for required text/vision/schema/reasoning shape | **NOT FOUND** |

`telemetryCollector.js:63-83` computes provider health from `isModelProviderConfigured()` and every Observer tier being configured. It labels this configuration observation healthy/degraded/unavailable and attaches a detail claiming reachability is updated by actual analysis calls, but no fold of analysis outcomes into this observation was found. It reports configuration, not reachability.

`systemRegistry.js:676-687` hardcodes “Anthropic (model provider)” and describes the provider behind translation, naming, and intelligence as configuration-driven. After split routing, one provider-level label cannot truthfully describe three workloads. `describeIntelligenceContract()` still returns `phase2Status: "contract only — no intelligence call is made anywhere in this phase"` even though the Phase 3 adapter is active (`controlPlaneArch/intelligence.js:280-310`). Admin contracts/status can therefore already show stale truth.

Required health dimensions after a split:

```text
provider credential/configured
  + model registered/capabilities known
  + effective workload route
  + recent transport/auth reachability
  + recent representative capability outcome
  = workload route health

Examples:
  OpenAI configured, not routed                 -> configured / idle, not “current”
  OpenAI routed for Naming, vision failing      -> Naming unavailable/degraded
  OpenAI text healthy, strict schema failing    -> route capability unhealthy
  Anthropic healthy for Observer, no translation route -> healthy provider, not current for translation
```

Startup should not require every installed provider key. An adapter is configured independently; only an effective route whose provider is unconfigured should make that workload unavailable. A paid synthetic health call is not justified by repo evidence; recent real call outcomes can establish capability health, while metadata/auth probes require provider-specific confirmation.

## Failure and Durability Matrix

Current behavior is shown; “target” notes only the contract pressure established by the brief.

| Failure/event | User-visible/current outcome | Retry? | Paid? | Usage known/persisted? | Verse created? | Rollback/discard | Health/accounting implication |
|---|---|---:|---:|---|---:|---|---|
| Provider unconfigured | Self-Verse 503 before work; Naming fallback; Observer unavailable row | No | No | No / Observer no-call artifact | No | None | Configured=false, not provider-unhealthy |
| Auth failure | Self-Verse normalized not-configured; Naming fallback; Observer failed | No | Usually no; provider-specific | No | No | Reroll old Verse may already be discarded | Auth/reachability failure; attempted call row needed |
| Rate limit | Self-Verse 503 retryable; Naming fallback; Observer failed | Caller may retry; seam does not | Provider-specific | No | No | Same reroll risk | Retry-after currently lost |
| Network timeout | Generic unavailable; seam has no explicit bound | No internal retry | Possibly provider processed | No | No | Same reroll risk | Indeterminate paid status must not be zero |
| Provider refusal | Self-Verse 400 generation failure; Naming fallback; Observer generic failed | No | Yes/response-shaped | Usage available upstream, discarded | No | Same reroll risk | Refusal should be normalized distinctly |
| Max-token truncation | Self-Verse 503; Naming fallback; Observer failed | Marked retryable, no internal retry | Yes | Discarded | No | Same reroll risk | Finish reason + usage required |
| Malformed JSON | Self-Verse 503; Naming fallback; Observer failed | Marked retryable, no internal retry | Yes | Discarded | No | Same reroll risk | Raw response must remain out of ledger |
| Schema-invalid provider output | Provider may enforce subset; otherwise planner/parser handles | Planner business retry only | Yes | Self-Verse in memory; Observer failure null | No until valid | None | Capability/schema error must be distinguishable |
| Planner validation failure | 422 after one section retry pass | One targeted pass | Yes, multiple | In memory only | No | Rerolled old Verse already discarded | Retry reason and all attempts missing durably |
| Retry succeeds | Normal 201 | Already retried | Yes, 1–3 extra | In memory only | Yes | None | Accepted-plan cost must include failed attempts |
| Retry exhausts | 422 | No more | Yes, up to max | In memory only | No | Old reroll target already discarded | Run outcome rejected; calls remain billable |
| Usage-ledger write fails | No ledger exists; Observer DB write can fail sweep after call | DB/client dependent | Provider call already paid | Lost | Self-Verse unaffected today | None | **Target:** never turn successful product result into failure; expose accounting gap |
| Pricing lookup fails | No current pricing path | N/A | Call still paid | Usage may exist; cost unknown | Independent | None | Persist usage + `unpriced`, never cost=0 |
| Admin analytics fails | Control-plane read error | Manual refresh | No provider effect | Ledger remains if write succeeded | Independent | None | Admin unavailable state only |

Important reroll ordering consequence: the old Verse is discarded before any paid generation. Any subsequent provider/planner/resolver failure can leave the user with no active old Verse and no new Verse. That is existing business behavior, not introduced by the proposed core, but the run ledger should make it visible.

## Security / Privacy / Redaction

Current positive evidence:

- `ModelProviderError` deliberately never retains a raw provider error object because headers can contain keys (`modelProvider.mjs:46-55`). Authentication messages are sanitized (`:219-230`).
- Translation logs IDs, recipe/layout/preset, model, counts and normalized error codes; it does not intentionally log the user description, system prompt, framing content, or usage (`translationRoutes.js:366-399,482-499`). The outer unexpected-error log does include an Error object (`:519-523`), so adapter errors must remain sanitized.
- Naming logs a rejected generated title and bounded neighbor labels, not the image URL or prompt (`aestheticNamingService.js:196-203`).
- Observer context is bounded by tier and excludes private Verse content; its redaction helper removes secret-shaped keys and inline bearer/JWT/database/provider-key material. `containsCredentialMaterial` is diagnostic and can false-positive; it is not a substitute for construction-time minimization.
- Observer tables are service-only; Admin reads through backend sessions/capabilities (`2026-08-29_phase3_observer_plane.sql:198-215`).

Do not put these in the economics ledger:

- user-authored Verse description or prompts/system instructions;
- generated framing/content, raw structured response, refusal prose, or raw errors;
- image bytes, source/image URLs, captions, or neighbor prompt text;
- cookies, auth headers, provider keys, IP/session tokens, execution intents;
- arbitrary metadata blobs.

Bounded allowed candidates: opaque run/call UUIDs, workload/call role/attempt, provider/model, policy/pricing revisions, capability names, timestamps/wall time, normalized outcome/error class/finish reason, provider request/response IDs, numeric usage/rate snapshots/cost, and nullable domain IDs where authorized. Actor/user identity is useful for per-user economics/abuse but is personal data; Opus must choose nullable FK vs pseudonymous subject hash, access, retention, and deletion behavior.

For OpenAI, explicitly send `store:false`: official Responses documentation states response objects are stored by default unless disabled, with application-state retention implications. If `safety_identifier` is used, official guidance says use a stable hashed identifier—not raw email/username. These are adapter-owned security controls.

**CONFIRMED local secret hygiene issue:** ignored `backend-logic/.env` and ignored timestamped backup files contain an Anthropic credential key. No value was printed or changed. Removal/rotation is outside this read-only brief and should be separately authorized. Git ignore reduces commit risk but not plaintext-at-rest exposure.

## DB / Migration Conventions

Observed conventions relevant to a future ledger:

- Platform/event facts usually use `uuid`; Verse entities use `bigint`; fixed-slot facts sometimes use composite keys.
- Timestamps are `timestamptz`; lifecycle tables often include explicit start/end/update and `retain_until`.
- `jsonb` is common for bounded detail/evidence/aggregate shapes, with checks and application allowlists. Core query/group coordinates use typed columns.
- DDL uses explicit checks, targeted indexes, comments explaining semantics, and named retention behavior.
- Operational/security planes enable RLS, revoke `anon`/`authenticated`, and grant narrowly to `service_role`; browsers read through backend Admin APIs.
- Direct PostgREST inserts/upserts are common for ordinary service writes. RPC is used when atomic claims, leases, compare-and-swap, or multi-row invariants require database concurrency control.
- Foreign-key behavior is semantic: `SET NULL` preserves incident history in some planes; cascade/restrict appears where lifecycle ownership requires it. Not every evidence reference is a physical FK.
- Migration names are date-prefixed in `backend-logic/scripts/sql/`. High-impact monitoring DDL is deliberately retained in-repo for reconstruction (`2026-08-29_phase3_observer_plane.sql:1-10`).

Likely coordinates to evaluate—not mandates: user/account, resulting Verse, replaced Verse, recipe/recipe instance, provider/model registry key, routing-policy revision, and pricing revision. Runs may precede the Verse and may outlive account/Verse deletion; nullable IDs or `ON DELETE SET NULL` plus immutable non-PII coordinates may fit better than cascade.

Although AGENTS.md permits direct live SQL for small/medium migrations, an intelligence economics ledger is security/audit/cost critical and high-impact. The repo's own Observer precedent supports a durable checked-in migration. No migration or live DB write was made. Live production schema drift from checked-in DDL is **UNKNOWN**.

## Tests / Live Proof Inventory

Safe verification executed on 2026-09-03:

| Class/file | What it proves | Provider assumption | Result |
|---|---|---|---|
| Contract/provider-mocked `tests/translationPlanner.mjs` | Fanout, telemetry and planner outcomes through injected provider | Neutral mock at planner boundary | 20/20 passed |
| Pure/contract `translationPlanValidator.mjs` | Plan validation/business schema | No provider | 55/55 passed |
| Pure/contract `translationResolverDry.mjs` | Resolver dry behavior | No provider | 27/27 passed |
| Boundary contract `translationCoreIsolation.mjs` | Translation core isolation | No paid provider | 15/15 passed |
| Pure/contract `translationChoiceSpace.mjs` | Choice-space behavior | No provider | 23/23 passed |
| Control-plane contract `controlPlaneCore.contract.mjs` | Tier resolution, capability/security/non-execution contracts | Assumes configured logical tiers, not live SDK | 63/63 passed |
| Contract/provider-mocked `controlPlaneObservability.contract.mjs` | Redaction, routing, Observer adapter, no-call/unavailable behavior | Includes injected provider call; asserts non-Anthropic unavailable | 20/20 passed |
| Route integration `controlPlaneObserverRoutes.test.mjs` | Observer browser/internal route contracts | No provider call; Redis unavailable fallback exercised | 4/4 passed |

Total executed: **227 passed, 0 failed** across 8 files. Several scripts initialize the Supabase client module, but these selected checks did not perform production mutations or provider calls. The route test attempted the configured Redis hostname, failed DNS, and correctly fell back to in-memory rate limiting.

Other relevant classes:

| File/tool | Class | Safe by default? | DB mutation? | Provider spend? |
|---|---|---:|---:|---:|
| `tests/intelligenceTiers.verify.mjs` | Live provider verification, three controlled tier calls | No | No production incident mutation claimed | **Yes** |
| `scripts/runTranslationPlanMatrix.mjs` | Paid planner matrix | No | No | **Yes** |
| `scripts/runTranslationV2Matrix.mjs` | Paid planner/model configuration matrix | No | No | **Yes** |
| `tests/runVariantReachabilityAudit.mjs` | Paid planner-only reachability audit | No | No production DB | **Yes** |
| `scripts/runVariantReachabilityLiveProof.mjs` | Production proof | Requires explicit acknowledgement | **Yes** | **Yes** |
| `scripts/proposeCanonicalGaps.mjs` | DB-read + paid Naming proposal + local report | No | DB reads; local file write | **Yes** |
| `scripts/runTranslationGate.mjs` | Resolver/creation production gate | No | **Yes** | No model call claimed |
| Admin visual specs/helpers | Admin UI/role presentation | Usually mocked network | No | No |
| Privilege contract/route tests | Security/role/intent/audit | Mixed pure/mock/DB-backed | File-dependent | No provider |

No paid/live script was run.

Coverage gaps before a provider split can be called proven:

- Anthropic adapter frozen against a mocked SDK response/error matrix;
- OpenAI adapter request mapping and response/refusal/incomplete/usage matrix;
- shared normalized contract parity across both adapters;
- layered workload/call-kind routing and rollback;
- capability rejection before spend, including Naming vision;
- Observer schema transformation/nullable output behavior;
- multimodal image mapping and URL failure;
- response storage disabled and safe metadata/safety identifier;
- every outcome's usage capture, provider request IDs, parallel sibling loss;
- pricing revision/rate snapshot/calculation precision;
- append-only run/call correlation across retries, rerolls and accepted Verse;
- ledger write failure non-fatality plus accounting-gap health;
- root/admin reads and root-only mutation/intent/step-up checks;
- DB aggregate correctness for median/p95 and unpriced data;
- provider/model/capability/workload health truth;
- environment-only rollback and missing-unused-provider-key behavior.

## Deployment / Environment Surface

- `backend-logic/package.json` declares Node 22 and contains `@anthropic-ai/sdk`; no OpenAI production dependency is installed. An OpenAI SDK dependency belongs in this backend package because all three provider calls terminate there.
- Observer scheduler comments state the checked-in production topology is one Railway service running `npm start`→`node server.js`, with no Procfile/Dockerfile/second service definition (`observerScheduler.js:18-30`). Treat actual Railway topology as **UNKNOWN** until externally verified.
- Observer runs in that backend process by default; external `runResidentObserver.mjs` remains an alternative when `RORA_OBSERVER_IN_PROCESS=false`.
- `aestheticBuilder` is a separate package/process and calls the backend naming endpoint. It needs `NAME_API_URL/TOKEN`, not a provider key. Its checked-in deployment/scheduler is **NOT FOUND**.
- Desired initial split means the backend service needs OpenAI credentials for Translation/Naming and Anthropic credentials for Observer. A provider-neutral registry should not require credentials for installed but unrouted adapters.
- Manual `proposeCanonicalGaps.mjs` imports the backend naming service directly and therefore needs whichever provider credential/policy that workload resolves under.
- `.env.example` or a complete checked-in intelligence configuration reference is **NOT FOUND**. Local ignored key presence is not deployment proof.
- `supabase/config.toml` references `OPENAI_API_KEY` for local Supabase Studio AI tooling; it does not configure the Rora backend.
- How Railway variable changes cause/restart deployments is **UNKNOWN** from the repo and must be verified in Railway. Do not encode an assumed redeploy behavior into rollback planning.

## Future-Provider Extensibility Pressure Test

Under the current architecture, a third provider would require changes in at least:

1. `modelProvider.mjs`: SDK import/client, credential check, request mapping, errors, output text, finish states, usage, capability checks and model selection.
2. `aestheticNamingService.js`: provider-native image block unless first normalized.
3. `observerArch/intelligenceAdapter.js`: literal provider allowlist and dispatch.
4. `controlPlaneArch/intelligence.js`: provider defaults/config contract and possibly schema compatibility.
5. `systemRegistry.js`: provider label/dependency truth.
6. `telemetryCollector.js`: configured/health logic.
7. `package.json` and lockfile.
8. Tests and paid verification tools that assert Anthropic key/model/error behavior.
9. Deployment secrets and health configuration.

Consumer business logic may also change if the third provider's schema subset differs, because schemas are passed through unadapted, and if its multimodal blocks differ, because Naming builds Anthropic blocks. This fails the target extension contract.

Proposed-boundary feasibility map—not the final design:

```text
Self-Verse planner ──────────────┐
Aesthetic Naming (neutral parts) ├─> Intelligence Core
Observer adapter/schema ─────────┘      ├─ effective routing policy
                                        ├─ provider/model/capability registry
                                        ├─ normalized invocation/result/error
                                        ├─ run/call accounting hook
                                        └─ adapter registry
                                             ├─ Anthropic adapter
                                             ├─ OpenAI adapter
                                             └─ future adapter

Expected third-provider changes after boundary:
  new adapter + provider/model/capability/pricing registration + adapter/routing tests
  no planner, naming-business-rule, Observer-escalation, or public-response edits
```

This target is realistic if schemas and multimodal content become canonical core inputs. It is not realistic if `userContent` remains opaque provider blocks or consumers must choose provider-specific schemas.

Minimum evidence-backed existing-file blast radius for the initial split is approximately **17 existing files**, before new modules/tests are counted:

- 8 runtime/correlation/health files: provider seam, planner, translation route, Naming service, Observer adapter, control-plane intelligence, system registry, telemetry collector;
- 2 Observer persistence/service files for dedupe/accounting separation;
- 2 dependency manifests;
- 3 Admin/auth files for economics read and root mutations;
- 2 Admin route/screen files.

At least one new high-impact migration and multiple core/adapter/test files would be additional. The exact count is **UNKNOWN** until module/schema boundaries are chosen; presenting a precise total would be false precision.

## Quantitative Inventory

| Required quantity | Count / result | Qualification |
|---|---:|---|
| Active external generative workload families | **3** | Self-Verse, Aesthetic Naming, Observer |
| Runtime consumers of shared `generateStructured` seam | **3** | Planner, Naming service, Observer adapter |
| Provider-literal/provider-shaped runtime files | **6** | Behavioral coupling count is 7 including telemetry collector |
| Direct Anthropic-only credential reads | **2 in 1 file** | One distinct env key; shared predicate affects all workloads |
| Normal paid calls per Self-Verse | **4 no hint / 3 hint** | Initial override can be skipped for invalid preset |
| Maximum paid calls on validation path | **7 no hint / 6 hint** | Structure+override regeneration and content retry coexist |
| Early clarify/out-of-scope calls | **1** | No Verse created |
| Current normalized usage fields | **3** | input, output, cache-read tokens |
| Current durable usage coverage | **1 workload, success subset** | Observer artifact only; 0 for Self-Verse and Naming |
| Admin control-plane routes | **42 total** | 11 directly relevant observability routes |
| Admin observability frontend routes | **10** | One screen, eight nav views |
| Reusable observability display primitives | **at least 4 classes** | status, JSON, cards/table rows, state/refresh patterns; no charts |
| Relevant observability/accounting table families examined | **17** | Listed in audit section |
| Safe tests executed | **8 files / 227 checks** | 0 failed, 0 provider calls, 0 production writes |
| Explicit provider-spending/live tools identified | **6** | None run; one also writes production |
| Existing implementation blast radius | **~17 files minimum** | Plus new core/adapters/migration/tests; exact total unknown |

## Contradictions / Unknowns

| Claim/source A | Conflicting source B | Runtime-authoritative conclusion |
|---|---|---|
| `modelProvider.mjs:13` comment describes “two calls” | `planner.mjs:618-852` implements recipe + structure + framing + override + retries | Planner runtime wins: normal path is 4/3, max 7/6 |
| Naming comments call it weekly / originally unset | Builder has an active HTTP caller, and manual proposal tool imports service | Call path exists; actual deployed cadence/config is **UNKNOWN** |
| `describeIntelligenceContract.phase2Status` says no intelligence call anywhere | `observerArch/intelligenceAdapter.js` and `observerService.js` actively call it | Phase-status descriptor is stale |
| System registry describes one Anthropic/configured provider behind all workloads | Translation/Naming and Observer use separate env families; Observer non-Anthropic means unavailable | No shared configuration-driven provider routing exists |
| Telemetry detail says reachability is updated by actual analyses | Collector derives health from configuration and no outcome fold was found | Health is configuration truth only |
| `maxConcurrentAnalyses` is configurable | Observer loop awaits calls sequentially | Setting is unused/audit mismatch |
| `platform_analyses` has a usage column | Deduplication occurs after provider call | It is not a complete usage ledger |
| Local `.env` has provider/tier keys | Railway/deployed env is not checked in | Deployment state remains unknown |

Other unknowns Opus must not silently assume:

- actual Railway service topology, restart/redeploy semantics, and secrets;
- live production schema parity, row volumes, query plans, retention jobs, and RLS/grants;
- exact OpenAI/Anthropic target models and their current schema/vision/reasoning ceilings;
- provider contract/price/retention terms applicable to Rora's account;
- desired accounting guarantee during primary database outage;
- privacy retention/deletion rules for actor/Verse correlations;
- Naming job's production cadence and image-URL accessibility from each provider;
- whether cost aggregates need tax/credits/batch discounts beyond raw provider usage.

## Decision Pressure for Opus

Each item separates evidence from the architecture decision.

### 1. Intelligence Core location/module boundaries

- **Decision:** sibling top-level backend architecture vs expansion of translation provider module.
- **Repo evidence:** all three workloads currently import a file nested under Translation; Observer already crosses that boundary (`intelligenceAdapter.js:6`). Verse Config Core is per-Verse authority.
- **Compatible options:** new `intelligenceCore/` sibling; progressively rename/move seam; keep a temporary compatibility façade.
- **Tradeoffs:** a sibling removes ownership confusion; a hard move creates import/test blast radius.
- **Recommended direction:** sibling core plus temporary `modelProvider.generateStructured` façade.
- **Confidence:** high.
- **Verify:** import-cycle/deployment packaging rules and naming conventions.

### 2. Provider registry shape

- **Decision:** checked-in registry only, DB registry, or static identity plus runtime overlay.
- **Repo evidence:** operation/system/support registries favor checked-in identity; runtime policies use DB overlays.
- **Compatible options:** static adapter/provider IDs with DB enablement; fully DB-defined providers; env-only.
- **Tradeoffs:** DB-defined executable adapter identity is risky; env-only lacks audit/history.
- **Recommended direction:** checked-in provider/adapter identities with durable enablement/policy overlay.
- **Confidence:** high.
- **Verify:** operational need to add models without deploy.

### 3. Workload routing configuration authority

- **Decision:** where global/workload route policy lives.
- **Repo evidence:** current env families are fragmented; automation policy is the strongest versioned high-blast pattern; Verse Config Core is wrong scope.
- **Compatible options:** versioned DB policy + env bootstrap; generic `system_settings`; env only.
- **Tradeoffs:** versioning adds machinery but supports rollback/audit/reproducibility.
- **Recommended direction:** dedicated versioned Intelligence policy authority.
- **Confidence:** high.
- **Verify:** rollout/approval operational workflow.

### 4. Scoped provider overrides

- **Decision:** precedence for global→workload→call role.
- **Repo evidence:** distinct workloads and current recipe/structure/framing/naming/tier model overrides exist.
- **Compatible options:** workload only; workload+call role; arbitrary rules.
- **Tradeoffs:** arbitrary rules are flexible but hard to reason about; workload-only cannot preserve current tuning.
- **Recommended direction:** fixed, validated precedence with enumerated workload and call-role scopes.
- **Confidence:** high.
- **Verify:** whether recipe-specific routing is truly required or premature.

### 5. Model policy authority

- **Decision:** model IDs inside route policy vs separate logical model tiers.
- **Repo evidence:** Observer intentionally uses logical tiers; Translation uses direct per-kind models.
- **Compatible options:** logical tiers mapped per provider; explicit provider/model route; hybrid.
- **Tradeoffs:** logical tiers reduce consumer leakage; explicit IDs aid exact rollback.
- **Recommended direction:** route to provider + logical model policy resolved to an exact versioned model, with selected model snapshotted per call.
- **Confidence:** medium-high.
- **Verify:** operator mental model and target-model pinning policy.

### 6. Capability registry

- **Decision:** which capability dimensions and validation rules are canonical.
- **Repo evidence:** `/haiku/i`, Naming vision, three schema subsets, effort levels and token ceilings are already hardcoded.
- **Compatible options:** per-model static matrix; provider introspection; conservative static+verified overlay.
- **Tradeoffs:** provider discovery can drift; static data requires upkeep.
- **Recommended direction:** conservative checked-in per-model capabilities, updated only with contract/live proof.
- **Confidence:** high.
- **Verify:** exact provider/model support at rollout date.

### 7. Dedicated ledger vs existing observability

- **Decision:** append-only `runs/calls` vs extend `platform_analyses`/events.
- **Repo evidence:** three workload scopes; `platform_analyses` dedupes after call; operational tables have incompatible semantics.
- **Compatible options:** dedicated parent/child; one flat call table plus derived run grouping; extend analysis.
- **Tradeoffs:** parent/child adds joins; flat calls weaken accepted-run/reroll economics.
- **Recommended direction:** dedicated parent/child ledger.
- **Confidence:** high.
- **Verify:** retention/volume and reporting query plan on live data.

### 8. Run/call correlation

- **Decision:** identity creation and domain link lifecycle.
- **Repo evidence:** HTTP request ID exists but is client-influenceable; jobs lack it; recipe/Verse become known at different stages.
- **Compatible options:** UUID run at workload boundary + UUID call; request ID only; provider ID only.
- **Tradeoffs:** dedicated IDs require propagation but survive retries/parallelism.
- **Recommended direction:** server-generated run/call UUIDs; request/provider IDs secondary; late backfill domain IDs.
- **Confidence:** high.
- **Verify:** transaction/update race behavior for Verse attachment.

### 9. Pricing catalog/versioning

- **Decision:** catalog structure, effective intervals, rate precision and snapshot strategy.
- **Repo evidence:** no pricing system; versioned policies/effective times exist elsewhere; provider usage is multidimensional.
- **Compatible options:** revision reference; rate snapshot; both.
- **Tradeoffs:** only-reference risks mutable history; only-snapshot weakens governance.
- **Recommended direction:** immutable revision plus per-call rate/currency snapshot and priced/unpriced status.
- **Confidence:** high on both; low on exact schema/precision.
- **Verify:** provider invoices, discounts, currency and Postgres numeric scale.

### 10. Telemetry persistence failure semantics

- **Decision:** best-effort DB write vs durable queue/outbox.
- **Repo evidence:** product audit writes often fail non-fatally; no generic independent outbox; same DB may be unavailable.
- **Compatible options:** awaited-but-nonfatal write; async best effort; queue/spool; provider reconciliation.
- **Tradeoffs:** stronger durability increases infrastructure; blocking violates product-success rule.
- **Recommended direction:** never fail product result; explicitly surface gaps; select durability mechanism based on required financial accuracy.
- **Confidence:** high on non-fatality, medium on mechanism.
- **Verify:** acceptable loss/reconciliation SLA.

### 11. Admin read model/aggregation strategy

- **Decision:** raw service queries vs SQL views/RPC/materialized rollups.
- **Repo evidence:** Admin routing/service patterns exist; percentile/time-series support does not; raw-row volumes unknown.
- **Compatible options:** bounded DB aggregates; maintained rollups; service in-memory aggregation for initial low volume.
- **Tradeoffs:** rollups speed reads but add reconciliation; raw queries simplify initial correctness.
- **Recommended direction:** canonical raw ledger plus DB aggregation/RPC, service-shaped three-state API; add rollups only from measured need.
- **Confidence:** medium-high.
- **Verify:** production volume and p95 query plans.

### 12. Root/admin permissions

- **Decision:** exact read and mutation actions/safeguards.
- **Repo evidence:** admin-tier `view_control_plane`; root actions and intent/step-up/audit precedent.
- **Compatible options:** reuse view action; add economics view; separate root actions per mutation.
- **Tradeoffs:** fewer actions are simpler; specific actions improve least privilege/audit.
- **Recommended direction:** admin/root read action and distinct root-only routing/model/pricing/provider actions with high-blast guards.
- **Confidence:** high.
- **Verify:** which mutations require step-up vs confirmation only.

### 13. Provider health model

- **Decision:** configuration, reachability, capability and workload-route state model.
- **Repo evidence:** current collector conflates configured with health; one provider label spans three workloads.
- **Compatible options:** provider-level only; provider+model; provider/model/capability/workload route.
- **Tradeoffs:** richer health costs more aggregation but avoids false green.
- **Recommended direction:** separate configured, routed, reachable, recent outcome and per-capability/workload state.
- **Confidence:** high.
- **Verify:** whether any safe no-cost provider probe exists; do not assume.

### 14. Anthropic→OpenAI rollout boundary

- **Decision:** all-at-once swap vs workload-by-workload shadow/activation.
- **Repo evidence:** three callers have different modalities/schemas/failure contracts; initial desired routes are split.
- **Compatible options:** adapter baseline then Naming, Translation, Observer unchanged; Translation first; paired activation.
- **Tradeoffs:** workload rollout limits blast radius; shadow calls cost money and create privacy/accounting issues.
- **Recommended direction:** freeze Anthropic adapter behavior, add OpenAI contract tests, activate one workload route at a time with env/policy rollback. No paid shadowing by default.
- **Confidence:** high.
- **Verify:** product priority and accepted live-proof budget.

### 15. Aesthetic Naming multimodal normalization

- **Decision:** canonical content-part format and URL validation/fetch ownership.
- **Repo evidence:** consumer constructs Anthropic blocks; only regex-validates URL; builder has 12s outer timeout.
- **Compatible options:** neutral remote image URL; core fetch→bytes/data; provider adapter fetch semantics.
- **Tradeoffs:** remote URL is simple but accessibility varies; core fetch adds SSRF/media/security responsibility.
- **Recommended direction:** neutral `image_url` part initially, strict allowlist/size policy only after security review; adapter mapping.
- **Confidence:** medium-high.
- **Verify:** actual asset domains, signed URL lifetime and provider fetch restrictions.

### 16. Observer schema compatibility

- **Decision:** canonical all-required nullable schema vs provider-specific schema transform.
- **Repo evidence:** only 4/10 fields required; parser already supplies defaults/bounds; prior Anthropic schema subset mismatch caused all live calls to fail (`intelligence.js:182-205`).
- **Compatible options:** change canonical schema; adapter transformation; non-strict JSON plus parser.
- **Tradeoffs:** strict canonical schema is portable but changes output shape; transforms can hide divergence.
- **Recommended direction:** explicit provider-neutral strict schema with optional semantics represented as required nullable fields, plus parser tests.
- **Confidence:** high.
- **Verify:** exact Anthropic acceptance of nullable unions and exact target OpenAI subset.

### 17. Future-provider extension contract

- **Decision:** what files a new provider is allowed to touch.
- **Repo evidence:** current provider details leak into consumer and health files.
- **Compatible options:** informal convention; enforced adapter interface/registry tests/import boundaries.
- **Tradeoffs:** enforcement requires contract fixtures but prevents consumer drift.
- **Recommended direction:** new adapter + registry/capability/pricing entries + tests only; add isolation tests forbidding provider SDK imports outside adapters.
- **Confidence:** high.
- **Verify:** whether any future workload truly needs provider-native features that canonical contract cannot express.

## High-Risk Claims Opus Must Independently Verify

1. OpenAI target model accepts each exact Self-Verse/Naming schema and required reasoning/vision combination; official generic support is not a model-specific live proof.
2. The Observer schema must be all-required for strict OpenAI output; test the chosen nullable encoding against both providers.
3. OpenAI Responses storage/account retention behavior for Rora's organization and that `store:false` is honored with the selected features.
4. Current Anthropic model IDs, capabilities, pricing dimensions and caching/service-tier billing effective at rollout.
5. Observer duplicate calls actually occur at meaningful frequency in production; source proves possibility, not measured incidence.
6. Seven-call Self-Verse maximum with a crafted mocked validator result; source proves branch composition, but a current real schema corpus may not naturally produce it.
7. Live production DB table definitions/RLS/indexes/retention match checked-in DDL.
8. Ledger volume, index design and percentile queries on production-scale estimates.
9. Railway service topology, secret placement, variable-change restart behavior and rollback timing.
10. Aesthetic image URLs are reachable by OpenAI, stable for the call duration, and compliant with privacy/licensing rules.
11. Whether user/Verse correlations are permitted under Rora retention/deletion policy and whether hashes satisfy analytics needs.
12. Acceptable accounting loss/reconciliation behavior during Supabase outage.
13. Exact root actions requiring execution intent, step-up and two-person/typed approval.
14. Whether `AESTHETIC_NAMING_TOKEN` and builder deployment are live and what cadence/fanout produces current spend.
15. Whether an Anthropic/OpenAI provider request ID may be retained and exposed to Admin under vendor/security policy.

## Evidence Index

Primary runtime evidence:

- `backend-logic/verseArch/translation/core/modelProvider.mjs:26,36-55,65-151,174-284` — SDK, credential, model/capability selection, request, errors, normalization.
- `backend-logic/verseArch/translation/core/planner.mjs:590-870` — validation gates, classification, parallel calls, override dependency, retry fanout and telemetry.
- `backend-logic/verseArch/translation/translationRoutes.js:270-375,404-525` — request gates, reroll order, failure/success contracts and logs.
- `backend-logic/verseArch/aestheticNaming/aestheticNamingService.js:33-88,143-215` — schema, multimodal block, fallback and discarded telemetry.
- `aestheticBuilder/discoverEmergentSeeds.js:610-650,1122` — endpoint caller and per-cluster call site.
- `backend-logic/observerArch/intelligenceAdapter.js:1-60` — Anthropic-only dispatch and failure/usage shaping.
- `backend-logic/observerArch/observerService.js:43-107` — post-call persistence and sequential escalation.
- `backend-logic/observerArch/model.js:156-170` — analysis upsert/deduplication behavior.
- `backend-logic/controlPlaneArch/intelligence.js:47-123,150-180,182-205,244-310` — logical tiers, config, schema/parser and stale phase descriptor.
- `backend-logic/observerArch/config.js:11-33` — cadence, call budgets, unused analysis concurrency, retention constants.
- `backend-logic/observerArch/observerScheduler.js:11-30,54-125` — triggers, topology assertion, default scheduling and overlap guard.
- `backend-logic/observerArch/collectors/telemetryCollector.js:55-83` and `controlPlaneArch/systemRegistry.js:676-687` — present provider health/declaration truth.
- `backend-logic/server.js:75-93` — request-ID creation/propagation.
- `backend-logic/verseArch/lifecycle/verseLifecycleService.js:339-366`, `verseModel.js:3298-3310`, `controlPlane/ownerAuditService.js:113-196` — reroll/audit/slug lifecycle.
- `backend-logic/moderationArch/privilege/router/controlPlaneRouter.js:94-111,123-944`; `privilegePolicyGate.js:21-220` — Admin routes/authorization.
- `rora-admin-portal/src/App.jsx:61-109`; `src/screens/ObservabilityScreen.jsx:9-18,254+` — Admin routes and reusable surface.

Primary database evidence:

- `backend-logic/scripts/sql/2026-08-29_phase3_observer_plane.sql:1-220+` — Observer tables, lifecycle and access.
- `backend-logic/scripts/sql/2026-08-30_closure_observation_sources.sql:18-31,41-134` — process/error evidence semantics and service-only access.
- `backend-logic/scripts/sql/2026-08-19_command_panel_operational_telemetry.sql:1-145+` — Verse event/rollup scope and retention.
- `backend-logic/scripts/sql/2026-07-08_self_verse_media_features.sql:230+` and `2026-09-02_self_verse_job_lease.sql` — job/lease retry precedent.

Installed dependency evidence:

- `backend-logic/node_modules/@anthropic-ai/sdk/resources/messages/messages.d.ts:657-768,1619-1660` — response identity, stop reason, cache/read/write/thinking/service-tier usage fields.

Official provider API evidence checked on 2026-09-03:

- [OpenAI Responses create reference](https://developers.openai.com/api/reference/cli/resources/responses/methods/create) — text/image/file input; instructions/model/max-output; metadata; cache key; reasoning; safety identifier; service tier; store; incomplete details; usage fields.
- [OpenAI Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs) — strict schema subset, all fields required, `anyOf`, refusal handling.
- [OpenAI Images and vision guide](https://developers.openai.com/api/docs/guides/images-vision) — `input_image` and `image_url` request mapping.
- [OpenAI Prompt caching guide](https://developers.openai.com/api/docs/guides/prompt-caching) — cached-token/cache-write usage and billing dimensions.
- [OpenAI endpoint data controls](https://platform.openai.com/docs/models/default-usage-policies-by-endpoint) — Responses application-state retention and `store` behavior.
- [Anthropic pricing documentation](https://docs.anthropic.com/en/docs/about-claude/pricing) — cache write/read and long-context pricing dimensions. Exact current prices were intentionally not copied.

Verification evidence:

- `translationPlanner` 20, `translationPlanValidator` 55, `translationResolverDry` 27, `translationCoreIsolation` 15, `translationChoiceSpace` 23, `controlPlaneCore` 63, `controlPlaneObservability` 20, `controlPlaneObserverRoutes` 4: **227 passed / 0 failed**.
- No paid tests, live provider calls, migrations, production writes, key edits, or runtime refactors were performed.

## Final Verdicts

- Provider architecture readiness: `PARTIAL_PROVIDER_ABSTRACTION`
- Routing readiness: `ROUTING_AUTHORITY_NEEDS_DESIGN`
- Usage/cost persistence: `DEDICATED_INTELLIGENCE_LEDGER_JUSTIFIED`
- Admin readiness: `ADMIN_BACKEND_REUSABLE_UI_WORK_NEEDED`
- Implementation risk: `MODERATE`

Smallest implementation boundary that makes switching configuration-driven while preserving current Rora business/security contracts:

> Introduce a sibling backend Intelligence Core that owns a normalized structured invocation/result/error contract, fixed workload/call-role vocabulary, provider/model/capability registries, layered effective routing, and Anthropic/OpenAI adapters. Keep `modelProvider.generateStructured` as a temporary compatibility façade; move Aesthetic Naming to neutral image parts; make the Observer schema portable without weakening its non-executable parser; pass optional server-generated run/call context without changing public responses; and update provider health to report configured/routed/capability truth. Durable run/call accounting and Admin aggregates should consume this central boundary, with write failures explicitly non-fatal to successful product work. Provider policy mutations remain root-only and read economics/health remains root+admin.

This boundary is deliberately not implemented in this pass.
