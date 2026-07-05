# Boards Collections Recipe Phase -1A Archetype + Systems Recon

Status: complete
Date: 2026-07-02
Branch: `main`
Commit inspected: `3832c64d`
Requested output: recon-only report for a future `boards_collections` recipe build.

## 0. Scope

This was a read-only systems reconnaissance pass for the next likely recipe under the `boards_collections` archetype.

Scope honored:

- No backend source was changed.
- No frontend source was changed.
- No catalog/compiler behavior was changed.
- No tests were changed.
- No migration files were created.
- No live SQL was run.
- The only created artifact is this report at `docs/recipes/boards-collections/reports/phase_minus1a_archetype_systems_recon.md`.

Repo state note:

- The worktree already had `docs/parking3.md` modified before this report was written. I treated it as user-provided instruction state and did not edit it.

Primary instruction source:

- `docs/parking3.md` requested a recon-only phase for archetype `boards_collections`, including catalog/compiler state, board systems, saved content, Resource Core, feed/media, sharing/focus/public landing, commands/setup/recipe state, frontend precedents, candidate recipe evaluation, first-pass recipe definition, second-pass questions, risks, and acceptance gates.

## 1. Executive Verdict

Recommended recipe key: `collection_atlas`.

Recommended product name: Collection Atlas.

Working definition:

> Collection Atlas is a collection-first self-verse recipe where posts, references, links, files, notes, and visual media become curated atlas entries grouped by sections, tags, and intent. It should feel like a living map of what a person or group is collecting and why, not just a Pinterest clone or a social feed with save buttons.

MVP feasibility: high, if the first version is built on existing posts, Feed V2, metadata, Resource Core, command providers, setup tasks, and `verse.library`.

Do not use the existing `verse_boards` model as the canonical recipe backbone for MVP. It is useful legacy infrastructure and can inform the UX, but it is post-only, keyed by `verse_type`/subaccount, not a clean instance-native collection schema, and does not support arbitrary resource/link/text items, sections, annotations, or board-level recipe state.

Recommended MVP storage stance:

- Use existing `rora_posts` rows for atlas entries.
- Add a guarded recipe metadata contract, tentatively `metadata.collectionAtlas`.
- Project a sanitized top-level `collectionAtlas` object in feed list and feed item responses, following Reader and Showcase patterns.
- Use Resource Core `verse.library` for files, PDFs, links, images, and text-note materials.
- Store resource references on atlas item metadata as resource IDs, with Resource Core still owning access and signed URLs.
- Add no new tables and no new Resource Core scopes for MVP.

Primary risk:

- The current archetype has a board-shaped placeholder surface, but not a recipe-grade product system. A build that simply skins `grungeBoard` or reuses `verse_boards` will likely ship a shallow board page instead of a meaningful collection recipe.

## 2. Current `boards_collections` Archetype Truth

`boards_collections` exists as a base archetype.

Observed compiler catalog facts:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:390-429` defines `boards_collections` with label `Boards / Collections`, purpose `Collection-first board world with supporting feed context`, best use `Moodboards, archives, collection spaces, reference worlds`, and default surface `board`.
- The archetype defaults to style profile `gallery`, tone `archival`, layout preset `three_region`, quiet navbar, drawer enabled, feed family `image_dominant`, and feed sort `latest`.
- Feature defaults are boards enabled, chat disabled, discovery rail enabled, and gathering disabled.
- Feed route mode is `boards_preview`; board route mode is `immersive`.
- Region policy is three-region: left navigation, center board canvas, right collection meta.
- Shared data hints are `boardIndex` and `collectionStats`.

Builder presentation facts:

- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:130-173` presents this archetype as `Collection Verse`, with copy about boards, curated sets of posts, pinned references, and a shared visual archive.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:2189-2193` lists a roadmap-only planned recipe named `Reference Library` with summary `A collection-first archive with tagged boards`.
- The roadmap comment at `builderPresentationCatalog.cjs:2169-2173` states these entries are pure copy and do not unlock compiler behavior.
- `rora-frontend/src/verseBuilderCatalog.js:72-91` mirrors the archetype in the frontend static fallback with capabilities `boards-heavy`, `archive-first`, and `feed-secondary`.

Current recipe truth:

- There is no implemented recipe under `boards_collections`.
- `backend-logic/verseArch/templateCompiler/compiler.cjs:83-93` warns and falls back to the base archetype when a selected recipe key is not declared.
- Special recipe branches currently exist for soft-presence recipes, Reader, and Showcase. There is no Collection/Boards recipe branch.

Implication:

The repo has a strong archetype intent and builder copy, but no recipe identity, variants, setup checklist, metadata contract, dedicated block, command provider, or starter pack for a collection recipe.

## 3. Current Compiled Board Route Truth

The current route is a board-shaped generic composition.

Compiler behavior:

- `compiler.cjs:2265-2305` handles feed route mode `boards_preview` by cloning `grungeBoard` into the center with title `Collections`, then placing a secondary recent-posts feed on the right.
- `compiler.cjs:2772-2827` builds the `/board` route by cloning `grungeBoard` into the center with title `Collections` when route mode is immersive, plus discovery on the left and recent posts on the right.
- `templates/aesthetic_club.cjs:330-333` allowlists `grungeBoard` with only `ui.title` configurable and `data.verseType` locked.
- Feed V2 layout families in `templates/aesthetic_club.cjs:42-61` are `column`, `masonry`, and `grid`; there is no real `board_grid` family in the template contract.

Frontend behavior:

- `rora-frontend/src/blocks/features/grunge/grungeBoardBlock.jsx:5-134` renders static seed pins and lanes with Unsplash images unless `data.pins` is supplied. It is not backed by the board API.
- `rora-frontend/src/verseNav.jsx:2061-2067` handles `OPEN_GRUNGE_BOARD` by navigating to `/board` if the route exists.
- `rora-frontend/src/blocks/blockPayload.js:157` registers `grungeBoard`.

Implication:

The current board route proves the archetype can land on a board surface, but the surface is placeholder-level. It should not be treated as the recipe implementation.

## 4. Existing Board System Maturity

The board backend is real, but narrow.

Routes:

- `backend-logic/verseArch/verseController.js:375-395` exposes board endpoints:
  - `GET /verses/posts/:postId/saves`
  - `GET /verses/users/subacc/:subAccId/saved`
  - `GET /verses/boards`
  - `GET /verses/boards/my-saves`
  - `GET /verses/boards/:boardId`
  - `POST /verses/boards`
  - `PATCH /verses/boards/:boardId`
  - `DELETE /verses/boards/:boardId`
  - `POST /verses/boards/:boardId/items`
  - `DELETE /verses/boards/:boardId/items/:postId`

Schemas:

- `createBoardSchema.js:3-10` accepts `verseType`, `name`, optional `description`, and optional `isPrivate`.
- `addPostToBoardSchema.js:3-8` accepts `verseType` and numeric `postId`.
- There is no schema support for `verseId`, arbitrary resources, external links, text notes, sections, annotations, or item kinds.

Model behavior:

- `verseModel.js:2409-2488` loads board detail from `verse_boards`, validates `verse_type`, blocks private boards for non-owners, and loads post items from `verse_board_items`.
- `verseModel.js:2494-2571` creates a board with `verse_type`, `subaccount_id`, name, description, privacy, and optional cover image columns.
- `verseModel.js:2573-2634` updates board name, description, privacy, and cover image fields.
- `verseModel.js:2636-2650` hard deletes a board.
- `verseModel.js:2656-2717` adds a post to a board after validating the post exists and has matching `verse_type`.
- `verseModel.js:2447-2453` orders items by `sort_index` then `added_at`, but I did not find a user-facing reorder endpoint in the board route set.

Service behavior:

- `verseService.js:13827-13931` lists boards for a subaccount/profile and filters private boards plus post visibility.
- `verseService.js:14032-14102` creates boards and uploads cover images into `verse/${verseType}/boards/${userId}`.
- `verseService.js:14218-14318` adds posts to boards and adds an important self-verse instance guard: when the runtime is a self-verse instance, the post's `verseId` must match the current numeric verse ID.

Frontend board UI:

- `AestheticTabletBoardBlock` fetches `/verses/boards`, `/verses/boards/:boardId`, and renders board list/detail with post media.
- `boardCreation.jsx` supports create/edit board UI with name, privacy, and cover image.
- Board UI is mostly aesthetic/profile/tablet legacy UX, not a self-verse recipe-grade collection surface.

Share:

- `backend-logic/shareArch/shareTypes.js:9-15` includes `BOARD`.
- `shareModel.js:85-139` reads `verse_boards` and `verse_board_items` for public board previews.
- `shareService.js:348-357` blocks private board public shares.
- `shareService.js:547-626` builds a board share payload with preview images from public posts only.
- `shareService.js:224-270` routes board shares to `/verse/<slug>?board=<id>` when possible.
- `ShareLandingPage.jsx:10` treats `board` as auth-gated.

Board system conclusion:

Use existing boards as precedent and optional compatibility/import support, not as the foundation for Collection Atlas MVP.

Why not canonical:

- Items are posts only.
- Storage is tied to `verse_type` and owner subaccount, not clearly to a specific self-verse recipe instance.
- `verseId` safety is enforced in some service paths, not as the board model's primary identity.
- No arbitrary Resource Core items.
- No links/text notes as first-class board items.
- No sections/groups.
- No item annotations beyond the post caption.
- No recipe setup/state/projection.
- Public share exists for whole legacy boards, but not for atlas sections, entries, or resource-backed collection items.

Risk to verify before any reuse:

- `getBoard` receives `ownerSubAccId` from several aliases but not `ownerSubAccId`, while the model returns `ownerSubAccId`. That may mean an owner profile privacy check is skipped in that branch. This was not changed in this recon, but it should be audited if board sharing or privacy is reused.

## 5. Saved Content System

Saved content is a user-global bookmark/snapshot service, not a collection model.

Backend facts:

- `backend-logic/roraArch/services/savedContentService.js:1-7` says it saves Main-native and verse-origin content with normalized identity and display metadata snapshots.
- `savedContentService.js:28-78` toggles rows in `saved_content` by `user_id`, `content_id`, and `content_type`.
- The save payload supports `sourceVerseKey`, `sourceSubaccountId`, title/media/author snapshots, and `navTarget`.
- `savedContentService.js:85-113` lists the current user's saved content ordered by `saved_at`.
- `savedContentService.js:154-174` supports profile-visible saved content, with privacy checked by caller.
- `backend-logic/roraArch/mainController.js:877-879` mounts `/rora/main/saved/toggle`, `/rora/main/saved`, and `/rora/main/saved/check`.

Frontend/nav facts:

- `rora-frontend/src/main/contracts/contentPacket.js:100-113` builds save toggle payloads from content packets.
- `backend-logic/roraArch/services/contentDeliveryService.js:249-288` builds self-verse nav targets with instance slug, surface, `postId`, `verseId`, template key, recipe key, and default surface.

Saved-content conclusion:

Saved content can be useful as an import/source picker for Collection Atlas, especially for "add from saved" workflows. It should not be used as canonical recipe storage because:

- It is user-private/global, not verse-owned.
- It is a saved snapshot, not a curated public/shared structure.
- It has no section/order/annotation model.
- It does not own Resource Core permissions or collection membership.

## 6. Resource Core, Library, and Packs

Resource Core is mature and should be reused heavily.

Backend model/service facts:

- `verseResourceModel.js:1-8` is the single DB layer for `verse_resources` and `verse_resource_links`, scoped by `verse_id`, with no cross-verse read/write path.
- `verseResourceModel.js:18-26` shows resources carry `recipe_instance_id`, type, title, description, URL/storage fields, visibility, status, moderation status, metadata, and link fields including scope, label, note, sort index, and pinned.
- `verseResourceSchemas.js:14-32` allows visibility `owner_only`, `members`, and `public`; resource types from the registry; and scope types `verse`, `channel`, `open_hours`, `open_hours_cadence`, and `hearth`.
- `verseResourceSchemas.js:17-25` documents `verse` as the verse-wide library scope with null `scope_id`. There is no `board`, `collection`, `atlas`, `section`, or `work` scope.
- `resourceTypeRegistry.js:11` defines resource types `link`, `text`, `file`, `image`, and `pdf`.
- `verseResourceService.js:1-14` documents the current storage stance: public files keep public URLs; members/owner-only files live in private storage and open only through short-lived signed URLs after permission checks.
- `verseResourceService.js:333-408` implements the permission-gated access endpoint and mints signed URLs only after `canViewResource` passes.

Routes/client:

- `verseResourceRoutes.js:16-27` mounts authenticated list/create/get/access/update/archive/delete and link attach/detach endpoints under `/verses/:id/resources`.
- `verseResourceRoutes.js:33-45` provides adapter reads for channel, Open Hours, Open Hours cadence, and Hearth scopes.
- `rora-frontend/src/api/verseResourcesCore.js:1-15` mirrors the same scope list; there is no collection/board scope on the client.
- `rora-frontend/src/api/verseResourcesCore.js:26-35` carries the public/private storage UX copy.

Frontend shelf precedents:

- `ReaderReferenceShelf.jsx:1-9` renders `verse.library` resources and never renders signed URLs directly. The parent opens resources through Resource Core access.
- `ShowcaseMaterialsShelf.jsx:1-15` uses the same `verse.library` pattern for Showcase materials.

Resource packs:

- `resourcePackPlacementResolver.js:82-84` always resolves `verse.library` to scope type `verse`, scope ID `null`.
- `resourcePackPlacementResolver.js:167-182` supports `library_only` import mode that forces all pack items to `verse.library`.
- `resourcePackRegistry.js:313-374` defines Reader's starter kit as Verse Library only, with no recipe-specific resource scope.
- `resourcePackRegistry.js:376-470` defines Showcase Wall's starter kit as Verse Library only, again with no work/exhibit scope.

Resource conclusion:

Collection Atlas MVP should use `verse.library` as its inventory/reference shelf and starter-pack destination. Do not add a new Resource Core scope for boards/collections in MVP.

If a later phase needs item-scoped resource ordering, use post metadata references first. Add a new scope only if it is proven necessary for access, moderation, or reusable placement semantics.

## 7. Feed, Post, and Media Contract

The Feed V2/post layer can support an MVP collection recipe with recipe metadata.

Current Feed V2 facts:

- `verseService.js:3924-3931` allows content families `text_only`, `text_image`, `image_dominant`, `video_long`, and `video_short`; layout families `column`, `masonry`, and `grid`; and focus modes `reader`, `contextual`, `gallery`, `watch`, and `rail`.
- `verseService.js:3973-3983` adds camelCase Feed V2 aliases and `mediaUrls`.
- `verseService.js:3992-4020` validates Feed V2 fields and rejects unknown values.
- `verseService.js:10270-10281` enriches feed list items with metadata/visibility only for Reader and Showcase recipes. Non-recipe feeds are untouched.
- `verseService.js:11552-11625` enriches feed item responses for Reader and Showcase so focus routes can open recipe-specific views.
- The requested path `rora-frontend/src/api/verseApi.js` does not exist in this repo. Current frontend API equivalents are feature-local axios calls plus focused clients such as `rora-frontend/src/api/verseResourcesCore.js` and `rora-frontend/src/api/resourcePacksCore.js`.

Create/update precedent:

- `createAestheticPost` in `verseService.js:12050-12136` shows the current pattern:
  - Server-side manifest guard, not client-trusted recipe key.
  - Normalize recipe metadata.
  - Validate same-verse resource IDs.
  - Persist recipe metadata under the post's `metadata` object.
  - Force recipe Feed V2 semantics.
- `readerMetadata.js:1-20` documents the Reader contract: metadata under `metadata.reader`, no new table, no new scope, same-verse resource validation, Resource Core still gates access.
- `showcaseMetadata.js:1-24` mirrors that pattern for `metadata.showcase`.

Collection implication:

The collection recipe should add a metadata helper analogous to Reader/Showcase, tentatively:

- File: `backend-logic/verseArch/recipes/collectionAtlasMetadata.js`
- Metadata path: `metadata.collectionAtlas`
- Top-level projection: `collectionAtlas`
- Recipe key: `collection_atlas`
- Archetype key: `boards_collections`

Potential MVP metadata fields:

- `kind`: likely `entry`
- `title`
- `note` or `annotation`
- `sectionKey`
- `sectionLabel`
- `tags`
- `sourceLabel`
- `sourceUrl`
- `featured`
- `pinned`
- `sortIndex`
- `resourceIds`
- `coverResourceId`

Open point:

Purely resource-backed cards without caption/media may require a create-post exception similar to Reader. For MVP, the simpler boundary is: atlas entries are posts with caption and/or media, while resource-only items live in the Resource Library shelf and can be attached to entries by ID.

## 8. Share, Focus, and Public Landing

Current share support covers posts and legacy boards, not a recipe-specific collection atlas.

Facts:

- `shareTypes.js:9-15` supports `post`, `verse-post`, `board`, `profile`, and `tracker`.
- `shareService.js:183-205` documents in-app destinations:
  - `verse-post` routes to `/verse/<verseSlug>/<defaultSurface>?focusPostId=<id>`.
  - `board` routes to `/verse/<verseSlug>?board=<id>`.
- `shareService.js:348-357` blocks private board public shares.
- `ShareLandingPage.jsx:10` makes `post`, `verse-post`, and `board` auth-gated.
- `ShareLandingPage.jsx:55-74` resolves `verse-post` and `board` destinations from share payloads.
- `verseNav.jsx:505-510` parses `focusPostId` and `board`/`boardId` query params.
- Reader and Showcase blocks both use `focusPostId` to open recipe-specific work views.

Recommended MVP share stance:

- Item-level share: reuse existing `verse-post` share with `focusPostId`, then have the Collection Atlas block open the atlas entry view.
- Whole-atlas share: use the verse's entry route/default surface link first. Do not add a new public share type unless public preview/SEO cards are explicitly required.
- Legacy board share: leave existing `board` share for `verse_boards`; do not overload it for Collection Atlas unless the recipe intentionally reuses `verse_boards`.
- Section share: defer. Existing share infrastructure has no section/collection object type.

## 9. Commands, Setup, and Recipe State

The command/setup foundation exists, but there is no provider for a boards recipe yet.

Command registry facts:

- `commandRegistry.js:140-160` composes global, archetype, recipe, member, resources, manifest, and runtime providers.
- `recipeProviderRegistry.js:23-29` registers providers only for `channel_hub`, `hearth`, `open_hours`, `reader`, and `showcase_wall`.
- A new collection recipe would need one provider line and a provider file, following the registry contract.

Command-panel compiler facts:

- `compiler.cjs:1148-1169` emits a command panel contract with groups for navigation, communication, resources, recipe, owner, moderation, support, stats, design, setup, verse, and diagnostics.
- `compiler.cjs:1210-1239` enables navigation, communication, resources, owner, and verse by default, with moderation/support/stats/design/setup enabled for full owner surfaces or when a recipe declares `commandPanelCapabilities`.

Resource commands:

- `resourceCommands.js:41-168` already exposes `Open resource library`, search, storage note, status, add resource, add link, add text, upload file, and import starter pack for self-verse/recipe contexts.
- This means Collection Atlas does not need a custom resource management surface for MVP.

Reader/Showcase command precedent:

- `readerCommands.js:20-24` bridges recipe commands through `READER_RUNTIME_ACTION`.
- `showcaseCommands.js:27-33` bridges recipe commands through `SHOWCASE_RUNTIME_ACTION`.
- `verseNav.jsx:3200-3232` forwards those intents to mounted full-bleed blocks as window events.

Recipe state facts:

- `recipeInstanceService.js:1-13` owns durable `verse_recipe_instances` rows for recipes.
- `recipeInstanceService.js:93-123` extracts recipe identity from builder config/compiled manifest.
- `recipeInstanceService.js:472-523` creates a recipe instance for new verses when a declared recipe exists.
- `verseService.js:17209-17394` serves `/verses/:id/recipeState` with setup tasks, recipe instance summary, room/channel drift, pins, access requests, and moderation summary.
- `verseService.js:16800-16850` completes setup tasks through a server-backed owner-only endpoint.
- `runtimeCommands.js:17-37` surfaces pending setup task counts to owners.

Collection implication:

Once `collection_atlas` is declared as a real recipe, it can get recipe instance persistence, setup task persistence, Resource commands, runtime setup badges, and a recipe provider. It will not get collection-specific live state unless we add a projection to the frontend block and/or `recipeState`.

Recommended collection commands:

- `collection-atlas:new-entry`
- `collection-atlas:open-atlas`
- `collection-atlas:open-sections`
- `collection-atlas:open-library`
- `collection-atlas:add-reference`
- `collection-atlas:import-pack`
- `collection-atlas:share-atlas`
- `collection-atlas:view-setup`

## 10. Frontend Precedents

The strongest frontend precedent is a full-bleed recipe block with its own internal views.

Full-bleed registration:

- `Verse.jsx:38-47` treats `hybridClubLounge`, `readerArchive`, and `showcaseWall` as full-bleed self-verse blocks with no card chrome.
- `blockPayload.js:141-145` registers `readerArchive` and `showcaseWall`.

Runtime action bridges:

- `readerArchiveBlock.jsx:321-339` listens for `rora:reader-action`.
- `showcaseWallBlock.jsx:506-523` listens for `rora:showcase-action`.
- `verseNav.jsx:3200-3232` dispatches those actions from command intents.

Resource shelf precedent:

- `readerArchiveBlock.jsx:727-740` renders `ReaderReferenceShelf`.
- `showcaseWallBlock.jsx:783-787` renders `ShowcaseMaterialsShelf`.
- Both shelves keep Resource Core as the source of truth and defer opening files to permission-gated access calls.

Recommended frontend shape:

- Add `collectionAtlasBlock.jsx` as a full-bleed block.
- Register `collectionAtlas` in `blockPayload.js`.
- Add `collectionAtlas` to `SELF_VERSE_BLEED_BLOCKS`.
- Use a `collectionAtlasWork/entry` adapter similar to `readerWork.js` and `showcaseWork.js`.
- Internal views should likely include:
  - Atlas home
  - Sections/tags
  - Entry detail
  - Sources/library
  - Setup
  - About/curator note

Do not extend `grungeBoardBlock.jsx` for MVP unless it is explicitly reduced to a transitional compatibility panel. It is static/demo-shaped and not built around recipe data integrity.

## 11. Candidate Recipe Evaluation

### `collection_atlas` - Recommended

Pros:

- Best product fit for "Pinterest-like but more meaningful".
- Avoids naming collision with existing Resource Library.
- Implies curated structure, map/context, and meaning rather than just saved visuals.
- Can cover research boards, moodboards, archives, references, product inspiration, design systems, collecting, and field notes.
- Leaves room for posts and resources without making either the only object type.

Cons:

- Needs clear UI language so "atlas" does not feel too abstract.
- Needs a strong empty state and setup checklist.

Verdict: strongest candidate.

### `collection_map`

Pros:

- Similar to atlas, slightly more direct about mapping.
- Good fit for tagged/sectioned relationships.

Cons:

- Feels more like a diagram/mind-map product than a curated collection surface.
- Less premium/product-like than Collection Atlas.

Verdict: acceptable fallback, weaker than `collection_atlas`.

### `curation_board`

Pros:

- Clear and literal.
- Good for maker/curator workflows.

Cons:

- Too close to the legacy board system.
- Risks reducing the recipe to one board instead of a richer collection world.

Verdict: not recommended as the primary recipe key.

### `reference_board`

Pros:

- Clear use case for designers, researchers, and collectors.
- Matches part of the existing roadmap copy.

Cons:

- Too narrow.
- Collides semantically with Reader's Reference Shelf and Resource Library.
- "Board" again points toward the legacy `verse_boards` system.

Verdict: good variant/starter name, not the base recipe.

### `reference_library`

Pros:

- Already appears in roadmap copy as the planned recipe name.
- Clear archive/reference framing.

Cons:

- Directly collides with `verse.library` and the Resource Library UI.
- Sounds like a storage shelf, not a rich curated recipe.
- Could confuse resources, saved content, and atlas entries.

Verdict: not recommended as final recipe key, though it can remain a starter/variant label.

### `moodboard_studio`

Pros:

- Strong for visual creators and Pinterest-adjacent moodboarding.
- Good starter/variant candidate.

Cons:

- Too narrow for archives, research, references, and collecting.
- Less meaningful for non-visual collections.

Verdict: good starter/variant, not the base recipe.

Recommended naming stack:

- Archetype: `boards_collections`
- Recipe key: `collection_atlas`
- Product label: `Collection Atlas`
- Starter examples:
  - `moodboard_studio`
  - `reference_library`
  - `research_collection`
  - `style_sourcebook`

## 12. Rough First-Pass Recipe Definition

This is not an implementation spec. It is the recommended starting contract for the next phase.

Identity:

- `archetype`: `boards_collections`
- `recipeKey`: `collection_atlas`
- `userFacingName`: `Collection Atlas`
- `recipeLabel`: `Collection Atlas`
- `metadataPath`: `metadata.collectionAtlas`
- `projectionKey`: `collectionAtlas`
- `blockType`: `collectionAtlas`
- `defaultSurface`: `board`

Product promise:

- A curated atlas of collected entries, references, sources, and notes.
- The feed is supporting context, not the product center.
- The collection should remain useful with likes/comments hidden.

Primary object:

- Atlas entry: existing post + `metadata.collectionAtlas`.

Secondary objects:

- Sections/tags: stored in metadata and/or recipe config for MVP.
- References/materials: Resource Core rows in `verse.library`.
- Starter notes/templates: Resource packs into `verse.library`.
- Saved imports: optional workflow from saved content into new atlas entries.

Suggested metadata:

```js
{
  kind: "entry",
  title: "String",
  note: "String",
  sectionKey: "String",
  sectionLabel: "String",
  tags: ["String"],
  sourceLabel: "String",
  sourceUrl: "String",
  featured: false,
  pinned: false,
  sortIndex: 0,
  resourceIds: ["resource-id"],
  coverResourceId: "resource-id"
}
```

Suggested Feed V2 defaults:

- `contentFamily`: `image_dominant`
- `layoutFamily`: `masonry`
- `focusMode`: `gallery`

Potential exception:

- If the recipe must allow text-only/resource-only atlas entries in MVP, add a guarded exception like Reader's text-first path. Otherwise, require caption/media for atlas entries and keep resource-only records in the Resource Library.

Compiler surface:

- Add a `boards_collections.recipes.collection_atlas` definition.
- Add primitive binding for `collectionAtlas`.
- Emit a full-bleed `collectionAtlas` route on `/board`.
- Avoid the current `grungeBoard` placeholder for recipe routes.
- Keep generic feed/recent posts available as an internal section or secondary route, not as the default product.

Resource strategy:

- Use `verse.library` only.
- Add `collection-atlas-starter-kit` with owner-only text templates and optional public example/source links.
- Compatible with `boards_collections` and `collection_atlas`.
- No `collection` Resource Core scope in MVP.

Command strategy:

- Add `collectionAtlasCommands.js`.
- Register `collection_atlas` in `recipeProviderRegistry.js`.
- Bridge through `COLLECTION_ATLAS_RUNTIME_ACTION` to `rora:collection-atlas-action`.
- Reuse Resource commands for resource library management.

Setup task suggestions:

- Add atlas description.
- Add first atlas entry.
- Attach first reference.
- Create or choose first section.
- Import starter pack.
- Share Collection Atlas.

## 13. New Tables / Scopes

MVP recommendation: no new tables, no new Resource Core scopes.

Reason:

- Reader and Showcase have already proven that a recipe can use posts + metadata + Resource Core + dedicated frontend block without new tables/scopes.
- Resource Core already handles files, images, PDFs, links, text notes, visibility, moderation, archive/delete, and signed access.
- Feed V2 already handles post/media visibility, focus routes, and semantic layout fields.

What would justify new tables later:

- True multi-board hierarchy with reusable items across boards.
- Arbitrary item types not backed by posts/resources.
- Collaborative ordering and drag/drop positions with conflict resolution.
- Section-level permissions or public share.
- Audit/history/restoration for collection arrangement.
- Board-level moderation independent of posts/resources.

If that later becomes necessary, a future schema should be instance-native from the start:

- Include `verse_id`.
- Include `recipe_instance_id`.
- Avoid `verse_type` as the main partition key.
- Separate sections from entries.
- Treat Resource Core references as foreign IDs, not duplicated file/link storage.

## 14. Biggest Risks

1. Reusing legacy boards as canonical storage.

The existing board system is post-only and not cleanly instance-native enough for a new recipe contract.

2. Shipping a skinned placeholder.

`grungeBoard` is not data-backed recipe UX. It should be replaced for the recipe route.

3. Confusing Resource Library with Collection Atlas.

Resource Core stores materials. Collection Atlas should present curated meaning and entry relationships.

4. Metadata loss on create/update.

Reader and Showcase needed explicit backend metadata helpers and merge behavior. Collection Atlas will need the same.

5. Feed projection gaps.

The feed-pool path omits metadata/visibility by default. Collection Atlas needs list and item enrichment like Reader/Showcase.

6. Share semantics.

Existing board share is for `verse_boards`, not a recipe atlas. Whole-atlas and section-level share need deliberate boundaries.

7. Privacy/moderation.

Resource Core and posts are individually permissioned. Any collection surface must avoid leaking private resource URLs, non-public post media, private boards, or hidden profile content.

8. Naming collision.

`Reference Library` is roadmap copy but conflicts with Resource Library. Use it as a starter/variant, not the base recipe key.

## 15. Second-Pass Recon Focus

Before implementation, the next pass should answer these precisely:

- Should metadata be `metadata.collectionAtlas` or `metadata.collection`?
- Are atlas entries required to be posts, or can a resource-only item appear as a first-class card in MVP?
- What is the exact composer contract for creating an atlas entry?
- Does the recipe need a custom item detail view, or can a recipe-aware focus view handle entry detail?
- How should sections be represented: freeform metadata, starter-config section presets, or a future table?
- How much ordering is required in MVP: latest/pinned/featured only, or manual sort?
- Does whole-atlas sharing need a new share type, or is route/link sharing enough?
- Does the recipe need public visitor access to `verse.library` public resources, or only authenticated access like current Resource Core routes?
- Which starter pack content should ship first?
- Should existing `verse_boards` be hidden, ignored, or offered as an import source in Collection Atlas verses?
- Should `boards_collections` default feed/discovery rails be suppressed for the recipe the way Reader/Showcase suppress generic surfaces?
- Which acceptance tests should be contract tests versus Playwright/live proof?

## 16. Acceptance Gates For Next Build

Recommended gates for the coming recipe build:

- Catalog gate: `boards_collections.recipes.collection_atlas` is declared and no longer compiles with an unknown-recipe warning.
- Compiler gate: `/board` emits `collectionAtlas`, not `grungeBoard`, for the recipe route.
- Manifest gate: recipe metadata includes key, label, primitive binding, setup tasks, command capabilities, and resource pack compatibility.
- Backend contract gate: `collectionAtlasMetadata.js` normalizes/clamps fields, strips unknown keys, validates same-verse resource IDs, and is unit tested.
- Create/update gate: post create/update preserves and merges `metadata.collectionAtlas` only when the server-side manifest guard confirms the recipe.
- Feed projection gate: `/verses/feed` and `/verses/feed/item` return raw metadata, visibility, and top-level `collectionAtlas` projection for collection recipe posts.
- Resource gate: Collection Atlas opens file/image/PDF resources only through `getResourceAccess`; no signed/private URLs are rendered directly in list shelves/cards.
- Command gate: command provider actions map only to runtime handlers that exist in the block.
- Setup gate: owner setup tasks persist through `/setupTasks/:taskKey/done` and runtime setup badge counts pending tasks honestly.
- Share/focus gate: `focusPostId` opens an atlas entry detail view without falling back to generic post focus.
- Fresh-user gate: a newly created Collection Atlas verse has a useful empty state, setup strip, resource shelf, and first-entry workflow.
- Regression gate: existing Reader, Showcase, Resource Core, saved content, and legacy board APIs keep their current request/response contracts.

## 17. Final Recommendation

Proceed with `boards_collections.collection_atlas` as the next recipe, with MVP built on:

- Posts + Feed V2 for atlas entries.
- `metadata.collectionAtlas` for recipe-specific item data.
- Resource Core `verse.library` for supporting files, PDFs, links, images, and notes.
- A full-bleed `collectionAtlas` block.
- A recipe command provider.
- A starter resource pack.
- Existing setup task persistence.
- Existing `verse-post` focus/share flow for item-level entry.

Defer:

- New tables.
- New Resource Core scopes.
- Section-level public share.
- True drag/drop collaborative ordering.
- Legacy board migration/import.
- Public unauthenticated collection landing pages.

The main build principle should be: use existing substrate systems, but do not let legacy boards or the generic feed define the product.

## 18. Verification

Recon verification performed:

- Confirmed the report file exists and has the expected section structure.
- Confirmed worktree changes are limited to the new `docs/recipes/boards-collections/` report directory plus the pre-existing modified `docs/parking3.md`.
- No test suite was run because this phase made no code, schema, migration, or behavior changes.
