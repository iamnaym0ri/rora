# Showcase Wall Recipe Definition Recon Report

## 0 Phase Context Packet

Date: 2026-06-29

Requested output: recon-only recipe definition report for the next likely recipe, `gallery_showcase.showcase_wall`.

Scope followed:

- No recipe implementation was performed.
- No catalog, compiler, frontend, backend, schema, route, migration, or production data was changed.
- The only created artifact is this Markdown report under the requested recipe report path.

Primary instruction source:

- `docs/parking3.md` was inspected and requires this exact recon phase to define Showcase Wall before implementation. It also requires evidence-backed claims, the 0-18 section structure, and a final handoff packet.

Prior phase context used:

- `docs/reports/self-verse-recipe-construction/remaining-three-archetypes-next-recipe-report-2026-06-29.md:13-20` recommends `gallery_showcase.showcase_wall` as the next recipe because it has the best reuse-to-new-system ratio among the remaining archetypes.
- `docs/reports/self-verse-recipe-construction/remaining-three-archetypes-next-recipe-report-2026-06-29.md:35-42` records that `gallery_showcase` currently has no implemented recipes while the builder roadmap already names a planned `Showcase Wall`.
- `docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md:1-19` records the Reader recipe as MVP complete and gives the strongest recent precedent for how a recipe should be brought from definition through fresh-verse proof.

Recon status: complete.

## 1 Executive Verdict

Recommended next recipe: `gallery_showcase.showcase_wall`.

Recommended product definition:

> Showcase Wall is a showcase-first visual Verse where image posts become framed works with title, statement, medium, year, series, credits, attached materials, and a calm work detail view. The main surface should feel like a curated gallery wall, not a social image feed.

Implementation difficulty: medium.

The recipe can reuse substantial Rora systems:

- Existing self-verse builder and manifest compilation.
- Existing `gallery_showcase` archetype.
- Existing Feed V2 post storage, media storage, visibility, comments, likes, share, and post focus primitives.
- Existing Resource Core and Verse Resource Library.
- Existing command panel recipe-provider architecture.
- Existing Reader recipe patterns for metadata preservation, dedicated full-bleed surfaces, resource shelf behavior, setup tasks, and share/focus flow.
- Existing boards model as optional support for sets or series.

The recipe still needs real new product surface:

- A recipe overlay in the `gallery_showcase` catalog.
- A dedicated full-bleed Showcase Wall block.
- A dedicated Showcase Work View instead of the social/aesthetic post focus surface.
- A guarded `metadata.showcase` contract for work metadata.
- Feed-list and feed-item projection for Showcase metadata.
- A Showcase work adapter similar to Reader's work adapter.
- Showcase owner commands and setup tasks.
- A resource pack and materials shelf copy tuned for artists, portfolios, exhibits, and visual archives.

Recommended MVP boundary:

- Build a dedicated wall and work-detail experience on top of existing posts, Feed V2, media, Resource Core, share, and command panel.
- Keep resources at `verse.library` scope for MVP.
- Use existing boards only as optional "sets" support, not as the backbone of the MVP.
- Do not add new tables, work-scoped resource scopes, exhibit-scoped resources, commerce, chat, discovery rails, or drag-and-drop layout in MVP.

Why this should be next:

- `gallery_showcase` already wants spacious image presentation, boards, and no chat/discovery.
- The planned builder roadmap already names `Showcase Wall`.
- Reader has already proven the recipe-development pattern that this recipe can reuse.
- The main risk is not platform readiness. The main risk is shipping "just a prettier feed" without a clear work-level contract.

## 2 Current gallery_showcase Archetype Truth

Current archetype definition:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:973-1011` defines `gallery_showcase` with label `Gallery / Showcase`, purpose `Showcase-first visual verse with roomy presentation`, best use `Portfolios, galleries, visual showcases, archives`, default surface `feed`, default style profile `minimal`, and route mode `gallery`.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:983-985` sets the feed to `image_dominant` and allows `trending` and `latest` sorting.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:987-1000` enables boards, disables chat, disables discovery, sets `contentPosture` to `showcase-first`, sets `interactionModel` to `showcase`, and sets `boardOrdering` to `curated`.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:1003-1010` gives the archetype a one-region center layout that accepts `feed`, `board`, `identity`, `shared`, and `galleryIndex`.

Current recipe truth:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:973-1011` contains no `recipes` object under `gallery_showcase`.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:1863-1891` declares `RECIPE_ROADMAP.gallery_showcase` with `plannedCount: 1`, planned recipe name `Showcase Wall`, and summary `spacious showcase recipe for portfolios`.
- `docs/reports/self-verse-recipe-construction/remaining-three-archetypes-next-recipe-report-2026-06-29.md:35-42` independently records that `gallery_showcase` has no implemented recipe and that `Showcase Wall` is planned.

Current builder-facing archetype presentation:

- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:267-310` presents Gallery Verse as "work first", says the layout breathes, says it is closer to a gallery wall than a feed, positions it for portfolios and archives, and explicitly de-emphasizes chat and discovery.

Current compiled route behavior:

- `backend-logic/verseArch/templateCompiler/compiler.cjs:2158-2180` handles `routeMode === 'gallery'`. In the one-region case it emits a `masonry` layout with `verseIdentity`, `navbar`, and a cloned generic `feed` feature in the center region.
- This proves the current archetype has a gallery route, but not a recipe-specific Showcase Wall surface.

Current style tension:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:974-978` says `gallery_showcase` defaults to style profile `minimal`.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:1014-1041` defines the `minimal` style with feed display `list` and layout family `stack`.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:1096-1121` defines a separate `gallery` style profile with feed display `masonry`, roomy width, and quiet chrome.
- `backend-logic/verseArch/templateCompiler/compiler.cjs:1913-1937` builds feed UI from style profile and content family, allowing image-dominant feeds to use masonry when style data says so.

Implication:

`gallery_showcase` has the right archetype intent, but it does not yet have the product contract needed for a recipe. A recipe should override or specify the presentation so Showcase Wall reliably behaves like a curated visual wall instead of inheriting a generic feed stack.

## 3 Current Aesthetic / Gallery Feed Truth

Current Feed V2 backend truth:

- `backend-logic/verseArch/verseService.js:3917-3923` allows Feed V2 content families such as `text_only`, `text_image`, `image_dominant`, layout families such as `column`, `masonry`, `grid`, and focus modes such as `reader`, `contextual`, `gallery`, `watch`, and `rail`.
- `backend-logic/verseArch/verseService.js:3927-3976` normalizes Feed V2 aliases, media URLs, content family, layout family, focus mode, and visibility onto post records.
- `backend-logic/verseArch/verseService.js:9624-9678` reads feed query options including `contentFamily` and manifest feed behavior, then applies sorting and filtering.
- `backend-logic/verseArch/verseService.js:9908-9916` hard-filters by requested content family and defaults missing content families to `image_dominant`.
- `backend-logic/verseArch/verseService.js:10185-10190` maps feed records through Feed V2 aliases before returning them.

Current post creation and update truth:

- `backend-logic/verseArch/verseService.js:11913-12023` creates aesthetic/self-verse posts through existing post storage and sets Feed V2 fields. For non-Reader posts it requires text or media.
- `backend-logic/verseArch/verseService.js:11959-11962` defaults visual post semantics to `contentFamily: image_dominant`, `layoutFamily: masonry`, and `focusMode: gallery`.
- `backend-logic/verseArch/verseService.js:11964-11983` has a guarded Reader-only metadata path that validates `metadata.reader` and same-verse resource IDs.
- `backend-logic/verseArch/verseService.js:12010-12018` only persists the known aesthetic metadata keys plus `reader` when the Reader guard passes. There is no equivalent `showcase` metadata preservation today.
- `backend-logic/verseArch/verseService.js:12050-12158` updates posts and has special Reader metadata merge behavior because the update RPC replaces the metadata column. Showcase would need the same kind of guarded merge, otherwise work metadata can be dropped on edit.

Current frontend feed truth:

- `rora-frontend/src/blocks/features/feedBlock.jsx:22-31` maps feed display modes such as `column`, `grid`, and `masonry`.
- `rora-frontend/src/blocks/features/feedBlock.jsx:361-383` resolves feed sort and content family from the manifest and feature behavior.
- `rora-frontend/src/blocks/features/feedBlock.jsx:390-415` finds a cover URL from the post media data.
- `rora-frontend/src/blocks/features/feedBlock.jsx:417-532` normalizes feed items into image/text card data. It keeps media, caption/text, author, like count, comment count, view count, content family, layout family, focus mode, visibility, and sensitivity.
- `rora-frontend/src/blocks/features/feedBlock.jsx:562-599` fetches `/verses/feed` with verse ID, verse type, mode, limit, and content-family filters.
- `rora-frontend/src/blocks/features/feedBlock.jsx:645-703` opens text-only Reader posts through the Reader path, opens watch/rail posts through watch mode, and otherwise opens generic post focus.
- `rora-frontend/src/blocks/features/feedBlock.jsx:938-1004` renders image cards with media, author, like/comment stats, and caption.
- `rora-frontend/src/blocks/features/feedBlock.jsx:1039-1064` also renders stats and Reader entry affordance for text-only cards.

Current post focus truth:

- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:520-566` normalizes post focus data using text, hashtags, counts, media, and Feed V2 fields.
- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:946-1008` supports like toggling through existing endpoints/events.
- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:1392-1422` renders media, caption, author, and hashtags.
- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:1424-1455` renders tablet actions including likes, comments, share, save, and counts.

Current generic post block truth:

- `rora-frontend/src/blocks/features/postBlock.jsx:1-85` fetches generic posts from `/verses/posts`.
- `rora-frontend/src/blocks/features/postBlock.jsx:87-220` renders a social post item with author, media, caption, and like/comment/share actions.

Implication:

The existing feed is a strong substrate for media and post storage, but it is too social and too generic to be the final Showcase Wall recipe surface. A Showcase recipe should reuse the feed backend and media storage while replacing the user-facing presentation with a dedicated wall, dedicated work cards, and dedicated work view.

## 4 Existing Recipe Precedents

### Reader precedent

Reader is the strongest precedent because it recently solved the same class of problem: turning a generic post/feed system into a recipe-specific product surface without adding new tables.

Reader phase evidence:

- `docs/recipes/reader/reports/phase0_preflight_audit.md:14-19` records the initial blocker: Reader could not preserve or return `metadata.reader`, so the recipe could not trust its work contract.
- `docs/recipes/reader/reports/phase0_preflight_audit.md:43-46` explicitly recommended no new works table and no new author/topic/resource scopes for Reader MVP.
- `docs/recipes/reader/reports/phase0_preflight_audit.md:54-63` concluded that Reader needed a dedicated archive shell instead of the generic feed.
- `docs/recipes/reader/reports/phase1_backend_data_contract_report.md:1-15` records Phase 1 as green with no new tables, scopes, or routes.
- `docs/recipes/reader/reports/phase1_backend_data_contract_report.md:82-99` defines the Reader metadata contract.
- `docs/recipes/reader/reports/phase1_backend_data_contract_report.md:107-128` verifies same-verse resource validation.
- `docs/recipes/reader/reports/phase1_backend_data_contract_report.md:130-138` verifies feed-list and feed-item projection for Reader metadata.
- `docs/recipes/reader/reports/phase1_backend_data_contract_report.md:140-148` verifies Reader share behavior.
- `docs/recipes/reader/reports/phase2_catalog_compiler_foundation_report.md:48-66` records the Reader catalog overlay, presentation metadata, compiler route emission, command capabilities, block scaffold, and resource pack.
- `docs/recipes/reader/reports/phase2_catalog_compiler_foundation_report.md:83-107` records the Reader recipe contract including variants, setup checklist, and primitive bindings.
- `docs/recipes/reader/reports/phase3_frontend_reader_experience_report.md:15-24` records the dedicated Reader Archive surface and Reference Shelf.
- `docs/recipes/reader/reports/phase3_frontend_reader_experience_report.md:74-120` records the full-bleed block, adapter, topic filtering, resource shelf, composer, setup, commands, share, and focus work.
- `docs/recipes/reader/reports/phase3_frontend_reader_experience_report.md:149-160` records the Reader command provider contract.
- `docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md:38-57` records a live E2E bug where the self-verse feed pool omitted visibility and metadata, proving this class of recipe needs live verification.
- `docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md:72-96` records the backend fix for that feed metadata/visibility issue.
- `docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md:143-158` records Reader command/setup QA.
- `docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md:185-192` records final Reader status after hardening.
- `docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md:21-42` defines Reader as an overlay on existing posts, `metadata.reader`, Resource Library, and dedicated `readerArchive`, with no new tables, scopes, or routes.
- `docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md:52-60` records fresh-verse creator-flow results.
- `docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md:83-91` records owner workflow acceptance.
- `docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md:93-100` records visitor/member workflow acceptance.
- `docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md:176-197` records test coverage and final verification.

Reader source-code evidence:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:768-970` defines `editorial_journal.recipes.reader`, including recipe shape, region policy, primitive bindings, command panel capabilities, setup checklist, and starters.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:855-872` binds Reader to a `readerArchive` primitive, `contentFamily: text_only`, `resourceScope: verse`, `metadataPath: metadata.reader`, latest/featured/topic facets, reference shelf, and no social engagement chrome.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:873-891` gives Reader explicit command panel capabilities.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:892-900` gives Reader setup checklist tasks.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:920-969` gives Reader starters with first-run tasks.
- `rora-frontend/src/blocks/features/readerArchiveBlock.jsx:1-18` documents Reader Archive as a full-bleed self-contained surface that consumes manifest tasks, uses `metadata.reader`, uses `verse.library`, and avoids social chrome and signed URL leaks.
- `rora-frontend/src/blocks/features/readerArchiveBlock.jsx:98-127` fetches works from `/verses/feed` and resources from Resource Core.
- `rora-frontend/src/blocks/features/readerArchiveBlock.jsx:149-153` derives latest, featured, and topic facets.
- `rora-frontend/src/blocks/features/readerArchiveBlock.jsx:210-219` gates public share behavior.
- `rora-frontend/src/blocks/features/reader/readerWork.js:1-11` describes the Reader adapter as translating Feed V2 posts into Reader works while preferring projection data, then raw metadata, then generic post fields.
- `rora-frontend/src/blocks/features/reader/readerWork.js:46-52` reads Reader projection and raw metadata.
- `rora-frontend/src/blocks/features/reader/readerWork.js:82-134` normalizes title, excerpt, topic, featured status, published date, resource IDs, cover resource ID, body, author, visibility, and raw post.
- `rora-frontend/src/blocks/features/reader/ReaderComposer.jsx:1-16` creates and edits Reader works through existing post endpoints with `meta.reader`, without new tables or scopes.
- `rora-frontend/src/blocks/features/reader/ReaderReferenceShelf.jsx:1-9` uses Verse Resource Library without exposing signed URLs directly.
- `rora-frontend/src/blocks/features/verseReaderBlock.jsx:11-19` detects Reader works from projected or raw `metadata.reader`.
- `rora-frontend/src/blocks/features/verseReaderBlock.jsx:75-83` fetches `/verses/feed/item`.
- `rora-frontend/src/blocks/features/verseReaderBlock.jsx:113-123` normalizes Reader work and share payloads.
- `rora-frontend/src/blocks/features/verseReaderBlock.jsx:125-183` hydrates resources through Resource Core permission-gated access.

Reader lesson for Showcase Wall:

Showcase Wall should copy the recipe-development method, not the text/archive product. The method is:

1. Define a recipe-specific metadata contract.
2. Preserve that metadata on create and update.
3. Project that metadata in feed list and feed item responses.
4. Build a dedicated full-bleed block.
5. Build a dedicated adapter.
6. Use Resource Core without leaking private URLs.
7. Add owner setup and command-panel flows.
8. Verify with fresh-verse and browser proof.

### Hearth and Open Hours precedent

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:60-214` defines the `hybrid_club.hearth` recipe with shell kind, primitive bindings, setup checklist, starters, and command capabilities.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:215-346` defines the `hybrid_club.open_hours` recipe with scheduler/cadence primitives, setup checklist, starters, and command capabilities.

Lesson:

These recipes prove the catalog supports strong overlays that narrow an archetype into a concrete product. Showcase Wall should do the same for Gallery/Showcase, but it should not import Hearth/Open Hours concepts such as rooms, prompts, cadence, gatherings, presence, or scheduler behavior.

### Channel Hub precedent

- `docs/reports/self-verse-recipe-construction/remaining-three-archetypes-next-recipe-report-2026-06-29.md:51-60` summarizes Channel Hub as the precedent for turning an archetype into a specialized recipe with route and command surfaces.

Lesson:

Channel Hub shows recipe specialization can reshape a base archetype. Showcase Wall should specialize `gallery_showcase` away from generic feed into curated wall presentation. It should not become a room/channel network.

## 5 Boards / Sets / Curated Collections Findings

Backend boards truth:

- `backend-logic/verseArch/verseController.js:383-395` exposes board routes for list, my saves, get, create, update, delete, add item, and remove item.
- `backend-logic/verseArch/verseModel.js:2409-2488` gets board details, enforces private-board owner access, loads `verse_board_items`, fetches linked posts, and returns the board with items.
- `backend-logic/verseArch/verseModel.js:2494-2570` creates boards with `verse_type`, `subaccount_id`, name, description, privacy, and optional cover.
- `backend-logic/verseArch/verseModel.js:2573-2634` updates board metadata.
- `backend-logic/verseArch/verseModel.js:2636-2650` deletes boards.
- `backend-logic/verseArch/verseModel.js:2656-2716` adds a post to a board after validating board ownership and post existence.
- `backend-logic/verseArch/verseModel.js:2719-2740` removes a post from a board.
- `backend-logic/verseArch/verseService.js:13667-13730` lists boards with privacy checks.
- `backend-logic/verseArch/verseService.js:13872-13935` creates boards through service validation.
- `backend-logic/verseArch/verseService.js:14058-14125` adds posts to boards while checking the self-verse instance and private post access before insert.
- `backend-logic/verseArch/schemas/createBoardSchema.js:3-10` validates board creation fields.
- `backend-logic/verseArch/schemas/addPostToBoardSchema.js:3-8` validates board item creation fields.

Frontend boards truth:

- `rora-frontend/src/blocks/features/grunge/grungeBoardBlock.jsx:1-134` implements a board-like visual block using seed pins and lanes. This file is more of an aesthetic/preview block than a complete data-driven Showcase sets surface.

How boards fit Showcase Wall:

- Boards are useful as "Sets", "Series", "Collections", or "Exhibits" because they already group posts.
- Boards should be a supporting feature for MVP, not the central data model.
- The MVP can use plain `metadata.showcase.series` for work grouping and optionally surface existing boards as sets when available.
- Deep board integration should wait until after the recipe's work contract and wall surface are proven.

Do not over-index on boards for MVP:

- Boards group posts but do not provide a work metadata contract.
- Boards do not solve attached work materials.
- The inspected board UI is not yet a polished Showcase product surface.
- If Showcase Wall becomes "boards-first", it risks overlapping with `boards_collections.reference_library`.

Recommended MVP treatment:

- Use boards as optional Sets if existing APIs are easy to consume.
- Do not require board creation for first-run success.
- Do not add board-scoped or work-scoped resources in MVP.
- Keep the primary recipe promise centered on owner-authored works arranged on a wall.

## 6 Resource / Press Kit / Materials Findings

Resource Core backend truth:

- `backend-logic/verseArch/resources/verseResourceSchemas.js:14-15` defines resource visibility and resource types from the registry. Resource types include link, text, file, image, and PDF through the registry.
- `backend-logic/verseArch/resources/verseResourceSchemas.js:17-32` allows scope types `verse`, `channel`, `open_hours`, `open_hours_cadence`, and `hearth`.
- `backend-logic/verseArch/resources/verseResourceSchemas.js:34-39` requires `scope_id` to be null for `verse` scope.
- `backend-logic/verseArch/resources/verseResourceSchemas.js:54-69` validates resource creation fields including type, title, description, URL, visibility, metadata, and optional initial placement.
- `backend-logic/verseArch/resources/verseResourceSchemas.js:81-100` validates resource list filters and link payloads.
- `backend-logic/verseArch/resources/verseResourceRoutes.js:16-27` exposes generic resource list, create, get, access, update, archive, delete, and link routes.
- `backend-logic/verseArch/resources/verseResourceRoutes.js:42-45` registers route adapters for Open Hours and Hearth, but not Showcase.
- `backend-logic/verseArch/resources/verseResourceService.js:267-310` lists resources with scope filtering and permission-aware visibility.
- `backend-logic/verseArch/resources/verseResourceService.js:333-407` resolves resource access through permission checks and only returns a public URL or signed URL after access is validated.

Resource frontend truth:

- `rora-frontend/src/api/verseResourcesCore.js:1-15` mirrors resource types and scope types on the frontend. It does not include work or exhibit scopes.
- `rora-frontend/src/api/verseResourcesCore.js:82-127` validates and sends list/create resource payloads.
- `rora-frontend/src/api/verseResourcesCore.js:175-213` exposes list, create, upload, get, and access helpers.
- `rora-frontend/src/api/verseResourcesCore.js:239-278` provides channel, Open Hours, and Hearth adapters.
- `rora-frontend/src/blocks/features/recipes/shared/RecipeResourceMaterials.jsx:1-14` is a reusable materials shelf for recipe resources and explicitly avoids exposing private file URLs.
- `rora-frontend/src/blocks/features/recipes/shared/RecipeResourceMaterials.jsx:65-81` contains attach behavior that expects non-verse placement scope IDs to be stringified.

Resource command truth:

- `rora-frontend/src/commands/providers/resourceCommands.js:1-7` defines Resource Library as a Command Panel section.
- `rora-frontend/src/commands/providers/resourceCommands.js:41-49` limits resource commands to self-verses/recipes and non-visitors.
- `rora-frontend/src/commands/providers/resourceCommands.js:51-167` provides commands for opening, searching, status, adding links, adding text, uploading files, and importing packs.

Resource pack truth:

- `backend-logic/verseArch/resources/resourcePackRegistry.js:1-14` documents official static packs and placement intents that map to Resource Core scopes during import.
- `backend-logic/verseArch/resources/resourcePackRegistry.js:20-88` defines a generic verse starter kit using `verse.library`.
- `backend-logic/verseArch/resources/resourcePackRegistry.js:313-374` defines the Reader Reference Starter Kit for `editorial_journal.reader` using `verse.library`.
- `backend-logic/verseArch/resources/resourcePackPlacementResolver.js:67-84` resolves `verse.library` to `scopeType: verse` and `scopeId: null`.
- `backend-logic/verseArch/resources/resourcePackPlacementResolver.js:86-131` resolves other placements such as Open Hours, Hearth, and channel placements.
- `backend-logic/verseArch/resources/resourcePackPlacementResolver.js:134-191` supports library-only fallback mode.

Recommended Showcase resource strategy:

- MVP should use `verse.library` only.
- User-facing label should be "Materials" for the generic recipe and "Press Kit" for portfolio/artist variants.
- Attached materials can be represented in `metadata.showcase.resourceIds`, validated against same-verse Resource Core resources.
- The UI should never expose signed/private URLs directly. It should follow Reader's access pattern.
- A starter pack should be created later as `showcase-wall-starter-kit`, compatible with `gallery_showcase.showcase_wall`, with placements only in `verse.library`.

Recommended starter materials:

- Artist statement.
- Work credits template.
- Licensing or usage note.
- Commission/contact info.
- Project PDF.
- Process note template.
- Lookbook or catalog sheet.
- Exhibit statement.
- Client brief template.

Post-MVP resource systems worth considering:

- Work-scoped resources.
- Exhibit-scoped resources.
- Downloadable press package.
- Public inquiry or commission attachments.

Why resource scopes should be deferred:

- Adding `work` or `exhibit` scope would require backend schema allowlists, frontend allowlists, DB check constraints if present, route validation, attach/list behavior, ownership rules, cleanup behavior, placement resolver additions, command behavior, and tests.
- Reader proved that a recipe can feel complete while using `verse.library` plus metadata references.

## 7 Command / Owner Control Findings

Command registry truth:

- `rora-frontend/src/commands/providers/recipeProviderRegistry.js:1-13` says future recipe command integration requires a provider file plus a registry line.
- `rora-frontend/src/commands/providers/recipeProviderRegistry.js:22-27` currently registers recipe providers for Channel Hub, Hearth, Open Hours, and Reader.
- `rora-frontend/src/commands/providers/recipeProviderRegistry.js:32-37` maps known recipe keys to display labels.
- `rora-frontend/src/commands/commandRegistry.js:56-80` resolves `recipeKey`, archetype, and command capabilities from runtime context and manifest data.
- `rora-frontend/src/commands/commandRegistry.js:99-137` builds command-panel context including live recipe state, role, recipe key, and capabilities.
- `rora-frontend/src/commands/commandRegistry.js:140-160` chains global, archetype, recipe, member, resource, manifest, and runtime command providers. Recipe commands are skipped when no recipe key exists.
- `rora-frontend/src/commands/commandNormalize.js:100-110` handles role gating and disabled reasons.
- `rora-frontend/src/commands/commandNormalize.js:114-124` filters commands by declared capability group.

Reader command precedent:

- `rora-frontend/src/commands/providers/recipes/readerCommands.js:1-15` states Reader commands avoid chat, board, discovery, and gathering commands and bridge local UI through a runtime action event.
- `rora-frontend/src/commands/providers/recipes/readerCommands.js:26-190` defines Reader commands for new work, references, topics, featured work, profile, setup, share, design, stats, and reporting.
- `rora-frontend/src/blocks/layout/verseNav.jsx:3200-3215` listens for the Reader runtime action bridge.

Hearth command precedent:

- `rora-frontend/src/commands/providers/recipes/hearthCommands.js:1-21` describes recipe commands as honest commands that should not expose unhandled intent.

Recommended Showcase command capabilities:

- `createWork`: create a new visual work.
- `manageWall`: open the wall management state.
- `featureWork`: mark a work as featured.
- `manageSets`: open sets/series if boards are available.
- `manageMaterials`: open Materials/Press Kit.
- `addMaterial`: add a material through Resource Core.
- `editStatement`: edit wall/artist statement.
- `shareWall`: copy or open wall share.
- `shareWork`: share selected work if public.
- `designWall`: open design controls.
- `setup`: open setup checklist.
- `analytics`: view stats if the platform already supports it.
- `reporting`: visitor/member safety command.

Recommended Showcase command examples:

- `showcase:new-work`
- `showcase:feature-work`
- `showcase:manage-wall`
- `showcase:open-sets`
- `showcase:open-materials`
- `showcase:add-material`
- `showcase:edit-statement`
- `showcase:share-wall`
- `showcase:share-work`
- `showcase:design-wall`
- `showcase:view-setup`
- `showcase:report-wall`

Commands to avoid:

- Chat room commands.
- Channel management commands.
- Discovery rail commands.
- Scheduler/cadence commands.
- Prompt or gathering commands.
- Marketplace/sales commands.

Implementation implication:

Showcase Wall should add a recipe provider similar to Reader's provider and likely a `SHOWCASE_RUNTIME_ACTION` bridge. Resource commands can remain generic, but Showcase-specific copy and setup tasks should point owners toward adding works, featuring a work, and adding materials.

## 8 Builder / Creator Presentation Findings

Existing builder archetype presentation:

- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:267-310` says Gallery Verse is work-first, spacious, closer to a gallery wall than a feed, suitable for artists, designers, photographers, archives, and studios.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:584-611` defines builder capability vocabulary. Relevant capabilities include `mediaFeed`, `boards`, `sharedResources`, `designControls`, and `commandPanelSetup`.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:597-598` defines Reader-specific `readerWorks` and `referenceShelf` capabilities, which suggests Showcase could need its own clear capabilities such as visual works and materials.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:606-607` defines `mediaFeed` and `boards`.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:601` defines `sharedResources` as Resource Library support.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:605` defines design controls.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:610` defines command panel setup.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:1863-1891` records the planned recipe roadmap entry for Showcase Wall.

Existing builder materialization:

- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs:242-256` derives fallback capabilities from primitive bindings and shape, then adds universal moderation, analytics, design, and setup capabilities.
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs:278-357` materializes a recipe by merging compiler recipe data with presentation data, support systems, variants, starters, and design controls.
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs:362-397` materializes archetype data, defaults, and roadmap data.

Frontend builder fallback:

- `rora-frontend/src/verseBuilderCatalog.js:138-157` contains a static frontend fallback for `gallery_showcase` with purpose and capabilities including showcase-heavy behavior, gallery layout, and board support.
- Needs verification: the live builder may primarily use backend materialized catalog data. The static frontend file should still be audited when implementation begins so fallback copy does not contradict backend recipe copy.

Recommended creator-facing framing:

- Say "show your work as a wall, not a feed."
- Say "turn image posts into framed works with statements, credits, and supporting materials."
- Say "feature a piece, group works into sets, and keep a press kit or materials shelf nearby."
- Do not mention `metadata.showcase`, Feed V2, Resource Core, primitive bindings, route modes, or manifest internals.

Recommended variants:

- Artist Portfolio.
- Studio Lookbook.
- Exhibition Wall.

Recommended starter labels:

- `starter_portfolio_wall`
- `starter_studio_lookbook`
- `starter_exhibit_wall`

Avoid promising before implementation:

- Drag-and-drop wall arrangement.
- Sales or commission intake.
- First-class exhibit entities.
- Work-scoped file permissions.
- Advanced analytics.
- Public downloadable press bundles.

## 9 Distinctiveness Analysis

Showcase Wall is distinct from recipe-less `gallery_showcase`:

- Recipe-less `gallery_showcase` currently compiles to a generic gallery route with identity, navbar, and feed.
- Showcase Wall should compile to a dedicated wall surface with work metadata, featured work, materials, setup, and owner controls.
- Evidence: `backend-logic/verseArch/templateCompiler/compiler.cjs:2158-2180` emits generic `feed` for gallery route today.

Showcase Wall is distinct from the aesthetic feed:

- Aesthetic feed centers social consumption: author, caption, likes, comments, saves, and post focus.
- Showcase Wall should center work inspection: title, statement, medium, year, series, credits, materials, and calm sharing.
- Evidence: `rora-frontend/src/blocks/features/feedBlock.jsx:938-1004` renders social stats and captions; `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:1424-1455` renders social actions.

Showcase Wall is distinct from a generic image feed:

- A generic image feed is chronological or trending media.
- Showcase Wall is an owner-authored presentation layer over visual works.
- Evidence: `backend-logic/verseArch/verseService.js:11959-11962` already defaults visual posts to image-dominant masonry/gallery, so the recipe must add more than that.

Showcase Wall is distinct from Pinterest/reference boards:

- Pinterest-like boards collect or save images.
- Showcase Wall presents the owner's work, with context, credits, and materials.
- Evidence: `backend-logic/verseArch/verseModel.js:2656-2716` boards are currently post groupings; they do not provide a work metadata contract.

Showcase Wall is distinct from Instagram/profile grid:

- Instagram-style grids emphasize social profile posting and engagement.
- Showcase Wall should behave closer to a portfolio, exhibit, or studio archive.
- Evidence: current feed and post focus surfaces show author and engagement actions by default in `rora-frontend/src/blocks/features/feedBlock.jsx:938-1004` and `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:1424-1455`.

Showcase Wall is distinct from Reader:

- Reader is text-first and archive-first.
- Showcase Wall is visual-first and display-first.
- Evidence: `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:855-872` binds Reader to `contentFamily: text_only`, `readerArchive`, `metadata.reader`, and reference shelf.

Showcase Wall is distinct from `boards_collections.reference_library`:

- Reference Library should be collection/resource-first.
- Showcase Wall should be work/display-first, using materials and sets as support.
- Evidence: `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:390-429` defines `boards_collections` as board-first and collection-first, while `gallery_showcase` is showcase-first at `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:973-1011`.

One-sentence distinctiveness test:

If a user removes likes/comments and still has a meaningful work presentation with title, statement, credits, materials, featured work, and sets, it is Showcase Wall. If it collapses into a grid of images, it is still just a feed.

## 10 Possible New Systems

### MVP necessary systems

`gallery_showcase.recipes.showcase_wall`

- Why: the archetype has no recipe today.
- Evidence: `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:973-1011` has no `recipes` object for Gallery/Showcase.
- Reuse: copy the recipe-overlay pattern from Reader, Hearth, and Open Hours.

Dedicated `showcaseWall` block

- Why: current gallery route emits a generic feed.
- Evidence: `backend-logic/verseArch/templateCompiler/compiler.cjs:2158-2180`.
- Reuse: Reader's full-bleed block registration pattern.

Dedicated `ShowcaseWorkView`

- Why: current post focus is social/aesthetic.
- Evidence: `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx:1392-1455`.
- Reuse: Reader's `verseReaderBlock.jsx` pattern for fetching a feed item and rendering a recipe-specific detail surface.

`metadata.showcase` backend helper and projection

- Why: create/update currently preserve Reader metadata only. Showcase fields would be dropped or hidden unless explicitly supported.
- Evidence: `backend-logic/verseArch/verseService.js:11964-11983`, `backend-logic/verseArch/verseService.js:12010-12018`, and `backend-logic/verseArch/verseService.js:12050-12158`.
- Reuse: Reader metadata validation, same-verse resource validation, and feed projection patterns.

Showcase work adapter

- Why: generic feed normalization does not return recipe-specific work fields.
- Evidence: `rora-frontend/src/blocks/features/feedBlock.jsx:417-532`.
- Reuse: `rora-frontend/src/blocks/features/reader/readerWork.js:1-11` and `rora-frontend/src/blocks/features/reader/readerWork.js:82-134`.

Materials shelf

- Why: Showcase needs contextual materials and press-kit resources.
- Evidence: Resource Core supports verse-level resources at `backend-logic/verseArch/resources/verseResourceSchemas.js:17-39`; Reader shelf proves recipe-specific shelf behavior at `rora-frontend/src/blocks/features/reader/ReaderReferenceShelf.jsx:1-9`.
- Reuse: Resource Core and Reader Reference Shelf access pattern.

Showcase command provider

- Why: recipe commands are provider-based.
- Evidence: `rora-frontend/src/commands/providers/recipeProviderRegistry.js:1-13` and `rora-frontend/src/commands/providers/recipeProviderRegistry.js:22-27`.
- Reuse: Reader command provider and runtime action bridge.

Setup checklist and starter variants

- Why: builder and owner first-run flows need recipe-specific tasks.
- Evidence: Reader setup checklist in `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:892-900` and Reader starters in `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:920-969`.

### MVP useful but optional systems

Manual display order

- Use a numeric `displayOrder` in `metadata.showcase` if easy.
- If not implemented, fall back to featured first and latest after.

Sets from boards

- Use existing boards as optional sets.
- Do not make board creation mandatory for MVP.

Share copy enrichment

- Extend share payloads to use Showcase title and statement.
- Evidence: `backend-logic/shareArch/shareService.js:455-530` already gives Reader custom title/excerpt behavior.

Showcase starter resource pack

- Add a Resource Pack similar to Reader's starter kit.
- Evidence: `backend-logic/verseArch/resources/resourcePackRegistry.js:313-374`.

### Post-MVP powerful systems

Work-scoped resources

- Useful for attaching files directly to one work.
- Deferred because Resource Core only allows `verse`, `channel`, `open_hours`, `open_hours_cadence`, and `hearth` scopes today.
- Evidence: `backend-logic/verseArch/resources/verseResourceSchemas.js:17-32` and `rora-frontend/src/api/verseResourcesCore.js:1-15`.

Exhibit-scoped resources

- Useful for a show-specific press kit.
- Deferred for the same scope reasons as work-scoped resources.

Wall sections

- Useful for "Selected Works", "Process", "Archive", and "Press".
- Can initially be approximated through featured work, series text, and optional boards.

Drag-and-drop curation

- Valuable for polish, but not required to prove the recipe.
- Needs manual ordering, persistence, and mobile behavior.

Public inquiry or commission CTA

- Useful for portfolios, but it adds trust, spam, notification, and moderation questions.

First-class Work or Exhibit entities

- Potentially powerful later, but unnecessary for MVP and contrary to the Reader precedent of avoiding new tables until product proof exists.

### Systems to avoid for now

- Chat rooms.
- Discovery rails.
- Prompt/cadence/gathering systems.
- Marketplace/sales.
- Complex board-first UX.
- Private URL exposure.
- Hardcoded live starter data.

## 11 Recommended Showcase Wall Definition

Recipe key:

- `gallery_showcase.showcase_wall`

User-facing name:

- `Showcase Wall`

One-line definition:

- A spacious visual wall for presenting image-based works with context, credits, materials, and shareable work views.

Full definition:

Showcase Wall turns a visual self-verse into a curated portfolio, exhibit, or studio wall. Owners publish works using the existing post/media system, but each work can carry Showcase metadata such as title, statement, medium, year, series, credits, featured status, and attached materials. Visitors see a calm wall of works, a featured piece, optional sets/series, and a focused work view with supporting materials instead of a social post detail screen.

Core primitives:

- Visual works: Feed V2 posts with `contentFamily: image_dominant`.
- Wall: dedicated full-bleed `showcaseWall` surface.
- Work metadata: guarded `metadata.showcase`.
- Materials: Resource Core resources at `verse.library` scope, referenced from work metadata.
- Sets/series: optional existing boards or metadata series labels.
- Share: existing share/focus flow with Showcase-specific title/statement where possible.
- Commands: recipe provider for owner work, wall, feature, set, materials, setup, share, design, and reporting flows.

Recommended product promise:

- Present selected visual work clearly.
- Give each work enough context to stand alone.
- Let owners attach supporting materials without exposing private files.
- Let visitors open and share a single work.
- Let owners start with a clear setup path.

What the recipe should not be:

- It should not be a generic image feed with a new name.
- It should not be a social grid centered on likes and comments.
- It should not be a Pinterest board clone.
- It should not be a sales marketplace.
- It should not require new tables or new resource scopes in MVP.

## 12 Recommended Variants And Starters

Recommended variants:

1. Artist Portfolio

- For artists, illustrators, photographers, designers, and makers.
- Emphasis: featured work, statement, medium/year, selected works, press kit.
- Starter tasks: add first work, add artist statement, feature one work, add contact/press material.

2. Studio Lookbook

- For studios, agencies, fashion/lookbook teams, product imagery, and design teams.
- Emphasis: collections, credits, client/project context, lookbook material.
- Starter tasks: add a project set, add credits, add lookbook PDF, feature a hero piece.

3. Exhibition Wall

- For gallery shows, school showcases, archive exhibits, and event exhibitions.
- Emphasis: exhibit statement, works in sequence, artist/project notes, catalog sheet.
- Starter tasks: add exhibit statement, add first three works, add catalog material, choose featured work.

Recommended starter object shape:

- `starter_portfolio_wall`
- `starter_studio_lookbook`
- `starter_exhibit_wall`

Recommended first-run tasks:

- Add your first work.
- Add a wall statement.
- Feature one work.
- Add one material or press-kit item.
- Add a set or series only if boards are enabled and simple to expose.

Recommended resource pack:

- `showcase-wall-starter-kit`

Recommended pack items:

- Wall statement template.
- Credits template.
- Press/contact note.
- Licensing or usage note.
- Project PDF placeholder.
- Exhibit statement template.
- Process note template.

Implementation note:

The starter pack should use `verse.library` placement only, following the Reader Reference Starter Kit precedent.

## 13 Recommended MVP Boundary

### Must include

- Catalog recipe entry for `gallery_showcase.showcase_wall`.
- Builder presentation copy and roadmap transition from planned to implemented.
- Compiler route emission for a dedicated `showcaseWall` block.
- Full-bleed `ShowcaseWallBlock`.
- Showcase work adapter.
- Showcase Work View.
- Guarded `metadata.showcase` create/update preservation.
- Feed-list and feed-item projection of Showcase work fields.
- Image-dominant works using existing media posts.
- Featured work behavior.
- Basic work fields: title, statement, medium, year, series, credits.
- Resource references through `verse.library`.
- Materials/Press Kit shelf with permission-gated resource access.
- Owner setup checklist.
- Showcase command provider.
- Public share and focus behavior that does not leak private data.
- Owner/member/visitor states.
- Empty state for no works.
- Empty state for no materials.
- Mobile layout.
- Fresh-verse acceptance proof.
- Browser visual proof.

### Should include if low-risk

- Optional board-backed Sets display.
- `displayOrder` in metadata.
- `coverResourceId` or cover media selection if existing media helpers make it easy.
- Showcase-specific share title/description.
- Starter resource pack.
- Basic stats using existing analytics surfaces.

### Post-MVP

- Work-scoped resources.
- Exhibit-scoped resources.
- Drag-and-drop wall ordering.
- Advanced wall sections.
- Downloadable press package.
- Public inquiry/commission CTA.
- Work view analytics.
- First-class Work or Exhibit tables.
- Board resource integration.
- Rich curator tools.

### Must not include in MVP

- New database tables.
- New Resource Core scopes.
- Marketplace/sales flows.
- Chat rooms or channels.
- Discovery rails.
- Scheduler, cadence, prompt, or gathering features.
- Generic feed-only surface.
- Hardcoded production starter posts.
- Any private or signed resource URL leak.
- Internal implementation terminology in product copy.

## 14 Recommended Data Contract

Use existing post fields:

- `contentFamily: image_dominant`
- `layoutFamily: masonry` or `grid`
- `focusMode: gallery`
- `media` / `mediaUrls`
- `text_content` or caption as fallback description
- `hashtags`
- `visibility`
- author/subaccount fields
- existing like/comment/view counts as available, though they should not dominate the UI

Add guarded Showcase metadata:

```js
metadata.showcase = {
  kind: "work",
  title: "string, required, max 200",
  statement: "string, optional, max 1200",
  medium: "string, optional, max 120",
  year: "string, optional, max 20",
  series: "string, optional, max 120",
  client: "string, optional, max 120",
  credits: "string, optional, max 500",
  location: "string, optional, max 120",
  dimensions: "string, optional, max 120",
  processNote: "string, optional, max 1200",
  featured: false,
  displayOrder: null,
  publishedAt: "ISO timestamp or null",
  resourceIds: [],
  coverResourceId: null
}
```

Recommended validation:

- Only allow `metadata.showcase` when the active self-verse recipe is `gallery_showcase.showcase_wall`.
- Strip unknown Showcase metadata keys.
- Clamp string lengths.
- Coerce booleans.
- Coerce `displayOrder` to a finite number or null.
- Validate `publishedAt` as an ISO timestamp or null.
- Validate `resourceIds` and `coverResourceId` against same-verse Resource Core resources.
- Preserve existing metadata keys on update instead of replacing the entire metadata column blindly.

Required backend projection:

- Feed list items should include a normalized `showcase` projection.
- Feed item detail should include the same `showcase` projection.
- Raw metadata should not be required by the frontend for normal rendering.

Why projection is required:

- Reader already found that self-verse feed-pool responses can omit metadata and visibility.
- Evidence: `docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md:38-57` and `docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md:72-96`.
- The current service has Reader-specific feed enrichment at `backend-logic/verseArch/verseService.js:10208-10215` and Reader item projection at `backend-logic/verseArch/verseService.js:11486-11500`.

Recommended frontend adapter output:

```js
{
  id,
  title,
  statement,
  medium,
  year,
  series,
  client,
  credits,
  location,
  dimensions,
  processNote,
  featured,
  displayOrder,
  publishedAt,
  resourceIds,
  coverResourceId,
  coverUrl,
  mediaUrls,
  visibility,
  author,
  rawPost
}
```

Do not add yet:

- `workId` as a separate entity ID.
- `exhibitId` as a separate entity ID.
- resource scopes such as `work` or `exhibit`.
- commerce fields.
- inquiry/contact form payloads.

## 15 Recommended Design Brief Inputs

Primary surfaces:

- Wall home.
- Featured work area.
- Work grid or masonry wall.
- Work detail view.
- Materials / Press Kit shelf.
- Optional Sets / Series strip.
- Owner setup state.
- Empty state with owner action.
- Visitor empty/private state.
- Share/focus state.

Visual direction:

- Spacious, gallery-like, high media priority.
- Calm text hierarchy.
- Minimal visible social chrome.
- Strong image inspection.
- Work cards should feel framed, not posted.
- Materials should feel like a professional support shelf, not random attachments.

Information hierarchy:

1. Work image.
2. Work title.
3. Statement or short context.
4. Medium/year/series.
5. Credits.
6. Materials.
7. Optional social stats, very quiet if shown.

Owner actions:

- Add work.
- Edit work details.
- Feature/unfeature work.
- Add material.
- Open materials.
- Manage sets.
- Share wall.
- Share selected work.
- Open design controls.
- Complete setup checklist.

Visitor actions:

- Open work.
- View materials allowed by permission.
- Share public work.
- Report content.
- Navigate sets/series.

Copy vocabulary:

- Use: work, wall, showcase, featured work, set, series, materials, press kit, statement, credits, exhibit, studio archive, portfolio.
- Avoid: post, feed, metadata, Resource Core, Feed V2, primitive binding, route mode, manifest, raw resource ID.

States to design:

- No works.
- One work.
- Many works.
- Featured work missing.
- Materials empty.
- Materials private/member-only.
- Work has no statement.
- Mobile narrow grid.
- Slow media loading.
- Permission denied for resource access.
- Visitor on private work.

## 16 Risks And Open Questions

High risk: shipping a renamed feed.

- Evidence: current gallery route emits a generic feed at `backend-logic/verseArch/templateCompiler/compiler.cjs:2158-2180`.
- Mitigation: build a dedicated `showcaseWall` block and `ShowcaseWorkView`.

High risk: Showcase metadata is not preserved today.

- Evidence: create/update only has Reader-specific metadata handling at `backend-logic/verseArch/verseService.js:11964-11983`, `backend-logic/verseArch/verseService.js:12010-12018`, and `backend-logic/verseArch/verseService.js:12050-12158`.
- Mitigation: add a guarded `metadata.showcase` helper and update-preserve behavior in implementation phase.

High risk: feed responses may omit metadata/visibility.

- Evidence: Reader Phase 4 caught this exact issue in live E2E at `docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md:38-57`.
- Mitigation: add Showcase projection and verify list/item endpoints live.

High risk: private resource leak.

- Evidence: Resource access is permission-gated at `backend-logic/verseArch/resources/verseResourceService.js:333-407`; Reader shelf explicitly avoids raw signed URL exposure at `rora-frontend/src/blocks/features/reader/ReaderReferenceShelf.jsx:1-9`.
- Mitigation: use Resource Core access helpers only, and do not place signed/private URLs directly into wall cards.

Medium risk: boards pull the product toward Reference Library.

- Evidence: `boards_collections` is board-first and collection-first at `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:390-429`.
- Mitigation: make boards optional sets, not the primary MVP.

Medium risk: style defaults do not guarantee masonry.

- Evidence: `gallery_showcase` defaults to `minimal` at `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:974-978`, while `minimal` uses list/stack at `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:1014-1041`.
- Mitigation: recipe should explicitly define Showcase presentation defaults.

Medium risk: share copy remains generic.

- Evidence: `backend-logic/shareArch/shareService.js:455-530` has Reader-specific share fields but no Showcase equivalent.
- Mitigation: post-MVP or MVP-if-easy share enrichment using Showcase title and statement.

Medium risk: product copy overpromises.

- Evidence: builder roadmap currently only says planned `Showcase Wall`; it does not define drag/drop, commerce, or advanced analytics at `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:1863-1891`.
- Mitigation: keep MVP copy to works, wall, materials, featured work, and sets.

Low-to-medium risk: naming collision with existing `builder_config.showcase`.

- Evidence: `backend-logic/verseArch/verseService.js:279-374` normalizes `builder_config.showcase` for verse preview/showcase fields. This is not the same as recipe `metadata.showcase`.
- Mitigation: implementation should clearly distinguish Verse preview showcase metadata from work-level Showcase Wall metadata.

Open question: should social engagement be fully hidden or quietly available?

- Current evidence: feed and post focus show social engagement by default.
- Recommended answer: hide or de-emphasize social chrome in the wall and work view, while preserving backend engagement systems.

Open question: should Sets ship in MVP?

- Current evidence: boards APIs exist, but the inspected board block is not a polished Showcase sets UI.
- Recommended answer: include only if low-risk; otherwise ship `series` metadata first.

Open question: should `displayOrder` be required?

- Recommended answer: optional. Use featured first, then display order if present, then publish/latest fallback.

Open question: should materials attach to a work in MVP?

- Recommended answer: yes through validated `resourceIds` in `metadata.showcase`, but keep Resource Core scope at `verse.library`.

## 17 Exact Files Inspected

Instruction and prior reports:

- `docs/parking3.md`
- `docs/reports/self-verse-recipe-construction/remaining-three-archetypes-next-recipe-report-2026-06-29.md`
- `docs/recipes/reader/reports/phase0_preflight_audit.md`
- `docs/recipes/reader/reports/phase1_backend_data_contract_report.md`
- `docs/recipes/reader/reports/phase2_catalog_compiler_foundation_report.md`
- `docs/recipes/reader/reports/phase3_frontend_reader_experience_report.md`
- `docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md`
- `docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md`

Catalog, compiler, and builder:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/services/recipeInstanceService.js`
- `rora-frontend/src/verseBuilderCatalog.js`

Feed, posts, share, and schemas:

- `backend-logic/verseArch/verseService.js`
- `backend-logic/shared/sharedModels.js`
- `backend-logic/verseArch/schemas/versePostUpdateSchema.js`
- `backend-logic/shareArch/shareService.js`
- `rora-frontend/src/pages/ShareLandingPage.jsx`
- `rora-frontend/src/blocks/features/feedBlock.jsx`
- `rora-frontend/src/blocks/features/postBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/postFocusBlock.jsx`

Reader frontend precedents:

- `rora-frontend/src/blocks/features/readerArchiveBlock.jsx`
- `rora-frontend/src/blocks/features/reader/readerWork.js`
- `rora-frontend/src/blocks/features/reader/ReaderComposer.jsx`
- `rora-frontend/src/blocks/features/reader/ReaderReferenceShelf.jsx`
- `rora-frontend/src/blocks/features/verseReaderBlock.jsx`

Resources:

- `backend-logic/verseArch/resources/verseResourceSchemas.js`
- `backend-logic/verseArch/resources/verseResourceRoutes.js`
- `backend-logic/verseArch/resources/verseResourceService.js`
- `backend-logic/verseArch/resources/resourcePackRegistry.js`
- `backend-logic/verseArch/resources/resourcePackPlacementResolver.js`
- `rora-frontend/src/api/verseResourcesCore.js`
- `rora-frontend/src/blocks/features/recipes/shared/RecipeResourceMaterials.jsx`
- `rora-frontend/src/commands/providers/resourceCommands.js`

Boards:

- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/schemas/createBoardSchema.js`
- `backend-logic/verseArch/schemas/addPostToBoardSchema.js`
- `rora-frontend/src/blocks/features/grunge/grungeBoardBlock.jsx`

Command panel:

- `rora-frontend/src/commands/providers/recipeProviderRegistry.js`
- `rora-frontend/src/commands/commandRegistry.js`
- `rora-frontend/src/commands/commandNormalize.js`
- `rora-frontend/src/commands/providers/recipes/readerCommands.js`
- `rora-frontend/src/commands/providers/recipes/hearthCommands.js`
- `rora-frontend/src/blocks/layout/verseNav.jsx`

Block registry and layout:

- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/pages/Verse.jsx`

## 18 Handoff Packet For Product Definition

Recommended definition:

Showcase Wall is a visual portfolio/exhibit recipe for `gallery_showcase`. It turns image-dominant posts into framed works with metadata, materials, featured placement, optional sets, and a dedicated work view. It should feel like a curated wall, not a feed.

Recommended MVP:

- Add `gallery_showcase.showcase_wall`.
- Add a dedicated wall surface and work view.
- Add guarded `metadata.showcase`.
- Reuse existing Feed V2 posts, media, visibility, Resource Core, share, command panel, and optional boards.
- Keep resources at `verse.library`.
- Ship owner setup and command controls.
- Verify fresh-verse owner/member/visitor paths in browser.

Recommended data model:

- Store works as existing posts.
- Store work-specific fields under `metadata.showcase`.
- Project normalized Showcase data from feed list and feed item endpoints.
- Reference materials by Resource Core IDs in metadata.
- Use boards only as optional Sets support.

Recommended first implementation phases:

1. Backend contract phase:
   - Add `metadata.showcase` validation, create/update preservation, resource validation, feed projection, and share enrichment if low-risk.

2. Catalog/compiler phase:
   - Add recipe overlay, presentation copy, primitive bindings, route emission, setup checklist, starters, command capabilities, and resource pack metadata.

3. Frontend surface phase:
   - Add `ShowcaseWallBlock`, work adapter, work view, materials shelf, composer/edit path, setup state, empty states, and mobile layout.

4. Commands phase:
   - Add Showcase recipe provider and runtime action bridge.

5. QA phase:
   - Run unit/integration checks, browser proof, fresh-verse creation proof, share/focus proof, resource privacy proof, and mobile screenshots.

Do not start implementation until product agrees on:

- Exact required fields for `metadata.showcase`.
- Whether Sets are in MVP or post-MVP.
- Whether social engagement is hidden or quietly shown.
- Whether share enrichment is MVP.
- Which starter variants should ship first.

Final recommendation:

Build `gallery_showcase.showcase_wall` next, but build it as a real recipe surface. The platform can reuse most of the plumbing, but the value comes from the new work-level contract and the wall/work presentation layer. The highest-leverage path is Reader-style implementation discipline applied to a visual portfolio product.
