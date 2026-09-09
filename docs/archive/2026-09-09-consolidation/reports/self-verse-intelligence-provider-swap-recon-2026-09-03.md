# Self-Verse Intelligence Provider Swap Recon

Date: 2026-09-03  
Scope: read-only architecture and cost recon for moving Self-Verse generation from Anthropic to OpenAI  
Implementation status: **not implemented**, as requested

## Executive summary

**Verdict: Rora cannot switch Self-Verse generation from Anthropic to OpenAI through environment changes alone. Code changes are required.**

The architecture is close to supporting a contained swap because the planner depends on one normalized `generateStructured(...)` seam. Everything above that seam—route contract, prompt construction, plan assembly, validation, resolver, recipe adapters, Supabase persistence, and frontend response handling—can remain unchanged if the seam's public contract is preserved.

The seam itself is not provider-neutral in its implementation:

- it imports only `@anthropic-ai/sdk`;
- configuration means only “`ANTHROPIC_API_KEY` is present”;
- it always constructs an Anthropic client;
- it calls `messages.create` with Anthropic request fields and content-block shapes;
- it interprets Anthropic stop reasons, errors, response blocks, and usage fields;
- its default models and effort-capability test are Claude-specific.

`RORA_INTELLIGENCE_PROVIDER=anthropic` exists, but Self-Verse generation does not read it. Adding `OPENAI_API_KEY`, changing that provider variable to `openai`, or setting a GPT model name is therefore insufficient and, depending on the combination, either does nothing, makes `/verses/generate` return 503, or sends an OpenAI model ID to Anthropic.

There is one immediate config-only cost lever: keep Anthropic and set the existing per-call `TRANSLATION_MODEL_RECIPE`, `TRANSLATION_MODEL_STRUCTURE`, and `TRANSLATION_MODEL_FRAMING` overrides to evaluated cheaper Claude models. That is a model-tier change, not an OpenAI provider swap.

The swap does **not** require a database migration. It does require a provider-aware client/adapter, an OpenAI SDK dependency, OpenAI request/response normalization, provider-aware configuration and health reporting, shared-consumer compatibility work, and dual-provider contract/live evaluation before the default changes.

## Scope note

`docs/parking2.md` currently ends at line 57 in the middle of its required search-term code block. It is also a pre-existing modified worktree file. This recon follows every available objective and scope instruction through that point and does not modify the brief. No missing continuation was inferred as authority for implementation.

## Status classification

### Fixed

None. The brief explicitly prohibits implementing the migration.

### Recon completed

- Traced the active UI request through generation, provider invocation, parsing, validation, deterministic resolution, Supabase persistence, post-create steps, visuals, and response handling.
- Triaged repository matches for the required Anthropic, Claude, OpenAI, model, provider, intelligence, completion, and `messages.create` terms.
- Identified all runtime consumers of the shared structured-generation seam.
- Compared the current Anthropic wire contract with the OpenAI Responses/Structured Outputs contract.
- Identified the minimum implementation, testing, rollout, and observability work.

### Partially fixed

None. No runtime, configuration, dependency, test, or database changes were made.

### Deferred

- Provider-adapter implementation and dependency changes.
- Inspecting the actual deployed Railway environment; this recon can inspect the ignored local backend `.env`, but that file is not proof of current deployment variables.
- Paid OpenAI bakeoff/live proof and model selection.
- Exact observed cost-per-Self-Verse, because the success log does not emit the per-call token telemetry the planner already collects.
- Credential rotation/removal for the local plaintext environment backups noted below.

### Audit mismatches

1. **Provider selector mismatch:** the control-plane contract declares `RORA_INTELLIGENCE_PROVIDER`, while Self-Verse and aesthetic naming ignore it and check only `ANTHROPIC_API_KEY`.
2. **Health truth mismatch after a swap:** `telemetryCollector` uses the Anthropic-only configuration check, so it would report OpenAI as unavailable even if an OpenAI path were added elsewhere.
3. **Registry naming mismatch:** the shared provider system is displayed as “Anthropic (model provider)” even though its description claims a configured provider behind translation and naming.
4. **Cost-observability mismatch:** planner telemetry records model, wall time, and token usage for every call, but the route's success log keeps only one model value and attempt count.
5. **Local config/documentation mismatch:** there is no checked-in backend `.env.example` documenting the provider and per-call model variables.
6. **Local secret-hygiene issue:** ignored plaintext `.env` backup files contain provider credential material. They are not tracked by Git, and no value is reproduced here, but the credential should be rotated and the backups securely removed in a separately authorized security action.
7. **Brief completeness:** `docs/parking2.md` is truncated mid-list, as described in the scope note.

## Active Self-Verse intelligence path

```text
VerseGenerateFlow
  -> POST /verses/generate
  -> auth + hourly rate limit + multipart parsing
  -> identity validation + slug check + moderation
  -> generatePlan(description)
       -> recipe classification
       -> structure + framing in parallel
       -> presentation overrides
       -> assemble + validate; retry affected sections once
       -> shared modelProvider.generateStructured
            -> Anthropic.messages.create
            -> stop/error handling
            -> text extraction + JSON.parse
            -> normalized model/wall-time/token usage
  -> resolvePlan(validated plan, human identity, actor, recipe adapter)
       -> createVerseInstance
       -> Design Studio dry-run/repair/apply
       -> recipe-specific empty scaffolding/identity steps
  -> apply uploaded creation visuals
  -> 201 response -> navigate to the created Verse
```

### 1. User and request entry point

The active UI is `rora-frontend/src/pages/VerseGenerateFlow.jsx`. It describes itself as the sole mounted user-facing creation flow for Reader, Showcase, and Channel Hub (`:16-19`). It sends:

- human-owned `name`, `slug`, `privacy`, and `description`;
- optional `replacesVerseId` for rerolls;
- optional hero/background/search image files and image positions.

The request is `POST /verses/generate` (`VerseGenerateFlow.jsx:176-204`). The UI does not send `recipeHint`, so normal interactive creation asks the model to classify the recipe. The success response's `navigateTo` is used to enter the Verse (`:263-272`).

The legacy manual `VerseCreatorFlow.jsx` still posts to `/verses/create` (`:1753-1763`) but is not mounted from the current creator. That path does not invoke the intelligence planner.

The backend mounts `translationRoutes` before the direct `/create` handler (`backend-logic/verseArch/verseController.js:250-256,285`). The route is authenticated and rate-limited to 10 attempts per user per hour (`translationRoutes.js:40-50,270-278`).

### 2. Pre-spend gates

`backend-logic/verseArch/translation/translationRoutes.js` keeps deterministic failures ahead of model spend:

- validates name, slug, explicit privacy, and a description capped at 1,000 characters (`:191-240`);
- checks `modelProvider.isConfigured()` (`:297-302`);
- checks slug availability (`:304-310`);
- moderates the human-owned name and slug through the existing moderation authority (`:312-331`);
- on reroll, attempts to discard the previous Verse after cheap gates but before model spend (`:333-349`);
- validates the optional recipe hint, then calls `generatePlan(...)` (`:351-375`).

The creation authority later re-validates and moderates the complete builder configuration, including model-authored tagline/description fields (`backend-logic/verseArch/verseService.js:16733-16762`). The provider swap must not weaken or bypass either moderation boundary.

### 3. Prompt construction and model call count

`backend-logic/verseArch/translation/core/planner.mjs` is provider-neutral. It receives a provider object with `generateStructured(...)` and constructs four structured jobs for the active, no-hint flow:

| Call | Purpose | Effort | Output ceiling | Model selector |
|---|---|---:|---:|---|
| Recipe | Sufficiency + Reader/Showcase/Channel Hub classification | low | 2,000 | `TRANSLATION_MODEL_RECIPE` |
| Structure | Closed-menu layout, tone, palette, and preset choice | low | 4,000 | `TRANSLATION_MODEL_STRUCTURE` |
| Framing/content | Tagline, Verse description, display name/bio, empty-container labels | high | 16,000 | `TRANSLATION_MODEL_FRAMING` |
| Overrides | Bounded accents against the selected preset | low | 4,000 | `TRANSLATION_MODEL_STRUCTURE` |

Evidence: `planner.mjs:618-630,686-727,750-772`.

Structure and framing run in parallel by default, reducing latency but not call count (`:585-589,710-729`). A successful normal creation therefore makes four provider calls; a caller-supplied valid recipe hint makes three. Clarify/out-of-scope/unresolved classification stops after one call.

The validator retries only affected sections once (`:774-863`). The maximum path is seven provider calls without a recipe hint: four initial calls plus structure retry, override regeneration, and content retry. The stated token values are generation ceilings, not observed token use and not a cost forecast.

The prompts are dynamically assembled from the registered adapters and live choice spaces. The three adapters are Reader, Showcase, and Channel Hub (`core/registry.mjs:13-17`). User text is fenced as data (`planner.mjs:492-506`). The framing prompt explicitly prohibits authored works, posts, bodies, and messages (`:430-489`).

### 4. Current provider/client/API path

`backend-logic/verseArch/translation/core/modelProvider.mjs` is the decisive seam:

- imports `@anthropic-ai/sdk` (`:26`);
- defaults to `claude-opus-5` (`:28-35`);
- considers the provider configured only when `ANTHROPIC_API_KEY` is present (`:58-68`);
- constructs only `new Anthropic(...)` (`:70-83`);
- chooses per-call model overrides but has no provider selector (`:85-151`);
- calls `client().messages.create(...)` with `max_tokens`, `system`, Anthropic `messages` blocks, and `output_config.format` (`:174-209`);
- handles Anthropic SDK rate/auth errors and Anthropic `stop_reason` values (`:210-249`);
- joins Anthropic text blocks and parses JSON (`:251-261`);
- normalizes model, wall time, and input/output/cache token usage (`:263-275`).

No direct `api.anthropic.com` literal is needed because the SDK owns the HTTP endpoint. `backend-logic/package.json:99-122` includes `@anthropic-ai/sdk` and does not include `openai`.

The exported `modelProvider` object is deliberately small (`modelProvider.mjs:278-288`). Preserving this public interface is what keeps the rest of the translation architecture unchanged.

### 5. Parsing, plan assembly, and security boundary

The provider returns `{ raw, parsed, model, wallMs, usage }`. The planner retains per-call telemetry and explicitly assembles recognized fields into a new plan object rather than forwarding model objects (`planner.mjs:523-564,616-630,724-727,758-766`).

`planSchema.mjs` excludes the human-controlled Verse name, slug, and privacy from the model plan (`:1-16`). It also defines exact keys and rejects authored-content concepts (`:68-103`).

`planValidator.mjs` is the actual security boundary, not provider-side JSON Schema. It:

- recursively rejects authored-content keys;
- rejects unknown keys and validates the recipe contract, live choice space, coordinates, bounds, and content;
- constructs and freezes a fresh normalized plan;
- brands valid plans in a private `WeakSet` so a caller cannot forge validation.

Evidence: `planValidator.mjs:505-577`. The resolver refuses any unbranded plan (`resolver.mjs:379-408`). These controls are provider-independent and should not change during the swap.

### 6. Deterministic resolver and persistence

`backend-logic/verseArch/translation/core/resolver.mjs` contains no model and no direct database writes. It runs a fixed sequence: create, presentation, then adapter-declared steps (`:1-41,410-444`).

Creation uses the existing `createVerseInstance` service through a request bridge, with a field-by-field adapter-built configuration (`:161-205`). The service:

- rechecks slug, moderation, compile, and validation;
- normally calls the Supabase RPC `create_verse_with_recipe_instance`, which atomically creates the `verses` and `verse_recipe_instances` records and starter room/channel records (`verseService.js:16941-16990`; `verseModel.js:3225-3269`);
- falls back to existing sequential inserts if the RPC is unavailable (`verseService.js:16994-17080`);
- restamps the compiled payload with the allocated Verse ID and creates the owner subaccount/membership (`:17106-17120`);
- canonicalizes/activates under the existing Config Core flags (`:17214-17276`);
- records recommendation history, emits the creation event, invalidates the recommendation snapshot, and returns the authoritative creation response (`:17278-17329`).

Presentation bootstraps the live Config Core revision, expands the selected preset and overrides, dry-runs validation, repairs contrast within bounded rounds, and applies through Design Studio (`resolver.mjs:208-337`). Config Core writes through the `apply_verse_config_mutation` Supabase RPC rather than direct tables (`configCore/configCoreModel.js:1-59`).

Recipe-specific downstream work is also provider-independent:

- Reader updates the curator identity, then creates bodyless, owner-only draft records solely to materialize named topic containers (`recipes/reader/index.mjs:214-317,358-375`).
- Showcase has no post-create adapter steps; its supported generated fields are carried by creation and presentation (`recipes/showcase/index.mjs:230-280`).
- Channel Hub creates empty named channels in the starter-created public room (`recipes/channelHub/index.mjs:186-243,281-296`).

Uploaded visuals are applied after successful resolution. If presentation, adapter work, or visual application fails after creation, the lifecycle authority attempts to discard the new Verse. This is a terminal-state cleanup, not a rollback of every successful write (`resolver.mjs:340-360,445-473`; `translationRoutes.js:454-479`).

The public 201 response remains `{ ok, verseId, slug, navigateTo, summary, plan, recipeId, recipeLabel, choices, adjustments, visuals }` (`translationRoutes.js:501-518`). A provider change does not require changing it.

## Provider dependency inventory

### Runtime dependencies that must be considered

| Consumer | Relationship to the seam | Swap consequence |
|---|---|---|
| Self-Verse planner | Direct default consumer | Primary migration target. Its four schemas are closed and currently mark all properties required, which is favorable for OpenAI Structured Outputs, but still needs real compatibility proof. |
| Aesthetic naming | Imports the same `generateStructured` and config check | Its image block is Anthropic-shaped. An OpenAI path must centrally translate it or this fallback naming call stops working. |
| Observer/control-plane analysis | Imports the same `generateStructured` | It explicitly rejects every provider except `anthropic`; its schema also has optional properties that are incompatible with strict OpenAI Structured Outputs unless made nullable-required or handled provider-specifically. |
| Observer telemetry collector | Uses the same config check | Would report false `unavailable` for an OpenAI-only configuration. |
| Control-plane system registry | Describes the shared provider | Hardcoded Anthropic display name becomes false. |

#### Aesthetic naming details

`backend-logic/verseArch/aestheticNaming/aestheticNamingService.js:33-38,143-194` sends one representative image plus text through the seam using this Anthropic content shape:

```js
{ type: "image", source: { type: "url", url } }
{ type: "text", text: userPrompt }
```

It uses `CALL_KIND.NAMING`, low effort, a 400-token ceiling, and defaults to Claude Haiku 4.5. Failures deliberately return `null` and keep the existing fallback name (`:196-222`). The OpenAI image shape is different and must be normalized in the provider adapter.

#### Observer/control-plane details

`backend-logic/observerArch/intelligenceAdapter.js:14-36` resolves logical fast/reasoning/critical tiers but returns unavailable at `:19-20` for any non-Anthropic provider. It records normalized model, wall time, and usage on success (`:37-59`).

`backend-logic/controlPlaneArch/intelligence.js:65-74,97-123` already models a provider plus logical model tiers. However, `ANALYSIS_SCHEMA` requires only four of its eleven properties (`:163-180`). OpenAI's strict Structured Outputs contract requires all properties to be listed as required; optional values must instead be represented with a nullable union. This is a shared-consumer compatibility change even though Self-Verse schemas themselves satisfy that rule.

### Tooling and tests tied to Anthropic

- `scripts/runTranslationPlanMatrix.mjs`, `scripts/runTranslationV2Matrix.mjs`, and `scripts/runVariantReachabilityLiveProof.mjs` directly require `ANTHROPIC_API_KEY`.
- `tests/runVariantReachabilityAudit.mjs` also directly checks that key.
- `runTranslationV2Matrix.mjs:253-265` hardcodes Claude-only model combinations.
- `tests/controlPlaneObservability.contract.mjs` covers Anthropic and a rejected local provider but has no supported OpenAI case.
- `tests/intelligenceTiers.verify.mjs` performs three real paid calls and should remain deliberate rather than entering the default suite; it needs provider-aware execution when OpenAI support lands.
- Planner and resolver tests inject a fake provider and should remain largely unchanged.

### Non-runtime references

- Historical docs and Vault files containing “Claude” or “Anthropic” are not executable provider dependencies.
- Secret scanners recognize provider-key patterns but do not implement a runtime OpenAI client.
- `supabase/config.toml` references `OPENAI_API_KEY` for local Supabase Studio configuration; it is not the Node backend's generation configuration.
- No production runtime file imports an OpenAI SDK today.

## Configuration truth and config-only failure modes

The ignored local `backend-logic/.env` snapshot has an Anthropic credential and declares Anthropic plus fast/reasoning/critical Claude tiers. It does **not** contain `OPENAI_API_KEY` or any `TRANSLATION_MODEL*`/`AESTHETIC_NAMING_MODEL` override. Because this is machine-local ignored configuration, it is evidence about this checkout only, not proof of Railway production state.

Under that local snapshot, Self-Verse calls fall through to `claude-opus-5` for recipe, structure, framing, and overrides; aesthetic naming alone has a Haiku default. The control-plane tier settings do not affect Self-Verse generation.

| Config-only attempt | Actual current behavior |
|---|---|
| Add `OPENAI_API_KEY` | Ignored by Self-Verse generation. |
| Set `RORA_INTELLIGENCE_PROVIDER=openai` | Self-Verse still uses Anthropic; observer refuses OpenAI as unimplemented; health still checks the Anthropic key. |
| Remove `ANTHROPIC_API_KEY` and keep OpenAI key | `/verses/generate` fails Gate 0 with 503 because `isConfigured()` is false. |
| Set `TRANSLATION_MODEL=gpt-...` while retaining Anthropic key | The GPT identifier is sent to `Anthropic.messages.create`, producing a provider-unavailable failure. |
| Set cheaper valid Claude IDs in `TRANSLATION_MODEL_*` | Works without code changes, but remains Anthropic and needs quality evaluation. |

## Anthropic-to-OpenAI API compatibility map

OpenAI's current Responses API accepts text or image input and can return JSON output. Structured Outputs supplies schema adherence, but its wire format and failure/usage shapes are not drop-in compatible with Anthropic. Official references: [Responses create](https://developers.openai.com/api/reference/cli/resources/responses/methods/create), [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), and [Images and vision](https://developers.openai.com/api/docs/guides/images-vision).

| Concern | Current Anthropic implementation | Required OpenAI normalization |
|---|---|---|
| Client | `new Anthropic({ apiKey })` | `new OpenAI({ apiKey })`, cached separately and selected explicitly. |
| Method | `messages.create(...)` | Prefer `responses.create(...)` or `responses.parse(...)`. |
| System prompt | `system` | `instructions` or a system/developer input item. |
| Text input | Anthropic user `content` string/block | Responses `input`, using `input_text` blocks for multimodal input. |
| Image input | `{type:"image", source:{type:"url",url}}` | `{type:"input_image", image_url:url, detail?...}`. |
| Token ceiling | `max_tokens` | `max_output_tokens`; it includes visible output and reasoning tokens. |
| Reasoning control | `output_config.effort` on supported Claude models | `reasoning: { effort }` only for models that support the requested level. Capability logic must be provider/model-aware. |
| JSON Schema | `output_config.format={type:"json_schema",schema}` | `text.format` with `type`, a schema name, `schema`, and `strict:true`, or SDK parsing helpers such as `zodTextFormat`. |
| Optional schema fields | Anthropic accepts the current observer shape | OpenAI strict output requires every property to be required; emulate optional values with nullable unions. |
| Parsed result | Join text blocks, then `JSON.parse` | Normalize `output_parsed` when using `responses.parse`, or `output_text` plus explicit JSON parsing. |
| Refusal | HTTP 200 + `stop_reason="refusal"` | Detect refusal output/content; a refusal is not guaranteed to match the requested schema. |
| Truncation | `stop_reason="max_tokens"` | Detect `status="incomplete"` and `incomplete_details.reason`, including `max_output_tokens`. |
| Auth/rate errors | Anthropic SDK classes | Map OpenAI auth/rate/status errors into the existing `ModelProviderError` codes and retryability. |
| Usage | `input_tokens`, `output_tokens`, `cache_read_input_tokens` | `input_tokens`, `output_tokens`, `input_tokens_details.cached_tokens`; retain current normalized property names. |
| Model | `message.model` | `response.model`. |
| Storage | No explicit request option today | Send `store:false` unless product/data-governance review deliberately chooses retrievable Responses; separately confirm organization retention controls. |

OpenAI documents both `responses.parse(... text.format: zodTextFormat(...))` with `response.output_parsed` and raw strict JSON Schema. It also documents refusals separately from schema-conforming output. These branches need direct tests; treating every non-parsed result as malformed would lose the existing `REFUSED` versus `TRUNCATED` contract.

## Minimum future implementation surface

### Required code/config work

1. **Make provider selection real while preserving the seam.**
   - Keep `generateStructured(...)`, `ModelProviderError`, normalized return fields, `CALL_KIND`, and the exported `modelProvider` service signatures.
   - Add an explicit provider resolver and separate cached clients.
   - Keep Anthropic as the default until rollout so existing deployments do not change behavior merely by deploying code.

2. **Choose the intended configuration scope.**
   - A single `RORA_INTELLIGENCE_PROVIDER` flip would move Self-Verse, aesthetic naming, and observer analysis together.
   - A safer cost-focused rollout is a new `TRANSLATION_PROVIDER` (defaulting to the current/global provider or `anthropic`) plus an optional provider argument to the seam. The planner can move first, while the observer passes its already-resolved `RORA_INTELLIGENCE_PROVIDER`. Aesthetic naming then needs an explicit decision rather than changing incidentally.
   - This choice is internal configuration; it need not alter any HTTP contract.

3. **Add OpenAI runtime support.**
   - Add the official `openai` Node dependency and lockfile update.
   - Read `OPENAI_API_KEY` only when the selected provider is OpenAI.
   - Add provider-aware default model mappings; never allow a Claude default to leak into an OpenAI request or vice versa.

4. **Normalize the OpenAI request and response.**
   - Map text, multimodal blocks, schema, effort, token ceiling, model, refusals, incomplete status, errors, usage, and wall time as detailed above.
   - Preserve the current safe error messages and never log SDK request headers or credentials.
   - Preserve the current choice that user descriptions are not logged.

5. **Repair shared-provider coupling.**
   - Translate aesthetic naming's image blocks centrally.
   - Make observer analysis pass/use its resolved provider and remove the Anthropic-only refusal when OpenAI is supported.
   - Make observer configuration health provider-aware.
   - Change the registry display label to provider-neutral wording.
   - Adapt or provider-normalize the observer schema's optional fields for OpenAI strict output.

6. **Make live proofs provider-neutral.**
   - Update matrix scripts to select the configured provider/key and accept provider-specific model matrices.
   - Retain explicit Anthropic baselines and add an OpenAI lane rather than overwriting historical comparisons.
   - Add SDK-mocked provider contract tests for request mapping and every normalized response/error branch.

7. **Document deploy variables.**
   - Add a checked-in safe environment example or provider configuration reference covering provider, API key name, model defaults, and per-call overrides.

### Files that should not need behavioral changes

- `rora-frontend/src/pages/VerseGenerateFlow.jsx`
- `verseArch/translation/translationRoutes.js`
- planner prompt logic and public planner result contract
- `planSchema.mjs` / `planValidator.mjs` security rules
- `resolver.mjs` and the three recipe adapters
- `verseService.createVerseInstance` and Supabase persistence services/RPCs
- public `/verses/generate` request/response contract

The Self-Verse planner schemas look compatible with OpenAI's two most visible strict-output rules (all properties required and `additionalProperties:false` on objects). This is a source inspection result, not a substitute for a real call across every schema, including the `anyOf` override value.

## Cost assessment

### What can be stated now

As of 2026-09-03, Anthropic lists Claude Opus 5 base pricing at **$5/input MTok and $25/output MTok**. OpenAI lists GPT-5.6 Luna standard short-context pricing at **$0.20/input MTok and $1.20/output MTok**, and describes Luna as optimized for cost-sensitive workloads. That is a rate-level difference of 25× on input and about 20.8× on output—approximately 96% and 95.2% lower respectively—before caching, service-tier, regional, or model-behavior effects. Sources: [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing), [OpenAI model catalog](https://developers.openai.com/api/docs/models), and [OpenAI pricing](https://developers.openai.com/api/docs/pricing).

This does **not** prove that a Luna-based Self-Verse costs 95% less end to end. Different models can consume different reasoning/output tokens, produce different retry rates, and pass Rora's validators at different rates. Rora also makes four calls per normal creation, not one.

The correct calculation for a successful plan is:

```text
sum over telemetry.calls(
  inputTokens  * selectedModelInputRate / 1,000,000
  + outputTokens * selectedModelOutputRate / 1,000,000
  - applicable cached-input adjustment
)
```

### What cannot be stated from current evidence

The planner captures the inputs needed for this calculation (`telemetry.calls`), but `translationRoutes.js:482-499` logs only `model` and `attempts`. The 201 response also omits telemetry. No checked-in translation matrix result or operational log with per-call token totals was found. Therefore this recon cannot produce an evidence-backed current average, median, or p95 dollar cost per Self-Verse.

### Model-mix recommendation for evaluation, not deployment

OpenAI currently describes GPT-5.6 Luna as the cost-sensitive/high-volume option and GPT-5.6 Terra as the intelligence/cost balance. The first bakeoff should therefore test, at minimum:

- Luna for recipe classification;
- Luna and Terra separately for structure/overrides;
- Luna and Terra separately for framing;
- an all-Luna floor and an all-Terra quality reference;
- the current Anthropic model mix as control.

This is an inference from the workload shape and current official model positioning, not a final model choice. GPT-6 Astra is the current flagship recommendation for the hardest work, but at $10/input MTok and $50/output MTok it conflicts with this migration's cost objective unless an evaluation shows a compensating quality/retry benefit.

The repository's own V2 matrix source labels a Claude Haiku recipe + Sonnet structure/framing combination “recommended” (`runTranslationV2Matrix.mjs:253-265`). That is useful evidence that per-call tiering was intentionally designed, but the result artifact was not found in this checkout, and the local runtime overrides are unset. It should be rerun rather than treated as current production proof.

## Verification and rollout gate for a future implementation

### Pure contract tests

- Existing planner, choice-space, plan-validator, resolver-dry, and core-isolation tests.
- Existing active UI generation logic contract.
- New provider contract tests covering:
  - Anthropic request/response parity;
  - OpenAI text structured output;
  - OpenAI image + text mapping;
  - refusal;
  - incomplete/max-output-tokens;
  - malformed output;
  - auth and rate limiting;
  - provider-specific effort support;
  - usage and cached-token normalization;
  - selected-key and selected-model isolation.
- Control-plane observability test with a supported OpenAI provider and correct health truth.

### Deliberate paid/live matrix

Run the existing prompt/adversarial corpora against explicit Anthropic and OpenAI configurations. Record, per call kind and end-to-end:

- recipe accuracy and clarify/out-of-scope behavior;
- valid-plan rate and retry rate;
- layout/preset diversity rather than safe-default collapse;
- framing bounds and prohibited-content leakage;
- p50/p95 latency;
- input, cached-input, output, and reasoning tokens;
- cost per accepted plan and cost per attempted plan;
- refusal/truncation/error rates;
- aesthetic image naming success;
- observer output parsing and non-executable recommendation guarantees.

### Rollout sequence

1. Ship dual-provider code with Anthropic still the default.
2. Run the provider contract suite and deliberate live matrix.
3. Select per-call OpenAI models from measured quality/cost evidence.
4. Add aggregate operational metrics for call kind, provider, model, tokens, latency, retries, and accepted-plan outcome; do not log user prompt content.
5. Canary only the Self-Verse translation provider if scoped provider configuration is implemented.
6. Compare acceptance, reroll, failure, latency, and cost metrics.
7. Flip the intended scope by environment only after the code and gates exist.
8. Keep an environment-only rollback to Anthropic.

## Recon verification results

All selected pure contracts passed on 2026-09-03. No paid provider call, database mutation, migration, deployment, or production configuration change was performed.

| Command | Result |
|---|---|
| `node tests/translationPlanner.mjs` | PASS — 20 passed, 0 failed |
| `node tests/translationPlanValidator.mjs` | PASS — 55 passed, 0 failed |
| `node tests/translationResolverDry.mjs` | PASS — 27 passed, 0 failed |
| `node tests/translationCoreIsolation.mjs` | PASS — 15 passed, 0 failed |
| `node tests/translationChoiceSpace.mjs` | PASS — 23 passed, 0 failed |
| `node src/pages/__tests__/verseGenerateLogic.contract.mjs` | PASS — 23 passed, 0 failed |
| `node tests/controlPlaneObservability.contract.mjs` | PASS — 20 passed |

The backend tests were run from `backend-logic/`; the UI contract was run from `rora-frontend/`. `npm run verify:intelligence` was deliberately not run because its own header states that it makes three real paid provider calls. Live provider equivalence is correctly classified as deferred rather than implied by pure tests.

## Final verdict

**RED for config-only provider migration.** Rora's current provider variable is descriptive for the control plane, not operative for Self-Verse generation. An OpenAI key/model change alone cannot work.

**GREEN for a contained code migration.** The architecture already has the right boundary: preserve `generateStructured(...)` and its normalized return/error contract, add a real OpenAI adapter behind it, repair the shared consumers and health truth, validate schemas live, and leave route/planner/validator/resolver/persistence contracts intact.

**No database migration is required. No implementation was performed.**

## Evidence index

Primary local evidence:

- `docs/parking2.md:1-57`
- `rora-frontend/src/pages/VerseGenerateFlow.jsx:16-19,176-204,248-272`
- `backend-logic/verseArch/verseController.js:250-256,285`
- `backend-logic/verseArch/translation/translationRoutes.js:40-50,191-240,270-375,404-518`
- `backend-logic/verseArch/translation/core/planner.mjs:102-237,430-564,578-863`
- `backend-logic/verseArch/translation/core/modelProvider.mjs:26-288`
- `backend-logic/verseArch/translation/core/planSchema.mjs:1-106`
- `backend-logic/verseArch/translation/core/planValidator.mjs:505-577`
- `backend-logic/verseArch/translation/core/resolver.mjs:1-41,161-337,379-475`
- `backend-logic/verseArch/translation/core/registry.mjs:13-62`
- `backend-logic/verseArch/translation/recipes/reader/index.mjs:214-375`
- `backend-logic/verseArch/translation/recipes/showcase/index.mjs:230-280`
- `backend-logic/verseArch/translation/recipes/channelHub/index.mjs:186-296`
- `backend-logic/verseArch/aestheticNaming/aestheticNamingService.js:33-88,143-222`
- `backend-logic/observerArch/intelligenceAdapter.js:1-60`
- `backend-logic/observerArch/collectors/telemetryCollector.js:55-84`
- `backend-logic/controlPlaneArch/intelligence.js:45-123,163-205`
- `backend-logic/controlPlaneArch/systemRegistry.js:675-690`
- `backend-logic/verseArch/verseService.js:16705-16762,16941-17080,17106-17329`
- `backend-logic/verseArch/verseModel.js:3215-3269`
- `backend-logic/verseArch/configCore/configCoreModel.js:1-59`
- `backend-logic/scripts/runTranslationV2Matrix.mjs:28-42,104-124,247-310`
- `backend-logic/package.json:99-129`
- ignored local `backend-logic/.env` key presence/model variables, inspected without reproducing credential values

Current official provider references consulted:

- [OpenAI Responses API create reference](https://developers.openai.com/api/reference/cli/resources/responses/methods/create)
- [OpenAI Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs)
- [OpenAI images and vision guide](https://developers.openai.com/api/docs/guides/images-vision)
- [OpenAI model catalog](https://developers.openai.com/api/docs/models)
- [OpenAI API pricing](https://developers.openai.com/api/docs/pricing)
- [Anthropic API pricing](https://platform.claude.com/docs/en/about-claude/pricing)

Read-only commands used included focused `rg`/`rg --files`, `git diff -- docs/parking2.md`, `git status --short`, `git ls-files`, line-numbered source inspection, masked key-presence checks, and the pure verification commands recorded above. No credential value is reproduced in this report.
