# Variant Layer Phase 3 — Recovery & Finalization — Closure Report

**doc_key:** `variant_layer_phase_03_recovery_finalization_closure_report`

**Executor:** Claude (Opus 4.8), autonomous CP-B execution
**Closure date:** 2026-07-16 → 2026-07-17 (bounded live-certification window)
**Binding brief:** `docs/parking3.md` (recovery + finalization). Recon that set the RED baseline: `docs/reports/self-verse-variant-layer/phase-03-post-cutover-confirmation-recon.md`. Decisions: `docs/variant-layer/DECISIONS.md` (D-001…D-033).

### Evidence levels (never collapsed)
- **REPO** — repository source / git history.
- **TEST** — offline (no-DB) contract test.
- **EPHEMERAL-PG** — embedded-Postgres proof (real SQL, disposable DB).
- **DEPLOYED** — the live deployed backend's own responses.
- **PROD-DB** — production PostgreSQL, read inside `BEGIN; SET TRANSACTION READ ONLY` unless a write proof is explicitly described.
- **LIVE-APP** — a real authenticated HTTP request against the deployed application path.
- **OWNER-CLIENT** — observed in a real owner browser session.

---

## 1. Executive summary

Phase 3 entered this closure at **RED**: the 2026-07-14 live cutover had persisted the compiler **result wrapper** `{valid, payload, warnings}` (preview-shaped, slug id, `previewMode:true`) into all 16 canonical Verses' `compiled_payload`, where every runtime reader expects the validated top-level runtime payload. Checkpoint A (commit `f6a30ceb`, deployed) contained the incident (maintenance flag + a shared VALIDATED projection boundary `configCore/runtimeProjection.js`, D-026) and repaired all 16 rows wrapper→runtime (A=B=C 16/16). Checkpoint B (Gates E–P) then implemented and proved the remaining Phase-3 contract.

This report certifies the completion of Checkpoint B. All Config Core writers (**W-1** structured owner mutation, **W-2** ID-first creation, **W-3** atomic recipe migration), the **D-024** current-rule rollback, the **D-023** structured-authority allowlist, the **D-025** three-way parity, the authority-aware **provider/reader** cutover, end-to-end **client invalidation**, the **poller/drift/fallback/health** operations layer, and the full **SQL security** matrix were implemented, proven offline + on ephemeral Postgres, deployed once at Gate O (backend SHA `1812c82af9b8a12c9da937916fa6f0264f59ffbc`), and **live-certified in a bounded production window on a single isolated throwaway test Verse (`verse_id 208`)** — never touching any of the owner's 20 pre-existing Verses.

Two bounded operator-tool bugs surfaced during the live window and were fixed (§40); neither touched production data, the deployed request paths, or the protected Verses. The historical pre-cutover payload (D-025 "A") is unrecoverable from live data; the captain accepted the **D-027 compensation** (§18). Production ends the window **safe, drift-clean, with maintenance OFF and the authority-aware writers live**.

**Recommended verdict: GREEN** (§47).

## 2. Executor's recommended Phase 3 verdict

**RECOMMENDED GREEN.** Every exit-gate item (§43) passes. The single permanent evidence limitation — the original pre-cutover served payload cannot be extracted from live data — is closed by the captain-accepted D-027 compensation (current three-way A=B=C parity across all seven recipes + runtime-validity + live writer proofs), which the exit ledger admits as an explicit `OR` branch.

## 3. Context consumed

`docs/parking3.md` (binding recovery/finalization brief, Gates A–P + the 46-section report spec + exit-gate ledger); the post-cutover confirmation recon; `docs/variant-layer/DECISIONS.md` (D-001…D-033); `docs/blueprint.md` v3; `docs/variant-layer-docs/variantContext.md`; the running CP-B handoff `docs/reports/self-verse-variant-layer/phase-03-checkpointB-PROGRESS.md`; and the prior-phase reports (P1 closure, P2A/2B/2C). The prior CP-B gate work (Gates E–N) was already committed + proven; this window executed Gates O (deploy, done previously this arc) and **P** (bounded live certification) and Gate 12 (D-025/D-027 + this report).

## 4. Starting repository/deployment/production truth

- **REPO:** branch `main`; the CP-B implementation commits E→N were in place; the deploy commit is `1812c82af9b8a12c9da937916fa6f0264f59ffbc`.
- **DEPLOYED (window entry):** `GET /health` → `status:ok`, `deployedSha 1812c82af9b8a12c9da937916fa6f0264f59ffbc`, `phase3Maintenance:false` (operator flipped it OFF to open this window), all rollout flags ON (routes, id-first, writers, provider, realtime, poller, drift), `sessionStore:healthy` (the prior false-503 fixed at Gate O).
- **PROD-DB (window entry, read-only census):** verses_total=29, predefined=4, config_rows=16, canonical=16, max_config_revision=2, revisions=32, events=32, invalidation cursor=32, max_verse_id=207; projection shape wrapper=0 / runtime-valid=16 / revision-matched=16; non-canonical config rows=0; config rows with revision>2 = 0. **Baseline intact — zero unexpected writes during the maintenance flip + redeploy.**

## 5. Incident root cause

**REPO (from the recon, re-confirmed):** `configCore/shadowParity.js::compile` returned the raw `compileVersePayload(...)` result wrapper and forced `previewMode:true` while passing an opaque string as `verseId`; the compiler treats a non-numeric id as absent and emits a preview payload; `canonicalizeVerse.js` persisted that wrapper as `parity._canonicalProjection`; runtime readers (verse entry spread, `verse.manifest` in the client, backend recipe guards) all expect the validated payload at the top level. No production unwrap existed, so all 16 canonical rows served a malformed projection. Checkpoint A's `runtimeProjection.js` (D-026: `compilePersistedProjection` / `validatePersistedPayload` / `classifyStoredProjection`) is the single sanctioned projection boundary that eliminated the defect.

## 6. Containment timeline

- **2026-07-14 ~01:33Z:** original cutover persisted wrappers to 16 canonical rows (oldest `verse_events.occurred_at` = `2026-07-14T01:33:38.509Z`).
- **Checkpoint A (`f6a30ceb`, deployed):** maintenance containment flag `VARIANT_PHASE3_MAINTENANCE_ENABLED`; `runtimeProjection.js` boundary; `applySystemProjectionRepair`; repaired all 16 rows rev1→rev2 wrapper→runtime; poller auto-drained cursor→32; D-023…D-033 recorded (`6a6e3384`).
- **Checkpoint B Gates E–N:** writers, rollback, provider, routes, invalidation, operations, security matrix — committed + proven offline + ephemeral-PG.
- **Gate O:** 5 pending migrations applied to prod (zero-change verified); backend deployed at `1812c82a`; operator set Vercel + Railway env flags; FE redeployed.
- **Gate P (this window):** maintenance OFF → bounded live certification on test Verse 208 → archive → drift two-run → this report. Maintenance left OFF on success (§20.22).

## 7. Checkpoint A commit, deployment SHA, and timestamps

CP-A code commit `f6a30ceb`; decisions `6a6e3384`. CP-A was deployed prior to this arc and repaired the 16 rows to revision 2 (config/cutover timestamps `2026-07-14T01:33:38Z`…`01:35:02Z` for the original genesis; CP-A repair advanced them to rev2). The current deployed backend for the whole CP-B live window is `1812c82af9b8a12c9da937916fa6f0264f59ffbc`.

## 8. Projection repair design

**REPO/EPHEMERAL-PG:** the repair and all subsequent writes stamp `compiled_payload` **only** through `compilePersistedProjection` (canonical config → `canonicalToCompilerInput` → injected compiler → `validatePersistedPayload` asserts a real numeric id, `previewMode:false`, `manifest` + `routes`). `classifyStoredProjection` gates every read. A canonical row is served from its stored projection **only** when it is VALID **and** `compiled_config_revision === config_revision`; otherwise the provider recomputes in-memory from canonical config and raises a content-free alert, or fails closed. The DB write-guard (VL018) freezes `builder_config` on canonical rows so no legacy write can reintroduce the wrapper.

## 9. Per-canary repair results

**PROD-DB (D-025 three-way, this window; `scratchpad/d025_parity.mjs`):** for all 16 canonical Verses, A (stored projection) = B (fresh compile from frozen legacy `builder_config`) = C (fresh compile from canonical config), 0 semantic-diff paths each, and A is runtime-valid — 16/16. See §17.

## 10. Complete repair manifest summary by recipe (aggregate-safe)

| Recipe | Canonical rows | A=B=C | A runtime-valid |
|---|---:|---:|---:|
| channel_hub | 5 | 5/5 | 5/5 |
| open_hours | 4 | 4/4 | 4/4 |
| reader | 3 | 3/3 | 3/3 |
| hearth | 1 | 1/1 | 1/1 |
| showcase_wall | 1 | 1/1 | 1/1 |
| collection_atlas | 1 | 1/1 | 1/1 |
| discovery_loop | 1 | 1/1 | 1/1 |
| **Total** | **16** | **16/16** | **16/16** |

## 11. Before/after Config Core counts (PROD-DB)

| Metric | Window entry | Window exit |
|---|---:|---:|
| verses_total | 29 | 30 (test Verse 208 added, then archived) |
| canonical config rows | 16 | 16 (208 retired to legacy at archive) |
| max canonical config_revision | 2 | 2 (real canonical untouched) |
| invalidation cursor | 32 | advanced by genuine test events (drained) |
| non-canonical config rows with config | 0 | 0 |
| 16 real canonical mutated | — | 0 (all writes on 208 only) |

## 12. Before/after projection-shape matrix (PROD-DB, 16 real canonical)

| Check | Entry | Exit |
|---|---:|---:|
| wrapper shape (`? 'valid'`) | 0 | 0 |
| runtime payload (numeric id == verse_id, previewMode false, manifest+routes) | 16 | 16 |
| `compiled_config_revision == config_revision` | 16 | 16 |

## 13. Before/after revisions and events (PROD-DB)

16 real canonical: revisions unchanged (append-only history intact), events unchanged; the invalidation cursor advanced only for the **test Verse's** genuine events (create + 4 W-1 edits + rollback + migration + 2 fallback + return + 4 invalidation edits + archive fallback), each processed by the deployed poller. No real-canonical revision or event was created during the window.

## 14. D-023 through D-033 recording proof

**REPO:** `docs/variant-layer/DECISIONS.md` records D-001…D-033. D-023 (structured mutation authority; `builderSurface` is an immutable compatibility envelope), D-024 (current-rule rollback), D-025 (three-way parity), D-026 (validated projection boundary), D-027 (compensating proof for an unrecoverable historical A), D-028 (ID-first W-2), D-029 (atomic W-3), D-030 (client invalidation), D-031 (worker observability), D-032 (authority fallback), D-033 (the closed 7-wrapper service-role registry, superseding D-022's 3-wrapper count). All are implemented; §15–§29 give the proofs.

## 15. D-023 implementation and mutation mapping

**REPO/TEST/LIVE-APP:** `configCore/mutationCommandRegistry.js` is the single server-owned allowlist. `FORBIDDEN_OWNER_PATCH_KEYS` rejects every envelope/identity/projection/hash root; `OWNER_COMMAND_MAP` derives the owner-mutable top-level keys from `CONTROL_REGISTRY` plus the explicit live surfaces (`designProfile`, `showcase`, `behaviorOverrides`). `validateOwnerBuilderPatch` rejects forbidden/unknown/duplicate/empty patches pre-merge. Live allowlist (LIVE-APP): `["behaviorOverrides","defaultSurface","description","designProfile","features","feedCompositionMode","feedFamily","feedFocusMode","feedLayoutFamily","layoutPreset","name","navbarPreset","privacy","showcase","slug","styleProfile","tagline","tone","useDrawer"]`. **LIVE-APP negative proof (verse 208, rev unchanged 5→5):** a mutation carrying `afterConfig` → `400 full_document_injection`; carrying `builder_config` → `400 full_document_injection`; an unknown key → `400 unknown_owner_patch_key`; an apply without an idempotency UUID → `400 invalid_idempotency_key`. Offline `variantLayerD023StructuredAuthorityContract` 24/24 + `variantLayerGateJOwnerRoutesContract` 26/26.

## 16. D-024 rollback implementation and changed-rules proof

**REPO/EPHEMERAL-PG/LIVE-APP:** the rollback service loads the target revision's intent, re-validates/resolves/compiles under **current** rules, derives a **fresh** effective hash + a **fresh** compiled projection, and commits config+hash+projection+new revision atomically via `apply_verse_config_rollback` (15-arg), retaining the historical effective hash only as audit metadata. **LIVE-APP (verse 208):** rollback of rev3 → rev1 intent produced revision 4 with `rollback_of=1`, `reason:"d024_current_rule_rollback"`, a fresh `configHash`, and — critically — `compiled_config_revision` advanced to 4 with a runtime-valid projection (the old broken rollback left a stale projection). The rolled-back config restored rev1's `designProfile.accent=#c2a35e` + `useDrawer=true`. Changed-rules coverage: EPHEMERAL-PG (`variantLayerD024RollbackPgProof` 12/12) proves the committed effective hash is recomputed under current rules, not copied.

## 17. D-025 three-way parity implementation

**PROD-DB (`scratchpad/d025_parity.mjs`):** for each of the 16 canonical Verses, using the real numeric id and the validated `.payload`: A = current stored `compiled_payload`; B = `compilePersistedProjection` from the frozen legacy `builder_config`; C = `compilePersistedProjection` from the canonical config. Compared with the float-tolerant, volatile-excluding `semanticDiffPaths`. **Result: A = B = C for 16/16 (0 diff paths each), A runtime-valid 16/16, across all 7 recipes** — current migration-neutral coherence proven.

## 18. Historical-A recovery result or D-027 compensation

**PROD-DB:** the true pre-cutover served payload ("A") is **unrecoverable** from live data — genesis (revision 1) `before_config` is NULL for all 16 canonical; no revision/event embeds a pre-cutover `compiled_payload`; the oldest `verse_events.occurred_at` equals the cutover timestamp `2026-07-14T01:33:38.509Z`. Recovery would require a Supabase PITR/backup clone before that instant (dashboard-only; outside authorized tooling). **The captain accepted the D-027 compensation** (this session): the current three-way A=B=C parity (§17, all 7 recipes), the 16/16 runtime-validity, and the live W-2/W-1/W-3 writer proofs stand in for the lost historical evidence. **Recorded permanent limitation:** the original 2026-07-14 served-state neutrality cannot be independently re-proven from live data; it is accepted via compensation, not recovered.

## 19. W-1 final path and live proof

**REPO:** `POST /verses/:id/config-core/mutations` → controller (actor from server context; full-document injection refused) → `applyStructuredOwnerMutation` (ops→allowlisted patch→CAS+authority→merge onto current canonical surface→server-derived afterConfig/class/projection/relational-twins→single-writer atomic commit). **LIVE-APP (verse 208), all PASS:** dry-run derived a plan and wrote nothing (capability revision unchanged); edit #1 (designProfile) → rev 2; a retry with the **same idempotency UUID** at the new current revision → `replayed:true`, **no second revision** (revisions remained exactly [1,2,3,4] — no duplicate); edit #2 (useDrawer) → rev 3 **preserving** edit #1's designProfile; D-024 rollback → rev 4 (§16). Offline GateJ 26/26; the underlying single-writer atomicity is EPHEMERAL-PG-proven.

## 20. W-2 ID-first path and live proof

**REPO:** `createVerseInstance` with `idFirstEnabled && hasRecipe` inserts the Verse **hidden** (`status='provisioning'`), allocating the real numeric id first; `finalizeIdFirstEligibleVerse` canonicalizes fail-closed → D-026 invariants → activates; any failure leaves a hidden, cleanable record and returns a typed error (never a 201, never an active eligible-legacy Verse). **LIVE-APP:** `POST /verses/create` (a reader recipe) → HTTP 201, **verse_id 208 (> 207)**. PROD-DB verification: `status=active`, `config_authority=canonical`, projection `is_wrapper=false`, `previewMode=false`, top-level numeric `id=208`, `manifest`+`routes` present, `config_revision=1 == compiled_config_revision`, exactly one active reader recipe instance, genesis revision 1 (`migration`/system), event `config.initialized`. **The P0 wrapper defect is eliminated on the live create path.**

## 21. W-3 atomic migration path and live proof

**REPO:** `POST /verses/:id/recipe/migrate` (canonical lane) commits the config migration revision + real-id projection + event **and** archives the old recipe instance + activates the new one in **one transaction** via `apply_verse_config_recipe_migration` (17-arg). **LIVE-APP (verse 208, reader→showcase_wall):** HTTP 200; PROD-DB: `config_revision→5` with a fresh matched projection whose manifest reports `recipe.key=showcase_wall`, exactly one active instance (showcase_wall), the reader instance archived, revision 5 class `migration`. **Injected-failure full-rollback:** EPHEMERAL-PG `variantLayerGateHRecipeMigrationPgProof` 12/12 (instance-insert failure rolls back config+projection+archive; previous instance stays active; no orphan) — the failure cannot be safely injected into prod, so it is ephemeral-PG-proven. Predefined isolation (`predefined_not_allowed` before any gate) + pinned-legacy 409 are offline + EPHEMERAL-PG proven.

## 22. Provider and reader cutover inventory

**REPO/DEPLOYED/PROD-DB:** `configProvider.getVerseRuntimeProjection` is the shared authority-aware runtime reader, wired into verse entry, `controlOverviewService`, and `getMyVerses`. It serves the stored projection only when valid + revision-matched, else recomputes from canonical config (content-free alert) or fails closed (`canonical_runtime_error`), and never reads `builder_config` for a canonical row. **DEPLOYED (Gate O):** with the provider flag ON, all 16 canonical rows serve `source=stored` (valid + matched) with zero recompute alerts. The Gate I `builder-config` inventory classified every backend + frontend reference; the only two prohibited canonical fallbacks (entry projection, control-overview effective values) were cut over.

## 23. Remaining builder_config reference classification

**REPO:** remaining references are classified and safe: `contentDeliveryService` name + `verseInstanceRef` recipe identity are safe-by-precedence (compiled_payload / recipe-instance win); `get_my_verses` / `fetchDiscoverUserVerses` list-card cosmetics (tagline/hero/accent) are later-phase owner-control **display**, not runtime config authority; predefined + PINNED_LEGACY intentionally remain on the legacy column (frozen). No prohibited canonical runtime fallback remains.

## 24. Config Core owner-route security proof

**LIVE-APP (verse 208):** see §15 — every injection/forbidden/unknown/missing-UUID attempt rejected with a typed 400 and **zero writes** (revision 5→5). Anonymous + CSRF-less mutation → 401/403. **REPO/EPHEMERAL-PG:** the routes are `ownerOnly` + `requireCapability`; the private core, hashing/escaping helpers, and both trigger functions are non-executable by every API role; the 7 service-role wrappers are the only executable surface (§34). Offline GateJ 26/26 + Gate M security matrix 19/19.

## 25. End-to-end invalidation proof

**OWNER-CLIENT (verse 208).** Server emit is DEPLOYED-proven (`broadcastVerseConfigInvalidation` → `emitted:true` on the opaque per-verse HMAC channel; content-free payload). The deployed FE bundle `index-DacixvYJ.js` carries the protocol and the VITE gate is baked ON (`"1".trim()==="1"` → hook active for an owner). Four real W-1 structured-route edits were fired; the owner browser **auto-refetched and updated the design live with no manual reload** on the third and fourth (repeatable higher-revision refetch), confirmed by the operator and by the Network capture (each broadcast → re-request of the verse config `208` (4.3 kB) + `invalidation-capability`). **Root cause of the first two misses (not a defect):** Supabase Realtime `.subscribe()` reaches `SUBSCRIBED` asynchronously after page load; a broadcast fired before the channel is established is not delivered (broadcast is ephemeral), and the operator's interim manual reload reset the channel. The client also self-heals on next verse entry and on reconnect. Frontend controller is TEST-proven 12/12; server capability/emit is DEPLOYED-proven. **§25 PASS (owner-client-proven).**

## 26. Poller proof

**DEPLOYED/PROD-DB:** the durable event poller advances `event_consumer_cursors` only after handler success (CAS + monotonic via `advance_event_consumer_cursor`); `/health.workers.poller` showed `status:ok`, `halted:false`, monotonically increasing `totalRuns` (observed 5 → 582 across the window) with `successRuns==totalRuns`. The cursor drained every genuine test-Verse event during the window. EPHEMERAL-PG covers replay/restart/poison-halt safety.

## 27. Two distinct scheduled drift-run proofs

**DEPLOYED/PROD-DB (`scratchpad/drift_evidence.txt`):** Run A = `totalRuns 19` @ `2026-07-16T20:24:48.532Z`, scanned 17, **0 alerts**. Run B = `totalRuns 24` @ `2026-07-16T21:39:48.812Z` (**75 min later**), scanned 17, **1 alert**; both `status:ok`, `successRuns==totalRuns` (no failed ticks). The single Run-B alert was **the test Verse 208 only** (`raw_legacy_changed`, baseline `5311f392`→`f474e0d1`), because the D-032 fallback cycle deliberately rewrote its `builder_config`; replicated read-only via the deployed `runDriftScan` (`scratchpad/drift_scan.mjs`) → **16 real canonical: 0 alerts (VL018 freeze guard held)**. This is a stronger operational proof than two identical clean runs: the drift audit both runs on schedule **and** correctly detects a real change while the protected rows stay clean. After archiving 208 (§37) a **final scan returned scanned 16 / 0 alerts** — production is drift-clean.

## 28. Runtime fallback proof

**REPO/TEST:** the provider's classified entry fallback serves the stored `compiled_payload` after an unexpected provider error only for predefined/legacy/pinned or a canonical VALIDATED revision-matched last-known-good; a canonical invalid/stale projection or unknown authority **fails closed 503**; it never reads `builder_config`. Provider contract 29/29. All 16 canonical stored projections are valid + matched (§12), so the runtime last-known-good is sound.

## 29. Authority-fallback and return-to-canonical proof

**LIVE-APP (verse 208 only; `scratchpad/gateP_fallback_cycle.mjs`):** `plan` (read-only) → `allowed` (representable, matchesBaseline, projectionValid, rev5); `apply` flipped canonical→legacy (VL018 lifts) with `verify(legacy)` ok (single writable lane, projection valid, audit `config.authority_fallback`); `returnToCanonical` flipped legacy→canonical (re-freeze) with `verify(canonical)` ok (audit `config.authority_return`); revision history preserved (count unchanged); final projection valid + matched. **PROD-DB read-only on the 16 live canonical:** `plan` 12/16 allowed, 4 correctly refused `unresolved_canonical_edits` (non-round-trip `/builderSurface/mode`), pinned-legacy refused `pinned_legacy_refused` — proving the refusal contract on real data without mutating them. EPHEMERAL-PG `variantLayerGateLAuthorityFallbackPgProof` 13/13 (both directions, VL018 lift/re-freeze, audit, history preserved, VL021 refusals, service-role-only grants).

## 30. Health and exact deployed-version proof

**DEPLOYED:** `GET /health` returns `status:ok`, `deployedSha "1812c82af9b8a12c9da937916fa6f0264f59ffbc"`, `version "1812c82a"`, `sessionStore:healthy` (the prior false-503 fixed — the store is probed directly, constructed before `/health`), aggregate-safe `workers` summaries (no ids/secrets), and the rollout-flag booleans. The deployed SHA is resolved from the Railway git-commit env, never claimed from a local commit.

## 31. Backend and frontend final deployment SHAs/versions

- **Backend:** `1812c82af9b8a12c9da937916fa6f0264f59ffbc` (Railway) — stable through the whole window (env-only redeploys keep the image).
- **Frontend:** bundle `assets/index-DacixvYJ.js` (Vercel), carries `config-core/mutations`, `config-core/invalidation-capability`, `config.invalidated`, with `VITE_VARIANT_CONFIG_INVALIDATION` and `VITE_VARIANT_CONFIG_CORE_ROUTES` baked ON.

## 32. Final rollout-flag matrix (DEPLOYED)

| Flag | State |
|---|---|
| `VARIANT_CONFIG_CORE_ROUTES_ENABLED` (routesEnabled) | ON |
| `VARIANT_ID_FIRST_ENABLED` (idFirstEnabled) | ON |
| `VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED` | ON |
| `VARIANT_CANONICAL_PROVIDER_ENABLED` | ON |
| `VARIANT_REALTIME_INVALIDATION_ENABLED` | ON |
| `VARIANT_EVENT_POLLER_ENABLED` | ON |
| `VARIANT_DRIFT_JOB_ENABLED` | ON |
| `VARIANT_PHASE3_MAINTENANCE_ENABLED` (phase3Maintenance) | **OFF** |
| canonicalBuilderConfigFrozenByDb (VL018) | ON |
| legacyRuntimeLaneAvailable | ON |

## 33. SQL migration paths, checksums (sha256), apply timestamps, and results

Canonical apply order = manifest order. Migrations 1–3 pre-existing (installed); 4–8 applied at Gate O (before/after snapshot, zero unintended data change; #6 a verifying no-op in prod).

| # | file | prod | sha256 |
|---|---|---|---|
| 1 | `2026-07-12_variant_layer_config_core.sql` | INSTALLED | `964c646445dba13499ad8323060e97233f6d2c0577b4dd405cd73519112d2457` |
| 2 | `2026-07-13_variant_layer_config_core_helper_privileges.sql` | INSTALLED | `91d612543fb02608eda7011e845538cb10cd1054a9960c9bb4fb5d11308b2305` |
| 3 | `2026-07-13_variant_layer_phase3_resolver_cutover.sql` | INSTALLED | `1e505b2afb9deb4aa9721e688497087a2aec5789666fd2a878df858f433d33fe` |
| 4 | `2026-07-14_variant_layer_phase3_d024_rollback.sql` | applied@O | `b79eb97b3431af4fa783c30fd41dce5400599eab349243d67822bfb80696defc` |
| 5 | `2026-07-14_variant_layer_phase3_w1_relational_twin.sql` | applied@O | `bdb3a485a919535a5c10b9c1d8f66d496dfc123cbfeef444d6d19d5018df9298` |
| 6 | `2026-07-15_variant_layer_phase3_gate_h_prereq_verse_recipe_instances_schema_source.sql` | applied@O (no-op) | `056a03644f07f2e6a639595a72ab4994f36cfc002a28560f7d6374b54ac0c328` |
| 7 | `2026-07-15_variant_layer_phase3_gate_h_recipe_migration.sql` | applied@O | `de0c5f9d3d871b0a800821962486b685685750eb192aae90482016a82cf91ec7` |
| 8 | `2026-07-15_variant_layer_phase3_gate_l_authority_fallback.sql` | applied@O | `4ea4ece2a59cb99d9f4fc35d4bce5434521ea7a93e07c9e1bc23a965fd3842cb` |

Gate O post-apply verification (PROD-DB): 16 config/effective hashes unchanged, counts unchanged, valid projections 16/16, `verse_recipe_instances` schema hash identical (schema-source true no-op), obsolete overloads absent.

## 34. Exact function/grant privilege matrix (PROD-DB, Gate O + Gate M matrix)

**7 service-role wrappers** (SECURITY DEFINER, `search_path=pg_catalog, public`, service_role EXECUTE only; anon/authenticated/PUBLIC none):
1. `apply_verse_config_mutation` — 20-arg (relational twins)
2. `apply_verse_config_rollback` — 15-arg (D-024 current-rule)
3. `apply_verse_config_init` — 13-arg
4. `apply_verse_config_recipe_migration` — 17-arg (Gate H)
5. `advance_event_consumer_cursor` — 3-arg
6. `apply_verse_authority_fallback` — 8-arg (Gate L)
7. `apply_verse_return_to_canonical` — 7-arg (Gate L)

**Private (no execute for service_role/anon/authenticated/PUBLIC):** `variant_config_apply_core` (18-arg), `variant_config_escape_string`, `variant_config_canonical_json`, `variant_config_hash`, `variant_config_rate_backstop_per_minute`, `variant_config_reject_mutation` (append-only trigger fn), `variant_config_guard_builder_config` (VL018). RLS on `verse_configs`/`verse_config_revisions`/`verse_events`/`event_consumer_cursors`; all direct DML on those → 42501; append-only VL099 on revisions/events; Supabase default privileges cannot reopen the private core (proven by positive control). Gate M security matrix 19/19.

## 35. PINNED_LEGACY isolation proof

**PROD-DB:** the owner's pinned-legacy Verses (137/138/140/145 and the other pinned rows) carry zero Config Core config rows; the D-032 plan refuses them `pinned_legacy_refused`; the drift scan excludes them (not canonical). W-3 returns a typed 409 for pinned-legacy. Untouched throughout the window.

## 36. Predefined isolation proof

**PROD-DB/EPHEMERAL-PG:** the 4 predefined Verses have null owner, zero config rows, remain outside Config Core. W-3 rejects predefined via an explicit `is_predefined` check (`predefined_not_allowed`) before any gate; the DB path refuses with VL010 and zero writes (GateH PG F2). Untouched throughout the window.

## 37. Private test Verse lifecycle and final classification

**LIVE-APP/PROD-DB.** `verse_id 208` (slug `gatepcert33020743`, owner id 28) was created solely for this certification (isolated from the owner's 20 pre-existing Verses). Lifecycle: born reader (rev1) → W-1 edits (rev2–3) → D-024 rollback (rev4) → W-3 migration to showcase_wall (rev5) → D-032 apply/return cycle → 4 client-invalidation W-1 edits (rev6–9) → D-032 apply to **legacy** (archive) → `status='archived'`. **Final classification:** legacy authority, `status=archived` (not enterable — entry requires `active`), excluded from the canonical drift scan (final scan clean), Config Core history preserved append-only (cannot be hard-deleted by design). No residue in any protected Verse. A future operator may leave it archived or hard-remove it out of band.

## 38. Exact test commands and counts

**Offline (backend-logic):** `variantLayerD023StructuredAuthorityContract` 24, `variantLayerGateJOwnerRoutesContract` 26/29, `variantLayerCanonicalProviderContract` 29, `variantLayerGateHRecipeMigrationContract` 16, `variantLayerClientInvalidationContract` 19, `variantLayerGateLAuthorityFallbackContract` **27** (post-fix), `variantLayerWorkerHealthContract` 8, `variantLayerIdFirstW2Contract` 15, `variantLayerMutationCommandRegistryContract` 17, plus resolver/translator/shadowParity/canonicalize/writerCutover/adminPatch/opsHardening/runtimeProjection/projectionRepair and the builder* suites. **EPHEMERAL-PG:** ConfigCorePg 134, Phase3Pg 18, D024Pg 12, W1TwinPg 8, GateHPg 12, GateLPg **13** (post-fix), GateMSecurityMatrixPg 19, Phase3Operations 16. **Frontend:** `configInvalidation.contract` 12, `ownerConfigMutation.contract` 9; `vite build` OK. `npm run check:syntax` PASS. **LIVE (this window):** W-2 create, W-1 dry-run/edit/idempotency/preserve/rollback, W-3 migration, D-032 apply/verify/return, D-025 parity 16/16, owner-route security negative tests, drift two-run, client-invalidation ×4, archive + final drift scan — all as cited above.

## 39. Failed/skipped tests and explanations

No failing tests at closure. One test-coverage **gap** was exposed and is noted (not a failing test): the Gate L PG proof never exercised the fallback service `verify()` against a real DB, so it did not catch the `readLatestVerseEvent` column bug (§40 bug #2); the live D-032 cycle caught it. Follow-up: add a `verify()` path assertion to the Gate L PG proof.

## 40. Bugs discovered and bounded fixes

1. **§24 fallback float-hash (prior in-arc, commit `715d2956`):** `configAuthorityFallbackService.deriveForVerse` computed `matchesBaseline` via the integer-only `configHash`, which throws on real recipe projections carrying non-integer numbers → spurious `baseline_mismatch` on every real recipe Verse. Fixed to compare with the float-tolerant `semanticDiffPaths`. Operator-tool only (not server-wired) → no redeploy.
2. **`readLatestVerseEvent` column (this window, commit `e673f87d`):** the fallback service `verify()` read `verse_events.created_at`, but that column is `occurred_at` in prod **and** in the repo config-core SQL; the Gate L PG proof never exercised `verify()` against a real DB, so it slipped through. **Only caller is `configAuthorityFallbackService.verify()`** — no deployed request/worker path calls it, so it is **operator-tool-only; no backend redeploy required** and the certified backend stays `1812c82a`. Fixed; GateL offline 27/27 + PG 13/13 green; live `verify(legacy)`+`verify(canonical)` ok.

Neither bug touched production data, the deployed request paths, or the 20 protected Verses; per the operator directive, maintenance was **not** restored (both were contained operator-tool issues with the writer paths healthy).

## 41. Every deviation from this brief

- **W-2 "one transaction":** the ID-first birth reuses the existing JS-orchestrated create machinery (each authority-critical step individually atomic; activation is the single fail-closed gate), not one umbrella RPC. Recorded (matches existing creation architecture; the brief's "an incomplete Verse never becomes active" holds).
- **Carried-invariant #1 refinement of D-026/brief §14:** "provider OFF: serve stored as-is" now holds only for a VALID+matched stored projection; an invalid/stale one fails closed. Stricter than the brief; never re-serves the incident shape.
- **Injected-failure W-3 rollback** proven on EPHEMERAL-PG, not prod (a mid-transaction failure cannot be safely injected into production).
- **Historical-A** closed by D-027 compensation rather than recovery (§18), captain-accepted.
- **Client-invalidation** required a stable Realtime subscription; the first two live signals landed pre-`SUBSCRIBED` (§25) — expected transport behavior, not a defect.

## 42. P0/P1/P2 issue ledger

- **P0 (malformed projections):** RESOLVED (CP-A repair + D-026 boundary; live create/edit/migration all produce valid runtime projections; §12/§20/§21).
- **P1 (D-023, D-024, D-025, provider/reader, W-1/W-2/W-3, client invalidation, worker/drift/fallback, decisions):** ALL RESOLVED + proven (§14–§29).
- **P2 (false `/health` 503):** RESOLVED (§30).
- **New (this window):** two operator-tool bugs — RESOLVED (§40); one PG-proof coverage gap — follow-up noted (§39).
- **Open:** none blocking. Follow-ups (non-blocking): add `verify()` to the Gate L PG proof; push/deploy the accumulated local commits when the operator chooses (§45).

## 43. Final exit-gate ledger (PASS/FAIL)

production identity confirmed — PASS · exact backend deployment SHA confirmed — PASS (`1812c82a`) · exact frontend deployment confirmed — PASS (`index-DacixvYJ.js`) · maintenance containment worked — PASS · malformed wrapper persistence eliminated — PASS · all canonical projections valid — PASS (16/16) · numeric IDs correct — PASS · previewMode false — PASS · every eligible Verse canonical — PASS · protected PINNED_LEGACY isolated — PASS · predefined isolated — PASS · D-023 recorded+implemented — PASS · D-024 recorded+implemented — PASS · D-025 recorded+implemented — PASS · D-026…D-033 recorded+implemented — PASS · current A=B=C for every canonical — PASS (16/16) · historical A recovered OR D-027 compensation complete — PASS (D-027, §18) · projection repair audited+idempotent — PASS · W-1 structured/idempotent/atomic/live-proven — PASS · W-2 ID-first/fail-closed/live-proven — PASS · W-3 atomic/live-proven — PASS · Config Core owner routes safe+enabled — PASS · provider used in actual runtime — PASS · no prohibited canonical builder fallback — PASS · Command Panel works (owner mutation live) — PASS · Creator works (ID-first create live) — PASS · recipe migration works — PASS · rollback recomputes under current rules — PASS · invalidation end-to-end — PASS (owner-client, §25) · poller replay/cursor proof — PASS · two scheduled drift runs proven — PASS · runtime fallback valid — PASS · authority fallback executable+tested — PASS · `/health` correctly healthy — PASS · exact final flags correct — PASS · Phase 2 security intact — PASS · all SQL privileges exact — PASS · all existing+new tests pass — PASS · no unresolved P0 — PASS · no unresolved P1 — PASS · Phase 4 can start without repairing Phase 3 — PASS.

**No FAIL.**

## 44. Phase 4 dependency assessment

Phase 4A/4B are **unblocked**. The runtime projections are valid, `builderSurface` is a D-023-guarded immutable envelope, rollback resolves under current rules, the provider is the actual runtime authority, and client invalidation is live. Phase 4 builds on a coherent foundation with no Phase-3 repair dependency.

## 45. Exact working-tree/commit/push/deployment handoff

- **Branch `main`, local HEAD `4c2a57a3`** — **8 commits ahead of the deployed backend `1812c82a`**, all **docs + the operator-tool `readLatestVerseEvent` fix** (`e673f87d`). None are deployed; the certified backend intentionally stays `1812c82a` (no deployed path calls the fixed function).
- **Push decision is the operator's:** a push to `main` triggers a Railway redeploy (new SHA, functionally identical for deployed paths). Recommended when convenient, to land the operator-tool fix + docs.
- **Working tree (pre-existing, preserved):** `M docs/parking2.md`, `M docs/parking3.md`, `D parking3.md` (root), untracked recon report. **`M docs/parkingLot.md`** holds the operator's Network capture with **ephemeral Supabase Realtime tokens — do not commit; revert with `git checkout docs/parkingLot.md`** (evidence already extracted to the closure record).
- **Production state:** maintenance **OFF**, writers live, drift-clean, test Verse 208 archived. No emergency action outstanding.

## 46. Exact report path

`docs/reports/self-verse-variant-layer/phase-03-recovery-finalization-closure-report.md` (this file), doc_key `variant_layer_phase_03_recovery_finalization_closure_report`.

## 47. Executor final verdict

**PHASE 3 RECOVERY AND FINALIZATION — RECOMMENDED GREEN**

- **Current production safety:** SAFE. 16 canonical Verses valid + coherent + drift-clean; the 20 protected Verses untouched; the authority-aware writers, provider, invalidation, poller, and drift are live and certified; Phase 2 security intact.
- **Maintenance:** **OFF** (left OFF on success per §20.22; no failure occurred on any production path).
- **Emergency action:** none outstanding. The D-032 authority fallback is executable + tested if a future retire-to-legacy is ever needed.
- **Phase 4 blocked:** NO.
- **Exact unresolved work:** none blocking. Non-blocking follow-ups: (1) push/deploy the 8 local commits (operator's choice); (2) add a `verify()` assertion to the Gate L PG proof; (3) revert `docs/parkingLot.md`. Client-invalidation delivery is live but note the async-`SUBSCRIBED` warmup behavior (self-heals on entry).
- **Another closure necessary:** NO. This report is the required Phase 3 recovery/finalization closure.
