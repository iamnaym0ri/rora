# Variant Layer — Phase 2B: Production Migration and Final Closure — Report

**doc_key:** `variant_layer_phase_02_production_migration_closure_report`
**Date:** 2026-07-12 · **Branch:** main · **Head at start/end:** `50e9299d` (no commits made)
**Executor:** Claude Code / Opus · **Mode:** production installation, verification, Phase 2 closure
**Binding architecture:** `docs/blueprint.md` v3 (2026-07-11)
**Binding brief:** `docs/parking3.md` (Phase 2B closure)
**Binding decisions:** `docs/variant-layer/DECISIONS.md` D-001…D-021 (D-020/D-021 recorded by this phase)
**Phase 1 verdict:** GREEN · **Phase 2A verdict:** GREEN · **Phase 2 pre-closure:** YELLOW (pending prod install)
**Recommended verdict:** **GREEN**

> Acknowledgment: I read the persistent Variant Layer context, Blueprint v3, this Phase 2B brief,
> the Phase 0 Variant recon, the Phase 0 Resource/Support recon, the full Phase 1 report + Phase 1
> closure, the full Phase 2A report, `DECISIONS.md`, `AGENTS.md`, the migration, and every Phase 2
> Config Core module/test, then re-verified live repository + production database truth. The
> blueprint governs architecture, the repository governs implementation truth, the brief governs
> scope; architectural deviations are reported, not decided.

---

## 1. Executive summary

Phase 2B installed the already-built, tested, behaviorally-dormant Config Core foundation into
Rora's **production** Supabase database (PostgreSQL **17.6**) and verified every installed object,
security boundary, and dormant-state guarantee against real production truth.

The migration `backend-logic/scripts/sql/2026-07-12_variant_layer_config_core.sql` was applied in a
single guarded transaction. Production preflight confirmed SHA-256 compatibility (built-in
`pg_catalog.sha256(bytea)` present and byte-correct — **no hash-function change required**), the
repository identity types exactly as D-020 ratifies (`verses.verse_id integer` UNIQUE; no uuid),
and that **no Config Core object previously existed** (clean install, no partial migration).

Production verification found **one real security deviation invisible to the ephemeral harness**
(**DEV-5**): Supabase's `ALTER DEFAULT PRIVILEGES` auto-grants the API roles (`anon`,
`authenticated`, `service_role`) EXECUTE on every new `public` function and full DML on every new
table, which the migration's `REVOKE … FROM PUBLIC` did not strip. This left the internal writer
`variant_config_apply_core` executable by `service_role` (violating the §15 gate "private internal
transaction function is not exposed") and left `service_role` with direct write DML on the four
tables (contradicting Config Core's "RPCs are the only writers" model). A **narrowly-necessary,
architecture-preserving compatibility correction** (authorized by brief §2/§5) added explicit
per-role revokes; the ephemeral harness was upgraded to reproduce Supabase's default privileges so
the proof genuinely exercises the fix (80 → 85 assertions). The corrected, idempotent migration was
re-applied and re-verified: the internal core is now callable by **no client role**, and
`service_role` has **SELECT-only** on the tables (backend reads preserved; all writes forced through
the SECURITY DEFINER RPCs).

Final state: Config Core is **installed, secure, empty, and dormant**. All four tables have 0 rows;
no existing Verse received a config row; the 4 predefined and 9 PINNED_LEGACY Verses are untouched;
live aggregate counts are unchanged (29 verses, 16 recipe instances); route + ID-first flags remain
OFF; W-1/W-2/W-3 and the compiler are uncut. **174 → 179 Config Core assertions pass (94 offline +
85 ephemeral-PG); 399 regression assertions pass; production verify = 0 failed.**

## 2. Recommended status

**GREEN.** Every Phase 2 Final Exit Gate condition (brief §15) is met and proven against production
(§23 ledger). The single production deviation (DEV-5) was a Supabase-platform grant reality that the
ephemeral harness could not surface; it was corrected within scope, re-proven ephemerally, re-applied,
and re-verified live. No unresolved P0/P1 remains. Phase 3 can build the resolver and perform
controlled cutover without repairing Phase 2.

## 3. Context consumed

- `docs/variant-layer-docs/variantContext.md`; `docs/blueprint.md` v3 (Part 0, §7.3–7.4, §9.2, §11,
  §12, §13.1); this Phase 2B brief (`docs/parking3.md`).
- `docs/variant-layer/DECISIONS.md` D-001…D-019 (relied upon); D-020/D-021 recorded here.
- Phase 0 Variant recon `phase-00-variant-layer-deep-system-recon.md`; Phase 0 Resource/Support
  recon `phase-00-inter-verse-resource-and-rora-support-recon.md`.
- Phase 1 report + Phase 1 closure (classification: 4 predefined / 16 MODERN_DIRECT / 9 PINNED_LEGACY;
  D-015/016/017; writer inventory W-1/W-2/W-3).
- **Phase 2A report** `phase-02-canonical-configuration-database-core-report.md` (full).
- The migration + all `verseArch/configCore/` modules + both Phase 2 test files + the ephemeral
  harness; `AGENTS.md`; `shared/db.js`; the established node+pg apply mechanism
  (`scripts/applySelfVerseAdaptiveFoundationSql.mjs`).

## 4. D-020 / D-021 recording proof

Both were appended to `docs/variant-layer/DECISIONS.md` **verbatim from the brief §4**, before any
production write, under a new "Phase 2B closure additions" section. D-001…D-019 were not modified.

- **D-020 — Canonical Verse Identity Type.** Ratifies that `verses.id` is integer PK, `verses.verse_id`
  is the unique verse-scoped identity, Verse rows have no UUID, and `verse_recipe_instances.id` is
  recipe-instance identity (not Verse identity); Config Core keys by the repository-compatible
  integer/bigint `verses.verse_id`. Ratifies Phase 2 deviations **DEV-1** and **DEV-4**.
- **D-021 — Standing Live-Migration Authorization.** Authorizes phase-owned production migrations /
  backfills during the same execution, subject to the seven preconditions and the enumerated safety
  stops.

Production preflight independently **confirmed** the D-020 identity facts (§7).

## 5. Pre-existing working-tree state

At start (`HEAD 50e9299d`, no commits): tracked modifications `backend-logic/package.json` +
`package-lock.json` (Phase 2A `embedded-postgres` devDep), `backend-logic/verseArch/verseController.js`
(Phase 2A guarded mount), `docs/blueprint.md`, `docs/parking3.md` (user edits); untracked Phase 2A
artifacts (`configCore/`, the migration, tests, harness, Phase 0/1/2A reports, `docs/variant-layer/`,
`docs/variant-layer-docs/`). **All pre-existing files were preserved**; this phase touched only its
own artifacts (§25).

## 6. Production environment identity and PostgreSQL version

- **PostgreSQL 17.6** on aarch64-unknown-linux-gnu (Supabase managed).
- Connected as `db=postgres user=postgres` over the `.env` `DATABASE_URL` (TLS,
  `rejectUnauthorized:false`) — the repo's established node+pg mechanism (no psql/CLI in the
  environment). **The `DATABASE_URL` project ref was cross-checked equal to the `SUPABASE_URL`
  project ref** (confirming the expected Supabase project) — refs compared programmatically, never
  printed. No credentials, connection strings, private Verse identifiers, owners, names, or content
  are recorded in this report.

## 7. Production preflight findings (read-only, §6)

| Item | Finding |
|---|---|
| PostgreSQL version | 17.6 |
| Extensions | `pgcrypto@1.3`, `vector@0.8.0`, `uuid-ossp@1.1`, `pg_trgm@1.6`, `pg_stat_statements@1.11`, `supabase_vault@0.3.1`, `plpgsql@1.0` |
| SHA-256 | `pg_catalog.sha256(bytea)` present + byte-correct (`sha256('abc')` = `ba78…15ad`). `extensions.digest(bytea,text)` also present (pgcrypto) as fallback — **not needed** |
| `verses.id` | `integer` NOT NULL |
| `verses.verse_id` | `integer` NOT NULL, **UNIQUE** (`verses_verse_id_key`) — valid bigint-FK target |
| `verses.owner_user_id` | `bigint` (nullable) |
| `verses.is_predefined` | `boolean` NOT NULL |
| `rora.id` | `integer` NOT NULL (user identity) |
| `verse_recipe_instances.id` | `uuid`; `.verse_id` `bigint`; `.status` `text` |
| Existing Config Core objects | **none** (0 target tables, 0 target functions) — clean install, no partial migration |
| API roles | `anon`, `authenticated`, `service_role` all present |
| SECURITY DEFINER / owner convention | existing public functions owned by `postgres`; search_path pinned pattern in use |
| Live counts | **29 verses**; **4 predefined** (`is_predefined=true`); **25 self-verse**; **16 recipe instances**; **9 identity-less PINNED_LEGACY** (`selfverse_no_instance`) |

**Count reconciliation with Phase 1 (zero drift):** total 29 = 4 predefined + 25 self-verse
(16 MODERN_DIRECT with a recipe instance + 9 PINNED_LEGACY identity-less). Of the 9 PINNED_LEGACY, 4
have `owner_user_id IS NULL` and 5 are owned-without-instance. (The Config-Core *eligibility* lens
counts 8 "not-initializable" = 4 predefined + 4 owner-null, because `apply_verse_config_init` rejects
`is_predefined OR owner_user_id IS NULL`; the Phase-1 *reporting* lens counts predefined = `is_predefined`
only = 4. Both are correct for their purpose.) **No stop condition triggered.**

## 8. SHA-256 compatibility result (§6.1)

**PASS — no change required.** The migration hashes with `sha256(convert_to(canonical,'UTF8'))`.
Production `pg_catalog.sha256(bytea)` (built-in since PG 11; PG 17.6 here) exists and returns the
correct digest. The exact hexadecimal output contract is preserved. No pgcrypto/`digest` substitution
and no extension creation were needed. Byte-equivalence is proven both in the ephemeral suite (PG 18.4)
and **directly against production 17.6** by the smoke hash-parity checks (§18): DB canonical JSON ==
Node canonical JSON and DB `config_hash` == Node `configHash` over multiple fixtures, plus
reordered-keys→same-hash and changed-value→different-hash.

## 9. Migration compatibility corrections — DEV-5 (§5 brief)

**DEV-5 (production-truth security deviation — corrected in scope).** Supabase configures
`ALTER DEFAULT PRIVILEGES` so that every newly created `public` function is auto-granted `EXECUTE`
to `anon/authenticated/service_role`, and every new table auto-granted full DML to the same roles.
The migration originally relied on `REVOKE ALL … FROM PUBLIC`, which removes only the PUBLIC grant,
**not** the explicit per-role default grants. Verified live after the first apply:

- `variant_config_apply_core` (internal writer) `acl` included `anon`, `authenticated`, `service_role`
  → the private core was executable by `service_role` (and, at the privilege bit, anon/authenticated —
  though neutralized at the table layer). **Violates the §15 gate item.**
- All four tables carried `service_role=arwdDxtm` → `service_role` had direct INSERT/UPDATE/DELETE,
  contradicting the migration's own "the RPCs are the only writers" model.

**Correction (narrowly necessary; preserves architecture; no product scope added):**

1. Migration §7 (table grants): added a guarded `REVOKE INSERT, UPDATE, DELETE, TRUNCATE … FROM
   service_role` on the four tables — **SELECT retained** so the backend's service-role reads
   (`configCoreModel.readVerseConfig`) keep working; all writes are forced through the RPCs.
2. Migration §9 (function grants): added guarded `REVOKE ALL ON FUNCTION variant_config_apply_core(…)
   FROM anon, authenticated, service_role` — the internal core is now callable **only** by its
   SECURITY DEFINER wrappers (executing as owner `postgres`).
3. Ephemeral harness `tests/support/configCoreEphemeralPg.mjs`: now models Supabase parity —
   `service_role` created `BYPASSRLS`, and `ALTER DEFAULT PRIVILEGES … GRANT EXECUTE ON FUNCTIONS`
   + `GRANT … ON TABLES TO anon, authenticated, service_role` applied **before** the migration — so
   the proof reproduces production grant reality (previously it silently under-tested).
4. PG proof `tests/variantLayerConfigCorePgProof.mjs`: added assertions H46c (service_role CAN SELECT),
   H46d–g (service_role cannot INSERT any table / cannot UPDATE `verse_configs`); H46b (core not
   callable by service_role) now genuinely bites.

The pure helper functions (`variant_config_hash`, `variant_config_canonical_json`,
`variant_config_escape_string`, `variant_config_rate_backstop_per_minute`,
`variant_config_reject_mutation`) remain executable by the API roles. This is **accepted and
non-sensitive**: they are deterministic/immutable helpers with no data access and no state effect
(hash math, a constant, and a trigger that only raises); leaving them matches Supabase's default
posture for utility functions and exposes nothing.

**Every DEV-5 correction was:** architecture-preserving; re-tested in the ephemeral harness (85/85);
documented here; included in the final checksum; applied to production; scope-neutral.

## 10. Final migration checksum

| | Value |
|---|---|
| Final migration path | `backend-logic/scripts/sql/2026-07-12_variant_layer_config_core.sql` |
| **Final SHA-256** | `de9a3fdaf9729ef4d4b908d49c8a8f6dddb262136c17ce19648bb62cc53f180b` |
| Size | 780 lines / 39,643 bytes |
| Pre-DEV-5 checksum (first apply) | `98aeab4a3c213851eaafe8eafd22186213aee40f51925ae52362e7d06d36884a` (755 lines / 37,703 bytes) |

The pre-DEV-5 checksum is recorded for provenance; the **final** applied and repo-of-record artifact
is `de9a3fda…`. Production was re-applied with the final artifact (§12), so live state matches it.

## 11. Complete installed-object manifest

**Tables (4):** `verse_configs` (PK `verse_id bigint → verses(verse_id) ON DELETE RESTRICT`;
`schema_version`, `config jsonb`, `config_revision bigint`, `config_hash text(64) NOT NULL`,
`effective_hash text NULL`, `config_authority CHECK(legacy|canonical) DEFAULT legacy`, `updated_by`,
`updated_at`); `verse_config_revisions` (identity PK; `verse_id → verse_configs(verse_id) RESTRICT`;
revision/parent/actor/mutation_class/touched_paths/patch/before+after config+hash/impact/
side_effect_class/rollback_of/idempotency_key+fingerprint + reserved approval cols); `verse_events`
(identity PK; `verse_id → verses(verse_id) RESTRICT`; recipe_key/recipe_instance_id uuid/actor/
event_type/subject/privacy_class CHECK/config_revision/payload); `event_consumer_cursors`
(`consumer_name PK`, `last_event_id`, `updated_at`).

**Constraints/indexes:** PKs; CHECKs (schema_version≥1, revision≥1, hash length=64, actor_type,
mutation_class, side_effect_class, privacy_class); `UNIQUE(verse_id,revision)`; partial
`UNIQUE(verse_id,idempotency_key) WHERE idempotency_key IS NOT NULL`; `verse_events_verse_idx`,
`verse_events_type_idx`. **All verse-referencing FKs = ON DELETE RESTRICT.**

**Triggers + trigger fn:** `variant_config_reject_mutation()` + `verse_config_revisions_append_only`
and `verse_events_append_only` (BEFORE UPDATE OR DELETE → reject; VL099).

**Canonical/hash fns:** `variant_config_escape_string(text)`, `variant_config_canonical_json(jsonb)`,
`variant_config_hash(jsonb)`, `variant_config_rate_backstop_per_minute()` (all IMMUTABLE, search_path
pinned).

**Internal writer:** `variant_config_apply_core(15 args)` — SECURITY INVOKER, search_path pinned,
owned by postgres, **executable by no client role** (post-DEV-5).

**Public SECURITY DEFINER RPC wrappers (3):** `apply_verse_config_mutation(15 args)`,
`apply_verse_config_rollback(10 args)`, `apply_verse_config_init(9 args)` — SECURITY DEFINER,
search_path pinned, owned by postgres, EXECUTE granted to `service_role` only.

**RLS:** ENABLED + FORCED on all four tables; **no policies** (deny-all). **Grants:** anon/authenticated
REVOKE ALL (tables + RPCs); service_role SELECT-only on tables + EXECUTE on the 3 wrappers; internal
core granted to nobody. `NOTIFY pgrst,'reload schema'` issued.

**Altered existing objects:** none (purely additive; the only `DROP` statements are
`DROP TRIGGER IF EXISTS` for the migration's own triggers, for idempotent re-runs).

## 12. Migration execution timestamp and result

| Run | Purpose | Start (UTC) | Finish (UTC) | Elapsed | Result |
|---|---|---|---|---|---|
| Apply #1 | initial install (pre-DEV-5 file) | 2026-07-13T04:00:45.433Z | 2026-07-13T04:00:45.776Z | 343 ms | committed |
| Apply #2 | DEV-5 corrective re-apply (final file) | 2026-07-13T04:39:59.810Z | 2026-07-13T04:40:00.588Z | 778 ms | committed |

Both runs used the repo's node+pg mechanism inside **one transaction** (`BEGIN; SET LOCAL
lock_timeout='5s'; SET LOCAL statement_timeout='120s'; <migration>; COMMIT`). The migration is fully
idempotent (CREATE … IF NOT EXISTS / CREATE OR REPLACE / idempotent REVOKE-GRANT), so Apply #2 was a
safe convergence to the corrected grant state. No improvised SQL was run against production; the
migration file was the sole source. No `apply_verse_config_init` was invoked for any real Verse; no
Config Core rows were inserted; no flag was enabled; `builder_config` was not touched.

**Expected/observed lock behavior:** brief AccessExclusive locks on the four new (nonexistent →
uncontended) tables; a brief ShareRowExclusive lock on `verses` for the FK creation (guarded by
`lock_timeout='5s'`). Sub-second elapsed both runs; no material lock wait, no downtime.

## 13. Production schema verification (§9.1–9.2)

All via `applyVariantLayerConfigCore.mjs verify` (0 failed):

- 4 tables exist; **RLS enabled + FORCED** on each; **0 RLS policies** (deny-all).
- `verse_configs.verse_id` bigint PK; `effective_hash` **NULLABLE** (D-018); `config_hash` NOT NULL;
  `config_authority` default `legacy`.
- 3 verse-referencing FKs all `confdeltype='r'` (**ON DELETE RESTRICT**).
- `UNIQUE(verse_id,revision)` present; partial `UNIQUE(verse_id,idempotency_key) WHERE … NOT NULL`
  present.
- Append-only triggers on `verse_config_revisions` and `verse_events` both call
  `variant_config_reject_mutation`.

## 14. Function / RPC verification (§9.3)

Each function resolved by **exact type signature** (`to_regprocedure`):

| Function | Args | SECURITY DEFINER | search_path pinned | Owner |
|---|---|---|---|---|
| `apply_verse_config_mutation` | 15 | **true** | yes (`pg_catalog, public`) | postgres |
| `apply_verse_config_rollback` | 10 | **true** | yes | postgres |
| `apply_verse_config_init` | 9 | **true** | yes | postgres |
| `variant_config_apply_core` (internal) | 15 | **false** | yes | postgres |
| `variant_config_hash` | 1 | false | yes | postgres |
| `variant_config_canonical_json` | 1 | false | yes | postgres |

Signatures match the Phase 2A/D-019 contract exactly (`p_before_config` removed; `p_after_config_hash`).

## 15. Grants, RLS, and security verification (§9.3, §12)

| Principal | 3 wrappers | internal core | tables (write) | tables (SELECT) |
|---|---|---|---|---|
| `anon` | EXECUTE **revoked** | EXECUTE **revoked** | **none** | **none** |
| `authenticated` | EXECUTE **revoked** | EXECUTE **revoked** | **none** | **none** |
| `service_role` (backend) | EXECUTE **granted** | EXECUTE **revoked** | **none** (revoked) | **SELECT** |
| definer wrapper (owner postgres) | — | callable | via RPC (bypasses RLS) | — |

Proven live (`has_function_privilege` / `has_table_privilege`): anon/authenticated cannot EXECUTE any
RPC and have no table access; **service_role cannot EXECUTE the internal core** and cannot
INSERT/UPDATE/DELETE any table, but **can SELECT** (backend reads). A `SET ROLE anon` execution of the
mutation RPC raised `42501`. This satisfies the gate items "anon/authenticated execution denied",
"private internal transaction function is not exposed", and "grants do not expose configuration
history or RPC execution."

## 16. Production row-count proof (§9.4)

Post-migration counts: `verse_configs` **0**, `verse_config_revisions` **0**, `verse_events` **0**,
`event_consumer_cursors` **0**. No existing Verse received a config row (0 `verse_configs`). No
migration event emitted. No `config_authority` changed (no rows exist to change; existing Verses
remain legacy-authority by absence). No `builder_config` value changed (migration contains no
`builder_config` reference and no top-level DML). Live aggregate unchanged: **29 verses, 16 recipe
instances** (matches preflight).

## 17. Pinned-legacy and predefined isolation proof (§9.4)

The migration performs **zero top-level DML** (verified: only CREATE/ALTER(RLS)/COMMENT/REVOKE/GRANT/
NOTIFY + `DROP TRIGGER IF EXISTS` for its own triggers; no top-level INSERT/UPDATE/DELETE/TRUNCATE).
It touches **no `verses` row**. Therefore the 4 predefined and 9 PINNED_LEGACY Verses are structurally
untouched — confirmed by `verse_configs = 0 rows` (none received a config) and the unchanged live
aggregate. `apply_verse_config_init` was never invoked for a real Verse; the smoke used only synthetic
ids ≥ 900,000,000. No private Verse identifiers appear in this report.

## 18. Safe production smoke results (§10)

All inside `BEGIN … ROLLBACK` (zero residue); typed rejections confirmed by SQLSTATE:

- **Hash parity (pure, IMMUTABLE):** DB canonical JSON == Node `canonicalize`; DB `variant_config_hash`
  == Node `configHash` over multiple fixtures; reordered keys → **same** hash; changed value →
  **different** hash. (Production 17.6 byte-equivalence proof.)
- **Zero-write typed rejections:** mutation(nonexistent verse) → `VL010`; init(nonexistent verse, with
  recipe identity) → `VL010`; init(no recipe identity) → `VL013`; rollback(nonexistent target) →
  `VL014`. After the calls (before rollback), config/revision/event rows for synthetic ids ≥ 9e8 = **0**.
- **Privilege proof:** `SET ROLE anon` → mutation RPC raised `42501`.

No supposedly-zero-write check created any data. No real Verse/user was used as a mutation target.
No append-only trigger was disabled. No flag was changed.

## 19. Complete test commands and results (§11)

| Command | Result |
|---|---|
| `node backend-logic/tests/variantLayerConfigCoreOfflineContract.mjs` | **94/94 passed** |
| `node backend-logic/tests/variantLayerConfigCorePgProof.mjs` | **85/85 passed** (real ephemeral PG 18.4; +5 DEV-5 grant assertions) |
| `node backend-logic/tests/builderCatalogCompilerConsistency.mjs` | **99/99 passed** |
| `node backend-logic/tests/builderCompilePreviewContract.mjs` | **56/56 passed** |
| `node --env-file=backend-logic/.env backend-logic/tests/recipeInstanceHelpers.mjs` | **35/35 passed** |
| `node backend-logic/tests/builderSoftPresenceContract.mjs` | **209/209 passed** |
| `npm run check:syntax` (backend-logic) | **PASS** |
| `applyVariantLayerConfigCore.mjs preflight` (production, read-only) | all checks ✓ |
| `applyVariantLayerConfigCore.mjs apply` (production) | committed ×2 (§12) |
| `applyVariantLayerConfigCore.mjs verify` (production) | **0 failed** (all ✓) |
| `import verseController.js` (with `--env-file=.env`, flags unset) | **loads OK**; route registry consistent at load |

Boundary checks: `VARIANT_CONFIG_CORE_ROUTES_ENABLED` mount gated on `=== "1"` (default OFF);
`VARIANT_ID_FIRST_ENABLED` default **false**; **no frontend caller** of `config-core` routes
(grep of `rora-frontend/src` empty); `verseService.js` (W-1/W-2/W-3) and `verseArch/templateCompiler`
**not modified** (writers + compiler uncut).

## 20. Failed, skipped, or unavailable checks (§20 brief)

- **None failed** in the final state. During execution, the first production `verify` surfaced DEV-5
  (core/table grants) — corrected, re-applied, re-verified to 0 failed.
- **Not run (correctly):** no destructive check; no real-Verse mutation; no persistent smoke data.
- **Two verify-script bugs found + fixed during this phase** (not production issues): a `name[]=text[]`
  cast in the preflight unique-index query, and a `forcerowsecurity` column reference that belongs on
  `pg_class` not `pg_tables`. Both fixed; final verify is clean.

## 21. Deviations and bugs

- **DEV-5 (production-truth security deviation — corrected in scope).** Supabase default privileges;
  full detail in §9. Root cause is platform default-grant behavior the vanilla ephemeral harness could
  not reproduce (a textbook "ephemeral-GREEN ≠ real-DB" gap). Corrected, re-proven (harness now models
  it), re-applied, re-verified. Recommend the captain note DEV-5 as the canonical example motivating
  live verification gates in later phases.
- **DEV-1 / DEV-4 (from Phase 2A) — now ratified** by D-020 (verse identity is integer `verse_id`, not
  uuid; ID-first = stable identity-before-config, not client-UUID). Production preflight independently
  confirmed the identity types.
- **DEV-2 / DEV-3 (from Phase 2A)** carried forward unchanged (embedded-postgres devDep; D-019 signature
  refinement) — both already reflected in the applied migration.
- **No pre-existing product bug** found. No architectural question arose requiring a captain decision
  beyond the already-authorized DEV-5 compatibility correction.

## 22. Rollout and flag state (§I)

- **Flags:** `VARIANT_CONFIG_CORE_ROUTES_ENABLED` **off** (routes unmounted in prod);
  `VARIANT_ID_FIRST_ENABLED` **off** (ID-first primitive dormant). No UI path reaches the routes; even
  if enabled, the RPCs act only on `config_authority='canonical'` Verses — **none exist**.
- **Schema migration:** applied to production (final checksum `de9a3fda…`); idempotent.
- **Rollback/disable:** flags off; the migration header lists the exact `DROP` reverse sequence for the
  additive objects. No data would be lost by a reverse (tables are empty).
- **Production exposure:** schema installed, secure, empty, dormant. No behavioral change to any
  existing product path.

## 23. Exit-criterion ledger (brief §15 Final Exit Gate)

| Condition | Status | Evidence |
|---|---|---|
| D-020 and D-021 recorded | PASS | §4; DECISIONS.md Phase 2B section |
| production PostgreSQL compatibility proven | PASS | §7/§8 (17.6; sha256 built-in; identity types) |
| final migration passes complete ephemeral suite | PASS | 94 offline + 85 PG (§19) |
| migration successfully applied to production | PASS | §12 (committed ×2, final = `de9a3fda…`) |
| every expected object exists | PASS | §11/§13/§14 manifest verified |
| installed definitions match reviewed migration | PASS | §13/§14 (signatures, secdef, search_path, owner) |
| Config Core RPC security correct | PASS | §15 grant matrix |
| anon/authenticated execution denied | PASS | §15 (42501; `SET ROLE anon`) |
| private internal transaction fn not exposed | PASS | §15 (core EXECUTE revoked from all client roles incl. service_role) |
| tables contain no auto-migrated live rows | PASS | §16 (all 0; no backfill) |
| no existing Verse modified | PASS | §16/§17 (zero top-level DML; aggregate unchanged) |
| no configuration authority changed | PASS | §16 (no rows exist to change) |
| no builder_config value changed | PASS | §16 (migration has no builder_config reference) |
| pinned legacy Verses untouched | PASS | §17 (9 PINNED_LEGACY; no config rows) |
| predefined Verses untouched | PASS | §17 (4 predefined; no config rows) |
| routes remain disabled | PASS | §19/§22 (flag OFF; no frontend caller) |
| ID-first creation remains disabled | PASS | §19/§22 (`VARIANT_ID_FIRST_ENABLED=false`) |
| W-1/W-2/W-3 remain uncut | PASS | §19 (verseService.js unmodified) |
| no compiler/UI cutover | PASS | §19 (templateCompiler unmodified) |
| production pure-function smoke passes | PASS | §18 (hash parity on 17.6) |
| production zero-write rejection checks pass | PASS | §18 (VL010/VL013/VL014; 0 rows; rolled back) |
| all Phase 2 + regression suites green | PASS | §19 |
| no unresolved P0/P1 | PASS | §21 (DEV-5 resolved) |
| Config Core installed, secure, empty, dormant | PASS | §11–§22 |
| Phase 3 can begin without repairing Phase 2 | PASS | §24 |

No PARTIAL / FAIL / BLOCKED. NOT APPLICABLE: none.

## 24. Obligations passed to Phase 3

- Populate `effective_hash` via Resolver v1 (D-018 rule 4) — stays NULL until then.
- Cut over W-1/W-2/W-3 through Config Core (D-016); eager canonical backfill of the **16 recipe-identified
  self-verses** via `apply_verse_config_init` with parity proof, flipping `config_authority='canonical'`
  per Verse; **exclude the 9 PINNED_LEGACY** (D-015) and **all predefined** (D-017).
- Integrate ID-first into live creation (dormant primitive + init RPC are ready).
- Activate L1 (relationship envelope) atop L0; wire the Realtime invalidation + durable event consumer
  (`event_consumer_cursors` ready). **Note for the consumer:** `service_role` now has **SELECT-only**
  on the config-core tables — a cursor-advancing writer must go through a SECURITY DEFINER function or
  be granted narrowly, consistent with the "RPCs are the only writers" model established here.
- Phase 8 replaces the owner-only `requireCapability` skeleton with the resolver-backed capability
  projection and completes route coverage.
- **Later phases must keep modeling Supabase default privileges** (harness parity added here) when
  asserting grants, per DEV-5.

## 25. Working-tree handoff (§L)

`HEAD` still `50e9299d` (no commits made). Phase 2B artifacts:

- **New:** `backend-logic/scripts/applyVariantLayerConfigCore.mjs` (preflight/apply/verify driver);
  this report.
- **Modified (within untracked Phase 2A artifacts):** `backend-logic/scripts/sql/2026-07-12_variant_layer_config_core.sql`
  (DEV-5 grant fix); `backend-logic/tests/support/configCoreEphemeralPg.mjs` (Supabase default-privilege
  parity); `backend-logic/tests/variantLayerConfigCorePgProof.mjs` (+5 grant assertions);
  `docs/variant-layer/DECISIONS.md` (D-020/D-021 appended).
- **Preserved untouched (pre-existing, not this phase's):** `backend-logic/package.json` +
  `package-lock.json`, `backend-logic/verseArch/verseController.js`, `docs/blueprint.md`,
  `docs/parking3.md`, all `verseArch/configCore/` modules.

No production data write occurred beyond the additive, empty, dormant schema install. It is safe for
the captain to audit Phase 2 as complete.

## 26. Exact report path

`docs/reports/self-verse-variant-layer/phase-02-production-migration-closure-report.md`
(doc_key `variant_layer_phase_02_production_migration_closure_report`).

---

PHASE 2B — PRODUCTION MIGRATION AND FINAL CLOSURE: **RECOMMENDED GREEN** (captain's binding verdict
pending). Do not begin Phase 3 until the captain audits both the Phase 2A report and this closure
report.
