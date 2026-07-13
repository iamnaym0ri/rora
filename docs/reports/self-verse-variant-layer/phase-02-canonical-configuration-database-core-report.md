# Variant Layer — Phase 2: Canonical Configuration Database Core — Report

**doc_key:** `variant_layer_phase_02_config_core_report`
**Date:** 2026-07-12 · **Branch:** main · **Head at start:** `50e9299d` (no commits made)
**Executor:** Claude Code / Opus · **Mode:** backend foundation + transactional infrastructure
**Binding architecture:** `docs/blueprint.md` v3 (2026-07-11) · **Brief:** `docs/parking3.md` (Phase 2)
**Binding decisions:** `docs/variant-layer/DECISIONS.md` D-001…D-019
**Binding Phase 1 verdict:** GREEN
**Recommended verdict:** **GREEN** (with one repository-truth deviation flagged for captain ratification — §22)

> Acknowledgment: I read the persistent Variant Layer context, Blueprint v3 (Part 0, §7, §9,
> §11, §12, §13.1), the Phase 2 brief, the Phase 0 Variant Layer recon, the Phase 0
> Resource/Support recon, the full Phase 1 report + Phase 1 closure report, `DECISIONS.md`, and
> AGENTS.md, then re-verified repository + database truth. The blueprint governs architecture,
> the repository governs implementation truth, the brief governs scope; architectural deviations
> are reported, not decided.

---

## 1. Executive summary

Phase 2 builds the **protected, behaviorally-dormant** Config Core transaction foundation:
canonical configuration storage, append-only revisions + events, durable consumer cursors,
one atomic mutation RPC (CAS + config + revision + events in a single transaction), forward-only
rollback, idempotent replay checked before CAS, a DB rate backstop, deterministic canonical-JSON
hashing proven byte-identical across Node and Postgres, L0 structural validation, owner-only
Config Core routes with a route–capability registry, and dormant ID-first init plumbing.

Everything is proven on a **real, ephemeral, non-production PostgreSQL** (embedded-postgres 18.4;
no docker/sudo). No migration was applied to production. No live Verse was canonicalized; the 9
PINNED_LEGACY and 4 predefined Verses are untouched. Existing product paths are unchanged (four
required regression suites green with identical counts; `verseController` still loads; new routes
are mounted only behind an OFF-by-default flag and act only on canonical-authority Verses, of
which none exist yet).

**174 new Config Core assertions pass (94 offline + 80 ephemeral-PG); 399 regression assertions
pass.** One repository-truth deviation is flagged: `verses` has no uuid, so Config Core keys by
`verse_id bigint` with a real FK (blueprint assumed `uuid`); this preserves all architecture
semantics and is the only safe choice (uuid would require a forbidden second identity source).

## 2. Recommended status

**GREEN.** Every Phase 2 exit-gate condition (brief §20) is met and proven (§23 ledger). The
single deviation is column-type adaptation to live schema — semantics-preserving and captain-
ratifiable — not a blocker. Phase 3 can build the resolver and perform controlled cutover without
redesigning Phase 2.

## 3. Context consumed

- `docs/variant-layer-docs/variantContext.md`; `docs/blueprint.md` v3 (Part 0; §2, §5, §7.2–7.4,
  §9, §11, §12, §13.1; Phase 2 §626–639).
- `docs/parking3.md` (Phase 2 brief, incl. D-018/D-019 overlays).
- `docs/variant-layer/DECISIONS.md` (D-001…D-017; D-018/D-019 added by this phase — §4 below).
- Phase 0 Variant recon `phase-00-variant-layer-deep-system-recon.md` (read in full).
- Phase 0 Resource/Support recon `phase-00-inter-verse-resource-and-rora-support-recon.md` (full).
- Phase 1 report `phase-01-compatibility-legacy-terminology-report.md` (full) + Phase 1 closure
  report `phase-01-closure-report.md` (full — writer inventory, D-015/016/017, artifact removal).
- `AGENTS.md`; live migration conventions; `shared/db.js`, `shared/rateLimit.js`,
  `middlewares/requireAuth.js`; verse route/ownership/creation code; `Rora Vault/00 Generated/database-schema.md`.

## 4. Decisions recorded (D-018, D-019) — before implementation

Per brief §4, **D-018** (stored `config_hash` vs resolver `effective_hash` are distinct;
`effective_hash` nullable until Phase 3; revision hashes are `before_config_hash`/
`after_config_hash`) and **D-019** (RPC truth: DB-sourced `before_config`, idempotency lookup
before CAS, replay integrity, fingerprinted intent, transaction-assigned event verse/revision)
were recorded in `DECISIONS.md` verbatim from the brief **before** any implementation. D-001…D-017
were not modified. A subordinate implementation note (verse identity type) is recorded there too
as a repository-truth adaptation (see §22) — not a new architectural decision.

## 5. Fresh repository and database truth

- **Migrations** are hand-authored, date-prefixed, idempotent SQL under
  `backend-logic/scripts/sql/`, applied manually (no runner; backend DB layer disables raw SQL,
  uses supabase-js). Confirmed against `2026-07-08_self_verse_signals.sql`.
- **Only configured DB = production** Supabase (`…supabase.co`). No docker/psql/supabase-CLI/local
  PG. Resolved for testing with **embedded-postgres** (real PG 18.4, user-space, ephemeral,
  non-production). Verified features: built-in `sha256()`, `gen_random_uuid()`, non-superuser role
  isolation, append-only triggers, RLS/REVOKE enforcement.
- **Identity types (verified):** `verses.id integer` PK; `verses.verse_id integer` UNIQUE (the
  universal verse-scoped FK target — **no uuid exists on `verses`**); `rora.id integer` (users);
  `verse_recipe_instances.id uuid`. Newest convention (`verse_owner_audit_events`, `self_verse_*`):
  `verse_id bigint`, actor ids `bigint`, FK → `verses(verse_id)`.
- **Auth:** session-based; `requireAuth` sets `req.user.id` (integer, server-trusted).
- **Ownership:** `Number(verse.owner_user_id) === Number(userId)`; predefined = `is_predefined` or
  `owner_user_id IS NULL`.
- **Rate limiting:** `rateLimitKeyed({key,windowSec,limit})` (Redis/in-memory).
- **Routes:** verse-scoped `/:id/…` sub-routers `router.use("/", subRouter)` in `verseController`;
  DB via `supabase` (service_role) `supabase.rpc(name, params)`.
- **Writers (D-016 reconfirmed):** W-1 `updateVerseAdminConfig` (verseService.js:15831),
  W-2 `createVerseInstance` (:15159), W-3 `migrateVerseRecipeHandler` (:17401) — all present.
- **Live counts (read-only, counts-only probe 2026-07-12T23:56Z):** 29 verses = **4 predefined**
  + 25 self-verse; 16 active recipe instances → **9 identity-less PINNED_LEGACY**. Matches Phase 1.

## 6. Complete file and migration change list

**New (untracked):**

| Path | Kind |
|---|---|
| `backend-logic/scripts/sql/2026-07-12_variant_layer_config_core.sql` | migration (tables, triggers, RLS, grants, canonical-JSON/hash fns, RPCs) |
| `backend-logic/verseArch/configCore/canonicalJson.js` | deterministic canonical JSON + `config_hash` (Node) |
| `backend-logic/verseArch/configCore/configCoreSchema.js` | L0 validation, enums, JSON-Pointer, event descriptors |
| `backend-logic/verseArch/configCore/configCoreErrors.js` | typed errors + SQLSTATE map + no-leak projection |
| `backend-logic/verseArch/configCore/configCoreFingerprint.js` | idempotency fingerprint (D-019) |
| `backend-logic/verseArch/configCore/configCoreModel.js` | supabase RPC wrappers + owner/authority reads |
| `backend-logic/verseArch/configCore/configCoreService.js` | Node orchestration (owner-only, L0, hash, fingerprint, rate, impact, error map) |
| `backend-logic/verseArch/configCore/routeCapabilityRegistry.js` | route↔capability registry + `requireCapability` skeleton |
| `backend-logic/verseArch/configCore/configCoreController.js` | HTTP boundary (actor-from-context) |
| `backend-logic/verseArch/configCore/configCoreRoutes.js` | owner-only routes (declared + mounted) |
| `backend-logic/verseArch/configCore/verseIdentityAllocation.js` | dormant ID-first init plumbing |
| `backend-logic/tests/support/configCoreEphemeralPg.mjs` | ephemeral-PG harness |
| `backend-logic/tests/variantLayerConfigCoreOfflineContract.mjs` | 94 offline assertions |
| `backend-logic/tests/variantLayerConfigCorePgProof.mjs` | 80 ephemeral-PG assertions |
| `docs/reports/self-verse-variant-layer/phase-02-…-report.md` | this report |

**Modified (tracked):** `backend-logic/package.json` (+1 devDep `embedded-postgres`),
`backend-logic/package-lock.json` (npm install), `backend-logic/verseArch/verseController.js`
(+import of `configCoreRoutes` + guarded mount behind `VARIANT_CONFIG_CORE_ROUTES_ENABLED`),
`docs/variant-layer/DECISIONS.md` (D-018/D-019 appended; untracked dir).
**Pre-existing user edits preserved untouched:** `docs/blueprint.md`, `docs/parking3.md`.

## 7. Final database schema

- **verse_configs** (`verse_id bigint PK → verses(verse_id) ON DELETE RESTRICT`, `schema_version
  int`, `config jsonb`, `config_revision bigint ≥1`, `config_hash text (64)`, `effective_hash text
  NULL`, `config_authority text CHECK IN (legacy,canonical) DEFAULT legacy`, `updated_by bigint`,
  `updated_at timestamptz`). One row per eligible Verse.
- **verse_config_revisions** (identity PK; `verse_id → verse_configs(verse_id) RESTRICT`; `revision`,
  `parent_revision`, `actor_type CHECK`, `actor_id bigint`, `mutation_class CHECK`, `touched_paths
  text[]`, `patch jsonb`, `before_config jsonb NULL` [genesis], `after_config jsonb`,
  `before_config_hash text NULL`, `after_config_hash text (64)`, `impact jsonb`, `side_effect_class
  CHECK`, `rollback_of`, `idempotency_key`, `idempotency_fingerprint`, reserved
  `proposed_by/base_revision/approval_status/approved_by`, `created_at`; UNIQUE(verse_id,revision);
  partial UNIQUE(verse_id,idempotency_key) WHERE key NOT NULL; append-only trigger).
- **verse_events** (identity PK; `event_version`, `verse_id → verses(verse_id) RESTRICT`,
  `recipe_key`, `recipe_instance_id uuid`, `actor_type/actor_id`, `event_type`, `subject_type/
  subject_id`, `privacy_class CHECK IN (internal,member_visible,owner_visible)`, `config_revision`,
  `payload jsonb`, `occurred_at`; append-only trigger).
- **event_consumer_cursors** (`consumer_name PK`, `last_event_id`, `updated_at`) — mutable; no
  consumer built.
- **RLS** enabled + FORCED on all four (deny-all; no policies). Table grants revoked from
  anon/authenticated. **FK deletion = RESTRICT everywhere** (soft-delete is the verse lifecycle
  norm; no cascade may erase history — brief §6.1).

## 8. Exact RPC signatures (final)

```
apply_verse_config_mutation(
  p_verse_id bigint, p_expected_revision bigint, p_actor_type text, p_actor_id bigint,
  p_mutation_class text, p_patch jsonb, p_after_config jsonb, p_after_config_hash text,
  p_touched_paths text[], p_impact jsonb, p_side_effect_class text, p_idempotency_key text,
  p_idempotency_fingerprint text, p_rollback_of bigint, p_events jsonb
) RETURNS TABLE(revision bigint, replayed boolean)   -- SECURITY DEFINER

apply_verse_config_rollback(
  p_verse_id bigint, p_expected_revision bigint, p_actor_type text, p_actor_id bigint,
  p_target_revision bigint, p_side_effect_class text, p_idempotency_key text, p_impact jsonb,
  p_idempotency_fingerprint text, p_events jsonb
) RETURNS TABLE(revision bigint, replayed boolean)   -- SECURITY DEFINER

apply_verse_config_init(
  p_verse_id bigint, p_actor_type text, p_actor_id bigint, p_config jsonb, p_config_hash text,
  p_impact jsonb, p_idempotency_key text, p_idempotency_fingerprint text, p_events jsonb
) RETURNS TABLE(revision bigint, replayed boolean)   -- SECURITY DEFINER
```

Per **D-019** the blueprint signature was refined: **`p_before_config` removed** (before-config is
DB-sourced from the locked row), **`p_after_hash` → `p_after_config_hash`**. Internal
`variant_config_apply_core(...)` is the single shared writer; it is granted to **no one** and is
callable only by the SECURITY DEFINER wrappers (executing as owner). All wrappers: execute revoked
from PUBLIC/anon/authenticated, granted to service_role; `SET search_path` pinned.

## 9. Transaction ordering (mutation core; D-019)

1. Defensive enum validation → typed errors. **2. Idempotency lookup first** (before lock/CAS): if
found with matching fingerprint+actor → return original revision, `replayed=true`, **no writes/no
events**; if key matches but fingerprint/actor differ → `idempotency_conflict`. **3.** Lock+read
`verse_configs FOR UPDATE` (`not_found` if absent). **4.** Authority must be `canonical`
(`authority_violation`). **5.** DB rate backstop (`rate_limited`) — replays already returned, so
never rate-limit a replay. **6.** CAS `expected == current` (`stale_revision`). **7.**
`before_config`/`before_config_hash` from the **locked row**. **8.** Recompute+verify
`variant_config_hash(after_config)==p_after_config_hash` (`hash_mismatch`) — DB is the authority and
cross-checks Node. **9.** Identity immutability outside `migration` class. **10.** `rollback_of`
validity. **11.** UPDATE config (`effective_hash` untouched → stays NULL). **12.** INSERT exactly one
revision. **13.** INSERT events with **transaction-assigned** `verse_id` + `config_revision`. **14.**
Commit atomically; return `(new_revision, false)`. The whole body is one transaction (function
called via one statement) → forced mid-transaction failure leaves zero partial rows (proven §20 B8/9/10).

## 10. Hash implementation and D-018 proof

One canonical-JSON strategy (`canonicalJson.js`) reproduced byte-for-byte by SQL
`variant_config_canonical_json(jsonb)`: UTF-8 byte-ordered object keys (`COLLATE "C"` ↔
`Buffer.compare`), array order preserved, JCS-style string escaping, **integer-only numeric domain**
(non-integers/non-finite/out-of-safe-range rejected → makes Node/PG numeric text provably equal),
NUL rejected (jsonb-incompatible). `config_hash = sha256(canonical)` (built-in `sha256`).
**Cross-runtime proof:** offline `canonicalize`/`configHash` determinism + PG proof E24 asserting
`canonicalize(fx) === DB canonical` AND `configHash(fx) === DB hash` over nested/array/unicode/null/
reordered-key fixtures; E22 reordered-keys→same hash; E23 change→different; E27 every stored
`after_config_hash == variant_config_hash(after_config)`. **D-018 distinctness proven:**
`effective_hash` is created NULL, never written by any Phase 2 path (E25/E26: 0 rows with non-null
effective_hash after init+mutation), and `config_hash` is never substituted for it.

## 11. Idempotency ordering / fingerprint and D-019 proof

Fingerprint = `sha256(canonicalize(immutable semantic intent))` over
{verseId, actorType, actorId, mutationClass, sideEffectClass, afterConfigHash, patch, touchedPaths,
rollbackOf, events} (`configCoreFingerprint.js`). Idempotency lookup precedes CAS (D-019 rule 5).
Proven (§20 D): identical retry → original revision + `replayed=true` + no new event (D15/16);
retry with the **original stale** expected revision still replays after the verse advanced (D17);
same key with changed patch / after_config / actor → `idempotency_conflict` (D18/19/20); concurrent
duplicates create exactly one revision (D21). The revision stores `idempotency_key` +
`idempotency_fingerprint`; the partial unique index enforces one revision per (verse,key).

## 12. Initialization-path behavior

`apply_verse_config_init` (sibling using the same private machinery): requires a recipe identity
(`invalid_recipe_identity` else), rejects predefined/owner-null (`predefined_not_allowed`), rejects
an existing config row (`already_initialized`), verifies the hash, then atomically inserts
`verse_configs` (revision 1, `config_authority='canonical'` only on commit, `effective_hash` NULL),
revision 1 (`parent_revision` NULL, `before_config`/`before_config_hash` NULL = genesis,
`mutation_class='migration'`), and the event(s). Idempotent (same key replays; new key on an
initialized verse → `already_initialized`). Proven §20 K55–K59: atomic success; **forced failure
leaves zero config/revision/event rows** (K56); duplicate semantics (K57); predefined rejected
(K58/VL012); missing identity rejected (K59). Not invoked for any live Verse; W-2 uncut.

## 13. Rollback behavior

`apply_verse_config_rollback` is a server-verified wrapper: the restored config is read from the
**stored target revision** (never the caller), routed through the canonical core as a **new forward
revision** with `rollback_of` set, obeying CAS + idempotency. Proven §20 G33–G38: restores target
config (hash equals target); `rollback_of` correct; cross-verse target rejected (VL014); missing
target rejected; stale rollback rejected (VL001); duplicate rollback replays with no new event;
history intact (F32). No history rewrite; append-only triggers enforce it.

## 14. Route and owner-only enforcement

New routes (mounted only behind OFF-by-default `VARIANT_CONFIG_CORE_ROUTES_ENABLED`, registered
regardless): `POST /:id/config-core/mutations`, `POST /:id/config-core/rollbacks`. Both declared in
the route–capability registry with capability `verse.config.policy.manage` + `ownerOnly:true`, and
gated by `requireCapability` (Phase 2 skeleton = hard-coded owner-only; **no delegation resolved**).
`assertRouterRegistered` is the CI gate: it fails on any mounted-but-unregistered route (proven §20
J53) and flags non-owner-only capability routes. Owner-only proven (offline H): owner→next; any
non-owner (member/moderator/administrator/unrelated — all the same "not owner" path in Phase 2)→403;
predefined→403; missing user→401; not-found→404; **actor is taken from `req.user.id`, never the body**
(controller test: body `actorId=999` ignored, service receives `7`).

## 15. ID-first plumbing state

`verseIdentityAllocation.js` — **dormant** primitive proving "allocate verse identity first → atomic
config init against it, no restamp". Repository adaptation: verse identity is the integer
`verses.verse_id` (no uuid), so a true client-UUID-first identity is deferred; the primitive is
disabled in production (throws unless an allocator is injected or the flag is set) so it is **not a
second creation authority**. W-2 is unchanged. Proven offline K: dormant-by-default throws; with an
injected allocator it allocates the id first then inits the same id atomically. DB atomicity of the
init it drives is proven §20 K56 (forced failure → zero Config Core state).

## 16. Pinned-legacy and predefined isolation proof

No Phase 2 operation creates a canonical row for any Verse (no backfill). Proven §20: a
PINNED_LEGACY analogue (owned verse, no config row) has zero `verse_configs` rows and **cannot be
mutated** (VL010 not_found — no canonical config exists to mutate). A predefined verse: init
rejected (VL012), zero config rows, cannot be mutated. K60: the suite only ever used synthetic
verse ids ≥900000 — **no live Verse initialized**. Aggregate/anonymized only; no private Verse
identifiers used.

## 17. Complete exact-path `builder_config` inventory supplement

Every code file referencing `builder_config`/`builderConfig` (excl. node_modules/.git/docs),
enumerated and classified (Phase 1 closure summarized these as "~4 mjs + ~20 ts / 24 scripts"):

**runtime — product (19):** `roraArch/services/contentDeliveryService.js`,
`verseArch/controlPlane/{controlOverviewService,controlTaxonomy,mutationSafety}.js`,
`verseArch/resourcePacks/resourcePackService.js`, `verseArch/services/recipeInstanceService.js`,
`verseArch/shared/verseInstanceRef.js`,
`verseArch/templateCompiler/{compiler,builderPreview,diversityCatalog}.cjs`,
`verseArch/templateCompiler/templates/aesthetic_club.cjs`, `verseArch/verseController.js`,
`verseArch/verseModel.js`, `verseArch/verseService.js`;
frontend `rora-frontend/src/{blocks/features/actionSheetBlock.jsx, blocks/features/hybridClubLoungeBlock.jsx, commands/commandRegistry.js, pages/VerseCreatorFlow.jsx, verseNav.jsx}`.
**test (21):** `backend-logic/_phase4_regression_tests.cjs`,
`backend-logic/tests/{builderCompilePreviewContract,builderSoftPresenceContract,recipeInstanceHelpers}.mjs`,
+ 17 `rora-frontend/tests/visual/*.spec.ts` (channel-hub, collection-atlas-phase6,
discovery-loop-phase{3,4,6}, hearth-ga, open-hours-cadence, open-hours-ga, owner-control-room,
phase10b-evidence, self-verse-command-launcher, showcase-phase6, verse-resources-command-panel,
verse-resources-hearth, verse-resources-open-hours, verse-studio-theme-proof, verse-studio).
**migration (2):** `backend-logic/scripts/{backfillVerseRecipeInstances,recompileSelfVerseManifests}.js`.
**audit (20):** `backend-logic/scripts/{phase85TargetedRetest.mjs,phase8LaunchGate.mjs,readerPhase5FreshVerseAcceptanceLiveProof.mjs}`,
10× `scripts/audits/*.mjs` (channelHubInviteJoinClosureContract, channelHubReferenceCertification,
eventInstanceNativeContract, hybridClubFamilyCertificationContract, hybridClubScaffoldingContract,
lookIntoInstanceNativeContract, mainInstanceNativeContract, selfVerseIdentityInvariantProbe,
selfVerseInstanceRefContract, telemetrySupportTruthContract), 7× `scripts/probes/*.mjs`
(channelHubE2EProof, channelHubLiveRoundTrip, hybridClubResourceAdaptersLiveProof,
openHoursCadenceLiveProof, openHoursGALiveProof, promptEngineLiveProof, resourcePacksFileBackedLiveProof).
**historical (1):** `Rora Vault/99 Scripts/v3-repair.mjs`. **dead:** 0. **Total: 63.**
The three writer classes (W-1/W-2/W-3, all in `verseService.js`) are runtime-product and remain the
Phase 3 cutover checklist; Phase 2 changed none of them.

## 18. Security / grant matrix

| Object | anon | authenticated | service_role (backend) | definer wrapper (owner) |
|---|---|---|---|---|
| tables verse_configs/revisions/events/cursors | RLS deny + REVOKE ALL | RLS deny + REVOKE ALL | no direct writes (RPC only) | bypasses RLS |
| apply_verse_config_mutation/_rollback/_init | REVOKE EXECUTE | REVOKE EXECUTE | GRANT EXECUTE | — |
| variant_config_apply_core (internal) | — (PUBLIC revoked) | — | **not granted** | callable |

Proven §20 H: anon/authenticated cannot EXECUTE the RPCs (42501); anon/authenticated cannot
SELECT/INSERT the tables (42501); service_role cannot call the internal core (42501); event payload
cannot inject verse_id/config_revision (transaction-owned); error messages carry no config JSON.

## 19. Environment and rollout state

- **Environments touched:** ephemeral embedded-postgres (local, non-production) for all DB tests;
  **one read-only counts-only** query against production (§5, blueprint §0.4.3-permitted). **No
  migration applied to any remote/production DB.**
- **Migration identifier:** `2026-07-12_variant_layer_config_core.sql` (forward-only, idempotent,
  re-applied ×3 clean in test).
- **Rollout/default state:** routes mounted only if `VARIANT_CONFIG_CORE_ROUTES_ENABLED=1`
  (default **off** → unreachable in prod); ID-first `VARIANT_ID_FIRST_ENABLED` default **off**
  (dormant). No UI calls the routes. Even if enabled, the RPCs act only on `config_authority=
  canonical` verses — **none exist** until Phase 3 backfill → behaviorally dormant.
- **Rollback/disable strategy:** flags off (routes/primitive dormant); the migration's header lists
  exact `DROP` statements to fully reverse the additive objects.
- **Confirmation:** all existing Verses remain legacy-authority at phase close (no `verse_configs`
  rows created anywhere).

## 20. Tests — exact commands and results

| Command | Result |
|---|---|
| `node backend-logic/tests/variantLayerConfigCoreOfflineContract.mjs` | **94/94 passed** |
| `node backend-logic/tests/variantLayerConfigCorePgProof.mjs` | **80/80 passed** (real ephemeral PG 18.4) |
| migration idempotency (apply ×3 on clean ephemeral DB) | **clean, no error** |
| `node backend-logic/tests/builderCatalogCompilerConsistency.mjs` | **99/99 passed** |
| `node backend-logic/tests/builderCompilePreviewContract.mjs` | **56/56 passed** |
| `node --env-file=backend-logic/.env backend-logic/tests/recipeInstanceHelpers.mjs` | **35/35 passed** |
| `node backend-logic/tests/builderSoftPresenceContract.mjs` | **209/209 passed** |
| `npm run check:syntax` (backend-logic; incl. verseController/verseService) | **passed** |
| `verseController.js` import (with env) | **loads OK** (route wiring + `declareRoute` at load) |

PG proof coverage (brief §15): A migration/schema (A2/A4/A5); B atomicity incl. forced mid-txn
rollback (B7–B11); C CAS+concurrency (stale, one-winner race, monotonic, parent_revision);
D idempotency (D15–D21); E hashes cross-runtime (E22–E27); F append-only (F28–F32); G rollback
(G33–G38); H DB security (H39/40/46/47/48 + core-not-callable-by-service_role); I DB rate backstop
(I49/I50); K init+isolation (K55–K60); §14 pinned/predefined isolation. Offline covers L0, JSON
pointer, fingerprint, error map, service authorization + rate limit + hash/fingerprint, owner-only
middleware (H41–45), route registry (J52–54), actor-from-context (H45), ID-first.

## 21. Failed / skipped / unavailable tests

None failed. **Skipped/relocated by design:** route-boundary owner-only tests (H41–45), Node
primary rate-limit error (I51), and route-registry CI check (J52–54) are proven in the **offline**
suite (Node-boundary concerns) rather than the PG suite. **Not run:** none of the brief's required
tests were skipped. Live end-to-end against production Supabase was **not** run (correct — Phase 2
forbids production migration; brief §16). No test is reported as passed that was not executed.

## 22. Deviations and bugs discovered

- **DEV-1 (repository-truth deviation — flagged for captain ratification).** Blueprint §9.2 /
  brief §6.1 specify `verse_configs.verse_id uuid PK REFERENCES verses`. **Live truth: `verses`
  has no uuid** — PK `id integer`, FK target `verse_id integer` (UNIQUE). Config Core keys by
  `verse_id bigint` with a real FK to `verses(verse_id)` (matching `verse_owner_audit_events` /
  `self_verse_*`); actor/updated ids `bigint`; `recipe_instance_id uuid`. **Rationale:** uuid would
  require inventing a new verse-uuid identity = a forbidden second source of truth (§0.3); this is
  the only safe, semantics-preserving choice, permitted by brief §18 ("adapt to repository
  conventions / established migration patterns"). No architecture semantic changed. Recorded in
  `DECISIONS.md`; recommend captain ratify as a decision-log entry.
- **DEV-2 (tooling deviation).** No non-production DB existed in the repo. Added dev-dependency
  `embedded-postgres` to run a real ephemeral PostgreSQL for the mandated DB tests (brief §15/§16
  local/ephemeral path). Binary downloads lazily on first test run, so offline `npm install` is
  unaffected.
- **DEV-3 (D-019 signature refinement — authorized).** Removed `p_before_config`, renamed
  `p_after_hash → p_after_config_hash` (per D-019). Documented in §8.
- **DEV-4 (ID-first adaptation).** True client-UUID-first is deferred because verse identity is an
  integer; Phase 2 delivers the dormant allocate-then-atomic-init primitive instead (§15).
- **Bugs found & fixed during build:** ambiguous `revision` column vs OUT parameter in the rollback
  path (aliased the table); L0 NUL-in-string acceptance (added a code-based NUL rejection for
  jsonb/Node parity). Both fixed before the suites went green. No pre-existing product bug found.

## 23. Exit-criterion ledger (brief §20)

| Exit condition | Status | Evidence |
|---|---|---|
| Migrations reproducible | PASS | idempotent ×3 on clean ephemeral DB; §20 |
| config/revision/event/cursor tables exist, tested | PASS | §20 A2 |
| config_hash vs effective_hash distinct | PASS | §10; E25/E26 (effective_hash always NULL) |
| revision + event append-only | PASS | §20 F28–F31 (VL099) |
| mutation atomic | PASS | §20 B7–B10 (forced mid-txn → zero rows) |
| rollback forward-only | PASS | §20 G33/F32 |
| stale writes cannot overwrite | PASS | §20 C (stale + race one-winner) |
| idempotency replay checked before CAS | PASS | §9/§11; D15–D17 |
| conflicting idempotency reuse rejected | PASS | §20 D18–D20 (VL003) |
| before_config database-sourced | PASS | §9 step 7; RPC omits p_before_config (D-019) |
| events not duplicated on retry | PASS | §20 D16/G38 |
| owner-only authorization proven | PASS | §14; offline H (owner/non-owner/predefined/anon) |
| anon/authenticated RPC execute revoked | PASS | §20 H39/H40 (42501) |
| all new Config Core routes registered | PASS | §20 J52–54; registry has 2 owner-only routes |
| L0 truthful, no later-layer impersonation | PASS | §20 B; unknown registry values pass structure only |
| initialization atomic + dormant | PASS | §12; K55/K56; flag off |
| no live Verse canonicalized | PASS | K60; 0 rows for verse_id<900000; no backfill |
| pinned legacy untouched | PASS | §16; no rows; cannot be mutated |
| predefined untouched | PASS | §16; init VL012; no rows |
| existing product behavior unchanged | PASS | 4 regressions identical counts; verseController loads |
| required regressions pass | PASS | §20 (99/56/35/209) |
| no unresolved P0/P1 | PASS | none open |
| Phase 3 can build resolver + cutover w/o redesign | PASS | effective_hash slot reserved; authority/writer model intact |

All brief §15 A–K tests: **PASS**. No PARTIAL/FAIL/BLOCKED. NOT APPLICABLE: none.

## 24. Obligations passed to Phase 3

- Populate `effective_hash` via Resolver v1 (D-018 rule 4); never earlier. `effective_hash` stays
  NULL until then.
- Cut over W-1/W-2/W-3 through Config Core (D-016); eager canonical backfill of eligible Verses
  with §22.3 parity, flipping `config_authority='canonical'` per Verse; **exclude the 9
  PINNED_LEGACY** (D-015) and **all predefined** (D-017).
- Use `apply_verse_config_init` for revision-1 backfill/creation; integrate ID-first into live
  creation (Phase 3) — the dormant primitive + `apply_verse_config_init` are ready.
- Activate L1 (relationship envelope) atop L0; wire the Realtime invalidation channel + polling
  worker (cursor table ready); freeze `builder_config`; drift job.
- Ratify DEV-1 (verse identity type) as a decision-log entry.
- The route–capability registry + `requireCapability` are owner-only-Phase-2; Phase 8 swaps to the
  resolver-backed projection and completes full route coverage.

## 25. Repository state and handoff

Working tree: my changes are the `configCore/` modules (10), the migration, the harness + 2 test
files, `package.json`/`package-lock.json` (devDep), the guarded `verseController.js` mount, the
`DECISIONS.md` D-018/D-019 append, and this report. **Pre-existing user edits (`docs/blueprint.md`,
`docs/parking3.md`) were not touched.** No commits made; `HEAD` still `50e9299d`. New routes/
primitive are flag-gated OFF; no production migration/data write occurred. It is safe for the
captain to audit Phase 2 as complete.

## 26. Exact report path

`docs/reports/self-verse-variant-layer/phase-02-canonical-configuration-database-core-report.md`
(doc_key `variant_layer_phase_02_config_core_report`).

---

PHASE 2 — CANONICAL CONFIGURATION DATABASE CORE: **RECOMMENDED GREEN** (captain's binding verdict pending)
