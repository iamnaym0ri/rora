# Opus Verification Matrix — Codex Deep-Recon Truth Packet

**Date:** 2026-09-04
**Verifier:** Claude Opus, active repository at `21b5b93e`
**Source under verification:** `docs/reports/intelligence-core/deep-recon-truth-packet.md`
**Authority:** `docs/parking3.md` §3 (mandatory verification matrix); amended by `docs/parkingLot.md`
**Companion:** [`opus-implementation-plan.md`](./opus-implementation-plan.md)

Codex is the evidence map. **The active repository is the authority.** Where they conflict, the
repository wins and the conflict is stated rather than smoothed over.

Result vocabulary: **CONFIRMED** (independently reproduced) · **REFINED** (true but materially
incomplete or misleading as stated) · **REJECTED** (false against runtime source) ·
**UNKNOWN** (repository cannot establish; needs live/deployment proof).

---

## 0. Summary

| Result | Count |
|---|---:|
| CONFIRMED | 21 |
| REFINED | 9 |
| REJECTED | 3 |
| UNKNOWN (escalated to operator/live proof) | 6 |

**Three rejections and four of the refinements change the architecture.** They are marked ★ below
and each is traced to a plan section.

---

## 1. Shared seam and workload inventory

| # | Claim | Codex evidence | Opus verification | Result | Planning consequence |
|---|---|---|---|---|---|
| 1.1 | Exactly three active external generative workload families | Executive Summary | Reproduced. `planner.mjs:46`, `aestheticNamingService.js:36`, `observerArch/intelligenceAdapter.js:6` are the only importers of `generateStructured` | **CONFIRMED** | Workload vocabulary has exactly three families (plan §8) |
| 1.2 | `@anthropic-ai/sdk` is the only production generative SDK import | `modelProvider.mjs:26` | Repo-wide grep for `openai`/`@anthropic-ai`/`@google`/`cohere`/`mistralai`/`groq`/`ollama` across all JS/TS excluding `node_modules`: **one hit**. `supabase/config.toml:95` `OPENAI_API_KEY` is local Supabase Studio; `.vscode/extensions.json:3` is an editor recommendation | **CONFIRMED** | Adapter-isolation test has a clean baseline (plan §28) |
| 1.3 | No hidden provider call elsewhere; CLIP worker is local ML | Workload inventory | `embed-worker/` is 5 Python files using `open_clip_torch`; `aestheticBuilder/` has no LLM SDK | **CONFIRMED** | Embedding worker stays outside the Intelligence Core |
| 1.4 | No moderation workload spends provider tokens | Workload inventory | No `generateStructured` import under `moderationArch/` | **CONFIRMED** | Moderation excluded from scope (plan §4) |
| 1.5 ★ | Aesthetic Naming has one active caller | Workload inventory | **Three.** The HTTP route (`verseController.js:337`), the builder (`discoverEmergentSeeds.js:1122`), and `scripts/proposeCanonicalGaps.mjs:135,154` which imports the service **directly**, bypassing the route, the `AESTHETIC_NAMING_TOKEN` gate and the 30/min rate limit | **REFINED** | The third caller must also route through the Core or it produces unaccounted spend (plan §15) |

## 2. Current provider seam

| # | Claim | Codex evidence | Opus verification | Result | Planning consequence |
|---|---|---|---|---|---|
| 2.1 | Exact `generateStructured` signature, 8 params | `modelProvider.mjs:174-195` | Reproduced exactly: `systemPrompt`, `userPrompt`, `schema`, `effort="high"`, `maxTokens=16000`, `callKind=null`, `model=null`, `userContent=null` | **CONFIRMED** | Façade shape is known (plan §6) |
| 2.2 | Credential predicate reads `ANTHROPIC_API_KEY` only | `modelProvider.mjs:65-80` | Reproduced. Note `.length > 0` on the raw string — a whitespace-only key passes here and fails later as `AuthenticationError`, remapped to `NOT_CONFIGURED` at `:219-226`. "Configured" is checked twice at different strictness | **CONFIRMED** | Registry replaces this with a per-provider configured predicate (plan §9, §25) |
| 2.3 | Client is cached, module-level | `modelProvider.mjs:65-82` | Reproduced. Never invalidated — rotating the key at runtime has no effect after first use. Constructed with **`apiKey` and nothing else**, which is load-bearing for 2.6 | **CONFIRMED** | Adapter owns client lifecycle + explicit options (plan §13) |
| 2.4 ★ | Model precedence: `callKind` env → `TRANSLATION_MODEL` → default | `modelProvider.mjs:85-151` | **Imprecise.** For `naming` there is a fourth rung, and `TRANSLATION_MODEL` sits **above** the per-call default (`:148-150`). Setting `TRANSLATION_MODEL` for translation silently promotes naming from `claude-haiku-4-5-20251001` (`:139`) to that model. Default model is `"claude-opus-5"` (`:31`) | **REFINED** | Model policy must make per-workload resolution explicit and non-inheriting (plan §12) |
| 2.5 | `modelSupportsEffort` is a `/haiku/i` regex | `modelProvider.mjs:127-129` | Reproduced verbatim. Consequence Codex did not draw: naming's `effort:"low"` is **silently dropped** under the default Haiku model, and any Haiku-configured Observer tier loses its effort too | **REFINED** | Capability registry replaces substring inference (plan §10) |
| 2.6 ★★ | "There is no … retry"; "no transport retry"; "No internal retry" | `:108`, `:219`, `:583` | **FALSE.** Because `:80` passes only `apiKey`, the SDK default `maxRetries: 2` is active (`node_modules/@anthropic-ai/sdk/client.js:111`). `shouldRetry` (`client.js:705-739`) retries `x-should-retry`, 408, 409, 429, all 5xx, **and connection errors/timeouts** (`client.js:549`) | **REJECTED** | **Amendment A.** One logical call is up to 3 billable HTTP attempts. Ledger row = physical attempt (plan §18); retry ownership transition is its own phase (plan §32 P3) |
| 2.7 ★ | Seam has no explicit timeout | `:219`, `:287` | True of Rora's code, **misleading operationally**. `client.js:102` defaults to 10 min; `calculateNonstreamingTimeout` (`client.js:781-789`) yields 600 000 ms for `max_tokens: 16000`. Worst case ≈ 3 attempts × 10 min ≈ **30+ min** on an Express route with no abort. Separately the SDK **throws** once `max_tokens > 21_333` non-streaming — current 16 000 leaves 33% headroom | **REFINED** | Core owns deadlines via `shared/boundedFetch.js`, already present (plan §6, §13) |
| 2.8 ★ | 3 usage fields kept of a richer set | `:486` | Confirmed and sharpened. Anthropic `Usage` (`messages.d.ts:1619-1661`) has 9 fields. Dropped: `cache_creation_input_tokens` (**billed at a premium**), `cache_creation` (5m/1h TTL split at **different rates**), `output_tokens_details.thinking_tokens`, `server_tool_use`, `service_tier` (**selects the rate card**), `inference_geo`. Also dropped: `message.id`, `_request_id`, all response headers | **REFINED** | Cost from today's seam is **structurally impossible**, not merely imprecise. Drives the 6-dimension usage model (plan §19 usage, §21) |
| 2.9 | Error taxonomy of 6 codes, raw provider error never retained | `modelProvider.mjs:36-55` | Reproduced. `ModelProviderError` deliberately drops the provider object because headers carry the key | **CONFIRMED** | Preserve this property in the new taxonomy (plan §7, §26) |
| 2.10 ★ | — (not raised) | — | `UNAVAILABLE` (`:227-231`) is a **catch-all**: 400 bad schema, 404 typo'd model, 413, network reset and 529 all collapse to one `retryable: true` code → HTTP 503. A permanently misconfigured model presents as "temporarily unavailable" forever. The in-tree comment at `:118-126` records exactly this misdiagnosis happening | **REFINED** | Error taxonomy must split configuration/capability faults from transport (plan §7) |
| 2.11 ★ | — (not raised) | — | `StopReason` has **7** values (`messages.d.ts:1067`); the code handles 2. `model_context_window_exceeded` and `pause_turn` fall through to a misleading `model_output_not_json` | **REFINED** | Finish-reason normalization must be exhaustive (plan §7) |

## 3. Self-Verse paid fanout

| # | Claim | Codex evidence | Opus verification | Result | Planning consequence |
|---|---|---|---|---|---|
| 3.1 | 4 calls without hint / 3 with | `planner.mjs:618-683` | Reproduced: `:621` recipe → `:713-723` `Promise.all` → `:758` overrides. Hint short-circuits `:620-681`. **Upper bound, not a constant**: the override is gated at `:756` on `findPreset`, so a hallucinated preset yields 3 (or 2) | **CONFIRMED** | Run-level call counts are variable; ledger must not assume a fixed fanout (plan §18) |
| 3.2 | Max validation path 7 / 6 | `planner.mjs:803-851` | Reproduced. `failedShape`/`failedOverrides` are `if`/`else if` (`:811`/`:825`); `failedContent` is an **independent** `if` (`:840`). Worst case +3 → 7/6. The `failedOverrides` branch yields only +2 | **CONFIRMED** | Confirms 7/6 (plan §16) |
| 3.3 | Clarify/out-of-scope/unresolved = 1 call | `planner.mjs:631-678` | Reproduced at `:645-655`, `:656-669`, `:671-680` | **CONFIRMED** | These runs stay `recipe_id NULL` (plan §19) |
| 3.4 ★★ | `Promise.all` sibling success is lost | `:24`, `planner.mjs:710-729` | Confirmed **and worse**. Pushes happen after the await at `:726-727`, so a rejection loses both. But `generatePlan` has **no try/catch at all**, so any provider throw also discards the already-billed recipe call's usage — telemetry loss is **total, not just the sibling**. Neither sibling is aborted, so the loser keeps running and billing | **REFINED** | Accounting must be written at the invocation boundary and must never depend on the parent promise resolving (plan §18, §20) |
| 3.5 | Planner telemetry is in-memory only | `planner.mjs:616` | Reproduced. 7 push sites, uniform shape. `telemetry.model` is **first-call-wins** (`:724`), so the single reported model is wrong for the most expensive call | **CONFIRMED** | Durable paid-call coverage today is zero (plan §3) |

## 4. Reroll lifecycle

| # | Claim | Codex evidence | Opus verification | Result | Planning consequence |
|---|---|---|---|---|---|
| 4.1 | Old Verse discarded before model spend; failure non-blocking | `translationRoutes.js:333-349` | Reproduced at `:336-349` — warn-and-continue, no `return` | **CONFIRMED** | Run ledger opens with nullable `replaces_verse_id` (plan §19) |
| 4.2 | New Verse ID unknown at discard time | `translationRoutes.js:294-349` | Reproduced | **CONFIRMED** | Late backfill of `verse_id` (plan §19) |
| 4.3 ★ | — (not raised) | — | **`recipeHint` is validated at `:356-360`, after the discard at `:336-349`.** A bad hint destroys the user's Verse and returns 400 with nothing created and no compensation | **REFINED** | Parked as a separate defect, **not** absorbed into this program (plan §36 parked). Four-line fix |
| 4.4 ★ | Rate limit is 10/user/hour | `:108` | Softer than stated, though not where first reported. The no-user bypass is in the route's own wrapper (`translationRoutes.js:94`), **not** `shared/rateLimit.js`, and `requireAuth` precedes it (`:272`), so it is defensive. The material property is that `rateLimitKeyed` counts **per process** when Redis is unset or unreachable — a documented anti-bypass choice (`shared/rateLimit.js:4-7`), not a defect — so the effective cap is 10/hour × replicas, reset on restart | **REFINED** | Parked; the only pre-spend cap (plan §36) |

## 5. Aesthetic Naming

| # | Claim | Codex evidence | Opus verification | Result | Planning consequence |
|---|---|---|---|---|---|
| 5.1 | Constructs Anthropic-native image blocks | `aestheticNamingService.js:176-194` | Reproduced at `:184-187`. It is the **only** caller passing `userContent`; the planner never does | **CONFIRMED** | Neutral content parts; façade passthrough removable in one step (plan §15) |
| 5.2 | Schema is strict-subset friendly | `:46-88` | 3 properties, all in `required` (`:48`), `additionalProperties:false` (`:49`). **`minItems: 1` IS present** (`:81`); `maxItems` and numeric bounds were stripped, with the reason recorded at `:67-80` | **REFINED** | Naming schema needs no change for OpenAI strict mode (plan §15) |
| 5.3 | Discards all telemetry | `:176-194` | Reproduced: `const { parsed } = await generateStructured(...)` at `:177` | **CONFIRMED** | Central accounting mandatory (plan §15) |
| 5.4 | All failures converge to null fallback | `:143-215` | Reproduced — six distinct null returns (`:149`, `:150`, `:197`, `:203`×2, `:221`); route 204 at `verseController.js:362`; builder fallback chain at `discoverEmergentSeeds.js:1136-1140` | **CONFIRMED** | Business contract preserved unchanged (plan §15) |
| 5.5 | URL validation is regex-only | `:149-150` | Reproduced. No fetch, HEAD, allowlist, content-type or size check. Rora never dereferences it — this is **provider-side** fetch surface | **CONFIRMED** | Adapter-owned mapping; no new fetch infrastructure unless activation proves it necessary (plan §15) |
| 5.6 | Outer HTTP timeout is 12 s | builder | `discoverEmergentSeeds.js:137,627-628` | **CONFIRMED** | Core deadline must fit inside (plan §6) |
| 5.7 | Deployed cadence unknown | comments | No Procfile, `railway.*`, crontab or workflow runs the builder. `infra/standby/runtime-failover-manifest.yaml:144-148` records it as a Railway service; cadence lives outside the repo | **UNKNOWN** | `OPERATOR VERIFY` (plan §36) |
| 5.8 | — | — | The local `.env` has **no `AESTHETIC_NAMING_TOKEN`**, so the route returns 503 unconditionally in this checkout | **CONFIRMED** | Naming is dead locally; live proof needs operator-provisioned config (plan §29) |

## 6. Observer

| # | Claim | Codex evidence | Opus verification | Result | Planning consequence |
|---|---|---|---|---|---|
| 6.1 | Refuses non-Anthropic without a call | `intelligenceAdapter.js:14-21` | Reproduced at `:19-21`, `providerCalled:false`, `wallMs:0` | **CONFIRMED** | Refusal disappears when routing moves to the Core (plan §17) |
| 6.2 | Success keeps usage; every failure nulls it | `:22-59` | Reproduced: `:45` vs unconditional `usage:null` at `:57`. A billed call that then fails parsing records **zero** usage while `providerCalled:true` | **CONFIRMED** | Spend is provably under-reported on every failure (plan §18) |
| 6.3 | Provider refusal degrades to generic `failed` | `:50` | Reproduced. `"refused"` is reachable only from Rora's own `assertNoExecutableDirective`; a genuine provider refusal (`model_refused`) lands as `failed` | **CONFIRMED** | Distinct normalized refusal outcome (plan §7) |
| 6.4 ★ | Duplicate fingerprint pays, then returns the cached row | `observerService.js:43-64`; `model.js:156-163` | **Structurally confirmed.** Call at `observerService.js:45`, dedupe upsert at `:46`; `model.js:159` discards the fresh row via `ignoreDuplicates:true` and `:160-162` re-reads the old one as `cached`. Second-order: `cached` status skips recommendations (`:84`) and breaks escalation (`:97`) — it both pays and degrades. **Frequency REFINED**: `input_fingerprint` includes a per-row `anomaly.id` (`:60`) and `analyzeConfirmedAnomaly` only runs for `newlyConfirmed` (`:212`), so collisions require a retried failed sweep or a dual trigger | **REFINED** | Fix on architecture grounds (cache downstream of money), **not** on a claimed steady-state loss rate (plan §17) |
| 6.5 | `maxConcurrentAnalyses` is configured but unused | `config.js:19` | Reproduced — only definition + docs; the loop awaits sequentially (`observerService.js:78-100`, `:212-216`). **`anomalyCooldownMs` (`config.js:15`) is equally dead** and was not flagged | **REFINED** | Two parked knobs (plan §36) |
| 6.6 | Scheduler auto-starts | `observerScheduler.js:54-125` | Reproduced: default `true` (`:56`), boot delay 15 s (`:64`), 5 min cadence, per-process overlap guard (`:73`), `.unref()`'d | **CONFIRMED** | Automatic unattended spend (plan §35) |
| 6.7 | Schema is 10 properties / 4 required | `intelligence.js:163-180` | Reproduced exactly: `required: ["summary","classification","severity","confidence"]` (`:167`), `additionalProperties:false` (`:166`) | **CONFIRMED** | The OpenAI strict blocker is real (plan §17) |
| 6.8 ★ | Required-nullable rewrite may be viable | Decision §16 | **Proven safe by the parser.** `parseIntelligenceOutput` (`:244-277`) already null-coalesces all six optional fields (`:264-272`). The two that throw on null — `summary` (`:250`), `severity` (`:253`) — are already required, so nothing changes for them | **CONFIRMED** | Promote all 10 to required + nullable unions (plan §17). Anthropic acceptance still **LIVE PROOF REQUIRED** |
| 6.9 | Prior schema-subset mismatch | `intelligence.js:182-205` | Reproduced verbatim: Anthropic 400s on `minimum`/`maximum`/`maxItems`, so **every intelligence call this architecture ever made returned `model_provider_unavailable`**, and pure contract tests never caught it | **CONFIRMED** | Sets the testing bar: live proof gates every provider-shape change (plan §28, §29) |

## 7. Health and existing persistence

| # | Claim | Codex evidence | Opus verification | Result | Planning consequence |
|---|---|---|---|---|---|
| 7.1 | Health is configuration, not reachability | `telemetryCollector.js:55-83` | Reproduced at `:62-66`. `HEALTHY` means "an API key string is non-empty and three model-name env vars are non-empty". A revoked key, exhausted quota or misspelled model reads HEALTHY | **CONFIRMED** | Replace with a five-state model (plan §25) |
| 7.2 | The "reachability" detail is unbacked | `:83` | Grep for `updated_by_actual_analysis_calls` returns **one hit — the string itself**. Nothing folds analysis outcomes into health. The observation is even typed `OBSERVATION_KIND.CONFIGURATION`, contradicting its own detail. Contrast `providerCollector.js:35-36`, which is honest: `not_probed_to_avoid_billable_request` | **CONFIRMED** | Correct the stale claim (plan §25, Phase 12) |
| 7.3 | Registry hardcodes the vendor | `systemRegistry.js:676-687` | Reproduced: `displayName: "Anthropic (model provider)"`. Its description asserts provider-independence in a record that hardcodes the vendor, and omits Observer from its consumer list | **CONFIRMED** | Dynamic per-workload provider truth (plan §25) |
| 7.4 | `phase2Status` is stale | `intelligence.js:280-310` | Reproduced at `:309` | **CONFIRMED** | Corrected in Phase 12 |
| 7.5 | No existing table is a per-attempt financial ledger | 17-table audit | Independently confirmed. Nearest is `platform_analyses` (`2026-08-29_phase3_observer_plane.sql:123-144`) — has `usage jsonb` but no cost column, and `UNIQUE (input_fingerprint, tier)` destroys attempt truth. `platform_observer_runs.intelligence_calls` (`:58`) is a **jsonb tier→count map**, not rows | **CONFIRMED** | Dedicated ledger justified (plan §18) |

## 8. Policy, Admin and conventions

| # | Claim | Codex evidence | Opus verification | Result | Planning consequence |
|---|---|---|---|---|---|
| 8.1 ★★ | `automationArch/policyService.js` is the strongest versioned-policy precedent | Decision §3 | **Wrong for the property that matters.** It has arm/disarm + effective-window + breaker on **one row**; `version` (`policyModel.js:114-124`) is a monotonic counter for decision attribution. There are **no prior revisions and no rollback**. The real activate/rollback precedent is `moderation_policy_versions` (`moderationArch/moderation/repository.js:502-568`) — whose DDL is **not checked in** | **REJECTED** | Routing policy borrows automation's *arm/effective/breaker* semantics but takes its *revision + activate/rollback* shape from `moderation_policy_versions`, shipping full DDL (plan §11, §27) |
| 8.2 ★★ | — (not raised) | — | `controlPlaneArch/intelligence.js` is **already titled "THE INTELLIGENCE ROUTING CONTRACT"** with tiers, a provider seam, escalation gates and a no-execution guarantee | **REJECTED** (as an omission) | **Amendment C.** Extend, don't duplicate; split domain contract from routing authority (plan §11, §17) |
| 8.3 | Admin backend is reusable; 42 routes, 11 observability | `controlPlaneRouter.js` | 42 routes confirmed (28 GET / 14 POST). **8** in the explicit observability block (`:186-276`); the screen consumes **10** including `/systems` and `/systems/:id`. Gate confirmed at `:92-99` | **REFINED** | Route-count corrected; read-route shape reused (plan §22) |
| 8.4 | `view_control_plane` is admin; root inherits | `privilegePolicyGate.js:150` | Confirmed at `:150`; inheritance via `TIER_HIERARCHY` in `moderationArch/shared/contracts.js:127-131` (not the path Codex implied) | **CONFIRMED** | Read gate design (plan §24) |
| 8.5 | High-blast safeguards exist | `privilegePolicyGate.js:102,200-220` | Confirmed and located concretely: `POST /policy/:policyId/activate` (`privilegeRouter.js:1991-2039`) shows the full ladder — `assertCan` → `requireStrongApproval` (typed ack + reason) → `requireExecutionIntentOrStepUp` → `opsRunLedger.startRun` **before** the effect → audit → `completeRun`/`failRun` | **CONFIRMED** | Copied verbatim for routing/pricing mutations (plan §24) |
| 8.6 | No chart dependency, time-range picker or polling in Admin | Admin inventory | Confirmed. `rora-admin-portal/package.json` deps are exactly `lucide-react`, `qrcode`, `react`, `react-dom`, `react-router-dom`. One ad-hoc date range in `PerformanceScreen.jsx`; the only `setInterval` is a session countdown | **CONFIRMED** | Economics UI builds its own primitives or adds the first chart dep (plan §23) |
| 8.7 | Path `moderationArch/privilege/systemSettings.js` | Decision §3 | **Does not exist.** Correct path is `roraArch/contracts/systemSettings.js` | **REFINED** | Corrected reference (plan §11) |
| 8.8 | Path `rora-admin-portal/src/contexts/PortalContext.jsx` | Admin inventory | **Does not exist.** Correct: `src/portal/PortalContext.jsx`; API client is `src/lib/api.js`; `AccessGate` is `src/components/AccessGate.jsx` | **REFINED** | Corrected references (plan §23) |
| 8.9 | Observer-plane DDL is the convention to copy | `2026-08-29_phase3_observer_plane.sql:198-215` | Confirmed, and sharpened: the block **REVOKEs from `service_role` before GRANTing**, grants are per-table least-privilege, and Phase 5 (`2026-08-30_phase5…sql:451-453`) adds **append-only by grant** (`GRANT SELECT, INSERT` only) plus sequence REVOKE/GRANT USAGE | **CONFIRMED** | Ledger copies both (plan §27) |
| 8.10 ★ | Money/decimal convention exists to follow | Pricing evidence | **`numeric(p,s)` has zero occurrences across all 73 migrations.** No `money`, no `decimal(...)`. Bare `numeric` is used only for 0–1 confidences and scores | **REFINED** | A money convention must be **established**, not inherited, and justified in the migration header (plan §21, §27) |
| 8.11 | No generic outbox / durable queue | Durability options | Confirmed. No `bullmq`/`pg-boss`/`agenda`/`amqp`/`kafka` in any `package.json`. `ioredis ^5.10.0` has exactly two consumers: `shared/rateLimit.js` and `realtimeArch/realtimeBus.js`. One domain-specific outbox (`verse_events`) with no generic consumer | **CONFIRMED** | **Amendment B.** Accounting must be Postgres-durable; no queue to reuse (plan §20) |
| 8.12 | Job lease/retry/dead-letter precedent | `2026-09-02_self_verse_job_lease.sql` | Confirmed. `FOR UPDATE SKIP LOCKED` reclaim, exponential backoff, dead-letter at max attempts, and `oldest_pending_age_seconds` — added because a count-based check hid a **54-day-old** backlog | **CONFIRMED** | Gap health exposes oldest undrained age, not just a count (plan §20, §22) |
| 8.13 | — | — | `privilege_audit_log`, `privileged_ops_runs`, `moderation_policy_versions` and `rora_support_service_policies` have **no checked-in `CREATE TABLE`** — only `ALTER`s | **CONFIRMED** | New ledger ships complete DDL; do not assume a base migration exists (plan §27) |

## 9. Provider contracts (independent, outside Codex)

| # | Claim | Opus verification | Result | Planning consequence |
|---|---|---|---|---|
| 9.1 | Anthropic cache-write dimensions | `CacheCreation` splits `ephemeral_5m_input_tokens` / `ephemeral_1h_input_tokens` — **different rates** | **CONFIRMED** | Pricing needs two cache-write dimensions, not one (plan §21) |
| 9.2 | Reasoning tokens are additive | **No.** `OutputTokensDetails.thinking_tokens` is documented "Always ≤ `output_tokens`" — a **subset**. Summing double-counts | **CONFIRMED** | Usage model marks it a subset (plan §19) |
| 9.3 | OpenAI strict-mode requirement | All properties must be in `required`; optional expressed by including `null` as a type option; `additionalProperties:false` per object | **CONFIRMED** | Observer schema rewrite is the right shape (plan §17) |
| 9.4 | OpenAI refusal is billed | A refusal returns `status: "completed"` with `usage` populated (`input_tokens`, `output_tokens`, `output_tokens_details.reasoning_tokens`) | **CONFIRMED** | Refusals must be ledgered with usage (plan §18) |
| 9.5 | OpenAI usage dimensions | `input_tokens`, `input_tokens_details.{cached_tokens, cache_write_tokens}`, `output_tokens`, `output_tokens_details.reasoning_tokens`, `total_tokens` | **CONFIRMED** | Maps 1:1 onto the 6-dimension normalized model (plan §19) |
| 9.6 | OpenAI storage default | `store` defaults **true**; `store:false` is required for stateless/ZDR behavior | **CONFIRMED** | Adapter always sends `store:false` (plan §14, §26) |
| 9.7 | Exact OpenAI target model capabilities and prices | Not established. The brief forbids choosing from memory | **UNKNOWN** | `LIVE PROOF REQUIRED` before activation (plan §29, §36) |

## 10. Unknowns escalated

| # | Item | Status |
|---|---|---|
| 10.1 | Railway topology, redeploy/restart semantics, secret placement | `OPERATOR VERIFY` |
| 10.2 | Live production schema/RLS/index parity with checked-in DDL | `OPERATOR VERIFY` |
| 10.3 | Aesthetic image-URL reachability from OpenAI (signed/302-gated assets) | `LIVE PROOF REQUIRED` — activation gate |
| 10.4 | Anthropic acceptance of required-nullable unions in `output_config.format` | `LIVE PROOF REQUIRED` |
| 10.5 | Naming production cadence and fanout | `OPERATOR VERIFY` |
| 10.6 | Exact current Anthropic/OpenAI model IDs, prices and billing dimensions at rollout | `LIVE PROOF REQUIRED` |

---

## 11. Net effect on the architecture

Three rejections and four refinements changed the design:

1. **2.6 (SDK retries)** → Amendment A: the ledger row is the *physical attempt*, retry ownership
   transfers to the Core in a separately certified phase, and every attempt carries a billing state.
2. **8.11 + the ephemeral-filesystem problem** → Amendment B: no at-least-once claim; a best-effort
   guarantee with observable gaps, stated exactly.
3. **8.2 (`controlPlaneArch/intelligence.js` already exists)** → Amendment C: one routing authority,
   with the Observer domain contract kept and its vendor choice removed.
4. **8.1 (`policyService` has no rollback)** → routing policy takes its revision shape from
   `moderation_policy_versions` instead, and ships the DDL that precedent never checked in.
5. **2.8 + 9.1 + 9.2** → cost is impossible today, and correct cost needs cache-write dimensions
   split by TTL with reasoning tokens treated as a subset.
6. **3.4 (total telemetry loss)** → accounting is written at the invocation boundary, never assembled
   by a parent promise.
7. **8.10 (no money convention)** → the plan establishes one rather than inheriting it.

`PLAN COMPLETE` · `IMPLEMENTATION NOT STARTED`
