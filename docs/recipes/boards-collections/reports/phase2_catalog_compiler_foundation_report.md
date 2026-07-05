# Collection Atlas Recipe Phase 2 Catalog / Compiler Foundation Report

## 0. Phase Context
- Recipe: `boards_collections.collection_atlas`
- Phase: Phase 2 - Catalog / Compiler Foundation
- Date: 2026-07-04
- Executor: Codex
- Branch / commit: `main` @ `3832c64d`
- Source docs read:
  - `AGENTS.md`
  - `docs/parking3.md`
  - `docs/blueprint.md`
  - `docs/designSpecs.html`
  - `docs/recipes/boards-collections/reports/phase0_preflight_audit.md`
  - `docs/recipes/boards-collections/reports/phase1_backend_data_contract_report.md`
  - `docs/recipes/boards-collections/reports/phase_minus1a_archetype_systems_recon.md`
  - `docs/recipes/boards-collections/reports/phase_minus1b_collection_atlas_deep_fit_audit.md`
  - `docs/recipes/reader/reports/phase2_catalog_compiler_foundation_report.md`
  - `docs/recipes/showcase-wall/reports/showcase-wall-phase2-catalog-compiler-foundation-report-2026-06-30.md`
- Files changed for Phase 2:
  - `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
  - `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
  - `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
  - `backend-logic/verseArch/templateCompiler/compiler.cjs`
  - `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
  - `backend-logic/tests/collectionAtlasCatalogCompilerContract.mjs`
  - `backend-logic/tests/collectionAtlasBackendWiringContract.mjs`
  - `rora-frontend/src/blocks/features/collectionAtlasBlock.jsx`
  - `rora-frontend/src/blocks/blockPayload.js`
  - `rora-frontend/src/Verse.jsx`
  - `rora-frontend/src/verseBuilderCatalog.js`
  - `docs/recipes/boards-collections/reports/phase2_catalog_compiler_foundation_report.md`
- Pre-existing Phase 1 / planning files already present in the worktree before Phase 2 edits:
  - `backend-logic/shareArch/shareService.js`
  - `backend-logic/verseArch/verseService.js`
  - `backend-logic/tests/collectionAtlasBackendWiringContract.mjs`
  - `backend-logic/tests/collectionAtlasMetadataContract.mjs`
  - `backend-logic/verseArch/recipes/collectionAtlasMetadata.js`
  - `docs/blueprint.md`
  - `docs/designSpecs.html`
  - `docs/parking3.md`
  - `docs/recipes/boards-collections/`
- Tests run:
  - `node --check backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
  - `node --check backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
  - `node --check backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
  - `node --check backend-logic/verseArch/templateCompiler/compiler.cjs`
  - `node --check backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
  - `node backend-logic/tests/collectionAtlasCatalogCompilerContract.mjs`
  - `node backend-logic/tests/collectionAtlasBackendWiringContract.mjs`
  - `node backend-logic/tests/collectionAtlasMetadataContract.mjs`
  - `node backend-logic/tests/builderCatalogContract.mjs`
  - `node backend-logic/tests/builderCatalogCompilerConsistency.mjs`
  - `node backend-logic/tests/builderCompilePreviewContract.mjs`
  - `node backend-logic/tests/readerMetadataContract.mjs`
  - `node backend-logic/tests/showcaseMetadataContract.mjs`
  - `node backend-logic/tests/showcaseBackendWiringContract.mjs`
  - `node backend-logic/tests/readerCatalogCompilerContract.mjs`
  - `node backend-logic/tests/showcaseCatalogCompilerContract.mjs`
  - `npm run build` from `rora-frontend`
  - `git diff --check`

## 1. Executive Verdict
- Overall status: PASS.
- Catalog status: PASS. `boards_collections.recipes.collection_atlas` is declared with required metadata, variants, starters, setup tasks, primitive binding, and builder visibility.
- Compiler status: PASS. `collection_atlas` resolves without unknown-recipe fallback, compiles `manifest.recipe.key = "collection_atlas"`, and emits `collectionAtlas` on `/board`.
- Builder visibility: PASS. Backend builder catalogs and frontend static fallback expose Collection Atlas without reopening the old boards roadmap queue.
- Runtime scaffold: PASS. `collectionAtlas` is registered, full-bleed allowlisted, and scaffolded without Phase 3 product behavior.
- Backend contract compatibility: PASS. Phase 1 metadata/guard tests pass, and the compiled manifest key activates the Phase 1 `collection_atlas` backend wiring.
- New tables/scopes: None.
- Biggest blocker: None for Phase 2.
- Recommendation: Proceed to Phase 3 - Frontend Product Surface.

## 2. Implementation Summary
Phase 2 added Collection Atlas as a first-class recipe under the existing `boards_collections` archetype. The work is intentionally catalog/compiler/runtime-scaffold only.

The diversity catalog now declares `collection_atlas` with the required metadata path, projection key, resource scope, default board surface, Feed V2 defaults, three variants, three starters, seven setup tasks, and a `collectionAtlas` primitive binding. Builder catalog and presentation layers now preserve variant starter metadata such as section presets and source library labels.

The compiler now recognizes `collection_atlas` as a specific boards recipe. It compiles `/board` to a full-bleed `collectionAtlas` block and suppresses the old generic board feed/discovery surfaces for this recipe only. Recipe-less `boards_collections` still compiles to `grungeBoard`, and unknown recipe fallback behavior remains intact.

The frontend now has a minimal `CollectionAtlasBlock` scaffold registered through `blockPayload` and allowlisted for full-bleed rendering. The scaffold displays only compiled metadata needed for Phase 2 verification and the explicit pending message for Phase 3.

## 3. Recipe Declaration
- Catalog key: `collection_atlas`
- Archetype: `boards_collections`
- Runtime block: `collectionAtlas`
- Metadata path: `metadata.collectionAtlas`
- Projection key: `collectionAtlas`
- Default surface: `/board`
- Default surface label: `Atlas`
- Resource scope: `{ scopeType: "verse", scopeId: null }`
- Social engagement chrome: disabled
- Feed V2 defaults:
  - family: `text_image`
  - layout: `masonry`
  - context: `contextual`
- Primitive binding:
  - block type: `collectionAtlas`
  - route: `/board`
  - metadata path: `metadata.collectionAtlas`
  - projection key: `collectionAtlas`
  - resource scope: verse/null
- Setup task keys:
  - `add-atlas-description`
  - `add-first-entry`
  - `create-first-section`
  - `add-first-source`
  - `pin-or-feature-entry`
  - `import-starter-kit`
  - `share-atlas`

## 4. Variants / Starters / Setup Metadata
Implemented variants:

| Variant key | Label | Section presets | Source library label |
| --- | --- | --- | --- |
| `moodboard_studio` | Moodboard Studio | Palette, Texture, Shape, Scenes, References | Studio Sources |
| `reference_library` | Reference Library | Sources, People, Places, Terms, Open Questions | Reference Library |
| `research_collection` | Research Collection | Evidence, Notes, Papers, Leads, Decisions | Research Sources |

Implemented starters mirror the three variants and compile section presets plus source library labels into the manifest, recipe state, and block data.

Setup tasks compile into recipe state metadata and block data with the required labels:

| Task key | Label |
| --- | --- |
| `add-atlas-description` | Add an atlas description |
| `add-first-entry` | Add your first entry |
| `create-first-section` | Create your first section |
| `add-first-source` | Add your first source |
| `pin-or-feature-entry` | Pin or feature an entry |
| `import-starter-kit` | Import starter materials |
| `share-atlas` | Share the atlas |

Deferred to Phase 4: setup completion state, saved import behavior, starter material import, legacy board import, and Resource Pack registry implementation.

## 5. Compiler Behavior
- `collection_atlas` now resolves as a valid recipe with no unknown-recipe warning.
- Compiled manifests keep `manifest.archetype = "boards_collections"`.
- Compiled manifests set `manifest.recipe.key = "collection_atlas"`.
- The default surface remains `board`.
- `/board` emits a single `collectionAtlas` feature for Collection Atlas.
- `/board` does not emit `grungeBoard` for Collection Atlas.
- `/board` does not emit generic recent feed or discovery rail blocks for Collection Atlas.
- `/feed` is kept as a non-generic compatibility alias that emits `collectionAtlas` only.
- Recipe-less `boards_collections` continues to compile the existing `grungeBoard` route.
- Unknown recipe fallback still warns and falls back through the existing boards behavior.

## 6. Builder / Creator Visibility
Backend builder visibility is wired through:

- `diversityCatalog.cjs`
- `builderCatalog.cjs`
- `builderPresentationCatalog.cjs`

The builder catalog exposes Collection Atlas as a selectable `boards_collections` recipe with its variants, starters, setup tasks, support system metadata, and presentation labels. The old `boards_collections` roadmap placeholder was cleared for this now-implemented recipe path.

Frontend builder fallback visibility is added to `rora-frontend/src/verseBuilderCatalog.js` so the creator surface has a conservative static definition if the API catalog is unavailable.

## 7. Runtime Scaffold / Registration
Runtime scaffold work:

- Added `rora-frontend/src/blocks/features/collectionAtlasBlock.jsx`.
- Registered `collectionAtlas` in `rora-frontend/src/blocks/blockPayload.js`.
- Added `collectionAtlas` to the full-bleed allowlist in `rora-frontend/src/Verse.jsx`.
- Added `collectionAtlas` to the Aesthetic Club block allowlist template.

Scaffold limitations are intentional:

- No feed fetching.
- No composer.
- No source cabinet.
- No command bridge.
- No focus behavior.
- No Resource Core access.
- No saved import.
- No final UI/CSS system.

The scaffold displays compiled title, variant, section presets, resource scope, feed defaults, metadata path, projection key, setup tasks, and the message `Phase 3 frontend surface pending.`

## 8. Backend Contract Compatibility
Phase 1 backend work is activated by the exact compiled recipe key:

```js
manifest.recipe.key === "collection_atlas"
```

The Phase 2 compiler emits that key for Collection Atlas manifests. The Phase 1 backend wiring contract was updated only to remove its obsolete Phase 1 guard that expected no catalog/compiler declarations yet; it still guards against Phase 3/4 work appearing early, including Resource Pack registry implementation. Phase 1 metadata and backend wiring tests pass after Phase 2.

## 9. Tests
Passed:

- `node --check backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `node --check backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
- `node --check backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
- `node --check backend-logic/verseArch/templateCompiler/compiler.cjs`
- `node --check backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
- `node backend-logic/tests/collectionAtlasCatalogCompilerContract.mjs` - 97/97 passed
- `node backend-logic/tests/collectionAtlasBackendWiringContract.mjs` - 17/17 passed
- `node backend-logic/tests/collectionAtlasMetadataContract.mjs` - 160/160 passed
- `node backend-logic/tests/builderCatalogContract.mjs` - 573/573 passed
- `node backend-logic/tests/builderCatalogCompilerConsistency.mjs` - 99/99 passed
- `node backend-logic/tests/builderCompilePreviewContract.mjs` - 56/56 passed
- `node backend-logic/tests/readerMetadataContract.mjs` - 59/59 passed
- `node backend-logic/tests/showcaseMetadataContract.mjs` - 106/106 passed
- `node backend-logic/tests/showcaseBackendWiringContract.mjs` - 8/8 passed
- `node backend-logic/tests/readerCatalogCompilerContract.mjs` - 66/66 passed
- `node backend-logic/tests/showcaseCatalogCompilerContract.mjs` - 63/63 passed
- `npm run build` from `rora-frontend` - passed, with existing CSS minify and chunk-size warnings
- `git diff --check` - passed

## 10. Acceptance Gates
1. PASS - Required docs/reports read.
2. PASS - Current repo source inspected before edits.
3. PASS - `boards_collections.recipes.collection_atlas` declared.
4. PASS - `collection_atlas` resolves without unknown-recipe warning.
5. PASS - Manifest recipe key is exactly `collection_atlas`.
6. PASS - Manifest archetype remains `boards_collections`.
7. PASS - Default surface is `board`.
8. PASS - Runtime block is `collectionAtlas`.
9. PASS - Metadata path is `metadata.collectionAtlas`.
10. PASS - Projection key is `collectionAtlas`.
11. PASS - Resource scope is `verse` / null.
12. PASS - Feed V2 is `text_image` / `masonry` / `contextual`.
13. PASS - Variants exist: `moodboard_studio`, `reference_library`, `research_collection`.
14. PASS - Variant section presets compile into manifest/block data.
15. PASS - Setup tasks compile into manifest/recipe state metadata.
16. PASS - Command panel capabilities compile and include required enabled/disabled groups.
17. PASS - `/board` emits `collectionAtlas` for `collection_atlas`.
18. PASS - `/board` does not emit `grungeBoard` for `collection_atlas`.
19. PASS - `/board` does not emit generic recent feed/discovery rail for `collection_atlas`.
20. PASS - Base recipe-less `boards_collections` still emits `grungeBoard`.
21. PASS - Unknown recipe fallback remains unchanged.
22. PASS - Existing Reader compiles.
23. PASS - Existing Showcase compiles.
24. PASS - Existing major recipes compile and baseline compiler tests pass.
25. PASS - `collectionAtlas` block scaffold exists.
26. PASS - `collectionAtlas` is registered in block payload.
27. PASS - `collectionAtlas` is full-bleed allowlisted.
28. PASS - Scaffold is minimal and does not implement Phase 3 UI.
29. PASS - No command provider added.
30. PASS - No Resource Pack registry item added.
31. PASS - No SQL/migration/table/scope/route/share-type added.
32. PASS - Phase 1 backend tests still pass.
33. PASS - Catalog/compiler tests pass.
34. PASS - Frontend build passes.
35. PASS - Phase 2 report written.
36. PASS - Phase 3 handoff included.

## 11. Known Deferrals
- Frontend product surface: Phase 3.
- `focusPostId` guard/capture: Phase 3.
- Command provider: Phase 3 or later, per command architecture.
- Setup completion state: Phase 4.
- Resource Pack registry: Phase 4.
- Source cabinet: Phase 3 UI, with Resource Core-safe access.
- Composer: Phase 3 UI.
- Saved import: Phase 4.
- Legacy board import: Phase 4 or later.
- Variant Layer: later variant/product phase.

## 12. Risks / Watch Items
| Risk | Severity | Evidence | Handling | Phase |
| --- | --- | --- | --- | --- |
| Frontend scaffold is intentionally sparse | Low | `collectionAtlasBlock.jsx` only renders compiled metadata and pending text | Replace with real product surface | Phase 3 |
| `/feed` compatibility alias may need UX review | Low | Compiler keeps `/feed` as `collectionAtlas` only for Atlas to avoid generic rails | Confirm navigation expectations in frontend work | Phase 3 |
| Starter import is metadata-only | Medium | Starter labels and section presets compile, but no Resource Pack registry item was added | Implement Resource Pack registry and saved import path only when scheduled | Phase 4 |
| Command panel metadata is declarative only | Low | Capabilities compile, but no command provider was added | Add command bridge after UI surface exists | Phase 3+ |
| Existing frontend build warnings remain | Low | Build passed with CSS minify and chunk-size warnings unrelated to Phase 2 scaffold | Track separately if they become release blockers | Separate cleanup |

## 13. Phase 3 Handoff Packet
Recommended next phase:

Phase 3 - Frontend Product Surface

Executor:

Claude Code

Scope:

- Replace the minimal `CollectionAtlasBlock` scaffold with the real atlas surface.
- Add a frontend adapter such as `collectionAtlasEntry.js`.
- Build atlas home, section map, worktable/grid, entry cards, keystone/featured area, pinned lane, Entry Ledger/detail, composer, source cabinet, setup strip, empty/loading/error states, owner/member/visitor states, and mobile layout.
- Read entries using `item.collectionAtlas`, `item.metadata?.collectionAtlas`, and safe generic fallbacks.
- Use Resource Core safely with IDs only and explicit access checks.
- Add `focusPostId` frontend guard/capture for `collection_atlas`.
- Keep Phase 3 out of new backend tables, scopes, routes, and share types.
- Run frontend adapter tests plus the frontend build.
