# Phase -1A Media Social Archetype Recon

Date: 2026-07-05
Scope: read-only reconnaissance for `media_social.discovery_loop`
Status: source audit complete; no product source changed

## Executive Summary

`media_social` exists today as an archetype, not as a live recipe family. The compiler knows the archetype as a media-first, discovery-forward, three-region feed surface, and the builder catalog advertises "Discovery Loop" only as a planned roadmap item. There is no `media_social.recipes.discovery_loop` compiler entry, no dedicated runtime block, no metadata helper, no share enrichment, no command provider, no starter pack, and no frontend route behavior specific to Discovery Loop.

A no-new-table MVP is possible if Discovery Loop is framed as a post-backed media surface using existing `rora_posts`, Feed V2 fields, post media uploads, Resource Core library materials, existing post likes/comments/views/board saves/shares, existing moderation, and recipe metadata under `metadata.discoveryLoop`. That MVP can support a transparent media feed, prompt labels, featured/pinned lanes, resource attachments, setup tasks, starter materials, and public post sharing.

True algorithmic personalization is not ready without new persistence. The current feed intelligence stack is mostly `verse_type` keyed and aesthetic-vector oriented. It can inspire a ranker, but it is not a clean per-instance `media_social` signal foundation. A real Discovery Loop algorithm needs instance-aware signal events and viewer profiles keyed by `verse_id` and member/subaccount identity.

## Required Outputs

This recon created exactly the two requested docs:

- Report: `docs/recipes/media-social/reports/phase_minus1a_media_social_archetype_recon.md`
- Draft definition: `docs/recipes/media-social/discovery-loop/draft_recipe_definition.md`

## Source Truth

Primary files audited:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/builderCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/shared/verseContentSubstrate.js`
- `backend-logic/verseArch/recipes/readerMetadata.js`
- `backend-logic/verseArch/recipes/showcaseMetadata.js`
- `backend-logic/verseArch/recipes/collectionAtlasMetadata.js`
- `backend-logic/verseArch/resources/*`
- `backend-logic/verseArch/resourcePacks/*`
- `backend-logic/verseArch/promptEngine/*`
- `backend-logic/verseArch/openHoursCadence/*`
- `backend-logic/verseArch/openHoursGA/*`
- `backend-logic/verseArch/hearthGA/*`
- `backend-logic/verseArch/services/verseModerationService.js`
- `backend-logic/verseArch/moderationRoutes.js`
- `backend-logic/roraArch/services/verseEventService.js`
- `backend-logic/roraArch/services/recommendationService.js`
- `backend-logic/roraArch/services/contentDeliveryService.js`
- `backend-logic/roraArch/services/feedInteractionService.js`
- `backend-logic/roraArch/services/feedInstancePlan.js`
- `backend-logic/shareArch/shareTypes.js`
- `backend-logic/shareArch/shareService.js`
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/blocks/features/feedBlock.jsx`
- `rora-frontend/src/blocks/features/aestheticDiscovery.jsx`
- `rora-frontend/src/blocks/features/exploreBlock.jsx`
- `rora-frontend/src/blocks/features/readerArchiveBlock.jsx`
- `rora-frontend/src/blocks/features/showcaseWallBlock.jsx`
- `rora-frontend/src/blocks/features/collectionAtlasBlock.jsx`
- `rora-frontend/src/commands/*`

Note: `rora-frontend/src/pages/Verse.jsx`, named in the recon brief as a likely frontend route file, does not exist. The active renderer is `rora-frontend/src/Verse.jsx`; route orchestration and focus handling live in `rora-frontend/src/verseNav.jsx`.

## Catalog And Compiler State

### Current `media_social` Archetype

`diversityCatalog.cjs` defines `media_social` with:

- label: `Media Social`
- purpose: fast visual feed with discovery-forward posture
- default surface: `feed`
- default style profile: `social_dark`
- default tone: `expressive`
- default layout preset: `three_region`
- default feed family: `image_dominant`
- default feed sort: `trending`
- allowed sorts: `trending`, `latest`
- default features: boards off, chat room on, discovery rail on, gathering off
- route modes: `feedRouteMode: "media"`, `messagesRouteMode: "standard"`, `boardRouteMode: "compact"`
- content posture: `media-first`
- interaction model: `discovery`
- feed emphasis: media with `mediaWeight: 0.85`
- discovery posture: rail on, feed surface, max items 18
- conversation posture: auxiliary drawer
- region policy: three regions with identity, primary-content, discovery-rail

This is meaningful archetype truth, but it is not a recipe.

### Builder Presentation

`builderPresentationCatalog.cjs` presents `media_social` to owners as `Media Community`, a fast image-led public feed. It also lists a roadmap item:

- `Discovery Loop`
- status: `planned`
- summary: media-first feed with built-in discovery rail

`builderCatalog.cjs` materializes `hasRecipes` from the compiler catalog. Because `media_social` has no `recipes` table, `hasRecipes` is false and its roadmap is informational.

### Compiler Route Behavior

In `compiler.cjs`, generic feed features are emitted as:

- type: `feed`
- endpoint: `/verses/feed`
- limit: 20
- Feed V2 behavior fields from manifest and archetype defaults

If `features.discovery_rail` is true, the compiler emits an `aestheticDiscovery` feature with endpoints under `/verses/aesthetic/*`.

For `routeMode === "media"`, the three-region route currently assembles:

- `verseIdentity`
- `navbar`
- `feed` in center
- `aestheticDiscovery` in left
- `chatLobby` in right
- optional drawer

There is no `discoveryLoop` block type, no Discovery Loop route mode, and no Discovery Loop primitive binding.

### Command Panel Capability Default

`buildCommandPanelCapabilities(recipeKey, recipe)` gives the full owner surface only to `channel_hub` or `single-room` recipes unless a recipe declares overrides. A recipe-less `media_social` manifest gets generic capabilities, but not the full recipe owner, moderation, support, stats, design, setup, or diagnostics surface.

## Current Runtime Maturity

Current maturity: archetype-only, planned recipe only.

What works today for a `media_social`-style verse:

- Generic self-verse feed route can show posts.
- Feed V2 can declare `image_dominant`, `video_long`, `video_short`, `text_image`, or `text_only` semantics.
- Generic discovery rail can seed/feed-search aesthetic content.
- Generic chat lobby can appear as auxiliary social surface.
- Existing post media upload supports images plus `video/mp4` and `video/webm`.
- Existing social actions cover view/open, like, comments, board-save, and share counters.

What does not exist:

- `media_social.recipes.discovery_loop`
- `manifest.recipe.key === "discovery_loop"`
- dedicated compiler feature such as `discoveryLoop`
- dedicated frontend block
- `metadata.discoveryLoop` backend validation/projection
- Discovery Loop composer
- Discovery Loop command provider
- Discovery Loop setup checklist logic
- Discovery Loop resource starter pack
- Discovery Loop share enrichment
- Discovery Loop prompt/drop model
- instance-aware Discovery Loop algorithmic signal/profile storage

## Backend Reusable Systems

### Posts, Media, And Feed V2

Existing post substrate is usable for an MVP.

Reusable:

- `rora_posts` stores post text, media JSON, metadata JSONB, visibility, counts, and Feed V2 semantic columns.
- `/verses/aesthetic/posts/create` and `/verses/aesthetic/posts/update` already run through `attachVerseRuntimeContext`.
- Self-verse post creation refuses a numeric `verseId` without a resolved `verseType`, preventing silent template fallback.
- `buildMediaFromMetaAndFiles` persists uploaded media.
- `middlewares/multer.js` allows post upload MIME types `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `video/mp4`, and `video/webm`.
- Feed V2 supports `image_dominant`, `text_image`, `video_long`, and `video_short`.
- `getFeed` fetches the self-verse post pool by numeric `verseId` through `fetchSelfVerseFeedPool`.
- `getFeedItem` powers focused post landing.

Needed for Discovery Loop:

- A backend metadata module equivalent to Reader, Showcase, and Collection Atlas.
- Create/update guards that only accept `meta.discoveryLoop` when the manifest proves this verse is `media_social.discovery_loop`.
- Feed list/item enrichment that attaches sanitized top-level `discoveryLoop` projection.
- Share enrichment for Discovery Loop public posts.
- Same-verse validation for any Resource Core ids attached to a media post.

### Recipe Metadata Precedents

Reader, Showcase Wall, and Collection Atlas provide the correct pattern:

- one pure metadata helper per recipe
- field allowlist and caps
- normalize create/update payloads
- merge partial updates with existing metadata
- project sanitized top-level fields for feed responses
- build public share fields
- validate same-verse Resource Core attachments by injecting resource model reads
- manifest guard before trusting recipe metadata

Discovery Loop should follow this exact pattern with `metadata.discoveryLoop`.

### Social Actions

Reusable:

- Likes: `likeVersePost` toggles `rora_post_likes`.
- Views: `viewVersePost` increments unique views and can trigger taste signal.
- Comments: `createVersePostComment` and comment reads already exist with moderation filtering.
- Saves: adding a post to a board via `addPostToBoard` increments `save_count`.
- Shares: public/in-app/external share paths increment `share_count` through existing share systems.
- Main feed delivery can package joined self-verse posts as content packets.

Limitations:

- Board save is not the same as a Discovery Loop "save for later" signal. It is usable for MVP counters, but not a complete discovery preference signal.
- Hide/not-interested exists for seed assets and some aesthetic UI modes, not as durable per-instance post suppression for Discovery Loop.
- Some interaction taste paths still call `fetchSubAccountUser(userId, verseType)` without `verseId`, which is not self-verse instance-aware.

### Feed Events And Personalization

Reusable as inspiration only:

- `verse_feed_events`
- `verse_feed_user_profiles`
- `verse_feed_post_features`
- `verse_feed_impressions`
- embedding jobs and KNN helpers
- aesthetic vector and CLIP blending logic

Current blockers:

- These tables and helpers are keyed primarily by `subaccount_id`, `verse_type`, and `post_id`, not consistently by `verse_id`.
- `verse_feed_user_profiles` upsert conflict is `subaccount_id,verse_type`.
- `verse_feed_post_features` upsert conflict is `post_id,verse_type`.
- `verse_embedding_jobs` conflicts on `post_id,verse_type`.
- `verse_feed_events` insert has no `verse_id`.
- `verse_feed_impressions` has `user_id` and `post_id`, but no `verse_id`.
- KNN RPCs take `p_verse_type`, not instance id.
- `feedEventSchema` accepts `postId`, `eventType`, `verseType`, optional `verseId`, and `dwellMs`; Zod strips unknown keys, so `sessionId`, `weight`, or arbitrary `meta` do not currently survive generic feed event validation.

Conclusion: this system is not a reliable Discovery Loop algorithm foundation without schema and validation work.

### Verse Hub Events And Recommendations

`verseEventService` is now safe for self-verse identity:

- Self-verse events validate live instance identity.
- Event context carries `verseInstance` with `verseId`, slug, recipe key when available, and default surface.
- Predefined events still write recommender learning tables.
- Self-verse events intentionally do not write predefined recommender learning tables, preventing collapse under `aesthetic_club`.

This is correct for Verse Hub activity and re-entry, but it is not an in-verse media feed ranker.

`recommendationService` is a platform Verse Hub recommender. It scores candidate verses, not posts inside a `media_social` instance.

### Main Content Delivery

`contentDeliveryService` and `feedInstancePlan` are instance-aware:

- self-verse posts are scoped by `rora_posts.verse_id`
- predefined posts are scoped by legacy `verse_type`
- content packets carry nav targets back into the exact self-verse instance

This is reusable for showing Discovery Loop posts in Main joined-verse feeds, but not for ranking inside the Discovery Loop itself.

### Sharing

Existing share system is enough for MVP:

- share types include `verse-post`
- `buildInAppDestination` routes `verse-post` to `/verse/<verseSlug>/<defaultSurface>?focusPostId=<id>`
- public share payloads include media preview, counts, default surface, and focus target
- Reader, Showcase, and Collection Atlas already enrich share payloads from recipe metadata

Discovery Loop needs a `buildDiscoveryLoopShareFields(metadata)` helper later, but does not need a new share type for MVP.

### Resource Core

Reusable:

- `verse_resources` and `verse_resource_links`
- scoped Resource Library with `scope_type: "verse"` for `verse.library`
- visibility: `owner_only`, `members`, `public`
- private signed access for members/owner-only files in current client/service copy
- resource moderation targets
- official starter pack system
- command panel resource section

Constraints:

- Resource type vocabulary is `link`, `text`, `file`, `image`, `pdf`.
- Resource Core has no video type.
- File ceiling is 12 MB.
- Resource scopes currently include `verse`, `channel`, `open_hours`, `open_hours_cadence`, and `hearth`.
- No `media_social` or `discovery_loop` resource scope exists.

Recommendation: use `verse.library` for Discovery Loop starter materials and optional post attachments. Do not add a new Resource Core scope for MVP.

### Resource Packs

The resource pack registry is code-backed, official, validated at module load, and has compatibility gates:

- generic packs can import anywhere
- recipe-specific packs gate by `compatibleRecipeKeys`
- recent Reader, Showcase, and Collection Atlas packs all land in `verse.library` only

Discovery Loop can add a `discovery-loop-starter-kit` later with:

- prompt planning guide
- visual style guide
- first drop checklist
- community signal guide
- safety/moderation checklist
- algorithm transparency note

No new resource tables are required.

### Prompt, Cadence, Drop, And Pin Systems

Prompt Engine:

- instance-native `verse_prompts`, `verse_prompt_responses`, and response reactions
- runtime supports `one_tap`, `word`, and `short_text`
- `media` is only a future enum value in policy, not runtime-supported

Open Hours Cadence:

- instance-native cadence rows
- spawns cadence-linked prompts
- one active cadence per verse
- text-response ritual model

Open Hours GA:

- archive from closed cadence-linked prompts
- featured responses
- streaks

Hearth GA:

- `verse_hearth_drops` for note/link drops
- `verse_hearth_pins` for pinned prompt responses, presence traces, or hearth drops
- recipe-specific target vocabulary

Conclusion: these systems are good implementation precedents, but they do not directly provide a media prompt/drop system. Discovery Loop MVP should store prompt/drop labels on posts under `metadata.discoveryLoop`, not route media submissions through Prompt Engine responses or Hearth drops.

### Moderation And Safety

Reusable:

- Write-time post moderation through shared models.
- Feed moderation filter excludes removed/quarantined content.
- Feed event logging skips moderated posts.
- Comment reads filter through moderation hooks.
- Verse moderation reports support target type `post` and verify the post belongs to the verse.
- Resource moderation target exists and is viewability-gated.
- Prompt, prompt response, cadence, Hearth drop, Open Hours featured response, message, user, and resource targets already exist.
- Owner/mod queue, report patch, audit events, and analytics summary are already routed under `/verses/:id`.

Needed:

- If Discovery Loop introduces standalone prompt/drop objects later, those target types need explicit moderation resolvers.
- MVP post-backed Discovery Loop can rely on `post` moderation plus Resource Core moderation.

## Frontend Reusable Systems

### Renderer And Block Registry

Active runtime files:

- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/blocks/blockPayload.js`

`blockPayload.js` maps feature types to components. It includes generic `feed`, `aestheticDiscovery`, `chatLobby`, and recipe blocks for Reader, Showcase Wall, and Collection Atlas. It does not include a Discovery Loop block.

`Verse.jsx` treats `hybridClubLounge`, `readerArchive`, `showcaseWall`, and `collectionAtlas` as full-bleed no-chrome recipe surfaces. Discovery Loop should likely join that pattern with a `discoveryLoop` block.

### Generic Feed Block

`feedBlock.jsx` is usable but not enough for a polished Discovery Loop:

- fetches `/verses/feed`
- sends `verseId`, `verseType`, `mode`, cursor, semantic hints, and seed query
- normalizes media, video, text-image, and text-only cards
- emits view events through `/verses/feed/event`
- opens focus, reader, or watch flows based on Feed V2 focus mode
- supports video cards for `video_long` and `video_short`

Limitations:

- no Discovery Loop metadata adapter
- no prompt lanes
- no featured/pinned lane semantics
- no ranking transparency
- no composer tied to `metadata.discoveryLoop`
- no setup/state integration

### Aesthetic Discovery Rail

`aestheticDiscovery.jsx` reads `feed.discoveryPosture` and talks to `/verses/aesthetic/discovery`, history, and search endpoints. It can seed the feed today, but it is aesthetic-taxonomy oriented, not Discovery Loop-specific.

### Existing Recipe Block Precedents

Reader, Showcase Wall, and Collection Atlas provide the frontend pattern:

- full-bleed recipe block
- feed-backed list
- recipe metadata adapter
- in-surface composer
- focus landing via `focusPostId`
- setup task sync via `COMPLETE_SETUP_TASK`
- command provider bridge through `verseNav`
- Resource Core shelf/materials/source cabinet
- public post share using `verse-post`

Discovery Loop should follow this shape rather than extending the generic feed block indefinitely.

### Command Panel

The command panel is provider-based:

- `commands/commandRegistry.js` composes global, archetype, recipe, members, resources, manifest, and runtime providers.
- `recipeProviderRegistry.js` maps recipe keys to providers.
- Reader, Showcase, and Collection Atlas providers expose only actions their mounted blocks handle, then bridge them through a `*_RUNTIME_ACTION` intent.

Discovery Loop later needs:

- `discoveryLoopCommands.js`
- a `discovery_loop` registry entry
- a `DISCOVERY_LOOP_RUNTIME_ACTION` case in `verseNav.jsx`
- a window event bridge into the mounted `DiscoveryLoopBlock`

### Focus And Share Landing

`verseNav.jsx` handles `focusPostId`:

- generic posts open post focus
- Reader, Showcase, and Collection Atlas bypass generic focus and let their blocks open recipe-specific detail views

Discovery Loop should add `discovery_loop` to the recipe bypass list if it owns a dedicated detail view. MVP could let generic focus open, but a recipe-grade surface should handle its own media detail.

## Missing Systems

Required for recipe MVP:

- compiler recipe declaration for `media_social.discovery_loop`
- route feature type, likely `discoveryLoop`
- frontend block and CSS
- metadata helper for `metadata.discoveryLoop`
- create/update service integration behind manifest guard
- feed item/list projection
- public share enrichment
- command provider and bridge
- setup checklist integration
- starter pack registry entry
- focused media detail route behavior

Required for real personalization:

- instance-aware Discovery Loop event table
- instance-aware viewer profile table
- durable hide/not-interested signal
- impression and dwell/watch-time signal with privacy bounds
- aggregate post stats or materialized ranking support
- cold-start and transparency model
- validation schema that accepts the intended signal fields

Deferred if no new tables:

- adaptive "For You"
- durable per-viewer hide/suppression
- recurring media prompt cycles with persisted open/close windows
- submission review queues
- creator graph affinities
- real prompt/drop analytics beyond post counters

## No-New-Table MVP Feasibility

Answer: yes, with clear limits.

A no-new-table Discovery Loop MVP can use:

- `rora_posts`
- `rora_posts.metadata.discoveryLoop`
- Feed V2 columns
- post media upload
- post visibility
- existing like/comment/view/save/share counters
- existing board save
- existing share type `verse-post`
- Resource Core `verse.library`
- recipe setup tasks
- existing moderation and report queue

Minimum user-facing MVP:

- media feed sorted by latest or existing trending
- prompt/drop labels stored as post metadata
- featured and pinned lanes stored as metadata flags
- interest/mood tags stored as metadata arrays
- Resource Core attachments by `resourceIds`
- public share links for public posts
- owner setup checklist
- starter material import
- transparent copy that ranking is based on freshness, featured/pinned state, and visible counters

Compromises:

- "For You" must be avoided or labeled as non-adaptive until new signal tables exist.
- no durable not-interested/hide per post
- no per-instance interest profile
- no watch-time/dwell feedback loop
- no recurring prompt/drop scheduler
- no standalone prompt share links
- no review queue separate from moderation/reporting

## Algorithmic Personalization Feasibility

Current feasibility: not as a truthful algorithmic product.

Current systems can rank by:

- freshness
- existing counts
- manifest default sort
- visible metadata flags
- existing aesthetic vectors by `verse_type`

Current systems cannot safely power:

- per-instance interest profiles
- per-viewer hide/suppression
- per-instance dwell/watch-time learning
- recipe-specific prompt/tag affinity
- creator affinity within one media community
- transparent model debugging tied to a Discovery Loop recipe instance

Recommended new persistence for adaptive v1:

1. `verse_discovery_loop_events`
   - `id`
   - `verse_id`
   - `recipe_instance_id`
   - `post_id`
   - `subaccount_id`
   - `user_id`
   - `event_type`
   - `event_value`
   - `surface`
   - `session_id`
   - `metadata`
   - `created_at`

2. `verse_discovery_loop_profiles`
   - `verse_id`
   - `recipe_instance_id`
   - `subaccount_id`
   - `interest_tags`
   - `media_type_weights`
   - `creator_affinities`
   - `prompt_affinities`
   - `hidden_post_ids` or separate suppression rows
   - `updated_at`

3. Optional `verse_discovery_loop_post_stats`
   - `verse_id`
   - `post_id`
   - aggregate signal counters
   - freshness/trending windows
   - safety/status fields
   - recompute timestamp

Recommendation: ship transparent no-new-table MVP first only if product accepts non-adaptive ranking. If "algorithmic personalization" is part of the promise, add the event/profile foundation before claiming the feature.

## Recommended Recipe Key And Name

Recommended recipe key: `discovery_loop`

Recommended user-facing name: `Discovery Loop`

Recommended archetype: `media_social`

Recommended manifest metadata path: `metadata.discoveryLoop`

Recommended top-level projection key: `discoveryLoop`

Recommended block type: `discoveryLoop`

Recommended default surface: `feed`

Recommended Resource Core scope: `verse.library` for MVP

Recommended share type: reuse `verse-post`

## Audit Mismatch Items

Fixed:

- None. This was a read-only recon and draft-definition task.

Partially fixed:

- Documentation now records current maturity and no-new-table feasibility.

Deferred:

- Any product code change.
- Any SQL/table work.
- Any compiler/catalog/frontend/backend implementation.
- Real algorithmic personalization.

Audit mismatch:

- Builder presentation advertises `Discovery Loop` as planned, but no source implementation exists.
- `media_social` reads like a feed-discovery archetype, but runtime uses generic feed plus aesthetic discovery.
- Existing feed intelligence looks adaptive, but it is not Discovery Loop instance-native.
- Prompt Engine allows `media` as a future enum value in policy, but runtime rejects unsupported response shapes.

## Recommended Next Phase

Recommended next phase: Phase 0B implementation preflight and contract design.

Phase 0B should produce:

- final `metadata.discoveryLoop` field caps
- exact MVP ranking promise
- decision on no-new-table MVP vs adaptive v1
- API contract for create/update/projection/share
- frontend surface map
- test matrix

Then Phase 1 can implement the backend metadata contract before catalog/compiler/frontend work.

## Verification

Verification performed:

- Source-only reconnaissance using `rg`, `sed`, and targeted file reads.
- Confirmed current `media_social` catalog/compiler state.
- Confirmed lack of Discovery Loop implementation by source search.
- Confirmed existing post/feed/media/social/resource/moderation/share systems.
- Confirmed frontend renderer path and block registry.

No tests were run because no product code was changed.
