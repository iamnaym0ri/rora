# Reader Recipe Phase 0 Preflight Audit

## 0. Phase Context Packet
- Recipe: `editorial_journal.reader` / display name `Reader`.
- Current phase: Phase 0 preflight audit only.
- Source docs read:
  - `docs/parking3.md` - required this exact report path/shape and forbade implementation writes; report format and evidence rule are at `docs/parking3.md:641-760`.
  - `docs/blueprint.md` - Reader blueprint; recipe identity at `docs/blueprint.md:1-6`, hard constraints at `docs/blueprint.md:26-46`, implementation order at `docs/blueprint.md:278-282`.
  - `docs/designSpecs.html` - design spec title at `docs/designSpecs.html:5`; bundled runtime/CSS spec begins at `docs/designSpecs.html:184`.
  - `docs/reports/self-verse-recipe-construction/editorial-reader-system-map-report-2026-06-26.md` - prior system map inspected for context only; this audit rechecked the live tree.
- Repo branch / commit: `main` / `6143f260`.
- Date: 2026-06-26.
- Permitted writes: only this Phase 0 audit report under `docs/recipes/reader/reports/`.
- Implementation writes made: none. No catalog, compiler, frontend, backend, schema, migration, or production database writes were made.

## 1. Executive Verdict
- Overall readiness: blocked for direct Reader implementation; safe next step is backend/data contract repair first. The catalog/compiler spine is usable, Resource Core is mostly ready, and the existing Reader View block is a base, but Reader metadata is not preserved through create/update and `/verses/feed/item` does not return metadata.
- Biggest blocker: `metadata.reader` cannot be trusted today. `createAestheticPost` and `updateAestheticPost` rebuild `metadata` from aesthetic-only keys and omit arbitrary `meta.reader` data (`backend-logic/verseArch/verseService.js:11856-11864`, `backend-logic/verseArch/verseService.js:11947-11954`). The focused feed item response also omits `metadata` (`backend-logic/verseArch/verseService.js:11376-11410`).
- Recommended body mode: Mode B for Phase 1 / early v1. Store excerpt/summary in the post and attach full papers/PDFs through `metadata.reader.resourceIds`. Mode A is database-possible because `rora_posts.text_content` is `text` (`Rora Vault/00 Generated/database-schema.md:1166`), but the current public create/update path is caption-based and update validation caps caption at 2000 chars (`backend-logic/verseArch/schemas/versePostUpdateSchema.js:21`).
- Migration needed: no new tables, scopes, routes, or durable migration expected yet. Needs verification: the live Supabase RPCs for feed list/create/update must be checked if Phase 1 changes require RPC SQL; the local wrapper already passes `p_metadata` to create/update RPCs (`backend-logic/shared/sharedModels.js:294-308`, `backend-logic/shared/sharedModels.js:354-366`).
- Recommended next phase: Phase 1 should be Claude Code backend/data contract.
- Recommended phase count: keep the planned four implementation phases after this audit, but make Phase 1 the data contract gate before catalog/compiler UI work.
- Should Phase 1 be Codex or Claude Code: Claude Code. It needs narrow, surgical backend work around metadata preservation, feed item payloads, resource id validation, and regression tests before broader Codex-safe catalog/frontend phases.

## 2. What Reader Is
Reader is a recipe overlay on the existing `editorial_journal` archetype, not a new archetype or product surface (`docs/blueprint.md:6`, `docs/blueprint.md:26`).
It turns an Editorial Verse into a publishing archive for essays, papers, PDFs, references, and author-backed writing.
Reader works are existing `rora_posts` / Feed V2 items filtered to `contentFamily = text_only` (`docs/blueprint.md:40-42`).
Reader-specific per-work fields live under `metadata.reader` (`docs/blueprint.md:54-71`).
Reference Shelf uses the existing Verse Resource Library, `verse.library`, with `scope_type = verse` and `scope_id = null` (`docs/blueprint.md:43`, `docs/blueprint.md:211`).
Featured work is metadata-backed through `metadata.reader.featured = true`, not a new featured table (`docs/blueprint.md:46`, `docs/blueprint.md:214`).
The archive must be a `readerArchive` shell, not the generic social feed (`docs/blueprint.md:28`, `docs/blueprint.md:113-115`).
Reader View is based on the existing `verseReaderBlock.jsx`, enhanced to read `metadata.reader` (`docs/blueprint.md:79`, `docs/blueprint.md:159`).
The composer writes title, excerpt, topic, visibility, source label, and references, while forcing `contentFamily: text_only` (`docs/blueprint.md:150`).
Share should use existing Verse share infrastructure and keep the destination shape unchanged (`docs/blueprint.md:199`, `docs/blueprint.md:240`).
Mobile is first-class: single column, scrollable topic chips, comfortable Reader View, and no horizontal overflow (`docs/blueprint.md:246`).

## 3. Hard Constraints
- Do not create a new archetype. Blueprint says Reader overlays `editorial_journal` (`docs/blueprint.md:40`).
- Do not create a new works table. Reader works are `rora_posts` / Feed V2 (`docs/blueprint.md:41`).
- Do not create author, topic, featured, source, or resource-scope tables. Blueprint explicitly rejects new works/author/topic/resource scopes (`docs/blueprint.md:26`, `docs/blueprint.md:44-46`).
- Do not introduce Reader-specific routes such as `article/<postId>`, `issue/<issueId>`, `reader/main`, or `source/<sourceId>` (`docs/blueprint.md:44`).
- Do not render the generic social feed as the final Reader archive; `ReaderArchiveBlock` is mandatory (`docs/blueprint.md:28`, `docs/blueprint.md:317`).
- Do not expose visible metadata fields until backend round-trip preservation is proven (`docs/blueprint.md:202`).
- Do not bypass Resource Core permissions for files or PDFs; signed access must remain permission-gated (`backend-logic/verseArch/resources/verseResourceService.js:333-345`, `backend-logic/verseArch/resources/verseResourceService.js:345-407`).
- Do not add production writes during this phase; `docs/parking3.md` limited this phase to recon and this report (`docs/parking3.md:641-760`).

## 4. Repo Context Gathered
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` - checked base `editorial_journal` posture and existing recipe shapes.
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs` - checked builder presentation and recipe menu state.
- `backend-logic/verseArch/templateCompiler/compiler.cjs` - checked recipe resolution, manifest emission, region policy, command panel capabilities, first-run tasks, and route assembly.
- `backend-logic/verseArch/services/recipeInstanceService.js` - checked recipe instance persistence columns and insert/read paths.
- `Rora Vault/00 Generated/database-schema.md` - checked `rora_posts` columns and Feed V2 semantic fields.
- `backend-logic/shared/sharedModels.js` - checked low-level create/update RPC wrappers for metadata parameters.
- `backend-logic/verseArch/verseService.js` - checked Feed V2 validation, feed list, feed item, create post, update post, and setup completion.
- `backend-logic/verseArch/schemas/versePostUpdateSchema.js` and `backend-logic/verseArch/schemas/versePostCreateSchema.js` - checked route validation and caption length.
- `backend-logic/verseArch/resources/*` and `rora-frontend/src/api/verseResourcesCore.js` - checked Resource Core scope, listing, create/upload, attach, and signed access contracts.
- `rora-frontend/src/blocks/blockPayload.js` - checked block registration.
- `rora-frontend/src/blocks/features/verseReaderBlock.jsx` - checked existing Reader View base.
- `rora-frontend/src/blocks/features/feedBlock.jsx` - checked generic feed behavior and metadata dropping in frontend normalization.
- `rora-frontend/src/blocks/features/ownerSetupBlock.jsx` plus backend setup task handlers - checked owner setup readiness.
- `rora-frontend/src/commands/*` - checked command panel provider registry, capabilities, and resource commands.
- `backend-logic/shareArch/*` and `rora-frontend/src/pages/ShareLandingPage.jsx` - checked share type, shareability, payload builder, and `focusPostId` landing.
- `docs/designSpecs.html` - checked required visual component map and CSS hooks.

## 5. Catalog / Compiler Findings
- Base `editorial_journal` exists and is reader-leaning: default surface `feed`, default feed family `text_only`, sort `latest`, boards/chat/discovery/gathering disabled, and `feedRouteMode: 'editorial'` (`backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:730-750`).
- Base region policy is one-region, center role `reader`, accepted roles `feed` and `identity` (`backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:760-767`).
- Reader recipe is absent from `editorial_journal`. The object ends without a `recipes` key at `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:730-768`; by contrast, existing recipe overlays live under `recipes`, for example `hybrid_club.recipes.hearth` (`backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:60-67`).
- Builder presentation has base Editorial Verse copy and a `one_region_reader` sketch (`backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:223-260`).
- Recipe presentation does not include Reader. `RECIPE_PRESENTATION` starts with `channel_hub` (`backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:315-355`), while Reader is only listed as planned for `editorial_journal` (`backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs:1562-1566`).
- Compiler already resolves recipe overlays from builder config and falls back with a warning when missing (`backend-logic/verseArch/templateCompiler/compiler.cjs:83-93`).
- Compiler already serializes `manifest.recipe` fields including key, label, design tokens, allowed controls, first-run tasks, primitive bindings, setup checklist, and starter structure (`backend-logic/verseArch/templateCompiler/compiler.cjs:788-896`).
- Recipe region policy can override archetype policy through `buildRegionPolicy` (`backend-logic/verseArch/templateCompiler/compiler.cjs:1236-1266`).
- First-run tasks already come from recipe starter tasks when present (`backend-logic/verseArch/templateCompiler/compiler.cjs:1666-1680`).
- Current editorial route assembly emits navbar, `verseIdentity`, and generic `feed`; it does not emit `readerArchive` (`backend-logic/verseArch/templateCompiler/compiler.cjs:2012-2022`).
- Command panel capabilities are partially recipe-gated: moderation/support/stats/design/setup/diagnostics are true only for `channel_hub` or `recipe.shellKind === 'single-room'` (`backend-logic/verseArch/templateCompiler/compiler.cjs:984-998`). Reader must intentionally opt into the groups it needs without inheriting chat-room behavior.
- Recipe instance persistence is available for active recipe identity and compiled snapshots (`backend-logic/verseArch/services/recipeInstanceService.js:159-212`).

## 6. Works / Post Metadata Findings
- Database shape supports the basic plan: `rora_posts` has `text_content`, `media`, `hashtags`, `visibility`, `metadata jsonb`, `verse_type`, `verse_id`, and Feed V2 semantic fields (`Rora Vault/00 Generated/database-schema.md:1158-1187`).
- Feed V2 validation supports `text_only`, layout `column`, and focus mode `reader` (`backend-logic/verseArch/verseService.js:3901-3908`).
- The low-level model wrappers already pass metadata to Supabase RPCs via `p_metadata` on create and update (`backend-logic/shared/sharedModels.js:294-308`, `backend-logic/shared/sharedModels.js:354-366`).
- The public create path currently parses `req.body.meta` but sends only aesthetic metadata keys: `primaryAesthetic`, `vibeTags`, `style`, `allowComments`, `allowRemix`, `contentWarning`, `seed` (`backend-logic/verseArch/verseService.js:11783-11866`). It does not preserve `meta.reader`.
- The update path has the same metadata loss: it rebuilds metadata from aesthetic keys and omits `reader` (`backend-logic/verseArch/verseService.js:11893-11956`).
- The update schema is `.passthrough()`, so unknown `meta` fields can survive validation (`backend-logic/verseArch/schemas/versePostUpdateSchema.js:15-34`). The loss occurs in service mapping, not validation.
- Caption length is currently capped at 2000 on update (`backend-logic/verseArch/schemas/versePostUpdateSchema.js:21`) and in the legacy create schema (`backend-logic/verseArch/schemas/versePostCreateSchema.js:3-7`). This is why Mode A longform-in-post is not ready through the existing public path.
- Feed list uses requested or manifest `contentFamily` and hard-filters candidates by family (`backend-logic/verseArch/verseService.js:9572-9576`, `backend-logic/verseArch/verseService.js:9807-9815`).
- Feed list maps full candidate posts through `withFeedV2Aliases` by spreading `...post` (`backend-logic/verseArch/verseService.js:10084-10089`). Needs verification: the live RPC/feed pool must be confirmed to include `metadata` in the raw post rows.
- Feed item fetches from the same self-verse pool and finds a single post (`backend-logic/verseArch/verseService.js:10837-10855`), but its response whitelists fields and omits `metadata` (`backend-logic/verseArch/verseService.js:11376-11410`).
- Verdict: blocked for visible Reader metadata and Reader View until create/update preserves `metadata.reader` and focused feed item returns either `metadata` or a safe `reader` projection.

## 7. Resource Library Findings
- Resource scopes already include `verse`, and `verse` is the only scope with null `scope_id` (`backend-logic/verseArch/resources/verseResourceSchemas.js:17-39`).
- Resource create supports `resource_type`, title, description, URL, visibility, metadata, and optional initial placement (`backend-logic/verseArch/resources/verseResourceSchemas.js:54-69`).
- Resource list filters support `scope_type`, `scope_id`, type, visibility, status, archive toggle, limit, and cursor (`backend-logic/verseArch/resources/verseResourceSchemas.js:91-100`).
- Backend routes exist under `/verses/:id/resources`, including list/create/get/access/update/archive/delete/link attach (`backend-logic/verseArch/resources/verseResourceRoutes.js:16-27`).
- Resource list resolves scope links first when a scope filter is supplied (`backend-logic/verseArch/resources/verseResourceService.js:280-288`) and then returns permission-filtered rows (`backend-logic/verseArch/resources/verseResourceService.js:291-310`).
- Model listing includes metadata and storage/access columns (`backend-logic/verseArch/resources/verseResourceModel.js:19-22`) and filters by verse, status, visibility, moderation, type, and resource ids (`backend-logic/verseArch/resources/verseResourceModel.js:274-310`).
- Scope link lookup handles `scope_type = 'verse'` with `.is('scope_id', null)` (`backend-logic/verseArch/resources/verseResourceModel.js:401-408`).
- File/PDF access is permission-gated before returning public URLs or minting signed private URLs (`backend-logic/verseArch/resources/verseResourceService.js:333-345`, `backend-logic/verseArch/resources/verseResourceService.js:345-407`).
- Frontend Resource Core client supports list, create, upload, get, access, attach, and detach (`rora-frontend/src/api/verseResourcesCore.js:175-213`, `rora-frontend/src/api/verseResourcesCore.js:281-286`).
- Command panel resource UI already creates resources and can attach to the `verse` scope without `scope_id` (`rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx:370-385`, `rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx:468-475`).
- Existing `RecipeResourceMaterials` is useful as a reference for permission-safe shelf behavior, but its default scope helpers stringify `scopeId` (`rora-frontend/src/blocks/features/RecipeResourceMaterials.jsx:65-81`). For `verse.library`, either override these helpers or build a Reader-specific shelf.
- Verdict: partial. Backend Resource Core is ready for `verse.library`; Reader still needs `ReaderReferenceShelf` and same-verse validation for per-work `metadata.reader.resourceIds`.

## 8. Frontend Block Findings
- The block registry imports reusable core blocks including `FeedBlock`, `VerseIdentityBlock`, `VerseReaderBlock`, `OwnerSetupBlock`, `ActionSheetBlock`, and `CommandPanelBlock` (`rora-frontend/src/blocks/blockPayload.js:7-42`).
- The registry maps `feed`, `verseIdentity`, `verseReader`, `posts`, `ownerSetup`, `actionSheet`, and `commandPanel` (`rora-frontend/src/blocks/blockPayload.js:89-132`).
- There is no `readerArchive` block registration today (`rora-frontend/src/blocks/blockPayload.js:89-132`).
- `VerseReaderBlock` already fetches `GET /verses/feed/item` with `{ postId, verseType, verseId }` (`rora-frontend/src/blocks/features/verseReaderBlock.jsx:54-62`).
- `VerseReaderBlock` renders a Reader shell, title fallback, author/date, optional hero media, and body paragraphs (`rora-frontend/src/blocks/features/verseReaderBlock.jsx:87-138`).
- `VerseReaderBlock` does not read `metadata.reader` for title, topic, excerpt/deck, source label, resource ids, or paper/ink mode (`rora-frontend/src/blocks/features/verseReaderBlock.jsx:87-138`).
- `FeedBlock` already uses manifest/runtime feed family to request a `contentFamily` filter (`rora-frontend/src/blocks/features/feedBlock.jsx:361-383`).
- `FeedBlock` frontend normalization drops raw metadata and returns a narrow packet with text, media, counts, author, score, etc. (`rora-frontend/src/blocks/features/feedBlock.jsx:501-532`).
- The `text_only` branch is still social-feed-like: author, sliced text title, body, Heart/Comment counts, and "Open in reader" hint (`rora-frontend/src/blocks/features/feedBlock.jsx:1039-1064`).
- Owner setup is reusable once Reader first-run tasks are compiled: it reads tasks from runtime or `verseManifest.recipe.firstRunTasks`, is owner-only, and emits complete-task intents (`rora-frontend/src/blocks/features/ownerSetupBlock.jsx:42-60`, `rora-frontend/src/blocks/features/ownerSetupBlock.jsx:143-163`).
- Backend setup persistence exists and is owner-gated (`backend-logic/verseArch/verseModel.js:3832-3855`, `backend-logic/verseArch/verseService.js:16449-16474`, `backend-logic/verseArch/verseController.js:139`).
- Verdict: partial. Existing blocks provide substrate, but the Reader archive, work cards, metadata adapter, shelf, composer, and Reader View enhancements are not implemented.

## 9. Command Panel Findings
- Command registry resolves recipe key from manifest/raw payload and uses manifest runtime capabilities (`rora-frontend/src/commands/commandRegistry.js:56-80`).
- Command provider chain already includes global, archetype, recipe, members, resources, manifest, and runtime providers (`rora-frontend/src/commands/commandRegistry.js:140-160`).
- Recipe provider registry currently registers `channel_hub`, `hearth`, and `open_hours`; it has no Reader provider (`rora-frontend/src/commands/providers/recipeProviderRegistry.js:15-25`).
- Recipe user-facing labels also omit Reader (`rora-frontend/src/commands/providers/recipeProviderRegistry.js:30-34`).
- Capability filtering removes commands only when a command group capability is explicitly `false`; unknown capabilities default on (`rora-frontend/src/commands/commandNormalize.js:114-124`).
- Resource commands run for self-verses/recipes and non-visitors unless `capabilities.resources === false` (`rora-frontend/src/commands/providers/resourceCommands.js:41-49`).
- Resource command set already includes open/search/status/add/link/text/upload/import commands (`rora-frontend/src/commands/providers/resourceCommands.js:51-167`).
- Compiler currently sets design/setup/diagnostics false for recipes that are not `channel_hub` or `single-room` (`backend-logic/verseArch/templateCompiler/compiler.cjs:984-998`), so Reader should explicitly compile the command groups it needs.
- Recommended Reader commands later: new work, manage topics, feature/unfeature work, edit author profile, open reference shelf, add reference, share archive, share work, view setup. Avoid chat room/channel/member-lounge commands.
- Verdict: partial. Generic command architecture and resource commands are usable; Reader needs a provider registration and capability tuning.

## 10. Share Findings
- Share type `VERSE_POST` already exists as `"verse-post"` (`backend-logic/shareArch/shareTypes.js:9-12`).
- Verse-post in-app destination uses `/verse/<verseSlug>/<defaultSurface>?focusPostId=<id>` when a self-verse slug/default surface is available (`backend-logic/shareArch/shareService.js:181-188`, `backend-logic/shareArch/shareService.js:230-249`).
- Share landing reconstructs `verse-post` paths with `focusPostId` (`rora-frontend/src/pages/ShareLandingPage.jsx:55-64`).
- Verse-post shareability requires `visibility === "public"` (`backend-logic/shareArch/shareService.js:333-343`).
- Share model selects `metadata` for posts (`backend-logic/shareArch/shareModel.js:21-43`) and fetches verse posts by id where `verse_type` is not null (`backend-logic/shareArch/shareModel.js:66-78`).
- Current verse-post payload builder does not use `metadata.reader`; it builds slug from `row.text_content` / creator fallback and title/description from generic display name/text (`backend-logic/shareArch/shareService.js:454-523`).
- Blueprint requires work share to pull `metadata.reader.title` and `excerpt` while keeping destination unchanged (`docs/blueprint.md:199`, `docs/blueprint.md:240`).
- Verdict: partial. Routing and visibility gates are ready; metadata-aware title/description are missing.

## 11. Design Spec Component Map
- Design identity: `Reader - editorial_journal.reader` (`docs/designSpecs.html:5`).
- Primary CSS/runtime hook source is the bundled spec at `docs/designSpecs.html:184`.
- Required archive shell: `.rd-app`, `.rd-shell`, `.rd-top`, `.rd-brand`, `.rd-nav`, `.rd-mast`, `.rd-grid`, `.rd-rail`.
- Required archive components: `ReaderArchiveBlock`, `ReaderMasthead`, `ReaderTopicChips`, latest work card, work index row, featured works, reference shelf, stats, curator/author strip, owner setup strip, empty states, and mobile bottom tabbar. These map to `.rd-mast`, `.rd-topics`, `.rd-latest`, `.rd-work`, `.rd-feat`, `.rd-ref`, `.rd-stats`, `.rd-author`, `.rd-setup`, `.rd-empty`, and `.rd-tabbar` in `docs/designSpecs.html:184`.
- Required Reader View components: enhanced `VerseReaderBlock`/`ReaderViewEnhancement` with `.rd-readerview`, `.rd-rv-head`, `.rd-rv-meta`, `.rd-rv-abstract`, `.rd-rv-body`, `.rd-rv-source`, and paper mode `.rd-readerview.paper` in `docs/designSpecs.html:184`.
- Required composer components: `ReaderWorkComposer` with `.rd-compose`, `.rd-cfield`, `.rd-cinput`, `.rd-seg`, and publish controls in `docs/designSpecs.html:184`.
- Visual palette: Ink Archive dark surfaces with brass, slate, sage, danger, and Ivory Dossier paper mode; exact CSS variables and paper color `#efe9dc` appear in the bundled CSS at `docs/designSpecs.html:184`.
- Typography roles: Cormorant Garamond italic for masthead/work titles, Spectral for body, Inter for UI, JetBrains Mono for labels, Pacifico for wordmark; font-face declarations appear in `docs/designSpecs.html:184`.
- Reuse candidates:
  - `verseIdentity` for author/profile context.
  - `ownerSetup` for first-run setup, styled/adapted into `.rd-setup`.
  - `verseReader` as focused article base.
  - Resource Core API and permission-safe shelf patterns for references.
  - Existing share landing and action sheet infrastructure.
- New components:
  - `ReaderArchiveBlock`
  - `ReaderWorkCard`
  - `ReaderMasthead`
  - `ReaderTopicChips`
  - `ReaderReferenceShelf`
  - `ReaderAuthorProfileStrip`
  - `ReaderFeaturedWorksSection`
  - `ReaderWorkComposer`
  - `ReaderEmptyStates`
  - Reader command provider
- Heavily adapted components:
  - `VerseReaderBlock` for `metadata.reader`.
  - Feed data adapter for metadata projection and topic grouping.
  - Share payload builder for Reader title/excerpt.
  - Resource shelf presentation for `verse.library`.
- Pure presentation work:
  - Masthead styling, archive grid/rail, topic chips, work cards, featured cards, stats, empty states, mobile tabbar, paper/ink reading mode.
- Backend data needed:
  - Feed list with metadata.
  - Feed item with metadata or `reader` projection.
  - `metadata.reader` create/update preservation.
  - `resourceIds` same-verse validation.
  - `verse.library` resources and signed access.
  - setup tasks and share payloads.
- Owner/member/visitor states:
  - Owner sees setup, composer, manage references, feature controls.
  - Members see permitted works/resources based on visibility.
  - Visitors must not see private/member-only resources; share only works for public posts.
- Mobile-specific:
  - Single column archive, scrollable chips, rail collapsed, bottom tabbar, no horizontal overflow, and Reader View metadata above body/resources below (`docs/blueprint.md:246`).

## 12. Risks And Blockers
- Risk: Reader metadata lost on create/update.
  - Severity: blocker.
  - Evidence: create/update rebuild metadata from aesthetic-only keys (`backend-logic/verseArch/verseService.js:11856-11864`, `backend-logic/verseArch/verseService.js:11947-11954`).
  - Recommended handling: add guarded Reader metadata adapter/merge path scoped to `editorial_journal.reader` or manifest recipe key; preserve non-Reader behavior.
  - Phase: Phase 1.
- Risk: Reader View cannot render metadata.
  - Severity: blocker.
  - Evidence: focused feed item omits `metadata` from response (`backend-logic/verseArch/verseService.js:11376-11410`); `VerseReaderBlock` reads only generic title/text/media/author/date (`rora-frontend/src/blocks/features/verseReaderBlock.jsx:87-138`).
  - Recommended handling: return `metadata` or a safe `reader` projection from `/verses/feed/item`; then enhance Reader View.
  - Phase: Phase 1 for backend, later frontend phase for rendering.
- Risk: feed list metadata availability is uncertain.
  - Severity: high.
  - Evidence: list maps `...post` through `withFeedV2Aliases` (`backend-logic/verseArch/verseService.js:10084-10089`), but the feed-pool RPC definition was not found in this audit.
  - Recommended handling: verify live RPC output includes `metadata`; if not, patch the RPC SQL directly as a small/medium Supabase change using backend `.env` credentials per repo rules.
  - Phase: Phase 1.
- Risk: longform body mode may exceed route contract.
  - Severity: high.
  - Evidence: DB column is `text` (`Rora Vault/00 Generated/database-schema.md:1166`), but route schemas cap captions at 2000 (`backend-logic/verseArch/schemas/versePostUpdateSchema.js:21`).
  - Recommended handling: use Mode B initially; only enable Mode A after a Reader-specific body contract is validated and tested.
  - Phase: Phase 1 decision, later composer phase implementation.
- Risk: generic social feed leaks into final Reader UI.
  - Severity: high.
  - Evidence: compiler currently emits generic `feed` for editorial routes (`backend-logic/verseArch/templateCompiler/compiler.cjs:2012-2022`), and `FeedBlock` text cards show social counts (`rora-frontend/src/blocks/features/feedBlock.jsx:1039-1064`).
  - Recommended handling: compiler must emit `readerArchive`; frontend must register/build `ReaderArchiveBlock`.
  - Phase: after Phase 1 data contract, likely Phase 2.
- Risk: resource visibility leakage or cross-verse resource attachment.
  - Severity: high.
  - Evidence: Resource Core has permission gates (`backend-logic/verseArch/resources/verseResourceService.js:333-345`), but Reader-specific `metadata.reader.resourceIds` validation does not exist yet.
  - Recommended handling: validate every attached `resourceId` belongs to the same verse and let Resource Core filter what the viewer can see.
  - Phase: Phase 1 for validation, frontend shelf later.
- Risk: command panel lacks Reader provider.
  - Severity: medium.
  - Evidence: provider registry lacks `reader` (`rora-frontend/src/commands/providers/recipeProviderRegistry.js:21-25`).
  - Recommended handling: add `readerCommands.js` and labels, then compile capabilities so Reader gets useful owner/resource/setup/design commands without chat groups.
  - Phase: later frontend command phase.
- Risk: share previews are generic.
  - Severity: medium.
  - Evidence: share payload builder ignores `metadata.reader` (`backend-logic/shareArch/shareService.js:454-523`) despite model selecting metadata (`backend-logic/shareArch/shareModel.js:21-43`).
  - Recommended handling: if `metadata.reader.title/excerpt` exist, use them for slug/title/description while retaining existing destination.
  - Phase: Phase 1 or share polish phase.

## 13. Recommended Implementation Plan
1. Codex-safe tasks
   - Add `editorial_journal.recipes.reader` in `diversityCatalog.cjs` using existing recipe shape patterns and no new tables/scopes.
   - Add Reader presentation in `builderPresentationCatalog.cjs`.
   - Update compiler to emit `readerArchive` for `editorial_journal.reader` and preserve generic editorial behavior for recipe-less Editorial Verses.
   - Register `ReaderArchiveBlock` in `blockPayload.js`.
   - Build Reader archive UI from existing feed/resource APIs once metadata contract is green.
   - Enhance `VerseReaderBlock` presentation for `metadata.reader` once feed item payload is green.
   - Add Reader command provider and labels.
   - Add focused frontend tests and mobile layout checks.

2. Claude-Code surgical tasks
   - Add a guarded backend Reader metadata adapter for create/update that preserves `metadata.reader` and does not change non-Reader post behavior.
   - Add validation for `metadata.reader.resourceIds` so referenced resources belong to the same verse.
   - Return metadata or a sanitized Reader projection from `/verses/feed/item`.
   - Verify feed list raw rows include `metadata`; if live RPC omits it, patch the RPC SQL with direct Supabase SQL per repo rules.
   - Decide and enforce Mode B vs Mode A in the route contract.
   - Update share payload builder to use `metadata.reader.title` and `metadata.reader.excerpt`.
   - Add backend contract tests for metadata round-trip, feed item metadata, resource id validation, share payload, and non-Reader regression.

## 14. Exact Files To Touch Later
- backend catalog/compiler
  - `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
  - `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
  - `backend-logic/verseArch/templateCompiler/compiler.cjs`
  - `backend-logic/verseArch/services/recipeInstanceService.js` only if recipe identity persistence needs test fixture support; current insert/select path is present (`backend-logic/verseArch/services/recipeInstanceService.js:159-212`).
- backend post/feed/share/resource
  - `backend-logic/verseArch/verseService.js`
  - `backend-logic/verseArch/schemas/versePostUpdateSchema.js`
  - `backend-logic/verseArch/schemas/versePostCreateSchema.js` if create validation is brought into this route path.
  - `backend-logic/shared/sharedModels.js` likely tests only; it already passes metadata to RPCs (`backend-logic/shared/sharedModels.js:294-308`, `backend-logic/shared/sharedModels.js:354-366`).
  - `backend-logic/shareArch/shareService.js`
  - `backend-logic/shareArch/shareModel.js` likely tests only; it already selects metadata (`backend-logic/shareArch/shareModel.js:21-43`).
  - `backend-logic/verseArch/resources/verseResourceService.js` or a nearby Reader helper if same-verse resource id validation is centralized.
- frontend blocks
  - `rora-frontend/src/blocks/blockPayload.js`
  - new `rora-frontend/src/blocks/features/readerArchiveBlock.jsx`
  - new Reader subcomponents near `rora-frontend/src/blocks/features/` or a `reader/` subfolder, matching repo patterns.
  - `rora-frontend/src/blocks/features/verseReaderBlock.jsx`
  - `rora-frontend/src/blocks/features/feedBlock.jsx` only if shared metadata normalization is required; prefer Reader-specific adapter to avoid social feed churn.
  - `rora-frontend/src/blocks/features/RecipeResourceMaterials.jsx` only if reused with proper `verse` scope overrides; otherwise create `ReaderReferenceShelf`.
  - relevant CSS file(s) for `.rd-*` hooks.
- frontend commands
  - `rora-frontend/src/commands/providers/readerCommands.js`
  - `rora-frontend/src/commands/providers/recipeProviderRegistry.js`
  - command tests under `rora-frontend/src/commands/__tests__/`.
- tests
  - backend unit/contract tests for create/update metadata, feed item metadata, feed list metadata, resource id validation, share payload, and non-Reader regression.
  - frontend component/runtime tests for `ReaderArchiveBlock`, `VerseReaderBlock` metadata rendering, reference shelf visibility, command provider registration, and empty states.
  - manual/Playwright checks for share `focusPostId`, mobile archive, mobile Reader View, private/public resource access, and no horizontal overflow.

## 15. Phase 1 Recommendation
Phase 1 should be Claude Code backend/data contract.

Reason: metadata preservation and feed item metadata are blocked. The instruction gate in `docs/parking3.md` says if metadata preservation or feed item metadata is blocked, Phase 1 should be Claude Code backend/data contract (`docs/parking3.md:715-723`). This audit found both blockers:
- Create/update omit `metadata.reader` (`backend-logic/verseArch/verseService.js:11856-11864`, `backend-logic/verseArch/verseService.js:11947-11954`).
- Feed item omits `metadata` (`backend-logic/verseArch/verseService.js:11376-11410`).

Exact Phase 1 scope:
- Preserve `metadata.reader` on Reader work create/update behind a recipe/manifest/self-verse guard.
- Return safe Reader metadata from `/verses/feed/item`.
- Verify feed list metadata from the live feed-pool RPC.
- Validate `metadata.reader.resourceIds` are same-verse resources.
- Keep Mode B as the default body contract unless a tested Reader longform body path is added.
- Add share title/excerpt support if it can be done in the same narrow pass; otherwise leave it as the first Phase 2 backend task.
- Prove no non-Reader post behavior changed.

## 16. Acceptance Gates For Phase 1
- Backend create of a Reader work persists `metadata.reader.title`, `excerpt`, `topic`, `topicKey`, `featured`, `publishedAt`, `resourceIds`, `coverResourceId`, and `sourceLabel`.
- Backend update of a Reader work preserves/merges `metadata.reader` without dropping existing aesthetic metadata unexpectedly.
- Non-Reader create/update still returns the same metadata shape as before.
- `/verses/feed/item` returns `metadata` or a documented `reader` projection sufficient for Reader View.
- `/verses/feed` list is proven to include Reader metadata, either by test/probe evidence or a live RPC fix.
- `contentFamily = text_only`, `layoutFamily = column`, and `focusMode = reader` are accepted and returned through aliases.
- Invalid `metadata.reader.resourceIds` from another verse are rejected or stripped with a clear error; permitted same-verse resources pass.
- Resource visibility remains enforced by Resource Core; private/member-only resources do not leak to unauthorized viewers.
- Public `verse-post` share for a Reader work can use `metadata.reader.title/excerpt` while retaining `focusPostId` destination.
- No new tables, resource scopes, or Reader-only routes are introduced.
- Smallest realistic backend tests/contract probes are run and captured in the Phase 1 report.

## 17. Handoff Packet For Next Agent
Reader is an `editorial_journal.reader` recipe overlay. Do not create new archetypes, works tables, topic tables, featured tables, resource scopes, or Reader routes. Works are `rora_posts` with Feed V2 `contentFamily = text_only`; Reader fields live under `metadata.reader`; references are existing Resource Core rows in `verse.library` (`scope_type = verse`, `scope_id = null`).

The main blocker is backend data contract, not UI. Current create/update service code drops `metadata.reader`, and focused feed item omits metadata. Fix that first, with tests proving non-Reader behavior is unchanged. Resource Core is mostly ready, but Reader needs same-verse validation for `resourceIds`. Use Mode B initially: excerpt in post, full PDF/paper as a resource, unless a tested longform Reader body path is added.

After Phase 1 passes, catalog/compiler work can add `recipes.reader`, presentation, command capabilities, and `readerArchive` route emission. Frontend can then build `ReaderArchiveBlock`, Reader work cards, topic chips, reference shelf, enhanced Reader View, composer, empty states, mobile layout, and Reader command provider using the design hooks in `docs/designSpecs.html:184`.

- No implementation code changed.
- Only Phase 0 audit report created.
- Recommended next executor: Claude Code.
- Recommended next phase: Phase 1 backend/data contract.
