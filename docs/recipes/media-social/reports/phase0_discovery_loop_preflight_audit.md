# Discovery Loop Phase 0 Preflight Audit

Date: 2026-07-07
Repo: `/home/iamnaym0ri/projects/rora`
Branch: `main`
Observed commit: `e9d0094f`
Scope: read-only implementation recon plus this report. No backend, frontend, worker, migration, or runtime source files were changed.

## 0. Executive Status

Overall verdict: YELLOW.

Phase 1 readiness: GREEN.

Discovery Loop can proceed to Phase 1 because the existing Collection Atlas, Reader, and Showcase recipe surfaces provide clear implementation precedents for metadata helpers, compiler recipe routing, manifest seeding, Resource Core use, share payloads, setup tasks, and frontend full-bleed blocks.

The overall program remains YELLOW because two areas are not implementation-ready yet:

- The design spec file exists at `docs/designSpecs.html`, but the referenced `docs/dl/*` asset bundle is missing and the recipe-local design path named by the planning docs does not exist.
- Phase 4A and 4B cannot honestly support adaptive or vector-based copy yet. Existing signal and vector systems are keyed to legacy Aesthetic Verse assumptions and must be wrapped or extended with generic self-verse tables before Discovery Loop claims personalization or semantic matching.

## 1. Inputs Read

- `docs/parking3.md`
- `docs/recipes/media-social/reports/phase_minus1a_media_social_archetype_recon.md`
- `docs/recipes/media-social/reports/phase_minus1b_discovery_loop_deep_recon.md`
- `docs/recipes/media-social/reports/phase_minus1d_vector_infra_recon_self_verse_reuse_plan.md`
- `docs/recipes/media-social/discovery-loop/draft_recipe_definition.md`
- `docs/blueprint.md`
- `docs/designSpecs.html`
- Compiler and catalog files under `backend-logic/verseArch/templateCompiler/`
- Recipe, feed, share, resource, moderation, command, frontend block, worker, and aesthetic builder source files needed to validate the plan.

Expected but missing planning paths:

- `docs/recipes/media-social/discovery-loop/implementation_blueprint.md`
- `docs/recipes/media-social/discovery-loop/designSpecs.html`
- `docs/dl/`

The source of truth is therefore `docs/blueprint.md`, `docs/designSpecs.html`, existing recipe precedents, and live source.

## 2. Fixed, Partial, Deferred, And Mismatch Items

Fixed in Phase 0:

- Created this preflight report with exact patch maps, readiness status, worker/vector strategy, adaptive gating, aesthetic preservation risks, and test expectations.

Partially fixed:

- None. Product implementation has not started.

Deferred:

- Phase 1 backend metadata/data contract.
- Phase 2 compiler and catalog integration.
- Phase 3 frontend Discovery Loop surface.
- Phase 4 commands, setup checklist, and starter resource pack.
- Phase 4A generic self-verse signal foundation.
- Phase 4B generic vector and cluster foundation.
- Later acceptance, visual, and rollout phases.

Audit mismatches:

- `media_social.discovery_loop` does not exist in the compiler catalog today.
- `docs/designSpecs.html` references missing `docs/dl/dl-base.css`, `dl-tokens.jsx`, `dl-data.jsx`, `dl-detail.jsx`, `dl-loop.jsx`, and `dl-doc.jsx`.
- Current `/feed/event` validation strips fields that the service destructures, including `sessionId`, `weight`, and `meta`.
- Legacy vector and aesthetic ranking tables are keyed around `verse_type` and aesthetic-specific concepts, not generic `verse_id + recipe_key`.
- The media_social base archetype already has a generic media feed route. Discovery Loop must be additive and must not regress base media_social.

## 3. Blueprint Readiness

Blueprint readiness: source-true with corrections.

The Discovery Loop MVP definition is compatible with the current architecture:

- Recipe key: `media_social.discovery_loop`
- User-facing label: `Discovery Loop`
- Default route: `/feed`
- MVP storage: `rora_posts.metadata.discoveryLoop`
- Resource storage: existing Resource Core `verse.library`
- No new share type for MVP. Reuse `verse-post`.
- No new Resource Core scope for MVP.
- No adaptive copy until generic signals and generic vectors exist.

Metadata contract from the blueprint remains viable:

- `kind: "media_post"`
- `title`
- `caption`
- Server-derived `mediaType`
- `promptKey` / `promptLabel`
- `dropKey` / `dropLabel`
- `tags`, `moodTags`, `interestTags`
- `sourceType`, `sourceLabel`, `sourceUrl`
- `credit`
- Manager-owned `featured`, `pinned`, `sortIndex`
- `resourceIds`, `coverResourceId`
- `capturedAt`, `updatedAt`

Important contract boundaries:

- Do not persist `loopScore`.
- Do not allow a title-only post. Discovery Loop create still requires at least caption or uploaded media.
- Invalid source URLs should fail with 400.
- Invalid resource IDs should fail closed.
- Members must not self-feature, self-pin, or set `sortIndex`.
- `DISCOVERY_LOOP_FEED_V2` should use camelCase keys:
  - `contentFamily: "image_dominant"`
  - `layoutFamily: "masonry"`
  - `focusMode: "gallery"`

Copy readiness:

- Safe MVP labels: `Discover`, `Featured`, `Fresh`, `Prompt`, `Signals`, `Tags`.
- Blocked until Phase 4A and 4B: `For You`, `Personalized`, `Adaptive`, `Learns from you`, or equivalent language.

## 4. Design Spec Readiness

Design spec readiness: YELLOW.

`docs/designSpecs.html` is aligned with the product direction. It names `Discovery Loop - media_social.discovery_loop`, establishes a `.dl` shell, and frames the visual language around a dark, full-bleed media surface with upload lanes, prompt shelves, saved references, analytics signals, and setup state.

No redesign is required for Phase 3. The class contract and product direction should be preserved.

The blocking design issue is asset drift:

- The file references `docs/dl/dl-base.css`.
- It also references `docs/dl/dl-tokens.jsx`, `dl-data.jsx`, `dl-detail.jsx`, `dl-loop.jsx`, and `dl-doc.jsx`.
- `docs/dl/` was not present during recon.

Phase 3 should either restore the missing design bundle or translate the visible contract into repo-native Discovery Loop CSS and React modules while preserving the design intent. This should be verified with screenshots before calling Phase 3 complete.

## 5. Phase 1 Patch Map: Backend Data Contract

Phase 1 goal: make Discovery Loop metadata and share/feed enrichment real without changing runtime surfaces yet.

Add:

- `backend-logic/verseArch/recipes/discoveryLoopMetadata.js`

Recommended exports:

- `DISCOVERY_LOOP_RECIPE_KEY`
- `DISCOVERY_LOOP_ARCHETYPE_KEY`
- `DISCOVERY_LOOP_FEED_V2`
- `DISCOVERY_LOOP_ALLOWED_SOURCE_TYPES`
- `DISCOVERY_LOOP_METADATA_LIMITS`
- `normalizeDiscoveryLoopMetadata`
- `mergeDiscoveryLoopMetadata`
- `deriveDiscoveryLoopMediaType`
- `resolveDiscoveryLoopResourceIds`
- `projectDiscoveryLoopMetadata`
- `buildDiscoveryLoopShareFields`
- `isDiscoveryLoopManifest`
- `isDiscoveryLoopRecipeInstance`

Use `backend-logic/verseArch/recipes/collectionAtlasMetadata.js` as the closest pattern. Keep the helper pure and dependency-inject resource resolution. Store canonical state under `metadata.discoveryLoop`.

Wire `backend-logic/verseArch/verseService.js`:

- Add Discovery Loop helper imports near the existing Reader, Showcase, and Collection Atlas imports.
- Add `isDiscoveryLoopVerseContext` after the Collection Atlas guard.
- Add `enrichDiscoveryLoopFeedItemsMetadata` after the Collection Atlas enrichment helper.
- Add Discovery Loop feed enrichment in `getFeed` next to the existing Reader, Showcase, and Collection Atlas response branches.
- Add Discovery Loop item enrichment in `getFeedItem` next to the existing Reader, Showcase, and Collection Atlas patch branches.
- Add create handling in `createAestheticPost` after the Collection Atlas block:
  - Require Discovery Loop recipe context.
  - Normalize input metadata.
  - Derive `mediaType` on the server from uploaded media and content.
  - Validate `resourceIds` and `coverResourceId` through existing Resource Core verse resource listing.
  - Fail closed on invalid resource IDs.
  - Reject invalid source URLs with 400.
  - Strip or reject `featured`, `pinned`, and `sortIndex` for non-manager roles.
  - Preserve the media-or-caption requirement. Do not permit metadata-only posts.
  - Attach `metadata.discoveryLoop`.
  - Force `DISCOVERY_LOOP_FEED_V2`.
- Add update handling in `updateAestheticPost` after the Collection Atlas merge block:
  - Merge with existing `metadata.discoveryLoop`.
  - Preserve unrelated metadata.
  - Preserve existing media metadata.
  - Revalidate resources and role-owned fields.
  - Force `DISCOVERY_LOOP_FEED_V2`.
  - Ensure the metadata selector does not drop existing `metadata.discoveryLoop`.

Wire `backend-logic/shareArch/shareService.js`:

- Import `buildDiscoveryLoopShareFields`.
- Add a recipe share branch beside Reader, Showcase, and Collection Atlas.
- Continue using existing `VERSE_POST` share type.
- Map title to `discoveryLoop.title`.
- Map summary to `caption`, `promptLabel`, or `dropLabel`.
- Fall back to a neutral title such as `Discovery Loop post on Rora`.
- Do not expose private Resource Core URLs in share payloads.

Phase 1 tests:

- Metadata helper contract tests for normalization, merge, projection, URL validation, manager field handling, and server-derived media type.
- Backend wiring contract test that verifies create/update/feed/item/share source references exist.
- Create rejects title-only Discovery Loop posts.
- Create/update fail closed on invalid resource IDs.
- Non-manager cannot set `featured`, `pinned`, or `sortIndex`.
- Updating Discovery Loop metadata does not erase unrelated metadata.
- Existing Reader, Showcase, Collection Atlas, and base media_social contract tests still pass.

## 6. Phase 2 Patch Map: Catalog And Compiler

Phase 2 goal: make `media_social.discovery_loop` compile into a full-bleed recipe manifest without changing base media_social behavior.

Patch `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`:

- Add `recipes.discovery_loop` under `media_social`.
- Use `boards_collections.collection_atlas` as the closest recipe declaration precedent.
- Include:
  - `key: "discovery_loop"`
  - `label: "Discovery Loop"`
  - `shellKind` or equivalent full-bleed block identity.
  - `metadataPath: "metadata.discoveryLoop"`
  - `projectionKey: "discoveryLoop"`
  - `resourceScope: { scopeType: "verse", scopeId: null }`
  - `defaultSurface: "feed"`
  - `feedV2: DISCOVERY_LOOP_FEED_V2` shape in compiler-native form.
  - `setupChecklist` with data-backed task keys.
  - `starters` referencing `discovery-loop-starter-kit`.
  - `primitiveBindings` for feed, composer, detail, prompt rails, and resource references.
  - `commandPanelCapabilities` for honest MVP commands only.

Patch `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`:

- Add `RECIPE_PRESENTATION.discovery_loop`.
- Update `RECIPE_ROADMAP.media_social` so Discovery Loop is no longer advertised only as planned once the recipe is live.
- Preserve any other planned media_social roadmap items.

Patch `backend-logic/verseArch/templateCompiler/compiler.cjs`:

- Add `isDiscoveryLoopRecipe` with the existing recipe booleans.
- Suppress generic archetype feed, boards, chat, discovery rail, and gathering features for the Discovery Loop recipe route only, following the Reader, Showcase, and Collection Atlas pattern.
- Set feed family/layout/default surface for Discovery Loop without changing base media_social.
- Add a `discoveryLoopFeature` full-bleed feature near the existing `readerArchiveFeature`, `showcaseWallFeature`, and `collectionAtlasFeature`.
- Emit data needed by the frontend block:
  - `recipeKey`
  - `archetype`
  - `metadataPath`
  - `projectionKey`
  - `resourceScope`
  - `setupTasks`
  - `starterPackSlug`
  - `feedV2`
  - safe copy labels
  - endpoint `/verses/feed`
  - `autoFetch: false`
- Add the recipe route branch near the existing Reader, Showcase, and Collection Atlas route assembly.
- Ensure `/feed` is the Discovery Loop route.
- Preserve generic media_social `assembleFeedRoute` behavior for non-recipe media_social verses.

Patch `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`:

- Add `discoveryLoop` to the allowed block or feature allowlist if required by the compiler warning guard.
- Do not add unrelated blocks.

Phase 2 tests:

- Compiler contract for `media_social.discovery_loop` manifest.
- Builder catalog includes the recipe and presentation metadata.
- Manifest route `/feed` contains one full-bleed `discoveryLoop` block.
- Base `media_social` without recipe still compiles to the current generic media feed route.
- Manifest contains command panel capabilities for Discovery Loop.
- No unknown block warnings for `discoveryLoop`.

## 7. Phase 3 Patch Map: Frontend Product Surface

Phase 3 goal: implement the actual Discovery Loop experience.

Patch `rora-frontend/src/Verse.jsx`:

- Add `discoveryLoop` to `SELF_VERSE_BLEED_BLOCKS`.

Patch `rora-frontend/src/blocks/blockPayload.js`:

- Import the Discovery Loop block.
- Register it in the block registry beside Reader, Showcase, and Collection Atlas.

Add frontend modules:

- `rora-frontend/src/blocks/features/discoveryLoopBlock.jsx`
- `rora-frontend/src/blocks/features/discovery-loop/discoveryLoopPost.js`
- `rora-frontend/src/blocks/features/discovery-loop/DiscoveryLoopComposer.jsx`
- `rora-frontend/src/blocks/features/discovery-loop/DiscoveryLoopDetail.jsx`
- `rora-frontend/src/blocks/features/discovery-loop/discoveryLoop.css` or the repo-local styling equivalent.

Use `rora-frontend/src/blocks/features/collectionAtlasBlock.jsx` as the closest structural precedent:

- Fetch entries from `/verses/feed`.
- Pass `verseId`, `verseType`, `contentFamily`, and `sort`.
- Read `item.discoveryLoop` projection first, with safe fallbacks.
- Fetch resources via Resource Core with `scope_type: "verse"`.
- Listen for resource update events.
- Use existing Resource Core access endpoints for text, link, image, file, and PDF resources.
- Do not resolve private resource IDs into public URLs client-side.
- Respect share public-visibility guard.
- Capture and resolve `focusPostId`.
- Use setup tasks from manifest and recipe state.
- Complete setup tasks through the existing runtime intent path.

Patch `rora-frontend/src/verseNav.jsx`:

- Add `discovery_loop` to the focus bypass list so `focusPostId` does not open the generic post focus surface over the recipe detail view.
- Later, in Phase 4, add the command runtime event bridge.

Frontend content rules:

- Do not use adaptive copy.
- Do not label any lane `For You`.
- Use transparent labels such as `Featured`, `Fresh`, `Prompts`, `Signals`, and `Tags`.
- Render empty, loading, error, resource-denied, and no-access states.
- Keep the design full-bleed. Do not place the whole experience inside a card.

Phase 3 tests:

- Pure adapter tests for `discoveryLoopPost.js`.
- Frontend source contract for block registry, full-bleed registration, and focus bypass.
- Visual Playwright coverage for desktop, tablet, and phone.
- Composer create/update smoke with metadata preservation.
- Resource access state coverage for link/text/file/image/PDF where feasible.

## 8. Phase 4 Patch Map: Commands, Setup, And Starter Kit

Phase 4 goal: make Discovery Loop operable through existing command, setup, and Resource Core systems.

Add:

- `rora-frontend/src/commands/providers/discoveryLoopCommands.js`

Patch:

- `rora-frontend/src/commands/providers/recipeProviderRegistry.js`
- `rora-frontend/src/commands/providers/runtimeCommands.js` only if the existing setup-task runtime provider needs label support.
- `rora-frontend/src/verseNav.jsx` for the `rora:discovery-loop-action` runtime bridge.

Command actions should be honest MVP actions only:

- Add post.
- Add media.
- Add reference.
- Add prompt or label.
- Open setup.
- Import starter kit.
- Share loop when public.

Avoid commands that imply personalization, vector search, or adaptive ranking before Phase 4A and 4B.

Setup tasks should be data-backed:

- `add-first-media-post`
- `add-loop-description`
- `create-first-prompt-label`
- `feature-first-post`
- `add-first-resource`
- `import-starter-kit`
- `share-loop`

Patch resource packs:

- `backend-logic/verseArch/resourcePacks/resourcePackRegistry.js`

Add `discovery-loop-starter-kit`:

- Compatible with `media_social.discovery_loop`.
- Use Resource Core `verse.library`.
- Use only current Resource Core types for MVP, especially `text` and `link`.
- Do not add new Resource Core scope types.
- Do not add a video resource type.
- Let existing manager-only import and rollback behavior stand.

No patch should be required in:

- `backend-logic/verseArch/resourcePacks/resourcePackSchemas.js`
- `backend-logic/verseArch/resourcePacks/resourcePackPlacementResolver.js`
- `backend-logic/verseArch/resources/verseResourceSchemas.js`

Phase 4 tests:

- Command provider contract test.
- Runtime command bridge source contract.
- Resource pack registry/preview/import compatibility tests.
- Setup task idempotence and data-backed completion tests.
- Share command hidden or disabled for non-public content.

## 9. Phase 4A Patch Map: Generic Self-Verse Signal Foundation

Phase 4A goal: add an honest, generic signal layer before any adaptive copy or ranking claims.

This is a platform-wide data foundation. Even though repo rules prefer live SQL for small and medium Supabase changes, this should be treated as a durable migration-worthy change because it introduces reusable tables and long-term ranking contracts.

Add tables:

- `self_verse_signal_events`
- `self_verse_interest_profiles`
- Optional but recommended: `self_verse_target_signal_stats`

Recommended `self_verse_signal_events` shape:

- `id uuid primary key`
- `verse_id bigint not null`
- `recipe_key text not null`
- `viewer_subaccount_id bigint not null`
- `viewer_user_id bigint`
- `target_type text not null`
- `target_id text not null`
- `event_type text not null`
- `weight numeric`
- `session_id text`
- `duration_ms integer`
- `meta jsonb not null default '{}'::jsonb`
- `source text`
- `created_at timestamptz not null default now()`

Recommended indexes:

- `(verse_id, recipe_key, viewer_subaccount_id, created_at desc)`
- `(verse_id, recipe_key, target_type, target_id, created_at desc)`
- `(verse_id, recipe_key, event_type, created_at desc)`

Recommended `self_verse_interest_profiles` shape:

- `verse_id bigint not null`
- `recipe_key text not null`
- `viewer_subaccount_id bigint not null`
- `profile jsonb not null default '{}'::jsonb`
- `interest_tags jsonb not null default '[]'::jsonb`
- `prompt_affinities jsonb not null default '{}'::jsonb`
- `negative_signals jsonb not null default '{}'::jsonb`
- `updated_at timestamptz not null default now()`
- unique `(verse_id, recipe_key, viewer_subaccount_id)`

Recommended `self_verse_target_signal_stats` shape:

- `verse_id bigint not null`
- `recipe_key text not null`
- `target_type text not null`
- `target_id text not null`
- `stats jsonb not null default '{}'::jsonb`
- `updated_at timestamptz not null default now()`
- unique `(verse_id, recipe_key, target_type, target_id)`

Add service layer:

- `backend-logic/verseArch/services/selfVerseSignalService.js`

Patch event handling:

- Either add a new guarded endpoint for recipe signals or add a Discovery Loop branch under existing `/feed/event`.
- Do not silently reuse the current `feedEventSchema`, because validation currently strips `sessionId`, `weight`, and `meta`.
- Preserve `sessionId`, `weight`, `durationMs`, and safe `meta` fields through validation.
- Validate `verse_id`, `recipe_key`, target type, and target access.
- Exclude moderated or hidden content before recording positive signals.

Do not use the old profile tables as the final Discovery Loop signal source:

- `verse_feed_events`
- `verse_feed_user_profiles`
- `verse_feed_post_features`
- `verse_feed_impressions`

Those are keyed around `subaccount_id + verse_type` or `post_id + verse_type`, which is not specific enough for self-verse recipe isolation.

Phase 4A tests:

- Migration/schema contract.
- Signal validation preserves allowed telemetry fields and strips unsafe fields.
- Events are keyed by `verse_id + recipe_key + viewer_subaccount_id`.
- Events for inaccessible or moderated targets are rejected or ignored.
- Interest profiles update without crossing verses or recipes.
- Discovery Loop UI still avoids adaptive copy until the readiness gate passes.

## 10. Phase 4B Patch Map: Generic Vector And Cluster Foundation

Phase 4B goal: reuse the existing CLIP worker capability without binding Discovery Loop to Aesthetic Verse tables.

Current worker facts:

- `embed-worker/rora_embed_worker.py` exposes reusable `/embed/text` and `/embed/image` endpoints.
- The worker's `/process` path is hardwired to `verse_embedding_jobs`, `verse_feed_post_features`, `verse_aesthetics_seed`, and aesthetic classification.
- The default embedding model is CLIP-compatible and 512-dimensional.
- Video understanding is not currently available beyond derived thumbnails or text metadata.

Worker/vector strategy: backend adapter first.

Phase 4B should add a backend adapter that calls:

- `/embed/image`
- `/embed/text`

The backend should then write generic Discovery Loop features into new generic tables. Do not start by extending `verse_embedding_jobs`, because its conflict key and worker writes are legacy aesthetic assumptions.

Add tables:

- `self_verse_target_features`
- `self_verse_media_clusters`
- Optional async scale table: `self_verse_target_feature_jobs`

Recommended `self_verse_target_features` shape:

- `verse_id bigint not null`
- `recipe_key text not null`
- `target_type text not null`
- `target_id text not null`
- `feature_kind text not null`
- `embedding vector(512)`
- `embedding_model text not null`
- `embedding_version text`
- `source_hash text`
- `status text not null default 'ready'`
- `meta jsonb not null default '{}'::jsonb`
- `updated_at timestamptz not null default now()`
- unique `(verse_id, recipe_key, target_type, target_id, feature_kind)`

Recommended feature kinds:

- `clip_image`
- `clip_text`
- `clip_fused`

Recommended `self_verse_media_clusters` shape:

- `verse_id bigint not null`
- `recipe_key text not null`
- `cluster_key text not null`
- `feature_kind text not null`
- `centroid vector(512)`
- `title text`
- `tags jsonb not null default '[]'::jsonb`
- `member_count integer not null default 0`
- `representative_target_type text`
- `representative_target_id text`
- `status text not null default 'active'`
- `meta jsonb not null default '{}'::jsonb`
- `updated_at timestamptz not null default now()`
- unique `(verse_id, recipe_key, cluster_key)`

Add generic RPCs or model helpers:

- `self_verse_similar_targets`
- `self_verse_related_targets`

Required filters before vector ordering:

- `verse_id`
- `recipe_key`
- `target_type`
- `feature_kind`
- `status`
- visibility/moderation eligibility

Later worker evolution:

- Add an explicit worker output sink boundary such as `aesthetic_legacy` versus `self_verse_generic`.
- Add a generic job claim path only after the backend adapter contract is proven.
- Keep legacy `/process` behavior intact for Aesthetic Verse.

Phase 4B tests:

- Backend adapter contract for text/image embeddings.
- Generic feature upsert keyed by `verse_id + recipe_key + target_type + target_id + feature_kind`.
- Similarity query never crosses verse or recipe.
- Missing vector coverage falls back to transparent non-adaptive ranking.
- Legacy aesthetic worker path remains unchanged.

## 11. Ranking Integration Plan

MVP ranking:

- Keep ranking transparent and non-personalized.
- Use pinned, featured, freshness, prompt labels, tags, and visible community counters.
- Do not persist `loopScore`.
- Do not describe the feed as personalized.

Post-4A/4B ranking gate:

- Enable adaptive ranking only when generic signal events, interest profiles, and enough target vector coverage exist.
- Blend:
  - moderation and visibility eligibility
  - pinned and featured boosts
  - freshness
  - prompt/drop context
  - tag affinity
  - resource or post similarity
  - negative signal dampening
  - diversity controls

Fallback:

- If signals or vectors are missing, return the transparent MVP ordering and transparent labels.

## 12. Aesthetic Preservation Plan

Risk if isolated correctly: LOW.

Risk if legacy tables are reused directly: HIGH.

Preserve these legacy Aesthetic Verse paths:

- `verse_feed_events`
- `verse_feed_user_profiles`
- `verse_feed_post_features`
- `verse_feed_impressions`
- `verse_embedding_jobs`
- `verse_aesthetics_seed`
- `aesthetic_knn_post_ids`
- `aesthetic_related_post_ids`
- `upsert_feed_user_taste_emb`
- worker `/process`
- aesthetic seed discovery and canonical expansion scripts

Discovery Loop should add generic self-verse signal and vector systems beside those paths. It should use the worker's generic embedding endpoints through a backend adapter, not mutate the legacy aesthetic worker path first.

Required regression checks:

- Base media_social compile remains unchanged.
- Existing Aesthetic Verse feed still uses its current scoring path.
- Existing Reader, Showcase, and Collection Atlas recipes still compile and pass source contracts.
- Worker `/process` remains compatible with existing aesthetic jobs.

## 13. Updated Phase Plan Recommendation

Keep the 9-phase build order, with two gates made explicit:

- Phase 0: preflight audit and patch maps. Complete with this report.
- Phase 1: backend metadata/data contract. Ready.
- Phase 2: compiler/catalog recipe declaration. Ready after Phase 1 contracts are named.
- Phase 3: frontend full-bleed surface. Ready after Phase 2 manifest contract and design asset decision.
- Phase 4: commands, setup, starter resource pack. Ready after Phase 3 runtime action names exist.
- Phase 4A: generic self-verse signals. Must not be skipped before adaptive copy.
- Phase 4B: generic vectors/clusters. Must not mutate legacy aesthetic worker paths first.
- Phase 5: integrated backend/frontend acceptance.
- Phase 6: visual and interaction verification.
- Later rollout: production smoke, docs, and post-launch audit.

## 14. Test Matrix

Phase 0 verification:

- Report exists at the required path.
- No product source files were changed.

Phase 1 tests:

- Metadata helper contract.
- Backend wiring contract.
- Create/update API behavior for resource validation, source URL validation, role fields, and metadata preservation.
- Share payload contract.

Phase 2 tests:

- Compiler manifest contract.
- Builder presentation/catalog contract.
- Base media_social regression compile.
- Unknown block warning guard.

Phase 3 tests:

- Pure frontend projection adapter tests.
- Source contracts for registry, full-bleed registration, and focus bypass.
- Playwright visual tests for desktop, tablet, and phone.
- Composer create/update smoke.

Phase 4 tests:

- Command provider contract.
- Runtime action bridge contract.
- Resource pack compatibility, preview, import, and rollback behavior.
- Setup task completion idempotence.

Phase 4A tests:

- Signal schema and RLS or service access contract.
- Event validation and access checks.
- Verse/recipe isolation.
- Moderation exclusion.
- No adaptive copy before readiness.

Phase 4B tests:

- Embedding adapter contract.
- Generic feature upsert contract.
- Similarity query isolation.
- Vector fallback behavior.
- Legacy aesthetic worker regression.

## 15. Biggest Blockers

The biggest Phase 1 blocker is low: Discovery Loop helper names and exact validation limits need to be chosen, but the Collection Atlas pattern is strong enough to start.

The biggest Phase 3 blocker is design asset drift. The planning design file exists, but its referenced `docs/dl/*` implementation files are missing.

The biggest Phase 4A/4B blocker is architectural: existing signals and vectors are not generic enough for honest Discovery Loop adaptation. New generic tables and service boundaries are required.

## 16. Final Recommendation

Proceed to Phase 1.

Phase 1 should be additive and backend-only:

- Add `discoveryLoopMetadata.js`.
- Wire feed/item/share/create/update projections.
- Enforce resource, source URL, content, and manager-field constraints.
- Add focused contract tests.

Do not start with compiler or frontend work until the backend metadata projection contract is stable. Do not use adaptive copy. Do not reuse legacy Aesthetic Verse vector or signal tables as Discovery Loop's final adaptive foundation.

Final gate:

- Phase 1: GREEN.
- Phase 2: GREEN after Phase 1 names land.
- Phase 3: YELLOW until design asset drift is resolved.
- Phase 4: GREEN after command event names exist.
- Phase 4A: YELLOW until durable generic signal schema is accepted.
- Phase 4B: YELLOW until generic vector table and backend adapter contracts are accepted.
