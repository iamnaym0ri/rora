# Collection Atlas Phase -1B Deep Systems Fit + Recipe Definition Audit

Date: 2026-07-02  
Repo: `/home/iamnaym0ri/projects/rora`  
Branch / commit inspected: `main` / `3832c64d`  
Requested output: Phase -1B recon report for the upcoming Collection Atlas recipe definition.

## 0 Audit Context

This report audits the draft recipe definition for a `boards_collections.collection_atlas` recipe against the current repo. It is intentionally recon-only: no source code, compiler behavior, catalog data, database schema, migrations, tests, or runtime behavior were modified.

Primary instruction source:

- `docs/parking3.md`

Required prior reports reviewed:

- `docs/recipes/boards-collections/reports/phase_minus1a_archetype_systems_recon.md`
- `docs/recipes/showcase-wall/reports/phase6_fresh_user_ux_acceptance_report.md`
- `docs/recipes/showcase-wall/reports/phase5_live_e2e_qa_hardening_report.md`
- `docs/recipes/showcase-wall/reports/phase4_commands_setup_resource_pack_report.md`
- `docs/recipes/showcase-wall/reports/phase3_frontend_product_surface_report.md`
- `docs/recipes/showcase-wall/reports/phase1_backend_data_contract_report.md`
- Reader backend/frontend reports where directly relevant.

Static source evidence inspected:

- Catalog/compiler: `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`, `backend-logic/verseArch/templateCompiler/compiler.cjs`, `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
- Metadata precedents: `backend-logic/verseArch/recipes/readerMetadata.js`, `backend-logic/verseArch/recipes/showcaseMetadata.js`, `backend-logic/verseArch/verseService.js`
- Frontend runtime: `rora-frontend/src/Verse.jsx`, `rora-frontend/src/blocks/blockPayload.js`, `rora-frontend/src/verseNav.jsx`
- Commands/resources: `rora-frontend/src/commands/providers/*`, `backend-logic/verseArch/resources/*`, `backend-logic/verseArch/resourcePacks/*`
- Legacy boards/saved/share: `backend-logic/verseArch/verseModel.js`, `backend-logic/verseArch/verseService.js`, `backend-logic/roraArch/services/savedContentService.js`, `backend-logic/shareArch/*`

No test suite was run because this task was an audit only. Commands used were source reads/searches such as `rg`, `nl`, `sed`, `git status`, and `git rev-parse`.

## 1 Executive Verdict

The rough recipe direction is correct and should proceed, with one important constraint: the MVP should be post-backed entries plus Resource Core attachments, not a new item graph and not the legacy board system.

| Question | Verdict |
| --- | --- |
| Recipe identity | Use `boards_collections.collection_atlas`. Product name: `Collection Atlas`. |
| Metadata path | Use `metadata.collectionAtlas`, projected as `collectionAtlas`. Avoid `metadata.collection` because it is too generic and likely to collide with future collection concepts. |
| Entry storage | Canonical MVP entries should be `rora_posts` rows carrying `metadata.collectionAtlas`. Resources attach by ID under that metadata. |
| Resource strategy | Use existing Resource Core `verse.library`. Do not add a `collection`, `board`, or `atlas` resource scope for MVP. |
| New reusable system | Do not build a generic Recipe Item Graph for MVP. It is useful later, but its access/share/moderation/delete semantics are too broad for this recipe pass. |
| Legacy boards | Do not reuse `verse_boards` as canonical atlas storage. Treat as legacy compatibility/import-only. |
| Default route | Use `/board` as the primary Collection Atlas surface, but do not use `?board=` as an atlas query param. |
| Frontend primitive | Add a new full-bleed `collectionAtlas` block, following Reader/Showcase patterns. Do not extend `grungeBoard`. |
| Saved import | Feasible later as an owner conversion flow from user-global saved snapshots; defer from MVP unless explicitly scoped. |
| Share/focus | Reuse `verse-post` share with `focusPostId`. Add Collection Atlas share metadata enrichment and the same `verseNav` focus guard as Reader/Showcase. |
| Commands/setup | Add a dedicated recipe provider and runtime action bridge. Reuse global Resource commands for library/import/source creation. |
| Variants | Ship exactly three MVP variants: `moodboard_studio`, `reference_library`, `research_collection`. |

Overall status: green for final recipe definition, with specific implementation requirements. It is not zero-work: current backend persistence, compiler branching, frontend block registration, command provider registration, share enrichment, and focus routing do not know about `collection_atlas` yet.

## 2 Rough Definition Audit

The rough definition is mostly aligned with the repo’s strongest existing recipe pattern:

- Reader and Showcase prove that a recipe can live on existing posts with a metadata sub-object, Feed V2 fields, full-bleed route block, Resource Core shelf, setup strip, command provider, and share enrichment.
- `boards_collections` already has the right archetype posture: default surface `board`, archival/gallery tone, collection-first purpose, and board/collection language.
- Resource Core already supports verse-wide reusable materials, private signed-access files, public resources, links, text notes, file/image/pdf resources, and official starter packs.

The rough definition does not currently run if dropped into the repo as-is:

- Unknown recipes fall back to base archetype behavior with a compiler warning. `compiler.cjs` resolves recipe overlays and warns on undeclared recipe keys instead of failing (`compiler.cjs:83-93`).
- The compiler special-cases only Reader and Showcase full-bleed recipe routes today (`compiler.cjs:101-102`, `compiler.cjs:659-740`, `compiler.cjs:756-783`).
- Base `boards_collections` currently compiles `boards_preview`/`board` to `grungeBoard` plus recent feed/discovery rail (`compiler.cjs:2265-2305`, `compiler.cjs:2772-2827`).
- Post create/update only preserve recipe metadata for Reader and Showcase. A client sending `meta.collectionAtlas` today would be ignored on create and overwritten on default update (`verseService.js:12050-12136`, `verseService.js:12250-12317`).
- The frontend full-bleed block allowlist contains `hybridClubLounge`, `readerArchive`, and `showcaseWall`, not `collectionAtlas` (`Verse.jsx:38-47`).
- Block registration contains `readerArchive`, `showcaseWall`, and `grungeBoard`, not `collectionAtlas` (`blockPayload.js:141-157`).
- The recipe command provider registry contains `channel_hub`, `hearth`, `open_hours`, `reader`, and `showcase_wall`, not `collection_atlas` (`recipeProviderRegistry.js:23-29`).

Verdict on rough definition: keep the stance, but formalize the exact metadata contract, avoid legacy boards, and define the Atlas block/provider/compiler work as mandatory Phase 0/1 implementation tasks.

## 3 Final Recommended Metadata Contract

Recommended canonical path:

```js
metadata.collectionAtlas = {
  kind: "entry",
  title: "string",
  note: "string",
  sectionKey: "string",
  sectionLabel: "string",
  tags: ["string"],
  sourceType: "note",
  sourceLabel: "string | null",
  sourceUrl: "string | null",
  credit: "string | null",
  capturedAt: "ISO string",
  featured: false,
  pinned: false,
  sortIndex: null,
  resourceIds: ["resource-id"],
  coverResourceId: "resource-id | null"
}
```

Recommended limits:

| Field | Rule |
| --- | --- |
| `kind` | Constant `"entry"`; required. |
| `title` | Required on create, inherited on update, trimmed, max 200. |
| `note` | Optional/capped body note, max 1200. |
| `sectionKey` | Required/default `"uncategorized"`, slug-safe, max 80. Derived from `sectionLabel` if omitted. |
| `sectionLabel` | Optional display label, max 120. Derived from key if omitted. |
| `tags` | Array of strings, trim, dedupe case-insensitively, max 16 tags, max 40 chars each. |
| `sourceType` | Enum: `"note"`, `"link"`, `"image"`, `"file"`, `"resource"`, `"saved"`, `"reference"`, `"other"`. Default `"note"`. |
| `sourceLabel` | Optional source/publication/object label, max 160. |
| `sourceUrl` | Optional direct URL, max 2000, `http`/`https` only. This is not a Resource Core object and must never be treated as access-controlled. |
| `credit` | Optional attribution/creator/source credit, max 160. Include in MVP. |
| `capturedAt` | ISO timestamp, default now on create, preserved on update. Include in MVP. |
| `featured` | Boolean, default false. Global hero/featured treatment. |
| `pinned` | Boolean, default false. Section/card priority treatment. Distinct from `featured`. |
| `sortIndex` | Finite number or null. Include as nullable now even if drag/drop is deferred. |
| `resourceIds` | Unique resource IDs, capped at 50, same-verse validated through Resource Core. |
| `coverResourceId` | Optional resource ID or null, same-verse validated. Allow now even if the first picker UI is simple. |

Fields explicitly deferred:

- `quote`: defer. It invites excerpt/copyright handling and can duplicate `note`. Add later with a small max and clear source behavior if design needs quotations.
- `relationNote`: defer. Use `note` for why the item belongs in the atlas. A separate relation field becomes useful only when an item graph or relationship view exists.

Required helper behavior:

- Add `backend-logic/verseArch/recipes/collectionAtlasMetadata.js`.
- Follow Reader/Showcase conventions: pure helper, no DB access, injected resource lookup for same-verse validation, field limits exported for tests, allowed field list exported, unknown keys structurally stripped.
- Add `normalizeCollectionAtlasMetadata`, `mergeCollectionAtlasMetadata`, `resolveCollectionAtlasResourceIds`, `projectCollectionAtlasMetadata`, `buildCollectionAtlasShareFields`, `isCollectionAtlasManifest`, `isCollectionAtlasRecipeInstance`.
- Add `COLLECTION_ATLAS_FEED_V2 = Object.freeze({ contentFamily: "text_image", layoutFamily: "masonry", focusMode: "contextual" })`.

Why `text_image`/`masonry`/`contextual`:

- Feed V2 currently accepts `text_image`, `masonry`, and `contextual` (`verseService.js:3924-3931`).
- `boards_collections` base defaults to `image_dominant` (`diversityCatalog.cjs:390-401`), and Showcase forces `image_dominant/masonry/gallery`, but Atlas is not a pure gallery. It includes notes, links, saved references, resource-backed files, and images.
- A custom `collectionAtlas` block can still render image-forward cards when entries have media or a cover.

Required backend create/update integration:

- Add `collectionAtlasMeta` branches alongside Reader and Showcase in `createAestheticPost`.
- The current create path parses only `meta.reader` and `meta.showcase`, then writes only those metadata subobjects (`verseService.js:12050-12136`).
- Add update merge behavior. The default update branch rebuilds metadata from aesthetic keys only, so a partial edit would drop `metadata.collectionAtlas` unless Collection Atlas follows the Reader/Showcase merge path (`verseService.js:12250-12317`).
- Resource ID validation should mirror Showcase: same-verse active/clean resources only, visibility not filtered at attach time, Resource Core still gates open/access (`showcaseMetadata.js:246-308`).

Required metadata tests:

- Create requires title.
- Update inherits existing title and omitted fields.
- Unknown keys are stripped.
- Strings trim and clamp.
- `sectionKey` slugifies and falls back to `"uncategorized"`.
- `sectionLabel` derives from key/label consistently.
- Tags trim, dedupe, cap, and drop blanks.
- `sourceType` unknown value normalizes to `"other"` or errors; choose one and test it. Recommended: normalize to `"other"` to keep imports resilient.
- `sourceUrl` accepts only `http`/`https`; invalid input should become null or 400. Recommended: 400 on create/edit because source URLs are user-visible.
- Booleans coerce.
- `sortIndex` finite number or null.
- `capturedAt` defaults/preserves.
- Resource IDs dedupe/cap and fail closed on lookup error.
- `projectCollectionAtlasMetadata` returns IDs but never signed URLs, storage keys, or resource bodies.

## 4 Post-Backed vs Resource-Backed Entry Verdict

Final verdict: MVP should be post-backed entries with optional Resource Core attachments.

Post-backed entries mean:

- Every canonical atlas card is a `rora_posts` row scoped to the self-verse instance.
- `metadata.collectionAtlas` holds the product fields.
- Post `visibility` gates the entry itself.
- Resource Core visibility gates opening/listing attached resources.
- Entry detail uses `focusPostId` just like Reader/Showcase.

This fits existing systems best:

- Post create/update already has route, auth, media, visibility, Feed V2, analytics/event, share, save, and focus infrastructure.
- Reader proves text-first metadata-backed works can be post-backed with no new table.
- Showcase proves resource attachments can live under post metadata without leaking Resource Core URLs.

Resource-only entries are not recommended for MVP:

- Existing Resource Core resources are reusable materials, not route/share/comment/feed entries.
- Resource Core scopes are `verse`, `channel`, `open_hours`, `open_hours_cadence`, and `hearth`; there is no collection/entry scope (`verseResourceSchemas.js:26-32`).
- Resource routes are authenticated and permission-gated under `/verses/:id/resources` (`verseResourceRoutes.js:16-27`).
- Resource Core can store links/text/files, but it does not provide the product-level ordering, focus, share, section, post visibility, or feed identity that an atlas entry needs.

Can a resource-only card be represented safely with existing post APIs?

- Yes, if the composer creates a normal post with a title/note/caption and attaches the resource IDs under `metadata.collectionAtlas`.
- No, if “resource-only” means a card with no caption/media/post text and only metadata. Current `createAestheticPost` allows that only for Reader metadata; all non-Reader creates still require caption or media (`verseService.js:12096-12100`).
- Recommendation: avoid a new no-caption/no-media exception for MVP by having the composer send a text caption derived from `note` or `title`. If design later insists on metadata-only entries, add a Collection Atlas-specific create exception analogous to Reader.

Interaction between post visibility and resource visibility:

- Entry visibility controls whether the card exists for a viewer.
- Resource visibility controls whether attached resources can be opened.
- A public atlas entry may reference an owner-only resource without leaking the file if the projection includes only IDs and the UI only opens files through `getResourceAccess`.
- UI must not show private resource titles/bodies to unauthorized viewers unless Resource Core list/access returns them for that viewer.

## 5 New Reusable System Verdict

Do not build a new reusable item graph for MVP.

A future generic system, tentatively “Recipe Item Graph,” could solve real problems:

- Mixed first-class item types: post, resource, saved item, external URL, text note.
- Stable recipe-scoped ordering and sections across types.
- Item-to-item relationships and annotations.
- Section-level sharing.
- Bulk import from saved content and legacy boards.
- Cross-recipe reusable item infrastructure.

But it would also create high-risk new contracts:

- A new table/service/API/moderation target.
- Effective visibility rules across posts, resources, saved snapshots, and links.
- Delete/archive/restore semantics.
- Share payload rules and public preview rules.
- Reporting/abuse handling.
- Migration/backfill strategy.
- Frontend client and cache model.
- Relationship to Resource Core without duplicating Resource Core.

The current recipe can deliver an MVP without this system. The winning pattern in this repo is to start with metadata-backed post recipes, then extract a shared system only after at least two recipes prove the same abstraction pressure.

If a future Recipe Item Graph is designed, minimum constraints should be:

- Rows must be scoped by `verse_id` and `recipe_instance_id`, not `verse_type`.
- It should reference source objects instead of duplicating Resource Core or post data.
- It must compute effective visibility from recipe item visibility plus source object visibility.
- It must include moderation/report targets from day one.
- It must not introduce public file URLs or bypass Resource Core signed access.
- It should support import provenance: saved content row, legacy board row, external URL, resource ID.

## 6 Legacy Board System Verdict

Do not reuse `verse_boards` as canonical Collection Atlas storage.

Why:

- Board schemas accept only `verseType`, `name`, `description`, and `isPrivate`; there is no `verseId`, `recipeInstanceId`, sections, tags, source URL, resources, or atlas metadata (`createBoardSchema.js:3-10`).
- Board item schema accepts only numeric `postId`; resources and external links cannot be first-class board items (`addPostToBoardSchema.js:3-8`).
- Board rows are keyed by `verse_type` and `subaccount_id`, not self-verse instance identity (`verseModel.js:2494-2518`).
- Board detail validates only `verse_type` mismatch and private board owner access, then loads `verse_board_items` post IDs (`verseModel.js:2416-2488`).
- Model-level add validates only post `verse_type`; service-level add adds the self-verse `verse_id` guard, but the persisted board itself is still not instance-native (`verseModel.js:2656-2683`, `verseService.js:14256-14260`).
- Board share is a separate `board` share type over `verse_boards`; it builds `?board=` destinations, which conflicts with Collection Atlas using `/board` as the route (`shareTypes.js:9-15`, `shareService.js:253-270`).

Observed legacy risk:

- `getBoardDetail` returns `ownerSubAccId`, but `verseService.getBoardDetail` checks `board?.subAccId`, `board?.subaccount_id`, or `board?.subAccountId` before loading owner privacy (`verseModel.js:2476-2483`, `verseService.js:13981-13985`). That means the owner profile privacy check may be skipped for board detail. This is outside the requested task and should not block Collection Atlas if Atlas does not reuse boards.

Recommended legacy stance:

- Keep `verse_boards` for existing board UI/share behavior.
- Do not hide or delete old boards globally.
- Do not wire `collection_atlas` to `verse_boards`.
- Avoid `?board=` in Collection Atlas query state. Use `focusPostId` for entries, and if section routing is needed use `?section=<sectionKey>`.
- Optional future import: owner can select legacy boards and convert their post items into atlas entries or sections. This should be a one-way import/conversion, not shared storage.

## 7 Catalog / Compiler Fit

Current base archetype:

- `boards_collections` exists with label `Boards / Collections`, default surface `board`, gallery style, archival tone, and collection-first posture (`diversityCatalog.cjs:390-419`).
- Its base region policy is three-region with navigation, board canvas, and collection meta (`diversityCatalog.cjs:420-429`).
- Base feed route mode is `boards_preview`, and board route mode is `immersive` (`diversityCatalog.cjs:410-412`).

Needed catalog definition:

- Add `recipes.collection_atlas` under `boards_collections`.
- Use `key: "collection_atlas"`, `label/userFacingName: "Collection Atlas"`, `archetypeKey: "boards_collections"`, `shellKind: "collectionAtlas"`, `defaultSurfaceKey: "board"`, and `defaultSurfaceLabel: "Atlas"`.
- Declare one-region region policy with accepted block roles including `collectionAtlas`.
- Declare primitive binding:

```js
primitiveBindings: {
  collectionAtlas: {
    workContentFamily: "text_image",
    layoutFamily: "masonry",
    focusMode: "contextual",
    sort: "latest",
    resourceScope: { scopeType: "verse", scopeId: null },
    metadataPath: "metadata.collectionAtlas",
    facets: ["section", "tags", "featured", "pinned"],
    features: {
      featuredEntries: true,
      sectionFilters: true,
      tagFilters: true,
      sourceShelf: true,
      savedImport: false,
      socialEngagementChrome: false
    }
  }
}
```

Needed compiler behavior:

- Add `isCollectionAtlasRecipe` analogous to `isReaderRecipe`/`isShowcaseRecipe`.
- Add `collectionAtlasFeature` emitting a `collectionAtlas` block with `metadataPath: "metadata.collectionAtlas"`, `resourceScope: { scopeType: "verse", scopeId: null }`, topic/section presets, variant, starter, and endpoint `/verses/feed`.
- For the `/board` route, emit only the full-bleed `collectionAtlas` block. Do not emit `grungeBoard`, generic recent feed, or discovery rails for this recipe.
- Preserve base `grungeBoard` behavior for non-recipe `boards_collections`.
- Make `manifest.runtime.defaultSurface` resolve to `board`.
- Add command panel capabilities explicitly. Without declaration, non-channel/non-single-room recipes do not get setup/design/stats by default (`compiler.cjs:1210-1236`).

Recommended command capabilities:

```js
commandPanelCapabilities: {
  navigation: true,
  communication: false,
  resources: true,
  recipe: true,
  owner: true,
  moderation: true,
  support: true,
  stats: true,
  design: true,
  setup: true,
  verse: true,
  diagnostics: true,
  rooms: false,
  channels: false,
  chat: false,
  gathering: false,
  discovery: false
}
```

Required compiler/catalog tests:

- `boards_collections.collection_atlas` is declared and resolves without unknown-recipe warning.
- Compiled default surface is `/board`.
- `/board` contains `collectionAtlas` and not `grungeBoard`.
- Base `boards_collections` without recipe still compiles `grungeBoard`.
- `collectionAtlas` block data contains `recipeKey`, `metadataPath`, `resourceScope`, variant, starter, and section presets.
- `manifest.runtime.commandPanel.recipeKey` is `collection_atlas`.
- Full-bleed registration exists in frontend.

## 8 Frontend Surface Fit

Use a dedicated full-bleed `CollectionAtlasBlock`.

Patterns to reuse:

- Reader/Showcase full-bleed route shell: no card chrome, block owns masthead, views, setup strip, detail view, and resource shelf.
- Pure adapter pattern: add `collectionAtlasEntry.js` equivalent to `readerWork.js`/`showcaseWork.js`.
- Resource shelf pattern: list `verse.library`, open files through Resource Core access, never render signed URLs from metadata.
- Setup strip pattern: data-backed setup completions where possible; owner-only.
- Runtime action bridge pattern: `COLLECTION_ATLAS_RUNTIME_ACTION` from command provider to a `rora:collection-atlas-action` window event.
- Focus pattern: capture `focusPostId` at mount before parent route cleanup, as Showcase had to do (`showcaseWallBlock.jsx:207-220`).

Patterns not to reuse:

- Do not extend `grungeBoard`; it is static/legacy board UI and not a recipe runtime.
- Do not copy Showcase’s gallery wall metaphor. Atlas needs a collection/index/map/research-board metaphor, not framed works on a wall.
- Do not copy Reader’s longform archive layout as-is; Atlas entries are mixed media/reference cards.
- Do not put the primary surface inside card chrome.

Minimum expected views:

- Atlas home: featured/pinned entries, section map, recent additions, source/resource shelf affordance.
- Section view: one section at a time with section label, count, tags, sort/filter, and entry grid/list.
- Entry detail: title, note, media/cover, source/credit, tags, section, attached resources, visibility and edit controls for managers.
- Compose/edit: title, note, section label/key, tags, source fields, visibility, resources, media, pin/feature.
- Source/library view: Resource Core library with Atlas context.
- Setup view/strip.

Card requirements:

- Show title, note snippet, section, tags, source label or source type, credit where useful, resource count, and pin/feature marker.
- Use cover media when available; otherwise use an intentional non-empty type treatment for note/link/resource entries.
- Do not make it a Pinterest clone. Sections should feel like atlas regions/index plates, not just masonry image pins.
- Support text-only/link/resource entries without broken empty media wells.

Mobile requirements:

- One-column detail and card flow.
- Section/tag controls must not overflow horizontally without scroll affordance.
- Buttons must keep text inside their bounds.
- No overlapping setup strip, command panel, section nav, or detail view.
- Use icons/tooltips where appropriate.

## 9 Resource / Library Fit

Resource Core is sufficient for MVP.

Evidence:

- Resource types are `link`, `text`, `file`, `image`, and `pdf` (`verseResourcesCore.js:1`).
- Visibility is exactly `owner_only`, `members`, `public` (`verseResourcesCore.js:2`, `verseResourceSchemas.js:14`).
- Backend scopes are `verse`, `channel`, `open_hours`, `open_hours_cadence`, and `hearth`; `verse` is the verse-wide library and omits `scope_id` (`verseResourceSchemas.js:17-32`).
- Resource API is authenticated and verse-scoped (`verseResourceRoutes.js:16-27`).
- Private/member files are opened through signed access and public files use permanent URLs only when explicitly public (`verseResourcesCore.js:26-35`, `verseResourcesCore.js:206-212`).
- Resource packs always resolve `verse.library` (`resourcePackPlacementResolver.js:82-84`).
- Reader and Showcase starter packs use `verse.library` only and introduce no new recipe-specific resource scope (`resourcePackRegistry.js:313-390`).

Recommended Atlas resource behavior:

- Use `verse.library` only.
- Store attached resource IDs in `metadata.collectionAtlas.resourceIds`.
- Store optional cover resource ID in `metadata.collectionAtlas.coverResourceId`.
- Do not store signed URLs, storage keys, public URLs, or resource bodies in entry metadata.
- In cards, do not resolve/open file URLs automatically. Open only on explicit click via `getResourceAccess`.
- For public/share views, do not show private resource titles or thumbnails unless Resource Core returns them for that viewer.

Direct URL vs Resource Core link:

- Allow `sourceUrl` as a simple citation field for an entry.
- Do not pretend `sourceUrl` has Resource Core privacy or lifecycle semantics.
- If the source is a reusable/private material, store it as a Resource Core `link` and attach its resource ID.
- A later composer convenience can offer “also save this URL to the library,” but that is not required for MVP.

Starter resource pack:

- Add a generic official `collection-atlas-starter-kit` compatible with `boards_collections` + `collection_atlas`.
- Keep it text/link only and `owner_only` by default.
- Place every item in `verse.library`.
- Do not add variant-specific resource scopes.
- Variants can supply section presets and copy; variant-specific packs can wait until usage proves the need.

Suggested starter pack items:

- `atlas-brief-template`: what this atlas is collecting and why.
- `section-plan-template`: section names and criteria.
- `source-log-template`: source title, URL/file, creator, date accessed, note.
- `credit-rights-checklist`: attribution and reuse reminders.
- `first-entry-checklist`: entry title, note, section, tags, source, visibility.
- `saved-import-notes`: how to triage saved items before importing later.

## 10 Saved Content Import Fit

Saved-content import is feasible, but should not be in the MVP critical path.

Current saved content behavior:

- Saved content stores normalized identity and display snapshots so saved lists can render without re-fetching originals (`savedContentService.js:1-7`).
- Saved rows include `content_id`, `content_type`, `source_verse_key`, snapshots, author fields, and `nav_target` (`savedContentService.js:57-68`, `savedContentService.js:197-210`).
- The main saved endpoint is authenticated, user-global, and mounted at `/rora/main/saved` (`mainController.js:875-879`).
- Self-verse content delivery builds saved nav targets with instance slug, post ID, verse ID, template key, recipe key, and default surface (`contentDeliveryService.js:269-288`).

What can be done with existing APIs:

- A Collection Atlas owner can fetch their own saved rows from `/rora/main/saved`.
- The frontend can map a saved row snapshot into a draft atlas entry: title from `titleSnapshot`, media hint from `mediaSnapshot`, source type `saved`, source label from author/source, source URL/nav target from `navTarget`, and note blank.
- The actual atlas entry should still be created as a new post with `metadata.collectionAtlas`.

Why import should be deferred:

- Saved content is not verse-scoped and not recipe-scoped.
- Snapshots may be stale.
- Original content permissions may have changed.
- A saved row can point to private content, deleted content, or another verse.
- Importing should not bypass visibility checks or leak private source data.

Recommended future import design:

- Add owner-only “Import saved item” flow after basic entry create/edit is stable.
- Treat saved import as conversion into a new atlas post, not a live reference.
- Preserve provenance fields: `sourceType: "saved"`, `sourceLabel`, `sourceUrl` or structured `sourceNavTarget`, maybe `importedFromSavedId` only if a durable contract is needed.
- If high confidence is required, add a backend resolver endpoint to re-check the saved source before import.

## 11 Share / Focus Fit

Entry-level share should reuse `verse-post` with `focusPostId`.

Evidence:

- `verse-post` shares route to `/verse/<verseSlug>/<defaultSurface>?focusPostId=<id>` (`shareService.js:189-250`).
- Public post share is gated by visibility; non-public posts are not shareable (`shareService.js:335-345`).
- Reader and Showcase enrich post share metadata through recipe-specific helpers (`shareService.js:468-482`).
- `verseNav` generic focus handling currently skips Reader and Showcase only; without adding Collection Atlas, `focusPostId` on `/board` would open the generic aesthetic post focus instead of the atlas entry detail (`verseNav.jsx:4938-4976`).
- Showcase had to capture `focusPostId` at mount because route cleanup can remove query params before the block reads them (`showcaseWallBlock.jsx:207-220`).

Required Collection Atlas share work:

- Add `buildCollectionAtlasShareFields(metadata)` in the metadata helper.
- Import it in `shareService.js` and prefer Atlas title/note/source label for `verse-post` shares.
- Keep share type as `verse-post`; do not add `collection-entry` share type for MVP.
- Add `collection_atlas` to the recipe guard in `verseNav` so the block owns focused entry rendering.
- In `CollectionAtlasBlock`, capture the initial `focusPostId` at mount and open Entry Detail once works/entries load.

Whole-atlas share:

- Use route copy/link share to `/verse/<slug>/board`.
- Do not add a new backend share type for whole-atlas MVP.
- Section share can defer. If added later, use `/board?section=<sectionKey>`, not `?board=`.

Privacy rules:

- A public atlas entry can be shared.
- Member/private entries cannot be publicly shared.
- Attached private resources must not be included in share previews.
- Entry share preview may include title/note/source label, not Resource Core signed URL or private file metadata.

## 12 Commands / Setup Fit

Add a dedicated recipe provider:

- File: `rora-frontend/src/commands/providers/collectionAtlasCommands.js`
- Registry: add `collection_atlas` to `RECIPE_COMMAND_PROVIDERS` and label map in `recipeProviderRegistry.js`.
- Runtime intent: `COLLECTION_ATLAS_RUNTIME_ACTION`
- Window event: `rora:collection-atlas-action`

Recommended command list:

| Command ID | Label | Group | Role | Runtime action |
| --- | --- | --- | --- | --- |
| `collection-atlas:new-entry` | Add atlas entry | recipe | owner | `new-entry` |
| `collection-atlas:open-atlas` | Open atlas | navigation/recipe | all | `open-atlas` |
| `collection-atlas:open-sections` | Browse sections | recipe | all | `open-sections` |
| `collection-atlas:open-sources` | Open sources | resources | member+ | `open-sources` |
| `collection-atlas:add-source` | Add source | resources | mod+ | `add-source` |
| `collection-atlas:manage-sections` | Manage sections | recipe | owner | `manage-sections` |
| `collection-atlas:share-atlas` | Share atlas | navigation | all | `share-atlas` |
| `collection-atlas:view-setup` | Open setup checklist | setup | owner | `view-setup` |

Resource commands:

- Reuse global `resources:open-library`, `resources:add-link`, `resources:add-text`, `resources:upload-public-file`, and `resources:import-pack` where possible.
- The global Resource provider already handles manager/member/visitor gating and uses the Command Panel resources section (`resourceCommands.js:41-168`).
- The Atlas provider should not duplicate Resource Core management commands unless it is only adding recipe-specific navigation language.

Setup tasks:

Recommended first-run tasks:

- `add-atlas-description`: acknowledgement/config-backed.
- `add-first-entry`: data-backed, true when at least one Atlas entry exists.
- `create-first-section`: data-backed, true when an entry has a non-default section key.
- `add-first-source`: data-backed, true when at least one Resource Core resource exists or an entry has attached resource IDs.
- `pin-or-feature-entry`: data-backed, true when any entry has `pinned` or `featured`.
- `import-starter-kit`: data-backed if resource import history is available; otherwise completion on successful import command.
- `share-atlas`: acknowledgement on copy/share action.

Existing setup infrastructure:

- `verseNav` sends `COMPLETE_SETUP_TASK` to `/verses/:id/setupTasks/:taskKey/done` (`verseNav.jsx:3126-3136`).
- Backend completion is owner-only and persisted through `verse_setup_tasks` helper when available (`verseService.js:16800-16846`).
- `recipeState` returns setup tasks and other recipe state in one authenticated call (`verseService.js:17209-17328`).
- Runtime commands surface pending setup tasks for owners (`runtimeCommands.js:17-37`).

Required command/setup tests:

- Provider returns exactly actions handled by the block; no fake commands.
- Owner/mod/member/visitor role gates match command expectations.
- Runtime bridge dispatches `rora:collection-atlas-action`.
- Setup task completion is data-backed where possible and idempotent.
- Resource import/add source commands open the existing Resource Core UI.

## 13 Variant / Starter Recommendation

Ship exactly three variants for MVP:

1. `moodboard_studio`
   - Label: Moodboard Studio
   - Best for visual inspiration, materials, palettes, spatial references, style boards.
   - Section presets: Palette, Texture, Shape, Scenes, References.
   - Default tone: visual, tactile, image-friendly.

2. `reference_library`
   - Label: Reference Library
   - Best for durable source libraries, reading/source collections, people/places/terms.
   - Section presets: Sources, People, Places, Terms, Open Questions.
   - Default tone: organized, archival, readable.

3. `research_collection`
   - Label: Research Collection
   - Best for evidence, decisions, notes, examples, field captures, links.
   - Section presets: Evidence, Notes, Papers, Leads, Decisions.
   - Default tone: analytical, source-forward, mixed media.

Deferred variants:

- `style_sourcebook`: too close to `moodboard_studio` for MVP.
- `visual_research`: overlaps moodboard and research.
- `field_notes_atlas`: useful but narrower than research collection.
- `product_references`: better as future starter/section preset, not a top-level MVP variant.

Starter pack strategy:

- One generic `collection-atlas-starter-kit` in MVP.
- Variant-specific section presets in the catalog definition.
- Later, variant-specific packs can be added if users need tailored templates.

## 14 Risks / Unknowns

Highest implementation risks:

- Metadata persistence: if Collection Atlas is not added to create/update merge paths, entries will silently lose metadata on update.
- Focus/share: if `verseNav` generic focus is not guarded for `collection_atlas`, public entry links will land in generic post focus instead of the atlas entry view.
- Public/private resources: entry cards must not leak private resource titles, storage keys, public URLs, or signed URLs.
- Text-only entries: if the composer does not send caption/media, create will fail unless a Collection-specific no-content exception is added.
- `/board` route and `?board=` query conflict: Atlas should not use `?board=` for its own state because legacy board share already owns it.
- Legacy board temptation: reusing `verse_boards` looks convenient but would import instance identity and resource-model mismatches into the new recipe.
- Saved import: saved snapshots are useful but stale and user-global; import must be conversion, not live source of truth.
- Feed V2 filtering: if Atlas forces `text_image`, generic feed filters must still return entries. The block should fetch by verse/recipe metadata and not rely only on generic feed card semantics.
- Setup truthiness: setup completion should come from entries/resources/import history where possible, not click-only local optimism.

Open unknowns for design:

- Should section management be implicit from entry metadata only, or should the UI expose a lightweight section manager that edits section presets in local block state/catalog config? MVP recommendation: implicit from entries plus catalog presets.
- Should the source URL be visible on public entry cards or only in detail? Recommendation: detail by default; card only if compact and non-overflowing.
- Should `featured` and `pinned` both have visible controls in MVP? Recommendation: yes, but keep controls simple.
- Should saved import be in the first design pass? Recommendation: show a future owner action, but do not block MVP on it.

## 15 Questions For Claude Design

Use these to shape the design phase:

1. What is the core visual metaphor: atlas map, index table, research board, or source cabinet?
2. How should sections appear on the first screen without becoming generic filter chips?
3. What is the visual language for text-only/link-only/resource-only entries so they feel intentional?
4. Where should `featured` entries live: hero band, section spotlight, or pinned lane?
5. How should `pinned` differ visually from `featured`?
6. Should section labels be edited inline from the compose flow only, or through a manage-sections panel?
7. How much source provenance belongs on cards versus detail view?
8. What should a public visitor see when an entry references private resources?
9. Should owner controls live in a top toolbar, contextual card menu, or command panel only?
10. What is the mobile section navigation pattern: top tabs, drawer, sticky segmented control, or bottom sheet?
11. Should the empty state start with section presets, starter pack import, or “add first entry”?
12. Should saved import appear as a disabled/future affordance, or be absent until implemented?

## 16 Handoff Packet For ChatGPT

Recommended final recipe definition:

- Archetype: `boards_collections`
- Recipe key: `collection_atlas`
- Product name: `Collection Atlas`
- Default route: `/board`
- Primary block: `collectionAtlas`
- Metadata path: `metadata.collectionAtlas`
- Projection key: `collectionAtlas`
- Entry storage: post-backed `rora_posts`
- Resource storage: existing Resource Core `verse.library`
- Share: existing `verse-post` + `focusPostId`
- Commands: dedicated provider + runtime bridge, reusing Resource commands.
- Starter: generic `collection-atlas-starter-kit`
- Variants: `moodboard_studio`, `reference_library`, `research_collection`

Implementation checklist for next phases:

- Add `collectionAtlasMetadata.js` pure helper and tests.
- Wire `createAestheticPost` and `updateAestheticPost` to preserve/merge `metadata.collectionAtlas`.
- Add feed item/list projection enrichment for `collectionAtlas`.
- Add share enrichment for Atlas entries.
- Add catalog recipe under `boards_collections.recipes.collection_atlas`.
- Add compiler full-bleed `/board` route branch and `collectionAtlasFeature`.
- Add frontend `CollectionAtlasBlock` and pure entry adapter.
- Add block registration and full-bleed allowlist entry.
- Add command provider and runtime event bridge.
- Add Resource Pack registry entry for `collection-atlas-starter-kit`.
- Add `verseNav` focus guard/capture behavior for `collection_atlas`.
- Add focused contract tests and one Playwright acceptance pass after implementation.

Acceptance gates from `docs/parking3.md`:

1. Rough definition audited: PASS.
2. Recommended metadata contract defined: PASS.
3. `metadata.collectionAtlas` vs alternatives answered: PASS, use `metadata.collectionAtlas`.
4. Post-backed vs resource-backed entry decision made: PASS, post-backed entries with resource attachments.
5. New reusable system decision made: PASS, defer Recipe Item Graph.
6. Legacy boards decision made: PASS, do not reuse canonical; import-only/defer.
7. Catalog/compiler fit audited: PASS.
8. Frontend surface fit audited: PASS.
9. Resource/library fit audited: PASS.
10. Saved import fit audited: PASS.
11. Share/focus fit audited: PASS.
12. Commands/setup fit audited: PASS.
13. Variants/starters recommended: PASS.
14. Risks and unknowns listed: PASS.
15. Claude Design questions listed: PASS.
16. Handoff packet included: PASS.

Final recommendation: proceed to final recipe definition and Claude Design brief with MVP scoped to post-backed Collection Atlas entries, `metadata.collectionAtlas`, Resource Core `verse.library`, a new full-bleed `collectionAtlas` block, and no new database table/resource scope in the first build.
