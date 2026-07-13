# Variant Layer — Phase 1: Compatibility, Legacy, and Terminology — Report

**doc_key:** `variant_layer_phase_01_compatibility_report`
**Date:** 2026-07-12 · **Branch:** main · **Head at start:** `50e9299d`
**Executor:** Claude Code / Opus · **Mode:** scoped, read-only truth + non-wired helpers
**Blueprint:** `docs/blueprint.md` v3 (2026-07-11) · **Brief:** `docs/parking3.md`
**Recommended verdict:** **GREEN**

> Acknowledgment: I read the persistent Variant Layer context, the governing Blueprint v3
> (incl. Part 0, §2, §5.2, §9.3–9.4, §22, Phase 1), the Phase 1 brief, both Phase 00 recon
> packets, and re-verified repository + live truth. The blueprint governs architecture, the
> repository governs implementation truth, the brief governs scope; architectural deviations
> are reported, not decided.

---

## 1. Scope completed

- **Classification model** (§22.1 / Workstream A): deterministic 5-outcome classifier
  (`MODERN_DIRECT · DETERMINISTIC_BACKFILL · PINNED_LEGACY · INCONSISTENT ·
  PREDEFINED_REGRESSION_ONLY`), reusing the existing identity-precedence resolver
  `verseInstanceRef.normalizeRecipeIdentity` (no second source of truth).
- **Nine identity-less rows resolved** (Workstream B): live read-only aggregate probe →
  all 9 are `PINNED_LEGACY` (no recipe identity in instance/manifest/builder_config). No
  deterministic backfill is possible, so **no production write is required**; they pin
  safely to the legacy lane. Appendix B.
- **Seven recipe identities verified** against the live catalog/compiler (Workstream C).
  Appendix C. Cross-checked by contract test (frozen snapshot == live catalog).
- **Terminology frozen** (Workstream D): 14 canonical field names + full collision map.
  Appendix D. Frozen as code constants (`variantLayerContracts.js`).
- **Legacy variant → origin provenance translation** (Workstream E): deterministic pure
  table; unknown/absent variants fail into explicit legacy provenance. Appendix E.
- **Canonical Layout Profile identifiers reserved** (names only; Workstream F):
  `<recipeKey>.canonical` ×7, collision-checked. Appendix F.
- **`builder_config` reader/writer inventory** (Workstream G): Writer Cutover Checklist
  (App. G) + Reader Sunset Checklist (App. H).
- **legacy_open backfill contract** (Workstream H) recorded as data. Appendix I.
- **Rollout/fallback state map** (Workstream I) recorded as data. Appendix J.

## 2. Files/schemas/routes changed

**No product code, schema, migration, route, catalog, compiler, or runtime file was
modified.** All work is additive, un-imported by runtime (behavior-neutral). New files:

| Path | Kind | Wired into runtime? |
|---|---|---|
| `backend-logic/verseArch/variantLayer/variantLayerContracts.js` | frozen constants (names, layout ids, legacy_open, rollout states) | No |
| `backend-logic/verseArch/variantLayer/legacyVariantProvenance.js` | pure variant→provenance translation | No |
| `backend-logic/verseArch/variantLayer/selfVerseClassification.js` | pure classifier (reuses `verseInstanceRef`) | No |
| `backend-logic/tests/variantLayerPhase1Contract.mjs` | contract tests (offline, no DB) | test-only |
| `scripts/audits/variantLayerPhase1ClassificationProbe.mjs` | read-only aggregate probe | audit-only |

No schema/migration objects created (verse_configs, revisions, events, RPCs, layout
registry all deliberately absent — Phase 2/6 own them). Pre-existing user edits to
`docs/blueprint.md` and `docs/parking3.md` were preserved untouched.

## 3. Contract decisions made (bounded, in-scope)

- **Classifier reuses `normalizeRecipeIdentity`** rather than reinventing identity
  precedence — preserves the single source of truth (blueprint §0.3 family-aware reuse).
- **Reserved Layout id pattern = `<recipeKey>.canonical`** (brief §9 suggested pattern;
  collision-free vs existing `data-variant`/`variant-modal`/`navigationSkin`/`layoutPreset`).
- **Legacy variant preset keys = `<recipeKey>.<variantKey>` (names only, no registry)** —
  reserved identifiers with no attached semantics; unknown variants → explicit
  `legacy_unmapped_variant`. This never invents a modern preset (brief §8).
- **INCONSISTENT triggers** = identity-source conflict, a resolved recipe key not among the
  seven, or a self-verse `template_key != 'aesthetic_club'`. All require a repair decision;
  none is auto-mapped.
- **DETERMINISTIC_BACKFILL requires a single unambiguous non-instance source** (manifest or
  builder_config) with a valid catalog key; otherwise the row pins.
No architectural decisions were made; no frozen terminology/identity/authority changed.

## 4. Tests run with exact results

| Command | Result |
|---|---|
| `node backend-logic/tests/variantLayerPhase1Contract.mjs` | **110/110 passed** (new) |
| `node backend-logic/tests/builderCatalogCompilerConsistency.mjs` | **99/99 passed** |
| `node backend-logic/tests/builderCompilePreviewContract.mjs` | **56/56 passed** |
| `node --env-file=backend-logic/.env backend-logic/tests/recipeInstanceHelpers.mjs` | **35/35 passed** |
| `node backend-logic/tests/builderSoftPresenceContract.mjs` | **209/209 passed** |
| `node --env-file=backend-logic/.env scripts/audits/variantLayerPhase1ClassificationProbe.mjs` | ran read-only; aggregate below |

New-test coverage of brief §15 items: idempotency (#1) ✔ · deterministic backfill (#2) ✔ ·
unknown→pinned not guessed (#3) ✔ · zero modern mismatch (#4) ✔ · catalog/compiler
consistency (#7) ✔ · all seven identities resolve (#8) ✔ · translation determinism (#9) ✔ ·
unknown-variant explicit (#10) ✔ · predefined regression classification (#12) ✔.
Legacy re-entry (#5) and untouched-recompile no-change (#6): **holds by construction** (zero
product-code change; compiler/catalog byte-identical — the four existing green suites confirm
the compile/catalog output is unchanged). builder_config inventory completeness (#11): 50
files enumerated mechanically (22 product / 4 test-spec / 24 scripts + ~20 `.ts` Playwright
specs); every product reader/writer classified in App. G/H. Dry-run/live parity (#13): **N/A**
— 0 rows require backfill.

**Live aggregate probe (read-only, counts only), 2026-07-12T06:03Z:**
29 verses (4 predefined, 25 self-verse, all active); 16 active recipe instances.
Classification: `MODERN_DIRECT=16`, `PINNED_LEGACY=9`, `PREDEFINED_REGRESSION_ONLY=4`,
`DETERMINISTIC_BACKFILL=0`, `INCONSISTENT=0`. Inferred recipes across the 16: channel_hub 5,
open_hours 4, reader 3, collection_atlas 1, discovery_loop 1, hearth 1, showcase_wall 1 (all
seven represented). This matches the Phase 00 recon counts.

## 5. Browser/staging proof

Not applicable to a read-only classification/terminology phase — no UI, layout, route, or
runtime behavior changed. Evidence is the live aggregate probe + contract tests above. The
strongest behavioral proof is structural: no runtime-imported file changed.

## 6. Live-data writes performed or explicitly none

**Explicitly none.** The only live interaction was one authorized read-only aggregate probe
that prints counts/tallies exclusively (no slugs, owner ids, names, content, or URLs). No
insert/update/delete/archive occurred. No backfill was needed (0 DETERMINISTIC_BACKFILL).

## 7. Regressions found/fixed

None introduced (no product code changed). Two **pre-existing audit inconsistencies** noted
(not fixed — out of Phase 1 scope, logged for owners):
- **F-1** `channel_hub`'s catalog recipe def omits the self-describing `archetypeKey` field
  its six siblings carry. Harmless (archetype→recipe nesting is authoritative; resolves
  correctly) but inconsistent. Contract test tolerates absence, enforces value when present.
- **F-2** `docs/variant-layer/DECISIONS.md` (referenced by blueprint §0.2 and required by
  Phase 0 exit) **does not exist**; D-001…D-014 live only inline in the blueprint. See Open
  risks.

## 8. Open risks

- **R-1 (dependency/Phase-0 gap):** the decision log file `docs/variant-layer/DECISIONS.md`
  is absent. The 14 pre-seeded decisions ARE authoritative inline in blueprint §0.2, so
  Phase 1 proceeded safely, but later phases are told to append `D-nnn` entries to that file.
  **Captain action:** create `docs/variant-layer/DECISIONS.md` from §0.2 before Phase 2
  needs to log a decision. Not created here (Phase 0 / captain artifact; §2.F "no
  architectural decisions").
- **R-2 (data):** 9 self-verses are identity-less with **no** recoverable recipe identity
  anywhere. They are safely pinned, but they can never become `canonical` in Phase 3 without
  an explicit owner/captain mapping or an intentional decision to leave them on the legacy
  lane indefinitely. No guess was made.
- **R-3 (scope reminder):** `migrateVerseRecipeHandler` and `createVerseInstance` are
  additional `builder_config` writers beyond the admin-config PATCH; Phase 3 cutover must
  route all three through Config Core to honor single-writer (D-003). Captured in App. G.

## 9. Deferred work (owned by later phases)

verse_configs/revisions/events + RPCs (P2); resolver + legacy translation shim + eager
canonical backfill + PATCH cutover + drift job (P3); Layout Profile registry/schema/compiler
enforcement (P6); Variant Preset registry (P8/P10); relationship-envelope enforcement +
capabilities (P8); `builder_config` freeze/CI-ban/physical drop (P3 sunset → post-P11);
member notices/purge (P9). Phase 1 produced only names, data, and non-wired helpers for these.

## 10. Exit-gate verdict

Every Phase 1 exit criterion (brief §19) is met: all 25 self-verses classified; the 16
modern instances are deterministic; the 9 uncertain rows are explicitly pinned; all seven
recipe keys verified; every naming collision documented; canonical field names frozen;
canonical Layout identifiers reserved; builder_config reader/writer inventories complete;
legacy provenance translation deterministic; legacy_open mapping ready for Phase 3; untouched
Verse behavior unchanged; required tests pass; **no unauthorized live writes**. R-1 is a
Phase-0 bookkeeping gap that does not block Phase 1 (decisions are authoritative in-blueprint)
and is surfaced for captain action. Recommended: **GREEN**.

---

# Appendices

## A. Self-Verse classification summary (live, 2026-07-12)

| Outcome | Count | In Config Core scope | Meaning |
|---|---:|---|---|
| MODERN_DIRECT | 16 | yes | active recipe instance, valid catalog recipe key |
| DETERMINISTIC_BACKFILL | 0 | yes | (none — rows with identity already have instances) |
| PINNED_LEGACY | 9 | no | identity-less; pinned to legacy runtime lane |
| INCONSISTENT | 0 | no | (none found) |
| PREDEFINED_REGRESSION_ONLY | 4 | no | predefined; regression-protected, out of scope |
| **Total verses** | **29** | | 25 self-verse + 4 predefined |

Classifier: `backend-logic/verseArch/variantLayer/selfVerseClassification.js`. Precedence
reused from `verseArch/shared/verseInstanceRef.js::normalizeRecipeIdentity`
(recipe_instance > `compiled_payload.manifest.recipe.key` > `builder_config.recipe`).
Rule proof/fallback per outcome is encoded in `reasons`/`fieldsUsed` on each result and
unit-proven in the contract test.

## B. Identity-less row aggregate disposition

- Previously observed (Phase 00): 9 self-verse rows without recipe identity. **Confirmed: 9.**
- Disposition: **9/9 → PINNED_LEGACY** (`identitySource='none'`: no active recipe instance,
  no `manifest.recipe.key`, no `builder_config.recipe`). 0 deterministically backfillable,
  0 inconsistent. `template_key` was `aesthetic_club` for all (else they would be
  INCONSISTENT, and 0 were).
- Fields used to attempt mapping: `verse_recipe_instances.recipe_key`,
  `compiled_payload.manifest.recipe.key`, `builder_config.recipe`, `is_predefined`,
  `template_key`. No private identifiers read into the report.
- **No production mutation required or performed.** No owner decision is forced now; any
  future mapping is an explicit Phase-3+ owner/captain choice (R-2).

## C. Seven-recipe truth table (verified vs live catalog)

| Archetype | Recipe key | Default surface | Recipe version | Catalog version | Legacy aliases | Variant keys | Mode keys |
|---|---|---|---|---|---|---|---|
| hybrid_club | hearth | feed | 1 (default) | 2 | none | cozy, studio, salon | intimate, open_house |
| hybrid_club | open_hours | feed | 1 | 2 | none | daily_ritual, weekly_club, standup | club, broadcast |
| chat_community | channel_hub | messages | 1 | 2 | none | public_community, private_club, creator_fan_hub, friend_group, study_project_group | small, medium, large |
| editorial_journal | reader | feed | 1 | 2 | none | research_archive, independent_journal, project_archive | archive |
| gallery_showcase | showcase_wall | feed | 1 | 2 | none | artist_portfolio, studio_lookbook, exhibition_wall | wall |
| boards_collections | collection_atlas | board | 1 | 2 | none | moodboard_studio, reference_library, research_collection | atlas |
| media_social | discovery_loop | feed | 1 | 2 | none | feed_society, creator_drop, signal_room | loop |

Notes: `recipeVersion` — the catalog declares no per-recipe version; `recipeInstanceService`
stamps default `"1"`. `catalogVersion` — `builderCatalog.CATALOG_VERSION = '2'`. No legacy
recipe-key aliases exist in the catalog. Cross-checked by `variantLayerPhase1Contract.mjs`
(frozen snapshot ≡ live catalog for keys, variants, modes, archetype nesting). Do not rename
live recipe keys in Phase 1 (none renamed).

## D. Terminology / collision map

**Frozen canonical field names (14):** `recipeKey · recipeVersion · recipeContractVersion ·
variantPresetKey · variantPresetVersion · layoutProfileKey · layoutProfileVersion ·
designProfile · relationshipContractKey · participationPolicy · recipeModeKey ·
configRevision · configAuthority · payloadVersion` (frozen in `variantLayerContracts.js`).

| Token | Current meaning | Classification | Eventual disposition |
|---|---|---|---|
| `variant` (catalog) | recipe variant key | legacy recipe meaning | preserved as legacy; translated to origin provenance (App. E); never reused for layouts |
| `data-variant` (layout.jsx, verse-hybrid-club.css, RecipeResourceMaterials.jsx) | CSS/JSX presentation attribute | CSS/presentation-only | unrelated; explicitly namespaced (not a Layout Profile) |
| `variant-modal` / `variant-popover` (verse-channel-hub.css, verse.css) | overlay CSS classes | CSS/presentation-only | preserved as legacy CSS; forbidden as config term |
| `mode` (catalog/compiler/recipe instance) | recipe operating size | database + manifest field | canonical `recipeModeKey`; quota/scale binding deferred (§21) |
| `layout` / `layoutPreset` (9 files) | generic region layout preset | runtime manifest field | distinct from Layout Profile; `layoutProfileKey` is the new term |
| `navigationSkin` (12 files) | nav presentation | CSS/design + manifest | Design/Layout Profile input; not identity |
| `styleProfile` (13 files) | design style profile | manifest/design field | folds under `designProfile` semantics (P13/P17) |
| `skin` / `theme` | presentation styling | CSS/presentation-only | unrelated; namespaced |
| `designProfile` (builder_config.designProfile / recipe_instance.design_profile) | persisted design config | database field | canonical `designProfile` (kept) |
| `behaviorProfile` (1 file) | local Creator UI concept | local UI state | not persisted; removed/wired in Creator v2 (P10) |
| `behaviorOverrides` (4 files) | persisted behavior overrides | database field | `transactional`-class config in Config Core (P3) |
| `permissionMode` | — | stale/dead (0 occurrences) | forbidden in new code; capabilities via §7 |
| `builder_config` | legacy owner config jsonb | database field | frozen P3, CI-banned at sunset, dropped post-P11 |
| `compiled_payload` | compiled projection jsonb | database field | remains derived output (§9.3) |
| `payload_version` | projection version int | database field | stays projection-only; `configRevision` is config authority (§0.3.18) |

## E. Legacy variant → origin provenance translation

Module: `legacyVariantProvenance.js` (`translateLegacyVariant`,
`buildLegacyVariantTranslationTable`). Deterministic; not effective config; no runtime effect.

- **Known `(recipeKey, variant)`** (all 23 catalog variants) →
  `{ variantPresetKey: '<recipeKey>.<variant>', variantPresetVersion: '1',
  translationSource: 'legacy_catalog_variant', legacy: false }`. The preset key is a
  **reserved name only** — no preset object exists (Phase 8/10 build presets).
- **Unknown recipe, unknown variant, or missing variant** →
  `{ variantPresetKey: null, variantPresetVersion: null,
  translationSource: 'legacy_fallback', legacy: true, legacyMarker: 'legacy_unmapped_variant' }`.
- Determinism (#9) and explicit-legacy fallback (#10) proven in the contract test. Translation
  never invents a modern preset with different semantics.

## F. Reserved canonical Layout Profile identifiers (names only)

`hearth.canonical · open_hours.canonical · channel_hub.canonical · reader.canonical ·
showcase_wall.canonical · collection_atlas.canonical · discovery_loop.canonical`
(`CANONICAL_LAYOUT_PROFILE_IDS`). **No registry, schema, compiler, adapter, or lifecycle** —
Phase 6 owns that (D-001/D-010). Collision check: zero existing `layoutProfile` / `.canonical`
/ `canonicalDispositions` occurrences in product code as of this phase.

## G. `builder_config` Writer Cutover Checklist (Phase 3 dependency)

Writers to `verses.builder_config` (must move before a Verse becomes
`config_authority=canonical`):

| # | Symbol / file | Fields written | Status | Cutover target | Risk if missed |
|---|---|---|---|---|---|
| W-1 | `verseService.js::updateVerseAdminConfig` (:15831; writes @16009/16020/16088/16095) | shallow-merged builder_config + behaviorOverrides | active — **the sole owner-config writer** | **P3**: rewrite to call Config Core (design→`instant`, behaviors→`transactional`); dryRun→resolver preview (D-003, §9.4.2) | dual-writable Verse; split-brain |
| W-2 | `verseService.js::createVerseInstance` (:15159) via `verseModel.js` RPC `p_builder_config` (:2944) + fallback insert | full builder_config at birth | active | P3 creation routes through Config Core; **P10** Creator v2 atomic ID-first | new Verses born outside canonical authority |
| W-3 | `verseService.js::migrateVerseRecipeHandler` (:17401; writes @17467) | builder_config + compiled_payload on recipe migration | active | P3 (or later `migration`-class path) via Config Core | identity migration bypasses revision/CAS |
| (support) | `recipeInstanceService.js::insertRecipeInstance` (:189) | `verse_recipe_instances.source_builder_config` (snapshot, NOT verses.builder_config) | active | none — stays recipe-instance truth (§9.3) | — |

Frontend patch senders (not DB writers; target W-1/W-2): `VerseCreatorFlow.jsx`
(:1593/1623 → create), `actionSheetBlock.jsx` (:1372 designProfile → W-1),
`verseNav.jsx` (:639 local merge, :3035 design patch), `commandRegistry.js` (patch builder).

## H. `builder_config` Reader Sunset Checklist

Readers of `verses.builder_config` (move to resolver output / compiled projection /
canonical, or remain legacy-only). Highest-risk first:

| # | Symbol / file | Fields consumed | Sunset target | Risk |
|---|---|---|---|---|
| R-1 | `templateCompiler/compiler.cjs` | archetype, recipe, variant, mode, design, behaviorOverrides, name/slug | **P3**: read canonical (or translated-canonical) only (§9.3) | **highest** — core projection |
| R-2 | `controlPlane/controlTaxonomy.js` (`pathRoot:'builder_config'` ×many) | dotted owner-control paths | **P9** Command Panel v2 rewires to canonical paths | high — owner controls |
| R-3 | `controlPlane/mutationSafety.js::classifyAdminConfigPatch` | current builder_config + patch delta | P3 — classification into Config Core L0/impact | high — mutation safety |
| R-4 | `controlPlane/controlOverviewService.js::readBuilderValue` | builder_config values | P3/P9 — resolver effective config | med |
| R-5 | `templateCompiler/builderPreview.cjs` | builder_config for progress/preview | P3 — resolver preview | med |
| R-6 | `templateCompiler/diversityCatalog.cjs::resolveRecipeSelection` | archetype/recipe/variant/mode/starter selection | P3 — canonical identity input (pure normalizer) | med |
| R-7 | `services/recipeInstanceService.js::extractRecipeIdentity` | builder_config as identity fallback (manifest wins) | P3+ — canonical/resolver identity | med |
| R-8 | `shared/verseInstanceRef.js::normalizeRecipeIdentity` | `builder_config.recipe/archetype` (lowest precedence) | keep as pure fallback; canonical supersedes | low |
| R-9 | `verseService.js` (getVersePreview/getMyVerses/enrichOwnedRowsWithManifestSurface + PATCH read-back) | builder_config for merge/compile/preview | P3 cutover | med |
| R-10 | `verseModel.js` | passes/reads builder_config in create RPC + row reads | P3 | med |
| R-11 | `verseController.js` | owner re-mint path (comment) | P3 | low |
| R-12 | `roraArch/services/contentDeliveryService.js` (:85/272) | `builder_config.name` display fallback | read compiled/canonical identity | low |
| R-13 | `resourcePacks/resourcePackService.js` (:73) | passes `builderConfig:null` → reads compiled_payload only | already compiled-first; no change | none |
| R-14 | Frontend: `hybridClubLoungeBlock.jsx`, `actionSheetBlock.jsx`, `verseNav.jsx`, `commandRegistry.js`, `VerseCreatorFlow.jsx` | designProfile / identity at runtime | consume compiled projection / resolver; design controls rewired P9 | med |

Scripts/migration paths (not runtime; relevant to P3 backfill): `scripts/backfillVerseRecipeInstances.js`,
`scripts/recompileSelfVerseManifests.js` (:61), `Rora Vault/99 Scripts/v3-repair.mjs`.
Test/spec fixtures (~4 `.mjs` + ~20 `.ts` Playwright) update as canonical lands; not cutover targets.
Mechanical completeness: 50 code files reference builder_config (22 product / 4 test / 24 scripts) — all enumerated.

## I. legacy_open backfill contract (ready for Phase 3)

`LEGACY_OPEN_BACKFILL_CONTRACT` (`variantLayerContracts.js`), per D-002/§5.2:
- `relationshipContractKey = 'legacy_open'`; applies to **all existing self-verses** + all
  Verses created via the old Creator before Creator v2 (P10).
- **Never inferred** from current privacy/governance (`inferenceFromCurrentData=false`) —
  inference risks clamping a live Verse; the permit-all superset cannot.
- `permitAll=true`, `clampsBackfilledConfig=false`; not selectable in Creator
  (`selectableInCreator=false`); migration away one-way/future-controlled.
- **Excludes predefined Verses** (`excludesPredefinedVerses=true`; captain overlay §2.A)
  unless separately captain-approved. Written during canonical materialization in **Phase 3**.
- Phase 1 activates **no** restrictive envelope enforcement (that is Phase 8/L2).

## J. Rollout / fallback state map

`ROLLOUT_STATES` (`variantLayerContracts.js`) — names/semantics only; no authority switching
implemented. States: `legacy_runtime` (default) · `config_core_shadow` (P2) ·
`canonical_authority` (P3, per-Verse on parity pass; emergency flip-back) ·
`runtime_model_rollout` (P5 pilots / P12x-i) · `layout_engine_rollout` (P6 pilots / P12x-ii) ·
`pinned_legacy` (uncertain rows; no auto-migration). Each records: meaning, authoritative
data source, who may transition, proof required, fallback behavior. Transitions are
captain-gated; the legacy runtime is itself the fallback lane retained behind a rollout
switch until Phase 11 GREEN (§22.4).

---

PHASE 1 — COMPATIBILITY, LEGACY, AND TERMINOLOGY: GREEN
