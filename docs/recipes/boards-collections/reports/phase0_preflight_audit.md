# Collection Atlas Recipe Phase 0 Preflight Audit

## 0. Phase Context Packet
- Recipe: `boards_collections.collection_atlas`
- Current phase: Phase 0 - Preflight Audit
- Source docs read:
  - `docs/parking3.md`
  - `docs/recipes/boards-collections/collection-atlas/blueprint.md` - missing in repo
  - `docs/recipes/boards-collections/collection-atlas/designSpecs.html` - missing in repo
  - `docs/recipes/boards-collections/reports/phase_minus1a_archetype_systems_recon.md`
  - `docs/recipes/boards-collections/reports/phase_minus1b_collection_atlas_deep_fit_audit.md`
  - `docs/blueprint.md` - present, but it is Showcase Wall, not Collection Atlas
  - `docs/designSpecs.html` - present, but it is Showcase Wall, not Collection Atlas
  - Showcase precedent reports under `docs/recipes/showcase-wall/reports/`
  - Reader precedent reports under `docs/recipes/reader/reports/`
- Repo branch / commit: `main` / `3832c64d3722663766c0de0ea5cdecc1fe4047f2`
- Date: 2026-07-03
- Executor: Codex
- Permitted writes: only `docs/recipes/boards-collections/reports/phase0_preflight_audit.md`
- Implementation writes made: this report only

## 1. Executive Verdict
- Overall readiness: PARTIAL / PHASE-1-READY. Backend Phase 1 can proceed using the Phase -1B contract and current Reader/Showcase backend patterns. The full 7-phase build is not fully green because the required Collection Atlas blueprint and design spec files are absent from the repo.
- Biggest blocker: the authoritative Collection Atlas blueprint and `designSpecs.html` are missing. The root `docs/blueprint.md` and `docs/designSpecs.html` are Showcase Wall docs and must not be treated as Collection Atlas source of truth.
- Recommended Phase 1: Backend / Data Contract for `metadata.collectionAtlas`, feed projection, same-verse resource validation, and verse-post share enrichment.
- Recommended Phase 1 executor: Claude Code.
- Migration / SQL needed: none expected for MVP. Current create/update wrappers already pass `p_metadata` to existing RPCs.
- New tables/scopes needed: none. Use post-backed entries in `rora_posts` plus Resource Core `verse.library`.
- Key repo drift from recon: no source commit drift from Phase -1A/-1B (`3832c64d` matches). Input-path drift exists: the recipe-specific blueprint/design files are missing, `docs/recipes/reader_archive` is absent, and root blueprint/design files are Showcase Wall only.
- Final recommendation: proceed to Phase 1 only if it stays backend/data-contract scoped. Do not begin frontend visual work until a real Collection Atlas design spec is restored or supplied.

## 2. What Collection Atlas Is
Collection Atlas is a `boards_collections` recipe with intended key `collection_atlas`.
It is not the legacy `verse_boards` board system.
It is not the existing `grungeBoard` visual feature.
It should store Atlas entries as existing `rora_posts` rows.
Entry-specific fields should live under `metadata.collectionAtlas`.
The top-level feed projection key should be `collectionAtlas`.
Attached sources/materials should be Resource Core resources in `verse.library`.
Resource references should be stored as IDs only.
The runtime route should be `/board`, but recipe-specific `/board` should emit `collectionAtlas`, not `grungeBoard`.
Entry share should reuse `verse-post` links with `focusPostId`.
Whole-atlas share does not need a new backend share type for MVP.
Legacy board sharing with `?board=` should remain legacy-only.
The MVP variants are expected to be `moodboard_studio`, `reference_library`, and `research_collection`.
The MVP should preserve future seams for stronger variant/permission behavior without implementing that future layer now.

## 3. Current boards_collections Catalog Truth
- `boards_collections` exists in `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:390-429`.
- Current archetype defaults:
  - `label: "Boards / Collections"`
  - `defaultSurface: "board"`
  - `defaultStyleProfile: "gallery"`
  - `defaultTone: "archival"`
  - `defaultLayoutPreset: "three_region"`
  - `defaultFeedFamily: "image_dominant"`
  - `defaultFeedSort: "latest"`
  - default features include `boards: true`, `discovery_rail: true`, `chat_room: false`, `gathering: false`
- Current route modes:
  - `feedRouteMode: "boards_preview"`
  - `boardRouteMode: "immersive"`
- Current region policy for `boards_collections` is `three_region` with left `navigation`, center `board-canvas`, and right `collection-meta`; accepted block roles include `board`, `identity`, `navigation`, and `feed`.
- `collection_atlas` does not exist in the current catalog/compiler/frontend source. Searches for `collection_atlas` and `collectionAtlas` found only planning docs and Phase -1 reports.
- Builder presentation copy exists for the base archetype as "Collection Verse" in `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:130-173`.
- Roadmap copy mentions boards/collections work in `builderPresentationCatalog.cjs:2169-2173` and `2189-2193`, but this is not compiler behavior.
- The frontend static fallback includes `boards_collections` in `rora-frontend/src/verseBuilderCatalog.js:72-91`, with `defaultSurface: "board"` and archive/board-heavy capability copy.
- Unknown recipe behavior:
  - `backend-logic/verseArch/templateCompiler/compiler.cjs:83-93` warns and falls back to base archetype behavior if a recipe key is unknown.
  - `compiler.cjs:101-102` currently has only `isReaderRecipe` and `isShowcaseRecipe`.
  - `diversityCatalog.cjs:1573-1640` resolves recipes only from declared recipe definitions.
- Current `/board` behavior:
  - Generic gallery route emits `grungeBoard` in `compiler.cjs:2240-2262`.
  - `boards_preview` route emits a center `grungeBoard` titled `Collections` and a secondary recent-posts feed in `compiler.cjs:2265-2305`.
  - `buildBoardRoute` clones `grungeBoard` for immersive board routes in `compiler.cjs:2772-2827`.
- Required Phase 2 insertion points:
  - `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`: declare `boards_collections.recipes.collection_atlas`, variants, starters, setup tasks, and route/block metadata.
  - `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`: add Collection Atlas recipe presentation copy.
  - `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`: verify injected recipe options from `listRecipeCompilerOptions`.
  - `backend-logic/verseArch/templateCompiler/compiler.cjs`: add `isCollectionAtlasRecipe` and emit `collectionAtlas` only for `collection_atlas`; preserve `grungeBoard` for base boards routes.
  - `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`: add `collectionAtlas` feature schema and allowed block role if needed.
  - `rora-frontend/src/verseBuilderCatalog.js`: add frontend fallback recipe metadata.
- Required Phase 2 tests:
  - Add `backend-logic/tests/collectionAtlasCatalogCompilerContract.mjs`.
  - Assert recipe definition, variants, starters, setup tasks, route shape, `/board` feature type, base `boards_collections` fallback, and unknown-recipe fallback behavior.

## 4. Current Legacy Board / grungeBoard Truth
- Backend legacy boards still exist through `backend-logic/verseArch/verseController.js:375-395`:
  - post saves
  - user saved posts
  - board list/detail/create/update/delete
  - add/remove board items
- Legacy board schemas are post-only and minimal:
  - `backend-logic/verseArch/schemas/createBoardSchema.js:3-10` accepts `verseType`, `name`, `description`, `isPrivate`.
  - `backend-logic/verseArch/schemas/addPostToBoardSchema.js:3-8` accepts `verseType` and numeric `postId`.
- Model storage is `verse_boards` and `verse_board_items`:
  - `backend-logic/verseArch/verseModel.js:2409-2488` reads board detail by `verse_type`, privacy, and owner.
  - `verseModel.js:2494-2571` creates boards under `verse_type` and `subaccount_id`.
  - `verseModel.js:2573-2634` updates boards.
  - `verseModel.js:2636-2650` deletes boards.
  - `verseModel.js:2656-2717` validates added posts by matching `verse_type`, not by recipe instance.
- The service layer adds a self-verse instance guard when adding posts in `backend-logic/verseArch/verseService.js:14218-14318`, but the storage model remains `verse_type` / subaccount centered.
- Privacy/owner risk:
  - `verseService.js:13934-14030` checks `board?.subAccId ?? board?.subaccount_id ?? board?.subAccountId`, while `verseModel.js:2409-2488` returns `ownerSubAccId`. This may skip the intended owner profile privacy lookup in some detail flows. Collection Atlas should avoid inheriting this legacy surface.
- `?board=` belongs to legacy board share:
  - `backend-logic/shareArch/shareService.js:224-272` builds board destinations with `queryKey: "board"`.
  - `rora-frontend/src/pages/ShareLandingPage.jsx:55-74` resolves board links with `?board=`.
- `grungeBoard` is not a real Collection Atlas UI:
  - `backend-logic/verseArch/templateCompiler/compiler.cjs:453-463` defines the `grungeBoard` feature with `data.verseType`.
  - `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs:330-333` exposes only `ui.title` as configurable and locks `data.verseType`.
  - `rora-frontend/src/blocks/features/grunge/grungeBoardBlock.jsx:1-134` renders static/demo-style pins when no `data.pins` are supplied.
  - `rora-frontend/src/blocks/blockPayload.js:65,157` imports/registers `grungeBoard`.
  - `rora-frontend/src/verseNav.jsx:2061-2067` handles `OPEN_GRUNGE_BOARD`.
- Phase 0 recommendation: do not use `verse_boards` as canonical Collection Atlas storage, and do not use `grungeBoard` as Collection Atlas UI. Preserve both for base `boards_collections`, compatibility, legacy board share, and possible future import only.

## 5. Backend Metadata / Create / Update Audit
- Reader and Showcase backend helpers are the correct precedent:
  - `backend-logic/verseArch/recipes/readerMetadata.js`
  - `backend-logic/verseArch/recipes/showcaseMetadata.js`
- Both helpers keep recipe logic in pure modules with injected resource lookup for the DB-touching validation path.
- Reader helper patterns:
  - constants/field keys and limits in `readerMetadata.js:22-49`
  - normalization in `readerMetadata.js:125-197`
  - merge in `readerMetadata.js:203-209`
  - same-verse resource validation in `readerMetadata.js:224-273`
  - manifest/recipe guards in `readerMetadata.js:275-289`
  - safe projection in `readerMetadata.js:297-312`
  - share fields and Feed V2 constants in `readerMetadata.js:320-335`
- Showcase helper patterns:
  - limits in `showcaseMetadata.js:62-74`
  - allowed field keys in `showcaseMetadata.js:79-96`
  - normalization in `showcaseMetadata.js:174-231`
  - merge in `showcaseMetadata.js:238-244`
  - same-verse resource validation in `showcaseMetadata.js:259-308`
  - manifest/recipe guards in `showcaseMetadata.js:310-323`
  - safe projection in `showcaseMetadata.js:333-354`
  - share fields and Feed V2 constants in `showcaseMetadata.js:363-386`
- `backend-logic/verseArch/verseService.js:31-45` imports Reader/Showcase helpers today. This is the Collection Atlas import insertion point.
- Feed V2 accepted sets live in `verseService.js:3924-3931`, aliases in `3973-3983`, and field picking in `3992-4020`. `text_image`, `masonry`, and `contextual` are already supported by the existing Feed V2 sets.
- Current recipe guards exist only for Reader and Showcase:
  - Reader context: `verseService.js:4030-4038`
  - Reader feed/item enrichment: `verseService.js:4046-4092`
  - Showcase context: `verseService.js:4103-4111`
  - Showcase feed/item enrichment: `verseService.js:4123-4148`
- Feed list enrichment currently handles only Reader/Showcase:
  - `verseService.js:10270-10281`
- Feed item patching currently handles only Reader/Showcase:
  - `verseService.js:11552-11585`
- Create path:
  - `verseService.js:11999-12137` parses `meta`, accepts `meta.reader` only under `isReaderVerseContext`, accepts `meta.showcase` only under `isShowcaseVerseContext`, and persists metadata with only aesthetic keys plus `reader` / `showcase`.
  - `meta.collectionAtlas` would be ignored and dropped today.
  - The content requirement bypass is only `readerMeta`; `collectionAtlasMeta` must be added if Atlas entries may be title/source/note-first.
  - Feed V2 forcing currently spreads `READER_FEED_V2` and `SHOWCASE_FEED_V2`; add `COLLECTION_ATLAS_FEED_V2`.
- Update path:
  - `verseService.js:12164-12320` merges/preserves Reader and Showcase metadata only.
  - The default update branch rebuilds aesthetic-only metadata and would drop any future `metadata.collectionAtlas` unless Atlas is explicitly handled.
- Shared RPC wrappers:
  - `backend-logic/shared/sharedModels.js:276-309` passes `p_metadata` on create.
  - `sharedModels.js:336-367` passes `p_metadata` on update.
  - No SQL/RPC change is expected for Phase 1.
- Exact Phase 1 backend insertion points:
  - Add `backend-logic/verseArch/recipes/collectionAtlasMetadata.js`.
  - Import helper symbols in `backend-logic/verseArch/verseService.js` near existing Reader/Showcase helper imports.
  - Add `isCollectionAtlasVerseContext` near `isReaderVerseContext` and `isShowcaseVerseContext`.
  - Add `enrichCollectionAtlasFeedItemsMetadata` near Reader/Showcase enrichers.
  - Patch `createAestheticPost` after Reader/Showcase metadata handling and before persisted metadata assembly.
  - Patch `updateAestheticPost` to merge/preserve `metadata.collectionAtlas`.
  - Patch feed list and feed item branches to include Collection Atlas projection and visibility.
  - Import/use `buildCollectionAtlasShareFields` in `backend-logic/shareArch/shareService.js`.
- Exact Phase 1 tests:
  - Add `backend-logic/tests/collectionAtlasMetadataContract.mjs`.
  - Add `backend-logic/tests/collectionAtlasBackendWiringContract.mjs`.
  - Include a source-level assertion that non-Collection create/update/share/feed behavior remains guarded.

## 6. Metadata Contract Audit
- Intended stored shape is safe and does not conflict with existing metadata slices:

```js
metadata.collectionAtlas = {
  kind: "entry",
  title,
  note,
  sectionKey,
  sectionLabel,
  tags,
  sourceType,
  sourceLabel,
  sourceUrl,
  credit,
  capturedAt,
  featured,
  pinned,
  sortIndex,
  resourceIds,
  coverResourceId
}
```

- Final recommended helper export list:
  - `normalizeCollectionAtlasMetadata`
  - `mergeCollectionAtlasMetadata`
  - `resolveCollectionAtlasResourceIds`
  - `projectCollectionAtlasMetadata`
  - `buildCollectionAtlasShareFields`
  - `isCollectionAtlasManifest`
  - `isCollectionAtlasRecipeInstance`
  - `COLLECTION_ATLAS_FEED_V2`
  - `COLLECTION_ATLAS_METADATA_LIMITS`
  - `COLLECTION_ATLAS_ALLOWED_SOURCE_TYPES`
- Optional but useful test exports:
  - `COLLECTION_ATLAS_RECIPE_KEY`
  - `COLLECTION_ATLAS_ARCHETYPE_KEY`
  - `COLLECTION_ATLAS_FIELD_KEYS`
- Recommended Feed V2 constant:

```js
{
  contentFamily: "text_image",
  layoutFamily: "masonry",
  focusMode: "contextual"
}
```

- Recommended allowed source types:
  - `note`
  - `link`
  - `text`
  - `image`
  - `file`
  - `pdf`
  - `resource`
  - `saved`
  - `reference`
  - `other`
- Recommended limits:
  - `title`: 200 chars, required on create
  - `note`: 1200 chars
  - `sectionKey`: 80 chars
  - `sectionLabel`: 120 chars
  - `tags`: max 16, each max 40 chars, unique after normalization
  - `sourceLabel`: 160 chars
  - `sourceUrl`: 2000 chars, only `http:` / `https:` accepted
  - `credit`: 160 chars
  - `resourceIds`: max 50 unique IDs
  - `coverResourceId`: one same-verse resource ID
- Validation decisions:
  - Missing `title` on create should return 400.
  - Update should inherit existing title when a partial update omits it.
  - Invalid `sourceUrl` should return 400 instead of silently storing unsafe URL schemes.
  - Unknown `sourceType` should normalize to `other`.
  - Resource lookup errors should fail closed and drop the requested resource IDs, matching Reader/Showcase.
  - Projection must include IDs and display-safe metadata only; never URLs, storage paths, signed URLs, buckets, or private resource bodies.
- Phase 1 invalid cases to test:
  - missing title on create
  - invalid URL scheme
  - unknown source type
  - duplicate tags
  - over-limit note/title/source fields
  - cross-verse resource IDs dropped
  - malformed resource ID batch fails closed
  - update merge preserves existing fields and unrelated metadata keys
  - non-Collection recipe ignores `meta.collectionAtlas`
  - share field builder returns null for non-Atlas metadata
- Contract verdict: safe for MVP if guarded by server manifest and kept post-backed. It does not require new tables or new resource scopes.

## 7. Resource Core / Library Audit
- Resource Core supports `verse.library` through `scope_type: "verse"` with `scope_id: null`.
  - Backend schemas define scope types in `backend-logic/verseArch/resources/verseResourceSchemas.js:17-32`.
  - Placement resolver maps `verse.library` to `{ scopeType: "verse", scopeId: null }` in `backend-logic/verseArch/resourcePacks/resourcePackPlacementResolver.js:82-84`.
  - `library_only` pack placement forces `verse.library` in `resourcePackPlacementResolver.js:167-182`.
- Resource types:
  - `backend-logic/verseArch/resources/resourceTypeRegistry.js:11` includes `link`, `text`, `file`, `image`, and `pdf`.
- Visibility levels:
  - `verseResourceSchemas.js:14-15` and `resourceTypeRegistry.js:13` support `owner_only`, `members`, and `public`.
- Access/signed URL flow:
  - `backend-logic/verseArch/resources/verseResourceService.js:1-14` documents the current R6 storage stance: public files use permanent public URL; members/owner-only files use private storage and short-lived signed URLs only after permission checks.
  - `verseResourceService.js:333-408` runs `canViewResource` before returning access and mints signed URLs only through the access route.
- Resource reads/writes are verse-scoped:
  - `backend-logic/verseArch/resources/verseResourceModel.js:1-7`.
  - `verseResourceModel.js:282-305` lists resources for a verse and supports `resourceIds`.
  - `verseResourceModel.js:401-409` treats `scope_type: "verse"` as null `scope_id`.
- Permission logic is centralized:
  - `backend-logic/verseArch/resources/verseResourcePermissions.js:1-15` pure evaluator
  - manager gates in `67-82`
  - effective access in `88-149`
  - visibility filter in `155-175`
- Frontend API supports the same model:
  - `rora-frontend/src/api/verseResourcesCore.js:1-15` defines supported resource types/scopes.
  - `verseResourcesCore.js:26-35` documents public/private storage copy.
  - `verseResourcesCore.js:206-213` exposes `getResourceAccess`.
- Reader/Showcase precedent avoids leaks:
  - `rora-frontend/src/blocks/features/reader/ReaderReferenceShelf.jsx:1-9` renders title/type/visibility only.
  - `rora-frontend/src/blocks/features/showcase/ShowcaseMaterialsShelf.jsx:1-15` uses `scope_type=verse` and no `scope_id`.
  - `ShowcaseMaterialsShelf.jsx:56-69` opens resources through a callback instead of embedding signed URLs.
  - `rora-frontend/src/blocks/features/showcaseWallBlock.jsx:392-410` opens link/text locally and file/pdf/image via `getResourceAccess`.
- Starter pack insertion point:
  - `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js:313-374` has Reader starter kit precedent.
  - `resourcePackRegistry.js:376-474` has Showcase starter kit precedent.
  - Phase 4 should add `collection-atlas-starter-kit` using `verse.library` only.
- Resource test needs:
  - Update `backend-logic/tests/resourcePacksContract.mjs` in Phase 4.
  - Later browser/live tests must prove no visitor leak of owner-only/member-only resource titles, bodies, storage keys, or signed URLs.
- Recommendation: use `verse.library` only, store resource IDs only, and do not add `collection`, `atlas`, or `board` Resource Core scopes for MVP.

## 8. Share / Focus Audit
- Share types currently include `POST`, `VERSE_POST`, `BOARD`, `PROFILE`, and `TRACKER` in `backend-logic/shareArch/shareTypes.js:9-15`.
- Existing destination model:
  - `backend-logic/shareArch/shareService.js:183-221` documents verse-post destination as `/verse/<slug>/<defaultSurface>?focusPostId=<id>` and board destination as `/verse/<slug>?board=<id>`.
  - `shareService.js:224-272` builds those destinations.
- Shareability:
  - `shareService.js:335-345` allows verse-post share only for public posts.
  - `shareService.js:348-357` blocks private boards.
- Current recipe share enrichment:
  - `shareService.js:17-18` imports Reader/Showcase share helpers only.
  - `shareService.js:456-488` builds verse-post payload and enriches Reader/Showcase only.
  - `shareService.js:547-626` builds board payloads from legacy board rows.
  - `backend-logic/shareArch/shareModel.js:85-139` reads legacy board rows and public-safe post columns.
- Public landing:
  - `rora-frontend/src/pages/ShareLandingPage.jsx:10` treats `post`, `verse-post`, and `board` as auth-gated share types.
  - `ShareLandingPage.jsx:55-74` resolves verse-post focus and board query params.
  - `ShareLandingPage.jsx:126-134` renders generic "shared board" / "shared post" copy.
- Focus behavior:
  - `rora-frontend/src/verseNav.jsx:4938-4976` has a global `focusPostId` effect.
  - That effect currently skips generic focus for `reader` and `showcase_wall`, but not `collection_atlas`.
  - Showcase Phase 5 proved two important patterns:
    - add full-surface recipes to the generic focus guard
    - capture `focusPostId` at block mount before runtime route cleanup can strip query params
  - `rora-frontend/src/blocks/features/showcaseWallBlock.jsx:207-220` captures initial `focusPostId`.
  - `showcaseWallBlock.jsx:525-540` opens the Work View and clears the param.
- Phase 1 insertion:
  - Add `buildCollectionAtlasShareFields` and import it in `shareService.js`.
  - Enrich public verse-post shares with Atlas title/note/source fields.
- Phase 3 insertion:
  - Add `collection_atlas` to the `verseNav.jsx` focus guard.
  - `CollectionAtlasBlock` must capture `focusPostId` on mount and open entry detail itself.
- Whole-atlas share:
  - no new share type needed for MVP; copy/share the atlas route.
- `?board=` conflict:
  - `?board=` is legacy board share and should not be used for Collection Atlas entry focus.

## 9. Frontend Runtime / Registration Audit
- No `collectionAtlas` block exists today.
- Full-bleed block registration:
  - `rora-frontend/src/pages/Verse.jsx:38-47` has `SELF_VERSE_BLEED_BLOCKS` with `hybridClubLounge`, `readerArchive`, and `showcaseWall`.
  - Phase 3 should add `collectionAtlas` there after Phase 2 compiler emits it.
- Block payload registration:
  - `rora-frontend/src/blocks/blockPayload.js:49-53` imports Reader/Showcase feature blocks only.
  - `blockPayload.js:141-145` registers `readerArchive` and `showcaseWall`.
  - `blockPayload.js:157` still registers `grungeBoard`.
  - Phase 3 should import/register `collectionAtlas`.
- Runtime action precedent:
  - `rora-frontend/src/verseNav.jsx:3200-3232` bridges Reader/Showcase runtime actions.
  - Collection Atlas should use the same custom event pattern later, for example `COLLECTION_ATLAS_RUNTIME_ACTION` -> `rora:collection-atlas-action`.
- Adapter precedent:
  - `rora-frontend/src/blocks/features/reader/readerWork.js:1-12` and `46-52` prefer top-level projection, then raw metadata, then generic fields.
  - `rora-frontend/src/blocks/features/showcase/showcaseWork.js:1-21` and `49-60` follow the same adapter pattern and keep resource IDs as IDs.
- Feed/resource fetch precedent:
  - `rora-frontend/src/blocks/features/readerArchiveBlock.jsx:98-130` fetches `/verses/feed` and `scope_type: "verse"` resources.
  - `rora-frontend/src/blocks/features/showcaseWallBlock.jsx:225-244` fetches `/verses/feed`.
  - `showcaseWallBlock.jsx:246-261` fetches Resource Core `listResources(verseId, { scope_type: "verse" })`.
- Future Phase 3 files:
  - `rora-frontend/src/blocks/features/collectionAtlasBlock.jsx`
  - `rora-frontend/src/blocks/features/collection-atlas/collectionAtlasEntry.js`
  - `rora-frontend/src/blocks/features/collection-atlas/AtlasComposer.jsx`
  - `rora-frontend/src/blocks/features/collection-atlas/AtlasEntryLedger.jsx`
  - `rora-frontend/src/blocks/features/collection-atlas/AtlasSourceCabinet.jsx`
  - `rora-frontend/src/verse-collection-atlas.css`
- Design spec fit:
  - Required path `docs/recipes/boards-collections/collection-atlas/designSpecs.html` is missing.
  - Root `docs/designSpecs.html` is titled "Showcase Wall - gallery_showcase.showcase_wall - Design Spec" and uses Showcase `.sw-*` class concepts. It is not Collection Atlas authority.
  - Phase -1B describes desired Atlas concepts: atlas home, section map, source cabinet/library, ledger/detail, composer, setup, and mobile controls. These are enough for planning, but not enough to certify visual fidelity.
- Phase 3 should avoid copying Showcase visual language directly. It should reuse architecture patterns only: adapter, full-bleed runtime, feed/resource fetching, setup strip persistence, safe resource access, focus handling, and role gating.
- Later test/build commands:
  - backend adapter/source contract tests for the frontend adapter
  - `npm run build` from `rora-frontend`
  - targeted Playwright visual tests once a real design spec or mock is available

## 10. Commands / Setup / Recipe State Audit
- No Collection Atlas command provider exists today.
- Current provider registry:
  - `rora-frontend/src/commands/providers/recipeProviderRegistry.js:15-19` imports existing recipe providers.
  - `recipeProviderRegistry.js:23-29` maps `channel_hub`, `hearth`, `open_hours`, `reader`, and `showcase_wall`.
  - `recipeProviderRegistry.js:34-40` maps recipe labels; no `collection_atlas`.
- Reader/Showcase command precedent:
  - `rora-frontend/src/commands/providers/readerCommands.js:1-24` bridges through `READER_RUNTIME_ACTION` / `rora:reader-action`.
  - `rora-frontend/src/commands/providers/showcaseCommands.js:1-33` bridges through `SHOWCASE_RUNTIME_ACTION`.
  - `showcaseCommands.js:40-142` defines concrete command list and role gates.
- Command registry:
  - `rora-frontend/src/commands/commandRegistry.js:99-137` builds recipe context with `recipeKey`, `recipeLabel`, capabilities, and `recipeState`.
  - `commandRegistry.js:140-160` includes provider order; recipe provider is skipped if unknown; resource commands are available for self-verse/recipe contexts.
- Resource commands already cover source-library operations:
  - `rora-frontend/src/commands/providers/resourceCommands.js:41-168` exposes resource library, link, text, upload, and pack import commands with role gating.
  - Collection Atlas should not duplicate these. Its provider should route to Atlas-specific surfaces and reuse Resource commands for actual source creation.
- Setup persistence:
  - `rora-frontend/src/commands/providers/runtimeCommands.js:12-38` exposes setup pending commands from `recipeState.setup_tasks`.
  - `rora-frontend/src/verseNav.jsx:3126-3135` handles `COMPLETE_SETUP_TASK`.
  - `backend-logic/verseArch/verseService.js:16800-16850` persists setup completion and owner-gates it.
  - `verseService.js:17209-17330` returns `recipeState` with setup tasks and recipe instance state.
- Phase 4 insertion points:
  - Add `rora-frontend/src/commands/providers/collectionAtlasCommands.js`.
  - Register it in `rora-frontend/src/commands/providers/recipeProviderRegistry.js`.
  - Add runtime bridge in `rora-frontend/src/verseNav.jsx`.
  - Add starter pack in `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js`.
  - Update `backend-logic/tests/resourcePacksContract.mjs`.
  - Add `backend-logic/tests/collectionAtlasCommandsContract.mjs`.
- Expected commands:
  - `collection-atlas:new-entry`
  - `collection-atlas:open-atlas`
  - `collection-atlas:open-sections`
  - `collection-atlas:open-sources`
  - `collection-atlas:add-source`
  - `collection-atlas:manage-sections`
  - `collection-atlas:share-atlas`
  - `collection-atlas:view-setup`
- Recommended role gates:
  - owner/manager: new entry, manage sections, setup
  - moderator/member with resource permissions: add source
  - all viewers: open atlas, open public entry, share atlas
  - source cabinet visibility must still be Resource Core driven

## 11. Saved Content / Import Audit
- Saved content is still user-global/private:
  - `backend-logic/roraArch/services/savedContentService.js:1-7` saves Main-native and verse-origin content with display snapshots.
  - `savedContentService.js:28-78` stores rows by `user_id`, `content_id`, and `content_type`, including `source_verse_key`, `source_subaccount_id`, title/media snapshots, author, and `nav_target`.
  - `savedContentService.js:85-113` returns current user's saved content.
  - `savedContentService.js:154-174` exposes profile-visible saved content only after caller privacy checks.
  - `savedContentService.js:197-210` maps saved rows to client payloads.
  - `backend-logic/roraArch/mainController.js:877-879` exposes saved toggle/list/check endpoints.
  - `backend-logic/roraArch/services/contentDeliveryService.js:249-288` builds self-verse `navTarget` metadata.
  - `rora-frontend/src/main/contracts/contentPacket.js:102-113` defines frontend save payload fields.
- Saved import can be deferred safely because the Collection Atlas MVP can create entries directly as posts with `metadata.collectionAtlas`.
- Future saved import should be a conversion flow:
  - read the saved snapshot
  - re-check source availability/visibility at conversion time
  - create a new Atlas entry under the current verse
  - copy only safe snapshot fields into metadata
  - attach Resource Core resources explicitly if allowed
- Privacy risks if imported blindly:
  - stale snapshots may refer to deleted or now-private content
  - media snapshots may contain display URLs not appropriate as Atlas source data
  - `navTarget` can point to content the current Atlas audience cannot view
- Phase 0 recommendation: defer saved import from MVP and do not treat saved content as live Atlas storage.

## 12. Variant / Permission Layer Awareness
- Variants currently live in `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`.
- Existing examples:
  - Hearth variants in `diversityCatalog.cjs:88-119`
  - Channel Hub variants from `diversityCatalog.cjs:501`
  - Reader variants in `diversityCatalog.cjs:786-817`
  - Showcase variants in `diversityCatalog.cjs:1030-1064`
- Recipe listing exposes variant/mode/starter metadata through `diversityCatalog.cjs:1465-1510`.
- Recipe selection validates recipe/variant/mode/starter through `diversityCatalog.cjs:1573-1640` and compiler logic in `backend-logic/verseArch/templateCompiler/compiler.cjs:103-180`.
- Variants can currently define presentation defaults, copy, topic/material labels, starter metadata, and `visibilityPosture` hints.
- `visibilityPosture` is exposed in compile/builder metadata, but it is not a complete permission model:
  - `backend-logic/verseArch/verseService.js:14660-14667` includes `visibilityPosture` in preview summary.
  - `verseService.js:14823-14828` and `14868-14872` still create verse privacy from builder config privacy or default `invite_only`, not from a full variant permission policy.
- Recipe identity after publish is guarded:
  - `verseService.js:15527-15545` blocks changing variant/starter/archetype/recipe after publish.
  - `backend-logic/verseArch/services/recipeInstanceService.js:93-123` extracts recipe identity.
  - `recipeInstanceService.js:472-523` persists recipe instance and audit events.
- Collection Atlas MVP can proceed without the future Variant Layer. It should avoid hardcoding permissions or section semantics that would block future variant-level permission modes.
- Recommended future seam: keep variant-specific labels/sections/starter resource packs declarative in catalog/compiler metadata, while backend access remains role/runtime/resource/post visibility driven for MVP.

## 13. Exact Phase 1 Scope Recommendation
Claude Code should implement only Backend / Data Contract work:

1. Add `backend-logic/verseArch/recipes/collectionAtlasMetadata.js`.
2. Export:
   - `normalizeCollectionAtlasMetadata`
   - `mergeCollectionAtlasMetadata`
   - `resolveCollectionAtlasResourceIds`
   - `projectCollectionAtlasMetadata`
   - `buildCollectionAtlasShareFields`
   - `isCollectionAtlasManifest`
   - `isCollectionAtlasRecipeInstance`
   - `COLLECTION_ATLAS_FEED_V2`
   - `COLLECTION_ATLAS_METADATA_LIMITS`
   - `COLLECTION_ATLAS_ALLOWED_SOURCE_TYPES`
3. Edit `backend-logic/verseArch/verseService.js`.
4. Import Collection Atlas helper symbols beside Reader/Showcase helper imports.
5. Add `isCollectionAtlasVerseContext`.
6. Add `enrichCollectionAtlasFeedItemsMetadata`.
7. Wire `createAestheticPost` to accept `meta.collectionAtlas` only behind the server-side manifest guard.
8. In create, normalize/validate `collectionAtlas`, validate same-verse `resourceIds` and `coverResourceId`, persist it under `metadata.collectionAtlas`, and force `COLLECTION_ATLAS_FEED_V2`.
9. In create, allow a Collection Atlas entry without generic caption/media only when valid `collectionAtlasMeta` exists.
10. Wire `updateAestheticPost` to merge partial Atlas metadata with existing metadata and preserve unrelated metadata keys.
11. Add feed list projection to include raw `metadata`, sanitized top-level `collectionAtlas`, and `visibility` for Collection Atlas verses.
12. Add feed item projection for the same safe fields.
13. Edit `backend-logic/shareArch/shareService.js`.
14. Import and call `buildCollectionAtlasShareFields` when building public `verse-post` payloads.
15. Add `backend-logic/tests/collectionAtlasMetadataContract.mjs`.
16. Add `backend-logic/tests/collectionAtlasBackendWiringContract.mjs`.
17. Prove non-Collection recipes are unchanged.
18. Do not edit catalog/compiler/frontend/commands in Phase 1.
19. Do not add tables, migrations, SQL, RPCs, resource scopes, or routes unless implementation discovers a current-source blocker not found in Phase 0.

## 14. Phase 1 Acceptance Gates
1. `collectionAtlasMetadata.js` exists and is DB-free except for injected same-verse resource lookup.
2. `normalizeCollectionAtlasMetadata` accepts the final metadata shape and strips unknown keys.
3. Missing title on create returns 400.
4. Update without title inherits the existing title.
5. Invalid `sourceUrl` returns 400.
6. Unknown `sourceType` normalizes to `other`.
7. Tags are normalized, deduped, capped, and length-limited.
8. Same-verse `resourceIds` are kept.
9. Cross-verse/missing/malformed resource IDs are dropped or fail closed.
10. `coverResourceId` is same-verse validated.
11. Projection returns only safe Atlas fields and resource IDs.
12. Projection never returns signed URLs, storage keys, bucket names, or private resource bodies.
13. `createAestheticPost` persists `metadata.collectionAtlas` for `collection_atlas` only.
14. `createAestheticPost` ignores or rejects `meta.collectionAtlas` for non-Collection recipes without changing behavior.
15. `createAestheticPost` forces `text_image` / `masonry` / `contextual`.
16. Atlas title/source/note-first entries can be created without generic caption/media if that is the contract.
17. `updateAestheticPost` merge-preserves `metadata.collectionAtlas`.
18. `updateAestheticPost` preserves unrelated metadata keys.
19. Feed list returns top-level `collectionAtlas`, raw `metadata`, and `visibility` for Atlas verses.
20. Feed item returns top-level `collectionAtlas`, raw `metadata`, and `visibility` for Atlas verses.
21. Non-Reader/Showcase/Collection feed behavior is unchanged.
22. Public verse-post share title/description can use Atlas title/note/source.
23. Private/member-only post share remains blocked by existing shareability gate.
24. No SQL, migration, new route, new table, or new resource scope is introduced.
25. New contract tests pass.
26. Existing Reader and Showcase metadata contract tests still pass.

## 15. Phase 2+ Watch Items
- Phase 2 catalog/compiler:
  - Declare `collection_atlas` recipe in `diversityCatalog.cjs`.
  - Add variants `moodboard_studio`, `reference_library`, `research_collection`.
  - Emit `collectionAtlas` for `/board` only when recipe key is `collection_atlas`.
  - Preserve base `boards_collections` `grungeBoard` behavior.
  - Add compiler/source contract tests.
- Phase 3 frontend:
  - Add full-bleed registration in `Verse.jsx`.
  - Register `collectionAtlas` in `blockPayload.js`.
  - Build adapter and block using Reader/Showcase patterns.
  - Capture `focusPostId` at mount.
  - Avoid signed URL/resource leak.
  - Do not copy Showcase `.sw-*` visual language.
  - Block visual fidelity until the real Collection Atlas design spec exists.
- Phase 4 commands/setup/resource pack:
  - Add command provider, runtime bridge, setup task actions, and starter pack.
  - Reuse Resource commands rather than duplicating resource creation.
  - Prove setup completion through existing `COMPLETE_SETUP_TASK` persistence.
- Phase 5 live QA:
  - Prove create/update/feed/item/share/resource validation against live database with zero residue.
  - Prove `focusPostId` opens Atlas detail instead of generic post focus.
  - Prove private/member resource behavior across owner/member/visitor.
- Phase 6 fresh-user UX:
  - Validate empty state, first entry creation, first source, section navigation, mobile layout, and setup clarity.
- Future Variant Layer:
  - Keep Collection Atlas variant behavior declarative and avoid locking permissions into source code.

## 16. Risks / Blockers
| risk | severity | evidence | recommended handling | phase to handle |
| --- | --- | --- | --- | --- |
| Missing Collection Atlas blueprint | high | `docs/recipes/boards-collections/collection-atlas/blueprint.md` is absent; root `docs/blueprint.md` is Showcase Wall | Proceed with Phase 1 from Phase -1B only; restore blueprint before catalog/frontend acceptance | Phase 0/2 |
| Missing Collection Atlas design spec | high | `docs/recipes/boards-collections/collection-atlas/designSpecs.html` is absent; root `docs/designSpecs.html` is Showcase Wall | Do not certify Phase 3 visual fidelity until real spec is supplied | Phase 0/3 |
| `meta.collectionAtlas` dropped today | high | `verseService.js:11999-12137` handles Reader/Showcase only | Add guarded create/update handling in Phase 1 | Phase 1 |
| Default update path would drop future Atlas metadata | high | `verseService.js:12164-12320` rebuilds metadata unless Reader/Showcase branch handles it | Add merge/preserve branch and tests | Phase 1 |
| Feed pool omits recipe metadata/visibility without enrichment | medium | Reader/Showcase have explicit enrichers in `verseService.js:4046-4148`, feed wiring at `10270-10281` and `11552-11585` | Add Atlas feed list/item projection | Phase 1 |
| Generic `focusPostId` could hijack Atlas detail | high | `verseNav.jsx:4938-4976` skips Reader/Showcase only | Add `collection_atlas` guard and block-level focus capture | Phase 3 |
| Legacy boards are not instance-native | medium | `verse_boards` keyed around `verse_type` and subaccount, schemas accept `verseType` only | Do not reuse as canonical Atlas storage | Phase 0/3 |
| Legacy board privacy owner lookup mismatch | medium | service checks `subAccId` variants but model returns `ownerSubAccId` | Avoid legacy board path; separately fix only if legacy board scope is opened | deferred |
| Resource leak through eager URLs | high | Resource Core allows signed access only through `getResourceAccess`; shelves render metadata only | Store IDs only, open files through Resource Core at click time | Phase 1/3/5 |
| Saved import can leak stale/private snapshots | medium | saved rows store snapshots and nav targets independent of current Atlas audience | Defer import; future conversion must re-check source visibility | deferred |
| Variant Layer not implemented yet | low | current `visibilityPosture` is a hint, not full permission policy | Keep MVP role/resource/post visibility driven and preserve seams | future |

## 17. Commands / Searches Run
| command | result | limitation |
| --- | --- | --- |
| `sed -n '1,240p' docs/parking3.md` | Read Phase 0 operating rules and required inputs | Initial range only |
| `sed -n '241,520p' docs/parking3.md` | Read source-area audit instructions | Initial range only |
| `sed -n '521,900p' docs/parking3.md` | Read report structure, acceptance gates, completion message | Initial range only |
| `sed -n '1,220p' docs/parking3.md` | Re-read Phase 0 rules/report authority after compaction | Overlaps earlier read |
| `sed -n '220,520p' docs/parking3.md` | Re-read backend/resource/share/frontend/commands sections | Overlaps earlier read |
| `sed -n '520,900p' docs/parking3.md` | Re-read report and acceptance gate requirements | Overlaps earlier read |
| `pwd` | Confirmed repo root `/home/iamnaym0ri/projects/rora` | None |
| `rg --files -g 'AGENTS.md' -g 'package.json' -g 'docs/parking3.md'` | Confirmed key repo files | File-name only |
| `git rev-parse --abbrev-ref HEAD` | Branch `main` | None |
| `git rev-parse HEAD` | Commit `3832c64d3722663766c0de0ea5cdecc1fe4047f2` | None |
| `git status --short` | Found pre-existing `M docs/parking3.md` and untracked `docs/recipes/boards-collections/` | Status only |
| `rg --files docs/recipes/boards-collections docs/recipes/showcase-wall docs/recipes/reader docs/recipes/reader_archive` | Listed recipe docs; `docs/recipes/reader_archive` missing | `rg --files` returns error for missing path |
| `find docs/recipes/boards-collections -maxdepth 4 -type f | sort` | Found only Phase -1 reports under boards-collections | Confirms missing recipe blueprint/design paths only within maxdepth 4 |
| `sed -n '1,260p' docs/recipes/boards-collections/collection-atlas/blueprint.md` | Failed: file missing | Required input not available |
| `sed -n '1,260p' docs/recipes/boards-collections/reports/phase_minus1a_archetype_systems_recon.md` | Read Phase -1A first section | Later ranges also read |
| `sed -n '260,740p' docs/recipes/boards-collections/reports/phase_minus1a_archetype_systems_recon.md` | Read Phase -1A remaining relevant sections | Range-based read |
| `sed -n '1,280p' docs/recipes/boards-collections/reports/phase_minus1b_collection_atlas_deep_fit_audit.md` | Read Phase -1B first section | Later ranges also read |
| `sed -n '281,620p' docs/recipes/boards-collections/reports/phase_minus1b_collection_atlas_deep_fit_audit.md` | Read Phase -1B remaining relevant sections | Range-based read |
| `rg -n "Collection Atlas Implementation Blueprint|Collection Atlas|boards_collections.collection_atlas|collection_atlas|collectionAtlas|metadata.collectionAtlas" docs backend-logic rora-frontend` | Found Collection Atlas terms only in planning/recon docs | Large search; excludes no paths |
| `find docs -iname '*collection*' -o -iname '*atlas*' -o -iname 'blueprint.md' -o -iname 'designSpecs.html'` | Found root `docs/blueprint.md`, root `docs/designSpecs.html`, and boards-collections reports | Root docs are Showcase, not Atlas |
| `sed -n '1,260p' docs/blueprint.md` | Read root blueprint; verified Showcase Wall title/content | Not Collection Atlas authority |
| `sed -n '1,260p' docs/designSpecs.html` | Read root design spec; verified Showcase Wall title/content | Output large; not Collection Atlas authority |
| `rg -n "<title>|Showcase Wall|Collection Atlas|gallery_showcase|boards_collections" docs/designSpecs.html` | Verified root design spec title is Showcase Wall | Title/content search only |
| `find docs/recipes/reader -maxdepth 3 -type f | sort` | Listed Reader reports | File listing only |
| `find docs/recipes/showcase-wall -maxdepth 3 -type f | sort` | Listed Showcase reports | File listing only |
| `rg -n "^#|^##|Overall|Verdict|Status|Acceptance|metadata|focusPostId|Resource|Command|setup|share|projection|passed|failed|No new|migration|SQL" docs/recipes/showcase-wall/reports/phase0_preflight_audit.md docs/recipes/showcase-wall/reports/phase1_backend_data_contract_report.md docs/recipes/showcase-wall/reports/phase3_frontend_product_surface_report.md docs/recipes/showcase-wall/reports/phase4_commands_setup_resource_pack_report.md docs/recipes/showcase-wall/reports/phase5_live_e2e_qa_hardening_report.md docs/recipes/showcase-wall/reports/phase6_fresh_user_ux_acceptance_report.md` | Read/skim relevant headings and contract lines from Showcase reports | Output truncated by tool, but enough report evidence was captured |
| `rg -n "^#|^##|Overall|Verdict|Status|Acceptance|metadata|focusPostId|Resource|Command|setup|share|projection|passed|failed|No new|migration|SQL" docs/recipes/reader/reports/phase0_preflight_audit.md docs/recipes/reader/reports/phase1_backend_data_contract_report.md docs/recipes/reader/reports/phase2_catalog_compiler_foundation_report.md docs/recipes/reader/reports/phase3_frontend_reader_experience_report.md docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md` | Read/skim relevant headings and contract lines from Reader reports | Output truncated by tool, but enough report evidence was captured |
| `wc -l docs/recipes/showcase-wall/reports/phase0_preflight_audit.md docs/recipes/showcase-wall/reports/phase1_backend_data_contract_report.md docs/recipes/showcase-wall/reports/phase3_frontend_product_surface_report.md docs/recipes/showcase-wall/reports/phase4_commands_setup_resource_pack_report.md docs/recipes/showcase-wall/reports/phase5_live_e2e_qa_hardening_report.md docs/recipes/showcase-wall/reports/phase6_fresh_user_ux_acceptance_report.md docs/recipes/reader/reports/phase0_preflight_audit.md docs/recipes/reader/reports/phase1_backend_data_contract_report.md docs/recipes/reader/reports/phase2_catalog_compiler_foundation_report.md docs/recipes/reader/reports/phase3_frontend_reader_experience_report.md docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md` | Confirmed precedent report sizes and presence | Count only |
| `rg -n "Repo branch|commit|Commit|3832|Phase Context|Current repo" docs/recipes/boards-collections/reports/phase_minus1a_archetype_systems_recon.md docs/recipes/boards-collections/reports/phase_minus1b_collection_atlas_deep_fit_audit.md` | Confirmed recon commit `3832c64d` matches current commit | Search only |
| `rg -n "boards_collections|defaultSurface|feedRouteMode|boardRouteMode|regionPolicy|acceptedBlockRoles" backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` | Located base archetype configuration | Search only |
| `nl -ba backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` with targeted ranges | Verified line ranges for base archetype, recipe list/resolution, and variants | Read-only source inspection |
| `rg -n "Collection Verse|Reference Library|boards_collections|roadmap" backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs` | Located base presentation copy/roadmap copy | Search only |
| `rg -n "listRecipeCompilerOptions|recipes" backend-logic/verseArch/templateCompiler/builderCatalog.cjs` | Located recipe injection point | Search only |
| `rg -n "isReaderRecipe|isShowcaseRecipe|grungeBoard|boards_preview|buildBoardRoute|unknown recipe" backend-logic/verseArch/templateCompiler/compiler.cjs` | Located compiler recipe guards, grungeBoard route behavior, unknown fallback | Search only |
| `nl -ba backend-logic/verseArch/templateCompiler/compiler.cjs` with targeted ranges | Verified compiler line ranges for unknown recipes, route emission, and board route | Read-only source inspection |
| `rg -n "grungeBoard|accepted|contentFamily|layoutFamily|focusMode" backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs` | Located Feed V2 and feature schema constraints | Search only |
| `rg -n "boards_collections|defaultSurface|capabilities" rora-frontend/src/verseBuilderCatalog.js` | Located frontend fallback archetype config | Search only |
| `rg -n "collection_atlas|collectionAtlas" backend-logic rora-frontend docs --glob '!docs/parking3.md' --glob '!docs/recipes/boards-collections/reports/phase_minus1*.md'` | Confirmed no implementation outside planning docs | Search excludes known planning files |
| `rg -n "boards|verse_boards|verse_board_items|createBoard|addPostToBoard|getBoard|ownerSubAccId|subAccId" backend-logic/verseArch/verseModel.js backend-logic/verseArch/verseService.js backend-logic/verseArch/verseController.js backend-logic/verseArch/schemas` | Located legacy board backend model/service/controller/schema | Search only |
| `rg -n "grungeBoard|OPEN_GRUNGE_BOARD|boardId|\\?board|focusPostId" rora-frontend/src/blocks/features/grunge/grungeBoardBlock.jsx rora-frontend/src/blocks/blockPayload.js rora-frontend/src/verseNav.jsx` | Located legacy board/grunge frontend paths | Search only |
| `rg -n "readerMetadata|showcaseMetadata|createAestheticPost|updateAestheticPost|metadata\\.reader|metadata\\.showcase|content_family|layout_family|focus_mode|p_metadata|feed/item|projectReader|projectShowcase|enrich" backend-logic/verseArch/verseService.js backend-logic/verseArch/recipes backend-logic/shared/sharedModels.js backend-logic/verseArch/schemas` | Located backend metadata/create/update/feed insertion points | Search only |
| `nl -ba backend-logic/verseArch/recipes/readerMetadata.js` with targeted ranges | Verified Reader helper patterns and line ranges | Read-only source inspection |
| `nl -ba backend-logic/verseArch/recipes/showcaseMetadata.js` with targeted ranges | Verified Showcase helper patterns and line ranges | Read-only source inspection |
| `nl -ba backend-logic/verseArch/verseService.js` with targeted ranges | Verified create/update/feed/share-resource insertion points | Read-only source inspection |
| `nl -ba backend-logic/shared/sharedModels.js` with targeted ranges | Verified `p_metadata` create/update wrapper behavior | Read-only source inspection |
| `rg -n "verse.library|scope_type|scope_id|owner_only|members|public|getResourceAccess|signed|resourceIds|coverResourceId|resource pack|starter kit|library_only" backend-logic/verseArch/resources backend-logic/verseArch/resourcePacks backend-logic/tests/resourcePacksContract.mjs rora-frontend/src/api/verseResourcesCore.js rora-frontend/src/commands/providers/resourceCommands.js rora-frontend/src/blocks/features/showcase rora-frontend/src/blocks/features/reader` | Located Resource Core/library/starter-pack truth | Search only |
| `nl -ba backend-logic/verseArch/resources/verseResourceSchemas.js backend-logic/verseArch/resources/resourceTypeRegistry.js backend-logic/verseArch/resources/verseResourceService.js backend-logic/verseArch/resources/verseResourceModel.js backend-logic/verseArch/resources/verseResourcePermissions.js` with targeted ranges | Verified resource types, scopes, visibility, permissions, access | Read-only source inspection |
| `nl -ba backend-logic/verseArch/resourcePacks/resourcePackRegistry.js backend-logic/verseArch/resourcePacks/resourcePackPlacementResolver.js` with targeted ranges | Verified starter pack and `verse.library` insertion points | Read-only source inspection |
| `nl -ba rora-frontend/src/api/verseResourcesCore.js rora-frontend/src/blocks/features/showcase/ShowcaseMaterialsShelf.jsx rora-frontend/src/blocks/features/reader/ReaderReferenceShelf.jsx` with targeted ranges | Verified frontend Resource Core and no-signed-URL shelf patterns | Read-only source inspection |
| `rg -n "verse-post|focusPostId|board|boardId|buildReaderShareFields|buildShowcaseShareFields|OPEN_POST_FOCUS|reader|showcase_wall|navigate\\(\"\\.\"" backend-logic/shareArch rora-frontend/src/pages/ShareLandingPage.jsx rora-frontend/src/pages/Verse.jsx rora-frontend/src/verseNav.jsx rora-frontend/src/blocks/features/showcaseWallBlock.jsx rora-frontend/src/blocks/features/readerArchiveBlock.jsx` | Located share/focus/public landing insertion points | Search only |
| `nl -ba backend-logic/shareArch/shareService.js backend-logic/shareArch/shareModel.js backend-logic/shareArch/shareTypes.js rora-frontend/src/pages/ShareLandingPage.jsx rora-frontend/src/verseNav.jsx rora-frontend/src/blocks/features/showcaseWallBlock.jsx rora-frontend/src/blocks/features/readerArchiveBlock.jsx` with targeted ranges | Verified line ranges for share/focus behavior | Read-only source inspection |
| `rg -n "SELF_VERSE_BLEED_BLOCKS|readerArchive|showcaseWall|blockPayload|rora:reader-action|rora:showcase-action|focusPostId|recipeState|COMPLETE_SETUP_TASK" rora-frontend/src/pages/Verse.jsx rora-frontend/src/blocks/blockPayload.js rora-frontend/src/blocks/features rora-frontend/src/verseNav.jsx` | Located frontend runtime/registration patterns | Search only |
| `nl -ba rora-frontend/src/pages/Verse.jsx rora-frontend/src/blocks/blockPayload.js rora-frontend/src/blocks/features/reader/readerWork.js rora-frontend/src/blocks/features/showcase/showcaseWork.js rora-frontend/src/blocks/features/readerArchiveBlock.jsx rora-frontend/src/blocks/features/showcaseWallBlock.jsx` with targeted ranges | Verified frontend adapter/block/resource/focus patterns | Read-only source inspection |
| `rg -n "recipeProviderRegistry|RECIPE_COMMAND_PROVIDERS|RECIPE_LABELS|runtime action|readerCommands|showcaseCommands|resourceCommands|COMPLETE_SETUP_TASK|recipeState|setupTasks|upsertVerseSetupTask" rora-frontend/src/commands rora-frontend/src/verseNav.jsx backend-logic/verseArch/services/recipeInstanceService.js backend-logic/verseArch/verseService.js` | Located command/setup/provider insertion points | Search only |
| `nl -ba rora-frontend/src/commands/providers/recipeProviderRegistry.js rora-frontend/src/commands/providers/readerCommands.js rora-frontend/src/commands/providers/showcaseCommands.js rora-frontend/src/commands/commandRegistry.js rora-frontend/src/commands/providers/resourceCommands.js rora-frontend/src/commands/providers/runtimeCommands.js backend-logic/verseArch/verseService.js` with targeted ranges | Verified command/setup persistence patterns | Read-only source inspection |
| `rg -n "saved_content|saved/toggle|saved|navTarget|sourceVerseKey|mediaSnapshot|titleSnapshot|content_type" backend-logic/roraArch/services/savedContentService.js backend-logic/roraArch/mainController.js backend-logic/roraArch/services/contentDeliveryService.js rora-frontend/src/main/contracts/contentPacket.js` | Located saved content/import context | Search only |
| `nl -ba backend-logic/roraArch/services/savedContentService.js backend-logic/roraArch/mainController.js backend-logic/roraArch/services/contentDeliveryService.js rora-frontend/src/main/contracts/contentPacket.js` with targeted ranges | Verified saved content storage and nav target fields | Read-only source inspection |
| `rg -n "visibilityPosture|variants|readerTopics|showcaseTopics|variant|starter|mode|recipe_instance|extract.*recipe|compiled_payload|firstRunTasks" backend-logic/verseArch/templateCompiler/diversityCatalog.cjs backend-logic/verseArch/templateCompiler/compiler.cjs backend-logic/verseArch/verseService.js backend-logic/verseArch/services/recipeInstanceService.js` | Located variant/permission layer truth | Search only |
| `nl -ba backend-logic/verseArch/templateCompiler/diversityCatalog.cjs backend-logic/verseArch/templateCompiler/compiler.cjs backend-logic/verseArch/verseService.js backend-logic/verseArch/services/recipeInstanceService.js` with targeted ranges | Verified variant, recipe identity, and permission posture limits | Read-only source inspection |
| `test -e docs/recipes/boards-collections/reports/phase0_preflight_audit.md; printf '%s\n' $?` | Confirmed report did not exist before creation (`1`) | Read/check only |

## 18. Acceptance Gate Status
1. Read Collection Atlas blueprint. FAILED - required path missing; no attached file available in repo context.
2. Read Collection Atlas design spec. FAILED - required path missing; root design spec is Showcase Wall.
3. Read Phase -1A recon. PASSED.
4. Read Phase -1B deep fit audit. PASSED.
5. Read Reader/Showcase precedent reports/source. PASSED.
6. Confirm current `boards_collections` catalog truth. PASSED.
7. Confirm whether `collection_atlas` exists or is absent. PASSED - absent from source.
8. Confirm current `/board` behavior. PASSED - base route emits `grungeBoard`.
9. Confirm current `grungeBoard`/legacy board truth. PASSED.
10. Confirm backend create/update metadata insertion points. PASSED.
11. Confirm whether `meta.collectionAtlas` would be preserved today. PASSED - it would not be preserved.
12. Confirm feed list/item projection gaps. PASSED.
13. Confirm Resource Core `verse.library` readiness. PASSED.
14. Confirm starter pack insertion points. PASSED.
15. Confirm share/focus insertion points. PASSED.
16. Confirm frontend registration/full-bleed insertion points. PASSED.
17. Confirm command provider/setup insertion points. PASSED.
18. Confirm saved import should be deferred or scoped. PASSED - defer and treat as conversion.
19. Confirm future Variant Layer is out of Phase 0 scope but noted. PASSED.
20. Confirm no new tables/scopes are needed for MVP unless repo drift proves otherwise. PASSED.
21. Confirm Phase 1 should be backend/data contract or explain why not. PASSED.
22. Report exact files/line ranges for every insertion point. PASSED.
23. Make no source modifications. PASSED - only this report was written.
24. Write report to required path. PASSED.

Summary: 22 passed, 2 failed, 0 partial. The failures are missing required Collection Atlas blueprint/design inputs; they do not block a tightly scoped Phase 1 backend/data contract, but they do block honest Phase 3 visual-fidelity certification.

## 19. Handoff Packet For Next Agent
Collection Atlas is currently not implemented in source. The repo has only the base `boards_collections` archetype, which defaults to `/board` and currently emits `grungeBoard`. Do not reuse legacy `verse_boards` or `grungeBoard` as canonical Atlas storage/UI.

Phase 1 should be backend/data contract only. Add `backend-logic/verseArch/recipes/collectionAtlasMetadata.js`, wire it into `backend-logic/verseArch/verseService.js`, and enrich `backend-logic/shareArch/shareService.js`. Store Atlas entry fields in `metadata.collectionAtlas`, project a sanitized top-level `collectionAtlas`, validate same-verse Resource Core IDs, force `text_image` / `masonry` / `contextual`, and reuse existing `p_metadata`. No SQL, migration, new route, new table, or new resource scope is expected.

Exact Phase 1 files:
- `backend-logic/verseArch/recipes/collectionAtlasMetadata.js` - new helper
- `backend-logic/verseArch/verseService.js` - imports, manifest guard, create/update, feed list/item projection
- `backend-logic/shareArch/shareService.js` - import/use Atlas share fields
- `backend-logic/tests/collectionAtlasMetadataContract.mjs` - new helper contract
- `backend-logic/tests/collectionAtlasBackendWiringContract.mjs` - new source/backend wiring contract

Phase 1 must prove non-Collection recipes are unchanged. Preserve Reader and Showcase behavior. Keep resource projections ID-only and never expose signed URLs, storage paths, bucket names, or private resource bodies. Mark the missing Collection Atlas blueprint/design spec as an open blocker for Phase 2/3 visual/product fidelity rather than silently substituting Showcase docs.
