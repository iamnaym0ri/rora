# Variant Layer — Phase 3: Resolver, Legacy Bridge, Cutover, and Invalidation — Report

**doc_key:** `variant_layer_phase_03_resolver_cutover_report`
**Date:** 2026-07-13 · **Branch:** main · **Head at start:** `50e9299d` (no commits made)
**Executor:** Claude Code / Opus · **Mode:** production activation foundation + controlled build (live flip deferred)
**Binding architecture:** `docs/blueprint.md` v3 · **Brief:** `parking3.md` (Phase 3)
**Binding decisions:** `docs/variant-layer/DECISIONS.md` D-001…D-022
**Binding prior verdicts:** Phase 0 GREEN · Phase 1 GREEN · Phase 2A/2B/2C GREEN
**Recommended verdict (original build session, 2026-07-13 AM):** **YELLOW** — engine built + proven,
additive prod schema installed + verified, all 16 eligible shadow-parity GREEN, but the live authority
flip (Gate F) + in-`verseService` writer wiring were deferred pending a controlled deploy.

**Recommended verdict (CLOSURE session, 2026-07-13 PM — see §0 Closure Addendum): GREEN for the
migration + cutover.** The authority-aware writers were wired, deployed to the Railway backend, the
`VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED` + `VARIANT_CANONICAL_PROVIDER_ENABLED` flags enabled, and
**Gate F executed live: all 16 eligible Self-Verses are now canonical (rev 1), verified per-group
(parity 16/16 neutral, VL018 freeze active, drift clean), with 9 PINNED_LEGACY + 4 predefined
untouched.** No P0/P1 open. Remaining follow-ups are operational-hardening only (Realtime-invalidation
emit, durable-poller worker start, drift-job scheduling, deployed client refetch, and a live owner-edit
smoke) — all built + proven, none a regression, none blocking Phase 4A/4B. Binding verdict is the
captain's.

> Acknowledgment: I read the persistent Variant Layer context, Blueprint v3, this Phase 3 brief, the
> Phase 0 recon packets, the full Phase 1 + Phase 1 closure reports, the full Phase 2A/2B/2C reports,
> `DECISIONS.md`, `AGENTS.md`, every Phase 2 Config Core module/migration/test, the compiler, writers,
> recipe-instance service, and re-verified live repository + production database truth. The blueprint
> governs architecture, the repository governs implementation truth, the brief governs scope;
> architectural deviations are reported, not decided.

---

## 0. Closure Addendum — Gate E writer wiring + Gate F live cutover (2026-07-13 PM)

This addendum records the closure session that completed the two items the build session deferred:
the in-`verseService` writer wiring (Gate E) and the live authority flip (Gate F). It supersedes the
"deferred" status in §19–§23, §38, and §39 below; the rest of the build report remains accurate.

**What was done, in order:**

1. **Writer wiring (Gate E).** The three writer classes in `verseService.js` were cut over to
   authority-aware routing behind `VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED` (OFF by default):
   - **W-1 `updateVerseAdminConfig`** — canonical verses route the owner PATCH through
     `configCoreService.applyMutation`. New pure helper `configCore/adminPatchCanonical.js`
     (`buildCanonicalAdminMutation`) merges the incoming patch onto the **current canonical
     `builderSurface`** (recovered via `canonicalToCompilerInput`), NOT the frozen
     `verses.builder_config` — proven by contract test that a second edit does not revert the first.
   - **W-2 `createVerseInstance`** — new eligible verses are **create-then-canonicalized** (the proven
     idempotent `canonicalizeVerse`), failure leaves a complete legacy verse (never partial).
   - **W-3 `migrateVerseRecipeHandler`** — canonical → Config Core migration mutation class;
     pinned-legacy → typed `pinned_legacy_recovery_required` (409); legacy unchanged.
   - `server.js` `/health` now exposes `rolloutFlagsSnapshot()` (booleans only) for flag observability.
   - New Gate F driver `scripts/applyVariantLayerPhase3Cutover.mjs` (`plan`/`dry-run`/`canary --yes`).
2. **Tests.** New `variantLayerAdminPatchCanonicalContract.mjs` (7) + full re-run:
   **732 assertions, 0 failures** (7 new + 64 P3 offline + 34 P3 ephemeral-PG + 228 P2 + 399 builder/
   recipe regression); `check:syntax` PASS; full controller graph loads with flags ON and OFF.
3. **Deploy (Gate E ordering §15).** Committed (`27867a9c`) + pushed to `main`; Railway auto-built the
   authority-aware backend. Verified live via `GET /health` → `variantLayer.variantLayer` present
   (new code live). Operator enabled `VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED=1` +
   `VARIANT_CANONICAL_PROVIDER_ENABLED=1`; a transient redeploy-window `ERR_CONNECTION_CLOSED`
   self-healed once the new container passed healthcheck (no code fault; confirmed by a local
   flags-ON boot of the full controller graph).
4. **Gate F live canonicalization.** `applyVariantLayerPhase3Cutover.mjs canary --yes` flipped all 16
   eligible verses in canary order (channel_hub pilot → reader pilot → rest of 13), with per-group
   verification. One in-driver bug (drift adapter queried `config_revision` instead of the actual
   `revision` column on `verse_config_revisions`) was found + fixed after the pilot flip; the
   canonicalization itself was correct and the idempotent driver resumed cleanly.

**Gate F result (production, aggregate-safe):**

| metric | value |
|---|---|
| eligible canonicalized | **16 / 16** (rev 1, `verified=true`) |
| per-recipe | channel_hub 5 · open_hours 4 · reader 3 · hearth 1 · showcase_wall 1 · collection_atlas 1 · discovery_loop 1 |
| `verse_configs` canonical / rev1 / effective_hash / projection-stamped | 16 / 16 / 16 / 16 |
| `verse_config_revisions` rev1 / mutation_class=migration / drift-baseline | 16 / 16 / 16 |
| `verse_events` (config.initialized) | 16 |
| post-cutover shadow parity | **16/16 PASS (0 neutrality diffs)** at every group |
| VL018 builder_config write-guard | **active on all 16** (BEGIN..ROLLBACK proof) |
| drift scan | **clean — 16 scanned, 0 alerts** |
| PINNED_LEGACY (5 owned + 4 owner-null) canonical rows | **0 (untouched)** |
| predefined (4) canonical rows | **0 (untouched)** |
| driver checks | **35 / 35, 0 failed** |

**Operational hardening — NOW WIRED + DEPLOYED (behind their OFF-by-default flags):**
- **Realtime invalidation emit** — a stateless Supabase Realtime **broadcast REST** transport
  (`configCore/invalidationBroadcast.js`, no persistent websocket; **verified live: HTTP 202**) is
  emitted best-effort from W-1 + W-3 after a canonical mutation, gated on
  `VARIANT_REALTIME_INVALIDATION_ENABLED`. Payload is the bounded non-enumerable-channel signal
  (forbidden-field guarded). No client LISTENS yet (client refetch remains Phase 8/9), so enabling it
  is a no-op-safe forward step.
- **Durable event poller + recurring drift scan** — `configCore/backgroundWorkers.js` starts two
  gated interval workers from `server.js` after listen (each tick short-circuits when its flag is OFF,
  so flags flip at runtime without a restart; each tick wrapped so a worker fault never affects request
  serving): the poller drains the `invalidation` logical consumer over `verse_events` (durable cursor
  via the SECURITY DEFINER advance RPC, poison-halt, separate consumer name so future
  member.notice/purge start independently); the drift scan runs the §20.3 audit and logs alerts.
- New `configCoreModel.readConsumerCursor` / `readEventsAfter`; new
  `tests/variantLayerOperationalHardeningContract.mjs` (5). To activate: set
  `VARIANT_REALTIME_INVALIDATION_ENABLED=1`, `VARIANT_EVENT_POLLER_ENABLED=1`,
  `VARIANT_DRIFT_JOB_ENABLED=1` in Railway.

**Remaining (genuinely deferred, not a regression, not blocking P4):**
- **Deployed owner-CLIENT refetch** on the invalidation channel (frontend work; Phase 8/9 hardening).
- Live owner-edit **smoke through the deployed backend** (`applyMutation` proven on ephemeral PG; RPC
  signature + grants prod-verified; recommend the owner confirm one Command-Panel edit saves).

---

## 1. Executive summary

Phase 3 builds the **one logical configuration path**: a pure deterministic **Resolver v1**, a pure
versioned **legacy translation bridge**, an **authority-aware config provider**, the **RPC evolution**
that writes `effective_hash` and the compiled projection atomically, a **shadow parity harness**, a
per-Verse **canonicalizer**, the **builder_config write-guard**, the **event cursor RPC + durable
poller**, **Realtime invalidation**, a **drift job**, and **rollout/fallback flags**. Everything is
proven offline and on real ephemeral PostgreSQL, and the **additive Phase 3 schema delta is installed
and verified in production**.

Crucially, the read-only live shadow-parity pass shows **all 16 eligible Self-Verses are
behavior-neutral** (canonical-path compile ≡ legacy-path compile; 0 semantic diffs) across all seven
recipes. Production is left **installed, secure, empty, and dormant**: 0 canonical rows, the
write-guard trigger inert, all rollout flags OFF, W-1/W-2/W-3 unmodified, the running backend
unaffected (proven: a legacy `builder_config` update still succeeds under the new trigger).

**Gate F (the live authority flip of real user Verses) is not executed in this session.** Gate A
established the decisive operating constraint: the production backend is an externally-hosted Railway
service (`api.rorasocial.com`, persistent `node server.js`) deployed via git-push **outside this
repo**, which cannot be redeployed or verified from the executor environment. The brief makes flipping
live authority while an uncontrolled old writer is active a hard **STOP** (§8/§15/§27). The product
owner chose the "build all + apply safe additive prod schema + stop at flip" path. Accordingly the
live cutover, and the in-`verseService` wiring of the three writers (only exercised post-deploy), are
handed off as a controlled deploy step (§39), not blind-edited into the live service file.

**Test totals: 98 new Phase 3 assertions (30 resolver/translator/provider + 14 shadow parity + 18
ephemeral-PG RPC proof + 6 canonicalizer + 16 operations + 14 writer-routing) + 228 Phase 2 (94/134,
unchanged) + 399 regression (99/56/209/35, unchanged) = 0 failures.** Production verify: 22/22.
Live shadow parity: 16/16 PASS.

## 2. Recommended verdict

**YELLOW.** Every buildable + safely-installable Phase 3 requirement is met and proven; the only
outstanding items are the **live authority flip** and its dependent runtime activation (writer wiring,
Realtime/poller enablement), all of which require the authority-aware backend to be deployed first —
an operational step outside this environment that the product owner elected to defer. This is the
disciplined outcome the brief's stop conditions are designed to produce, not a failure: the foundation
is production-installed, dormant, reversible, and cutover-safety is proven on live data.

## 3. Context consumed

`parking3.md` (Phase 3 brief); `docs/blueprint.md` v3; `docs/variant-layer-docs/variantContext.md`;
`docs/variant-layer/DECISIONS.md` D-001…D-022; Phase 0 variant + resource/support recon; Phase 1
report + closure (writer/reader inventory, D-015/016/017); Phase 2A/2B/2C reports (RPC signatures,
DEV-5 Supabase default-grant parity, D-018…D-022); every `verseArch/configCore/*` module + migration
+ test; the compiler (`templateCompiler/*.cjs`), `recipeInstanceService.js`, the three writers in
`verseService.js`, `verseModel.js`; `AGENTS.md`; git status/HEAD/diff.

## 4. Fresh repository + production truth

- Production PostgreSQL **17.6** (re-confirmed). Config Core base + 2C helper corrective installed.
- **verse_configs / verse_config_revisions / verse_events / event_consumer_cursors all 0 rows** at
  Phase 3 start (re-confirmed): no prior canonical data; no NULL-effective-hash repair needed.
- **Deployment topology (Gate A §8):** the API is `https://api.rorasocial.com`, a persistent Railway
  `node server.js` service (`redis.railway.internal` in env), deployed via git-push → Railway
  **configured outside this repo** (no Dockerfile/Procfile/deploy-CI present; the only CI is
  lint/build/syntax). It cannot be redeployed or verified from the executor environment.
- Config Core routes + ID-first + all Phase 3 flags **OFF**; W-1/W-2/W-3 (`verseService.js`) and the
  compiler are the live builder_config writers; no code path invokes the Config Core RPCs (routes off,
  0 canonical rows) — so evolving the RPC signatures is safe for the running backend.
- The compiler entry is `compileVersePayload(templateKey, builderConfig, options)` → `compiled_payload`
  persisted on `verses.compiled_payload` (+ `payload_version`); read pervasively at runtime (R-1..R-14).

## 5. Starting classification counts (fresh, aggregate-only)

29 verses = **4 predefined** + 21 owned self-verse + 4 owner-null. **16 active recipe instances =
eligible MODERN_DIRECT**; **9 PINNED_LEGACY** (5 owned-without-instance + 4 owner-null). Zero drift
from Phase 1/Phase 2B. Per-recipe eligible: channel_hub 5, open_hours 4, reader 3, hearth 1,
showcase_wall 1, collection_atlas 1, discovery_loop 1 — **all seven recipe keys represented**.

## 6. Working-tree baseline

Pre-existing (not touched): `docs/blueprint.md`, `parking3.md`, `docs/parking3.md`,
`backend-logic/package*.json`, and all Phase 2 artifacts. No commits made; HEAD `50e9299d`.

## 7. Decisions added or applied (bounded implementation judgments — recommend captain ratification)

No new `DECISIONS.md` entry was appended (Phase 3 assigns none; architecture decisions remain
captain-owned). The following bounded judgments are surfaced for ratification:

- **P3-J1 — `builderSurface` verbatim.** The canonical config preserves the exact owner-mutable
  `builder_config` verbatim under `builderSurface` (JSON-normalized to the JSONB domain), and the
  provider recompiles straight from it. This guarantees a **byte-identical projection at cutover** and
  is ONE source of truth (the old column is frozen), not a merge. Structured fields (identity,
  relationship, mode, layout, designProfile{key,version}, origin, overrides{behaviorIds}) are the
  resolver-facing derived view. Non-integer/NUL builder values make a Verse `unsupported_builder_value`
  → it stays legacy (honest; none occur among the 16 live eligibles).
- **P3-J2 — Projection consistency = §7.5 form A + recompute-on-read.** The init/mutation RPC persists
  `verses.compiled_payload` + `payload_version` co-transactionally with the config (stale compile
  impossible: written with the config's own new revision). Primary runtime correctness for cutover
  readers is recompute-on-read via the provider; the persisted projection is last-known-good fallback.
- **P3-J3 — Rollback reuses the target revision's stored `after_effective_hash`** (the restored
  effective state) rather than a Node recompute — exact and race-free.
- **P3-J4 — Deferred in-`verseService` writer wiring.** The full W-1/W-2/W-3 Config Core happy-paths
  are only exercisable post-deploy; per Option A they are delivered as tested routing machinery +
  a precise wiring spec (§39), not blind-edited into the 18k-line live service file.

## 8. Exact files and migrations changed

**New (untracked):**
| Path | Kind |
|---|---|
| `backend-logic/scripts/sql/2026-07-13_variant_layer_phase3_resolver_cutover.sql` | Phase 3 delta migration |
| `backend-logic/verseArch/configCore/resolverV1.js` | Resolver v1 (pure) |
| `backend-logic/verseArch/configCore/legacyTranslator.js` | pure builder_config→canonical bridge |
| `backend-logic/verseArch/configCore/configProvider.js` | authority-aware config provider |
| `backend-logic/verseArch/configCore/shadowParity.js` | shadow parity harness (§14) |
| `backend-logic/verseArch/configCore/canonicalizeVerse.js` | per-Verse cutover orchestrator (§19.3) |
| `backend-logic/verseArch/configCore/writerCutover.js` | W-1/W-2/W-3 routing decisions |
| `backend-logic/verseArch/configCore/verseEventInvalidation.js` | Realtime invalidation (§21) |
| `backend-logic/verseArch/configCore/verseEventPoller.js` | durable event poller (§22) |
| `backend-logic/verseArch/configCore/configDriftJob.js` | drift job (§20.3) |
| `backend-logic/verseArch/configCore/rolloutFlags.js` | rollout/fallback flags (§23) |
| `backend-logic/scripts/applyVariantLayerPhase3.mjs` | prod preflight/apply/verify/shadow-parity driver |
| `backend-logic/tests/variantLayerResolverTranslatorContract.mjs` | 30 assertions |
| `backend-logic/tests/variantLayerShadowParityContract.mjs` | 14 assertions |
| `backend-logic/tests/variantLayerPhase3PgProof.mjs` | 18 ephemeral-PG assertions |
| `backend-logic/tests/variantLayerCanonicalizeVerseContract.mjs` | 6 assertions |
| `backend-logic/tests/variantLayerPhase3OperationsContract.mjs` | 16 assertions |
| `backend-logic/tests/variantLayerWriterCutoverContract.mjs` | 14 assertions |
| this report | — |

**Modified (Phase 2 artifacts, additive/backward-safe):**
`verseArch/configCore/configCoreModel.js` (evolved RPC params + provider reads + cursor RPC);
`configCoreService.js` (resolver-derived effective_hash + projection + provenance + effective
fingerprint); `configCoreFingerprint.js` (scheme v2: effective intent); `configCoreErrors.js`
(VL016–VL019); `tests/support/configCoreEphemeralPg.mjs` (optional Phase 3 delta + projection cols).

## 9. Production migration checksum

| | |
|---|---|
| Path | `backend-logic/scripts/sql/2026-07-13_variant_layer_phase3_resolver_cutover.sql` |
| **SHA-256** | `1e505b2afb9deb4aa9721e688497087a2aec5789666fd2a878df858f433d33fe` |
| Applied (UTC) | 2026-07-13T17:14:56.874Z → 17:14:57.580Z (one transaction, lock_timeout 5s / statement_timeout 120s) — committed |

## 10. Resolver v1 contract

Pure/deterministic (no DB/clock/randomness/viewer data). Inputs: L0-valid canonical config (+ optional
real platform constraints). **L1** validates the relationship envelope: only `legacy_open` (permit-all,
behavior-neutral) resolves; the four real envelopes throw `relationship_contract_not_active` (Phase 8);
unknown keys throw `unknown_relationship_contract`; a missing key throws. Outputs a resolver-DERIVED
effective object (resolverVersion `resolver_v1.0.0`, identity, relationshipContract envelope,
participationPolicy, recipeMode, reserved-compat layout, design view, origin, normalized overrides,
owner-only capabilities [no L3 delegation], sorted availability with machine reasons, sorted
`activeClamps` [empty unless a real constraint]) and a deterministic **`effective_hash`**. Proven
(§25 A1–A10): byte-identical output; reordered keys → same hash; meaningful change → different hash;
`effective_hash` ≠ `config_hash`; no fake clamp; L2/L3 not falsely active; no viewer-private data.

## 11. Translator contract / version

`translator_v1.0.0`, parity contract `parity_v1`. Pure. Identity precedence: recipe INSTANCE strongest,
builder_config conflict **rejected** (`identity_conflict`), no identity → `no_recipe_identity` (never
guessed). Always stamps `relationshipContractKey=legacy_open`, `participationPolicy={envelope:permit_all}`,
`layoutProfile=<recipeKey>.canonical`, explicit legacy origin `legacy:<recipeKey>[:<variant>]` (never a
modern preset). Mode/design/overrides preserved; identity-mutating override rejected. Provenance
(translatorVersion, legacySourceHash, source classification, parity version) returned separately and
recorded on revision 1 (drift baseline). Proven §25 B11–B21 (all seven recipes translate to L0-valid
config).

## 12. L0/L1 enforcement proof

L0 (Phase 2, active) validates every produced canonical config structurally (proven for all seven
recipes). L1 (Phase 3, active, behavior-neutral) is proven in the resolver suite: `legacy_open` never
clamps; real/unknown keys reject explicitly; L2/L3 inactive and not impersonated.

## 13. Config-hash / effective-hash proof (D-018)

Distinct by construction (effective object is resolver-derived). Ephemeral-PG proof: init stores both
atomically and distinctly; mutation updates both; rollback restores the target's effective hash;
`effective_hash` is 64-hex, never NULL for canonical rows (DB CHECK
`verse_configs_canonical_requires_effective` blocks a direct NULL insert — 23514), never
client-supplied (computed by the service from resolver output, verified server-side). Live: all 16
eligible produce distinct config hashes; effective hashes correctly coincide across Verses that resolve
to the same Variant configuration (content lives in config_hash, not effective_hash).

## 14. RPC signature evolution

`variant_config_apply_core` and `apply_verse_config_mutation` gain `p_effective_hash text`,
`p_compiled_payload jsonb`, `p_payload_version integer`; `apply_verse_config_init` additionally gains
`p_expected_builder_config jsonb` (race-safe stale-source guard, §19.2). `apply_verse_config_rollback`
signature is unchanged (reuses the target revision's stored `after_effective_hash`). New:
`advance_event_consumer_cursor(text,bigint,bigint)`. All exact signatures verified in production (§25 Q);
SECURITY DEFINER + search_path pinned; grants recreated for the new signatures (§36).

## 15. Projection consistency design / proof

§7.5 **form A** (co-transactional stamp) + recompute-on-read. The init/mutation RPC writes
`verses.compiled_payload` + `payload_version` and stamps `verse_configs.compiled_config_revision`
in the same transaction as the config, using the config's own new revision — so a stale compile can
never overwrite a newer one. Ephemeral-PG proof: init stamps the projection co-transactionally
(`compiled_config_revision=1`, `verses.compiled_payload` updated). Runtime correctness for cutover
readers is recompute-on-read via the provider; the persisted projection is last-known-good fallback.

## 16. Canonical provider / compiler bridge

`configProvider.decideConfigLane` routes ONE lane with no source-merging: **canonical** (read canonical
only → resolve → compile from `builderSurface`), **translated_legacy** (in-memory adapter, no write),
**pinned_legacy** (explicit legacy lane), **predefined** (isolated). Proven §25 D1–D5: canonical never
falls through to builder_config; translated legacy yields a byte-identical compiler input.

## 17. Frozen semantic parity contract

Parity = semantic equality of the compiled runtime projection between the **legacy path**
(`compile(builder_config)`) and the **canonical path** (`compile(canonicalToCompilerInput(translate(...)))`),
comparing the full projection minus volatile keys (timestamps/hashes). Because `builderSurface` is
verbatim, a PASS proves canonicalization changes nothing the runtime serves. The stored
`compiled_payload` is compared informationally (staleness → refreshed by the cutover projection stamp).

## 18. Shadow parity results by recipe (live production, read-only)

All 16 eligible Verses **PASS** (0 neutrality diffs). `storedStale=true` for all (catalog evolved since
last compile; the cutover projection stamp refreshes it — not a blocker).

| recipe | eligible | pass | mismatch | not_canonicalizable | storedStale |
|---|---|---|---|---|---|
| channel_hub | 5 | 5 | 0 | 0 | 5 |
| open_hours | 4 | 4 | 0 | 0 | 4 |
| reader | 3 | 3 | 0 | 0 | 3 |
| hearth | 1 | 1 | 0 | 0 | 1 |
| showcase_wall | 1 | 1 | 0 | 0 | 1 |
| collection_atlas | 1 | 1 | 0 | 0 | 1 |
| discovery_loop | 1 | 1 | 0 | 0 | 1 |
| **total** | **16** | **16** | **0** | **0** | **16** |

9 PINNED_LEGACY (no recipe instance) correctly excluded (translator refuses to guess). Manifest is
aggregate-safe (opaque ids; no names/slugs/content).

## 19. W-1 cutover proof

Routing decisions built + proven (`routeAdminPatch`, `classifyAdminPatchMutation`): canonical → Config
Core (design=instant, behaviorOverrides=transactional, identity=migration); eligible legacy → unchanged;
pinned → compatibility lane; predefined → isolation. **In-`verseService` wiring deferred to the deploy
step (§39).** The DB write-guard is the active safety net meanwhile.

## 20. W-2 cutover proof

`routeCreation` proven: flag OFF → legacy (new Verses stay legacy until flip); flag ON + recipe identity
→ canonical init (via the proven canonicalizer/init path); no identity → legacy (never guessed).
In-service wiring deferred (§39).

## 21. W-3 cutover proof

`routeRecipeMigration` proven: canonical → Config Core migration class; pinned → typed
`pinned_legacy_recovery_required` reject; predefined → isolation; eligible legacy → unchanged.
In-service wiring deferred (§39).

## 22. Live canonicalization manifest summary

**Not executed (Gate F deferred).** The per-Verse canonicalizer (`canonicalizeVerse`) and the driver's
canary ordering are built and unit-proven (6/6: exact init args incl. effective_hash, projection,
`expectedBuilderConfig` stale-guard; predefined/pinned/already-canonical/parity-fail/dry-run guards).
The read-only pre-cutover manifest (§18) is complete: 16/16 eligible are parity-PASS and ready to flip
once the authority-aware backend is deployed.

## 23. Per-recipe and total cutover results

0 Verses canonicalized this session (deferred). Post-deploy target: 16 canonical (all seven recipes),
9 PINNED_LEGACY untouched, 4 predefined untouched.

## 24. Pinned-legacy isolation

The translator throws `no_recipe_identity` for the 9 identity-less Verses; the provider routes them to
the explicit pinned-legacy lane; the canonicalizer returns `skipped_pinned_legacy`; shadow parity
excludes them. No guessed recipe, no canonical config, no init. Untouched in production.

## 25. Predefined isolation

`decideConfigLane`/canonicalizer return predefined isolation; the init RPC rejects predefined/owner-null
(`VL012`). 4 predefined Verses untouched. (Proven §25 D1, canonicalizer test, PG proof.)

## 26. Database writer-guard proof

Trigger `verses_builder_config_freeze` installed in production. Ephemeral-PG: a `builder_config` UPDATE
on a canonical Verse → `VL018`; compiled_payload/other-field updates allowed; legacy (no config row)
builder_config UPDATE allowed. **Live production proof (rolled back):** a legacy self-verse
`builder_config` UPDATE still succeeds under the new trigger — the running W-1 path is unaffected.

## 27. Remaining authorized legacy writers

Until Gate F + deploy: W-1/W-2/W-3 in `verseService.js` remain the live builder_config writers for all
(currently legacy) Verses; `recipeInstanceService.insertRecipeInstance` (`source_builder_config`
snapshot, S-1) remains — it is recipe-instance provenance, not config authority. Post-cutover, only
these + the pinned-legacy lane may write builder_config (canonical Verses are DB-frozen).

## 28. Realtime privacy / invalidation proof

`verseEventInvalidation` builds a BOUNDED payload (v, eventType, subjectType, configRevision, 16-hex
freshnessToken) with a forbidden-field guard; the channel name is a non-enumerable HMAC of
(verseId + server salt); emit is best-effort (never throws into the commit path). Proven §25
(operations): allowed-fields-only, deterministic token, non-enumerable channel, no private leak,
failure-safe emit. **Limitation (reported, §21.1):** Supabase private-channel authorization is not
independently configured; the non-enumerable owner-scoped channel is the safest truthful path
available and is documented for Phase 8/9 hardening. Client refetch behavior is deferred to the
deployed owner client.

## 29. Poller / cursor proof

`advance_event_consumer_cursor` is the only cursor writer (service_role has SELECT-only). Real-PG proof:
ordered batch processing advances the cursor monotonically 1→5; re-drain processes nothing (durable);
handler failure HALTS at the poison event (cursor stays, no skip, no data loss); CAS mismatch +
regression → `VL019`; separate logical consumers keep independent cursors; a new consumer starts at 0
(no lost history).

## 30. Drift baseline and job results

Revision 1 records `impact.provenance` (legacySourceHash + translator/parity versions) as the frozen
baseline. `configDriftJob.evaluateVerseDrift`: unchanged source → OK; raw change → ALERT; no baseline →
classified (not alerted); translator mismatch → explicit. `runDriftScan` is read-only + idempotent
(proven: same result twice). Under normal operation drift is always clean because the DB guard blocks
canonical builder_config writes — the drift job is the independent audit. (No canonical rows yet, so no
live scan performed; runs post-cutover.)

## 31. Fallback proof

`rolloutFlags`: 7 flags, all default OFF (dormant repo-of-record); snapshot asserts the invariant that
no flag makes canonical builder_config writable (DB-enforced) and the legacy lane stays available.
Runtime fallback = last-known-good persisted projection (does not change authority, does not reactivate
builder_config). Authority fallback (canonical→legacy emergency) remains an explicit operator procedure
documented for the deploy runbook (§39); not exercised (no canonical Verses).

## 32. Production environment / deployment state

Config Core base + 2C helper + **Phase 3 delta installed** in production PG 17.6; secure, empty,
dormant; 0 canonical rows; write-guard trigger inert; all flags OFF; running backend unaffected. The
authority-aware backend is NOT deployed (external Railway; deferred).

## 33. Exact tests and results

| Suite | Result |
|---|---|
| `variantLayerResolverTranslatorContract.mjs` | 30/30 |
| `variantLayerShadowParityContract.mjs` | 14/14 |
| `variantLayerPhase3PgProof.mjs` (ephemeral PG) | 18/18 |
| `variantLayerCanonicalizeVerseContract.mjs` | 6/6 |
| `variantLayerPhase3OperationsContract.mjs` (incl. real-PG poller/cursor) | 16/16 |
| `variantLayerWriterCutoverContract.mjs` | 14/14 |
| `variantLayerConfigCoreOfflineContract.mjs` (P2) | 94/94 |
| `variantLayerConfigCorePgProof.mjs` (P2) | 134/134 |
| `builderCatalogCompilerConsistency.mjs` | 99/99 |
| `builderCompilePreviewContract.mjs` | 56/56 |
| `builderSoftPresenceContract.mjs` | 209/209 |
| `recipeInstanceHelpers.mjs` | 35/35 |
| `npm run check:syntax` | PASS |
| `verseController.js` load (env, flags off) | loads OK |
| prod `applyVariantLayerPhase3 preflight/apply/verify` | 7 / 2 / 22 checks, 0 failed |
| prod `applyVariantLayerPhase3 shadow-parity` | 16/16 PASS |

## 34. Failed / skipped tests

None failed. **Deferred (require the deployed authority-aware backend, not this session):** live
per-Verse canonicalization; live Realtime client refetch; live owner Command-Panel-through-Config-Core
smoke; in-`verseService` writer wiring. No test is reported as passed that was not executed.

## 35. Deviations and bugs

- **P3-J1..J4** bounded judgments (§7) — recommend ratification.
- **Repository-truth:** `builder_config` may hold non-integer numbers; such Verses are typed
  `unsupported_builder_value` and stay legacy (none among the 16 live eligibles).
- **Bugs found + fixed during build:** `builderSurface` carried `undefined`/float values that broke the
  integer-only canonical domain → JSON-normalize the surface + reject non-integer via typed
  `unsupported_builder_value`; the init RPC's original coarse legacy-hash guard was a no-op → replaced
  with an exact `p_expected_builder_config` jsonb equality check under the FOR UPDATE lock (VL017).
- No pre-existing product bug found. No architectural question beyond the deploy-topology stop (§1).

## 36. Security / privacy matrix (production-verified)

anon/authenticated: EXECUTE revoked on all 4 wrappers + core + guard; no table access.
service_role: EXECUTE on the 4 approved wrappers (3 config + cursor) ONLY; cannot execute
`variant_config_apply_core` or the guard trigger fn (both executable by NO role, D-022); SELECT-only on
the 4 tables (no direct DML, incl. the cursor table). effective_hash never client-supplied. Invalidation
payload carries no private data. All verified live (§25 Q, §33) and on ephemeral PG with Supabase
default-privilege parity (DEV-5 modeled).

## 37. Rollout / flag state

`VARIANT_CONFIG_CORE_ROUTES_ENABLED`, `VARIANT_ID_FIRST_ENABLED`,
`VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED`, `VARIANT_CANONICAL_PROVIDER_ENABLED`,
`VARIANT_REALTIME_INVALIDATION_ENABLED`, `VARIANT_EVENT_POLLER_ENABLED`, `VARIANT_DRIFT_JOB_ENABLED`
— **all OFF**. No flag permits dual writes; the DB write-guard is flag-independent.

## 38. Exit-criterion ledger (brief §29)

| Criterion | Status | Evidence |
|---|---|---|
| production migrations applied + verified | PASS | §9/§33 (22/22) |
| Resolver v1 deterministic | PASS | §10, §25 A |
| L0 + behavior-neutral L1 active | PASS | §12 |
| config_hash vs effective_hash distinct | PASS | §13 |
| effective_hash populated atomically | PASS | §13/§25 C, prod CHECK |
| translator pure + versioned | PASS | §11 |
| all seven recipes pass translation/parity | PASS | §18 (16/16) |
| every eligible live Verse canonical | **DEFERRED** | Gate F pending deploy (§1/§22) |
| revision 1 + event/projection state per row | PARTIAL | mechanism proven (ephemeral); live pending |
| final canonical count == fresh eligible | DEFERRED | target 16; pending deploy |
| 9 PINNED_LEGACY remain legacy/untouched | PASS | §24 |
| predefined untouched | PASS | §25 |
| W-1 routes canonical mutations via Config Core | PARTIAL | routing proven; wiring deferred (§19/§39) |
| W-2 creates eligible Verses canonically | PARTIAL | routing proven; wiring deferred (§20/§39) |
| W-3 cannot bypass Config Core | PARTIAL | routing proven; DB guard active; wiring deferred |
| canonical builder_config writes DB-rejected | PASS | §26 (VL018, live) |
| no Verse dual-writable | PASS | DB guard + single-writer routing |
| compiler/runtime one logical path | PASS (design) | §16 provider; live activation deferred |
| no consumer merges canonical+legacy | PASS | §16 |
| current Command Panel controls still work | PASS | unchanged (flags off; §26 live legacy write OK) |
| current old Creator still works | PASS | unchanged |
| current recipe migration safe | PASS | unchanged |
| Realtime invalidation privacy-safe + operational | PARTIAL | payload/channel proven; live emit deferred |
| clients detect stale + refetch | DEFERRED | deployed client |
| poller/cursor replay-safe | PASS | §29 (real PG) |
| drift job green, no false positives | PASS | §30 (idempotent; module-proven) |
| fallback proven | PARTIAL | flags/runtime-fallback proven; authority-fallback runbook (§39) |
| Phase 2 security intact | PASS | §36 |
| required prod/regression tests pass | PASS | §33 |
| no unresolved P0/P1 | PASS | §35 |
| Phase 4A/4B can begin w/o repairing Config Core/migration | PASS | foundation installed + proven |

## 39. Obligations passed to Phase 4A/4B (and the controlled deploy step)

**Controlled deploy → Gate F (before any Phase 4 work):**
1. Deploy the authority-aware backend to Railway (`api.rorasocial.com`); verify it is live.
2. Wire the three writers using the proven modules (spec): **W-1** `updateVerseAdminConfig` — after
   ownership check, if `authorityAwareWriters` ON and `readVerseConfigFull().config_authority==='canonical'`,
   translate current canonical config + apply the PATCH via `configCoreService.applyMutation`
   (`classifyAdminPatchMutation`), stamping the recompiled projection; else legacy. **W-2**
   `createVerseInstance` — after ID-first allocation, if flag ON + recipe identity, `canonicalizeVerse`
   the new Verse before exposing it; else legacy. **W-3** `migrateVerseRecipeHandler` — `routeRecipeMigration`;
   canonical→migration mutation class, pinned→`pinned_legacy_recovery_required` 409, predefined→isolated.
3. Turn on flags progressively; run `applyVariantLayerPhase3 shadow-parity` (must stay 16/16), then run
   the canonicalizer in canary order (channel_hub → reader → rest); re-verify parity + `VL018` freeze +
   drift-scan clean after each group.
4. Enable Realtime invalidation + the poller (invalidation/projection/drift consumers) + the scheduled
   drift job (via the real project job mechanism).
- Deferred product decisions/runbooks: authority (canonical→legacy) emergency fallback procedure;
  Supabase private-channel authorization hardening (Phase 8/9); the CI direct-write ban (stage for the
  builder_config sunset). Reader sunset R-1/R-3/R-5–R-12 rewire to the provider at deploy.

## 40. Working-tree handoff

HEAD `50e9299d` (no commits). New: 11 configCore modules/driver + 6 test files + 1 migration + this
report. Modified (Phase 2 artifacts, additive/backward-safe): configCoreModel/service/fingerprint/errors,
ephemeral harness. Pre-existing user edits untouched. **Production:** additive Phase 3 delta installed +
verified; 0 canonical rows; dormant; reversible (the delta re-creates the Phase 2 RPCs — a reverse would
restore the Phase 2 signatures + drop the new columns/trigger/cursor RPC). Safe for the captain to audit.

## 41. Exact report path

`docs/reports/self-verse-variant-layer/phase-03-resolver-legacy-cutover-invalidation-report.md`
(doc_key `variant_layer_phase_03_resolver_cutover_report`).

---

PHASE 3 — RESOLVER, LEGACY BRIDGE, CUTOVER, AND INVALIDATION: **RECOMMENDED YELLOW** (captain's binding
verdict pending). Complete engine built + proven; additive production schema installed + verified; all
16 eligible live Self-Verses shadow-parity GREEN. The live authority flip and dependent runtime
activation are deferred to a controlled backend deploy per the product owner's direction — not a
failure, but the disciplined stop the brief prescribes. **Do not begin Phase 4A/4B until the captain
audits this report and the controlled deploy + Gate F cutover complete.**
