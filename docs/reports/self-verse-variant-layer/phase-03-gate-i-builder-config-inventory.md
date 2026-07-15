# Variant Layer Phase 3 — Gate I — `builder_config` reference inventory

**doc_key:** `variant_layer_phase_03_gate_i_builder_config_inventory`
**Date:** 2026-07-15 · **Gate:** I (actual provider & reader cutover, brief §14)
**Scope:** classify every backend + frontend `builder_config` / `builderConfig` reference into the §14
inventory categories and prove **no prohibited canonical legacy fallback remains** for a runtime
config / identity / projection read.

## §14 inventory categories

- **PINNED_LEGACY reader** — permitted; pinned-legacy verses serve `builder_config` by design.
- **predefined reader** — permitted; predefined verses are isolated from Config Core.
- **birth / provisioning input** — permitted; `builder_config` is a creation-time input, not a read of
  stored authority.
- **immutable provenance snapshot** — permitted; a frozen source captured for audit/drift (e.g. the
  recipe-instance `source_builder_config`, the drift baseline).
- **script / test fixture** — permitted; offline tooling.
- **later-phase owner-control migration** — permitted for now; owner-control-panel / list-card display
  or owner mutation *senders* explicitly assigned to a later Command-Panel/Creator phase.
- **PROHIBITED canonical legacy fallback** — a reader that would serve a **canonical** verse's config,
  identity, or runtime projection from frozen `builder_config`. **Must be NONE.**

## Result

Two genuine prohibited canonical fallbacks existed and were **cut over in Gate I**:

| Reader | Before | After (Gate I) |
|---|---|---|
| Verse **runtime entry** projection (`verseService.getVerse…` ~L7296) | spread `verses.compiled_payload` directly | serves `configProvider.getVerseRuntimeProjection` (validated stored **or** in-memory recompute from canonical config + alert; never `builder_config`; canonical-runtime failure → 503), flag-gated |
| Owner **control-overview effective values** (`controlOverviewService.buildControlsView`) | read `verse.builder_config` current values | for canonical rows uses `canonicalToCompilerInput(canonicalConfig)` as the effective source, flag-gated |

Every other reference is a permitted category (below). The shared reader is
`configProvider.getVerseRuntimeProjection` (Gate I) — the single authority-aware runtime-projection
path, controlled by `VARIANT_CANONICAL_PROVIDER_ENABLED`.

---

## Backend classification

### configCore/* (the authority layer itself)
| File | Role | Category |
|---|---|---|
| `configProvider.js` | the provider; `decideConfigLane` reads `builderConfig` only on the **legacy/pinned/predefined** lanes; the canonical lane reads canonical config ONLY | authority layer (correct by construction) |
| `legacyTranslator.js` | translate `builder_config` → canonical (input adapter) + `canonicalToCompilerInput` (reverse) | birth/translation adapter |
| `shadowParity.js`, `canonicalizeVerse.js` | cutover-time translation from the frozen legacy source | immutable provenance / birth |
| `mutationCommandRegistry.js` | D-023 owner-patch allowlist (forbids direct `builder_config`/`builderSurface` patch) | authority guard |
| `configDriftJob.js` | compares current legacy source vs frozen cutover baseline | immutable provenance snapshot |
| `configCoreModel.js` `readVerseBuilderState` | returns `builderConfig` for the **legacy** lanes + `storedCompiledPayload`/`templateKey` for the canonical recompute; callers never use `builderConfig` for a canonical config decision | mixed reader (canonical path uses only stored projection + templateKey) |
| `writerCutover.js`, `configCoreErrors.js`, `runtimeProjection.js` | routing / errors / projection boundary | authority layer |
| `adminPatchCanonical.js` | builds a canonical mutation from a structured owner patch | write-path (canonical) |

### Writers (W-1/W-2/W-3) — `verseService.js` (88 refs, mostly write-path)
- **W-1 owner PATCH** (`updateVerseAdminConfig`): canonical verses use
  `canonicalToCompilerInput(canonicalConfig)` as the merge base (NOT `verses.builder_config`) and commit
  through Config Core; the raw-`builder_config` writes are the **eligible-legacy** lane only. → write-path,
  canonical uses canonical base.
- **W-2 creation** (`createVerseInstance`): `builder_config` is the creation input; ID-first canonical
  birth compiles from it once and initializes canonical config. → **birth/provisioning input**.
- **W-3 migration** (`migrateVerseRecipeHandler`): canonical base = `canonicalToCompilerInput(config)`;
  atomic Config Core migration (Gate H). → write-path, canonical.
- **Preview** (`buildVersePreviewPayload` ~L355-376, preview-verse create ~L15145): reads
  `compiled_payload` first, `builder_config.hero.value`/`name` as a **preview** fallback (cosmetic). →
  builder/owner **preview** (permitted; not a stored-authority runtime read).
- **Runtime entry** (~L7296): → **CUT OVER** (provider).

### Readers
| File / site | Role | Category |
|---|---|---|
| `controlOverviewService.buildControlsView` | owner-control current values | **CUT OVER** — canonical → effective canonical values |
| `contentDeliveryService` L271-272 | `verseName = compiled_payload?.name \|\| builder_config?.name` | permitted — **compiled_payload precedence**; `builder_config.name` only fires for legacy/predefined (canonical always has a projection name). Display-name for share/notification, not config authority. |
| `verseInstanceRef.js` L167-210 | recipe identity: recipe_instance > manifest > `builder_config.recipe` | permitted — **precedence**; a canonical verse always has a recipe instance, so `builder_config.recipe` is never consulted for it (recipe-instance identity extraction obligation satisfied) |
| `verseModel.fetchDiscoverUserVerses` L3105-3143 | browse/discover **card** display (name via compiled_payload precedence; tagline/description/showcase/hero/accent from `builder_config`) | later-phase owner-control migration (list-card cosmetic); already excludes provisioning/failed |
| `verseModel` L2930/2944 | passes `builder_config` into the create RPC | birth/provisioning input |
| `mutationSafety.js` | classifies a candidate owner-config patch delta | write-path classification (legacy lane; canonical patches classified via the D-023 registry) |
| `controlTaxonomy.js` | control registry `pathRoot === "builder_config"` metadata | control metadata (not a stored read) |
| `backfillVerseRecipeInstances.js`, `recompileSelfVerseManifests.js` | one-off backfill/recompile tooling | script/test fixture |
| `resourcePacks/resourcePackService.js`, `verseEventInvalidation.js` | incidental | non-authority |

### get_my_verses RPC (SQL, prod)
- Owner list-card projection reads `vers.builder_config->>'tagline'|'description'|'showcase'|'accent_color'|'hero'`
  and `compiled_payload->>'name'` (name via projection precedence). → later-phase owner-control migration
  (list-card cosmetic; a SQL change is out of Gate I scope and is not a runtime config-authority read).
- **Gate I fix:** owned rows are returned regardless of `status`; `getMyVerses` now drops
  `ID_FIRST_HIDDEN_STATUSES` (provisioning/failed) so hidden lifecycle verses never surface in the
  owner's list (joined rows are already filtered to active by the RPC).

## Frontend classification (`rora-frontend/src`, 13 refs)

| Site | Role | Category |
|---|---|---|
| `VerseCreatorFlow.jsx` L1529-1648 | builds `builder_config` for verse creation | birth/provisioning input |
| `verseNav.jsx` L3035, `actionSheetBlock.jsx` L1372 | W-1 owner-edit **senders** `builder_config:{designProfile}` | later-phase (Gate E remainder #3 / J / K): move to structured ops + stable UUID. Backend validates via the D-023 registry — these are mutation senders, not canonical config readers. |
| `commandRegistry.js` L72/87 | entry-payload fallback reads `verse.builder_config.archetype` / `.designProfile.navigationSkin` | inert for canonical runtime entry: the entry response spreads the **projection** (manifest.runtime carries archetype/styleProfile) and does NOT include `builder_config`, so the `\|\|` fallback never resolves to it |
| `verseNav.jsx` L639 | preserves `builder_config` on an updated-verse echo if present | owner-edit echo (not a canonical authority read) |
| `hybridClubLoungeBlock.jsx` L1319, `actionSheetBlock.jsx` L1286/1367 | comments only | N/A |

## Conclusion

- **No prohibited canonical legacy fallback remains** for a runtime config / identity / projection read.
- The two that existed (runtime entry projection, control-overview effective values) are cut over to the
  provider / canonical-effective source, flag-gated by `VARIANT_CANONICAL_PROVIDER_ENABLED`.
- Remaining `builder_config` references are all permitted categories: birth input, provenance/drift
  snapshots, legacy/pinned/predefined readers, preview cosmetics, list-card cosmetics (later-phase), owner
  mutation senders (later-phase), and offline tooling.
- Content-delivery name and recipe-identity extraction are safe by **precedence** (compiled_payload /
  recipe-instance win; `builder_config` is never consulted for a canonical row).

**Evidence level:** repository-proven + test-proven (`variantLayerCanonicalProviderContract.mjs`). The
provider's real production caller (verse entry) and the flag-OFF invariant are proven offline; live
provider-path verification is at Gate O/P.
