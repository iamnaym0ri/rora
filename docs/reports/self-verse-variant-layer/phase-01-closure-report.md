# Variant Layer — Phase 1 Closure Report

**doc_key:** `variant_layer_phase_01_closure_report`
**Date:** 2026-07-12 · **Branch:** main · **Head:** `50e9299d` (unchanged; no commits made)
**Executor:** Claude Code / Opus · **Mode:** narrowly scoped corrective execution (closure only)
**Binding architecture:** `docs/blueprint.md` v3 (2026-07-11)
**Closure brief:** `docs/parking3.md` (Phase 1 Closure Pass)
**Supersedes (only affected conclusions of):** `phase-01-compatibility-legacy-terminology-report.md`
**Recommended verdict:** **GREEN** (see §14 and Exit-Gate ledger)

> **Path note (recorded per brief §4.3):** The brief nominated
> `docs/variant-layer/reports/variant_layer_phase_01_closure_report.md` but instructed the
> executor to follow the repository's established report directory if one exists. The
> established Variant-Layer report directory is **`docs/reports/self-verse-variant-layer/`**
> (home of `phase-00-variant-layer-deep-system-recon.md` and
> `phase-01-compatibility-legacy-terminology-report.md`). This closure report is therefore
> written there, as **`docs/reports/self-verse-variant-layer/phase-01-closure-report.md`**.

---

## 1. Executive summary

Phase 1 received a captain verdict of **YELLOW**. The investigation and conclusions were
substantially correct, but five unauthorized additive repository files were created during a
phase that was supposed to be read-only, the decision log referenced by blueprint §0.2 was
missing, and several report-ownership / phase-reference errors remained.

This closure pass, staying strictly inside the brief's authorized scope:

1. **Removed** all five unauthorized Phase 1 files (proven absent at Phase 1's start head
   `50e9299d` before removal) and cleaned up the now-empty `variantLayer/` directory.
2. **Created** the decision log `docs/variant-layer/DECISIONS.md` containing D-001…D-014
   copied verbatim from blueprint §0.2 plus the closure-approved D-015, D-016, D-017.
3. **Recorded** the full, self-contained `builder_config` inventory (below, §7) and the five
   report corrections (§8).
4. **Re-ran** the four pre-Phase-1 regression suites — all green with counts identical to the
   original report.

**No product/runtime code, schema, migration, catalog, compiler, or blueprint was modified.
No production data was written.** The nine PINNED_LEGACY Self-Verses and the four predefined
Verses are behaviorally untouched. It is now safe for the captain to issue Phase 1 **GREEN**.

## 2. Context consumed

- `docs/variant-layer-docs/variantContext.md` (orientation packet; the persistent context
  actually resides under `variant-layer-docs/`, not `variant-layer/`).
- `docs/blueprint.md` v3 (Part 0 incl. §0.2 decision log; §2, §5, §9.3–9.4, §22; Part II phase
  split incl. Phases 1, 3, 8, 10, 13; Part III/IV).
- The Phase 1 execution brief context and the closure brief `docs/parking3.md`.
- `phase-01-compatibility-legacy-terminology-report.md` (doc_key
  `variant_layer_phase_01_compatibility_report`) — the report under review.
- `docs/reports/self-verse-variant-layer/phase-00-variant-layer-deep-system-recon.md` and
  `docs/reports/self-verse-resource-support/phase-00-inter-verse-resource-and-rora-support-recon.md`
  (the recon packets that ground blueprint claims).
- Existing decision documentation: **none existed** — `DECISIONS.md` was absent (the gap this
  pass closes).
- Current `git status`/`diff`, and the five files reported created by Phase 1.

**Acknowledged:** the blueprint governs architecture; the repository governs implementation
truth; this closure brief governs permitted work; the captain's verdict was YELLOW; this pass
cannot declare itself bindingly GREEN — it returns a recommendation for the captain's binding
verdict.

## 3. Captain's original YELLOW findings (addressed)

| # | YELLOW finding | Closure disposition |
|---|---|---|
| 1 | Five unauthorized repository files created during a read-only phase | Removed (§4); provenance-verified absent at `50e9299d` |
| 2 | `builder_config` inventory not self-contained (aggregate-only) | Full per-reference inventory reproduced (§7) |
| 3 | Missing decision log | `docs/variant-layer/DECISIONS.md` created (§6) |
| 4 | Newly discovered migration realities not formally recorded | D-015/016/017 recorded in the decision log (§6) + carried into §12/§13 |
| 5 | Minor report ownership / phase-reference errors | Corrected in §8 (closure report supersedes only affected conclusions) |
| 6 | Final repository state must prove no product behavior changed | Proven (§5, §9): zero runtime files changed, four suites green, no DB writes |

## 4. Files verified and removed

**Verification gate (brief §4.1):** every listed file was proven created by Phase 1 —
i.e. absent from tree at Phase 1's starting head `50e9299d` — via
`git cat-file -e 50e9299d:<path>` (all returned "absent"). Only then were they removed. All
five were **untracked** working-tree additions; none was runtime-imported.

| # | Path | Absent at `50e9299d`? | Runtime-imported? | Removed |
|---|---|---|---|---|
| 1 | `backend-logic/verseArch/variantLayer/variantLayerContracts.js` | yes | no | ✅ |
| 2 | `backend-logic/verseArch/variantLayer/legacyVariantProvenance.js` | yes | no | ✅ |
| 3 | `backend-logic/verseArch/variantLayer/selfVerseClassification.js` | yes | no | ✅ |
| 4 | `backend-logic/tests/variantLayerPhase1Contract.mjs` | yes | test-only | ✅ |
| 5 | `scripts/audits/variantLayerPhase1ClassificationProbe.mjs` | yes | audit-only | ✅ |

The now-empty `backend-logic/verseArch/variantLayer/` directory was also removed. Post-removal
grep for the five module/paths across `*.js/mjs/cjs/jsx/ts/tsx` (excluding `node_modules`)
returns **zero references** — no dangling import remains. The Phase 1 test and probe were the
only external referrers, and both are among the removed files.

**Not removed (deliberately):** the Phase 1 report itself
(`phase-01-compatibility-legacy-terminology-report.md`) is the required deliverable, not an
unauthorized artifact; per brief §6 the original report is preserved and only superseded on
affected conclusions.

## 5. Final repository status

`git status --short` after closure:

```
 M docs/blueprint.md            <- pre-existing user edit (NOT touched by closure)
 M docs/parking3.md             <- pre-existing user edit (NOT touched by closure)
?? docs/reports/discovery-loop-critical-systems-data-2026-07-10.md   <- pre-existing, unrelated
?? docs/reports/self-verse-resource-support/     <- pre-existing recon packet
?? docs/reports/self-verse-variant-layer/        <- phase-00 recon + phase-01 report + THIS closure report
?? docs/variant-layer-docs/                       <- pre-existing orientation packet
?? docs/variant-layer/                            <- NEW: authorized DECISIONS.md (this closure)
```

Change classification (brief §7.7):

- **Pre-existing user changes (untouched):** `docs/blueprint.md`, `docs/parking3.md` (both were
  already ` M` at Phase 1's start snapshot; this pass never wrote to either — verified: no
  Edit/Write issued against them), plus the pre-existing untracked docs
  (`discovery-loop-critical-systems-data-2026-07-10.md`, `self-verse-resource-support/`,
  `variant-layer-docs/`, and the phase-00/phase-01 files under `self-verse-variant-layer/`).
- **Authorized closure documentation (new):** `docs/variant-layer/DECISIONS.md`;
  `docs/reports/self-verse-variant-layer/phase-01-closure-report.md` (this file).
- **Removed Phase 1 additions:** the five files in §4 (they simply disappear from the untracked
  list; nothing else changed).
- **Unexpected remaining change:** **none.**

No commits were made; `HEAD` remains `50e9299d`.

## 6. D-015, D-016, D-017 recording status

`docs/variant-layer/DECISIONS.md` was created and contains:

- **D-001 … D-014** copied **verbatim** from blueprint §0.2 (2026-07-11), reproduced without
  reinterpretation or shortening.
- **D-015 — Pinned Legacy Self-Verse Rule**, **D-016 — Complete builder_config Writer
  Cutover**, **D-017 — Predefined Verse Isolation**, recorded in full from closure brief §3
  and dated 2026-07-12. The file explicitly notes that D-016 and D-017 must be carried into
  the Phase 2 and Phase 3 execution briefs.

The decision log records the directory-naming observation (see §10) and states that the
blueprint governs where the two ever disagree.

## 7. Complete, self-contained `builder_config` inventory

Every reference discovered during Phase 1 is recorded here so the file is self-contained and
usable as the Phase 2/Phase 3 dependency. Line numbers were re-verified against current `main`.
**Four categories are kept unmistakable:** (A) writes to `verses.builder_config`; (B) the
`source_builder_config` snapshot (NOT a `verses.builder_config` write); (C) frontend senders
that reach a writer; (D) readers, tests, and scripts.

### 7.A — Writers to `verses.builder_config` (the three active writer classes — D-016)

These MUST be cut over before a Verse becomes `config_authority='canonical'`. None may remain
writing raw `builder_config` after canonical cutover (except while a Verse is deliberately kept
PINNED_LEGACY per D-015).

| ID | Path : symbol | Category | Fields written | Active | Cutover phase | May remain after canonical cutover? | Risk if missed |
|---|---|---|---|---|---|---|---|
| **W-1** | `backend-logic/verseArch/verseService.js` :15831 `updateVerseAdminConfig` (writes ~16009/16020/16088/16095) | runtime writer — owner/admin config **PATCH** (the *sole* owner-config writer) | shallow-merged `builder_config` + `behaviorOverrides` | yes | **P3**: rewrite to call Config Core (design→`instant`, behaviors→`transactional`); `dryRun`→resolver preview (D-003, §9.4.2) | No — must route through Config Core | dual-writable Verse; split-brain config |
| **W-2** | `backend-logic/verseArch/verseService.js` :15159 `createVerseInstance` → `verseModel.js` create RPC `p_builder_config` (:2944) + fallback insert | runtime writer — **Verse creation** | full `builder_config` at birth | yes | **P3** creation routes through Config Core; **P10** Creator v2 atomic ID-first | No | new Verses born outside canonical authority |
| **W-3** | `backend-logic/verseArch/verseService.js` :17401 `migrateVerseRecipeHandler` (writes @17467) | runtime writer — **recipe migration** | `builder_config` + `compiled_payload` on recipe migration | yes | **P3** (or later `migration`-class path) via Config Core | No | identity migration bypasses revision/CAS |

### 7.B — `source_builder_config` snapshot (explicitly NOT a `verses.builder_config` writer)

| ID | Path : symbol | Category | Field written | Active | Phase | May remain? | Risk |
|---|---|---|---|---|---|---|---|
| S-1 | `backend-logic/verseArch/services/recipeInstanceService.js` :189 `insertRecipeInstance` | runtime writer — but to `verse_recipe_instances.source_builder_config` (immutable snapshot, **not** `verses.builder_config`) | `source_builder_config` snapshot | yes | none — stays recipe-instance truth (§9.3) | **Yes** — remains; it is recipe-instance provenance, not config authority | — (not one of the three writer classes) |

### 7.C — Frontend senders (not DB writers; requests reach W-1/W-2)

Included because they *eventually reach a writer*, but they hold no authority themselves.

| ID | Path (:approx line) | Reaches | Note |
|---|---|---|---|
| F-1 | `VerseCreatorFlow.jsx` (:1593/1623) | W-2 (create) | creation payload sender |
| F-2 | `actionSheetBlock.jsx` (:1372) | W-1 (designProfile PATCH) | design control |
| F-3 | `verseNav.jsx` (:639 local merge, :3035 design patch) | W-1 | local merge + design patch |
| F-4 | `commandRegistry.js` (patch builder) | W-1 | Command Panel patch builder |

### 7.D — Readers of `verses.builder_config` (sunset checklist)

Migrate to resolver output / compiled projection / canonical, or remain legacy-only. Highest
risk first. All are **read-only** consumers (no writes).

| ID | Path : symbol | Fields consumed | Sunset target | May remain? | Risk if missed |
|---|---|---|---|---|---|
| R-1 | `templateCompiler/compiler.cjs` | archetype, recipe, variant, mode, design, behaviorOverrides, name/slug | **P3**: read canonical (or translated-canonical) only (§9.3) | No | **highest** — core projection |
| R-2 | `controlPlane/controlTaxonomy.js` (`pathRoot:'builder_config'` ×many) | dotted owner-control paths | **P9** Command Panel v2 rewires to canonical paths | No | high — owner controls |
| R-3 | `controlPlane/mutationSafety.js::classifyAdminConfigPatch` | current `builder_config` + patch delta | **P3** — classify into Config Core L0/impact | No | high — mutation safety |
| R-4 | `controlPlane/controlOverviewService.js::readBuilderValue` | `builder_config` values | P3/P9 — resolver effective config | No | med |
| R-5 | `templateCompiler/builderPreview.cjs` | `builder_config` for progress/preview | P3 — resolver preview | No | med |
| R-6 | `templateCompiler/diversityCatalog.cjs::resolveRecipeSelection` | archetype/recipe/variant/mode/starter selection | P3 — canonical identity input (pure normalizer) | No | med |
| R-7 | `services/recipeInstanceService.js::extractRecipeIdentity` | `builder_config` as identity fallback (manifest wins) | P3+ — canonical/resolver identity | No | med |
| R-8 | `shared/verseInstanceRef.js::normalizeRecipeIdentity` | `builder_config.recipe/archetype` (lowest precedence) | keep as pure fallback; canonical supersedes | **Yes** (pure fallback) | low |
| R-9 | `verseService.js` (getVersePreview / getMyVerses / enrichOwnedRowsWithManifestSurface + PATCH read-back) | `builder_config` for merge/compile/preview | P3 cutover | No | med |
| R-10 | `verseModel.js` | passes/reads `builder_config` in create RPC + row reads | P3 | No | med |
| R-11 | `verseController.js` | owner re-mint path (comment) | P3 | No | low |
| R-12 | `roraArch/services/contentDeliveryService.js` (:85/272) | `builder_config.name` display fallback | read compiled/canonical identity | No | low |
| R-13 | `resourcePacks/resourcePackService.js` (:73) | passes `builderConfig:null` → reads `compiled_payload` only | already compiled-first; no change | **Yes** (already compiled-first) | none |
| R-14 | Frontend: `hybridClubLoungeBlock.jsx`, `actionSheetBlock.jsx`, `verseNav.jsx`, `commandRegistry.js`, `VerseCreatorFlow.jsx` | designProfile / identity at runtime | consume compiled projection / resolver; design controls rewired P9 | No | med |

### 7.E — Tests / scripts that mention the field but are NOT runtime writers

- **Scripts / migration paths (not runtime; relevant to P3 backfill):**
  `scripts/backfillVerseRecipeInstances.js`, `scripts/recompileSelfVerseManifests.js` (:61),
  `Rora Vault/99 Scripts/v3-repair.mjs`.
- **Test/spec fixtures:** ~4 `.mjs` + ~20 `.ts` Playwright specs mention `builder_config`;
  they update as canonical lands and are **not** cutover targets.

**Mechanical completeness:** at Phase 1, 50 code files referenced `builder_config`
(22 product / 4 test-spec / 24 scripts), plus ~20 `.ts` Playwright specs. A current re-grep of
`builder_config`/`builderConfig` across the repo (excluding `node_modules`/`.git`) matches this
order of magnitude (112 files including docs/reports; 19 product `.js/.cjs/.jsx` files). The
three active `verses.builder_config` writer classes (7.A) are unmistakable and distinct from the
`source_builder_config` snapshot (7.B).

## 8. Report corrections (this closure report supersedes only the affected conclusions)

Per brief §6, the original Phase 1 report is **not** rewritten; its reasoning and audit trail
stand. The following conclusions are corrected/qualified here:

1. **Read-only claim.** Phase 1 was **not strictly read-only**: five repository files were
   added (though none was runtime-imported). The accurate framing is: *"No existing runtime
   file or production data was modified, but five unauthorized additive repository files were
   created and were removed during closure."* This replaces any unqualified "no product code
   modified" phrasing.

2. **"No product code modified."** Must not be repeated as an unqualified statement; use the
   qualified statement in item 1.

3. **Invalid P13/P17 reference.** **Phase 17 does not exist** (the program is P0–P16 + Part III
   post-program systems). **Design Profile hardening belongs to Phase 13.** Anything beyond
   Phase 13 is explicitly **post-MVP** (Part III, e.g. v2 tokens), **not** "Phase 17." The
   original report's Appendix D `styleProfile`/`designProfile` rows citing "(P13/P17)" are
   corrected to **"P13; deeper token extraction is post-MVP (Part III), not a Phase 17."**

4. **Variant Preset ownership.**
   - **Phase 10** owns the **slim Variant Preset registry** and Creator integration
     (blueprint Phase 10: "slim preset code registry for pilot recipes; Creator v2 flow").
   - **Phase 8** owns **relationship contracts, participation policy, capabilities, and
     enforcement** (blueprint Phase 8), and **must not** be described as the preset-registry
     implementation phase.
   - The original report §9 "Variant Preset registry (P8/P10)" and Appendix H are corrected:
     the **preset registry is P10**; P8's role is envelope/capability enforcement, not preset
     registry construction. (Presets may *narrow* a recipe's compatible relationship contracts
     under the P8 envelope, but the registry itself is built in P10.)

5. **Executor recommendation vs captain verdict.** The original Phase 1 executor recommendation
   was **GREEN**; the **captain verdict was YELLOW** pending this closure. Both are recorded;
   neither is hidden.

## 9. Exact test commands and results

All four pre-Phase-1 regression suites (brief §7.3) were re-run after removal. Results are
**identical** to the original report — confirming no behavior changed:

| Command | Result |
|---|---|
| `node backend-logic/tests/builderCatalogCompilerConsistency.mjs` | **99/99 passed** |
| `node backend-logic/tests/builderCompilePreviewContract.mjs` | **56/56 passed** |
| `node --env-file=backend-logic/.env backend-logic/tests/recipeInstanceHelpers.mjs` | **35/35 passed** |
| `node backend-logic/tests/builderSoftPresenceContract.mjs` | **209/209 passed** |

The removed Phase 1 test (`variantLayerPhase1Contract.mjs`) and probe were **not** recreated
(brief §7.4). No new tests were authored. No browser/staging proof is required — no runtime
behavior was authorized to change (brief §7 note).

## 10. Deviations or blockers

- **D-1 (path — DECISIONS.md).** Blueprint §0.2 and the closure brief §4.2 both name
  `docs/variant-layer/DECISIONS.md`, so the file was created at exactly that path. The
  persistent orientation packet `variantContext.md` currently lives under the sibling directory
  `docs/variant-layer-docs/`. This naming split (`variant-layer/` vs `variant-layer-docs/`) is
  recorded for the captain; it is **not a blocker**. Recommendation: either move
  `variantContext.md` under `docs/variant-layer/` or update the blueprint to read
  `variant-layer-docs/` — a captain/context-maintenance decision, deliberately **not** made
  here (this pass makes no architectural decisions).
- **D-2 (path — closure report).** Written under the established
  `docs/reports/self-verse-variant-layer/` rather than the brief's nominal
  `docs/variant-layer/reports/`, per brief §4.3's instruction to follow the existing report
  convention and record the exact path (done — see header).
- **Blockers:** none. Every listed file was provably a Phase 1 addition, so nothing was
  withheld from removal.

## 11. Exit-criterion ledger (brief §9 + §8 mandatory questions)

| Exit criterion (brief §9) | Status | Evidence |
|---|---|---|
| Five unauthorized files removed | ✅ | §4; post-removal grep = 0 references |
| No pre-existing work damaged | ✅ | §5; `blueprint.md`/`parking3.md` untouched, no Edit/Write issued |
| Decision log exists | ✅ | `docs/variant-layer/DECISIONS.md` created (§6) |
| D-001 … D-017 recorded | ✅ | §6; D-001–014 verbatim, D-015–017 from brief §3 |
| Full inventory present & self-contained | ✅ | §7 (A/B/C/D/E, per-reference fields) |
| All corrections acknowledged | ✅ | §8 (5 corrections) |
| Existing regression tests pass | ✅ | §9 (99/56/35/209, identical to baseline) |
| No product/runtime/database behavior changed | ✅ | §5, §9; zero runtime files changed, no DB writes |
| No unresolved architectural decision before Phase 2 | ✅ | D-015/016/017 resolve the migration realities; §12/§13 carry obligations forward |

**Mandatory questions (brief §8):**

- **Are all unauthorized Phase 1 source/test/audit files gone?** — **Yes** (§4).
- **Is `docs/variant-layer/DECISIONS.md` present?** — **Yes** (§6).
- **Are D-001 through D-017 recorded?** — **Yes** (§6).
- **Is the builder_config inventory complete and self-contained?** — **Yes** (§7).
- **Are the nine legacy Verses still untouched?** — **Yes**; no writes, no
  classification/migration performed; they remain PINNED_LEGACY per D-015.
- **Are predefined Verses still behaviorally untouched?** — **Yes**; D-017 pins them
  PREDEFINED_REGRESSION_ONLY; no config rows added.
- **Were any production data writes performed?** — **No** (explicitly none).
- **Did all existing regression suites remain green?** — **Yes** (§9).
- **Is it now safe for the captain to issue Phase 1 GREEN?** — **Yes** (§14).

## 12. Obligations passed into Phase 2

- Build the Config Core DB/RPC foundation (`verse_configs`, `verse_config_revisions`,
  `verse_events`, `event_consumer_cursors`, `apply_verse_config_mutation` /
  `apply_verse_config_rollback`) and **ID-first creation plumbing** (D-016 rule 1; blueprint
  Phase 2 / §9.2, §11, §18). Validation is **L0-only** at the Phase 2 gate (D-014).
- Register all new Config Core routes **owner-only** in the route–capability registry
  (§7.3–7.4).
- Consume the Phase 1 frozen names, `legacy_open` backfill data (D-002), and the reserved
  canonical Layout identifiers as *names only* (Phase 6 builds the registry).
- **Carry D-016 into the Phase 2 brief:** creation plumbing must not enable a
  canonical-authority Verse to keep writing configuration only through `builder_config`.

## 13. Obligations passed into Phase 3

- Resolver v1 + L1 activation (`legacy_open` permit-all ⇒ behavior-neutral); pure
  `builder_config`→canonical translation shim; compiler switched to read canonical exclusively.
- **Cut over all three writer classes (7.A / D-016):** W-1 admin PATCH → Config Core; W-2
  creation → Config Core (before a canonical-authority Verse exists); W-3 recipe migration →
  Config Core `migration` class (or reject for canonical-authority Verses until built). **No
  Verse legacy+canonical writable simultaneously** (D-003).
- Eager canonical backfill of eligible Verses with §22.3 parity verification; **the nine
  PINNED_LEGACY Verses are explicitly excluded** and remain on the legacy lane until an
  explicit, authorized recovery migration (D-015). Phase 3 canonicalization exit = "every
  eligible, recipe-identified Self-Verse canonical; every PINNED_LEGACY Verse safely isolated."
- Freeze `builder_config`; nightly drift job; stage the CI direct-write ban for the sunset
  milestone. Work the 7.D reader sunset checklist per assigned phases (R-1, R-3, R-5–R-7, R-9–R-12
  in P3; R-2/R-14 in P9; R-8/R-13 remain).
- Keep predefined Verses out of Config Core mutation authority (D-017).
- The legacy runtime lane and data it depends on may **not** be physically removed while any
  pinned Verse requires it; the post-Phase-11 `builder_config` drop is **evidence-gated** (D-015).

## 14. Executor's recommended final verdict

**GREEN (recommended).** Every brief §9 exit condition is met: the five unauthorized files are
removed with provenance proof; no pre-existing work was damaged; the decision log exists with
D-001…D-017; the `builder_config` inventory is complete and self-contained; all five report
corrections are acknowledged; the four existing regression suites pass with identical counts;
no product, runtime, or database behavior changed; and the migration realities are resolved into
D-015/016/017 so no unresolved architectural decision blocks Phase 2.

This executor cannot declare Phase 1 bindingly GREEN. This report is returned to the product
owner and implementation captain for the binding verdict. **Phase 2 was not begun.**

---

PHASE 1 CLOSURE — RECOMMENDED: GREEN (captain's binding verdict pending)
