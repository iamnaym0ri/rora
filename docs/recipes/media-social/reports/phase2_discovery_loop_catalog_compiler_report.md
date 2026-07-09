# Discovery Loop Phase 2 — Catalog / Compiler Foundation Report

## 0. Context

- Date: 2026-07-08
- Executor: Codex
- Branch: `main`
- Commit: `e9d0094f` (working tree; changes uncommitted)
- Scope: Catalog/compiler foundation only for `media_social.discovery_loop`. No frontend block, no command provider, no setup runtime completion, no Resource Pack registry item, no signal/vector tables, no Python worker changes.
- Files changed:
  - `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
  - `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
  - `backend-logic/verseArch/templateCompiler/compiler.cjs`
  - `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
  - `backend-logic/tests/discoveryLoopCatalogCompilerContract.mjs`
  - `backend-logic/tests/discoveryLoopBackendWiringContract.mjs`
  - `docs/recipes/media-social/reports/phase2_discovery_loop_catalog_compiler_report.md`
- Tests run:
  - `node --check backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
  - `node --check backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
  - `node --check backend-logic/verseArch/templateCompiler/compiler.cjs`
  - `node --check backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
  - `node --check backend-logic/tests/discoveryLoopCatalogCompilerContract.mjs`
  - `node --check backend-logic/tests/discoveryLoopBackendWiringContract.mjs`
  - `node backend-logic/tests/discoveryLoopCatalogCompilerContract.mjs`
  - `node backend-logic/tests/readerCatalogCompilerContract.mjs`
  - `node backend-logic/tests/showcaseCatalogCompilerContract.mjs`
  - `node backend-logic/tests/collectionAtlasCatalogCompilerContract.mjs`
  - `node backend-logic/tests/builderCatalogContract.mjs`
  - `node backend-logic/tests/builderCatalogCompilerConsistency.mjs`
  - `node backend-logic/tests/discoveryLoopMetadataContract.mjs`
  - `node backend-logic/tests/discoveryLoopBackendWiringContract.mjs`
  - `node backend-logic/tests/readerMetadataContract.mjs`
  - `node backend-logic/tests/showcaseMetadataContract.mjs`
  - `node backend-logic/tests/showcaseBackendWiringContract.mjs`
  - `node backend-logic/tests/collectionAtlasMetadataContract.mjs`
  - `node backend-logic/tests/collectionAtlasBackendWiringContract.mjs`
  - `node backend-logic/tests/showcaseWorkAdapterContract.mjs`
  - `node backend-logic/tests/readerWorkAdapterContract.mjs`
  - `npm --prefix backend-logic run check:syntax`
  - `npm --prefix backend-logic test` (known environmental failures only; see section 7)

## 1. Executive Verdict

- Overall verdict: GREEN
- Recipe declaration status: GREEN — `media_social.recipes.discovery_loop` exists with canonical identity, Feed V2, metadata/projection paths, resource scope, variants, setup checklist metadata, primitive binding, command capability metadata, and a planned starter-pack slug only.
- Builder presentation status: GREEN — Discovery Loop appears as a live builder recipe, not a planned roadmap item, with safe transparent copy.
- Compiler route status: GREEN — compiling `media_social.discovery_loop` emits `/feed` with one `discoveryLoop` full-bleed block and suppresses generic feed, `aestheticDiscovery`, chat lobby, boards, and gathering surfaces for this recipe only.
- Base media_social regression status: GREEN — recipe-less `media_social` still emits the existing generic `feed`, `aestheticDiscovery`, and `chatLobby` route behavior.
- Existing recipe regression status: GREEN — Reader, Showcase Wall, Collection Atlas, and builder catalog/compiler contracts pass.
- Phase 3 readiness: GREEN — Phase 3 can start.

## 2. What Was Implemented

- Added the `media_social.discovery_loop` compiler recipe declaration.
- Added three same-world variants: `feed_society`, `creator_drop`, and `signal_room`.
- Added `starter_loop_foundation` as a builder starter with setup task metadata only.
- Added the required setup checklist keys:
  - `add-loop-description`
  - `add-first-media-post`
  - `choose-interest-tags`
  - `create-first-prompt-label`
  - `feature-first-post`
  - `add-first-resource`
  - `share-loop`
- Added command panel capability metadata only, including `discovery: true` and `rooms/channels/chat/gathering: false`.
- Added builder presentation copy and support-system vocabulary for the media loop, prompt lanes, visible signals, and tag filters.
- Removed Discovery Loop from the `media_social` planned roadmap.
- Added `isDiscoveryLoopRecipe` compiler detection.
- Forced Discovery Loop compile semantics to `image_dominant / masonry / gallery`, `latest` sort, `one_region`, and `feed` default surface.
- Added a `discoveryLoop` full-bleed feature payload on `/feed`.
- Added `discoveryLoop` to the template block allowlist.
- Added a focused Phase 2 contract test.
- Updated the Phase 1 backend wiring source test so it no longer asserts the now-obsolete "not in diversityCatalog" condition.

## 3. Recipe Declaration

Final source-native declaration lives at `ARCHETYPE_DEFINITIONS.media_social.recipes.discovery_loop`.

Key fields:

```js
{
  key: "discovery_loop",
  label: "Discovery Loop",
  userFacingName: "Discovery Loop",
  archetypeKey: "media_social",
  shellKind: "discoveryLoop",
  defaultSurfaceKey: "feed",
  defaultSurfaceLabel: "Discover",
  metadataPath: "metadata.discoveryLoop",
  projectionKey: "discoveryLoop",
  resourceScope: { scopeType: "verse", scopeId: null },
  contentFamily: "image_dominant",
  layoutFamily: "masonry",
  focusMode: "gallery",
  socialEngagementChrome: true
}
```

Deviations:

- No Resource Pack registry item was added. The catalog carries `starterPackSlug: "discovery-loop-starter-kit"` only as planned metadata because the registry item is Phase 4 scope.
- No `import-starter-kit` setup key was added. The required seven Phase 2 keys are present; starter import is deferred to Phase 4.
- No `compositionMode` was added to Feed V2. The emitted Feed V2 remains the Phase 1 contract: `contentFamily`, `layoutFamily`, `focusMode`.

## 4. Compiler / Route Behavior

`isDiscoveryLoopRecipe` is detected only when the declared recipe exists and the builder config is:

```js
builderConfig.archetype === "media_social"
recipeKey === "discovery_loop"
```

For Discovery Loop:

- `/feed` is emitted with a stack layout and one center-region `discoveryLoop` feature.
- Generic `feed` is suppressed.
- `aestheticDiscovery` is suppressed.
- `chatLobby` and `chatroomMembers` are suppressed.
- Generic boards/gathering surfaces are suppressed.
- `/messages` and `/board` are not emitted.
- `manifest.runtime.defaultSurface` resolves to `feed`.

For base `media_social`:

- No recipe manifest is emitted.
- The route still uses the base media route mode.
- `feed`, `aestheticDiscovery`, and `chatLobby` still emit.
- Chat/discovery capabilities remain true.

## 5. Manifest / Block Payload

The emitted `discoveryLoop` block carries Phase 3-ready data:

- `recipeKey: "discovery_loop"`
- `archetypeKey: "media_social"`
- `metadataPath: "metadata.discoveryLoop"`
- `projectionKey: "discoveryLoop"`
- `resourceScope: { scopeType: "verse", scopeId: null }`
- `feedV2: { contentFamily: "image_dominant", layoutFamily: "masonry", focusMode: "gallery" }`
- `defaultSurface: "feed"`
- `defaultSurfaceLabel: "Discover"`
- lane descriptors for `discover`, `featured`, `fresh`, `prompt`, `signals`, `tags`
- setup tasks from `manifest.recipe.firstRunTasks`
- endpoint hints for `/verses/feed`, `/verses/feed/item`, and resources
- command panel capability metadata
- safe copy labels including `How this loop ranks`
- planned `starterPackSlug`
- `socialEngagementChrome: true`
- `transparentRanking: true`
- future flags explicitly false:
  - `personalization: false`
  - `adaptiveSignals: false`
  - `mediaVectorFeatures: false`

Runtime behavior uses `autoFetch: false`, matching the full-bleed recipe-block pattern where the frontend block owns its own data load.

## 6. Builder Presentation

Discovery Loop now appears as a real recipe under the `Media Community` archetype in the v2 builder catalog.

Builder presentation added:

- recipe copy
- menu card metadata
- visual preview metadata
- support systems
- three variant presentations
- starter presentation

Forbidden MVP copy check:

- The new builder recipe payload was tested to avoid `For You`, `Personalized`, `Adaptive`, `Learns from you`, `AI feed`, and equivalent taste-learning copy.

`builderCatalog.cjs` was not changed. It already materializes recipes from `diversityCatalog.cjs` plus presentation copy from `builderPresentationCatalog.cjs`; the new builder catalog tests prove that path.

## 7. Tests

Tests added:

- `backend-logic/tests/discoveryLoopCatalogCompilerContract.mjs` — 99 assertions covering declaration, builder presentation, compiler route output, block payload, base `media_social` regression, unknown recipe fallback, existing recipe compile regressions, and Phase 2 negative boundaries.

Tests updated:

- `backend-logic/tests/discoveryLoopBackendWiringContract.mjs` — updated one stale Phase 1 assertion so Phase 2 catalog declaration is expected while frontend/commands/pack/worker deferrals remain asserted.

Passes:

- Discovery Loop catalog/compiler contract: 99/99
- Reader catalog/compiler contract: 66/66
- Showcase catalog/compiler contract: 63/63
- Collection Atlas catalog/compiler contract: 97/97
- Builder Catalog contract: 591/591
- Builder Catalog / Compiler consistency: 99/99
- Discovery Loop metadata contract: 241/241
- Discovery Loop backend wiring contract: 21/21
- Reader metadata contract: 59/59
- Showcase metadata contract: 106/106
- Showcase backend wiring contract: 8/8
- Collection Atlas metadata contract: 160/160
- Collection Atlas backend wiring contract: 17/17
- Showcase Work Adapter contract: 37/37
- Reader Work Adapter contract: 26/26
- Changed-file `node --check`: pass
- `npm --prefix backend-logic run check:syntax`: pass

Known environmental failure:

- `npm --prefix backend-logic test`: 7/9 passed, 2/9 failed because `backend-logic/migrations/` is absent in this checkout:
  - `scandir '/home/iamnaym0ri/projects/rora/backend-logic/migrations'`
  - `open '/home/iamnaym0ri/projects/rora/backend-logic/migrations/016_rora_rls.sql'`
- This is the same pre-existing confidence-harness failure documented in Phase 1 and is unrelated to Phase 2.

Untested areas by design:

- No live E2E.
- No frontend render proof.
- No command provider behavior.
- No setup completion runtime.
- No Resource Pack import.
- No signal/vector ranking behavior.

## 8. Regressions Checked

- Base `media_social`: preserved generic feed, `aestheticDiscovery`, chat lobby, grid route behavior, and chat/discovery capabilities.
- Reader: catalog/compiler and metadata regressions pass.
- Showcase Wall: catalog/compiler, metadata, backend wiring, and work adapter regressions pass.
- Collection Atlas: catalog/compiler, metadata, backend wiring regressions pass.
- Discovery Loop Phase 1 backend contract: metadata and wiring tests pass after updating the obsolete catalog-negative assertion.
- Command/setup/resource pack areas intentionally untouched:
  - no `DiscoveryLoopBlock`
  - no `discoveryLoop` frontend block registration
  - no `discovery_loop` command provider registration
  - no `discovery-loop-starter-kit` Resource Pack registry item
  - no Python worker changes

## 9. Deferrals

Explicitly not implemented in Phase 2:

- frontend `DiscoveryLoopBlock`
- frontend CSS
- frontend composer/detail/mosaic
- command provider
- runtime command bridge
- setup runtime completion
- starter pack registry item
- Resource Pack import
- self-verse signal foundation
- vector/media-feature foundation
- adaptive ranking
- Python worker changes
- live E2E
- design asset restoration

## 10. Risks / Follow-Ups

- Phase 3 design asset drift remains: `docs/designSpecs.html` references missing `docs/dl/*`. Phase 3 should use Option B from the brief: implement repo-native React/CSS from the design spec.
- Phase 3 must implement `DiscoveryLoopBlock` and register it in `blockPayload.js` and `SELF_VERSE_BLEED_BLOCKS`.
- Phase 3 must own `focusPostId` detail rendering for Discovery Loop and avoid falling through to generic post focus.
- Phase 3 must preserve the copy ban on `For You`, `Personalized`, `Adaptive`, `Learns from you`, and equivalent claims.
- Phase 4 must add the command provider, runtime bridge, setup completion behavior, and actual starter Resource Pack.
- Phase 4A/4B are required before any adaptive/vector/taste-learning claims or behavior.

## 11. Final Recommendation

- Phase 2 verdict: GREEN.
- Phase 3 can start.
- No blueprint correction is required for Phase 2 beyond the already-known Phase 1 corrections: the canonical Feed V2 stays three-key, and adaptive claims remain gated behind later signal/vector phases.
