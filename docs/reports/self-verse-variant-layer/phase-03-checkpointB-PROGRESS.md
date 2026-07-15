# Variant Layer Phase 3 — Checkpoint B — LIVE PROGRESS / HANDOFF

**Purpose:** running handoff so any next iteration can resume without re-deriving.
**Update discipline:** the executor MUST update this file before stopping each turn.

- **Last updated:** 2026-07-14 (session: Gate E core + Gate F complete)
- **Branch:** `main` · **HEAD:** `c904a204`
- **Production:** SAFE. `/health` → `phase3Maintenance:true` (containment ON, writes paused / reads OK), `authorityAwareWriters:true`, `canonicalProviderEnabled:true` (behaviorally inert until Gate I), `routesEnabled:false`, `idFirstEnabled:false`, realtime/poller/drift ON, `canonicalBuilderConfigFrozenByDb:true`, `sessionStore:unhealthy` (the false-503 P2, fix in Gate L).
- **Nothing deployed this session.** All work is offline development (brief's Gate O sequencing: build+test everything with maintenance ON, then ONE production deploy+migration+live-cert at the end).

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

## Gate status
| # | Gate | Status |
|---|---|---|
| 1 | E — D-023 structured authority + registry | **CORE DONE**, remainder open (see below) |
| 2 | F — D-024 current-rule rollback | **CORE DONE + PROVEN**, wiring deferred to J/K, migration applies at O |
| 3 | G — true ID-first W-2 creation | NOT STARTED |
| 4 | H — atomic W-3 recipe migration | NOT STARTED |
| 5 | I — actual provider & reader cutover | NOT STARTED |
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

## What's LEFT (actionable)
### Gate E remainder
1. **Relational-twin slug/visibility atomicity** — canonical W-1 branch does NOT update `verses.slug`/`verses.visibility` (legacy branch does). Recon P1. Fix atomically: add `p_relational_slug`/`p_relational_visibility` to the mutation wrapper (plpgsql, UPDATE verses after core, skip on replay), thread through model+service+W-1 handler. Same file/migration family as Gate F.
2. **Client idempotency UUID** — W-1 fallback `w1:${verseId}:${traceId}` creates benign 2nd revisions on retry (D-011). Frontend must generate + reuse a UUID; backend already accepts `req.body.idempotencyKey`. Overlaps Gate K.
3. **Frontend structured senders** — verseNav.jsx L3034 + actionSheetBlock.jsx L1371 send `builder_config:{designProfile}`; move to structured ops + stable UUID.
4. **Owner routes reject full afterConfig** — overlaps Gate J.
5. **Remaining §10 tests** — surface-immutable-under-instant/transactional, migration-only baseline replacement, retry idempotency, CAS conflict, relational-twin consistency, no-swallowed-partial-governance.

### Gate G — ID-first W-2 (`verseService.createVerseInstance` ~L15221)
Current = create-then-canonicalize (returns 201 with eligible legacy Verse on canonicalization failure). Wire `VARIANT_ID_FIRST_ENABLED` (uses `configCore/verseIdentityAllocation.js`, currently unused): allocate numeric id first → hidden provisioning → compile real-id previewMode:false → recipe instance → canonical config/rev1/event → stamp projection → seeds → parity → activate atomically → 201 only after all complete. Failure = hidden recoverable record. Tests brief §12.

### Gate H — atomic W-3 (`verseService.migrateVerseRecipeHandler` ~L17592)
Current = Config Core commit precedes non-atomic archive/insert of recipe instance. Make one transaction: authz → lock → validate target identity → build/resolve/compile target → verify parity → archive prev instance → activate target → Config Core migration revision → stamp projection → event → commit together. Pinned legacy → 409 no writes. Authority flag OFF → typed authority-unavailable (not accidental legacy write). Failure-injection tests each boundary (§13). Likely a transactional RPC in the migration family.

### Gate I — provider/reader cutover
`configProvider.js` `makeConfigProvider().getVerseConfigView` has NO non-test caller; `VARIANT_CANONICAL_PROVIDER_ENABLED` controls nothing. Wire it into required readers: verse entry (`verseService` ~L7278 spreads compiled_payload), verseService preview/get-owned, verseModel canonical reads, `contentDeliveryService` fallback (reads builder_config.name), recipe-instance identity, `controlOverviewService` (reads builder_config). Never fall through to frozen builder_config for canonical rows; invalid stored projection → recompute-in-memory + alert (reads never mutate). Classify all ~38 backend + 5 frontend `builder_config` refs. Flag final ON. Tests §14.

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
- D-033 service-role wrappers: `apply_verse_config_mutation`, `apply_verse_config_rollback`, `apply_verse_config_init`, `advance_event_consumer_cursor`. Private core + helpers NOT executable by service_role.
- Compiler tolerates unknown builder_config keys (no input allowlist) → D-023 needs its own allowlist.
- ONLY live `/admin/config` sender = `builder_config:{designProfile}` (not in CONTROL_REGISTRY) → allowlist MUST include it.
- `verses` has NO uuid (`verse_id` integer); Config Core keys bigint.
- `verse_config_revisions`/`verse_events` are APPEND-ONLY (trigger VL099 rejects UPDATE/DELETE) — can't corrupt stored hashes in tests.
- Ephemeral-PG harness: `tests/support/configCoreEphemeralPg.mjs` `startConfigCorePg({applyPhase3:true})` applies base→helper→resolver_cutover. Add new migrations via `H.admin.query(readFileSync(...))`. embedded-postgres devDep, real PG.

## Test commands (run from `backend-logic/`)
- Offline suites: `node tests/<name>.mjs` (registry, resolver/translator, shadowParity, canonicalize, writerCutover, projectionRepair, ConfigCoreOffline, operationalHardening, adminPatch).
- PG proofs: `node tests/variantLayerD024RollbackPgProof.mjs`, `variantLayerConfigCorePgProof.mjs`, `variantLayerPhase3PgProof.mjs`.
- Syntax: `npm run check:syntax`. Live health: `curl -s https://api.rorasocial.com/health`.

## NEXT ACTION
Start Gate G (ID-first W-2) or Gate H (atomic W-3) — both migration-bearing; develop offline + PG-prove. Also close Gate E relational-twin (fold into a mutation-wrapper migration alongside the same file family). Keep maintenance ON. Do NOT touch production until Gate O.
