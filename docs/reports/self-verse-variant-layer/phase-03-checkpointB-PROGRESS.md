# Variant Layer Phase 3 — Checkpoint B — LIVE PROGRESS / HANDOFF

**Purpose:** running handoff so any next iteration can resume without re-deriving.
**Update discipline:** the executor MUST update this file before stopping each turn.

- **Last updated:** 2026-07-15 (session: Gate H atomic W-3 recipe migration complete+proven)
- **Branch:** `main`. Latest CODE commit = `e45a96da` (Gate H); handoff/doc commits follow it at the `main` tip. Committed, NOT pushed — no prod deploy in Gate H. **START HERE:** `git log --oneline -6` to see the tip; nothing is pushed to `origin`.
- **Production:** SAFE + UNCHANGED. `/health` → `phase3Maintenance:true` (containment ON, writes paused / reads OK), `authorityAwareWriters:true`, `canonicalProviderEnabled:true` (behaviorally inert until Gate I), `routesEnabled:false`, `idFirstEnabled:false`, realtime/poller/drift ON, `canonicalBuilderConfigFrozenByDb:true`, `sessionStore:unhealthy` (the false-503 P2, fix in Gate L). No prod mutation/deploy/flag change this session.
- **Nothing deployed this session.** All work is offline development + read-only prod schema preflight (brief's Gate O sequencing: build+test everything with maintenance ON, then ONE production deploy+migration+live-cert at the end).
- **Read-only prod preflight this session (aggregate-safe, BEGIN READ ONLY):** `verses.status` is `text DEFAULT 'active'` with **NO CHECK constraint** (so `provisioning`/`failed` are freely insertable — **no verses-table migration needed for ID-first**); `verses.verse_id` is DB-assigned and returned by `create_verse_with_recipe_instance` (which INSERTs `p_status` verbatim — verified from `pg_get_functiondef`), so "allocate ID first" = insert the hidden provisioning row and read back `verse_id`; `verses.visibility` values in use = invite_only/public/unlisted (no CHECK). 29 verses all `status='active'`.

## Governing docs (read these first)
- Brief: `docs/parking3.md` (the recovery+finalization brief; Gates A–P, §-numbered contracts).
- Recon (why RED): `docs/reports/self-verse-variant-layer/phase-03-post-cutover-confirmation-recon.md`.
- Decisions: `docs/variant-layer/DECISIONS.md` (D-001..D-033 recorded).
- Blueprint: `docs/blueprint.md` v3. Context: `docs/variant-layer-docs/variantContext.md`.
- Final report to WRITE at close: `docs/reports/self-verse-variant-layer/phase-03-recovery-finalization-closure-report.md` (doc_key `variant_layer_phase_03_recovery_finalization_closure_report`, 46 sections, evidence-level labels).

## Commit ledger (Checkpoint B)
| SHA | Gate | Summary |
|---|---|---|
| `f6a30ceb` | (CP-A) | projection incident containment + boundary fix (pre-B, deployed) |
| `6a6e3384` | (CP-A) | recorded decisions D-023..D-033 |
| `27ea795c` | E | D-023 owner-patch command registry (allowlist + validator, wired into W-1) |
| `48b22f42` | E | D-023 structured-identity overlay in canonicalToCompilerInput |
| `c904a204` | F | D-024 current-rule rollback (service + model + SQL migration, offline+PG proven) |
| `7c73a7e0` | G + E-twin | ID-first W-2 (idFirstFinalize + createVerseInstance wiring + setVerseStatus + discovery hide) **and** W-1 relational-twin slug/visibility (plpgsql mutation wrapper + VL020 + model/service/W-1 threading). offline 15/15 + PG 8/8, full regression green. |
| `e45a96da` | H | atomic W-3 recipe migration (D-029): new SECURITY DEFINER wrapper `apply_verse_config_recipe_migration` (5th D-033 wrapper) folds recipe-instance archive+activate into the config-commit txn; model+service `applyRecipeMigration`; handler rewrite (atomic + flag-OFF `authority_unavailable` fail-closed); `authority_unavailable` typed error. offline 15/15 + PG 10/10 (failure injection every boundary), full regression green. |

## Gate status
| # | Gate | Status |
|---|---|---|
| 1 | E — D-023 structured authority + registry | **CORE DONE**; relational-twin (remainder #1) **DONE + PROVEN**; remainder #2–5 open (see below) |
| 2 | F — D-024 current-rule rollback | **CORE DONE + PROVEN**, wiring deferred to J/K, migration applies at O |
| 3 | G — true ID-first W-2 creation | **DONE + PROVEN** (offline §12 matrix 15/15 + relational passthrough; PG twin 8/8; migration NOT needed for status, applies-at-O for the relational wrapper) |
| 4 | H — atomic W-3 recipe migration | **DONE + PROVEN** (offline 15/15 + PG 10/10 failure-injection; new D-033 wrapper; migration applies at O) |
| 5 | I — actual provider & reader cutover | NOT STARTED (unblocked — Gate H complete+proven) ← NEXT |
| 6 | J — safe Config Core owner routes | NOT STARTED |
| 7 | K — end-to-end client invalidation | NOT STARTED |
| 8 | L — poller/drift/fallback/health/version | NOT STARTED |
| 9 | M+N — SQL security + full test matrix | NOT STARTED |
| 10 | O — final migration & deploy sequence | NOT STARTED (autonomous per owner) |
| 11 | P — bounded live production cert | NOT STARTED (autonomous per owner) |
| 12 | Final report + D-025 historical-A branch | NOT STARTED |

Harness Task list mirrors this (#1–#12) with per-task `done`/`remaining` metadata.

## What's DONE (verified)
### Gate E core
- `backend-logic/verseArch/configCore/mutationCommandRegistry.js` — `FORBIDDEN_OWNER_PATCH_KEYS` (envelope/identity/projection/hash roots), `OWNER_COMMAND_MAP` (allowlist grounded on the real live surface = designProfile+showcase+taxonomy owner controls), `validateOwnerBuilderPatch`, `summarizeMutationCommandRegistry`. PURE.
- Wired into `verseService.updateVerseAdminConfig` canonical lane (rejects forbidden/unknown owner keys pre-merge → typed 400). `configCoreErrors.js` adds the two codes.
- `canonicalToCompilerInput` (legacyTranslator.js) now force-overlays structured identity (structured wins on divergence).
- Tests: `variantLayerMutationCommandRegistryContract.mjs` (17), translator C3, no regressions.

### Gate F (D-024)
- `configCoreService.applyRollback` rewritten; `configCoreModel` adds `readVerseConfigRevision` + `payload_version` + evolved `rpcApplyRollback`.
- `scripts/sql/2026-07-14_variant_layer_phase3_d024_rollback.sql` — evolved `apply_verse_config_rollback` (fidelity VL015 → delegate to core, stamps FRESH projection, service_role-only).
- Proven: offline contract +9, `variantLayerD024RollbackPgProof.mjs` +12 vs REAL Postgres.

### Gate G (D-028) — ID-first, fail-closed W-2  ✅ DONE + PROVEN
- **`configCore/idFirstFinalize.js`** (NEW): injectable, fail-closed `finalizeIdFirstEligibleVerse` — canonicalize FAIL-CLOSED → D-026 invariants (canonical authority + revision≥1 + a VALID top-level runtime projection: real numeric id, previewMode:false, manifest+routes) → ACTIVATE. Any failure → hidden, cleanable record (`failed`, or `provisioning` if the status write itself fails) and returns `{activated:false}` (never rethrows for an expected failure). Exports `ID_FIRST_HIDDEN_STATUSES=['provisioning','failed']`, `ID_FIRST_STATUS`, `FINALIZE_STAGE`.
- **`verseService.createVerseInstance`** wired: `const idFirstEligible = getRolloutFlags().idFirstEnabled && identityFromCompile.hasRecipe`; `initialStatus = idFirstEligible ? 'provisioning' : 'active'` used in BOTH the create RPC and the fallback insert; the tail canonicalize block now branches: ID-first → mandatory finalize+activate (503 `verse_provisioning_failed` on non-activation, **no 201**), else → existing best-effort legacy path UNCHANGED.
- **`verseModel.setVerseStatus`** (NEW) flips provisioning→active / →failed (never touches builder_config, so VL018 unaffected). **`fetchDiscoverUserVerses`** exclusion widened to also hide `provisioning`,`failed` (the one confirmed non-active-filtered browse read; entry already requires status='active').
- **`verseIdentityAllocation.js`** header updated: `VARIANT_ID_FIRST_ENABLED` is no longer a no-op — it's consumed per-request by createVerseInstance. The live path reuses the existing atomic create machinery + canonicalizeVerse (NOT the standalone `createIdFirstInitializer`, which stays a documented contract primitive).
- **No verses-table migration needed** (status has no CHECK). Proven: `variantLayerIdFirstW2Contract.mjs` §12 matrix 15/15 (success, canon-fail, authority-fail, wrapper/preview/WRONG-id projection fail, idempotent already-canonical, cleanup-when-status-write-throws, never-writes-'active'-on-failure).

### Gate E remainder #1 — W-1 relational-twin slug/visibility  ✅ DONE + PROVEN
- **`scripts/sql/2026-07-14_variant_layer_phase3_w1_relational_twin.sql`** (NEW): `apply_verse_config_mutation` sql→plpgsql, +`p_relational_slug`/`p_relational_visibility` (18→20 args). After the shared committer, mirrors slug/visibility onto `verses` in the SAME txn (SKIPPED on replay); slug collision → **VL020** rolls the WHOLE mutation back; service_role-only grant. Applies at Gate O.
- Threaded `relationalSlug`/`relationalVisibility` through `rpcApplyMutation` (model) → `applyMutation` (service) → `updateVerseAdminConfig` (W-1, computed from `mergedConfig` ONLY when the owner patch touched slug/privacy via `validateOwnerBuilderPatch().relationalTwins`). `configCoreErrors` adds **VL020 slug_taken (409)**.
- Ephemeral harness `verses` stub gains a `visibility` column (mirrors prod; the wrapper mirrors it). Proven: `variantLayerW1RelationalTwinPgProof.mjs` 8/8 (atomic mirror, replay-skip, VL020 full-rollback, VL018-freeze-not-blocking, null-twin no-op) + offline passthrough 2/2.

### Gate H (D-029) — atomic W-3 recipe migration  ✅ DONE + PROVEN
- **`scripts/sql/2026-07-15_variant_layer_phase3_gate_h_recipe_migration.sql`** (NEW): SECURITY DEFINER wrapper `apply_verse_config_recipe_migration` (17 args, RETURNS `revision,replayed,recipe_instance_id uuid,archived_instance_id uuid`). Delegates the config commit to `variant_config_apply_core` (mutation_class hard-fixed `'migration'`, `rollback_of NULL`) FIRST, then — SAME txn, only when `replayed IS NOT TRUE` — archives the current active `verse_recipe_instances` row (frees the partial-unique `verse_recipe_instances_one_active` slot) and INSERTs the target instance (`status='active'`) from the server-derived `p_recipe_instance` JSONB. Any failure in the instance transition rolls the config commit + projection stamp + archive ALL back (one RPC = one txn). Service-role-only grant (5th D-033 wrapper); private core stays inaccessible to service_role.
- **`configCoreModel.rpcApplyRecipeMigration`** + **`configCoreService.applyRecipeMigration`** (NEW): service derives config/effective hashes, fingerprint, migration-class impact, re-checks owner, then calls the wrapper. Returns `{revision,replayed,impact,effectiveHash,recipeInstanceId,archivedInstanceId}`. Fail-closed on missing/blank target identity (`invalid_recipe_identity`) BEFORE any DB call.
- **`migrateVerseRecipeHandler`** rewrite: the `CONFIG_CORE_MIGRATION` branch now calls `applyRecipeMigration` (atomic) and loads the now-active instance via `getActiveRecipeInstanceForVerse` for the response/seeding (synthesizes a minimal summary from the committed id if the read degrades — never a false 500 after a successful commit). The old `applyMutation`+separate `archiveRecipeInstance`/`insertRecipeInstance` non-atomic path is GONE from the canonical branch (still used for the eligible-legacy `else` branch, unchanged). Starter seeding skipped on idempotent replay (`seedStarter && !migrationReplayed`). Response `archived_instance_id` = the wrapper's archived id.
- **Flag-OFF fail-closed (§13):** when `authorityAwareWriters` is OFF, the handler reads authority and, if the verse is CANONICAL, returns typed `authority_unavailable` (503) instead of falling to a legacy builder_config write that would trip VL018 with an opaque 500. Non-canonical (eligible legacy) keeps the unchanged legacy path. New Node-level code `authority_unavailable` in `configCoreErrors.js` (503; not a SQLSTATE).
- **Pinned-legacy → typed 409** (`PINNED_LEGACY_RECOVERY_REASON`) and **predefined isolation** (owner-gate: predefined verses have null owner → 403 before any migration logic) both preserved.
- **Proven:** `variantLayerGateHRecipeMigrationContract.mjs` offline 15/15 (service orchestration + fail-closed + 5 handler source-gates); `variantLayerGateHRecipeMigrationPgProof.mjs` PG 10/10 — happy path (config rev↑ + projection stamp + event + archive old + activate new, one txn, exactly one active), idempotent replay (no double-migrate), **instance-INSERT failure → FULL rollback (config rev NOT advanced, projection unchanged, previous instance STILL active, no orphan rev/instance)**, stale-CAS config-commit failure isolation (VL001), non-canonical refusal (VL010, no partial write), no-prior-instance edge (archived_id NULL), grants (service_role only). Read-only prod introspection confirmed the exact `verse_recipe_instances` schema modeled in the PG stub (uuid PK, status CHECK active/archived/migrating/failed, `one_active` partial-unique, FK→verses).

## What's LEFT (actionable)
### Gate E remainder
1. ✅ **DONE + PROVEN** — Relational-twin slug/visibility atomicity (see "What's DONE" above). Migration `2026-07-14_variant_layer_phase3_w1_relational_twin.sql` applies at Gate O.
2. **Client idempotency UUID** — W-1 fallback `w1:${verseId}:${traceId}` creates benign 2nd revisions on retry (D-011). Frontend must generate + reuse a UUID; backend already accepts `req.body.idempotencyKey`. Overlaps Gate K.
3. **Frontend structured senders** — verseNav.jsx L3034 + actionSheetBlock.jsx L1371 send `builder_config:{designProfile}`; move to structured ops + stable UUID.
4. **Owner routes reject full afterConfig** — overlaps Gate J.
5. **Remaining §10 tests** — surface-immutable-under-instant/transactional, migration-only baseline replacement, retry idempotency, CAS conflict, relational-twin consistency, no-swallowed-partial-governance.

### Gate G — ID-first W-2  ✅ DONE + PROVEN (see "What's DONE"). Two recorded implementation notes for the closure report:
- **"one DB transaction" scope:** the birth reuses the existing JS-orchestrated create machinery (create-hidden RPC/fallback → recipe instance/rooms → subaccount → seeds → `finalizeIdFirstEligibleVerse`), NOT a single umbrella RPC. Each authority-critical step is individually atomic (the create RPC is one txn; `apply_verse_config_init` is one txn; the status flip is one statement) and **activation is the single fail-closed gate** — matches the brief's "external side effects ordered so an incomplete Verse never becomes active." Deviation recorded (bounded, matches existing creation architecture).
- **"required seeds":** the activation gate requires canonical authority + a valid projection (+ subaccount/seeds attempted). Recipe live-content seeds (prompts/ambient/cadence) remain **best-effort** exactly as legacy (a Hearth without a seed prompt is still valid) — they run before finalize but do not block activation. Recorded as a clarification, not a new decision.
- **Gate O verification item:** confirm the prod `create_verse_with_recipe_instance` still INSERTs `p_status` verbatim (verified read-only this session) so `provisioning` is honored; and re-confirm no `verses.status` CHECK was added.

### Gate H — atomic W-3  ✅ DONE + PROVEN (see "What's DONE" above). Gate O verification items:
- Confirm the prod `verse_recipe_instances` schema still matches the wrapper's INSERT (uuid PK default, status CHECK, `verse_recipe_instances_one_active` partial-unique, recipe_key nonempty CHECK) — introspected read-only this session; re-confirm at O before applying.
- The migration `2026-07-15_variant_layer_phase3_gate_h_recipe_migration.sql` applies at Gate O (additive; only ADDS the new wrapper — no change to core/mutation/init/rollback wrappers).
- Live W-3 cert (§21) exercises this wrapper on the private test Verse incl. an injected-failure full-rollback proof.

### Gate I — provider/reader cutover  ← NEXT
`configProvider.js` `makeConfigProvider().getVerseConfigView` has NO non-test caller; `VARIANT_CANONICAL_PROVIDER_ENABLED` controls nothing. Wire it into required readers: verse entry (`verseService` ~L7278 spreads compiled_payload), verseService preview/get-owned, verseModel canonical reads, `contentDeliveryService` fallback (reads builder_config.name), recipe-instance identity, `controlOverviewService` (reads builder_config). Never fall through to frozen builder_config for canonical rows; invalid stored projection → recompute-in-memory + alert (reads never mutate). Classify all ~38 backend + 5 frontend `builder_config` refs. Flag final ON. Tests §14.
- **CARRY-FORWARD (owner directive, from the Gate H task):** provisioning/failed Verses (the ID-first hidden lifecycle from Gate G — `ID_FIRST_HIDDEN_STATUSES=['provisioning','failed']`) must be excluded from EVERY normal user-facing list, INCLUDING the owner's own Verse list ("My Verses"). Gate G already widened `fetchDiscoverUserVerses`; the CP-B grounding note flagged that the owner "My Verses" read still briefly shows the owner's own provisioning row. Gate I must audit + fix the owner-facing verse-list reads (`get_my_verses` RPC path / `enrichOwnedRowsWithManifestSurface` and any other owned/joined/invited list) so hidden-status rows never surface. Entry gate (status='active') already blocks entry; this is about the LIST surfaces. Add tests.

### Gate J — safe Config Core owner routes (currently OFF)
`configCoreController`/`configCoreRoutes` — accept only structured ops + expectedRevision + client UUID + preview/dry-run; server derives config/class/impact/hashes/projection/payload version. Reject full afterConfig/builderSurface/compiled payload/hash. Rollback route → D-024 applyRollback (wire controller invalidation after commit). Register owner-only in `routeCapabilityRegistry`. Flag `VARIANT_CONFIG_CORE_ROUTES_ENABLED` ON. Tests §15.

### Gate K — end-to-end client invalidation
Server: require configured secret when invalidation ON (remove public/fixed fallback salt — HMAC in `verseEventInvalidation.js` falls back to a public salt if SESSION_SECRET absent → fail closed). Expose authenticated owner-only capability (opaque channel + current revision + protocol version). Client (rora-frontend): subscribe while verse/account active, retain revision, refetch on higher/reconnect, ignore equal/lower, unsubscribe on nav/unmount, never apply broadcast as config. Deploy frontend via Vercel; confirm bundle. Tests §16.

### Gate L — poller/drift/fallback/health/version
Poller: keep cursor/poison/replay, expose last-success. Drift: durable last-started/succeeded/scanned/alerts/version; **TWO distinct scheduled prod runs after final deploy (≥30min each, not faked)**. Fallback operator tool: plan/dry-run/apply-confirm/verify/return-to-canonical (D-032); full cycle only on private test Verse, live canonical = plan/dry-run only. Health: fix false session-store 503 (mount check after session middleware), expose deployed SHA + flag booleans + worker last-success, no secrets. Tests §17.

### Gate M+N — security + full test matrix
Migrations additive/txn/lock+stmt-timeout/idempotent/clean-install+upgrade tested/checksum/preflight. Functions: search_path pinned, PUBLIC/anon/authenticated revoked, service_role only for D-033 wrappers, private core denied to service_role. Re-run Phase 2 privilege matrix. **N: rerun ALL suites (§19 list) + new; RECONCILE `variantLayerPhase3PgProof.mjs` L189-205 (old rollback assertion) + L60 WRAPPER_FUNCTIONS rollback sig — fold d024 migration into ephemeral harness `applyPhase3` chain and update to D-024.**

### Gate O — final migration & deploy (AUTONOMOUS per owner)
Maintenance ON → record counts → preflight → apply final migration(s) → verify schema/priv/zero-data-change → deploy exact backend SHA + frontend → verify versions → enable provider→routes→writers→id-first→realtime→poller→drift → maintenance off for bounded proof window → cert → observe 2 drift runs. Final flags §20. Deploy = `git push main` via ephemeral ssh-agent+askpass (passphrase key, no TTY); flags = Railway env vars (operator sets).

### Gate P — bounded live cert (AUTONOMOUS per owner)
Private test owner/Verse (no impersonation). W-2/W-1/W-3/rollback/fallback/client-invalidation live proofs (§21). Archive test Verse after.

### Gate 12 — D-025 historical-A + closure report
D-025 three-way A/B/C parity + historical-A recovery attempt (backup/PITR aggregate-safe) OR D-027 compensation. Write the 46-section closure report. Final verdict GREEN/YELLOW/RED.

## Key grounding facts / gotchas
- CP-A boundary = `configCore/runtimeProjection.js` (`compilePersistedProjection`/`validatePersistedPayload`/`classifyStoredProjection`) — ONLY sanctioned way to stamp `compiled_payload` (D-026).
- Shared committer = `variant_config_apply_core` (in resolver_cutover SQL): idempotency→lock→authority→CAS→hash-verify→atomic config+projection stamp→revision row (after_effective_hash)→events. Rollback/mutation wrappers delegate to it.
- D-033 service-role wrappers: `apply_verse_config_mutation`, `apply_verse_config_rollback`, `apply_verse_config_init`, `advance_event_consumer_cursor`, **`apply_verse_config_recipe_migration` (Gate H, 5th)**. Private core + helpers NOT executable by service_role.
- **Gate H wrapper (`apply_verse_config_recipe_migration`)** = 17-arg SECURITY DEFINER, RETURNS `(revision,replayed,recipe_instance_id uuid,archived_instance_id uuid)`. It is a NEW function (does not replace any existing wrapper), so it does NOT affect the 18-arg vs 20-arg mutation-wrapper reconciliation. At Gate M/N: fold `2026-07-15_variant_layer_phase3_gate_h_recipe_migration.sql` into the shared ephemeral harness chain (currently the Gate H PG proof applies it + creates a `verse_recipe_instances` stub itself) and add the new sig to `variantLayerConfigCorePgProof` WRAPPER_FUNCTIONS + the D-033 privilege matrix.
- `verse_recipe_instances` (16 rows in prod = the 16 canonical) — `id uuid` PK, `verse_id bigint` FK→verses ON DELETE CASCADE, `status` CHECK ∈ active/archived/migrating/failed, partial-unique `verse_recipe_instances_one_active (verse_id) WHERE status='active'`, `recipe_key` nonempty CHECK. The Gate H wrapper archives-then-inserts (order matters: archive frees the active slot). NOT in repo SQL migrations (created directly in Supabase) — the Gate H PG proof stubs it faithfully.
- Compiler tolerates unknown builder_config keys (no input allowlist) → D-023 needs its own allowlist.
- ONLY live `/admin/config` sender = `builder_config:{designProfile}` (not in CONTROL_REGISTRY) → allowlist MUST include it.
- `verses` has NO uuid (`verse_id` integer); Config Core keys bigint. `verse_id` is DB-assigned (a trigger/RPC sets it = `id`); `create_verse_with_recipe_instance(...p_status...)` INSERTs `p_status` verbatim + `returning verse_id` → true ID-first via the existing insert.
- `verses.status` has **NO CHECK constraint** in prod (`text DEFAULT 'active'`) → `provisioning`/`failed` insertable with no migration. Hidden = entry requires status='active' (verseService ~L7113) + discovery now excludes provisioning/failed. **Audit remaining verse-list reads for the provisioning window as part of Gate I** (name-resolution → entry gate catches it; owner "my verses" briefly shows own provisioning row — acceptable, flips within the request).
- Mutation wrapper is now **20-arg** after `2026-07-14_variant_layer_phase3_w1_relational_twin.sql` (adds `p_relational_slug`,`p_relational_visibility`). Grant/D-033 registry + `variantLayerConfigCorePgProof` WRAPPER_FUNCTIONS list must be updated to the 20-arg mut sig at Gate M/N (currently the existing PG proofs do NOT apply the twin migration, so they stay on the 18-arg sig and pass — reconcile when folding into the shared harness chain).
- VL020 = slug_taken (relational-twin collision, 409). VL018 freeze only blocks builder_config changes → slug/visibility/status/compiled_payload updates are allowed.
- `verse_config_revisions`/`verse_events` are APPEND-ONLY (trigger VL099 rejects UPDATE/DELETE) — can't corrupt stored hashes in tests.
- Ephemeral-PG harness: `tests/support/configCoreEphemeralPg.mjs` `startConfigCorePg({applyPhase3:true})` applies base→helper→resolver_cutover. Add new migrations via `H.admin.query(readFileSync(...))`. Stub `verses` now has `visibility` (mirrors prod). embedded-postgres devDep, real PG.

## Test commands (run from `backend-logic/`)
- Offline suites: `node tests/<name>.mjs` (registry, resolver/translator, shadowParity, canonicalize, writerCutover, projectionRepair, ConfigCoreOffline, operationalHardening, adminPatch, **idFirstW2**).
- PG proofs: `node tests/variantLayerD024RollbackPgProof.mjs`, `variantLayerConfigCorePgProof.mjs`, `variantLayerPhase3PgProof.mjs`, `variantLayerW1RelationalTwinPgProof.mjs`, **`variantLayerGateHRecipeMigrationPgProof.mjs`**.
- Gate H suites: `node tests/variantLayerGateHRecipeMigrationContract.mjs` (offline), `node tests/variantLayerGateHRecipeMigrationPgProof.mjs` (PG).
- Syntax: `npm run check:syntax`. Live health: `curl -s https://api.rorasocial.com/health`.
- This session's green (Gate H): **GateH offline 15/15, GateH PG 10/10**, + full regression: idFirstW2 15/15, W1RelationalTwinPg 8/8, ConfigCorePg 134, Phase3Pg 18, D024 12, resolver/translator 31, shadowParity 17, canonicalize 6, runtimeProjection 12, phase3Ops 16, writerCutover 14, adminPatch 7, opHardening 5, ConfigCoreOffline 103, mutationRegistry 17, projectionRepair 4, builder 99/56/209, recipeInstance 35, check:syntax PASS.

## NEXT ACTION
Gate H is **DONE + PROVEN** (`e45a96da`). Start **Gate I — actual provider & reader cutover** (§14). Make `VARIANT_CANONICAL_PROVIDER_ENABLED` behaviorally real: wire `configProvider.getVerseConfigView` (currently NO non-test caller) into the required readers (verse entry ~`verseService` L7278 compiled_payload spread, preview/get-owned, `verseModel` canonical reads, `contentDeliveryService` fallback, recipe-instance identity, `controlOverviewService`). Never fall through to frozen builder_config for canonical rows; invalid stored projection → recompute-in-memory + operational alert (reads never mutate). Classify ALL ~38 backend + 5 frontend `builder_config` refs into the §14 inventory categories; no prohibited canonical legacy fallback may remain. **CARRY-FORWARD (owner directive):** provisioning/failed Verses must be excluded from EVERY normal user-facing list INCLUDING the owner's "My Verses" list — audit + fix the owned/joined/invited list reads (`get_my_verses` path / `enrichOwnedRowsWithManifestSurface`), add tests. Develop offline + PG-prove; flag final ON at Gate O.
Also still open in Gate E: remainder #2–5 (client idempotency UUID [K], frontend structured senders, owner routes reject full afterConfig [J], §10 tests). Keep maintenance ON. Do NOT touch production until Gate O.
