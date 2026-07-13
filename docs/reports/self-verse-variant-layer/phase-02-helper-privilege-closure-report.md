# Variant Layer — Phase 2C: Config Core Helper Privilege Closure Report

**doc_key:** `variant_layer_phase_02_helper_privilege_closure_report`  
**Date:** 2026-07-13 · **Executor:** Codex · **Mode:** narrow production security correction  
**Binding brief:** `docs/parking3.md` (Phase 2C helper privilege closure)  
**Binding decisions:** `docs/variant-layer/DECISIONS.md` D-001…D-022  
**Recommended verdict:** **GREEN**. Return to the implementation captain for the binding Phase 2 verdict. Do not begin Phase 3.

---

## 1. Executive Summary

Phase 2C closed the remaining public Config Core helper-function execution surface in production.
The five internal helpers were executable by PUBLIC, anon, authenticated, and service_role after
Phase 2B because Supabase default privileges explicitly grant EXECUTE on new public functions.

The corrected state is now:

- the five helper functions are inaccessible to PUBLIC, anon, authenticated, and service_role;
- the three approved SECURITY DEFINER wrappers remain executable by service_role only;
- `variant_config_apply_core` remains inaccessible to all API roles, including service_role;
- wrapper execution still reaches internal core/helper behavior in owner context;
- Config Core tables remain empty; no Verse/config/flag/writer/compiler state changed.

Production migration applied only the new corrective privilege SQL, not the Phase 2 base migration.

## 2. Recommended Verdict

**GREEN.** All Phase 2C exit conditions are met. No unresolved security issue or blocker remains.

## 3. Context Consumed

- `docs/variant-layer-docs/variantContext.md`
- `docs/blueprint.md`
- `docs/variant-layer/DECISIONS.md`
- Phase 2A report: `phase-02-canonical-configuration-database-core-report.md`
- Phase 2B report: `phase-02-production-migration-closure-report.md`
- Phase 2 base migration: `backend-logic/scripts/sql/2026-07-12_variant_layer_config_core.sql`
- Phase 2 PG proof and harness
- Production migration/verification driver
- Current git status and targeted diffs/searches

## 4. D-022 Recording Proof

Appended `D-022 — Config Core Internal Function Isolation` to `docs/variant-layer/DECISIONS.md`
after D-021, without modifying D-001 through D-021.

## 5. Exact Files Changed

- `docs/variant-layer/DECISIONS.md`
- `backend-logic/scripts/sql/2026-07-12_variant_layer_config_core.sql`
- `backend-logic/scripts/sql/2026-07-13_variant_layer_config_core_helper_privileges.sql`
- `backend-logic/tests/variantLayerConfigCorePgProof.mjs`
- `backend-logic/scripts/applyVariantLayerConfigCore.mjs`
- `docs/reports/self-verse-variant-layer/phase-02-helper-privilege-closure-report.md`

No frontend files, application routes, writer functions, compiler files, table schemas, RPC
signatures, transaction semantics, canonicalization, or hashing behavior were changed.

## 6. Migration Checksums

| Migration | SHA-256 |
|---|---|
| Corrected base: `2026-07-12_variant_layer_config_core.sql` | `964c646445dba13499ad8323060e97233f6d2c0577b4dd405cd73519112d2457` |
| Corrective: `2026-07-13_variant_layer_config_core_helper_privileges.sql` | `91d612543fb02608eda7011e845538cb10cd1054a9960c9bb4fb5d11308b2305` |

## 7. Pre-Migration Privilege Matrix

Production preflight: `node backend-logic/scripts/applyVariantLayerConfigCore.mjs preflight-helper-privileges`  
Result: **36/36 checks passed, 0 failed**; read-only.

| Function group | PUBLIC | anon | authenticated | service_role |
|---|---:|---:|---:|---:|
| `variant_config_escape_string(text)` | true | true | true | true |
| `variant_config_canonical_json(jsonb)` | true | true | true | true |
| `variant_config_hash(jsonb)` | true | true | true | true |
| `variant_config_rate_backstop_per_minute()` | true | true | true | true |
| `variant_config_reject_mutation()` | true | true | true | true |
| approved wrappers | false | false | false | true |
| `variant_config_apply_core(...)` | false | false | false | false |

Preflight also confirmed PostgreSQL 17.6, expected Supabase project ref, all four Config Core tables
empty, exact helper/wrapper/core signatures present, and both rollout flags unset/off.

## 8. Production Migration Timestamp / Result

Command: `node backend-logic/scripts/applyVariantLayerConfigCore.mjs apply-helper-privileges`

| Start UTC | Finish UTC | Elapsed | Result |
|---|---|---:|---|
| 2026-07-13T05:43:56.980Z | 2026-07-13T05:43:57.449Z | 469 ms | committed |

The driver applied only `2026-07-13_variant_layer_config_core_helper_privileges.sql` in one
transaction with `lock_timeout='5s'` and `statement_timeout='120s'`.

## 9. Post-Migration Privilege Matrix

Production verify: `node backend-logic/scripts/applyVariantLayerConfigCore.mjs verify-helper-privileges`  
Final result after driver count update: **66/66 checks passed, 0 failed**.

| Function group | PUBLIC | anon | authenticated | service_role |
|---|---:|---:|---:|---:|
| `variant_config_escape_string(text)` | false | false | false | false |
| `variant_config_canonical_json(jsonb)` | false | false | false | false |
| `variant_config_hash(jsonb)` | false | false | false | false |
| `variant_config_rate_backstop_per_minute()` | false | false | false | false |
| `variant_config_reject_mutation()` | false | false | false | false |
| `apply_verse_config_mutation(...)` | false | false | false | true |
| `apply_verse_config_rollback(...)` | false | false | false | true |
| `apply_verse_config_init(...)` | false | false | false | true |
| `variant_config_apply_core(...)` | false | false | false | false |

## 10. Wrapper-Continuity Proof

Ephemeral PG proof (`134/134`) includes service_role calling all three approved wrappers against
synthetic verse id `900109`: init returned revision 1, mutation returned revision 2, rollback
returned revision 3. This proves SECURITY DEFINER wrapper-owned execution still reaches the
internal core/helpers while direct service_role execution is denied.

Production zero-write smoke additionally proved:

- `service_role` cannot execute `variant_config_hash('{}'::jsonb)` directly (`42501`);
- `service_role` can execute the wrapper path and reach the safe `VL010` not-found branch;
- the smoke transaction rolled back and wrote zero rows.

## 11. Config Core Row-Count Proof

Before and after production migration:

| Table | Rows |
|---|---:|
| `verse_configs` | 0 |
| `verse_config_revisions` | 0 |
| `verse_events` | 0 |
| `event_consumer_cursors` | 0 |

Rejected production smoke calls wrote zero config/revision/event rows for synthetic ids.

## 12. Route / Flag / Writer Isolation Proof

- `VARIANT_CONFIG_CORE_ROUTES_ENABLED`: unset/off.
- `VARIANT_ID_FIRST_ENABLED`: unset/off.
- `rg "config-core|apply_verse_config|variant_config_" rora-frontend/src ...` found no frontend
  caller; only Config Core model/routes and SQL/test references exist.
- `git diff -- backend-logic/verseArch/verseService.js backend-logic/verseArch/templateCompiler rora-frontend/src`
  was empty: W-1/W-2/W-3, compiler, and frontend were not changed.
- Live aggregate remained `verses=29`, `predefined_flag=4`, `recipe_instances=16`. Driver
  `identity_less_self_verses=5` is the owner-non-null subset; Phase 2B's full pinned-legacy lens
  remains 9 including owner-null nonpredefined no-instance rows. This migration performed no DML
  against `verses` or Config Core data tables.

## 13. Exact Test Commands and Results

| Command | Result |
|---|---|
| `node backend-logic/tests/variantLayerConfigCoreOfflineContract.mjs` | **94/94 passed** |
| `node backend-logic/tests/variantLayerConfigCorePgProof.mjs` | first sandbox run blocked localhost socket; escalated rerun **134/134 passed** |
| `node backend-logic/tests/builderCatalogCompilerConsistency.mjs` | **99/99 passed** |
| `node backend-logic/tests/builderCompilePreviewContract.mjs` | **56/56 passed** |
| `node --env-file=backend-logic/.env backend-logic/tests/recipeInstanceHelpers.mjs` | **35/35 passed** |
| `node backend-logic/tests/builderSoftPresenceContract.mjs` | **209/209 passed** |
| `npm run check:syntax` in `backend-logic/` | **passed** |
| `node --check backend-logic/scripts/applyVariantLayerConfigCore.mjs` | **passed** |
| `node --check backend-logic/tests/variantLayerConfigCorePgProof.mjs` | **passed** |
| `applyVariantLayerConfigCore.mjs preflight-helper-privileges` | **36/36 checks passed, 0 failed** |
| `applyVariantLayerConfigCore.mjs apply-helper-privileges` | committed, **0 failed checks** |
| `applyVariantLayerConfigCore.mjs verify-helper-privileges` | **66/66 checks passed, 0 failed** |

No required test was skipped. The only failed attempt was environmental: sandboxed embedded
Postgres could not open a localhost socket; the exact same PG proof passed under the approved
escalation.

## 14. Deviations or Blockers

None. No stop condition triggered.

## 15. Exit-Criterion Ledger

| Criterion | Status |
|---|---|
| D-022 recorded | PASS |
| all five helpers inaccessible to PUBLIC/anon/authenticated/service_role | PASS |
| three approved wrappers remain service_role executable | PASS |
| private core remains inaccessible to all API roles | PASS |
| wrapper behavior remains intact | PASS |
| clean install from corrected base successful | PASS |
| corrective migration after corrected base harmless | PASS |
| corrective migration repeat-idempotent | PASS |
| all required tests pass | PASS |
| production Config Core tables remain empty | PASS |
| no Verse/product behavior changed | PASS |
| routes and ID-first remain off | PASS |
| W-1/W-2/W-3 remain uncut | PASS |
| no unresolved security issue remains | PASS |

## 16. Working-Tree Handoff

Pre-existing dirty/untracked Phase 2 work remains present. This closure touched only the files listed
in §5. Existing tracked modifications to `backend-logic/package*.json`,
`backend-logic/verseArch/verseController.js`, `docs/blueprint.md`, and `docs/parking3.md` were not
reverted. No commits were made.

## 17. Exact Report Path

`docs/reports/self-verse-variant-layer/phase-02-helper-privilege-closure-report.md`

---

PHASE 2C — INTERNAL HELPER PRIVILEGE CLOSURE: **RECOMMENDED GREEN**.
